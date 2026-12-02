// src/lib/catalog/routing.ts
// Резолвер ЧПУ каталога: один catch-all [locale]/[...segments] раскладывается в тип страницы.
// Категории / бренд-хаб / бренд×категория / товар — всё определяется по данным каталога.
import type { Locale } from "@/i18n/config";
import type {
  BladeClass,
  CatalogBrand,
  CatalogCategory,
  CatalogProduct,
  CatalogSeries,
  Gender,
  Localized,
  SurfaceType,
} from "@/types/catalog";
import {
  catalogSeries,
  getActiveBrands,
  getBrandBySlug,
  getCategoryBySlug,
  getIndexableCategories,
  getProductBySlug,
  getProductsByBrand,
  getProductsByBrandCategory,
  getProductsByCategory,
  getProductsBySeries,
  rubberFilters,
} from "@/data/catalog";
import { productIndexable } from "@/lib/catalog/indexability";
import { subcategoryHubs } from "@/data/catalog/hubs";

export function pickLocalized(value: Localized, locale: Locale): string {
  return value[locale];
}

/**
 * Серії, що мають ВЛАСНИЙ унікальний текст (content_blocks, entity_type='series').
 * Станом на 25.07.2026: tenergy 3738, dignics 2958, zyre 1697, glayzer 1531, rozena 1233 знаки.
 * Решта 9 серій (sriver, roundell, tackiness, feint, ilius, impartial, bryce, aibiss, flextra)
 * тексту не мають узагалі — це порожні лістинги на 123-268 знаків службової обгортки.
 *
 * ⚠️ Список СВІДОМО статичний, а не «select із content_blocks»: індексація — редакційне
 * рішення, а не автоматичний наслідок появи рядка в CMS. Написав текст новій серії → додай slug.
 */
const SERIES_WITH_CONTENT = new Set(["tenergy", "dignics", "glayzer", "rozena", "zyre"]);

/**
 * ЄДИНЕ правило індексації хаба серії — один власник істини для routing і sitemap.
 * Раніше поріг «>= 2 товари» жив окремо в обох файлах і розійшовся з реальністю:
 * у sitemap лежали 6 порожніх хабів (feint, tackiness, sriver, impartial, roundell, ilius),
 * а наповнені zyre (1697 знаків) і rozena (1233) були поза ним.
 *
 * Три умови, кожна закриває свій клас дефекту:
 *  1) < 2 товарів — хаб дублює саму картку й нічого не додає;
 *  2) slug серії збігається зі slug товару в тій самій категорії — хаб і картка бʼються
 *     за ОДИН запит (glayzer, rozena, sriver, roundell, aibiss, flextra);
 *  3) немає власного тексту — тонка сторінка під запит із нульовим попитом.
 *
 * Сторінка лишається доступною і FOLLOW — вага йде далі на картки, лінки в навігації живі.
 */
export function seriesIndexable(
  seriesSlug: string,
  categorySlug: string,
  productCount: number,
): boolean {
  if (productCount < 2) return false;
  const twin = getProductBySlug(seriesSlug);
  if (twin && twin.categorySlug === categorySlug) return false;
  return SERIES_WITH_CONTENT.has(seriesSlug);
}

/** Локализованная подпись значения фильтра (тип поверхности, уровень, цвет, бакеты). */
export function labelFor(key: string, value: string, locale: Locale): string {
  const def = rubberFilters.find((f) => f.key === key);
  const opt = def?.options.find((o) => o.value === value);
  return opt ? opt.label[locale] : value;
}

export type CatalogRoute =
  | { kind: "category"; category: CatalogCategory; products: CatalogProduct[]; index: boolean }
  | {
      kind: "brand";
      brand: CatalogBrand;
      categories: CatalogCategory[];
      products: CatalogProduct[];
      index: boolean;
    }
  | {
      kind: "brandCategory";
      brand: CatalogBrand;
      category: CatalogCategory;
      products: CatalogProduct[];
      index: boolean;
    }
  | {
      kind: "series";
      category: CatalogCategory;
      series: CatalogSeries;
      products: CatalogProduct[];
      index: boolean;
    }
  | {
      kind: "surfaceGroup";
      category: CatalogCategory;
      group: SurfaceGroup;
      products: CatalogProduct[];
      index: boolean;
    }
  | {
      kind: "product";
      brand: CatalogBrand;
      category: CatalogCategory;
      product: CatalogProduct;
      index: boolean;
    };

