// src/lib/tg-app/purchases.ts — вкладка «Закупки» мини-застосунку CRM (таблиця purchases, міграція 0017).
//
// Що замовили, коли, за скільки й чи вже приїхало. Ціна — за штуку у валюті закупки; гривні
// рахує сервер за курсом НБУ на дату замовлення. «Приїхало» — лише позначка тут: наявність на
// сайті не змінюється (товар під клієнта не має ставати «в наявності» для всіх).
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database, PurchaseCurrency, PurchaseInsert } from "@/lib/supabase/types";
import { photoPicker } from "./data";
import { kyivToday } from "./sales";
import type { TgPurchase, TgPurchaseInput } from "./types";

type Sb = SupabaseClient<Database>;

/** Закупок — десятки на місяць; 500 вистачить надовго, а egress лишається малим. */
const LIMIT = 500;
const DAY = 86_400_000;
const PRICE_MAX = 10_000_000;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** Не з майбутнього й не давніше трьох років — від помилки в даті. */
export const pastDate = isoDate.refine(
  (d) => d <= kyivToday() && Date.parse(d) > Date.now() - 3 * 365 * DAY,
);

export const PurchaseInputSchema = z.object({
  slug: z
    .string()
    .regex(/^[a-z0-9-]{1,120}$/)
    .nullable(),
  name: z.string().trim().min(1).max(160),
  variant: z.string().trim().max(80),
  qty: z.number().int().min(1).max(999),
  // Копійки/центи — до двох знаків (€52.90).
  price: z
    .number()
    .min(0)
    .max(PRICE_MAX)
    .refine((n) => Math.abs(Math.round(n * 100) - n * 100) < 1e-6)
    .nullable(),
  currency: z.enum(["UAH", "EUR", "USD"]),
  orderedOn: pastDate.nullable(),
  leadId: z.string().uuid().nullable(),
  note: z.string().max(500),
});

export const PurchasePatchSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("arrived"), on: pastDate.nullable() }),
  z.object({ op: z.literal("edit"), data: PurchaseInputSchema }),
]);

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Курс НБУ: гривень за 1 € чи $ на дату (YYYY-MM-DD). null — НБУ не відповів;
 * тоді закупка збережеться без гривень, і їх дорахує наступне відкриття вкладки.
 */
