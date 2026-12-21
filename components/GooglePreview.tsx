'use client';
import { useEffect, useRef, useState } from 'react';
import { useLang, useT } from './LangProvider';
import { DESCRIPTION_LIMIT, TITLE_LIMIT, fitTitle, type Snippet } from '@/lib/snippet';
import type { Lang } from '@/lib/i18n';

/**
 * «Як це виглядатиме в Google»: сніпет сторінки так, як його покаже видача, — з тих самих
 * функцій lib/snippet.ts, що й <title> та meta description на сайті. Мови — вкладками:
 * у /es свій заголовок і опис. Довгий заголовок обрізається, як у Google, опис — у два рядки.
 */
export default function GooglePreview({ build, hint }: {
  /** сніпет для мови; змінюється разом із полями форми */
  build: (lang: Lang) => Snippet;
  /** що дописати, щоб опис був своїми словами, а не шаблоном */
  hint?: string;
}) {
  const t = useT();
  const [lang, setLang] = useState<Lang>(useLang());
  const s = build(lang);
  const title = fitTitle(s.title);
  const path = `${lang === 'es' ? '/es' : ''}${s.path}`;
  const crumbs = path.split('/').filter(Boolean).map((p) => (p.length > 14 ? `${p.slice(0, 12)}…` : p));
  const long = title.length > TITLE_LIMIT;

  return (
    <div className="serp">
      <div className="crm-tabs serp__tabs" role="tablist" aria-label={t('Language')}>
        {(['en', 'es'] as Lang[]).map((l) => (
          <button key={l} type="button" role="tab" aria-selected={lang === l}
            className={`crm-tab ${lang === l ? 'is-on' : ''}`} onClick={() => setLang(l)}>
            {l === 'en' ? 'English' : 'Español'}
          </button>
        ))}
      </div>
      <div className="serp__card" lang={lang}>
        <div className="serp__site">
          <span className="serp__fav"><img src="/icon-192.png" alt="" width={18} height={18} /></span>
          <span className="serp__src">
            <span className="serp__name">hogarli.com</span>
            <span className="serp__url">https://www.hogarli.com{crumbs.map((c) => ` › ${c}`).join('')}</span>
          </span>
        </div>
        <div className="serp__title" title={title}>{title}</div>
        <div className="serp__desc">{s.description}</div>
      </div>
      <p className="serp__meta">
        {t('Title: {n} of {max} characters', { n: title.length, max: TITLE_LIMIT })}
        {' · '}
        {t('Description: {n} of {max}', { n: s.description.length, max: DESCRIPTION_LIMIT })}
      </p>
      {long && <p className="serp__note">{t('The title is longer than Google shows: the end is cut off. Shorten the name.')}</p>}
      {s.fromTemplate && hint && <p className="serp__note">{hint}</p>}
    </div>
  );
}

/**
 * Те саме превʼю всередині звичайної (некерованої) форми: читає поля форми, у якій стоїть,
 * і оновлюється з кожним натисканням.
 */
export function FormGooglePreview({ build, hint }: {
  build: (fd: FormData | null, lang: Lang) => Snippet;
  hint?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [fd, setFd] = useState<FormData | null>(null);
  useEffect(() => {
    const form = ref.current?.closest('form');
    if (!form) return;
    const read = () => setFd(new FormData(form));
    read();
    form.addEventListener('input', read);
    form.addEventListener('change', read);
    return () => { form.removeEventListener('input', read); form.removeEventListener('change', read); };
  }, []);
  return <div ref={ref}><GooglePreview build={(lang) => build(fd, lang)} hint={hint} /></div>;
}

/** Значення текстового поля форми; поки форма не прочитана — запасне. */
export const field = (fd: FormData | null, name: string, fallback = '') => {
  const v = fd?.get(name);
  return typeof v === 'string' ? v : fallback;
};
