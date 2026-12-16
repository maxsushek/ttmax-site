"use client";

// src/components/tg-app/Contacts.tsx — журнал контактів і «наступний крок» у картці заявки.
// Ритм спроб, підказки часу й тексти — lib/crm/cadence.ts (спільні з ботом і сервером).
import { useState, type ReactNode } from "react";
import {
  CHANNEL_LABEL,
  MAX_ATTEMPTS,
  outcomeLabel,
  postponeTimes,
  quickTimes,
  suggestNext,
} from "@/lib/crm/cadence";
import type { NextAction, TgNext, TgTouch, TouchChannel, TouchOutcome } from "@/lib/tg-app/types";
import { PINK, dueState, whenLabel } from "./format";
import { IconChat, IconClock, IconPause, IconPhone, IconPlus } from "./icons";
import { haptic } from "./telegram";
import { Section, Sheet, inputCls } from "./ui";

export type Messenger = Exclude<TouchChannel, "call">;

export type ContactStep =
  | { kind: "call" } // повернулись після дзвінка: як пройшов?
  | { kind: "message"; channel: Messenger } // повернулись із месенджера: написали?
  | { kind: "log" } // записати вручну (дзвонили з іншого телефону, клієнт написав сам)
  | { kind: "next"; after?: { channel: TouchChannel; outcome: TouchOutcome } } // що далі
  | { kind: "postpone" };

export type NextInput = { kind: NextAction; at: string; note: string | null };

export type ContactActions = {
  /** next не передали — сервер поставить наступну спробу за ритмом; null — без кроку. */
  touch: (channel: TouchChannel, outcome: TouchOutcome, next?: NextInput | null) => void;
  next: (n: NextInput | null) => void;
};

const OK = "#3DDC97";
const AMBER = "#FFB547";
const MUTED = "#6B6B73";

/** Колір запису в історії: відповів — зелений, просив пізніше — бурштиновий, тиша — сірий. */
export function touchColor(o: TouchOutcome): string {
  if (o === "talked" || o === "replied") return OK;
  if (o === "callback") return AMBER;
  if (o === "sent") return "#3BB2F0";
  return MUTED;
}

/* ---------------- Блок у картці ---------------- */

