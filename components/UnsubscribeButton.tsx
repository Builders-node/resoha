'use client';
import { useState } from 'react';
import { useT } from './LangProvider';

export default function UnsubscribeButton({ token, what }: { token: string; what: string }) {
  const t = useT();
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'bad'>(token ? 'idle' : 'bad');

  async function go() {
    setState('busy');
    const url = what === 'press' ? '/api/press/unsubscribe' : what === 'marketing' ? '/api/marketing/unsubscribe' : '/api/notify/unsubscribe';
    const res = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, what }),
    });
    setState(res.ok ? 'done' : 'bad');
  }

  if (state === 'done') return (
    <>
      <p className="note-ok">{t('Done. You won’t get these emails any more.')}</p>
      {what !== 'press' && <p className="small muted" style={{ marginTop: 12 }}><a className="link-under" href="/profile#notifications">{t('Choose which emails you get')}</a></p>}
    </>
  );
  if (state === 'bad') return <p className="muted">{t('This link is not valid any more. Change notifications in your account instead.')}</p>;
  return (
    <button className="btn btn--primary btn--lg" onClick={go} disabled={state === 'busy'}>
      {t('Unsubscribe')}
    </button>
  );
}
