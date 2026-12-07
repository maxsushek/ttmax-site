// src/types/catalog.ts
// Типы КАТАЛОГА (товарные страницы, фильтры, SEO). Вынесены отдельно от src/types/index.ts,
// где живёт showcase-модель (Product/Brand/Category) для главной + корзины + админки.
// Имена намеренно с префиксом Catalog*, чтобы не конфликтовать с существующими типами.
import type { Locale } from "@/i18n/config";

/** Строка с переводами под все локали проекта (сейчас uk + ru). */
export type Localized = Record<Locale, string>;

/** Тип поверхности накладки (slug — для фильтров и ЧПУ-срезов). */
export type SurfaceType = "gladka" | "korotki-shypy" | "dovgi-shypy" | "antyspin";

/** Стиль/подтип. Для гладких — игровой характер; для шипов/анти — совпадает с типом поверхности. */
export type PlayStyle =
  | "tenzor"
  | "gibrid"
  | "lipka"
  | "klasyka"
  | "korotki-shypy"
  | "dovgi-shypy"
  | "antyspin";

export type Hardness = "soft" | "medium" | "hard";
export type Rating = "control" | "medium" | "high" | "very-high";
export type Level = "beginner" | "amateur" | "advanced" | "pro" | "special";
export type Color = "black" | "red";

/** Числовые рейтинги Butterfly (для витрины-характеристик) + бакеты (для фильтров). */
export interface RubberSpecs {
  speed?: number;
  spin?: number;
  arc?: number;
  hardnessDeg?: number;
  hardnessBucket?: Hardness;
  speedBucket?: Rating;
  spinBucket?: Rating;
}

/** Покупаемый вариант = товар × толщина × цвет. price/inStock — из прайса (или Supabase). */
export interface CatalogVariant {
  /** "1.7" | "1.9" | "2.1" | "2.5" | "2.7" | "MAX" | "OX" | "1.1" | "1.3" | "1.5" */
  thickness: string;
  color: Color;
  sku?: string;
  /** Цена в гривнах. */
  price?: number;
  inStock?: boolean;
}

export interface CatalogImage {
  /** Cloudinary public_id (предпочтительно) ИЛИ абсолютный URL. */
  publicId?: string;
  url?: string;
  alt?: Localized;
  isPrimary?: boolean;
}

