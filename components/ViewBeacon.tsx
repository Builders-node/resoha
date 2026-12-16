'use client';
import { useEffect } from 'react';

/**
 * Перегляд сторінки обʼєкта або ЖК для аналітики. Пишемо з браузера, а не під час рендера:
 * скрапери й прев'ю JavaScript не виконують, тож у «Views» і «Unique visitors» потрапляють люди.
 * Рахуємо, коли сторінка видима (не префетч і не фонова вкладка). Повтори того самого відвідувача відсіює база (track_event).
 */
export default function ViewBeacon({ listingId, developmentId, utm }: {
  listingId?: string; developmentId?: string; utm?: string | null;
}) {
  useEffect(() => {
    if (navigator.webdriver) return;
    let sent = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const send = () => {
      if (sent) return;
      sent = true;
      const body = JSON.stringify({
        kind: developmentId ? 'dev_view' : 'view',
        listingId: listingId ?? null, developmentId: developmentId ?? null,
        ref: document.referrer || null, utm: utm ?? null,
      });
      fetch('/api/track', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {});
    };
    const arm = () => {
      if (document.visibilityState !== 'visible' || sent) return;
      clearTimeout(timer);
      timer = setTimeout(send, 300);
    };
    const onVis = () => (document.visibilityState === 'visible' ? arm() : clearTimeout(timer));
    arm();
    document.addEventListener('visibilitychange', onVis);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', onVis); };
  }, [listingId, developmentId, utm]);
  return null;
}
