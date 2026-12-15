"use client";
// src/components/tg-app/Purchases.tsx — вкладка «Закупки»: що замовили в постачальника, коли,
// за скільки й чи вже приїхало; форма закупки й вибір клієнта, для якого веземо.
// Замінює вкладки «Товар в пути» і «Наличие + Заказ (едет)» таблиці власника.
// «Приїхало» — лише позначка тут: наявність на сайті змінюють в /admin.
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  PURCHASE_CURRENCIES,
  currencySign,
  type PurchaseCurrency,
  type TgLeadItem,
  type TgLeadPurchase,
  type TgProduct,
  type TgPurchase,
  type TgPurchaseInput,
} from "@/lib/tg-app/types";
import {
  ApiError,
  createPurchase,
  deletePurchase,
  fetchPurchases,
  fetchRate,
  patchPurchase,
} from "./api";
import { PINK, displayName, kyivDay, leadMeta, num, plural, uah } from "./format";
import { IconCheck, IconClose, IconPlus, IconRefresh, IconSearch } from "./icons";
import { ProductSearch, Thumb } from "./Items";
import { confirmDialog, haptic } from "./telegram";
import {
  Logo,
  Mark,
  Section,
  Sheet,
  SkeletonCard,
  Spinner,
  inputCls,
  useCountUp,
  useToast,
} from "./ui";

const GREEN = "#3DDC97";
const AMBER = "#FFB020";
const RED = "#FF5A5F";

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

/** «2026-12-12» → «12 гру». */
const shortDate = (d: string) =>
  `${Number(d.slice(8, 10))} ${MONTHS_SHORT[Number(d.slice(5, 7)) - 1]}`;

/** 52.9 → «52,90»; 4812 → «4 812». */
function dec(n: number): string {
  const s = (Math.round(n * 100) / 100).toFixed(2).replace(/\.00$/, "");
  const [int, frac] = s.split(".");
  return int!.replace(/\B(?=(\d{3})+(?!\d))/g, " ") + (frac ? `,${frac}` : "");
}

export const priceText = (n: number, c: PurchaseCurrency) =>
  c === "UAH" ? `${dec(n)} грн` : `${dec(n)} ${currencySign(c)}`;

/** Сума позиції в гривнях (ціна за шт × кількість); null — ціни чи курсу ще немає. */
const lineUah = (p: TgPurchase) => (p.priceUah === null ? null : p.priceUah * p.qty);

/* ---------------- Вкладка ---------------- */

type Props = {
  initData: string;
  now: number;
  reload: number;
  onNew: () => void;
  onEdit: (p: TgPurchase) => void;
  onAuthError: (e: ApiError) => void;
};

