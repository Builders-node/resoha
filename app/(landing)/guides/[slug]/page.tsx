import type { Metadata } from 'next';
import { catalogLink } from '@/lib/catalogPaths';
import { localized, titleWithYear } from '@/lib/seoMeta';
import Link from 'next/link';
import { Fragment } from 'react';
import { notFound } from 'next/navigation';
import AdSlot from '@/components/AdSlot';
import BlogCover from '@/components/BlogCover';
import Blocks from '@/components/Blocks';
import Crumbs from '@/components/Crumbs';
import EverySubCard from '@/components/EverySubCard';
import LeadMagnetForm from '@/components/LeadMagnetForm';
import Faq from '@/components/Faq';
import Figure from '@/components/Figure';
import Icon from '@/components/Icon';
import { LpLive } from '@/components/LpLive';
import CatalogLinks from '@/components/CatalogLinks';
import { fromParams } from '@/lib/filters';
import JsonLd from '@/components/JsonLd';
import ContentViewBeacon from '@/components/ContentViewBeacon';
import Rich, { plain } from '@/components/Rich';
import ShareLinks from '@/components/ShareLinks';
import SourceList from '@/components/SourceList';
import { textCovers } from '@/lib/content/covers';
import { getGuide, getGuides } from '@/lib/content/store';
import { fmtDate } from '@/lib/format';
import { localizeContent } from '@/lib/content/localize';
import { makeT } from '@/lib/i18n';
import { localePath } from '@/lib/i18n/paths';
import { getLang, getLp, getT } from '@/lib/i18n/server';
import { articleLd, breadcrumbLd, faqLd, graph } from '@/lib/seo';
import { SITE_NAME, SITE_URL } from '@/lib/site';


/** гайды про жизнь на Роатане — под ними блок EverySub (месячные подписки на жизнь на острове) */
const EVERYSUB_GUIDES = new Set(['cost-of-living-in-roatan', 'best-areas-to-live-in-roatan', 'is-roatan-safe',
  'west-end-vs-west-bay', 'sandy-bay-vs-french-harbour', 'roatan-rental-income', 'working-remotely-from-roatan']);
