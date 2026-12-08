// src/data/brandDirectory.ts
// Довідник брендів настільного тенісу /{locale}/brendy: бренди з бази обладнання ITTF і звірені
// факти про найбільші з них (країна, рік заснування, місто, сайт).
//
// ⚠️ НАВІЩО ОКРЕМА СТОРІНКА (08.12.2026): ШІ-асистенти на питання «які бренди японські», «чия фірма
// DHS», «у кого найбільше схвалених накладок» цитують таблиці з цифрами й джерелом. Такої зведеної
// таблиці за даними ITTF українською й російською не було. Сторінка — довідка без оцінок
// «кращий/гірший»: магазин продає лише Butterfly, і нейтральні факти цитують охочіше за рекламу.
//
// Дані — scripts/gen-brands.mjs → brandDirectoryData.ts: цифри ITTF рахуються автоматично
// (знімок з датою), факти профілів — з scripts/brands/profiles.json, кожен із джерелом.
// Список накладок ITTF (LARC) діє до 31 грудня поточного року — знімок оновлювати раз на рік.
import type { Locale } from "@/i18n/config";
import {
  BRAND_PROFILES,
  ITTF_BRANDS,
  ITTF_FETCHED,
  ITTF_REGISTERED_BRANDS,
  ITTF_SOURCE,
  ITTF_TOTALS,
} from "@/data/brandDirectoryData";

type L = Record<Locale, string>;

/** Бренд у базі обладнання ITTF: скільки позицій кожного типу схвалено (активні записи). */
export type IttfBrand = {
  name: string;
  /** Юрособа-власник бренду в базі ITTF. */
  org: string | null;
  coverings: number;
  /** Гладкі накладки (шипи всередину, PimpleType «In»). */
  inverted: number;
  /** Короткі шипи назовні («Out»). */
  pimplesOut: number;
  /** Довгі шипи («Long»). */
  longPimples: number;
  /** Антитопспін («Anti»). */
  anti: number;
  /** Накладки з кольоровою версією (не лише червона/чорна). */
  colored: number;
  balls: number;
  tables: number;
  nets: number;
};

/** Звірені факти про бренд. Кожен факт — із джерелом у sources. */
export type BrandProfile = {
  slug: string;
  name: string;
  /** Назви бренду в базі ITTF (у кількох брендів їх дві: «Friendship» і «729»). */
  ittf: string[];
  country: { code: string; ua: string; ru: string };
  founded: number | null;
  city: { ua: string; ru: string } | null;
  /** Офіційний сайт бренду. */
  url: string | null;
  /** Wikidata, Вікіпедія — однозначна ідентифікація бренду для пошуковиків і ШІ. */
  sameAs: string[];
  sources: { country?: string; founded?: string; city?: string };
  /** Коротке уточнення (наприклад, чий це бренд). */
  note?: L;
};

export const BRAND_DIR_PATH = "/brendy";
export { BRAND_PROFILES, ITTF_BRANDS, ITTF_FETCHED, ITTF_REGISTERED_BRANDS, ITTF_SOURCE, ITTF_TOTALS };

export type BrandStats = Pick<IttfBrand, "coverings" | "inverted" | "pimplesOut" | "longPimples" | "anti" | "colored" | "balls" | "tables" | "nets"> & {
  orgs: string[];
};

const ittfByName = new Map(ITTF_BRANDS.map((b) => [b.name, b]));

/** Сума позицій ITTF по всіх назвах бренду з профілю. */
export function profileStats(p: BrandProfile): BrandStats {
  const s: BrandStats = { coverings: 0, inverted: 0, pimplesOut: 0, longPimples: 0, anti: 0, colored: 0, balls: 0, tables: 0, nets: 0, orgs: [] };
  for (const n of p.ittf) {
    const b = ittfByName.get(n);
    if (!b) continue;
    s.coverings += b.coverings;
    s.inverted += b.inverted;
    s.pimplesOut += b.pimplesOut;
    s.longPimples += b.longPimples;
    s.anti += b.anti;
    s.colored += b.colored;
    s.balls += b.balls;
    s.tables += b.tables;
    s.nets += b.nets;
    if (b.org && !s.orgs.includes(b.org)) s.orgs.push(b.org);
  }
  return s;
}

