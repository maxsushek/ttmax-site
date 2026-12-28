// src/lib/tg-app/data.ts
// Вибірки для мини-застосунку CRM у Telegram. Читаємо ті самі таблиці, що й CRM
// (leads, lead_events, orders, order_items, order_events), — тому все, що змінили в CRM
// чи кнопками в чаті, тут видно одразу після оновлення екрана.
//
// ⚠️ Список свідомо вузький (без attribution цілком): екран опитує його кожні 30 с, поки
// відкритий, а egress Supabase на Free — 5 ГБ на місяць.
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Database,
  LeadStatus,
  NextAction,
  OrderStatus,
  TouchChannel,
  TouchOutcome,
} from "@/lib/supabase/types";
import { touchSummary, type TouchLite } from "@/lib/crm/cadence";
import { leadTouches } from "@/lib/crm/touches";
import { productPageUrl, slugFromProductId } from "@/lib/catalog/product-url";
import { getMediaMap, pickPrimary } from "@/lib/media/get";
import { cldUrl } from "@/lib/cloudinary/url";
import { getProductBySlug } from "@/data/catalog";
import { siteConfig } from "@/config/site";
import { DELIVERY, originText, paymentLabel } from "@/lib/telegram/cards";
import { orderFlow } from "@/lib/crm/status";
import { goLinks, goUrl } from "./go";
import { derivedItems, itemsTotal, readItems } from "@/lib/crm/items";
import { getOverrides } from "@/lib/catalog/overrides";
import {
  SALE_CHANNELS,
  type SaleChannel,
  type TgEvent,
  type TgLeadDetail,
  type TgLeadItem,
  type TgLeadPurchase,
  type TgLine,
} from "./types";

/** Канал продажу не з сайту з attribution.channel (сміття → null). */
export const saleChannelOf = (v: unknown): SaleChannel | null =>
  SALE_CHANNELS.some((c) => c.id === v) ? (v as SaleChannel) : null;

type Sb = SupabaseClient<Database>;

const LIST_LIMIT = 150;

type ListRow = {
  id: string;
  lead_number: string;
  created_at: string;
  won_at: string | null;
  in_progress_at: string | null;
  next_action: NextAction | null;
  next_action_at: string | null;
  next_action_note: string | null;
  name: string;
  phone: string;
  source: string;
  status: LeadStatus;
  value_uah: number | null;
  assigned_to: string | null;
  product: string | null;
  product_slug: string | null;
  cart: unknown;
  items: unknown;
};

type OrderLite = {
  order_number: string;
  status: OrderStatus;
  total_uah: number;
  shipping_uah: number;
  payment_method: string;
  delivery_method: string;
  order_items: { brand: string; model: string; qty: number }[] | null;
};

/**
 * Чек замовлення для CRM — товари після знижки, без доставки (рішення власника 15.12.2026):
 * доставку клієнт платить перевізнику, і в таблиці «Продажи» її теж немає.
 */
export const orderGoodsUah = (o: { total_uah: number; shipping_uah: number | null }) =>
  Number(o.total_uah) - Number(o.shipping_uah ?? 0);

