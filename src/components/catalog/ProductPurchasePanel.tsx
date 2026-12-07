// src/components/catalog/ProductPurchasePanel.tsx
"use client";

import { useEffect, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { trackEvent } from "@/lib/analytics/events";
import { CURRENCY } from "@/lib/analytics/ecommerce";
import { formatPrice } from "@/utils/format";
import { cn } from "@/utils/cn";
import { QuickOrder } from "@/components/catalog/QuickOrder";
import { DeliveryPaymentInfo } from "@/components/catalog/DeliveryPaymentInfo";
import type { Color } from "@/types/catalog";
import { pickDefaultThickness } from "@/lib/catalog/thickness";
import type { ProductCategory } from "@/types";
import { cartModel } from "@/lib/cart/line";
import { readVariantSelection } from "@/lib/catalog/variant-params";

/** Сериализуемый срез варианта (server → client). */
export type PanelVariant = {
  thickness: string;
  color: Color;
  price?: number;
  inStock?: boolean;
};

type Props = {
  locale: "ua" | "ru";
  slug: string;
  /** Шлях картки без локалі — рядок кошика веде назад на товар. */
  href: string;
  brandLabel: string;
  model: string;
  cartCategory: ProductCategory;
  accentColor: string;
  colors: Color[];
  thicknessOptions: string[];
  variants: PanelVariant[];
  phone: string;
  imageUrl?: string;
  /** Стара ціна для закреслення (акція, src/data/catalog/promos.ts). Ціна та сама для всіх варіантів. */
  oldPrice?: number;
};

const LABELS = {
  ua: {
    color: "Колір",
    thickness: "Товщина, мм",
    addToCart: "В кошик",
    added: "Додано в кошик",
    request: "Запитати ціну",
    soldOut: "Немає в наявності",
    priceOnRequest: "Ціна за запитом",
    inStock: "В наявності",
    pickNote: "Оберіть колір і товщину",
  },
  ru: {
    color: "Цвет",
    thickness: "Толщина, мм",
    addToCart: "В корзину",
    added: "Добавлено в корзину",
    request: "Узнать цену",
    soldOut: "Нет в наличии",
    priceOnRequest: "Цена по запросу",
    inStock: "В наличии",
    pickNote: "Выберите цвет и толщину",
  },
} as const;

const COLOR_LABELS: Record<"ua" | "ru", Record<Color, string>> = {
  ua: { black: "Чорна", red: "Червона" },
  ru: { black: "Чёрная", red: "Красная" },
};

// Назва кольору для підпису «Колір: чорний». COLOR_LABELS — у жіночому роді («Чорна» —
// накладка): так вони стоять на кнопках і в рядку кошика, а після слова «Колір» не узгоджувались.
const COLOR_NAMES: Record<"ua" | "ru", Record<Color, string>> = {
  ua: { black: "чорний", red: "червоний" },
  ru: { black: "чёрный", red: "красный" },
};

const COLOR_SWATCH: Record<Color, string> = {
  black: "#0c0c0c",
  red: "#d61f26",
};

export function ProductPurchasePanel({
  locale,
  slug,
  href,
  brandLabel,
  model,
  cartCategory,
  accentColor,
  colors,
  thicknessOptions,
  variants,
  phone,
  imageUrl,
  oldPrice,
}: Props) {
  const t = LABELS[locale];
  const cart = useCart();

  const [color, setColor] = useState<Color>(colors[0] ?? "black");
  const [thickness, setThickness] = useState<string>(() =>
    pickDefaultThickness(thicknessOptions, variants, colors[0] ?? "black"),
  );

  // Варіант з адреси (?thickness=2.1&color=red): за такими адресами на картку ведуть розмітка
  // ProductGroup і фід Merchant, і Google вимагає, щоб сторінка відкривалась із цим варіантом —
  // його ціною, наявністю й кнопкою (lib/catalog/variant-params.ts). Невідоме значення ігноруємо.
  // Лише в ефекті: сервер не знає параметрів (сторінка статична), гідратація йде з типового вибору.
  useEffect(() => {
    const sel = readVariantSelection();
    const c = colors.find((x) => x === sel.color);
    const th = thicknessOptions.find((x) => x === sel.thickness);
    if (!c && !th) return;
    if (c) setColor(c);
    // Лише колір — товщину підбираємо під нього так само, як при відкритті без параметрів.
    setThickness(th ?? pickDefaultThickness(thicknessOptions, variants, c ?? colors[0] ?? "black"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // GA4 view_item при відкритті картки товару
  useEffect(() => {
    const repPrice =
      variants.find((v) => typeof v.price === "number" && (v.price as number) > 0)?.price ?? 0;
    trackEvent({
      name: "view_item",
      params: {
        currency: CURRENCY,
        value: repPrice as number,
        items: [
          { id: slug, name: model, brand: brandLabel, price: repPrice as number, quantity: 1 },
        ],
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = variants.find((v) => v.thickness === thickness && v.color === color);
  const hasPrice = typeof selected?.price === "number" && selected.price > 0;
  const soldOut = selected?.inStock === false;
  // Товщина й колір у «Швидкому замовленні» — той самий запис, що в кошику («2.1 мм · Чорна»):
  // без них менеджер у Telegram не бачив, що обрав покупець (власник, 07.12.2026).
  const quickOrderName = cartModel(
    `${brandLabel} ${model}`,
    selected ? `${thickness} мм · ${COLOR_LABELS[locale][color]}` : null,
  );
  // Закреслюємо лише якщо стара ціна справді вища за ціну обраного варіанта.
  const showOld =
    hasPrice && typeof oldPrice === "number" && oldPrice > (selected!.price as number);
  const save = showOld ? (oldPrice as number) - (selected!.price as number) : 0;

  const cartId = `${slug}__${thickness}__${color}`;
  const justAdded = cart.justAddedId === cartId;

  const addToCart = () => {
    if (!hasPrice || soldOut) return;
    cart.add({
      id: cartId,
      brand: brandLabel,
      model: cartModel(model, `${thickness} мм · ${COLOR_LABELS[locale][color]}`),
      category: cartCategory,
      price: selected!.price as number,
      accentColor,
      emoji: "",
      image: imageUrl,
      href,
    });
  };

  const telHref = `tel:${phone.replace(/[^\d+]/g, "")}`;

  return (
    <div>
      {/* Ціна.
          Знижка — за патерном «було → стало»: стара ціна й розмір знижки дрібним
          рядком НАД новою, нова лишається головним акцентом. Без слова «акція» і без
          окремої плашки: пілюля «−150 грн» сама каже, що це знижка. Сумою, а не
          відсотком: 150 з 4 100 — це 3,66%, круглий «−4%» був би неправдою. */}
      {showOld && (
        <div className="mb-2 flex items-center gap-2.5">
          <span className="font-body text-base tabular-nums text-ink-dim line-through">
            {formatPrice(oldPrice as number)}
          </span>
          <span className="rounded-full bg-danger/15 px-2.5 py-0.5 font-body text-xs font-bold tabular-nums text-danger ring-1 ring-inset ring-danger/30">
            −{formatPrice(save)}
          </span>
        </div>
      )}
      <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
        <span className="font-display text-[34px] font-black leading-none tracking-tight text-accent">
          {hasPrice ? formatPrice(selected!.price as number) : t.priceOnRequest}
        </span>
        {hasPrice && !soldOut && (
          <span className="mb-1 inline-flex items-center gap-1.5 text-xs font-semibold text-success">
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-success" />
            {t.inStock}
          </span>
        )}
      </div>

      {/* Колір */}
      <div className="mt-7">
        {/* Обране значення — словами в підписі й заливкою на кнопці: колір і товщина обрані
              наперед, тож покупець має ясно бачити, що саме піде в кошик. */}
        <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-ink-muted">
          {t.color}
          <span className="text-ink">: {COLOR_NAMES[locale][color]}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {colors.map((c) => {
            const active = c === color;
            return (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setColor(c);
                  trackEvent({
                    name: "select_variant",
                    params: {
                      product_slug: slug,
                      option: "color",
                      value: String(c),
                      variant_value: String(c),
                    },
                  });
                }}
                aria-pressed={active}
                className={cn(
                  "inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-sm transition-all",
                  active
                    ? "border-accent bg-accent font-bold text-bg-base"
                    : "border-border-strong font-medium text-ink-muted hover:border-border hover:text-ink",
                )}
              >
                <span
                  aria-hidden
                  className="h-4 w-4 rounded-full border border-white/20"
                  style={{ backgroundColor: COLOR_SWATCH[c] }}
                />
                {COLOR_LABELS[locale][c]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Товщина */}
      <div className="mt-5">
        <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-ink-muted">
          {t.thickness}
          <span className="text-ink">: {thickness}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {thicknessOptions.map((th) => {
            const active = th === thickness;
            return (
              <button
                key={th}
                type="button"
                onClick={() => {
                  setThickness(th);
                  trackEvent({
                    name: "select_variant",
                    params: {
                      product_slug: slug,
                      option: "thickness",
                      value: String(th),
                      variant_value: String(th),
                    },
                  });
                }}
                aria-pressed={active}
                className={cn(
                  "min-h-[44px] min-w-[52px] rounded-xl border px-3.5 py-2 text-sm tabular-nums transition-all",
                  active
                    ? "border-accent bg-accent font-bold text-bg-base"
                    : "border-border-strong font-semibold text-ink-muted hover:border-border hover:text-ink",
                )}
              >
                {th}
              </button>
            );
          })}
        </div>
      </div>

      {/* CTA */}
      <div className="mt-8 flex flex-col gap-2.5">
        {soldOut ? (
          <button
            type="button"
            disabled
            className="w-full cursor-not-allowed rounded-xl border border-border-strong bg-white/[0.02] py-3.5 font-display text-sm font-bold uppercase tracking-[0.08em] text-ink-dim"
          >
            {t.soldOut}
          </button>
        ) : hasPrice ? (
          <>
            <button
              type="button"
              onClick={addToCart}
              data-cta="catalog-add-to-cart"
              data-location={slug}
              className={cn(
                // cta-sheen (globals.css): відблиск і підйом при наведенні, стиснення при натисканні.
                "cta-sheen w-full rounded-xl py-3.5 font-display text-sm font-bold uppercase tracking-[0.08em] transition-all",
                justAdded ? "bg-success text-white" : "bg-accent text-bg-base shadow-accent-glow",
              )}
            >
              {justAdded ? `✓ ${t.added}` : t.addToCart}
            </button>
            <QuickOrder
              locale={locale}
              productSlug={slug}
              productName={quickOrderName}
              variant="secondary"
            />
          </>
        ) : (
          <>
            <QuickOrder
              locale={locale}
              productSlug={slug}
              productName={quickOrderName}
              variant="primary"
            />
            <a
              href={telHref}
              data-cta="catalog-request-price"
              data-location={slug}
              onClick={() =>
                trackEvent({
                  name: "phone_click",
                  params: {
                    location: "product",
                    product_slug: slug,
                    product: `${brandLabel} ${model}`,
                  },
                })
              }
              className="block w-full rounded-xl border border-border-strong py-3 text-center font-display text-sm font-bold uppercase tracking-[0.08em] text-ink-muted transition-colors hover:border-border hover:text-ink"
            >
              {t.request}
            </a>
          </>
        )}
        <p className="text-center text-[11px] text-ink-dim">{t.pickNote}</p>
        <DeliveryPaymentInfo locale={locale} />
      </div>
    </div>
  );
}
