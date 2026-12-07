/**
 * Адреса конкретного варіанта товару — та сама сторінка з параметрами:
 * `?thickness=2.1&color=red` (накладки), `?size=M` (одяг і взуття), `?color=чорний` (розфарбування).
 *
 * ⚠️ НАВІЩО (07.12.2026). Розмітка варіантів Google (ProductGroup → hasVariant) для сайту, де всі
 * варіанти обираються на одній сторінці, вимагає окрему адресу для КОЖНОГО варіанта, яка відкриває
 * сторінку з уже обраним варіантом: його ціна, наявність, фото і кнопка «В кошик». Ці адреси стоять
 * в Offer.url розмітки й у `link` фіду Merchant, а панелі покупки читають їх при відкритті.
 * Canonical лишається без параметрів (generateMetadata бере лише шлях) — в індексі одна сторінка.
 *
 * Назви параметрів НЕ МІНЯТИ: адреси вже у фіді Merchant і в розмітці, зміна = биті посилання
 * на варіант (сторінка відкриється, але без обраного варіанта).
 *
 * Модуль без залежностей — його імпортують і клієнтські панелі покупки.
 */
export const VARIANT_PARAM = { thickness: "thickness", color: "color", size: "size" } as const;

export type VariantSelection = { thickness?: string; color?: string; size?: string };

/** `?thickness=2.1&color=red` — рядок запиту для варіанта (порожній, якщо нічого не задано). */
export function variantQuery(sel: VariantSelection): string {
  const q = new URLSearchParams();
  if (sel.thickness) q.set(VARIANT_PARAM.thickness, sel.thickness);
  if (sel.color) q.set(VARIANT_PARAM.color, sel.color);
  if (sel.size) q.set(VARIANT_PARAM.size, sel.size);
  const s = q.toString();
  return s ? `?${s}` : "";
}

/** Параметри варіанта з адреси поточної сторінки. Лише в браузері: на сервері — порожньо. */
export function readVariantSelection(): VariantSelection {
  if (typeof window === "undefined") return {};
  const q = new URLSearchParams(window.location.search);
  return {
    thickness: q.get(VARIANT_PARAM.thickness) ?? undefined,
    color: q.get(VARIANT_PARAM.color) ?? undefined,
    size: q.get(VARIANT_PARAM.size) ?? undefined,
  };
}
