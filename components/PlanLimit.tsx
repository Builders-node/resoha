'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import AdminModal from './AdminModal';
import Icon from './Icon';
import { useT } from './LangProvider';
import { goCabinetTab } from '@/lib/cabinetBus';
import { fmtMoney } from '@/lib/promoShared';
import { CONTACT_EMAIL, CONTACT_WHATSAPP } from '@/lib/site';
import {
  ADDON_SLOT_CENTS, LIMIT_NOUN, NO_OVERRIDE, fittingPlan, hasRoom, limitOf, limitLabel, overLimits, perMonth, periodCents,
  type BillingOverview, type LimitKey, type Plan, type PlanAudience,
} from '@/lib/billingShared';

/**
 * Що буває, коли акаунт вийшов за ліміти тарифу (міграція 0080):
 * — банер над лімітами на вкладці Plan;
 * — вікно перед «Додати» понад ліміт і після збереження, яке пішло в «Чекає тарифу».
 * Опубліковане ніколи не знімається; нове понад ліміт зберігається прихованим.
 */

export type PlanInfo = BillingOverview & { plans: Plan[] };

/** Дані з бази до міграції 0080 — без винятків і лічильника «чекає». */
const normalize = (d: PlanInfo): PlanInfo => ({
  ...d, override: d.override ?? NO_OVERRIDE, waiting: d.waiting ?? { listings: 0, developments: 0 },
});

export async function loadPlanInfo(): Promise<PlanInfo | null> {
  const res = await fetch('/api/billing/status').catch(() => null);
  if (!res?.ok) return null;
  return normalize(await res.json());
}

const noun = (what: LimitKey, n: number) => LIMIT_NOUN[what][n === 1 ? 0 : 1];

