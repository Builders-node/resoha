'use client';
import { useEffect, useRef, useState } from 'react';
import AreaInput from './AreaInput';
import Icon from './Icon';
import LocationPicker from './LocationPicker';
import NearbyEditor from './NearbyEditor';
import PhotoUploader from './PhotoUploader';
import { toast } from './Toaster';
import { AREA_CENTRES, NEIGHBORHOODS, fmtArea, fmtPrice } from '@/lib/format';
import { REGIONS, islandFor, regionByName } from '@/lib/regions';
import { DETAIL_FIELDS, IN_UNIT, MID_TERM_LIMIT, MID_TERM_MAX, MID_TERM_MIN } from '@/lib/details';
import { EMPTY_LAND, LAND_FIELDS } from '@/lib/land';
import {
  clearDraft, draftKey, loadDraft, readFields, saveDraft, sameContent, writeFields, type FieldValues, type ListingDraft,
} from '@/lib/listingDraft';
import type { NearbyPlace } from '@/lib/nearby';
import type { PhotoRooms } from '@/lib/rooms';
import type { PhotoAlts } from '@/lib/photoAlt';
import { UNIT_STATUSES } from '@/lib/units';
import type { Listing } from '@/lib/types';
import DescriptionEs from './DescriptionEs';
import DescriptionHelp from './DescriptionHelp';
import { listingScore, scoreTone, type ListingScore } from '@/lib/listingScore';
import { useLang, useT } from './LangProvider';
import Photo from './Photo';
import { useLp } from './useLp';
import { planWaitNotice } from './PlanLimit';
import Select from './Select';
import { ask } from './Confirm';
import PhoneInput from './PhoneInput';
import { cleanContact } from '@/lib/listingContact';
import GooglePreview from './GooglePreview';
import { listingSnippet } from '@/lib/snippet';

/**
 * Кроки форми: одна тема на екран, щоб ріелтор не губився в сорока полях.
 * Нове оголошення проходить їх по черзі; при редагуванні це картки-розділи, як у редакторі Airbnb.
 */
const STEPS = [
  { key: 'basics', icon: 'home', title: 'Basics', hint: 'What you are listing and for how much.' },
  { key: 'location', icon: 'pin', title: 'Location', hint: 'Where it is. Buyers search by area and on the map.' },
  { key: 'details', icon: 'sliders', title: 'Details', hint: 'Size, rooms and features. They fill the details table on the listing page.' },
  { key: 'photos', icon: 'camera', title: 'Photos', hint: 'Listings with 10+ photos get far more leads. Tag rooms so buyers can browse by room.' },
  { key: 'description', icon: 'pencil', title: 'Description', hint: 'Tell the story and add what is nearby.' },
] as const;

/** Редагування відкривається на списку розділів, а не на першому кроці */
const OVERVIEW = -1;

const DEALS: { value: Listing['deal']; label: string; icon: string }[] = [
  { value: 'sale', label: 'For sale', icon: 'wallet' },
  { value: 'rent', label: 'For rent', icon: 'key' },
];

const TYPES: { value: Listing['type']; label: string; icon: string }[] = [
  { value: 'condo', label: 'Condo', icon: 'building' },
  { value: 'house', label: 'House / Villa', icon: 'home' },
  { value: 'land', label: 'Land', icon: 'land' },
  { value: 'commercial', label: 'Commercial', icon: 'briefcase' },
];

type FormProps = {
  listing?: Listing | null;
  agencyName?: string | null;
  /** Агенції людини (перша — відкрита в кабінеті): нове оголошення можна видати під будь-якою з них */
  agencies?: { id: string; name: string }[];
  /** З адмінки форму відкриває не автор — підказка про власну агенцію тут ні до чого */
  asAdmin?: boolean;
  /** Ріелтори, на яких адмін може записати нове оголошення */
  owners?: { id: string; name: string; agency: string }[];
  onSaved: () => void;
  /** Збережено при редагуванні: форма лишається відкритою на списку розділів, батько лише оновлює дані */
  onUpdated?: () => void;
  onCancel?: () => void;
};

/**
 * Одна форма і для створення, і для редагування — щоб поля не розходились.
 * Обгортка тримає свіжу версію оголошення: «Cancel» у вікні розділу скидає незбережене,
 * перемонтовуючи форму з тим, що вже лежить на сервері, а не з даними до першого збереження.
 */
export default function ListingForm(props: FormProps) {
  const [fresh, setFresh] = useState<{ gen: number; listing?: Listing | null }>({ gen: 0 });
  const listing = fresh.listing ?? props.listing;
  return (
    <ListingFormInner key={fresh.gen} {...props} listing={listing}
      onFresh={(l) => setFresh((f) => ({ ...f, listing: l }))}
      onDiscard={() => setFresh((f) => ({ ...f, gen: f.gen + 1 }))} />
  );
}

