/**
 * Власні події GA4 з браузера. gtag вантажить GoogleAnalytics лише на продакшені —
 * без нього (прев'ю, локально, блокувальник) виклик нічого не робить і ніколи не кидає.
 */

type Params = Record<string, string | number | boolean | null | undefined>;

declare global {
  interface Window { gtag?: (...args: unknown[]) => void; fbq?: (...args: unknown[]) => void }
}

/**
 * Ті самі події — конверсіями для реклами (AdPixels): Meta Pixel і Google Ads.
 * Мітки конверсій Google Ads — NEXT_PUBLIC_GOOGLE_ADS_LEAD_LABEL / _SIGNUP_LABEL («AW-…/abc»); без них — лише Meta.
 */
const META_EVENTS: Record<string, [kind: 'track' | 'trackCustom', name: string]> = {
  generate_lead: ['track', 'Contact'],
  lead_magnet: ['track', 'Lead'],
  sign_up: ['track', 'CompleteRegistration'],
  agent_sign_up: ['trackCustom', 'AgentSignUp'],
};
const ADS_LABELS: Record<string, string | undefined> = {
  generate_lead: process.env.NEXT_PUBLIC_GOOGLE_ADS_LEAD_LABEL,
  lead_magnet: process.env.NEXT_PUBLIC_GOOGLE_ADS_LEAD_LABEL,
  agent_sign_up: process.env.NEXT_PUBLIC_GOOGLE_ADS_SIGNUP_LABEL,
};

function adConversion(name: string, params: Record<string, string | number | boolean>) {
  const meta = META_EVENTS[name];
  if (meta && typeof window.fbq === 'function') {
    const value = typeof params.price === 'number' ? { value: params.price, currency: 'USD' } : {};
    window.fbq(meta[0], meta[1], { ...value, ...(params.method ? { content_category: String(params.method) } : {}) });
  }
  const label = ADS_LABELS[name];
  if (label && typeof window.gtag === 'function') window.gtag('event', 'conversion', { send_to: label });
}

export function gaEvent(name: string, params: Params = {}) {
  try {
    if (typeof window === 'undefined') return;
    // порожні поля GA не потрібні — лишаємо лише те, що відомо
    const clean: Record<string, string | number | boolean> = {};
    for (const [k, v] of Object.entries(params)) if (v !== null && v !== undefined && v !== '') clean[k] = v;
    if (typeof window.gtag === 'function') window.gtag('event', name, clean);
    adConversion(name, clean);
  } catch {
    // аналітика не має ламати кнопку
  }
}

export type LeadMethod = 'whatsapp' | 'phone' | 'viber' | 'telegram' | 'form' | 'agency_link';

/** generate_lead; ціни в базі завжди в доларах, валюта на екрані — лише відображення. */
export function gaLead(method: LeadMethod, p: {
  listingId?: string | null; agentId?: string | null; developmentId?: string | null; price?: number | null;
}) {
  gaEvent('generate_lead', {
    method,
    listing_id: p.listingId,
    agent_id: p.agentId,
    development_id: p.developmentId,
    ...(p.price && p.price > 0 ? { price: p.price, currency: 'USD' } : {}),
  });
}