export function Purchases({ initData, now, reload, onNew, onEdit, onAuthError }: Props) {
  const toast = useToast();
  const [items, setItems] = useState<TgPurchase[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<"ordered" | "arrived">("ordered");
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(
    async (manual = false) => {
      if (manual) setRefreshing(true);
      try {
        const r = await fetchPurchases(initData);
        setItems(r.items);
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

  const setArrived = useCallback(
    async (p: TgPurchase, on: string | null, undo: boolean) => {
      setBusyId(p.id);
      try {
        const r = await patchPurchase(initData, p.id, { op: "arrived", on });
        setItems(r.items);
        haptic("success");
        toast(
          "ok",
          on ? "Приїхало" : "Знову в дорозі",
          undo
            ? {
                label: "Скасувати",
                run: () => void setArrived(p, on ? null : kyivDay(Date.now()), false),
              }
            : undefined,
        );
      } catch (e) {
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return onAuthError(e);
        haptic("error");
        toast("error", "Не вдалося зберегти");
      } finally {
        setBusyId(null);
      }
    },
    [initData, onAuthError, toast],
  );

  const thisMonth = kyivDay(now).slice(0, 7);
  const s = useMemo(() => {
    const list = items ?? [];
    const onWay = list.filter((p) => p.status === "ordered");
    const arrived = list
      .filter((p) => p.status === "arrived")
      .sort((a, b) => (b.arrivedOn ?? "").localeCompare(a.arrivedOn ?? ""));
    const sum = (l: TgPurchase[]) => l.reduce((t, p) => t + (lineUah(p) ?? 0), 0);
    const units = (l: TgPurchase[]) => l.reduce((t, p) => t + p.qty, 0);
    return {
      onWay,
      arrived,
      onWayUnits: units(onWay),
      onWayUah: sum(onWay),
      noPrice: onWay.filter((p) => lineUah(p) === null).length,
      arrivedMonth: units(arrived.filter((p) => p.arrivedOn?.startsWith(thisMonth))),
      boughtMonth: sum(list.filter((p) => p.orderedOn?.startsWith(thisMonth))),
      forClients: onWay.filter((p) => p.lead).length,
      allUah: sum(list),
    };
  }, [items, thisMonth]);
  const units = useCountUp(items ? s.onWayUnits : 0, 900);
  const shown = filter === "ordered" ? s.onWay : s.arrived;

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

      <section className="tg-rise mt-9" style={{ ["--i" as string]: 1 }}>
        <p className="text-[15px] text-[#8E8E93]">Їде зараз</p>
        <div className="mt-1 flex items-end gap-2">
          <span
            className="tg-num text-[64px] font-semibold leading-[0.95] tracking-[-0.04em]"
            style={{ color: s.onWayUnits ? AMBER : "#F5F5F7" }}
          >
            {num(units)}
          </span>
          <span className="pb-2 text-[18px] font-medium text-[#5A5A60]">
            {plural(s.onWayUnits, ["товар", "товари", "товарів"])}
          </span>
        </div>
        {items && s.onWayUnits > 0 && (
          <p className="mt-2 text-[13.5px] text-[#8E8E93]">
            {s.onWayUah > 0 ? `на ${uah(s.onWayUah)}` : "ціни ще не вписані"}
            {s.noPrice > 0 && s.onWayUah > 0 ? ` · ${s.noPrice} без ціни` : ""}
          </p>
        )}
      </section>

      <section className="tg-rise mt-6 grid grid-cols-3 gap-2.5" style={{ ["--i" as string]: 2 }}>
        <Tile label="Приїхало" value={String(s.arrivedMonth)} sub="цього місяця" />
        <Tile
          label="Закуплено"
          value={s.boughtMonth ? num(s.boughtMonth) : "—"}
          sub="грн за місяць"
        />
        <Tile label="Клієнтам" value={String(s.forClients)} sub="їде під заявку" />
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
        <IconPlus size={17} /> Записати закупку
      </button>

      {/* Їде / Приїхало */}
      <div
        className="tg-rise mt-7 grid grid-cols-2 gap-1 rounded-full border border-white/[0.07] bg-white/[0.03] p-1"
        style={{ ["--i" as string]: 4 }}
        role="tablist"
      >
        {(
          [
            ["ordered", "Їде", s.onWay.length],
            ["arrived", "Приїхало", s.arrived.length],
          ] as const
        ).map(([id, label, n]) => {
          const on = filter === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => {
                haptic("select");
                setFilter(id);
              }}
              className="tg-press h-10 rounded-full text-[14px] font-semibold transition-colors"
              style={{
                background: on ? "rgba(255,255,255,0.1)" : "transparent",
                color: on ? "#fff" : "#8E8E93",
              }}
            >
              {label}
              {items ? <span className="tg-num ml-1.5 text-[#8E8E93]">{n}</span> : null}
            </button>
          );
        })}
      </div>

      <div className="mt-4">
        {items === null ? (
          failed ? (
            <Empty text="Не вдалося завантажити закупки. Натисніть «Оновити»." />
          ) : (
            <div className="space-y-3">
              <SkeletonCard />
              <SkeletonCard />
            </div>
          )
        ) : shown.length === 0 ? (
          <Empty
            text={
              filter === "ordered"
                ? "Нічого не їде. Записуйте закупку, щойно замовили товар."
                : "Тут зʼявиться те, що вже приїхало"
            }
          />
        ) : (
          <ul className="space-y-2.5" key={filter}>
            {shown.map((p, i) => (
              <li key={p.id} className="tg-rise" style={{ ["--i" as string]: Math.min(i, 8) }}>
                <PurchaseRow
                  p={p}
                  busy={busyId === p.id}
                  onEdit={() => {
                    haptic("tap");
                    onEdit(p);
                  }}
                  onArrived={() => {
                    if (busyId) return;
                    haptic("select");
                    void setArrived(p, kyivDay(Date.now()), true);
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </div>

      {items && items.length > 0 && s.allUah > 0 && (
        <p className="mt-8 text-center text-[12px] leading-relaxed text-[#5A5A60]">
          За весь час закуплено на {uah(s.allUah)}
        </p>
      )}
    </div>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="tg-surface min-w-0 px-3 py-3.5">
      <div className="tg-label truncate !text-[9.5px]">{label}</div>
      <div className="tg-num mt-1.5 truncate text-[22px] font-semibold leading-none tracking-[-0.02em] text-[#F5F5F7]">
        {value}
      </div>
      <div className="mt-1.5 truncate text-[11px] text-[#8E8E93]">{sub}</div>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="tg-fade flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-5 opacity-40">
        <Mark size={34} />
      </div>
      <div className="text-[15px] leading-relaxed text-[#8E8E93]">{text}</div>
    </div>
  );
}

function PurchaseRow({
  p,
  busy,
  onEdit,
  onArrived,
}: {
  p: TgPurchase;
  busy: boolean;
  onEdit: () => void;
  onArrived: () => void;
}) {
  const total = lineUah(p);
  const when =
    p.status === "arrived" && p.arrivedOn
      ? `приїхало ${shortDate(p.arrivedOn)}`
      : p.orderedOn
        ? `замовлено ${shortDate(p.orderedOn)}`
        : "дата не вказана";
  return (
    <div className="tg-surface flex items-center gap-1 pr-2">
      <button
        type="button"
        onClick={onEdit}
        className="tg-press flex min-w-0 flex-1 items-center gap-3.5 py-3.5 pl-4 pr-1 text-left"
      >
        <Thumb photo={p.photo} size={44} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[15px] font-medium leading-snug text-white">
            {p.name}
            {p.qty > 1 && <span className="text-[#8E8E93]"> ×{p.qty}</span>}
          </span>
          {p.variant && (
            <span className="block truncate text-[13px] text-[#D1D1D6]">{p.variant}</span>
          )}
          <span
            className="mt-0.5 block truncate text-[12.5px]"
            style={{ color: p.status === "arrived" ? GREEN : "#8E8E93" }}
          >
            {when}
          </span>
          {p.lead && (
            <span className="block truncate text-[12.5px] text-[#8E8E93]">
              для {displayName(p.lead.name)}
            </span>
          )}
        </span>
        <span className="shrink-0 text-right">
          <span className="tg-num block text-[14.5px] font-semibold text-white">
            {total === null ? (p.price === null ? "—" : "") : uah(total)}
          </span>
          {p.price !== null && p.currency !== "UAH" && (
            <span className="tg-num mt-0.5 block text-[11.5px] text-[#8E8E93]">
              {priceText(p.price * p.qty, p.currency)}
            </span>
          )}
        </span>
      </button>
      {p.status === "ordered" && (
        <button
          type="button"
          onClick={onArrived}
          disabled={busy}
          aria-label={`Приїхало: ${p.name}`}
          className="tg-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full border text-[#3DDC97] disabled:opacity-50"
          style={{ borderColor: "rgba(61,220,151,0.35)", background: "rgba(61,220,151,0.07)" }}
        >
          {busy ? <Spinner /> : <IconCheck size={18} strokeWidth={2.4} />}
        </button>
      )}
    </div>
  );
}

/* ---------------- Закупки в картці клієнта ---------------- */

export function LeadPurchases({ i, list }: { i: number; list: TgLeadPurchase[] }) {
  return (
    <Section i={i} title={`Закупки · ${list.length}`}>
      <ul className="space-y-3">
        {list.map((p) => (
          <li key={p.id} className="flex items-start justify-between gap-3">
            <span className="min-w-0">
              <span className="block text-[15px] font-medium leading-snug text-white">
                {p.name}
                {p.qty > 1 && <span className="text-[#8E8E93]"> ×{p.qty}</span>}
              </span>
              {p.variant && <span className="block text-[13px] text-[#8E8E93]">{p.variant}</span>}
            </span>
            <span
              className="shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold"
              style={
                p.status === "arrived"
                  ? { color: GREEN, background: "rgba(61,220,151,0.1)" }
                  : { color: AMBER, background: "rgba(255,176,32,0.1)" }
              }
            >
              {p.status === "arrived"
                ? `Приїхало${p.arrivedOn ? ` ${shortDate(p.arrivedOn)}` : ""}`
                : `Їде${p.orderedOn ? ` з ${shortDate(p.orderedOn)}` : ""}`}
            </span>
          </li>
        ))}
      </ul>
      {list.some((p) => p.status === "arrived") && (
        <p className="mt-4 text-[12.5px] text-[#8E8E93]">Товар приїхав — можна дзвонити клієнту.</p>
      )}
    </Section>
  );
}

/* ---------------- Форма закупки ---------------- */

/** «52,9» → 52.9; порожнє → null. */
const parsePrice = (s: string): number | null => {
  if (!s) return null;
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
/** Лише цифри й одна кома, до двох знаків після неї. */
function cleanPrice(s: string): string {
  const t = s.replace(/[^\d.,]/g, "").replace(/\./g, ",");
  const [a = "", ...rest] = t.split(",");
  return rest.length ? `${a.slice(0, 8)},${rest.join("").slice(0, 2)}` : a.slice(0, 8);
}
const priceInput = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

type Picked = { slug: string | null; name: string; photo: string | null };
type LeadRef = { id: string; name: string; number: string };

export function PurchaseForm({
  initData,
  purchase,
  leads,
  search,
  onDone,
  onCancel,
  onAuthError,
}: {
  initData: string;
  /** null — нова закупка. */
  purchase: TgPurchase | null;
  leads: TgLeadItem[] | null;
  search: (q: string, signal: AbortSignal) => Promise<TgProduct[]>;
  onDone: () => void;
  onCancel: () => void;
  onAuthError: (e: ApiError) => void;
}) {
  const toast = useToast();
  const today = kyivDay(Date.now());
  const [picked, setPicked] = useState<Picked | null>(
    purchase ? { slug: purchase.slug, name: purchase.name, photo: purchase.photo } : null,
  );
  const [name, setName] = useState(purchase?.name ?? "");
  const [variant, setVariant] = useState(purchase?.variant ?? "");
  const [qty, setQty] = useState(purchase?.qty ?? 1);
  const [price, setPrice] = useState(priceInput(purchase?.price ?? null));
  const [currency, setCurrency] = useState<PurchaseCurrency>(purchase?.currency ?? "UAH");
  const [date, setDate] = useState(purchase ? (purchase.orderedOn ?? "") : today);
  const [lead, setLead] = useState<LeadRef | null>(purchase?.lead ?? null);
  const [note, setNote] = useState(purchase?.note ?? "");
  const [status, setStatus] = useState(purchase?.status ?? "ordered");
  const [arrivedOn, setArrivedOn] = useState(purchase?.arrivedOn ?? null);
  const [productSheet, setProductSheet] = useState(false);
  const [leadSheet, setLeadSheet] = useState(false);
  const [saving, setSaving] = useState(false);
  const [rate, setRate] = useState<number | null | "loading">(null);

  const priceNum = parsePrice(price);
  const rateDate = date || today;

  // Курс НБУ на дату замовлення — щоб одразу бачити ціну в гривнях.
  useEffect(() => {
    if (currency === "UAH") return setRate(null);
    const ctl = new AbortController();
    setRate("loading");
    const t = setTimeout(() => {
      fetchRate(initData, currency, rateDate, ctl.signal)
        .then((r) => setRate(r))
        .catch(() => {
          if (!ctl.signal.aborted) setRate(null);
        });
    }, 250);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [initData, currency, rateDate]);

  const unitUah =
    priceNum === null
      ? null
      : currency === "UAH"
        ? priceNum
        : typeof rate === "number"
          ? priceNum * rate
          : null;
  const totalUah = unitUah === null ? null : unitUah * qty;
  const canSave = name.trim().length > 0 && !saving;

  const fail = (e: unknown, text = "Не вдалося зберегти — спробуйте ще раз") => {
    if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
      onAuthError(e);
      return;
    }
    haptic("error");
    toast("error", e instanceof ApiError && e.status === 409 ? e.code : text);
  };

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    const data: TgPurchaseInput = {
      slug: picked?.slug ?? null,
      name: name.trim(),
      variant: variant.trim(),
      qty,
      price: priceNum,
      currency,
      orderedOn: date || null,
      leadId: lead?.id ?? null,
      note: note.trim(),
    };
    try {
      if (purchase) await patchPurchase(initData, purchase.id, { op: "edit", data });
      else await createPurchase(initData, data);
      haptic("success");
      toast("ok", purchase ? "Збережено" : "Закупку записано");
      onDone();
    } catch (e) {
      fail(e);
    } finally {
      setSaving(false);
    }
  };

  const markArrived = async (on: string | null) => {
    if (!purchase || saving) return;
    setSaving(true);
    try {
      await patchPurchase(initData, purchase.id, { op: "arrived", on });
      haptic("success");
      setStatus(on ? "arrived" : "ordered");
      setArrivedOn(on);
      toast("ok", on ? `Приїхало ${shortDate(on)}` : "Знову в дорозі");
    } catch (e) {
      fail(e);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!purchase || saving) return;
    if (!(await confirmDialog(`Видалити закупку «${purchase.name}»?`))) return;
    setSaving(true);
    try {
      await deletePurchase(initData, purchase.id);
      haptic("success");
      toast("ok", "Закупку видалено");
      onDone();
    } catch (e) {
      fail(e, "Не вдалося видалити");
      setSaving(false);
    }
  };

  let i = 1;
  return (
    <div className="px-5 pb-36 pt-4">
      <header className="tg-fade pt-2">
        <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-white">
          {purchase ? "Закупка" : "Нова закупка"}
        </h1>
        <p className="mt-1 text-[14px] text-[#8E8E93]">
          {purchase
            ? purchase.imported
              ? "Перенесено з таблиці — допишіть ціну й дату."
              : "Що замовили, коли й за скільки."
            : "Що замовили в постачальника — щоб бачити, що їде й що вже приїхало."}
        </p>
      </header>

      <div className="mt-6 space-y-3">
        {purchase && (
          <Section i={i++} title="Статус">
            {status === "arrived" ? (
              <>
                <div className="flex items-center gap-3">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                    style={{ background: "rgba(61,220,151,0.12)", color: GREEN }}
                  >
                    <IconCheck size={18} strokeWidth={2.4} />
                  </span>
                  <span className="text-[17px] font-semibold" style={{ color: GREEN }}>
                    Приїхало
                  </span>
                  <input
                    type="date"
                    value={arrivedOn ?? today}
                    max={today}
                    onChange={(e) => e.target.value && void markArrived(e.target.value)}
                    aria-label="Дата, коли приїхало"
                    className={`${inputCls} ml-auto h-11 w-[150px] [color-scheme:dark]`}
                  />
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void markArrived(null)}
                  className="tg-press mt-3 h-11 w-full rounded-full border border-white/[0.08] bg-white/[0.03] text-[14px] font-medium text-[#D1D1D6] disabled:opacity-50"
                >
                  Повернути в «Їде»
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => void markArrived(today)}
                className="tg-press flex h-[52px] w-full items-center justify-center gap-2 rounded-full text-[15px] font-semibold text-[#09090B] disabled:opacity-50"
                style={{ background: GREEN }}
              >
                <IconCheck size={18} strokeWidth={2.4} /> Приїхало сьогодні
              </button>
            )}
            <p className="mt-2.5 text-[12.5px] text-[#8E8E93]">
              Позначка лише тут — наявність на сайті змінюйте в адмінці.
            </p>
          </Section>
        )}

        <Section i={i++} title="Товар">
          {picked ? (
            <>
              <div className="flex items-center gap-3.5">
                <Thumb photo={picked.photo} size={56} />
                <textarea
                  value={name}
                  onChange={(e) => setName(e.target.value.slice(0, 160))}
                  rows={2}
                  aria-label="Назва товару"
                  className={`${inputCls} min-w-0 flex-1 resize-none py-2.5 text-[15px] leading-snug`}
                />
              </div>
              <button
                type="button"
                onClick={() => setProductSheet(true)}
                className="mt-2 h-9 px-1 text-[13.5px] font-medium text-[#8E8E93]"
              >
                Змінити товар
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                haptic("tap");
                setProductSheet(true);
              }}
              className="tg-press flex h-12 w-full items-center gap-2.5 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 text-left text-[15px] text-[#8E8E93]"
            >
              <IconSearch size={17} /> Знайти в каталозі або вписати свій
            </button>
          )}
          <input
            value={variant}
            onChange={(e) => setVariant(e.target.value.slice(0, 80))}
            placeholder="Колір, товщина, розмір"
            aria-label="Колір, товщина, розмір"
            autoComplete="off"
            className={`${inputCls} mt-3 h-12`}
          />
        </Section>

        <Section i={i++} title="Кількість і ціна">
          <div className="flex items-center gap-3">
            <div className="flex h-12 items-center rounded-full border border-white/[0.07] bg-white/[0.03]">
              <button
                type="button"
                aria-label="Менше"
                disabled={qty <= 1}
                onClick={() => {
                  haptic("select");
                  setQty((q) => Math.max(1, q - 1));
                }}
                className="tg-press h-12 w-12 text-[22px] font-light text-white disabled:opacity-30"
              >
                −
              </button>
              <span className="tg-num w-8 text-center text-[17px] font-semibold text-white">
                {qty}
              </span>
              <button
                type="button"
                aria-label="Більше"
                disabled={qty >= 999}
                onClick={() => {
                  haptic("select");
                  setQty((q) => Math.min(999, q + 1));
                }}
                className="tg-press h-12 w-12 text-[22px] font-light text-white disabled:opacity-30"
              >
                +
              </button>
            </div>
            <label className="relative min-w-0 flex-1">
              <input
                value={price}
                inputMode="decimal"
                enterKeyHint="done"
                onChange={(e) => setPrice(cleanPrice(e.target.value))}
                placeholder="Ціна за шт"
                aria-label="Ціна закупки за штуку"
                className={`${inputCls} tg-num h-12 pr-10 text-right`}
              />
              <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[15px] text-[#5A5A60]">
                {currencySign(currency)}
              </span>
            </label>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {PURCHASE_CURRENCIES.map((c) => {
              const on = c.id === currency;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    haptic("select");
                    setCurrency(c.id);
                  }}
                  className="tg-press h-10 rounded-full border text-[14px] font-semibold transition-colors"
                  style={{
                    borderColor: on ? PINK : "rgba(255,255,255,0.08)",
                    background: on ? "rgba(242,39,126,0.14)" : "rgba(255,255,255,0.03)",
                    color: on ? "#fff" : "#D1D1D6",
                  }}
                >
                  {c.sign} {c.id === "UAH" ? "грн" : c.id}
                </button>
              );
            })}
          </div>
          {currency !== "UAH" && (
            <p className="mt-3 text-[12.5px] text-[#8E8E93]">
              {rate === "loading"
                ? "Курс НБУ…"
                : rate === null
                  ? "НБУ не відповів — гривні дорахуються після збереження."
                  : `Курс НБУ на ${shortDate(rateDate)}: ${dec(rate)} грн за 1 ${currencySign(currency)}`}
            </p>
          )}
          <div className="mt-4 flex items-baseline justify-between border-t border-white/[0.07] pt-4">
            <span className="tg-label">Разом</span>
            <span className="tg-num text-[24px] font-semibold tracking-[-0.02em] text-white">
              {totalUah === null ? "—" : uah(totalUah)}
            </span>
          </div>
          {priceNum === null && (
            <p className="mt-2 text-[12.5px]" style={{ color: AMBER }}>
              Без ціни закупка не потрапить у суми — можна дописати пізніше.
            </p>
          )}
        </Section>

        <Section i={i++} title="Дата замовлення">
          <input
            type="date"
            value={date}
            max={today}
            onChange={(e) => setDate(e.target.value)}
            aria-label="Дата замовлення"
            className={`${inputCls} h-12 [color-scheme:dark]`}
          />
        </Section>

        <Section i={i++} title="Для клієнта">
          {lead ? (
            <div className="flex items-center gap-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium text-white">
                  {displayName(lead.name)}
                </span>
                <span className="tg-num block text-[12.5px] text-[#8E8E93]">{lead.number}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  haptic("select");
                  setLead(null);
                }}
                aria-label="Прибрати клієнта"
                className="tg-press flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.03] text-[#8E8E93]"
              >
                <IconClose size={16} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                haptic("tap");
                setLeadSheet(true);
              }}
              className="tg-press flex h-12 w-full items-center gap-2.5 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 text-left text-[15px] text-[#8E8E93]"
            >
              <IconPlus size={16} /> Вибрати заявку (необовʼязково)
            </button>
          )}
          <p className="mt-2.5 text-[12.5px] text-[#8E8E93]">
            У картці клієнта буде видно, що товар їде чи вже приїхав.
          </p>
        </Section>

        <Section i={i++} title="Нотатка">
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 500))}
            rows={2}
            placeholder="Де замовили, трек-номер, домовленості…"
            aria-label="Нотатка"
            className={`${inputCls} resize-none py-3`}
          />
        </Section>

        {purchase && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void remove()}
            className="h-11 w-full text-[14px] font-medium disabled:opacity-50"
            style={{ color: RED }}
          >
            Видалити закупку
          </button>
        )}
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
              if (!purchase && name && !(await confirmDialog("Скасувати? Введене не збережеться.")))
                return;
              onCancel();
            }}
            className="tg-press h-[52px] rounded-full border border-white/[0.08] bg-white/[0.04] px-5 text-[15px] font-medium text-[#D1D1D6]"
          >
            {purchase ? "Назад" : "Скасувати"}
          </button>
          <button
            type="button"
            disabled={!canSave}
            onClick={() => void save()}
            className="tg-press flex h-[52px] flex-1 items-center justify-center gap-2 rounded-full text-[15px] font-semibold text-white disabled:opacity-40"
            style={{ background: PINK }}
          >
            {saving ? (
              <Spinner />
            ) : !name.trim() ? (
              "Виберіть товар"
            ) : totalUah !== null ? (
              `Зберегти · ${uah(totalUah)}`
            ) : (
              "Зберегти"
            )}
          </button>
        </div>
      </div>

      {productSheet && (
        <Sheet
          title="Товар"
          subtitle="Знайдіть у каталозі або впишіть свій"
          onClose={() => setProductSheet(false)}
        >
          <ProductSearch
            search={search}
            onPick={(p) => {
              haptic("select");
              setPicked({ slug: p.slug, name: p.name, photo: p.photo });
              setName(p.name);
              setProductSheet(false);
            }}
          />
        </Sheet>
      )}

      {leadSheet && (
        <LeadPicker
          leads={leads}
          onClose={() => setLeadSheet(false)}
          onPick={(l) => {
            haptic("select");
            setLead(l);
            setLeadSheet(false);
          }}
        />
      )}
    </div>
  );
}

