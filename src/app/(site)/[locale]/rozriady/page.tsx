// Розряди й рейтинги в настільному тенісі: звання й розряди ЄСКУ, норми, оформлення, рейтинги, історія.
// Дані, джерела й правила — src/data/rankGuide.ts (там же «НАВІЩО»). Частина довідників сайту
// поруч зі словником (/slovnyk) і довідником брендів (/brendy).
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, localeToLang, type Locale } from "@/i18n/config";
import { buildBlogMetadata } from "@/lib/seo/blog-metadata";
import { breadcrumbJsonLd, faqJsonLd, howToJsonLd, rankGuideJsonLd } from "@/lib/seo/jsonld";
import { siteConfig } from "@/config/site";
import { Container } from "@/components/ui/Section";
import {
  HISTORY,
  MSMK_LIST,
  NORM_COLS,
  NORM_CONDITIONS,
  NORM_GROUPS,
  RANK_STEPS,
  RANK_VS_RATING,
  RANKS_PATH,
  RANKS_PUBLISHED,
  RANKS_SOURCES,
  RANKS_TEXT,
  RANKS_UPDATED,
  RATING_COLS,
  RATING_ROWS,
  WHY_RATING,
  WIN_NORMS,
  ZFP_ROWS,
  rankSteps,
  ranksFaq,
  ranksShort,
} from "@/data/rankGuide";

export const revalidate = false;

const h2 = "font-display text-xl font-black uppercase sm:text-2xl";
const h3 = "font-display text-[17px] font-bold text-ink";
const p = "mt-3 max-w-3xl font-body text-[15px] leading-relaxed text-ink";
const note = "mt-2 max-w-3xl font-body text-[14px] leading-relaxed text-ink-muted";
const th = "border-b border-border-strong px-3 py-2 text-left align-bottom text-[12px] font-bold uppercase tracking-wide text-ink-muted";
const thC = `${th} text-center`;
const td = "border-b border-border-subtle px-3 py-2 align-top";
const tdC = `${td} text-center tabular-nums`;
const table = "w-full border-collapse font-body text-[14px]";
const more = "font-body text-[13px] font-semibold text-accent hover:underline";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: l } = await params;
  if (!isLocale(l)) return {};
  const t = RANKS_TEXT[l];
  return buildBlogMetadata({ locale: l, pathname: RANKS_PATH, title: t.title, description: t.description });
}

