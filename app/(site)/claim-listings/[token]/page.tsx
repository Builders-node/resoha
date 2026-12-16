import type { Metadata } from 'next';
import ClaimInvite from '@/components/ClaimInvite';
import EmptyState from '@/components/EmptyState';
import Icon from '@/components/Icon';
import LangProvider from '@/components/LangProvider';
import { currentUser } from '@/lib/session';
import { claimOpen } from '@/lib/listingClaims';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n';

export const metadata: Metadata = { title: 'Claim your listings', robots: { index: false } };
export const dynamic = 'force-dynamic';

/**
 * Ссылка из письма «ваши объявления уже на Hogarli» (миграция 0116). Ссылка сама доказывает доступ
 * к ящику, так что войти можно с любым email. Страница — на языке письма.
 */
export default async function ClaimListingsPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [info, user] = await Promise.all([claimOpen(token), currentUser()]);

  if (!info) {
    const t = makeT(await getLang());
    return (
      <div className="wrap gate">
        <EmptyState icon={<Icon name="link" size={32} />} title={t('Link not found')}
          text={t('The link may be incomplete or was replaced by a newer one. Ask Hogarli for a new link.')} />
      </div>
    );
  }

  return (
    <LangProvider lang={info.lang}>
      <ClaimInvite token={token} info={info} signedInAs={user?.email ?? null} />
    </LangProvider>
  );
}
