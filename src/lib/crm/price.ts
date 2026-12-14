// src/lib/crm/price.ts — ціна товару з каталогу для CRM: чек заявки й підбір товару менеджером.
//
// Той самий порядок, що й у перевірці цін замовлення (api/orders): готова ракетка — resolveCombo
// (сума компонентів мінус знижка), інакше «ціна від» основи, інакше мінімальна ціна варіантів.
// Ціни — з адмінки (product_overrides) поверх коду. Варіант (товщина, колір, розмір) у заявці
// невідомий, тож беремо мінімальну — менеджер уточнює в розмові й може змінити ціну позиції.
import { getMinPrice, getProductBySlug } from "@/data/catalog";
import { applyOverrides, type OverridesMap } from "@/lib/catalog/overrides";
import { resolveCombo } from "@/lib/catalog/racket";
import type { CatalogProduct } from "@/types/catalog";

export function effectivePrice(p: CatalogProduct, ov: OverridesMap): number | null {
  const eff = applyOverrides(p, ov);
  const price =
    eff.combo != null
      ? resolveCombo(eff, ov).promoPrice
      : typeof eff.priceFrom === "number"
        ? eff.priceFrom
        : getMinPrice(eff);
  return typeof price === "number" && price > 0 ? Math.round(price) : null;
}

export function priceBySlug(slug: string | null | undefined, ov: OverridesMap): number | null {
  const p = slug ? getProductBySlug(slug) : undefined;
  return p ? effectivePrice(p, ov) : null;
}
