import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { defaultLocale, locales, localeToLang } from "@/i18n/config";
import {
  catalogSeries,
  getActiveBrands,
  getAllProducts,
  getIndexableCategories,
  getProductsByBrand,
  getProductsByCategory,
  getProductsBySeries,
} from "@/data/catalog";
import { surfaceGroups, seriesIndexable, productsInGroup } from "@/lib/catalog/routing";
import { getAllPosts } from "@/data/blog";
import { allAuthors } from "@/data/authors";
import { allProfiles } from "@/data/playerProfiles";
import { GLOSSARY, GLOSSARY_CHECKED, glossaryPages } from "@/data/glossary";
import { SIZE_CHARTS, SIZE_CHART_PATH, hasSizeCharts } from "@/data/sizeCharts";
import { PRO_SETUPS, PRO_STATS_PATH } from "@/data/proSetups";
import { BRAND_DIR_PATH, ITTF_FETCHED } from "@/data/brandDirectory";
import { BF_HISTORY_PATH, BF_HISTORY_UPDATED } from "@/data/butterflyHistory";
import { RANKS_PATH, RANKS_UPDATED } from "@/data/rankGuide";
import { PLAYERS } from "@/data/players";
import { getMediaMap, pickAll } from "@/lib/media/get";
import { isHidden } from "@/lib/catalog/hidden";
import { productIndexable } from "@/lib/catalog/indexability";
import { cldUrl } from "@/lib/cloudinary/url";
import { blogOgImage } from "@/lib/seo/blog-og";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Потрібна для фільтра прихованих (без фото) товарів — їх не подаємо в sitemap.
  const media = await getMediaMap();
  const entries: MetadataRoute.Sitemap = [];

  // Шляхи без локалі; "" — головна. Лише сторінки, що мають товари (індексовані).
  // lastMod — РЕАЛЬНА дата зміни (де відома). Без неї Google отримує час білда `now`
  // на кожному деплої й перестає довіряти датам. Для статей беремо dateModified.
  const paths: {
    path: string;
    priority: number;
    freq: "weekly" | "monthly";
    lastMod?: Date;
    images?: string[];
  }[] = [
    { path: "", priority: 1.0, freq: "weekly" },
    { path: "/about", priority: 0.5, freq: "monthly" },
    { path: "/contacts", priority: 0.5, freq: "monthly" },
    { path: "/delivery", priority: 0.4, freq: "monthly" },
    { path: "/payment", priority: 0.4, freq: "monthly" },
    { path: "/returns", priority: 0.4, freq: "monthly" },
    { path: "/vidguky", priority: 0.5, freq: "weekly" },
    { path: "/privacy", priority: 0.3, freq: "monthly" },
    { path: "/terms", priority: 0.3, freq: "monthly" },
    { path: "/blog", priority: 0.6, freq: "weekly" },
  ];

  // Статті блогу (getAllPosts вже відсіює чернетки) + сторінки авторів.
  for (const post of getAllPosts()) {
    // image:image — інакше Google повільно/погано індексує фото з JS-рендера Next.js.
    // Обкладинка (hero або фірмова) + кожен inline-кадр рекомендації в секціях.
    const images: string[] = [];
    if (post.heroPublicId) {
      const u = cldUrl(post.heroPublicId, { w: 1200, h: 630, crop: "fill" });
      if (u) images.push(u);
    } else if (post.coverSrc) {
      // SVG-обкладинку підміняємо растровою копією з заголовком (lib/seo/blog-og.ts):
      // та сама картинка, що в og:image і BlogPosting.image.
      const og = blogOgImage(post, "ua");
      if (og) images.push(og.url);
    }
    for (const s of post.sections) {
      if (!s.rec) continue;
      const u = cldUrl(s.rec.publicId, { w: 800, h: 800, crop: "fill" });
      if (u) images.push(u);
    }
    paths.push({
      path: `/blog/${post.slug}`,
      priority: 0.6,
      freq: "monthly",
      lastMod: new Date(post.dateModified),
      images: images.length > 0 ? images : undefined,
    });
  }
  for (const author of allAuthors) {
    paths.push({ path: `/author/${author.slug}`, priority: 0.3, freq: "monthly" });
  }

  // Словник: lastMod — дата звірки термінів із джерелами.
  if (GLOSSARY.length > 0) {
    paths.push({ path: "/slovnyk", priority: 0.6, freq: "monthly", lastMod: new Date(GLOSSARY_CHECKED) });
    for (const g of glossaryPages()) {
      paths.push({ path: `/slovnyk/${g.slug}`, priority: 0.5, freq: "monthly", lastMod: new Date(GLOSSARY_CHECKED) });
    }
  }

  // Довідник брендів: lastMod — дата знімка бази обладнання ITTF.
  paths.push({ path: BRAND_DIR_PATH, priority: 0.6, freq: "monthly", lastMod: new Date(ITTF_FETCHED) });
  paths.push({ path: BF_HISTORY_PATH, priority: 0.5, freq: "monthly", lastMod: new Date(BF_HISTORY_UPDATED) });

  // Розряди й рейтинги: lastMod — дата звірки з чинною редакцією норм ЄСКУ.
  paths.push({ path: RANKS_PATH, priority: 0.6, freq: "monthly", lastMod: new Date(RANKS_UPDATED) });

  // Розмірна сітка Butterfly: lastMod — дата звірки таблиць з офіційними джерелами.
  if (hasSizeCharts()) {
    paths.push({ path: SIZE_CHART_PATH, priority: 0.6, freq: "monthly", lastMod: new Date(SIZE_CHARTS.checked) });
  }

  // Сторінки гравців: lastMod — дата нашої звірки з джерелами (checked), не час білда.
  const profiles = allProfiles();
  if (profiles.length > 0) {
    paths.push({ path: "/igroki", priority: 0.5, freq: "monthly" });
    // Статистика інвентаря профі: lastMod — дата звірки зі сторінками Butterfly Japan.
    if (PRO_SETUPS.setups.length > 0) {
      paths.push({ path: PRO_STATS_PATH, priority: 0.6, freq: "monthly", lastMod: new Date(PRO_SETUPS.checked) });
    }
    for (const pr of profiles) {
      const photo = PLAYERS[pr.slug].photo;
      paths.push({
        path: `/igroki/${pr.slug}`,
        priority: 0.5,
        freq: "monthly",
        lastMod: new Date(pr.checked),
        images: photo ? [`${siteConfig.url}${photo.src}`] : undefined,
      });
    }
  }

  for (const c of getIndexableCategories()) {
    // ⚠️ Рахуємо ВИДИМІ товари, а не всі. Нижче в цьому ж файлі цикл по товарах уже
    // фільтрує isHidden — асиметрія всередині одного файлу й давала збій: категорія,
    // де всі товари приховані (немає фото), лишалась у карті та в index, хоч на
    // сторінці нуль карток. Порожня сторінка, ЯКУ МИ САМІ ПОДАЛИ, — гірший сигнал,
    // ніж просто порожня сторінка.
    if (getProductsByCategory(c.slug).filter((p) => !isHidden(p, media)).length > 0) {
      paths.push({ path: `/${c.slug}`, priority: 0.8, freq: "weekly" });
    }
  }

  // Хаби серій (/{category}/{series}).
  // Критерій індексації — seriesIndexable з routing.ts (ОДИН власник істини на обидва файли).
  // Раніше тут жив власний поріг «>= 2», і мапа розійшлася з реальністю: 6 порожніх хабів
  // лежали в sitemap, а наповнені zyre і rozena — ні.
  for (const s of catalogSeries) {
    for (const c of getIndexableCategories()) {
      const n = getProductsBySeries(s.slug).filter((p) => p.categorySlug === c.slug).length;
      if (seriesIndexable(s.slug, c.slug, n))
        paths.push({ path: `/${c.slug}/${s.slug}`, priority: 0.6, freq: "weekly" });
    }
  }
  // Колекції: групи основ за волокном і підкатегорії-хаби. Склад — productsInGroup (те саме
  // правило, що на сторінці), рахуємо ВИДИМІ товари: хаб, де всі товари сховані без фото,
  // сторінка віддає з noindex — подавати його в карту було б суперечливим сигналом.
  for (const g of surfaceGroups) {
    const n = productsInGroup(g).filter((p) => !isHidden(p, media)).length;
    if (n > 0) paths.push({ path: `/${g.category}/${g.slug}`, priority: 0.6, freq: "weekly" });
  }

  // Бренд-хаб лишається (він може володіти бренд-запитом), а ось /{brand}/{category}
  // більше НЕ подаємо: каталог однобрендовий, тож це 1:1 дублі money-категорій і вони
  // тепер index:false (routing.ts). Подавати noindex-URL у sitemap = суперечливі сигнали
  // й 20× «Submitted URL marked noindex» у GSC.
  for (const brand of getActiveBrands()) {
    if (getProductsByBrand(brand.slug).length === 0) continue;
    paths.push({ path: `/${brand.slug}`, priority: 0.7, freq: "weekly" });
  }

  // Подаємо лише те, що справді індексується: productIndexable() — та сама функція, яку
  // читає routing.ts (комбо-ракетки + екіпірування без власного тексту). Інакше в GSC
  // сипле «Submitted URL marked noindex» — суперечливі сигнали «проіндексуй» + «не індексуй».
  for (const p of getAllProducts().filter(productIndexable)) {
    // Приховані (зняті з продажу або без фото) — не подаємо: вони noindex, інакше GSC покаже
    // «Submitted URL marked noindex». З'явиться фото → товар автоматично повернеться сюди.
    if (isHidden(p, media)) continue;
    /**
     * Фото товару подаємо тегами <image:loc> ВСЕРЕДИНІ цього ж <url> — не окремою
     * картою зображень: інакше аудити лаються на «сторінка в кількох картах», а карту
     * доводиться переподавати. Для ШІ й Google Images це головний спосіб побачити,
     * що в магазині є фото конкретної моделі.
     */
    const shots = pickAll(media, "product", p.slug)
      .slice(0, 5)
      .map((m) => cldUrl(m.publicId, { w: 900, h: 900, wm: true }))
      .filter(Boolean);
    paths.push({
      path: `/${p.brandSlug}/${p.categorySlug}/${p.slug}`,
      priority: 0.6,
      freq: "monthly",
      images: shots.length > 0 ? shots : undefined,
    });
  }

  for (const { path, priority, freq, lastMod, images } of paths) {
    const languages: Record<string, string> = {};
    // hreflang має бути BCP-47 кодом МОВИ (uk), а не кодом локалі в URL (ua).
    // URL лишається /ua і /ru — змінюється лише ключ alternates (ua→uk, ru→ru) + x-default.
    for (const l of locales) languages[localeToLang[l]] = `${siteConfig.url}/${l}${path}`;
    languages["x-default"] = `${siteConfig.url}/${defaultLocale}${path}`;
    for (const locale of locales) {
      entries.push({
        url: `${siteConfig.url}/${locale}${path}`,
        /**
         * ⚠️ БЕЗ ДАТИ — ЗНАЧИТЬ БЕЗ lastmod, а не `new Date()`.
         *
         * Раніше тут був фолбек на час рендера: 302 з 322 записів мали однаковий lastmod =
         * момент перегенерації. Два наслідки. SEO: Google бачить, що «змінилось усе й завжди»,
         * і перестає довіряти lastmod узагалі — зокрема й справжнім датам статей. Квота: кожна
         * перегенерація sitemap давала НОВІ байти, тобто ISR-запис щогодини. Порожній lastmod
         * Google приймає нормально — поле необовʼязкове.
         */
        ...(lastMod ? { lastModified: lastMod } : {}),
        changeFrequency: freq,
        priority,
        alternates: { languages },
        ...(images && images.length > 0 ? { images } : {}),
      });
    }
  }

  return entries;
}
