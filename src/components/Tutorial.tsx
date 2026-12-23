import { useEffect, useState, type ReactNode } from 'react';
import { ATTACHMENT_TIERS, TIER_ORDER } from '../config/balance';
import { ClassIcon } from '../art/classIcon';
import { Icon, type IconName } from '../art/uiIcons';
import { IS_TOUCH } from '../game/device';
import { restartGuide } from './guideState';
import { AMBER, HAIR, TacAlt, TacBar, TacFrame, TacGo, TacRail, TacRes, useEsc } from './Tac';

/**
 * How to play: ten topics on the rail, each one a sheet of pictogram tiles (one thing per tile, short) and
 * the keys it needs. Names here must match the buttons in the game.
 */
type Tile = { icon?: IconName; art?: ReactNode; title: string; text: ReactNode };
type Chapter = { id: string; icon: IconName; th: string; en: string; lead: string; tiles: Tile[]; keys?: [string, string][] };

const CHAPTERS: Chapter[] = [
  {
    id: 'goal',
    icon: 'fob',
    th: 'เป้าหมาย',
    en: 'The mission',
    lead: 'คุมโดรนและสั่งทีม ป้องกันฐานปลายถนน 130 ม.',
    tiles: [
      { icon: 'fob', title: 'อย่าให้ฐานแตก', text: 'ผู้ติดเชื้อเดินมาทุกวัน เลือดฐานหมดคือจบเกม' },
      { icon: 'gun', title: 'ทีมยิงเอง', text: 'คุณเลือกปืน แต่งปืน เรียกการสนับสนุน และชี้เป้า' },
      { icon: 'shop', title: 'จบวันได้พัก', text: 'ซื้อของ ซ่อมฐาน ออกภารกิจเสริม แล้วค่อยเริ่มวันใหม่' },
      { icon: 'kills', title: 'บอสทุก 5 วัน', text: 'วันที่ 5, 15 เจอ Juggernaut · วันที่ 10, 20 เจอ Tyrant' },
    ],
    keys: [
      ['ESC', 'หยุดเกม'],
      ['SPACE', 'เร่งเวลา 2 เท่า'],
    ],
  },
  {
    id: 'camera',
    icon: 'drone',
    th: 'กล้องโดรน',
    en: 'Drone camera',
    lead: 'ตัวที่ร้อนจะสว่าง มองหาฝูงได้แม้ตอนกลางคืน',
    tiles: [
      { icon: 'flame', title: 'ร้อนเป็นขาว หรือร้อนเป็นดำ', text: 'สลับได้ตลอด เลือกแบบที่คุณมองเห็นชัดกว่า' },
      { icon: 'hit', title: 'ซูม', text: 'สลับมุมกว้างกับมุมซูมแคบ' },
      IS_TOUCH
        ? { icon: 'map', title: 'เลื่อนกล้อง', text: 'ลากนิ้วเดียวเพื่อเลื่อน สองนิ้วเพื่อซูมและหมุน' }
        : { icon: 'map', title: 'เลื่อนกล้อง', text: 'คลิกขวาลากเพื่อเลื่อน คลิกกลางเพื่อหมุน ล้อเมาส์เพื่อซูม' },
      { icon: 'signal', title: 'บางคืนกล้องเสีย', text: 'เกมจะสลับเป็นกล้องกลางคืนหรือ CCTV ให้เอง ยิงพลุช่วยให้มองเห็น' },
    ],
    keys: [
      ['1 2', 'ขาว / ดำ'],
      ['Z', 'ซูม'],
      ['WASD', 'เลื่อนกล้อง'],
    ],
  },
  {
    id: 'squad',
    icon: 'squad',
    th: 'สั่งทีม',
    en: 'Your squad',
    lead: 'ทหารเลือกเป้าเอง แต่คุณบอกได้ว่าให้ยิงอะไรก่อน',
    tiles: [
      { icon: 'signal', title: 'ชี้เป้า', text: `${IS_TOUCH ? 'แตะพื้นค้าง' : 'คลิกซ้ายค้างที่พื้น'} ทีมจะยิงจุดนั้นแม่นขึ้น` },
      { icon: 'task', title: 'เลือกยิงเป้า', text: 'แตะการ์ดทหาร แล้วเลือก ใกล้สุด อึดสุด หรือเร็วสุด' },
      { icon: 'hit', title: 'HIT%', text: 'โอกาสยิงโดน ขึ้นกับระยะ ปืน ของแต่ง ยศ และอากาศ' },
      { icon: 'hp', title: 'แถบเลือด', text: 'อยู่ใต้ตัวทหารและบนการ์ด สีแดงคือใกล้ตาย' },
    ],
  },
  {
    id: 'armory',
    icon: 'shop',
    th: 'คลังแสง',
    en: 'Armory',
    lead: 'ใช้ Salvage จากการกำจัดผู้ติดเชื้อ ซื้อปืน ทหาร และเสบียง',
    tiles: [
      { icon: 'gun', title: 'ซื้อปืน', text: 'เลือกคนที่จะถือก่อน แล้วดูแถบเขียวแดงเทียบกับปืนเดิม' },
      { icon: 'squad', title: 'ทีม', text: 'ลากปืนไปวางบนทหารเพื่อเปลี่ยนปืน และรับทหารเพิ่ม' },
      { icon: 'xp', title: 'รวมปืนซ้ำ', text: 'ปืนรุ่นเดียวกัน 2 กระบอกรวมเป็น Mk สูงขึ้น แรงขึ้นและมีช่องแต่งเพิ่ม' },
      { icon: 'fob', title: 'ฐานและเสบียง', text: 'อัปเกรดฐาน ซ่อมกำแพง ซื้อแม็ก ระเบิด และชุดปฐมพยาบาล' },
    ],
    keys: [['TAB', 'เปิดคลังแสง']],
  },
  {
    id: 'mods',
    icon: 'mods',
    th: 'ของแต่งปืน',
    en: 'Weapon parts',
    lead: 'เพิ่มความแม่น ระยะ แรงเจาะ หรือขนาดแม็ก ยิ่งหายากยิ่งดี',
    tiles: [
      {
        icon: 'perk',
        title: 'สีบอกความหายาก',
        text: (
          <span className="flex flex-wrap gap-x-3 gap-y-0.5">
            {TIER_ORDER.map((t) => (
              <span key={t} style={{ color: ATTACHMENT_TIERS[t].color }}>
                {ATTACHMENT_TIERS[t].th}
              </span>
            ))}
          </span>
        ),
      },
      { icon: 'parts', title: 'ซื้อด้วย Parts', text: 'ร้านมีแค่ของพื้นฐาน' },
      { icon: 'kills', title: 'ของดีต้องเก็บจากศัตรู', text: 'ตัวพิเศษให้บ่อยกว่า บอสและมินิบอสให้แน่นอน' },
      { icon: 'mods', title: 'แต่งปืน', text: 'เลือกปืน กดแต่งปืน แล้วแตะตำแหน่งที่จะติด' },
    ],
  },
  {
    id: 'support',
    icon: 'mortar',
    th: 'การสนับสนุน',
    en: 'Fire support',
    lead: 'ใช้ตอนฝูงหนาเกินไป มีเวลารอก่อนใช้ซ้ำ',
    tiles: [
      { icon: 'mortar', title: 'ครก', text: 'กดแล้วคลิกจุดที่จะยิง ระเบิดเป็นวง' },
      { icon: 'jet', title: 'A-10', text: 'กราดยิงเป็นแนวยาว ปลดล็อกช่วงกลางเกม' },
      { icon: 'rapid', title: 'ยิงรัว และโดรนมาร์กเป้า', text: 'ทีมยิงเร็วขึ้นชั่วคราว หรือทำให้ศัตรูทั้งสนามโดนแรงขึ้น' },
      { icon: 'grenade', title: 'ระเบิดมือ', text: 'สังหาร แฟลช และสั่นสะเทือน ได้คืนบางส่วนเมื่อจบวัน' },
    ],
    keys: [
      ['Q', 'ครก'],
      ['E', 'A-10'],
      ['R', 'ยิงรัว'],
      ['F', 'มาร์กเป้า'],
      ['G H J', 'ระเบิดมือ'],
    ],
  },
  {
    id: 'ranks',
    icon: 'xp',
    th: 'ยศและสาย',
    en: 'Ranks & classes',
    lead: 'กำจัดศัตรูได้ XP และแบ่งให้ทั้งทีมอีก 30% ตอนจบวัน',
    tiles: [
      { art: <ClassIcon cls="RIFLEMAN" size={34} />, title: 'พลปืนเล็ก', text: 'ไรเฟิลและปืนกลมือ เก่งกับตัววิ่ง' },
      { art: <ClassIcon cls="MARKSMAN" size={34} />, title: 'พลซุ่มยิง', text: 'ยิงไกล เจาะเกราะ เก่งกับตัวพิเศษ' },
      { art: <ClassIcon cls="GUNNER" size={34} />, title: 'พลปืนกล', text: 'กราดฝูง ทำให้ศัตรูช้าลง' },
      { art: <ClassIcon cls="BREACHER" size={34} />, title: 'หน่วยประชิด', text: 'ลูกซองและปืนกลมือ เฝ้าหน้าฐาน' },
      { icon: 'perk', title: 'เลือกสายตอนขึ้น PFC', text: 'ถือปืนตรงสายได้โบนัส ผิดสายแม่นลดและรีโหลดช้า' },
      { icon: 'specialist', title: 'หน่วยพิเศษ', text: 'ช่วงหลังฝึกทหารยศสูงเป็นหน่วยแพทย์ ช่างสร้างป้อม หรือผู้วางระเบิด' },
    ],
  },
  {
    id: 'threats',
    icon: 'acid',
    th: 'ศัตรู',
    en: 'Threats',
    lead: 'แต่ละชนิดแพ้ปืนไม่เหมือนกัน ดูครบได้ที่ ข้อมูลผู้ติดเชื้อ',
    tiles: [
      { icon: 'rapid', title: 'ตัววิ่ง', text: 'แพ้ปืนกลมือและลูกซอง ตั้งยิงเป้าเร็วสุด' },
      { icon: 'pen', title: 'ตัวเกราะ', text: 'ต้องใช้กระสุนเจาะเกราะหรือระเบิด' },
      { icon: 'acid', title: 'ตัวพ่นกรด', text: 'ติดเก็บเสียงที่ปลายปืน แล้วมันจะมองไม่เห็นทหาร' },
      { icon: 'grenade', title: 'ตัวระเบิด', text: 'ยิงให้ตายไกลๆ ถ้าถึงฐานจะเสียหายหนัก' },
      { icon: 'cloud', title: 'คืนพิเศษ', text: 'หมอก ฝน ไฟดับ หรือสัญญาณกวน เริ่มเจอตั้งแต่วันที่ 3' },
    ],
  },
  {
    id: 'ops',
    icon: 'task',
    th: 'ภารกิจเสริม',
    en: 'Side ops',
    lead: 'ช่วงพัก ส่งทหาร 1–3 นายออกไปหาของดี ได้ครั้งเดียวต่อช่วงพัก',
    tiles: [
      { icon: 'map', title: 'เลือกจากแผนที่', text: 'ดูจุดเข้า จุดหมาย และความยากก่อนส่งทีม' },
      { icon: 'kills', title: 'ตายคือตายจริง', text: 'เสียทั้งทหาร ปืน และของแต่งบนปืน' },
      { icon: 'medkit', title: 'ชุดปฐมพยาบาล', text: 'ใช้ทำแผลระหว่างภารกิจ' },
      { icon: 'unequip', title: 'ถอนตัวได้', text: 'กลับมาได้ของครึ่งเดียว' },
      { icon: 'hp', title: 'บาดเจ็บต้องพัก', text: 'กลับมาเลือดต่ำกว่าครึ่ง พัก 1 วัน หรือใช้ชุดปฐมพยาบาลรักษา' },
    ],
    keys: [['X', 'ใช้ชุดปฐมพยาบาล']],
  },
  {
    id: 'save',
    icon: 'save',
    th: 'เซฟและของถาวร',
    en: 'Saves & progress',
    lead: 'เกมเซฟให้เองทุกครั้งที่จบวัน และเก็บเข้าบัญชี',
    tiles: [
      { icon: 'save', title: 'บันทึกเองได้', text: 'ในช่วงพัก เปิดเมนูแล้วกดบันทึกเกม' },
      { icon: 'fob', title: 'ฐานแตกคือเริ่มใหม่', text: 'เซฟอัตโนมัติของรอบนั้นจะถูกลบ' },
      { icon: 'doctrine', title: 'เหรียญอยู่ถาวร', text: 'ได้ทุก 5 วัน ทุกบอส และทุก 150 ตัว ใช้ซื้ออัปเกรดถาวร' },
      { icon: 'gun', title: 'คลังปืน', text: 'ปืนพิเศษจากวันที่ 5, 10 และ Black Site ได้ติดตัวทุกรอบ' },
    ],
  },
];

