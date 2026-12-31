import { useState } from 'react';
import { CLASSES, CLASS_STYLE, OFF_CLASS_PENALTY, SOLDIER_PERKS, WEAPON_BY_ID, classSkillsFor, type SoldierClassDef, type SoldierClassId, type SoldierPerkId, type WeaponCategory } from '../config/balance';
import { ClassIcon } from '../art/classIcon';
import { OperatorPortraitSvg, WeaponCardSvg } from '../art/tacticalSvg';
import { Icon, type IconName } from '../art/uiIcons';
import { getRankDef } from '../game/combat';
import type { GameEngine } from '../game/engine';
import type { UISnapshot } from '../game/types';
import { CAT_TH, CLASS_TH } from './armory/gunStats';
import { soldierName } from './hud/soldierName';
import { AMBER, HAIR, OK, TacBar, TacFrame, TacGo } from './Tac';

const PICKS: SoldierClassId[] = ['RIFLEMAN', 'MARKSMAN', 'GUNNER', 'BREACHER'];
/** the gun drawn for a weapon family */
const SAMPLE: Record<WeaponCategory, string> = { AR: 'M4', SMG: 'MP5', SNIPER: 'SR25', LMG: 'M249', SHOTGUN: 'M870', HANDGUN: 'G19', LAUNCHER: 'M79' };
const PERK_CARD: Record<SoldierPerkId, { icon: IconName; big: string; th: string }> = {
  deadeye: { icon: 'kills', big: '+8%', th: 'โอกาสยิงเข้าหัว' },
  trigger_discipline: { icon: 'rapid', big: '−25%', th: 'เวลาพักระหว่างชุดยิง' },
  vulnerability_scan: { icon: 'signal', big: '+8%', th: 'ทั้งทีมยิงเป้าที่คนนี้ยิงโดนแรงขึ้น 3 วิ' },
  sleight_of_hand: { icon: 'slot-magazine', big: '−20%', th: 'เวลาเปลี่ยนแม็ก' },
};

function bonuses(c: SoldierClassDef): [IconName, string, string][] {
  const out: [IconName, string, string][] = [];
  if (c.accPp) out.push(['hit', 'แม่นยำ', `+${c.accPp}`]);
  if (c.rpmBonusPct) out.push(['rapid', 'ยิงเร็ว', `+${c.rpmBonusPct}%`]);
  if (c.rangeBonusPct) out.push(['range', 'ระยะ', `+${c.rangeBonusPct}%`]);
  if (c.critPct) out.push(['kills', 'ยิงเข้าหัว', `+${c.critPct}%`]);
  if (c.penBonus) out.push(['pen', 'เจาะเกราะ', `+${c.penBonus}`]);
  if (c.reloadModPct) out.push(['slot-magazine', 'เวลารีโหลด', `${c.reloadModPct}%`]);
  if (c.runnerSlowPct) out.push(['wave', 'ตัววิ่งช้าลง', `${Math.abs(c.runnerSlowPct)}%`]);
  return out.slice(0, 3);
}

/** a soldier ranked up: pick a line of work (once, for good) or one perk of three */
export function PromotionModal({ snap, engine }: { snap: UISnapshot; engine: GameEngine }) {
  const modal = snap.pendingPromotionModal;
  const op = modal && snap.operators.find((o) => o.id === modal.operatorId);
  if (!modal || !op) return null;
  // a new soldier or a new kind of pick starts with nothing chosen
  return <Promotion key={`${op.id}-${modal.mode}-${op.level}`} snap={snap} engine={engine} />;
}

