/** Сторінка учасника рейтингу (окремо від lib/rankings, щоб клієнтська таблиця не тягнула базу) */
export const rankHref = (kind: 'agent' | 'agency' | 'developer', slug: string) =>
  kind === 'agent' ? `/agents/${slug}` : kind === 'agency' ? `/agency/${slug}` : `/developers/${slug}`;
