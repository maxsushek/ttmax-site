// src/components/catalog/BasePurchasePanel.tsx
"use client";

import { useEffect, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { trackEvent } from "@/lib/analytics/events";
import { CURRENCY } from "@/lib/analytics/ecommerce";
import { formatPrice } from "@/utils/format";
import { cn } from "@/utils/cn";
import { QuickOrder } from "@/components/catalog/QuickOrder";
import { DeliveryPaymentInfo } from "@/components/catalog/DeliveryPaymentInfo";
import type { Handle } from "@/types/catalog";
import type { ProductCategory } from "@/types";
import { cartModel } from "@/lib/cart/line";
import { ON_ORDER_FROM, ON_ORDER_HINT, ON_ORDER_LABEL, ON_ORDER_LOT_LABEL } from "@/lib/catalog/on-order";

type Props = {
  locale: "ua" | "ru";
  slug: string;
  /** Шлях картки без локалі — рядок кошика веде назад на товар. */
  href: string;
  brandLabel: string;
  model: string;
  cartCategory: ProductCategory;
  accentColor: string;
  handles: Handle[];
  priceFrom?: number;
  inStock?: boolean;
  /**
   * Під замовлення (lib/catalog/on-order.ts): звідки веземо, напр. «з аукціону в Японії».
   * Тоді ціна — «від», замість кошика заявка, а inStock: false не робить кнопку неактивною.
   */
  onOrderSource?: string;
  /** Опис конкретного лота під замовлення («новий екземпляр, ручка FL, 91 г»). */
  onOrderLot?: string;
  phone: string;
  imageUrl?: string;
};

const LABELS = {
  ua: {
    handle: "Тип ручки",
    handleShort: "Ручка",
    addToCart: "В кошик",
    added: "Додано в кошик",
    request: "Запитати ціну",
    soldOut: "Немає в наявності",
    priceOnRequest: "Ціна за запитом",
    inStock: "В наявності",
    pickNote: "Оберіть тип ручки",
  },
  ru: {
    handle: "Тип ручки",
    handleShort: "Ручка",
    addToCart: "В корзину",
    added: "Добавлено в корзину",
    request: "Узнать цену",
    soldOut: "Нет в наличии",
    priceOnRequest: "Цена по запросу",
    inStock: "В наличии",
    pickNote: "Выберите тип ручки",
  },
} as const;

const HANDLE_LABELS: Record<"ua" | "ru", Record<Handle, { code: string; note: string }>> = {
  ua: {
    fl: { code: "FL", note: "конічна" },
    st: { code: "ST", note: "пряма" },
    an: { code: "AN", note: "анатомічна" },
    cs: { code: "CS", note: "кит. перо" },
  },
  ru: {
    fl: { code: "FL", note: "коническая" },
    st: { code: "ST", note: "прямая" },
    an: { code: "AN", note: "анатомическая" },
    cs: { code: "CS", note: "кит. перо" },
  },
};

export function BasePurchasePanel({
  locale,
  slug,
  href,
  brandLabel,
  model,
  cartCategory,
  accentColor,
  handles,
  priceFrom,
  inStock,
  onOrderSource,
  onOrderLot,
  phone,
  imageUrl,
}: Props) {
  const t = LABELS[locale];
  const cart = useCart();

  const [handle, setHandle] = useState<Handle>(handles[0] ?? "fl");

  // GA4 view_item при відкритті картки основи
  useEffect(() => {
    const repPrice = priceFrom ?? 0;
    trackEvent({
      name: "view_item",
      params: {
        currency: CURRENCY,
        value: repPrice,
        items: [{ id: slug, name: model, brand: brandLabel, price: repPrice, quantity: 1 }],
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasPrice = typeof priceFrom === "number" && priceFrom > 0;
  const onOrder = Boolean(onOrderSource);
  // Ручка в «Швидкому замовленні» — обрана на картці, як у кошику: без неї менеджер у Telegram
  // не знає, яку ручку везти (власник, 07.12.2026). Основа без даних про ручки — без рядка.
  const quickOrderName = cartModel(
    `${brandLabel} ${model}`,
    handles.length ? `${t.handleShort} ${HANDLE_LABELS[locale][handle].code}` : null,
  );
  // Під замовлення товару теж немає на складі, але його можна замовити — це не «немає в наявності».
  const soldOut = inStock === false && !onOrder;
  const cartId = `${slug}__${handle}`;
  const justAdded = cart.justAddedId === cartId;

  const addToCart = () => {
    // Під замовлення ціна лише мінімальна — у кошик її не кладемо, оформлюємо заявкою.
    if (!hasPrice || soldOut || onOrder) return;
    cart.add({
      id: cartId,
      brand: brandLabel,
      // «Viscaria · Ручка FL»: у кошику варіант іде окремим рядком, голе «FL» там незрозуміле.
      model: cartModel(model, `${t.handleShort} ${HANDLE_LABELS[locale][handle].code}`),
      category: cartCategory,
      price: priceFrom as number,
      accentColor,
      emoji: "",
      image: imageUrl,
      href,
    });
  };

  const telHref = `tel:${phone.replace(/[^\d+]/g, "")}`;

  return (
    <div>
      <div className="flex items-end gap-3">
        <span className="font-display text-[34px] font-black leading-none tracking-tight text-accent">
          {hasPrice
            ? `${onOrder ? `${ON_ORDER_FROM[locale]} ` : ""}${formatPrice(priceFrom as number)}`
            : t.priceOnRequest}
        </span>
        {hasPrice && !soldOut && !onOrder && (
          <span className="mb-1 inline-flex items-center gap-1.5 text-xs font-semibold text-success">
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-success" />
            {t.inStock}
          </span>
        )}
        {onOrder && (
          <span className="mb-1 inline-flex items-center gap-1.5 text-xs font-semibold text-info">
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-info" />
            {ON_ORDER_LABEL[locale]}
          </span>
        )}
      </div>
      {onOrder && (
        <p className="mt-2.5 font-body text-[13px] leading-snug text-ink-muted">
          {ON_ORDER_LABEL[locale]} {onOrderSource}. {ON_ORDER_HINT[locale]}
          {onOrderLot && (
            <span className="mt-1 block text-ink">
              {ON_ORDER_LOT_LABEL[locale]}: {onOrderLot}.
            </span>
          )}
        </p>
      )}

      {/* Тип ручки */}
      <div className="mt-7">
        {/* Обране значення — словами в підписі й заливкою на кнопці. Ручка обрана наперед (FL —
              найчастіша), тож покупець має ясно бачити, ЩО саме обрано: рамку в 1 px не помічали. */}
        <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-ink-muted">
          {t.handle}
          <span className="text-ink">
            : {HANDLE_LABELS[locale][handle].code} — {HANDLE_LABELS[locale][handle].note}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {handles.map((h) => {
            const active = h === handle;
            const lab = HANDLE_LABELS[locale][h];
            return (
              <button
                key={h}
                type="button"
                onClick={() => {
                  setHandle(h);
                  trackEvent({
                    name: "select_variant",
                    params: {
                      product_slug: slug,
                      option: "handle",
                      value: String(h),
                      variant_value: String(h),
                    },
                  });
                }}
                aria-pressed={active}
                className={cn(
                  "flex min-h-[44px] flex-col items-start justify-center rounded-xl border px-3.5 py-2 transition-all",
                  active
                    ? "border-accent bg-accent text-bg-base"
                    : "border-border-strong text-ink-muted hover:border-border hover:text-ink",
                )}
              >
                <span className="font-display text-sm font-bold">{lab.code}</span>
                <span className={cn("text-[10px]", active ? "text-bg-base/75" : "text-ink-dim")}>
                  {lab.note}
                </span>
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
        ) : hasPrice && !onOrder ? (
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
            {/* Без ціни або під замовлення — заявка: менеджер передзвонить і назве ціну.
                Обрана ручка йде в заявку (quickOrderName) — інакше менеджер її не знатиме. */}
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
