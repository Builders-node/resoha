import type { Metadata } from 'next';
import ConnectApproval from '@/components/ConnectApproval';
import EmptyState from '@/components/EmptyState';
import Icon from '@/components/Icon';
import { parseConnect } from '@/lib/apiConnect';
import { apiAccess } from '@/lib/apiKeys';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n';
import { currentUserWithAgency } from '@/lib/session';
import { agencyCan } from '@/lib/teamRoles';

export const metadata: Metadata = { title: 'Connect an app', robots: { index: false } };
export const dynamic = 'force-dynamic';

/**
 * «Connect Hogarli» з іншої системи (міграція 0119): людина входить, бачить, що отримає застосунок,
 * і тисне «Allow» — ключ API й заявки налаштовуються самі, копіювати нічого не треба.
 */
export default async function ConnectPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const c = parseConnect(q);
  if ('error' in c) {
    const t = makeT(await getLang());
    return (
      <div className="wrap gate">
        <EmptyState icon={<Icon name="plug" size={32} />} title={t('This link does not work')}
          text={t(c.error, { app: t('the app') })} />
      </div>
    );
  }
  const { user, agency } = await currentUserWithAgency();
  const agent = user?.role === 'agent';
  const access = agent ? await apiAccess() : { ok: false, plan: '' };
  const here = `/connect?${new URLSearchParams(Object.entries(q).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : [])))}`;
  return (
    <ConnectApproval
      here={here}
      request={{
        app: c.app.id, appName: c.app.name, redirect_uri: c.redirectUri, state: c.state,
        code_challenge: c.challenge, code_challenge_method: 'S256', webhook: c.webhook, company: c.company,
        host: new URL(c.redirectUri).host,
      }}
      signedInAs={user ? { email: user.email ?? '', name: user.name, agent } : null}
      team={agent && user && agency && agencyCan(user, 'listings') ? { id: agency.id, name: agency.name } : null}
      plan={{ ok: access.ok, name: access.plan }}
    />
  );
}