function Promotion({ snap, engine }: { snap: UISnapshot; engine: GameEngine }) {
  const modal = snap.pendingPromotionModal!;
  const op = snap.operators.find((o) => o.id === modal.operatorId)!;
  const [cls, setCls] = useState<SoldierClassId | null>(null);
  const [perk, setPerk] = useState<SoldierPerkId | null>(null);
  const rank = getRankDef(op.level);
  const name = soldierName(op.callsign).name;
  const isClass = modal.mode === 'CLASS';
  const gun = op.weapon ? WEAPON_BY_ID[op.weapon.baseId] : null;

  return (
    <TacFrame size="lg" z={50} label="เลื่อนยศ">
      <TacBar back="ไว้ทีหลัง" onBack={() => engine.dismissPromotionModal()} title="Promotion" sub="เลื่อนยศทหาร" />
      <div className="flex-1 min-h-0 overflow-y-auto aaa-scroll px-3 sm:px-5 py-4 short:py-2">
        <div className="flex items-center gap-4 mb-4 short:mb-2">
          <OperatorPortraitSvg seed={op.portraitSeed} level={op.level} unitClass={op.unitClass} optic={snap.optic} className="tac-lock w-[64px] h-[76px] short:w-[38px] short:h-[45px] shrink-0" />
          <div className="min-w-0">
            <div className="tp-display tac-stamp text-[26px] short:text-[19px] !leading-[1.2]">
              {name} <span style={{ color: AMBER }}>ขึ้นเป็น {rank.code}</span>
            </div>
            <div className="text-[13px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {isClass ? 'เลือกสายที่จะฝึก เลือกได้ครั้งเดียว' : 'เลือกความสามารถ 1 อย่าง ติดตัวตลอด'}
              <span className="short:hidden"> · กด "ไว้ทีหลัง" ได้ แล้วค่อยเลือกจากการ์ดทหารคนนี้</span>
            </div>
            {!isClass && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-[14px]">
                <span className="inline-flex items-center gap-1.5" style={{ color: CLASS_STYLE[op.unitClass].accent }}>
                  <ClassIcon cls={op.unitClass} size={20} /> สาย{CLASS_TH[op.unitClass]}
                </span>
                <span className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
                  ถนัด {CLASSES[op.unitClass].proficient.map((w) => CAT_TH[w]).join(' ')}
                  {gun ? ` · ถือ ${gun.name}` : ''}
                </span>
              </div>
            )}
          </div>
        </div>

        {isClass ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 short:grid-cols-4 gap-2">
              {PICKS.map((k, i) => {
                const c = CLASSES[k];
                const accent = CLASS_STYLE[k].accent;
                const on = cls === k;
                const skills = classSkillsFor(k);
                const first = skills.find((s) => s.level <= 2);
                return (
                  <button key={k} type="button" aria-pressed={on} onClick={() => setCls(k)} className="tp-item tp-reveal flex flex-col p-3 short:p-2" style={{ ['--i' as string]: i, borderColor: on ? AMBER : undefined, background: on ? 'var(--signal-amber-bg)' : undefined, boxShadow: `inset 0 3px 0 ${accent}` }}>
                    <span className="flex items-center gap-2.5 short:gap-1.5">
                      <ClassIcon cls={k} size={36} className="short:w-6 short:h-6" />
                      <span className="leading-tight">
                        <span className="block text-[18px] short:text-[14px]">{CLASS_TH[k]}</span>
                        <span className="block text-[11.5px]" style={{ color: 'var(--text-dim)' }}>
                          {c.name}
                        </span>
                      </span>
                    </span>
                    <span className="grid grid-cols-2 gap-1.5 mt-3">
                      {c.proficient.slice(0, 2).map((w) => (
                        <span key={w} className="border px-1.5 pt-1.5 pb-1 text-center" style={HAIR}>
                          <WeaponCardSvg weaponId={SAMPLE[w]} optic={snap.optic} className="w-full h-[34px]" />
                          <span className="block text-[12px] mt-1">{CAT_TH[w]}</span>
                        </span>
                      ))}
                    </span>
                    <span className="mt-3 flex flex-col gap-1.5">
                      {bonuses(c).map(([icon, th, v]) => (
                        <span key={th} className="flex items-center gap-2 text-[13px]">
                          <Icon name={icon} size={16} color="var(--text-muted)" />
                          <span className="flex-1">{th}</span>
                          <span className="tabular-nums" style={{ color: OK }}>
                            {v}
                          </span>
                        </span>
                      ))}
                    </span>
                    {first && (
                      <span className="mt-3 pt-2.5 border-t text-[12.5px] leading-snug" style={HAIR}>
                        <span className="block text-[11.5px] mb-0.5" style={{ color: accent }}>
                          ทักษะแรก
                        </span>
                        {first.th}
                      </span>
                    )}
                    <span className="block mt-auto pt-2 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                      อีก {skills.length - 1} ทักษะเมื่อเลื่อนยศ
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mt-3 text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
              ถือปืนผิดสาย แม่นลด {Math.abs(OFF_CLASS_PENALTY.accPp)} และรีโหลดช้าลง {OFF_CLASS_PENALTY.reloadModPct}%
            </div>
          </>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(modal.perkChoices ?? []).map((pid, i) => {
              const p = SOLDIER_PERKS.find((x) => x.id === pid);
              if (!p) return null;
              const c = PERK_CARD[pid];
              const on = perk === pid;
              return (
                <button key={pid} type="button" aria-pressed={on} onClick={() => setPerk(pid)} className="tp-item tp-reveal p-4 flex sm:flex-col items-center gap-4 sm:gap-2 sm:!text-center" style={{ ['--i' as string]: i, borderColor: on ? AMBER : undefined, background: on ? 'var(--signal-amber-bg)' : undefined }}>
                  <Icon name={c.icon} size={52} strokeWidth={1.1} color={on ? AMBER : 'var(--text-main)'} className="sm:my-3 short:my-0" />
                  <span className="min-w-0 sm:w-full">
                    <span className="block tp-num text-[34px] leading-none" style={{ color: OK }}>
                      {c.big}
                    </span>
                    <span className="block text-[13.5px] mt-1.5 leading-snug">{c.th}</span>
                    <span className="block text-[12px] mt-1.5" style={{ color: 'var(--text-muted)' }}>
                      {p.thaiName}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
      <footer className="shrink-0 border-t px-3 sm:px-5 py-3 short:py-1 flex justify-end" style={HAIR}>
        {isClass ? (
          <TacGo icon="perk" disabled={!cls} onClick={() => cls && engine.selectOperatorClass(op.id, cls)} className="w-full sm:w-auto sm:min-w-[260px]">
            {cls ? `ฝึกเป็น${CLASS_TH[cls]}` : 'แตะเลือกสายก่อน'}
          </TacGo>
        ) : (
          <TacGo icon="perk" disabled={!perk} onClick={() => perk && engine.selectOperatorPerk(op.id, perk)} className="w-full sm:w-auto sm:min-w-[260px]">
            {perk ? 'รับความสามารถนี้' : 'แตะเลือก 1 อย่าง'}
          </TacGo>
        )}
      </footer>
    </TacFrame>
  );
}
