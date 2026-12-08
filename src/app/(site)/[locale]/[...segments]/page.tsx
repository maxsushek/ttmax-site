// src/app/[locale]/[...segments]/page.tsx
// Catch-all каталога: /{category}, /{brand}, /{brand}/{category}, /{brand}/{category}/{product}.
// Не перехватывает главную (/{locale}) и имеет низший приоритет, поэтому ничего существующего не ломает.
// Поддержка двух видов товара: накладки (kind: "rubber") и основания (kind: "base").
import { cyrillicName } from "@/data/catalog/aliases";
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Container, Section } from "@/components/ui/Section";
import { isLocale, type Locale } from "@/i18n/config";
import {
  catalogSeries,
  getBrandBySlug,
  getCrossSell,
  getMinPrice,
  getProductBySlug,
  getProductPath,
  getProductsByCategory,
  getProductsBySeries,
  isInStock,
  PRICE_LIST_EFFECTIVE_DATE,
} from "@/data/catalog";
import { siteConfig } from "@/config/site";
import { DELIVERY_DAYS } from "@/config/delivery";
import { formatPrice } from "@/utils/format";
import { cn } from "@/utils/cn";
import type {
  CatalogProduct,
  CatalogBrand,
  CatalogCategory,
  CatalogSeries,
  Localized,
} from "@/types/catalog";
import type { ProductCategory } from "@/types";
import { ProductPurchasePanel } from "@/components/catalog/ProductPurchasePanel";
import { promoOldPrice } from "@/data/catalog/promos";
import { BasePurchasePanel } from "@/components/catalog/BasePurchasePanel";
import { GearPurchasePanel } from "@/components/catalog/GearPurchasePanel";
import { SizeHelp } from "@/components/catalog/SizeHelp";
import { SIZE_CHART_PATH, sizeHelpKind } from "@/data/sizeCharts";
import { CategoryFacts } from "@/components/catalog/CategoryFacts";
import { categoryFacts } from "@/lib/catalog/categoryFacts";
import {
  CatalogFilters,
  type CatalogCardVM,
  type FacetGroup,
} from "@/components/catalog/CatalogFilters";
import { breadcrumbJsonLd, productJsonLd, faqJsonLd, itemListJsonLd } from "@/lib/seo/jsonld";
import { productVariantsLd, suggestedGenderOf } from "@/lib/seo/variant-ld";
import {
  getProductReviews,
  getRatingsMap,
  reviewSlugFor,
  summarize as summarizeReviews,
  type RatingsMap,
} from "@/lib/reviews/data";
import { RatingBadge, ReviewsSection } from "@/components/reviews/ReviewsSection";
import { isReviewsConfigured } from "@/lib/reviews/secret";
import { getOverrides, applyOverrides, type OverridesMap } from "@/lib/catalog/overrides";
import { isRacket, resolveCombo } from "@/lib/catalog/racket";
import { RacketBenefits } from "@/components/catalog/RacketBenefits";
import { ProductVideos } from "@/components/catalog/ProductVideos";
import { ProSetupsBlock, ProSetupsHub, hubScopeFor } from "@/components/catalog/ProSetupsBlock";
import { getProductVideos, type ProductVideo } from "@/data/catalog/videos";
import { RacketComboPanel } from "@/components/catalog/RacketComboPanel";
import { getMediaMap, pickPrimary, pickAll, type EntityMediaMap } from "@/lib/media/get";
import { getSettings } from "@/lib/settings/get";
import { resolveContact } from "@/lib/contact/get";
import { filterVisible, isHidden, isWithdrawn } from "@/lib/catalog/hidden";
import { ON_ORDER_LABEL, displayPrice, isOnOrder, onOrderLot, onOrderSource } from "@/lib/catalog/on-order";
import { ProductGallery, type GalleryImage } from "@/components/catalog/ProductGallery";
import { GallerySyncProvider } from "@/components/catalog/GallerySync";
import { ExpertSections } from "@/components/catalog/ExpertSections";
import { CategorySeo } from "@/components/catalog/CategorySeo";
import { RichContent } from "@/components/catalog/RichContent";
import {
  getBrandContent,
  getRichContent,
  type RichContent as RichContentData,
} from "@/data/catalog/categoryContent";
import { getExpert } from "@/data/catalog/expert";
import { expertFor, variantOf } from "@/data/catalog/variants";
import { gtinFor, gtinKey } from "@/data/catalog/gtin";
import { CardRating } from "@/components/reviews/CardRating";
import { cldUrl } from "@/lib/cloudinary/url";
import {
  BLADE_CLASS_LABEL,
  BLADE_SURFACE_LABEL,
  baseSpecRows,
  cardBrandRows,
  gearSpecRows,
  gearTypeLabel,
  genderLabel,
  rubberSpecRows,
  productPropertyRows,
} from "@/lib/catalog/spec-rows";
import {
  catalogBreadcrumbs,
  catalogStaticParams,
  catalogUi,
  isFiberGroup,
  labelFor,
  pickLocalized,
  productsInGroup,
  resolveSegments,
  routeDescription,
  routeH1,
  seriesIndexable,
  routeTitle,
  surfaceGroups,
  type CatalogRoute,
  type SurfaceGroup,
} from "@/lib/catalog/routing";
import { buildCatalogMetadata } from "@/lib/seo/catalog-metadata";
import {
  productMetaDescription,
  productOgDescription,
  productLdDescription,
} from "@/lib/seo/product-copy";
import { getContent, type ContentBlock, type ContentEntityType } from "@/lib/content/get";
import {
  buildTokenContext,
  expandContentBlock,
  expandLocalizedTree,
  expandTokens,
  pluralModels,
  type TokenContext,
} from "@/lib/content/tokens";
import { ContentIntro, ContentSections } from "@/components/content/ContentSections";

export const dynamicParams = true;

/**
 * ISR: фото з адмінки з'являються без передеплою (кеш медіа інвалідується тегом + revalidate).
 *
 * ⚠️ ПЕРЕГЕНЕРАЦІЯ САМА ПО СОБІ ISR-ЗАПИСУ НЕ КОШТУЄ — коштує лише ЗМІНЕНИЙ вивід.
 *
 * Документація Vercel: "When revalidation runs and the content hasn't changed from the
 * previous version, no ISR write units are incurred." Раніше тут стояло, що кожне
 * відкриття застарілої сторінки — це запис, і вікно 600 → 3600 скоротить записи вшестеро.
 * Механізм інший: записи йшли тому, що вивід НЕСТАБІЛЬНИЙ — ті самі дані, але рядки
 * RSC-потоку щоразу інакше пронумеровані й розставлені (гонка async-компонентів, насамперед
 * метаданих; див. htmlLimitedBots у next.config.ts). Поки вивід нестабільний, частота
 * перегенерацій на практиці = частота записів; стабільний вивід — і повторна перегенерація
 * без зміни даних безкоштовна. Повністю стабільним його зробити не вдалось.
 *
 * ⚠️ ТОМУ ТАЙМЕРА НЕМАЄ: revalidate = false. Сторінка перезбирається лише тоді, коли дані
 * справді змінились — тегом з адмінки — або після деплою.
 *
 * Чому відмовились від 3600 (замір на проді 15.10.2026, без жодного деплою й аудиту): ISR
 * Writes 219K при ліміті Hobby 200K, фон ~8K на добу. Боти заходять на КОЖНУ сторінку
 * кілька разів на добу (у 38 випадкових сторінок age був 2–4 год), тож кожна перезбиралась
 * ~6–10 разів на день, і ~18% перезбирань (7 з 38) давали інші байти — лише переставлені
 * рядки RSC-потоку, контент той самий. Раніше тут стояло «картку товару краулер відкриває
 * раз на ~2 дні, для неї 600/3600/86400 однакові» — на жовтень 2026 це вже неправда.
 * Плюс кожна перезбірка — Active CPU (3 год 06 хв із 4 на той момент).
 *
 * ⚠️ ЦЕ ЧИСЛО САМЕ ПО СОБІ НЕ ВИЗНАЧАЄ ВІКНО. Next бере для маршруту МІНІМУМ між ним і
 * revalidate усіх unstable_cache, які рендер викликає (next/dist/server/web/spec-extension/
 * unstable-cache.js). Тому false стоїть одночасно тут, на головній і в усіх чотирьох кешах —
 * media/get.ts, content/get.ts, settings/get.ts, catalog/overrides.ts. Додаєте новий
 * unstable_cache з числовим revalidate — і таймер повертається на всі сторінки, що його кличуть.
 *
 * ⚠️ Без таймера збій бази не можна кешувати: раніше завантажувачі віддавали порожню карту,
 * і вона лікувалась сама за годину; тепер лягла б назавжди. Тому збій — виняток
 * (lib/supabase/load-failure.ts): Vercel лишає попередню версію сторінки.
 *
 * Що тепер оновлює сторінки:
 *  • теги з адмінки — revalidateTag(MEDIA_TAG) в api/admin/media і revalidate-media,
 *    CONTENT_TAG в api/admin/content, PRODUCT_OVERRIDES_TAG в api/admin/overrides,
 *    SETTINGS_TAG в api/admin/settings. Тег із кешу, який читають усі сторінки (фото,
 *    налаштування), = перезбирання всього сайту, тож масові правки краще робити разом;
 *  • деплой — ISR-кеш на Vercel окремий для кожного деплою, перша перезбірка кожної сторінки
 *    після нього — запис. Менше деплоїв = менше записів.
 * Правка в базі ПОВЗ адмінку (SQL) сама більше НЕ підтягнеться — ні за годину, ні взагалі:
 * кнопка «Скинути кеш фото» в адмінці або бамп версії ключа кешу + деплой.
 *
 * Залежне від часу у виводі замерзає до наступної перезбірки: priceValidUntil (рік + 1)
 * і токен {{year}} у текстах (content/tokens.ts). Обидва міняються раз на рік, і будь-який
 * деплой чи збереження в адмінці їх оновлює.
 */
export const revalidate = false;

export function generateStaticParams() {
  return catalogStaticParams();
}

/** Сутність + slug для прив'язки контентного блоку до маршруту каталогу. */
function contentKeyForRoute(
  route: CatalogRoute,
): { entityType: ContentEntityType; slug: string } | null {
  switch (route.kind) {
    case "product":
      return { entityType: "product", slug: route.product.slug };
    case "category":
      return { entityType: "category", slug: route.category.slug };
    case "brand":
      return { entityType: "brand", slug: route.brand.slug };
    case "brandCategory":
      return { entityType: "brandCategory", slug: `${route.brand.slug}/${route.category.slug}` };
    case "series":
      return { entityType: "series", slug: route.series.slug };
    default:
      return null;
  }
}

/**
 * Багатий контент із коду для маршруту: категорія і хаб — categoryContent/hubContent, бренд-хаб —
 * BRAND_CONTENT. Один обчислювач і для видимого блоку (ListingView), і для FAQPage — щоб
 * розмітка не розійшлась із тим, що бачить людина.
 */