/** Профілі з цифрами ITTF, за кількістю накладок (далі — столів, м'ячів). */
export function profilesRanked(): { p: BrandProfile; s: BrandStats }[] {
  return BRAND_PROFILES.map((p) => ({ p, s: profileStats(p) })).sort(
    (a, b) => b.s.coverings - a.s.coverings || b.s.tables - a.s.tables || b.s.balls - a.s.balls || a.p.name.localeCompare(b.p.name),
  );
}

/** Профілі, згруповані за країною: країни — за кількістю брендів. */
export function profilesByCountry(locale: Locale): { code: string; country: string; brands: BrandProfile[] }[] {
  const m = new Map<string, { code: string; country: string; brands: BrandProfile[] }>();
  for (const { p } of profilesRanked()) {
    const g = m.get(p.country.code) ?? { code: p.country.code, country: p.country[locale], brands: [] };
    g.brands.push(p);
    m.set(p.country.code, g);
  }
  return [...m.values()].sort((a, b) => b.brands.length - a.brands.length || a.country.localeCompare(b.country));
}

/** Перші n брендів ITTF за полем (для «Коротко» й FAQ). */
export function ittfTop(field: "coverings" | "balls" | "tables" | "nets" | "colored", n: number): IttfBrand[] {
  return [...ITTF_BRANDS].filter((b) => b[field] > 0).sort((a, b) => b[field] - a[field] || a.name.localeCompare(b.name)).slice(0, n);
}

/** Накладки ITTF за типом поверхні — для «Коротко». */
export function ittfCoveringTypes(l: Locale) {
  const t = { inverted: 0, pimplesOut: 0, longPimples: 0, anti: 0, colored: 0 };
  for (const b of ITTF_BRANDS) {
    t.inverted += b.inverted;
    t.pimplesOut += b.pimplesOut;
    t.longPimples += b.longPimples;
    t.anti += b.anti;
    t.colored += b.colored;
  }
  // Ті самі розділювачі тисяч, що й у plural(): «1 231», а не «1231» поруч із «1 724».
  const f = (n: number) => n.toLocaleString(l === "ua" ? "uk-UA" : "ru-RU");
  return { inverted: f(t.inverted), pimplesOut: f(t.pimplesOut), longPimples: f(t.longPimples), anti: f(t.anti), colored: f(t.colored) };
}

/** «12 брендів» / «12 брендов» — число разом зі словом у правильній формі. */
export function plural(n: number, locale: Locale, ua: [string, string, string], ru: [string, string, string]): string {
  const forms = locale === "ua" ? ua : ru;
  const m10 = n % 10;
  const m100 = n % 100;
  const f = m10 === 1 && m100 !== 11 ? 0 : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? 1 : 2;
  return `${n.toLocaleString(locale === "ua" ? "uk-UA" : "ru-RU")} ${forms[f]}`;
}

export const brandsWord = (n: number, l: Locale) => plural(n, l, ["бренд", "бренди", "брендів"], ["бренд", "бренда", "брендов"]);
export const coveringsWord = (n: number, l: Locale) => plural(n, l, ["накладка", "накладки", "накладок"], ["накладка", "накладки", "накладок"]);
export const ballsWord = (n: number, l: Locale) => plural(n, l, ["м'яч", "м'ячі", "м'ячів"], ["мяч", "мяча", "мячей"]);
export const tablesWord = (n: number, l: Locale) => plural(n, l, ["стіл", "столи", "столів"], ["стол", "стола", "столов"]);
export const netsWord = (n: number, l: Locale) => plural(n, l, ["сітка", "сітки", "сіток"], ["сетка", "сетки", "сеток"]);