export async function nbuRate(cc: Exclude<PurchaseCurrency, "UAH">, date: string) {
  try {
    const res = await fetch(
      `https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?valcode=${cc}&date=${date.replace(/-/g, "")}&json`,
      { cache: "no-store", signal: AbortSignal.timeout(4000) },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { rate?: unknown }[];
    const rate = Number(json?.[0]?.rate);
    return Number.isFinite(rate) && rate > 0 ? rate : null;
  } catch {
    return null;
  }
}

/** Курс і ціна в гривнях для запису. Без дати замовлення — курс на сьогодні. */
async function money(
  price: number | null,
  currency: PurchaseCurrency,
  orderedOn: string | null,
): Promise<Pick<PurchaseInsert, "rate" | "price_uah">> {
  if (price === null) return { rate: null, price_uah: null };
  if (currency === "UAH") return { rate: 1, price_uah: round2(price) };
  const rate = await nbuRate(currency, orderedOn ?? kyivToday());
  return { rate, price_uah: rate ? round2(price * rate) : null };
}

const COLS =
  "id, ordered_on, status, arrived_on, product_slug, name, variant, qty, price, currency, rate, price_uah, note, imported_from, created_at, lead:leads(id, name, lead_number)";

type Row = {
  id: string;
  ordered_on: string | null;
  status: "ordered" | "arrived";
  arrived_on: string | null;
  product_slug: string | null;
  name: string;
  variant: string | null;
  qty: number;
  price: number | null;
  currency: PurchaseCurrency;
  rate: number | null;
  price_uah: number | null;
  note: string | null;
  imported_from: string | null;
  created_at: string;
  lead: { id: string; name: string; lead_number: string } | null;
};

/** Дорахувати гривні там, де НБУ раніше не відповів (не більше кількох за раз). */
async function healRates(sb: Sb, rows: Row[]) {
  const todo = rows
    .filter((r) => r.price !== null && r.currency !== "UAH" && r.rate === null)
    .slice(0, 6);
  for (const r of todo) {
    const m = await money(Number(r.price), r.currency, r.ordered_on);
    if (!m.rate) break; // НБУ недоступний — спробуємо наступного разу
    const { error } = await sb.from("purchases").update(m).eq("id", r.id);
    if (!error) Object.assign(r, m);
  }
}

export async function listPurchases(sb: Sb): Promise<TgPurchase[]> {
  const { data, error } = await sb
    .from("purchases")
    .select(COLS)
    .order("ordered_on", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(LIMIT);
  if (error) throw new Error(error.code ?? "purchases");
  const rows = (data ?? []) as unknown as Row[];
  await healRates(sb, rows);
  const photo = await photoPicker();
  return rows.map((r) => ({
    id: r.id,
    orderedOn: r.ordered_on,
    status: r.status,
    arrivedOn: r.arrived_on,
    slug: r.product_slug,
    name: r.name,
    variant: r.variant,
    qty: r.qty,
    price: r.price === null ? null : Number(r.price),
    currency: r.currency,
    rate: r.rate === null ? null : Number(r.rate),
    priceUah: r.price_uah === null ? null : Number(r.price_uah),
    lead: r.lead ? { id: r.lead.id, name: r.lead.name, number: r.lead.lead_number } : null,
    note: r.note,
    photo: photo(r.product_slug),
    imported: Boolean(r.imported_from),
  }));
}

async function fields(p: TgPurchaseInput): Promise<PurchaseInsert> {
  return {
    product_slug: p.slug,
    name: p.name.trim(),
    variant: p.variant.trim() || null,
    qty: p.qty,
    price: p.price === null ? null : round2(p.price),
    currency: p.currency,
    ...(await money(p.price, p.currency, p.orderedOn)),
    ordered_on: p.orderedOn,
    lead_id: p.leadId,
    note: p.note.trim() || null,
  };
}

export type PurchaseResult = { ok: true; id: string } | { ok: false; error: string };

export async function createPurchase(
  sb: Sb,
  p: TgPurchaseInput,
  by: string,
): Promise<PurchaseResult> {
  const { data, error } = await sb
    .from("purchases")
    .insert({ ...(await fields(p)), status: "ordered", created_by: by })
    .select("id")
    .single();
  if (error || !data) {
    console.error("createPurchase failed:", error?.code);
    return {
      ok: false,
      error: error?.code === "23503" ? "Клієнта не знайдено" : "Не вдалося зберегти",
    };
  }
  return { ok: true, id: data.id };
}

export async function updatePurchase(
  sb: Sb,
  id: string,
  p: TgPurchaseInput,
): Promise<PurchaseResult> {
  const { data, error } = await sb
    .from("purchases")
    .update({ ...(await fields(p)), updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("updatePurchase failed:", error.code);
    return {
      ok: false,
      error: error.code === "23503" ? "Клієнта не знайдено" : "Не вдалося зберегти",
    };
  }
  return data ? { ok: true, id } : { ok: false, error: "Закупку не знайдено" };
}

/** Приїхало (дата) або назад у «Їде» (null). */
export async function setArrived(sb: Sb, id: string, on: string | null): Promise<PurchaseResult> {
  const { data, error } = await sb
    .from("purchases")
    .update({
      status: on ? "arrived" : "ordered",
      arrived_on: on,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("setArrived failed:", error.code);
    return { ok: false, error: "Не вдалося зберегти" };
  }
  return data ? { ok: true, id } : { ok: false, error: "Закупку не знайдено" };
}

export async function deletePurchase(sb: Sb, id: string): Promise<PurchaseResult> {
  const { data, error } = await sb.from("purchases").delete().eq("id", id).select("id");
  if (error) {
    console.error("deletePurchase failed:", error.code);
    return { ok: false, error: "Не вдалося видалити" };
  }
  return data?.length ? { ok: true, id } : { ok: false, error: "Закупку не знайдено" };
}
