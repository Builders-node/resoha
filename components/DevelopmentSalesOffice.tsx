import SalesOffice from './SalesOffice';
import { getAgent, getDeveloper } from '@/lib/db';
import type { DevContext } from '@/lib/developmentPage';

/** Блок відділу продажів для сторінок ЖК: адреса й графік — із ЖК, телефон — агента, логотип — забудовника */
export default async function DevelopmentSalesOffice({ ctx, card }: { ctx: DevContext; card?: boolean }) {
  const { dev, agent, base, leadUnit } = ctx;
  const [developer, person] = await Promise.all([
    dev.developerId ? getDeveloper(dev.developerId) : null,
    // людина з команди, обрана в редакторі ЖК: її ім'я, фото й номери
    dev.salesContactId ? getAgent(dev.salesContactId) : null,
  ]);
  const ownNumbers = !!(dev.salesPhone || dev.salesWhatsapp);
  return (
    <SalesOffice name={dev.name}
      address={dev.office || [dev.address, dev.neighborhood].filter(Boolean).join(', ')}
      schedule={dev.schedule} note={dev.hours}
      // людина з команди → свій номер відділу продажів з редактора ЖК → контакти агента з профілю
      phone={person ? person.phone : dev.salesPhone || agent.phone}
      whatsapp={person ? person.whatsapp || person.phone : ownNumbers ? dev.salesWhatsapp || dev.salesPhone : agent.whatsapp}
      person={person ? { name: person.name, avatar: person.avatar } : undefined}
      visitHref={dev.schedule.length && leadUnit ? `${base}/visit` : null}
      logo={developer?.logo || undefined} listingId={leadUnit?.id}
      developmentId={dev.id} agentId={person?.id ?? agent.id} card={card} />
  );
}