/**
 * Колекція /{category}/{slug} — окрема індексовна сторінка зі своїм текстом і FAQ.
 *
 * Спершу це були лише групи основ за волокном (ALC/ZLC, поле surfaces). Тепер той самий
 * механізм обслуговує й підкатегорії-хаби (data/catalog/hubs.ts): атакуючі основи, довгі
 * шипи, футболки, клеї, чохли… Склад колекції задає ОДНЕ з полів-критеріїв нижче;
 * товар входить, якщо він із тієї ж категорії й збігся з критерієм (див. inGroup).
 */
export type SurfaceGroup = {
  slug: string;
  category: string;
  /** Волокно основи (base.surface): ALC/ZLC. Колекції з цим полем — «Основи за волокном». */
  surfaces?: string[];
  /** Клас основи (base.bladeClass): атакуючі / універсальні. */
  bladeClasses?: BladeClass[];
  /** Тип поверхні накладки: довгі / короткі шипи. */
  surfaceTypes?: SurfaceType[];
  /** Тип екіпірування (gear.gearType): футболки, клеї, чохли… */
  gearTypes?: string[];
  /** Стать (gear.gender): «Жіночий одяг» збирає Lady-моделі всіх типів одразу. */
  genders?: Gender[];
  name: Localized;
  h1: Localized;
  title: Localized;
  metaDescription: Localized;
  intro: Localized;
  seoText: Localized;
  faq: { q: Localized; a: Localized }[];
};