export interface CatalogProduct {
  id: string;
  /** ЧПУ-slug без бренда: "dignics-09c". */
  slug: string;
  brandSlug: string;
  /** Серия: "dignics" | "tenergy" | ... */
  seriesSlug: string;
  /** Категория: "nakladki" | "osnovaniya" | ... */
  categorySlug: string;
  /** Полное модельное имя: "Dignics 09C". */
  model: string;
  name: Localized;
  /** <title> страницы (шаблон ТЗ). */
  title: Localized;
  /** meta description (опционально, заполняется позже). */
  description?: Localized;
  /** Тип поверхні — лише для накладок (kind: "rubber"). */
  surfaceType?: SurfaceType;
  /** Ігровий стиль — лише для накладок. */
  playStyle?: PlayStyle;
  level: Level;
  specs: RubberSpecs;
  /** Вид товару. За замовчуванням — накладка. */
  kind?: "rubber" | "base" | "gear" | "racket";
  /** Базова ціна (основи/екіпірування мають єдину ціну; накладки — ціну за варіантами). */
  priceFrom?: number;
  /** Наявність на рівні товару (для основ/екіпірування). */
  inStock?: boolean;
  /**
   * Під замовлення, а не зі складу (lib/catalog/on-order.ts). Тоді priceFrom — МІНІМАЛЬНА ціна
   * («від»), остаточну називає менеджер, а inStock: false означає не «немає в наявності»,
   * а «приймаємо заявку». source — звідки веземо (підпис на картці). lot — опис конкретного
   * лота, коли везти будемо саме його («новий екземпляр, ручка FL, 91 г»), а не будь-який.
   */
  onOrder?: { source: "japan-auction"; lot?: Localized };
  /** Характеристики основи (лише для kind: "base"). */
  base?: BaseSpec;
  /** Характеристики екіпірування: одяг, взуття, м'ячі, аксесуари (kind: "gear"). */
  gear?: GearSpec;
  /** Склад збірної ракетки (для kind: "racket"): slug основи + накладок FH/BH. */
  combo?: { blade: string; fh: string; bh: string };
  thicknessOptions: string[];
  colors: Color[];
  /** Развёртка вариантов (толщина × цвет). */
  variants: CatalogVariant[];
  images: CatalogImage[];
  targetKeyword?: string;
  searchVolume?: number;
  /** Приоритет публикации: 1 — сразу, 2 — далее, 3 — полнота. */
  priority: 1 | 2 | 3;
  /** Slug'и сопутствующих/похожих для «з цим купують» / «схожі». */
  crossSell?: string[];
  /**
   * SEO-блоки під карткою (h2 + абзаци + контекстні лінки в каталог).
   * Для сторінок, що працюють як точка входу з пошуку й мають передавати вагу далі.
   * НЕ конфліктує з CMS: content_blocks рендерить свої intro/sections окремо.
   */
  seoBlocks?: {
    h: Localized;
    /** Абзаци по локалях (як BlogSection.p), а не масив Localized. */
    p: Record<Locale, string[]>;
    links?: { label: Localized; href: string }[];
  }[];
  /**
   * FAQ картки для товарів БЕЗ експертного блоку (екіпірування). Показується під seoBlocks
   * і йде у FAQPage-розмітку — та сама черговість, що й у expert.faq: CMS-FAQ, якщо задано,
   * перекриває обидва. Відповіді — лише з даних виробника й каталогу.
   */
  faq?: { q: Localized; a: Localized }[];
  /** «Дивіться також» під експертним блоком картки: хаб і суміжні розділи (gearCopy.ts). */
  related?: { label: Localized; href: string }[];
}

export interface CatalogBrand {
  slug: string;
  name: string;
  /** H1 бренд-хаба; без нього — голе імʼя бренду. */
  h1?: Localized;
  title: Localized;
  description: Localized;
  intro?: Localized;
  logo?: string;
  isActive: boolean;
  /** Країна бренду — рядок «Країна бренду» в характеристиках картки, у фіді Merchant і в розмітці. */
  country?: Localized;
  /**
   * Бренд як сутність у розмітці: вузол Brand з постійним @id у графі сайту (lib/seo/jsonld.ts).
   * Без нього бренд у розмітці — голе імʼя, яке машина не відрізнить від інших «Butterfly».
   */
  entity?: {
    /** Офіційний сайт бренду. */
    url: string;
    /** Логотип бренду (абсолютний URL). */
    logo?: string;
    /** Інші написання, зокрема кирилицею. */
    alternateName?: string[];
    /** Одна фраза: що це за бренд. Факти — лише з офіційного сайту чи Вікіпедії. */
    description: Localized;
    /** Ті самі сутності деінде: Wikidata, Вікіпедія, сайти виробника. */
    sameAs: string[];
  };
}

export interface CatalogSeries {
  slug: string;
  brandSlug: string;
  name: string;
}

export interface CatalogCategory {
  slug: string;
  parentSlug?: string;
  name: Localized;
  h1: Localized;
  title: Localized;
  metaDescription: Localized;
  intro?: Localized;
  seoText?: Localized;
  faq?: { q: Localized; a: Localized }[];
  isIndexable: boolean;
  sort: number;
}

export interface FilterOption {
  value: string;
  label: Localized;
}

export interface FilterDef {
  /** surfaceType | playStyle | series | thickness | hardnessBucket | speedBucket | spinBucket | level | color */
  key: string;
  label: Localized;
  type: "single" | "multi" | "range";
  options: FilterOption[];
  /** Допустим ли индексируемый ЧПУ-срез (бренд×категория, серия и т.п.). */
  facetIndexable: boolean;
}

/* ---------- Основания (blades) ---------- */

