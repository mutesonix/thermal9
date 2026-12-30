import type { MusicKey } from './audio';
import { HIVE_RANK, getCampaign, getCity, rankIndex, saveCampaign, type Archetype, type CampaignState } from './campaign';
import { STORY_SCENES } from './storyScript';

// ============================================================================
// Story data model + trigger engine (S1)
// Pure data + rules, no React. Scripts live in src/game/storyScript.ts (S2).
// ============================================================================

export type StorySpeaker = 'thana' | 'dao' | 'pakorn' | 'pim' | 'sak' | 'nam' | 'news' | 'narrator';

export type StoryDelivery = 'cutscene' | 'radio' | 'mail';

export const SPEAKER_META: Record<StorySpeaker, { code: string; name: string; role: string; accent: string }> = {
  thana: { code: 'THM-01', name: 'ธนา', role: 'อดีตพันเอก · ผู้สั่งการภาคพื้น', accent: '#E8A33D' },
  dao: { code: 'CIV-DAO', name: 'ดาว', role: 'ภรรยาของธนา', accent: '#E5E7EB' },
  pakorn: { code: 'SB-DIR', name: 'ผอ.ปกรณ์', role: 'ผู้อำนวยการ ศบฟ.', accent: '#F59E0B' },
  pim: { code: 'SOURCE', name: 'ดร.พิม (SOURCE)', role: 'ผู้ปล่อยข้อมูลลับ', accent: '#60A5FA' },
  sak: { code: 'SGT-SAK', name: 'จ่าศักดิ์', role: 'ตำรวจจราจร · อดีตลูกน้องธนา', accent: '#93C5FD' },
  nam: { code: 'SRC-17', name: 'ต้นน้ำ-17 (น้ำ)', role: 'แกนกลาง The Hive', accent: '#EF4444' },
  news: { code: 'NEWS-CH', name: 'ศูนย์ข่าวภาคสนาม', role: 'แถลงการณ์สาธารณะ', accent: '#A1A1AA' },
  narrator: { code: 'ISR-LOG', name: 'บันทึกปฏิบัติการ', role: 'ระบบโดรน MQ-9', accent: '#9CA3AF' },
};

/** Expressions that exist as art: public/assets/story/<speaker>-<mood>.webp (scripts/crop-story-portraits.py). */
export const PORTRAIT_MOODS = {
  thana: ['neutral', 'command', 'worried', 'rage', 'grief', 'faint_smile'],
  dao: ['neutral', 'warm', 'afraid', 'hiding', 'sorry', 'resolve'],
  sak: ['neutral', 'laugh', 'shout', 'shocked', 'worried', 'determined'],
  pakorn: ['neutral', 'kind', 'concerned', 'cold', 'annoyed', 'triumph'],
  pim: ['neutral', 'whisper', 'guilt', 'panic', 'urgent', 'relief'],
} as const satisfies Partial<Record<StorySpeaker, readonly string[]>>;

export type StoryMood = (typeof PORTRAIT_MOODS)[keyof typeof PORTRAIT_MOODS][number];

/** Portrait image for a line, or null for speakers without a face (nam, news, narrator). */
export function storyPortraitUrl(speaker: StorySpeaker, mood: StoryMood = 'neutral'): string | null {
  const moods: readonly string[] | undefined = (PORTRAIT_MOODS as Partial<Record<StorySpeaker, readonly string[]>>)[speaker];
  if (!moods) return null;
  return `/assets/story/${speaker}-${moods.includes(mood) ? mood : 'neutral'}.webp`;
}

export interface StoryLine {
  speaker: StorySpeaker;
  /** Expression on the portrait; must be one of PORTRAIT_MOODS[speaker]. Default: neutral. */
  mood?: StoryMood;
  th: string;
}

export interface StoryChoice {
  id: string;
  th: string;
}

export type StoryTrigger =
  | { kind: 'mission0'; beat: string }
  | { kind: 'rank'; index: number }
  | { kind: 'intel'; count: number }
  | { kind: 'firstCapture'; archetype: Archetype }
  | { kind: 'hive'; phase: 'pre' | 'recon' | 'boss' | 'end' }
  /** Between-day conversation, shown in the prep break before campaign day `n` (counted across districts),
   *  once the commander has reached `minRank` and found `minIntel` intel files, so it never spoils a reveal. */
  | { kind: 'day'; n: number; minRank?: number; minIntel?: number }
  /** Sgt. Sak's house in the market district: `ask` when the way there is open, `after` once the team has been in.
   *  `alone` = Sak is dead and Thana sends the team without him. */
  | { kind: 'home'; phase: 'ask' | 'after'; alone?: boolean }
  /** A district's named gun (guns.ts): `ask` when its mission is open, `after` once the gun is home. */
  | { kind: 'gun'; gun: string; phase: 'ask' | 'after'; alone?: boolean }
  /** ศบฟ. hands over the SPEAR; played on the city map, right before the gun is shown. */
  | { kind: 'spear' };

