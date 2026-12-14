// src/lib/tg-app/data.ts
// Вибірки для мини-застосунку CRM у Telegram. Читаємо ті самі таблиці, що й CRM
// (leads, lead_events, orders, order_items, order_events), — тому все, що змінили в CRM
// чи кнопками в чаті, тут видно одразу після оновлення екрана.
//
// ⚠️ Список свідомо вузький (без attribution цілком): екран опитує його кожні 30 с, поки
// відкритий, а egress Supabase на Free — 5 ГБ на місяць.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, LeadStatus, NextAction, OrderStatus, TouchChannel, TouchOutcome } from "@/lib/supabase/types";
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
import type { TgEvent, TgLeadDetail, TgLeadItem, TgLine } from "./types";

type Sb = SupabaseClient<Database>;

const LIST_LIMIT = 150;

type CartItem = { slug: string; name: string; qty: number };

function cartItems(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((i): i is CartItem => {
    const o = i as Record<string, unknown>;
    return typeof o?.slug === "string" && typeof o?.name === "string" && typeof o?.qty === "number";
  });
}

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
  product: string | null;
  cart: unknown;
};

type OrderLite = {
  order_number: string;
  status: OrderStatus;
  total_uah: number;
  payment_method: string;
  delivery_method: string;
  order_items: { brand: string; model: string; qty: number }[] | null;
};

