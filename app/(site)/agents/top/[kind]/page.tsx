import { notFound, permanentRedirect } from 'next/navigation';
import RankingPage, { currentView, rankingMetadata } from '@/components/RankingPage';
import { getLp } from '@/lib/i18n/server';
import { kindFromSlug } from '@/lib/rankings';

type Props = { params: Promise<{ kind: string }> };

export async function generateMetadata({ params }: Props) {
  const kind = kindFromSlug((await params).kind);
  return kind ? rankingMetadata(kind, currentView()) : {};
}

/** Рейтинг агенцій або забудовників за минулий місяць */
export default async function TopOfKindPage({ params }: Props) {
  const kind = kindFromSlug((await params).kind);
  if (!kind) notFound();
  if (kind === 'agent') permanentRedirect((await getLp())('/agents/top'));
  return <RankingPage kind={kind} view={currentView()} />;
}
