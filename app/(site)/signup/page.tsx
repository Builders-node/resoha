import { redirect } from 'next/navigation';
import { isAuthMode } from '@/lib/auth-modal';
import { getSession } from '@/lib/session';

type SP = Record<string, string | string[] | undefined>;

/**
 * Реєстрація теж у модалці; ?as=agent|agency зберігаємо, щоб відкрити потрібну вкладку.
 * Залогінений покупець з ?as=agent|agency (кнопка на /for-agents) — у /agent, де BecomeRealtor
 * перемикає роль у цьому ж акаунті; новий акаунт йому не потрібен.
 */
export default async function SignupPage({ searchParams }: { searchParams: Promise<SP> }) {
  const session = await getSession();
  const raw = (await searchParams).as;
  const as = Array.isArray(raw) ? raw[0] : raw;
  if (session) redirect(session.role === 'agent' || as === 'agent' || as === 'agency' ? '/agent' : '/account');

  redirect(isAuthMode(as) ? `/?auth=signup&as=${as}` : '/?auth=signup');
}
