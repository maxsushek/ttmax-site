// src/lib/crm/items.ts — склад заявки без бази: розбір, склад із форми, чек.
// Чисті функції: їх імпортують і картка в Telegram (cards.ts), і форма (api/leads), і CRM.
// Запис у базу й правка замовлення — lib/crm/lead-items.ts.
import type { LeadItem } from "@/lib/supabase/types";
import { getProductBySlug } from "@/data/catalog";
import type { OverridesMap } from "@/lib/catalog/overrides";
import { priceBySlug } from "./price";

export const ITEMS_MAX = 30;
export const ITEM_NAME_MAX = 160;
export const ITEM_QTY_MAX = 99;
export const ITEM_PRICE_MAX = 1_000_000;

/** Чек: сума позицій із ціною. null — жодної ціни (тоді суму менеджер вписує сам). */
export function itemsTotal(items: { qty: number; price: number | null }[]): number | null {
  const priced = items.filter((i) => i.price !== null);
  return priced.length ? priced.reduce((s, i) => s + (i.price ?? 0) * i.qty, 0) : null;
}

type CartItem = { slug: string; name: string; qty: number };

/** Склад кошика «в 1 клік» з attribution.cart_items (api/leads). */
export function cartItems(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((i): i is CartItem => {
    const o = i as Record<string, unknown>;
    return typeof o?.slug === "string" && typeof o?.name === "string" && typeof o?.qty === "number";
  });
}

/** leads.items з бази → позиції (сміття відкидаємо, а не падаємо). */
export function readItems(raw: unknown): LeadItem[] | null {
  if (!Array.isArray(raw)) return null;
  return raw.flatMap((i): LeadItem[] => {
    const o = i as Record<string, unknown>;
    if (typeof o?.id !== "string" || typeof o.name !== "string" || typeof o.qty !== "number")
      return [];
    return [
      {
        id: o.id,
        slug: typeof o.slug === "string" ? o.slug : null,
        name: o.name,
        qty: o.qty,
        price: typeof o.price === "number" ? o.price : null,
      },
    ];
  });
}

/**
 * Склад заявки, яку ще не правили: товар швидкого замовлення або кошик — з цінами каталогу.
 * id — d0, d1…: той самий і на екрані, і після першої правки (тоді склад записується в базу).
 */
export function derivedItems(
  source: string,
  attribution: Record<string, unknown> | null,
  ov: OverridesMap,
): LeadItem[] {
  const a = attribution ?? {};
  if (source === "order" || source === "blog-consult") return [];
  if (source === "cart-quick-order") {
    return cartItems(a.cart_items).map((it, n) => ({
      id: `d${n}`,
      slug: it.slug,
      name: it.name.slice(0, ITEM_NAME_MAX),
      qty: it.qty,
      price: priceBySlug(it.slug, ov),
    }));
  }
  const slug = typeof a.productSlug === "string" ? a.productSlug : null;
  const name = typeof a.product === "string" ? a.product.trim() : "";
  const p = slug ? getProductBySlug(slug) : undefined;
  if (!p && !name) return [];
  return [
    {
      id: "d0",
      slug: p ? p.slug : null,
      name: (name || p?.name.ua || "").slice(0, ITEM_NAME_MAX),
      qty: 1,
      price: p ? priceBySlug(p.slug, ov) : null,
    },
  ];
}
