import type { OpticMode, WeaponCategory } from '../config/balance';

// ============================================================================
// META PROGRESSION (persists across runs, localStorage 'thermal9.meta.v1')
//  • COMMAND MEDALS (★): a scarce currency of its own (not salvage, not intel), earned only for milestones
//    when a run ends (every 5 waves held, each boss, every 150 kills), spent in COMMAND UPGRADES
//  • Command Upgrades: 5 branches (firepower / logistics / fortification / squad / support skills)
//  • Vault: tiered weapons recovered on waves 5 & 10 — permanently owned, issued every new run
// ============================================================================

export type WeaponTier = 1 | 2 | 3;

export const WEAPON_TIERS: Record<WeaponTier, { code: string; name: string; th: string; dmgPct: number; accPp: number; pen: number }> = {
  1: { code: 'T-I', name: 'FIELD', th: 'ภาคสนาม', dmgPct: 10, accPp: 2, pen: 5 },
  2: { code: 'T-II', name: 'SPECIAL', th: 'หน่วยพิเศษ', dmgPct: 20, accPp: 4, pen: 10 },
  3: { code: 'T-III', name: 'BLACK', th: 'ปฏิบัติการลับ', dmgPct: 32, accPp: 7, pen: 16 },
};

/** Drop odds by wave cleared (only waves 5 and 10 drop tiered weapons) */
export const TIER_DROP_ODDS: Record<number, [number, number, number]> = {
  5: [0.62, 0.32, 0.06],
  10: [0.3, 0.5, 0.2],
};

export type Branch = 'FIREPOWER' | 'LOGISTICS' | 'FORTIFICATION' | 'SQUAD' | 'SUPPORT' | 'SENSORS';

export interface UpgradeNode {
  id: string;
  branch: Branch;
  name: string;
  th: string;
  maxLevel: number;
  baseCost: number;
  requires?: { id: string; level: number };
  /** human-readable effect at a given level */
  effect: (lvl: number) => string;
}