export function NextStepBlock({
  i,
  next,
  attempts,
  lastTouch,
  now,
  onStep,
  onGiveUp,
}: {
  i: number;
  next: TgNext;
  attempts: number;
  lastTouch: TgTouch | null;
  now: number;
  onStep: (s: ContactStep) => void;
  /** Спроб досить → закрити «Не вийшли на звʼязок» (є лише на етапі «Новий»). */
  onGiveUp: (() => void) | null;
}) {
  const due = next ? dueState(next.at, now) : null;
  const postponed = next?.kind === "postpone";
  const tap = (s: ContactStep) => () => {
    haptic("tap");
    onStep(s);
  };

  return (
    <Section i={i} title="Наступний крок" aside={attempts > 0 ? <Attempts n={attempts} /> : null}>
      {next && due ? (
        <button
          type="button"
          onClick={tap({ kind: postponed ? "postpone" : "next" })}
          className="tg-press flex w-full items-center gap-3.5 text-left"
        >
          <span
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full"
            style={{
              background: `${due.color}1A`,
              color: due.color,
              boxShadow: due.late ? `0 0 22px -6px ${due.color}` : undefined,
            }}
          >
            {postponed ? (
              <IconPause size={19} />
            ) : next.kind === "call" ? (
              <IconPhone size={19} />
            ) : (
              <IconChat size={19} />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-semibold tracking-[-0.01em] text-white">
              {postponed ? "Відкладено" : next.kind === "call" ? "Подзвонити" : "Написати"}
              <span className="font-normal text-[#8E8E93]"> · {whenLabel(next.at, now)}</span>
            </span>
            {/* Другий рядок — лише коли додає щось до часу: «прострочено», «через 40 хв», нотатка. */}
            {(due.late || Date.parse(next.at) - now < 2 * 3_600_000) && (
              <span className="mt-0.5 block truncate text-[13px]" style={{ color: due.color }}>
                {due.text}
              </span>
            )}
            {(next.note || postponed) && (
              <span className="mt-0.5 block truncate text-[13px] text-[#8E8E93]">
                {next.note || "клієнт просив пізніше"}
              </span>
            )}
          </span>
        </button>
      ) : (
        <div className="flex items-center gap-3.5">
          <span
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full"
            style={{ background: `${AMBER}1A`, color: AMBER }}
          >
            <IconClock size={19} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-semibold text-white">Не заплановано</span>
            <span className="mt-0.5 block text-[13px] text-[#8E8E93]">Коли звʼязатися знову?</span>
          </span>
        </div>
      )}

      {attempts >= MAX_ATTEMPTS && onGiveUp && (
        <div className="mt-4 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3.5">
          <p className="text-[13px] leading-snug text-[#A1A1A6]">
            {attempts} спроб без відповіді. Далі шанс малий — можна закрити заявку.
          </p>
          <button
            type="button"
            onClick={onGiveUp}
            className="tg-press mt-2.5 text-[13.5px] font-semibold"
            style={{ color: PINK }}
          >
            Закрити: не вийшли на звʼязок
          </button>
        </div>
      )}

      <div className="mt-4 grid grid-cols-3 gap-2">
        <MiniButton onClick={tap({ kind: "log" })} icon={<IconPlus size={15} />}>
          Записати
        </MiniButton>
        <MiniButton onClick={tap({ kind: "next" })} icon={<IconClock size={15} />}>
          {next ? "Змінити" : "Додати"}
        </MiniButton>
        <MiniButton onClick={tap({ kind: "postpone" })} icon={<IconPause size={15} />}>
          Відкласти
        </MiniButton>
      </div>

      {lastTouch && (
        <p className="mt-3.5 text-[12px] text-[#5A5A60]">
          Останній контакт: {outcomeLabel(lastTouch.channel, lastTouch.outcome).toLowerCase()}
          {lastTouch.channel === "call" ? "" : ` у ${CHANNEL_LABEL[lastTouch.channel]}`} ·{" "}
          {whenLabel(lastTouch.at, now)}
        </p>
      )}
    </Section>
  );
}

function Attempts({ n }: { n: number }) {
  return (
    <span className="flex items-center gap-2" title={`Спроб без відповіді: ${n}`}>
      <span className="flex gap-[3px]" aria-hidden>
        {Array.from({ length: MAX_ATTEMPTS }, (_, k) => (
          <span
            key={k}
            className="h-[6px] w-[6px] rounded-full"
            style={{ background: k < n ? PINK : "rgba(255,255,255,0.12)" }}
          />
        ))}
      </span>
      <span className="tg-num text-[11.5px] font-medium text-[#8E8E93]">
        {Math.min(n, 99)} з {MAX_ATTEMPTS}
      </span>
    </span>
  );
}

function MiniButton({
  onClick,
  icon,
  children,
}: {
  onClick: () => void;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="tg-press flex h-11 items-center justify-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.03] text-[13px] font-medium text-[#D1D1D6]"
    >
      <span className="text-[#8E8E93]">{icon}</span>
      {children}
    </button>
  );
}

/* ---------------- Шторки ---------------- */

const CALL_FAILS: { outcome: TouchOutcome; label: string }[] = [
  { outcome: "no_answer", label: "Не взяв" },
  { outcome: "declined", label: "Скинув" },
  { outcome: "unreachable", label: "Недоступний" },
];

const MESSENGERS: Messenger[] = ["viber", "whatsapp", "telegram", "sms"];

export function ContactSheet({
  step,
  now,
  attempts,
  current,
  onClose,
  onStep,
  act,
}: {
  step: ContactStep;
  now: number;
  attempts: number;
  current: TgNext;
  onClose: () => void;
  onStep: (s: ContactStep) => void;
  act: ContactActions;
}) {
  if (step.kind === "call") {
    return (
      <Sheet title="Як пройшов дзвінок?" onClose={onClose}>
        <CallOutcomes now={now} attempts={attempts} onStep={onStep} act={act} />
      </Sheet>
    );
  }
  if (step.kind === "message") {
    return (
      <Sheet
        title={`Написали у ${CHANNEL_LABEL[step.channel]}?`}
        subtitle="Запишемо — і буде видно, де клієнт відповідає."
        onClose={onClose}
      >
        <MessageOutcomes
          channel={step.channel}
          now={now}
          attempts={attempts}
          current={current}
          onStep={onStep}
          act={act}
        />
        <button
          type="button"
          onClick={onClose}
          className="mt-2 h-11 w-full text-[14px] text-[#8E8E93]"
        >
          Ні, не писав
        </button>
      </Sheet>
    );
  }
  if (step.kind === "log")
    return (
      <LogSheet
        now={now}
        attempts={attempts}
        current={current}
        onClose={onClose}
        onStep={onStep}
        act={act}
      />
    );
  if (step.kind === "postpone")
    return <PostponeSheet now={now} current={current} onClose={onClose} act={act} />;
  return <NextSheet after={step.after} now={now} current={current} onClose={onClose} act={act} />;
}

function Choice({
  onClick,
  color,
  children,
  sub,
}: {
  onClick: () => void;
  color?: string;
  children: ReactNode;
  sub?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        haptic("select");
        onClick();
      }}
      className="tg-press flex min-h-[52px] w-full flex-col items-start justify-center rounded-2xl border border-white/[0.07] bg-white/[0.03] px-4 py-2.5 text-left"
    >
      <span className="text-[15px] font-semibold" style={{ color: color ?? "#F5F5F7" }}>
        {children}
      </span>
      {sub && <span className="mt-0.5 text-[12px] text-[#8E8E93]">{sub}</span>}
    </button>
  );
}

