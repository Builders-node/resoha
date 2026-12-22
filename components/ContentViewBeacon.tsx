'use client';
import { useEffect } from 'react';

/** Перегляд статті чи гайда для колонки «Views» у /write (міграція 0125). Як ViewBeacon: лише видима сторінка, без ботів. */
export default function ContentViewBeacon({ kind, slug }: { kind: 'post' | 'guide'; slug: string }) {
  useEffect(() => {
    if (navigator.webdriver) return;
    let sent = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const send = () => {
      if (sent) return;
      sent = true;
      fetch('/api/content/view', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind, slug }), keepalive: true,
      }).catch(() => {});
    };
    const arm = () => {
      if (document.visibilityState !== 'visible' || sent) return;
      clearTimeout(timer);
      timer = setTimeout(send, 1000);
    };
    const onVis = () => (document.visibilityState === 'visible' ? arm() : clearTimeout(timer));
    arm();
    document.addEventListener('visibilitychange', onVis);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', onVis); };
  }, [kind, slug]);
  return null;
}