export const UPGRADES: UpgradeNode[] = [
  // FIREPOWER — per-family damage + general marksmanship
  { id: 'fp_ar', branch: 'FIREPOWER', name: 'RIFLE DRILLS', th: 'ฝึกปืนไรเฟิล', maxLevel: 5, baseCost: 30, effect: (l) => `AR DMG +${l * 5}%` },
  { id: 'fp_smg', branch: 'FIREPOWER', name: 'CQB DRILLS', th: 'ฝึกระยะประชิด', maxLevel: 5, baseCost: 30, effect: (l) => `SMG / HANDGUN DMG +${l * 5}%` },
  { id: 'fp_lmg', branch: 'FIREPOWER', name: 'SUPPRESSIVE FIRE', th: 'ยิงกดดัน', maxLevel: 5, baseCost: 30, effect: (l) => `LMG DMG +${l * 5}%` },
  { id: 'fp_dmr', branch: 'FIREPOWER', name: 'PRECISION FIRE', th: 'ยิงแม่นยำ', maxLevel: 5, baseCost: 30, effect: (l) => `SNIPER / DMR DMG +${l * 5}%` },
  { id: 'fp_sg', branch: 'FIREPOWER', name: 'BREACHING LOADS', th: 'ลูกซองเจาะ', maxLevel: 5, baseCost: 30, effect: (l) => `SHOTGUN DMG +${l * 6}%` },
  { id: 'fp_marks', branch: 'FIREPOWER', name: 'MARKSMANSHIP', th: 'ความแม่นยำทั้งหมวด', maxLevel: 3, baseCost: 70, requires: { id: 'fp_ar', level: 2 }, effect: (l) => `ALL WEAPONS HIT +${l * 2}` },
  // LOGISTICS
  { id: 'lg_salvage', branch: 'LOGISTICS', name: 'SUPPLY CACHE', th: 'เสบียงเริ่มต้น', maxLevel: 5, baseCost: 25, effect: (l) => `START SALVAGE +${l * 50}` },
  { id: 'lg_parts', branch: 'LOGISTICS', name: 'SPARE PARTS', th: 'อะไหล่เริ่มต้น', maxLevel: 4, baseCost: 35, effect: (l) => `START PARTS +${l}` },
  { id: 'lg_bounty', branch: 'LOGISTICS', name: 'SCAVENGERS', th: 'เก็บกู้ของ', maxLevel: 3, baseCost: 60, requires: { id: 'lg_salvage', level: 2 }, effect: (l) => `WAVE CLEAR SALVAGE +${l * 10}%` },
  { id: 'lg_nades', branch: 'LOGISTICS', name: 'ORDNANCE KIT', th: 'ชุดระเบิดติดตัว', maxLevel: 3, baseCost: 45, effect: (l) => `START +${l} FRAG / FLASH / STUN` },
  // FORTIFICATION
  { id: 'ft_wall', branch: 'FORTIFICATION', name: 'HARDENED PERIMETER', th: 'ฐานแข็งแรง', maxLevel: 5, baseCost: 35, effect: (l) => `FOB MAX HP +${l * 8}%` },
  { id: 'ft_repair', branch: 'FORTIFICATION', name: 'COMBAT ENGINEERS', th: 'ช่างสนาม', maxLevel: 3, baseCost: 50, requires: { id: 'ft_wall', level: 1 }, effect: (l) => `REPAIR COST -${l * 12}%` },
  // SQUAD
  { id: 'sq_cadre', branch: 'SQUAD', name: 'VETERAN CADRE', th: 'ครูฝึกผ่านศึก', maxLevel: 3, baseCost: 45, effect: (l) => `SQUAD XP +${l * 15}%` },
  { id: 'sq_fourth', branch: 'SQUAD', name: 'FOURTH OPERATOR', th: 'กำลังพลเพิ่ม', maxLevel: 1, baseCost: 150, requires: { id: 'sq_cadre', level: 1 }, effect: () => `START WITH 4 OPERATORS` },
  // SUPPORT SKILLS (upgradeable skills)
  { id: 'sk_mortar', branch: 'SUPPORT', name: 'MORTAR SECTION', th: 'หมวดปืนครก', maxLevel: 3, baseCost: 50, effect: (l) => `MORTAR +${l} RD, CD -${l * 8}%` },
  { id: 'sk_a10', branch: 'SUPPORT', name: 'HAWG FLIGHT', th: 'ฝูงบิน A-10', maxLevel: 3, baseCost: 70, effect: (l) => `A-10 DMG +${l * 15}%${l >= 3 ? ', 2 SORTIES / WAVE' : ''}` },
  { id: 'sk_fire', branch: 'SUPPORT', name: 'FIRE CONTROL', th: 'ควบคุมการยิง', maxLevel: 3, baseCost: 40, effect: (l) => `FIRE DISCIPLINE +${l * 2}s, CD -${l * 10}s` },
  { id: 'sk_uav', branch: 'SUPPORT', name: 'UAV MARKING', th: 'โดรนชี้เป้า', maxLevel: 3, baseCost: 45, effect: (l) => `UAV MARK ${6 + l * 2}s, VULN +${8 + l * 4}%` },
  // SENSORS (round 21, Tawan): the drone starts with a plain CCTV camera; every other optic is bought here
  { id: 'se_nvg', branch: 'SENSORS', name: 'NIGHT VISION', th: 'กล้องมองกลางคืน (NVG)', maxLevel: 1, baseCost: 60, effect: () => 'UNLOCKS NVG [3]' },
  { id: 'se_flir', branch: 'SENSORS', name: 'THERMAL IMAGER', th: 'กล้องความร้อน (WHOT)', maxLevel: 1, baseCost: 100, effect: () => 'UNLOCKS WHITE-HOT FLIR [1]' },
  { id: 'se_bhot', branch: 'SENSORS', name: 'BLACK-HOT MODE', th: 'โหมดความร้อนกลับสี', maxLevel: 1, baseCost: 40, requires: { id: 'se_flir', level: 1 }, effect: () => 'UNLOCKS BLACK-HOT FLIR [2]' },
  { id: 'sk_nade', branch: 'SUPPORT', name: 'GRENADIER', th: 'นักขว้างระเบิด', maxLevel: 3, baseCost: 40, effect: (l) => `GRENADE RADIUS +${l * 12}%, FRAG DMG +${l * 15}%` },
];

export const UPGRADE_BY_ID: Record<string, UpgradeNode> = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

/** Price in COMMAND MEDALS (round 20: Tawan found INTEL far too easy, ~900 per run) */
export function upgradeCost(node: UpgradeNode, currentLevel: number) {
  return Math.max(1, Math.round((node.baseCost / 20) * Math.pow(1.5, currentLevel)));
}

export interface VaultWeapon {
  uid: string;
  baseId: string;
  tier: WeaponTier;
  foundWave: number;
  foundAt: number;
}

export interface MetaState {
  v: 2;
  medals: number;
  lifetimeMedals: number;
  levels: Record<string, number>;
  vault: VaultWeapon[];
  runs: number;
  bestWave: number;
}

const KEY = 'thermal9.meta.v1';
let cache: MetaState | null = null;

function fresh(): MetaState {
  return { v: 2, medals: 0, lifetimeMedals: 0, levels: {}, vault: [], runs: 0, bestWave: 0 };
}

export function getMeta(): MetaState {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<MetaState> & { v?: number; intel?: number }) : null;
    cache = parsed ? { ...fresh(), ...parsed } : fresh();
    if (parsed && (parsed.v ?? 1) < 2) {
      // v1 saves held INTEL; bought levels stay, leftover intel converts at 60 : 1
      cache.v = 2;
      cache.medals = Math.floor((parsed.intel ?? 0) / 60);
      cache.lifetimeMedals = cache.medals;
      delete (cache as { intel?: number }).intel;
      delete (cache as { lifetimeIntel?: number }).lifetimeIntel;
    }
  } catch {
    cache = fresh();
  }
  return cache!;
}

