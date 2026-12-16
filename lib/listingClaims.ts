import { supabaseServer } from './supabase/server';
import { missingSchema } from './visitBookings';
import type { AdminClaimRow, ClaimDone, ClaimInfo, ClaimInviteOpen, ClaimSuggestion } from './listingClaimsShared';

/**
 * Забрать импортированные объявления (миграция 0116): код на email агента источника или ссылка
 * из письма Hogarli. Все проверки — в базе; здесь только вызовы RPC.
 */
const NEEDS_UPDATE = 'This needs the latest database update (migration 0116)';
const fail = (e: { code?: string; message?: string }) => (missingSchema(e) ? NEEDS_UPDATE : e.message ?? 'Failed');

/** Можно ли забрать агенцию и какими email. null — нельзя (уже забрали или не импорт). */
export async function claimInfo(agencyId: string): Promise<ClaimInfo | null> {
  const db = await supabaseServer();
  const { data, error } = await db.rpc('listing_claim_info', { p_agency: agencyId });
  if (error) {
    if (!missingSchema(error)) console.error('listing_claim_info failed:', error.message);
    return null;
  }
  const d = data as ClaimInfo | null;
  return d && d.contacts.length ? d : null;
}

/** Импортированные объявления с почтой или телефоном вошедшего человека (миграция 0117). */
export async function claimSuggest(): Promise<ClaimSuggestion[]> {
  const db = await supabaseServer();
  const { data, error } = await db.rpc('listing_claim_suggest');
  if (error) {
    if (!missingSchema(error)) console.error('listing_claim_suggest failed:', error.message);
    return [];
  }
  return (data as ClaimSuggestion[] | null) ?? [];
}

export async function claimStart(agencyId: string, ref: string, lang: string):
  Promise<{ error: string } | { done: ClaimDone } | { id: string; masked: string }> {
  const db = await supabaseServer();
  const { data, error } = await db.rpc('listing_claim_start', { p_agency: agencyId, p_ref: ref, p_lang: lang });
  if (error) return { error: fail(error) };
  return data as { done: ClaimDone } | { id: string; masked: string };
}

export async function claimVerify(id: string, code: string):
  Promise<{ error: string; left?: number } | { done: ClaimDone }> {
  const db = await supabaseServer();
  const { data, error } = await db.rpc('listing_claim_verify', { p_id: id, p_code: code });
  if (error) return { error: fail(error) };
  return data as { error: string; left?: number } | { done: ClaimDone };
}

export async function claimOpen(token: string): Promise<ClaimInviteOpen | null> {
  const db = await supabaseServer();
  const { data, error } = await db.rpc('listing_claim_open', { p_token: token });
  if (error) {
    if (!missingSchema(error)) console.error('listing_claim_open failed:', error.message);
    return null;
  }
  return (data as ClaimInviteOpen | null) ?? null;
}

export async function claimAccept(token: string): Promise<{ error: string } | { done: ClaimDone }> {
  const db = await supabaseServer();
  const { data, error } = await db.rpc('listing_claim_accept', { p_token: token });
  if (error) return { error: fail(error) };
  return data as { done: ClaimDone };
}

export async function adminClaims(): Promise<{ ready: boolean; error?: string; items: AdminClaimRow[] }> {
  const db = await supabaseServer();
  const { data, error } = await db.rpc('admin_listing_claims');
  if (error) return { ready: false, error: fail(error), items: [] };
  return { ready: true, items: (data ?? []) as AdminClaimRow[] };
}

export async function adminClaimSend(agencyId: string, email: string, lang: string):
  Promise<{ error: string } | { id: string; token: string }> {
  const db = await supabaseServer();
  const { data, error } = await db.rpc('admin_listing_claim_send', { p_agency: agencyId, p_email: email, p_lang: lang });
  if (error) return { error: fail(error) };
  return data as { id: string; token: string };
}
