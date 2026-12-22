import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import ContentDesk from '@/components/ContentDesk';
import EmptyState from '@/components/EmptyState';
import Icon from '@/components/Icon';
import LoginGate from '@/components/LoginGate';
import { currentUser } from '@/lib/session';
import { SITE_NAME } from '@/lib/site';

export const metadata: Metadata = { title: `Write | ${SITE_NAME}`, robots: { index: false } };

/**
 * Робоче місце автора (роль Author, міграція 0124): свої статті блогу й гайди, публікація й правка.
 * Роль видає адмін у Admin → People; усі тексти сайту адмін бачить у Admin → Blog.
 */
export default async function WritePage() {
  const user = await currentUser();
  if (!user) {
    return <LoginGate role="user" title="Write" text="Authors write and publish blog articles and guides here once they sign in." signedInAs={null} />;
  }
  if (!user.isAuthor && !user.isAdmin) {
    return (
      <div className="wrap gate">
        <EmptyState icon={<Icon name="pencil" size={32} />} title="For Hogarli authors"
          text="This account can’t write on the blog yet. Ask the Hogarli team to give you the Author role.">
          <Link className="btn btn--primary" href="/blog">Read the blog</Link>
        </EmptyState>
      </div>
    );
  }
  // адмін без ролі автора не пише від себе — усі тексти сайту в Admin → Blog; адмін-автор бачить тут те саме, що й будь-який автор
  if (!user.isAuthor) redirect('/admin?tab=blog');
  return (
    <div className="wrap page">
      <h1>Write</h1>
      <ContentDesk mode="author" />
    </div>
  );
}