export function saveMeta() {
  try {
    localStorage.setItem(KEY, JSON.stringify(getMeta()));
  } catch {
    /* storage unavailable */
  }
}

export function lvl(id: string) {
  return getMeta().levels[id] ?? 0;
}

export function canBuyUpgrade(id: string): { ok: boolean; reason?: string; cost: number } {
  const node = UPGRADE_BY_ID[id];
  const cur = lvl(id);
  const cost = node ? upgradeCost(node, cur) : 0;
  if (!node) return { ok: false, reason: 'unknown', cost };
  if (cur >= node.maxLevel) return { ok: false, reason: 'MAX', cost };
  if (node.requires && lvl(node.requires.id) < node.requires.level) {
    return { ok: false, reason: `REQUIRES ${UPGRADE_BY_ID[node.requires.id].name} ${node.requires.level}`, cost };
  }
  if (getMeta().medals < cost) return { ok: false, reason: 'NOT ENOUGH MEDALS', cost };
  return { ok: true, cost };
}

export function buyUpgrade(id: string) {
  const c = canBuyUpgrade(id);
  if (!c.ok) return false;
  const m = getMeta();
  m.medals -= c.cost;
  m.levels[id] = lvl(id) + 1;
  saveMeta();
  return true;
}

/** Full refund of all upgrades (lets players re-spec) */
export function refundAll() {
  const m = getMeta();
  let back = 0;
  for (const [id, l] of Object.entries(m.levels)) {
    const node = UPGRADE_BY_ID[id];
    if (!node) continue;
    for (let i = 0; i < l; i++) back += upgradeCost(node, i);
  }
  m.levels = {};
  m.medals += back;
  saveMeta();
  return back;
}

/** COMMAND MEDALS for a finished run: 1 per 5 waves held, 1 per boss killed, 1 per 150 kills */
export function medalsForRun(wave: number, kills: number, bosses: number) {
  return Math.floor(Math.max(0, wave - 1) / 5) + bosses + Math.floor(kills / 150);
}

export function awardRun(wave: number, kills: number, bosses: number) {
  const m = getMeta();
  const gained = medalsForRun(wave, kills, bosses);
  m.medals += gained;
  m.lifetimeMedals += gained;
  m.runs += 1;
  m.bestWave = Math.max(m.bestWave, wave);
  saveMeta();
  return gained;
}

export function addToVault(baseId: string, tier: WeaponTier, wave: number) {
  const m = getMeta();
  const w: VaultWeapon = { uid: `V${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`, baseId, tier, foundWave: wave, foundAt: Date.now() };
  m.vault.push(w);
  saveMeta();
  return w;
}

export function removeFromVault(uid: string) {
  const m = getMeta();
  m.vault = m.vault.filter((w) => w.uid !== uid);
  saveMeta();
}

// ---------------------------------------------------------------- derived bonuses used by the sim
export function metaDmgPct(category: WeaponCategory) {
  switch (category) {
    case 'AR':
      return lvl('fp_ar') * 5;
    case 'SMG':
    case 'HANDGUN':
      return lvl('fp_smg') * 5;
    case 'LMG':
      return lvl('fp_lmg') * 5;
    case 'SNIPER':
      return lvl('fp_dmr') * 5;
    case 'SHOTGUN':
      return lvl('fp_sg') * 6;
  }
  return 0;
}
export const metaHitPp = () => lvl('fp_marks') * 2;
export const metaStartSalvage = () => lvl('lg_salvage') * 50;
export const metaStartParts = () => lvl('lg_parts');
export const metaWaveBountyPct = () => lvl('lg_bounty') * 10;
export const metaStartGrenades = () => lvl('lg_nades');
export const metaFobHpPct = () => lvl('ft_wall') * 8;
export const metaRepairDiscountPct = () => lvl('ft_repair') * 12;
export const metaXpPct = () => lvl('sq_cadre') * 15;
export const metaExtraOperator = () => lvl('sq_fourth') >= 1;

// ---------------------------------------------------------------- optics owned (round 21)
const OPTIC_UNLOCK: Partial<Record<OpticMode, string>> = { whot: 'se_flir', bhot: 'se_bhot', nvg: 'se_nvg' };
/** CCTV is always fitted; WHOT / BHOT / NVG have to be bought in COMMAND UPGRADES › SENSORS */
export function opticUnlocked(mode: OpticMode) {
  const id = OPTIC_UNLOCK[mode];
  return !id || lvl(id) > 0;
}
export function defaultOptic(): OpticMode {
  return opticUnlocked('whot') ? 'whot' : opticUnlocked('nvg') ? 'nvg' : 'cctv';
}