export interface StoryScene {
  id: string;
  trigger: StoryTrigger;
  delivery?: StoryDelivery;
  subject?: string;
  /** image or video path under public/story/ */
  bg?: string;
  music?: MusicKey;
  lines: StoryLine[];
  choices?: StoryChoice[];
}

/** Default presentation channel if a scene omits `delivery`. */
export function defaultDelivery(trigger: StoryTrigger): StoryDelivery {
  switch (trigger.kind) {
    case 'rank':
    case 'intel':
    case 'spear':
      return 'mail';
    case 'firstCapture':
    case 'day':
    case 'home':
    case 'gun':
      return 'radio';
    case 'mission0':
      return trigger.beat === 'hospital_start' || trigger.beat === 'heli_crash' ? 'cutscene' : 'radio';
    case 'hive':
      return trigger.phase === 'pre' || trigger.phase === 'end' ? 'cutscene' : 'radio';
  }
}

/** Resolved delivery mode for UI routing (`cutscene` | `radio` | `mail`). */
export function sceneDelivery(scene: StoryScene): StoryDelivery {
  return scene.delivery ?? defaultDelivery(scene.trigger);
}

/**
 * Every trigger required by docs/STORY_PLAN.md (verified by scripts/check-story.ts).
 */
export const REQUIRED_STORY_TRIGGERS: readonly StoryTrigger[] = [
  { kind: 'mission0', beat: 'hospital_start' },
  { kind: 'mission0', beat: 'riverside_escort' },
  { kind: 'mission0', beat: 'intersection_sak' },
  { kind: 'mission0', beat: 'wave2_cop_kia' },
  { kind: 'mission0', beat: 'wave3_miniboss' },
  { kind: 'mission0', beat: 'heli_crash' },
  { kind: 'rank', index: 1 },
  { kind: 'rank', index: 2 },
  { kind: 'rank', index: 3 },
  { kind: 'rank', index: 4 },
  { kind: 'rank', index: 5 },
  { kind: 'rank', index: 6 },
  { kind: 'intel', count: 1 },
  { kind: 'intel', count: 2 },
  { kind: 'intel', count: 3 },
  { kind: 'intel', count: 4 },
  { kind: 'intel', count: 5 },
  { kind: 'firstCapture', archetype: 'residential' },
  { kind: 'firstCapture', archetype: 'market' },
  { kind: 'firstCapture', archetype: 'industrial' },
  { kind: 'firstCapture', archetype: 'harbor' },
  { kind: 'firstCapture', archetype: 'hospital' },
  { kind: 'firstCapture', archetype: 'downtown' },
  { kind: 'hive', phase: 'pre' },
  { kind: 'hive', phase: 'recon' },
  { kind: 'hive', phase: 'boss' },
  { kind: 'hive', phase: 'end' },
];

/** Exact structural match between two StoryTrigger values. */
export function matchesTrigger(a: StoryTrigger, b: StoryTrigger): boolean {
  if (a.kind !== b.kind) return false;
  switch (a.kind) {
    case 'mission0':
      return b.kind === 'mission0' && a.beat === b.beat;
    case 'rank':
      return b.kind === 'rank' && a.index === b.index;
    case 'intel':
      return b.kind === 'intel' && a.count === b.count;
    case 'firstCapture':
      return b.kind === 'firstCapture' && a.archetype === b.archetype;
    case 'hive':
      return b.kind === 'hive' && a.phase === b.phase;
    case 'day':
      return b.kind === 'day' && a.n === b.n;
    case 'home':
      return b.kind === 'home' && a.phase === b.phase && !a.alone === !b.alone;
    case 'gun':
      return b.kind === 'gun' && a.gun === b.gun && a.phase === b.phase && !a.alone === !b.alone;
    case 'spear':
      return b.kind === 'spear';
  }
}

/** All defined story scenes in script order. */
export function allScenes(): readonly StoryScene[] {
  return STORY_SCENES;
}

/** Lookup a single story scene by unique id. */
export function sceneById(id: string): StoryScene | undefined {
  return STORY_SCENES.find((s) => s.id === id);
}

/** All story scenes bound to the given trigger. */
export function scenesFor(trigger: StoryTrigger): StoryScene[] {
  return STORY_SCENES.filter((s) => matchesTrigger(s.trigger, trigger));
}

function seenList(campaign?: CampaignState | null): string[] {
  const c = campaign ?? getCampaign();
  if (!c) return [];
  if (!Array.isArray(c.storySeen)) c.storySeen = [];
  return c.storySeen;
}

/** Whether a scene id has already been marked seen in the campaign save. */
export function isSeen(id: string, campaign?: CampaignState | null): boolean {
  return seenList(campaign).includes(id);
}

/** Mark a scene id as seen and persist when operating on the active campaign. */
export function markSeen(id: string, campaign?: CampaignState | null): void {
  const active = getCampaign();
  const target = campaign ?? active;
  if (!target) return;
  if (!Array.isArray(target.storySeen)) target.storySeen = [];
  if (!target.storySeen.includes(id)) {
    target.storySeen.push(id);
    const kind = sceneById(id)?.trigger.kind;
    if (kind === 'day' || kind === 'home' || kind === 'gun') target.talkDay = (target.daysStarted ?? 0) + 1;
    if (!campaign || campaign === active) saveCampaign();
  }
}

