import { DELIVERY_DAYS, HANDLING_WEEKDAYS, type DayRange } from "@/config/delivery";
import { siteConfig, socialProfiles } from "@/config/site";
import { localeToLang, type Locale } from "@/i18n/config";
import type { ContactInfo } from "@/lib/contact/get";
import { orgId, businessId, websiteId, logoId, productId, itemListId, brandId, ref } from "@/lib/seo/ids";
import { catalogBrands } from "@/data/catalog/brands";

/**
 * Адреса магазину для Organization і Store — одна функція на обидва вузли.
 * Порожні поля не пишемо: `postalCode: ""` валідатор читає як заявлений, але пустий індекс.
 */
function postalAddress() {
  return {
    "@type": "PostalAddress",
    ...Object.fromEntries(Object.entries(siteConfig.address).filter(([, v]) => (v as string) !== "")),
  };
}

export function organizationJsonLd(contact?: ContactInfo) {
  /**
   * ⚠️ У розмітку йде E.164 (phone), а НЕ phoneDisplay.
   *
   * Це поле читає машина, а не людина: Google звіряє його з номером у Business Profile і
   * використовує для дзвінка. «+38 (096) 672-61-36» з дужками й пробілами доводиться
   * нормалізувати здогадкою, «+380966726136» — однозначний.
   * Людський підпис лишається у видимому тексті (phoneDisplay у підвалі й на /contacts).
   */
  const telephone = contact?.phone ?? siteConfig.phone;
  const email = contact?.email ?? siteConfig.email;
  // ⚠️ У sameAs — ЛИШЕ власні профілі (корінь instagram.com/ означав би, що TTMAX і є
  // Instagram). Той самий список, що в підвалі й на /contacts — socialProfiles().
  const sameAs = socialProfiles(contact?.social).map((s) => s.href);
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": orgId(),
    name: siteConfig.name,
    // Під цим імʼям магазин зареєстровано в Google Merchant Center (і воно ж — домен,
    // «| TTMAX» у заголовках і копірайт у підвалі). alternateName звʼязує обидві назви.
    alternateName: siteConfig.operator,
    url: siteConfig.url,
    // Логотип — посиланням на вузол #logo (ImageObject), а не рядком: так у графі
    // один опис картинки, і його не треба повторювати в кожному publisher.
    logo: ref(logoId()),
    sameAs,
    foundingDate: siteConfig.foundingYear,
    // Зона обслуговування — факт, який ШІ-асистент цитує в «де купити».
    // ⚠️ currenciesAccepted тут НЕ ставити: у schema.org це властивість LocalBusiness (Store),
    // а не Organization. Валідатор давав 3 попередження — по одному на кожне місце, де граф
    // підтягує компанію (publisher, isPartOf, parentOrganization). Валюта живе на #business.
    areaServed: { "@type": "Country", name: "Україна" },
    // PostalAddress реальної адреси магазину. Раніше адреси в JSON-LD не було ВЗАГАЛІ:
    // єдина функція з address (localBusinessJsonLd) ніде не викликалась.
    address: postalAddress(),
    contactPoint: [
      {
        "@type": "ContactPoint",
        telephone,
        email,
        contactType: "customer service",
        areaServed: "UA",
        availableLanguage: ["uk", "ru"],
      },
    ],
    /**
     * ⚠️ Політика повернення ДУБЛЮЄТЬСЯ тут свідомо, хоча вона є і в кожному Offer.
     * Документація Google прямо радить давати ГЛОБАЛЬНУ політику магазину саме через
     * Organization, а не лише на рівні товару: «We recommend you provide a global return
     * policy for your business under Organization markup instead». Умови ті самі —
     * повертає той самий returnPolicyNode(), тож розійтися вони не можуть.
     */
    hasMerchantReturnPolicy: returnPolicyNode(),
  };
}

export function websiteJsonLd(locale: Locale) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": websiteId(),
    name: siteConfig.name,
    url: `${siteConfig.url}/${locale}`,
    inLanguage: localeToLang[locale],
    publisher: ref(orgId()),
    // ⚠️ SearchAction тут НЕ оголошуємо, і повертати його не треба, поки на сайті
    // немає сторінки пошуку. Було: target на /{locale}/search?q=… — а /ua/search
    // віддає 404. Тобто розмітка на всіх 316 сторінках обіцяла Google пошук, який
    // веде в нікуди. Зʼявиться реальна сторінка пошуку — тоді й повернути,
    // ОДНОЧАСНО з нею, а не «про запас».
  };
}

/**
 * Магазин як ФІЗИЧНА точка. Окремий вузол від Organization свідомо: компанія і торгова
 * точка — різні сутності, і саме Store несе адресу, телефон і асортимент. Звʼязані через
 * parentOrganization.
 *
 * ⚠️ Раніше ця функція існувала, але НІДЕ не викликалась — адреси в розмітці не було зовсім.
 */
export function storeJsonLd(contact?: ContactInfo) {
  return {
    "@type": "Store",
    "@id": businessId(),
    name: siteConfig.name,
    alternateName: siteConfig.operator,
    url: siteConfig.url,
    image: ref(logoId()),
    // E.164, не phoneDisplay — з тієї ж причини, що й в organizationJsonLd вище.
    telephone: contact?.phone ?? siteConfig.phone,
    email: contact?.email ?? siteConfig.email,
    address: postalAddress(),
    parentOrganization: ref(orgId()),
    // Графік — на вузлі ТОЧКИ (Store), а не компанії: працюють години саме магазину.
    openingHoursSpecification: [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: [...siteConfig.hours.days],
        opens: siteConfig.hours.opens,
        closes: siteConfig.hours.closes,
      },
    ],
    currenciesAccepted: "UAH",
    areaServed: { "@type": "Country", name: "Україна" },
  };
}

/** Логотип окремим вузлом — на нього посилаються Organization, Store і publisher статей. */
export function logoJsonLd() {
  return {
    "@type": "ImageObject",
    "@id": logoId(),
    url: siteConfig.logoUrl,
    contentUrl: siteConfig.logoUrl,
    caption: siteConfig.name,
  };
}

