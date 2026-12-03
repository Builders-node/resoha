'use client';
import { useEffect } from 'react';

/**
 * Плавне закриття всіх модалок і нижніх листів одним місцем. React прибирає вікно з DOM миттєво,
 * тож коли зникає `.modal.is-open` (або з нього знімають is-open) чи `.sheet-wrap`, ми на мить кладемо
 * в body його неактивну копію з класом `.is-closing`: фон гасне, вікно опускається (на телефоні —
 * з'їжджає вниз), і копія зникає після анімації. Відкриття анімує сам CSS (globals.css).
 */
const SEL = '.modal, .sheet-wrap';

function ghost(el: Element) {
  if (!(el instanceof HTMLElement)) return;
  const isModal = el.classList.contains('modal');
  if (!isModal && !el.classList.contains('sheet-wrap')) return;
  if (el.classList.contains('is-closing')) return;
  const copy = el.cloneNode(true) as HTMLElement;
  if (isModal) copy.classList.add('is-open');
  copy.classList.add('is-closing');
  copy.setAttribute('aria-hidden', 'true');
  copy.inert = true;
  copy.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
  copy.removeAttribute('id');
  document.body.appendChild(copy);
  const done = () => copy.remove();
  copy.addEventListener('animationend', (e) => { if (e.target === copy) done(); });
  window.setTimeout(done, 400);
}

export default function ModalMotion() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const mo = new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === 'attributes') {
          const el = r.target as HTMLElement;
          // модалка, яку ховають зняттям is-open (фільтри каталогу)
          if (el.classList.contains('modal') && !el.classList.contains('is-open') && (r.oldValue ?? '').split(' ').includes('is-open')) ghost(el);
          continue;
        }
        r.removedNodes.forEach((n) => {
          if (!(n instanceof HTMLElement) || n.classList.contains('is-closing')) return;
          if (n.matches(SEL)) {
            if (!n.classList.contains('modal') || n.classList.contains('is-open')) ghost(n);
            return;
          }
          n.querySelectorAll<HTMLElement>('.modal.is-open, .sheet-wrap').forEach(ghost);
        });
      }
    });
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    return () => mo.disconnect();
  }, []);
  return null;
}
