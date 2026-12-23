'use client';
import { useState } from 'react';
import Link from 'next/link';
import BlogCover from './BlogCover';
import { useT } from './LangProvider';
import OptImg from './OptImg';
import { usePaged } from './usePaged';
import type { Topic } from '@/lib/content/topics';

export type AuthorText = {
  kind: 'post' | 'guide'; href: string; title: string; description: string; date: string; dateLabel: string;
  /** рубрика статті (колір і значок обкладинки); у гайда — 'buying' */
  topic: Topic;
  icon?: string;
  /** справжнє фото тексту (головне фото гайда); без нього — намальована обкладинка, як у блозі */
  image?: { src: string; alt: string };
};

/**
 * Усі тексти автора одним списком, свіжі першими: вкладки-сегмент All · Articles · Guides
 * (вкладка зʼявляється, лише коли автор пише обидва види). Посилання й дати готує сервер.
 */
export default function AuthorTexts({ items }: { items: AuthorText[] }) {
  const t = useT();
  const [tab, setTab] = useState<'all' | 'post' | 'guide'>('all');
  const posts = items.filter((i) => i.kind === 'post').length;
  const guides = items.length - posts;
  const list = tab === 'all' ? items : items.filter((i) => i.kind === tab);
  const pg = usePaged(list, tab);
  const tabs = [
    { key: 'all' as const, label: t('All'), n: items.length },
    { key: 'post' as const, label: t('Articles'), n: posts },
    { key: 'guide' as const, label: t('Guides'), n: guides },
  ];

  return (
    <>
      {posts > 0 && guides > 0 && (
        <div className="crm-tabs author-texts__tabs" role="tablist">
          {tabs.map((x) => (
            <button key={x.key} type="button" role="tab" aria-selected={tab === x.key}
              className={`crm-tab${tab === x.key ? ' is-on' : ''}`} onClick={() => setTab(x.key)}>
              {x.label} <span className="crm-tab__n">{x.n}</span>
            </button>
          ))}
        </div>
      )}
      <div className="guide-list guide-list--wide">
        {pg.rows.map((i) => (
          <Link key={i.href} className="guide-card author-text" href={i.href}>
            {i.image
              ? <span className="author-text__img"><OptImg src={i.image.src} alt={i.image.alt} sizes="(max-width: 560px) 100vw, (max-width: 1080px) 50vw, 440px" /></span>
              : <BlogCover topic={i.topic} label={t(i.kind === 'post' ? 'Article' : 'Guide')} icon={i.icon} size="card" />}
            <span className="tiny muted">{t(i.kind === 'post' ? 'Article' : 'Guide')}</span>
            <h3 className="guide-card__t">{i.title}</h3>
            <span className="small muted">{i.description}</span>
            <span className="tiny muted">{i.dateLabel}</span>
          </Link>
        ))}
      </div>
      {pg.pager}
    </>
  );
}
