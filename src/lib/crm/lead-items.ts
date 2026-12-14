// src/lib/crm/lead-items.ts — склад заявки: що бере клієнт, скільки й по чому. Чек = сума позицій.
//
// ОДНА реалізація для мини-застосунку в Telegram і форми на сайті (api/leads), як lead-fields.ts.
//  • Заявка (швидке замовлення, кошик, консультація) — склад у leads.items (міграція 0015).
//    Поки його не правили (null), склад береться з форми: товар або кошик, ціни — з каталогу.
//  • Копія замовлення (source = "order") — правимо саме замовлення: order_items і суми в orders,
//    щоб картка в чаті, CRM і сума до оплати показували одне й те саме.
// Після зміни чек (leads.value_uah) перераховується, а картка в чаті перемальовується.
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, LeadItem } from "@/lib/supabase/types";
import { getProductBySlug } from "@/data/catalog";
import { getOverrides } from "@/lib/catalog/overrides";
import { computeShipping } from "@/lib/checkout/shipping";
import { getContact } from "@/lib/contact/get";
import { refreshLeadCard, refreshOrderCard } from "@/lib/telegram/cards";
import type { DeliveryMethod } from "@/lib/supabase/types";
import { ITEMS_MAX, ITEM_NAME_MAX, derivedItems, itemsTotal, readItems } from "./items";

export { ITEMS_MAX, ITEM_NAME_MAX, ITEM_PRICE_MAX, ITEM_QTY_MAX } from "./items";

type Sb = SupabaseClient<Database>;
export type ItemResult = { ok: true } | { ok: false; error: string };

export type ItemEdit =
  | { op: "add"; slug: string | null; name: string; qty: number; price: number | null }
  | { op: "update"; key: string; qty: number; price: number | null }
  | { op: "remove"; key: string };

const newId = () => randomUUID().replace(/-/g, "").slice(0, 10);

/** Нова позиція: чужий slug (не з каталогу) — null, назва обрізана. Спільне з новим продажем. */
export function newLeadItem(
  slug: string | null,
  name: string,
  qty: number,
  price: number | null,
): LeadItem {
  return {
    id: newId(),
    slug: slug && getProductBySlug(slug) ? slug : null,
    name: name.trim().slice(0, ITEM_NAME_MAX),
    qty,
    price,
  };
}

function applyEdit(items: LeadItem[], e: ItemEdit): LeadItem[] | string {
  if (e.op === "add") {
    if (items.length >= ITEMS_MAX) return `Не більше ${ITEMS_MAX} позицій`;
    return [...items, newLeadItem(e.slug, e.name, e.qty, e.price)];
  }
  if (!items.some((i) => i.id === e.key)) return "Позицію не знайдено — оновіть картку";
  if (e.op === "remove") return items.filter((i) => i.id !== e.key);
  return items.map((i) => (i.id === e.key ? { ...i, qty: e.qty, price: e.price } : i));
}

export async function editLeadItems(sb: Sb, leadId: string, edit: ItemEdit): Promise<ItemResult> {
  if (edit.op === "add" && !edit.name.trim()) return { ok: false, error: "Вкажіть назву товару" };
  const { data } = await sb
    .from("leads")
    .select("id, source, lead_number, attribution, items")
    .eq("id", leadId)
    .maybeSingle();
  const l = data as {
    id: string;
    source: string;
    lead_number: string;
    attribution: Record<string, unknown> | null;
    items: unknown;
  } | null;
  if (!l) return { ok: false, error: "Заявку не знайдено" };
  if (l.source === "order") return editOrderItems(sb, l.lead_number, edit);

  const ov = await getOverrides().catch(() => ({}));
  const base = readItems(l.items) ?? derivedItems(l.source, l.attribution, ov);
  const next = applyEdit(base, edit);
  if (typeof next === "string") return { ok: false, error: next };
  // Чек = сума позицій із ціною. Якщо цін немає й не було — суму, вписану руками
  // (консультація), не чіпаємо; якщо останню позицію з ціною прибрали — чек обнуляємо.
  const total = itemsTotal(next);
  const value =
    total !== null ? { value_uah: total } : itemsTotal(base) !== null ? { value_uah: null } : {};
  const { error } = await sb
    .from("leads")
    .update({ items: next, ...value })
    .eq("id", leadId);
  if (error) {
    console.error("editLeadItems failed:", error.code);
    return { ok: false, error: "Не вдалося зберегти товари" };
  }
  await refreshLeadCard(sb, leadId).catch(() => undefined);
  return { ok: true };
}

/**
 * Перед «Замовив» / «Купив»: якщо склад ще не правили й чека немає — фіксуємо його з каталогу.
 * Інакше заявка зі швидкого замовлення пішла б у виручку з нулем.
 */
