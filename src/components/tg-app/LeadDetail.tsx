"use client";
// src/components/tg-app/LeadDetail.tsx — картка клієнта: звʼязатися, провести по етапах, записати
// суму, причину й нотатки. Усе зберігається тими самими функціями, що й у CRM (див. /api/tg/leads/[id]),
// і за кілька секунд видно в CRM та в картці в чаті.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type {
  LeadStatus,
  OrderFlow,
  OrderStatus,
  TgEvent,
  TgLeadDetail,
  TgLeadItem,
  TgLine,
  TgPatch,
  TgProduct,
  TgTouch,
  TouchChannel,
  TouchOutcome,
} from "@/lib/tg-app/types";
import { LEAD_PATH, closeReasons, leadExits, orderSteps, type LeadExit } from "@/lib/crm/status";
import {
  CHANNEL_LABEL,
  OUTCOME_LABEL,
  attemptsSinceContact,
  greeting,
  noMessenger,
  outcomeLabel,
} from "@/lib/crm/cadence";
import {
  ContactSheet,
  NextStepBlock,
  touchColor,
  type ContactActions,
  type ContactStep,
} from "./Contacts";
import { MANAGERS, type Manager } from "@/lib/crm/managers";
import { ApiError, fetchLead, patchLead, searchProducts } from "./api";
import { AddItemButton, ItemSheet, Lines, type ItemSheetMode } from "./Items";
import { IncomeField } from "./Sales";
import { LeadPurchases } from "./Purchases";
import { saleChannelLabel } from "@/lib/tg-app/types";
import {
  LEAD_META,
  ORDER_META,
  PINK,
  actor,
  ago,
  digitsOnly,
  displayName,
  e164,
  kyivDateTime,
  leadMeta,
  num,
  orderMeta,
  prettyPhone,
  sourceMeta,
  uah,
  whenLabel,
  type StatusMeta,
} from "./format";
import {
  IconArrowUpRight,
  IconCard,
  IconCopy,
  IconMail,
  IconPhone,
  IconPin,
  IconSend,
  IconSms,
  IconTag,
  IconWhatsApp,
  IconTruck,
  SourceIcon,
  IconChat,
} from "./icons";
import {
  confirmDialog,
  copyText,
  haptic,
  openApp,
  openExternal,
  openTelegram,
  webApp,
} from "./telegram";
import type { GoChannel } from "@/lib/tg-app/go";
import {
  Avatar,
  Section,
  Sheet,
  SkeletonCard,
  Spinner,
  inputCls,
  useToast,
  type ToastAction,
} from "./ui";

const POLL_MS = 15_000;

type Props = {
  initData: string;
  id: string;
  /** Рядок зі списку — шапку показуємо одразу, поки вантажиться картка (і для плавного переходу). */
  preview: TgLeadItem | null;
  now: number;
  onChanged: (d: TgLeadDetail) => void;
  onAuthError: (e: ApiError) => void;
};

