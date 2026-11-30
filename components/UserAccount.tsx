'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import AvatarPicker from './AvatarPicker';
import NotifySettings from './NotifySettings';
import Icon, { HeartIcon } from './Icon';
import ListingCard from './ListingCard';
import EmptyState from './EmptyState';
import { toast } from './Toaster';
import { fmtDate } from '@/lib/format';
import { intlLocale } from '@/lib/i18n';
import { fmtVisit } from '@/lib/visits';
import type { Lead, Listing, SavedSearch, Session } from '@/lib/types';
import Avatar from './Avatar';
import TabStrip from './TabStrip';
import { useLang, useT } from './LangProvider';
import { SkCards, SkRows } from './Skeleton';

type Tab = 'fav' | 'searches' | 'developments' | 'enquiries' | 'profile';
const TABS: Tab[] = ['fav', 'searches', 'developments', 'enquiries', 'profile'];
type Followed = { id: string; slug: string; name: string; neighborhood: string; photo: string; since: string };

export default function UserAccount({ session, user, initialTab }: {
  session: Session;
  user: { email: string; phone: string };
  /** /account?tab=developments — з банера «Key updates» на сторінці ЖК */
  initialTab?: string;
}) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(TABS.includes(initialTab as Tab) ? initialTab as Tab : 'fav');
  const [favs, setFavs] = useState<Listing[]>([]);
  const [favIds, setFavIds] = useState<string[]>([]);
  const [searches, setSearches] = useState<SavedSearch[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [followed, setFollowed] = useState<Followed[]>([]);
  const [loading, setLoading] = useState(true);
  const [avatar, setAvatar] = useState(session.avatar);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const [f, s, l, d] = await Promise.all([
      fetch('/api/favorites').then((r) => r.json()),
      fetch('/api/saved-searches').then((r) => r.json()),
      fetch('/api/leads').then((r) => r.json()),
      fetch('/api/developments/following').then((r) => r.json()).catch(() => ({})),
    ]);
    setFavs(f.items ?? []); setFavIds(f.ids ?? []); setSearches(s.items ?? []); setFollowed(d.items ?? []);
    // ріелтору /api/leads віддає ще й вхідні заявки — тут лише ті, що людина надіслала сама
    setLeads((l.items ?? []).filter((x: Lead) => x.userId === session.id));
    setLoading(false);
  }, [session.id]);

  useEffect(() => { load(); }, [load]);

  async function removeSearch(id: string) {
    await fetch(`/api/saved-searches/${id}`, { method: 'DELETE' });
    toast(t('Search removed'));
    load();
  }

  async function unfollow(id: string) {
    await fetch(`/api/developments/${id}/follow`, { method: 'DELETE' });
    toast(t('Unsubscribed'));
    setFollowed((xs) => xs.filter((x) => x.id !== id));
  }

  return (
    <div className="wrap dash">
      <TabStrip>
        <a className={tab === 'fav' ? 'is-active' : ''} onClick={() => setTab('fav')}>
          <HeartIcon filled size={18} /> {t('Saved')} {favIds.length > 0 && <span className="pill pill--off">{favIds.length}</span>}
        </a>
        <a className={tab === 'searches' ? 'is-active' : ''} onClick={() => setTab('searches')}><Icon name="bell" size={18} /> {t('Saved searches')}</a>
        <a className={tab === 'developments' ? 'is-active' : ''} onClick={() => setTab('developments')}>
          <Icon name="building" size={18} /> {t('Developments')} {followed.length > 0 && <span className="pill pill--off">{followed.length}</span>}
        </a>
        <a className={tab === 'enquiries' ? 'is-active' : ''} onClick={() => setTab('enquiries')}>
          <Icon name="chat" size={18} /> {t('My enquiries')} {leads.length > 0 && <span className="pill pill--off">{leads.length}</span>}
        </a>
        {/* у ріелтора профіль із контактами живе в кабінеті ріелтора */}
        {session.role !== 'agent' && (
          <a className={tab === 'profile' ? 'is-active' : ''} onClick={() => setTab('profile')}><Icon name="user" size={18} /> {t('Profile')}</a>
        )}
      </TabStrip>

      <div>
        <div className="profile-head">
          <Avatar src={avatar} name={session.name} />
          <div>
            <h2>{session.name}</h2>
            <div className="muted">{[user.email, user.phone].filter(Boolean).join(' · ')}</div>
            <div className="small muted" style={{ marginTop: 4 }}>
              {session.role === 'agent'
                ? <>{t('Saved homes and searches')} · <Link href="/agent" className="link-accent">{t('Agent dashboard')}</Link></>
                : t('Buyer account')}
            </div>
          </div>
          <Link className="btn btn--primary" href="/listings" style={{ marginLeft: 'auto' }}>{t('Browse listings')}</Link>
        </div>

        {tab === 'fav' && (
          loading ? <SkCards n={3} cols={3} /> :
          favs.length === 0 ? (
            <div className="panel">
              <EmptyState icon={<HeartIcon size={30} />} title={t('No saved properties yet')}
                text={t('Tap the heart on any listing to keep it here — handy for comparing prices and coming back later.')}>
                <Link href="/listings" className="btn btn--primary"><Icon name="search" size={18} /> {t('Browse listings')}</Link>
                <Link href="/developments" className="btn btn--ghost">{t('Browse developments')}</Link>
              </EmptyState>
            </div>
          ) : (
            <div className="grid grid--3">
              {favs.map((l) => <ListingCard key={l.id} listing={l} isFav />)}
            </div>
          )
        )}

        {tab === 'searches' && (
          <div className="panel">
            <h3 style={{ marginBottom: 4 }}>{t('Saved searches')}</h3>
            <p className="muted small" style={{ marginBottom: 16 }}>
              {t('Each one keeps its filters and shows how many properties match right now.')}
            </p>
            {searches.length === 0 ? (
              <EmptyState icon={<Icon name="bell" size={30} />} title={t('No saved searches yet')}
                text={t('Set your filters on the results page and press “Save search” — we will email you when new properties match.')}>
                <Link href="/listings" className="btn btn--primary"><Icon name="search" size={18} /> {t('Browse listings')}</Link>
              </EmptyState>
            ) : searches.map((s) => (
              <div key={s.id} className="lead">
                <div>
                  <b>{s.title}</b>
                  {typeof s.total === 'number' && (
                    <>
                      {' '}<span className="pill pill--off">{t(s.total === 1 ? '{n} match' : '{n} matches', { n: s.total })}</span>
                      {!!s.fresh && <span className="pill pill--on" style={{ marginLeft: 6 }}>{t('+{n} new', { n: s.fresh })}</span>}
                    </>
                  )}
                  <div className="tiny muted" style={{ marginTop: 4 }}>
                    {t('Saved {date}', { date: fmtDate(s.createdAt, lang) })}
                    {!!s.fresh && ` · ${t('{n} added since then', { n: s.fresh })}`}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <Link className="btn btn--sm btn--ghost" href={`/listings?${s.query}`}>{t('Open')}</Link>
                  <button className="btn btn--sm btn--danger btn--icon" title={t('Delete')} aria-label={t('Delete')} onClick={() => removeSearch(s.id)}><Icon name="trash" size={16} /></button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'developments' && (
          <div className="panel">
            <h3 style={{ marginBottom: 4 }}>{t('Development updates')}</h3>
            <p className="muted small" style={{ marginBottom: 16 }}>
              {t('Developments you follow. We email you promotions, construction photos, price and document updates.')}
            </p>
            {loading ? <SkRows n={3} title={false} /> : followed.length === 0 ? (
              <EmptyState icon={<Icon name="building" size={30} />} title={t('No subscriptions yet')}
                text={t('Press “Subscribe” at the bottom of a development page to get its news here and by email.')}>
                <Link href="/developments" className="btn btn--primary"><Icon name="building" size={18} /> {t('Browse developments')}</Link>
              </EmptyState>
            ) : followed.map((d) => (
              <div key={d.id} className="lead">
                <div style={{ display: 'flex', gap: 12, alignItems: 'center', minWidth: 0 }}>
                  {d.photo && <img src={d.photo} alt="" width={64} height={48} style={{ borderRadius: 8, objectFit: 'cover', flex: 'none' }} />}
                  <div>
                    <b>{d.name}</b>
                    <div className="tiny muted" style={{ marginTop: 4 }}>
                      {[d.neighborhood, t('Subscribed {date}', { date: fmtDate(d.since, lang) })].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <Link className="btn btn--sm btn--ghost" href={`/developments/${d.slug}`}>{t('Open')}</Link>
                  <button className="btn btn--sm btn--ghost" onClick={() => unfollow(d.id)}>{t('Unsubscribe')}</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'enquiries' && (
          <div className="panel">
            <h3 style={{ marginBottom: 4 }}>{t('My enquiries')}</h3>
            <p className="muted small" style={{ marginBottom: 16 }}>
              {t('Everything you sent from a property page. “Handled” means the agent has worked it.')}
            </p>
            {leads.length === 0 ? (
              <EmptyState icon={<Icon name="chat" size={30} />} title={t('No enquiries yet')}
                text={t('Open a listing and ask the agent for a viewing — your messages will appear here.')}>
                <Link href="/listings" className="btn btn--primary"><Icon name="search" size={18} /> {t('Browse listings')}</Link>
              </EmptyState>
            ) : leads.map((l) => (
              <div key={l.id} className="lead">
                <div>
                  <Link href={l.channel === 'visit' && l.developmentSlug ? `/developments/${l.developmentSlug}` : `/listings/${l.listingId}`}
                    style={{ fontWeight: 700 }}>
                    {(l.channel === 'visit' && l.developmentName) || l.listingTitle || t('Listing')}
                  </Link>
                  <span className={`pill ${l.status === 'new' ? 'pill--off' : 'pill--on'}`} style={{ marginLeft: 8 }}>
                    {l.channel === 'whatsapp' ? t('Sent on WhatsApp') : l.status === 'new' ? t('Awaiting reply') : t('Handled')}
                  </span>
                  {l.visitAt && (
                    <p className="small" style={{ margin: '6px 0 0' }}>
                      <Icon name="calendar" size={15} /> {t('Office visit')} · <b>{fmtVisit(l.visitAt, intlLocale(lang))}</b>
                    </p>
                  )}
                  {l.message && <p className="muted small" style={{ margin: '6px 0 0', whiteSpace: 'pre-line' }}>{l.message}</p>}
                  <div className="tiny muted" style={{ marginTop: 6 }}>
                    {t('Sent {date}', { date: fmtDate(l.createdAt, lang) })}{l.agentName && ` · ${t('agent: {name}', { name: l.agentName })}`}
                  </div>
                </div>
                <Link className="btn btn--sm btn--ghost" href={`/listings/${l.listingId}`}>{t('Open listing')}</Link>
              </div>
            ))}
          </div>
        )}

        {tab === 'profile' && (
          <div className="panel">
            <h3 style={{ marginBottom: 20 }}>{t('My details')}</h3>
            <div style={{ marginBottom: 20 }}>
              <AvatarPicker src={avatar} name={session.name} onChanged={setAvatar} />
            </div>
            <form className="form-grid" onSubmit={async (e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              setSaving(true);
              const res = await fetch('/api/profile', {
                method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  name: fd.get('name'), phone: fd.get('phone'), whatsapp: fd.get('phone'),
                }),
              });
              setSaving(false);
              toast(res.ok ? t('Details saved') : t('Could not save'));
            }}>
              <div className="field"><label>{t('Name')}</label><input className="input" name="name" defaultValue={session.name} /></div>
              <div className="field"><label>{t('Phone / WhatsApp')}</label><input className="input" name="phone" defaultValue={user.phone} /></div>
              <div className="field full"><label>{t('Email')}</label>
                <input className="input" defaultValue={user.email} disabled />
                <span className="tiny muted">{t('This is the email you sign in with.')}</span>
              </div>
              <div className="full" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button className="btn btn--primary" disabled={saving}>{saving ? t('Saving…') : t('Save')}</button>
                <button type="button" className="btn btn--ghost" onClick={async () => {
                  await fetch('/api/auth/logout', { method: 'POST' });
                  router.push('/');
                  router.refresh();
                }}>
                  <Icon name="logout" size={17} /> {t('Sign out')}
                </button>
              </div>
            </form>
          </div>
        )}

        {tab === 'profile' && <NotifySettings agent={false} />}
      </div>
    </div>
  );
}