function ListingFormInner({
  listing, agencyName, agencies, asAdmin, owners, onSaved, onUpdated, onCancel, onFresh, onDiscard,
}: FormProps & { onFresh: (l: Listing) => void; onDiscard: () => void }) {
  const t = useT();
  const lang = useLang();
  const lp = useLp();
  const formRef = useRef<HTMLFormElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(listing ? OVERVIEW : 0);
  // під якою агенцією вийде нове оголошення — видно й обирається тут, а не прихованим «активним» режимом кабінету
  const [under, setUnder] = useState(agencies?.[0]?.id ?? '');
  const underName = agencies?.find((a) => a.id === under)?.name ?? agencyName;
  // кроки, які ріелтор уже пройшов — у степері вони з галочкою
  const [seen, setSeen] = useState<Set<number>>(() => new Set(listing ? STEPS.map((_, i) => i) : [0]));
  const [photos, setPhotos] = useState<string[]>(listing?.photos ?? []);
  const [photoRooms, setPhotoRooms] = useState<PhotoRooms>(listing?.photoRooms ?? {});
  const [photoAlts, setPhotoAlts] = useState<PhotoAlts>(listing?.photoAlts ?? {});
  const [nearby, setNearby] = useState<NearbyPlace[]>(listing?.nearby ?? []);
  // ЖК автора — щоб квартиру можна було привʼязати до будинку
  const [developments, setDevelopments] = useState<{ id: string; name: string; developer: string }[]>([]);
  const [developmentId, setDevelopmentId] = useState(listing?.developmentId ?? '');
  // доми обраного ЖК
  const [buildings, setBuildings] = useState<{ id: string; name: string }[]>([]);
  const [buildingId, setBuildingId] = useState(listing?.buildingId ?? '');
  // план квартири для вкладки «Layouts»; спільний для однакових квартир ЖК
  const [floorplan, setFloorplan] = useState<string[]>(listing?.floorplan ? [listing.floorplan] : []);
  // тип керований: від нього залежить, які поля показувати на кроці «Details»
  const [type, setType] = useState<Listing['type']>(listing?.type ?? 'condo');
  // угода керована: поле «Pets» і підпис ціни залежать від оренди
  const [deal, setDeal] = useState<Listing['deal']>(listing?.deal ?? 'sale');
  const [term, setTerm] = useState<string>(listing?.details?.term ?? '');
  // запис на перегляд на сторінці обʼєкта (міграція 0112); вимкнено — лише питання агенту
  const [viewings, setViewings] = useState(listing?.viewings ?? true);
  // Пін за замовчуванням — центр обраного району: широту з довготою ріелтор напамʼять не знає
  const [area, setArea] = useState(listing?.neighborhood ?? t('West Bay'));
  const [pin, setPin] = useState<[number, number]>(
    listing ? [listing.lat, listing.lng] : AREA_CENTRES['West Bay'],
  );

  // місто/острів: від нього залежить список районів; у базу island пише сервер з району
  const [city, setCity] = useState(() => islandFor(listing?.neighborhood, listing?.island));

  function pickArea(next: string) {
    setArea(next);
    const centre = AREA_CENTRES[next];
    if (centre) setPin(centre);
  }

  function pickCity(next: string) {
    setCity(next);
    const region = regionByName(next);
    const first = region && Object.keys(region.areas)[0];
    if (first && islandFor(area) !== next) pickArea(first);
  }

  // Райони беремо з бази, а не з константи: інакше форма не побачить нові
  const [areas, setAreas] = useState<{ name: string; island: string }[]>(
    NEIGHBORHOODS.map((name) => ({ name, island: islandFor(name) })));
  const [saving, setSaving] = useState(false);
  const editing = Boolean(listing);
  const last = STEPS.length - 1;

  /*
   * Автозбереження. Усе, що набрано, за мить після зміни лягає в localStorage (нове оголошення
   * й правки існуючого); наступного разу форма пропонує відновити. Чернетку на сервері (review = draft)
   * ще й тихо зберігаємо PATCH-ем за кілька секунд — без поля review, тож нічого не публікується.
   */
  const storeKey = draftKey(listing?.id, asAdmin);
  const serverDraft = Boolean(listing && listing.review === 'draft' && !asAdmin);
  const [offer, setOffer] = useState<ListingDraft | null>(null);
  const offerRef = useRef<ListingDraft | null>(null);
  const [autoNote, setAutoNote] = useState('');
  // площа живе у стані AreaInput — при відновленні перемонтовуємо його з новим значенням
  const [areaKey, setAreaKey] = useState(0);
  const [sqftOverride, setSqftOverride] = useState<number | undefined>(undefined);
  const [restoreTick, setRestoreTick] = useState(0);
  const [score, setScore] = useState<ListingScore | null>(null);
  // поточні значення полів — для підсумків у картках розділів і превʼю
  const [vals, setVals] = useState<Record<string, unknown>>({});
  // є незбережені зміни — у списку розділів зʼявляється «Save changes»
  const [dirty, setDirty] = useState(false);
  const scoreTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pendingFields = useRef<FieldValues | null>(null);
  const baseline = useRef('');
  const ready = useRef(false);
  const resetBase = useRef(false);
  const localTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const serverTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stateSig = JSON.stringify([photos, photoRooms, photoAlts, nearby, developmentId, buildingId, floorplan, type, deal, city, area, pin, viewings]);
  const lastSig = useRef(stateSig);

  /** Що піде на сервер: поля форми, зібрані в обʼєкти, плюс керовані стани (фото, ЖК, пін…) */
  function collect(form: HTMLFormElement) {
    const fd = new FormData(form);
    const body: Record<string, unknown> = Object.fromEntries(fd.entries());
    // паспорт ділянки збираємо окремо: поля land_* → обʼєкт land
    const land: Record<string, string> = {};
    for (const f of LAND_FIELDS) {
      const v = fd.get(`land_${f.key}`);
      if (typeof v === 'string') { land[f.key] = v; delete body[`land_${f.key}`]; }
    }
    // характеристики: поля detail_* і floorsTotal → обʼєкт details
    const details: Record<string, string | string[]> = {};
    for (const key of [...DETAIL_FIELDS.map((f) => f.key), 'floorsTotal', 'layout']) {
      const name = key === 'floorsTotal' || key === 'layout' ? key : `detail_${key}`;
      const v = fd.get(name);
      if (typeof v === 'string' && v) details[key] = v;
      delete body[name];
    }
    // «В квартирі є» — галочки inUnit
    details.inUnit = fd.getAll('inUnit').map(String);
    delete body.inUnit;
    // термін оренди: mid-term — від/до місяців; звичайна оренда й продаж — без полів
    for (const key of ['term', 'minMonths', 'maxMonths']) {
      const v = fd.get(key);
      if (deal === 'rent' && fd.get('term') === 'mid' && typeof v === 'string' && v) details[key] = v;
      delete body[key];
    }
    // додатковий контакт: поля contact_* → обʼєкт contact (порожній — контакту немає)
    const contact: Record<string, string> = {};
    for (const key of ['label', 'name', 'phone', 'email', 'website']) {
      const v = fd.get(`contact_${key}`);
      if (typeof v === 'string') contact[key] = v;
      delete body[`contact_${key}`];
    }
    return {
      ...body,
      contact: cleanContact(contact),
      land: type === 'land' ? land : undefined,
      // у землі цих характеристик немає
      details: type === 'land' ? {} : details,
      photos,
      // позначки лише для фото, що лишились у формі
      photoRooms: Object.fromEntries(Object.entries(photoRooms).filter(([url]) => photos.includes(url))),
      photoAlts: Object.fromEntries(Object.entries(photoAlts).filter(([url, alt]) => photos.includes(url) && alt.trim())),
      // рядки без назви — недописані, їх не зберігаємо
      nearby: nearby.filter((p) => p.name.trim()),
      developmentId: developmentId || null,
      // дім має сенс лише разом зі своїм ЖК
      buildingId: developmentId ? buildingId || null : null,
      floorplan: developmentId ? floorplan[0] ?? '' : '',
      oceanfront: fd.get('oceanfront') === 'on',
      titled: fd.get('titled') === 'on',
      ownerFinancing: fd.get('ownerFinancing') === 'on',
      viewings,
      tags: String(body.tags ?? '').split(',').map((s) => s.trim()).filter(Boolean),
    };
  }

  function snapshot(): ListingDraft | null {
    const form = formRef.current;
    if (!form) return null;
    const sqft = (form.elements.namedItem('sqft') as HTMLInputElement | null)?.value ?? '';
    return {
      v: 1, at: Date.now(), base: listing?.updatedAt ?? '', step, fields: readFields(form),
      state: { photos, photoRooms, photoAlts, nearby, developmentId, buildingId, floorplan, type, deal, city, area, pin, sqft, viewings },
    };
  }
  const sig = (d: Pick<ListingDraft, 'fields' | 'state'>) => JSON.stringify([d.fields, d.state]);
  const clock = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  function saveLocal() {
    localTimer.current = undefined;
    // поки висить пропозиція відновити — не перезаписуємо збережене
    if (offerRef.current) return;
    const d = snapshot();
    if (!d) return;
    if (sig(d) === baseline.current) { clearDraft(storeKey); return; }
    saveDraft(storeKey, d);
    if (!serverDraft) setAutoNote(`${t('Autosaved on this device')} · ${clock()}`);
  }

  async function saveServer() {
    serverTimer.current = undefined;
    const form = formRef.current;
    if (!form || !listing || offerRef.current) return;
    // без назви й ціни чернетку не зберегти — лишається копія в браузері
    if (form.querySelector('[data-step="0"] :invalid')) return;
    const d = snapshot();
    if (!d || sig(d) === baseline.current) return;
    setAutoNote(t('Saving draft…'));
    const res = await fetch(`/api/listings/${listing.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(collect(form)),
    }).catch(() => null);
    if (!res?.ok) { setAutoNote(t('Couldn’t save the draft to the server. Your changes are kept on this device.')); return; }
    // копію в браузері лишаємо: якщо кабінет покаже старі дані, форма запропонує відновити свіжіші
    baseline.current = sig(d);
    setAutoNote(`${t('Draft saved')} · ${clock()}`);
  }

  /** Живий показник повноти: те саме, що колонка Quality у списку, але поки форму заповнюють */
  function rescore() {
    const form = formRef.current;
    if (!form) return;
    const b = collect(form) as Record<string, unknown>;
    setVals(b);
    const now = snapshot();
    setDirty(Boolean(now && ready.current && sig(now) !== baseline.current));
    const num = (k: string) => Number(b[k]) || 0;
    setScore(listingScore({
      type, deal, photos, text: String(b.text ?? ''), price: num('price'), sqft: num('sqft'), lotAcres: num('lotAcres'),
      beds: num('beds'), baths: num('baths'), lat: pin[0], lng: pin[1], neighborhood: area,
      titled: Boolean(b.titled), land: (b.land as Listing['land']) ?? null, details: (b.details ?? {}) as Listing['details'],
      photoRooms, developmentId: developmentId || null, floorplan: floorplan[0] ?? '', sourceName: String(b.sourceName ?? ''),
    }));
  }

  function scheduleSave() {
    clearTimeout(scoreTimer.current);
    scoreTimer.current = setTimeout(() => rescoreRef.current(), 300);
    if (!ready.current) return;
    clearTimeout(localTimer.current);
    localTimer.current = setTimeout(() => saveLocalRef.current(), 700);
    if (serverDraft) {
      clearTimeout(serverTimer.current);
      serverTimer.current = setTimeout(() => saveServerRef.current(), 5000);
    }
  }
  // таймери живуть довше за рендер — кличемо свіжу версію функції, а не ту, що була при їх запуску
  const saveLocalRef = useRef(saveLocal);
  const saveServerRef = useRef(saveServer);
  const rescoreRef = useRef(rescore);
  useEffect(() => { saveLocalRef.current = saveLocal; saveServerRef.current = saveServer; rescoreRef.current = rescore; });
  // перший підрахунок — коли форма вже на екрані; далі — з кожною зміною
  useEffect(() => { const id = setTimeout(() => rescoreRef.current(), 0); return () => clearTimeout(id); }, [stateSig]);

  // при відкритті: базова точка (форма як є) і, якщо є свіжіша копія в браузері, — пропозиція відновити
  useEffect(() => {
    const now = snapshot();
    if (now) baseline.current = sig(now);
    ready.current = true;
    const d = loadDraft(storeKey);
    if (!d) return;
    // те саме, що вже у формі, — пропонувати нічого
    if (now && sameContent(d, now)) { clearDraft(storeKey); return; }
    offerRef.current = d;
    // показуємо після першого кадру — форма вже на екрані, банер зʼявляється над нею
    const id = setTimeout(() => setOffer(d), 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // закрили форму, поки ще тікав таймер, — дописуємо копію одразу
  useEffect(() => () => {
    clearTimeout(serverTimer.current);
    if (localTimer.current) { clearTimeout(localTimer.current); saveLocalRef.current(); }
  }, []);

  // закрили вкладку чи згорнули браузер на телефоні — React не встигає розмонтуватись,
  // тож дописуємо копію на pagehide / visibilitychange, навіть якщо таймер ще не спрацював
  useEffect(() => {
    const flush = () => {
      if (!ready.current) return;
      clearTimeout(localTimer.current);
      saveLocalRef.current();
    };
    const onHide = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHide);
    return () => { window.removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', onHide); };
  }, []);

  // зміни стану (фото, тип, пін…) — теж привід зберегти
  useEffect(() => {
    if (stateSig === lastSig.current) return;
    lastSig.current = stateSig;
    if (resetBase.current) {
      const d = snapshot();
      if (d) baseline.current = sig(d);
      return;
    }
    scheduleSave();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateSig]);

  function restore() {
    const d = offer;
    if (!d) return;
    const st = d.state as {
      photos?: string[]; photoRooms?: PhotoRooms; photoAlts?: PhotoAlts; nearby?: NearbyPlace[]; developmentId?: string; buildingId?: string;
      floorplan?: string[]; type?: Listing['type']; deal?: Listing['deal']; area?: string; city?: string; pin?: [number, number]; sqft?: string;
      viewings?: boolean;
    };
    if (Array.isArray(st.photos)) setPhotos(st.photos);
    if (st.photoRooms) setPhotoRooms(st.photoRooms);
    if (st.photoAlts) setPhotoAlts(st.photoAlts);
    if (Array.isArray(st.nearby)) setNearby(st.nearby);
    setDevelopmentId(st.developmentId ?? '');
    setBuildingId(st.buildingId ?? '');
    if (Array.isArray(st.floorplan)) setFloorplan(st.floorplan);
    if (st.type) setType(st.type);
    if (st.deal) setDeal(st.deal);
    if (typeof st.viewings === 'boolean') setViewings(st.viewings);
    if (st.area) {
      const a = st.area;
      setArea(a);
      setCity(islandFor(a, st.city));
      setAreas((list) => (list.some((x) => x.name === a) ? list : [...list, { name: a, island: islandFor(a, st.city) }]));
    }
    if (Array.isArray(st.pin) && st.pin.length === 2) setPin(st.pin);
    setSqftOverride(Number(st.sqft) || undefined);
    setAreaKey((k) => k + 1);
    const at = Math.min(Math.max(editing ? OVERVIEW : 0, Number(d.step) || 0), last);
    setStep(at);
    setSeen((s) => new Set([...s, ...STEPS.map((_, i) => i).filter((i) => i <= at)]));
    pendingFields.current = d.fields;
    offerRef.current = null;
    setOffer(null);
    setRestoreTick((n) => n + 1);
  }

  function discard() {
    clearDraft(storeKey);
    offerRef.current = null;
    setOffer(null);
  }

  // поля без React-стану заповнюємо після рендеру: тоді вже є й ті, що залежать від типу чи ЖК
  useEffect(() => {
    const form = formRef.current;
    if (!restoreTick || !form || !pendingFields.current) return;
    writeFields(form, pendingFields.current);
    pendingFields.current = null;
    scheduleSave();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restoreTick]);

  useEffect(() => {
    fetch('/api/developments?mine=1')
      .then((r) => r.json())
      .then((d: { items?: { id: string; name: string; developer: string }[] }) => setDevelopments(d.items ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!developmentId) return;
    fetch(`/api/developments/${developmentId}/buildings`)
      .then((r) => r.json())
      .then((d: { items?: { id: string; name: string }[] }) => setBuildings(d.items ?? []))
      .catch(() => {});
  }, [developmentId]);

  useEffect(() => {
    fetch('/api/facets')
      .then((r) => r.json())
      .then((d: { areas?: { name: string; island?: string }[] }) => {
        // об'єднуємо з довідником і поточним значенням, щоб нічого не загубити
        const all = new Map<string, string>();
        for (const n of NEIGHBORHOODS) all.set(n, islandFor(n));
        for (const a of d.areas ?? []) if (!all.has(a.name)) all.set(a.name, islandFor(a.name, a.island));
        if (listing?.neighborhood && !all.has(listing.neighborhood)) {
          all.set(listing.neighborhood, islandFor(listing.neighborhood, listing.island));
        }
        setAreas([...all].map(([name, island]) => ({ name, island })).sort((a, b) => a.name.localeCompare(b.name)));
      })
      .catch(() => {});
  }, [listing?.neighborhood]);

  function goTo(next: number) {
    setStep(next);
    setSeen((s) => new Set(s).add(next));
    // новий крок починається згори форми, а не там, де лишився скрол; розділ при редагуванні — вікно, у нього свій скрол
    if (editing) bodyRef.current?.scrollTo({ top: 0 });
    else formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /** Перше невалідне поле: перемикаємось на його крок і показуємо браузерну підказку */
  function reportInvalid(scope: ParentNode): boolean {
    const bad = scope.querySelector<HTMLInputElement>(':invalid:not(fieldset):not(form)');
    if (!bad) return true;
    const at = Number(bad.closest<HTMLElement>('[data-step]')?.dataset.step ?? step);
    if (at !== step) setStep(at);
    // поле на прихованому кроці стане видимим лише після рендеру
    setTimeout(() => { bad.reportValidity(); bad.focus(); }, 0);
    return false;
  }

  function next() {
    const section = formRef.current?.querySelector(`[data-step="${step}"]`);
    if (section && !reportInvalid(section)) return;
    goTo(Math.min(step + 1, last));
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    // яка кнопка: «Save draft», «Publish» (для чернетки) чи звичайне збереження
    const intent = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value ?? '';
    const asDraft = intent === 'draft';
    // Enter у полі нового оголошення — це «далі», а не «опублікувати» посеред форми
    if (!editing && step < last && !asDraft) return next();
    // чернетці досить основного: назви й ціни; решту можна дописати потім
    const scope = asDraft ? form.querySelector('[data-step="0"]') ?? form : form;
    if (!reportInvalid(scope)) return;
    // ручне збереження — таймери автозбереження більше не потрібні
    clearTimeout(localTimer.current); localTimer.current = undefined;
    clearTimeout(serverTimer.current); serverTimer.current = undefined;
    setSaving(true);

    const res = await fetch(editing ? `/api/listings/${listing!.id}` : '/api/listings', {
      method: editing ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...collect(form),
        // нове: чернетка або на публікацію; чернетку/відхилене — «Publish» шле на перевірку
        ...(asDraft && !editing ? { review: 'draft' } : {}),
        ...(!editing && under ? { agencyId: under } : {}),
        ...(intent === 'publish' && editing ? { review: 'pending' } : {}),
      }),
    });
    setSaving(false);

    const d = await res.json().catch(() => ({}));
    if (!res.ok) return toast(d.error ?? t('Something went wrong'));
    // збережено на сервері — копія в браузері більше не потрібна
    clearDraft(storeKey);
    setAutoNote('');
    const review = d.listing?.review;
    // понад ліміт тарифу (0080): збережено прихованим — вікно пояснює чому і що зробити
    if (d.listing?.planWait && !d.listing.active) planWaitNotice('listings');
    else toast(t(review === 'draft' ? 'Draft saved — only you can see it'
      : review === 'pending' ? 'Saved. Buyers will see it once a moderator checks it'
        : editing ? 'Listing updated' : 'Listing published'));
    if (!editing) {
      // скинута форма — нова точка відліку, а не зміна, яку треба зберігати
      resetBase.current = true;
      form.reset(); setPhotos([]); setPhotoRooms({}); setNearby([]);
      setStep(0); setSeen(new Set([0]));
    } else {
      const now = snapshot();
      if (now) baseline.current = sig(now);
      if (d.listing) onFresh(d.listing);
      // як в Airbnb: зберегли розділ — повертаємось до списку розділів, редактор не закривається.
      // Відправлене на перевірку закриваємо: банер про статус у формі вже застарів
      if (onUpdated && intent !== 'publish') {
        setDirty(false);
        setStep(OVERVIEW);
        onUpdated();
        return;
      }
    }
    onSaved();
  }

  const v = listing;
  const isLand = type === 'land';
  // чернетка чи повернуте модератором — поряд зі «Зберегти» є «Опублікувати»
  const unpublished = editing && (listing?.review === 'draft' || listing?.review === 'rejected');
  // Поля, що не стосуються обраного типу, ховаємо, а не прибираємо з DOM:
  // так їхні значення не губляться, якщо ріелтор передумав щодо типу
  const hideIf = (cond: boolean) => (cond ? 'field is-hidden' : 'field');
  const show = (i: number) => (i === step ? undefined : true);
  // при редагуванні розділ відкривається вікном поверх списку розділів (DESIGN.md §13), а не замість нього
  const sectionOpen = editing && step !== OVERVIEW;

  /** Закрити вікно розділу: незбережені зміни — лише після підтвердження, і тоді форма повертається до збереженого */
  async function closeSection() {
    const now = snapshot();
    const changed = Boolean(now && sig(now) !== baseline.current);
    if (!changed) { setStep(OVERVIEW); return; }
    if (!await ask(t('Discard your changes?'), { ok: t('Discard'), danger: true })) return;
    clearTimeout(localTimer.current); localTimer.current = undefined;
    clearTimeout(serverTimer.current); serverTimer.current = undefined;
    clearDraft(storeKey);
    onDiscard();
  }
  const closeRef = useRef(closeSection);
  useEffect(() => { closeRef.current = closeSection; });

  // вікно розділу: Esc закриває, сторінка під ним не прокручується
  useEffect(() => {
    if (!sectionOpen) return;
    const esc = (e: KeyboardEvent) => {
      // Esc у відкритому списку чи підтвердженні належить їм
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.modal__box--sm, .sel__pop, .sel-sheet')) closeRef.current();
    };
    window.addEventListener('keydown', esc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', esc); document.body.style.overflow = prev; };
  }, [sectionOpen]);

  // підсумки для карток-розділів і превʼю — з живих значень форми
  const num = (k: string) => Number(vals[k]) || 0;
  const str = (k: string) => String(vals[k] ?? '').trim();
  const price = num('price');
  const priceText = price > 0 ? fmtPrice(price, deal, lang) : '';
  const place = [area, city].filter(Boolean).join(', ');
  // що побачить Google: ті самі <title> і description, що збере сторінка оголошення (lib/snippet.ts)
  const numOf = (k: string) => Number(vals[k]) || 0;
  const devName = developmentId ? developments.find((d) => d.id === developmentId)?.name ?? listing?.development?.name ?? '' : '';
  const googleListing = {
    id: listing?.id ?? '', deal, type, title: str('title'), island: city, neighborhood: area,
    price: numOf('price'), beds: numOf('beds'), baths: numOf('baths'), sqft: numOf('sqft'), lotAcres: numOf('lotAcres'),
    year: numOf('year'), hoa: numOf('hoa'), oceanfront: Boolean(vals.oceanfront),
    status: (str('status') || listing?.status || 'available') as Listing['status'],
    development: devName ? { name: devName, slug: '' } : null, unitNo: str('unitNo'), address: str('address'),
    text: str('text'), textEs: str('textEs'),
  };
  const size = isLand
    ? (num('lotAcres') > 0 ? t('{n} ac', { n: num('lotAcres') }) : '')
    : [num('beds') > 0 && t('{n} bd', { n: num('beds') }), num('baths') > 0 && t('{n} ba', { n: num('baths') }),
      num('sqft') > 0 && fmtArea(num('sqft'))].filter(Boolean).join(' · ');
  const summary: Record<(typeof STEPS)[number]['key'], { lines: string[]; empty: boolean }> = {
    basics: {
      lines: [[t(DEALS.find((d) => d.value === deal)?.label ?? ''), deal === 'rent' && term === 'mid' && t('Mid-term'),
        t(TYPES.find((x) => x.value === type)?.label ?? '')].filter(Boolean).join(' · '),
        str('title'), priceText].filter(Boolean),
      empty: !str('title') || !price,
    },
    location: {
      lines: [str('address'), place, developments.find((d) => d.id === developmentId)?.name ?? ''].filter(Boolean),
      empty: false,
    },
    details: { lines: [size, !viewings && !developmentId && t('Viewings off')].filter(Boolean) as string[], empty: !size },
    photos: {
      lines: [t('{n} photos', { n: photos.length }), str('video') && t('Video'), str('tour') && t('3D tour')].filter(Boolean),
      empty: photos.length === 0,
    },
    description: {
      lines: [str('text'), nearby.length > 0 ? t('{n} places nearby', { n: nearby.length }) : '',
        (str('contact_name') || str('contact_phone') || str('contact_email') || str('contact_website'))
          && t('Extra contact: {who}', { who: str('contact_name') || str('contact_label') || str('contact_website') || str('contact_email') || str('contact_phone') }),
      ].filter(Boolean) as string[],
      empty: !str('text'),
    },
  };

  return (
    <div className={`panel lf ${editing ? 'lf--edit' : ''}`}>
      <div className="lf__head">
        <h3>{t(editing ? 'Edit listing' : 'New listing')}</h3>
        <p className="muted small">
          {asAdmin
            ? editing
              ? <>{t('Editing as an admin — the listing stays with its own realtor and agency.')}</>
              : <>{t('Adding as an admin — the listing is published under the realtor you pick, with their agency and contacts.')}</>
            : !listing && agencies && agencies.length > 1
              ? <span className="lf__under">
                  <span>{t('Publish under')}</span>
                  <Select className="input input--sm" value={under} onChange={(e) => setUnder(e.target.value)} aria-label={t('Publish under')}>
                    {agencies.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </Select>
                  <span>— {t('the agency name shows on the card and on the map.')}</span>
                </span>
            : underName
              ? <>{t('Published under')} <b>{underName}</b> — {t('the agency name shows on the card and on the map.')}</>
              : <>{t('Published under your own name. Join or open an agency in the Agency tab to list under a brand.')}</>}
        </p>
      </div>

      {listing?.review === 'rejected' && (
        <div className="lc-banner is-warn">
          <Icon name="flag" size={18} />
          <div><b>{t('The moderator sent this listing back.')}</b>{listing.reviewNote && <> “{listing.reviewNote}”</>} Fix it and press “Send for review”.</div>
        </div>
      )}
      {listing?.review === 'pending' && (
        <div className="lc-banner">
          <Icon name="clock" size={18} />
          <div><b>{t('In review.')}</b> {t('Buyers will see this listing once a moderator checks it. You can keep editing.')}</div>
        </div>
      )}
      {listing?.review === 'draft' && (
        <div className="lc-banner">
          <Icon name="pencil" size={18} />
          <div><b>{t('Draft.')}</b> {t('Only you can see it. Press “Publish” when it’s ready.')}</div>
        </div>
      )}

      {offer && (
        <div className="lc-banner lf__restore">
          <Icon name="clock" size={18} />
          <div>
            <b>{t('Unsaved changes found.')}</b>{' '}
            {t(editing ? 'You were editing this listing on {when}. Restore them?' : 'You were filling in a new listing on {when}. Restore them?', {
              when: new Date(offer.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
            })}
          </div>
          <div className="lf__restore-btns">
            <button type="button" className="btn btn--sm btn--primary" onClick={restore}>{t('Restore')}</button>
            <button type="button" className="btn btn--sm btn--ghost" onClick={discard}>{t('Discard')}</button>
          </div>
        </div>
      )}

      {/* Степер — лише для нового оголошення; при редагуванні його заміняють картки-розділи */}
      {!editing && <ol className="lf__steps" aria-label={t('Steps')}>
        {STEPS.map((s, i) => (
          <li key={s.key}>
            <button type="button" onClick={() => goTo(i)}
              className={`lf__step ${i === step ? 'is-on' : ''} ${seen.has(i) && i !== step ? 'is-done' : ''}`}
              aria-current={i === step ? 'step' : undefined}>
              <span className="lf__num">{seen.has(i) && i !== step ? <Icon name="check" size={14} /> : i + 1}</span>
              <span className="lf__label">
                {t(s.title)}
                {s.key === 'photos' && photos.length > 0 && <span className="lf__count">{photos.length}</span>}
              </span>
            </button>
          </li>
        ))}
      </ol>}

      <div className={editing ? 'lf__layout' : undefined}>
      <form ref={formRef} className="lf__form" onSubmit={submit} noValidate
        onChange={() => { resetBase.current = false; scheduleSave(); }}>
        {score && !editing && (
          <details className={`lf__quality lf__quality--${scoreTone(score.pct)}`}>
            <summary>
              <span>{t('Listing quality: {n}% complete', { n: score.pct })}</span>
              <span className="q-meter" aria-hidden><span className={`q-meter__fill q-meter__fill--${scoreTone(score.pct)}`} style={{ width: `${score.pct}%` }} /></span>
              {score.hints.length > 0 && <span className="small muted lf__quality-next">{t(score.hints[0])}</span>}
            </summary>
            {score.hints.length > 1 && <ul className="small">{score.hints.slice(1, 5).map((h) => <li key={h}>{t(h)}</li>)}</ul>}
          </details>
        )}

        {editing ? (
          /* Картки-розділи, як у редакторі Airbnb: видно, що вже заповнено, клік відкриває розділ */
          <div className="lf__cards">
            {STEPS.map((s, i) => {
              const sum = summary[s.key];
              return (
                <button key={s.key} type="button" className="lf-card" onClick={() => goTo(i)} aria-haspopup="dialog">
                  <span className="lf-card__ico"><Icon name={s.icon} size={20} /></span>
                  <span className="lf-card__body">
                    <span className="lf-card__title">{t(s.title)}</span>
                    {s.key === 'photos' && photos.length > 0 && (
                      <span className="lf-card__thumbs">
                        {photos.slice(0, 4).map((src) => <Photo key={src} src={src} sizes="96px" className="lf-card__thumb" />)}
                      </span>
                    )}
                    {sum.lines.map((line, j) => (
                      <span key={j} className={`lf-card__line ${s.key === 'description' && j === 0 ? 'is-clamp' : ''}`}>{line}</span>
                    ))}
                    {sum.empty && <span className="lf-card__todo"><span className="dot" aria-hidden /> {t('Not filled in yet')}</span>}
                  </span>
                  <span className="lf-card__edit">{t(sum.empty ? 'Add' : 'Edit')}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="lf__intro">
            <span className="lf__kicker">{t('Step {n} of {total}', { n: step + 1, total: STEPS.length })}</span>
            <h4>{t(STEPS[step].title)}</h4>
            <p className="muted small">{t(STEPS[step].hint)}</p>
          </div>
        )}

        {/* Розділи. При редагуванні відкритий розділ — вікно поверх списку: та сама розмітка, лише інші класи,
            тож поля лишаються в DOM форми і нічого не перемонтовується. Без портала — інакше поля випали б із <form>. */}
        <div className={sectionOpen ? 'modal is-open adm-modal lf-modal' : 'lf__secs'}
          onMouseDown={(e) => { if (sectionOpen && e.target === e.currentTarget) closeSection(); }}>
        <div className={sectionOpen ? 'modal__box adm-modal__box adm-modal__box--wide lf-modal__box' : 'lf__secs-box'}
          role={sectionOpen ? 'dialog' : undefined} aria-modal={sectionOpen || undefined}
          aria-label={sectionOpen ? t(STEPS[step].title) : undefined}>
        {sectionOpen && (
          <div className="adm-modal__head">
            <div>
              <h3>{t(STEPS[step].title)}</h3>
              <div className="muted small">{t(STEPS[step].hint)}</div>
            </div>
            <button type="button" className="modal__close" aria-label={t('Close')} title={t('Close (Esc)')} onClick={closeSection}>
              <Icon name="close" size={20} />
            </button>
          </div>
        )}
        <div ref={bodyRef} className={sectionOpen ? 'adm-modal__body' : 'lf__secs-body'}>

        {/* 1. Основне */}
        <section data-step={0} hidden={show(0)} className="lf__sec">
          {asAdmin && !editing && (
            <div className="field"><label>{t('Listed by')}</label>
              <Select className="input" name="agentId" required defaultValue={owners?.[0]?.id ?? ''}>
                {(owners ?? []).map((o) => (
                  <option key={o.id} value={o.id}>{o.name}{o.agency ? ` — ${o.agency}` : ''}</option>
                ))}
              </Select></div>
          )}

          <div className="field"><label>{t('Listing type')}</label>
            <div className="lf__choice lf__choice--2" role="radiogroup" aria-label={t('Listing type')}>
              {DEALS.map((d) => (
                <button key={d.value} type="button" role="radio" aria-checked={deal === d.value}
                  className={`lf__opt ${deal === d.value ? 'is-on' : ''}`} onClick={() => setDeal(d.value)}>
                  <Icon name={d.icon} size={20} /> {t(d.label)}
                </button>
              ))}
            </div>
            <input type="hidden" name="deal" value={deal} /></div>

          <div className="field"><label>{t('Property type')}</label>
            <div className="lf__choice" role="radiogroup" aria-label={t('Property type')}>
              {TYPES.map((x) => (
                <button key={x.value} type="button" role="radio" aria-checked={type === x.value}
                  className={`lf__opt ${type === x.value ? 'is-on' : ''}`} onClick={() => setType(x.value)}>
                  <Icon name={x.icon} size={20} /> {t(x.label)}
                </button>
              ))}
            </div>
            <input type="hidden" name="type" value={type} /></div>

          <div className="field"><label>{t('Title')}</label>
            <input className="input" name="title" required defaultValue={v?.title}
              placeholder="2BR oceanfront condo at West Bay" />
            <span className="tiny muted">{t('Shown on the card and in search. Rooms, type and place work best.')}</span></div>

          <div className="lf__row">
            <div className="field"><label>{t(deal === 'rent' ? 'Rent, USD per month' : 'Price, USD')}</label>
              <input className="input" name="price" type="number" min={0} required defaultValue={v?.price}
                placeholder={deal === 'rent' ? '1800' : '649000'} /></div>
            <div className={hideIf(isLand)}><label>{t('HOA, USD/mo')}</label>
              <input className="input" name="hoa" type="number" min={0} defaultValue={v?.hoa ?? 0} /></div>
          </div>

          {/* Mid-term — оренда на кілька місяців; за замовчуванням від 1 до 3 */}
          {deal === 'rent' && (
            <div className="lf__row lf__row--3">
              <div className="field"><label>{t('Rental term')}</label>
                <Select className="input" name="term" value={term} onChange={(e) => setTerm(e.target.value)}>
                  <option value="">{t('Long-term lease')}</option>
                  <option value="mid">{t('Mid-term, by the month')}</option>
                </Select></div>
              {term === 'mid' && <>
                <div className="field"><label>{t('From, months')}</label>
                  <input className="input" name="minMonths" type="number" inputMode="numeric" min={1} max={MID_TERM_LIMIT}
                    defaultValue={v?.details.minMonths ?? MID_TERM_MIN} /></div>
                <div className="field"><label>{t('Up to, months')}</label>
                  <input className="input" name="maxMonths" type="number" inputMode="numeric" min={1} max={MID_TERM_LIMIT}
                    defaultValue={v?.details.maxMonths ?? MID_TERM_MAX} /></div>
              </>}
            </div>
          )}

          {/* Продане чи здане зникає з пошуку, але лишається на сторінці ЖК */}
          <div className="field"><label>{t('Status')}</label>
            <Select className="input" name="status" defaultValue={v?.status ?? 'available'}>
              {UNIT_STATUSES.map(([k, label]) => <option key={k} value={k}>{t(label)}</option>)}
            </Select></div>
        </section>

        {/* 2. Де */}
        <section data-step={1} hidden={show(1)} className="lf__sec">
          <div className="lf__row">
            <div className="field"><label>{t('City')}</label>
              <Select className="input" name="island" value={city} onChange={(e) => pickCity(e.target.value)}>
                {REGIONS.map((r) => <option key={r.slug} value={r.name}>{r.name}</option>)}
              </Select></div>
            <div className="field"><label>{t('Area')}</label>
              <Select className="input" name="neighborhood" value={area} onChange={(e) => pickArea(e.target.value)}>
                {areas.filter((a) => a.island === city || a.name === area).map((a) => <option key={a.name} value={a.name}>{a.name}</option>)}
              </Select></div>
            <div className="field"><label>{t('Address')}</label>
              <input className="input" name="address" defaultValue={v?.address} placeholder={city === 'Roatán' ? 'West Bay Beach Rd' : 'Blvd. Morazán'} /></div>
          </div>

          <div className="field"><label>{t('Pin on the map')}</label>
            {/* карту монтуємо лише на її кроці: у прихованому блоці вона не знає свого розміру */}
            {step === 1 && (
              <LocationPicker value={pin} onChange={setPin}
                hint={t('The pin starts in the middle of {area}. Click the map or drag the pin to the exact spot.', { area })} />
            )}
            <input type="hidden" name="lat" value={pin[0]} />
            <input type="hidden" name="lng" value={pin[1]} />
          </div>

          {/* Квартира в ЖК: номер і поверх показуються на сторінці будинку */}
          {developments.length > 0 && (
            <div className="lf__group">
              <div className="lf__group-head">
                <b>{t('Part of a development?')}</b>
                <span className="tiny muted">{t('Link the unit to its building so it shows on the development page.')}</span>
              </div>
              <div className="lf__row">
                <div className="field"><label>{t('Development')}</label>
                  <Select className="input" value={developmentId}
                    onChange={(e) => { setDevelopmentId(e.target.value); setBuildings([]); setBuildingId(''); }}>
                    <option value="">— {t('Standalone property')} —</option>
                    {/* ЖК згруповані за забудовником — так легше знайти потрібний */}
                    {[...new Set(developments.map((d) => d.developer))].sort((a, b) => (a ? (b ? a.localeCompare(b) : -1) : 1)).map((by) => (
                      <optgroup key={by || '—'} label={by || t('Developer not specified')}>
                        {developments.filter((d) => d.developer === by).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                      </optgroup>
                    ))}
                  </Select>
                  {developmentId && (
                    <span className="tiny muted">
                      Developer: {developments.find((d) => d.id === developmentId)?.developer || 'not specified'}
                    </span>
                  )}</div>
                {developmentId && buildings.length > 0 && (
                  <div className="field"><label>{t('Building')}</label>
                    <Select className="input" value={buildingId} onChange={(e) => setBuildingId(e.target.value)}>
                      <option value="">—</option>
                      {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </Select></div>
                )}
                {developmentId && (
                  <div className="field"><label>{t('Unit number')}</label>
                    <input className="input" name="unitNo" maxLength={20} defaultValue={v?.unitNo} placeholder="303" /></div>
                )}
              </div>
              {developmentId && (
                <div className="field"><label>{t('Floor plan')}</label>
                  <PhotoUploader value={floorplan} onChange={setFloorplan} max={1} />
                  <span className="tiny muted">{t('Shown on the development’s Layouts page for every unit of the same type and size — one upload per layout is enough.')}</span></div>
              )}
              {developmentId && (
                <div className="field"><label>{t('Layout type')}</label>
                  <input className="input" name="layout" maxLength={16} defaultValue={v?.details.layout ?? ''} placeholder="B" />
                  <span className="tiny muted">{t('As in the developer’s plans. Units of one type share a card on the Layouts page.')}</span></div>
              )}
            </div>
          )}
        </section>

        {/* 3. Характеристики */}
        <section data-step={2} hidden={show(2)} className="lf__sec">
          {/* одна сітка: сховані для цього типу поля просто випадають, без дірок */}
          <div className="lf__row lf__row--3">
            <div className={hideIf(isLand)}><label>{t('Bedrooms')}</label>
              <input className="input" name="beds" type="number" min={0} defaultValue={v?.beds ?? 2} /></div>
            <div className={hideIf(isLand)}><label>{t('Bathrooms')}</label>
              <input className="input" name="baths" type="number" min={0} step="0.5" defaultValue={v?.baths ?? 2} /></div>
            <div style={{ display: isLand ? 'none' : 'contents' }}>
              <AreaInput key={areaKey} name="sqft" label={t('Interior')} defaultSqft={sqftOverride ?? v?.sqft} />
            </div>
            <div className={hideIf(type === 'condo')}><label>{t('Lot, acres')}</label>
              <input className="input" name="lotAcres" type="number" min={0} step="0.01" defaultValue={v?.lotAcres ?? 0} /></div>
            <div className={hideIf(isLand)}><label>{t('Year built')}</label>
              <input className="input" name="year" type="number" defaultValue={v?.year || ''} placeholder="2019" /></div>
            <div className={hideIf(isLand)}><label>{t('Floor')}</label>
              <input className="input" name="floor" type="number" defaultValue={v?.floor ?? ''} placeholder="3" /></div>
            <div className={hideIf(isLand)}><label>{t('Floors in the building')}</label>
              <input className="input" name="floorsTotal" type="number" min={1} max={200}
                defaultValue={v?.details.floorsTotal ?? ''} placeholder="8" /></div>
          </div>

          <div className="field"><label>{t('Highlights')}</label>
            <div className="lf__checks">
              <label className="lf__check"><input type="checkbox" name="oceanfront" defaultChecked={v?.oceanfront} /> {t('Oceanfront')}</label>
              {/* Титул — найчутливіше твердження в оголошенні, тому ставиться вручну, а не за замовчуванням */}
              <label className="lf__check"><input type="checkbox" name="titled" defaultChecked={v?.titled ?? false} /> Free &amp; clear title</label>
              <label className="lf__check"><input type="checkbox" name="ownerFinancing" defaultChecked={v?.ownerFinancing} /> {t('Owner financing')}</label>
            </div></div>

          {/* квартири ЖК записуються у відділ продажів — там свій графік */}
          {!developmentId && (
            <div className="switch-row lf__viewings">
              <span>
                <span className="switch-row__label">{t('Viewings')}</span>
                <span className="small muted lf__viewings-note">
                  {viewings
                    ? t('Buyers can pick a time from your viewing hours on the listing page.')
                    : t('Viewings are off: buyers can only send a question.')}
                </span>
              </span>
              <button type="button" role="switch" aria-checked={viewings} aria-label={t('Viewings')}
                className={`switch ${viewings ? 'is-on' : ''}`} onClick={() => setViewings((x) => !x)} />
            </div>
          )}

          {/* Характеристики — таблиця на сторінці обʼєкта; порожнє поле там не показується */}
          <div className={`lf__group ${isLand ? 'is-hidden' : ''}`}>
            <div className="lf__group-head">
              <b>{t('Features')}</b>
              <span className="tiny muted">{t('Leave a field on “—” if you are not sure — empty ones are not shown.')}</span>
            </div>
            <div className="lf__row lf__row--3">
              {DETAIL_FIELDS.filter((f) => !f.rentOnly || deal === 'rent').map((f) => (
                <div key={f.key} className="field"><label>{t(f.label)}</label>
                  <Select className="input" name={`detail_${f.key}`} defaultValue={v?.details[f.key] ?? ''}>
                    <option value="">—</option>
                    {f.options.map(([val, label]) => <option key={val} value={val}>{t(label)}</option>)}
                  </Select></div>
              ))}
            </div>
            <div className="field full" style={{ marginTop: 12 }}><label>{t('In the apartment')}</label>
              <div className="lf__checks">
                {IN_UNIT.map(([key, label]) => (
                  <label key={key} className="lf__check">
                    <input type="checkbox" name="inUnit" value={key} defaultChecked={v?.details.inUnit?.includes(key)} /> {t(label)}
                  </label>
                ))}
              </div></div>
          </div>

          {/* Паспорт ділянки — лише для землі; у кондо й будинків цієї секції немає */}
          {isLand && (
            <div className="lf__group">
              <div className="lf__group-head">
                <b>{t('Land passport')}</b>
                <span className="tiny muted">
                  {t('What a buyer asks first. Leave a field on “Not confirmed” rather than guessing — title, road, electricity and water make up the “Ready to build” badge.')}
                </span>
              </div>
              <div className="lf__row lf__row--3">
                {LAND_FIELDS.map((f) => (
                  <div key={f.key} className="field"><label>{t(f.label)}</label>
                    <Select className="input" name={`land_${f.key}`} defaultValue={v?.land?.[f.key] ?? EMPTY_LAND[f.key]}>
                      {f.options.map(([val, label]) => <option key={val} value={val}>{t(label)}</option>)}
                    </Select></div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 4. Фото */}
        <section data-step={3} hidden={show(3)} className="lf__sec">
          <PhotoUploader value={photos} onChange={setPhotos} rooms={photoRooms} onRoomsChange={setPhotoRooms}
            alts={photoAlts} onAltsChange={setPhotoAlts} watermark />
          {/* відео й 3D-тур (0069): буде значок на картці й фільтр «Video or 3D tour» у пошуку */}
          <div className="lf__group">
            <div className="lf__group-head"><b>{t('Video and 3D tour')}</b>
              <span className="tiny muted">{t('Listings with a video or a tour get a badge in search and more enquiries from buyers abroad.')}</span></div>
            <div className="lf__row">
              <div className="field"><label>{t('Video link')}</label>
                <input className="input" name="video" type="url" maxLength={500} defaultValue={v?.video}
                  placeholder="https://youtube.com/watch?v=…" /></div>
              <div className="field"><label>{t('3D tour link')}</label>
                <input className="input" name="tour" type="url" maxLength={500} defaultValue={v?.tour}
                  placeholder="https://my.matterport.com/show/?m=…" /></div>
            </div>
            <span className="tiny muted">{t('YouTube, Vimeo, Matterport, Kuula or any other link. Known services play right on the listing page.')}</span>
          </div>
        </section>

        {/* 5. Опис */}
        <section data-step={4} hidden={show(4)} className="lf__sec">
          <div className="field">
            <div className="desc-es__head"><label>{t('Description')}</label>
              <DescriptionHelp extra={{ area, city, type, deal, photos: String(photos.length) }} /></div>
            <textarea className="input" name="text" rows={7} defaultValue={v?.text}
              placeholder={t('What makes this property worth the flight…')} /></div>

          <DescriptionEs defaultValue={v?.textEs} />

          <div className="field"><label>{t('Tags')}</label>
            <input className="input" name="tags" defaultValue={v?.tags.join(', ')} placeholder={t('Pool, Turnkey, Rental income')} />
            <span className="tiny muted">{t('Separate with commas.')}</span></div>

          {step === 4 && <NearbyEditor value={nearby} onChange={setNearby} pin={pin} />}

          {/* додатковий контакт (0130): кому ще писати саме про цей обʼєкт і його сайт */}
          <div className="lf__group lf__contact">
            <div className="lf__group-head"><b>{t('Extra contact')}</b>
              <span className="tiny muted">{t('Optional. Someone else buyers can write to about this property — a property manager, the rental office or the owner — and its own website. Shown in the contact card next to yours.')}</span></div>
            <div className="lf__row">
              <div className="field"><label>{t('Who is it')}</label>
                <input className="input" name="contact_label" maxLength={60} defaultValue={v?.contact.label}
                  placeholder={t('Property manager')} /></div>
              <div className="field"><label>{t('Name')}</label>
                <input className="input" name="contact_name" maxLength={120} defaultValue={v?.contact.name}
                  placeholder={t('Maria López')} /></div>
            </div>
            <div className="lf__row">
              <div className="field"><label>{t('Phone / WhatsApp')}</label>
                <PhoneInput name="contact_phone" defaultValue={v?.contact.phone} /></div>
              <div className="field"><label>{t('Email')}</label>
                <input className="input" name="contact_email" type="email" maxLength={200} defaultValue={v?.contact.email}
                  placeholder="name@example.com" /></div>
            </div>
            <div className="field"><label>{t('Website')}</label>
              <input className="input" name="contact_website" inputMode="url" maxLength={300} defaultValue={v?.contact.website}
                placeholder="https://…" /></div>
          </div>

          {/* Провенанс потрібен лише там, де оголошення завела платформа з чужого джерела */}
          {asAdmin && (
            <div className="lf__group">
              <div className="lf__group-head"><b>{t('Source')}</b>
                <span className="tiny muted">{t('Where these facts came from.')}</span></div>
              <div className="field"><label>{t('Source name')}</label>
                <input className="input" name="sourceName" defaultValue={v?.sourceName} placeholder={t('Century 21 Roatan')} /></div>
              <div className="lf__row">
                <div className="field"><label>{t('Reference')}</label>
                  <input className="input" name="sourceRef" defaultValue={v?.sourceRef} placeholder={t('MLS 24-382')} /></div>
                <div className="field"><label>{t('Link to the original')}</label>
                  <input className="input" name="sourceUrl" type="url" defaultValue={v?.sourceUrl} placeholder="https://…" /></div>
              </div>
            </div>
          )}
        </section>

        {sectionOpen && (
          <div className="adm-modal__foot">
            <button type="button" className="link-under" onClick={closeSection}>{t('Cancel')}</button>
            <button type="submit" className={`btn ${unpublished ? 'btn--ghost' : 'btn--primary'}`} disabled={saving}>
              {t(saving ? 'Saving…' : 'Save')}
            </button>
            {unpublished && (
              <button type="submit" name="intent" value="publish" className="btn btn--primary" disabled={saving}>
                {t(listing?.review === 'rejected' ? 'Send for review' : 'Publish')}
              </button>
            )}
          </div>
        )}
        </div>
        </div>
        </div>

        {/* Як оголошення виглядатиме у видачі Google — під списком розділів і на кроці опису */}
        {(editing || step === last) && (
          <div className="lf__group lf__google">
            <div className="lf__group-head"><b>{t('How it looks on Google')}</b>
              <span className="tiny muted">{t('Built from the type, area, price and the start of the description. Updates as you type.')}</span></div>
            <GooglePreview build={(l) => listingSnippet(googleListing, l)}
              hint={t('Write a description (and a Spanish one for /es): its first lines go into the Google snippet.')} />
          </div>
        )}

        {autoNote && <p className="lf__auto tiny muted" role="status">{autoNote}</p>}

        {/* Панель дій липне до низу: «Далі» і «Зберегти» завжди під рукою */}
        <div className="lf__bar">
          {editing
            ? onCancel && <button type="button" className="btn btn--ghost btn--lg" onClick={onCancel}>{t('Close')}</button>
            : step > 0
              ? <button type="button" className="btn btn--ghost btn--lg" onClick={() => goTo(step - 1)}>{t('Back')}</button>
              : onCancel && <button type="button" className="btn btn--ghost btn--lg" onClick={onCancel}>{t('Cancel')}</button>}
          <span className="lf__spacer" />
          {!editing && step < last && (
            <button type="button" className="btn btn--lg btn--primary" onClick={next}>
              {t('Next:')} {t(STEPS[step + 1].title)}
            </button>
          )}
          {/* чернетку можна зберегти з будь-якого кроку: заповнити решту — потім */}
          {!editing && !asAdmin && (
            <button type="submit" name="intent" value="draft" className="btn btn--ghost btn--lg" disabled={saving}>
              {t('Save draft')}
            </button>
          )}
          {/* у списку розділів «Зберегти» зʼявляється, лише коли є що зберігати */}
          {(editing ? dirty : step === last) && (
            <button type="submit" className={`btn btn--lg ${unpublished ? 'btn--ghost' : 'btn--primary'}`} disabled={saving}>
              {t(saving ? 'Saving…' : editing ? 'Save changes' : 'Publish listing')}
            </button>
          )}
          {unpublished && !sectionOpen && (
            <button type="submit" name="intent" value="publish" className="btn btn--primary btn--lg" disabled={saving}>
              {t(listing?.review === 'rejected' ? 'Send for review' : 'Publish')}
            </button>
          )}
        </div>
      </form>

      {/* Превʼю праворуч: так оголошення побачить покупець, і наскільки воно повне */}
      {editing && (
        <aside className="lf__aside">
          <div className="lf__aside-sticky">
            <span className="lf__aside-k">{t('Preview')}</span>
            <div className="ov ov--wide lf-prev">
              <Photo src={photos[0]} alt={str('title')} sizes="320px" />
              <div className="ov__b">
                {place && <div className="ov__agency">{place}</div>}
                <div className="ov__title">{str('title') || t('Untitled listing')}</div>
                {size && <div className="ov__meta">{size}</div>}
                {priceText && <div className="ov__price">{priceText}</div>}
              </div>
            </div>
            {score && (
              <div className="lf-prev__q">
                <div className="lf-prev__q-head">
                  <b>{t('Listing quality')}</b>
                  <span>{score.pct}%</span>
                </div>
                <span className="q-meter" aria-hidden><span className={`q-meter__fill q-meter__fill--${scoreTone(score.pct)}`} style={{ width: `${score.pct}%` }} /></span>
                {score.hints.length > 0 && (
                  <ul className="small muted">{score.hints.slice(0, 3).map((h) => <li key={h}>{t(h)}</li>)}</ul>
                )}
              </div>
            )}
            {listing && listing.review !== 'draft' && (
              <a className="lf-prev__link" href={lp(`/listings/${listing.id}`)} target="_blank" rel="noreferrer">
                {t('Open listing')} <Icon name="arrowRight" size={16} />
              </a>
            )}
          </div>
        </aside>
      )}
      </div>
    </div>
  );
}
