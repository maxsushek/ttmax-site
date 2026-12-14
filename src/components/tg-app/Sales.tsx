"use client";
// src/components/tg-app/Sales.tsx — вкладка «Продажі»: виручка й дохід за місяць, усі викупи
// (заявки, замовлення з сайту, продажі не з сайту) і форма «Записати продаж» для того, що
// продали в Instagram, телефоном чи особисто. Замінює таблицю «Продажи» власника.
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  SALE_CHANNELS,
  saleChannelLabel,
  type SaleChannel,
  type TgLine,
  type TgNewSale,
  type TgProduct,
  type TgSale,
} from "@/lib/tg-app/types";
import { ApiError, createSale, fetchSales } from "./api";
import { PINK, digitsOnly, kyivDay, num, sourceMeta, uah } from "./format";
import { IconPlus, IconRefresh, SourceIcon } from "./icons";
import { AddItemButton, ItemSheet, Lines, type ItemSheetMode } from "./Items";
import { confirmDialog, haptic } from "./telegram";
import { Logo, Mark, Section, SkeletonCard, Spinner, inputCls, useCountUp, useToast } from "./ui";

const GREEN = "#3DDC97";
const RED = "#FF5A5F";

const MONTHS = [
  "Січень",
  "Лютий",
  "Березень",
  "Квітень",
  "Травень",
  "Червень",
  "Липень",
  "Серпень",
  "Вересень",
  "Жовтень",
  "Листопад",
  "Грудень",
];
const MONTHS_SHORT = [
  "січ",
  "лют",
  "бер",
  "кві",
  "тра",
  "чер",
  "лип",
  "сер",
  "вер",
  "жов",
  "лис",
  "гру",
];

