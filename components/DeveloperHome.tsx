'use client';
import { useEffect, useState } from 'react';
import Icon from './Icon';
import Photo from './Photo';
import Avatar from './Avatar';
import RowActions from './RowActions';
import { usePaged } from './usePaged';
import { SkRows } from './Skeleton';
import EmptyState from './EmptyState';
import { useT } from './LangProvider';
import type { Agent, Developer, Development } from '@/lib/types';
import { AGENCY_ROLES, type AgencyRole } from '@/lib/teamRoles';
import { goCabinetTab, openInCabinet } from '@/lib/cabinetBus';
import { fmtNumber } from '@/lib/format';

type Member = Agent & { agencyRole?: AgencyRole };

/**
 * Головна застройщика в кабінеті: хто це, що йому належить і хто з ним працює.
 * Ланцюжок Developer › Project › Unit видно з одного екрана; команда — люди з доступом, не власники проектів.
 */
export default function DeveloperHome({ developers, dev, onSelect, projects, unitsOf, freeOf, onEdit }: {
  developers: Developer[];
  dev: Developer;
  onSelect: (id: string) => void;
  projects: Development[];
  unitsOf: Record<string, number>;
  freeOf: Record<string, number>;
  onEdit: () => void;
}) {
  const t = useT();
  const [team, setTeam] = useState<Member[] | null>(null);
  useEffect(() => {
    fetch('/api/agency/members').then((r) => r.json())
      .then((d) => setTeam(d.members ?? []))
      .catch(() => setTeam([]));
  }, []);

  const units = projects.reduce((n, p) => n + (unitsOf[p.id] ?? 0), 0);
  const areas = [...new Set(projects.map((p) => p.neighborhood).filter(Boolean))];
  const pg = usePaged(projects, dev.id);
  const people = team?.length ?? 0;

  return (
    <>
      <section className="panel dh-head">
        {developers.length > 1 && (
          <label className="dh-switch">
            <span className="small muted">{t('Developer')}</span>
            <select className="input input--sm" value={dev.id} onChange={(e) => onSelect(e.target.value)} aria-label={t('Switch developer')}>
              {developers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </label>
        )}
        <div className="dh-head__main">
          <span className="dh-head__logo">
            {dev.logo ? <Photo src={dev.logo} alt="" sizes="144px" /> : <span className="co-row__ini" aria-hidden>{initials(dev.name)}</span>}
          </span>
          <div className="dh-head__info">
            <h2 className="dh-head__name">
              <span>{dev.name}</span>
              {dev.verified && <Icon name="verified" size={18} className="ico ico--verified" aria-label={t('Verified')} role="img" />}
            </h2>
            <p className="dh-head__meta">
              {[t('Developer'), areas.slice(0, 2).join(', ')].filter(Boolean).join(' · ')}
              {' · '}{t('public page')}{' '}
              <a className="link-under" href={`/developers/${dev.slug}`} target="_blank" rel="noreferrer">hogarli.com/developers/{dev.slug}</a>
            </p>
            <div className="co-links dh-head__chips">
              <span className="co-link"><Icon name="crane" size={16} /><b>{fmtNumber(projects.length)}</b> {t(projects.length === 1 ? 'project' : 'projects')}</span>
              <span className="co-link"><Icon name="home" size={16} /><b>{fmtNumber(units)}</b> {t(units === 1 ? 'unit' : 'units')}</span>
              {team && <button type="button" className="co-link" onClick={() => goCabinetTab('team')}>
                <Icon name="users" size={16} /><b>{fmtNumber(people)}</b> {t(people === 1 ? 'person in the team' : 'people in the team')}
              </button>}
            </div>
          </div>
          <div className="dh-head__acts">
            <a className="btn btn--ghost" href={`/developers/${dev.slug}`} target="_blank" rel="noreferrer"><Icon name="eye" size={18} />{t('Open page')}</a>
            <button type="button" className="btn btn--primary" onClick={onEdit}><Icon name="pencil" size={18} />{t('Edit developer')}</button>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="fgroup__head">
          <h3>{t('Projects')}</h3>
          <button type="button" className="btn" onClick={() => openInCabinet('developments', 'new', dev.id)}>{t('+ New project')}</button>
        </div>
        {!projects.length ? (
          <EmptyState icon={<Icon name="crane" size={28} />} title={t('No projects yet')}
            text={t('Add the first project of {name} — its buildings and units come next.', { name: dev.name })} />
        ) : (
          <>
            <table className="table dh-projects">
              <thead><tr><th>{t('Project')}</th><th>{t('Units')}</th><th>{t('Status')}</th><th></th></tr></thead>
              <tbody>
                {pg.rows.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <button type="button" className="dev-table__name" onClick={() => openInCabinet('developments', p.id)}>
                        <Photo className="thumb" src={p.photos[0]} label="" />
                        <span className="dh-projects__name">
                          <b className="tbl-title" title={p.name}>{p.name}</b>
                          <span className="small muted">{[p.neighborhood, p.completion].filter(Boolean).join(' · ') || '—'}</span>
                        </span>
                      </button>
                    </td>
                    <td className="small" data-label={t('Units')}>
                      <button type="button" className="link-under" onClick={() => openInCabinet('developments', p.id, 'units')}>
                        {t('{n} total', { n: fmtNumber(unitsOf[p.id] ?? 0) })}
                      </button>
                      <span className="muted"> · {t('{n} free', { n: fmtNumber(freeOf[p.id] ?? 0) })}</span>
                    </td>
                    <td data-label={t('Status')}>
                      {p.active
                        ? <span className="pill pill--on">{t('Published')}</span>
                        : <span className={`pill ${p.planWait ? 'pill--warn' : 'pill--off'}`}>{t(p.planWait ? 'Waiting for plan' : 'Hidden')}</span>}
                    </td>
                    <td className="td--act">
                      <RowActions label={t('More actions')} actions={[
                        { label: t('Edit project'), icon: 'pencil', onClick: () => openInCabinet('developments', p.id) },
                        { label: t('Buildings & units'), icon: 'building', onClick: () => openInCabinet('developments', p.id, 'units') },
                        { label: t('Open page'), icon: 'eye', href: `/developments/${p.slug}`, newTab: true, menu: true },
                        { label: t('Booklet PDF'), icon: 'download', href: `/developments/${p.slug}/booklet`, newTab: true, menu: true },
                        { label: t('Price list PDF'), icon: 'download', href: `/developments/${p.slug}/price-list`, newTab: true, menu: true },
                        { label: t('Move to another developer'), icon: 'link', menu: true, onClick: () => openInCabinet('developments', p.id, 'overview') },
                      ]} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pg.pager}
          </>
        )}
      </section>

      <section className="panel">
        <div className="fgroup__head">
          <h3>{t('Who works here')}</h3>
          <button type="button" className="btn" onClick={() => goCabinetTab('team')}>{t('Manage team')}</button>
        </div>
        {team === null ? <SkRows n={2} title={false} /> : (
          <ul className="dh-team">
            {team.map((m) => {
              const role = AGENCY_ROLES.find((r) => r.role === (m.agencyRole ?? (m.isOwner ? 'owner' : 'agent'))) ?? AGENCY_ROLES[4];
              return (
                <li key={m.id} className="dh-team__row">
                  <Avatar src={m.avatar} name={m.name} className="ava--44" />
                  <span className="dh-team__who">
                    <b>{m.name}</b>
                    <span className="small muted">{t(role.label)} · {t(role.hint)}</span>
                  </span>
                  {m.isAdmin && <span className="pill pill--ink">{t('Hogarli team')}</span>}
                </li>
              );
            })}
            {!team.length && <li className="dh-team__row small muted">{t('Only you for now. Invite people on the Team tab.')}</li>}
          </ul>
        )}
        <p className="small muted dh-team__note">
          <Icon name="info" size={16} />
          {t('The team is the people with access. Projects and units belong to the developer, not to a person.')}
        </p>
      </section>
    </>
  );
}

function initials(name: string) {
  const w = name.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? '') + (w[1]?.[0] ?? '')).toUpperCase() || '·';
}
