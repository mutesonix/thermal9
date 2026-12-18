import type { City } from './campaign';

export type HiveBossPhase = 'rage' | 'weeping' | 'silent';

export const HIVE_PHASE_LABEL_TH: Record<HiveBossPhase, string> = {
  rage: 'ระยะที่ 1: เกรี้ยวกราด',
  weeping: 'ระยะที่ 2: ร่ำไห้ · อย่ายิงแกนกลาง!',
  silent: 'ระยะที่ 3: เงียบงัน · ดาวเปิดจุดอ่อน!',
};

export interface HiveBossView {
  phase: HiveBossPhase;
  phaseLabelTh: string;
  tag: 'ต้นน้ำ-17';
  daoHp: number;
  daoMaxHp: number;
  tendrilsAlive: number;
  tendrilsTotal: number;
  weakPointOpen: boolean;
  activeSceneId: string | null;
}

/**
 * Unique sibling identifier ("ต้นน้ำ-NN") shown on district nest bosses.
 * Non-Hive districts draw distinct numbers from 01..23 (never 17);
 * The Hive itself is permanently ต้นน้ำ-17 ("น้ำ").
 */
export function nestBossTag(city: City, zoneId: number): string | null {
  const z = city.zones[zoneId];
  if (!z || z.archetype === 'lz') return null;
  if (z.archetype === 'hive') return 'ต้นน้ำ-17';

  const districts = city.zones.filter((o) => o.archetype !== 'lz' && o.archetype !== 'hive').map((o) => o.id);
  const idx = districts.indexOf(zoneId);
  if (idx < 0) return null;

  const pool = Array.from({ length: 23 }, (_, i) => i + 1).filter((n) => n !== 17);
  let a = (city.seed ^ 0x9e3779b9) >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const n = pool[idx % pool.length];
  return `ต้นน้ำ-${String(n).padStart(2, '0')}`;
}
