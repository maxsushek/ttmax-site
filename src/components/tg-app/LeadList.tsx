"use client";
// src/components/tg-app/LeadList.tsx — головний екран: скільки чекає дзвінка, динаміка, список.
// Свайп картки вправо — дзвінок клієнту (без відкриття картки).
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { TgLeadItem } from "@/lib/tg-app/types";
import {
  PINK,
  TAB_OF,
  TONE,
  ago,
  digitsOnly,
  displayName,
  e164,
  greeting,
  dueState,
  dueToday,
  kyivDay,
  leadMeta,
  urgency,
  shortWhen,
  num,
  orderMeta,
  plural,
  sourceMeta,
  uah,
  waiting,
  type Tab,
} from "./format";
import { IconClose, IconPhone, IconRefresh, IconSearch } from "./icons";
import { haptic, openApp } from "./telegram";
import { MAX_ATTEMPTS } from "@/lib/crm/cadence";
import { matchesQuery, searchKey } from "@/lib/crm/search";
import { Avatar, Logo, Mark, SkeletonCard, Spinner, StatusTag, useCountUp } from "./ui";

const TABS: { id: Tab; label: string }[] = [
  { id: "new", label: "Нові" },
  { id: "today", label: "Сьогодні" },
  { id: "work", label: "В роботі" },
  { id: "done", label: "Закриті" },
];

const DAYS = 14;

type Props = {
  items: TgLeadItem[] | null;
  me: string;
  now: number;
  refreshing: boolean;
  onRefresh: () => void;
  onOpen: (item: TgLeadItem) => void;
  tab: Tab;
  onTab: (t: Tab) => void;
};

