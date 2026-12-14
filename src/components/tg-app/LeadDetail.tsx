"use client";
// src/components/tg-app/LeadDetail.tsx — картка клієнта: звʼязатися, змінити етап, записати
// суму, причину й нотатки. Усе зберігається тими самими функціями, що й у CRM (див. /api/tg/leads/[id]),
// і за кілька секунд видно в CRM та в картці в чаті.
import { useCallback, useEffect, useRef, useState } from "react";
import type { LeadStatus, OrderStatus, TgEvent, TgLeadDetail, TgLine, TgPatch } from "@/lib/tg-app/types";
import { ApiError, fetchLead, patchLead } from "./api";
import {
  LEAD_FLOW,
  LEAD_META,
  ORDER_FLOW,
  ORDER_META,
  actor,
  ago,
  digitsOnly,
  displayName,
  e164,
  kyivDateTime,
  prettyPhone,
  sourceMeta,
  uah,
  type StatusMeta,
} from "./format";
import { confirmDialog, copyText, haptic, openExternal, openTelegram } from "./telegram";
import { Section, SkeletonCard, Spinner, StatusPill, useToast } from "./ui";

const POLL_MS = 15_000;

type Props = {
  initData: string;
  id: string;
  now: number;
  onChanged: (d: TgLeadDetail) => void;
  onAuthError: (e: ApiError) => void;
};

