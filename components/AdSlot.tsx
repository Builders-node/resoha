import AdUnit from '@/components/AdUnit';
import { ADSENSE_CLIENT, ADSENSE_SLOT, adsOn } from '@/lib/ads';
import { getT } from '@/lib/i18n/server';

/** Рекламний блок для статей блогу й гайдів. Поза ними не ставимо — див. lib/ads.ts. */
export default async function AdSlot() {
  if (!adsOn) return null;
  const t = await getT();
  return <AdUnit client={ADSENSE_CLIENT!} slot={ADSENSE_SLOT!} label={t('Advertisement')} />;
}