/** Групи основ за волокном — найстарші колекції (/osnovaniya/alc, /zlc). */
const fiberGroups: SurfaceGroup[] = [
  {
    slug: "alc",
    category: "osnovaniya",
    surfaces: ["alc", "super-alc"],
    name: { ua: "Основи ALC", ru: "Основания ALC" },
    h1: { ua: "Основи Butterfly ALC", ru: "Основания Butterfly ALC" },
    title: {
      ua: "Основи Butterfly ALC — купити в Україні | TTMAX",
      ru: "Основания Butterfly ALC — купить в Украине | TTMAX",
    },
    metaDescription: {
      ua: "Основи Butterfly з арилат-карбоном (ALC): Viscaria, Timo Boll ALC, Harimoto ALC. Баланс швидкості та контролю для атаки. Гарантія, доставка по Україні.",
      ru: "Основания Butterfly с арилат-карбоном (ALC): Viscaria, Timo Boll ALC, Harimoto ALC. Баланс скорости и контроля для атаки. Гарантия, доставка по Украине.",
    },
    intro: {
      ua: "Основи ALC (арилат-карбон) — золотий стандарт для атакувальної гри: швидкість плюс контроль. Серед моделей Butterfly: Viscaria, Timo Boll ALC, Harimoto Tomokazu ALC.",
      ru: "Основания ALC (арилат-карбон) — золотой стандарт для атакующей игры: скорость плюс контроль. Среди моделей Butterfly: Viscaria, Timo Boll ALC, Harimoto Tomokazu ALC.",
    },
    seoText: {
      ua: "Основи з арилат-карбоновим шаром (ALC) — найпопулярніший вибір серед атакувальних гравців усіх рівнів. Карбоновий прошарок додає швидкості та збільшує «солодку зону», зберігаючи природний контроль дерева, тож ракетка прощає неточні удари й лишається передбачуваною.\nУ лінійці Butterfly до ALC належать Viscaria, Timo Boll ALC і Harimoto Tomokazu ALC — універсальні основи під топспін-гру біля столу та з середньої дистанції. Для них чудово підходять накладки Tenergy 05 і Dignics 05.\nНе хочете збирати самостійно — оберіть готову ракетку у зборі: ми наклеїмо й обріжемо безкоштовно.",
      ru: "Основания с арилат-карбоновым слоем (ALC) — самый популярный выбор среди атакующих игроков всех уровней. Карбоновый слой добавляет скорости и увеличивает «зону комфорта», сохраняя естественный контроль дерева, поэтому ракетка прощает неточные удары и остаётся предсказуемой.\nВ линейке Butterfly к ALC относятся Viscaria, Timo Boll ALC и Harimoto Tomokazu ALC — универсальные основания под топспин-игру у стола и со средней дистанции. К ним отлично подходят накладки Tenergy 05 и Dignics 05.\nНе хотите собирать самостоятельно — выберите готовую ракетку в сборе: мы наклеим и обрежем бесплатно.",
    },
    faq: [
      { q: { ua: "Що таке основа ALC?", ru: "Что такое основание ALC?" }, a: { ua: "ALC — це шар арилат-карбону в конструкції основи. Він додає швидкості та збільшує «солодку зону», зберігаючи контроль дерева. Універсальний вибір для атаки топспіном.", ru: "ALC — это слой арилат-карбона в конструкции основания. Он добавляет скорости и увеличивает «зону комфорта», сохраняя контроль дерева. Универсальный выбор для атаки топспином." } },
      { q: { ua: "ALC чи ZLC — що обрати?", ru: "ALC или ZLC — что выбрать?" }, a: { ua: "ALC — баланс швидкості й контролю, підходить більшості гравців. ZLC за швидкістю майже така сама (Timo Boll ZLC 11,7 проти 11,8 у Viscaria), але жорсткіша за відчуттям — для досвідчених силовиків. Початківцям і універсалам краще ALC.", ru: "ALC — баланс скорости и контроля, подходит большинству игроков. ZLC по скорости почти такая же (Timo Boll ZLC 11,7 против 11,8 у Viscaria), но жёстче по ощущению — для опытных силовиков. Новичкам и универсалам лучше ALC." } },
      { q: { ua: "Яку накладку поставити на ALC-основу?", ru: "Какую накладку поставить на ALC-основание?" }, a: { ua: "Найкраще підходять Tenergy 05 і Dignics 05 — вони розкривають швидкість та обертання ALC. Можна замовити готову ракетку у зборі.", ru: "Лучше всего подходят Tenergy 05 и Dignics 05 — они раскрывают скорость и вращение ALC. Можно заказать готовую ракетку в сборе." } },
      { q: { ua: "Для якого рівня підходять ALC-основи?", ru: "Для какого уровня подходят ALC-основания?" }, a: { ua: "Від упевненого аматора до професіонала. Viscaria й Timo Boll ALC — одні з найпопулярніших основ у світовому тенісі.", ru: "От уверенного любителя до профессионала. Viscaria и Timo Boll ALC — одни из самых популярных оснований в мировом теннисе." } },
    ],
  },
  {
    slug: "zlc",
    category: "osnovaniya",
    surfaces: ["zlc", "super-zlc"],
    name: { ua: "Основи ZLC", ru: "Основания ZLC" },
    h1: { ua: "Основи Butterfly ZLC", ru: "Основания Butterfly ZLC" },
    title: {
      ua: "Основи Butterfly ZLC — купити в Україні | TTMAX",
      ru: "Основания Butterfly ZLC — купить в Украине | TTMAX",
    },
    metaDescription: {
      ua: "Основи Butterfly з ZL-карбоном (ZLC): Timo Boll ZLC, Fan Zhendong ZLC, Apolonia ZLC, Super ZLC. Жорсткий чіткий удар першим темпом. Гарантія, доставка.",
      ru: "Основания Butterfly с ZL-карбоном (ZLC): Timo Boll ZLC, Fan Zhendong ZLC, Apolonia ZLC, Super ZLC. Жёсткий чёткий удар первым темпом. Гарантия, доставка.",
    },
    intro: {
      ua: "Основи ZLC (ZL-карбон) — за швидкістю близькі до ALC, але жорсткіші за відчуттям, для потужної гри першим темпом. Серед моделей: Timo Boll ZLC, Fan Zhendong ZLC, Apolonia ZLC, Super ZLC.",
      ru: "Основания ZLC (ZL-карбон) — по скорости близки к ALC, но жёстче по ощущению, для мощной игры первым темпом. Среди моделей: Timo Boll ZLC, Fan Zhendong ZLC, Apolonia ZLC, Super ZLC.",
    },
    seoText: {
      ua: "Основи з ZL-карбоном (ZLC) — карбоном, сплетеним із ZL-волокном. За офіційними числами Butterfly outer-ZLC майже така ж швидка, як outer-ALC, але жорсткіша за відчуттям: вібрація 10,8 проти 10,3. Чіткий удар цінують гравці силового стилю та гри першим темпом.\nСеред моделей Butterfly — Timo Boll ZLC, Fan Zhendong ZLC, Zhang Jike ZLC і м'якші inner-версії Apolonia ZLC та Innerforce Layer ZLC. ZLC вимагає трохи більше контролю від гравця, тому її частіше обирають досвідчені спортсмени. Оптимальні накладки — Dignics 05 або Dignics 09C.\nЯкщо вагаєтесь між ALC і ZLC, почніть з ALC. А готову зв'язку завжди можна замовити зібраною — з безкоштовним поклеюванням і обрізанням.",
      ru: "Основания с ZL-карбоном (ZLC) — карбоном, сплетённым с ZL-волокном. По официальным числам Butterfly outer-ZLC почти так же быстра, как outer-ALC, но жёстче по ощущению: вибрация 10,8 против 10,3. Чёткий удар ценят игроки силового стиля и игры первым темпом.\nСреди моделей Butterfly — Timo Boll ZLC, Fan Zhendong ZLC, Zhang Jike ZLC и более мягкие inner-версии Apolonia ZLC и Innerforce Layer ZLC. ZLC требует чуть больше контроля от игрока, поэтому её чаще выбирают опытные спортсмены. Оптимальные накладки — Dignics 05 или Dignics 09C.\nЕсли сомневаетесь между ALC и ZLC, начните с ALC. А готовую связку всегда можно заказать собранной — с бесплатной поклейкой и обрезкой.",
    },
    faq: [
      { q: { ua: "Чим ZLC відрізняється від ALC?", ru: "Чем ZLC отличается от ALC?" }, a: { ua: "За швидкістю майже рівні (Timo Boll ZLC 11,7, Viscaria 11,8), але ZLC жорсткіша за відчуттям: вібрація 10,8 проти 10,3. ALC м'якша й контрольованіша. ZLC — для силової гри першим темпом.", ru: "По скорости почти равны (Timo Boll ZLC 11,7, Viscaria 11,8), но ZLC жёстче по ощущению: вибрация 10,8 против 10,3. ALC мягче и контролируемее. ZLC — для силовой игры первым темпом." } },
      { q: { ua: "Кому підходить основа ZLC?", ru: "Кому подходит основание ZLC?" }, a: { ua: "Досвідченим гравцям агресивного атакувального стилю, які грають швидко й близько до столу. Початківцям краще почати з ALC або дерева.", ru: "Опытным игрокам агрессивного атакующего стиля, которые играют быстро и близко к столу. Новичкам лучше начать с ALC или дерева." } },
      { q: { ua: "Яку накладку обрати для ZLC?", ru: "Какую накладку выбрать для ZLC?" }, a: { ua: "Dignics 05 або Dignics 09C — вони збалансують швидкість ZLC обертанням і контролем. Доступні й готові ракетки у зборі.", ru: "Dignics 05 или Dignics 09C — они сбалансируют скорость ZLC вращением и контролем. Доступны и готовые ракетки в сборе." } },
      { q: { ua: "ZLC складніша в керуванні?", ru: "ZLC сложнее в управлении?" }, a: { ua: "Так, через жорсткість вона вимагає кращої техніки й контролю. Якщо вагаєтесь — почніть з ALC, а до ZLC перейдете згодом.", ru: "Да, из-за жёсткости она требует лучшей техники и контроля. Если сомневаетесь — начните с ALC, а к ZLC перейдёте позже." } },
    ],
  },
];