export async function listLeads(sb: Sb): Promise<TgLeadItem[]> {
  const { data, error } = await sb
    .from("leads")
    .select(
      "id, lead_number, created_at, won_at, in_progress_at, next_action, next_action_at, next_action_note, name, phone, source, status, value_uah, assigned_to, items, product:attribution->>product, product_slug:attribution->>productSlug, cart:attribution->cart_items",
    )
    .order("created_at", { ascending: false })
    .limit(LIST_LIMIT);
  if (error) throw new Error(error.code ?? "leads");
  const rows = (data ?? []) as unknown as ListRow[];

  // Замовлення з кошика: статус і сума — із самого замовлення (детальніші, ніж етап у CRM).
  const nums = rows.filter((r) => r.source === "order").map((r) => r.lead_number);
  const orders = new Map<string, OrderLite>();
  if (nums.length) {
    const { data: od } = await sb
      .from("orders")
      .select(
        "order_number, status, total_uah, shipping_uah, payment_method, delivery_method, order_items(brand, model, qty)",
      )
      .in("order_number", nums);
    for (const o of (od ?? []) as unknown as OrderLite[]) orders.set(o.order_number, o);
  }

  // Журнал контактів для лічильника спроб — лише потрібні колонки (egress Supabase Free).
  const touches = new Map<string, TouchLite[]>();
  if (rows.length) {
    const { data: td } = await sb
      .from("lead_touches")
      .select("lead_id, channel, outcome, created_at")
      .in(
        "lead_id",
        rows.map((r) => r.id),
      )
      .order("created_at", { ascending: false })
      .limit(2000);
    for (const t of (td ?? []) as {
      lead_id: string;
      channel: TouchChannel;
      outcome: TouchOutcome;
      created_at: string;
    }[]) {
      const list = touches.get(t.lead_id) ?? [];
      list.push({ channel: t.channel, outcome: t.outcome, at: t.created_at });
      touches.set(t.lead_id, list);
    }
  }

  const ov = await getOverrides().catch(() => ({}));

  return rows.map((r) => {
    const o = r.source === "order" ? orders.get(r.lead_number) : undefined;
    const ts = touchSummary(touches.get(r.id) ?? []);
    // Склад заявки: правлений менеджером (items) або з форми — для «що хоче» і чека.
    const lineItems = o
      ? []
      : (readItems(r.items) ??
        derivedItems(
          r.source,
          { product: r.product, productSlug: r.product_slug, cart_items: r.cart },
          ov,
        ));
    let what: string | null = r.source === "blog-consult" ? r.product : null;
    const names = o?.order_items?.length
      ? o.order_items.map((i) => ({ name: `${i.brand} ${i.model}`.trim(), qty: i.qty }))
      : lineItems;
    const first = names[0];
    if (first) what = `${first.name}${first.qty > 1 ? ` ×${first.qty}` : ""}`;
    const more = Math.max(0, names.length - 1);
    return {
      id: r.id,
      number: r.lead_number,
      createdAt: r.created_at,
      wonAt: r.won_at,
      inProgressAt: r.in_progress_at,
      attempts: ts.attempts,
      lastTouch: ts.last,
      next:
        r.next_action && r.next_action_at
          ? { kind: r.next_action, at: r.next_action_at, note: r.next_action_note }
          : null,
      callUrl: goUrl(r.id, "call"),
      name: r.name,
      phone: r.phone,
      source: r.source,
      status: r.status,
      manager: r.assigned_to,
      value: o
        ? orderGoodsUah(o)
        : r.value_uah === null
          ? itemsTotal(lineItems)
          : Number(r.value_uah),
      what,
      more,
      rest: more
        ? names
            .slice(1)
            .map((i) => i.name)
            .join(" · ")
        : null,
      order: o
        ? {
            status: o.status,
            total: Number(o.total_uah),
            flow: orderFlow(o.payment_method, o.delivery_method),
          }
        : null,
    };
  });
}

/* ---------------- Картка ---------------- */

type LeadFull = {
  id: string;
  lead_number: string;
  created_at: string;
  name: string;
  phone: string;
  email: string | null;
  source: string;
  locale: string;
  status: LeadStatus;
  in_progress_at: string | null;
  next_action: NextAction | null;
  next_action_at: string | null;
  next_action_note: string | null;
  value_uah: number | null;
  assigned_to: string | null;
  notes: string | null;
  qualification_reason: string | null;
  loss_reason: string | null;
  attribution: Record<string, unknown> | null;
  items: unknown;
  income_uah: number | null;
  won_at: string | null;
};

