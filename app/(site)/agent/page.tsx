import { redirect } from 'next/navigation';
import AgentDashboard from '@/components/AgentDashboard';
import { isTab } from '@/lib/agentTabs';
import BecomeRealtor from '@/components/BecomeRealtor';
import LoginGate from '@/components/LoginGate';
import { getSession } from '@/lib/session';

export default async function AgentPage({ searchParams }: { searchParams: Promise<{ tab?: string; edit?: string }> }) {
  const session = await getSession();
  if (!session) {
    return (
      <LoginGate
        role="agent"
        title="Agent dashboard"
        text="Publish listings, answer buyer enquiries and track views. Independent realtors and agencies both live here."
      />
    );
  }
  // один акаунт на людину: покупець стає ріелтором тут же, без нової реєстрації
  if (session.role !== 'agent') return <BecomeRealtor name={session.name} />;

  const { tab, edit } = await searchParams;
  // профіль — не вкладка кабінету, а спільна сторінка для всіх ролей
  if (tab === 'profile') redirect('/profile');
  // ?edit=<id> — кнопка «Edit» на сторінці оголошення: одразу відкриваємо його в редакторі
  if (edit) return <AgentDashboard session={session} initialTab="new" editId={edit} />;
  return <AgentDashboard session={session} initialTab={isTab(tab) ? tab : undefined} />;
}