function richContentFor(route: CatalogRoute): RichContentData | undefined {
  switch (route.kind) {
    case "category":
      return getRichContent(route.category.slug);
    case "surfaceGroup":
      return getRichContent(route.group.slug);
    case "brand":
      return getBrandContent(route.brand.slug);
    default:
      return undefined;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; segments: string[] }>;
}): Promise<Metadata> {
  const { locale: l, segments } = await params;
  if (!isLocale(l)) return {};
  const route = resolveSegments(segments);
  if (!route) return { robots: { index: false, follow: false } };
  const ck = contentKeyForRoute(route);
  const content = ck ? await getContent(ck.entityType, ck.slug, l) : null;

  // Токени: живі ціна/кількість/рік підставляються на рендері (з оверрайдами), без ручної правки.
  const overrides = await getOverrides();
  const media = await getMediaMap();
  // Для лічильника «N моделей» рахуємо ВИДИМІ товари — приховані (без фото) не показуємо,
  // тож і в опис не пишемо (інакше було б «160 моделей», а на сторінці 44).
  const allCurrent = route.kind === "product" ? [route.product] : route.products;
  const currentProducts = allCurrent.filter((p) => !isHidden(p, media));
  const tctx = buildTokenContext({ locale: l, overrides, currentProducts });

  const title = expandTokens(content?.metaTitle || routeTitle(route, l), tctx) ?? "";
  // Картка товару: опис будуємо з ЕКСПЕРТНОГО вердикту, а не з шаблону routeDescription
  // (інакше 620 із 622 карток отримують один рядок «Купити … Характеристики, ціна, відгуки»).
  // CMS-опис, якщо він заданий вручну, лишається пріоритетним.
  // Екіпірування: власний meta-опис (gearCopy.ts) точніший за зібраний із вердикту — у ньому
  // розміри, обʼєм, упаковка. Для накладок і основ лишається опис із вердикту.
  const expertDesc =
    route.kind === "product" && !(route.product.kind === "gear" && route.product.description)
      ? productMetaDescription(route.product, l)
      : null;
  let description =
    expandTokens(content?.metaDescription || expertDesc || routeDescription(route, l), tctx) ?? "";
  // og/twitter не ріжуться на 155 → віддаємо повний вердикт (лише коли опис не з CMS).
  const ogDescription =
    !content?.metaDescription && route.kind === "product"
      ? expandTokens(productOgDescription(route.product, l) ?? "", tctx) || undefined
      : undefined;

  // Авто-числа в СГЕНЕРОВАНИХ (неавторських) описах категорій/серій — щоб нові сторінки
  // мали актуальну ціну/кількість без ручного редагування.
  if (!content?.metaDescription && (route.kind === "category" || route.kind === "series")) {
    const bits: string[] = [];
    if (tctx.current.count > 0)
      bits.push(`${tctx.current.count} ${pluralModels(tctx.current.count, l)}`);
    if (tctx.current.minPrice != null)
      bits.push(`${l === "ua" ? "від" : "от"} ${formatPrice(tctx.current.minPrice)}`);
    if (bits.length) description = `${description} ${bits.join(" · ")}`.trim();
  }

  // og:image — реальне фото товару (для листингів беремо перший товар із фото). 1200×630.
  //
  // ⚠️ crop:"pad", а НЕ "fill". Усі фото товарів квадратні (1:1), а картка соцмережі —
  // 1.91:1, тож "fill" вирізав із кадру 48% по висоті: у Telegram коробка накладки та
  // ручка основи виглядали обрізаними знизу. "pad" вписує фото цілком і доповнює полями.
  // bg:"auto" бере колір із самої картинки (фон фото — #F5F5F5), тому межа полів не видно.
  const ogSource = (currentProducts ?? []).find((p) => pickPrimary(media, "product", p.slug));
  const ogPrimary = ogSource ? pickPrimary(media, "product", ogSource.slug) : null;
  const ogImage = ogPrimary
    ? cldUrl(ogPrimary.publicId, { w: 1200, h: 630, crop: "pad", bg: "auto", wm: true }) ||
      undefined
    : undefined;

  // Прихований (без фото) товар — noindex, щоб тонка картка не потрапила в індекс.
  const hiddenProduct = route.kind === "product" && isHidden(route.product, media);
  // Варіант моделі (інший колір / обʼєм) — опис основної картки, тож canonical веде на неї.
  // index лишаємо true: noindex разом із canonical на іншу сторінку — суперечливий сигнал.
  const variant = route.kind === "product" ? variantOf(route.product.slug) : undefined;
  const variantMain = variant ? getProductBySlug(variant.main) : undefined;

  return buildCatalogMetadata({
    locale: l,
    pathname: "/" + segments.join("/"),
    title,
    description,
    // ⚠️ currentProducts тут уже відфільтровано по isHidden (див. вище). Умова
    // «є що показати» мусить збігатися з такою самою в sitemap.ts, інакше GSC
    // отримає суперечливий сигнал: URL подано в карті, а сторінка каже noindex.
    index:
      (route.index || Boolean(variantMain)) &&
      !content?.noindex &&
      !hiddenProduct &&
      currentProducts.length > 0,
    image: ogImage,
    ogDescription,
    canonicalPathname: variantMain
      ? `/${variantMain.brandSlug}/${variantMain.categorySlug}/${variantMain.slug}`
      : undefined,
  });
}

/**
 * Категорія каталогу → категорія кошика (для підпису позиції в кошику).
 * ⚠️ Обернена мапа — LEGACY_SECTION у lib/cart/line.ts: за нею кошики, збережені до
 * 24.11.2026 (без поля href), знаходять картку товару. Міняєш тут — перевір і там.
 */
const CART_CATEGORY: Record<string, ProductCategory> = {
  rakety: "base",
  nakladki: "rubber",
  osnovaniya: "base",
  myachi: "ball",
  odyag: "apparel",
  obuv: "shoes",
  aksessuary: "accessory",
  chehly: "bag",
  setki: "net",
};