/**
 * Бренд-виробник для полів brand / about. Якщо для бренду в data/catalog/brands.ts описано
 * entity — посилання на ПОВНИЙ вузол у графі сайту (@id) разом з імʼям. Імʼя лишаємо й тут:
 * Google читає Product окремим блоком і має бачити бренд, навіть не розвʼязавши посилання.
 */
export function brandRef(name: string) {
  const b = catalogBrands.find((x) => x.name === name);
  return b?.entity
    ? { "@type": "Brand", "@id": brandId(b.slug), name: b.name }
    : { "@type": "Brand", name };
}

/**
 * Повні вузли брендів (офіційний сайт, логотип, sameAs на Wikidata й Вікіпедію) — у графі
 * сайту на кожній сторінці, як і компанія: товари, списки й статті лише посилаються на @id.
 */
export function brandEntitiesJsonLd(locale: Locale) {
  return catalogBrands
    .filter((b) => b.isActive && b.entity)
    .map((b) => {
      const e = b.entity!;
      return {
        "@type": "Brand",
        "@id": brandId(b.slug),
        name: b.name,
        ...(e.alternateName?.length ? { alternateName: e.alternateName } : {}),
        description: e.description[locale],
        url: e.url,
        ...(e.logo ? { logo: e.logo } : {}),
        sameAs: e.sameAs,
      };
    });
}

/**
 * Єдиний граф сайту: компанія + точка + сайт + логотип + бренд в одному <script>.
 *
 * ⚠️ Віддається на КОЖНІЙ сторінці свідомо: завдяки постійним @id це не 320 компаній,
 * а 320 згадок ОДНІЄЇ. Сторінкові вузли (Product, BlogPosting, ItemList) не копіюють
 * поля організації, а посилаються на @id — див. ref() у цьому файлі.
 */
export function siteGraphJsonLd(locale: Locale, contact?: ContactInfo) {
  const org = organizationJsonLd(contact) as Record<string, unknown>;
  const site = websiteJsonLd(locale) as Record<string, unknown>;
  delete org["@context"];
  delete site["@context"];
  return {
    "@context": "https://schema.org",
    "@graph": [org, storeJsonLd(contact), site, logoJsonLd(), ...brandEntitiesJsonLd(locale)],
  };
}

export function faqJsonLd(items: ReadonlyArray<{ q: string; a: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.a,
      },
    })),
  };
}

/** Хлібні крихти. items: [{ name, path }], path без локалі ("/" = головна). */
export function breadcrumbJsonLd(
  items: ReadonlyArray<{ name: string; path: string }>,
  locale: Locale,
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: `${siteConfig.url}/${locale}${item.path === "/" ? "" : item.path}`,
    })),
  };
}

/**
 * Доставка й повернення для Offer — умови магазину в машиночитному вигляді.
 *
 * НАВІЩО: без цих двох блоків товар не має права на merchant listings у Google, тобто на
 * показ ціни, наявності й строків доставки прямо у видачі. Перевірено по живому топ-10 UA
 * за «tenergy 05»: з усіх конкурентів це є ЛИШЕ в одного (meryl), а сторінка на першому
 * місці взагалі не має Product-розмітки. Тобто це дешева перевага, а не наздоганяння.
 *
 * ⚠️ ВСІ ЦИФРИ ТУТ МУСЯТЬ ЗБІГАТИСЯ З ТЕКСТОМ НА /delivery і /returns. Розмітка, яка
 * суперечить видимому тексту, — це підстава для ручних санкцій, а не просто помилка.
 * Строки доставки — з config/delivery.ts (там само їх бере сторінка /delivery, чекаут, фід
 * Google Merchant Center і налаштування самого Merchant Center); повернення — 14 днів за
 * Законом «Про захист прав споживачів» (текст /returns).
 */
// RETURN_DAYS експортується для товарного фіду (lib/feeds/google-merchant.ts).
export const RETURN_DAYS = 14; // ст. 9 ЗУ «Про захист прав споживачів»

/** Тариф одного перевізника для розмітки: ціна і строк у дорозі. */
export type ShippingOption = { fee: number; transit: DayRange };

function shippingDetailsNode(o: ShippingOption, currency: string) {
  return {
    "@type": "OfferShippingDetails",
    shippingRate: { "@type": "MonetaryAmount", value: o.fee, currency },
    shippingDestination: { "@type": "DefinedRegion", addressCountry: "UA" },
    deliveryTime: {
      "@type": "ShippingDeliveryTime",
      // Замовлення обробляємо лише в робочі дні — те саме «пн–пт», що на /delivery і в
      // Merchant Center. Без цього Google рахував би строк і по вихідних.
      businessDays: {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: HANDLING_WEEKDAYS.map((d) => `https://schema.org/${d}`),
      },
      handlingTime: {
        "@type": "QuantitativeValue",
        minValue: DELIVERY_DAYS.handling.min,
        maxValue: DELIVERY_DAYS.handling.max,
        unitCode: "DAY",
      },
      transitTime: {
        "@type": "QuantitativeValue",
        minValue: o.transit.min,
        maxValue: o.transit.max,
        unitCode: "DAY",
      },
    },
  };
}

/**
 * ⚠️ returnFees свідомо CustomerResponsibility — тобто зворотну пересилку оплачує покупець.
 * Це стандарт для товару НАЛЕЖНОЇ якості за українським законом і збігається з тим, що
 * описано на /returns. Якщо власник вирішить возити повернення за свій рахунок — міняти
 * тут на FreeReturn і ОДНОЧАСНО правити текст на /returns, інакше розмітка почне брехати.
 */
