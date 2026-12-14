// Наступний крок і спроби звʼязку — лише показ: планують і записують у Telegram (мини-застосунок, кнопки під заявкою).
import type { LeadStatus, LeadTouchRow, NextAction } from "@/lib/supabase/types";
import { MAX_ATTEMPTS, attemptsSinceContact } from "@/lib/crm/cadence";
import { CHANNEL_RU, OUTCOME_RU } from "./timeline";

const KIND_RU: Record<NextAction, string> = { call: "Позвонить", message: "Написать", postpone: "Отложено до" };

function kyiv(iso: string): string {
  return new Date(iso).toLocaleString("ru-RU", {
    timeZone: "Europe/Kyiv",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function NextStepCard({
  status,
  kind,
  at,
  note,
  touches,
}: {
  status: LeadStatus;
  kind: NextAction | null;
  at: string | null;
  note: string | null;
  touches: LeadTouchRow[];
}) {
  const closed = status === "won" || status === "lost" || status === "unqualified";
  if (closed && touches.length === 0) return null;
  const attempts = attemptsSinceContact(touches.map((t) => ({ channel: t.channel, outcome: t.outcome, at: t.created_at })));
  const last = touches[0];
  const late = at ? Date.parse(at) < Date.now() : false;
  const color = !kind || !at ? "#FFA502" : late ? "#FF6B81" : "#aaa";

  return (
    <div className="bg-[#0E1117] border border-white/[0.06] rounded-2xl px-4 py-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="text-[10px] font-bold tracking-[0.16em] uppercase text-[#666]">Следующий шаг</div>
        {status === "new" && attempts > 0 && (
          <span className="text-[11px] text-[#888]" style={{ fontFamily: "'Barlow',sans-serif" }}>
            Попыток без ответа: {attempts} из {MAX_ATTEMPTS}
          </span>
        )}
      </div>
      {!closed && (
        <div className="mt-2 text-[14px] font-bold" style={{ color }}>
          {kind && at ? `${KIND_RU[kind]} ${kyiv(at)}${late ? " · просрочено" : ""}` : "Не запланирован"}
          {note && <span className="ml-2 font-normal text-[#888]">— {note}</span>}
        </div>
      )}
      {last && (
        <div className="mt-1.5 text-[12px] text-[#666]" style={{ fontFamily: "'Barlow',sans-serif" }}>
          Последний контакт: {CHANNEL_RU[last.channel]} · {OUTCOME_RU[last.outcome].label.toLowerCase()} · {kyiv(last.created_at)}
        </div>
      )}
      {!closed && (
        <div className="mt-1.5 text-[11px] text-[#444]" style={{ fontFamily: "'Barlow',sans-serif" }}>
          Планировать и отмечать звонки — в Telegram (CRM-приложение или кнопки под заявкой).
        </div>
      )}
    </div>
  );
}