/** Клас основи за швидкістю/контролем. */
export type BladeClass = "all" | "all-plus" | "off-minus" | "off" | "off-plus" | "def";

/** Тип конструкції/волокна основи. */
export type BladeSurface =
  | "wood"
  | "alc"
  | "super-alc"
  | "zlc"
  | "super-zlc"
  | "zlf"
  | "t5000"
  | "cnf"
  | "caf"
  | "carbon";

/** Тип ручки. FL — конічна, ST — пряма, AN — анатомічна, CS — китайське перо. */
export type Handle = "fl" | "st" | "an" | "cs";

/** Характеристики основи (для kind: "base"). */
export interface BaseSpec {
  bladeClass: BladeClass;
  surface: BladeSurface;
  /** Кількість шарів: "5", "7", "5+2" тощо. */
  plies?: string;
  /** Приблизна вага, г. */
  weightG?: number;
  /** Середня вага — діапазон з одиницею, напр. "86–90 г". */
  weight?: string;
  /** Розташування карбон-шару: "outer" (під верхнім шпоном) або "inner" (біля ядра). */
  fiber?: "inner" | "outer";
  /** Товщина основи, мм (напр. 5.7). */
  thicknessMm?: number;
  /**
   * Офіційні числа Butterfly для основ: «реакція» (пружність, віддача) і «вібрація»
   * (наскільки основа передає відчуття удару в руку). Шкала виробника, порівнювати
   * можна ЛИШЕ між основами Butterfly — як і швидкість/обертання в накладках.
   */
  reaction?: number;
  vibration?: number;
  /** Розмір лопаті, напр. "158×152 мм". */
  sizeMm?: string;
  /** Країна виробництва, напр. "Японія" / "Європа". */
  madeIn?: Localized;
  /** Доступні типи ручки. */
  handles: Handle[];
}

/** Стать для одягу/взуття. */
export type Gender = "men" | "women" | "unisex";

/** Характеристики екіпірування (для kind: "gear"): одяг, взуття, м'ячі, аксесуари. */
export interface GearSpec {
  /** Підтип для угруповання й фільтрів: tshirt, shorts, suit, jacket, track, sweater, skirt,
   *  socks, cap, band, shoes, slippers, balls, glue, cleaner, care, edge-tape, overgrip,
   *  film, ball-tube, insole, towel, bottle, bag, backpack, case, net тощо. */
  gearType: string;
  /** Стать — для одягу та взуття. */
  gender?: Gender;
  /** Розміри одягу ["XS","S",...] або взуття ["38","39",...]. */
  sizes?: string[];
  /**
   * Розфарбування моделі — коли той самий товар іде в кількох кольорах.
   *
   * ⚠️ НЕ плутати з `colors: Color[]` на рівні товару: той union це "black" | "red"
   * і описує СТОРОНИ накладки. Тут — назви кольорів інвентарю, локалізовані,
   * бо «блакитний» ≠ «голубой». Рендериться тим самим селектором, що й sizes.
   */
  colorways?: Localized[];
  /** К-сть у пакованні (м'ячі): "6 шт". */
  packSize?: string;
  /** Зірковість м'ячів: "3*" / "трен.". */
  stars?: string;
  /** Об'єм (клей/очисник), мл. */
  volumeMl?: number;

  /* --- Тенісні столи (gearType: "table"). Значення однакові для ua/ru (числа + «см»/«кг»). --- */
  /** Товщина стільниці, мм — головний параметр відскоку (12–25). */
  tableThicknessMm?: number;
  /** Габарити розкладеного столу, напр. "274 × 152,5 × 76 см". */
  sizeUnfolded?: string;
  /** Габарити складеного столу (для зберігання). */
  sizeFolded?: string;
  /** Вага, кг. */
  weightKg?: number;
  /** Схвалення ITTF (турнірний рівень). */
  ittf?: boolean;
  /** Призначення: для приміщень чи всепогодній. */
  usage?: "indoor" | "outdoor";
  /** Складна конструкція на колесах (rollaway). */
  rollaway?: boolean;
}