/** All unseen scenes matching a specific trigger. */
export function unseenScenesFor(trigger: StoryTrigger, campaign?: CampaignState | null): StoryScene[] {
  const target = campaign ?? getCampaign();
  return scenesFor(trigger).filter((s) => !isSeen(s.id, target));
}

function isHubSceneEligible(scene: StoryScene, c: CampaignState): boolean {
  const t = scene.trigger;
  switch (t.kind) {
    case 'rank':
      return t.index <= Math.max(c.rankPaid, rankIndex(c.xp));
    case 'intel':
      return (c.intelFound ?? 0) >= t.count;
    case 'firstCapture': {
      const city = getCity();
      if (!city) return false;
      return city.zones.some((z) => z.archetype === t.archetype && c.zones[z.id]?.everCaptured === true);
    }
    case 'hive':
      // only the podium: it opens the ending (EndingSequence), which plays the epilogue the player earned
      return scene.id === 'hive_end_podium' && c.won === true && !c.endingOutcome;
    case 'spear':
      return c.guns?.spear === true;
    case 'mission0':
    case 'day':
    case 'home':
    case 'gun':
      return false;
  }
}

/** What has to be read before the SPEAR is shown: the Hive approval, then the letter that comes with the gun. */
export function spearScenes(): StoryScene[] {
  return pendingScenes().filter((s) => s.trigger.kind === 'spear' || (s.trigger.kind === 'rank' && s.trigger.index === HIVE_RANK));
}

/**
 * Unseen story scenes unlocked by current campaign progression (rank, intel, firstCapture, hive.end).
 * Mission 0 beats and active-op Hive scenes (pre/recon/boss) are queried directly via scenesFor/unseenScenesFor.
 */
export function pendingScenes(campaign?: CampaignState | null): StoryScene[] {
  const c = campaign ?? getCampaign();
  if (!c) return [];
  const seen = new Set(seenList(c));
  return STORY_SCENES.filter((s) => !seen.has(s.id) && isHubSceneEligible(s, c));
}

/**
 * The story scene to play in a campaign prep break (before the player deploys the next day), or null.
 * Hive: the pre-assault scene on its first break, the recon report once the recon mission is done.
 * Elsewhere: Sgt. Sak's house and the district's named gun first (the way there is open, or the team is back from it).
 * Then a between-day conversation, the earliest unlocked one not seen yet, unless something was already said this break.
 */
export function prepScene(
  op: { archetype: Archetype; missionsDone: readonly string[]; optionalOpen?: readonly string[]; gun?: string | null },
  campaign?: CampaignState | null,
  sakAlive = true
): StoryScene | null {
  const c = campaign ?? getCampaign();
  if (!c) return null;
  const seen = new Set(seenList(c));
  if (op.archetype === 'hive') {
    const pre = sceneById('hive_pre');
    if (pre && !seen.has(pre.id)) return pre;
    const recon = sceneById('hive_recon');
    if (recon && !seen.has(recon.id) && op.missionsDone.includes('recon')) return recon;
    return null;
  }
  // one telling of each: whoever was alive when it was first told decides which
  const once = (t: Extract<StoryTrigger, { kind: 'home' | 'gun' }>): StoryScene | null => {
    const both = [...scenesFor({ ...t, alone: false }), ...scenesFor({ ...t, alone: true })];
    return both.some((s) => seen.has(s.id)) ? null : scenesFor({ ...t, alone: !sakAlive })[0] ?? null;
  };
  const home = c.homeVisited ? once({ kind: 'home', phase: 'after' }) : op.optionalOpen?.includes('home') ? once({ kind: 'home', phase: 'ask' }) : null;
  if (home) return home;
  for (const gun of c.gunMissionsDone ?? []) {
    const back = once({ kind: 'gun', gun, phase: 'after' });
    if (back) return back;
  }
  if (op.gun && op.optionalOpen?.includes('cache') && !c.gunMissionsDone?.includes(op.gun)) {
    const ask = once({ kind: 'gun', gun: op.gun, phase: 'ask' });
    if (ask) return ask;
  }
  const day = (c.daysStarted ?? 0) + 1;
  if (c.talkDay === day) return null;
  const rank = Math.max(c.rankPaid, rankIndex(c.xp));
  const intel = c.intelFound ?? 0;
  let best: StoryScene | null = null;
  for (const s of STORY_SCENES) {
    const t = s.trigger;
    if (t.kind !== 'day' || seen.has(s.id)) continue;
    if (t.n > day || rank < (t.minRank ?? 0) || intel < (t.minIntel ?? 0)) continue;
    if (!best || (best.trigger.kind === 'day' && t.n < best.trigger.n)) best = s;
  }
  return best;
}
