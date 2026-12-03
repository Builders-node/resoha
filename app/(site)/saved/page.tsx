import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import GuestSaved from '@/components/GuestSaved';
import UserAccount from '@/components/UserAccount';
import { getSession } from '@/lib/session';
import { SITE_NAME } from '@/lib/site';

// список живе в браузері конкретної людини — індексувати нічого
export const metadata: Metadata = { title: `Saved listings | ${SITE_NAME}`, robots: { index: false } };

export default async function SavedPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  // залогінений бачить збережене з акаунта тут же, без переходу на /account:
  // у застосунку з головного екрана перекидання миготіло чужою назвою в шапці
  const session = await getSession();
  if (!session) return <GuestSaved />;
  const { tab } = await searchParams;
  if (tab === 'profile') redirect('/profile');
  return <UserAccount session={session} initialTab={tab} />;
}
