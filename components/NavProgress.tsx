'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

/**
 * Тонкая оранжевая полоска сверху экрана, пока грузится следующая страница (DESIGN.md, раздел 11).
 *
 * Без неё клик по ссылке выглядел так, будто ничего не произошло: старая страница стоит, пока сервер
 * не ответит. Полоска появляется сразу на клик по внутренней ссылке (и на «назад / вперёд»), ползёт
 * к 90% и добегает до конца, когда адрес сменился. Это не спиннер: место под контент держат
 * скелетоны loading.tsx, а полоска только говорит «уже идём».
 */
export default function NavProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [width, setWidth] = useState(0);
  const [visible, setVisible] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const hide = useRef<ReturnType<typeof setTimeout> | null>(null);
  const running = useRef(false);

  useEffect(() => {
    const stop = () => {
      if (timer.current) clearInterval(timer.current);
      timer.current = null;
    };

    const done = () => {
      running.current = false;
      stop();
      setVisible(false);
      setWidth(0);
    };

    const start = () => {
      if (running.current) return;
      running.current = true;
      if (hide.current) clearTimeout(hide.current);
      stop();
      setVisible(true);
      setWidth(8);
      // быстро до трети, дальше всё медленнее — но не до конца, пока страница не пришла
      timer.current = setInterval(() => setWidth((w) => (w >= 90 ? w : w + (90 - w) * 0.08)), 200);
      // ссылка, которая сама отменила переход (открыла окно и т. п.), не должна оставить полоску навсегда
      hide.current = setTimeout(done, 15000);
    };

    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a');
      if (!a || !a.href || a.hasAttribute('download')) return;
      if (a.target && a.target !== '_self') return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      // якорь на той же странице и ссылка на саму себя — загрузки нет
      if (url.pathname === location.pathname && url.search === location.search) return;
      // файлы и API (PDF, CSV, фиды) открываются не как страница
      if (/^\/(api|feeds)\//.test(url.pathname) || /\.[a-z0-9]{2,4}$/i.test(url.pathname)) return;
      start();
    };

    window.addEventListener('click', onClick, true);
    window.addEventListener('popstate', start);
    // для программной навигации (router.push) — компоненты могут попросить полоску сами
    window.addEventListener('hogarli:navstart', start);
    return () => {
      window.removeEventListener('click', onClick, true);
      window.removeEventListener('popstate', start);
      window.removeEventListener('hogarli:navstart', start);
      stop();
    };
  }, []);

  // адрес сменился — страница пришла: добегаем до конца и прячем
  useEffect(() => {
    if (!running.current) return;
    running.current = false;
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    if (hide.current) clearTimeout(hide.current);
    setWidth(100);
    hide.current = setTimeout(() => { setVisible(false); setWidth(0); }, 260);
  }, [pathname, search]);

  return (
    <div className={`navprog${visible ? ' is-on' : ''}`} aria-hidden="true">
      <span className="navprog__bar" style={{ transform: `scaleX(${width / 100})` }} />
    </div>
  );
}