/**
 * Усі колекції сайту: групи за волокном + підкатегорії-хаби. Порядок = порядок плиток
 * «Підкатегорії» на сторінці категорії.
 */
export const surfaceGroups: SurfaceGroup[] = [...fiberGroups, ...subcategoryHubs];

export const findSurfaceGroup = (slug: string): SurfaceGroup | undefined =>
  surfaceGroups.find((g) => g.slug === slug);

/** Група за волокном (ALC/ZLC) — на бренд-хабі вони йдуть окремим блоком «Основи за волокном». */
export const isFiberGroup = (g: SurfaceGroup): boolean => Boolean(g.surfaces?.length);

/**
 * Чи входить товар у колекцію. ЄДИНЕ правило складу — його читають routing (сторінка),
 * catalogStaticParams (пререндер) і sitemap.ts, тож склад у трьох місцях не розійдеться.
 */
export function inGroup(p: CatalogProduct, g: SurfaceGroup): boolean {
  if (p.categorySlug !== g.category) return false;
  if (g.surfaces?.includes(p.base?.surface ?? "")) return true;
  if (p.base && g.bladeClasses?.includes(p.base.bladeClass)) return true;
  if (p.surfaceType && g.surfaceTypes?.includes(p.surfaceType)) return true;
  if (p.gear && g.gearTypes?.includes(p.gear.gearType)) return true;
  if (p.gear?.gender && g.genders?.includes(p.gear.gender)) return true;
  return false;
}

