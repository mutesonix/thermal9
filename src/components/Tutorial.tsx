import { useEffect, useState, type ReactNode } from 'react';
import { ATTACHMENT_TIERS, TIER_ORDER } from '../config/balance';
import { IS_TOUCH } from '../game/device';

/**
 * How to play — the armory poster frame again: numbered chapters on the left, one short sheet per
 * chapter on the right. Each sheet is "what it is" in one line + 3-5 concrete points + the keys.
 */
type Chapter = { code: string; title: string; th: string; lead: string; points: ReactNode[]; keys?: [string, string][] };

const K = ({ children }: { children: ReactNode }) => (
  <span className="inline-block px-1.5 py-[1px] mx-[1px] border text-[10.5px] tracking-[0.08em] align-middle" style={{ borderColor: 'var(--border-strong)' }}>
    {children}
  </span>
);

const CHAPTERS: Chapter[] = [
  {
    code: 'GO',
    title: 'The mission',
    th: 'เป้าหมายของเกม',
    lead: 'คุณคือผู้ควบคุมโดรน คอยสั่งการทีมทหารที่ป้องกันฐาน FOB ปลายถนนยาว 130 เมตร',
    points: [
      'ผู้ติดเชื้อเดินมาจากปลายถนนทุกวัน ถ้าเลือดฐาน (FOB PERIMETER) เหลือ 0 = เกมจบ',
      'ทหารยิงเองอัตโนมัติ หน้าที่คุณคือเลือกปืน แต่งปืน เรียกการสนับสนุน และตัดสินใจจังหวะสำคัญ',
      'จบแต่ละวันจะได้ช่วงพัก (PREP): ซื้อของ ซ่อมฐาน ออกภารกิจเสริม แล้วกด START DAY เมื่อพร้อม',
      'ทุก 5 วันมีบอส: วันที่ 5, 15… เป็น Juggernaut และ วันที่ 10, 20… เป็น Tyrant',
    ],
    keys: [
      ['ESC', 'เมนู / หยุดเกม'],
      ['SPACE', 'ความเร็ว 1x / 2x'],
    ],
  },
  {
    code: 'CAM',
    title: 'Drone camera',
    th: 'กล้องและเซ็นเซอร์',
    lead: 'ภาพทั้งหมดมาจากกล้องโดรน เลือกโหมดเซ็นเซอร์ให้เหมาะกับสภาพคืนนั้น',
    points: [
      <>
        <K>1</K> WHOT ร้อน = ขาว · <K>2</K> BHOT ร้อน = ดำ · <K>3</K> NVG กล้องมองกลางคืน (ใช้ตอนแบตกล้องความร้อนหมด)
      </>,
      <>
        <K>Z</K> สลับเลนส์มุมกว้าง (WFOV) / ซูมแคบ (NFOV)
      </>,
      IS_TOUCH ? 'มือถือ/iPad: ลากนิ้วเดียวเพื่อเลื่อนกล้อง ใช้สองนิ้วเพื่อซูมและหมุน แตะพื้นค้างเพื่อชี้เป้า' : 'เมาส์: คลิกขวาลากเพื่อเลื่อน · Shift+คลิกขวา หรือคลิกกลางเพื่อหมุน · ล้อเมาส์เพื่อซูม · WASD เลื่อนกล้อง',
      'ภาพมีเสียงเหมือนฟังผ่านไมค์โดรน ปืนใหญ่จะมีเสียงสะท้อนก้องในที่โล่ง',
    ],
    keys: [
      ['1 2 3', 'เซ็นเซอร์'],
      ['Z', 'ซูม'],
    ],
  },
  {
    code: 'SQD',
    title: 'Your squad',
    th: 'ทีมและการชี้เป้า',
    lead: 'ทหารเลือกเป้าเอง แต่คุณบอกได้ว่าควรสนใจอะไรก่อน',
    points: [
      'คลิกการ์ดทหารด้านซ้ายเพื่อเลือก แล้วตั้ง “เลือกยิงเป้า”: ใกล้สุด / อึดสุด (ตัวถึก) / เร็วสุด (ตัววิ่ง)',
      <>
        {IS_TOUCH ? 'แตะพื้นค้าง' : 'คลิกซ้ายค้างบนพื้น'} = ยิง IR Designator ชี้เป้า ทหารยิงแม่นขึ้น (+5 HIT, ติด PEQ-15 ได้ +12)
      </>,
      'HIT% บนการ์ด = โอกาสยิงโดน ขึ้นกับระยะ ปืน ของแต่ง ยศ และสภาพอากาศ',
      'เริ่มเกมด้วยปืนพก 3 กระบอก ปืนไรเฟิลต้องซื้อในคลังแสง ยิ่งเริ่มเร็วยิ่งดี',
    ],
  },
  {
    code: 'ARM',
    title: 'Armory',
    th: 'คลังแสง · ซื้อและอัปปืน',
    lead: 'กด TAB เพื่อเปิดคลังแสง ใช้ Salvage (ได้จากการฆ่า) ซื้อปืนและทหาร',
    points: [
      'REQUISITION: ซื้อปืนใหม่ ปืนบางแบบปลดล็อกตามวัน',
      'SQUAD LOADOUT: ลากหรือกดเลือกปืนให้ทหารแต่ละคน ปืนที่ไม่ได้ใช้เก็บอยู่ใน STORAGE',
      'MERGE: มีปืนรุ่นเดียวกัน 2 กระบอก รวมเป็น Mk.II / Mk.III แรงขึ้นและมีช่องแต่งเพิ่ม',
      'เครื่องยิงระเบิด (M79 / M32 / Carl Gustaf) ไม่มีขาย ต้องได้จากมินิบอส บอส หรือภารกิจเสริม ยิงแล้วระเบิดเป็นวง',
      'MEDKIT: ซื้อที่หน้า FOB ใช้ทำแผลในภารกิจ (กด X) หรือรักษาคนบาดเจ็บให้ออกรบได้เลย · ช่วงหลังฝึก Rifleman เป็น Medic ได้',
      'รับทหารใหม่: จ้างทหารเพิ่ม (แพงขึ้นทุกคน) · REPAIR FOB / อัปกำแพง ทำได้ในช่วงพัก',
    ],
    keys: [['TAB', 'เปิด/ปิดคลังแสง']],
  },
  {
    code: 'MOD',
    title: 'Attachments & loot',
    th: 'ของแต่งปืนและระดับความหายาก',
    lead: 'ของแต่งเพิ่มความแม่น ระยะ แรงเจาะ หรือขนาดแม็ก แบ่ง 5 ระดับตามสี',
    points: [
      <span key="t" className="flex flex-wrap gap-x-3 gap-y-1">
        {TIER_ORDER.map((t) => (
          <span key={t} style={{ color: ATTACHMENT_TIERS[t].color }}>
            ■ {ATTACHMENT_TIERS[t].label}
          </span>
        ))}
      </span>,
      'ร้านขายแค่ BASIC (ใช้ Parts) นอกนั้นต้อง loot จากการฆ่า: ซอมบี้ทั่วไปดรอปยาก ตัวพิเศษดรอปบ่อยกว่า miniboss/boss การันตีของดี',
      'ของที่ดรอปจะเด้งขึ้นที่มุมขวาล่างตามสี แล้วเข้าไปอยู่ใน STORAGE',
      'ติดของแต่งที่หน้า GUNSMITH ในคลังแสง: เลือกปืน แล้วเลือกช่อง (ศูนย์ ปลายลำกล้อง ราง ฯลฯ)',
    ],
  },
  {
    code: 'SUP',
    title: 'Fire support',
    th: 'การสนับสนุนและระเบิดมือ',
    lead: 'ตัวช่วยตอนฝูงหนาเกินไป ใช้ Salvage และมีคูลดาวน์',
    points: [
      <>
        <K>Q</K> ครก 60mm แล้วคลิกจุดที่จะยิง · <K>E</K> A-10 กราดยิงแนวยาว (ปลดล็อกช่วงกลางเกม)
      </>,
      <>
        <K>R</K> Fire discipline ยิงรัวชั่วคราว · <K>F</K> UAV mark ศัตรูทั้งสนามโดนแรงขึ้น
      </>,
      <>
        <K>G</K> ระเบิดสังหาร · <K>H</K> แฟลชทำให้ตาบอดและหยุดนิ่ง · <K>J</K> ระเบิดสั่นสะเทือนทำให้ช้าลง
      </>,
      'ระเบิดมือได้คืน 1–2 ลูกทุกครั้งที่จบวันหรือซื้อเพิ่มในคลังแสง',
    ],
  },
  {
    code: 'RNK',
    title: 'Ranks & classes',
    th: 'ยศ สายอาชีพ และสกิล',
    lead: 'ทหารได้ XP จากการฆ่า และแบ่งให้ทั้งทีมอีก 30% ตอนจบวัน',
    points: [
      'ขึ้นเป็น PFC แล้วเลือกสาย: Rifleman (ไรเฟิล) · Marksman (ซุ่มยิง) · Machine Gunner (ปืนกล) · Breacher (ลูกซอง/SMG)',
      'ใช้ปืนตรงสายได้โบนัส ผิดสายโดนลดความแม่นและรีโหลดช้า',
      'ทุกสายมีสกิลติดตัวที่ปลดล็อกตามยศ และได้เลือก Perk เพิ่มตอนเลื่อนยศ',
      'เลื่อนยศทันที: จ่าย Salvage เมื่อ XP ถึง 50%',
    ],
  },
  {
    code: 'THR',
    title: 'Threats',
    th: 'ศัตรูและคืนพิเศษ',
    lead: 'ซอมบี้แต่ละชนิดมีจุดอ่อนต่อปืน กระสุน หรือระเบิดต่างกัน ดูครบได้ที่เมนู Infected index (ปุ่ม IX)',
    points: [
      'Shambler เดินช้า · Feral Runner วิ่งเร็ว · SWAT Riot มีเกราะ ต้องใช้กระสุนเจาะ (PEN)',
      'Bio-Spitter พ่นกรดใส่ทหาร ติด Suppressor แล้วมันจะมองไม่เห็น · Bloater ต้องยิงให้ตายไกลๆ ถ้าระเบิดที่แนวฐานจะเสียหายหนัก',
      'Plated Infected เกราะหนามาก ปืนที่ PEN ต่ำยิงไม่เข้า · Juggernaut / Tyrant คือบอส',
      'จุดอ่อน: เช่น Plated แพ้กระสุน AP และระเบิด · Runner แพ้ SMG/ลูกซอง · Bloater โดนระเบิดแรงขึ้น 2 เท่า (ตัวคูณดาเมจแสดงในหน้า index)',
      'คืนพิเศษ (ตั้งแต่วันที่ 3): FOG หมอก · RAIN ฝน (แม่นลดลง) · BLACKOUT แบตกล้องความร้อนหมด ถูกบังคับใช้ NVG · JAMMED กล้องถูกรบกวน เหลือ CCTV ต้องยิงพลุ (ผู้เล่นสลับเองได้แค่ WHOT / BHOT)',
    ],
  },
  {
    code: 'OPS',
    title: 'Side ops',
    th: 'ภารกิจเสริม · ฟาร์มของ',
    lead: 'ปุ่ม SIDE OPS ในช่วงพัก (ตั้งแต่วันที่ 2) ส่งทีม 1–3 คนออกไปหาของ ทำได้ 1 ภารกิจต่อช่วงพัก',
    points: [
      'ทุกภารกิจเกิดบนแมพของมันเอง · Salvage Run: เดินกวาดซอยแคบ อยู่รอดจนหมดเวลา (2 ครั้งต่อเกม) · Escort: พาพลเรือนไปจุดรับตัว ทหารสลับกันวิ่ง/ยิงคุ้มกัน · Hunt: ล่า Juggernaut กลางลาน · Black Site: ยากสุด วันละครั้ง (นับตามวันจริง)',
      'ศัตรูที่หลุดถึงแนวจะทำร้ายทหาร ถ้า HP หมด = ตายถาวร ปืนและของแต่งบนปืนหายไปด้วย',
      'กด WITHDRAW เพื่อถอนตัว จะได้ของครึ่งเดียว (เลือกชิ้นที่ดีกว่าให้)',
      'กลับมาด้วย HP ต่ำกว่า 50% = บาดเจ็บ (WIA) ต้องพัก ไม่ได้ยิงในวันถัดไป',
    ],
  },
  {
    code: 'SAV',
    title: 'Saves & progress',
    th: 'เซฟ บัญชี และของถาวร',
    lead: 'เกมเซฟเองทุกครั้งที่จบวันและซิงก์เข้าบัญชีอัตโนมัติ เล่นต่อเครื่องไหนก็ได้',
    points: [
      'เซฟเองได้ในช่วงพัก (เมนู › Save operation) · ถ้าฐานแตก autosave ของเกมนั้นจะถูกลบ',
      'จบแต่ละเกมได้ ★ เหรียญบัญชาการ (ทุก 5 วัน / บอส / ทุก 150 kill) ไปซื้อ COMMAND UPGRADES ถาวร (เงินเริ่มต้น ทหารเพิ่ม ฯลฯ)',
      'ปืนที่ได้ตอนเคลียร์วันที่ 5 / 10 และจาก Black Site จะเข้า VAULT ติดตัวทุกเกม',
    ],
  },
];

