import type {
  LeadEventRow,
  LeadStatus,
  LeadTouchRow,
  TouchChannel,
  TouchOutcome,
} from "@/lib/supabase/types";

type Props = {
  events: LeadEventRow[];
  /** Журнал контактів (дзвінки й повідомлення) — в одній стрічці з етапами. */
  touches?: LeadTouchRow[];
};

export const CHANNEL_RU: Record<TouchChannel, string> = {
  call: "Звонок",
  whatsapp: "WhatsApp",
  viber: "Viber",
  telegram: "Telegram",
  sms: "SMS",
};

export const OUTCOME_RU: Record<TouchOutcome, { label: string; color: string }> = {
  talked: { label: "Поговорили", color: "#2ED573" },
  replied: { label: "Клиент ответил", color: "#2ED573" },
  callback: { label: "Просил перезвонить", color: "#FFA502" },
  sent: { label: "Написали", color: "#54A0FF" },
  no_answer: { label: "Не взял", color: "#777" },
  declined: { label: "Сбросил", color: "#777" },
  unreachable: { label: "Недоступен", color: "#777" },
};

const STATUS_META: Record<LeadStatus, { label: string; color: string; icon: string }> = {
  new: { label: "Новый", color: "#888", icon: "○" },
  contacted: { label: "Контакт", color: "#A29BFE", icon: "📞" },
  qualified: { label: "Квалифицирован", color: "#54A0FF", icon: "✓" },
  in_progress: { label: "В работе", color: "#FFA502", icon: "⚡" },
  won: { label: "Купил", color: "#2ED573", icon: "🎉" },
  unqualified: { label: "Не квалиф.", color: "#666", icon: "—" },
  lost: { label: "Потерян", color: "#FF6B81", icon: "✕" },
};

function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  const diffH = Math.floor(diffMs / 3_600_000);
  const diffD = Math.floor(diffMs / 86_400_000);

  if (diffMin < 1) return "только что";
  if (diffMin < 60) return `${diffMin} мин назад`;
  if (diffH < 24) return `${diffH} ч назад`;
  if (diffD < 7) return `${diffD} дн назад`;

  return date.toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "short",
    year: diffD > 365 ? "numeric" : undefined,
  });
}

