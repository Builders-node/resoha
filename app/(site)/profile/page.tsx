import type { Metadata } from 'next';
import LoginGate from '@/components/LoginGate';
import ProfilePage from '@/components/ProfilePage';
import { currentUser } from '@/lib/session';
import { SITE_NAME } from '@/lib/site';

export const metadata: Metadata = { title: `Profile | ${SITE_NAME}`, robots: { index: false } };

/**
 * Один профіль для всіх ролей — покупця, ріелтора, власника агенції, забудовника, адміна.
 * Не частина «Saved» і не вкладка кабінету: сюди веде аватар у рейці та картка акаунта в /menu.
 */
export default async function Profile() {
  const user = await currentUser();
  if (!user) {
    return (
      <LoginGate
        role="user"
        title="Profile"
        text="Your name, contacts and notifications live here once you sign in."
        signedInAs={null}
      />
    );
  }
  return <ProfilePage user={user} />;
}
