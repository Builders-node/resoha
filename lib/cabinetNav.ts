import type { Tab } from './agentTabs';

/** Розділи кабінету: меню кабінету (AgentDashboard) і сторінка-хаб «Profile» на телефоні (/menu) беруть їх звідси. */
export type NavItem = { tab: Tab; icon: string; label: string; count?: number; alert?: boolean };

/**
 * Одне меню для всіх: ріелтор, агенція й забудовник бачать ті самі пункти з тими самими словами
 * (раніше кабінет сам перемикався в «режим забудовника» — Listings ставали Units, і людина губилась).
 * Робота → Ріст → Налаштування. «Add listing» сюди не входить — це окрема кнопка над меню.
 * Developers — лише тому, хто веде сторінки забудовників.
 */
export function navGroups({ agency, total, newLeads, developers }: {
  agency: boolean; total: number; newLeads: number; developers: boolean;
}): { title: string; items: NavItem[] }[] {
  return [
    { title: 'Work', items: [
      { tab: 'listings', icon: 'home', label: 'Listings', count: total },
      { tab: 'developments', icon: 'building', label: 'Projects' },
      { tab: 'leads', icon: 'inbox', label: 'Leads', count: newLeads || undefined, alert: true },
      { tab: 'visits', icon: 'calendar', label: 'Visits' },
    ] },
    { title: 'Growth', items: [
      { tab: 'analytics', icon: 'chart', label: 'Analytics' },
      { tab: 'promote', icon: 'sparkle', label: 'Promote' },
    ] },
    { title: 'Settings', items: [
      { tab: 'team', icon: 'briefcase', label: 'Agency' },
      ...(agency ? [{ tab: 'people' as Tab, icon: 'users', label: 'People' }] : []),
      ...(developers ? [{ tab: 'developer' as Tab, icon: 'crane', label: 'Developers' }] : []),
      { tab: 'import', icon: 'download', label: 'Import & export' },
      { tab: 'plan', icon: 'wallet', label: 'Plan' },
    ] },
  ];
}