type OrderFull = {
  id: string;
  order_number: string;
  status: OrderStatus;
  subtotal_uah: number;
  shipping_uah: number;
  total_uah: number;
  discount_uah: number | null;
  promo_code: string | null;
  promo_percent: number | null;
  delivery_method: string;
  delivery_city: string | null;
  delivery_branch: string | null;
  payment_method: string;
  comment: string | null;
  order_items:
    | {
        id: string;
        created_at: string;
        product_id: string;
        brand: string;
        model: string;
        qty: number;
        price_uah: number;
        line_total_uah: number;
      }[]
    | null;
};

// ⚠️ items — міграція 0015, income_uah — 0016: накатити їх ДО деплою, інакше картка в
// мини-застосунку не відкриється.
const LEAD_COLS =
  "id, lead_number, created_at, name, phone, email, source, locale, status, in_progress_at, won_at, next_action, next_action_at, next_action_note, value_uah, assigned_to, income_uah, notes, qualification_reason, loss_reason, attribution, items";
// ⚠️ promo_* і discount_uah — міграція 0012 (уже на проді, див. ORDER_COLS у lib/telegram/cards.ts).
const ORDER_COLS =
  "id, order_number, status, subtotal_uah, shipping_uah, total_uah, discount_uah, promo_code, promo_percent, delivery_method, delivery_city, delivery_branch, payment_method, comment, order_items(id, created_at, product_id, brand, model, qty, price_uah, line_total_uah)";

type Photo = (slug: string | null) => string | null;

/** Мініатюра товару (головне фото з адмінки). Фото — зручність: збій кешу не ламає картку. */
export async function photoPicker(): Promise<Photo> {
  const media = await getMediaMap().catch(() => null);
  return (slug) => {
    if (!media || !slug) return null;
    const m = pickPrimary(media, "product", slug);
    return m ? cldUrl(m.publicId, { w: 160, h: 160, crop: "pad", bg: "auto" }) || null : null;
  };
}

