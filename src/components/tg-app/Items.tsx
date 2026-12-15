"use client";
// src/components/tg-app/Items.tsx — склад заявки чи замовлення: список товарів, додати товар
// (пошук у каталозі або свій рядок), змінити кількість і ціну, прибрати. Чек рахує сервер
// (lib/crm/lead-items.ts), екран лише надсилає зміну й показує відповідь.
import { useEffect, useRef, useState } from "react";
import type { TgLine, TgProduct } from "@/lib/tg-app/types";
import { PINK, digitsOnly, num, uah } from "./format";
import { IconArrowUpRight, IconBag, IconPlus, IconSearch } from "./icons";
import { confirmDialog, haptic, openExternal } from "./telegram";
import { Sheet, Spinner, inputCls } from "./ui";

/* ---------------- Список ---------------- */

export function Lines({ lines, onEdit }: { lines: TgLine[]; onEdit?: (l: TgLine) => void }) {
  return (
    <ul className="space-y-3">
      {lines.map((it, n) => {
        const editable = Boolean(onEdit && it.key);
        return (
          <li key={it.key ?? `${it.name}:${n}`}>
            <button
              type="button"
              disabled={!editable && !it.url}
              onClick={() => {
                haptic("tap");
                if (editable) onEdit?.(it);
                else if (it.url) openExternal(it.url);
              }}
              className="tg-press flex w-full items-center gap-3.5 text-left disabled:cursor-default"
            >
              <Thumb photo={it.photo} size={64} />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[15px] font-medium leading-snug text-white">
                  {it.name}
                </span>
                <span className="mt-0.5 block text-[12.5px] text-[#8E8E93]">
                  ×{it.qty}
                  {it.price !== null && it.qty > 1 ? ` · ${uah(it.price)} за шт` : ""}
                  {it.price === null ? " · ціну уточнити" : ""}
                </span>
              </span>
              {it.total !== null && (
                <span className="tg-num shrink-0 text-[15px] font-semibold text-white">
                  {uah(it.total)}
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function AddItemButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        haptic("tap");
        onClick();
      }}
      className="tg-press mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-white/[0.14] text-[14px] font-medium text-[#D1D1D6] disabled:opacity-40"
    >
      <IconPlus size={16} /> Додати товар
    </button>
  );
}

export function Thumb({ photo, size }: { photo: string | null; size: number }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-2xl ${
        photo ? "bg-white" : "border border-white/[0.07] bg-white/[0.03] text-[#5A5A60]"
      }`}
      style={{ width: size, height: size }}
    >
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- мініатюра з Cloudinary, вже потрібного розміру
        <img
          src={photo}
          alt=""
          width={size}
          height={size}
          className="h-full w-full object-contain p-1"
          loading="lazy"
        />
      ) : (
        <IconBag size={Math.round(size / 3)} />
      )}
    </span>
  );
}

/* ---------------- Додати / змінити ---------------- */

export type ItemDraft = {
  slug: string | null;
  name: string;
  qty: number;
  price: number | null;
  /** Лише для показу на екрані (новий продаж); на сервер не йде. */
  photo: string | null;
};

export type ItemSheetMode = { kind: "add" } | { kind: "edit"; line: TgLine };

export function ItemSheet({
  mode,
  isOrder,
  forSale = false,
  search,
  onClose,
  onAdd,
  onSave,
  onRemove,
}: {
  mode: ItemSheetMode;
  /** Замовлення: ціна обовʼязкова — вона йде в суму до оплати. */
  isOrder: boolean;
  /** Новий продаж не з сайту: ціна теж обовʼязкова — вона йде у виручку. */
  forSale?: boolean;
  search: (q: string, signal: AbortSignal) => Promise<TgProduct[]>;
  onClose: () => void;
  onAdd: (d: ItemDraft) => void;
  onSave: (key: string, qty: number, price: number | null) => void;
  onRemove: (key: string, name: string) => void;
}) {
  const editLine = mode.kind === "edit" ? mode.line : null;
  const [picked, setPicked] = useState<{
    slug: string | null;
    name: string;
    photo: string | null;
    url: string | null;
  } | null>(
    editLine
      ? { slug: editLine.slug, name: editLine.name, photo: editLine.photo, url: editLine.url }
      : null,
  );
  const [name, setName] = useState(editLine?.name ?? "");
  const [qty, setQty] = useState(editLine?.qty ?? 1);
  const [price, setPrice] = useState(editLine?.price != null ? String(editLine.price) : "");

  const pick = (p: {
    slug: string | null;
    name: string;
    photo: string | null;
    price: number | null;
  }) => {
    haptic("select");
    setPicked({ slug: p.slug, name: p.name, photo: p.photo, url: null });
    setName(p.name);
    setPrice(p.price !== null ? String(p.price) : "");
  };

  if (!picked) {
    return (
      <Sheet title="Додати товар" subtitle="Знайдіть у каталозі або впишіть свій" onClose={onClose}>
        <ProductSearch search={search} onPick={pick} />
      </Sheet>
    );
  }

  const priceNum = price === "" ? null : Number(price);
  const total = priceNum === null ? null : priceNum * qty;
  const needPrice = isOrder || forSale;
  const canSave = name.trim().length > 0 && (!needPrice || priceNum !== null);
  const submit = () => {
    if (!canSave) return;
    if (editLine?.key) onSave(editLine.key, qty, priceNum);
    else onAdd({ slug: picked.slug, name: name.trim(), qty, price: priceNum, photo: picked.photo });
  };

  return (
    <Sheet title={editLine ? "Позиція" : "Додати товар"} onClose={onClose}>
      <div className="flex items-center gap-3.5">
        <Thumb photo={picked.photo} size={56} />
        {editLine ? (
          <p className="line-clamp-3 min-w-0 flex-1 text-[15px] font-medium leading-snug text-white">
            {picked.name}
          </p>
        ) : (
          <textarea
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 160))}
            rows={2}
            aria-label="Назва товару"
            placeholder="Назва, товщина, колір, розмір"
            className={`${inputCls} min-w-0 flex-1 resize-none py-2.5 text-[15px] leading-snug`}
          />
        )}
      </div>
      {!editLine && picked.slug && (
        <p className="mt-2 text-[12.5px] text-[#8E8E93]">
          Допишіть у назву товщину, колір чи розмір, якщо важливо.
        </p>
      )}

      <div className="mt-5 flex items-center gap-3">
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
          <span className="tg-num w-8 text-center text-[17px] font-semibold text-white">{qty}</span>
          <button
            type="button"
            aria-label="Більше"
            disabled={qty >= 99}
            onClick={() => {
              haptic("select");
              setQty((q) => Math.min(99, q + 1));
            }}
            className="tg-press h-12 w-12 text-[22px] font-light text-white disabled:opacity-30"
          >
            +
          </button>
        </div>
        <label className="relative min-w-0 flex-1">
          <input
            value={price === "" ? "" : num(Number(price))}
            inputMode="numeric"
            enterKeyHint="done"
            onChange={(e) => setPrice(digitsOnly(e.target.value).slice(0, 6))}
            placeholder="Ціна за шт"
            aria-label="Ціна за штуку, грн"
            className={`${inputCls} tg-num h-12 pr-12 text-right`}
          />
          <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[14px] text-[#5A5A60]">
            грн
          </span>
        </label>
      </div>

      <div className="mt-4 flex items-baseline justify-between">
        <span className="text-[13px] text-[#8E8E93]">
          {forSale
            ? "Увійде в суму продажу"
            : isOrder
              ? "Додасться до суми замовлення"
              : "Увійде в чек заявки"}
        </span>
        <span className="tg-num text-[22px] font-semibold text-white">
          {total === null ? "—" : uah(total)}
        </span>
      </div>
      {needPrice && priceNum === null && (
        <p className="mt-2 text-[12.5px]" style={{ color: "#FFB020" }}>
          {forSale
            ? "Вкажіть ціну: вона йде у виручку."
            : "Вкажіть ціну: вона йде в суму до оплати."}
        </p>
      )}

      <button
        type="button"
        disabled={!canSave}
        onClick={submit}
        className="tg-press mt-5 h-[52px] w-full rounded-full text-[15px] font-semibold text-white disabled:opacity-40"
        style={{ background: PINK }}
      >
        {editLine ? "Зберегти" : "Додати"}
      </button>
      {editLine?.key && (
        <div className="mt-1 flex items-center justify-between">
          <button
            type="button"
            onClick={async () => {
              if (await confirmDialog(`Прибрати «${editLine.name}»?`))
                onRemove(editLine.key!, editLine.name);
            }}
            className="h-11 px-1 text-[14px] font-medium"
            style={{ color: "#FF5A5F" }}
          >
            Прибрати
          </button>
          {editLine.url && (
            <button
              type="button"
              onClick={() => openExternal(editLine.url!)}
              className="flex h-11 items-center gap-1 px-1 text-[14px] text-[#8E8E93]"
            >
              На сайті <IconArrowUpRight size={13} />
            </button>
          )}
        </div>
      )}
    </Sheet>
  );
}

export function ProductSearch({
  search,
  onPick,
}: {
  search: (q: string, signal: AbortSignal) => Promise<TgProduct[]>;
  onPick: (p: {
    slug: string | null;
    name: string;
    photo: string | null;
    price: number | null;
  }) => void;
}) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<TgProduct[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const input = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    // Фокус після анімації шторки — інакше iOS не піднімає клавіатуру.
    const t = setTimeout(() => input.current?.focus(), 250);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) {
      setItems(null);
      setLoading(false);
      return;
    }
    const ctl = new AbortController();
    setLoading(true);
    const t = setTimeout(() => {
      search(query, ctl.signal)
        .then((r) => {
          setItems(r);
          setFailed(false);
        })
        .catch(() => {
          if (!ctl.signal.aborted) setFailed(true);
        })
        .finally(() => {
          if (!ctl.signal.aborted) setLoading(false);
        });
    }, 250);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q, search]);

  const own = q.trim();
  return (
    <div>
      <label className="relative block">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#5A5A60]">
          <IconSearch size={17} />
        </span>
        <input
          ref={input}
          value={q}
          onChange={(e) => setQ(e.target.value.slice(0, 80))}
          enterKeyHint="search"
          placeholder="Tenergy, Viscaria, мʼячі…"
          aria-label="Пошук товару"
          className={`${inputCls} h-12 pl-11`}
        />
        {loading && (
          <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[#8E8E93]">
            <Spinner />
          </span>
        )}
      </label>

      <div className="mt-3 max-h-[46vh] overflow-y-auto overscroll-contain">
        {failed && (
          <p className="py-3 text-[13.5px] text-[#8E8E93]">Пошук не відповів — спробуйте ще раз.</p>
        )}
        {items && items.length === 0 && !loading && (
          <p className="py-3 text-[13.5px] text-[#8E8E93]">
            У каталозі не знайшлось — додайте як свій товар.
          </p>
        )}
        <ul>
          {(items ?? []).map((p) => (
            <li key={p.slug}>
              <button
                type="button"
                onClick={() => onPick(p)}
                className="tg-press flex w-full items-center gap-3 py-2 text-left"
              >
                <Thumb photo={p.photo} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[14.5px] leading-snug text-white">
                    {p.name}
                  </span>
                  <span className="mt-0.5 block text-[12px] text-[#8E8E93]">
                    {p.onOrder ? "під замовлення" : p.inStock ? "в наявності" : "немає в наявності"}
                  </span>
                </span>
                <span className="tg-num shrink-0 text-[14px] font-semibold text-white">
                  {p.price === null ? "—" : uah(p.price)}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {own.length >= 2 && (
          <button
            type="button"
            onClick={() => onPick({ slug: null, name: own, photo: null, price: null })}
            className="tg-press mt-2 flex h-12 w-full items-center gap-2 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-4 text-left text-[14px] text-[#D1D1D6]"
          >
            <IconPlus size={16} />
            <span className="min-w-0 flex-1 truncate">Свій товар: «{own}»</span>
          </button>
        )}
      </div>
    </div>
  );
}
