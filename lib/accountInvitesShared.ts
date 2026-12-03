/** Типи й підписи акаунтів «під ключ» (міграція 0081) — спільні для адмінки й сторінки активації. */
export type InviteKind = 'agent' | 'agency' | 'developer';
export type InviteStatus = 'draft' | 'sent' | 'opened' | 'accepted' | 'revoked' | 'expired';

export type InviteProfile = {
  name: string; phone: string; whatsapp: string; avatar: string; about: string;
  experience: number; languages: string[];
};

export type AccountInvite = {
  id: string; kind: InviteKind; email: string; lang: 'en' | 'es'; token: string; status: InviteStatus;
  profile: InviteProfile;
  agency: { id: string; name: string; brand: string } | null;
  developer: { id: string; name: string; slug: string; logo: string } | null;
  planId: string | null; planUntil: string | null; note: string;
  createdAt: string; sentAt: string | null; sendCount: number; openedAt: string | null;
  expiresAt: string; acceptedAt: string | null; revokedAt: string | null;
  acceptedBy: string | null; acceptedName: string;
};

/** Що бачить людина на /claim/<token> */
export type InviteOpen = {
  kind: InviteKind; email: string; lang: 'en' | 'es'; name: string;
  status: InviteStatus; mine: boolean;
  agency: { id: string; name: string; brand: string } | null;
  developer: { id: string; slug: string; name: string; logo: string } | null;
  listings: number; projects: number;
};

export const KIND_NAMES: Record<InviteKind, string> = { agent: 'Realtor', agency: 'Agency', developer: 'Developer' };

export const STATUS_NAMES: Record<InviteStatus, string> = {
  draft: 'Not sent', sent: 'Sent', opened: 'Opened', accepted: 'Activated', revoked: 'Revoked', expired: 'Expired',
};

/** Пілюля статусу: активовано — зелена, чекає на людину — синя / помаранчева, закрите — сіра */
export const STATUS_PILL: Record<InviteStatus, string> = {
  draft: 'pill--off', sent: 'pill--info', opened: 'pill--warn', accepted: 'pill--on', revoked: 'pill--off', expired: 'pill--bad',
};

/** Куди вести після активації */
export const dashboardFor = (kind: InviteKind) => (kind === 'developer' ? '/developer' : '/agent');
