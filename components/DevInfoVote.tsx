'use client';
import { useState } from 'react';
import Icon from './Icon';
import { useT } from './LangProvider';

/** «Is the price information correct?» 👍/👎 під таблицею цін ЖК, як у LUN. Голоси бачить власник ЖК у кабінеті. */
export default function DevInfoVote({ developmentId }: { developmentId: string }) {
  const t = useT();
  const [voted, setVoted] = useState<null | boolean>(null);
  async function vote(ok: boolean) {
    setVoted(ok);
    await fetch(`/api/developments/${developmentId}/feedback`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ok }),
    }).catch(() => {});
  }
  return (
    <div className="dev-vote small">
      {voted === null ? (
        <>
          <span className="muted">{t('Is the price information correct?')}</span>
          <button type="button" className="btn btn--sm btn--ghost btn--icon" onClick={() => vote(true)} title={t('Yes, it is correct')} aria-label={t('Yes, it is correct')}>
            <Icon name="thumbUp" size={16} /></button>
          <button type="button" className="btn btn--sm btn--ghost btn--icon" onClick={() => vote(false)} title={t('No, something is out of date')} aria-label={t('No, something is out of date')}>
            <Icon name="thumbDown" size={16} /></button>
        </>
      ) : (
        <span className="muted with-ico"><Icon name="check" size={16} /> {t(voted ? 'Thanks for checking.' : 'Thanks — the developer will see your note.')}</span>
      )}
    </div>
  );
}
