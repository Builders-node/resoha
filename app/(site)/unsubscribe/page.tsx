import type { Metadata } from 'next';
import Icon from '@/components/Icon';
import UnsubscribeButton from '@/components/UnsubscribeButton';
import { getT } from '@/lib/i18n/server';
import { ADMIN_CATEGORIES, USER_CATEGORIES } from '@/lib/notifyCategories';

export const metadata: Metadata = { title: 'Unsubscribe', robots: { index: false } };

/** Відписка за посиланням із листа. Кнопкою, а не самим переходом: поштові сканери відкривають посилання. */
export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ t?: string; what?: string }> }) {
  const t = await getT();
  const { t: token = '', what = 'alerts' } = await searchParams;
  const press = what === 'press';
  const marketing = what === 'marketing';
  const cat = [...USER_CATEGORIES, ...ADMIN_CATEGORIES].find((c) => c.key === what) ?? USER_CATEGORIES.find((c) => c.key === 'alerts')!;
  return (
    <div className="wrap" style={{ padding: '92px 0', textAlign: 'center', maxWidth: 560 }}>
      <div className="empty__ico" style={{ display: 'flex', justifyContent: 'center' }}><Icon name="bell" size={46} /></div>
      <h1 style={{ marginTop: 12 }}>{t('Email notifications')}</h1>
      <p className="muted" style={{ margin: '10px 0 24px' }}>
        {marketing
          ? t('Stop the Hogarli email series with tips and guides? Your alerts and account emails stay on.')
          : press
          ? t('Stop the monthly Hogarli Price Index emails for the press?')
          : t('Stop these emails: {what}? You can turn them back on in your profile under Notifications.', { what: t(cat.label) })}
      </p>
      <UnsubscribeButton token={token} what={marketing ? 'marketing' : press ? 'press' : cat.key} />
    </div>
  );
}
