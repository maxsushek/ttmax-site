"use client";
// src/components/tg-app/LeadList.tsx — головний екран: що зробити зараз, у роботі, закриті.
import { useMemo, useState } from "react";
import type { TgLeadItem } from "@/lib/tg-app/types";
import {
  LEAD_META,
  ORDER_META,
  TAB_OF,
  ago,
  digitsOnly,
  displayName,
  e164,
  sourceMeta,
  uah,
  waiting,
  type Tab,
} from "./format";
import { haptic } from "./telegram";
import { Logo, SkeletonCard, Spinner, StatusPill } from "./ui";

const TABS: { id: Tab; label: string }[] = [
  { id: "new", label: "Нові" },
  { id: "work", label: "В роботі" },
  { id: "done", label: "Закриті" },
  { id: "all", label: "Усі" },
];

const TONE: Record<"ok" | "warn" | "bad", string> = { ok: "#E8FF47", warn: "#FFA502", bad: "#FF6B81" };

type Props = {
  items: TgLeadItem[] | null;
  now: number;
  refreshing: boolean;
  onRefresh: () => void;
  onOpen: (id: string) => void;
  tab: Tab;
  onTab: (t: Tab) => void;
};

export function LeadList({ items, now, refreshing, onRefresh, onOpen, tab, onTab }: Props) {
  const [query, setQuery] = useState("");

  const counts = useMemo(() => {
    const c: Record<Tab, number> = { new: 0, work: 0, done: 0, all: 0 };
    for (const it of items ?? []) {
      c[TAB_OF[it.status]] += 1;
      c.all += 1;
    }
    return c;
  }, [items]);

  const kpi = useMemo(() => {
    let workSum = 0;
    let wonSum = 0;
    let oldestNew: string | null = null;
    const monthAgo = now - 30 * 86_400_000;
    for (const it of items ?? []) {
      const tabOf = TAB_OF[it.status];
      if (tabOf === "work") workSum += it.value ?? 0;
      if (it.status === "won" && Date.parse(it.wonAt ?? it.createdAt) >= monthAgo) {
        wonSum += it.value ?? 0;
      }
      if (it.status === "new" && (!oldestNew || it.createdAt < oldestNew)) oldestNew = it.createdAt;
    }
    return { workSum, wonSum, oldestNew };
  }, [items, now]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qd = digitsOnly(q);
    return (items ?? []).filter((it) => {
      if (!q && tab !== "all" && TAB_OF[it.status] !== tab) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        it.number.toLowerCase().includes(q) ||
        (it.what ?? "").toLowerCase().includes(q) ||
        (qd.length >= 3 && digitsOnly(it.phone).includes(qd))
      );
    });
  }, [items, query, tab]);

  const wait = kpi.oldestNew ? waiting(kpi.oldestNew, now) : null;

  return (
    <div className="px-4 pb-10 pt-3">
      {/* Шапка */}
      <header className="mb-4 flex items-center justify-between">
        <Logo />
        <button
          type="button"
          onClick={() => {
            haptic("tap");
            onRefresh();
          }}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-border-subtle bg-bg-raised text-ink-muted active:scale-95"
          aria-label="Оновити"
        >
          {refreshing ? <Spinner /> : <span className="text-[18px] leading-none">↻</span>}
        </button>
      </header>

      {/* Показники */}
      <div className="mb-4 grid grid-cols-3 gap-2">
        <Kpi
          label="Нові"
          value={String(counts.new)}
          note={wait ? `чекає до ${wait.text}` : "усі в роботі"}
          color={counts.new ? (wait ? TONE[wait.tone] : "#E8FF47") : "#2ED573"}
          onClick={() => onTab("new")}
        />
        <Kpi label="У роботі" value={String(counts.work)} note={kpi.workSum ? uah(kpi.workSum) : "—"} onClick={() => onTab("work")} />
        <Kpi
          label="Викуплено"
          value={kpi.wonSum ? uah(kpi.wonSum).replace(" грн", "") : "0"}
          note="грн · 30 днів"
          color="#2ED573"
          onClick={() => onTab("done")}
        />
      </div>

      {/* Пошук */}
      <label className="relative mb-3 block">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted">⌕</span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Імʼя, телефон, номер або товар"
          inputMode="search"
          enterKeyHint="search"
          className="h-11 w-full rounded-2xl border border-border-subtle bg-bg-raised pl-9 pr-9 text-[16px] text-ink placeholder:text-[#5C616B] focus:border-accent/50 focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="absolute right-2 top-1/2 h-7 w-7 -translate-y-1/2 rounded-full text-ink-muted"
            aria-label="Очистити"
          >
            ✕
          </button>
        )}
      </label>

      {/* Вкладки */}
      {!query && (
        <nav className="sticky top-0 z-10 -mx-4 mb-3 bg-bg-base/95 px-4 py-2 backdrop-blur">
          <div className="grid grid-cols-4 gap-1 rounded-2xl border border-border-subtle bg-bg-raised p-1">
            {TABS.map((t) => {
              const active = t.id === tab;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    haptic("select");
                    onTab(t.id);
                  }}
                  className={`flex h-9 items-center justify-center gap-1 rounded-xl text-[13px] font-semibold transition-colors ${
                    active ? "bg-accent text-[#0A0C10]" : "text-ink-muted"
                  }`}
                >
                  {t.label}
                  {t.id !== "all" && counts[t.id] > 0 && (
                    <span className={`text-[11px] ${active ? "opacity-70" : t.id === "new" ? "text-accent" : "opacity-60"}`}>
                      {counts[t.id]}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Список */}
      {items === null ? (
        <div className="space-y-2.5">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-[20px] border border-border-subtle bg-bg-raised px-6 py-12 text-center">
          <div className="mb-2 text-3xl">{query ? "🔎" : tab === "new" ? "🎉" : "📭"}</div>
          <div className="text-[15px] text-ink-muted">
            {query ? "Нічого не знайшли" : tab === "new" ? "Нових заявок немає — усі в роботі" : "Тут поки порожньо"}
          </div>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {visible.map((it) => (
            <li key={it.id}>
              <LeadCard item={it} now={now} onOpen={onOpen} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Kpi({
  label,
  value,
  note,
  color = "#F0F0F0",
  onClick,
}: {
  label: string;
  value: string;
  note: string;
  color?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-w-0 rounded-2xl border border-border-subtle bg-bg-raised px-3 py-2.5 text-left active:scale-[0.98]"
    >
      <div className="truncate text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#6F747D]">{label}</div>
      <div className="mt-0.5 truncate font-display text-[22px] font-bold leading-tight" style={{ color }}>
        {value}
      </div>
      <div className="truncate text-[11px] text-ink-muted">{note}</div>
    </button>
  );
}

function LeadCard({ item, now, onOpen }: { item: TgLeadItem; now: number; onOpen: (id: string) => void }) {
  const src = sourceMeta(item.source);
  const meta = item.order ? ORDER_META[item.order.status] : LEAD_META[item.status];
  const isNew = item.status === "new";
  const tel = e164(item.phone);
  const w = isNew ? waiting(item.createdAt, now) : null;

  const open = () => {
    haptic("tap");
    onOpen(item.id);
  };

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      }}
      className="relative overflow-hidden rounded-[20px] border border-border-subtle bg-bg-raised p-4 pl-5 transition-transform active:scale-[0.985]"
    >
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: meta.color }} aria-hidden />
      <div className="mb-1 flex items-center justify-between gap-2 text-[12px] text-[#6F747D]">
        <span className="truncate">
          {src.icon} {src.label} · <span className="font-mono">{item.number}</span>
        </span>
        <span className="shrink-0">{ago(item.createdAt, now)}</span>
      </div>
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 truncate text-[17px] font-semibold leading-snug text-ink">{displayName(item.name)}</h3>
        <StatusPill meta={meta} />
      </div>
      {(item.what || item.value) && (
        <div className="mt-1 flex items-baseline justify-between gap-3">
          <p className="min-w-0 truncate text-[14px] text-[#A9AEB6]">
            {item.what ?? ""}
            {item.more > 0 && <span className="text-ink-muted"> +{item.more}</span>}
          </p>
          {item.value ? (
            <span className="shrink-0 font-display text-[15px] font-bold text-ink">{uah(item.value)}</span>
          ) : null}
        </div>
      )}
      {isNew && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-[12.5px] font-semibold" style={{ color: w ? TONE[w.tone] : undefined }}>
            ⏱ чекає {w?.text}
          </span>
          {tel && (
            <a
              href={`tel:${tel}`}
              onClick={(e) => {
                e.stopPropagation();
                haptic("tap");
              }}
              className="flex h-9 items-center gap-1.5 rounded-full bg-accent px-4 text-[13.5px] font-bold text-[#0A0C10] active:scale-95"
            >
              📞 Подзвонити
            </a>
          )}
        </div>
      )}
    </article>
  );
}