/** «+1 місце» поки продаємо вручну — пишемо команді в WhatsApp або на пошту. */
function contactHref(text: string) {
  if (CONTACT_WHATSAPP) return `https://wa.me/${CONTACT_WHATSAPP}?text=${encodeURIComponent(text)}`;
  if (CONTACT_EMAIL) return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(text)}`;
  return '';
}

/** Що дає тариф у тому ліміті, у який уперлися: «Unlimited projects» / «60 published listings». */
function planGives(p: Plan, what: LimitKey, t: ReturnType<typeof useT>) {
  const max = what === 'listings' ? p.maxListings : what === 'developments' ? p.maxDevelopments : p.maxSeats;
  return max == null ? t('Unlimited {what}', { what: t(LIMIT_NOUN[what][1]) }) : `${t(limitLabel(max))} ${t(noun(what, max))}`;
}

/**
 * Банер «ви перевищили ліміт». Червоне — лише цифра; кнопка веде на тариф, де все вміститься.
 * Акаунт «без лімітів» і акаунт у межах тарифу банера не бачать.
 */
export function PlanOverBanner({ info, audience, onUpgrade }: {
  info: PlanInfo; audience: Exclude<PlanAudience, 'free'>; onUpgrade: (p: Plan) => void;
}) {
  const t = useT();
  const over = overLimits(info);
  if (!over.length) return null;
  const first = over[0];
  const fit = fittingPlan(info.plans, info, audience);
  const waiting = info.waiting.listings + info.waiting.developments;
  return (
    <div className="plan-over" role="status">
      <span className="plan-over__ico"><Icon name="info" size={20} /></span>
      <div className="plan-over__txt">
        <b>
          {t('You’re over the {plan} limit:', { plan: info.plan.name })}{' '}
          <span className="plan-over__n">{t('{used} of {max}', { used: first.used, max: first.max })}</span>{' '}
          {t(noun(first.what, first.max))}
          {over.slice(1).map((o) => (
            <span key={o.what}>, <span className="plan-over__n">{t('{used} of {max}', { used: o.used, max: o.max })}</span> {t(noun(o.what, o.max))}</span>
          ))}
        </b>
        <span>
          {t('Everything already published stays online. New items over the limit are saved as drafts waiting for a plan.')}
          {waiting > 0 && ` ${t(waiting === 1 ? '{n} item is waiting now.' : '{n} items are waiting now.', { n: waiting })}`}
        </span>
      </div>
      {fit && info.canManage && (
        <button type="button" className="btn btn--primary plan-over__cta" onClick={() => onUpgrade(fit)}>
          {t('Switch to {name}', { name: fit.name })}
        </button>
      )}
    </div>
  );
}

type Ask = { what: LimitKey; mode: 'before' | 'after'; info: PlanInfo };

/** Вікно з трьома виходами: більший тариф, зняти щось, докупити місце. */
function PlanLimitModal({ ask, audience, onClose, onContinue }: {
  ask: Ask; audience: Exclude<PlanAudience, 'free'>; onClose: () => void; onContinue: () => void;
}) {
  const t = useT();
  const { what, mode, info } = ask;
  const max = limitOf(info, what) ?? 0;
  const fit = fittingPlan(info.plans, info, audience, what);
  const one = t(noun(what, 1));
  const many = t(noun(what, max));
  const contact = contactHref(t('Hi! Please add one more {what} to my plan on Hogarli.', { what: one }));
  const go = (tab: 'plan' | 'developments' | 'listings') => { onClose(); goCabinetTab(tab); };

  return (
    <AdminModal
      title={mode === 'before' ? t('{plan} includes {max} {what} — all in use', { max, what: many, plan: info.plan.name })
        : t('Saved as a draft — waiting for a plan')}
      onClose={onClose}>
      <div className="plan-limit">
        <p className="small muted">
          {mode === 'before'
            ? t('You can still create it: it will be saved hidden, as a draft waiting for a plan. To publish it, pick one:')
            : t('{plan} includes {max} {what}, so this one is hidden for now. Everything already published stays online. To publish it, pick one:', { plan: info.plan.name, max, what: many })}
        </p>
        <div className="onb__rows">
          {fit && (
            <button type="button" className="onb__row" onClick={() => go('plan')}>
              <span className="onb__ico"><Icon name="sparkle" size={20} /></span>
              <span className="onb__txt">
                <b>{info.canManage ? t('Switch to {name}', { name: fit.name }) : t('Ask the owner to switch to {name}', { name: fit.name })}</b>
                <span>{fmtMoney(perMonth(fit, 'quarter'), fit.currency)} / {t('month')}{fit.perDevelopment ? ` · ${t('per project')}` : ''} · {t('{sum} for 3 months', { sum: fmtMoney(periodCents(fit, 'quarter'), fit.currency) })} · {planGives(fit, what, t)}</span>
              </span>
              <Icon name="chevron" size={16} />
            </button>
          )}
          {what !== 'seats' && (
            <button type="button" className="onb__row" onClick={() => go(what === 'developments' ? 'developments' : 'listings')}>
              <span className="onb__ico"><Icon name="lock" size={20} /></span>
              <span className="onb__txt">
                <b>{t('Unpublish a {what}', { what: one })}</b>
                <span>{t('Free up a slot. A hidden item keeps all its data and can go back online any time.')}</span>
              </span>
              <Icon name="chevron" size={16} />
            </button>
          )}
          {contact ? (
            <a className="onb__row" href={contact} target="_blank" rel="noopener" onClick={onClose}>
              <span className="onb__ico"><Icon name="plus" size={20} /></span>
              <span className="onb__txt">
                <b>{t('Add one more {what}', { what: one })}</b>
                <span>{t('{price} / month on top of your plan. Write to us and we’ll add it the same day.', { price: fmtMoney(ADDON_SLOT_CENTS) })}</span>
              </span>
              <Icon name="chevron" size={16} />
            </a>
          ) : (
            <button type="button" className="onb__row" onClick={() => go('plan')}>
              <span className="onb__ico"><Icon name="plus" size={20} /></span>
              <span className="onb__txt">
                <b>{t('Add one more {what}', { what: one })}</b>
                <span>{t('{price} / month on top of your plan. Write to us and we’ll add it the same day.', { price: fmtMoney(ADDON_SLOT_CENTS) })}</span>
              </span>
              <Icon name="chevron" size={16} />
            </button>
          )}
        </div>
        <div className="adm-modal__foot">
          {mode === 'before' ? (
            <>
              <button type="button" className="btn btn--ghost" onClick={onClose}>{t('Cancel')}</button>
              <button type="button" className="btn btn--primary" onClick={onContinue}>{t('Save as a draft anyway')}</button>
            </>
          ) : (
            <button type="button" className="btn btn--primary" onClick={onClose}>{t('Got it')}</button>
          )}
        </div>
      </div>
    </AdminModal>
  );
}

/**
 * Збережене пішло в «Чекає тарифу». Форма після збереження часто закривається, тож вікно
 * показує кабінет, який слухає цю подію (usePlanGuard з listen).
 */
export const planWaitNotice = (what: LimitKey) =>
  window.dispatchEvent(new CustomEvent<LimitKey>('plan:wait', { detail: what }));

/**
 * Перевірка перед «Додати» і пояснення після збереження понад ліміт.
 * check(what) — true, якщо можна йти далі (місце є, ліміти вимкнені, «без лімітів»
 * або людина вирішила зберегти чернеткою); notify(what) — показати, чому збережене сховано.
 */
export function usePlanGuard(audience: Exclude<PlanAudience, 'free'> = 'agency', listen = false) {
  const [ask, setAsk] = useState<Ask | null>(null);
  const resolver = useRef<((go: boolean) => void) | null>(null);

  const close = useCallback((go: boolean) => {
    resolver.current?.(go);
    resolver.current = null;
    setAsk(null);
  }, []);

  const check = useCallback(async (what: LimitKey) => {
    const info = await loadPlanInfo();
    if (!info || !info.enforce || hasRoom(info, what)) return true;
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
      setAsk({ what, mode: 'before', info });
    });
  }, []);

  const notify = useCallback(async (what: LimitKey) => {
    const info = await loadPlanInfo();
    if (info) setAsk({ what, mode: 'after', info });
  }, []);

  useEffect(() => {
    if (!listen) return;
    const on = (e: Event) => notify((e as CustomEvent<LimitKey>).detail);
    window.addEventListener('plan:wait', on);
    return () => window.removeEventListener('plan:wait', on);
  }, [listen, notify]);

  const modal = ask ? (
    <PlanLimitModal ask={ask} audience={audience} onClose={() => close(false)} onContinue={() => close(true)} />
  ) : null;
  return { check, notify, modal };
}