export function LeadList({ items, me, now, refreshing, onRefresh, onOpen, tab, onTab }: Props) {
  const [query, setQuery] = useState("");

  const stats = useMemo(() => {
    const c: Record<Tab, number> = { new: 0, today: 0, work: 0, done: 0 };
    let late = 0;
    let workSum = 0;
    let wonSum = 0;
    let oldestNew: string | null = null;
    const monthAgo = now - 30 * 86_400_000;
    const days = new Map<string, number>();
    for (let d = DAYS - 1; d >= 0; d--) days.set(kyivDay(now - d * 86_400_000), 0);
    for (const it of items ?? []) {
      const t = TAB_OF[it.status];
      c[t] += 1;
      if (dueToday(it, now)) {
        c.today += 1;
        if (it.next && Date.parse(it.next.at) < now) late += 1;
      }
      if (t === "work") workSum += it.value ?? 0;
      if (it.status === "won" && Date.parse(it.wonAt ?? it.createdAt) >= monthAgo)
        wonSum += it.value ?? 0;
      if (it.status === "new" && (!oldestNew || it.createdAt < oldestNew)) oldestNew = it.createdAt;
      const k = kyivDay(Date.parse(it.createdAt));
      if (days.has(k)) days.set(k, (days.get(k) ?? 0) + 1);
    }
    return { c, late, workSum, wonSum, oldestNew, days: [...days.values()] };
  }, [items, now]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qd = digitsOnly(q);
    const qKey = searchKey(q);
    const list = (items ?? []).filter((it) => {
      if (!q) return tab === "today" ? dueToday(it, now) : TAB_OF[it.status] === tab;
      // Пошук іде по всіх вкладках; «Корбел» знаходить «Korbel» (lib/crm/search.ts).
      return (
        matchesQuery(it.name, q, qKey) ||
        it.number.toLowerCase().includes(q) ||
        matchesQuery(it.what, q, qKey) ||
        matchesQuery(it.rest, q, qKey) ||
        (qd.length >= 3 && digitsOnly(it.phone).includes(qd))
      );
    });
    // Закриті й пошук — як були (новіші вгорі); відкриті — за терміновістю наступного кроку.
    return q || tab === "done" ? list : [...list].sort((a, b) => urgency(a, now) - urgency(b, now));
  }, [items, query, tab, now]);

  const newCount = useCountUp(items ? stats.c.new : 0);
  const workCount = useCountUp(items ? stats.c.work : 0);
  const wonSum = useCountUp(items ? stats.wonSum : 0, 1100);
  const wait = stats.oldestNew ? waiting(stats.oldestNew, now) : null;
  const total14 = stats.days.reduce((a, b) => a + b, 0);

  return (
    <div className="px-5 pb-32 pt-4">
      {/* Шапка */}
      <header className="tg-fade flex items-center justify-between">
        <Logo animate />
        <button
          type="button"
          onClick={() => {
            haptic("tap");
            onRefresh();
          }}
          className="tg-press flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.03] text-[#8E8E93]"
          aria-label="Оновити"
        >
          {refreshing ? <Spinner /> : <IconRefresh size={17} />}
        </button>
      </header>

      {/* Головне число: скільки чекає дзвінка */}
      <section className="tg-rise mt-9" style={{ ["--i" as string]: 1 }}>
        <p className="text-[15px] text-[#8E8E93]">
          {greeting(now)}
          {me ? `, ${me}` : ""}
        </p>
        <div className="mt-1 flex items-end gap-4">
          <span
            className="tg-num text-[76px] font-semibold leading-[0.9] tracking-[-0.04em]"
            style={{ color: stats.c.new ? PINK : "#F5F5F7" }}
          >
            {Math.round(newCount)}
          </span>
          <div className="pb-1.5">
            <div className="text-[16px] font-medium leading-tight text-white">
              {plural(stats.c.new, ["нова заявка", "нові заявки", "нових заявок"])}
            </div>
            <div
              className="mt-1 text-[13px] font-medium"
              style={{ color: wait ? TONE[wait.tone] : "#3DDC97" }}
            >
              {items === null ? " " : wait ? `найдовше чекає ${wait.text}` : "усі опрацьовані"}
            </div>
          </div>
        </div>
      </section>

      {/* Заявки за 14 днів */}
      <section className="tg-rise mt-7" style={{ ["--i" as string]: 2 }}>
        <Bars values={stats.days} ready={items !== null} />
        <div className="mt-2 flex justify-between text-[11px] text-[#5A5A60]">
          <span>
            {total14} {plural(total14, ["заявка", "заявки", "заявок"])} за {DAYS} днів
          </span>
          <span>сьогодні</span>
        </div>
      </section>

      {/* Сьогодні / В роботі / Викуплено */}
      <section className="tg-rise mt-6 grid grid-cols-3 gap-2.5" style={{ ["--i" as string]: 3 }}>
        <StatTile
          label="Сьогодні"
          value={String(stats.c.today)}
          sub={stats.late ? `${stats.late} прострочено` : "за планом"}
          subColor={stats.late ? PINK : undefined}
          color={stats.late ? PINK : "#F5F5F7"}
          onClick={() => onTab("today")}
        />
        <StatTile
          label="В роботі"
          value={String(Math.round(workCount))}
          sub={stats.workSum ? uah(stats.workSum) : "—"}
          onClick={() => onTab("work")}
        />
        <StatTile
          label="Викуплено"
          value={num(wonSum)}
          sub="грн · 30 дн"
          color="#3DDC97"
          onClick={() => onTab("done")}
        />
      </section>

      {/* Пошук */}
      <label className="tg-rise relative mt-6 block" style={{ ["--i" as string]: 4 }}>
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#5A5A60]">
          <IconSearch size={17} />
        </span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Імʼя, телефон, номер, товар"
          inputMode="search"
          enterKeyHint="search"
          className="h-12 w-full rounded-full border border-white/[0.07] bg-white/[0.03] pl-11 pr-11 text-[16px] text-white transition-colors placeholder:text-[#5A5A60] focus:border-[#F2277E]/50 focus:bg-white/[0.05] focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[#8E8E93]"
            aria-label="Очистити"
          >
            <IconClose size={15} />
          </button>
        )}
      </label>

      {/* Вкладки з рожевим повзунком */}
      {!query && (
        <nav className="sticky top-0 z-20 -mx-5 mt-3 bg-[#09090B]/85 px-5 py-3 backdrop-blur-xl">
          <Tabs tab={tab} counts={stats.c} onTab={onTab} />
        </nav>
      )}

      {/* Список */}
      <div className={query ? "mt-5" : "mt-1"}>
        {items === null ? (
          <div className="space-y-3">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : visible.length === 0 ? (
          <div className="tg-fade flex flex-col items-center py-16 text-center">
            <div className="mb-5 opacity-40">
              <Mark size={34} />
            </div>
            <div className="text-[15px] text-[#8E8E93]">
              {query
                ? "Нічого не знайшли"
                : tab === "new"
                  ? "Нових заявок немає — усе опрацьовано"
                  : tab === "today"
                    ? "На сьогодні все — дзвінків за планом немає"
                    : "Тут поки порожньо"}
            </div>
          </div>
        ) : (
          <ul className="space-y-3" key={query ? "q" : tab}>
            {visible.map((it, i) => (
              <li key={it.id} className="tg-rise" style={{ ["--i" as string]: Math.min(i, 8) }}>
                <LeadCard item={it} now={now} onOpen={onOpen} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {items && items.length > 0 && !query && (
        <p className="mt-8 text-center text-[12px] text-[#5A5A60]">
          Свайп картки вправо — подзвонити
        </p>
      )}
    </div>
  );
}

/* ---------------- Стовпчики за 14 днів ---------------- */

function Bars({ values, ready }: { values: number[]; ready: boolean }) {
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    if (!ready) return;
    const t = requestAnimationFrame(() => setGrown(true));
    return () => cancelAnimationFrame(t);
  }, [ready]);
  const max = Math.max(1, ...values);
  return (
    <div className="flex h-16 items-end gap-[5px]" aria-hidden>
      {values.map((v, i) => {
        const today = i === values.length - 1;
        const h = v ? Math.max(10, (v / max) * 100) : 4;
        return (
          <span
            key={i}
            className="flex-1 rounded-full"
            style={{
              height: grown ? `${h}%` : "4%",
              background: today ? PINK : v ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.06)",
              boxShadow: today && v ? "0 0 16px -2px rgba(242,39,126,0.7)" : undefined,
              transition: `height .7s cubic-bezier(.34,1.56,.64,1) ${i * 30}ms`,
            }}
          />
        );
      })}
    </div>
  );
}

function StatTile({
  label,
  value,
  sub,
  color = "#F5F5F7",
  subColor,
  onClick,
}: {
  label: string;
  value: string;
  sub: string;
  color?: string;
  subColor?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="tg-surface tg-press min-w-0 px-3 py-3.5 text-left"
    >
      <div className="tg-label truncate !text-[9.5px]">{label}</div>
      <div
        className="tg-num mt-1.5 truncate text-[26px] font-semibold leading-none tracking-[-0.02em]"
        style={{ color }}
      >
        {value}
      </div>
      <div
        className="mt-1.5 truncate text-[11px] text-[#8E8E93]"
        style={subColor ? { color: subColor } : undefined}
      >
        {sub}
      </div>
    </button>
  );
}

/* ---------------- Вкладки ---------------- */

function Tabs({
  tab,
  counts,
  onTab,
}: {
  tab: Tab;
  counts: Record<Tab, number>;
  onTab: (t: Tab) => void;
}) {
  const idx = TABS.findIndex((t) => t.id === tab);
  return (
    <div className="relative grid grid-cols-4 rounded-full border border-white/[0.07] bg-white/[0.03] p-1">
      <span
        className="absolute bottom-1 left-1 top-1 rounded-full"
        style={{
          width: "calc((100% - 8px) / 4)",
          transform: `translateX(${idx * 100}%)`,
          background: PINK,
          boxShadow: "0 8px 24px -8px rgba(242,39,126,0.85)",
          transition: "transform .45s cubic-bezier(.34,1.56,.64,1)",
        }}
        aria-hidden
      />
      {TABS.map((t) => {
        const active = t.id === tab;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              if (active) return;
              haptic("select");
              onTab(t.id);
            }}
            className={`relative z-10 flex h-9 items-center justify-center gap-1 text-[13px] font-semibold transition-colors duration-300 ${
              active ? "text-white" : "text-[#8E8E93]"
            }`}
          >
            {t.label}
            {(t.id === "new" || t.id === "today") && counts[t.id] > 0 && (
              <span className={`tg-num text-[11px] ${active ? "text-white/75" : "text-[#5A5A60]"}`}>
                {counts[t.id]}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- Картка заявки зі свайпом «подзвонити» ---------------- */

const THRESH = 96;

function LeadCard({
  item,
  now,
  onOpen,
}: {
  item: TgLeadItem;
  now: number;
  onOpen: (item: TgLeadItem) => void;
}) {
  const src = sourceMeta(item.source);
  const meta = item.order
    ? orderMeta(item.order.status, item.order.flow)
    : leadMeta(item.status, item.inProgressAt);
  const isNew = item.status === "new";
  const tel = e164(item.phone);
  const closed = item.status === "won" || item.status === "lost" || item.status === "unqualified";
  const due = !closed && item.next ? dueState(item.next.at, now) : null;
  // Чекає першого контакту — показуємо, скільки; після першої спроби — план і лічильник спроб.
  const w = isNew && !item.lastTouch ? waiting(item.createdAt, now) : null;
  // Відкрита заявка в роботі без наступного кроку — «зависла»: підсвічуємо бурштиновим.
  const stale =
    !closed &&
    !item.next &&
    !item.order &&
    (item.status === "contacted" || item.status === "qualified" || (isNew && item.lastTouch));

  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const g = useRef<{ x: number; y: number; axis: "x" | "y" | null } | null>(null);
  const swiped = useRef(false);
  const armed = useRef(false);

  const open = () => {
    if (swiped.current) {
      swiped.current = false;
      return;
    }
    haptic("tap");
    onOpen(item);
  };

  const end = () => {
    const s = g.current;
    g.current = null;
    setDragging(false);
    if (s?.axis === "x" && armed.current) {
      haptic("success");
      if (tel) openApp(item.callUrl, `tel:${tel}`);
    }
    armed.current = false;
    setDx(0);
  };

  const style: CSSProperties = {
    transform: dx ? `translate3d(${dx}px,0,0)` : undefined,
    transition: dragging ? "none" : "transform .5s cubic-bezier(.34,1.56,.64,1)",
    touchAction: "pan-y",
  };

  return (
    <div className="relative">
      {/* Підкладка свайпу */}
      {tel && (
        <div
          className="absolute inset-0 flex items-center rounded-[24px] pl-6 text-white"
          style={{
            background: PINK,
            opacity: Math.min(1, dx / 40),
            boxShadow: dx >= THRESH ? "0 0 40px -6px rgba(242,39,126,0.9)" : undefined,
          }}
          aria-hidden
        >
          <span
            className="flex items-center gap-2 text-[14px] font-semibold"
            style={{
              transform: `scale(${dx >= THRESH ? 1.08 : 0.92})`,
              transition: "transform .25s cubic-bezier(.34,1.56,.64,1)",
            }}
          >
            <IconPhone size={20} /> Подзвонити
          </span>
        </div>
      )}

      <article
        role="button"
        tabIndex={0}
        data-lead-id={item.id}
        onClick={open}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            open();
          }
        }}
        onPointerDown={(e) => {
          if (!tel || e.pointerType === "mouse") return;
          g.current = { x: e.clientX, y: e.clientY, axis: null };
        }}
        onPointerMove={(e) => {
          const s = g.current;
          if (!s) return;
          const ddx = e.clientX - s.x;
          const ddy = e.clientY - s.y;
          if (!s.axis) {
            if (Math.abs(ddx) < 8 && Math.abs(ddy) < 8) return;
            s.axis = ddx > 0 && Math.abs(ddx) > Math.abs(ddy) * 1.3 ? "x" : "y";
            if (s.axis === "x") {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDragging(true);
            } else {
              g.current = null;
              return;
            }
          }
          swiped.current = true;
          const d = ddx <= 0 ? 0 : ddx < THRESH ? ddx : THRESH + (ddx - THRESH) * 0.3;
          setDx(Math.min(d, 150));
          const arm = ddx >= THRESH;
          if (arm !== armed.current) {
            armed.current = arm;
            haptic(arm ? "tap" : "select");
          }
        }}
        onPointerUp={end}
        onPointerCancel={end}
        className="relative flex items-center gap-3.5 rounded-[24px] border border-white/[0.07] bg-[#111113] p-4 transition-colors active:bg-[#151518]"
        style={style}
      >
        <Avatar name={item.name} color={meta.color} glow={isNew} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="truncate text-[16px] font-semibold tracking-[-0.01em] text-white">
              {displayName(item.name)}
            </h3>
            <span className="shrink-0 text-[12px] text-[#5A5A60]">
              {item.manager ? `${item.manager} · ` : ""}
              {ago(item.createdAt, now)}
            </span>
          </div>
          <p className="mt-0.5 truncate text-[13.5px] text-[#A1A1A6]">
            {item.what ?? src.label}
            {item.more > 0 && <span className="text-[#5A5A60]"> +{item.more}</span>}
          </p>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-2">
              <StatusTag meta={meta} />
              {w && (
                <span className="truncate text-[12px] font-medium" style={{ color: TONE[w.tone] }}>
                  · {w.text}
                </span>
              )}
              {due && item.next && (
                <span
                  className="truncate text-[12px] font-medium"
                  style={{ color: due.late ? due.color : "#8E8E93" }}
                >
                  ·{" "}
                  {due.late
                    ? due.text
                    : item.next.kind === "postpone"
                      ? `відкладено до ${shortWhen(item.next.at, now).replace(/^о /, "")}`
                      : Date.parse(item.next.at) - now < 2 * 3_600_000
                        ? due.text
                        : shortWhen(item.next.at, now)}
                </span>
              )}
              {stale && (
                <span className="truncate text-[12px] font-medium" style={{ color: TONE.warn }}>
                  · без кроку
                </span>
              )}
              {isNew && item.attempts > 0 && (
                <span className="tg-num shrink-0 text-[12px] text-[#5A5A60]">
                  · {item.attempts}/{MAX_ATTEMPTS}
                </span>
              )}
            </span>
            {item.value ? (
              <span className="tg-num shrink-0 text-[14px] font-semibold text-white">
                {uah(item.value)}
              </span>
            ) : null}
          </div>
        </div>
      </article>
    </div>
  );
}