function CallOutcomes({
  now,
  attempts,
  onStep,
  act,
}: {
  now: number;
  attempts: number;
  onStep: (s: ContactStep) => void;
  act: ContactActions;
}) {
  const after = suggestNext("no_answer", attempts + 1, now);
  return (
    <div className="space-y-2">
      <Choice
        color={OK}
        onClick={() => onStep({ kind: "next", after: { channel: "call", outcome: "talked" } })}
        sub="Далі — домовитись про наступний крок"
      >
        Поговорили
      </Choice>
      <Choice
        color={AMBER}
        onClick={() => onStep({ kind: "next", after: { channel: "call", outcome: "callback" } })}
      >
        Попросив передзвонити
      </Choice>
      <div className="grid grid-cols-3 gap-2 pt-1">
        {CALL_FAILS.map((f) => (
          <button
            key={f.outcome}
            type="button"
            onClick={() => {
              haptic("select");
              act.touch("call", f.outcome);
            }}
            className="tg-press h-12 rounded-2xl border border-white/[0.07] bg-white/[0.03] text-[14px] font-medium text-[#D1D1D6]"
          >
            {f.label}
          </button>
        ))}
      </div>
      <p className="px-1 pt-1 text-[12px] leading-snug text-[#5A5A60]">
        {after
          ? `Наступна спроба — ${whenLabel(new Date(after.at).toISOString(), now)}. Варто одразу написати в месенджер.`
          : `Це ${attempts + 1}-а спроба — після неї можна закрити заявку.`}
      </p>
    </div>
  );
}

function MessageOutcomes({
  channel,
  current,
  onStep,
  act,
}: {
  channel: Messenger;
  now: number;
  attempts: number;
  current: TgNext;
  onStep: (s: ContactStep) => void;
  act: ContactActions;
}) {
  return (
    <div className="space-y-2">
      <Choice
        onClick={() => act.touch(channel, "sent")}
        sub="Чекаємо відповідь; наступна спроба — за ритмом"
      >
        Так, написав
      </Choice>
      <Choice
        color={OK}
        onClick={() => onStep({ kind: "next", after: { channel, outcome: "replied" } })}
      >
        Клієнт уже відповів
      </Choice>
      {/* SMS доходить на будь-який номер — «немає» буває лише в месенджерах. */}
      {channel !== "sms" && (
        <Choice
          color={AMBER}
          // Не спроба звʼязку: наступний крок лишаємо як був (null — його й не було).
          onClick={() =>
            act.touch(
              channel,
              "unreachable",
              current ? { kind: current.kind, at: current.at, note: current.note } : null,
            )
          }
          sub="Позначимо в картці — наступний крок не зміниться"
        >
          Номера немає в {CHANNEL_LABEL[channel]}
        </Choice>
      )}
    </div>
  );
}