/* ---------------- Вибір клієнта ---------------- */

const CLOSED = new Set(["lost", "unqualified"]);

function LeadPicker({
  leads,
  onClose,
  onPick,
}: {
  leads: TgLeadItem[] | null;
  onClose: () => void;
  onPick: (l: LeadRef) => void;
}) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const query = q.trim().toLowerCase();
    const all = (leads ?? []).filter((l) => !CLOSED.has(l.status));
    const hit = query
      ? all.filter((l) =>
          [l.name, l.number, l.what ?? "", l.phone].some((s) => s.toLowerCase().includes(query)),
        )
      : all;
    return hit.slice(0, 40);
  }, [leads, q]);

  return (
    <Sheet title="Для клієнта" subtitle="Заявки й замовлення, що ще не закриті" onClose={onClose}>
      <label className="relative block">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#5A5A60]">
          <IconSearch size={17} />
        </span>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value.slice(0, 60))}
          enterKeyHint="search"
          placeholder="Імʼя, номер заявки, телефон"
          aria-label="Пошук клієнта"
          className={`${inputCls} h-12 pl-11`}
        />
      </label>
      <div className="mt-3 max-h-[46vh] overflow-y-auto overscroll-contain">
        {leads === null ? (
          <p className="py-3 text-[13.5px] text-[#8E8E93]">Завантажую заявки…</p>
        ) : list.length === 0 ? (
          <p className="py-3 text-[13.5px] text-[#8E8E93]">Нікого не знайдено</p>
        ) : (
          <ul>
            {list.map((l) => (
              <li key={l.id}>
                <button
                  type="button"
                  onClick={() => onPick({ id: l.id, name: l.name, number: l.number })}
                  className="tg-press flex w-full items-center gap-3 py-2.5 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] text-white">
                      {displayName(l.name)}
                    </span>
                    <span className="block truncate text-[12.5px] text-[#8E8E93]">
                      {l.number}
                      {l.what ? ` · ${l.what}` : ""}
                    </span>
                  </span>
                  <span
                    className="shrink-0 text-[12px] font-medium"
                    style={{ color: leadMeta(l.status, l.inProgressAt).color }}
                  >
                    {leadMeta(l.status, l.inProgressAt).label}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}
