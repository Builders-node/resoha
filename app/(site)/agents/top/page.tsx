import RankingPage, { currentView, rankingMetadata } from '@/components/RankingPage';

export const generateMetadata = () => rankingMetadata('agent', currentView());

/** Публічний рейтинг «Агент місяця» за минулий місяць; агенції й забудовники — /agents/top/agencies, /developers */
export default function TopAgentsPage() {
  return <RankingPage kind="agent" view={currentView()} />;
}
