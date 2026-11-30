// src/lib/catalog/on-order.ts
// ⏳ ТОВАРИ ПІД ЗАМОВЛЕННЯ (CatalogProduct.onOrder) — єдине місце для підписів і ціни «від».
//
// НАВІЩО. До 30.11.2026 «під замовлення» на сайті означало лише !inStock, а картка з
// inStock: false показувала «Немає в наявності» з неактивною кнопкою — купити не можна.
// Власник возить частину основ з аукціонів у Японії: їх МОЖНА замовити, але ціна залежить
// від лота. Тому для onOrder:
//  • ціна — мінімальна, показуємо «від 9 000 грн» (у лістингу, на картці, в llms);
//  • замість кошика — заявка (QuickOrder) і дзвінок: остаточну ціну називає менеджер;
//  • у Product-розмітці AggregateOffer з lowPrice і BackOrder, без стану й доставки (jsonld.ts);
//  • у фід Merchant такі товари НЕ йдуть: Google не приймає ціну «від», а backorder вимагає
//    дату надходження, якої ми не знаємо (feeds/google-merchant.ts).
import type { Locale } from "@/i18n/config";
import type { CatalogProduct } from "@/types/catalog";
import { formatPrice } from "@/utils/format";

type L = Record<Locale, string>;

export const ON_ORDER_LABEL: L = { ua: "Під замовлення", ru: "Под заказ" };
export const ON_ORDER_FROM: L = { ua: "від", ru: "от" };
/** Пояснення під ціною на картці: ціна «від», остаточну називає менеджер. */
export const ON_ORDER_HINT: L = {
  ua: "Остаточну ціну підтвердить менеджер.",
  ru: "Итоговую цену подтвердит менеджер.",
};

const SOURCE: Record<NonNullable<CatalogProduct["onOrder"]>["source"], L> = {
  "japan-auction": { ua: "з аукціону в Японії", ru: "с аукциона в Японии" },
};

/** true → товар під замовлення (ціна «від», заявка замість кошика). */
export function isOnOrder(p: CatalogProduct): boolean {
  return Boolean(p.onOrder);
}

/** «з аукціону в Японії» — звідки веземо; null, якщо товар не під замовлення. */
export function onOrderSource(p: CatalogProduct, locale: Locale): string | null {
  return p.onOrder ? SOURCE[p.onOrder.source][locale] : null;
}

export const ON_ORDER_LOT_LABEL: L = { ua: "Лот", ru: "Лот" };

/** Опис конкретного лота («новий екземпляр, ручка FL, 91 г») або null. */
export function onOrderLot(p: CatalogProduct, locale: Locale): string | null {
  return p.onOrder?.lot?.[locale] ?? null;
}

/** Ціна для показу: «від 9 000 грн» для onOrder, інакше звичайне «9 000 грн». */
export function displayPrice(p: CatalogProduct, price: number, locale: Locale): string {
  return p.onOrder ? `${ON_ORDER_FROM[locale]} ${formatPrice(price)}` : formatPrice(price);
}
