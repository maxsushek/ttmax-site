// Довідник брендів настільного тенісу: таблиця виробників за даними ITTF + звірені факти.
// Дані й правила — src/data/brandDirectory.ts (там же «НАВІЩО»). Усі числа — з даних під час збірки.
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, localeToLang, type Locale } from "@/i18n/config";
import { buildBlogMetadata } from "@/lib/seo/blog-metadata";
import { brandDirectoryJsonLd, breadcrumbJsonLd, faqJsonLd } from "@/lib/seo/jsonld";
import { siteConfig } from "@/config/site";
import { Container } from "@/components/ui/Section";
import {
  BRAND_DIR_PATH,
  BRAND_DIR_TEXT,
  ITTF_BRANDS,
  ITTF_FETCHED,
  ITTF_SOURCE,
  ITTF_TOTALS,
  brandDirFaq,
  brandDirShort,
  brandProfileText,
  brandsWord,
  butterflyPairs,
  butterflyVsRows,
  butterflyVsShort,
  fetchedDate,
  profilesByCountry,
  profilesRanked,
  type BrandProfile,
} from "@/data/brandDirectory";
import { BF_HISTORY_PATH } from "@/data/butterflyHistory";

export const revalidate = false;

const th = "border-b border-border-strong px-3 py-2 text-left text-[12px] font-bold uppercase tracking-wide text-ink-muted";
const thNum = `${th} text-right`;
const td = "border-b border-border-subtle px-3 py-2 align-top";
const tdNum = `${td} text-right tabular-nums`;
const bigTable = [
  "w-full min-w-[640px] border-collapse font-body text-[13px]",
  "[&_td]:border-b [&_td]:border-border-subtle [&_td]:px-3 [&_td]:py-1.5 [&_td]:text-right [&_td]:tabular-nums",
  "[&_tbody_th]:border-b [&_tbody_th]:border-border-subtle [&_tbody_th]:px-3 [&_tbody_th]:py-1.5 [&_tbody_th]:text-left [&_tbody_th]:font-semibold [&_tbody_th]:text-ink",
].join(" ");
// Таблиця порівняння: ті самі стилі клітинок, що й у великій, але трохи просторіша.
const vsTable = [
  "w-full min-w-[760px] border-collapse font-body text-[14px]",
  "[&_td]:border-b [&_td]:border-border-subtle [&_td]:px-3 [&_td]:py-2 [&_td]:text-right [&_td]:tabular-nums",
  "[&_tbody_th]:border-b [&_tbody_th]:border-border-subtle [&_tbody_th]:px-3 [&_tbody_th]:py-2 [&_tbody_th]:text-left [&_tbody_th]:font-display [&_tbody_th]:font-bold [&_tbody_th]:text-ink",
].join(" ");
const h2 = "font-display text-xl font-black uppercase sm:text-2xl";
const lead = "mt-2 max-w-3xl font-body text-[14px] leading-relaxed text-ink-muted";

/** «de.wikipedia.org», «ITTF», «andro.de» — підпис посилання на джерело. */
function sourceLabel(u: string): string {
  const host = new URL(u).hostname.replace(/^www\./, "");
  return host === "equipment.ittf.com" ? "ITTF" : host;
}

function profileSources(p: BrandProfile): string[] {
  return [...new Set([p.sources.country, p.sources.founded, p.sources.city].filter((x): x is string => Boolean(x)))];
}

const num = (n: number) => (n > 0 ? n : "—");

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: l } = await params;
  if (!isLocale(l)) return {};
  const t = BRAND_DIR_TEXT[l];
  return buildBlogMetadata({
    locale: l,
    pathname: BRAND_DIR_PATH,
    title: t.title,
    description: t.description.replace("{n}", brandsWord(ITTF_TOTALS.brands, l)),
  });
}

