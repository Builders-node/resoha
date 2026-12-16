/**
 * Забрать импортированные объявления (миграция 0116). Общие типы для сервера и клиента.
 */

/** Контакт агенции, которым можно забрать объявления; email показываем только маскированным. */
export type ClaimContact = {
  /** md5 от email — по нему сервер находит контакт, сам email на клиент не уходит */
  ref: string;
  masked: string;
  name: string;
  listings: number;
  /** подтверждение этим email отдаёт всю агенцию, а не только свои объявления */
  whole: boolean;
};

export type ClaimInfo = {
  agency: { id: string; name: string; brand: string };
  contacts: ClaimContact[];
};

/** Подсказка в кабинете (миграция 0117): контакт с почтой или телефоном аккаунта. */
export type ClaimSuggestion = ClaimContact & {
  agencyId: string; agency: string; brand: string;
  /** email — та же почта, что у аккаунта (забрать можно сразу); phone — совпал телефон, код уйдёт на email */
  match: 'email' | 'phone';
};

export type ClaimDone = { agencyId: string; agency?: string; listings: number; whole: boolean; already?: boolean };

export type ClaimInviteOpen = {
  status: 'open' | 'claimed' | 'revoked' | 'expired' | 'gone';
  mine: boolean;
  lang: 'en' | 'es';
  masked: string;
  name: string;
  listings: number;
  whole: boolean;
  agency: { id: string; name: string; brand: string } | null;
};

export type ClaimStatus = 'new' | 'sent' | 'opened' | 'expired' | 'claimed';

/** Строка админки: один контакт одной агенции и что с ним уже сделали. */
export type AdminClaimRow = {
  agencyId: string; agency: string; brand: string; email: string; name: string;
  listings: number; whole: boolean; status: ClaimStatus;
  sentAt: string | null; openedAt: string | null; claimedAt: string | null;
  claimedBy: string | null; claimedName: string | null; token: string | null;
};

export const CLAIM_STATUS_NAMES: Record<ClaimStatus, string> = {
  new: 'Not sent', sent: 'Sent', opened: 'Opened', expired: 'Expired', claimed: 'Claimed',
};
export const CLAIM_STATUS_PILL: Record<ClaimStatus, string> = {
  new: 'pill--off', sent: 'pill--info', opened: 'pill--warn', expired: 'pill--bad', claimed: 'pill--on',
};