export function LeadDetail({ initData, id, now, onChanged, onAuthError }: Props) {
  const toast = useToast();
  const [detail, setDetail] = useState<TgLeadDetail | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const busyRef = useRef(false);

  const load = useCallback(
    async (silent = false) => {
      try {
        const d = await fetchLead(initData, id);
        if (!busyRef.current) setDetail(d);
        setFailed(null);
      } catch (e) {
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return onAuthError(e);
        if (!silent) setFailed(e instanceof ApiError && e.status === 404 ? "Заявку не знайдено" : "Не вдалося завантажити");
      }
    },
    [initData, id, onAuthError],
  );

  useEffect(() => {
    setDetail(null);
    void load();
  }, [load]);

  // Зміни з CRM і з кнопок у чаті — підтягуємо, поки картка на екрані.
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible" && !busyRef.current) void load(true);
    };
    const t = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [load]);

  const mutate = useCallback(
    async (patch: TgPatch, key: string, okText?: string): Promise<boolean> => {
      busyRef.current = true;
      setBusy(key);
      try {
        const d = await patchLead(initData, id, patch);
        setDetail(d);
        onChanged(d);
        haptic("success");
        if (okText) toast("ok", okText);
        return true;
      } catch (e) {
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
          onAuthError(e);
          return false;
        }
        haptic("error");
        toast("error", e instanceof ApiError && e.status === 0 ? "Немає звʼязку — спробуйте ще раз" : "Не вдалося зберегти");
        busyRef.current = false;
        await load(true);
        return false;
      } finally {
        busyRef.current = false;
        setBusy(null);
      }
    },
    [initData, id, onChanged, onAuthError, toast, load],
  );

  if (failed && !detail) {
    return (
      <div className="px-4 pt-10 text-center">
        <div className="mb-3 text-4xl">⚠️</div>
        <p className="mb-5 text-ink-muted">{failed}</p>
        <button type="button" onClick={() => void load()} className="rounded-full bg-accent px-5 py-2.5 font-bold text-[#0A0C10]">
          Спробувати ще раз
        </button>
      </div>
    );
  }
  if (!detail) {
    return (
      <div className="space-y-3 px-4 pt-4">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  const { lead, order } = detail;
  const src = sourceMeta(lead.source);

  const changeLead = async (s: LeadStatus) => {
    if (s === lead.status || busy) return;
    const m = LEAD_META[s];
    if (m.terminal && !(await confirmDialog(confirmText(m)))) return;
    haptic("select");
    setDetail({ ...detail, lead: { ...lead, status: s } });
    await mutate({ op: "status", status: s }, "status", `Статус: ${m.label}`);
  };

  const changeOrder = async (s: OrderStatus) => {
    if (!order || s === order.status || busy) return;
    const m = ORDER_META[s];
    if (m.terminal && !(await confirmDialog(confirmText(m)))) return;
    haptic("select");
    setDetail({ ...detail, order: { ...order, status: s } });
    await mutate({ op: "orderStatus", status: s }, "status", `Статус: ${m.label}`);
  };

  const reasonMode = reasonModeFor(lead.status, Boolean(order));

  return (
    <div className="space-y-3 px-4 pb-12 pt-3">
      {/* Хто і що */}
      <header className="px-1 pb-1">
        <div className="mb-1.5 flex items-center justify-between gap-3 text-[12.5px] text-[#6F747D]">
          <span className="truncate">
            {src.icon} {src.label}
          </span>
          <button
            type="button"
            onClick={async () => {
              if (await copyText(lead.number)) {
                haptic("tap");
                toast("ok", "Номер скопійовано");
              }
            }}
            className="shrink-0 rounded-lg bg-white/[0.04] px-2 py-1 font-mono text-[12px] text-ink-muted active:bg-white/[0.08]"
          >
            {lead.number} ⧉
          </button>
        </div>
        <h1 className="font-display text-[26px] font-bold leading-tight tracking-tight">{displayName(lead.name)}</h1>
        <div className="mt-1 text-[13px] text-ink-muted">
          {kyivDateTime(lead.createdAt)}
          {/* «12 хв тому» — лише для свіжих; «вчора, 18:20» повторювало б дату. */}
          {ago(lead.createdAt, now).includes(",") ? "" : ` · ${ago(lead.createdAt, now)}`} ·{" "}
          {lead.locale === "ru" ? "🇷🇺 RU" : "🇺🇦 UA"}
        </div>
      </header>

      <ContactBar phone={lead.phone} email={lead.email} />

      {/* Етап */}
      {order ? (
        <StatusBlock
          title="Статус замовлення"
          flow={ORDER_FLOW}
          meta={ORDER_META}
          current={order.status}
          busy={busy === "status"}
          onPick={changeOrder}
          note={`Етап у CRM: ${LEAD_META[lead.status].icon} ${LEAD_META[lead.status].label}`}
        />
      ) : (
        <StatusBlock
          title="Етап угоди"
          flow={LEAD_FLOW}
          meta={LEAD_META}
          current={lead.status}
          busy={busy === "status"}
          onPick={changeLead}
        />
      )}

      {reasonMode && (
        <ReasonBlock
          key={`${lead.id}:${reasonMode}`}
          mode={reasonMode}
          server={reasonMode === "loss" ? lead.lossReason : lead.qualificationReason}
          saving={busy === "reason"}
          onSave={(value) => mutate({ op: "reason", kind: reasonMode, value }, "reason", "Причину збережено")}
        />
      )}

      {/* Що купує */}
      {order ? (
        <OrderBlock order={order} />
      ) : lead.article ? (
        <Section title="Підбір зі статті">
          <p className="text-[15px] leading-snug text-ink">📖 {lead.article}</p>
          <p className="mt-1.5 text-[13px] text-ink-muted">Клієнт читав статтю й попросив допомогти з вибором.</p>
        </Section>
      ) : lead.lines.length ? (
        <Section title={lead.source === "cart-quick-order" ? "Кошик" : "Товар"}>
          <Lines lines={lead.lines} />
        </Section>
      ) : null}

      {!order && lead.status !== "unqualified" && (
        <ValueBlock
          key={lead.id}
          status={lead.status}
          server={lead.value}
          saving={busy === "value"}
          onSave={(value) => mutate({ op: "value", value }, "value", "Суму збережено")}
        />
      )}

      <NotesBlock
        key={`notes:${lead.id}`}
        server={lead.notes}
        saving={busy === "notes"}
        onSave={(value) => mutate({ op: "notes", value }, "notes")}
      />

      {lead.origin.length > 0 && (
        <Section title="Звідки клієнт">
          <ul className="space-y-1.5 text-[14px] leading-snug text-[#C9CDD3]">
            {lead.origin.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </Section>
      )}

      {detail.events.length > 0 && <Timeline events={detail.events} />}

      <button
        type="button"
        onClick={() => openExternal(detail.crmUrl)}
        className="w-full rounded-[20px] border border-border-subtle bg-bg-raised py-3.5 text-[14px] font-semibold text-ink-muted active:bg-bg-elevated"
      >
        Відкрити в CRM на сайті ↗
      </button>
    </div>
  );
}

/* ---------------- Звʼязатися ---------------- */

function ContactBar({ phone, email }: { phone: string; email: string | null }) {
  const toast = useToast();
  const tel = e164(phone);
  if (!tel) {
    return email ? (
      <a href={`mailto:${email}`} className="block rounded-[20px] bg-accent px-4 py-4 text-center font-bold text-[#0A0C10]">
        ✉️ {email}
      </a>
    ) : null;
  }
  const digits = digitsOnly(tel);
  return (
    <div className="space-y-2">
      <a
        href={`tel:${tel}`}
        onClick={() => haptic("tap")}
        className="flex items-center justify-between rounded-[20px] bg-accent px-5 py-4 text-[#0A0C10] shadow-[0_8px_30px_-12px_rgba(232,255,71,0.6)] active:scale-[0.99]"
      >
        <span className="font-display text-[17px] font-bold uppercase tracking-wide">📞 Подзвонити</span>
        <span className="font-mono text-[15px] font-semibold">{prettyPhone(phone)}</span>
      </a>
      <div className="grid grid-cols-3 gap-2">
        <a
          href={`viber://chat?number=%2B${digits}`}
          onClick={() => haptic("tap")}
          className="flex h-12 items-center justify-center gap-1.5 rounded-2xl border border-[#7360F2]/30 bg-[#7360F2]/10 text-[14px] font-semibold text-[#A99CFF]"
        >
          Viber
        </a>
        <button
          type="button"
          onClick={() => {
            haptic("tap");
            openTelegram(`https://t.me/+${digits}`);
          }}
          className="flex h-12 items-center justify-center gap-1.5 rounded-2xl border border-[#2AABEE]/30 bg-[#2AABEE]/10 text-[14px] font-semibold text-[#6CC7F5]"
        >
          Telegram
        </button>
        <button
          type="button"
          onClick={async () => {
            if (await copyText(tel)) {
              haptic("tap");
              toast("ok", "Номер скопійовано");
            }
          }}
          className="flex h-12 items-center justify-center rounded-2xl border border-border-subtle bg-bg-raised text-[14px] font-semibold text-ink-muted"
        >
          Копіювати
        </button>
      </div>
      {email && <div className="px-1 text-[13px] text-ink-muted">✉️ {email}</div>}
    </div>
  );
}

/* ---------------- Етап / статус ---------------- */

function confirmText(m: StatusMeta): string {
  return `Позначити «${m.label}»?\n\n${m.hint}`;
}

function StatusBlock<S extends string>({
  title,
  flow,
  meta,
  current,
  busy,
  onPick,
  note,
}: {
  title: string;
  flow: S[];
  meta: Record<S, StatusMeta>;
  current: S;
  busy: boolean;
  onPick: (s: S) => void;
  note?: string;
}) {
  const cur = meta[current];
  return (
    <Section title={title} aside={busy ? <Spinner className="text-accent" /> : <StatusPill meta={cur} size="md" />}>
      <p className="mb-3 text-[13.5px] leading-snug text-[#A9AEB6]">{cur.hint}</p>
      <div className="grid grid-cols-2 gap-2">
        {flow.map((s) => {
          const m = meta[s];
          const active = s === current;
          return (
            <button
              key={s}
              type="button"
              disabled={busy}
              onClick={() => onPick(s)}
              className={`flex h-12 items-center gap-2 rounded-2xl px-3 text-left text-[14px] font-semibold transition-all active:scale-[0.97] disabled:opacity-60 ${
                flow.length % 2 === 1 && s === flow[flow.length - 1] ? "col-span-2" : ""
              }`}
              style={
                active
                  ? { background: `${m.color}24`, color: m.color, boxShadow: `inset 0 0 0 1.5px ${m.color}` }
                  : { background: "rgba(255,255,255,0.035)", color: "#C9CDD3", boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.06)" }
              }
            >
              <span className="text-[16px]">{m.icon}</span>
              <span className="truncate">{m.label}</span>
              {active && <span className="ml-auto text-[13px]">●</span>}
            </button>
          );
        })}
      </div>
      {note && <p className="mt-3 text-[12px] text-[#6F747D]">{note}</p>}
    </Section>
  );
}

/* ---------------- Причина ---------------- */

type ReasonMode = "qualification" | "loss";

/** Як у CRM (reason-input.tsx): для цільових — чому цільовий, для втрачених — чому втратили. */
function reasonModeFor(status: LeadStatus, isOrder: boolean): ReasonMode | null {
  if (status === "lost" || status === "unqualified") return "loss";
  if (!isOrder && ["qualified", "contacted", "in_progress", "won"].includes(status)) return "qualification";
  return null;
}

const REASON_PRESETS: Record<ReasonMode, string[]> = {
  qualification: ["Серйозний інтерес", "Бюджет підтверджено", "Купить найближчим часом", "Постійний гравець", "Тренер / клуб"],
  loss: ["Дорого", "Не підійшов товар", "Передумав", "Спам / тест", "Не додзвонились", "Купив у конкурентів", "Не забрав посилку"],
};

function ReasonBlock({
  mode,
  server,
  saving,
  onSave,
}: {
  mode: ReasonMode;
  server: string | null;
  saving: boolean;
  onSave: (v: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState(server ?? "");
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setDraft(server ?? "");
  }, [server]);

  const save = async (v: string) => {
    if (v.trim() === (server ?? "").trim()) return;
    await onSave(v);
  };
  const color = mode === "loss" ? "#FF6B81" : "#54A0FF";

  return (
    <Section
      title={mode === "loss" ? "Причина втрати" : "Чому цільовий"}
      accent={color}
      aside={saving ? <Spinner className="text-ink-muted" /> : null}
    >
      <div className="mb-3 flex flex-wrap gap-1.5">
        {REASON_PRESETS[mode].map((p) => {
          const on = draft.trim() === p;
          return (
            <button
              key={p}
              type="button"
              onClick={() => {
                haptic("select");
                setDraft(p);
                void save(p);
              }}
              className="rounded-full px-3 py-1.5 text-[13px] font-medium"
              style={
                on
                  ? { background: `${color}26`, color, boxShadow: `inset 0 0 0 1px ${color}` }
                  : { background: "rgba(255,255,255,0.04)", color: "#A9AEB6" }
              }
            >
              {p}
            </button>
          );
        })}
      </div>
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={() => (focused.current = true)}
        onBlur={() => {
          focused.current = false;
          void save(draft);
        }}
        onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
        maxLength={500}
        placeholder={mode === "loss" ? "Або своїми словами" : "Що важливо про клієнта"}
        enterKeyHint="done"
        className="h-11 w-full rounded-2xl border border-border-subtle bg-bg-base px-3.5 text-[16px] text-ink placeholder:text-[#5C616B] focus:border-accent/50 focus:outline-none"
      />
    </Section>
  );
}

/* ---------------- Сума ---------------- */

const VALUE_TITLE: Partial<Record<LeadStatus, string>> = {
  in_progress: "Сума замовлення",
  won: "Сума викупу",
  lost: "Втрачений чек",
};

const fmtValue = (n: number | null) =>
  n === null ? "" : String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

function ValueBlock({
  status,
  server,
  saving,
  onSave,
}: {
  status: LeadStatus;
  server: number | null;
  saving: boolean;
  onSave: (v: number | null) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState(fmtValue(server));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setDraft(fmtValue(server));
  }, [server]);

  const commit = async () => {
    const d = digitsOnly(draft);
    const v = d ? Number(d) : null;
    if (v === (server === null ? null : Math.round(server))) return;
    await onSave(v);
  };

  return (
    <Section
      title={VALUE_TITLE[status] ?? "Очікуваний чек"}
      aside={saving ? <Spinner className="text-ink-muted" /> : null}
      accent={status === "won" ? "#2ED573" : undefined}
    >
      <div className="relative">
        <input
          value={draft}
          inputMode="numeric"
          enterKeyHint="done"
          onChange={(e) => {
            const d = digitsOnly(e.target.value).slice(0, 10);
            setDraft(fmtValue(d ? Number(d) : null));
          }}
          onFocus={() => (focused.current = true)}
          onBlur={() => {
            focused.current = false;
            void commit();
          }}
          onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
          placeholder="0"
          className="h-14 w-full rounded-2xl border border-border-subtle bg-bg-base px-4 pr-14 font-display text-[24px] font-bold text-ink placeholder:text-[#3A3F47] focus:border-accent/50 focus:outline-none"
        />
        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[15px] font-semibold text-ink-muted">
          грн
        </span>
      </div>
      {status === "won" && <p className="mt-2 text-[12.5px] text-ink-muted">Ця сума піде у виручку й у звіти реклами.</p>}
    </Section>
  );
}

/* ---------------- Нотатки ---------------- */

function NotesBlock({
  server,
  saving,
  onSave,
}: {
  server: string | null;
  saving: boolean;
  onSave: (v: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState(server ?? "");
  const [state, setState] = useState<"idle" | "dirty" | "saved">("idle");
  const focused = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const last = useRef(server ?? "");
  const area = useRef<HTMLTextAreaElement | null>(null);

  // Зміни з CRM не затирають те, що менеджер саме пише.
  useEffect(() => {
    if (!focused.current && state !== "dirty") {
      setDraft(server ?? "");
      last.current = server ?? "";
    }
  }, [server, state]);

  // Висота поля — під текст.
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 420)}px`;
  }, [draft]);

  const flush = useCallback(
    async (v: string) => {
      if (timer.current) clearTimeout(timer.current);
      if (v === last.current) {
        setState((s) => (s === "dirty" ? "idle" : s));
        return;
      }
      const ok = await onSave(v);
      if (ok) {
        last.current = v;
        setState("saved");
      }
    },
    [onSave],
  );

  return (
    <Section
      title="Нотатки"
      aside={
        saving ? (
          <Spinner className="text-ink-muted" />
        ) : state === "saved" ? (
          <span className="text-[12px] font-semibold text-success">Збережено ✓</span>
        ) : state === "dirty" ? (
          <span className="text-[12px] text-ink-muted">Пишу…</span>
        ) : null
      }
    >
      <textarea
        ref={area}
        value={draft}
        onChange={(e) => {
          const v = e.target.value;
          setDraft(v);
          setState("dirty");
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => void flush(v), 1500);
        }}
        onFocus={() => (focused.current = true)}
        onBlur={() => {
          focused.current = false;
          void flush(draft);
        }}
        rows={3}
        maxLength={5000}
        placeholder="Розмір, колір, спосіб оплати, коли передзвонити…"
        className="w-full resize-none rounded-2xl border border-border-subtle bg-bg-base px-3.5 py-3 text-[16px] leading-relaxed text-ink placeholder:text-[#5C616B] focus:border-accent/50 focus:outline-none"
      />
    </Section>
  );
}

/* ---------------- Замовлення / товари ---------------- */

function Lines({ lines }: { lines: TgLine[] }) {
  return (
    <ul className="space-y-2.5">
      {lines.map((it, i) => (
        <li key={`${it.name}:${i}`}>
          <button
            type="button"
            disabled={!it.url}
            onClick={() => it.url && openExternal(it.url)}
            className="flex w-full items-center gap-3 text-left disabled:cursor-default"
          >
            <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white">
              {it.photo ? (
                // eslint-disable-next-line @next/next/no-img-element -- мініатюра з Cloudinary, вже потрібного розміру
                <img src={it.photo} alt="" width={56} height={56} className="h-full w-full object-contain" loading="lazy" />
              ) : (
                <span className="text-xl">🏓</span>
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 text-[14.5px] font-medium leading-snug text-ink">{it.name}</span>
              <span className="text-[12.5px] text-ink-muted">
                ×{it.qty}
                {it.url ? " · на сайті ↗" : ""}
              </span>
            </span>
            {it.total !== null && <span className="shrink-0 font-display text-[15px] font-bold">{uah(it.total)}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

function OrderBlock({ order }: { order: NonNullable<TgLeadDetail["order"]> }) {
  return (
    <Section title={`Замовлення · ${order.lines.length} поз.`}>
      <Lines lines={order.lines} />
      <div className="mt-4 space-y-2 border-t border-border-subtle pt-3 text-[14px]">
        <Row k="Доставка" v={`${order.delivery}${order.deliveryMethod === "pickup" ? "" : order.shipping > 0 ? ` · ${uah(order.shipping)}` : " · безкоштовно"}`} />
        {order.place && <Row k="Куди" v={order.place} />}
        <Row k="Оплата" v={order.payment} />
        {order.promoCode && (
          <Row k="Промокод" v={`${order.promoCode}${order.promoPercent ? ` · −${order.promoPercent} %` : ""}`} />
        )}
        {order.discount > 0 && <Row k="Знижка" v={`− ${uah(order.discount)}`} />}
        {order.comment && (
          <div className="rounded-xl bg-white/[0.03] px-3 py-2 text-[13.5px] italic leading-snug text-[#C9CDD3]">
            💬 {order.comment}
          </div>
        )}
      </div>
      <div className="mt-3 flex items-baseline justify-between border-t border-border-subtle pt-3">
        <span className="text-[13px] font-semibold uppercase tracking-[0.08em] text-ink-muted">Разом</span>
        <span className="font-display text-[24px] font-bold text-accent">{uah(order.total)}</span>
      </div>
    </Section>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="shrink-0 text-ink-muted">{k}</span>
      <span className="text-right text-ink">{v}</span>
    </div>
  );
}

/* ---------------- Історія ---------------- */

function eventLabel(e: TgEvent, s: string | null): StatusMeta | null {
  if (!s) return null;
  const meta = e.kind === "order" ? ORDER_META[s as OrderStatus] : LEAD_META[s as LeadStatus];
  return meta ?? null;
}

function Timeline({ events }: { events: TgEvent[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? events : events.slice(0, 6);
  return (
    <Section title="Історія">
      <ol className="relative space-y-3 pl-5">
        <span className="absolute bottom-1 left-[5px] top-1 w-px bg-white/[0.08]" aria-hidden />
        {shown.map((e, i) => {
          const to = eventLabel(e, e.to);
          const from = eventLabel(e, e.from);
          const a = actor(e.by);
          return (
            <li key={`${e.at}:${i}`} className="relative">
              <span
                className="absolute -left-5 top-1.5 h-[11px] w-[11px] rounded-full border-2 border-bg-raised"
                style={{ background: to?.color ?? "#555" }}
                aria-hidden
              />
              <div className="text-[14px] leading-snug text-ink">
                {e.kind === "order" && <span className="text-ink-muted">Замовлення: </span>}
                {from ? (
                  <>
                    <span className="text-ink-muted">{from.label}</span> → <span style={{ color: to?.color }}>{to?.label ?? e.to}</span>
                  </>
                ) : (
                  <span style={{ color: to?.color }}>Створено · {to?.label ?? e.to}</span>
                )}
              </div>
              <div className="text-[12px] text-[#6F747D]">
                {kyivDateTime(e.at)}
                {a.who ? ` · ${a.who}` : ""}
                {a.via ? ` · ${a.via}` : ""}
              </div>
            </li>
          );
        })}
      </ol>
      {events.length > 6 && (
        <button type="button" onClick={() => setAll((v) => !v)} className="mt-3 text-[13px] font-semibold text-accent">
          {all ? "Згорнути" : `Показати все (${events.length})`}
        </button>
      )}
    </Section>
  );
}
