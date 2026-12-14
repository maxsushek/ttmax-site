// src/lib/telegram/crm.ts
// Зміна статусів заявок і замовлень (з кнопок Telegram і з CRM) + перемальовування карток.
//
// Синхронізація в обидва боки:
//  • Telegram → база: setLeadStatus / setOrderStatus (ті самі тригери, що й у CRM: час етапу,
//    історія; в історію пишемо, хто натиснув);
//  • CRM → Telegram: після зміни в адмінці викликається syncAfterLeadChange.
// Замовлення і його копія в CRM (lead_number = order_number) тримаються в узгодженому стані.
// Вигляд карток і кнопок — lib/telegram/cards.ts.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, LeadStatus, OrderStatus } from "@/lib/supabase/types";
import {
  ORDER_TO_LEAD,
  leadAllowed,
  leadExits,
  leadToOrder,
  paymentMethodFor,
} from "@/lib/crm/status";
import { REASON_MAX } from "@/lib/crm/lead-fields";
import { settleLeadItems } from "@/lib/crm/lead-items";
import { refreshLeadCard, refreshOrderCard } from "./cards";

type Sb = SupabaseClient<Database>;

type LeadLite = { id: string; status: LeadStatus; source: string; lead_number: string };
type OrderLite = { id: string; status: OrderStatus; order_number: string };

async function getLead(sb: Sb, id: string): Promise<LeadLite | null> {
  const { data } = await sb
    .from("leads")
    .select("id, status, source, lead_number")
    .eq("id", id)
    .maybeSingle();
  return (data as unknown as LeadLite) ?? null;
}

async function getOrder(sb: Sb, by: { id?: string; number?: string }): Promise<OrderLite | null> {
  let q = sb.from("orders").select("id, status, order_number");
  q = by.id ? q.eq("id", by.id) : q.eq("order_number", by.number ?? "");
  const { data } = await q.maybeSingle();
  return (data as unknown as OrderLite) ?? null;
}

/** Хто змінив — в історію події (тригер пише 'system'; уточнюємо щойно створений запис). */
export async function signLeadEvent(sb: Sb, leadId: string, by: string): Promise<void> {
  const { data } = await sb
    .from("lead_events")
    .select("id")
    .eq("lead_id", leadId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (data)
    await sb
      .from("lead_events")
      .update({ changed_by: by.slice(0, 80) })
      .eq("id", (data as { id: string }).id);
}

async function signOrderEvent(sb: Sb, orderId: string, by: string): Promise<void> {
  const { data } = await sb
    .from("order_events")
    .select("id")
    .eq("order_id", orderId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (data)
    await sb
      .from("order_events")
      .update({ changed_by: by.slice(0, 80) })
      .eq("id", (data as { id: string }).id);
}

/** Статус заявки з Telegram. Для копії замовлення — міняє й саме замовлення. */
export async function setLeadStatus(
  sb: Sb,
  leadId: string,
  status: LeadStatus,
  by: string,
): Promise<boolean> {
  const l = await getLead(sb, leadId);
  if (!l) return false;
  // Ті самі правила, що й на кнопках: «Не викупив» не можна поставити заявці, з якою ще не говорили.
  if (!leadAllowed(l.status, status)) return false;
  if (l.status !== status) {
    const { error } = await sb.from("leads").update({ status }).eq("id", leadId);
    if (error) return false;
    await signLeadEvent(sb, leadId, by);
    // «Замовив» / «Купив» без чека → фіксуємо склад і суму з каталогу (інакше виручка — нуль).
    if (status === "in_progress" || status === "won")
      await settleLeadItems(sb, leadId).catch(() => undefined);
  }
  await syncAfterLeadChange(sb, leadId, by);
  return true;
}

/**
 * Закрити заявку («Не наш» / «Відмова» / «Не викупив») з причиною — без причини не закриваємо,
 * інакше немає статистики «чому втрачаємо». Наступний крок у закритої заявки не потрібен.
 */
export async function closeLead(
  sb: Sb,
  leadId: string,
  status: "lost" | "unqualified",
  reason: string,
  by: string,
): Promise<boolean> {
  const why = reason.trim().slice(0, REASON_MAX);
  if (!why) return false;
  const l = await getLead(sb, leadId);
  if (!l) return false;
  if (l.status !== status && !leadExits(l.status).some((e) => e.status === status)) return false;
  const { error } = await sb
    .from("leads")
    .update({ loss_reason: why, next_action: null, next_action_at: null, next_action_note: null })
    .eq("id", leadId);
  if (error) return false;
  return setLeadStatus(sb, leadId, status, by);
}

/** Статус замовлення з Telegram + його копії в CRM. */
export async function setOrderStatus(
  sb: Sb,
  orderId: string,
  status: OrderStatus,
  by: string,
): Promise<boolean> {
  const o = await getOrder(sb, { id: orderId });
  if (!o) return false;
  if (o.status !== status) {
    const { error } = await sb.from("orders").update({ status }).eq("id", orderId);
    if (error) return false;
    await signOrderEvent(sb, orderId, by);
  }
  const { data: mirror } = await sb
    .from("leads")
    .select("id, status")
    .eq("lead_number", o.order_number)
    .maybeSingle();
  const m = mirror as { id: string; status: LeadStatus } | null;
  if (m && m.status !== ORDER_TO_LEAD[status]) {
    const { error } = await sb
      .from("leads")
      .update({ status: ORDER_TO_LEAD[status] })
      .eq("id", m.id);
    if (!error) await signLeadEvent(sb, m.id, by);
  }
  await refreshOrderCard(sb, orderId);
  return true;
}

/**
 * Оплата замовлення: «при отриманні» (накладений платіж / на місці) ↔ «передоплата», про яку
 * менеджер домовився з клієнтом. Від цього залежать етапи замовлення (orderSteps) і кнопки
 * під карткою в чаті — тому картку перемальовуємо.
 */
export async function setOrderPayment(sb: Sb, orderId: string, prepaid: boolean): Promise<boolean> {
  const { data } = await sb
    .from("orders")
    .select("id, payment_method, delivery_method")
    .eq("id", orderId)
    .maybeSingle();
  const o = data as { id: string; payment_method: string; delivery_method: string } | null;
  if (!o) return false;
  const method = paymentMethodFor(prepaid, o.delivery_method);
  if (o.payment_method !== method) {
    const { error } = await sb.from("orders").update({ payment_method: method }).eq("id", orderId);
    if (error) return false;
  }
  await refreshOrderCard(sb, orderId);
  return true;
}

/**
 * Після зміни статусу заявки (з Telegram чи з CRM): якщо це копія замовлення — підтягнути
 * статус замовлення й перемалювати його картку; інакше — картку заявки.
 */
export async function syncAfterLeadChange(sb: Sb, leadId: string, by: string): Promise<void> {
  const l = await getLead(sb, leadId);
  if (!l) return;
  if (l.source === "order" && l.lead_number.startsWith("TT-")) {
    const o = await getOrder(sb, { number: l.lead_number });
    if (!o) return;
    const next = leadToOrder(l.status, o.status);
    if (next) {
      const { error } = await sb.from("orders").update({ status: next }).eq("id", o.id);
      if (!error) await signOrderEvent(sb, o.id, by);
    }
    await refreshOrderCard(sb, o.id);
  } else {
    await refreshLeadCard(sb, leadId);
  }
}