// Використовується і в Offer, і в Organization (див. hasMerchantReturnPolicy вище).
// Оголошення функції піднімається, тож виклик вище за визначення тут коректний.
function returnPolicyNode() {
  return {
    "@type": "MerchantReturnPolicy",
    applicableCountry: "UA",
    returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
    merchantReturnDays: RETURN_DAYS,
    returnMethod: "https://schema.org/ReturnByMail",
    // ⚠️ Саме ReturnFeesCustomerResponsibility, а НЕ ReturnShippingFees: друге значення
    // вимагає ще й returnShippingFeesAmount із конкретною сумою, а в нас пересилка йде
    // за тарифом перевізника й фіксованої суми немає. Вказати ReturnShippingFees без суми =
    // невалідна розмітка.
    returnFees: "https://schema.org/ReturnFeesCustomerResponsibility",
  };
}

/**
 * Посилання на товар з іншої сторінки: @id його картки + назва й адреса, щоб звʼязок читався
 * і без завантаження тієї сторінки. Тип Product — і для груп варіантів (ProductGroup — підтип Product).
 */
const productStub = (s: { name: string; url: string }) => ({
  "@type": "Product",
  "@id": productId(s.url),
  name: s.name,
  url: s.url,
});

/** Варіант для ProductGroup → hasVariant (будує lib/seo/variant-ld.ts). */
export type VariantLd = {
  /** Назва з варіантом: «Dignics 05, 2.1 мм, червона» — Google просить конкретнішу за назву групи. */
  name: string;
  /** = id пропозиції у фіді Merchant. */
  sku: string;
  gtin?: string;
  /** Адреса сторінки з уже обраним варіантом (lib/catalog/variant-params.ts). */
  url: string;
  image?: string;
  color?: string;
  /** Текстом («2.1 мм», «M») або SizeSpecification з системою розмірів (взуття — EU). */
  size?: string | { "@type": "SizeSpecification"; name: string; sizeSystem: string };
  price: number;
  /** Справжня попередня ціна (promos.ts), якщо вона вища за ціну варіанта. */
  strikethroughPrice?: number;
  inStock: boolean;
};

