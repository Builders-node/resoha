import type { Metadata } from 'next';
import { localized } from '@/lib/seoMeta';
import Link from 'next/link';
import Crumbs from '@/components/Crumbs';
import Faq from '@/components/Faq';
import Icon from '@/components/Icon';
import JsonLd from '@/components/JsonLd';
import { LpCta, LpLive, LpSteps } from '@/components/LpLive';
import { filterListings, median, openListings } from '@/lib/lpLive';
import { getMoney } from '@/lib/currencyServer';
import { LAND_FIELDS, isChecked } from '@/lib/land';
import { getT, getLp } from '@/lib/i18n/server';
import { breadcrumbLd, faqLd, graph } from '@/lib/seo';
import { SITE_NAME, SITE_URL } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return localized('/land-passport', {
    title: `${t('Land passport: check a Roatán lot before you buy')} | ${SITE_NAME}`,
    description: t('Every land listing on Hogarli carries a land passport: title, road, electricity, water, survey, ZOLITUR permit, zone and slope, with who checked it and when. Free PDF report.'),
  });
}

const WHY: Record<string, string> = {
  titleStatus: 'Registered, free-and-clear title at the Instituto de la Propiedad is the single most important fact about a lot.',
  roadAccess: 'A lot without legal road access may be impossible to build on or to resell.',
  power: 'Bringing a power line from far away (RECO on Roatán, ENEE on the mainland) can cost more than the lot itself.',
  water: 'Wells, cisterns and municipal supply each change the cost of building and living.',
  survey: 'A topographic survey on file confirms boundaries and size, including the 3,000 m² limit for foreign individuals.',
  zolitur: 'On the Bay Islands, ZOLITUR, the tourism free zone authority, issues building permits; in San Pedro Sula and Tegucigalpa the municipality does.',
  zone: 'Protected areas, mangroves and coastal setbacks limit what you can build.',
  slope: 'Steep lots have views, and higher foundation and access costs.',
};

const FAQ = [
  { q: 'What does “Ready to build” mean?', a: 'A lot is marked Ready to build when four core facts are all confirmed: registered free-and-clear title, road access, electricity at or near the lot, and a water source. Two or three of them gives “Needs work”; fewer gives “Raw land”.' },
  { q: 'Who fills in the land passport?', a: 'The listing agent fills it in from documents and site visits, and the passport shows who checked it and on which date. Items nobody has confirmed are shown as “Not confirmed”, never guessed.' },
  { q: 'Is the land passport a legal title guarantee?', a: 'No. It is a structured record of what has been confirmed about the lot. Always have your own Honduran attorney check the title at the Instituto de la Propiedad before paying a deposit.' },
  { q: 'Does the land passport cost anything?', a: 'No. The passport and its PDF report are free for buyers and for agents listing land on Hogarli.' },
  { q: 'How much land can a foreigner buy on Roatán?', a: 'A foreign individual can own up to 3,000 m² in a coastal or border zone such as the Bay Islands. Larger lots are bought through a Honduran company. The survey on file shows the exact size. See [can foreigners buy property](/guides/can-foreigners-buy-property-in-roatan).' },
  { q: 'What if a fact is “Not confirmed”?', a: 'It means nobody has checked it yet, not that it is bad. Ask the agent for the document or a photo, and make the deposit conditional on it in your offer.' },
  { q: 'Can I compare several lots?', a: 'Yes. Download the PDF report of each lot and read them side by side, or add the listings to Compare to see price, size and title next to each other.' },
  { q: 'Does the passport work on the mainland?', a: 'Yes. The same eight facts apply to land in San Pedro Sula, Tegucigalpa and La Ceiba; only the permit authority changes from ZOLITUR to the municipality.' },
];

const HOW = [
  { title: 'Open any land listing', text: 'The passport card is on the listing page, with the readiness score and the date of the last check.' },
  { title: 'Read the eight facts', text: 'Green means confirmed with a document or a site visit; grey means nobody has confirmed it yet.' },
  { title: 'Download the PDF', text: 'One page with the lot, the facts and the score. Send it to your attorney before you make an offer.' },
  { title: 'Ask about the gaps', text: 'Write to the agent about anything not confirmed, and make your deposit conditional on it.' },
];