export const productsInGroup = (g: SurfaceGroup): CatalogProduct[] =>
  getProductsByCategory(g.category).filter((p) => inGroup(p, g));

function activeBrand(slug: string): CatalogBrand | undefined {
  const b = getBrandBySlug(slug);
  return b && b.isActive ? b : undefined;
}

/** Раскладывает массив сегментов URL в конкретную страницу каталога (или null → 404). */
export function resolveSegments(segments: string[]): CatalogRoute | null {
  // /{slug} — бренд-хаб или категория
  if (segments.length === 1) {
    const a = segments[0];
    if (!a) return null;

    const brand = activeBrand(a);
    if (brand) {
      const products = getProductsByBrand(brand.slug);
      const categories = getIndexableCategories().filter(
        (c) => getProductsByBrandCategory(brand.slug, c.slug).length > 0,
      );
      return { kind: "brand", brand, categories, products, index: products.length > 0 };
    }

    const category = getCategoryBySlug(a);
    if (category) {
      const products = getProductsByCategory(category.slug);
      return { kind: "category", category, products, index: products.length > 0 };
    }
    return null;
  }

  // /{brand}/{category} — бренд×категория; або /{category}/{series} — хаб серії
  if (segments.length === 2) {
    const a = segments[0];
    const b = segments[1];
    if (!a || !b) return null;

    const brand = activeBrand(a);
    const category = getCategoryBySlug(b);
    if (brand && category) {
      const products = getProductsByBrandCategory(brand.slug, category.slug);
      // ⚠️ index: false СВІДОМО. Каталог однобрендовий (100% товарів butterfly), тому
      // /butterfly/{cat} містить РІВНО той самий набір товарів, що й /{cat} — це 1:1 дубль
      // money-категорії, без власного попиту й з утричі тоншим текстом. Сторінка лишається
      // доступною (follow), але з індексу виходить, щоб не конкурувати з /{cat}.
      // НЕ плутати з гілкою `category` вище — вона має лишатися index.
      return { kind: "brandCategory", brand, category, products, index: false };
    }

    // /{category}/{series} — напр. /nakladki/dignics
    const cat = getCategoryBySlug(a);
    const series = catalogSeries.find((s) => s.slug === b);
    if (cat && series) {
      const products = getProductsBySeries(series.slug).filter((p) => p.categorySlug === cat.slug);
      // Правило індексації — у seriesIndexable (спільне з sitemap.ts), див. коментар там.
      return {
        kind: "series",
        category: cat,
        series,
        products,
        index: seriesIndexable(series.slug, cat.slug, products.length),
      };
    }
    // /{category}/{surface-group} — напр. /osnovaniya/alc, /osnovaniya/zlc
    const sg = findSurfaceGroup(b);
    if (cat && sg && sg.category === cat.slug) {
      const sgProducts = productsInGroup(sg);
      return {
        kind: "surfaceGroup",
        category: cat,
        group: sg,
        products: sgProducts,
        index: sgProducts.length > 0,
      };
    }
    return null;
  }

  // /{brand}/{category}/{product} — карточка товара
  if (segments.length === 3) {
    const a = segments[0];
    const b = segments[1];
    const c = segments[2];
    if (!a || !b || !c) return null;

    const brand = activeBrand(a);
    const category = getCategoryBySlug(b);
    const product = getProductBySlug(c);
    if (
      brand &&
      category &&
      product &&
      product.brandSlug === brand.slug &&
      product.categorySlug === category.slug
    ) {
      // Правило індексації картки винесено в productIndexable() — воно спільне з sitemap.ts,
      // щоб два місця не розійшлися (див. коментар у indexability.ts).
      return { kind: "product", brand, category, product, index: productIndexable(product) };
    }
    return null;
  }

  return null;
}