/** Schema.org Product для сторінки товару. Якщо ціни немає — блок offers не додається. */
export function productJsonLd(opts: {
  name: string;
  /** Кириличне написання моделі (data/catalog/aliases.ts) — як її шукають українською й російською. */
  alternateName?: string;
  /** Характеристики з таблиці картки (lib/catalog/spec-rows.ts → productPropertyRows). */
  properties?: { label: string; value: string }[];
  description: string;
  /** Абсолютний URL сторінки товару. */
  url: string;
  brand: string;
  /** Абсолютні URL зображень (поки порожньо — додамо з Cloudinary). */
  images?: string[];
  sku?: string;
  /**
   * Штрихкод (data/catalog/gtin.ts) — лише коли сторінка = ОДИН товар з одним кодом
   * (основа з однією ручкою, клей, мʼячі). У накладки код свій у кожної товщини й кольору,
   * тож одного GTIN на всю сторінку бути не може — їхні коди йдуть лише у фід Merchant.
   */
  gtin?: string;
  /** Ціна "від" (для одиничного Offer). */
  price?: number;
  /** Діапазон цін варіантів — для AggregateOffer (коли варіанти мають різні ціни). */
  lowPrice?: number;
  highPrice?: number;
  offerCount?: number;
  /** YYYY-MM-DD; автообчислюється на стороні виклику (вручну не задається). */
  priceValidUntil?: string;
  /**
   * YYYY-MM-DD — з якого числа діє поточна ціна.
   *
   * ⚠️ Пара до priceValidUntil, і Google просить саме її: без validFrom строк дії ціни
   * закритий лише з одного боку («діє до», але невідомо з якого числа). Джерело дати —
   * product_overrides.updated_at, якщо ціну перекрито з адмінки, інакше
   * PRICE_LIST_EFFECTIVE_DATE. Вигадувати дату НЕ можна: це заявлений строк дії ціни.
   */
  priceValidFrom?: string;
  /**
   * Попередня ціна при акції — Google показує її закресленою в результатах пошуку.
   * Лише справжня попередня ціна з сайту (src/data/catalog/promos.ts), не «рекомендована».
   */
  strikethroughPrice?: number;
  /** Напр. "UAH". */
  currency?: string;
  inStock?: boolean;
  /**
   * Під замовлення (lib/catalog/on-order.ts): price — МІНІМАЛЬНА ціна («від»), остаточну
   * називає менеджер. Тоді AggregateOffer з lowPrice і BackOrder замість Offer з точною ціною.
   */
  onOrder?: boolean;
  /**
   * Поріг безкоштовної доставки, грн (site_settings → delivery_free_threshold).
   *
   * ⚠️ Якщо ціна товару досягає порогу, доставка ДІЙСНО безкоштовна, і тоді в розмітку
   * йде ставка 0 для кожного перевізника (строки в них різні, тож вузли лишаються окремі) —
   * саме так Google очікує «безкоштовну доставку» (freeShippingThreshold у специфікації
   * немає, потрібен shippingRate зі значенням 0).
   *
   * ⚠️ Для дешевших товарів нуль писати НЕ МОЖНА: доставка платна, і це була б неправда
   * у сніпеті — рівно той клас тверджень, який ми з сайту прибирали.
   */
  freeShippingThreshold?: number;
  /**
   * Тарифи доставки — по одному на перевізника (Нова Пошта, Укрпошта): ціна з site_settings
   * через resolveContact (ті самі числа, що покупець бачить на чекауті) і строк у дорозі з
   * config/delivery.ts. Якщо не передати, блоки shippingDetails і hasMerchantReturnPolicy не
   * додаються взагалі: краще без розмітки, ніж із вигаданою цифрою.
   *
   * ⚠️ Строк — свій у кожного перевізника: Укрпошта їде 3–5 днів, Нова Пошта 1–3. Колись тут
   * був один строк на всіх, і розмітка обіцяла Укрпошту за 1–3 дні, хоча чекаут казав 3–5.
   */
  shipping?: ShippingOption[];
  /**
   * Схвалені відгуки покупців (lib/reviews/data). → aggregateRating + review.
   *
   * ⚠️ Лише відгуки ПРО ТОВАР і лише ті, що ВИДНО на сторінці (блок «Відгуки» показує
   * той самий масив). Google дозволяє зірки для товарних відгуків на сайті продавця;
   * відгуки про сам магазин сюди не йдуть — для Organization це «self-serving» розмітка.
   */
  reviews?: { name: string; date: string; rating: number; body: string; lang: string }[];
  /**
   * Варіанти-пропозиції (lib/seo/variant-ld.ts ← lib/catalog/sellable-variants.ts). Два й більше →
   * замість Product іде ProductGroup з hasVariant: кожен варіант — Product зі своїм sku (= id у
   * фіді Merchant), ціною, наявністю, фото й адресою, що відкриває сторінку з обраним варіантом.
   *
   * НАВІЩО (07.12.2026): з одним Product на 8 варіантів накладки Google бачив «від 2 900 грн» і
   * не знав, що є 1.9 червона чи розмір 42; з групою він може показати варіант у merchant listings
   * і звірити кожен рядок фіду зі сторінкою. Ціна й наявність тут — ті, що показує панель покупки
   * за адресою варіанта.
   */
  variants?: VariantLd[];
  /** productGroupID — той самий рядок, що item_group_id у фіді (groupId у sellable-variants.ts). */
  productGroupId?: string;
  /** Чим відрізняються варіанти — лише значення, які підтримує Google. */
  variesBy?: ("size" | "color")[];
  /** Для кого (одяг, взуття): gear.gender → audience.suggestedGender, як gender у фіді. */
  suggestedGender?: "male" | "female" | "unisex";
  /**
   * Альтернативи (isSimilarTo) і те, з чим товар іде разом (isRelatedTo) — посиланнями на вузли
   * карток інших товарів. ⚠️ Лише ті товари, на які сторінка ВИДИМО посилається: «Схожі товари»,
   * таблиця порівняння, склад готової ракетки. Розмітка не має обіцяти звʼязків, яких немає в тексті.
   * НАВІЩО: асистенти на запит «чим замінити X» чи «що взяти замість X» беруть пари саме звідси.
   */
  similarTo?: { name: string; url: string }[];
  relatedTo?: { name: string; url: string }[];
}) {
  const {
    similarTo,
    relatedTo,
    reviews,
    variants,
    productGroupId,
    variesBy,
    suggestedGender,
    name,
    description,
    url,
    brand,
    images,
    sku,
    gtin,
    price,
    lowPrice,
    highPrice,
    offerCount,
    priceValidUntil,
    priceValidFrom,
    strikethroughPrice,
    currency = "UAH",
    inStock,
    onOrder,
    shipping,
    freeShippingThreshold,
    alternateName,
    properties,
  } = opts;

  // Доставку й повернення чіпляємо лише коли тарифи реально відомі.
  // Дублікати прибираємо: якщо перевізники беруть однаково, двічі писати те саме нема сенсу.
  // Ціна, за якою вирішуємо, чи дотягує товар до безкоштовної доставки: для діапазону
  // беремо НИЖНЮ межу — інакше дешевший варіант отримав би обіцянку не за своєю ціною.
  const cheapest = typeof price === "number" ? price : lowPrice;
  // Тарифи для конкретної ціни: варіанти групи можуть стояти по різні боки порогу.
  const ratesFor = (forPrice: number | undefined) => {
    const shipsFree =
      typeof freeShippingThreshold === "number" &&
      typeof forPrice === "number" &&
      forPrice >= freeShippingThreshold;
    // Безкоштовна доставка діє для будь-якого перевізника — ставка 0, строки лишаються свої.
    return Array.from(
      new Map(
        (shipping ?? [])
          .filter((o) => typeof o.fee === "number" && o.fee >= 0)
          .map((o) => (shipsFree ? { ...o, fee: 0 } : o))
          .map((o) => [`${o.fee}|${o.transit.min}|${o.transit.max}`, o] as const),
      ).values(),
    ).sort((a, b) => a.fee - b.fee || a.transit.max - b.transit.max);
  };
  const rates = ratesFor(cheapest);
  const offerExtras =
    rates.length > 0
      ? {
          shippingDetails: (() => {
            const nodes = rates.map((o) => shippingDetailsNode(o, currency));
            // Один тариф — обʼєкт, кілька — масив: обидві форми валідні, але з одним
            // перевізником масив на один елемент виглядає як недороблена розмітка.
            return nodes.length === 1 ? nodes[0] : nodes;
          })(),
          hasMerchantReturnPolicy: returnPolicyNode(),
        }
      : {};

  // ⚠️ Без offers / review / aggregateRating вузол Product НЕ дає права на розширений
  // сніпет узагалі — Google вимагає хоча б одне з трьох. Тобто для товару без ціни
  // («Ціна за запитом») ми віддавали розмітку, якою пошуковик скористатись не може,
  // і отримували за неї попередження «Missing field offers» у Search Console.
  // Порожній вузол не приносить нічого, а шум у звіті ховає справжні проблеми.
  // Зʼявиться ціна — розмітка повернеться сама.
  const hasOffer =
    (typeof price === "number" && price > 0) ||
    (typeof lowPrice === "number" && typeof highPrice === "number");
  const hasReviews = Boolean(reviews && reviews.length > 0);
  if (!hasOffer && !hasReviews) return null;

  const availability = inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock";
  const itemCondition = "https://schema.org/NewCondition";
  const strikethrough = (p: number, old: number | undefined) =>
    typeof old === "number" && old > p
      ? {
          priceSpecification: {
            "@type": "UnitPriceSpecification",
            priceType: "https://schema.org/StrikethroughPrice",
            price: old,
            priceCurrency: currency,
          },
        }
      : {};
  const ratingNodes = () => {
    if (!reviews || reviews.length === 0) return {};
    const sum = reviews.reduce((a, r) => a + r.rating, 0);
    return {
      aggregateRating: {
        "@type": "AggregateRating",
        ratingValue: Math.round((sum / reviews.length) * 10) / 10,
        reviewCount: reviews.length,
        bestRating: 5,
        worstRating: 1,
      },
      // Перші 10 — досить для сніпета; усі відгуки й так є на сторінці.
      review: reviews.slice(0, 10).map((r) => ({
        "@type": "Review",
        author: { "@type": "Person", name: r.name },
        datePublished: r.date,
        reviewBody: r.body,
        inLanguage: r.lang,
        reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5, worstRating: 1 },
      })),
    };
  };
  const common = {
    name,
    ...(alternateName ? { alternateName } : {}),
    description,
    url,
    // brand — ВИРОБНИК (Butterfly), продавець — ми. Їх плутають, і тоді магазин
    // у розмітці виглядає виробником інвентарю.
    // Посилання на вузол бренду з графа сайту (sameAs на Wikidata) — brandRef вище.
    brand: brandRef(brand),
    ...(images && images.length > 0 ? { image: images } : {}),
    ...(properties && properties.length > 0
      ? { additionalProperty: properties.map((r) => ({ "@type": "PropertyValue", name: r.label, value: r.value })) }
      : {}),
    ...(suggestedGender ? { audience: { "@type": "PeopleAudience", suggestedGender } } : {}),
    ...(similarTo && similarTo.length > 0 ? { isSimilarTo: similarTo.map(productStub) } : {}),
    ...(relatedTo && relatedTo.length > 0 ? { isRelatedTo: relatedTo.map(productStub) } : {}),
  };

  // ── Група варіантів (ProductGroup → hasVariant), як у прикладі Google для варіантів на одній
  // сторінці. Доставка й повернення — окремими вузлами з @id, на які посилаються пропозиції:
  // ті самі 2–3 блоки на 8–10 варіантах інакше повторювались би в кожному й роздували сторінку.
  // ⏳ «Під замовлення» групою не буває: там ціна лише «від» (гілка нижче).
  if (variants && variants.length > 1 && !onOrder) {
    const shipNodes = new Map<string, Record<string, unknown>>();
    const shippingRefs = (forPrice: number) => {
      const refs = ratesFor(forPrice).map((o) => {
        const id = `${url}#shipping-${o.fee}-${o.transit.min}-${o.transit.max}`;
        if (!shipNodes.has(id)) shipNodes.set(id, { "@id": id, ...shippingDetailsNode(o, currency) });
        return ref(id);
      });
      return refs.length === 1 ? refs[0] : refs;
    };
    const returnId = `${url}#return-policy`;
    const hasRates = rates.length > 0;
    const group: Record<string, unknown> = {
      "@type": "ProductGroup",
      // Той самий @id, що й у Product до 07.12.2026: на нього посилаються ItemList категорій і
      // mentions статей. ProductGroup — підтип Product у schema.org, тож посилання лишаються вірними.
      "@id": productId(url),
      ...common,
      ...(productGroupId ? { productGroupID: productGroupId } : {}),
      ...(variesBy && variesBy.length > 0 ? { variesBy: variesBy.map((p) => `https://schema.org/${p}`) } : {}),
      hasVariant: variants.map((v) => ({
        "@type": "Product",
        name: v.name,
        sku: v.sku,
        ...(v.gtin ? { gtin: v.gtin } : {}),
        ...(v.image ? { image: v.image } : {}),
        ...(v.color ? { color: v.color } : {}),
        ...(v.size ? { size: v.size } : {}),
        offers: {
          "@type": "Offer",
          url: v.url,
          seller: ref(orgId()),
          price: v.price,
          priceCurrency: currency,
          availability: v.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
          itemCondition,
          ...strikethrough(v.price, v.strikethroughPrice),
          ...(priceValidFrom ? { validFrom: priceValidFrom } : {}),
          ...(priceValidUntil ? { priceValidUntil } : {}),
          ...(hasRates ? { shippingDetails: shippingRefs(v.price), hasMerchantReturnPolicy: ref(returnId) } : {}),
        },
      })),
      ...ratingNodes(),
    };
    return {
      "@context": "https://schema.org",
      "@graph": [group, ...shipNodes.values(), ...(hasRates ? [{ "@id": returnId, ...returnPolicyNode() }] : [])],
    };
  }

  const node: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": productId(url),
    ...common,
    ...(sku ? { sku } : {}),
    ...(gtin ? { gtin } : {}),
  };

  if (onOrder && typeof price === "number" && price > 0) {
    // ⏳ ПІД ЗАМОВЛЕННЯ: на сторінці «від 9 000 грн», і розмітка має казати те саме. «Від» у
    // schema.org — це AggregateOffer з lowPrice; Offer з price=9000 обіцяв би точну ціну.
    // BackOrder — на складі немає, але замовити можна. Стану (itemCondition), доставки й
    // повернення не пишемо: лот з аукціону, ці умови менеджер уточнює під конкретне замовлення.
    node.offers = {
      "@type": "AggregateOffer",
      url,
      seller: ref(orgId()),
      lowPrice: price,
      priceCurrency: currency,
      availability: "https://schema.org/BackOrder",
    };
  } else if (
    typeof lowPrice === "number" &&
    typeof highPrice === "number" &&
    highPrice > lowPrice &&
    (offerCount ?? 0) > 1
  ) {
    node.offers = {
      "@type": "AggregateOffer",
      url,
      seller: ref(orgId()),
      lowPrice,
      highPrice,
      offerCount,
      priceCurrency: currency,
      availability,
      itemCondition,
      ...(priceValidFrom ? { validFrom: priceValidFrom } : {}),
      ...(priceValidUntil ? { priceValidUntil } : {}),
      ...offerExtras,
    };
  } else if (typeof price === "number" && price > 0) {
    node.offers = {
      "@type": "Offer",
      url,
      seller: ref(orgId()),
      price,
      priceCurrency: currency,
      availability,
      itemCondition,
      ...strikethrough(price, strikethroughPrice),
      ...(priceValidFrom ? { validFrom: priceValidFrom } : {}),
      ...(priceValidUntil ? { priceValidUntil } : {}),
      ...offerExtras,
    };
  }
  Object.assign(node, ratingNodes());
  return node;
}

