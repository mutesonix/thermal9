import type { SoldierClassId, WeaponCategory } from '../../config/balance';
import type { ComputedWeaponStats } from '../../game/combat';
import type { IconName } from '../../art/uiIcons';
import { TacStat } from '../Tac';

/** short Thai names used on every armory page (config/balance.ts keeps the long ones) */
export const CLASS_TH: Record<SoldierClassId, string> = {
  RECRUIT: 'ทหารใหม่',
  RIFLEMAN: 'พลปืนเล็ก',
  MARKSMAN: 'พลซุ่มยิง',
  GUNNER: 'พลปืนกล',
  BREACHER: 'หน่วยประชิด',
  ENGINEER: 'ช่างสร้างป้อม',
  DEMO: 'ผู้วางระเบิด',
  MEDIC: 'หน่วยแพทย์',
};
export const CAT_TH: Record<WeaponCategory, string> = {
  HANDGUN: 'ปืนพก',
  SMG: 'ปืนกลมือ',
  AR: 'ไรเฟิล',
  SHOTGUN: 'ลูกซอง',
  SNIPER: 'ซุ่มยิง',
  LMG: 'ปืนกล',
  LAUNCHER: 'ยิงระเบิด',
};

/** how a gun suits the soldier holding it */
export const FIT = {
  OPTIMAL: { th: 'ตรงสาย', color: 'var(--signal-ok)' },
  RECRUIT: { th: 'ใช้ได้', color: 'var(--text-muted)' },
  PENALTY: { th: 'ผิดสาย แม่นลด 15', color: 'var(--signal-danger)' },
} as const;

export interface StatRow {
  key: string;
  icon?: IconName;
  label: string;
  get: (s: ComputedWeaponStats) => number;
  fmt: (v: number) => string;
  lowerIsBetter?: boolean;
  max: number;
}

export const STATS: StatRow[] = [
  { key: 'dps', icon: 'kills', label: 'ยิงต่อเนื่อง', get: (s) => s.dmgPerPellet * s.pellets * s.sustainedShotsPerSec, fmt: (v) => `${v.toFixed(0)}/วิ`, max: 700 },
  { key: 'dmg', icon: 'dmg', label: 'ดาเมจ', get: (s) => s.dmgPerPellet * s.pellets, fmt: (v) => v.toFixed(0), max: 300 },
  { key: 'hit', icon: 'hit', label: 'แม่นยำ', get: (s) => s.baseHitPct, fmt: (v) => `${v.toFixed(0)}%`, max: 100 },
  { key: 'pen', icon: 'pen', label: 'เจาะเกราะ', get: (s) => s.pen, fmt: (v) => v.toFixed(0), max: 100 },
  { key: 'range', icon: 'range', label: 'ระยะ', get: (s) => s.range, fmt: (v) => `${v.toFixed(0)} ม.`, max: 110 },
  { key: 'mag', icon: 'slot-magazine', label: 'แม็ก', get: (s) => s.mag, fmt: (v) => `${v.toFixed(0)} นัด`, max: 120 },
  { key: 'reload', icon: 'rapid', label: 'รีโหลด', get: (s) => s.reload, fmt: (v) => `${v.toFixed(1)} วิ`, lowerIsBetter: true, max: 12 },
];
/** the bench also shows the finer figures */
export const BENCH_STATS: StatRow[] = [
  ...STATS,
  { key: 'rpm', icon: 'rapid', label: 'อัตรายิง', get: (s) => s.rpm, fmt: (v) => `${v.toFixed(0)}`, max: 1200 },
  { key: 'crit', icon: 'perk', label: 'คริติคอล', get: (s) => s.critPct, fmt: (v) => `${v.toFixed(0)}%`, max: 60 },
  { key: 'pause', icon: 'wave', label: 'พักระหว่างชุด', get: (s) => s.pause, fmt: (v) => `${v.toFixed(2)} วิ`, lowerIsBetter: true, max: 2 },
];

/** stat bars of `now`; with `was`, the difference is drawn on the bar (green better, red worse) */
export function StatBars({ now, was, rows = STATS }: { now: ComputedWeaponStats; was?: ComputedWeaponStats | null; rows?: StatRow[] }) {
  return (
    <div className="flex flex-col gap-2">
      {rows.map((r) => {
        const v = r.get(now);
        const o = was ? r.get(was) : v;
        const changed = Math.abs(v - o) > 1e-6;
        return (
          <TacStat
            key={r.key}
            icon={r.icon}
            label={r.label}
            value={r.fmt(v)}
            pct={(v / r.max) * 100}
            from={(o / r.max) * 100}
            better={changed ? (r.lowerIsBetter ? v < o : v > o) : undefined}
          />
        );
      })}
    </div>
  );
}
