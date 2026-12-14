"use server";

import { revalidatePath } from "next/cache";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentAdmin } from "@/lib/auth/admin";
import { closeLead, signLeadEvent, syncAfterLeadChange } from "@/lib/telegram/crm";
import { leadAllowed } from "@/lib/crm/status";
import { saveLeadNotes, saveLeadReason, saveLeadValue } from "@/lib/crm/lead-fields";
import type { LeadStatus } from "@/lib/supabase/types";

type ActionResult = { ok: true } | { ok: false; error: string };

const VALID_STATUSES: LeadStatus[] = [
  "new",
  "qualified",
  "unqualified",
  "contacted",
  "in_progress",
  "won",
  "lost",
];

async function getAuthedClient() {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return { ok: false as const, error: "Не авторизован" };
  }
  // Service role — admin already authenticated via getCurrentAdmin()
  const supabase = getSupabaseServerClient({ useServiceRole: true });
  if (!supabase) {
    return { ok: false as const, error: "Сервис недоступен" };
  }
  return { ok: true as const, admin, supabase };
}

function revalidate(leadId: string) {
  revalidatePath(`/admin/leads/${leadId}`);
  revalidatePath("/admin/leads");
}

// ─── STATUS ─────────────────────────────────────────────────────
export async function updateLeadStatusAction(
  leadId: string,
  status: LeadStatus
): Promise<ActionResult> {
  if (!leadId) return { ok: false, error: "Нет ID лида" };
  if (!VALID_STATUSES.includes(status)) {
    return { ok: false, error: "Неверный статус" };
  }

  const auth = await getAuthedClient();
  if (!auth.ok) return { ok: false, error: auth.error };

  // Ті самі правила етапів, що в боті й мини-застосунку (lib/crm/status.ts).
  const { data: cur } = await auth.supabase.from("leads").select("status").eq("id", leadId).maybeSingle();
  const from = (cur as { status: LeadStatus } | null)?.status;
  if (from && !leadAllowed(from, status)) {
    return { ok: false, error: "Этот статус недоступен на текущем этапе" };
  }

  const { error } = await auth.supabase
    .from("leads")
    .update({ status })
    .eq("id", leadId);

  if (error) {
    console.error("updateLeadStatus failed:", error.code);
    return { ok: false, error: "Не удалось обновить статус" };
  }

  // Історія: хто змінив; Telegram: перемалювати кнопки (і статус замовлення, якщо це його копія).
  const by = `${auth.admin.email} (CRM)`;
  await signLeadEvent(auth.supabase, leadId, by);
  await syncAfterLeadChange(auth.supabase, leadId, by);

  revalidate(leadId);
  return { ok: true };
}

// ─── NOTES ──────────────────────────────────────────────────────
export async function updateLeadNotesAction(
  leadId: string,
  notes: string
): Promise<ActionResult> {
  if (!leadId) return { ok: false, error: "Нет ID лида" };

  const auth = await getAuthedClient();
  if (!auth.ok) return { ok: false, error: auth.error };

  // Спільна логіка з мини-застосунком у Telegram (lib/crm/lead-fields.ts).
  const res = await saveLeadNotes(auth.supabase, leadId, notes);
  if (!res.ok) return { ok: false, error: "Не удалось сохранить заметки" };

  revalidate(leadId);
  return { ok: true };
}

// ─── VALUE ──────────────────────────────────────────────────────
export async function updateLeadValueAction(
  leadId: string,
  value: number | null
): Promise<ActionResult> {
  if (!leadId) return { ok: false, error: "Нет ID лида" };
  if (value !== null) {
    if (!Number.isFinite(value) || value < 0 || value > 1_000_000_000) {
      return { ok: false, error: "Неверная сумма" };
    }
  }

  const auth = await getAuthedClient();
  if (!auth.ok) return { ok: false, error: auth.error };

  const res = await saveLeadValue(auth.supabase, leadId, value);
  if (!res.ok) return { ok: false, error: "Не удалось сохранить сумму" };

  revalidate(leadId);
  return { ok: true };
}

// ─── QUALIFICATION REASON ───────────────────────────────────────
export async function updateLeadQualificationReasonAction(
  leadId: string,
  reason: string
): Promise<ActionResult> {
  if (!leadId) return { ok: false, error: "Нет ID лида" };

  const auth = await getAuthedClient();
  if (!auth.ok) return { ok: false, error: auth.error };

  const res = await saveLeadReason(auth.supabase, leadId, "qualification", reason);
  if (!res.ok) return { ok: false, error: "Не удалось сохранить причину" };

  revalidate(leadId);
  return { ok: true };
}

// ─── LOSS REASON ────────────────────────────────────────────────
export async function updateLeadLossReasonAction(
  leadId: string,
  reason: string
): Promise<ActionResult> {
  if (!leadId) return { ok: false, error: "Нет ID лида" };

  const auth = await getAuthedClient();
  if (!auth.ok) return { ok: false, error: auth.error };

  const res = await saveLeadReason(auth.supabase, leadId, "loss", reason);
  if (!res.ok) return { ok: false, error: "Не удалось сохранить причину" };

  revalidate(leadId);
  return { ok: true };
}

/** Закрити заявку з причиною — та сама функція, що в боті й мини-застосунку. */
export async function closeLeadAction(
  leadId: string,
  status: "lost" | "unqualified",
  reason: string
): Promise<ActionResult> {
  if (!leadId || !reason.trim()) return { ok: false, error: "Укажи причину" };
  const auth = await getAuthedClient();
  if (!auth.ok) return { ok: false, error: auth.error };
  const done = await closeLead(auth.supabase, leadId, status, reason, `${auth.admin.email} (CRM)`);
  if (!done) return { ok: false, error: "Не удалось закрыть — статус уже изменился" };
  revalidate(leadId);
  return { ok: true };
}