/** Schema.org Person — автор статті. sameAs (зовнішні профілі) корроборує особу для E-E-A-T. */
export function personJsonLd(opts: {
  name: string;
  /** Абсолютний URL сторінки автора (/author/slug). */
  url: string;
  jobTitle?: string;
  description?: string;
  image?: string;
  knowsAbout?: string[];
  sameAs?: string[];
  /** Для профілів гравців: країна (назва) і дата/рік народження (ISO). */
  nationality?: string;
  birthDate?: string;
  /** Повне імʼя латиницею — alternateName. */
  alternateName?: string;
}) {
  const { name, url, jobTitle, description, image, knowsAbout, sameAs, nationality, birthDate, alternateName } = opts;
  const node: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Person",
    name,
    url,
  };
  if (jobTitle) node.jobTitle = jobTitle;
  if (description) node.description = description;
  if (image) node.image = image;
  if (knowsAbout && knowsAbout.length > 0) node.knowsAbout = knowsAbout;
  if (sameAs && sameAs.length > 0) node.sameAs = sameAs;
  if (nationality) node.nationality = { "@type": "Country", name: nationality };
  if (birthDate) node.birthDate = birthDate;
  if (alternateName) node.alternateName = alternateName;
  return node;
}

/** Schema.org BlogPosting. Дати — ISO 8601, приходять З ДАНИХ статті (не new Date()). */
export function blogPostingJsonLd(opts: {
  /** Абсолютний canonical URL статті. */
  url: string;
  headline: string;
  description: string;
  images?: string[];
  datePublished: string;
  dateModified: string;
  authorName: string;
  /** Абсолютний URL автора (/author/slug). */
  authorUrl: string;
  /** BCP-47: uk | ru. */
  inLanguage: string;
  /**
   * Абсолютні URL товарів, про які йдеться в статті. Ідуть у `mentions` посиланнями на
   * @id вузлів Product зі сторінок товарів — так асистент звʼязує статтю з конкретними
   * моделями в каталозі, а не лише з текстом.
   */
  mentions?: string[];
  /** Джерела статті → `citation`. ШІ-асистенти зважають на те, на що спирається текст. */
  citations?: { name: string; url: string }[];
  /** Головні теми статті → `about` (напр. бренд). */
  about?: { type: "Brand" | "Thing"; name: string }[];
  /**
   * Реальні люди, про яких стаття (гравці) → Person у `mentions`. sameAs на Wikidata
   * однозначно звʼязує ім'я з людиною; фото — ImageObject з ліцензією й автором
   * (поля, за якими Google Images показує «Ліцензоване зображення»).
   */
  people?: {
    name: string;
    alternateName?: string;
    sameAs: string[];
    image?: { url: string; author: string; license?: string; acquireLicensePage: string };
  }[];
}) {
  const {
    url,
    headline,
    description,
    images,
    datePublished,
    dateModified,
    authorName,
    authorUrl,
    inLanguage,
    mentions,
    citations,
    about,
    people,
  } = opts;
  const node: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline,
    description,
    url,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    datePublished,
    dateModified,
    inLanguage,
    author: { "@type": "Person", name: authorName, url: authorUrl },
    // Видавець — посиланням на компанію з графа сайту, а не копією полів.
    publisher: ref(orgId()),
    isPartOf: ref(websiteId()),
  };
  if (images && images.length > 0) node.image = images;
  if (about && about.length > 0)
    node.about = about.map((a) => (a.type === "Brand" ? brandRef(a.name) : { "@type": a.type, name: a.name }));
  const mentionNodes: unknown[] = (mentions ?? []).map((u) => ref(productId(u)));
  for (const p of people ?? []) {
    const person: Record<string, unknown> = { "@type": "Person", name: p.name, sameAs: p.sameAs };
    if (p.alternateName) person.alternateName = p.alternateName;
    if (p.image) {
      const img: Record<string, unknown> = {
        "@type": "ImageObject",
        contentUrl: p.image.url,
        creditText: p.image.author,
        creator: { "@type": "Person", name: p.image.author },
        acquireLicensePage: p.image.acquireLicensePage,
      };
      if (p.image.license) img.license = p.image.license;
      person.image = img;
    }
    mentionNodes.push(person);
  }
  if (mentionNodes.length > 0) node.mentions = mentionNodes;
  if (citations && citations.length > 0)
    node.citation = citations.map((c) => ({ "@type": "CreativeWork", name: c.name, url: c.url }));
  return node;
}