function LogSheet({
  now,
  attempts,
  current,
  onClose,
  onStep,
  act,
}: {
  now: number;
  attempts: number;
  current: TgNext;
  onClose: () => void;
  onStep: (s: ContactStep) => void;
  act: ContactActions;
}) {
  const [channel, setChannel] = useState<TouchChannel>("call");
  return (
    <Sheet
      title="Записати контакт"
      subtitle="Дзвонили з іншого телефону чи клієнт написав сам."
      onClose={onClose}
    >
      <div className="mb-4 flex flex-wrap gap-2">
        {(["call", ...MESSENGERS] as TouchChannel[]).map((c) => (
          <Pill key={c} on={channel === c} onClick={() => setChannel(c)}>
            {CHANNEL_LABEL[c]}
          </Pill>
        ))}
      </div>
      {channel === "call" ? (
        <CallOutcomes now={now} attempts={attempts} onStep={onStep} act={act} />
      ) : (
        <MessageOutcomes
          channel={channel}
          now={now}
          attempts={attempts}
          current={current}
          onStep={onStep}
          act={act}
        />
      )}
    </Sheet>
  );
}

function Pill({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        haptic("select");
        onClick();
      }}
      className="tg-press rounded-full px-3.5 py-2 text-[13.5px] font-medium"
      style={
        on
          ? { background: `${PINK}1F`, color: PINK, boxShadow: `inset 0 0 0 1.5px ${PINK}` }
          : {
              background: "rgba(255,255,255,0.04)",
              color: "#D1D1D6",
              boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.08)",
            }
      }
    >
      {children}
    </button>
  );
}

/** Значення для <input type="datetime-local"> / «date» за часом пристрою (менеджер в Україні). */
const localInput = (t: number, withTime = true) => {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, "0");
  const day = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  return withTime ? `${day}T${p(d.getHours())}:${p(d.getMinutes())}` : day;
};

function TimePicker({
  options,
  at,
  onAt,
  withTime = true,
  now,
}: {
  options: { label: string; at: number }[];
  at: number | null;
  onAt: (t: number) => void;
  withTime?: boolean;
  now: number;
}) {
  const custom = at !== null && !options.some((o) => o.at === at);
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <Pill key={o.label} on={at === o.at} onClick={() => onAt(o.at)}>
            {o.label}
          </Pill>
        ))}
      </div>
      <label className="mt-3 block">
        <span className="sr-only">Інша дата</span>
        <input
          type={withTime ? "datetime-local" : "date"}
          min={localInput(now, withTime)}
          value={custom && at !== null ? localInput(at, withTime) : ""}
          onChange={(e) => {
            const v = e.target.value;
            if (!v) return;
            const t = withTime ? new Date(v).getTime() : new Date(`${v}T11:00`).getTime();
            if (Number.isFinite(t)) onAt(t);
          }}
          className={`${inputCls} h-12 [color-scheme:dark]`}
        />
      </label>
      {at !== null && (
        <p className="mt-2 px-1 text-[12.5px] text-[#8E8E93]">
          {whenLabel(new Date(at).toISOString(), now)}
        </p>
      )}
    </>
  );
}

