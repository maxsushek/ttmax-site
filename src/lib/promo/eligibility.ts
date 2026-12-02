// src/lib/promo/eligibility.ts
// На які позиції діє промокод. Лише сервер (/api/promo, /api/orders): потрібен каталог.
// Рішення власника 02.12.2026: знижки не сумуються — промокод не діє на те, що вже зі знижкою.
import { promoOldPrice } from "@/data/catalog/promos";
import type { CatalogProduct } from "@/types/catalog";

/**
 * Не діє на:
 * - готову ракетку (`combo`): її ціна вже на 10 % нижча за суму компонентів (lib/catalog/racket.ts);
 * - акційний товар: у нього є справжня закреслена ціна (data/catalog/promos.ts).
 * `product` — уже з накладеними product_overrides, `unitPrice` — ціна, яку перевірив сервер.
 */
export function promoEligible(
  product: Pick<CatalogProduct, "slug" | "combo">,
  unitPrice: number,
): boolean {
  if (product.combo != null) return false;
  return promoOldPrice(product.slug, unitPrice) === undefined;
}
