import Link from 'next/link';
import AdminPanel from '@/components/AdminPanel';
import AuthLink from '@/components/AuthLink';
import EmptyState from '@/components/EmptyState';
import Icon from '@/components/Icon';
import { getSession } from '@/lib/session';

export const metadata = { title: 'Admin — Hogarli Roatán' };

export default async function AdminPage() {
  const session = await getSession();

  if (!session?.isAdmin) {
    return (
      <div className="wrap gate">
        <EmptyState icon={<Icon name="deed" size={32} />} title="Admin area"
          text={session
            ? 'This account does not have platform admin rights.'
            : 'Sign in with an admin account to moderate listings, agencies and reviews.'}>
          {session
            ? <Link className="btn btn--primary" href="/">Back to the site</Link>
            : <AuthLink className="btn btn--primary">Sign in</AuthLink>}
        </EmptyState>
      </div>
    );
  }

  // посилання з листів ведуть одразу у вкладку (/admin?tab=verification) — її читає сама панель з адреси
  return <AdminPanel session={session} />;
}
