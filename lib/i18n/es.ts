import { ES_SHELL } from './es/shell';
import { ES_CATALOG } from './es/catalog';
import { ES_ACCOUNTS } from './es/accounts';
import { ES_LANDING } from './es/landing';
import { ES_LANDING_FULL } from './es/landingFull';
import { ES_ABOUT } from './es/about';
import { ES_LIFECYCLE } from './es/lifecycle';
import { ES_NOTIFY_SETTINGS } from './es/notifySettings';
import { ES_BUYER } from './es/buyer';
import { ES_SEARCH } from './es/search';
import { ES_EMBED } from './es/embed';
import { ES_BOOKLET } from './es/booklet';
import { ES_VIEWINGS } from './es/viewings';
import { ES_DEVELOPMENTS } from './es/developments';
import { ES_CONTENT } from './es/content';
import { ES_ALERTS } from './es/alerts';
import { ES_PROMO } from './es/promo';
import { ES_SEO } from './es/seo';
import { ES_BLOG } from './es/blog';
import { ES_CABINET } from './es/cabinet';
import { ES_VERIFICATION } from './es/verification';
import { ES_BUYER_TOOLS } from './es/buyerTools';
import { ES_BILLING } from './es/billing';
import { ES_GUIDES_HONDURAS } from './es/guidesHonduras';
import { ES_MARKETING } from './es/marketing';
import { ES_ONBOARDING } from './es/onboarding';
import { ES_CLAIM } from './es/claim';
import { ES_B2B } from './es/b2b';
import { ES_BUSINESS } from './es/business';
import { ES_DEVELOPER_PAGE } from './es/developerPage';
import { ES_EVERYSUB } from './es/everysub';
import { ES_API_DOCS } from './es/apiDocs';
import { ES_COMPARE } from './es/compare';
import { ES_TOOLS } from './es/tools';
import { ES_STATUS } from './es/status';
import { ES_CONNECT } from './es/connect';
import { ES_PHONE } from './es/phone';
import { ES_AGENT_CARD, ES_CARD_SHOWCASE } from './es/agentCard';
import { ES_LEAD_MAGNETS } from './es/leadMagnets';

/** Іспанський словник: англійський рядок → переклад. Розбитий на файли за розділами сайту. */
export const ES: Record<string, string> = {
  // кабінет першим: якщо рядок уже перекладено деінде, лишається той переклад
  ...ES_CABINET,
  ...ES_SHELL,
  ...ES_CATALOG,
  ...ES_ACCOUNTS,
  ...ES_LANDING,
  ...ES_ABOUT,
  ...ES_B2B,
  ...ES_LIFECYCLE,
  ...ES_NOTIFY_SETTINGS,
  ...ES_BUYER,
  ...ES_SEARCH,
  ...ES_EMBED,
  ...ES_BOOKLET,
  ...ES_VIEWINGS,
  ...ES_DEVELOPMENTS,
  ...ES_CONTENT,
  ...ES_ALERTS,
  ...ES_PROMO,
  ...ES_SEO,
  ...ES_BLOG,
  ...ES_VERIFICATION,
  ...ES_BUYER_TOOLS,
  ...ES_BILLING,
  ...ES_GUIDES_HONDURAS,
  ...ES_MARKETING,
  ...ES_ONBOARDING,
  ...ES_CLAIM,
  ...ES_BUSINESS,
  ...ES_DEVELOPER_PAGE,
  ...ES_EVERYSUB,
  ...ES_API_DOCS,
  ...ES_LANDING_FULL,
  ...ES_COMPARE,
  ...ES_TOOLS,
  ...ES_STATUS,
  ...ES_CONNECT,
  ...ES_PHONE,
  ...ES_AGENT_CARD,
  ...ES_CARD_SHOWCASE,
  ...ES_LEAD_MAGNETS,
};
