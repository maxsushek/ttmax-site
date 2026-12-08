// Історія бренду Butterfly: хронологія, факти про компанію, ключові продукти — за офіційним сайтом.
// Дані й правила — src/data/butterflyHistory.ts (там же «НАВІЩО»). Частина довідника брендів /brendy.
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, localeToLang, type Locale } from "@/i18n/config";
import { buildBlogMetadata } from "@/lib/seo/blog-metadata";
import { brandHistoryJsonLd, breadcrumbJsonLd, faqJsonLd } from "@/lib/seo/jsonld";
import { siteConfig } from "@/config/site";
import { Container } from "@/components/ui/Section";
import { getProductBySlug, getProductPath } from "@/data/catalog";
import { isWithdrawn } from "@/lib/catalog/hidden";
import { catalogBrands } from "@/data/catalog/brands";
import { BRAND_DIR_PATH } from "@/data/brandDirectory";
import {
  BF_FACTS,
  BF_HISTORY_PATH,
  BF_HISTORY_PUBLISHED,
  BF_HISTORY_TEXT,
  BF_HISTORY_UPDATED,
  BF_LOGOS,
  BF_NAME,
  BF_PERIODS,
  BF_PRODUCTS,
  BF_SOURCES,
  bfHistoryFaq,
  bfHistoryShort,
} from "@/data/butterflyHistory";

export const revalidate = false;

const h2 = "font-display text-xl font-black uppercase sm:text-2xl";
const th = "border-b border-border-strong px-3 py-2 text-left text-[12px] font-bold uppercase tracking-wide text-ink-muted";
const prodTable = [
  "w-full min-w-[560px] border-collapse font-body text-[14px]",
  "[&_td]:border-b [&_td]:border-border-subtle [&_td]:px-3 [&_td]:py-2 [&_td]:align-top",
  "[&_tbody_th]:border-b [&_tbody_th]:border-border-subtle [&_tbody_th]:px-3 [&_tbody_th]:py-2 [&_tbody_th]:text-left [&_tbody_th]:align-top [&_tbody_th]:tabular-nums [&_tbody_th]:text-ink",
].join(" ");

/** Посилання на картку товару — лише якщо товар є в каталозі й не знятий з продажу. */
function productHref(slug: string | undefined, locale: Locale): string | null {
  if (!slug) return null;
  const p = getProductBySlug(slug);
  return p && !isWithdrawn(p) ? `/${locale}${getProductPath(p)}` : null;
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: l } = await params;
  if (!isLocale(l)) return {};
  const t = BF_HISTORY_TEXT[l];
  return buildBlogMetadata({ locale: l, pathname: BF_HISTORY_PATH, title: t.title, description: t.description });
}

