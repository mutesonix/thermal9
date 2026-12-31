import { SUPPORTS, WEAPON_BY_ID } from '../config/balance';
import { getCampaign } from '../game/campaign';
import { IS_TOUCH } from '../game/device';
import type { GameEngine } from '../game/engine';
import type { UISnapshot } from '../game/types';

/**
 * The lessons of the button guide, in order. A step is one thing to learn; its `ways` are the buttons that lead
 * there, deepest first, so the guide always points at the next button from wherever the player is.
 * Buttons are found by their data-guide name.
 */
export type GuideScreen = 'fob' | 'map' | 'field';

export interface GuideCtx {
  snap: UISnapshot;
  engine: GameEngine;
  compact: boolean;
  replay: boolean;
  /** seconds since this day's fight began (0 outside a fight) */
  fight: number;
  /** the squad as it was when the step began */
  at: { guns: number; longGuns: number };
  /** infected the drone camera shows right now, clear of the HUD strips */
  inView: () => number;
  /** is a control of this name on screen (even if scrolled away)? */
  has: (selector: string) => boolean;
}

export interface GuideWay {
  /** CSS selector; none = words only, over a free screen */
  sel?: string;
  when?: (c: GuideCtx) => boolean;
  text: string;
  hint?: string;
  /** something to read: the player goes on with a button on the card */
  read?: boolean;
  /** other buttons stay usable, the screen is only dimmed a little */
  soft?: boolean;
  /** pressing this only leads on to the next button, it doesn't finish the step */
  more?: boolean;
}

export interface GuideStep {
  id: string;
  part: string;
  screen: GuideScreen;
  when?: (c: GuideCtx) => boolean;
  ways: GuideWay[];
  /** finished when true; without it, pressing the control finishes the step */
  done?: (c: GuideCtx) => boolean;
  /** hold the fight still while this step is up */
  pause?: boolean;
}

const g = (name: string) => `[data-guide="${name}"]`;
const armory = (inner: string) => `${g('armory')} ${inner}`;
const isLong = (id: string) => WEAPON_BY_ID[id]?.category !== 'HANDGUN';
export function countGuns(s: UISnapshot) {
  const ids = [...s.operators.flatMap((o) => (o.weapon ? [o.weapon.baseId] : [])), ...s.inventoryWeapons.map((w) => w.baseId)];
  return { guns: ids.length, longGuns: ids.filter(isLong).length };
}

const prep = (c: GuideCtx) => c.snap.phase === 'PREP' && !c.snap.sideOp;
const combat = (c: GuideCtx) => c.snap.phase === 'COMBAT' && !c.snap.sideOp;
/** at least one day has been fought, or the lessons are being repeated */
const later = (c: GuideCtx) => prep(c) && (c.replay || (c.snap.campaign?.waveIndex ?? 1) > 1);
const m0Done = () => !!getCampaign()?.mission0Done;

const CLOSE_ARMORY: GuideWay = { sel: armory(g('back')), text: 'กลับไปที่สนามรบ' };

