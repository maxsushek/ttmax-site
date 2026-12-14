// src/lib/crm/touches.ts
// Журнал контактів і наступний крок — запис у базу (сервер: мини-застосунок і бот).
// Правила й ритм спроб — lib/crm/cadence.ts (спільні з екраном).
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Database,
  LeadStatus,
  NextAction,
  TouchChannel,
  TouchOutcome,
} from "@/lib/supabase/types";
import { CONNECTED, attemptsSinceContact, suggestNext, type TouchLite } from "./cadence";
import { setLeadStatus } from "@/lib/telegram/crm";
import { refreshLeadCard } from "@/lib/telegram/cards";

type Sb = SupabaseClient<Database>;

export const TOUCH_NOTE_MAX = 500;
export const NEXT_NOTE_MAX = 300;

/** Останні записи журналу заявки (новіші першими). */
export async function leadTouches(
  sb: Sb,
  leadId: string,
  limit = 50,
): Promise<(TouchLite & { by: string | null; note: string | null })[]> {
  const { data } = await sb
    .from("lead_touches")
    .select("channel, outcome, created_at, changed_by, note")
    .eq("lead_id", leadId)
    .order("created_at", { ascending: false })
    .limit(limit);
  return (
    (data ?? []) as {
      channel: TouchChannel;
      outcome: TouchOutcome;
      created_at: string;
      changed_by: string | null;
      note: string | null;
    }[]
  ).map((t) => ({
    channel: t.channel,
    outcome: t.outcome,
    at: t.created_at,
    by: t.changed_by,
    note: t.note,
  }));
}

/** Наступний крок: що й коли; null — прибрати (напр. заявку закрили). */
export async function setNextAction(
  sb: Sb,
  leadId: string,
  kind: NextAction | null,
  at: string | null,
  note: string | null = null,
): Promise<boolean> {
  const patch =
    kind && at
      ? {
          next_action: kind,
          next_action_at: at,
          next_action_note: note?.trim().slice(0, NEXT_NOTE_MAX) || null,
        }
      : { next_action: null, next_action_at: null, next_action_note: null };
  const { error } = await sb.from("leads").update(patch).eq("id", leadId);
  return !error;
}

/**
 * Записати дзвінок чи повідомлення. Після розмови / відповіді клієнта заявка з «Новий»
 * переходить у «Звʼязались» сама (замовлень із сайту це не стосується — у них свої етапи).
 * next: undefined — поставити наступний крок за ритмом (suggestNext); null — без кроку.
 * Повертає номер спроби (для підказки «Спроба 3 з 6»).
 */
export async function addTouch(
  sb: Sb,
  leadId: string,
  t: { channel: TouchChannel; outcome: TouchOutcome; note?: string | null },
  by: string,
  next?: { kind: NextAction; at: string; note?: string | null } | null,
): Promise<{ ok: boolean; attempts: number; next: { kind: NextAction; at: string } | null }> {
  const { data: lead } = await sb
    .from("leads")
    .select("id, status, source")
    .eq("id", leadId)
    .maybeSingle();
  const l = lead as { id: string; status: LeadStatus; source: string } | null;
  if (!l) return { ok: false, attempts: 0, next: null };

  const { error } = await sb.from("lead_touches").insert({
    lead_id: leadId,
    channel: t.channel,
    outcome: t.outcome,
    changed_by: by,
    note: t.note?.trim().slice(0, TOUCH_NOTE_MAX) || null,
  });
  if (error) return { ok: false, attempts: 0, next: null };

  const touches = await leadTouches(sb, leadId, 30);
  const attempts = attemptsSinceContact(touches);

  let step: { kind: NextAction; at: string; note?: string | null } | null = null;
  if (next === undefined) {
    const s = suggestNext(t.outcome, attempts, Date.now());
    step = s ? { kind: s.kind, at: new Date(s.at).toISOString() } : null;
  } else step = next;
  const closed = l.status === "won" || l.status === "lost" || l.status === "unqualified";
  if (!closed)
    await setNextAction(sb, leadId, step?.kind ?? null, step?.at ?? null, step?.note ?? null);

  if (CONNECTED.includes(t.outcome) && l.status === "new" && l.source !== "order") {
    await setLeadStatus(sb, leadId, "contacted", by); // перемальовує картку в чаті
  } else {
    await refreshLeadCard(sb, leadId);
  }
  return { ok: true, attempts, next: closed ? null : step };
}
