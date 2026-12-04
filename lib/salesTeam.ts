import { agencyMembers, getAgent } from './db';
import type { Development } from './types';

export type SalesPerson = { id: string; name: string; avatar: string; phone: string; whatsapp: string };

/**
 * Хто може бути контактом відділу продажів ЖК: власник проекту й люди з його команди (агенції).
 * Той самий список — і для вибору в редакторі, і для перевірки при збереженні.
 */
export async function salesTeam(dev: Development): Promise<SalesPerson[]> {
  const [members, owner] = await Promise.all([
    dev.agencyId ? agencyMembers(dev.agencyId, true) : Promise.resolve([]),
    getAgent(dev.agentId),
  ]);
  const all = owner && !members.some((m) => m.id === owner.id) ? [owner, ...members] : members;
  return all.map((m) => ({ id: m.id, name: m.name, avatar: m.avatar, phone: m.phone ?? '', whatsapp: m.whatsapp ?? '' }));
}
