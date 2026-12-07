/**
 * Варіанти товару для розмітки картки (ProductGroup → hasVariant у productJsonLd).
 *
 * Перелік, sku (= id у фіді Merchant), productGroupID і адреси — з lib/catalog/sellable-variants.ts,
 * тобто ті самі, що у фіді. Ціна й наявність — ті, що покаже панель покупки за адресою варіанта:
 * накладка — ціна й наявність саме цієї товщини й кольору; одяг, взуття, розфарбування — ціна й
 * наявність моделі (від розміру вони в нас не залежать).
 */
import { getMinPrice, isInStock } from "@/data/catalog";
import { gtinFor } from "@/data/catalog/gtin";
import { promoOldPrice } from "@/data/catalog/promos";
import { RUBBER_COLOR_NAME, groupId, sellableVariants, thicknessLabel } from "@/lib/catalog/sellable-variants";
import type { Locale } from "@/i18n/config";
import type { VariantLd } from "@/lib/seo/jsonld";
import type { CatalogProduct } from "@/types/catalog";

const WORD = {
  size: { ua: "розмір", ru: "размер" },
  color: { ua: "колір", ru: "цвет" },
} satisfies Record<string, Record<Locale, string>>;

const GENDER = { men: "male", women: "female", unisex: "unisex" } as const;

export function productVariantsLd(
  p: CatalogProduct,
  opts: {
    locale: Locale;
    /** Абсолютна адреса картки без параметрів (вона ж url групи й canonical). */
    url: string;
    /** Назва групи — до неї дописується варіант. */
    name: string;
    /** Ті самі фото, що в розмітці групи й у галереї (з водяним знаком). */
    images: string[];
  },
): { variants: VariantLd[]; productGroupId: string; variesBy: ("size" | "color")[] } | null {
  const { locale, url, name, images } = opts;
  const sellable = sellableVariants(p);
  if (sellable.length < 2) return null;

  const modelPrice = getMinPrice(p);
  const modelInStock = isInStock(p);
  const variants: VariantLd[] = [];
  for (const sv of sellable) {
    const common = { sku: sv.id, gtin: gtinFor(sv.key), url: url + sv.query };
    if (sv.kind === "rubber") {
      const th = thicknessLabel(sv.thickness);
      const color = RUBBER_COLOR_NAME[sv.color][locale];
      variants.push({
        ...common,
        name: `${name}, ${th}, ${color}`,
        image: images[0],
        color,
        size: th,
        price: sv.price,
        strikethroughPrice: promoOldPrice(p.slug, sv.price),
        inStock: sv.inStock,
      });
      continue;
    }
    // Ціна моделі: без неї пропозиції немає (як і у фіді, де такий товар не йде взагалі).
    if (!(typeof modelPrice === "number" && modelPrice > 0)) return null;
    if (sv.kind === "size") {
      variants.push({
        ...common,
        name: `${name}, ${WORD.size[locale]} ${sv.size}`,
        image: images[0],
        // Взуття — європейська сітка, як size_system=EU у фіді.
        size:
          p.gear?.gearType === "shoes"
            ? { "@type": "SizeSpecification", name: sv.size, sizeSystem: "https://schema.org/WearableSizeSystemEurope" }
            : sv.size,
        price: modelPrice,
        strikethroughPrice: promoOldPrice(p.slug, modelPrice),
        inStock: modelInStock,
      });
    } else {
      variants.push({
        ...common,
        name: `${name}, ${WORD.color[locale]} ${sv.colorway[locale]}`,
        // Кадри розфарбувань ідуть першими й у тому самому порядку (контракт GearPurchasePanel).
        image: images[sv.index] ?? images[0],
        color: sv.colorway[locale],
        price: modelPrice,
        strikethroughPrice: promoOldPrice(p.slug, modelPrice),
        inStock: modelInStock,
      });
    }
  }

  const distinct = (k: "size" | "color") =>
    new Set(variants.map((v) => (typeof v[k] === "object" ? JSON.stringify(v[k]) : v[k]))).size > 1;
  const variesBy = (["size", "color"] as const).filter(distinct);
  return { variants, productGroupId: groupId(p.slug), variesBy };
}

/** Для кого модель (одяг, взуття) → audience.suggestedGender; як gender у фіді. */
export const suggestedGenderOf = (p: CatalogProduct) => (p.gear?.gender ? GENDER[p.gear.gender] : undefined);
