'use client';
import { useState } from 'react';
import Link from 'next/link';
import Icon from './Icon';
import AdminModal from './AdminModal';
import { TeamLogo } from './TeamSwitcher';
import { useT } from './LangProvider';
import type { Agency } from '@/lib/types';

export type AgentAgencyItem = { id: string; name: string; href: string; meta: string; logo?: string | null; brand?: string | null };

/**
 * Агенції ріелтора на профілі (DESIGN.md §14): у рядку — лише основна й пілюля «+N agencies»,
 * повний список — у модалці рядками з лого, назвою й «роль · N listings».
 */
export default function AgentAgencies({ agent, items }: { agent: string; items: AgentAgencyItem[] }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [main] = items;
  if (!main) return null;
  return (
    <span className="agent-hero__agencies">
      <Link className="agent-hero__agency" href={main.href}>
        <Icon name="building" size={16} /><span>{main.name}</span>
      </Link>
      {items.length > 1 && (
        <button type="button" className="agent-hero__more" onClick={() => setOpen(true)} aria-haspopup="dialog">
          {t(items.length === 2 ? '+{n} agency' : '+{n} agencies', { n: items.length - 1 })}
        </button>
      )}
      {open && (
        <AdminModal title={t('Agencies')} sub={t('{name} works with {n} agencies', { name: agent, n: items.length })}
          onClose={() => setOpen(false)}>
          <div className="agent-orgs">
            {items.map((g) => (
              <Link key={g.id} className="agent-org" href={g.href} onClick={() => setOpen(false)}>
                <TeamLogo agency={{ name: g.name, logo: g.logo ?? undefined, brand: g.brand ?? undefined } as Agency} />
                <span className="agent-org__txt">
                  <span className="agent-org__name" title={g.name}>{g.name}</span>
                  <span className="agent-org__meta">{g.meta}</span>
                </span>
                <Icon name="chevron" size={16} className="agent-org__chev" />
              </Link>
            ))}
          </div>
        </AdminModal>
      )}
    </span>
  );
}
