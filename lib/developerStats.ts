import type { Building, Development } from './types';
import { stageGroup } from './units';

export type DeveloperStats = {
  /** доми зданi / будуються / у проєкті */
  delivered: number; building: number; planned: number;
  /** у скількох ЖК є здані доми і в скількох ще будують */
  deliveredIn: number; buildingIn: number;
};

/**
 * Зведення по домах забудовника, як у LUN: «66 будинків здано у 17 ЖК · 21 в процесі у 7 ЖК».
 * ЖК без окремих домів рахуємо як один дім на його стадії.
 */
export function developerStats(projects: Development[], buildings: Building[]): DeveloperStats {
  const s: DeveloperStats = { delivered: 0, building: 0, planned: 0, deliveredIn: 0, buildingIn: 0 };
  for (const p of projects) {
    const own = buildings.filter((b) => b.developmentId === p.id);
    const stages = own.length ? own.map((b) => b.stage) : [p.stage];
    const groups = stages.map(stageGroup);
    const ready = groups.filter((g) => g === 'ready').length;
    const busy = groups.filter((g) => g === 'building').length;
    s.delivered += ready;
    s.building += busy;
    s.planned += groups.filter((g) => g === 'planned').length;
    if (ready) s.deliveredIn++;
    if (busy) s.buildingIn++;
  }
  return s;
}
