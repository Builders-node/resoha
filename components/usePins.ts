'use client';
import { useCallback, useEffect, useState } from 'react';
import type { PinKind } from '@/lib/db';

/**
 * Особисті закріплені рядки (компанії, агенції, ЖК): закріплене стоїть у списку першим
 * і має свою вкладку «Pinned». Перемикання оптимістичне — сервер лише підтверджує.
 */
export function usePins(kind: PinKind) {
  const [ids, setIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    let live = true;
    fetch(`/api/pins?kind=${kind}`).then((r) => r.json()).then((d) => { if (live) setIds(new Set(d.ids ?? [])); }).catch(() => {});
    return () => { live = false; };
  }, [kind]);

  const toggle = useCallback(async (id: string) => {
    const on = !ids.has(id);
    setIds((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
    const res = await fetch('/api/pins', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, id, on }),
    }).catch(() => null);
    const d = res?.ok ? await res.json().catch(() => null) : null;
    if (d?.ids) setIds(new Set(d.ids));
    else setIds((s) => { const n = new Set(s); if (on) n.delete(id); else n.add(id); return n; });
    return !!d;
  }, [ids, kind]);

  /** Закріплені — нагору, решта — у своєму порядку */
  const pinFirst = useCallback(<T,>(list: T[], idOf: (x: T) => string) =>
    ids.size ? [...list.filter((x) => ids.has(idOf(x))), ...list.filter((x) => !ids.has(idOf(x)))] : list, [ids]);

  return { pinned: ids, isPinned: (id: string) => ids.has(id), toggle, pinFirst };
}