function NextSheet({
  after,
  now,
  current,
  onClose,
  act,
}: {
  after?: { channel: TouchChannel; outcome: TouchOutcome };
  now: number;
  current: TgNext;
  onClose: () => void;
  act: ContactActions;
}) {
  const callback = after?.outcome === "callback";
  const suggested = after ? suggestNext(after.outcome, 0, now) : null;
  const keep = !after && current && current.kind !== "postpone" ? current : null;
  const [kind, setKind] = useState<Exclude<NextAction, "postpone">>(
    keep?.kind === "message" ? "message" : "call",
  );
  const [at, setAt] = useState<number | null>(keep ? Date.parse(keep.at) : (suggested?.at ?? null));
  const [note, setNote] = useState(keep?.note ?? "");

  const title = callback
    ? "Коли передзвонити?"
    : after?.outcome === "talked"
      ? "Поговорили. Що далі?"
      : after?.outcome === "replied"
        ? "Клієнт відповів. Що далі?"
        : "Наступний крок";

  const save = () => {
    if (at === null) return;
    const n: NextInput = {
      kind: callback ? "call" : kind,
      at: new Date(at).toISOString(),
      note: note.trim() || null,
    };
    if (after) act.touch(after.channel, after.outcome, n);
    else act.next(n);
  };

  return (
    <Sheet
      title={title}
      subtitle={after ? undefined : "У кожної відкритої заявки — дата наступного контакту."}
      onClose={onClose}
    >
      {!callback && (
        <div className="mb-4 grid grid-cols-2 gap-2 rounded-full border border-white/[0.07] bg-white/[0.03] p-1">
          {(["call", "message"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                haptic("select");
                setKind(k);
              }}
              className="h-10 rounded-full text-[14px] font-medium transition-colors"
              style={kind === k ? { background: PINK, color: "#fff" } : { color: "#8E8E93" }}
            >
              {k === "call" ? "Подзвонити" : "Написати"}
            </button>
          ))}
        </div>
      )}
      <TimePicker options={quickTimes(now)} at={at} onAt={setAt} now={now} />
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={300}
        placeholder={callback ? "Що сказав (необовʼязково)" : "Про що (необовʼязково)"}
        enterKeyHint="done"
        className={`${inputCls} mt-3 h-12`}
      />
      <button
        type="button"
        disabled={at === null}
        onClick={save}
        className="tg-press mt-5 h-[52px] w-full rounded-full text-[15px] font-semibold text-white disabled:opacity-40"
        style={{ background: PINK }}
      >
        Зберегти
      </button>
      {(after || current) && (
        <button
          type="button"
          onClick={() => (after ? act.touch(after.channel, after.outcome, null) : act.next(null))}
          className="mt-1 h-11 w-full text-[14px] text-[#8E8E93]"
        >
          {after ? "Записати без наступного кроку" : "Прибрати крок"}
        </button>
      )}
    </Sheet>
  );
}

function PostponeSheet({
  now,
  current,
  onClose,
  act,
}: {
  now: number;
  current: TgNext;
  onClose: () => void;
  act: ContactActions;
}) {
  const keep = current?.kind === "postpone" ? current : null;
  const [at, setAt] = useState<number | null>(keep ? Date.parse(keep.at) : null);
  const [note, setNote] = useState(keep?.note ?? "");
  return (
    <Sheet
      title="Відкласти"
      subtitle="Клієнт зацікавлений, але пізніше. Заявка повернеться в «Сьогодні» в цей день."
      onClose={onClose}
    >
      <TimePicker options={postponeTimes(now)} at={at} onAt={setAt} withTime={false} now={now} />
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={300}
        placeholder="Чого чекаємо: зарплата, турнір, нова колекція…"
        enterKeyHint="done"
        className={`${inputCls} mt-3 h-12`}
      />
      <button
        type="button"
        disabled={at === null}
        onClick={() =>
          at !== null &&
          act.next({ kind: "postpone", at: new Date(at).toISOString(), note: note.trim() || null })
        }
        className="tg-press mt-5 h-[52px] w-full rounded-full text-[15px] font-semibold text-white disabled:opacity-40"
        style={{ background: PINK }}
      >
        Відкласти
      </button>
      {keep && (
        <button
          type="button"
          onClick={() => act.next(null)}
          className="mt-1 h-11 w-full text-[14px] text-[#8E8E93]"
        >
          Повернути в роботу зараз
        </button>
      )}
    </Sheet>
  );
}
