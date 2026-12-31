import { useState, type ReactNode } from 'react';
import { ATTACHMENTS, ATTACHMENT_BY_ID, ATTACHMENT_TIERS, CLASS_STYLE, SLOT_LABELS, TIER_ORDER, WEAPON_BY_ID } from '../config/balance';
import { ClassIcon } from '../art/classIcon';
import { OpGlyph, OpIcon } from '../art/opGlyphs';
import { EVENTS } from '../game/events';
import { SPEAKER_META, storyPortraitUrl } from '../game/story';
import { CONDITIONS } from '../game/conditions';
import { DoctrineBadgeSvg, OperatorPortraitSvg, WeaponCardSvg } from '../art/tacticalSvg';
import { Icon, type IconName } from '../art/uiIcons';
import { getCampaign } from '../game/campaign';
import { getRankDef } from '../game/combat';
import { IS_TOUCH } from '../game/device';
import type { GameEngine } from '../game/engine';
import { WEAPON_TIERS } from '../game/meta';
import { SIDE_OPS } from '../game/sideops';
import type { UISnapshot } from '../game/types';
import { CLASS_TH } from './armory/gunStats';
import { PartArt } from './armory/PartArt';
import { soldierName } from './hud/soldierName';
import { opView } from './SideOps';
import { Count } from './motion';
import { AMBER, HAIR, OK, RED, TacAlt, TacBar, TacBlock, TacFrame, TacGo, TacTile } from './Tac';

/** big coloured verdict with its pictogram: the one line to read */
function Verdict({ glyph, color, title, note }: { glyph: ReactNode; color: string; title: string; note?: ReactNode }) {
  return (
    <div className="shrink-0 flex items-center gap-4 px-4 sm:px-5 py-4 short:py-1.5 border-b" style={HAIR}>
      <span className="tac-lock shrink-0 w-[68px] h-[68px] short:w-[42px] short:h-[42px] short:[&_svg]:w-7 flex items-center justify-center border" style={{ borderColor: color, color }}>
        {glyph}
      </span>
      <div className="min-w-0">
        <div className="tp-display tac-stamp text-[32px] short:text-[22px] !leading-[1.15]" style={{ color }}>
          {title}
        </div>
        {note && (
          <div className="tac-up text-[13.5px] mt-1" style={{ ['--i' as string]: 5, color: 'var(--text-muted)' }}>
            {note}
          </div>
        )}
      </div>
    </div>
  );
}

function Foot({ children }: { children: ReactNode }) {
  return (
    <footer className="shrink-0 border-t px-3 sm:px-5 py-3 short:py-1 flex flex-wrap items-center justify-end gap-2" style={HAIR}>
      {children}
    </footer>
  );
}