/** «2026-12» за Києвом. */
const monthKey = (iso: string) => kyivDay(Date.parse(iso)).slice(0, 7);
const monthTitle = (key: string) => `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
const prevMonth = (key: string) => {
  const y = Number(key.slice(0, 4));
  const m = Number(key.slice(5, 7));
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
};

/** +550 / −350 — дохід зі знаком. */
const signed = (n: number) => `${n < 0 ? "−" : "+"}${num(Math.abs(n))}`;

type Totals = { revenue: number; income: number; count: number; withIncome: number };
const totalsOf = (list: TgSale[]): Totals =>
  list.reduce<Totals>(
    (t, s) => ({
      revenue: t.revenue + (s.value ?? 0),
      income: t.income + (s.income ?? 0),
      count: t.count + 1,
      withIncome: t.withIncome + (s.income === null ? 0 : 1),
    }),
    { revenue: 0, income: 0, count: 0, withIncome: 0 },
  );

/* ---------------- Вкладка ---------------- */

type Props = {
  initData: string;
  now: number;
  /** Лічильник: змінюється, коли треба перечитати (повернулись із картки чи форми). */
  reload: number;
  onOpen: (id: string) => void;
  onNew: () => void;
  onAuthError: (e: ApiError) => void;
};

export function Sales({ initData, now, reload, onOpen, onNew, onAuthError }: Props) {
  const toast = useToast();
  const [sales, setSales] = useState<TgSale[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const thisMonth = kyivDay(now).slice(0, 7);
  const [month, setMonth] = useState(thisMonth);

  const load = useCallback(
    async (manual = false) => {
      if (manual) setRefreshing(true);
      try {
        const r = await fetchSales(initData);
        setSales(r.items);
        setFailed(false);
        if (manual) haptic("success");
      } catch (e) {
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return onAuthError(e);
        setFailed(true);
        if (manual) toast("error", "Не вдалося оновити — перевірте інтернет");
      } finally {
        if (manual) setRefreshing(false);
      }
    },
    [initData, onAuthError, toast],
  );

  useEffect(() => {
    void load();
  }, [load, reload]);

  // Місяці: від першого продажу до поточного, навіть порожні — щоб гортати без «дір».
  const months = useMemo(() => {
    const first = sales?.length ? monthKey(sales[sales.length - 1]!.at) : thisMonth;
    const out: string[] = [];
    for (let k = thisMonth; out.length < 60; k = prevMonth(k)) {
      out.push(k);
      if (k <= first) break;
    }
    return out;
  }, [sales, thisMonth]);

  const inMonth = useMemo(
    () => (sales ?? []).filter((s) => monthKey(s.at) === month),
    [sales, month],
  );
  const t = totalsOf(inMonth);
  const all = totalsOf(sales ?? []);
  const revenue = useCountUp(sales ? t.revenue : 0, 900);
  const idx = months.indexOf(month);

  return (
    <div className="px-5 pb-36 pt-4">
      <header className="tg-fade flex items-center justify-between">
        <Logo animate />
        <button
          type="button"
          onClick={() => {
            haptic("tap");
            void load(true);
          }}
          className="tg-press flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.03] text-[#8E8E93]"
          aria-label="Оновити"
        >
          {refreshing ? <Spinner /> : <IconRefresh size={17} />}
        </button>
      </header>

      {/* Місяць і виручка */}
      <section className="tg-rise mt-9" style={{ ["--i" as string]: 1 }}>
        <div className="flex items-center justify-between">
          <p className="text-[15px] text-[#8E8E93]">Виручка · {monthTitle(month).toLowerCase()}</p>
          <div className="flex gap-1.5">
            <MonthArrow
              dir="prev"
              disabled={idx < 0 || idx >= months.length - 1}
              onClick={() => setMonth(months[idx + 1]!)}
            />
            <MonthArrow dir="next" disabled={idx <= 0} onClick={() => setMonth(months[idx - 1]!)} />
          </div>
        </div>
        <div className="mt-1 flex items-end gap-2">
          <span
            className="tg-num text-[64px] font-semibold leading-[0.95] tracking-[-0.04em]"
            style={{ color: t.revenue ? GREEN : "#F5F5F7" }}
          >
            {num(revenue)}
          </span>
          <span className="pb-2 text-[18px] font-medium text-[#5A5A60]">грн</span>
        </div>
      </section>

      <section className="tg-rise mt-6 grid grid-cols-3 gap-2.5" style={{ ["--i" as string]: 2 }}>
        <Tile
          label="Дохід"
          value={t.withIncome ? signed(t.income) : "—"}
          sub={t.withIncome < t.count ? `з ${t.withIncome} із ${t.count}` : "грн"}
          color={t.withIncome ? (t.income < 0 ? RED : GREEN) : undefined}
        />
        <Tile label="Продажів" value={String(t.count)} sub={t.count ? "викуплено" : "поки немає"} />
        <Tile label="Сер. чек" value={t.count ? num(t.revenue / t.count) : "—"} sub="грн" />
      </section>

      <button
        type="button"
        onClick={() => {
          haptic("tap");
          onNew();
        }}
        className="tg-press tg-rise mt-5 flex h-[52px] w-full items-center justify-center gap-2 rounded-full text-[15px] font-semibold text-white"
        style={{
          background: PINK,
          boxShadow: "0 12px 32px -12px rgba(242,39,126,0.8)",
          ["--i" as string]: 3,
        }}
      >
        <IconPlus size={17} /> Записати продаж
      </button>
      <p className="mt-2 text-center text-[12px] text-[#5A5A60]">
        Instagram, телефон чи особисто — те, що не пройшло через сайт
      </p>

      <div className="mt-7">
        {sales === null ? (
          failed ? (
            <Empty text="Не вдалося завантажити продажі. Потягніть «Оновити»." />
          ) : (
            <div className="space-y-3">
              <SkeletonCard />
              <SkeletonCard />
            </div>
          )
        ) : inMonth.length === 0 ? (
          <Empty
            text={
              month === thisMonth
                ? "Цього місяця продажів ще немає"
                : `У ${monthTitle(month).toLowerCase()} продажів немає`
            }
          />
        ) : (
          <ul className="space-y-2.5" key={month}>
            {inMonth.map((s, i) => (
              <li key={s.id} className="tg-rise" style={{ ["--i" as string]: Math.min(i, 8) }}>
                <SaleRow sale={s} onOpen={onOpen} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {sales && sales.length > 0 && (
        <p className="mt-8 text-center text-[12px] leading-relaxed text-[#5A5A60]">
          За весь час: {uah(all.revenue)} · {all.count} продажів
          {all.withIncome ? ` · дохід ${signed(all.income)} грн` : ""}
        </p>
      )}
    </div>
  );
}

function MonthArrow({
  dir,
  disabled,
  onClick,
}: {
  dir: "prev" | "next";
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        haptic("select");
        onClick();
      }}
      aria-label={dir === "prev" ? "Попередній місяць" : "Наступний місяць"}
      className="tg-press flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.03] text-[17px] text-white disabled:opacity-25"
    >
      {dir === "prev" ? "‹" : "›"}
    </button>
  );
}

function Tile({
  label,
  value,
  sub,
  color = "#F5F5F7",
}: {
  label: string;
  value: string;
  sub: string;
  color?: string;
}) {
  return (
    <div className="tg-surface min-w-0 px-3 py-3.5">
      <div className="tg-label truncate !text-[9.5px]">{label}</div>
      <div
        className="tg-num mt-1.5 truncate text-[22px] font-semibold leading-none tracking-[-0.02em]"
        style={{ color }}
      >
        {value}
      </div>
      <div className="mt-1.5 truncate text-[11px] text-[#8E8E93]">{sub}</div>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="tg-fade flex flex-col items-center py-14 text-center">
      <div className="mb-5 opacity-40">
        <Mark size={34} />
      </div>
      <div className="text-[15px] text-[#8E8E93]">{text}</div>
    </div>
  );
}

function SaleRow({ sale, onOpen }: { sale: TgSale; onOpen: (id: string) => void }) {
  const d = kyivDay(Date.parse(sale.at));
  const where = sale.channel ? saleChannelLabel(sale.channel) : sourceMeta(sale.source).label;
  return (
    <button
      type="button"
      data-lead-id={sale.id}
      onClick={() => {
        haptic("tap");
        onOpen(sale.id);
      }}
      className="tg-surface tg-press flex w-full items-center gap-3.5 px-4 py-3.5 text-left"
    >
      <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-2xl border border-white/[0.07] bg-white/[0.03]">
        <span className="tg-num text-[17px] font-semibold leading-none text-white">
          {Number(d.slice(8, 10))}
        </span>
        <span className="mt-0.5 text-[10.5px] text-[#8E8E93]">
          {MONTHS_SHORT[Number(d.slice(5, 7)) - 1]}
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium text-white">
          {sale.what ?? "Без складу"}
          {sale.more > 0 && <span className="text-[#8E8E93]"> +{sale.more}</span>}
        </span>
        <span className="mt-0.5 flex items-center gap-1.5 truncate text-[12.5px] text-[#8E8E93]">
          <SourceIcon kind={sourceMeta(sale.source).kind} size={12} />
          <span className="truncate">
            {sale.name} · {where}
            {sale.imported ? " · з таблиці" : ""}
          </span>
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className="tg-num block text-[15px] font-semibold text-white">
          {sale.value === null ? "—" : uah(sale.value)}
        </span>
        {sale.income !== null && (
          <span
            className="tg-num mt-0.5 block text-[12px] font-medium"
            style={{ color: sale.income < 0 ? RED : GREEN }}
          >
            {signed(sale.income)}
          </span>
        )}
      </span>
    </button>
  );
}

/* ---------------- Дохід: поле зі знаком ---------------- */

/**
 * Дохід буває відʼємним (продали в мінус), а цифрова клавіатура телефона мінуса не має —
 * тому знак перемикається кнопкою поруч.
 */
export function IncomeField({
  value,
  onChange,
  onCommit,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  onCommit?: () => void;
}) {
  const neg = value !== null && value < 0;
  const [minus, setMinus] = useState(neg);
  useEffect(() => setMinus(neg), [neg]);
  const abs = value === null ? "" : num(Math.abs(value));
  return (
    <div className="flex items-center gap-2.5">
      <button
        type="button"
        onClick={() => {
          haptic("select");
          const m = !minus;
          setMinus(m);
          if (value !== null) onChange(m ? -Math.abs(value) : Math.abs(value));
          onCommit?.();
        }}
        aria-label={minus ? "Мінус (збиток)" : "Плюс"}
        className="tg-press flex h-12 w-12 shrink-0 items-center justify-center rounded-full border text-[22px] font-light"
        style={{
          borderColor: minus ? "rgba(255,90,95,0.4)" : "rgba(61,220,151,0.35)",
          color: minus ? RED : GREEN,
          background: minus ? "rgba(255,90,95,0.08)" : "rgba(61,220,151,0.07)",
        }}
      >
        {minus ? "−" : "+"}
      </button>
      <label className="relative min-w-0 flex-1">
        <input
          value={abs}
          inputMode="numeric"
          enterKeyHint="done"
          onChange={(e) => {
            const d = digitsOnly(e.target.value).slice(0, 7);
            onChange(d ? (minus ? -Number(d) : Number(d)) : null);
          }}
          onBlur={() => onCommit?.()}
          onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
          placeholder="Скільки заробили"
          aria-label="Дохід, грн"
          className={`${inputCls} tg-num h-12 pr-12 text-right`}
        />
        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[14px] text-[#5A5A60]">
          грн
        </span>
      </label>
    </div>
  );
}

/* ---------------- Новий продаж ---------------- */

type DraftLine = TgLine & { key: string; price: number };

export function NewSale({
  initData,
  search,
  onDone,
  onCancel,
  onAuthError,
}: {
  initData: string;
  search: (q: string, signal: AbortSignal) => Promise<TgProduct[]>;
  onDone: (id: string) => void;
  onCancel: () => void;
  onAuthError: (e: ApiError) => void;
}) {
  const toast = useToast();
  const today = kyivDay(Date.now());
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [sheet, setSheet] = useState<ItemSheetMode | null>(null);
  const [channel, setChannel] = useState<SaleChannel>("instagram");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [date, setDate] = useState(today);
  const [income, setIncome] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const total = lines.reduce((s, l) => s + l.price * l.qty, 0);

  const save = async () => {
    if (!lines.length || saving) return;
    setSaving(true);
    const sale: TgNewSale = {
      name,
      phone,
      channel,
      date,
      items: lines.map((l) => ({ slug: l.slug, name: l.name, qty: l.qty, price: l.price })),
      income,
      note,
    };
    try {
      const r = await createSale(initData, sale);
      haptic("success");
      toast("ok", `Продаж записано · ${uah(total)}`);
      onDone(r.id);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return onAuthError(e);
      haptic("error");
      toast(
        "error",
        e instanceof ApiError && e.status === 409
          ? e.code
          : "Не вдалося зберегти — спробуйте ще раз",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="px-5 pb-36 pt-4">
      <header className="tg-fade pt-2">
        <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-white">Новий продаж</h1>
        <p className="mt-1 text-[14px] text-[#8E8E93]">
          Що продали не через сайт — потрапить у виручку й дохід.
        </p>
      </header>

      <div className="mt-6 space-y-3">
        <Section i={1} title={lines.length ? `Товари · ${lines.length}` : "Товари"}>
          {lines.length ? (
            <Lines lines={lines} onEdit={(line) => setSheet({ kind: "edit", line })} />
          ) : (
            <p className="text-[13.5px] leading-relaxed text-[#8E8E93]">
              Знайдіть у каталозі або впишіть свій товар — з ціною, за яку продали.
            </p>
          )}
          <AddItemButton onClick={() => setSheet({ kind: "add" })} />
          {total > 0 && (
            <div className="mt-5 flex items-baseline justify-between border-t border-white/[0.07] pt-4">
              <span className="tg-label">Сума продажу</span>
              <span
                className="tg-num text-[28px] font-semibold tracking-[-0.02em]"
                style={{ color: GREEN }}
              >
                {num(total)} <span className="text-[16px] font-medium text-[#8E8E93]">грн</span>
              </span>
            </div>
          )}
        </Section>

        <Section i={2} title="Дохід">
          <IncomeField value={income} onChange={setIncome} />
          <p className="mt-2.5 text-[12.5px] text-[#8E8E93]">
            Скільки лишилось вам із цього продажу. Можна вписати пізніше в картці.
          </p>
        </Section>

        <Section i={3} title="Де продали">
          <div className="grid grid-cols-2 gap-2">
            {SALE_CHANNELS.map((c) => {
              const on = c.id === channel;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    haptic("select");
                    setChannel(c.id);
                  }}
                  className="tg-press h-11 rounded-full border text-[14px] font-medium transition-colors"
                  style={{
                    borderColor: on ? PINK : "rgba(255,255,255,0.08)",
                    background: on ? "rgba(242,39,126,0.14)" : "rgba(255,255,255,0.03)",
                    color: on ? "#fff" : "#D1D1D6",
                  }}
                >
                  {c.label}
                </button>
              );
            })}
          </div>
        </Section>

        <Section i={4} title="Клієнт">
          <input
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 80))}
            placeholder="Імʼя (необовʼязково)"
            aria-label="Імʼя клієнта"
            autoComplete="off"
            className={`${inputCls} h-12`}
          />
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/[^\d+()\s-]/g, "").slice(0, 20))}
            placeholder="Телефон (необовʼязково)"
            aria-label="Телефон клієнта"
            inputMode="tel"
            autoComplete="off"
            className={`${inputCls} mt-2.5 h-12`}
          />
          <p className="mt-2.5 text-[12.5px] text-[#8E8E93]">
            З телефоном клієнт зможе залишити відгук як покупець.
          </p>
        </Section>

        <Section i={5} title="Дата продажу">
          <input
            type="date"
            value={date}
            max={today}
            onChange={(e) => setDate(e.target.value || today)}
            aria-label="Дата продажу"
            className={`${inputCls} h-12 [color-scheme:dark]`}
          />
        </Section>

        <Section i={6} title="Нотатка">
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 500))}
            rows={2}
            placeholder="Розмір, доставка, домовленості…"
            aria-label="Нотатка"
            className={`${inputCls} resize-none py-3`}
          />
        </Section>
      </div>

      {/* Кнопки внизу екрана — завжди під пальцем */}
      <div
        className="fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.06] bg-[#09090B]/90 px-5 pt-3 backdrop-blur-xl"
        style={{
          paddingBottom:
            "calc(12px + var(--tg-safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)))",
        }}
      >
        <div className="mx-auto flex max-w-[560px] gap-2.5">
          <button
            type="button"
            onClick={async () => {
              if (
                lines.length &&
                !(await confirmDialog("Скасувати продаж? Введене не збережеться."))
              )
                return;
              onCancel();
            }}
            className="tg-press h-[52px] rounded-full border border-white/[0.08] bg-white/[0.04] px-5 text-[15px] font-medium text-[#D1D1D6]"
          >
            Скасувати
          </button>
          <button
            type="button"
            disabled={!lines.length || saving}
            onClick={() => void save()}
            className="tg-press flex h-[52px] flex-1 items-center justify-center gap-2 rounded-full text-[15px] font-semibold text-white disabled:opacity-40"
            style={{ background: PINK }}
          >
            {saving ? <Spinner /> : lines.length ? `Зберегти · ${uah(total)}` : "Додайте товар"}
          </button>
        </div>
      </div>

      {sheet && (
        <ItemSheet
          key={sheet.kind === "edit" ? sheet.line.key : "add"}
          mode={sheet}
          isOrder={false}
          forSale
          search={search}
          onClose={() => setSheet(null)}
          onAdd={(d) => {
            setSheet(null);
            if (d.price === null) return;
            const price = d.price;
            setLines((ls) => [
              ...ls,
              {
                key: `n${Date.now().toString(36)}${ls.length}`,
                slug: d.slug,
                name: d.name,
                qty: d.qty,
                price,
                total: price * d.qty,
                url: null,
                photo: d.photo,
              },
            ]);
          }}
          onSave={(key, qty, price) => {
            setSheet(null);
            if (price === null) return;
            setLines((ls) =>
              ls.map((l) => (l.key === key ? { ...l, qty, price, total: price * qty } : l)),
            );
          }}
          onRemove={(key) => {
            setSheet(null);
            setLines((ls) => ls.filter((l) => l.key !== key));
          }}
        />
      )}
    </div>
  );
}