export default async function RanksPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: l } = await params;
  if (!isLocale(l)) notFound();
  const locale: Locale = l;
  const t = RANKS_TEXT[locale];
  const url = `${siteConfig.url}/${locale}${RANKS_PATH}`;
  const short = ranksShort(locale);
  const qa = ranksFaq(locale);
  const steps = rankSteps(locale);
  const [, m, d] = RANKS_UPDATED.split("-");
  const updated = `${d}.${m}.${RANKS_UPDATED.slice(0, 4)}`;

  const breadcrumb = breadcrumbJsonLd(
    [
      { name: t.home, path: "/" },
      { name: t.crumb, path: RANKS_PATH },
    ],
    locale,
  );
  const graph = rankGuideJsonLd({
    url,
    headline: t.h1,
    description: t.lead,
    inLanguage: localeToLang[locale],
    datePublished: RANKS_PUBLISHED,
    dateModified: RANKS_UPDATED,
    citation: RANKS_SOURCES.map((s) => s.url),
    setName: t.ladder,
    terms: RANK_STEPS.map((r) => ({
      id: r.id,
      name: r.name[locale],
      alternateName: r.abbr[locale],
      description: `${r.how[locale]}. ${t.th.who}: ${r.who[locale]}. ${t.th.term}: ${r.validity[locale]}.`,
    })),
  });
  const howTo = howToJsonLd({ url, name: t.howto, inLanguage: localeToLang[locale], steps });
  const faqLd = faqJsonLd(qa);

  const toc: { id: string; label: string }[] = [
    { id: "systema", label: t.ladder },
    { id: "normy", label: t.norms },
    { id: "peremohy", label: t.wins },
    { id: "msmk", label: t.msmk },
    { id: "zfp", label: t.zfp },
    { id: "oformlennya", label: t.howto },
    { id: "reitynhy", label: t.ratings },
    { id: "riznytsia", label: t.vs },
    { id: "istoriya", label: t.history },
    { id: "faq", label: t.faq },
  ];

  return (
    <div className="py-10 sm:py-14">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(graph) }} />
      {howTo && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(howTo) }} />}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
      <Container className="max-w-4xl">
        <nav className="font-body text-[13px] text-ink-muted" aria-label="breadcrumb">
          <Link href={`/${locale}`} className="hover:text-ink">
            {t.home}
          </Link>{" "}
          / <span className="text-ink">{t.crumb}</span>
        </nav>
        <h1 className="mt-3 text-balance font-display text-display-md font-black uppercase">{t.h1}</h1>
        <p className="mt-4 max-w-3xl font-body text-[16px] leading-relaxed text-ink">{t.lead}</p>
        <p className="mt-2 font-body text-[12px] text-ink-dim">
          {t.sourcesNote} <time dateTime={RANKS_UPDATED}>{updated}</time>
        </p>

        <section id="korotko" className="mt-8 scroll-mt-24 rounded-xl border border-border-subtle p-5">
          <h2 className="font-display text-[13px] font-bold uppercase tracking-[0.1em] text-ink-muted">{t.short}</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 font-body text-[15px] leading-relaxed text-ink">
            {short.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </section>

        <nav aria-label={t.toc} className="mt-8">
          <h2 className="font-display text-[12px] font-bold uppercase tracking-[0.1em] text-ink-muted">{t.toc}</h2>
          <ol className="mt-2 grid list-decimal gap-x-8 gap-y-1 pl-5 font-body text-[14px] sm:grid-cols-2">
            {toc.map((x) => (
              <li key={x.id}>
                <a href={`#${x.id}`} className="text-ink-muted hover:text-accent hover:underline">
                  {x.label}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        {/* Щаблі ЄСКУ */}
        <section id="systema" className="mt-12 scroll-mt-24">
          <h2 className={h2}>{t.ladder}</h2>
          <div className="mt-4 overflow-x-auto">
            <table className={`${table} min-w-[680px]`}>
              <thead>
                <tr>
                  <th scope="col" className={th}>
                    {t.th.step}
                  </th>
                  <th scope="col" className={th}>
                    {t.th.how}
                  </th>
                  <th scope="col" className={th}>
                    {t.th.who}
                  </th>
                  <th scope="col" className={th}>
                    {t.th.term}
                  </th>
                </tr>
              </thead>
              <tbody>
                {RANK_STEPS.map((r) => (
                  <tr key={r.id} id={r.id} className="scroll-mt-24">
                    <th scope="row" className={`${td} text-left`}>
                      <span className="font-display text-[15px] font-bold text-ink">{r.abbr[locale]}</span>
                      <span className="block text-[12px] font-normal text-ink-muted">{r.name[locale]}</span>
                      <span className="mt-1 inline-block rounded bg-bg-deeper px-1.5 py-0.5 text-[11px] uppercase tracking-wide text-ink-dim">
                        {r.kind === "title" ? t.kindTitle : t.kindRank}
                      </span>
                    </th>
                    <td className={`${td} text-ink`}>{r.how[locale]}</td>
                    <td className={`${td} text-ink-muted`}>{r.who[locale]}</td>
                    <td className={`${td} whitespace-nowrap text-ink-muted`}>{r.validity[locale]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={note}>{t.ladderNote}</p>
        </section>

        {/* Матриця місць */}
        <section id="normy" className="mt-12 scroll-mt-24">
          <h2 className={h2}>{t.norms}</h2>
          <p className={note}>{t.normsNote}</p>
          <div className="mt-4 overflow-x-auto">
            {/* На телефоні перша колонка закріплена й вузька, щоб місця було видно без прокрутки вбік. */}
            <table className={`${table} min-w-[560px]`}>
              <thead>
                <tr>
                  <th scope="col" className={`${th} sticky left-0 z-[1] w-[44%] bg-bg-base`}>
                    {t.th.comp}
                  </th>
                  {NORM_COLS.map((c) => (
                    <th key={c.key} scope="col" className={thC}>
                      {c.label[locale]}
                    </th>
                  ))}
                </tr>
              </thead>
              {NORM_GROUPS.map((g) => (
                <tbody key={g.title.ua}>
                  <tr>
                    <th colSpan={NORM_COLS.length + 1} scope="colgroup" className="bg-bg-deeper px-3 py-2 text-left font-display text-[13px] font-bold uppercase tracking-wide text-ink">
                      {/* Назва групи прилипає ліворуч разом із першою колонкою. */}
                      <span className="sticky left-3">{g.title[locale]}</span>
                    </th>
                  </tr>
                  {g.rows.map((r) => (
                    <tr key={r.comp.ua}>
                      <th scope="row" className={`${td} sticky left-0 z-[1] bg-bg-base text-left font-normal`}>
                        <span className="font-semibold text-ink">{r.comp[locale]}</span>
                        {r.note && <span className="block text-[12px] text-ink-muted">{r.note[locale]}</span>}
                      </th>
                      {NORM_COLS.map((c) => (
                        <td key={c.key} className={`${tdC} ${r.places[c.key] ? "font-semibold text-ink" : "text-ink-dim"}`}>
                          {r.places[c.key] ?? "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
          <h3 className={`${h3} mt-6`}>{t.conditions}</h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 font-body text-[14px] leading-relaxed text-ink-muted">
            {NORM_CONDITIONS.map((c) => (
              <li key={c.ua}>{c[locale]}</li>
            ))}
          </ul>
        </section>

        {/* Перемоги */}
        <section id="peremohy" className="mt-12 scroll-mt-24">
          <h2 className={h2}>{t.wins}</h2>
          <p className={note}>{t.winsNote}</p>
          <div className="mt-4 overflow-x-auto">
            <table className={`${table} min-w-[600px]`}>
              <thead>
                <tr>
                  <th scope="col" className={th}>
                    {t.th.rank}
                  </th>
                  <th scope="col" className={thC}>
                    {t.th.wins}
                  </th>
                  <th scope="col" className={th}>
                    {t.th.over}
                  </th>
                  <th scope="col" className={th}>
                    {t.th.where}
                  </th>
                </tr>
              </thead>
              <tbody>
                {WIN_NORMS.map((w) => (
                  <tr key={w.rank.ua}>
                    <th scope="row" className={`${td} text-left font-semibold text-ink`}>
                      {w.rank[locale]}
                    </th>
                    <td className={`${tdC} font-display text-[17px] font-bold text-accent`}>{w.wins}</td>
                    <td className={`${td} text-ink`}>{w.over[locale]}</td>
                    <td className={`${td} text-ink-muted`}>
                      {w.where[locale]}
                      {w.extra && <span className="block text-[12px] font-semibold text-ink">{w.extra[locale]}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* МСМК */}
        <section id="msmk" className="mt-12 scroll-mt-24">
          <h2 className={h2}>{t.msmk}</h2>
          <p className={note}>{t.msmkNote}</p>
          <ul className="mt-3 grid list-disc gap-x-8 gap-y-1 pl-5 font-body text-[14px] leading-relaxed text-ink sm:grid-cols-2">
            {MSMK_LIST.map((x) => (
              <li key={x.ua}>{x[locale]}</li>
            ))}
          </ul>
        </section>

        {/* ЗФП */}
        <section id="zfp" className="mt-12 scroll-mt-24">
          <h2 className={h2}>{t.zfp}</h2>
          <p className={note}>{t.zfpNote}</p>
          <div className="mt-4 overflow-x-auto">
            <table className={`${table} min-w-[640px]`}>
              <thead>
                <tr>
                  <th scope="col" rowSpan={2} className={th}>
                    {t.th.exercise}
                  </th>
                  <th scope="colgroup" colSpan={2} className={thC}>
                    {t.th.boys}
                  </th>
                  <th scope="colgroup" colSpan={2} className={thC}>
                    {t.th.girls}
                  </th>
                </tr>
                <tr>
                  <th scope="col" className={thC}>
                    {t.th.r3}
                  </th>
                  <th scope="col" className={thC}>
                    {t.th.y1}
                  </th>
                  <th scope="col" className={thC}>
                    {t.th.r3}
                  </th>
                  <th scope="col" className={thC}>
                    {t.th.y1}
                  </th>
                </tr>
              </thead>
              <tbody>
                {ZFP_ROWS.map((z) => (
                  <tr key={z.exercise.ua}>
                    <th scope="row" className={`${td} text-left font-semibold text-ink`}>
                      {z.exercise[locale]}
                    </th>
                    <td className={`${tdC} whitespace-nowrap`}>{z.boys.r3}</td>
                    <td className={`${tdC} whitespace-nowrap`}>{z.boys.y1}</td>
                    <td className={`${tdC} whitespace-nowrap`}>{z.girls.r3}</td>
                    <td className={`${tdC} whitespace-nowrap`}>{z.girls.y1}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Оформлення */}
        <section id="oformlennya" className="mt-12 scroll-mt-24">
          <h2 className={h2}>{t.howto}</h2>
          <ol className="mt-4 flex flex-col gap-4">
            {steps.map((s, i) => (
              <li key={s.name} id={`krok-${i + 1}`} className="flex scroll-mt-24 gap-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent font-display text-[15px] font-bold text-white">
                  {i + 1}
                </span>
                <div>
                  <h3 className={h3}>{s.name}</h3>
                  <p className="mt-1 max-w-3xl font-body text-[15px] leading-relaxed text-ink-muted">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className={`${note} mt-5 rounded-xl border border-border-subtle p-4`}>{t.titlesNote}</p>
        </section>

        {/* Рейтинги */}
        <section id="reitynhy" className="mt-12 scroll-mt-24">
          <h2 className={h2}>{t.ratings}</h2>
          <p className={p}>{t.ratingsLead}</p>

          <h3 id="fntu" className={`${h3} mt-6 scroll-mt-24`}>
            {t.fntu}
          </h3>
          {t.fntuText.map((x) => (
            <p key={x} className={p}>
              {x}
            </p>
          ))}
          <p className="mt-2">
            <Link href={`/${locale}/blog/reityng-fntu`} prefetch={false} className={more}>
              {t.fntuMore} →
            </Link>
          </p>

          <h3 id="ttw" className={`${h3} mt-8 scroll-mt-24`}>
            {t.ttw}
          </h3>
          {t.ttwText.map((x) => (
            <p key={x} className={p}>
              {x}
            </p>
          ))}

          <h3 id="ittf" className={`${h3} mt-8 scroll-mt-24`}>
            {t.ittf}
          </h3>
          <p className={p}>{t.ittfText}</p>
          <p className="mt-2">
            <Link href={`/${locale}/slovnyk/reitynh-ittf`} prefetch={false} className={more}>
              {t.ittfMore} →
            </Link>
          </p>

          <h3 className={`${h3} mt-8`}>{t.ratingTable}</h3>
          <div className="mt-3 overflow-x-auto">
            <table className={`${table} min-w-[720px]`}>
              <thead>
                <tr>
                  <th scope="col" className={th}>
                    <span className="sr-only">{t.ratingTable}</span>
                  </th>
                  {RATING_COLS.map((c) => (
                    <th key={c.key} scope="col" className={th}>
                      {c.label[locale]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {RATING_ROWS.map((r) => (
                  <tr key={r.aspect.ua}>
                    <th scope="row" className={`${td} text-left font-semibold text-ink`}>
                      {r.aspect[locale]}
                    </th>
                    <td className={`${td} text-ink-muted`}>{r.fntu[locale]}</td>
                    <td className={`${td} text-ink-muted`}>{r.ttw[locale]}</td>
                    <td className={`${td} text-ink-muted`}>{r.ittf[locale]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Розряд чи рейтинг */}
        <section id="riznytsia" className="mt-12 scroll-mt-24">
          <h2 className={h2}>{t.vs}</h2>
          <div className="mt-4 overflow-x-auto">
            <table className={`${table} min-w-[560px]`}>
              <thead>
                <tr>
                  <th scope="col" className={th}>
                    <span className="sr-only">{t.vs}</span>
                  </th>
                  <th scope="col" className={th}>
                    {t.th.rank}
                  </th>
                  <th scope="col" className={th}>
                    {t.th.rating}
                  </th>
                </tr>
              </thead>
              <tbody>
                {RANK_VS_RATING.map((r) => (
                  <tr key={r.aspect.ua}>
                    <th scope="row" className={`${td} text-left font-semibold text-ink`}>
                      {r.aspect[locale]}
                    </th>
                    <td className={`${td} text-ink-muted`}>{r.rank[locale]}</td>
                    <td className={`${td} text-ink-muted`}>{r.rating[locale]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={note}>{t.vsNote}</p>
        </section>

        {/* Історія */}
        <section id="istoriya" className="mt-12 scroll-mt-24">
          <h2 className={h2}>{t.history}</h2>
          <ol className="mt-4 border-l border-border-strong">
            {HISTORY.map((e) => (
              <li key={e.year} className="relative py-2 pl-5">
                <span aria-hidden className="absolute -left-[5px] top-[15px] h-[9px] w-[9px] rounded-full bg-accent" />
                <span className="font-display text-[15px] font-bold tabular-nums text-ink">{e.year}</span>
                <p className="mt-0.5 max-w-3xl font-body text-[15px] leading-relaxed text-ink">{e.text[locale]}</p>
              </li>
            ))}
          </ol>
          <h3 id="chomu" className={`${h3} mt-8 scroll-mt-24`}>
            {t.why}
          </h3>
          {WHY_RATING[locale].map((x) => (
            <p key={x} className={p}>
              {x}
            </p>
          ))}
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
            <Link href={`/${locale}/blog/reityng-fntu`} prefetch={false} className={more}>
              {t.links.fntu} →
            </Link>
            <Link href={`/${locale}/slovnyk/reitynh-ittf`} prefetch={false} className={more}>
              {t.links.ittf} →
            </Link>
            <Link href={`/${locale}/blog/pravyla-nastilnogo-tenisu`} prefetch={false} className={more}>
              {t.links.rules} →
            </Link>
            <Link href={`/${locale}/slovnyk`} prefetch={false} className={more}>
              {t.links.glossary} →
            </Link>
            <Link href={`/${locale}/igroki`} prefetch={false} className={more}>
              {t.links.players} →
            </Link>
          </div>
        </section>

        <section className="mt-12 border-t border-border-subtle pt-5">
          <h2 className="font-display text-[12px] font-bold uppercase tracking-[0.1em] text-ink-muted">{t.sources}</h2>
          <ul className="mt-2 flex flex-col gap-1">
            {RANKS_SOURCES.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noopener" className="font-body text-[13px] text-ink-muted hover:text-ink hover:underline">
                  {s.label[locale]}
                </a>
              </li>
            ))}
          </ul>
        </section>
      </Container>
    </div>
  );
}
