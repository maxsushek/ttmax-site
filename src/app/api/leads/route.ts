import { NextResponse, after, type NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { sendLeadCard } from "@/lib/telegram/cards";
import { locales, localeToLang } from "@/i18n/config";
import { AttributionSchema } from "@/lib/analytics/attribution-schema";
import {
  attributionProps,
  captureServerEvent,
  posthogContext,
  rejectedFields,
  reportBotTrap,
  reportRejection,
  trapFilled,
} from "@/lib/analytics/posthog-server";
import { UA_PHONE } from "@/utils/phone";
import { getOverrides } from "@/lib/catalog/overrides";
import { derivedItems, itemsTotal } from "@/lib/crm/items";
import type { LeadItem } from "@/lib/supabase/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Перелік кодів операторів — у utils/phone.ts, спільний із формами (див. коментар там).
const phoneRe = UA_PHONE;

const LeadSchema = z.object({
  // Ім'я опційне: швидке замовлення з картки збирає лише телефон (ім'я — бонус).
  // ⚠️ .catch(null) тут і в email: необов'язкове поле не має права відхилити заявку. Одна
  // літера в «Ім'я» чи адреса з крапкою в кінці давали 400 — людина бачила «Щось пішло не
  // так», а заявка не доходила ні в CRM, ні в Telegram. Телефон перевіряється як і раніше.
  name: z.string().trim().min(2).max(120).optional().nullable().catch(null),
  phone: z
    .string()
    .transform((v) => v.replace(/[\s\-()]/g, ""))
    .refine((v) => phoneRe.test(v), "Invalid Ukrainian phone"),
  email: z.string().trim().email().optional().nullable().catch(null),
  source: z.string().max(60),
  locale: z.enum(locales),
  /**
   * ⚠️ Раніше було z.record(z.string(), z.unknown()) — тобто jsonb БУДЬ-ЯКОГО розміру
   * (до платформного ліміту ~4.5 МБ на запит) писався в БД без обмежень. Кілька сотень
   * таких запитів вичерпують квоту Supabase, після чого перестають зберігатись СПРАВЖНІ
   * замовлення. Тепер — білий список ключів + ліміт довжини кожного значення.
   *
   * ⚠️ Список має покривати ВСЕ, що реально пише getAttribution() (attribution.ts:7-16, 51-53)
   * плюс поля, які додають форми (product, productName, productSlug). Забути ключ = тихо
   * втратити атрибуцію реклами, тому нові ключі додавати сюди СИНХРОННО.
   */
  attribution: AttributionSchema.optional(),
  /**
   * Honeypot. ⚠️ Раніше перевірка жила ТІЛЬКИ в браузері (QuickOrder.tsx:122 `if (honey) return`),
   * і поле навіть не надсилалось — тобто прямий POST обходив її повністю.
   * Тепер поле їде на сервер: заповнене = бот, відповідаємо 200 «ок» без запису (мовчазне
   * відхилення, щоб бот не підбирав обхід).
   */
  company: z.string().max(200).optional(),
  /**
   * Склад кошика для «Замовити в 1 клік» з кошика (source="cart-quick-order").
   * Ліміти жорсткі з тієї ж причини, що й в attribution: без них можна залити БД сміттям.
   * Ціни — з браузера, тобто довідкові: менеджер підтверджує їх у дзвінку.
   */
  cart: z
    .object({
      items: z
        .array(
          z.object({
            name: z.string().trim().min(1).max(160),
            // Сторінка товару — для фото в Telegram. Формат slug каталогу, нічого іншого.
            slug: z
              .string()
              .regex(/^[a-z0-9-]{1,120}$/)
              .optional(),
            qty: z.number().int().min(1).max(99),
            price: z.number().min(0).max(1_000_000),
          }),
        )
        .min(1)
        .max(30),
      total: z.number().min(0).max(10_000_000),
    })
    .optional(),
});

/**
 * Склад заявки й чек (leads.items, value_uah; lib/crm/lead-items.ts). Кошик — з цінами сайту
 * (як бачив клієнт), товар швидкого замовлення — з ціною каталогу. Збій цін не має права
 * зупинити заявку: тоді склад порожній, а менеджер допише його в CRM.
 */
async function leadItems(
  source: string,
  attribution: Record<string, unknown>,
  cart: z.infer<typeof LeadSchema>["cart"],
): Promise<{ items: LeadItem[] | null; value_uah: number | null }> {
  if (cart) {
    const items = cart.items.map((i, n) => ({
      id: `c${n}`,
      slug: i.slug ?? null,
      name: i.name,
      qty: i.qty,
      price: Math.round(i.price),
    }));
    return { items, value_uah: Math.round(cart.total) };
  }
  try {
    const items = derivedItems(source, attribution, await getOverrides());
    return items.length
      ? { items, value_uah: itemsTotal(items) }
      : { items: null, value_uah: null };
  } catch {
    return { items: null, value_uah: null };
  }
}

const buckets = new Map<string, { count: number; reset: number }>();
const LIMIT = 5;
const WINDOW_MS = 60_000;

function isLimited(ip: string): boolean {
  const now = Date.now();
  const bucket = buckets.get(ip);
  if (!bucket || bucket.reset < now) {
    buckets.set(ip, { count: 1, reset: now + WINDOW_MS });
    return false;
  }
  bucket.count += 1;
  if (bucket.count > LIMIT) return true;
  return false;
}

export async function POST(request: NextRequest) {
  const forwarded = request.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() ?? "unknown";

  if (isLimited(ip)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  // PostHog-контекст відвідувача (cookie, сторінка, IP) — для подій нижче, без імені й телефону.
  const ph = posthogContext(request);

  // Honeypot спрацював — це бот. Відповідаємо як на успіх і НІЧОГО не зберігаємо:
  // мовчазне відхилення не дає боту зрозуміти, що його відсіяли, і підбирати обхід.
  // Перевіряємо до схеми (бот зі сміттям у полях теж бот) і рахуємо в PostHog: bot_trap_hit.
  if (trapFilled(json)) {
    const src = (json as { source?: unknown }).source;
    reportBotTrap(ph, "lead", "honeypot", {
      location: typeof src === "string" ? src.slice(0, 60) : undefined,
    });
    return NextResponse.json({ ok: true });
  }

  const parsed = LeadSchema.safeParse(json);
  if (!parsed.success) {
    const details = parsed.error.flatten();
    const raw = json as { source?: unknown } | null;
    reportRejection(ph, "lead_rejected", {
      status: 400,
      reason: "validation",
      fields: rejectedFields(details.fieldErrors),
      source: typeof raw?.source === "string" ? raw.source.slice(0, 60) : undefined,
    });
    return NextResponse.json({ error: "Validation failed", details }, { status: 400 });
  }

  const supabase = getSupabaseServerClient({ useServiceRole: true });
  if (!supabase) {
    console.error("[leads] supabase client unavailable");
    // Людина бачить «Дякуємо», а заявки немає ніде — тож хоч подія в PostHog.
    reportRejection(ph, "lead_rejected", {
      status: 200,
      reason: "no_db",
      source: parsed.data.source,
    });
    return NextResponse.json({ ok: true, persisted: false });
  }

  // leads.name — NOT NULL. Якщо клієнт не дав ім'я (швидке замовлення), кладемо
  // локалізовану заглушку, щоб у CRM рядок читався (сам запит — у source + attribution).
  const name =
    parsed.data.name?.trim() ||
    (parsed.data.locale === "ru" ? "Быстрый заказ" : "Швидке замовлення");
  // Товар зі швидкого замовлення лежить в attribution (product, productSlug) — картка в Telegram
  // бере його звідти сама (lib/telegram/cards.ts).
  const attribution = parsed.data.attribution ?? {};
  // ⚠️ БД має CHECK (locale IN ('uk','ru')) — це BCP-47 код мови, а НЕ код локалі в URL
  // ('ua'/'ru'). Без мапи вставка з locale='ua' падала (23514) → форма лідів на /ua ламалась.
  // Каст: рукописний тип колонки в supabase/types.ts помилково каже "ua"|"ru", а фактично
  // (і в наявних рядках) — "uk". Значення коректне для БД; тип лишаємо не чіпати (він
  // спільний з іншими таблицями, де 'ua' валідний).
  const dbLocale = localeToLang[parsed.data.locale] as "ua" | "ru";
  const { items, value_uah } = await leadItems(parsed.data.source, attribution, parsed.data.cart);

  const { data: leadRow, error } = await supabase
    .from("leads")
    .insert({
      name,
      phone: parsed.data.phone,
      email: parsed.data.email ?? null,
      source: parsed.data.source,
      locale: dbLocale,
      // Склад кошика (slug + назва + кількість) — у attribution.cart_items: звідти картка в
      // Telegram бере фото товарів. Пишемо вже ПРОВАЛІДОВАНЕ (zod вище), а не сирий ввід.
      attribution: parsed.data.cart
        ? {
            ...attribution,
            cart_items: parsed.data.cart.items
              .filter((i) => i.slug)
              .map((i) => ({ slug: i.slug, name: i.name, qty: i.qty })),
          }
        : attribution,
      // Склад кошика раніше писався текстом у notes; тепер — у items (його показують CRM,
      // мини-застосунок і картка в Telegram), а нотатки лишаються менеджеру.
      ...(items ? { items, value_uah } : {}),
    })
    .select("id, lead_number")
    .single();

  if (error) {
    console.error("[leads] insert error:", error.message, error.code);
    reportRejection(ph, "lead_rejected", {
      status: 500,
      reason: "db_error",
      db_code: error.code,
      source: parsed.data.source,
    });
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }

  // Telegram: картка заявки (lib/telegram/cards.ts) з кнопками статусів; помилки не валять запит.
  const leadId = leadRow?.id ?? null;
  const leadNumber = leadRow?.lead_number ?? null;
  if (leadId) {
    after(async () => {
      let sent = false;
      try {
        sent = await sendLeadCard(supabase, leadId);
      } catch (err) {
        console.error("[leads] telegram card failed:", err instanceof Error ? err.message : err);
      }
      // ⚠️ НАВІЩО (01.12.2026): збій картки раніше видно було лише як tg_message_id IS NULL у БД —
      // власник просто не бачив заявки в чаті. Номер — щоб знайти її в /admin/leads.
      if (!sent) {
        await captureServerEvent(
          ph,
          "telegram_card_failed",
          { kind: "lead", lead_number: leadNumber, source: parsed.data.source },
          `lead:${leadNumber ?? leadId}`,
        );
      }
    });
  }

  // PostHog: заявка (консультація / швидке замовлення). Без імені й телефону.
  if (leadNumber) {
    after(() =>
      captureServerEvent(
        ph,
        "lead_created",
        {
          lead_number: leadNumber,
          source: parsed.data.source,
          locale: parsed.data.locale,
          product: attribution.productName ?? attribution.product,
          product_slug: attribution.productSlug,
          ...(parsed.data.cart
            ? {
                value: parsed.data.cart.total,
                currency: "UAH",
                items_count: parsed.data.cart.items.reduce((n, i) => n + i.qty, 0),
              }
            : {}),
          ...attributionProps(attribution),
        },
        `lead:${leadNumber}`,
      ),
    );
  }

  return NextResponse.json({ ok: true, persisted: true });
}