export default async function ButterflyHistoryPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: l } = await params;
  if (!isLocale(l)) notFound();
  const locale: Locale = l;
  const t = BF_HISTORY_TEXT[locale];
  const url = `${siteConfig.url}/${locale}${BF_HISTORY_PATH}`;
  const short = bfHistoryShort(locale);
  const qa = bfHistoryFaq(locale);
  const [, m, d] = BF_HISTORY_UPDATED.split("-");
  const updated = `${d}.${m}.${BF_HISTORY_UPDATED.slice(0, 4)}`;
  const bf = catalogBrands.find((b) => b.slug === "butterfly");

  const breadcrumb = breadcrumbJsonLd(
    [
      { name: t.home, path: "/" },
      { name: t.brands, path: BRAND_DIR_PATH },
      { name: t.crumb, path: BF_HISTORY_PATH },
    ],
    locale,
  );
  const graph = brandHistoryJsonLd({
    url,
    headline: t.h1,
    description: short[0] ?? t.lead,
    inLanguage: localeToLang[locale],
    datePublished: BF_HISTORY_PUBLISHED,
    dateModified: BF_HISTORY_UPDATED,
    brandSlug: "butterfly",
    citation: Object.values(BF_SOURCES),
    company: {
      name: "Tamasu Co., Ltd.",
      alternateName: "Tamasu",
      url: "https://www.butterfly.co.jp/",
      // Той самий запис Wikidata, що й у бренду в графі сайту (catalog/brands.ts): Q1473163 — компанія Tamasu.
      sameAs: (bf?.entity?.sameAs ?? []).filter((u) => u.includes("wikidata") || u.includes("ja.wikipedia")),
      foundingDate: "1950-12-19",
      foundingLocation: "Tokyo, Japan",
      founder: { name: "Hikosuke Tamasu", birthDate: "1920", deathDate: "2004" },
      address: { streetAddress: "1-7-1 Asagaya-minami, Suginami-ku", addressLocality: "Tokyo", postalCode: "166-0004", addressCountry: "JP" },
      slogan: "Open the World",
      subOrganizations: [
        { name: "Tamasu Butterfly Europa GmbH", addressLocality: "Krefeld", addressCountry: "DE", url: "https://en.butterfly.tt" },
        { name: "Tamasu International Trading (Shanghai) Co., Ltd.", addressLocality: "Shanghai", addressCountry: "CN", url: "http://www.butterfly-china.com" },
        { name: "Tamasu Butterfly Korea Inc.", addressLocality: "Seongnam", addressCountry: "KR", url: "http://www.butterfly-korea.co.kr" },
        { name: "Tamasu Butterfly (Thailand) Co., Ltd.", addressLocality: "Bangkok", addressCountry: "TH", url: "http://www.butterflythailand.co.th" },
      ],
    },
  });
  const faqLd = faqJsonLd(qa);

  return (
    <div className="py-10 sm:py-14">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(graph) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
      <Container className="max-w-4xl">
        <nav className="font-body text-[13px] text-ink-muted" aria-label="breadcrumb">
          <Link href={`/${locale}`} className="hover:text-ink">
            {t.home}
          </Link>{" "}
          /{" "}
          <Link href={`/${locale}${BRAND_DIR_PATH}`} className="hover:text-ink">
            {t.brands}
          </Link>{" "}
          / <span className="text-ink">{t.crumb}</span>
        </nav>
        <h1 className="mt-3 text-balance font-display text-display-md font-black uppercase">{t.h1}</h1>
        <p className="mt-4 max-w-3xl font-body text-[16px] leading-relaxed text-ink">{t.lead}</p>
        <p className="mt-2 font-body text-[12px] text-ink-dim">
          {t.sourcesNote} <time dateTime={BF_HISTORY_UPDATED}>{updated}</time>
        </p>

        <section id="korotko" className="mt-8 scroll-mt-24 rounded-xl border border-border-subtle p-5">
          <h2 className="font-display text-[13px] font-bold uppercase tracking-[0.1em] text-ink-muted">{t.short}</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 font-body text-[15px] leading-relaxed text-ink">
            {short.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </section>

        <section id="fakty" className="mt-10 scroll-mt-24">
          <h2 className={h2}>{t.facts}</h2>
          <dl className="mt-4 divide-y divide-border-subtle border-y border-border-subtle">
            {BF_FACTS.map((f) => (
              <div key={f.label.ua} className="flex flex-col gap-1 py-3 sm:flex-row sm:gap-4">
                <dt className="font-body text-[14px] font-semibold text-ink sm:w-52 sm:shrink-0">{f.label[locale]}</dt>
                <dd className="font-body text-[15px] text-ink-muted">{f.value[locale]}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="nazva" className="mt-10 scroll-mt-24">
          <h2 className={h2}>{t.name}</h2>
          <p className="mt-3 max-w-3xl font-body text-[15px] leading-relaxed text-ink">{BF_NAME[locale]}</p>
          <p className="mt-2 max-w-3xl font-body text-[14px] leading-relaxed text-ink-muted">{BF_LOGOS[locale]}</p>
        </section>

        <section id="khronolohiya" className="mt-10 scroll-mt-24">
          <h2 className={h2}>{t.timeline}</h2>
          <div className="mt-4 flex flex-col gap-8">
            {BF_PERIODS.map((p) => (
              <div key={p.id} id={`period-${p.id}`} className="scroll-mt-24">
                <h3 className="font-display text-[17px] font-bold text-ink">
                  <span className="text-accent">{p.years}</span> · {p.title[locale]}
                </h3>
                <p className="mt-1 max-w-3xl font-body text-[14px] leading-relaxed text-ink-muted">{p.lead[locale]}</p>
                <ol className="mt-3 border-l border-border-strong">
                  {p.events.map((e, i) => {
                    const href = productHref(e.product, locale);
                    return (
                      <li key={`${e.year}-${i}`} className="relative py-2 pl-5">
                        <span aria-hidden className="absolute -left-[5px] top-[15px] h-[9px] w-[9px] rounded-full bg-accent" />
                        <span className="font-display text-[15px] font-bold tabular-nums text-ink">{e.year}</span>
                        <p className="mt-0.5 max-w-3xl font-body text-[15px] leading-relaxed text-ink">
                          {e.text[locale]}
                          {href && (
                            <>
                              {" "}
                              <Link href={href} prefetch={false} className="whitespace-nowrap text-[13px] font-semibold text-accent hover:underline">
                                {t.inShop} →
                              </Link>
                            </>
                          )}
                        </p>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
          </div>
        </section>

        <section id="produkty" className="mt-10 scroll-mt-24">
          <h2 className={h2}>{t.products}</h2>
          <div className="mt-4 overflow-x-auto">
            <table className={prodTable}>
              <thead>
                <tr>
                  <th scope="col" className={th}>
                    {t.th.year}
                  </th>
                  <th scope="col" className={th}>
                    {t.th.product}
                  </th>
                  <th scope="col" className={th}>
                    {t.th.kind}
                  </th>
                  <th scope="col" className={th}>
                    {t.th.what}
                  </th>
                </tr>
              </thead>
              <tbody>
                {BF_PRODUCTS.map((p) => {
                  const href = productHref(p.product, locale);
                  return (
                    <tr key={p.name}>
                      <th scope="row">{p.year}</th>
                      <td className="font-semibold text-ink">
                        {href ? (
                          <Link href={href} prefetch={false} className="hover:text-accent hover:underline">
                            {p.name}
                          </Link>
                        ) : (
                          p.name
                        )}
                      </td>
                      <td className="text-ink-muted">{p.kind[locale]}</td>
                      <td className="text-ink-muted">{p.what[locale]}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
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
        </section>

        <section className="mt-10">
          <h2 className="font-display text-[12px] font-bold uppercase tracking-[0.1em] text-ink-muted">{t.more}</h2>
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
            <Link href={`/${locale}${BRAND_DIR_PATH}`} prefetch={false} className="font-body text-[13px] font-semibold text-accent hover:underline">
              {t.links.brands} →
            </Link>
            <Link href={`/${locale}${BRAND_DIR_PATH}#porivnyannya`} prefetch={false} className="font-body text-[13px] font-semibold text-accent hover:underline">
              {t.links.compare} →
            </Link>
            <Link href={`/${locale}/igroki`} prefetch={false} className="font-body text-[13px] font-semibold text-accent hover:underline">
              {t.links.players} →
            </Link>
            <Link href={`/${locale}/butterfly`} prefetch={false} className="font-body text-[13px] font-semibold text-accent hover:underline">
              {t.links.shop} →
            </Link>
          </div>
        </section>

        <section className="mt-12 border-t border-border-subtle pt-5">
          <h2 className="font-display text-[12px] font-bold uppercase tracking-[0.1em] text-ink-muted">{t.sources}</h2>
          <ul className="mt-2 flex flex-col gap-1">
            {(Object.keys(BF_SOURCES) as (keyof typeof BF_SOURCES)[]).map((k) => (
              <li key={k}>
                <a href={BF_SOURCES[k]} target="_blank" rel="noopener" className="font-body text-[13px] text-ink-muted hover:text-ink hover:underline">
                  {t.sourceLabels[k]} — butterfly-global.com
                </a>
              </li>
            ))}
          </ul>
        </section>
      </Container>
    </div>
  );
}