/** Дата знімка ITTF людською мовою: «08.12.2026». */
export function fetchedDate(): string {
  const [y, m, d] = ITTF_FETCHED.split("-");
  return `${d}.${m}.${y}`;
}

const EUROPE = new Set(["DE", "SE", "FR", "AT", "NL", "IT", "PL", "CZ", "GB", "HU", "DK", "BE", "CH"]);

const listJoin = (xs: string[], l: Locale) =>
  xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${l === "ua" ? "і" : "и"} ${xs[xs.length - 1]}`;

/** «Xiom (85), Donic (74)…» — перші n брендів ITTF за полем. */
function topPhrase(field: "coverings" | "balls" | "tables" | "colored", n: number): string {
  return ittfTop(field, n)
    .map((b) => `${b.name} (${b[field]})`)
    .join(", ");
}

/** Пункти «Коротко»: усі числа — з даних ITTF на дату знімка. */
export function brandDirShort(l: Locale): string[] {
  const T = ITTF_TOTALS;
  const ct = ittfCoveringTypes(l);
  const bf = BRAND_PROFILES.find((p) => p.slug === "butterfly");
  const bfs = bf ? profileStats(bf) : null;
  const tablesLeader = ittfTop("tables", 1)[0];
  const countries = profilesByCountry(l)
    .map((g) => `${g.country} — ${g.brands.length}`)
    .join(", ");
  if (l === "ua") {
    return [
      `У базі обладнання ITTF станом на ${fetchedDate()} — ${brandsWord(T.brands, l)} хоча б з однією схваленою позицією: ${coveringsWord(T.coverings, l)}, ${ballsWord(T.balls, l)}, ${tablesWord(T.tables, l)} і ${netsWord(T.nets, l)}.`,
      `Найбільше накладок у списку ITTF — у ${topPhrase("coverings", 6)}.`,
      ...(bfs
        ? [
            `Butterfly — ${coveringsWord(bfs.coverings, l)}${tablesLeader?.name === "Butterfly" ? ` і найбільше схвалених столів серед усіх брендів (${bfs.tables})` : `, ${tablesWord(bfs.tables, l)}`}.`,
          ]
        : []),
      `Накладки за типом поверхні: гладкі — ${ct.inverted}, з короткими шипами — ${ct.pimplesOut}, з довгими шипами — ${ct.longPimples}, антитопспін — ${ct.anti}; з кольоровими версіями (крім червоної й чорної) — ${ct.colored}.`,
      `Найбільші бренди в таблиці за країнами: ${countries}.`,
      "TTMAX продає лише Butterfly. Таблиця — довідка з джерелами, без оцінок «кращий» чи «гірший».",
    ];
  }
  return [
    `В базе оборудования ITTF на ${fetchedDate()} — ${brandsWord(T.brands, l)} хотя бы с одной одобренной позицией: ${coveringsWord(T.coverings, l)}, ${ballsWord(T.balls, l)}, ${tablesWord(T.tables, l)} и ${netsWord(T.nets, l)}.`,
    `Больше всего накладок в списке ITTF — у ${topPhrase("coverings", 6)}.`,
    ...(bfs
      ? [
          `Butterfly — ${coveringsWord(bfs.coverings, l)}${tablesLeader?.name === "Butterfly" ? ` и больше всего одобренных столов среди всех брендов (${bfs.tables})` : `, ${tablesWord(bfs.tables, l)}`}.`,
        ]
      : []),
    `Накладки по типу поверхности: гладкие — ${ct.inverted}, с короткими шипами — ${ct.pimplesOut}, с длинными шипами — ${ct.longPimples}, антитопспин — ${ct.anti}; с цветными версиями (кроме красной и чёрной) — ${ct.colored}.`,
    `Крупнейшие бренды в таблице по странам: ${countries}.`,
    "TTMAX продаёт только Butterfly. Таблица — справка с источниками, без оценок «лучше» или «хуже».",
  ];
}

export type BrandFaq = { q: string; a: string };

/** FAQ сторінки: відповіді збираються з тих самих даних, що й таблиці. */
export function brandDirFaq(l: Locale): BrandFaq[] {
  const T = ITTF_TOTALS;
  const ranked = profilesRanked();
  const names = (pred: (p: BrandProfile) => boolean) => ranked.filter(({ p }) => pred(p)).map(({ p }) => p.name);
  const jp = names((p) => p.country.code === "JP");
  const cn = ranked.filter(({ p }) => p.country.code === "CN");
  const eu = profilesByCountry(l).filter((g) => EUROPE.has(g.code));
  const hasVictasTsp = BRAND_PROFILES.some((p) => p.slug === "victas") && BRAND_PROFILES.some((p) => p.slug === "tsp");
  const bf = BRAND_PROFILES.find((p) => p.slug === "butterfly");
  const bfs = bf ? profileStats(bf) : null;
  const dhs = BRAND_PROFILES.find((p) => p.slug === "dhs");
  const dhss = dhs ? profileStats(dhs) : null;
  const kit = (s: BrandStats) =>
    [coveringsWord(s.coverings, l), ballsWord(s.balls, l), tablesWord(s.tables, l), netsWord(s.nets, l)]
      .filter((x) => !x.startsWith("0 "))
      .join(", ");
  const out: BrandFaq[] = [];
  if (l === "ua") {
    out.push({
      q: "Скільки брендів настільного тенісу схвалено ITTF?",
      a: `У базі обладнання ITTF станом на ${fetchedDate()} — ${brandsWord(T.brands, l)} хоча б з однією схваленою позицією (усього зареєстровано ${brandsWord(ITTF_REGISTERED_BRANDS, l)}). Разом це ${coveringsWord(T.coverings, l)}, ${ballsWord(T.balls, l)}, ${tablesWord(T.tables, l)} і ${netsWord(T.nets, l)}.`,
    });
    out.push({
      q: "У якого бренду найбільше схвалених ITTF накладок?",
      a: `Найбільше накладок у списку ITTF (LARC) — у ${topPhrase("coverings", 8)}.${bfs ? ` У Butterfly — ${coveringsWord(bfs.coverings, l)}.` : ""} Кількість моделей не означає якість: це лише те, скільки накладок бренд зареєстрував в ITTF.`,
    });
    if (jp.length)
      out.push({
        q: "Які бренди настільного тенісу японські?",
        a: `Серед найбільших брендів японські — ${listJoin(jp, l)}.${hasVictasTsp ? " Victas і TSP належать одній компанії — VICTAS Inc. (до 2017 року Yamato Takkyu)." : ""}`,
      });
    if (cn.length)
      out.push({
        q: "Які бренди настільного тенісу китайські?",
        a: `Серед найбільших брендів китайські — ${listJoin(cn.map(({ p }) => p.name), l)}. Найбільше накладок у списку ITTF серед них — у ${cn[0]!.p.name} (${cn[0]!.s.coverings}).`,
      });
    if (eu.length)
      out.push({
        q: "Які бренди настільного тенісу європейські?",
        a: `Серед найбільших брендів: ${eu.map((g) => `${g.country} — ${g.brands.map((p) => p.name).join(", ")}`).join("; ")}.`,
      });
    if (bf && bfs)
      out.push({
        q: "Butterfly — це яка країна?",
        a: `Butterfly — японський бренд компанії Tamasu (у базі ITTF — ${bfs.orgs[0] ?? "Tamasu"}), заснованої ${bf.founded} року в місті Янаї; штаб-квартира — у Токіо. У базі ITTF у Butterfly ${kit(bfs)}.`,
      });
    if (dhs && dhss)
      out.push({
        q: "DHS — чия це фірма?",
        a: `DHS (Double Happiness, «Червоне подвійне щастя») — китайський бренд шанхайської компанії ${dhss.orgs[0] ?? "Shanghai Double Happiness"}. Назву бренд отримав ${dhs.founded} року. У базі ITTF у DHS ${kit(dhss)}.`,
      });
    out.push({
      q: "Що означає «схвалено ITTF»?",
      a: "Накладка зі списку ITTF (LARC — List of Authorised Racket Coverings) дозволена на змаганнях за правилами ITTF; список діє до 31 грудня поточного року. За регламентом ITTF 3.2.1.3 біля ручки має бути видно логотип ITTF, номер ITTF (якщо є), назви постачальника й моделі. М'ячі, столи й сітки ITTF схвалює окремо.",
    });
    out.push({
      q: "Хто робить схвалені ITTF м'ячі?",
      a: `Усього в базі ITTF ${ballsWord(T.balls, l)}. Найбільше моделей — у ${topPhrase("balls", 6)}.`,
    });
    return out;
  }
  out.push({
    q: "Сколько брендов настольного тенниса одобрено ITTF?",
    a: `В базе оборудования ITTF на ${fetchedDate()} — ${brandsWord(T.brands, l)} хотя бы с одной одобренной позицией (всего зарегистрировано ${brandsWord(ITTF_REGISTERED_BRANDS, l)}). Вместе это ${coveringsWord(T.coverings, l)}, ${ballsWord(T.balls, l)}, ${tablesWord(T.tables, l)} и ${netsWord(T.nets, l)}.`,
  });
  out.push({
    q: "У какого бренда больше всего одобренных ITTF накладок?",
    a: `Больше всего накладок в списке ITTF (LARC) — у ${topPhrase("coverings", 8)}.${bfs ? ` У Butterfly — ${coveringsWord(bfs.coverings, l)}.` : ""} Количество моделей не говорит о качестве: это лишь то, сколько накладок бренд зарегистрировал в ITTF.`,
  });
  if (jp.length)
    out.push({
      q: "Какие бренды настольного тенниса японские?",
      a: `Среди крупнейших брендов японские — ${listJoin(jp, l)}.${hasVictasTsp ? " Victas и TSP принадлежат одной компании — VICTAS Inc. (до 2017 года Yamato Takkyu)." : ""}`,
    });
  if (cn.length)
    out.push({
      q: "Какие бренды настольного тенниса китайские?",
      a: `Среди крупнейших брендов китайские — ${listJoin(cn.map(({ p }) => p.name), l)}. Больше всего накладок в списке ITTF среди них — у ${cn[0]!.p.name} (${cn[0]!.s.coverings}).`,
    });
  if (eu.length)
    out.push({
      q: "Какие бренды настольного тенниса европейские?",
      a: `Среди крупнейших брендов: ${eu.map((g) => `${g.country} — ${g.brands.map((p) => p.name).join(", ")}`).join("; ")}.`,
    });
  if (bf && bfs)
    out.push({
      q: "Butterfly — какая страна?",
      a: `Butterfly — японский бренд компании Tamasu (в базе ITTF — ${bfs.orgs[0] ?? "Tamasu"}), основанной в ${bf.founded} году в городе Янаи; штаб-квартира — в Токио. В базе ITTF у Butterfly ${kit(bfs)}.`,
    });
  if (dhs && dhss)
    out.push({
      q: "DHS — чья это фирма?",
      a: `DHS (Double Happiness, «Красное двойное счастье») — китайский бренд шанхайской компании ${dhss.orgs[0] ?? "Shanghai Double Happiness"}. Название бренд получил в ${dhs.founded} году. В базе ITTF у DHS ${kit(dhss)}.`,
    });
  out.push({
    q: "Что значит «одобрено ITTF»?",
    a: "Накладка из списка ITTF (LARC — List of Authorised Racket Coverings) разрешена на соревнованиях по правилам ITTF; список действует до 31 декабря текущего года. По регламенту ITTF 3.2.1.3 у ручки должны быть видны логотип ITTF, номер ITTF (если есть), названия поставщика и модели. Мячи, столы и сетки ITTF одобряет отдельно.",
  });
  out.push({
    q: "Кто делает одобренные ITTF мячи?",
    a: `Всего в базе ITTF ${ballsWord(T.balls, l)}. Больше всего моделей — у ${topPhrase("balls", 6)}.`,
  });
  return out;
}

export const BRAND_DIR_TEXT = {
  ua: {
    title: "Бренди настільного тенісу: таблиця за даними ITTF | TTMAX",
    description:
      "🏓 {n} настільного тенісу за даними ITTF: країна, рік заснування, компанія, скільки схвалених накладок, м'ячів і столів. Butterfly, DHS, Stiga, Xiom.",
    h1: "Бренди настільного тенісу",
    lead: "Таблиця виробників за даними ITTF: країна, рік заснування, компанія-власник і скільки накладок, м'ячів, столів і сіток кожного бренду схвалено для офіційних змагань.",
    home: "Головна",
    crumb: "Бренди",
    short: "Коротко",
    top: "Найбільші бренди",
    topNote: "Цифри — позиції в базі обладнання ITTF; країна, рік і місто — з джерел, посилання на які — в останній колонці.",
    byCountry: "Бренди за країнами",
    all: "Усі бренди в базі ITTF",
    allNote: "Кожен бренд, у якого в базі обладнання ITTF є хоча б одна схвалена позиція. Компанія — юрособа, на яку бренд зареєстровано в ITTF.",
    faq: "Питання й відповіді",
    method: "Джерела й методика",
    th: {
      brand: "Бренд",
      country: "Країна",
      founded: "Рік",
      city: "Штаб-квартира",
      company: "Компанія (ITTF)",
      coverings: "Накладки",
      balls: "М'ячі",
      tables: "Столи",
      nets: "Сітки",
      source: "Джерело",
    },
    site: "сайт",
    updated: "Дані ITTF станом на",
    larc: "Що таке список накладок ITTF (LARC)",
    shop: "Інвентар Butterfly в магазині",
  },
  ru: {
    title: "Бренды настольного тенниса: таблица по данным ITTF | TTMAX",
    description:
      "🏓 {n} настольного тенниса по данным ITTF: страна, год основания, компания, сколько одобренных накладок, мячей и столов. Butterfly, DHS, Stiga, Xiom.",
    h1: "Бренды настольного тенниса",
    lead: "Таблица производителей по данным ITTF: страна, год основания, компания-владелец и сколько накладок, мячей, столов и сеток каждого бренда одобрено для официальных соревнований.",
    home: "Главная",
    crumb: "Бренды",
    short: "Коротко",
    top: "Крупнейшие бренды",
    topNote: "Цифры — позиции в базе оборудования ITTF; страна, год и город — из источников, ссылки на которые — в последней колонке.",
    byCountry: "Бренды по странам",
    all: "Все бренды в базе ITTF",
    allNote: "Каждый бренд, у которого в базе оборудования ITTF есть хотя бы одна одобренная позиция. Компания — юрлицо, на которое бренд зарегистрирован в ITTF.",
    faq: "Вопросы и ответы",
    method: "Источники и методика",
    th: {
      brand: "Бренд",
      country: "Страна",
      founded: "Год",
      city: "Штаб-квартира",
      company: "Компания (ITTF)",
      coverings: "Накладки",
      balls: "Мячи",
      tables: "Столы",
      nets: "Сетки",
      source: "Источник",
    },
    site: "сайт",
    updated: "Данные ITTF на",
    larc: "Что такое список накладок ITTF (LARC)",
    shop: "Инвентарь Butterfly в магазине",
  },
} satisfies Record<Locale, unknown>;