export function TutorialModal({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0);
  const c = CHAPTERS[i];
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') setI((n) => Math.min(CHAPTERS.length - 1, n + 1));
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') setI((n) => Math.max(0, n - 1));
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-2 sm:p-5 tp-fade" style={{ background: 'rgba(4,4,4,0.88)', fontFamily: 'var(--font-ui)' }}>
      <div className="w-full max-w-[1000px] h-[94dvh] lg:h-[min(680px,90vh)] flex flex-col border overflow-hidden" style={{ borderColor: 'var(--border-strong)', background: 'rgba(5,5,5,0.95)' }}>
        <div className="px-5 pt-4 pb-3 flex flex-wrap items-end justify-between gap-4 border-b" style={{ borderColor: 'var(--border-hair)' }}>
          <div className="flex items-end gap-4">
            <div className="tp-display text-[48px]">?</div>
            <div className="pb-1">
              <div className="text-[10px] tracking-[0.3em]" style={{ color: 'var(--text-muted)' }}>
                FIELD MANUAL · OVERWATCH THERMAL-9
              </div>
              <div className="tp-head mt-1">How to play</div>
              <div className="tp-label mt-0.5">วิธีเล่น · {CHAPTERS.length} บท อ่านจบใน 3 นาที</div>
            </div>
          </div>
          <div className="flex items-end gap-6">
            <div className="text-right">
              <div className="tp-num text-[28px] leading-none">
                {pad(i + 1)}/{pad(CHAPTERS.length)}
              </div>
              <div className="tp-label mt-1">Chapter</div>
            </div>
            <button className="tp-chip mb-1" onClick={onClose}>
              ESC · Close
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden grid grid-cols-1 lg:grid-cols-[250px_minmax(0,1fr)]">
          <nav className="border-b lg:border-b-0 lg:border-r flex lg:flex-col overflow-x-auto lg:overflow-y-auto lg:py-2 h-[66px] min-h-[66px] lg:h-auto" style={{ borderColor: 'var(--border-hair)' }}>
            {CHAPTERS.map((ch, n) => (
              <button key={ch.code} data-on={n === i} onClick={() => setI(n)} className="tp-tab shrink-0 !w-auto min-w-[150px] lg:!w-full lg:min-w-0 !py-2">
                <span className="flex flex-col">
                  <span className="text-[13px] tracking-[0.04em]" style={{ fontWeight: 450 }}>
                    {ch.title}
                  </span>
                  <span className="text-[10px]" style={{ color: 'var(--text-dim)' }}>
                    {ch.th}
                  </span>
                </span>
                <span className="tp-num text-[15px]">{pad(n + 1)}</span>
              </button>
            ))}
          </nav>

          <main key={c.code} className="lg:overflow-y-auto px-4 sm:px-7 py-5 flex flex-col tp-reveal">
            <div className="flex items-end gap-3">
              <span className="tp-display text-[44px]">{pad(i + 1)}</span>
              <div className="pb-1">
                <div className="tp-head">{c.title}</div>
                <div className="tp-label">{c.th}</div>
              </div>
            </div>
            <div className="tp-rule my-4" />
            <p className="text-[14px] leading-relaxed max-w-[640px]">{c.lead}</p>
            <ol className="mt-4 flex flex-col gap-2.5 max-w-[680px]">
              {c.points.map((p, n) => (
                <li key={n} className="flex gap-3 text-[12.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  <span className="tp-num text-[13px] w-5 shrink-0" style={{ color: 'var(--text-main)' }}>
                    {n + 1}
                  </span>
                  <span>{p}</span>
                </li>
              ))}
            </ol>
            {c.keys && !IS_TOUCH && (
              <div className="tp-grid grid-cols-2 sm:grid-cols-4 mt-5 max-w-[680px]">
                {c.keys.map(([k, v]) => (
                  <div key={k} className="tp-cell">
                    <div className="tp-num text-[18px] leading-none">{k}</div>
                    <div className="tp-label mt-1">{v}</div>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-auto pt-6 flex items-center gap-2">
              <button className="tp-chip" disabled={i === 0} onClick={() => setI(i - 1)} style={{ opacity: i === 0 ? 0.3 : 1 }}>
                ◀ PREV
              </button>
              {i < CHAPTERS.length - 1 ? (
                <button className="px-5 py-2.5 text-[12px] tracking-[0.2em] border hover:bg-white hover:text-black transition-colors" style={{ borderColor: 'var(--border-strong)' }} onClick={() => setI(i + 1)}>
                  NEXT · {CHAPTERS[i + 1].title.toUpperCase()} ▶
                </button>
              ) : (
                <button className="px-5 py-2.5 text-[12px] tracking-[0.2em] border hover:bg-white hover:text-black transition-colors" style={{ borderColor: 'var(--border-strong)' }} onClick={onClose}>
                  READY · CLOSE ▶
                </button>
              )}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