export function LeadDetail({ initData, id, preview, now, onChanged, onAuthError }: Props) {
  const toast = useToast();
  const [detail, setDetail] = useState<TgLeadDetail | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const busyRef = useRef(false);
  const cta = useRef<HTMLDivElement | null>(null);
  const [ctaHidden, setCtaHidden] = useState(false);
  const [step, setStep] = useState<ContactStep | null>(null);

  const load = useCallback(
    async (silent = false) => {
      try {
        const d = await fetchLead(initData, id);
        if (!busyRef.current) setDetail(d);
        setFailed(null);
      } catch (e) {
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return onAuthError(e);
        if (!silent)
          setFailed(
            e instanceof ApiError && e.status === 404
              ? "Заявку не знайдено"
              : "Не вдалося завантажити",
          );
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

  // Плаваюча кнопка дзвінка — коли велика кнопка вгорі сховалась за край.
  useEffect(() => {
    const el = cta.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setCtaHidden(!e?.isIntersecting), {
      rootMargin: "-40px 0px 0px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [detail !== null]); // eslint-disable-line react-hooks/exhaustive-deps -- переприв'язка, коли зʼявилась кнопка

  const mutate = useCallback(
    async (
      patch: TgPatch,
      key: string,
      okText?: string | ((d: TgLeadDetail) => string),
      action?: ToastAction,
    ): Promise<boolean> => {
      busyRef.current = true;
      setBusy(key);
      try {
        const d = await patchLead(initData, id, patch);
        setDetail(d);
        onChanged(d);
        haptic("success");
        if (okText) toast("ok", typeof okText === "function" ? okText(d) : okText, action);
        return true;
      } catch (e) {
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
          onAuthError(e);
          return false;
        }
        haptic("error");
        toast(
          "error",
          e instanceof ApiError && e.status === 0
            ? "Немає звʼязку — спробуйте ще раз"
            : // 409 — сервер пояснює словами («Це остання позиція…»), показуємо як є.
              e instanceof ApiError && e.status === 409 && e.code
              ? e.code
              : "Не вдалося зберегти",
        );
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

  // Повернулись після дзвінка чи месенджера → спитати, як пройшло (журнал контактів).
  // Позначку тримаємо в localStorage: Telegram може закрити мини-застосунок, коли відкриваємо чат.
  const reach = useCallback(
    (channel: TouchChannel) => {
      try {
        localStorage.setItem(REACH_KEY, JSON.stringify({ id, channel, at: Date.now() }));
      } catch {
        /* приватний режим — без підказки */
      }
    },
    [id],
  );
  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== "visible") return;
      let r: { id: string; channel: TouchChannel; at: number } | null = null;
      try {
        r = JSON.parse(localStorage.getItem(REACH_KEY) ?? "null");
      } catch {
        r = null;
      }
      if (!r || r.id !== id) return;
      const age = Date.now() - r.at;
      if (age < 2500) return; // ще не пішли з екрана (системне «Подзвонити?»)
      localStorage.removeItem(REACH_KEY);
      if (age > 45 * 60_000) return;
      haptic("tap");
      setStep(r.channel === "call" ? { kind: "call" } : { kind: "message", channel: r.channel });
    };
    check();
    // Дзвінок і месенджери відкриваються через браузер поверх мини-застосунку (openApp):
    // повернення з нього не завжди дає visibilitychange — ловимо ще фокус і «activated» Telegram.
    const wa = webApp();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    wa?.onEvent("activated", check);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
      wa?.offEvent("activated", check);
    };
  }, [id]);

  const search = useCallback(
    (q: string, signal: AbortSignal) => searchProducts(initData, q, signal),
    [initData],
  );

  const act: ContactActions = {
    touch: (channel, outcome, next) => {
      setStep(null);
      void mutate(
        { op: "touch", channel, outcome, ...(next === undefined ? {} : { next }) },
        "touch",
        (d) => {
          const n = d.lead.next;
          const label = noMessenger({ channel, outcome })
            ? `Немає в ${CHANNEL_LABEL[channel]}`
            : `${OUTCOME_LABEL[outcome]}${channel === "call" ? "" : ` · ${CHANNEL_LABEL[channel]}`}`;
          return n ? `${label} · далі ${whenLabel(n.at)}` : label;
        },
      );
    },
    next: (n) => {
      setStep(null);
      void mutate(
        { op: "next", kind: n?.kind ?? null, at: n?.at ?? null, note: n?.note ?? null },
        "next",
        (d) =>
          d.lead.next
            ? `${d.lead.next.kind === "postpone" ? "Відкладено до" : "Наступний крок:"} ${whenLabel(d.lead.next.at)}`
            : "Крок прибрано",
      );
    },
  };

  if (failed && !detail) {
    return (
      <div className="tg-fade px-6 pt-24 text-center">
        <p className="mb-6 text-[15px] text-[#8E8E93]">{failed}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="tg-press rounded-full px-6 py-3 text-[15px] font-semibold text-white"
          style={{ background: PINK }}
        >
          Спробувати ще раз
        </button>
      </div>
    );
  }

  // Шапка — з картки або (поки вантажиться) з рядка списку.
  const head = detail
    ? {
        name: detail.lead.name,
        number: detail.lead.number,
        source: detail.lead.source,
        createdAt: detail.lead.createdAt,
        phone: detail.lead.phone,
        email: detail.lead.email,
        locale: detail.lead.locale,
        color: detail.order
          ? ORDER_META[detail.order.status].color
          : LEAD_META[detail.lead.status].color,
      }
    : preview
      ? {
          name: preview.name,
          number: preview.number,
          source: preview.source,
          createdAt: preview.createdAt,
          phone: preview.phone,
          email: null,
          locale: null,
          color: preview.order
            ? ORDER_META[preview.order.status].color
            : LEAD_META[preview.status].color,
        }
      : null;

  const tel = head ? e164(head.phone) : null;

  return (
    <div className="px-5 pb-32 pt-2">
      {head ? (
        <Hero head={head} now={now} />
      ) : (
        <div className="flex flex-col items-center pt-8">
          <div className="tg-shimmer h-[84px] w-[84px] !rounded-full" />
          <div className="tg-shimmer mt-6 h-6 w-48" />
          <div className="tg-shimmer mt-3 h-3 w-32" />
        </div>
      )}

      {head && (
        <div ref={cta} className="tg-rise mt-7" style={{ ["--i" as string]: 1 }}>
          <ContactBar
            phone={head.phone}
            email={head.email}
            text={greeting(head.name, {
              what: detail?.lead.lines[0]?.name ?? detail?.lead.article ?? preview?.what ?? null,
              order: head.source === "order" ? head.number : null,
              ru: (detail?.lead.locale ?? "ua") === "ru",
            })}
            onReach={reach}
            go={detail?.go ?? (preview?.callUrl ? { call: preview.callUrl } : null)}
            absent={absentChannels(detail?.lead.touches ?? [])}
          />
        </div>
      )}

      <div className="mt-4 space-y-3">
        {detail ? (
          <Body
            detail={detail}
            busy={busy}
            mutate={mutate}
            onLocal={setDetail}
            now={now}
            onStep={setStep}
            search={search}
          />
        ) : (
          <BodySkeleton />
        )}
      </div>

      {step && (
        <ContactSheet
          key={JSON.stringify(step)}
          step={step}
          now={now}
          attempts={detail ? attemptsSinceContact(detail.lead.touches) : 0}
          current={detail?.lead.next ?? null}
          onClose={() => setStep(null)}
          onStep={setStep}
          act={act}
        />
      )}

      {/* Плаваюча кнопка дзвінка */}
      {tel && (
        <a
          href={`tel:${tel}`}
          onClick={(e) => {
            e.preventDefault();
            haptic("tap");
            reach("call");
            openApp(detail?.go?.call ?? preview?.callUrl, `tel:${tel}`);
          }}
          className="fixed left-1/2 z-40 flex items-center gap-2 rounded-full px-6 py-3.5 text-[15px] font-semibold text-white shadow-[0_16px_40px_-10px_rgba(242,39,126,0.9)]"
          style={{
            background: PINK,
            bottom:
              "calc(20px + var(--tg-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)))",
            transform: `translate(-50%, ${ctaHidden ? "0" : "140%"})`,
            opacity: ctaHidden ? 1 : 0,
            transition: "transform .45s cubic-bezier(.34,1.56,.64,1), opacity .25s",
          }}
          aria-hidden={!ctaHidden}
          tabIndex={ctaHidden ? 0 : -1}
        >
          <IconPhone size={18} /> Подзвонити
        </a>
      )}
    </div>
  );
}

/* ---------------- Шапка ---------------- */

type Head = {
  name: string;
  number: string;
  source: string;
  createdAt: string;
  phone: string;
  email: string | null;
  locale: string | null;
  color: string;
};

function Hero({ head, now }: { head: Head; now: number }) {
  const toast = useToast();
  const src = sourceMeta(head.source);
  const rel = ago(head.createdAt, now);
  return (
    // data-hero і view-transition-name — для переходу «шапка ↔ картка в списку» (MiniApp.tsx).
    <header
      data-hero
      className="flex flex-col items-center pt-6 text-center"
      style={{ viewTransitionName: "tg-hero" }}
    >
      <Avatar name={head.name} color={head.color} size={84} glow />
      <button
        type="button"
        onClick={async () => {
          if (await copyText(head.number)) {
            haptic("tap");
            toast("ok", "Номер заявки скопійовано");
          }
        }}
        className="tg-press mt-5 flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[12px] text-[#8E8E93]"
      >
        <SourceIcon kind={src.kind} size={14} />
        <span>{src.label}</span>
        <span className="text-[#5A5A60]">·</span>
        <span className="tg-num tracking-[0.04em]">{head.number}</span>
      </button>
      <h1 className="mt-3 text-[30px] font-semibold leading-[1.1] tracking-[-0.025em] text-white">
        {displayName(head.name)}
      </h1>
      <p className="mt-2 text-[13px] text-[#8E8E93]">
        {kyivDateTime(head.createdAt)}
        {rel.includes(",") ? "" : ` · ${rel}`}
        {head.locale ? ` · ${head.locale === "ru" ? "RU" : "UA"}` : ""}
      </p>
    </header>
  );
}

/* ---------------- Звʼязатися ---------------- */

const REACH_KEY = "tg-crm:reach";

/** Месенджери, де останній запис — «Номера немає»: кнопку перекреслюємо (тиснути можна). */
function absentChannels(touches: TgTouch[]): Partial<Record<TouchChannel, boolean>> {
  const seen = new Set<TouchChannel>();
  const out: Partial<Record<TouchChannel, boolean>> = {};
  for (const t of [...touches].sort((a, b) => b.at.localeCompare(a.at))) {
    if (seen.has(t.channel)) continue;
    seen.add(t.channel);
    if (noMessenger(t)) out[t.channel] = true;
  }
  return out;
}

function ContactBar({
  phone,
  email,
  text,
  onReach,
  go,
  absent,
}: {
  phone: string;
  email: string | null;
  /** Привітання: у WhatsApp і SMS підставляється, для Viber і Telegram — копіюється. */
  text: string;
  onReach: (channel: TouchChannel) => void;
  /** Підписані https-посилання на дзвінок і месенджери (lib/tg-app/go.ts). */
  go: Partial<Record<GoChannel, string>> | null;
  /** Де номера немає (з журналу контактів). */
  absent: Partial<Record<TouchChannel, boolean>>;
}) {
  const toast = useToast();
  const tel = e164(phone);
  if (!tel) {
    return email ? (
      <a
        href={`mailto:${email}`}
        className="tg-press flex items-center justify-center gap-2 rounded-full py-4 font-semibold text-white"
        style={{ background: PINK }}
      >
        <IconMail size={18} /> {email}
      </a>
    ) : null;
  }
  const digits = digitsOnly(tel);
  const body = encodeURIComponent(text);
  // Viber і Telegram не приймають текст у посиланні — кладемо привітання в буфер, вставити одним дотиком.
  const copyGreeting = async () => {
    if (await copyText(text)) toast("ok", "Привітання скопійовано — вставте в чат");
  };
  return (
    <div>
      <a
        href={`tel:${tel}`}
        onClick={(e) => {
          e.preventDefault();
          haptic("tap");
          onReach("call");
          openApp(go?.call, `tel:${tel}`);
        }}
        className="tg-press flex items-center justify-between rounded-full py-2 pl-2 pr-6 text-white shadow-[0_18px_44px_-14px_rgba(242,39,126,0.85)]"
        style={{ background: `linear-gradient(135deg, ${PINK}, #FF4D97)` }}
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/20">
          <IconPhone size={20} />
        </span>
        <span className="flex flex-col items-end">
          <span className="text-[15px] font-semibold">Подзвонити</span>
          <span className="tg-num text-[13px] font-light tracking-[0.12em] text-white/85">
            {prettyPhone(phone)}
          </span>
        </span>
      </a>
      <div className="mt-3 grid grid-cols-4 gap-2">
        <Chip
          onClick={() => {
            void copyGreeting();
            onReach("viber");
            openApp(go?.viber, `viber://chat?number=%2B${digits}`);
          }}
          icon={<IconChat size={19} />}
          label="Viber"
          absent={absent.viber}
          tint="#8F7CFF"
        />
        <Chip
          onClick={() => {
            onReach("whatsapp");
            openApp(go?.whatsapp, `whatsapp://send?phone=${digits}&text=${body}`);
          }}
          icon={<IconWhatsApp size={19} />}
          label="WhatsApp"
          absent={absent.whatsapp}
          tint="#25D366"
        />
        <Chip
          onClick={() => {
            void copyGreeting();
            onReach("telegram");
            openTelegram(`https://t.me/+${digits}`);
          }}
          icon={<IconSend size={19} />}
          label="Telegram"
          absent={absent.telegram}
          tint="#3BB2F0"
        />
        <Chip
          onClick={() => {
            onReach("sms");
            openApp(go?.sms, `sms:${tel}?&body=${body}`);
          }}
          icon={<IconSms size={19} />}
          label="SMS"
          tint="#A1A1A6"
        />
      </div>
      <div className="mt-3 flex items-center justify-center gap-4 text-[13px] text-[#8E8E93]">
        <button
          type="button"
          onClick={async () => {
            if (await copyText(tel)) {
              haptic("tap");
              toast("ok", "Номер скопійовано");
            }
          }}
          className="tg-press flex items-center gap-1.5"
        >
          <IconCopy size={14} /> Копіювати номер
        </button>
        {email && (
          <a href={`mailto:${email}`} className="flex min-w-0 items-center gap-1.5">
            <IconMail size={14} /> <span className="truncate">{email}</span>
          </a>
        )}
      </div>
    </div>
  );
}

function Chip({
  href,
  onClick,
  icon,
  label,
  tint,
  absent = false,
}: {
  href?: string;
  onClick?: () => void;
  icon: ReactNode;
  label: string;
  tint?: string;
  /** Номера в цьому месенджері немає — перекреслено, але натиснути можна. */
  absent?: boolean;
}) {
  const cls =
    "tg-press flex h-[68px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-[20px] border border-white/[0.07] bg-white/[0.03] text-[12px] font-medium text-[#D1D1D6]";
  const inner = (
    <>
      <span style={{ color: tint ?? "#8E8E93", opacity: absent ? 0.35 : 1 }}>{icon}</span>
      <span
        className={`max-w-full truncate px-1 ${absent ? "text-[#6B6B73] line-through decoration-[#8E8E93]" : ""}`}
      >
        {label}
      </span>
      {absent && <span className="sr-only">: номера немає</span>}
    </>
  );
  const tap = () => {
    haptic("tap");
    onClick?.();
  };
  return href ? (
    <a href={href} onClick={tap} className={cls}>
      {inner}
    </a>
  ) : (
    <button type="button" onClick={tap} className={cls}>
      {inner}
    </button>
  );
}

/* ---------------- Тіло картки ---------------- */

function BodySkeleton() {
  return (
    <>
      <SkeletonCard />
      <SkeletonCard />
    </>
  );
}

type Mutate = (
  patch: TgPatch,
  key: string,
  okText?: string | ((d: TgLeadDetail) => string),
  action?: ToastAction,
) => Promise<boolean>;

/**
 * ⚠️ НАВІЩО: 14.12.2026 етап заявки перемкнувся «Нове» ↔ «Зв'язалися» 4 рази за 4 секунди —
 * випадкові дотики по шкалі. Тепер після вибору етапу шкала не реагує, поки зберігається,
 * і ще STAGE_LOCK_MS; а в тості — «Скасувати», що повертає попередній етап.
 */
const STAGE_LOCK_MS = 1000;

function Body({
  detail,
  busy,
  mutate,
  onLocal,
  now,
  onStep,
  search,
}: {
  detail: TgLeadDetail;
  busy: string | null;
  mutate: Mutate;
  /** Миттєво показати зміну, не чекаючи сервера (після відповіді прийде справжній стан). */
  onLocal: (d: TgLeadDetail) => void;
  now: number;
  onStep: (s: ContactStep) => void;
  search: (q: string, signal: AbortSignal) => Promise<TgProduct[]>;
}) {
  const { lead, order } = detail;

  const [closing, setClosing] = useState<LeadExit | null>(null);
  const [itemSheet, setItemSheet] = useState<ItemSheetMode | null>(null);
  // Після зміни складу — нова сума в підказці: чек заявки або «разом» замовлення.
  const sumText = (d: TgLeadDetail) =>
    d.order
      ? ` · разом ${uah(d.order.total)}`
      : d.lead.value !== null
        ? ` · чек ${uah(d.lead.value)}`
        : "";
  const itemsLocked = Boolean(
    order && (order.status === "cancelled" || order.status === "refunded"),
  );

  // Пауза шкали після вибору етапу (див. STAGE_LOCK_MS).
  const [stageLocked, setStageLocked] = useState(false);
  const lockTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (lockTimer.current) clearTimeout(lockTimer.current);
    },
    [],
  );
  const holdStages = async (run: () => Promise<boolean>) => {
    if (lockTimer.current) clearTimeout(lockTimer.current);
    setStageLocked(true);
    await run();
    lockTimer.current = setTimeout(() => setStageLocked(false), STAGE_LOCK_MS);
  };

  // «Скасувати» — лише для звичайних кроків: «Викупив», «Доставлено» тощо й так питають підтвердження.
  const undoTo = (label: string, patch: TgPatch): ToastAction => ({
    label: "Скасувати",
    run: () => {
      haptic("tap");
      void holdStages(() => mutate(patch, "status", `Повернули: ${label}`));
    },
  });

  const changeLead = async (s: LeadStatus) => {
    if (s === lead.status || busy || stageLocked) return;
    const m = leadMeta(s, lead.inProgressAt);
    if (m.terminal && !(await confirmDialog(`Позначити «${m.label}»?\n\n${m.hint}`))) return;
    haptic("select");
    const prev = lead.status;
    onLocal({ ...detail, lead: { ...lead, status: s } });
    await holdStages(() =>
      mutate(
        { op: "status", status: s },
        "status",
        m.label,
        m.terminal
          ? undefined
          : undoTo(leadMeta(prev, lead.inProgressAt).label, { op: "status", status: prev }),
      ),
    );
  };

  const changeOrder = async (s: OrderStatus) => {
    if (!order || s === order.status || busy || stageLocked) return;
    const m = orderMeta(s, order.flow);
    if (m.terminal && !(await confirmDialog(`Позначити «${m.label}»?\n\n${m.hint}`))) return;
    haptic("select");
    const prev = order.status;
    onLocal({ ...detail, order: { ...order, status: s } });
    await holdStages(() =>
      mutate(
        { op: "orderStatus", status: s },
        "status",
        m.label,
        m.terminal
          ? undefined
          : undoTo(orderMeta(prev, order.flow).label, { op: "orderStatus", status: prev }),
      ),
    );
  };

  // Накладений платіж ↔ передоплата: змінює етапи замовлення (з «Оплачено» чи без) і кнопки в чаті.
  const changePayment = async (prepaid: boolean) => {
    if (!order || prepaid === order.flow.prepaid || busy) return;
    haptic("select");
    const flow = { ...order.flow, prepaid };
    onLocal({ ...detail, order: { ...order, flow, payment: payLabel(flow) } });
    await mutate({ op: "payment", prepaid }, "payment", prepaid ? "Передоплата" : payLabel(flow));
  };

  const reasonMode = reasonModeFor(lead.status, Boolean(order));
  let i = 2;

  // Наступний крок — для відкритої заявки; у замовлення — поки чекає підтвердження або крок уже є.
  const open = lead.status !== "won" && lead.status !== "lost" && lead.status !== "unqualified";
  const showNext = open && (!order || order.status === "pending" || lead.next !== null);
  const giveUp =
    leadExits(lead.status).find((e) => e.status === "lost" && lead.status === "new") ?? null;

  const changeManager = async (value: Manager) => {
    if (value === lead.manager || busy) return;
    haptic("select");
    onLocal({ ...detail, lead: { ...lead, manager: value } });
    await mutate({ op: "manager", value }, "manager", `Відповідальний: ${value}`);
  };

  return (
    <>
      <ManagerBlock
        i={i++}
        current={lead.manager}
        busy={busy === "manager"}
        disabled={Boolean(busy)}
        onPick={changeManager}
      />

      {showNext && (
        <NextStepBlock
          i={i++}
          next={lead.next}
          attempts={attemptsSinceContact(lead.touches)}
          lastTouch={lead.touches[0] ?? null}
          now={now}
          onStep={onStep}
          onGiveUp={giveUp && !order ? () => setClosing(giveUp) : null}
        />
      )}

      {order ? (
        <StageTrack
          i={i++}
          title="Замовлення"
          {...orderSteps(order.flow, order.status)}
          meta={orderMetaMap(order.flow)}
          current={order.status}
          busy={busy === "status" || busy === "payment"}
          locked={stageLocked}
          onPick={changeOrder}
          note={`У CRM: ${leadMeta(lead.status, lead.inProgressAt).label}`}
          top={
            // Про оплату домовляються на першому дзвінку; після оплати чи відправки вже не перемикаємо.
            order.status === "pending" || order.status === "processing" ? (
              <PaymentSwitch flow={order.flow} disabled={Boolean(busy)} onChange={changePayment} />
            ) : null
          }
        />
      ) : (
        <StageTrack
          i={i++}
          title="Етап угоди"
          path={LEAD_PATH}
          exits={[]}
          meta={leadMetaMap(lead.inProgressAt)}
          current={lead.status}
          busy={busy === "status"}
          locked={stageLocked}
          onPick={changeLead}
          exitItems={leadExits(lead.status).map((e) => ({
            key: e.status,
            label: e.label,
            onClick: () => {
              haptic("tap");
              setClosing(e);
            },
          }))}
        />
      )}

      {closing && (
        <ReasonSheet
          exit={closing}
          color={LEAD_META[closing.status].color}
          onClose={() => setClosing(null)}
          onConfirm={async (reason) => {
            const exit = closing;
            setClosing(null);
            onLocal({ ...detail, lead: { ...lead, status: exit.status, lossReason: reason } });
            await mutate(
              { op: "close", status: exit.status, reason },
              "status",
              `${exit.label}: ${reason}`,
            );
          }}
        />
      )}

      {reasonMode && (
        <ReasonBlock
          i={i++}
          key={`${lead.id}:${reasonMode}`}
          mode={reasonMode}
          server={reasonMode === "loss" ? lead.lossReason : lead.qualificationReason}
          presets={reasonMode === "loss" ? closeReasons(lead.status, lead.inProgressAt) : undefined}
          saving={busy === "reason"}
          onSave={(value) =>
            mutate({ op: "reason", kind: reasonMode, value }, "reason", "Причину збережено")
          }
        />
      )}

      {!order && lead.article && (
        <Section i={i++} title="Підбір зі статті">
          <p className="text-[16px] font-medium leading-snug text-white">{lead.article}</p>
          <p className="mt-2 text-[13px] text-[#8E8E93]">
            Клієнт читав статтю й попросив допомогти з вибором.
          </p>
        </Section>
      )}

      {order ? (
        <OrderBlock
          i={i++}
          order={order}
          busy={busy === "items"}
          onEdit={itemsLocked ? undefined : (line) => setItemSheet({ kind: "edit", line })}
          onAdd={itemsLocked ? undefined : () => setItemSheet({ kind: "add" })}
        />
      ) : (
        <Section
          i={i++}
          title={lead.lines.length ? `Товари · ${lead.lines.length}` : "Товари"}
          aside={busy === "items" ? <Spinner className="text-[#8E8E93]" /> : null}
        >
          {lead.lines.length ? (
            <Lines lines={lead.lines} onEdit={(line) => setItemSheet({ kind: "edit", line })} />
          ) : (
            <p className="text-[13.5px] leading-relaxed text-[#8E8E93]">
              Що бере клієнт — додайте, і чек порахується сам.
            </p>
          )}
          <AddItemButton
            onClick={() => setItemSheet({ kind: "add" })}
            disabled={busy === "items"}
          />
          {lead.valueFromLines && lead.value !== null && (
            <div className="mt-5 flex items-baseline justify-between border-t border-white/[0.07] pt-4">
              <span className="tg-label">{VALUE_TITLE[lead.status] ?? "Очікуваний чек"}</span>
              <span
                className="tg-num text-[28px] font-semibold tracking-[-0.02em] text-white"
                style={{ color: lead.status === "won" ? "#3DDC97" : undefined }}
              >
                {num(lead.value)}{" "}
                <span className="text-[16px] font-medium text-[#8E8E93]">грн</span>
              </span>
            </div>
          )}
        </Section>
      )}

      {detail.purchases?.length > 0 && <LeadPurchases i={i++} list={detail.purchases} />}

      {itemSheet && (
        <ItemSheet
          key={itemSheet.kind === "edit" ? itemSheet.line.key : "add"}
          mode={itemSheet}
          isOrder={Boolean(order)}
          search={search}
          onClose={() => setItemSheet(null)}
          onAdd={(d) => {
            setItemSheet(null);
            void mutate(
              { op: "addItem", slug: d.slug, name: d.name, qty: d.qty, price: d.price },
              "items",
              (r) => `Додано${sumText(r)}`,
            );
          }}
          onSave={(key, qty, price) => {
            setItemSheet(null);
            void mutate(
              { op: "updateItem", key, qty, price },
              "items",
              (r) => `Збережено${sumText(r)}`,
            );
          }}
          onRemove={(key) => {
            setItemSheet(null);
            void mutate({ op: "removeItem", key }, "items", (r) => `Прибрано${sumText(r)}`);
          }}
        />
      )}

      {/* Чек руками — лише коли товарів із ціною немає (консультація); інакше він рахується з них. */}
      {!order && lead.status !== "unqualified" && !lead.valueFromLines && (
        <ValueBlock
          i={i++}
          key={lead.id}
          status={lead.status}
          server={lead.value}
          saving={busy === "value"}
          onSave={(value) => mutate({ op: "value", value }, "value", "Суму збережено")}
        />
      )}

      {/* Викуплено → дата, канал (продаж не з сайту) і дохід — для вкладки «Продажі». */}
      {lead.status === "won" && (
        <SaleBlock
          i={i++}
          key={`sale:${lead.id}`}
          wonAt={lead.wonAt}
          channel={saleChannelLabel(lead.channel)}
          server={lead.income}
          saving={busy === "income"}
          onSave={(value) => mutate({ op: "income", value }, "income", "Дохід збережено")}
        />
      )}

      <NotesBlock
        i={i++}
        key={`notes:${lead.id}`}
        server={lead.notes}
        saving={busy === "notes"}
        onSave={(value) => mutate({ op: "notes", value }, "notes")}
      />

      {lead.origin.length > 0 && <OriginBlock i={i++} lines={lead.origin} />}

      {detail.events.length + lead.touches.length > 0 && (
        <Timeline i={i++} events={detail.events} touches={lead.touches} flow={order?.flow} />
      )}

      <button
        type="button"
        onClick={() => openExternal(detail.crmUrl)}
        className="tg-press tg-rise flex w-full items-center justify-center gap-1.5 py-5 text-[13px] font-medium text-[#8E8E93]"
        style={{ ["--i" as string]: i }}
      >
        Відкрити в CRM на сайті <IconArrowUpRight size={14} />
      </button>
    </>
  );
}

/* ---------------- Відповідальний ---------------- */

function ManagerBlock({
  i,
  current,
  busy,
  disabled,
  onPick,
}: {
  i: number;
  current: string | null;
  busy: boolean;
  disabled: boolean;
  onPick: (m: Manager) => void;
}) {
  return (
    <Section
      i={i}
      title="Відповідальний"
      aside={
        busy ? (
          <Spinner className="text-[#8E8E93]" />
        ) : current ? null : (
          <span className="text-[12px] text-[#5A5A60]">не призначено</span>
        )
      }
    >
      <div className="flex gap-2">
        {MANAGERS.map((m) => {
          const on = m === current;
          return (
            <button
              key={m}
              type="button"
              disabled={disabled}
              aria-pressed={on}
              onClick={() => onPick(m)}
              className={`tg-press h-11 min-w-0 flex-1 truncate rounded-full border px-3 text-[14px] font-semibold transition-colors disabled:opacity-60 ${
                on
                  ? "border-white/[0.16] bg-white/[0.12] text-white"
                  : "border-white/[0.07] bg-white/[0.03] text-[#8E8E93]"
              }`}
            >
              {m}
            </button>
          );
        })}
      </div>
    </Section>
  );
}

/* ---------------- Оплата замовлення ---------------- */

const ALL_ORDER = Object.keys(ORDER_META) as OrderStatus[];
const orderMetaMap = (flow: OrderFlow) =>
  Object.fromEntries(ALL_ORDER.map((s) => [s, orderMeta(s, flow)])) as Record<
    OrderStatus,
    StatusMeta
  >;

/** Як у картці в чаті (paymentLabel у lib/telegram/cards.ts) — до відповіді сервера. */
const payLabel = (flow: OrderFlow) =>
  flow.prepaid ? "Передоплата" : flow.pickup ? "Оплата на місці" : "Накладений платіж";

function PaymentSwitch({
  flow,
  disabled,
  onChange,
}: {
  flow: OrderFlow;
  disabled: boolean;
  onChange: (prepaid: boolean) => void;
}) {
  const options = [
    // «При отриманні» — як на чекауті; повна назва «Накладений платіж» не влазить у половину екрана.
    { prepaid: false, label: flow.pickup ? "На місці" : "При отриманні" },
    { prepaid: true, label: "Передоплата" },
  ];
  return (
    <div className="mb-6">
      <div className="mb-2 text-[11.5px] text-[#5A5A60]">Оплата</div>
      <div className="relative grid grid-cols-2 rounded-full border border-white/[0.07] bg-white/[0.03] p-1">
        <span
          className="absolute bottom-1 left-1 top-1 rounded-full bg-white/[0.1]"
          style={{
            width: "calc((100% - 8px) / 2)",
            transform: `translateX(${flow.prepaid ? 100 : 0}%)`,
            transition: "transform .45s cubic-bezier(.34,1.56,.64,1)",
          }}
          aria-hidden
        />
        {options.map((o) => {
          const on = o.prepaid === flow.prepaid;
          return (
            <button
              key={String(o.prepaid)}
              type="button"
              disabled={disabled}
              aria-pressed={on}
              onClick={() => onChange(o.prepaid)}
              className={`relative z-10 h-10 truncate px-2 text-[13.5px] font-semibold transition-colors duration-300 disabled:opacity-60 ${
                on ? "text-white" : "text-[#8E8E93]"
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------- Шкала етапів ---------------- */

function StageTrack<S extends string>({
  i,
  title,
  path,
  exits,
  meta,
  current,
  busy,
  locked = false,
  onPick,
  note,
  top,
  exitItems,
}: {
  i: number;
  title: string;
  path: S[];
  exits: S[];
  meta: Record<S, StatusMeta>;
  current: S;
  busy: boolean;
  /** Пауза після вибору етапу: кнопки не реагують, але без спінера (уже збережено). */
  locked?: boolean;
  onPick: (s: S) => void;
  note?: string;
  top?: ReactNode;
  /** Свої кнопки виходу (для заявки — leadExits: назва й причина залежать від етапу). */
  exitItems?: { key: string; label: string; onClick: () => void }[];
}) {
  const idx = path.indexOf(current);
  const out = idx < 0;
  const cur = meta[current];
  const progress = out ? 0 : idx / (path.length - 1);
  const next = !out && idx < path.length - 1 ? path[idx + 1] : null;

  return (
    <Section
      i={i}
      title={title}
      aside={
        busy ? (
          <Spinner className="text-[#8E8E93]" />
        ) : (
          <span className="tg-num text-[12px] text-[#5A5A60]">
            {out ? "закрито" : `${idx + 1} / ${path.length}`}
          </span>
        )
      }
    >
      {top}
      <div key={current} className="tg-fade">
        <div className="text-[24px] font-semibold tracking-[-0.02em]" style={{ color: cur.color }}>
          {cur.label}
        </div>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#8E8E93]">{cur.hint}</p>
      </div>

      {/* Шкала: рівні колонки — точка й підпис по центру колонки, підписи не налазять один на одного */}
      <div className="relative -mx-2 mt-6" style={{ ["--half" as string]: `${50 / path.length}%` }}>
        <div className="absolute left-[var(--half)] right-[var(--half)] top-[17px] h-[2px] rounded-full bg-white/[0.08]" />
        <div
          className="absolute left-[var(--half)] top-[17px] h-[2px] rounded-full"
          style={{
            width: `calc((100% - 2 * var(--half)) * ${progress})`,
            background: `linear-gradient(90deg, ${PINK}, ${cur.color})`,
            boxShadow: `0 0 12px ${cur.color}99`,
            transition: "width .8s cubic-bezier(.34,1.56,.64,1), background .4s",
          }}
        />
        <div
          className="relative grid"
          style={{ gridTemplateColumns: `repeat(${path.length}, minmax(0, 1fr))` }}
        >
          {path.map((s, n) => {
            const done = !out && n < idx;
            const on = !out && n === idx;
            const m = meta[s];
            return (
              <button
                key={s}
                type="button"
                disabled={busy || locked}
                onClick={() => onPick(s)}
                className="flex flex-col items-center gap-2.5 pb-1 pt-2 disabled:opacity-60"
                aria-label={m.label}
              >
                <span
                  className={`block h-[18px] w-[18px] rounded-full ${on ? "tg-ring" : ""}`}
                  style={{
                    background: on ? m.color : done ? "#F5F5F7" : "#111113",
                    border: `2px solid ${on ? m.color : done ? "#F5F5F7" : "rgba(255,255,255,0.18)"}`,
                    transform: on ? "scale(1.15)" : "scale(1)",
                    transition: "all .45s cubic-bezier(.34,1.56,.64,1)",
                    ["--ring" as string]: `${m.color}88`,
                  }}
                />
                <span
                  className="max-w-full truncate text-[10px] font-medium tracking-[-0.01em]"
                  style={{ color: on ? m.color : done ? "#D1D1D6" : "#5A5A60" }}
                >
                  {m.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Наступний крок */}
      {next && (
        <button
          type="button"
          disabled={busy || locked}
          onClick={() => onPick(next)}
          className="tg-press mt-5 flex h-[52px] w-full items-center justify-between rounded-full bg-white pl-6 pr-2 text-[15px] font-semibold text-[#09090B] disabled:opacity-60"
        >
          <span>Далі: {meta[next].label}</span>
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#09090B] text-white">
            →
          </span>
        </button>
      )}

      {/* Вихід зі шляху */}
      <div className="mt-3 flex gap-2">
        {exitItems?.map((x) => (
          <button
            key={x.key}
            type="button"
            disabled={busy || locked}
            onClick={x.onClick}
            className="tg-press h-11 min-w-0 flex-1 truncate rounded-full px-3 text-[13.5px] font-medium text-[#8E8E93] disabled:opacity-60"
            style={{
              background: "rgba(255,255,255,0.03)",
              boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.07)",
            }}
          >
            {x.label}
          </button>
        ))}
        {exits.map((s) => {
          const m = meta[s];
          const on = s === current;
          return (
            <button
              key={s}
              type="button"
              disabled={busy || locked}
              onClick={() => onPick(s)}
              className="tg-press h-11 flex-1 rounded-full text-[13.5px] font-medium disabled:opacity-60"
              style={
                on
                  ? {
                      background: `${m.color}1F`,
                      color: m.color,
                      boxShadow: `inset 0 0 0 1.5px ${m.color}`,
                    }
                  : {
                      background: "rgba(255,255,255,0.03)",
                      color: "#8E8E93",
                      boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.07)",
                    }
              }
            >
              {m.label}
            </button>
          );
        })}
      </div>
      {note && <p className="mt-4 text-[12px] text-[#5A5A60]">{note}</p>}
    </Section>
  );
}

/* ---------------- Закрити заявку: причина обовʼязкова ---------------- */

const ALL_LEAD = Object.keys(LEAD_META) as LeadStatus[];
const leadMetaMap = (inProgressAt: string | null) =>
  Object.fromEntries(ALL_LEAD.map((s) => [s, leadMeta(s, inProgressAt)])) as Record<
    LeadStatus,
    StatusMeta
  >;

function ReasonSheet({
  exit,
  color,
  onClose,
  onConfirm,
}: {
  exit: LeadExit;
  color: string;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <Sheet
      onClose={onClose}
      title={exit.label}
      subtitle="Чому закриваємо? Це потрібно для статистики втрат."
    >
      <div className="flex flex-wrap gap-2">
        {exit.reasons.map((r) => {
          const on = reason === r;
          return (
            <button
              key={r}
              type="button"
              onClick={() => {
                haptic("select");
                setReason(r);
              }}
              className="tg-press rounded-full px-3.5 py-2.5 text-[14px] font-medium"
              style={
                on
                  ? { background: `${color}1F`, color, boxShadow: `inset 0 0 0 1.5px ${color}` }
                  : {
                      background: "rgba(255,255,255,0.04)",
                      color: "#D1D1D6",
                      boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.08)",
                    }
              }
            >
              {r}
            </button>
          );
        })}
      </div>
      <input
        value={exit.reasons.includes(reason) ? "" : reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={500}
        placeholder="Або своїми словами"
        enterKeyHint="done"
        className={`${inputCls} mt-3 h-12`}
      />
      <button
        type="button"
        disabled={!reason.trim()}
        onClick={() => onConfirm(reason.trim())}
        className="tg-press mt-5 h-[52px] w-full rounded-full text-[15px] font-semibold text-white disabled:opacity-40"
        style={{ background: color }}
      >
        Закрити заявку
      </button>
    </Sheet>
  );
}

/* ---------------- Причина ---------------- */

type ReasonMode = "qualification" | "loss";

/** Як у CRM (reason-input.tsx): для цільових — чому цільовий, для втрачених — чому втратили. */
function reasonModeFor(status: LeadStatus, isOrder: boolean): ReasonMode | null {
  if (status === "lost" || status === "unqualified") return "loss";
  if (!isOrder && ["qualified", "contacted", "in_progress", "won"].includes(status))
    return "qualification";
  return null;
}

const REASON_PRESETS: Record<ReasonMode, string[]> = {
  qualification: [
    "Серйозний інтерес",
    "Бюджет підтверджено",
    "Купить найближчим часом",
    "Постійний гравець",
    "Тренер / клуб",
  ],
  // Для закритої заявки — причини з lib/crm/status.ts (closeReasons), ті самі, що при закритті.
  loss: [],
};

function ReasonBlock({
  i,
  mode,
  server,
  saving,
  onSave,
  presets,
}: {
  i: number;
  mode: ReasonMode;
  presets?: string[];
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
  const color = mode === "loss" ? "#FF6B6B" : "#6FB6FF";

  return (
    <Section
      i={i}
      title={mode === "loss" ? "Причина" : "Чому цільовий"}
      aside={saving ? <Spinner className="text-[#8E8E93]" /> : null}
    >
      <div className="mb-3 flex flex-wrap gap-2">
        {(presets ?? REASON_PRESETS[mode]).map((p) => {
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
              className="tg-press rounded-full px-3.5 py-2 text-[13px] font-medium"
              style={
                on
                  ? { background: `${color}1F`, color, boxShadow: `inset 0 0 0 1.5px ${color}` }
                  : {
                      background: "rgba(255,255,255,0.03)",
                      color: "#A1A1A6",
                      boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.07)",
                    }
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
        className={`${inputCls} h-12`}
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

const fmtValue = (n: number | null) => (n === null ? "" : num(n));

function ValueBlock({
  i,
  status,
  server,
  saving,
  onSave,
}: {
  i: number;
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
      i={i}
      title={VALUE_TITLE[status] ?? "Очікуваний чек"}
      aside={saving ? <Spinner className="text-[#8E8E93]" /> : null}
    >
      <div className="flex items-baseline gap-2">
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
          aria-label="Сума, грн"
          className="tg-num min-w-0 flex-1 bg-transparent text-[40px] font-semibold tracking-[-0.03em] text-white placeholder:text-[#2C2C30] focus:outline-none"
          style={{ color: status === "won" ? "#3DDC97" : undefined }}
        />
        <span className="text-[16px] font-medium text-[#5A5A60]">грн</span>
      </div>
      <div className="mt-1 h-px bg-white/[0.08]" />
      {status === "won" && (
        <p className="mt-3 text-[12.5px] text-[#8E8E93]">
          Ця сума піде у виручку й у звіти реклами.
        </p>
      )}
    </Section>
  );
}

/* ---------------- Продаж: дата, канал, дохід ---------------- */

function SaleBlock({
  i,
  wonAt,
  channel,
  server,
  saving,
  onSave,
}: {
  i: number;
  wonAt: string | null;
  channel: string | null;
  server: number | null;
  saving: boolean;
  onSave: (v: number | null) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<number | null>(server);
  const editing = useRef(false);
  useEffect(() => {
    if (!editing.current) setDraft(server);
  }, [server]);
  const latest = useRef(draft);
  latest.current = draft;

  // Зберігаємо, коли поле втратило фокус або перемкнули знак (draft уже новий — беремо з ref).
  const commit = () => {
    editing.current = false;
    requestAnimationFrame(() => {
      const v = latest.current;
      if (v !== (server === null ? null : Math.round(server))) void onSave(v);
    });
  };

  return (
    <Section i={i} title="Продаж" aside={saving ? <Spinner className="text-[#8E8E93]" /> : null}>
      {(wonAt || channel) && (
        <p className="mb-4 text-[14px] text-[#D1D1D6]">
          {wonAt ? `Викуплено ${kyivDateTime(wonAt).split(",")[0]}` : ""}
          {wonAt && channel ? " · " : ""}
          {channel ?? ""}
        </p>
      )}
      <div className="tg-label mb-2.5">Дохід</div>
      <IncomeField
        value={draft}
        onChange={(v) => {
          editing.current = true;
          setDraft(v);
        }}
        onCommit={commit}
      />
      <p className="mt-2.5 text-[12.5px] text-[#8E8E93]">
        Скільки лишилось вам. Видно лише тут і у вкладці «Продажі».
      </p>
    </Section>
  );
}

/* ---------------- Нотатки ---------------- */

function NotesBlock({
  i,
  server,
  saving,
  onSave,
}: {
  i: number;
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
      i={i}
      title="Нотатки"
      aside={
        saving ? (
          <Spinner className="text-[#8E8E93]" />
        ) : state === "saved" ? (
          <span className="tg-fade text-[12px] font-medium" style={{ color: "#3DDC97" }}>
            Збережено
          </span>
        ) : state === "dirty" ? (
          <span className="text-[12px] text-[#5A5A60]">пишу…</span>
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
        placeholder="Розмір, колір, оплата, коли передзвонити…"
        className={`${inputCls} resize-none py-3.5 leading-relaxed`}
      />
    </Section>
  );
}

/* ---------------- Замовлення / товари ---------------- */

function OrderBlock({
  i,
  order,
  busy,
  onEdit,
  onAdd,
}: {
  i: number;
  order: NonNullable<TgLeadDetail["order"]>;
  busy: boolean;
  /** Немає — замовлення скасоване, склад не правиться. */
  onEdit?: (line: TgLine) => void;
  onAdd?: () => void;
}) {
  return (
    <Section
      i={i}
      title={`Склад · ${order.lines.length}`}
      aside={busy ? <Spinner className="text-[#8E8E93]" /> : null}
    >
      <Lines lines={order.lines} onEdit={onEdit} />
      {onAdd && <AddItemButton onClick={onAdd} disabled={busy} />}
      <div className="mt-5 space-y-3 border-t border-white/[0.07] pt-4 text-[14px]">
        <Row
          icon={<IconTruck size={16} />}
          v={`${order.delivery}${order.deliveryMethod === "pickup" ? "" : order.shipping > 0 ? ` · ${uah(order.shipping)}` : " · безкоштовно"}`}
        />
        {order.place && <Row icon={<IconPin size={16} />} v={order.place} />}
        <Row icon={<IconCard size={16} />} v={order.payment} />
        {order.promoCode && (
          <Row
            icon={<IconTag size={16} />}
            v={`${order.promoCode}${order.promoPercent ? ` · −${order.promoPercent} %` : ""}${order.discount > 0 ? ` · −${uah(order.discount)}` : ""}`}
          />
        )}
        {order.comment && (
          <p className="rounded-2xl bg-white/[0.03] px-4 py-3 text-[13.5px] italic leading-relaxed text-[#D1D1D6]">
            «{order.comment}»
          </p>
        )}
      </div>
      <div className="mt-5 flex items-baseline justify-between border-t border-white/[0.07] pt-4">
        <span className="tg-label">Разом</span>
        <span className="tg-num text-[28px] font-semibold tracking-[-0.02em] text-white">
          {num(order.total)} <span className="text-[16px] font-medium text-[#8E8E93]">грн</span>
        </span>
      </div>
    </Section>
  );
}

function Row({ icon, v }: { icon: ReactNode; v: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 text-[#5A5A60]">{icon}</span>
      <span className="text-[#D1D1D6]">{v}</span>
    </div>
  );
}

/* ---------------- Звідки клієнт ---------------- */

function OriginBlock({ i, lines }: { i: number; lines: string[] }) {
  // Рядки з lib/telegram/cards.ts (originText): «📍 …», «🕐 Перший візит: …», «🤝 …».
  const rows = lines.map((l) => {
    if (l.startsWith("🕐"))
      return { k: "Перший візит", v: l.replace(/^🕐\s*Перший візит:\s*/u, "") };
    if (l.startsWith("🤝")) return { k: "Канал", v: l.replace(/^🤝\s*/u, "") };
    return { k: "Цей візит", v: l.replace(/^📍\s*/u, "") };
  });
  return (
    <Section i={i} title="Звідки клієнт">
      <div className="space-y-3">
        {rows.map((r) => (
          <div key={r.k + r.v}>
            <div className="text-[11.5px] text-[#5A5A60]">{r.k}</div>
            <div className="mt-0.5 break-words text-[14px] text-[#D1D1D6]">{r.v}</div>
          </div>
        ))}
      </div>
    </Section>
  );
}

/* ---------------- Історія ---------------- */

function eventMeta(e: TgEvent, s: string | null, flow?: OrderFlow): StatusMeta | null {
  if (!s) return null;
  if (e.kind === "order")
    return ORDER_META[s as OrderStatus]
      ? flow
        ? orderMeta(s as OrderStatus, flow)
        : ORDER_META[s as OrderStatus]
      : null;
  return LEAD_META[s as LeadStatus] ?? null;
}

type Row = { at: string; event?: TgEvent; touch?: TgTouch };

function Timeline({
  i,
  events,
  touches,
  flow,
}: {
  i: number;
  events: TgEvent[];
  touches: TgTouch[];
  flow?: OrderFlow;
}) {
  const [all, setAll] = useState(false);
  // Етапи й контакти — в одній стрічці, новіші вгорі.
  const rows: Row[] = [
    ...events.map((e) => ({ at: e.at, event: e })),
    ...touches.map((t) => ({ at: t.at, touch: t })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const shown = all ? rows : rows.slice(0, 6);
  return (
    <Section i={i} title="Історія">
      <ol className="relative space-y-4 pl-6">
        <span className="absolute bottom-2 left-[5px] top-2 w-px bg-white/[0.08]" aria-hidden />
        {shown.map((r, n) => {
          const color = r.touch
            ? touchColor(r.touch.outcome)
            : (eventMeta(r.event!, r.event!.to, flow)?.color ?? "#5A5A60");
          const a = actor(r.touch ? r.touch.by : r.event!.by);
          return (
            <li key={`${r.at}:${n}`} className="relative">
              <span
                className="absolute -left-6 top-[5px] h-[11px] w-[11px] rounded-full"
                style={{ background: color, boxShadow: `0 0 0 3px #111113, 0 0 10px ${color}` }}
                aria-hidden
              />
              <div className="text-[14px] leading-snug text-white">
                {r.touch ? <TouchLine t={r.touch} /> : <EventLine e={r.event!} flow={flow} />}
              </div>
              <div className="mt-0.5 text-[12px] text-[#5A5A60]">
                {kyivDateTime(r.at)}
                {a.who ? ` · ${a.who}` : ""}
                {a.via ? ` · ${a.via}` : ""}
              </div>
            </li>
          );
        })}
      </ol>
      {rows.length > 6 && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          className="mt-4 text-[13px] font-semibold"
          style={{ color: PINK }}
        >
          {all ? "Згорнути" : `Показати все · ${rows.length}`}
        </button>
      )}
    </Section>
  );
}

function TouchLine({ t }: { t: TgTouch }) {
  return (
    <>
      <span className="text-[#8E8E93]">{CHANNEL_LABEL[t.channel]} · </span>
      <span style={{ color: touchColor(t.outcome) }}>
        {outcomeLabel(t.channel, t.outcome as TouchOutcome)}
      </span>
      {t.note && <span className="block text-[13px] text-[#8E8E93]">{t.note}</span>}
    </>
  );
}

function EventLine({ e, flow }: { e: TgEvent; flow?: OrderFlow }) {
  const to = eventMeta(e, e.to, flow);
  const from = eventMeta(e, e.from, flow);
  return (
    <>
      {e.kind === "order" && <span className="text-[#8E8E93]">Замовлення · </span>}
      {from ? (
        <>
          <span className="text-[#8E8E93]">{from.label}</span>
          <span className="mx-1.5 text-[#5A5A60]">→</span>
          <span style={{ color: to?.color }}>{to?.label ?? e.to}</span>
        </>
      ) : (
        <span>
          Створено <span className="text-[#5A5A60]">·</span>{" "}
          <span style={{ color: to?.color }}>{to?.label ?? e.to}</span>
        </span>
      )}
    </>
  );
}