/**
 * HowTo — покрокова інструкція зі статті.
 *
 * ⚠️ Кроки мусять бути ВИДИМІ на сторінці тим самим текстом (BlogArticle малює їх
 * нумерованим списком із того ж масиву). Розмітка, якої немає в тексті, — порушення
 * правил Google, і за неї знімають розширені результати з усього сайту.
 *
 * Google прибрав розширений сніпет HowTo з видачі, але тип лишається валідним і
 * саме такий формат ШІ-асистенти найохочіше розбирають і цитують кроками.
 */
export function howToJsonLd(opts: {
  url: string;
  name: string;
  description?: string;
  inLanguage: string;
  steps: { name: string; text: string }[];
}) {
  const { url, name, description, inLanguage, steps } = opts;
  if (steps.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    "@id": `${url}#howto`,
    name,
    ...(description ? { description } : {}),
    inLanguage,
    step: steps.map((st, i) => ({
      "@type": "HowToStep",
      position: i + 1,
      name: st.name,
      text: st.text,
      url: `${url}#krok-${i + 1}`,
    })),
  };
}

/**
 * ItemList категорії: перелік товарів сторінки з цінами.
 *
 * ⚠️ Навіщо для ШІ: без нього асистент бачить на сторінці категорії лише текст і може
 * назвати щонайбільше пару моделей із нього. З ItemList він отримує повний перелік
 * асортименту з посиланнями — саме те, що цитують у відповідях «що є в магазині».
 */
