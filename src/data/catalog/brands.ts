// src/data/catalog/brands.ts
import type { CatalogBrand, CatalogSeries } from "@/types/catalog";

export const catalogBrands: CatalogBrand[] = [
  {
    slug: "butterfly",
    name: "Butterfly",
    // Хаб відповідає на брендовий запит «butterfly» (1,3K/міс, Ahrefs UA, 02.12.2026): H1 і вступ
    // кажуть, що це за бренд і що з нього є в магазині. Факти про компанію — з офіційного сайту
    // (butterfly-global.com: історія, FAQ «Butterfly і Tamasu»). «Офіційний дилер» / «офіційний
    // товар» не пишемо без підтвердження статусу. Блок під плитками — BRAND_CONTENT у categoryContent.ts.
    h1: {
      ua: "Butterfly — інвентар для настільного тенісу",
      ru: "Butterfly — инвентарь для настольного тенниса",
    },
    title: {
      ua: "Butterfly — ракетки, накладки, основи в Україні | TTMAX",
      ru: "Butterfly — ракетки, накладки, основания в Украине | TTMAX",
    },
    description: {
      ua: "Butterfly в Україні: накладки Tenergy, Dignics, Zyre, основи Viscaria й Timo Boll ALC, готові ракетки, м'ячі. Оригінал японського бренду, доставка.",
      ru: "Butterfly в Украине: накладки Tenergy, Dignics, Zyre, основания Viscaria и Timo Boll ALC, готовые ракетки, мячи. Оригинал японского бренда, доставка.",
    },
    intro: {
      ua: "Butterfly (Батерфляй) — японський бренд інвентарю для настільного тенісу: його випускає компанія Tamasu, заснована 1950 року. У нас — накладки Dignics, Tenergy, Zyre, Glayzer і Rozena, основи Viscaria, Timo Boll ALC та Apolonia ZLC, готові ракетки, м'ячі, одяг і аксесуари Butterfly. Усе — оригінал з гарантією, доставка по Україні, оплата при отриманні.",
      ru: "Butterfly (Баттерфляй) — японский бренд инвентаря для настольного тенниса: его выпускает компания Tamasu, основанная в 1950 году. У нас — накладки Dignics, Tenergy, Zyre, Glayzer и Rozena, основания Viscaria, Timo Boll ALC и Apolonia ZLC, готовые ракетки, мячи, одежда и аксессуары Butterfly. Всё — оригинал с гарантией, доставка по Украине, оплата при получении.",
    },
    isActive: true,
    country: { ua: "Японія", ru: "Япония" },
    // ⚠️ НАВІЩО. «Butterfly» — багатозначне слово (метелик, інші марки). До 07.12.2026 у розмітці
    // кожного товару був лише {"@type":"Brand","name":"Butterfly"}, і пошуковик чи ШІ-асистент
    // мусив здогадуватись, про який бренд мова. sameAs однозначно звʼязує його з японською
    // Butterfly: Wikidata Q1473163 (Tamasu, аліаси «BUTTERFLY», «Butterfly (brand)», країна —
    // Японія) і статті Вікіпедії з того самого запису. Перевірено 07.12.2026; укр/рос статей немає.
    entity: {
      url: "https://www.butterfly-global.com/",
      // Логотип із Wikimedia Commons — той самий, що в записі Wikidata (P154).
      logo: "https://upload.wikimedia.org/wikipedia/commons/4/48/Butterfly_brand_logo.svg",
      alternateName: ["BUTTERFLY", "Батерфляй", "Баттерфляй"],
      description: {
        ua: "Японський бренд інвентарю для настільного тенісу; його випускає компанія Tamasu, заснована 1950 року.",
        ru: "Японский бренд инвентаря для настольного тенниса; его выпускает компания Tamasu, основанная в 1950 году.",
      },
      sameAs: [
        "https://www.wikidata.org/wiki/Q1473163",
        "https://en.wikipedia.org/wiki/Butterfly_(brand)",
        "https://ja.wikipedia.org/wiki/%E3%82%BF%E3%83%9E%E3%82%B9",
        "https://www.butterfly.co.jp/",
      ],
    },
  },
  // Заглушки под расширение (фильтр «бренд» + бренд-хабы). Активируются при добавлении товаров.
  { slug: "donic", name: "Donic", title: { ua: "Donic — настільний теніс", ru: "Donic — настольный теннис" }, description: { ua: "", ru: "" }, isActive: false },
  { slug: "joola", name: "Joola", title: { ua: "Joola — настільний теніс", ru: "Joola — настольный теннис" }, description: { ua: "", ru: "" }, isActive: false },
  { slug: "yasaka", name: "Yasaka", title: { ua: "Yasaka — настільний теніс", ru: "Yasaka — настольный теннис" }, description: { ua: "", ru: "" }, isActive: false },
  { slug: "tibhar", name: "Tibhar", title: { ua: "Tibhar — настільний теніс", ru: "Tibhar — настольный теннис" }, description: { ua: "", ru: "" }, isActive: false },
  { slug: "nittaku", name: "Nittaku", title: { ua: "Nittaku — настільний теніс", ru: "Nittaku — настольный теннис" }, description: { ua: "", ru: "" }, isActive: false },
  { slug: "dhs", name: "DHS", title: { ua: "DHS — настільний теніс", ru: "DHS — настольный теннис" }, description: { ua: "", ru: "" }, isActive: false },
  { slug: "stiga", name: "Stiga", title: { ua: "Stiga — настільний теніс", ru: "Stiga — настольный теннис" }, description: { ua: "", ru: "" }, isActive: false },
];

// Серии Butterfly (фильтр «серия» + срезы /nakladki/{series}).
export const catalogSeries: CatalogSeries[] = [
  { slug: "dignics", brandSlug: "butterfly", name: "Dignics" },
  { slug: "tenergy", brandSlug: "butterfly", name: "Tenergy" },
  { slug: "glayzer", brandSlug: "butterfly", name: "Glayzer" },
  { slug: "rozena", brandSlug: "butterfly", name: "Rozena" },
  { slug: "zyre", brandSlug: "butterfly", name: "Zyre" },
  { slug: "bryce", brandSlug: "butterfly", name: "Bryce" },
  { slug: "roundell", brandSlug: "butterfly", name: "Roundell" },
  { slug: "sriver", brandSlug: "butterfly", name: "Sriver" },
  { slug: "tackiness", brandSlug: "butterfly", name: "Tackiness" },
  { slug: "feint", brandSlug: "butterfly", name: "Feint" },
  { slug: "ilius", brandSlug: "butterfly", name: "Ilius" },
  { slug: "impartial", brandSlug: "butterfly", name: "Impartial" },
  { slug: "aibiss", brandSlug: "butterfly", name: "Aibiss" },
  { slug: "flextra", brandSlug: "butterfly", name: "Flextra" },
];

export default catalogBrands;
