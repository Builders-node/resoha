/**
 * Бесплатные инструменты (SEO-план по образцу Papermark, этап 2): хаб /tools и карточки на нём.
 * Калькуляторы живут на своих адресах; список — один на хаб, карту сайта и llms.txt.
 */
export type Tool = {
  href: string;
  icon: string;
  title: string;
  text: string;
  /** только новые страницы /tools/* — остальные уже в карте сайта */
  own?: boolean;
};

export const TOOLS: Tool[] = [
  { href: '/tools/mortgage-calculator', icon: 'calc', own: true, title: 'Mortgage calculator', text: 'Monthly payment, total interest and loan amount for a bank loan or owner financing in Honduras.' },
  { href: '/tools/closing-costs-calculator', icon: 'wallet', own: true, title: 'Closing costs calculator', text: 'Transfer tax, attorney and notary fees, registration and the cash you need at closing.' },
  { href: '/rental-yield-calculator', icon: 'chart', title: 'Rental yield calculator', text: 'What a holiday or long-term rental earns after management, HOA, insurance and taxes.' },
  { href: '/land-passport', icon: 'deed', title: 'Land passport', text: 'Title, access, utilities and flood risk of a lot, checked before you pay a deposit.' },
  { href: '/market/price-index', icon: 'trendUp', title: 'Price index', text: 'Asking prices per m² by city, month by month, with a free CSV download.' },
  { href: '/vs', icon: 'compare', title: 'Compare property sites', text: 'Hogarli, Encuentra24, Omni MLS and others side by side, with sources.' },
];