export default async function CatalogPage({
  params,
}: {
  params: Promise<{ locale: string; segments: string[] }>;
}) {
  const { locale: l, segments } = await params;
  if (!isLocale(l)) notFound();
  const locale: Locale = l;

  const route = resolveSegments(segments);
  if (!route) notFound();

  // ⛔ Товар знято з продажу (WITHDRAWN_SLUGS) — картка віддає 404.
  // СВІДОМО жорсткіше, ніж приховування «без фото»: там товар існує й продається, просто
  // не сфотографований, тому пряме посилання лишається робочим. Тут товару в асортименті
  // НЕМАЄ — якби картка відкривалась, на ній працювала б кнопка «В кошик» і магазин
  // отримував би замовлення на те, чого не продає. Оборотно: прибрати slug зі списку.
  if (route.kind === "product" && isWithdrawn(route.product)) notFound();

  const media = await getMediaMap();
  const overrides = await getOverrides();
  // Вартість доставки для shippingDetails у Product JSON-LD. Джерело те саме, що й для
  // тексту на /delivery і для кошика (site_settings → resolveContact), тому розмітка не
  // може розійтися з тим, що бачить покупець. Виклик кешований і тегований site-settings,
  // тож зміна суми в адмінці перебудує й ці сторінки.
  const deliveryContact = resolveContact(await getSettings());
  // Ціна — з налаштувань (як у кошику), строк у дорозі — з config/delivery.ts (як на /delivery).
  const shippingOptions = [
    { fee: deliveryContact.shippingFee, transit: DELIVERY_DAYS.np },
    { fee: deliveryContact.ukrposhtaFee, transit: DELIVERY_DAYS.ukrposhta },
  ];
  // Накладаємо ціну/наявність із Supabase поверх коду один раз — далі всі читання
  // (JSON-LD, картки, фільтр цін, панелі товару, ціна в кошик) беруть уже перекриті значення.
  const eroute = withOverrides(route, overrides);

  // Контентний шар (опис/FAQ/порівняння) — по сутності маршруту й поточній мові.
  const ck = contentKeyForRoute(route);
  const rawContent = ck ? await getContent(ck.entityType, ck.slug, locale) : null;

  // Токени контенту: живі значення (ціна з оверрайдами, кількість, рік) у всіх текстах блоку.
  //
  // ⚠️ ФІЛЬТР isHidden ОБОВʼЯЗКОВИЙ і мусить збігатися з таким самим у generateMetadata
  // (див. вище). Коли його тут не було, ті самі токени рахувались ДВІЧІ по-різному:
  // у meta description — по видимих товарах (47), а у видимому тексті сторінки — по всіх,
  // разом із прихованими без фото (160). Покупець читав «160 моделей від 208 грн», бачив
  // 47 карток і жодної ціни. Одне число, порахуване двома способами, — той самий клас
  // помилки, що й ціна доставки у словнику.
  const allCurrentForTokens = eroute.kind === "product" ? [eroute.product] : eroute.products;
  const currentProducts = allCurrentForTokens.filter((p) => !isHidden(p, media));
  const tctx = buildTokenContext({ locale, overrides, currentProducts });
  const content = expandContentBlock(rawContent, tctx);

  const crumbs = catalogBreadcrumbs(route, locale);
  const breadcrumbLd = breadcrumbJsonLd(crumbs, locale);
  // Відгуки моделі для розмітки — той самий кешований масив, що малює блок «Відгуки».
  // Збірні ракетки блоку відгуків не мають, тож і в розмітку їм нічого не йде.
  const ldReviews =
    eroute.kind === "product" && !isRacket(eroute.product)
      ? (await getProductReviews(eroute.product.slug)).map((r) => ({
          name: r.name,
          date: r.date,
          rating: r.rating,
          body: r.body,
          lang: r.lang,
        }))
      : undefined;
  const productLd =
    eroute.kind === "product"
      ? (() => {
          const vPrices = eroute.product.variants
            .map((v) => v.price)
            .filter((n): n is number => typeof n === "number" && n > 0);
          const lowPrice = vPrices.length ? Math.min(...vPrices) : undefined;
          const highPrice = vPrices.length ? Math.max(...vPrices) : undefined;
          // Збірна ракетка: ціни в коді немає, її рахує RacketComboPanel із компонентів
          // (сума мінус акційна знижка). Без цього гілка нижче отримувала price undefined і
          // розмітки Offer у 95 ракеток не було взагалі — а Google Merchant Center звіряє
          // ціну фіду саме з нею. Беремо ту саму пару цін, що бачить покупець.
          const combo = isRacket(eroute.product) ? resolveCombo(eroute.product, overrides) : null;
          // ⚠️ wm:true і тут, і в галереї — параметри однакові, тож URL виходить ТОЙ САМИЙ.
          // Google має бачити рівно ту саму картинку, що й покупець; розбіжність між
          // видимим фото і фото в розмітці читалась би як підміна контенту для робота.
          // Своїх фото у збірок немає — сторінка показує фото компонентів.
          const productImages = (
            combo
              ? combo.parts.flatMap((p) => pickAll(media, "product", p.slug).slice(0, 1))
              : pickAll(media, "product", eroute.product.slug)
          )
            .map((m) => cldUrl(m.publicId, { w: 900, h: 900, wm: true }))
            .filter(Boolean);
          const productSku = eroute.product.variants.find((v) => v.sku)?.sku ?? eroute.product.slug;
          // Дата зміни ціни: для збірки — найсвіжіша з дат її компонентів.
          const overrideDate = (p: CatalogProduct) =>
            overrides[p.slug]?.updatedAt ??
            p.variants.map((v) => overrides[`${p.slug}__${v.thickness}__${v.color}`]?.updatedAt).find(Boolean);
          const comboDate = combo
            ? combo.parts
                .map(overrideDate)
                .filter((d): d is string => Boolean(d))
                .sort()
                .pop()
            : undefined;
          // Звʼязки з іншими товарами — рівно ті, на які картка видимо посилається (isSimilarTo /
          // isRelatedTo у productJsonLd). Списки — тими самими виразами, що у в'юшках нижче.
          const ldRef = (p: CatalogProduct) => ({
            name: pickLocalized(p.name, locale),
            url: `${siteConfig.url}/${locale}/${p.brandSlug}/${p.categorySlug}/${p.slug}`,
          });
          const uniqRefs = (list: CatalogProduct[]) =>
            list
              .filter((p, i, all) => p.slug !== eroute.product.slug && all.findIndex((o) => o.slug === p.slug) === i)
              .map(ldRef);
          if (combo) {
            return productJsonLd({
              // «Інші готові ракетки» (RacketComboView) і «Що всередині» — основа й накладки.
              similarTo: uniqRefs(getProductsByCategory("rakety").filter((p) => p.slug !== eroute.product.slug).slice(0, 3)),
              relatedTo: uniqRefs(combo.parts),
              name: pickLocalized(eroute.product.name, locale),
              description: expandTokens(routeDescription(eroute, locale), tctx) ?? "",
              url: `${siteConfig.url}/${locale}/${eroute.product.brandSlug}/${eroute.product.categorySlug}/${eroute.product.slug}`,
              brand: getBrandBySlug(eroute.product.brandSlug)?.name ?? eroute.product.brandSlug,
              images: productImages,
              sku: productSku,
              price: combo.promoPrice,
              strikethroughPrice: combo.oldPrice,
              currency: "UAH",
              inStock: isInStock(eroute.product),
              priceValidUntil: `${new Date().getFullYear() + 1}-12-31`,
              priceValidFrom: comboDate ?? PRICE_LIST_EFFECTIVE_DATE,
              shipping: shippingOptions,
              freeShippingThreshold: deliveryContact.freeShippingThreshold,
            });
          }
          const productUrl = `${siteConfig.url}/${locale}/${eroute.product.brandSlug}/${eroute.product.categorySlug}/${eroute.product.slug}`;
          // Варіанти (товщина × колір, розмір, розфарбування) → ProductGroup; ті самі id й адреси,
          // що у фіді Merchant (lib/catalog/sellable-variants.ts). «Під замовлення» — без варіантів.
          const variantLd = isOnOrder(eroute.product)
            ? null
            : productVariantsLd(eroute.product, {
                locale,
                url: productUrl,
                name: pickLocalized(eroute.product.name, locale),
                images: productImages,
              });
          // «Схожі товари» (4 з крос-селу, як у в'юшках) + моделі з таблиці порівняння експертного блоку.
          const comparisonProducts = (expertFor(eroute.product.slug)?.comparison ?? [])
            .map((row) => getProductBySlug(row.slug))
            .filter((p): p is CatalogProduct => Boolean(p));
          // До 8: у взуття таблиця порівняння — уся лінійка (16 моделей), і довгий перелік у
          // розмітці вже не каже, що саме найближча заміна. Спершу «Схожі товари», потім таблиця.
          const similarTo = uniqRefs([
            ...filterVisible(getCrossSell(eroute.product), media).slice(0, 4),
            ...filterVisible(comparisonProducts, media),
          ]).slice(0, 8);
          return productJsonLd({
            similarTo,
            variants: variantLd?.variants,
            productGroupId: variantLd?.productGroupId,
            variesBy: variantLd?.variesBy,
            suggestedGender: suggestedGenderOf(eroute.product),
            name: pickLocalized(eroute.product.name, locale),
            alternateName: cyrillicName(eroute.product, locale) ?? undefined,
            properties: productPropertyRows(eroute.product, locale),
            // Найдовший з трьох описів: вердикт + офіційні характеристики Butterfly.
            // schema.org не має ліміту на description, тож ріжемо тут лише через фолбек.
            description:
              expandTokens(
                productLdDescription(eroute.product, locale) ?? routeDescription(eroute, locale),
                tctx,
              ) ?? "",
            url: productUrl,
            brand: getBrandBySlug(eroute.product.brandSlug)?.name ?? eroute.product.brandSlug,
            images: productImages,
            sku: productSku,
            // Ключ без варіанта: для накладок (коди по товщині × кольору) тут завжди undefined.
            gtin: gtinFor(gtinKey(eroute.product.slug)),
            price: getMinPrice(eroute.product),
            strikethroughPrice: promoOldPrice(eroute.product.slug, getMinPrice(eroute.product)),
            currency: "UAH",
            inStock: isInStock(eroute.product),
            onOrder: isOnOrder(eroute.product),
            lowPrice,
            highPrice,
            offerCount: eroute.product.variants.length,
            priceValidUntil: `${new Date().getFullYear() + 1}-12-31`,
            // ⚠️ Дата НЕ вигадується. Якщо ціну перекрито з адмінки — беремо точну
            // дату зміни рядка в product_overrides; інакше дату прайсу з коду.
            // Перевіряємо і варіант-рівень, і товар-рівень — той самий порядок
            // пріоритету, що й у applyOverrides, інакше дата розійдеться з ціною.
            priceValidFrom:
              overrides[eroute.product.slug]?.updatedAt ??
              eroute.product.variants
                .map(
                  (v) => overrides[`${eroute.product.slug}__${v.thickness}__${v.color}`]?.updatedAt,
                )
                .find(Boolean) ??
              PRICE_LIST_EFFECTIVE_DATE,
            shipping: shippingOptions,
            freeShippingThreshold: deliveryContact.freeShippingThreshold,
            reviews: ldReviews,
          });
        })()
      : null;

  // FAQ JSON-LD: Google прибрав FAQ rich results (07.05.2026), але FAQPage лишається валідною
  // schema й допомагає AI/Copilot розбирати Q&A. Тримаємо за прапором; розмітка = видимий FAQ.
  const EMIT_FAQ_JSONLD = true;
  // FAQ картки: експертний блок, а якщо його немає — власний FAQ екіпірування (gearCopy.ts).
  const expertFaq =
    eroute.kind === "product"
      ? (expertFor(eroute.product.slug)?.faq ?? eroute.product.faq)
      : undefined;
  const categoryFaq = eroute.kind === "category" ? eroute.category.faq : undefined;
  const groupFaq = eroute.kind === "surfaceGroup" ? eroute.group.faq : undefined;
  const richFaq = richContentFor(eroute)?.faq;
  const fallbackFaq = richFaq ?? expertFaq ?? categoryFaq ?? groupFaq;
  // Токени («від {{price_from}} до {{price_to}}») розкриваються тут так само, як у видимому FAQ
  // (ListingView → expandLocalizedTree), тож відповідь у розмітці = відповідь на сторінці.
  const faqItems =
    content?.faq && content.faq.length > 0
      ? content.faq
      : fallbackFaq && fallbackFaq.length > 0
        ? fallbackFaq.map((f) => ({
            q: expandTokens(pickLocalized(f.q, locale), tctx) ?? "",
            a: expandTokens(pickLocalized(f.a, locale), tctx) ?? "",
          }))
        : null;
  const faqLd = EMIT_FAQ_JSONLD && faqItems ? faqJsonLd(faqItems) : null;

  /**
   * ItemList для сторінок-списків. Бере ТОЙ САМИЙ відфільтрований набір, що й видима
   * сітка (filterVisible), інакше в розмітці зʼявились би сховані товари без фото.
   */
  // Канонічний адрес поточного списку — останній елемент хлібних крихт (той самий
  // обчислювач, що малює навігацію, тож розійтися вони не можуть).
  const listPath = crumbs[crumbs.length - 1]?.path ?? "/";
  const listUrl = `${siteConfig.url}/${locale}${listPath === "/" ? "" : listPath}`;
  const itemListLd =
    "products" in eroute
      ? itemListJsonLd({
          url: listUrl,
          name: routeTitle(eroute, locale),
          items: filterVisible(eroute.products, media).map((p) => {
            const im = pickPrimary(media, "product", p.slug);
            return {
              url: `${siteConfig.url}/${locale}/${p.brandSlug}/${p.categorySlug}/${p.slug}`,
              name: p.name[locale],
              // Збірна ракетка: ціни в коді немає — та сама сума компонентів зі знижкою, що в
              // сітці. Без цього 95 ракеток ішли в ItemList без Offer (02.12.2026).
              price: p.combo ? resolveCombo(p, overrides).promoPrice : getMinPrice(p),
              inStock: isInStock(p),
              // Ціна «від» і BackOrder замість OutOfStock — як у розмітці картки.
              onOrder: isOnOrder(p),
              image: im ? cldUrl(im.publicId, { w: 900, h: 900, wm: true }) : undefined,
              brand: getBrandBySlug(p.brandSlug)?.name ?? p.brandSlug,
            };
          }),
        })
      : null;

  return (
    <Section as="div" className="pt-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />
      {productLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(productLd) }}
        />
      )}
      {faqLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }}
        />
      )}
      {itemListLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListLd) }}
        />
      )}
      <Container>
        <nav
          aria-label="breadcrumb"
          className="mb-6 flex flex-wrap items-center gap-x-1.5 gap-y-1 font-body text-xs text-ink-muted"
        >
          {crumbs.map((c, i) => (
            <span key={c.path} className="inline-flex items-center gap-1.5">
              {i > 0 && (
                <span aria-hidden className="text-ink-ghost">
                  /
                </span>
              )}
              {i < crumbs.length - 1 ? (
                <Link
                  href={`/${locale}${c.path === "/" ? "" : c.path}`}
                  className="transition-colors hover:text-accent"
                >
                  {c.name}
                </Link>
              ) : (
                <span className="text-ink">{c.name}</span>
              )}
            </span>
          ))}
        </nav>

        {eroute.kind === "product" ? (
          <ProductView route={eroute} locale={locale} media={media} content={content} />
        ) : (
          <ListingView
            route={eroute}
            locale={locale}
            media={media}
            content={content}
            ratings={await getRatingsMap()}
            overrides={overrides}
            freeShippingFrom={deliveryContact.freeShippingThreshold}
            tctx={tctx}
          />
        )}
      </Container>
    </Section>
  );
}

/* ---------------- Витрина-листинг (категория / бренд / бренд×категория) ---------------- */

/** Повертає копію route з накладеними ціною/наявністю на товар(и). */
function withOverrides(route: CatalogRoute, ov: OverridesMap): CatalogRoute {
  if (route.kind === "product") {
    return { ...route, product: applyOverrides(route.product, ov) };
  }
  if ("products" in route) {
    return { ...route, products: route.products.map((p) => applyOverrides(p, ov)) };
  }
  return route;
}

