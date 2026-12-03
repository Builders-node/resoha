/**
 * Онбординг нового акаунта: модалка «1 of 2» після реєстрації (components/Onboarding.tsx).
 * Запустити її можна двома шляхами:
 *  - з браузера — `queueWelcome(kind)` (реєстрація паролем, «Become a realtor»);
 *  - з сервера — `?welcome=<kind>` в адресі (повернення з Google, підтвердження пошти).
 * Показуємо один раз на акаунт у цьому браузері: позначка в localStorage.
 */
export type WelcomeKind = 'buyer' | 'agent' | 'agency' | 'developer';

export const WELCOME_EVENT = 'resoha:welcome';
const PENDING = 'hogarli:welcome';
/** Покупець, що згодом став ріелтором, має побачити й «професійну» гілку — тому ключ на гілку. */
const doneKey = (id: string, kind: WelcomeKind) => `hogarli:welcome-done:${id}:${kind === 'buyer' ? 'buyer' : 'pro'}`;

export const isWelcomeKind = (v: unknown): v is WelcomeKind =>
  v === 'buyer' || v === 'agent' || v === 'agency' || v === 'developer';

export function queueWelcome(kind: WelcomeKind) {
  try { sessionStorage.setItem(PENDING, kind); } catch { /* приватний режим — покажемо через подію */ }
  window.dispatchEvent(new CustomEvent<WelcomeKind>(WELCOME_EVENT, { detail: kind }));
}

export function takePending(): WelcomeKind | null {
  try {
    const v = sessionStorage.getItem(PENDING);
    sessionStorage.removeItem(PENDING);
    return isWelcomeKind(v) ? v : null;
  } catch { return null; }
}

export function welcomeDone(id: string, kind: WelcomeKind): boolean {
  try { return localStorage.getItem(doneKey(id, kind)) === '1'; } catch { return false; }
}

export function markWelcomeDone(id: string, kind: WelcomeKind) {
  try { localStorage.setItem(doneKey(id, kind), '1'); } catch { /* нічого: модалка просто може зʼявитись ще раз */ }
}