export default async function LandPassportPage() {
  const lp = await getLp();
  const t = await getT();
  const land = filterListings(await openListings(), { type: 'land' });
  const checked = land.filter((l) => isChecked(l.land)).length;
  const ready = land.filter((l) => l.land?.ready).length;
  const money = await getMoney();
  const lotMedian = median(land.filter((l) => l.deal === 'sale').map((l) => l.price));
  const crumbs = [{ name: 'Home', path: '/' }, { name: 'Land passport', path: '/land-passport' }];

  return (
    <>
    <div className="wrap page">
      <JsonLd data={graph(breadcrumbLd(crumbs), faqLd(FAQ), {
        '@type': 'WebPage',
        '@id': `${SITE_URL}/land-passport`,
        name: 'Hogarli land passport',
        description: 'A standard checklist of title, access, utilities, permits, zone and slope for every land listing on Roatán.',
      })} />

      <header className="lp-hero ix-hero">
        <span className="hero__eyebrow">{t('Free for every lot on Hogarli')}</span>
        <h1>{t('The land passport: know what you are buying before you fly')}</h1>
        <p className="lp-hero__lead">
          {t('Buying land on Roatán means asking the same eight questions about every lot. The land passport puts the answers in one place, marks what is confirmed and what is not, and shows who checked it and when.')}
        </p>
        <div className="hero__cta">
          <Link className="btn btn--primary btn--lg" href={lp('/listings?deal=sale&type=land&ready=1')}><span className="lp-ar"><Icon name="arrowRight" size={16} /></span>{t('Ready-to-build land')}</Link>
          <Link className="btn btn--ghost btn--lg" href={lp('/listings?deal=sale&type=land')}>{t('All land & lots')}</Link>
        </div>
      </header>

      {land.length > 0 && (
        <section className="ix-kpis" aria-label={t('Key figures')}>
          {[
            { l: t('Land listings'), v: land.length, n: t('Live from the Hogarli catalogue') },
            { l: t('Completed passports'), v: checked, n: t('{checked} of {total} land listings on Hogarli have a completed passport.', { checked, total: land.length }) },
            { l: t('Ready to build'), v: ready, n: t('Title, road, power and water all confirmed.') },
            { l: t('Median lot price'), v: lotMedian !== null ? money.amount(lotMedian) : '—', n: t('Asking prices, not sold prices') },
          ].map((k) => (
            <div key={k.l} className="ix-kpi">
              <span className="ix-kpi__l">{k.l}</span>
              <b>{k.v}</b>
              <span className="ix-kpi__n">{k.n}</span>
            </div>
          ))}
        </section>
      )}

      <section className="section">
        <div className="section__head lp-head2">
          <h2>{t('Eight facts, checked for every lot')}</h2>
          <p>{t('The first four decide the readiness score. The rest tell you what building will involve.')}</p>
        </div>
        <div className="grid grid--4 facts">
          {LAND_FIELDS.map((f) => (
            <div key={f.key} className="fact">
              <span className={`fact__tag ${f.good ? 'fact__tag--core' : ''}`}>{f.good ? t('Core') : t('Building')}</span>
              <h3>{t(f.label)}</h3>
              <p className="small muted">{t(WHY[f.key])}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section section--soft rounded">
        <div className="steps">
          <div>
            <span className="land__score land__score--ok">{t('Ready to build')} · 4/4</span>
            <p className="small">{t('Title, road, power and water all confirmed.')}</p>
          </div>
          <div>
            <span className="land__score land__score--warn">{t('Needs work')} · 2–3/4</span>
            <p className="small">{t('Buildable, but budget time and money for what is missing.')}</p>
          </div>
          <div>
            <span className="land__score land__score--bad">{t('Raw land')} · 0–1/4</span>
            <p className="small">{t('Priced for its potential. Expect a long road to a house.')}</p>
          </div>
          <div>
            <span className="land__score land__score--muted">{t('Not checked yet')}</span>
            <p className="small">{t('Nobody has confirmed the facts. Ask the agent before you commit.')}</p>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="section__head lp-head2">
          <h2>{t('How to use it')}</h2>
          <p>{t('Every Hogarli lot carries a land passport. Download it, send it to your lawyer and compare lots side by side.')}</p>
        </div>
        <LpSteps steps={HOW.map((x) => ({ title: t(x.title), text: t(x.text) }))} />
        <p className="ix-note">
          <Icon name="land" size={16} />{t('Selling land?')} {t('A completed passport answers buyers’ first questions before they ask, and lots marked Ready to build can be found with their own filter.')}
          {' '}<Link className="link-under" href={lp('/for-agents')}>{t('List land on Hogarli')}</Link>
        </p>
      </section>

      <LpLive
        mode="land"
        stats={false}
        title={t('Land for sale on Hogarli now')}
        lead={t('Lots and fincas from every region, one per project, with their asking prices.')}
        filter={{ deal: 'sale', type: 'land' }}
        more={{ href: '/listings?deal=sale&type=land', label: t('All land & lots') }}
        cities
      />

      <section className="section prose prose--flush lp-faq">
        <h2>{t('Land passport: questions')}</h2>
        <Faq items={FAQ} open={2} />
        <p className="small muted">
          {t('Learn more in')} <Link className="link-accent" href={lp('/guides/how-to-check-land-title-in-roatan')}>{t('how to check a land title on Roatán')}</Link>.
        </p>
      </section>
      <Crumbs items={crumbs.map((c) => ({ ...c, name: t(c.name) }))} />
    </div>
    <LpCta
      title={t('Find a lot you can build on')}
      text={t('Filter land by “Ready to build” and see title, road, power and water before you fly.')}
      primary={{ href: '/listings?deal=sale&type=land&ready=1', label: t('Ready-to-build land') }}
      secondary={{ href: '/guides/how-to-check-land-title-in-roatan', label: t('How to check a land title') }}
      photo={11}
    />
    </>
  );
}