export const GUIDE_STEPS: GuideStep[] = [
  // ---------------------------------------------------------------- FOB tacpad
  {
    id: 'm0',
    part: 'ฐาน',
    screen: 'fob',
    when: () => !m0Done(),
    ways: [{ sel: g('task-m0'), text: 'กดเริ่มภารกิจแรก', hint: 'พาดาวออกจากโรงพยาบาล', soft: true }],
  },
  {
    id: 'tasking',
    part: 'ฐาน',
    screen: 'fob',
    when: m0Done,
    ways: [
      { sel: g('tasking'), text: 'ภารกิจที่ต้องทำต่ออยู่ตรงนี้', hint: 'เรื่องสำคัญที่สุดอยู่บนสุดเสมอ', read: true },
      { sel: g('app-map'), text: 'กลับมาที่แผนที่', more: true },
    ],
  },
  {
    id: 'base',
    part: 'ฐาน',
    screen: 'fob',
    when: m0Done,
    ways: [{ sel: g('app-base'), text: 'กดเพื่อดูผังฐาน' }],
    done: (c) => c.has(`${g('app-base')}[aria-current]`),
  },
  {
    id: 'dig',
    part: 'ฐาน',
    screen: 'fob',
    when: (c) => m0Done() && c.has(g('dig')),
    ways: [{ sel: g('dig'), text: 'แตะช่องใต้ดินเพื่อขุด แล้วสร้างห้อง', hint: 'ออกรบครั้งแรกก่อน แล้วจะมี Salvage มาใช้สร้าง', read: true }],
  },
  {
    id: 'command',
    part: 'ฐาน',
    screen: 'fob',
    when: m0Done,
    ways: [{ sel: g('app-cmd'), text: 'เหรียญจากบอสใช้อัปเกรดถาวรตรงนี้', read: true }],
  },
  {
    id: 'map',
    part: 'ฐาน',
    screen: 'fob',
    when: m0Done,
    ways: [{ sel: g('app-map'), text: 'กลับมาที่แผนที่' }],
    done: (c) => c.has(`${g('app-map')}[aria-current]`),
  },
  {
    id: 'open-map',
    part: 'ฐาน',
    screen: 'fob',
    when: m0Done,
    ways: [{ sel: `${g('open-map')}:not(:disabled)`, text: 'เปิดแผนที่เมืองเพื่อเลือกเขต' }],
  },
  // ---------------------------------------------------------------- city map
  {
    id: 'district',
    part: 'เลือกเขต',
    screen: 'map',
    when: m0Done,
    ways: [{ sel: g('map-card'), text: 'ข้อมูลของเขตที่เลือก', hint: 'จำนวนวันที่ต้องสู้ บอส และภารกิจในเขต แตะเขตอื่นบนแผนที่เพื่อเปลี่ยน', read: true }],
  },
  {
    id: 'launch',
    part: 'เลือกเขต',
    screen: 'map',
    when: m0Done,
    ways: [
      { sel: g('map-resume'), text: 'กดเพื่อกลับไปเล่นเขตที่ค้างอยู่', soft: true },
      { sel: g('map-launch'), text: 'กดบุกยึดเพื่อส่งทีมลงเขตนี้', soft: true },
      { text: 'แตะเขตที่อยู่ติดกับเขตของเรา', hint: 'เขตที่บุกได้จะมีปุ่มบุกยึดขึ้นมา', soft: true },
    ],
  },
  // ---------------------------------------------------------------- battlefield, before the day starts
  {
    id: 'camera',
    part: 'เตรียมรบ',
    screen: 'field',
    when: prep,
    ways: [{ text: 'นี่คือภาพจากโดรนของคุณ ลองเลื่อนดู', hint: IS_TOUCH ? 'ลากนิ้วเดียวเพื่อเลื่อน สองนิ้วเพื่อซูม' : 'คลิกขวาลากเพื่อเลื่อน ล้อเมาส์เพื่อซูม', read: true, soft: true }],
  },
  {
    id: 'fob-hp',
    part: 'เตรียมรบ',
    screen: 'field',
    when: prep,
    ways: [{ sel: g('hud-fob'), text: 'เลือดของฐาน หมดเมื่อไหร่คือแพ้', read: true }],
  },
  {
    id: 'salvage',
    part: 'เตรียมรบ',
    screen: 'field',
    when: prep,
    ways: [{ sel: g('hud-salvage'), text: 'Salvage คือเงินของคุณ', hint: 'ได้จากการกำจัดผู้ติดเชื้อ ใช้ซื้อปืนและเรียกปืนครก', read: true }],
  },
  {
    id: 'soldier',
    part: 'เตรียมรบ',
    screen: 'field',
    when: prep,
    ways: [
      { sel: '[data-op-card]', text: 'แตะการ์ดเพื่อเลือกทหาร', hint: 'บนการ์ดมีเลือด ปืน และกระสุนของแต่ละคน' },
      { sel: g('edge-squad'), when: (c) => c.compact, text: 'กดเพื่อเปิดรายชื่อทีม', more: true },
    ],
  },
  {
    id: 'priority',
    part: 'เตรียมรบ',
    screen: 'field',
    when: prep,
    ways: [
      { sel: g('prio'), text: 'เลือกว่าให้ทหารคนนี้ยิงเป้าแบบไหนก่อน' },
      { sel: g('edge-unit'), when: (c) => c.compact, text: 'กดเพื่อเปิดข้อมูลทหารที่เลือก', more: true },
      { sel: g('open-unit'), text: 'กดเพื่อเปิดข้อมูลทหารที่เลือก', more: true },
      // nobody is picked (any more)
      { sel: '[data-op-card]', text: 'แตะการ์ดเพื่อเลือกทหาร', more: true },
      { sel: g('edge-squad'), when: (c) => c.compact, text: 'กดเพื่อเปิดรายชื่อทีม', more: true },
    ],
  },
  {
    id: 'buy',
    part: 'เตรียมรบ',
    screen: 'field',
    when: prep,
    ways: [
      { sel: armory(`${g('gun-buy')} button`), when: (c) => c.has(armory(`${g('buy-for')} [data-soldier][aria-pressed="true"]`)), text: 'กดซื้อปืนกระบอกนี้ ทหารจะถือให้ทันที', hint: 'หรือแตะปืนกระบอกอื่นเพื่อเทียบก่อน', soft: true },
      { sel: armory(g('buy-for')), when: (c) => c.has(armory(g('gun-buy'))), text: 'เลือกทหารที่จะถือปืนใหม่' },
      { sel: armory(g('buy-for')), text: 'เลือกทหารตรงนี้ แล้วซื้อปืนด้านล่าง', hint: 'ตอนนี้ Salvage ยังไม่พอ กลับมาซื้อหลังจบวัน', read: true },
      { sel: armory(g('rail-guns')), text: 'กดซื้อปืน' },
      { sel: g('deck-armory'), text: 'ทีมมีแค่ปืนพก เปิดคลังแสงไปซื้อปืนที่ดีกว่า' },
    ],
    done: (c) => {
      const n = countGuns(c.snap);
      return c.at.longGuns === 0 ? n.longGuns > 0 : n.guns > c.at.guns;
    },
  },
  {
    id: 'leave-armory',
    part: 'เตรียมรบ',
    screen: 'field',
    when: prep,
    ways: [{ ...CLOSE_ARMORY, hint: 'ถ้า Salvage เหลือ ซื้อให้คนอื่นต่อได้', soft: true }],
    done: (c) => !c.has(g('armory')),
  },
  // ---------------------------------------------------------------- the break after a day (from day 2)
  {
    id: 'debrief',
    part: 'ช่วงพัก',
    screen: 'field',
    when: (c) => !!c.snap.pendingDebrief,
    ways: [{ sel: g('debrief-go'), text: 'ดูผลของวันนี้ แล้วกดไปต่อ', soft: true }],
  },
  {
    id: 'repair',
    part: 'ช่วงพัก',
    screen: 'field',
    when: (c) => later(c) && c.has(`${g('deck-repair')}:not(:disabled)`),
    ways: [{ sel: `${g('deck-repair')}:not(:disabled)`, text: 'ฐานเสียหาย กดเพื่อซ่อม', hint: 'ซ่อมได้จำกัดครั้งต่อวัน' }],
  },
  {
    id: 'supply',
    part: 'ช่วงพัก',
    screen: 'field',
    when: later,
    ways: [
      { sel: armory(g('supply')), text: 'ซื้อแม็ก ระเบิด และชุดปฐมพยาบาลตรงนี้', hint: 'ส่วนบนของหน้านี้ใช้อัปเกรดกำแพงและที่พัก', read: true },
      { sel: armory(g('rail-fob')), text: 'กดฐานและเสบียง', more: true },
      { sel: g('deck-armory'), text: 'เปิดคลังแสงเพื่อเติมเสบียง', more: true },
    ],
  },
  {
    id: 'leave-supply',
    part: 'ช่วงพัก',
    screen: 'field',
    when: later,
    ways: [{ ...CLOSE_ARMORY, soft: true }],
    done: (c) => !c.has(g('armory')),
  },
  {
    id: 'district-ops',
    part: 'ช่วงพัก',
    screen: 'field',
    when: (c) => prep(c) && !!c.snap.campaign?.missionDue,
    ways: [
      { sel: g('ops-go'), text: 'เลือกทีม แล้วกดออกปฏิบัติการ', hint: 'ทหารที่ตายในภารกิจจะตายถาวร', soft: true },
      { sel: g('deck-ops'), text: 'วันนี้ต้องทำภารกิจของเขตก่อน กดตรงนี้' },
    ],
    done: (c) => !!c.snap.sideOp,
  },
  {
    id: 'boss',
    part: 'ช่วงพัก',
    screen: 'field',
    when: (c) => prep(c) && !!c.snap.campaign && c.snap.campaign.kind === 'capture' && c.snap.wave === c.snap.campaign.finalWave,
    ways: [{ sel: g('deck-start'), text: 'วันสุดท้ายมีบอสรัง ฆ่ามันแล้วเขตนี้เป็นของเรา', hint: 'ซื้อของและซ่อมฐานให้พร้อมก่อนกดเริ่ม', read: true }],
  },
  {
    id: 'start-day',
    part: 'เตรียมรบ',
    screen: 'field',
    when: (c) => prep(c) && !c.snap.campaign?.missionDue,
    ways: [
      { sel: g('deck-start'), text: 'พร้อมแล้วกดเริ่มวัน', hint: 'ผู้ติดเชื้อจะเริ่มบุกทันที', soft: true },
      { ...CLOSE_ARMORY, soft: true },
    ],
    done: combat,
  },
  // ---------------------------------------------------------------- in the fight
  {
    id: 'mark',
    part: 'ในสนามรบ',
    screen: 'field',
    when: (c) => combat(c) && c.fight > 5,
    ways: [{ text: IS_TOUCH ? 'แตะพื้นค้างเพื่อชี้เป้าให้ทีม' : 'คลิกซ้ายค้างที่พื้นเพื่อชี้เป้าให้ทีม', hint: 'ทีมจะยิงจุดนั้นแม่นขึ้น', soft: true, read: true }],
    done: (c) => c.engine.laserActive,
  },
  {
    id: 'rapid',
    part: 'ในสนามรบ',
    screen: 'field',
    when: (c) => combat(c) && c.fight > 9 && c.inView() >= 3 && c.snap.cooldowns.flare <= 0,
    pause: true,
    ways: [{ sel: g('tile-rapid'), text: 'กดให้ทั้งทีมยิงเร็วขึ้นชั่วครู่', hint: 'ใช้ฟรี แต่ต้องรอก่อนใช้ใหม่ เกมหยุดรอคุณอยู่' }],
    done: (c) => c.snap.cooldowns.flare > 0,
  },
  {
    id: 'mortar',
    part: 'ในสนามรบ',
    screen: 'field',
    when: (c) => combat(c) && c.snap.cooldowns.mortar <= 0 && (c.snap.armedSupport === 'mortar' || (c.fight > 14 && c.inView() >= 5 && c.snap.scrap >= SUPPORTS.MORTAR.cost)),
    pause: true,
    ways: [
      { when: (c) => c.snap.armedSupport === 'mortar', text: IS_TOUCH ? 'แตะพื้นกลางฝูงเพื่อยิง' : 'คลิกพื้นกลางฝูงเพื่อยิง', soft: true },
      { sel: g('tile-mortar'), text: 'กดเรียกปืนครกถล่มฝูง', hint: `ครั้งละ ${SUPPORTS.MORTAR.cost} Salvage เกมหยุดรอคุณอยู่` },
    ],
    done: (c) => c.snap.cooldowns.mortar > 0,
  },
];
