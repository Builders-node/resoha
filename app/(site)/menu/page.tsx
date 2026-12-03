import type { Metadata } from 'next';
import MenuHub from '@/components/MenuHub';
import { getSession } from '@/lib/session';
import { SITE_NAME } from '@/lib/site';

// особиста сторінка-меню: індексувати нічого
export const metadata: Metadata = { title: `Profile | ${SITE_NAME}`, robots: { index: false } };

/** Вкладка «Profile» нижньої панелі на телефоні: усі розділи сайту й кабінету рядами, замість листа «Other». */
export default async function MenuPage() {
  const session = await getSession();
  return <MenuHub session={session} />;
}