// гайди з бази: відомі — під час збірки, новий опублікований — при першому відкритті
export const generateStaticParams = async () => (await getGuides()).map((g) => ({ slug: g.slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const g = await getGuide((await params).slug);
  if (!g) return {};
  // заголовок і опис — мовою адреси: переклад лежить поруч із текстом гайду
  const lg = localizeContent(g, await getT());
  const title = titleWithYear(lg.seoTitle ?? lg.title, g.checked ?? g.updated);
  const description = lg.description;
  return localized(`/guides/${g.slug}`, {
    title: `${title} | ${SITE_NAME}`,
    description,
    openGraph: { title, description, type: 'article', url: `/guides/${g.slug}`,
      publishedTime: g.published, modifiedTime: g.updated },
  });
}

/** Після якого розділу стоїть реклама: після середнього, у короткому тексті (до 3 розділів) — ніде. */
const adAfter = (n: number) => (n >= 4 ? Math.floor(n / 2) - 1 : -1);

/** Якір розділу — з англійського заголовка, щоб посилання на розділ не залежали від мови. */
const anchor = (h: string) => h.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** «1. Set a budget» → «Set a budget»: у змісті нумерує сам <ol>. */
const unnumbered = (h: string) => h.replace(/^\d+\.\s+/, '');

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const lp = await getLp();
  const g = await getGuide((await params).slug);
  if (!g) notFound();
  const lang = await getLang();
  const t = makeT(lang);
  // видимий текст — мовою відвідувача; JSON-LD нижче лишається з англійського оригіналу
  const lg = localizeContent(g, t);

  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Guides', path: '/guides' }, { name: lg.short, path: `/guides/${g.slug}` }];
  const url = `${SITE_URL}${localePath(lang, `/guides/${g.slug}`)}`;
  // гайд без питань (faq: []) не показує порожній розділ і не дає розмітки FAQPage
  const hasFaq = g.faq.length > 0;
  const covers = await textCovers();
  const related = (await Promise.all(g.related.map(getGuide))).filter((x) => x !== undefined).map((r) => localizeContent(r, t));

  return (
    // Той самий каркас, що й у статті блогу (blog-post): шапка по центру, обкладинка,
    // праворуч липка колонка зі змістом і «Поділитися». Свої блоки гайда — коротка відповідь,
    // ключові факти й FAQ — лишаються в тексті.
    <article className="wrap page-top blog-post">
      <ContentViewBeacon kind="guide" slug={g.slug} />
      <JsonLd data={graph(articleLd(g), ...(g.faqSchema === false || !hasFaq ? [] : [faqLd(g.faq)]), breadcrumbLd(crumbs))} />

      <header className="blog-hero">
        <Link className="blog-hero__topic" href={lp('/guides')}>
          <Icon name="deed" size={16} /> {t('Guides')}
        </Link>
        <h1>{lg.title}</h1>
        <p className="blog-hero__meta small">
          {g.author
            ? g.author.slug
              // імʼя веде на сторінку автора: хто пише і що ще написав (E-E-A-T)
              ? <>{t('By')} <Link className="link-under" href={lp(`/authors/${g.author.slug}`)} rel="author">{g.author.name}</Link>, {lg.author!.role}</>
              : t('By {name}, {role}', { name: g.author.name, role: lg.author!.role })
            : t('By the {site} team', { site: SITE_NAME })}
          {' · '}{t('Updated')} <time dateTime={g.updated}>{fmtDate(g.updated, lang)}</time>
          {/* практичний чек-лист без зовнішніх джерел — без «0 sources» і порожнього розділу */}
          {g.checked ? <>{' · '}{t('Sources checked {date}', { date: fmtDate(g.checked, lang) })}</>
            : g.sources.length > 0 && <>{' · '}{t('{n} sources', { n: g.sources.length })}</>}
        </p>
      </header>
      {lg.hero
        ? <Figure fig={lg.hero} eager wide />
        : <BlogCover topic="buying" label={t('Guides')} size="wide" />}

      <div className="blog-post__cols">
        <aside className="blog-post__aside">
          <nav className="toc small" aria-label={t('Contents')}>
            <b>{t('On this page')}</b>
            <ol>
              {lg.sections.map((s, i) => <li key={s.h}><a href={`#${anchor(g.sections[i].h)}`}>{unnumbered(s.h)}</a></li>)}
              {hasFaq && <li><a href="#faq">{lg.faqTitle ?? t('Frequently asked questions')}</a></li>}
              {g.sources.length > 0 && <li><a href="#sources">{t('Sources')}</a></li>}
            </ol>
          </nav>
          <ShareLinks url={url} title={plain(lg.title)} />
        </aside>

        <div className="prose blog-post__body">
          <section className="answer" aria-label={t('Short answer')}>
            <span className="answer__k">{t('Short answer')}</span>
            <p><Rich text={lg.answer} /></p>
          </section>

          {lg.keyFacts && lg.keyFacts.length > 0 && (
            <section className="prose__facts">
              <h2>{t('Key facts')}</h2>
              <ul>{lg.keyFacts.map((f) => <li key={f}><Rich text={f} /></li>)}</ul>
            </section>
          )}

          {lg.sections.map((s, i) => (
            <Fragment key={s.h}>
              <section id={anchor(g.sections[i].h)}>
                <h2>{s.h}</h2>
                <Blocks body={s.body} />
              </section>
              {/* реклама — посеред тексту, між розділами, а не в першому екрані */}
              {i === adAfter(lg.sections.length) && <AdSlot />}
            </Fragment>
          ))}

          {(g.region ?? 'Roatán') === 'Roatán' && <LeadMagnetForm place="guide" />}

          {hasFaq && (
            <section id="faq">
              <h2>{lg.faqTitle ?? t('Frequently asked questions')}</h2>
              <Faq items={lg.faq} open={lg.faq.length} />
            </section>
          )}

          {EVERYSUB_GUIDES.has(g.slug) && <EverySubCard t={t} lang={lang} from={`guide-${g.slug}`} />}

          {g.sources.length > 0 && (
            <section id="sources">
              <h2>{t('Sources')}</h2>
              <SourceList sources={g.sources} />
            </section>
          )}

          {lg.author && <p className="prose__author"><Rich text={lg.author.bio} /></p>}

          <AdSlot />

          <section className="prose__cta">
            <div>
              <h2>{t('See what is for sale in {region}', { region: g.region ?? 'Roatán' })}</h2>
              <p className="muted">{t('Homes, condos and land from local agencies, each linked to the agency that holds it.')}</p>
            </div>
            <div className="prose__cta-btns">
              <Link className="btn btn--orange btn--lg" href={lp(catalogLink({ deal: 'sale', island: g.region ?? 'Roatán' }))}>{t('Browse listings')} <Icon name="arrowRight" size={18} /></Link>
              <Link className="btn btn--ghost btn--lg" href={lp('/land-for-sale')}>{t('Land with a passport')}</Link>
            </div>
          </section>

          {related.length > 0 && (
            <section>
              <h2>{t('Related guides')}</h2>
              <div className="guide-list guide-list--photos">
                {related.map((r) => (
                  <Link key={r.slug} className="guide-card author-text" href={lp(`/guides/${r.slug}`)}>
                    <BlogCover topic="buying" label={t('Guide')} icon="deed" size="card" photo={covers.get(`guide:${r.slug}`)} />
                    <b>{r.title}</b>
                    <span className="small muted">{r.description}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      <LpLive
        title={t('{region} on Hogarli right now', { region: g.region ?? 'Roatán' })}
        lead={t('Live counts and real listings from the Hogarli catalogue, to put this guide to work.')}
        filter={{ island: g.region ?? 'Roatán' }}
        more={{ href: `/listings?island=${encodeURIComponent(g.region ?? 'Roatán')}`, label: t('See all listings') }}
      />

      <CatalogLinks filters={fromParams(new URLSearchParams({ deal: 'sale', island: g.region ?? 'Roatán' }))} lang={lang} />

      <Crumbs items={crumbs.map((c) => ({ ...c, name: t(c.name) }))} />
    </article>
  );
}