export function itemListJsonLd(opts: {
  url: string;
  name: string;
  items: {
    url: string;
    name: string;
    price?: number;
    inStock?: boolean;
    /** Під замовлення (lib/catalog/on-order.ts): price — ціна «від», як на картці. */
    onOrder?: boolean;
    image?: string;
    /** Назва бренду — той самий brand, що в розмітці картки. */
    brand?: string;
  }[];
  /**
   * ⚠️ Тип елементів. За замовчуванням Product (лістинги каталогу). Для списку гравців —
   * "Person": інакше люди потрапляли в розмітку як товари без ціни, і Search Console
   * рахував би їх у звіті «Фрагменти товарів» як недійсні елементи.
   */
  itemType?: "Product" | "Person";
}) {
  const { url, name, items, itemType = "Product" } = opts;
  if (items.length === 0) return null;
  if (itemType === "Person") {
    return {
      "@context": "https://schema.org",
      "@type": "ItemList",
      "@id": itemListId(url),
      name,
      url,
      numberOfItems: items.length,
      itemListElement: items.map((it, i) => ({
        "@type": "ListItem",
        position: i + 1,
        item: { "@type": "Person", "@id": `${it.url}#person`, name: it.name, url: it.url },
      })),
    };
  }
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": itemListId(url),
    name,
    url,
    numberOfItems: items.length,
    itemListElement: items.map((it, i) => {
      /**
       * ⚠️ НАВІЩО: товар без ціни («Ціна за запитом») НЕ подаємо як Product. Google вимагає
       * в Product одне з offers / review / aggregateRating, інакше елемент недійсний: 08.12.2026
       * звіт «Описи товару» в Search Console показав 30 недійсних — усі з ItemList
       * /ua/odyag/futbolky. Такий товар лишається в переліку звичайним ListItem з назвою й
       * адресою: ШІ далі бачать повний асортимент, а Google не рахує його товаром без ціни.
       *
       * Те саме з товаром без фото: у звіті «Дані про товари продавця» image обовʼязкове.
       * 28.12.2026 там було 2 помилки (/ru/obuv), а 95 збірних ракеток /rakety без власного
       * фото додали б ще по 95 на локаль після переобходу. Фото основи замість ракетки не
       * підставляємо: це зображення іншого товару.
       */
      if (!(typeof it.price === "number" && it.price > 0) || !it.image) {
        return { "@type": "ListItem", position: i + 1, name: it.name, url: it.url };
      }
      return {
        "@type": "ListItem",
        position: i + 1,
        item: {
          "@type": "Product",
          "@id": productId(it.url),
          name: it.name,
          url: it.url,
          image: it.image,
          ...(it.brand ? { brand: brandRef(it.brand) } : {}),
          // ⚠️ Під замовлення — те саме, що в productJsonLd картки: ціна «від» — це
          // AggregateOffer з lowPrice, а BackOrder — «на складі немає, але замовити можна».
          // До 02.12.2026 тут для них ішов Offer з OutOfStock: основи, які на картці можна
          // замовити (заявка), у переліку категорії виглядали недоступними, а «від» — точною ціною.
          offers: it.onOrder
            ? {
                "@type": "AggregateOffer",
                lowPrice: it.price,
                priceCurrency: "UAH",
                availability: "https://schema.org/BackOrder",
                seller: ref(orgId()),
              }
            : {
                "@type": "Offer",
                price: it.price,
                priceCurrency: "UAH",
                availability: it.inStock
                  ? "https://schema.org/InStock"
                  : "https://schema.org/OutOfStock",
                seller: ref(orgId()),
              },
        },
      };
    }),
  };
}

/**
 * Довідник брендів (/brendy): ItemList брендів + компанія-власник кожного (рік заснування,
 * країна, місто) + Dataset (цифри ITTF з датою знімка й джерелом).
 *
 * ⚠️ Butterfly не оголошуємо вдруге: повний вузол бренду вже є в графі сайту (brandId), тут —
 * лише посилання на нього, інакше в графі зʼявились би два різні «Butterfly».
 */
export function brandDirectoryJsonLd(opts: {
  url: string;
  name: string;
  description: string;
  inLanguage: string;
  dateModified: string;
  source: string;
  dataUrl: string;
  brands: {
    slug: string;
    name: string;
    description: string;
    url: string | null;
    sameAs: string[];
    company: string | null;
    founded: number | null;
    countryCode: string;
    city: string | null;
  }[];
}) {
  const { url, name, description, inLanguage, dateModified, source, dataUrl, brands } = opts;
  const siteBrands = new Set(catalogBrands.filter((b) => b.isActive && b.entity).map((b) => b.slug));
  const brandNodeId = (slug: string) => (siteBrands.has(slug) ? brandId(slug) : `${url}#${slug}`);
  const graph: Record<string, unknown>[] = [
    {
      "@type": "ItemList",
      "@id": itemListId(url),
      name,
      url,
      numberOfItems: brands.length,
      itemListElement: brands.map((b, i) => ({ "@type": "ListItem", position: i + 1, item: ref(brandNodeId(b.slug)) })),
    },
  ];
  for (const b of brands) {
    if (!siteBrands.has(b.slug)) {
      graph.push({
        "@type": "Brand",
        "@id": brandNodeId(b.slug),
        name: b.name,
        description: b.description,
        ...(b.url ? { url: b.url } : {}),
        ...(b.sameAs.length ? { sameAs: b.sameAs } : {}),
      });
    }
    if (b.company) {
      graph.push({
        "@type": "Organization",
        "@id": `${url}#${b.slug}-company`,
        name: b.company,
        ...(b.founded ? { foundingDate: String(b.founded) } : {}),
        address: {
          "@type": "PostalAddress",
          addressCountry: b.countryCode,
          ...(b.city ? { addressLocality: b.city } : {}),
        },
        brand: ref(brandNodeId(b.slug)),
      });
    }
  }
  graph.push({
    "@type": "Dataset",
    "@id": `${url}#dataset`,
    name,
    description,
    url,
    inLanguage,
    dateModified,
    isAccessibleForFree: true,
    creator: ref(orgId()),
    publisher: ref(orgId()),
    isBasedOn: source,
    keywords: ["table tennis brands", "ITTF", "LARC", "racket coverings", "table tennis balls", "table tennis tables"],
    variableMeasured: ["brand", "company", "country", "founding year", "ITTF-approved racket coverings", "ITTF-approved balls", "ITTF-approved tables", "ITTF-approved nets"],
    distribution: [{ "@type": "DataDownload", encodingFormat: "text/markdown", contentUrl: dataUrl }],
  });
  return { "@context": "https://schema.org", "@graph": graph };
}