/** Все статические пути каталога для generateStaticParams (без локали — её даёт [locale]). */
export function catalogStaticParams(): { segments: string[] }[] {
  const params: { segments: string[] }[] = [];

  // Категории (все индексируемые — для навигации; пустые получат noindex в метаданных).
  for (const c of getIndexableCategories()) params.push({ segments: [c.slug] });

  // Активные бренды с товарами: хаб + бренд×категория + товары.
  for (const brand of getActiveBrands()) {
    const brandProducts = getProductsByBrand(brand.slug);
    if (brandProducts.length === 0) continue;

    params.push({ segments: [brand.slug] });

    for (const c of getIndexableCategories()) {
      if (getProductsByBrandCategory(brand.slug, c.slug).length > 0) {
        params.push({ segments: [brand.slug, c.slug] });
      }
    }
    /**
     * ⚠️ КАРТКИ ТОВАРІВ СВІДОМО НЕ ПРЕРЕНДЕРИМО — рендеряться при першому заході (dynamicParams
     * = true у page.tsx), далі кешуються ISR, як і раніше. Через ліміт Deployment Storage.
     *
     * 1040 карток — це 346 МБ із ~390 МБ кожної збірки (89%). Vercel зберігає до 20 останніх
     * продакшн-деплоїв незалежно від retention-політики → стеля ~8 ГБ при ліміті Hobby 10 ГБ,
     * і 11.09 сховище впиралось у 100%. Без карток збірка ~45 МБ.
     *
     * Чому це НЕ додає ISR-записів: у кожного деплою свій порожній ISR-кеш, і графік Writes
     * показав, що після кожного деплою краулери й так переписують кожну картку заново.
     * Ціна — перший захід на картку після деплою рендериться на льоту (~0,5–1 с), зазвичай це бот.
     *
     * Категорії, серії, бренди лишаються в пререндері: вони важкі за даними, їх мало, і на
     * них приходять люди з пошуку.
     */
  }

  // Хаби серій з товарами: /{category}/{series}
  for (const s of catalogSeries) {
    const prods = getProductsBySeries(s.slug);
    const cat = prods[0]?.categorySlug;
    if (cat) params.push({ segments: [cat, s.slug] });
  }

  // Колекції: групи основ за волокном (/osnovaniya/alc) і підкатегорії-хаби (/odyag/futbolky).
  for (const g of surfaceGroups) {
    if (productsInGroup(g).length > 0) params.push({ segments: [g.category, g.slug] });
  }

  return params;
}

/* ---------- SEO-тексты по типу страницы ---------- */

/** Поріг довжини <title>: далі Google ріже сніпет. */
const TITLE_CAP = 60;