function formatExactTime(iso: string): string {
  return new Date(iso).toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function Timeline({ events, touches = [] }: Props) {
  if (events.length === 0 && touches.length === 0) {
    return (
      <div className="rounded-2xl border border-white/[0.06] bg-[#0E1117] p-6 text-center">
        <div className="mb-2 text-2xl opacity-40">⏱</div>
        <div className="text-[13px] text-[#555]" style={{ fontFamily: "'Barlow',sans-serif" }}>
          События пока отсутствуют
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-[#0E1117]">
      <div className="flex items-center justify-between border-b border-white/[0.04] px-4 py-3">
        <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#666]">
          История изменений
        </div>
        <span className="text-[11px] text-[#444]" style={{ fontFamily: "'Barlow',sans-serif" }}>
          {events.length + touches.length}{" "}
          {events.length + touches.length === 1 ? "событие" : "событий"}
        </span>
      </div>

      <div className="relative px-4 py-4">
        {/* Vertical line */}
        <div className="absolute bottom-6 left-[28px] top-6 w-px bg-white/[0.06]" />

        <div className="space-y-4">
          {[
            ...events.map((e) => ({ at: e.created_at, event: e, touch: null })),
            ...touches.map((t) => ({ at: t.created_at, event: null, touch: t })),
          ]
            .sort((a, b) => b.at.localeCompare(a.at))
            .map(({ event, touch }, idx) => {
              if (touch) {
                // «Недоступен» у месенджері = номера там немає (lib/crm/cadence.ts → noMessenger).
                const o =
                  touch.channel !== "call" && touch.outcome === "unreachable"
                    ? { ...OUTCOME_RU.unreachable, label: "Номера нет" }
                    : OUTCOME_RU[touch.outcome];
                return (
                  <div key={`t:${touch.id}`} className="relative flex gap-3">
                    <div
                      className="relative z-10 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full border-2 text-[11px]"
                      style={{ background: "#0E1117", borderColor: o.color, color: o.color }}
                    >
                      {touch.channel === "call" ? "☎" : "✉"}
                    </div>
                    <div className="min-w-0 flex-1 pt-0.5">
                      <span
                        className="text-[12px]"
                        style={{ fontFamily: "'Barlow',sans-serif", color: "#aaa" }}
                      >
                        {CHANNEL_RU[touch.channel]} <span className="mx-1 text-[#444]">·</span>
                        <span className="font-bold" style={{ color: o.color }}>
                          {o.label}
                        </span>
                      </span>
                      {touch.note && (
                        <div
                          className="mt-1 text-[12px] leading-relaxed text-[#888]"
                          style={{ fontFamily: "'Barlow',sans-serif" }}
                        >
                          &laquo;{touch.note}&raquo;
                        </div>
                      )}
                      <div className="mt-1 flex items-center gap-2">
                        <span
                          className="text-[11px] text-[#555]"
                          style={{ fontFamily: "'Barlow',sans-serif" }}
                          title={formatExactTime(touch.created_at)}
                        >
                          {formatRelativeTime(touch.created_at)}
                        </span>
                        {touch.changed_by && (
                          <>
                            <span className="text-[10px] text-[#333]">·</span>
                            <span
                              className="truncate text-[11px] text-[#555]"
                              style={{ fontFamily: "'Barlow',sans-serif" }}
                            >
                              {touch.changed_by}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              }
              if (!event) return null;
              const toMeta = STATUS_META[event.to_status];
              const fromMeta = event.from_status ? STATUS_META[event.from_status] : null;
              const isFirst = idx === 0;

              return (
                <div key={event.id} className="relative flex gap-3">
                  {/* Dot */}
                  <div
                    className="relative z-10 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full border-2 text-[12px]"
                    style={{
                      background: "#0E1117",
                      borderColor: toMeta.color,
                      color: toMeta.color,
                      boxShadow: isFirst ? `0 0 0 4px ${toMeta.color}1a` : undefined,
                    }}
                  >
                    {toMeta.icon}
                  </div>

                  {/* Content */}
                  <div className="min-w-0 flex-1 pt-0.5">
                    <div className="flex flex-wrap items-baseline gap-2">
                      {fromMeta ? (
                        <span
                          className="text-[12px]"
                          style={{ fontFamily: "'Barlow',sans-serif", color: "#aaa" }}
                        >
                          <span style={{ color: fromMeta.color }}>{fromMeta.label}</span>
                          <span className="mx-1.5 text-[#444]">→</span>
                          <span className="font-bold" style={{ color: toMeta.color }}>
                            {toMeta.label}
                          </span>
                        </span>
                      ) : (
                        <span className="text-[12px] font-bold" style={{ color: toMeta.color }}>
                          Создан: {toMeta.label}
                        </span>
                      )}
                    </div>

                    {event.reason && (
                      <div
                        className="mt-1 text-[12px] leading-relaxed text-[#888]"
                        style={{ fontFamily: "'Barlow',sans-serif" }}
                      >
                        &laquo;{event.reason}&raquo;
                      </div>
                    )}

                    <div className="mt-1 flex items-center gap-2">
                      <span
                        className="text-[11px] text-[#555]"
                        style={{ fontFamily: "'Barlow',sans-serif" }}
                        title={formatExactTime(event.created_at)}
                      >
                        {formatRelativeTime(event.created_at)}
                      </span>
                      {event.changed_by && (
                        <>
                          <span className="text-[10px] text-[#333]">·</span>
                          <span
                            className="truncate text-[11px] text-[#555]"
                            style={{ fontFamily: "'Barlow',sans-serif" }}
                          >
                            {event.changed_by}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}
