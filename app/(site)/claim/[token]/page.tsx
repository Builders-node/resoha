import type { Metadata } from 'next';
import ClaimAccount from '@/components/ClaimAccount';
import EmptyState from '@/components/EmptyState';
import Icon from '@/components/Icon';
import LangProvider from '@/components/LangProvider';
import { currentUser } from '@/lib/session';
import { openInvite } from '@/lib/accountInvites';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n';

export const metadata: Metadata = { title: 'Activate your account', robots: { index: false } };
export const dynamic = 'force-dynamic';

/**
 * Посилання з листа «Activate my account»: акаунт, який завів для людини адмін Hogarli (міграція 0080).
 * Сторінка мовою запрошення — її обрав адмін, коли заводив акаунт.
 */
export default async function ClaimPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [info, user] = await Promise.all([openInvite(token), currentUser()]);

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
      <ClaimAccount token={token} info={info} signedInAs={user?.email ?? null} />
    </LangProvider>
  );
}
