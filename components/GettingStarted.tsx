'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import Icon, { type IconName } from './Icon';
import { useT } from './LangProvider';
import { toast } from './Toaster';
import { checklistHidden, hideChecklist, startTour, TOUR_EVENT, tourDone } from '@/lib/cabinetTour';
import type { Tab } from '@/lib/agentTabs';

type Step = {
  id: string; icon: IconName; title: string; text: string; done: boolean;
  /** «Under review» замість галочки: крок зроблено з нашого боку, чекаємо модерацію */
  note?: string;
  act: string; href?: string; onClick?: () => void;
};

/**
 * «Get started» — чек-лист перших кроків ріелтора над вмістом кабінету (DESIGN.md §14).
 * Кожен крок перевіряється за справжніми даними (фото, контакти, оголошення, години показів,
 * перевірка, агенція), а не за кліком. Сховати можна хрестиком; зникає сам, коли все зроблено.
 */
export default function GettingStarted({ meId, avatar, contacts, total, active, verified, inAgency, isOwner, members, onAdd, go, onShown }: {
  meId: string; avatar: boolean; contacts: boolean; total: number; active: number; verified: boolean;
  inAgency: boolean; isOwner: boolean; members: number;
  onAdd: () => void; go: (tab: Tab) => void; onShown?: (shown: boolean) => void;
}) {
  const t = useT();
  const [hidden, setHidden] = useState(true);
  const [toured, setToured] = useState(false);
  const [hours, setHours] = useState<boolean | null>(null);
  const [review, setReview] = useState(false);

  useEffect(() => {
    setHidden(checklistHidden(meId));
    setToured(tourDone(meId));
    const on = () => setTimeout(() => setToured(tourDone(meId)), 0);
    window.addEventListener(TOUR_EVENT + ':done', on);
    return () => window.removeEventListener(TOUR_EVENT + ':done', on);
  }, [meId]);

  useEffect(() => {
    if (hidden) return;
    fetch('/api/profile/viewing-hours', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null))
      .then((d) => setHours(Boolean(d?.custom) || d?.enabled === false)).catch(() => setHours(false));
    if (!verified) {
      fetch('/api/verification?kind=agent', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null))
        .then((d) => setReview((d?.items ?? []).some((x: { status: string }) => x.status === 'pending'))).catch(() => {});
    }
  }, [hidden, verified]);


  const steps: Step[] = [
    { id: 'photo', icon: 'camera', title: 'Add a profile photo', text: 'A real face next to a listing gets more replies than a logo.',
      done: avatar, act: 'Add photo', href: '/profile' },
    { id: 'contacts', icon: 'phone', title: 'Add your phone or WhatsApp', text: 'Without it buyers can’t message you from your listings.',
      done: contacts, act: 'Add contacts', href: '/profile' },
    { id: 'listing', icon: 'plus', title: 'Add your first listing', text: 'Photos, price and location — about five minutes.',
      done: total > 0, act: 'Add listing', onClick: onAdd },
    { id: 'publish', icon: 'eye', title: 'Publish it', text: 'Drafts are only visible to you. Publish to show it in search.',
      done: active > 0, act: 'Open listings', onClick: () => go('listings') },
    { id: 'hours', icon: 'calendar', title: 'Set your viewing hours', text: 'Buyers book a viewing straight from your listing.',
      done: !!hours, act: 'Set hours', onClick: () => go('visits') },
    { id: 'verify', icon: 'verified', title: 'Get the verified badge', text: 'Send a licence or ID — buyers trust verified realtors more.',
      done: verified || review, note: !verified && review ? 'Under review' : undefined, act: 'Get verified', href: '/profile#verify' },
    isOwner
      ? { id: 'team', icon: 'users', title: 'Invite your realtors', text: 'Send a code, and their listings go out under your brand.',
          done: members > 1, act: 'Invite', onClick: () => go('people') }
      : { id: 'team', icon: 'users', title: 'Join or create an agency', text: 'Have an invite code? List under their brand — or start your own team.',
          done: inAgency, act: 'Open', onClick: () => go('team') },
    { id: 'tour', icon: 'compass', title: 'Take the dashboard tour', text: 'One minute: what each section of the dashboard is for.',
      done: toured, act: 'Start tour', onClick: startTour },
  ];
  const done = steps.filter((s) => s.done).length;
  const shown = !hidden && hours !== null && done < steps.length;
  useEffect(() => { onShown?.(shown); }, [shown, onShown]);
  if (!shown) return null;
  const next = steps.find((s) => !s.done)!;

  function hide() {
    hideChecklist(meId);
    setHidden(true);
    toast(t('Checklist hidden. The dashboard tour stays in your menu.'));
  }

  return (
    <section className="gs" aria-labelledby="gs-title">
      <div className="gs__top" data-tour="checklist">
      <div className="gs__head">
        <div className="gs__hd">
          <h3 id="gs-title">{t('Get started on Hogarli')}</h3>
          <span className="gs__n">{t('{done} of {total} done', { done, total: steps.length })}</span>
        </div>
        <button type="button" className="gs__x" aria-label={t('Hide checklist')} title={t('Hide checklist')} onClick={hide}>
          <Icon name="close" size={16} />
        </button>
      </div>
      <div className="gs__bar" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done}>
        <span style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>
      </div>

      <ol className="gs__list">
        {steps.map((s) => {
          const body = <>
            <span className={`gs__tick ${s.done ? 'is-done' : ''}`} aria-hidden="true">
              {s.done ? <Icon name="check" size={14} /> : <Icon name={s.icon} size={16} />}
            </span>
            <span className="gs__txt">
              <b>{t(s.title)}</b>
              {!s.done && <span>{t(s.text)}</span>}
            </span>
            {s.note ? <span className="pill pill--warn">{t(s.note)}</span>
              : s.done ? <span className="gs__ok">{t('Done')}</span>
              : <span className={`btn btn--sm ${s === next ? 'btn--primary' : 'btn--ghost'} gs__act`}>{t(s.act)}</span>}
          </>;
          const cls = `gs__row ${s.done ? 'is-done' : ''} ${s === next ? 'is-next' : ''}`;
          if (s.done) return <li key={s.id} className={cls}>{body}</li>;
          return (
            <li key={s.id}>
              {s.href
                ? <Link className={cls} href={s.href}>{body}</Link>
                : <button type="button" className={cls} onClick={s.onClick}>{body}</button>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