export function TutorialModal({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0);
  const c = CHAPTERS[i];
  const last = i === CHAPTERS.length - 1;
  useEsc(onClose);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') setI((n) => Math.min(CHAPTERS.length - 1, n + 1));
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') setI((n) => Math.max(0, n - 1));
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  return (
    <TacFrame z={90} label="วิธีเล่น">
      <TacBar back="กลับ" onBack={onClose} title="How to play" sub="วิธีเล่น">
        <TacAlt
          icon="hit"
          color={AMBER}
          onClick={() => {
            restartGuide();
            onClose();
          }}
        >
          สอนกดปุ่มจริง
        </TacAlt>
        <TacRes icon="book" value={`${i + 1}/${CHAPTERS.length}`} label="หัวข้อ" />
      </TacBar>
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row short:flex-row">
        <TacRail wide label="หัวข้อ" value={c.id} onPick={(id) => setI(CHAPTERS.findIndex((x) => x.id === id))} items={CHAPTERS.map(({ id, icon, th, en }) => ({ id, icon, th, en }))} />
        <main key={c.id} className="flex-1 min-w-0 min-h-0 overflow-y-auto aaa-scroll p-4 sm:p-7 short:p-3 flex flex-col">
          <div className="tp-display tac-wipe text-[32px] short:text-[22px] !leading-[1.2]">{c.th}</div>
          <p className="tac-left text-[15px] mt-1.5" style={{ color: 'var(--text-muted)' }}>
            {c.lead}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-5 short:mt-3 max-w-[900px]">
            {c.tiles.map((t, n) => (
              <div key={t.title} className="border tp-reveal p-4 flex gap-4 short:p-2.5 short:gap-3" style={{ ['--i' as string]: n, ...HAIR }}>
                <span className="shrink-0 w-[52px] h-[52px] short:w-[40px] short:h-[40px] flex items-center justify-center border" style={{ ...HAIR, color: AMBER }}>
                  {t.art ?? <Icon name={t.icon!} size={32} strokeWidth={1.2} />}
                </span>
                <div className="min-w-0">
                  <div className="text-[16px] leading-tight">{t.title}</div>
                  <div className="text-[13.5px] leading-relaxed mt-1" style={{ color: 'var(--text-muted)' }}>
                    {t.text}
                  </div>
                </div>
              </div>
            ))}
          </div>
          {c.keys && !IS_TOUCH && (
            <div className="flex flex-wrap gap-x-6 gap-y-2.5 mt-5">
              {c.keys.map(([k, v]) => (
                <span key={k} className="flex items-center gap-2 text-[13.5px]">
                  <kbd className="px-2.5 py-1 border text-[13px]" style={{ borderColor: 'var(--border-strong)', fontFamily: 'inherit' }}>
                    {k}
                  </kbd>
                  <span style={{ color: 'var(--text-muted)' }}>{v}</span>
                </span>
              ))}
            </div>
          )}
          <div className="mt-auto pt-6 short:pt-3 flex gap-2">
            {i > 0 && (
              <TacAlt icon="back" onClick={() => setI(i - 1)} className="!min-h-[48px]">
                ก่อนหน้า
              </TacAlt>
            )}
            <TacGo onClick={() => (last ? onClose() : setI(i + 1))} className="flex-1 sm:flex-none sm:min-w-[240px]">
              {last ? 'เข้าใจแล้ว' : `ต่อไป ${CHAPTERS[i + 1].th}`}
            </TacGo>
          </div>
        </main>
      </div>
    </TacFrame>
  );
}
