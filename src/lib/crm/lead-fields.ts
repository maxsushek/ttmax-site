// src/lib/crm/lead-fields.ts
// Поля заявки, які менеджер править руками: сума угоди, нотатки, причина (кваліфікації / втрати).
//
// ОДНА реалізація для CRM (/admin/leads/[id], server actions) і мини-застосунку в Telegram
// (/api/tg/leads/[id]): однакові перевірки й однаковий результат, хоч де б змінили.
// Статуси — окремо, у lib/telegram/crm.ts (setLeadStatus / setOrderStatus): там ще синхронізація
// із замовленням.
//
// Після збереження перемальовуємо картку заявки в чаті: у ній видно суму й нотатки, і вона не
// повинна показувати застарілі дані. Картку замовлення не чіпаємо — цих полів у ній немає.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { refreshLeadCard } from "@/lib/telegram/cards";
import type { Manager } from "./managers";

type Sb = SupabaseClient<Database>;
export type FieldResult = { ok: true } | { ok: false; error: string };

export const NOTES_MAX = 5000;
export const REASON_MAX = 500;
export const VALUE_MAX = 1_000_000_000;
/** Дохід із продажу (міграція 0016) — як обмеження leads_income_range у базі. */
export const INCOME_MAX = 1_000_000;

async function refreshPlainLeadCard(sb: Sb, leadId: string): Promise<void> {
  const { data } = await sb.from("leads").select("source").eq("id", leadId).maybeSingle();
  if ((data as { source: string } | null)?.source === "order") return;
  await refreshLeadCard(sb, leadId).catch(() => undefined);
}

export async function saveLeadNotes(sb: Sb, leadId: string, notes: string): Promise<FieldResult> {
  if (notes.length > NOTES_MAX) return { ok: false, error: "Занадто довгі нотатки" };
  const value = notes.trim().length === 0 ? null : notes;
  const { error } = await sb.from("leads").update({ notes: value }).eq("id", leadId);
  if (error) {
    console.error("saveLeadNotes failed:", error.code);
    return { ok: false, error: "Не вдалося зберегти нотатки" };
  }
  await refreshPlainLeadCard(sb, leadId);
  return { ok: true };
}

export async function saveLeadValue(
  sb: Sb,
  leadId: string,
  value: number | null,
): Promise<FieldResult> {
  if (value !== null && (!Number.isFinite(value) || value < 0 || value > VALUE_MAX)) {
    return { ok: false, error: "Невірна сума" };
  }
  const { error } = await sb.from("leads").update({ value_uah: value }).eq("id", leadId);
  if (error) {
    console.error("saveLeadValue failed:", error.code);
    return { ok: false, error: "Не вдалося зберегти суму" };
  }
  await refreshPlainLeadCard(sb, leadId);
  return { ok: true };
}

/**
 * Дохід із продажу (вкладка «Продажі»): вводить власник, буває відʼємним. У картці в чаті його
 * немає — картку не перемальовуємо.
 */
export async function saveLeadIncome(
  sb: Sb,
  leadId: string,
  income: number | null,
): Promise<FieldResult> {
  if (income !== null && (!Number.isInteger(income) || Math.abs(income) > INCOME_MAX)) {
    return { ok: false, error: "Невірна сума доходу" };
  }
  const { error } = await sb.from("leads").update({ income_uah: income }).eq("id", leadId);
  if (error) {
    console.error("saveLeadIncome failed:", error.code);
    return { ok: false, error: "Не вдалося зберегти дохід" };
  }
  return { ok: true };
}

/** Відповідальний за заявку (lib/crm/managers.ts). У картці в чаті його немає — не перемальовуємо. */
export async function saveLeadManager(sb: Sb, leadId: string, manager: Manager): Promise<FieldResult> {
  const { error } = await sb.from("leads").update({ assigned_to: manager }).eq("id", leadId);
  if (error) {
    console.error("saveLeadManager failed:", error.code);
    return { ok: false, error: "Не вдалося змінити відповідального" };
  }
  return { ok: true };
}

export type ReasonKind = "qualification" | "loss";

export async function saveLeadReason(
  sb: Sb,
  leadId: string,
  kind: ReasonKind,
  reason: string,
): Promise<FieldResult> {
  const value = reason.trim().length === 0 ? null : reason.trim().slice(0, REASON_MAX);
  const patch = kind === "qualification" ? { qualification_reason: value } : { loss_reason: value };
  const { error } = await sb.from("leads").update(patch).eq("id", leadId);
  if (error) {
    console.error("saveLeadReason failed:", error.code);
    return { ok: false, error: "Не вдалося зберегти причину" };
  }
  return { ok: true };
}