/**
 * Історія бренду (/brendy/butterfly): Article про бренд + Organization компанії-власника із
 * засновником, датою, адресою й дочірніми компаніями. Бренд — посиланням на вузол із графа сайту
 * (brandId), щоб не дублювати його опис. Усі значення — ті самі, що видно на сторінці.
 */
export function brandHistoryJsonLd(opts: {
  url: string;
  headline: string;
  description: string;
  inLanguage: string;
  datePublished: string;
  dateModified: string;
  brandSlug: string;
  citation: string[];
  company: {
    name: string;
    alternateName: string;
    url: string;
    sameAs: string[];
    foundingDate: string;
    foundingLocation: string;
    founder: { name: string; birthDate: string; deathDate: string };
    address: { streetAddress: string; addressLocality: string; postalCode: string; addressCountry: string };
    slogan: string;
    subOrganizations: { name: string; addressLocality: string; addressCountry: string; url?: string }[];
  };
}) {
  const { url, company: c } = opts;
  const companyId = `${url}#company`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${url}#article`,
        headline: opts.headline,
        description: opts.description,
        inLanguage: opts.inLanguage,
        datePublished: opts.datePublished,
        dateModified: opts.dateModified,
        mainEntityOfPage: url,
        author: ref(orgId()),
        publisher: ref(orgId()),
        about: [ref(brandId(opts.brandSlug)), ref(companyId)],
        citation: opts.citation,
      },
      {
        "@type": "Organization",
        "@id": companyId,
        name: c.name,
        alternateName: c.alternateName,
        url: c.url,
        sameAs: c.sameAs,
        foundingDate: c.foundingDate,
        foundingLocation: { "@type": "Place", name: c.foundingLocation },
        founder: { "@type": "Person", name: c.founder.name, birthDate: c.founder.birthDate, deathDate: c.founder.deathDate },
        address: { "@type": "PostalAddress", ...c.address },
        slogan: c.slogan,
        brand: ref(brandId(opts.brandSlug)),
        subOrganization: c.subOrganizations.map((s) => ({
          "@type": "Organization",
          name: s.name,
          address: { "@type": "PostalAddress", addressLocality: s.addressLocality, addressCountry: s.addressCountry },
          ...(s.url ? { url: s.url } : {}),
        })),
      },
    ],
  };
}

/**
 * Розряди й рейтинги (/rozriady): Article + DefinedTermSet щаблів ЄСКУ (звання й розряди).
 * @id щабля — URL сторінки з якорем рядка таблиці (#kmsu, #rozriad-1…), тож асистент може
 * послатися саме на «КМСУ з настільного тенісу». Описи — ті самі, що в таблиці на сторінці.
 */
export function rankGuideJsonLd(opts: {
  url: string;
  headline: string;
  description: string;
  inLanguage: string;
  datePublished: string;
  dateModified: string;
  citation: string[];
  setName: string;
  terms: { id: string; name: string; alternateName: string; description: string }[];
}) {
  const { url } = opts;
  const setId = `${url}#ranks`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${url}#article`,
        headline: opts.headline,
        description: opts.description,
        inLanguage: opts.inLanguage,
        datePublished: opts.datePublished,
        dateModified: opts.dateModified,
        mainEntityOfPage: url,
        author: ref(orgId()),
        publisher: ref(orgId()),
        about: [{ "@type": "Thing", name: "Table tennis" }, ref(setId)],
        citation: opts.citation,
      },
      {
        "@type": "DefinedTermSet",
        "@id": setId,
        name: opts.setName,
        inLanguage: opts.inLanguage,
        url,
        hasDefinedTerm: opts.terms.map((t) => ({
          "@type": "DefinedTerm",
          "@id": `${url}#${t.id}`,
          name: t.name,
          alternateName: t.alternateName,
          description: t.description,
          inDefinedTermSet: ref(setId),
        })),
      },
    ],
  };
}

/**
 * Словник (/slovnyk): DefinedTermSet + DefinedTerm на кожен термін. @id терміна — URL сторінки
 * з якорем (#slug), тож на нього посилаються статті й асистенти, а розмітка збігається з видимим
 * текстом (визначення на сторінці те саме, що в description).
 */
export function definedTermSetJsonLd(opts: {
  url: string;
  name: string;
  description: string;
  inLanguage: string;
  terms: { slug: string; name: string; alternateName: string[]; description: string }[];
}) {
  const { url, name, description, inLanguage, terms } = opts;
  const setId = `${url}#set`;
  return {
    "@context": "https://schema.org",
    "@type": "DefinedTermSet",
    "@id": setId,
    name,
    description,
    url,
    inLanguage,
    publisher: ref(orgId()),
    hasDefinedTerm: terms.map((t) => ({
      "@type": "DefinedTerm",
      "@id": `${url}#${t.slug}`,
      name: t.name,
      ...(t.alternateName.length ? { alternateName: t.alternateName } : {}),
      description: t.description,
      url: `${url}#${t.slug}`,
      inDefinedTermSet: ref(setId),
    })),
  };
}