export async function settleLeadItems(sb: Sb, leadId: string): Promise<void> {
  const { data } = await sb
    .from("leads")
    .select("source, attribution, items, value_uah")
    .eq("id", leadId)
    .maybeSingle();
  const l = data as {
    source: string;
    attribution: Record<string, unknown> | null;
    items: unknown;
    value_uah: number | null;
  } | null;
  if (!l || l.source === "order" || l.items != null || l.value_uah != null) return;
  const items = derivedItems(l.source, l.attribution, await getOverrides().catch(() => ({})));
  const total = itemsTotal(items);
  if (!items.length || total === null) return;
  await sb.from("leads").update({ items, value_uah: total }).eq("id", leadId);
}

/* ---------------- Замовлення ---------------- */

type OrderForEdit = {
  id: string;
  status: string;
  delivery_method: DeliveryMethod;
  discount_uah: number | null;
  shipping_uah: number;
  order_items: { id: string; qty: number; line_total_uah: number }[] | null;
};

const money = (n: number) => Math.round(n * 100) / 100;

async function editOrderItems(sb: Sb, orderNumber: string, e: ItemEdit): Promise<ItemResult> {
  const { data } = await sb
    .from("orders")
    .select(
      "id, status, delivery_method, discount_uah, shipping_uah, order_items(id, qty, line_total_uah)",
    )
    .eq("order_number", orderNumber)
    .maybeSingle();
  const o = data as unknown as OrderForEdit | null;
  if (!o) return { ok: false, error: "Замовлення не знайдено" };
  if (o.status === "cancelled" || o.status === "refunded")
    return { ok: false, error: "Замовлення скасоване" };
  const items = o.order_items ?? [];

  if (e.op !== "add" && !items.some((i) => i.id === e.key))
    return { ok: false, error: "Позицію не знайдено — оновіть картку" };
  if (e.op !== "remove" && e.price === null)
    return { ok: false, error: "Вкажіть ціну — вона йде в суму до оплати" };

  let res: { error: { code?: string } | null };
  if (e.op === "add") {
    if (items.length >= ITEMS_MAX) return { ok: false, error: `Не більше ${ITEMS_MAX} позицій` };
    const slug = e.slug && getProductBySlug(e.slug) ? e.slug : null;
    const price = e.price ?? 0;
    res = await sb.from("order_items").insert({
      order_id: o.id,
      // Без варіанта: товщину, колір чи розмір менеджер пише в назві.
      product_id: slug ?? "manual",
      brand: "",
      model: e.name.trim().slice(0, ITEM_NAME_MAX),
      price_uah: price,
      qty: e.qty,
      line_total_uah: money(price * e.qty),
    });
  } else if (e.op === "update") {
    const price = e.price ?? 0;
    res = await sb
      .from("order_items")
      .update({ qty: e.qty, price_uah: price, line_total_uah: money(price * e.qty) })
      .eq("id", e.key)
      .eq("order_id", o.id);
  } else {
    if (items.length <= 1)
      return {
        ok: false,
        error: "Це остання позиція. Щоб скасувати замовлення, змініть його етап",
      };
    res = await sb.from("order_items").delete().eq("id", e.key).eq("order_id", o.id);
  }
  if (res.error) {
    console.error("editOrderItems failed:", res.error.code);
    return { ok: false, error: "Не вдалося зберегти товари" };
  }

  // Суми — як при оформленні (api/orders): доставка за тим самим порогом, від суми до знижки.
  const { data: fresh } = await sb
    .from("order_items")
    .select("qty, line_total_uah")
    .eq("order_id", o.id);
  const rows = (fresh ?? []) as { qty: number; line_total_uah: number }[];
  const subtotal = money(rows.reduce((s, r) => s + Number(r.line_total_uah), 0));
  // Налаштування доставки недоступні — лишаємо доставку як була, аби не зіпсувати суму.
  const contact = await getContact().catch(() => null);
  const shipping = contact
    ? computeShipping({
        method: o.delivery_method,
        subtotal,
        freeShippingThreshold: contact.freeShippingThreshold,
        shippingFee: contact.shippingFee,
        ukrposhtaFee: contact.ukrposhtaFee,
      })
    : Number(o.shipping_uah);
  // Знижку за промокодом лишаємо в гривнях, як була (не більша за товари).
  const discount = Math.min(Number(o.discount_uah ?? 0), subtotal);
  const total = money(subtotal - discount + shipping);
  const { error } = await sb
    .from("orders")
    .update({
      subtotal_uah: subtotal,
      shipping_uah: shipping,
      discount_uah: discount,
      total_uah: total,
      items_count: rows.reduce((s, r) => s + r.qty, 0),
    })
    .eq("id", o.id);
  if (error) {
    console.error("editOrderItems totals failed:", error.code);
    return { ok: false, error: "Товар збережено, а суму — ні. Оновіть картку" };
  }
  await sb.from("leads").update({ value_uah: total }).eq("lead_number", orderNumber);
  await refreshOrderCard(sb, o.id).catch(() => undefined);
  return { ok: true };
}
