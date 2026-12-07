/**
 * Варіанти товару, які продаються окремими пропозиціями: накладка — товщина × колір,
 * одяг і взуття — розмір, інвентар у кількох розфарбуваннях — колір.
 *
 * ⚠️ ОДНЕ ДЖЕРЕЛО для фіду Google Merchant (lib/feeds/google-merchant.ts) і розмітки картки
 * (ProductGroup → hasVariant у lib/seo/jsonld.ts). Google звіряє їх між собою: id пропозиції
 * у фіді = sku варіанта в розмітці, item_group_id = productGroupID, адреса варіанта однакова.
 * Коли перелік, id чи адреса рахувались би у двох місцях, вони рано чи пізно розійшлися б, і
 * Merchant Center показав би «невідповідність даних» на сторінці товару.
 */
import { gtinKey } from "@/data/catalog/gtin";
import { variantQuery } from "@/lib/catalog/variant-params";
import type { Locale } from "@/i18n/config";
import type { CatalogProduct, Color, Localized } from "@/types/catalog";

const MAX_ID = 50; // ліміт Google на id пропозиції

/** FNV-1a → base36: короткий стабільний хвіст для задовгих id. */
function hash36(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36).padStart(7, "0");
}

/**
 * id пропозиції — ≤ 50 символів ASCII (ліміт Google). Короткі лишаються читабельними
 * (`dignics-05__2.1__red`); довші — префікс + хеш. Id мусить бути СТАБІЛЬНИМ: зміна id =
 * для Google новий товар без історії, тож формулу не міняти без потреби.
 */
export function feedId(raw: string): string {
  if (/^[A-Za-z0-9._-]+$/.test(raw) && raw.length <= MAX_ID) return raw;
  const safe = raw.replace(/[^A-Za-z0-9._-]+/g, "-");
  return `${safe.slice(0, MAX_ID - 8)}-${hash36(raw).slice(0, 7)}`;
}

/**
 * item_group_id — окремий простір від id: інакше в клею основна картка мала б id, що
 * дорівнює id групи (Google просить їх не змішувати). Той самий рядок — productGroupID у розмітці.
 */
export const groupId = (slug: string) => feedId(`g-${slug}`);

/** Колір накладки — атрибут color і у фіді, і у варіанті розмітки (рядки мусять збігатися). */
export const RUBBER_COLOR_NAME: Record<Color, Record<Locale, string>> = {
  red: { ua: "червоний", ru: "красный" },
  black: { ua: "чорний", ru: "черный" },
};

/** Товщина губки як розмір варіанта: «2.1 мм»; нечислові значення («max») — як є. */
export const thicknessLabel = (th: string) => (/^\d/.test(th) ? `${th} мм` : th);

type Base = {
  /** Ключ штрихкоду (data/catalog/gtin.ts) і сирий рядок для id. */
  key: string;
  /** id пропозиції у фіді = sku варіанта в розмітці. */
  id: string;
  /** `?thickness=2.1&color=red` — додається до адреси картки (lib/catalog/variant-params.ts). */
  query: string;
};

export type SellableVariant =
  | (Base & { kind: "rubber"; thickness: string; color: Color; price: number; inStock: boolean })
  | (Base & { kind: "size"; size: string })
  | (Base & { kind: "colorway"; colorway: Localized; index: number });

/**
 * Варіанти-пропозиції товару; порожньо, якщо товар продається одним рядком.
 * Ціни й наявність — з того обʼєкта, що передали: для актуальних даних — після applyOverrides.
 *
 * Накладки — лише варіанти з ціною (рядок «ціна за запитом» — не пропозиція). Розмір має
 * пріоритет над розфарбуванням: одночасно їх немає в жодного товару, а панель покупки показує
 * один селектор — у тому самому порядку (див. GearView у [...segments]/page.tsx).
 */
export function sellableVariants(p: CatalogProduct): SellableVariant[] {
  const rubber = p.variants.filter((v) => typeof v.price === "number" && v.price > 0);
  if (rubber.length > 1) {
    return rubber.map((v) => {
      const key = gtinKey(p.slug, v.thickness, v.color);
      return {
        kind: "rubber",
        key,
        id: feedId(key),
        query: variantQuery({ thickness: v.thickness, color: v.color }),
        thickness: v.thickness,
        color: v.color,
        price: v.price as number,
        // Як і у фіді досі: наявність лише явна. У каталозі всі варіанти з ціною мають inStock.
        inStock: v.inStock === true,
      };
    });
  }
  const sizes = p.gear?.sizes ?? [];
  if (sizes.length > 1) {
    return sizes.map((size) => {
      const key = gtinKey(p.slug, size);
      return { kind: "size", key, id: feedId(key), query: variantQuery({ size }), size };
    });
  }
  const colorways = p.gear?.colorways ?? [];
  if (colorways.length > 1) {
    return colorways.map((colorway, index) => {
      const key = gtinKey(p.slug, colorway.ua);
      // У параметрі — українська назва: вона ж ключ id і штрихкоду, і вона не залежить від мови сторінки.
      return { kind: "colorway", key, id: feedId(key), query: variantQuery({ color: colorway.ua }), colorway, index };
    });
  }
  return [];
}
