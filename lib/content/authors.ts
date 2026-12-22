import { GUIDES, type Guide } from './guides';

/**
 * Автори гайдів — люди, а не «команда сайту». Сторінка /authors/<slug> показує, хто пише,
 * його роль і всі його тексти, а розмітка Person із `url` звʼязує автора з кожною статтею
 * (E-E-A-T для Google, «хто це сказав» для ChatGPT і Perplexity).
 * Лише правдиві факти: без вигаданих фото, дипломів і профілів. `sameAs` — тільки справжні
 * сторінки людини (LinkedIn тощо), коли вона їх дала.
 *
 * З міграції 0121 сайт читає статті з бази (lib/content/store.ts), а цей файл — запас на випадок,
 * коли бази немає, і джерело для scripts/content-seed.ts. Правка тут на живий сайт уже не потрапляє:
 * правте текст у редакторі: Admin → Blog або /write для авторів (міграція 0124).
 */
export type AuthorProfile = {
  slug: string;
  name: string;
  role: string;
  /** кілька речень про людину; підтримує **жирний** і [посилання](/шлях) */
  about: string[];
  /** справжні профілі людини поза сайтом */
  sameAs: string[];
  /** справжнє фото людини (з бази, content_authors.photo); немає — без фото */
  photo?: string;
  /** акаунт на сайті, якщо автор пише сам (content_authors.user_id, міграція 0124) */
  userId?: string;
};

export const AUTHORS: AuthorProfile[] = [
  {
    slug: 'taras-chaus',
    name: 'Taras Chaus',
    role: 'CBDO at Hogarli',
    about: [
      'Taras Chaus is CBDO at Hogarli and has lived on Roatán since mid-2026.',
      'Taras writes the Hogarli guides about everyday life on the island: safety, the cost of living and the differences between neighbourhoods. Every guide lists its sources at the end and shows the date they were last checked.',
    ],
    sameAs: ['https://www.linkedin.com/in/taras-chaus-432670154/'],
    photo: 'https://hogarli.com/photos/authors/taras-chaus.jpg',
  },
];

export const authorBySlug = (slug: string) => AUTHORS.find((a) => a.slug === slug);

/** Гайди автора, свіжі першими. */
export const guidesByAuthor = (slug: string): Guide[] =>
  GUIDES.filter((g) => g.author?.slug === slug).sort((a, b) => b.updated.localeCompare(a.updated));