export async function listLeads(sb: Sb): Promise<TgLeadItem[]> {
  const { data, error } = await sb
    .from("leads")
    .select(
      "id, lead_number, created_at, won_at, in_progress_at, next_action, next_action_at, next_action_note, name, phone, source, status, value_uah, product:attribution->>product, cart:attribution->cart_items",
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
      .select("order_number, status, total_uah, payment_method, delivery_method, order_items(brand, model, qty)")
      .in("order_number", nums);
    for (const o of (od ?? []) as unknown as OrderLite[]) orders.set(o.order_number, o);
  }

  // Журнал контактів для лічильника спроб — лише потрібні колонки (egress Supabase Free).
  const touches = new Map<string, TouchLite[]>();
  if (rows.length) {
    const { data: td } = await sb
      .from("lead_touches")
      .select("lead_id, channel, outcome, created_at")
      .in("lead_id", rows.map((r) => r.id))
      .order("created_at", { ascending: false })
      .limit(2000);
    for (const t of (td ?? []) as { lead_id: string; channel: TouchChannel; outcome: TouchOutcome; created_at: string }[]) {
      const list = touches.get(t.lead_id) ?? [];
      list.push({ channel: t.channel, outcome: t.outcome, at: t.created_at });
      touches.set(t.lead_id, list);
    }
  }

  return rows.map((r) => {
    const o = r.source === "order" ? orders.get(r.lead_number) : undefined;
    const ts = touchSummary(touches.get(r.id) ?? []);
    let what: string | null = r.product ?? null;
    let more = 0;
    if (o?.order_items?.length) {
      const first = o.order_items[0]!;
      what = `${first.brand} ${first.model}${first.qty > 1 ? ` ×${first.qty}` : ""}`;
      more = o.order_items.length - 1;
    } else if (r.source === "cart-quick-order") {
      const items = cartItems(r.cart);
      if (items.length) {
        what = `${items[0]!.name}${items[0]!.qty > 1 ? ` ×${items[0]!.qty}` : ""}`;
        more = items.length - 1;
      }
    }
    return {
      id: r.id,
      number: r.lead_number,
      createdAt: r.created_at,
      wonAt: r.won_at,
      inProgressAt: r.in_progress_at,
      attempts: ts.attempts,
      lastTouch: ts.last,
      next: r.next_action && r.next_action_at ? { kind: r.next_action, at: r.next_action_at, note: r.next_action_note } : null,
      callUrl: goUrl(r.id, "call"),
      name: r.name,
      phone: r.phone,
      source: r.source,
      status: r.status,
      value: o ? Number(o.total_uah) : r.value_uah === null ? null : Number(r.value_uah),
      what,
      more,
      order: o
        ? { status: o.status, total: Number(o.total_uah), flow: orderFlow(o.payment_method, o.delivery_method) }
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
  notes: string | null;
  qualification_reason: string | null;
  loss_reason: string | null;
  attribution: Record<string, unknown> | null;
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
  order_items: { product_id: string; brand: string; model: string; qty: number; line_total_uah: number }[] | null;
};

const LEAD_COLS =
  "id, lead_number, created_at, name, phone, email, source, locale, status, in_progress_at, next_action, next_action_at, next_action_note, value_uah, notes, qualification_reason, loss_reason, attribution";
// ⚠️ promo_* і discount_uah — міграція 0012 (уже на проді, див. ORDER_COLS у lib/telegram/cards.ts).
const ORDER_COLS =
  "id, order_number, status, subtotal_uah, shipping_uah, total_uah, discount_uah, promo_code, promo_percent, delivery_method, delivery_city, delivery_branch, payment_method, comment, order_items(product_id, brand, model, qty, line_total_uah)";

type Photo = (slug: string | null) => string | null;

/** Мініатюра товару (головне фото з адмінки). Фото — зручність: збій кешу не ламає картку. */
async function photoPicker(): Promise<Photo> {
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
  const [orderRes, leadEvents, photo] = await Promise.all([
    isOrder ? sb.from("orders").select(ORDER_COLS).eq("order_number", l.lead_number).maybeSingle() : null,
    sb
      .from("lead_events")
      .select("created_at, from_status, to_status, changed_by")
      .eq("lead_id", l.id)
      .order("created_at", { ascending: false })
      .limit(30),
    photoPicker(),
  ]);
  const o = (orderRes?.data ?? null) as unknown as OrderFull | null;

  const events: TgEvent[] = (
    (leadEvents.data ?? []) as { created_at: string; from_status: string | null; to_status: string; changed_by: string | null }[]
  ).map((e) => ({ at: e.created_at, kind: "lead", from: e.from_status, to: e.to_status, by: e.changed_by }));
  if (o) {
    const { data: oe } = await sb
      .from("order_events")
      .select("created_at, from_status, to_status, changed_by")
      .eq("order_id", o.id)
      .order("created_at", { ascending: false })
      .limit(30);
    for (const e of (oe ?? []) as { created_at: string; from_status: string | null; to_status: string; changed_by: string | null }[]) {
      events.push({ at: e.created_at, kind: "order", from: e.from_status, to: e.to_status, by: e.changed_by });
    }
    events.sort((a, b) => b.at.localeCompare(a.at));
  }

  // Що хоче клієнт (для заявок без замовлення).
  const lines: TgLine[] = [];
  const productName = typeof attr.product === "string" ? attr.product : null;
  const productSlug = typeof attr.productSlug === "string" ? attr.productSlug : null;
  const article = l.source === "blog-consult" ? productName : null;
  if (l.source === "cart-quick-order") {
    for (const it of cartItems(attr.cart_items)) {
      lines.push({ name: it.name, qty: it.qty, total: null, url: productPageUrl(it.slug), photo: photo(it.slug) });
    }
  } else if (!article && (productSlug || productName)) {
    const p = productSlug ? getProductBySlug(productSlug) : undefined;
    lines.push({
      name: productName ?? p?.name.ua ?? productSlug ?? "",
      qty: 1,
      total: null,
      url: productPageUrl(productSlug),
      photo: photo(productSlug),
    });
  }

  const place = o
    ? [o.delivery_city, o.delivery_branch].map((s) => (s ?? "").trim()).filter(Boolean).join(", ") || null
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
      inProgressAt: l.in_progress_at,
      touches: await leadTouches(sb, l.id),
      next: l.next_action && l.next_action_at ? { kind: l.next_action, at: l.next_action_at, note: l.next_action_note } : null,
      value: l.value_uah === null ? null : Number(l.value_uah),
      notes: l.notes,
      qualificationReason: l.qualification_reason,
      lossReason: l.loss_reason,
      lines,
      article,
      origin: originText(attr),
    },
    order: o
      ? {
          id: o.id,
          number: o.order_number,
          status: o.status,
          lines: (o.order_items ?? []).map((it) => {
            const slug = slugFromProductId(it.product_id);
            return {
              name: `${it.brand} ${it.model}`,
              qty: it.qty,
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
    go: goLinks(l.id),
    crmUrl: `${siteConfig.url}/admin/leads/${l.id}`,
  };
}