export function routeTitle(route: CatalogRoute, locale: Locale): string {
  switch (route.kind) {
    case "category":
      return pickLocalized(route.category.title, locale);
    case "brand":
      return pickLocalized(route.brand.title, locale);
    case "brandCategory": {
      const cat = pickLocalized(route.category.name, locale);
      const tail = locale === "ua" ? "купити в Україні" : "купить в Украине";
      return `${cat} ${route.brand.name} — ${tail} | TTMAX`;
    }
    case "series": {
      // Було «Bryce — купити в Україні | TTMAX»: гола назва серії без жодного ключа —
      // такий title не відповідає жодному запиту. Додаємо категорійний іменник і бренд.
      const cat = pickLocalized(route.category.name, locale);
      const tail = locale === "ua" ? "купити в Україні" : "купить в Украине";
      return `${cat} Butterfly ${route.series.name} — ${tail} | TTMAX`;
    }
    case "surfaceGroup":
      return pickLocalized(route.group.title, locale);
    case "product": {
      const t = pickLocalized(route.product.title, locale);
      // Google ріже title ~60 символів. 5 найдовших моделей (Tackiness Chop II, Challenger
      // Attack, Bryce High Speed, Tenergy 05 Hard, Tackiness Drive) вилазять на 61–63 —
      // у них відкидаємо гео-хвіст: модель і «купити» важливіші за «в Україні».
      if (t.length <= TITLE_CAP) return t;
      // 1) гео-хвіст: модель і «купити» важливіші за «в Україні»
      const short = t.replace(locale === "ua" ? " в Україні" : " в Украине", "");
      if (short.length <= TITLE_CAP) return short;

      // ⚠️ 2) У 4 моделей сама лише назва займає ~58 символів
      // (Harimoto Tomokazu Innerforce Super ZLC, Dimitrij Ovtcharov Innerforce ALC).
      // Попередня версія відкидала спершу гео-хвіст, потім бренд — і давала гірший
      // результат, ніж вихідний: «…Super ZLC — купить» (обрубок без «в Украине»)
      // при все ще 67 символах. Тобто ми і зіпсували фразу, і в поріг не влізли.
      // Тепер, якщо навіть без гео-хвоста не влазимо, чесніше віддати саму назву
      // товару без комерційного хвоста взагалі: модель ціла, обрубка немає,
      // а Google усе одно покаже приблизно 60 символів.
      const nameOnly = short.replace(
        locale === "ua" ? /\s*—\s*купити.*$/ : /\s*—\s*купить.*$/,
        "",
      );
      if (nameOnly.length < short.length) return nameOnly;
      // 2) у 5 моделей сама назва займає ~58 символів (Harimoto Tomokazu Innerforce Super ZLC) —
      // жоден варіант у 60 не влазить. Знімаємо бренд-суфікс: Google його однаково ріже,
      // а назва моделі (те, під що сторінка ранжується) лишається цілою.
      return short.replace(" | TTMAX", "");
    }
  }
}

export function routeDescription(route: CatalogRoute, locale: Locale): string {
  switch (route.kind) {
    case "category":
      return pickLocalized(route.category.metaDescription, locale);
    case "brand":
      return pickLocalized(route.brand.description, locale);
    case "brandCategory": {
      const cat = pickLocalized(route.category.name, locale).toLowerCase();
      return locale === "ua"
        ? `${route.brand.name}: ${cat} для настільного тенісу. Офіційний товар, гарантія, доставка по Україні.`
        : `${route.brand.name}: ${cat} для настольного тенниса. Официальный товар, гарантия, доставка по Украине.`;
    }
    case "series": {
      const cat = pickLocalized(route.category.name, locale).toLowerCase();
      return locale === "ua"
        ? `Серія ${route.series.name}: ${cat} для настільного тенісу. Офіційний товар, гарантія, доставка по Україні.`
        : `Серия ${route.series.name}: ${cat} для настольного тенниса. Официальный товар, гарантия, доставка по Украине.`;
    }
    case "surfaceGroup":
      return pickLocalized(route.group.metaDescription, locale);
    case "product":
      if (route.product.description) return pickLocalized(route.product.description, locale);
      return locale === "ua"
        ? `Купити ${route.product.name.ua} в Україні. Характеристики, ціна, відгуки. Гарантія, доставка.`
        : `Купить ${route.product.name.ru} в Украине. Характеристики, цена, отзывы. Гарантия, доставка.`;
  }
}