// ------------------------------------------------------------------------------------------------ day report
/** what each soldier did this day; promotions are chosen after it, not mid-fight */
export function DebriefModal({ snap, engine }: { snap: UISnapshot; engine: GameEngine }) {
  const d = snap.pendingDebrief;
  if (!d || snap.pendingAirdrop) return null;
  const waiting = engine.promotionsWaiting();
  const kills = d.rows.reduce((s, r) => s + r.kills, 0);
  const mvp = kills > 0 ? [...d.rows].sort((a, b) => b.kills - a.kills || b.xp - a.xp)[0] : null;
  const top = Math.max(1, mvp?.kills ?? 1);
  return (
    <TacFrame size="lg" z={50} label="สรุปหลังจบวัน">
      <TacBar title="Day report" sub="สรุปหลังจบวัน" />
      <Verdict glyph={<span className="tp-num text-[34px]">{d.day}</span>} color={d.districtSecured ? OK : AMBER} title={d.districtSecured ? 'ยึดเขตได้แล้ว' : `ผ่านวันที่ ${d.day}`} />
      <div className="flex-1 min-h-0 overflow-y-auto aaa-scroll px-3 sm:px-5 py-4 short:py-2">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 short:grid-cols-5 gap-x-4 gap-y-3 mb-5 short:mb-3">
          <TacTile icon="kills" big={kills} label="กำจัดได้" />
          <TacTile icon="salvage" big={`+${d.salvage}`} label="Salvage" color={AMBER} />
          <TacTile icon="parts" big={`+${d.parts}`} label="Parts" />
          <TacTile icon="xp" big={`+${d.sharedXp}`} label="XP ทั้งทีม" />
          <TacTile icon="fob" big={`${d.fobHpPct}%`} label="สภาพฐาน" color={d.fobHpPct < 40 ? RED : undefined} />
        </div>
        {d.district && (d.district.title || d.district.lines.length > 0) && (
          <div className="tac-up mb-5 short:mb-3 flex items-start gap-3 border-l-2 pl-3 text-[13px] leading-[1.6]" style={{ borderColor: AMBER }}>
            <span className="min-w-0">
              {d.district.title && <span style={{ color: AMBER }}>{d.district.title} </span>}
              {d.district.lines.join(' · ')}
            </span>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 short:grid-cols-3 gap-2">
          {d.rows.map((r, i) => {
            const up = r.levelAfter > r.levelBefore;
            const cls = snap.operators.find((o) => o.id === r.operatorId)?.unitClass ?? r.unitClass;
            return (
              <div key={r.operatorId} className={`border tp-reveal ${up ? 'tac-alarm' : ''} p-3 flex gap-3`} style={{ ['--i' as string]: i, borderColor: up ? AMBER : 'var(--border-hair)', background: up ? 'var(--signal-amber-bg)' : undefined }}>
                <OperatorPortraitSvg seed={r.portraitSeed} level={r.levelAfter} unitClass={cls} optic={snap.optic} className="w-[66px] h-[84px] shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="text-[15px] truncate" style={{ fontWeight: 500 }}>
                      {soldierName(r.callsign).name}
                    </span>
                    {mvp?.operatorId === r.operatorId && (
                      <span className="ml-auto shrink-0 text-[11.5px]" style={{ color: AMBER }}>
                        เก็บได้มากสุด
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[12px] mt-0.5" style={{ color: CLASS_STYLE[cls].accent }}>
                    <ClassIcon cls={cls} size={15} /> {CLASS_TH[cls]}
                    {r.wounded && <span style={{ color: RED }}>· บาดเจ็บ</span>}
                  </div>
                  <div className="flex items-center gap-2 mt-2 text-[13px]">
                    <Icon name="kills" size={15} color="var(--text-muted)" />
                    <span className="flex-1 h-[5px]" style={{ background: 'rgba(255,255,255,0.1)' }}>
                      <span className="tac-grow block h-full" style={{ ['--i' as string]: i + 3, width: `${(r.kills / top) * 100}%`, background: 'var(--text-main)' }} />
                    </span>
                    <span className="w-8 text-right tabular-nums"><Count value={r.kills} delay={180 + i * 60} /></span>
                  </div>
                  <div className="flex items-center gap-1.5 mt-1.5 text-[12.5px]" style={{ color: up ? AMBER : 'var(--text-muted)' }}>
                    <Icon name="xp" size={15} />
                    {up ? `เลื่อนยศ ${getRankDef(r.levelBefore).code} เป็น ${getRankDef(r.levelAfter).code}` : `+${r.xp} XP`}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {(d.tierDrop || d.grenades.length > 0) && (
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
            {d.tierDrop && (
              <div className="tac-drop tac-alarm flex items-center gap-4 px-3 py-2 border" style={{ ['--i' as string]: 8, borderColor: AMBER }}>
                <WeaponCardSvg weaponId={d.tierDrop.baseId} optic={snap.optic} className="w-32 h-12" />
                <span className="text-[13px] leading-snug">
                  {WEAPON_BY_ID[d.tierDrop.baseId]?.name}
                  <span className="block text-[12px]" style={{ color: AMBER }}>
                    ปืนพิเศษ เก็บถาวรในคลังปืน
                  </span>
                </span>
              </div>
            )}
            {d.grenades.length > 0 && <TacTile icon="grenade" big={`+${d.grenades.length}`} label={d.grenades.join(' · ')} />}
          </div>
        )}
      </div>
      <Foot>
        <TacGo icon={waiting > 0 ? 'xp' : 'play'} onClick={() => engine.closeDebrief()} guide="debrief-go" className="w-full sm:w-auto sm:min-w-[260px]">
          {waiting > 0 ? `เลื่อนยศ ${waiting} นาย` : 'ไปต่อ'}
        </TacGo>
      </Foot>
    </TacFrame>
  );
}

// ------------------------------------------------------------------------------------------------ airdrop
export function AirdropModal({ snap, engine }: { snap: UISnapshot; engine: GameEngine }) {
  const [sel, setSel] = useState<string | null>(null);
  const drop = snap.pendingAirdrop;
  if (!drop || snap.lastSideOpResult) return null; // a mission's result comes first
  const picked = drop.choices.find((c) => c.id === sel) ?? null;
  return (
    <TacFrame size="lg" z={50} label="กล่องรางวัล">
      <TacBar title={drop.mission ? 'Mission reward' : 'Airdrop'} sub={drop.mission ? 'รางวัลภารกิจ' : drop.isMajorBoss ? 'รางวัลล้มบอสใหญ่' : 'รางวัลล้มมินิบอส'} />
      <div className="flex-1 min-h-0 overflow-y-auto aaa-scroll px-3 sm:px-5 py-4 short:py-2">
        <div className="tp-display tac-wipe text-[28px] short:text-[20px] !leading-[1.2]">{drop.mission ? 'เลือกรางวัล 1 ใบ' : 'เลือกรางวัล 1 ชิ้น'}</div>
        {drop.mission?.upgraded && (
          <div className="text-[13px] mt-1" style={{ color: AMBER }}>เงื่อนไขเสริมทำให้การ์ดดีขึ้น 1 ขั้น</div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-4 short:mt-2">
          {drop.choices.map((c, i) => {
            const on = sel === c.id;
            const part = c.attachmentId ? (ATTACHMENT_BY_ID[c.attachmentId] ?? ATTACHMENTS.find((a) => a.id === c.attachmentId)) : null;
            const kind: [IconName, string] = c.weaponId ? ['gun', 'ปืน'] : part ? [`slot-${part.slot}`, SLOT_LABELS[part.slot].th] : c.category === 'SUPPLY' ? ['salvage', 'เสบียง'] : c.category === 'PERSONNEL' ? [c.heal ? 'medkit' : 'xp', 'กำลังพล'] : ['doctrine', 'ผลถาวรทั้งทีม'];
            if (drop.mission && part) kind[1] = `อาวุธ · ${ATTACHMENT_TIERS[part.tier].th}`;
            const gun = c.weaponId ? WEAPON_BY_ID[c.weaponId] : null;
            return (
              <button key={c.id} type="button" aria-pressed={on} onClick={() => setSel(c.id)} className="tp-item tp-reveal p-4 short:p-2.5 flex flex-col" style={{ ['--i' as string]: i, borderColor: on ? AMBER : undefined, background: on ? 'var(--signal-amber-bg)' : undefined }}>
                <span className="flex items-center gap-2 text-[13px]" style={{ color: 'var(--text-muted)' }}>
                  <Icon name={kind[0]} size={18} /> {kind[1]}
                </span>
                <span className="block my-3 short:my-1">
                  {c.weaponId ? (
                    <WeaponCardSvg weaponId={c.weaponId} optic={snap.optic} className="w-full h-[96px] short:h-[58px]" />
                  ) : part ? (
                    <PartArt def={part} className="h-[96px] short:h-[58px]" />
                  ) : c.category === 'SUPPLY' || c.category === 'PERSONNEL' ? (
                    <span className="flex items-center justify-center h-[96px] short:h-[58px]" style={{ color: AMBER }}>
                      <Icon name={kind[0]} size={64} strokeWidth={1} />
                    </span>
                  ) : (
                    <DoctrineBadgeSvg kind={c.doctrineId ?? 'default'} optic={snap.optic} className="w-full h-[96px] short:h-[58px]" />
                  )}
                </span>
                <span className="block text-[16px] leading-snug" style={{ fontWeight: 500 }}>
                  {c.title}
                </span>
                {gun ? (
                  <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
                    <span className="flex items-center gap-1.5">
                      <Icon name="dmg" size={15} color="var(--text-muted)" /> ดาเมจ {gun.dmg}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Icon name="pen" size={15} color="var(--text-muted)" /> เจาะเกราะ {gun.pen}
                    </span>
                  </span>
                ) : (
                  <span className="block mt-1.5 text-[13px]" style={{ color: OK }}>
                    {c.subtitle}
                  </span>
                )}
                <span className="block mt-1.5 text-[12.5px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                  {c.desc}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <Foot>
        <TacGo icon="storage" disabled={!picked} onClick={() => picked && (setSel(null), engine.claimAirdrop(picked.id))} className="w-full sm:w-auto sm:min-w-[260px]">
          {drop.mission ? (picked ? 'รับรางวัลนี้' : 'แตะเลือก 1 ใบ') : picked ? 'รับชิ้นนี้' : 'แตะเลือก 1 ชิ้น'}
        </TacGo>
      </Foot>
    </TacFrame>
  );
}

// ------------------------------------------------------------------------------------------------ first briefing
const BRIEF: { icon: IconName; title: string; text: string }[] = [
  { icon: 'fob', title: 'ป้องกันฐาน', text: 'ผู้ติดเชื้อเดินมาตามถนน 130 ม. ถ้าเลือดฐานหมด เกมจบ' },
  { icon: 'gun', title: 'ซื้อปืนให้ทีม', text: 'ทีมยิงเอง เริ่มด้วยปืนพก ใช้ Salvage จากการกำจัดซื้อปืนดีขึ้น' },
  { icon: 'drone', title: 'ช่วยจากโดรน', text: 'กดค้างที่พื้นเพื่อชี้เป้า ทีมจะยิงแม่นขึ้น' },
];
const KEYS: [string, string][] = [
  ['คลิกค้าง', 'ชี้เป้า'],
  ['TAB', 'คลังแสง'],
  ['1 2', 'กล้อง'],
  ['Z', 'ซูม'],
  ['Q', 'ครก'],
  ['SPACE', 'เร่งเวลา'],
];

export function BriefingModal({ onClose }: { onClose: (autoStart: boolean) => void }) {
  return (
    <TacFrame size="lg" z={50} label="บรีฟภารกิจ">
      <TacBar title="Briefing" sub="ก่อนเริ่มวันแรก" />
      <div className="flex-1 min-h-0 overflow-y-auto aaa-scroll px-3 sm:px-5 py-5 short:py-2">
        <div className="tp-display tac-wipe text-[30px] short:text-[20px] !leading-[1.2] mb-4 short:mb-2">อยู่ให้รอด อย่าให้ฐานแตก</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {BRIEF.map((b, i) => (
            <div key={b.title} className="border tp-reveal p-4 short:p-2.5 flex sm:flex-col gap-4 sm:gap-3 short:gap-1" style={{ ['--i' as string]: i, ...HAIR }}>
              <Icon name={b.icon} size={56} strokeWidth={1} color={AMBER} />
              <div>
                <div className="text-[18px]">{b.title}</div>
                <div className="text-[13px] mt-1 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {b.text}
                </div>
              </div>
            </div>
          ))}
        </div>
        {!IS_TOUCH && <div className="hidden sm:flex flex-wrap gap-x-6 gap-y-2.5 mt-5 short:mt-3">
          {KEYS.map(([k, th]) => (
            <span key={k} className="flex items-center gap-2 text-[13px]">
              <kbd className="px-2 py-0.5 border text-[12px]" style={{ borderColor: 'var(--border-strong)', fontFamily: 'inherit' }}>
                {k}
              </kbd>
              <span style={{ color: 'var(--text-muted)' }}>{th}</span>
            </span>
          ))}
        </div>}
      </div>
      <Foot>
        <TacAlt onClick={() => onClose(false)} className="!min-h-[48px] flex-1 sm:flex-none">
          เตรียมทีมก่อน
        </TacAlt>
        <TacGo icon="play" onClick={() => onClose(true)} className="flex-1 sm:flex-none sm:min-w-[220px]">
          เริ่มวันที่ 1
        </TacGo>
      </Foot>
    </TacFrame>
  );
}

// ------------------------------------------------------------------------------------------------ end of a run
/** report lines come from the campaign rules as plain text: an icon says what kind of news each one is */
function newsLine(l: string): { icon: IconName; color: string; text: string } {
  if (l.startsWith('PROMOTED — ')) return { icon: 'xp', color: AMBER, text: `เลื่อนยศเป็น ${l.slice('PROMOTED — '.length)}` };
  if (l.startsWith('KIA: ')) return { icon: 'kills', color: RED, text: `เสียทหาร ${l.slice('KIA: '.length)}` };
  if (l.startsWith('THE HIVE IS DOWN — ')) return { icon: 'doctrine', color: OK, text: l.slice('THE HIVE IS DOWN — '.length) };
  if (/เสียเขต|ถูกตีกลับ/.test(l)) return { icon: 'signal', color: RED, text: l };
  return { icon: 'map', color: 'var(--text-muted)', text: l };
}

export function GameOverModal({ snap, engine, onUpgrades, onCampaign, onEnding }: { snap: UISnapshot; engine: GameEngine; onUpgrades?: () => void; onCampaign?: () => void; onEnding?: () => void }) {
  if (snap.phase !== 'GAMEOVER') return null;
  const rep = snap.campaignReport;
  if (rep) {
    const showEnding = rep.campaignWon && !!onEnding && !getCampaign()?.endingOutcome;
    const title = rep.campaignWon ? 'เมืองถูกยึดคืน' : rep.won ? (rep.kind === 'defend' ? 'ป้องกันสำเร็จ' : 'ยึดเขตได้') : 'ถอยกลับ';
    return (
      <TacFrame size="md" z={50} label="สรุปผลการรบ" tone={rep.won ? undefined : RED}>
        <TacBar title="Operation report" sub="สรุปผลการรบ" />
        <Verdict glyph={<Icon name={rep.won ? 'fob' : 'unequip'} size={42} strokeWidth={1.2} />} color={rep.won ? OK : RED} title={title} note={rep.zone} />
        <div className="flex-1 min-h-0 overflow-y-auto aaa-scroll px-4 sm:px-5 py-4">
          <div className="grid grid-cols-3 gap-3">
            <TacTile icon="xp" big={`+${rep.xp}`} label="XP ยศ" />
            <TacTile icon="logistics" big={`+${rep.supply}`} label="เสบียง" />
            <TacTile icon="doctrine" big={`+${snap.lastRunIntel}`} label="เหรียญ" color={AMBER} />
          </div>
          <ul className="mt-5 flex flex-col gap-2.5">
            {rep.lines.map((l, i) => {
              const n = newsLine(l);
              return (
                <li key={i} className="tac-left flex gap-3 text-[13.5px] leading-snug" style={{ ['--i' as string]: i + 6 }}>
                  <Icon name={n.icon} size={18} color={n.color} />
                  <span>{n.text}</span>
                </li>
              );
            })}
          </ul>
        </div>
        <Foot>
          {showEnding && <TacAlt onClick={onCampaign}>กลับแผนที่เมือง</TacAlt>}
          <TacGo icon={showEnding ? 'play' : 'map'} onClick={showEnding ? onEnding : onCampaign} className="w-full sm:w-auto sm:min-w-[260px]">
            {showEnding ? 'ดูฉากจบ' : 'กลับแผนที่เมือง'}
          </TacGo>
        </Foot>
      </TacFrame>
    );
  }
  return (
    <TacFrame size="md" z={50} label="ฐานแตก" tone={RED}>
      <TacBar title="Signal lost" sub="จบการป้องกัน" color={RED} />
      <Verdict glyph={<Icon name="fob" size={42} strokeWidth={1.2} />} color={RED} title="ฐานแตก" note={`ยืนได้ถึงวันที่ ${engine.dayLabel(snap.wave)}`} />
      <div className="flex-1 min-h-0 overflow-y-auto aaa-scroll px-4 sm:px-5 py-5">
        <div className="grid grid-cols-3 gap-3">
          <TacTile icon="kills" big={snap.kills} label="กำจัดได้" />
          <TacTile icon="hit" big={snap.bossesKilled} label="ล้มบอส" />
          <TacTile icon="doctrine" big={`+${snap.lastRunIntel}`} label="เหรียญ" color={AMBER} />
        </div>
        <div className="mt-4 text-[13px]" style={{ color: 'var(--text-muted)' }}>
          เหรียญอยู่ถาวร ใช้อัปเกรดให้รอบหน้าแข็งแกร่งขึ้น
        </div>
      </div>
      <Foot>
        <TacAlt onClick={() => engine.resetGame()} className="!min-h-[48px] flex-1 sm:flex-none">
          เริ่มใหม่เลย
        </TacAlt>
        {onUpgrades && (
          <TacGo icon="doctrine" onClick={onUpgrades} className="flex-1 sm:flex-none sm:min-w-[240px]">
            ใช้เหรียญอัปเกรด
          </TacGo>
        )}
      </Foot>
    </TacFrame>
  );
}

// ------------------------------------------------------------------------------------------------ side op result
const OUTCOME = {
  success: { color: OK, title: 'ภารกิจสำเร็จ', note: 'ได้ของทั้งหมดและรางวัล' },
  withdraw: { color: AMBER, title: 'ถอนตัวแล้ว', note: 'เก็บของกลับได้ครึ่งเดียว' },
  failed: { color: RED, title: 'ภารกิจล้มเหลว', note: 'พลเรือนเสียชีวิต ไม่ได้ของกลับมา' },
  lost: { color: RED, title: 'เสียทั้งทีม', note: 'ไม่ได้ของกลับมา' },
} as const;

export function SideOpResultModal({ snap, engine }: { snap: UISnapshot; engine: GameEngine }) {
  const r = snap.lastSideOpResult;
  if (!r) return null;
  const def = opView(snap, r.id);
  const o = r.outcome === 'success' || r.outcome === 'withdraw' || r.outcome === 'failed' ? OUTCOME[r.outcome] : OUTCOME.lost;
  const loot = [...r.gained].sort((a, b) => TIER_ORDER.indexOf(b.tier) - TIER_ORDER.indexOf(a.tier));
  const people: { names: string[]; icon: IconName; color: string; text: string }[] = [
    { names: r.kia, icon: 'kills', color: RED, text: 'เสียชีวิต' },
    { names: r.wounded, icon: 'medkit', color: AMBER, text: 'บาดเจ็บ พัก 1 วัน หรือใช้ชุดปฐมพยาบาล' },
    { names: r.treated, icon: 'hp', color: OK, text: 'หน่วยแพทย์รักษาแล้ว ออกรบได้เลย' },
    // quiet: it is expected, and the next op puts it right
    { names: r.tired, icon: 'tired', color: 'var(--text-muted)', text: 'ล้า · เฝ้าฐานได้ตามปกติ พักภารกิจหน้าแล้วหาย' },
  ];
  return (
    <TacFrame size="md" z={60} label="ผลภารกิจ" tone={o.color === RED ? RED : undefined}>
      <TacBar title={def.name} sub={def.th || SIDE_OPS[r.id].th} />
      <Verdict glyph={<OpGlyph id={r.id} size={48} />} color={o.color} title={o.title} note={o.note} />
      <div className="flex-1 min-h-0 overflow-y-auto aaa-scroll">
        <TacBlock>
          <div className={`grid ${r.salvage > 0 ? 'grid-cols-3' : 'grid-cols-2'} gap-3 py-1`}>
            <TacTile icon="mods" big={r.gained.length} label="ของแต่ง" />
            {r.salvage > 0 && <TacTile icon="salvage" big={`+${r.salvage}`} label="Salvage" color={AMBER} />}
            <TacTile icon="soldier" big={r.kia.length} label="เสียทหาร" color={r.kia.length ? RED : undefined} />
          </div>
        </TacBlock>
        {r.conditions.ids.length > 0 && (
          <TacBlock title="เงื่อนไขคืนนี้">
            <ul className="flex flex-col gap-2">
              {r.conditions.ids.map((id, i) => (
                <li key={id} className="tac-left flex gap-3 text-[14px] leading-snug" style={{ ['--i' as string]: i + 3 }}>
                  <span style={{ color: AMBER }}>
                    <OpIcon name={CONDITIONS[id].icon} size={20} />
                  </span>
                  <span>
                    {CONDITIONS[id].th} <span style={{ color: 'var(--text-muted)' }}>{CONDITIONS[id].effect}</span>
                  </span>
                </li>
              ))}
              {r.conditions.pct > 0 && (
                <li className="tac-left text-[13px]" style={{ color: OK, ['--i' as string]: 5 }}>
                  ได้เพิ่ม {r.conditions.pct}%: +{r.conditions.salvage} Salvage{r.conditions.xp > 0 ? ` · +${r.conditions.xp} XP ยศ` : ''}
                </li>
              )}
            </ul>
          </TacBlock>
        )}
        {r.rewards.length > 0 && (
          <TacBlock title={r.outcome === 'success' ? 'รางวัลภารกิจ' : 'ผลที่ตามมา'}>
            <ul className="flex flex-col gap-2">
              {r.rewards.map((t, i) => (
                <li key={t} className="tac-left flex gap-3 text-[14px] leading-snug" style={{ ['--i' as string]: i + 4 }}>
                  <Icon name={r.outcome === 'success' ? 'task' : 'close'} size={18} color={r.outcome === 'success' ? OK : RED} />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </TacBlock>
        )}
        {r.event && (
          <TacBlock title="ระหว่างทาง">
            <div className="tac-left flex gap-3 text-[14px] leading-snug" style={{ ['--i' as string]: 5 }}>
              <span style={{ color: AMBER }}>
                <OpIcon name={EVENTS[r.event.id].icon} size={20} />
              </span>
              <span>
                {EVENTS[r.event.id].th} <span style={{ color: r.event.bad ? RED : 'var(--text-muted)' }}>{r.event.text}</span>
              </span>
            </div>
            {r.event.quote && (
              <div className="tac-left flex items-center gap-3 mt-3" style={{ ['--i' as string]: 6 }}>
                <img src={storyPortraitUrl(r.event.quote.speaker, r.event.quote.mood) ?? ''} alt="" className="shrink-0 w-[52px] h-[52px] object-cover object-top border" style={HAIR} />
                <span className="text-[14px] leading-snug">
                  <span style={{ color: SPEAKER_META[r.event.quote.speaker].accent }}>{SPEAKER_META[r.event.quote.speaker].name}</span> {r.event.quote.th}
                </span>
              </div>
            )}
          </TacBlock>
        )}
        {people.some((p) => p.names.length > 0) && (
          <TacBlock title="ทีม">
            <ul className="flex flex-col gap-2">
              {people
                .filter((p) => p.names.length > 0)
                .map((p, i) => (
                  <li key={p.text} className="tac-left flex gap-3 text-[13px] leading-snug" style={{ ['--i' as string]: i + 6 }}>
                    <Icon name={p.icon} size={18} color={p.color} />
                    <span>
                      {p.names.map((n) => soldierName(n).name).join(', ')} <span style={{ color: p.color }}>{p.text}</span>
                    </span>
                  </li>
                ))}
            </ul>
          </TacBlock>
        )}
        {(loot.length > 0 || r.vaultWeapon) && (
          <TacBlock title="ของที่ได้">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {r.vaultWeapon && (
                <div className="tac-drop tac-alarm col-span-2 border p-2.5 flex flex-col" style={{ borderColor: AMBER }}>
                  <WeaponCardSvg weaponId={r.vaultWeapon.baseId} optic={snap.optic} className="w-full h-[52px]" />
                  <span className="text-[13px] mt-1.5">{WEAPON_BY_ID[r.vaultWeapon.baseId]?.name}</span>
                  <span className="text-[12px]" style={{ color: AMBER }}>
                    {WEAPON_TIERS[r.vaultWeapon.tier].name} เก็บถาวรในคลังปืน
                  </span>
                </div>
              )}
              {loot.map((g, i) => {
                const a = ATTACHMENT_BY_ID[g.attachmentId];
                const t = ATTACHMENT_TIERS[g.tier];
                return (
                  <div key={i} className="tp-reveal border p-2.5" style={{ ['--i' as string]: i + 6, ...HAIR, boxShadow: `inset 0 2px 0 ${t.color}` }}>
                    {a && <PartArt def={a} className="h-[52px]" />}
                    <div className="text-[12.5px] leading-tight mt-1.5">{a?.name ?? g.attachmentId}</div>
                    <div className="text-[11.5px] mt-0.5" style={{ color: t.color }}>
                      {t.th}
                    </div>
                  </div>
                );
              })}
            </div>
          </TacBlock>
        )}
      </div>
      <Foot>
        <TacGo icon="fob" onClick={() => engine.dismissSideOpResult()} className="w-full sm:w-auto sm:min-w-[260px]">
          {snap.pendingAirdrop?.mission ? 'ไปเลือกรางวัล' : 'กลับฐาน'}
        </TacGo>
      </Foot>
    </TacFrame>
  );
}
