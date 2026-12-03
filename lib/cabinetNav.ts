import type { Tab } from './agentTabs';

/** Розділи кабінету: меню кабінету (AgentDashboard) і сторінка-хаб «Profile» на телефоні (/menu) беруть їх звідси. */
export type NavItem = { tab: Tab; icon: string; label: string; count?: number; alert?: boolean };

/**
 * Меню кабінету за розділами: що продаю, хто звернувся, як просуваю, хто я.
 * «Add listing» сюди не входить — це окрема кнопка над меню.
 */
export function navGroups({ agency, total, newLeads, developer }: { agency: boolean; total: number; newLeads: number; developer: boolean }): { title: string; items: NavItem[] }[] {
  // у забудовника той самий кабінет, але мовою його роботи: проєкти, квартири, компанія
  if (developer) {
    return [
      { title: 'Sales', items: [
        { tab: 'developments', icon: 'building', label: 'Projects' },
        // компанії-забудовники, яких веде акаунт (їх може бути кілька) — поруч із їхніми проектами
        { tab: 'developer', icon: 'briefcase', label: 'Companies' },
        { tab: 'listings', icon: 'home', label: 'Units', count: total },
        { tab: 'leads', icon: 'inbox', label: 'Leads', count: newLeads || undefined, alert: true },
        { tab: 'visits', icon: 'calendar', label: 'Visits' },
      ] },
      { title: 'Growth', items: [
        { tab: 'analytics', icon: 'chart', label: 'Analytics' },
        { tab: 'import', icon: 'download', label: 'Import' },
        { tab: 'promote', icon: 'sparkle', label: 'Promote' },
      ] },
      { title: 'Account', items: [
        { tab: 'team', icon: 'users', label: agency ? 'Team' : 'Agency' },
        { tab: 'plan', icon: 'wallet', label: 'Plan' },
        { tab: 'profile', icon: 'user', label: 'Profile' },
      ] },
    ];
  }
  return [
    { title: 'Sales', items: [
      { tab: 'listings', icon: 'home', label: 'Listings', count: total },
      { tab: 'developments', icon: 'building', label: 'Developments' },
      { tab: 'developer', icon: 'briefcase', label: 'Developers' },
      { tab: 'import', icon: 'download', label: 'Import' },
      { tab: 'leads', icon: 'inbox', label: 'Leads', count: newLeads || undefined, alert: true },
      { tab: 'visits', icon: 'calendar', label: 'Visits' },
    ] },
    { title: 'Growth', items: [
      { tab: 'analytics', icon: 'chart', label: 'Analytics' },
      { tab: 'promote', icon: 'sparkle', label: 'Promote' },
    ] },
    { title: 'Account', items: [
      { tab: 'profile', icon: 'user', label: 'Profile' },
      { tab: 'team', icon: 'users', label: agency ? 'Team' : 'Agency' },
      { tab: 'plan', icon: 'wallet', label: 'Plan' },
    ] },
  ];
}