export async function leadDetail(sb: Sb, id: string): Promise<TgLeadDetail | null> {
  const { data } = await sb.from("leads").select(LEAD_COLS).eq("id", id).maybeSingle();
  const l = data as unknown as LeadFull | null;
  if (!l) return null;
  const attr = l.attribution ?? {};

  const isOrder = l.source === "order" && l.lead_number.startsWith("TT-");
  const [orderRes, leadEvents, photo, ov, purchases] = await Promise.all([
    isOrder
      ? sb.from("orders").select(ORDER_COLS).eq("order_number", l.lead_number).maybeSingle()
      : null,
    sb
      .from("lead_events")
      .select("created_at, from_status, to_status, changed_by")
      .eq("lead_id", l.id)
      .order("created_at", { ascending: false })
      .limit(30),
    photoPicker(),
    getOverrides().catch(() => ({})),
    leadPurchases(sb, l.id),
  ]);
  const o = (orderRes?.data ?? null) as unknown as OrderFull | null;

  const events: TgEvent[] = (
    (leadEvents.data ?? []) as {
      created_at: string;
      from_status: string | null;
      to_status: string;
      changed_by: string | null;
    }[]
  ).map((e) => ({
    at: e.created_at,
    kind: "lead",
    from: e.from_status,
    to: e.to_status,
    by: e.changed_by,
  }));
  if (o) {
    const { data: oe } = await sb
      .from("order_events")
      .select("created_at, from_status, to_status, changed_by")
      .eq("order_id", o.id)
      .order("created_at", { ascending: false })
      .limit(30);
    for (const e of (oe ?? []) as {
      created_at: string;
      from_status: string | null;
      to_status: string;
      changed_by: string | null;
    }[]) {
      events.push({
        at: e.created_at,
        kind: "order",
        from: e.from_status,
        to: e.to_status,
        by: e.changed_by,
      });
    }
    events.sort((a, b) => b.at.localeCompare(a.at));
  }

  // Склад заявки (для заявок без замовлення): правлений менеджером або з форми, ціни — з каталогу.
  const article =
    l.source === "blog-consult" && typeof attr.product === "string" ? attr.product : null;
  const items = isOrder ? [] : (readItems(l.items) ?? derivedItems(l.source, attr, ov));
  const lines: TgLine[] = items.map((it) => ({
    key: it.id,
    slug: it.slug,
    name: it.name,
    qty: it.qty,
    price: it.price,
    total: it.price === null ? null : it.price * it.qty,
    url: productPageUrl(it.slug),
    photo: photo(it.slug),
  }));
  const linesTotal = itemsTotal(items);

  const place = o
    ? [o.delivery_city, o.delivery_branch]
        .map((s) => (s ?? "").trim())
        .filter(Boolean)
        .join(", ") || null
    : null;

  return {
    lead: {
      id: l.id,
      number: l.lead_number,
      createdAt: l.created_at,
      name: l.name,
      phone: l.phone,
      email: l.email,
      source: l.source,
      locale: l.locale,
      status: l.status,
      manager: l.assigned_to,
      inProgressAt: l.in_progress_at,
      touches: await leadTouches(sb, l.id),
      next:
        l.next_action && l.next_action_at
          ? { kind: l.next_action, at: l.next_action_at, note: l.next_action_note }
          : null,
      // Поки склад не правили, чек у базі може бути порожнім — показуємо суму з каталогу.
      value: l.value_uah === null ? linesTotal : Number(l.value_uah),
      notes: l.notes,
      qualificationReason: l.qualification_reason,
      lossReason: l.loss_reason,
      lines,
      valueFromLines: linesTotal !== null,
      article,
      origin: originText(attr),
      income: l.income_uah === null ? null : Number(l.income_uah),
      wonAt: l.won_at,
      channel: l.source === "manual" ? (saleChannelOf(attr.channel) ?? "other") : null,
    },
    order: o
      ? {
          id: o.id,
          number: o.order_number,
          status: o.status,
          lines: [...(o.order_items ?? [])]
            .sort((a, b) => a.created_at.localeCompare(b.created_at))
            .map((it) => {
              const slug = slugFromProductId(it.product_id);
              return {
                key: it.id,
                slug: getProductBySlug(slug) ? slug : null,
                name: `${it.brand} ${it.model}`.trim(),
                qty: it.qty,
                price: Number(it.price_uah),
                total: Number(it.line_total_uah),
                url: productPageUrl(slug),
                photo: photo(slug),
              };
            }),
          subtotal: Number(o.subtotal_uah),
          shipping: Number(o.shipping_uah),
          discount: Number(o.discount_uah ?? 0),
          total: Number(o.total_uah),
          promoCode: o.promo_code,
          promoPercent: o.promo_percent,
          delivery: DELIVERY[o.delivery_method] ?? o.delivery_method,
          deliveryMethod: o.delivery_method,
          place,
          payment: paymentLabel(o.payment_method, o.delivery_method),
          flow: orderFlow(o.payment_method, o.delivery_method),
          comment: o.comment,
        }
      : null,
    events: events.slice(0, 40),
    purchases,
    go: goLinks(l.id),
    crmUrl: `${siteConfig.url}/admin/leads/${l.id}`,
  };
}

/** Закупки для клієнта. Збій (напр. таблиці ще немає) не ламає картку — блок просто порожній. */
async function leadPurchases(sb: Sb, leadId: string): Promise<TgLeadPurchase[]> {
  const { data, error } = await sb
    .from("purchases")
    .select("id, name, variant, qty, status, ordered_on, arrived_on")
    .eq("lead_id", leadId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error || !data) return [];
  return data.map((p) => ({
    id: p.id,
    name: p.name,
    variant: p.variant,
    qty: p.qty,
    status: p.status,
    orderedOn: p.ordered_on,
    arrivedOn: p.arrived_on,
  }));
}