function ListingView({
  route,
  locale,
  media,
  content,
  ratings,
  overrides,
  freeShippingFrom,
  tctx,
}: {
  route: Exclude<CatalogRoute, { kind: "product" }>;
  locale: Locale;
  media: EntityMediaMap;
  content: ContentBlock | null;
  ratings: RatingsMap;
  overrides: OverridesMap;
  freeShippingFrom: number;
  /** Живі ціни/кількість для токенів у текстах із коду (вступ, багатий контент). */
  tctx: TokenContext;
}) {
  // ⏸️ Ховаємо товари без фото у визначених категоріях (одяг) — оборотно, див. lib/catalog/hidden.
  const visibleProducts = filterVisible(route.products, media);
  // Пріоритетні товари (priority:1) і в наявності — вище; далі за ціною.
  const ordered = [...visibleProducts].sort((a, b) => {
    const pa = a.priority ?? 3;
    const pb = b.priority ?? 3;
    if (pa !== pb) return pa - pb;
    const sa = isInStock(a) ? 0 : 1;
    const sb = isInStock(b) ? 0 : 1;
    if (sa !== sb) return sa - sb;
    return (
      (getMinPrice(a) ?? Number.MAX_SAFE_INTEGER) - (getMinPrice(b) ?? Number.MAX_SAFE_INTEGER)
    );
  });

  const routeIntro =
    route.kind === "category"
      ? route.category.intro
      : route.kind === "brand"
        ? route.brand.intro
        : route.kind === "surfaceGroup"
          ? route.group.intro
          : undefined;
  // CMS-вступ уже розкритий (expandContentBlock); вступ із коду розкриваємо тут — у ньому
  // «від {{price_from}} до {{price_to}}» (02.12.2026).
  const introText =
    content?.intro ?? (routeIntro ? expandTokens(pickLocalized(routeIntro, locale), tctx) : undefined);

  return (
    <>
      <header className="mb-9 max-w-3xl">
        <h1 className="text-balance font-display text-3xl font-black uppercase tracking-tight sm:text-[42px] sm:leading-[1.05]">
          {routeH1(route, locale)}
        </h1>
        <ContentIntro text={introText} />
      </header>

      {/* «Головне»: відповідь першою — скільки, за скільки, що беруть профі, розмір, доставка.
          Генерується з тих самих даних, що й сітка нижче (lib/catalog/categoryFacts.ts). */}
      {(route.kind === "category" || route.kind === "surfaceGroup") && (
        <CategoryFacts
          locale={locale}
          facts={categoryFacts({
            slug: route.kind === "category" ? route.category.slug : route.group.slug,
            kind: route.kind,
            products: visibleProducts,
            locale,
            // Готова ракетка: ціна — сума компонентів (з адмінки) зі знижкою збірки, як у сітці.
            priceOf: (p) => (p.combo ? resolveCombo(p, overrides).promoPrice : getMinPrice(p)),
            freeShippingFrom,
          })}
        />
      )}

      {(route.kind === "category" || route.kind === "surfaceGroup") && (
        <SubcategoryChips
          categorySlug={route.category.slug}
          current={route.kind === "surfaceGroup" ? route.group.slug : null}
          locale={locale}
          media={media}
        />
      )}


      {route.kind === "brand" ? (
        // Бренд-хаб — сайтвайдний анкор «Колекції» з ~700 URL, тобто один із найсильніших
        // вузлів сайту. Раніше ВСІ його 10 лінків вели на /{brand}/{category} — а це шар
        // noindex (1:1 дублі money-категорій, викинуті з sitemap), тож /nakladki і
        // /osnovaniya з нього не отримували НІЧОГО. Тепер сітка веде на канонічні категорії,
        // плюс блоки серій і груп основ — вага йде туди, де вона заробляє.
        <BrandHubLinks brand={route.brand} categories={route.categories} locale={locale} />
      ) : ordered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border-strong bg-white/[0.015] p-10 text-center">
          <p className="font-body text-sm text-ink-muted">{catalogUi.emptySoon[locale]}</p>
        </div>
      ) : (route.kind === "category" || route.kind === "brandCategory") &&
        route.category.slug === "rakety" ? (
        <RacketGrid products={route.products} locale={locale} media={media} />
      ) : (
        // ⚠️ ФОЛБЕК МУСИТЬ БУТИ СПРАВЖНЬОЮ СІТКОЮ. Не міняти на скелет — перевірено двічі.
        //
        // CatalogFilters клієнтський і читає useSearchParams. На СТАТИЧНОМУ пререндері цей
        // хук зупиняє рендер назовсім, тому в готовий .html лягає ЛИШЕ фолбек — самого
        // CatalogFilters у файлі немає взагалі (grep 'catalog-sort' по .next/server/app → 0
        // з 1176 файлів). Зі скелетом у фолбеку статика віддавала краулеру нуль карток і
        // нуль посилань на товари.
        //
        // Історична пастка: на ДИНАМІЧНОМУ рендері (як було до переїзду в групи маршрутів)
        // поведінка протилежна — React стрімив і фолбек, і вміст, обидва лишались у HTML,
        // сітка приїжджала двічі й роздувала сторінку (/osnovaniya 720 КБ). Саме тому тут
        // колись стояв скелет. Зі статикою дублювання зникло само, а скелет став шкідливим.
        //
        // ⚠️ Що цей фолбек НЕ вміє: query-параметри (?surfaceType=…) у ключ статичного кеша
        // не входять, тож усі фільтровані URL віддають ОДИН і той самий нефільтрований HTML,
        // а звужується список уже після гідратації. На ці URL веде 4 пункти меню (решту перевели на хаби)
        // (src/config/navigation.ts). Індексації це не шкодить — канонікал відкидає query, —
        // але холодний вхід дає стрибок контенту. Правильне лікування: перевести пресети
        // на реальні сегменти маршруту, як зроблено для основ ALC/ZLC у lib/catalog/routing.ts.
        <Suspense
          fallback={<ProductGrid products={ordered} locale={locale} media={media} ratings={ratings} />}
        >
          <CatalogFilters
            locale={locale}
            items={buildCardVMs(ordered, locale, media, ratings)}
            groups={buildFacetGroups(ordered, locale)}
            priceBuckets={buildPriceBuckets(ordered, locale)}
          />
        </Suspense>
      )}
      {/* Що стоїть у профі Butterfly (основи / накладки / збірки) — факти з data/proSetups.ts. */}
      {(() => {
        const scope =
          route.kind === "category"
            ? hubScopeFor("category", route.category.slug)
            : route.kind === "surfaceGroup"
              ? hubScopeFor("surfaceGroup", route.group.slug)
              : null;
        return scope ? <ProSetupsHub scope={scope} locale={locale} /> : null;
      })()}
      {(() => {
        const rich = richContentFor(route);
        if (rich)
          return (
            <RichContent
              content={expandLocalizedTree(withoutHiddenRows(rich, media), tctx)}
              locale={locale}
            />
          );
        const cmsRich = !!(
          content &&
          ((content.body?.length ?? 0) > 0 || (content.faq?.length ?? 0) > 0)
        );
        return (
          <>
            <ContentSections block={content} locale={locale} />
            {route.kind === "surfaceGroup" && (
              <SurfaceGroupSeo group={route.group} locale={locale} />
            )}
            {route.kind === "category" && (
              <CategorySeo category={route.category} locale={locale} linksOnly={cmsRich} />
            )}
          </>
        );
      })()}
    </>
  );
}

/**
 * Таблиця порівняння в хабі не повинна вести на товари, яких немає в сітці (без фото чи
 * знятих з продажу): рядок із посиланням на сховану картку — прибираємо.
 */
function withoutHiddenRows(rich: RichContentData, media: EntityMediaMap): RichContentData {
  if (!rich.comparison) return rich;
  const rows = rich.comparison.rows.filter((r) => {
    const slug = r.href?.split("/").pop();
    const p = slug ? getProductBySlug(slug) : undefined;
    return !p || !isHidden(p, media);
  });
  return { ...rich, comparison: { ...rich.comparison, rows } };
}

/** Плитка-лінк бренд-хаба. */
function HubTile({ href, label }: { href: string; label: string }) {
  return (
    <li>
      <Link
        href={href}
        className="inline-flex rounded-xl border border-border-strong bg-bg-raised px-4 py-2.5 font-display text-sm font-bold uppercase tracking-[0.04em] text-ink transition-all hover:-translate-y-0.5 hover:border-accent/50 hover:text-accent"
      >
        {label}
      </Link>
    </li>
  );
}

/**
 * Навігація бренд-хаба: категорії + серії + групи основ.
 * ⚠️ Лінки ведуть на КАНОНІЧНІ /{locale}/{category}, а не на /{brand}/{category} (той шар
 * noindex і поза sitemap). Серії показуємо лише індексовні (seriesIndexable) — інакше
 * найсильніший вузол сайту знову годував би сторінки, які не можуть ранжуватись.
 */
