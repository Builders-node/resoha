/**
 * Alt-текст фото оголошення (міграція 0126): ріелтор описує, що на фото, — для Google Images і читачів екрана.
 * Зберігаємо як { url фото: текст }, як і кімнати фототуру: порядок фото міняють, а підпис лишається своїм.
 * Порожньо — alt складаємо самі з назви оголошення, кімнати й номера фото.
 */
export type PhotoAlts = Record<string, string>;

/** Google радить коротко; 125 знаків — межа, після якої читачі екрана ріжуть текст */
export const ALT_MAX = 125;

const tidy = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, ALT_MAX);

/** Лише рядки і, якщо передано, лише фото, що ще є в оголошенні. */
export function cleanPhotoAlts(raw: unknown, photos?: string[]): PhotoAlts {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const keep = photos ? new Set(photos) : null;
  const out: PhotoAlts = {};
  for (const [url, alt] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof alt !== 'string' || (keep && !keep.has(url))) continue;
    const text = tidy(alt);
    if (text) out[url] = text;
  }
  return out;
}

/**
 * Alt для фото: підпис ріелтора, а без нього — «Назва — Kitchen, photo 4» (кімната, якщо позначена).
 * room і photoN — уже перекладені підписи, щоб функцію можна було кликати і на сервері, і в браузері.
 */
export function photoAlt(url: string, alts: PhotoAlts | undefined, title: string, photoN: string, room?: string) {
  const own = alts?.[url];
  if (own) return own;
  return room ? `${title} — ${room}, ${photoN}` : `${title} — ${photoN}`;
}