export function routeH1(route: CatalogRoute, locale: Locale): string {
  switch (route.kind) {
    case "category":
      return pickLocalized(route.category.h1, locale);
    case "brand":
      return route.brand.h1 ? pickLocalized(route.brand.h1, locale) : route.brand.name;
    case "brandCategory":
      return `${pickLocalized(route.category.name, locale)} ${route.brand.name}`;
    case "series":
      return `${pickLocalized(route.category.name, locale)} ${route.series.name}`;
    case "surfaceGroup":
      return pickLocalized(route.group.h1, locale);
    case "product":
      return pickLocalized(route.product.name, locale);
  }
}

/** Хлебные крошки (path без локали; локаль добавляет компонент ссылки). */
export function catalogBreadcrumbs(
  route: CatalogRoute,
  locale: Locale,
): { name: string; path: string }[] {
  const home = { name: locale === "ua" ? "Головна" : "Главная", path: "/" };
  switch (route.kind) {
    case "category":
      return [
        home,
        { name: pickLocalized(route.category.name, locale), path: `/${route.category.slug}` },
      ];
    case "brand":
      return [home, { name: route.brand.name, path: `/${route.brand.slug}` }];
    case "brandCategory":
      return [
        home,
        { name: route.brand.name, path: `/${route.brand.slug}` },
        {
          name: pickLocalized(route.category.name, locale),
          path: `/${route.brand.slug}/${route.category.slug}`,
        },
      ];
    case "series":
      return [
        home,
        {
          name: pickLocalized(route.category.name, locale),
          path: `/${route.category.slug}`,
        },
        {
          name: route.series.name,
          path: `/${route.category.slug}/${route.series.slug}`,
        },
      ];
    case "surfaceGroup":
      return [
        home,
        {
          name: pickLocalized(route.category.name, locale),
          path: `/${route.category.slug}`,
        },
        {
          name: pickLocalized(route.group.name, locale),
          path: `/${route.category.slug}/${route.group.slug}`,
        },
      ];
    case "product":
      // Крихти ведуть у КАТЕГОРІЮ, а не в бренд-дубль. Було home → /butterfly →
      // /butterfly/{cat} → картка, тобто всі 424 картки × 2 локалі лили внутрішню вагу
      // в /butterfly/{cat} (85 донорів) замість money-категорії /{cat} (6 донорів) —
      // при склейці дублів Google цілком міг лишити тоншу сторінку.
      return [
        home,
        {
          name: pickLocalized(route.category.name, locale),
          path: `/${route.category.slug}`,
        },
        {
          name: pickLocalized(route.product.name, locale),
          path: `/${route.product.brandSlug}/${route.product.categorySlug}/${route.product.slug}`,
        },
      ];
  }
}

/** UI-подписи каталога (чтобы не трогать i18n/messages). */
export const catalogUi = {
  from: { ua: "від", ru: "от" },
  uah: { ua: "грн", ru: "грн" },
  priceOnRequest: { ua: "Ціна за запитом", ru: "Цена по запросу" },
  specs: { ua: "Характеристики", ru: "Характеристики" },
  speed: { ua: "Швидкість", ru: "Скорость" },
  spin: { ua: "Обертання", ru: "Вращение" },
  arc: { ua: "Дуга", ru: "Дуга" },
  hardness: { ua: "Жорсткість губки", ru: "Жёсткость губки" },
  surface: { ua: "Тип поверхні", ru: "Тип поверхности" },
  level: { ua: "Рівень", ru: "Уровень" },
  colors: { ua: "Колір", ru: "Цвет" },
  thickness: { ua: "Товщина, мм", ru: "Толщина, мм" },
  emptySoon: { ua: "Товари скоро з'являться", ru: "Товары скоро появятся" },
  related: { ua: "Схожі товари", ru: "Похожие товары" },
  chooseInStep3: {
    ua: "Вибір варіанта та кошик — на наступному кроці",
    ru: "Выбор варианта и корзина — на следующем шаге",
  },
  brandCategories: { ua: "Категорії", ru: "Категории" },
  brandSeries: { ua: "Серії накладок", ru: "Серии накладок" },
  brandSurfaces: { ua: "Основи за волокном", ru: "Основания по волокну" },
  brandCollections: { ua: "Підкатегорії", ru: "Подкатегории" },
  subcategories: { ua: "Підкатегорії", ru: "Подкатегории" },
} satisfies Record<string, Localized>;