function BrandHubLinks({
  brand,
  categories,
  locale,
}: {
  brand: CatalogBrand;
  categories: CatalogCategory[];
  locale: Locale;
}) {
  const series = catalogSeries
    .map((s) => {
      const prods = getProductsBySeries(s.slug);
      const cat = prods[0]?.categorySlug;
      return cat && seriesIndexable(s.slug, cat, prods.length) ? { s, cat } : null;
    })
    .filter((x): x is { s: CatalogSeries; cat: string } => x !== null);

  return (
    <div className="flex flex-col gap-7">
      <section>
        <h2 className="mb-3 font-display text-[12px] font-bold uppercase tracking-[0.12em] text-ink-muted">
          {catalogUi.brandCategories[locale]}
        </h2>
        <ul className="flex flex-wrap gap-2.5">
          {categories.map((c) => (
            <HubTile
              key={c.slug}
              href={`/${locale}/${c.slug}`}
              label={pickLocalized(c.name, locale)}
            />
          ))}
        </ul>
      </section>

      {series.length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-[12px] font-bold uppercase tracking-[0.12em] text-ink-muted">
            {catalogUi.brandSeries[locale]}
          </h2>
          <ul className="flex flex-wrap gap-2.5">
            {series.map(({ s, cat }) => (
              <HubTile
                key={s.slug}
                href={`/${locale}/${cat}/${s.slug}`}
                label={`${brand.name} ${s.name}`}
              />
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="mb-3 font-display text-[12px] font-bold uppercase tracking-[0.12em] text-ink-muted">
          {catalogUi.brandSurfaces[locale]}
        </h2>
        <ul className="flex flex-wrap gap-2.5">
          {surfaceGroups.filter(isFiberGroup).map((g) => (
            <HubTile
              key={g.slug}
              href={`/${locale}/${g.category}/${g.slug}`}
              label={pickLocalized(g.name, locale)}
            />
          ))}
        </ul>
      </section>

      {/* Підкатегорії-хаби: бренд-хаб — один із найсильніших вузлів сайту (див. вище),
          тож прямі лінки звідси дають новим хабам вагу з першого дня. */}
      <section>
        <h2 className="mb-3 font-display text-[12px] font-bold uppercase tracking-[0.12em] text-ink-muted">
          {catalogUi.brandCollections[locale]}
        </h2>
        <ul className="flex flex-wrap gap-2.5">
          {surfaceGroups
            .filter((g) => !isFiberGroup(g))
            .map((g) => (
              <HubTile
                key={g.slug}
                href={`/${locale}/${g.category}/${g.slug}`}
                label={pickLocalized(g.name, locale)}
              />
            ))}
        </ul>
      </section>

      {/* Довідник брендів (/brendy, data/brandDirectory.ts): бренд серед інших за даними ITTF.
          Шлях рядком, без імпорту модуля — інакше дані довідника потрапили б у цю велику сторінку. */}
      <section>
        <h2 className="mb-3 font-display text-[12px] font-bold uppercase tracking-[0.12em] text-ink-muted">
          {locale === "ua" ? "Бренд серед інших" : "Бренд среди других"}
        </h2>
        <ul className="flex flex-wrap gap-2.5">
          <HubTile
            href={`/${locale}/brendy#porivnyannya`}
            label={locale === "ua" ? `${brand.name} та інші бренди: дані ITTF` : `${brand.name} и другие бренды: данные ITTF`}
          />
          {brand.slug === "butterfly" && (
            <HubTile href={`/${locale}/brendy/butterfly`} label={locale === "ua" ? "Історія Butterfly" : "История Butterfly"} />
          )}
        </ul>
      </section>
    </div>
  );
}

/** Вторичная строка карточки: для основания — клас, для накладки — тип поверхности. */
function cardSecondary(product: CatalogProduct, locale: Locale): string {
  // Під замовлення (lib/catalog/on-order.ts) — видно ще в лістингу, а не лише на картці.
  if (product.base && isOnOrder(product))
    return `${BLADE_CLASS_LABEL[product.base.bladeClass][locale]} · ${ON_ORDER_LABEL[locale].toLowerCase()}`;
  if (product.base) return BLADE_CLASS_LABEL[product.base.bladeClass][locale];
  if (product.surfaceType) return labelFor("surfaceType", product.surfaceType, locale);
  if (product.gear) {
    const tp = gearTypeLabel(product.gear.gearType, locale);
    return product.gear.gender ? `${tp} · ${genderLabel(product.gear.gender, locale)}` : tp;
  }
  return "";
}

/* ---------------- Серверная подготовка данных для клиентских фильтров ---------------- */

/** Готовит сериализуемые VM карточек (вся отрисовка — в клиентском компоненте). */
function buildCardVMs(
  products: CatalogProduct[],
  locale: Locale,
  media: EntityMediaMap,
  ratings: RatingsMap,
): CatalogCardVM[] {
  return products.map((p, i) => {
    const price = getMinPrice(p);
    const brandName = getBrandBySlug(p.brandSlug)?.name ?? p.brandSlug;
    const img = pickPrimary(media, "product", p.slug);
    return {
      slug: p.slug,
      href: `/${locale}/${p.brandSlug}/${p.categorySlug}/${p.slug}`,
      brandName,
      // p.model — ОДИН нелокалізований рядок, і в 99 товарів екіпірування він
      // українською («Кросівки Sunika»), тож лістинг /ru показував укр. іменник.
      // Беремо локалізовану назву й прибираємо бренд — він і так виводиться окремим рядком.
      model:
        p.name[locale]
          .replace(brandName, "")
          .replace(/\s{2,}/g, " ")
          .trim() || p.model,
      name: p.name[locale],
      secondary: cardSecondary(p, locale),
      // ⚠️ Без «від»: у кожного товару ОДНА ціна (у жодного варіанти не різняться за ціною —
      // перевірено по всьому каталогу 30.09). «від 1 555 грн» на картці читалось як «буде
      // дорожче» і підривало довіру. «від» лишається лише там, де це справді діапазон:
      // фільтр ціни й опис категорії («42 моделі · від 1 040 грн»). Виняток — товари під
      // замовлення (lib/catalog/on-order.ts): у них ціна справді мінімальна, тож «від» — правда.
      priceLabel: price !== undefined ? displayPrice(p, price, locale) : null,
      priceValue: price ?? null,
      oldPriceLabel: (() => {
        const old = promoOldPrice(p.slug, price);
        return old ? formatPrice(old) : null;
      })(),
      saveLabel: (() => {
        const old = promoOldPrice(p.slug, price);
        return old && price !== undefined ? `−${formatPrice(old - price)}` : null;
      })(),
      inStock: isInStock(p),
      rating: ratings[reviewSlugFor(p.slug)] ?? null,
      imageUrl: img ? cldUrl(img.publicId, { w: 480, h: 480 }) : null,
      facets: {
        bladeClass: p.base?.bladeClass,
        surface: p.base?.surface,
        surfaceType: p.surfaceType,
        playStyle: p.playStyle,
        gearType: p.gear?.gearType,
        gender: p.gear?.gender,
        level: p.level,
      },
      order: i,
    };
  });
}

/** Динамические фасеты: только значения, реально присутствующие в списке. */
function buildFacetGroups(products: CatalogProduct[], locale: Locale): FacetGroup[] {
  const isBases = products.some((p) => p.base);
  const isGear = products.some((p) => p.gear);
  const groups: FacetGroup[] = [];

  const collect = (
    key: string,
    label: string,
    getVal: (p: CatalogProduct) => string | undefined,
    labelOf: (v: string) => string,
    orderRef?: string[],
  ) => {
    const counts = new Map<string, number>();
    for (const p of products) {
      const v = getVal(p);
      if (v === undefined) continue;
      counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    if (counts.size < 2) return; // фильтр из одного значения бесполезен
    const values = [...counts.keys()];
    if (orderRef) values.sort((a, b) => orderRef.indexOf(a) - orderRef.indexOf(b));
    else values.sort((a, b) => labelOf(a).localeCompare(labelOf(b)));
    groups.push({
      key,
      label,
      options: values.map((v) => ({ value: v, label: labelOf(v), count: counts.get(v) ?? 0 })),
    });
  };

  if (isBases) {
    collect(
      "bladeClass",
      locale === "ru" ? "Класс" : "Клас",
      (p) => p.base?.bladeClass,
      (v) => BLADE_CLASS_LABEL[v as keyof typeof BLADE_CLASS_LABEL]?.[locale] ?? v,
      ["off-plus", "off", "off-minus", "all-plus", "all", "def"],
    );
    collect(
      "surface",
      locale === "ru" ? "Тип основания" : "Тип основи",
      (p) => p.base?.surface,
      (v) => BLADE_SURFACE_LABEL[v as keyof typeof BLADE_SURFACE_LABEL] ?? v,
      ["wood", "alc", "super-alc", "zlc", "super-zlc", "zlf", "t5000", "cnf", "caf", "carbon"],
    );
  } else if (isGear) {
    collect(
      "gearType",
      locale === "ru" ? "Тип" : "Тип",
      (p) => p.gear?.gearType,
      (v) => gearTypeLabel(v, locale),
    );
    collect(
      "gender",
      locale === "ru" ? "Пол" : "Стать",
      (p) => p.gear?.gender,
      (v) => genderLabel(v, locale),
      ["men", "women", "unisex"],
    );
  } else {
    collect(
      "surfaceType",
      locale === "ru" ? "Тип поверхности" : "Тип поверхні",
      (p) => p.surfaceType,
      (v) => labelFor("surfaceType", v, locale),
      ["gladka", "korotki-shypy", "dovgi-shypy", "antyspin"],
    );
    collect(
      "playStyle",
      "Стиль",
      (p) => p.playStyle,
      (v) => labelFor("playStyle", v, locale),
    );
  }

  // Уровень — общий для обоих типов
  collect(
    "level",
    locale === "ru" ? "Уровень" : "Рівень",
    (p) => p.level,
    (v) => labelFor("level", v, locale),
    ["beginner", "amateur", "advanced", "pro", "special"],
  );

  return groups;
}

/** Адаптивные ценовые бакеты по диапазону цен в списке. */
function buildPriceBuckets(
  products: CatalogProduct[],
  locale: Locale,
): { label: string; min: number; max: number | null }[] {
  const prices = products
    .map((p) => getMinPrice(p))
    .filter((v): v is number => typeof v === "number");
  if (prices.length < 3) return [];
  const max = Math.max(...prices);
  const fmt = (n: number) => formatPrice(n);
  const upTo = locale === "ru" ? "до" : "до";
  const from = locale === "ru" ? "от" : "від";

  // Пороговые значения подобраны под ассортимент Butterfly (накладки ~1–5к, основи ~1–26к).
  const edges = max > 12000 ? [3000, 6000, 10000] : max > 5000 ? [2000, 4000, 6000] : [1500, 2500];
  const buckets: { label: string; min: number; max: number | null }[] = [];
  buckets.push({ label: `${upTo} ${fmt(edges[0]!)}`, min: 0, max: edges[0]! });
  for (let i = 0; i < edges.length - 1; i++) {
    buckets.push({
      label: `${fmt(edges[i]!)}–${fmt(edges[i + 1]!)}`,
      min: edges[i]!,
      max: edges[i + 1]!,
    });
  }
  buckets.push({
    label: `${from} ${fmt(edges[edges.length - 1]!)}`,
    min: edges[edges.length - 1]!,
    max: null,
  });
  return buckets;
}

function ProductCard({
  product,
  locale,
  media,
  rating,
}: {
  product: CatalogProduct;
  locale: Locale;
  media: EntityMediaMap;
  rating: RatingsMap[string] | undefined;
}) {
  const price = getMinPrice(product);
  const brandName = getBrandBySlug(product.brandSlug)?.name ?? product.brandSlug;
  const secondary = cardSecondary(product, locale);
  const img = pickPrimary(media, "product", product.slug);
  // Розмітка акції навмисно та сама, що в CatalogFilters: ця картка — його SSR-фолбек.
  const oldPrice = promoOldPrice(product.slug, price);

  return (
    <Link
      href={`/${locale}/${product.brandSlug}/${product.categorySlug}/${product.slug}`}
      /**
       * ⚠️ prefetch={false} тут обов'язковий — саме на картках, не на навігації.
       *
       * Після переходу на SSG префетч статичного маршруту тягне ПОВНИЙ payload сторінки
       * (~27 КБ gzip), а не заглушку в ~200 Б, як було на динамічному main. Next префетчить
       * усе, що потрапляє у в'юпорт, тож людина, яка просто гортає категорію з 43 карток,
       * підтягувала б ~1,1 МБ сторінок, які не відкриє. На /osnovaniya (84 картки) — удвічі більше.
       *
       * У навігації (шапка, меню, хлібні крихти) префетч ЛИШАЄТЬСЯ: там одиниці посилань
       * і перехід має бути миттєвим.
       *
       * ⚠️ У Next 15.5 prefetch={false} вимикає і префетч по наведенню теж
       * (client/app-dir/link.js:105 prefetchEnabled = prefetchProp !== false, далі
       * onMouseEnter/onTouchStart виходять достроково). Тобто клік по картці = звичайний
       * перехід за статичним файлом із CDN. Це свідомий розмін на користь мобільного трафіку.
       */
      prefetch={false}
      className="group relative flex h-full flex-col overflow-hidden rounded-[18px] border border-border-strong bg-bg-raised p-3 transition-all duration-300 hover:-translate-y-1 hover:border-border hover:bg-bg-elevated hover:shadow-card-hover sm:p-4"
      data-cta="catalog-product"
      data-location={product.slug}
    >
      <div className="relative mb-3 flex aspect-square items-center justify-center overflow-hidden rounded-xl border border-white/[0.06] bg-white/[0.03]">
        {img ? (
          /**
           * ⚠️ Тут свідомо звичайний <img>, а НЕ next/image — і міняти назад не можна.
           *
           * Ця сама картка малюється двічі: спершу сервером (ця гілка, фолбек Suspense),
           * потім клієнтським CatalogFilters після гідратації. Якщо тут стоїть next/image,
           * src перетворюється на /_next/image?url=…, а CatalogFilters ставить прямий
           * res.cloudinary.com — рядки різні, і браузер тягне КОЖНЕ фото лістингу двічі.
           * На /osnovaniya це 84 зайві завантаження і стільки ж платних трансформацій
           * Vercel Image Optimization за один перегляд.
           *
           * Оптимізатор тут і не потрібен: cldUrl уже віддає f_auto + q_auto (див.
           * lib/cloudinary/url.ts). Розмітка навмисно збігається з CatalogFilters.tsx:336.
           */
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={cldUrl(img.publicId, { w: 480, h: 480 })}
            alt={product.name[locale]}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <span
            aria-hidden
            className="font-display text-[10px] font-bold uppercase tracking-[0.2em] text-ink-ghost"
          >
            {brandName}
          </span>
        )}
        {oldPrice && price !== undefined && (
          <span className="absolute left-2 top-2 rounded-full bg-danger px-2 py-0.5 font-body text-[11px] font-bold tabular-nums text-bg-base shadow-sm">
            −{formatPrice(oldPrice - price)}
          </span>
        )}
        <div
          className="absolute inset-x-0 bottom-0 h-px scale-x-0 bg-accent/60 transition-transform duration-[400ms] group-hover:scale-x-100"
          aria-hidden
        />
      </div>

      <div className="text-[10px] font-bold uppercase tracking-[0.13em] text-ink-muted">
        {brandName}
      </div>
      <div className="mt-0.5 font-display text-[16px] font-extrabold leading-tight tracking-tight text-ink">
        {/* Локалізована назва без бренда (бренд — рядком вище). product.model
            нелокалізований і в 99 товарів екіпірування українською, тож на /ru
            SSR-фолбек Suspense віддавав укр. іменник просто в HTML. */}
        {product.name[locale]
          .replace(brandName, "")
          .replace(/\s{2,}/g, " ")
          .trim() || product.model}
      </div>
      {secondary && <div className="mt-1 font-body text-[11px] text-ink-dim">{secondary}</div>}
      <CardRating rating={rating} locale={locale} />

      <div className="mt-auto flex flex-col pt-3">
        {oldPrice && (
          <span className="font-body text-xs text-ink-dim line-through tabular-nums">
            {formatPrice(oldPrice)}
          </span>
        )}
        <span className="font-display text-sm font-black text-accent">
          {/* Без «від» (крім товарів під замовлення) — див. коментар до priceLabel у buildCardVMs. */}
          {price !== undefined ? displayPrice(product, price, locale) : catalogUi.priceOnRequest[locale]}
        </span>
      </div>
    </Link>
  );
}

/**
 * Серверна сітка карток. Використовується і блоком «Схожі товари», і — важливо —
 * як фолбек Suspense навколо CatalogFilters.
 *
 * ⚠️ НЕ підміняти цей фолбек скелетом. Пробував: CatalogFilters читає
 * useSearchParams(), а на статичному пререндері цей хук призупиняє рендер — тому
 * в HTML файл потрапляє САМЕ ФОЛБЕК. Зі скелетом статика віддавала нуль карток і
 * нуль посилань на товари, тобто вся сітка зникала для краулера. З ProductGrid у
 * фолбеку в .html лежать усі 43 картки, а фільтри доганяють після гідратації.
 */
function ProductGrid({
  products,
  locale,
  media,
  ratings,
}: {
  products: CatalogProduct[];
  locale: Locale;
  media: EntityMediaMap;
  ratings: RatingsMap;
}) {
  return (
    <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
      {products.map((p) => (
        <li key={p.slug} className="h-full">
          <ProductCard
            product={p}
            locale={locale}
            media={media}
            rating={ratings[reviewSlugFor(p.slug)]}
          />
        </li>
      ))}
    </ul>
  );
}

/** «Схожі товари» на картці: та сама сітка + зірки (кешована карта рейтингів, див. getRatingsMap). */
async function RelatedGrid({
  products,
  locale,
  media,
}: {
  products: CatalogProduct[];
  locale: Locale;
  media: EntityMediaMap;
}) {
  return <ProductGrid products={products} locale={locale} media={media} ratings={await getRatingsMap()} />;
}

/* ---------------- Страница товара (диспетчер: основание / накладка) ---------------- */

function ProductView({
  route,
  locale,
  media,
  content,
}: {
  route: Extract<CatalogRoute, { kind: "product" }>;
  locale: Locale;
  media: EntityMediaMap;
  content: ContentBlock | null;
}) {
  return route.product.kind === "racket" ? (
    <RacketComboView route={route} locale={locale} media={media} content={content} />
  ) : route.product.gear ? (
    <GearView route={route} locale={locale} media={media} content={content} />
  ) : route.product.base ? (
    <BaseView route={route} locale={locale} media={media} content={content} />
  ) : (
    <RubberView route={route} locale={locale} media={media} content={content} />
  );
}

/**
 * SEO-блоки під карткою товару (product.seoBlocks): h2 + абзаци + контекстні лінки.
 * Для сторінок-точок входу з пошуку: текст під запит + передача ваги на money-сторінки.
 * Повертає null, якщо блоків немає, — решта карток не змінюється.
 */
function SeoBlocks({
  blocks,
  faq,
  locale,
}: {
  blocks: CatalogProduct["seoBlocks"];
  faq?: CatalogProduct["faq"];
  locale: Locale;
}) {
  if ((!blocks || blocks.length === 0) && (!faq || faq.length === 0)) return null;
  return (
    <section className="mt-12 flex flex-col gap-8">
      {(blocks ?? []).map((b, i) => (
        <div key={i}>
          <h2 className="mb-3 font-display text-lg font-bold uppercase tracking-[0.04em] text-ink">
            {b.h[locale]}
          </h2>
          <div className="flex max-w-[70ch] flex-col gap-2.5">
            {b.p[locale].map((para, j) => (
              <p key={j} className="font-body text-[15px] leading-relaxed text-ink-muted">
                {para}
              </p>
            ))}
          </div>
          {b.links && b.links.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {b.links.map((l, j) => (
                <Link
                  key={j}
                  href={`/${locale}${l.href}`}
                  className="rounded-full border border-accent/40 px-3 py-1 font-body text-[13px] text-accent hover:bg-accent/10"
                >
                  {l.label[locale]}
                </Link>
              ))}
            </div>
          )}
        </div>
      ))}
      {faq && faq.length > 0 && (
        <div>
          <h2 className="mb-3 font-display text-lg font-bold uppercase tracking-[0.04em] text-ink">
            {locale === "ru" ? "Вопросы и ответы" : "Питання й відповіді"}
          </h2>
          <div className="max-w-[70ch] divide-y divide-border-subtle overflow-hidden rounded-2xl border border-border-strong">
            {faq.map((f, i) => (
              <details key={i} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 font-body text-[15px] font-medium text-white/90 [&::-webkit-details-marker]:hidden">
                  <span>{f.q[locale]}</span>
                  <span className="shrink-0 text-xl leading-none text-accent transition-transform duration-200 group-open:rotate-45">
                    +
                  </span>
                </summary>
                <div className="px-4 pb-4 font-body text-sm leading-[1.7] text-white/75">{f.a[locale]}</div>
              </details>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

/** Собирает все фото товара из entity_media: url (900×900) + thumb (160×160). */
function buildGallery(media: EntityMediaMap, slug: string, fallbackAlt: string): GalleryImage[] {
  // ⚠️ alt беремо з КОДУ (локалізована назва), а не з entity_media.alt: у БД це ОДНА
  // нелокалізована колонка, заповнена українською (690 з 1057 рядків), тож на /ru вона
  // давала укр. alt на кожному фото. Локалізована назва коректна для обох мов.
  return pickAll(media, "product", slug).map((m) => ({
    // Знак лише на великому кадрі. Мініатюра (160px) лишається чистою: там напис
    // перетворився б на пляму, а поруч і так стоїть позначене головне фото.
    url: cldUrl(m.publicId, { w: 900, h: 900, wm: true }),
    thumb: cldUrl(m.publicId, { w: 160, h: 160 }),
    alt: fallbackAlt,
  }));
}

function ProductShell({
  brandName,
  h1,
  reviewSlug,
  visualLabel,
  images,
  children,
  related,
  locale,
  media,
  content,
  extra,
  videos = [],
}: {
  brandName: string;
  h1: string;
  /** Slug картки: відгуки моделі (для дублів кольору/обʼєму — основної картки). */
  reviewSlug?: string;
  /** Ролики з YouTube-каналу (src/data/catalog/videos.ts). */
  videos?: ProductVideo[];
  visualLabel: string;
  images: GalleryImage[];
  children: React.ReactNode;
  related: CatalogProduct[];
  locale: Locale;
  media: EntityMediaMap;
  content: ContentBlock | null;
  extra?: React.ReactNode;
}) {
  const shellProduct = reviewSlug ? getProductBySlug(reviewSlug) : undefined;
  const cyrillic = shellProduct ? cyrillicName(shellProduct, locale) : null;
  return (
    /**
     * GallerySyncProvider тримає спільний «активний кадр» для галереї й селектора
     * кольору — вони тут сусіди по сітці, але різні клієнтські компоненти.
     * Клієнтський провайдер із серверними children безпечний: діти приходять уже
     * відрендереними пропсами й серверними лишаються.
     */
    <GallerySyncProvider>
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        <div className="min-w-0">
          {images.length > 0 ? (
            <ProductGallery images={images} />
          ) : (
            <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-[28px] border border-border-strong bg-white/[0.03]">
              <div className="pointer-events-none absolute right-[18%] top-0 h-full w-px bg-[linear-gradient(to_bottom,transparent,rgba(232,255,71,0.12)_45%,transparent)] [transform:skewX(-18deg)]" />
              <span className="font-display text-sm font-bold uppercase tracking-[0.3em] text-ink-ghost">
                {visualLabel}
              </span>
            </div>
          )}
        </div>

        <div>
          <div className="font-display text-xs font-bold uppercase tracking-[0.16em] text-ink-muted">
            {brandName}
          </div>
          <h1 className="mt-1.5 font-display text-3xl font-black uppercase leading-[1.05] tracking-tight sm:text-4xl">
            {h1}
          </h1>
          {/* Кириличне написання моделі (aliases.ts): за ним частина людей і шукає. */}
          {cyrillic && <p className="mt-1.5 font-body text-sm text-ink-muted">{cyrillic}</p>}
          {reviewSlug && <ProductRating slug={reviewSlug} locale={locale} />}
          <ContentIntro text={content?.intro} />
          {children}
        </div>

        <div className="min-w-0 lg:col-span-2 empty:hidden">
          {/* Що ставлять гравці Butterfly: на основі / з накладкою (data/proSetups.ts). */}
          <ProSetupsBlock productSlug={reviewSlug} locale={locale} />
        </div>

        {videos.length > 0 && (
          <div className="min-w-0 lg:col-span-2">
            <ProductVideos videos={videos} locale={locale} />
          </div>
        )}

        {extra && <div className="min-w-0 lg:col-span-2">{extra}</div>}

        {reviewSlug && (
          <div className="min-w-0 lg:col-span-2">
            <ProductReviews slug={reviewSlug} locale={locale} />
          </div>
        )}

        {related.length > 0 && (
          <div className="lg:col-span-2">
            <h2 className="mb-5 mt-2 font-display text-lg font-bold uppercase tracking-[0.04em]">
              {catalogUi.related[locale]}
            </h2>
            <RelatedGrid products={related} locale={locale} media={media} />
          </div>
        )}
        {content && (
          <div className="lg:col-span-2">
            <ContentSections block={content} locale={locale} />
          </div>
        )}
      </div>
    </GallerySyncProvider>
  );
}

/** Зірки й кількість відгуків під назвою (кеш спільний із блоком нижче — один запит). */
async function ProductRating({ slug, locale }: { slug: string; locale: Locale }) {
  const reviews = await getProductReviews(slug);
  // Без відгуків і без форми запрошення «залишити перший» вело б у порожнечу.
  if (reviews.length === 0 && !isReviewsConfigured()) return null;
  return <RatingBadge summary={summarizeReviews(reviews)} locale={locale} />;
}

/** Блок відгуків картки: підсумок, список, форма. */
async function ProductReviews({ slug, locale }: { slug: string; locale: Locale }) {
  const reviews = await getProductReviews(slug);
  return (
    <ReviewsSection
      reviews={reviews}
      summary={summarizeReviews(reviews)}
      locale={locale}
      productSlug={reviewSlugFor(slug)}
      acceptReviews={isReviewsConfigured()}
    />
  );
}

function SpecTable({ rows }: { rows: { label: string; value: string }[] }) {
  return (
    <dl className="overflow-hidden rounded-2xl border border-border-strong">
      {rows.map((r, i) => (
        <div
          key={r.label}
          className={`flex items-center justify-between px-4 py-3 text-sm ${
            i % 2 === 0 ? "bg-white/[0.02]" : "bg-transparent"
          }`}
        >
          <dt className="text-ink-muted">{r.label}</dt>
          <dd className="font-semibold text-ink">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ---- Накладка ---- */

function RubberView({
  route,
  locale,
  media,
  content,
}: {
  route: Extract<CatalogRoute, { kind: "product" }>;
  locale: Locale;
  media: EntityMediaMap;
  content: ContentBlock | null;
}) {
  const product = route.product;
  const brandName = getBrandBySlug(product.brandSlug)?.name ?? product.brandSlug;
  const related = filterVisible(getCrossSell(product), media).slice(0, 4);
  const img = pickPrimary(media, "product", product.slug);

  const rows = [...rubberSpecRows(product, locale), ...cardBrandRows(product, locale)];

  const cartCategory = CART_CATEGORY[product.categorySlug] ?? "rubber";
  const expertEntry = getExpert(product.slug);

  return (
    <ProductShell
      brandName={brandName}
      h1={routeH1(route, locale)}
      reviewSlug={route.product.slug}
      videos={getProductVideos(route.product.slug)}
      visualLabel={brandName}
      images={buildGallery(media, product.slug, product.name[locale])}
      related={related}
      locale={locale}
      media={media}
      content={content}
      extra={
        expertEntry ? (
          <ExpertSections
            entry={expertEntry}
            locale={locale}
            currentSlug={product.slug}
            specs={product.specs}
          />
        ) : null
      }
    >
      <div className="mt-7">
        <ProductPurchasePanel
          locale={locale}
          slug={product.slug}
          href={getProductPath(product)}
          brandLabel={brandName}
          model={product.model}
          cartCategory={cartCategory}
          accentColor="#E8FF47"
          colors={product.colors}
          thicknessOptions={product.thicknessOptions}
          variants={product.variants.map((v) => ({
            thickness: v.thickness,
            color: v.color,
            price: v.price,
            inStock: v.inStock,
          }))}
          phone={siteConfig.phone}
          imageUrl={img ? cldUrl(img.publicId, { w: 96, h: 96, crop: "fit" }) : undefined}
          oldPrice={promoOldPrice(product.slug, getMinPrice(product))}
        />
      </div>

      <div className="mt-9">
        <h2 className="mb-3 font-display text-base font-bold uppercase tracking-[0.04em] text-ink">
          {catalogUi.specs[locale]}
        </h2>
        <SpecTable rows={rows} />
      </div>
    </ProductShell>
  );
}

/* ---- Основание ---- */

function GearView({
  route,
  locale,
  media,
  content,
}: {
  route: Extract<CatalogRoute, { kind: "product" }>;
  locale: Locale;
  media: EntityMediaMap;
  content: ContentBlock | null;
}) {
  const product = route.product;
  const gear = product.gear!;
  const brandName = getBrandBySlug(product.brandSlug)?.name ?? product.brandSlug;
  const related = filterVisible(getCrossSell(product), media).slice(0, 4);
  const img = pickPrimary(media, "product", product.slug);
  const L = (ua: string, ru: string) => (locale === "ru" ? ru : ua);

  const rows = [...gearSpecRows(product, locale), ...cardBrandRows(product, locale)];

  const cartCategory = CART_CATEGORY[product.categorySlug] ?? "accessory";
  const gearExpertEntry = expertFor(product.slug);
  // Варіант моделі (інший колір / обʼєм): опис і «Дивіться також» — від основної картки.
  const variant = variantOf(product.slug);
  const variantMain = variant ? getProductBySlug(variant.main) : undefined;

  return (
    <ProductShell
      brandName={brandName}
      h1={routeH1(route, locale)}
      reviewSlug={route.product.slug}
      videos={getProductVideos(route.product.slug)}
      visualLabel={brandName}
      images={buildGallery(media, product.slug, product.name[locale])}
      related={related}
      locale={locale}
      media={media}
      content={content}
      extra={
        // Екіпірування з експертним блоком (data/catalog/gearExpert.ts) — той самий формат,
        // що й у накладок та основ. Без нього — легкий блок «Про модель» + FAQ.
        gearExpertEntry ? (
          <>
            {variant && variantMain && (
              <p className="mt-8 rounded-2xl border-l-2 border-accent bg-white/[0.03] px-5 py-4 text-sm leading-relaxed text-white/80">
                {variant.kind === "color"
                  ? L("Колірний варіант моделі ", "Цветовой вариант модели ")
                  : L("Той самий клей, що й ", "Тот же клей, что и ")}
                <Link
                  href={`/${locale}/${variantMain.brandSlug}/${variantMain.categorySlug}/${variantMain.slug}`}
                  className="font-semibold text-accent underline underline-offset-2 hover:text-white"
                >
                  {variantMain.name[locale]}
                </Link>
                {variant.kind === "color"
                  ? ` — ${variant.label[locale]}. `
                  : `, — ${L("в обʼємі", "в объёме")} ${variant.label[locale]}. `}
                {L(
                  "Опис, характеристики й відповіді на питання — як у основної моделі.",
                  "Описание, характеристики и ответы на вопросы — как у основной модели.",
                )}
              </p>
            )}
            <ExpertSections
              entry={gearExpertEntry}
              locale={locale}
              currentSlug={product.slug}
              related={product.related ?? variantMain?.related}
            />
          </>
        ) : (
          <SeoBlocks
            blocks={product.seoBlocks}
            // FAQ показуємо лише коли немає CMS-FAQ: розмітка FAQPage бере CMS першим, і
            // видимий текст мусить збігатися з розміткою.
            faq={content?.faq?.length ? undefined : product.faq}
            locale={locale}
          />
        )
      }
    >
      <div className="mt-7">
        <GearPurchasePanel
          // key: вибраний розмір — стан цієї картки, він не має «переїхати» на іншу модель.
          key={product.slug}
          locale={locale}
          slug={product.slug}
          href={getProductPath(product)}
          brandLabel={brandName}
          model={product.model}
          cartCategory={cartCategory}
          accentColor="#E8FF47"
          {...(gear.sizes?.length
            ? { options: gear.sizes, optionKind: "size" as const }
            : gear.colorways?.length
              ? {
                  options: gear.colorways.map((c) => c[locale]),
                  // В адресі варіанта колір — українською на обох мовах (lib/catalog/sellable-variants.ts).
                  optionKeys: gear.colorways.map((c) => c.ua),
                  optionKind: "color" as const,
                }
              : {})}
          priceFrom={product.priceFrom}
          inStock={product.inStock}
          phone={siteConfig.phone}
          imageUrl={img ? cldUrl(img.publicId, { w: 96, h: 96, crop: "fit" }) : undefined}
          sizeHelp={gear.sizes?.length ? sizeHelpKind(product) : null}
          sizeChartHref={`/${locale}${SIZE_CHART_PATH}`}
        />
        {/* Розмірна сітка — одразу під вибором розміру (лише одяг, взуття, шкарпетки, устілки). */}
        <SizeHelp product={product} locale={locale} />
      </div>

      {rows.length > 0 && (
        <div className="mt-9">
          <h2 className="mb-3 font-display text-base font-bold uppercase tracking-[0.04em] text-ink">
            {catalogUi.specs[locale]}
          </h2>
          <SpecTable rows={rows} />
        </div>
      )}
    </ProductShell>
  );
}

/* ---- Основание ---- */

function BaseView({
  route,
  locale,
  media,
  content,
}: {
  route: Extract<CatalogRoute, { kind: "product" }>;
  locale: Locale;
  media: EntityMediaMap;
  content: ContentBlock | null;
}) {
  const product = route.product;
  const base = product.base!;
  const brandName = getBrandBySlug(product.brandSlug)?.name ?? product.brandSlug;
  const related = filterVisible(getCrossSell(product), media).slice(0, 4);
  const img = pickPrimary(media, "product", product.slug);

  const rows = [...baseSpecRows(product, locale), ...cardBrandRows(product, locale)];

  const cartCategory = CART_CATEGORY[product.categorySlug] ?? "base";
  const expertEntry = getExpert(product.slug);

  return (
    <ProductShell
      brandName={brandName}
      h1={routeH1(route, locale)}
      reviewSlug={route.product.slug}
      videos={getProductVideos(route.product.slug)}
      visualLabel={brandName}
      images={buildGallery(media, product.slug, product.name[locale])}
      related={related}
      locale={locale}
      media={media}
      content={content}
      extra={
        expertEntry ? (
          <ExpertSections
            entry={expertEntry}
            locale={locale}
            currentSlug={product.slug}
            specs={product.specs}
          />
        ) : null
      }
    >
      <div className="mt-7">
        <BasePurchasePanel
          locale={locale}
          slug={product.slug}
          href={getProductPath(product)}
          brandLabel={brandName}
          model={product.model}
          cartCategory={cartCategory}
          accentColor="#E8FF47"
          handles={base.handles}
          priceFrom={product.priceFrom}
          inStock={product.inStock}
          onOrderSource={onOrderSource(product, locale) ?? undefined}
          onOrderLot={onOrderLot(product, locale) ?? undefined}
          phone={siteConfig.phone}
          imageUrl={img ? cldUrl(img.publicId, { w: 96, h: 96, crop: "fit" }) : undefined}
        />
      </div>

      <div className="mt-9">
        <h2 className="mb-3 font-display text-base font-bold uppercase tracking-[0.04em] text-ink">
          {catalogUi.specs[locale]}
        </h2>
        <SpecTable rows={rows} />
      </div>
    </ProductShell>
  );
}

/* ---------------- Збірні ракетки (kind: "racket") ---------------- */

/** Триптих із фото компонентів: основа + 2 накладки. */
function ComboTriptych({
  parts,
  media,
  size = "card",
}: {
  parts: CatalogProduct[];
  media: EntityMediaMap;
  size?: "card" | "hero";
}) {
  const blade = parts[0];
  const rubbers = parts.slice(1, 3);
  const tile = (p: CatalogProduct | undefined, big: boolean) => {
    const m = p ? pickPrimary(media, "product", p.slug) : null;
    const dim = big
      ? { w: size === "hero" ? 460 : 280, h: size === "hero" ? 620 : 380 }
      : { w: size === "hero" ? 300 : 190, h: size === "hero" ? 300 : 190 };
    const url = m ? cldUrl(m.publicId, { ...dim, crop: "fit" }) : null;
    return url ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={p?.model ?? ""}
        loading="lazy"
        className="h-full w-full object-contain p-1"
      />
    ) : (
      <span className="px-1 text-center font-display text-[9px] font-bold uppercase leading-tight tracking-[0.1em] text-ink-ghost">
        {p?.model ?? "Butterfly"}
      </span>
    );
  };
  return (
    <div className="flex gap-2 rounded-2xl border border-border-strong bg-white/[0.02] p-2">
      <div className="relative flex aspect-[3/4] shrink-0 basis-[56%] items-center justify-center overflow-hidden rounded-xl bg-white/[0.03]">
        {tile(blade, true)}
      </div>
      <div className="flex grow flex-col gap-2">
        <div className="relative flex grow items-center justify-center overflow-hidden rounded-xl bg-white/[0.03]">
          {tile(rubbers[0], false)}
        </div>
        <div className="relative flex grow items-center justify-center overflow-hidden rounded-xl bg-white/[0.03]">
          {tile(rubbers[1], false)}
        </div>
      </div>
    </div>
  );
}

/** Сітка карток-збірок (3 фото + ціна зі знижкою). Чиста функція рендера. */
function racketCardsGrid(
  rows: { p: CatalogProduct; info: ReturnType<typeof resolveCombo> }[],
  locale: Locale,
  media: EntityMediaMap,
) {
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map(({ p, info }) => (
        <li key={p.slug}>
          <Link
            href={`/${locale}/${p.brandSlug}/${p.categorySlug}/${p.slug}`}
            className="group flex h-full flex-col rounded-2xl border border-border-subtle bg-bg-raised p-4 transition-all duration-300 hover:-translate-y-1 hover:border-accent/30 hover:bg-bg-elevated"
            data-cta="racket-card"
            data-location={p.slug}
          >
            <ComboTriptych parts={info.parts} media={media} size="card" />
            <div className="mt-3.5 font-display text-[15px] font-bold uppercase leading-tight tracking-[0.02em] text-ink">
              {p.name[locale]}
            </div>
            <div className="mt-auto flex items-end gap-2 pt-3.5">
              {info.promoPrice !== undefined ? (
                <>
                  <span className="font-display text-xl font-black leading-none text-accent">
                    {formatPrice(info.promoPrice)}
                  </span>
                  {info.oldPrice !== undefined && info.oldPrice > info.promoPrice && (
                    <span className="text-sm text-ink-dim line-through">
                      {formatPrice(info.oldPrice)}
                    </span>
                  )}
                  <span className="ml-auto rounded bg-accent px-1.5 py-0.5 font-display text-[11px] font-black text-bg-base">
                    −{info.discountPct}%
                  </span>
                </>
              ) : (
                <span className="text-sm text-ink-muted">{catalogUi.priceOnRequest[locale]}</span>
              )}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Сітка категорії /rakety: блок переваг + картки збірок. */
async function RacketGrid({
  products,
  locale,
  media,
}: {
  products: CatalogProduct[];
  locale: Locale;
  media: EntityMediaMap;
}) {
  const ov = await getOverrides();
  const rows = products
    .map((p) => ({ p, info: resolveCombo(p, ov) }))
    .sort(
      (a, b) =>
        (a.p.priority ?? 3) - (b.p.priority ?? 3) ||
        (a.info.promoPrice ?? Number.MAX_SAFE_INTEGER) -
          (b.info.promoPrice ?? Number.MAX_SAFE_INTEGER),
    );
  return (
    <div>
      <div className="mb-6">
        <RacketBenefits locale={locale} />
      </div>
      {racketCardsGrid(rows, locale, media)}
    </div>
  );
}

/** Сторінка збірної ракетки: триптих, ціна -10%, переваги, склад, схожі. */
async function RacketComboView({
  route,
  locale,
  media,
  content,
}: {
  route: Extract<CatalogRoute, { kind: "product" }>;
  locale: Locale;
  media: EntityMediaMap;
  content: ContentBlock | null;
}) {
  const product = route.product;
  const ov = await getOverrides();
  const info = resolveCombo(product, ov);
  const brandName = getBrandBySlug(product.brandSlug)?.name ?? "Butterfly";
  const cartCategory = CART_CATEGORY[product.categorySlug] ?? "base";
  const heroImg = pickPrimary(media, "product", info.blade?.slug ?? product.slug);
  const L = (ua: string, ru: string) => (locale === "ru" ? ru : ua);
  const roles = [
    L("Основа", "Основание"),
    L("Накладка (FH)", "Накладка (FH)"),
    L("Накладка (BH)", "Накладка (BH)"),
  ];
  const related = getProductsByCategory("rakety")
    .filter((p) => p.slug !== product.slug)
    .slice(0, 3)
    .map((p) => ({ p, info: resolveCombo(p, ov) }));

  return (
    <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
      <div className="min-w-0">
        <ComboTriptych parts={info.parts} media={media} size="hero" />
      </div>

      <div>
        <div className="font-display text-xs font-bold uppercase tracking-[0.16em] text-ink-muted">
          {brandName}
        </div>
        <h1 className="mt-1.5 font-display text-3xl font-black uppercase leading-[1.05] tracking-tight sm:text-4xl">
          {routeH1(route, locale)}
        </h1>
        <ContentIntro text={content?.intro} />

        <div className="mt-6">
          <RacketComboPanel
            locale={locale}
            slug={product.slug}
            href={getProductPath(product)}
            brandLabel={brandName}
            model={product.model}
            cartCategory={cartCategory}
            accentColor="#E8FF47"
            oldPrice={info.oldPrice}
            promoPrice={info.promoPrice}
            discountPct={info.discountPct}
            inStock={product.inStock}
            phone={siteConfig.phone}
            imageUrl={heroImg ? cldUrl(heroImg.publicId, { w: 96, h: 96, crop: "fit" }) : undefined}
          />
        </div>

        <div className="mt-6">
          <RacketBenefits locale={locale} />
        </div>

        <div className="mt-9">
          <h2 className="mb-3 font-display text-base font-bold uppercase tracking-[0.04em] text-ink">
            {L("Що всередині", "Что внутри")}
          </h2>
          <ul className="space-y-2">
            {info.parts.map((part, i) => {
              const pr = getMinPrice(part);
              return (
                <li key={`${part.slug}-${i}`}>
                  <Link
                    href={`/${locale}/${part.brandSlug}/${part.categorySlug}/${part.slug}`}
                    // ⚠️ prefetch={false} з тієї ж причини, що й на картках каталогу: на /rakety
                    // цих посилань 101 (склад кожної збірки), і на SSG кожне тягнуло б повний
                    // payload сторінки товару (~27 КБ gzip) при потраплянні у в'юпорт.
                    prefetch={false}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border-strong bg-white/[0.02] px-4 py-3 transition-colors hover:border-accent/40"
                  >
                    <span className="min-w-0">
                      <span className="block text-[11px] uppercase tracking-[0.12em] text-ink-muted">
                        {roles[i] ?? ""}
                      </span>
                      <span className="font-semibold text-ink">{part.name[locale]}</span>
                    </span>
                    {pr !== undefined && (
                      <span className="shrink-0 text-sm text-ink-muted">{formatPrice(pr)}</span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div className="min-w-0 lg:col-span-2 empty:hidden">
        <ProSetupsBlock productSlug={product.slug} locale={locale} />
      </div>

      {related.length > 0 && (
        <div className="lg:col-span-2">
          <h2 className="mb-5 mt-2 font-display text-lg font-bold uppercase tracking-[0.04em]">
            {catalogUi.related[locale]}
          </h2>
          {racketCardsGrid(related, locale, media)}
        </div>
      )}

      {content && (
        <div className="lg:col-span-2">
          <ContentSections block={content} locale={locale} />
        </div>
      )}
    </div>
  );
}

/**
 * Плитки «Підкатегорії» над сіткою категорії та колекції. Головний вхід у хаби:
 * категорія → хаб → картка. На сторінці хаба поточна плитка підсвічена (aria-current).
 * Колекції без жодного видимого товару не показуємо — вони noindex і порожні.
 */
function SubcategoryChips({
  categorySlug,
  current,
  locale,
  media,
}: {
  categorySlug: string;
  current: string | null;
  locale: Locale;
  media: EntityMediaMap;
}) {
  const groups = surfaceGroups.filter(
    (g) => g.category === categorySlug && filterVisible(productsInGroup(g), media).length > 0,
  );
  if (groups.length === 0) return null;
  return (
    <nav aria-label={catalogUi.subcategories[locale]} className="-mt-3 mb-8">
      <ul className="flex flex-wrap gap-2">
        {groups.map((g) => {
          const active = g.slug === current;
          return (
            <li key={g.slug}>
              <Link
                href={`/${locale}/${g.category}/${g.slug}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex rounded-full border px-3.5 py-1.5 font-display text-xs font-bold uppercase tracking-[0.04em] transition-colors",
                  active
                    ? "border-accent/60 bg-accent/10 text-accent"
                    : "border-border-strong bg-white/[0.02] text-white/85 hover:border-accent/40 hover:text-accent",
                )}
              >
                {pickLocalized(g.name, locale)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * «Дивіться також» для колекцій: лінк на всю категорію + суміжні розділи.
 * Сусідні колекції тієї ж категорії сюди не дублюються — вони вже є плитками
 * «Підкатегорії» над сіткою (SubcategoryChips).
 */
const COLLECTION_LINKS: Record<string, { all: Localized; related: { label: Localized; path: string }[] }> = {
  osnovaniya: {
    all: { ua: "Усі основи Butterfly", ru: "Все основания Butterfly" },
    related: [
      { label: { ua: "Готові ракетки у зборі", ru: "Готовые ракетки в сборе" }, path: "/rakety" },
      { label: { ua: "Накладки Butterfly", ru: "Накладки Butterfly" }, path: "/nakladki" },
    ],
  },
  nakladki: {
    all: { ua: "Усі накладки Butterfly", ru: "Все накладки Butterfly" },
    related: [
      { label: { ua: "Основи Butterfly", ru: "Основания Butterfly" }, path: "/osnovaniya" },
      { label: { ua: "Готові ракетки у зборі", ru: "Готовые ракетки в сборе" }, path: "/rakety" },
      { label: { ua: "Клей для накладок", ru: "Клей для накладок" }, path: "/aksessuary/klei" },
    ],
  },
  odyag: {
    all: { ua: "Увесь одяг Butterfly", ru: "Вся одежда Butterfly" },
    related: [
      { label: { ua: "Взуття", ru: "Обувь" }, path: "/obuv" },
      { label: { ua: "Рушники", ru: "Полотенца" }, path: "/aksessuary/rushnyky" },
      { label: { ua: "Спортивні сумки", ru: "Спортивные сумки" }, path: "/chehly/sumky" },
    ],
  },
  aksessuary: {
    all: { ua: "Усі аксесуари Butterfly", ru: "Все аксессуары Butterfly" },
    related: [
      { label: { ua: "Чохли для ракеток", ru: "Чехлы для ракеток" }, path: "/chehly/chokhly" },
      { label: { ua: "Накладки Butterfly", ru: "Накладки Butterfly" }, path: "/nakladki" },
    ],
  },
  chehly: {
    all: { ua: "Усі чохли та сумки", ru: "Все чехлы и сумки" },
    related: [
      { label: { ua: "Аксесуари", ru: "Аксессуары" }, path: "/aksessuary" },
      { label: { ua: "Одяг Butterfly", ru: "Одежда Butterfly" }, path: "/odyag" },
    ],
  },
};

/** SEO-текст + FAQ + перелінковка для сторінок-колекцій (ALC/ZLC і підкатегорії-хаби). */
function SurfaceGroupSeo({ group, locale }: { group: SurfaceGroup; locale: Locale }) {
  const L = (ua: string, ru: string) => (locale === "ru" ? ru : ua);
  const h2 = "font-display text-lg font-bold uppercase tracking-[0.05em] text-ink sm:text-xl";
  const paras = pickLocalized(group.seoText, locale)
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  const faq = group.faq ?? [];
  const cfg = COLLECTION_LINKS[group.category];
  const links: { label: string; href: string }[] = cfg
    ? [
        { label: pickLocalized(cfg.all, locale), href: `/${locale}/${group.category}` },
        ...cfg.related.map((r) => ({ label: pickLocalized(r.label, locale), href: `/${locale}${r.path}` })),
      ]
    : [];

  return (
    <div className="mt-14 space-y-10 border-t border-border-subtle pt-10 sm:mt-16">
      {paras.length > 0 && (
        <section>
          <div className="max-w-[70ch] space-y-4">
            {paras.map((p, i) => (
              <p key={i} className="font-body text-[15px] leading-[1.75] text-white/80">
                {p}
              </p>
            ))}
          </div>
        </section>
      )}
      {faq.length > 0 && (
        <section>
          <h2 className={h2}>{L("Питання й відповіді", "Вопросы и ответы")}</h2>
          <div className="mt-5 divide-y divide-border-subtle overflow-hidden rounded-2xl border border-border-strong">
            {faq.map((f, i) => (
              <details key={i} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 font-body text-[15px] font-medium text-white/90 [&::-webkit-details-marker]:hidden">
                  <span>{pickLocalized(f.q, locale)}</span>
                  <span className="shrink-0 text-xl leading-none text-accent transition-transform duration-200 group-open:rotate-45">
                    +
                  </span>
                </summary>
                <div className="px-4 pb-4 font-body text-sm leading-[1.7] text-white/75">
                  {pickLocalized(f.a, locale)}
                </div>
              </details>
            ))}
          </div>
        </section>
      )}
      <section>
        <div className="mb-3 font-display text-xs font-bold uppercase tracking-[0.14em] text-ink-muted">
          {L("Дивіться також", "Смотрите также")}
        </div>
        <div className="flex flex-wrap gap-2.5">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="rounded-full border border-border-strong bg-white/[0.02] px-4 py-2 font-display text-xs font-bold uppercase tracking-[0.04em] text-white/85 transition-colors hover:border-accent/40 hover:text-accent"
            >
              {l.label}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
