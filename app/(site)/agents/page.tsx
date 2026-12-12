import type { Metadata } from 'next';
import { SITE_NAME } from '@/lib/site';
import { localized } from '@/lib/seoMeta';
import Link from 'next/link';
import AgencyRow from '@/components/AgencyRow';
import Avatar from '@/components/Avatar';
import Icon from '@/components/Icon';
import { agencyBoard, agentAgencies, listAgents, queryListings, ALL_LISTINGS } from '@/lib/db';
import { nListings } from '@/lib/format';
import { trackPromo } from '@/lib/promo';
import { getLang, getLp, getT } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return localized('/agents', {
    title: `${t('Real-estate agents and agencies in Honduras')} | ${SITE_NAME}`,
    description: t('Everyone publishing on Hogarli. Open a card to see what they have listed and how to reach them.'),
  });
}

/** Публічний каталог: раніше пункт меню «Agents» вів у кабінет ріелтора зі стіною входу. */
export default async function AgentsIndexPage() {
  const lp = await getLp();
  const [agents, board, listings, lang] = await Promise.all([listAgents(), agencyBoard(), queryListings({}, ALL_LISTINGS), getLang()]);
  const t = makeT(lang);
  await trackPromo('agency', board.map((r) => ({ id: r.agency.id, featured: !!r.agency.featured })), 'impression');

  const byAgent = new Map<string, number>();
  listings.forEach((l) => byAgent.set(l.agentId, (byAgent.get(l.agentId) ?? 0) + 1));

  const sorted = [...agents].sort((a, b) => (byAgent.get(b.id) ?? 0) - (byAgent.get(a.id) ?? 0));
  // ріелтор може бути в кількох агенціях: на картці — основна і «+N», повний список — у підказці й на профілі
  const memberships = await agentAgencies(agents, listings);

  return (
    <div className="wrap">
      <header className="page-top" style={{ paddingBottom: 4 }}>
        <h1 className="page-title">{t('Real-estate agents and agencies in Honduras')}</h1>
        <p className="muted" style={{ marginTop: 8 }}>
          {t('Everyone publishing on Hogarli. Open a card to see what they have listed and how to reach them.')}
        </p>
      </header>

      <section className="section">
        <div className="section__head">
          <h2>{t('Agencies')}</h2>
          <Link className="btn btn--ghost" href={lp('/agents/top/agencies')}>{t('Top agencies of the month')}</Link>
          <Link className="btn btn--primary" href="/agent">{t('Join as an agent')} <Icon name="arrowRight" size={18} /></Link>
        </div>
        <AgencyRow rows={board} />
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="section__head">
          <h2>{t('Realtors')}</h2>
          <Link className="btn btn--ghost" href={lp('/agents/top')}>{t('Top agents of the month')}</Link>
        </div>

        {sorted.length === 0 ? (
          <div className="panel empty">
            <b>{t('No realtors yet.')}</b>
            <p className="muted small" style={{ marginTop: 6 }}>
              {t('The first agency to sign up shows up here with its whole team.')}
            </p>
          </div>
        ) : (
          <div className="grid grid--4">
            {sorted.map((a) => (
              <Link key={a.id} className="person" href={lp(`/agents/${a.id}`)}>
                <Avatar src={a.avatar} name={a.name} />
                <div>
                  <div className="person__name with-ico">
                    {a.name}
                    {a.verified && <Icon name="verified" size={15} className="ico ico--verified" />}
                  </div>
                  {(() => {
                    const ags = memberships.get(a.id) ?? [];
                    if (!ags.length) return <div className="muted small">{t('Independent agent')}</div>;
                    return (
                      <div className="muted small person__org" title={ags.length > 1 ? ags.map((g) => g.name).join(' · ') : undefined}>
                        <span>{ags[0].name}</span>
                        {ags.length > 1 && <span className="person__more">+{ags.length - 1}</span>}
                      </div>
                    );
                  })()}
                  <div className="tiny muted">
                    {nListings(byAgent.get(a.id) ?? 0, lang)}
                    {a.reviews > 0 && ` · ${a.rating} ★ (${a.reviews})`}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <div className="crumbs crumbs--foot small muted"><Link href={lp('/')}>{t('Home')}</Link> · {t('Agents & agencies')}</div>
    </div>
  );
}