export default async function BrandDirectoryPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: l } = await params;
  if (!isLocale(l)) notFound();
  const locale: Locale = l;
  const t = BRAND_DIR_TEXT[locale];
  const url = `${siteConfig.url}/${locale}${BRAND_DIR_PATH}`;
  const ranked = profilesRanked();
  const groups = profilesByCountry(locale);
  const short = brandDirShort(locale);
  const qa = brandDirFaq(locale);
  const vsRows = butterflyVsRows();
  const vsShort = butterflyVsShort(locale);
  const pairs = butterflyPairs(locale);

  const breadcrumb = breadcrumbJsonLd(
    [
      { name: t.home, path: "/" },
      { name: t.crumb, path: BRAND_DIR_PATH },
    ],
    locale,
  );
  const graph = brandDirectoryJsonLd({
    url,
    name: t.h1,
    description: short[0] ?? t.lead,
    inLanguage: localeToLang[locale],
    dateModified: ITTF_FETCHED,
    source: ITTF_SOURCE,
    dataUrl: `${siteConfig.url}/llms/brendy.txt`,
    brands: ranked.map(({ p, s }) => ({
      slug: p.slug,
      name: p.name,
      // Перші два речення профілю: країна, компанія, рік, цифри ITTF — те саме, що видно в картці.
      description: brandProfileText(p, locale).slice(0, 2).join(" "),
      url: p.url,
      sameAs: p.sameAs,
      company: s.orgs[0] ?? null,
      founded: p.founded,
      countryCode: p.country.code,
      city: p.city?.[locale] ?? null,
    })),
  });
  const faqLd = faqJsonLd(qa);

  return (
    <div className="py-10 sm:py-14">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(graph) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
      <Container className="max-w-5xl">
        <nav className="font-body text-[13px] text-ink-muted" aria-label="breadcrumb">
          <Link href={`/${locale}`} className="hover:text-ink">
            {t.home}
          </Link>{" "}
          / <span className="text-ink">{t.crumb}</span>
        </nav>
        <h1 className="mt-3 text-balance font-display text-display-md font-black uppercase">{t.h1}</h1>
        <p className="mt-4 max-w-3xl font-body text-[16px] leading-relaxed text-ink">{t.lead}</p>
        <p className="mt-2 font-body text-[12px] text-ink-dim">
          {t.updated} <time dateTime={ITTF_FETCHED}>{fetchedDate()}</time> · {brandsWord(ITTF_TOTALS.brands, locale)}
        </p>

        <section id="korotko" className="mt-8 scroll-mt-24 rounded-xl border border-border-subtle p-5">
          <h2 className="font-display text-[13px] font-bold uppercase tracking-[0.1em] text-ink-muted">{t.short}</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 font-body text-[15px] leading-relaxed text-ink">
            {short.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </section>

        <section id="top" className="mt-10 scroll-mt-24">
          <h2 className={h2}>{t.top}</h2>
          <p className={lead}>{t.topNote}</p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse font-body text-[14px]">
              <thead>
                <tr>
                  <th scope="col" className={th}>
                    {t.th.brand}
                  </th>
                  <th scope="col" className={th}>
                    {t.th.country}
                  </th>
                  <th scope="col" className={thNum}>
                    {t.th.founded}
                  </th>
                  <th scope="col" className={th}>
                    {t.th.city}
                  </th>
                  <th scope="col" className={thNum}>
                    {t.th.coverings}
                  </th>
                  <th scope="col" className={thNum}>
                    {t.th.balls}
                  </th>
                  <th scope="col" className={thNum}>
                    {t.th.tables}
                  </th>
                  <th scope="col" className={thNum}>
                    {t.th.nets}
                  </th>
                  <th scope="col" className={th}>
                    {t.th.source}
                  </th>
                </tr>
              </thead>
              <tbody>
                {/* Якорі #slug — на картках профілів нижче: там бренд описано повніше. */}
                {ranked.map(({ p, s }) => (
                  <tr key={p.slug}>
                    <th scope="row" className={`${td} text-left`}>
                      <span className="font-display text-[15px] font-bold text-ink">
                        {p.slug === "butterfly" ? (
                          <Link href={`/${locale}/butterfly`} className="hover:text-accent">
                            {p.name}
                          </Link>
                        ) : (
                          p.name
                        )}
                      </span>
                      {s.orgs[0] && <span className="mt-0.5 block text-[12px] font-normal text-ink-dim">{s.orgs.join(" · ")}</span>}
                      {p.note && <span className="mt-1 block max-w-xs text-[12px] font-normal leading-snug text-ink-muted">{p.note[locale]}</span>}
                    </th>
                    <td className={td}>{p.country[locale]}</td>
                    <td className={tdNum}>{p.founded ?? "—"}</td>
                    <td className={td}>{p.city?.[locale] ?? "—"}</td>
                    <td className={tdNum}>{num(s.coverings)}</td>
                    <td className={tdNum}>{num(s.balls)}</td>
                    <td className={tdNum}>{num(s.tables)}</td>
                    <td className={tdNum}>{num(s.nets)}</td>
                    <td className={`${td} text-[12px]`}>
                      {profileSources(p).map((u) => (
                        <a key={u} href={u} target="_blank" rel="noopener" className="mr-2 inline-block text-ink-muted hover:text-ink hover:underline">
                          {sourceLabel(u)}
                        </a>
                      ))}
                      {p.url && (
                        <a href={p.url} target="_blank" rel="noopener" className="inline-block text-ink-muted hover:text-ink hover:underline">
                          {t.site}
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section id="porivnyannya" className="mt-10 scroll-mt-24">
          <h2 className={h2}>{t.vs}</h2>
          <p className={lead}>{t.vsNote}</p>
          <ul className="mt-4 max-w-3xl list-disc space-y-2 pl-5 font-body text-[15px] leading-relaxed text-ink">
            {vsShort.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
          <div className="mt-5 overflow-x-auto">
            <table className={vsTable}>
              <thead>
                <tr>
                  <th scope="col" className={th}>
                    {t.th.brand}
                  </th>
                  <th scope="col" className={th}>
                    {t.th.country}
                  </th>
                  <th scope="col" className={thNum}>
                    {t.th.founded}
                  </th>
                  <th scope="col" className={thNum}>
                    {t.th.coverings}
                  </th>
                  <th scope="col" className={thNum}>
                    {t.th.inverted}
                  </th>
                  <th scope="col" className={thNum}>
                    {t.th.pimplesOut}
                  </th>
                  <th scope="col" className={thNum}>
                    {t.th.longPimples}
                  </th>
                  <th scope="col" className={thNum}>
                    {t.th.anti}
                  </th>
                  <th scope="col" className={thNum}>
                    {t.th.colored}
                  </th>
                  <th scope="col" className={thNum}>
                    {t.th.balls}
                  </th>
                  <th scope="col" className={thNum}>
                    {t.th.tables}
                  </th>
                </tr>
              </thead>
              <tbody>
                {vsRows.map(({ p, s }) => (
                  <tr key={p.slug} className={p.slug === "butterfly" ? "bg-white/[0.04]" : undefined}>
                    <th scope="row">
                      <a href={`#${p.slug}`} className="hover:text-accent hover:underline">
                        {p.name.replace(/\s*\(.*\)$/, "")}
                      </a>
                    </th>
                    <td className="!text-left">{p.country[locale]}</td>
                    <td>{p.founded ?? "—"}</td>
                    <td className="font-semibold text-ink">{s.coverings}</td>
                    <td>{s.inverted}</td>
                    <td>{s.pimplesOut}</td>
                    <td>{s.longPimples}</td>
                    <td>{s.anti}</td>
                    <td>{s.colored}</td>
                    <td>{s.balls}</td>
                    <td>{s.tables}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            {pairs.map((x) => (
              <div key={x.slug}>
                <h3 className="mb-1 font-body text-[15px] font-bold text-ink">{x.h}</h3>
                <p className="font-body text-[14px] leading-relaxed text-ink-muted">{x.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="krainy" className="mt-10 scroll-mt-24">
          <h2 className={h2}>{t.byCountry}</h2>
          <dl className="mt-4 divide-y divide-border-subtle border-y border-border-subtle">
            {groups.map((g) => (
              <div key={g.code} className="flex flex-col gap-1 py-3 sm:flex-row sm:gap-4">
                <dt className="font-display text-[15px] font-bold text-ink sm:w-44 sm:shrink-0">
                  {g.country} <span className="font-body text-[13px] font-normal text-ink-dim">({g.brands.length})</span>
                </dt>
                <dd className="font-body text-[15px] text-ink-muted">
                  {g.brands.map((p, i) => (
                    <span key={p.slug}>
                      {i > 0 && ", "}
                      <a href={`#${p.slug}`} className="hover:text-accent hover:underline">
                        {p.name}
                      </a>
                    </span>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="profili" className="mt-10 scroll-mt-24">
          <h2 className={h2}>{t.profiles}</h2>
          <p className={lead}>{t.profilesNote}</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {ranked.map(({ p }) => (
              <article key={p.slug} id={p.slug} className="scroll-mt-24 rounded-xl border border-border-subtle p-4">
                <h3 className="font-display text-[17px] font-bold text-ink">{p.name}</h3>
                <div className="mt-2 space-y-2 font-body text-[14px] leading-relaxed text-ink-muted">
                  {brandProfileText(p, locale).map((x, i) => (
                    <p key={i} className={i === 0 ? "text-ink" : undefined}>
                      {x}
                    </p>
                  ))}
                </div>
                {p.slug === "butterfly" && (
                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
                    <Link href={`/${locale}${BF_HISTORY_PATH}`} prefetch={false} className="font-body text-[13px] font-semibold text-accent hover:underline">
                      {t.history} →
                    </Link>
                    <Link href={`/${locale}/butterfly`} prefetch={false} className="font-body text-[13px] font-semibold text-accent hover:underline">
                      {t.shop} →
                    </Link>
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>

        <section id="ittf" className="mt-10 scroll-mt-24">
          <h2 className={h2}>{t.all}</h2>
          <p className={lead}>{t.allNote}</p>
          <details className="mt-4 rounded-xl border border-border-subtle">
            <summary className="cursor-pointer px-4 py-3 font-body text-[14px] font-semibold text-accent">
              {brandsWord(ITTF_BRANDS.length, locale)} — {locale === "ua" ? "показати таблицю" : "показать таблицу"}
            </summary>
            <div className="overflow-x-auto px-1 pb-2">
              {/* Стилі клітинок — на таблиці, а не в кожній з ~1300 клітинок: інакше класи
                  повторюються в HTML і RSC-даних сторінки сотні разів. */}
              <table className={bigTable}>
                <thead>
                  <tr>
                    <th scope="col" className={thNum}>
                      #
                    </th>
                    <th scope="col" className={th}>
                      {t.th.brand}
                    </th>
                    <th scope="col" className={th}>
                      {t.th.company}
                    </th>
                    <th scope="col" className={thNum}>
                      {t.th.coverings}
                    </th>
                    <th scope="col" className={thNum}>
                      {t.th.balls}
                    </th>
                    <th scope="col" className={thNum}>
                      {t.th.tables}
                    </th>
                    <th scope="col" className={thNum}>
                      {t.th.nets}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ITTF_BRANDS.map((b, i) => (
                    <tr key={b.name}>
                      <td>{i + 1}</td>
                      <th scope="row">{b.name}</th>
                      <td className="!text-left text-ink-muted">{b.org ?? "—"}</td>
                      <td>{num(b.coverings)}</td>
                      <td>{num(b.balls)}</td>
                      <td>{num(b.tables)}</td>
                      <td>{num(b.nets)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </section>

        <section id="faq" className="mt-12 scroll-mt-24">
          <h2 className={h2}>{t.faq}</h2>
          <div className="mt-4 flex flex-col gap-5">
            {qa.map((f, i) => (
              <div key={i}>
                <h3 className="mb-1 font-body text-[15px] font-bold text-ink">{f.q}</h3>
                <p className="max-w-3xl font-body text-[14px] leading-relaxed text-ink-muted">{f.a}</p>
              </div>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
            <Link href={`/${locale}/slovnyk#larc`} prefetch={false} className="font-body text-[13px] font-semibold text-accent hover:underline">
              {t.larc} →
            </Link>
            <Link href={`/${locale}/butterfly`} prefetch={false} className="font-body text-[13px] font-semibold text-accent hover:underline">
              {t.shop} →
            </Link>
          </div>
        </section>

        <section className="mt-12 border-t border-border-subtle pt-5">
          <h2 className="font-display text-[12px] font-bold uppercase tracking-[0.1em] text-ink-muted">{t.method}</h2>
          <p className="mt-2 max-w-3xl font-body text-[13px] leading-relaxed text-ink-muted">
            {locale === "ua"
              ? `Кількість позицій — з бази обладнання ITTF станом на ${fetchedDate()}: рахуємо активні записи кожного бренду в розділах «накладки», «м'ячі», «столи» й «сітки». Список накладок ITTF діє до 31 грудня поточного року, тому цифри оновлюємо щороку. Компанія — юрособа, на яку бренд зареєстровано в ITTF. Тип накладки — як його вказує ITTF: гладкі (шипи всередину), короткі шипи назовні, довгі шипи, антитопспін. Країна, рік заснування й штаб-квартира — з Вікіпедії, офіційних сайтів брендів, реєстру торгових марок Німеччини (DPMA) або з назви компанії в базі ITTF; джерело кожного рядка — в останній колонці таблиці. Якщо надійного джерела немає, стоїть «—», а бренд лишається лише в повному списку ITTF.`
              : `Количество позиций — из базы оборудования ITTF на ${fetchedDate()}: считаем активные записи каждого бренда в разделах «накладки», «мячи», «столы» и «сетки». Список накладок ITTF действует до 31 декабря текущего года, поэтому цифры обновляем ежегодно. Компания — юрлицо, на которое бренд зарегистрирован в ITTF. Тип накладки — как его указывает ITTF: гладкие (шипы внутрь), короткие шипы наружу, длинные шипы, антитопспин. Страна, год основания и штаб-квартира — из Википедии, официальных сайтов брендов, реестра товарных знаков Германии (DPMA) или из названия компании в базе ITTF; источник каждой строки — в последней колонке таблицы. Если надёжного источника нет, стоит «—», а бренд остаётся только в полном списке ITTF.`}
          </p>
          <a href={ITTF_SOURCE} target="_blank" rel="noopener" className="mt-2 inline-block font-body text-[13px] text-ink-muted hover:text-ink hover:underline">
            equipment.ittf.com
          </a>
        </section>
      </Container>
    </div>
  );
}
