import React, { type ReactNode } from 'react';
import { CLASS_STYLE, ECONOMY, RANKS, SPECIALIST_FROM, classSkillsFor, hasClassSkill, type SoldierClassId } from '../config/balance';
import {
  AMMO,
  MEDIC,
  MEDKIT,
  MINES,
  SPECIALIST_ORDER,
  SPECIALIST_RULES,
  TURRETS,
  TURRET_ORDER,
  specialistMinLevel,
  specialistUnlock,
  type MineTier,
} from '../config/fob';
import { GRENADES, type GameEngine } from '../game/engine';
import type { UISnapshot } from '../game/types';
import { ClassIcon } from '../art/classIcon';
import { OperatorPortraitSvg } from '../art/tacticalSvg';
import { Icon, type IconName } from '../art/uiIcons';
import { CLASS_TH } from './armory/gunStats';
import { soldierName } from './hud/soldierName';
import { HAIR, TacAlt, TacBuy, TacHead } from './Tac';

const RED = 'var(--signal-danger)';

/** one consumable: how many are left, what it is for, buy one more */
function Supply({
  icon,
  name,
  use,
  value,
  cap,
  pips,
  low,
  get,
  price,
  why,
  onBuy,
  children,
  index,
}: {
  icon: IconName;
  name: string;
  use: string;
  value: ReactNode;
  cap?: ReactNode;
  /** filled / total, 0..1 */
  pips: number;
  low?: boolean;
  get: string;
  price: number;
  why: string | null;
  onBuy: () => void;
  children?: ReactNode;
  index: number;
}) {
  return (
    <div className="tp-item tp-reveal p-3 flex flex-col gap-2" style={{ ['--i' as string]: index }}>
      <div className="flex items-start gap-3">
        <Icon name={icon} size={30} strokeWidth={1.25} color={low ? RED : 'var(--text-main)'} />
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] leading-tight">{name}</div>
          <div className="text-[12px] leading-snug mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {use}
          </div>
        </div>
        <div className="shrink-0 tp-num text-[26px]" style={low ? { color: RED } : undefined}>
          {value}
          {cap !== undefined && (
            <span className="text-[13px]" style={{ color: 'var(--text-dim)' }}>
              /{cap}
            </span>
          )}
        </div>
      </div>
      <div className="h-[4px]" style={{ background: 'rgba(255,255,255,0.1)' }}>
        <div className="tac-grow tac-slide h-full" style={{ width: `${Math.max(0, Math.min(1, pips)) * 100}%`, background: low ? RED : 'var(--text-main)' }} />
      </div>
      {children}
      <TacBuy quiet get={get} price={price} unit="salvage" why={why} disabled={!!why} onClick={onBuy} className="mt-auto w-full" />
    </div>
  );
}

const NADE_USE = { frag: 'ฆ่าเป็นวง', flash: 'หยุดฝูงชั่วครู่', stun: 'ทำให้ช้าลง', flare: 'ส่องพื้นที่มืด', molotov: 'เผาพื้น' } as const;
const NADE_ICON = { frag: 'grenade', flash: 'flash', stun: 'cloud', flare: 'flare', molotov: 'molotov' } as const;

/** FOB page: everything that runs out, as one row of tiles */
export const SupplyBoard: React.FC<{ snap: UISnapshot; engine: GameEngine }> = ({ snap, engine }) => {
  const busy = engine.sideOp ? 'ซื้อไม่ได้ระหว่างภารกิจ' : null;
  const poor = (c: number) => (snap.scrap < c ? `Salvage ขาด ${c - snap.scrap}` : null);
  const wounded = snap.sideOp ? [] : snap.operators.filter((o) => o.wounded);
  const repairCost = ECONOMY.repairCost(snap.wave);
  const hp = snap.baseHp / Math.max(1, snap.baseMaxHp);
  const left = ECONOMY.MAX_REPAIRS_PER_WAVE - snap.repairsThisWave;
  return (
    <section className="mt-5">
      <div className="text-[15px] mb-2">เสบียง</div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
        <Supply
          index={0}
          icon="fob"
          name="ซ่อมฐาน"
          use={`ซ่อมได้อีก ${Math.max(0, left)} ครั้งวันนี้`}
          value={`${Math.round(hp * 100)}%`}
          pips={hp}
          low={hp < 0.4}
          get={`ซ่อม +${ECONOMY.REPAIR_HP}`}
          price={repairCost}
          why={snap.phase !== 'PREP' ? 'ซ่อมได้ช่วงพัก' : hp >= 1 ? 'ฐานเต็มแล้ว' : left <= 0 ? 'ครบแล้ววันนี้' : poor(repairCost)}
          onBuy={() => engine.repairFob()}
        />
        <Supply
          index={1}
          icon="slot-magazine"
          name="แม็กกระสุน"
          use={`ใช้ทุกครั้งที่รีโหลด หมดแล้วรีโหลดช้า ${AMMO.DRY_RELOAD_MULT} เท่า จบวันได้ฟรี ${AMMO.WAVE_RESUPPLY}`}
          value={Math.floor(snap.ammoStock)}
          cap={snap.ammoCap}
          pips={snap.ammoStock / Math.max(1, snap.ammoCap)}
          low={snap.ammoStock < 6}
          get={`ซื้อ +${AMMO.CRATE_MAGS}`}
          price={AMMO.CRATE_COST}
          why={busy ?? (snap.ammoStock >= snap.ammoCap - 0.01 ? 'คลังเต็ม' : poor(AMMO.CRATE_COST))}
          onBuy={() => engine.buyAmmo()}
        />
        <Supply
          index={2}
          icon="medkit"
          name="ชุดปฐมพยาบาล"
          use={`ในภารกิจกด X ฟื้น ${MEDKIT.HEAL} HP พกได้ ${MEDKIT.PER_OP} ชุด`}
          value={snap.medkits}
          cap={MEDKIT.CAP}
          pips={snap.medkits / MEDKIT.CAP}
          get="ซื้อ +1"
          price={MEDKIT.COST}
          why={busy ?? (snap.medkits >= MEDKIT.CAP ? 'คลังเต็ม' : poor(MEDKIT.COST))}
          onBuy={() => engine.buyMedkit()}
        >
          {wounded.map((o) => (
            <TacAlt key={o.id} icon="medkit" color="var(--signal-ok)" onClick={() => engine.useMedkit(o.id)} disabled={!!engine.medkitBlock(o.id)}>
              รักษา {soldierName(o.callsign).short}
            </TacAlt>
          ))}
        </Supply>
        {(['frag', 'flash', 'stun', 'flare', 'molotov'] as const).map((t, i) => (
          <Supply
            key={t}
            index={i + 3}
            icon={NADE_ICON[t]}
            name={GRENADES[t].th}
            use={NADE_USE[t]}
            value={snap.grenades[t]}
            cap={snap.grenadeCap}
            pips={snap.grenades[t] / Math.max(1, snap.grenadeCap)}
            get="ซื้อ +1"
            price={GRENADES[t].cost}
            why={busy ?? (snap.grenades[t] >= snap.grenadeCap ? 'คลังเต็ม' : poor(GRENADES[t].cost))}
            onBuy={() => engine.buyGrenade(t)}
          />
        ))}
      </div>
    </section>
  );
};

const JOB: Partial<Record<SoldierClassId, string>> = {
  MEDIC: 'วิ่งไปทำแผลให้เพื่อนเองในภารกิจ ไม่เปลืองชุดปฐมพยาบาล',
  ENGINEER: 'สร้างป้อมปืนอัตโนมัติให้ฐาน',
  DEMO: 'วางกับระเบิดในสนาม ถือได้แค่ปืนพกกับปืนกลมือ',
};

/** Late-game specialists: one column each — what they do, who can train, and their work */
export const SpecialistPanel: React.FC<{ snap: UISnapshot; engine: GameEngine }> = ({ snap, engine }) => (
  <>
    <TacHead title="หน่วยพิเศษ" note={`ฝึกทหารที่ยศถึงให้เป็นหน่วยพิเศษ ใช้ ${SPECIALIST_RULES.RETRAIN_COST} Salvage ต่อคน เปลี่ยนกลับไม่ได้`} />
    <div className="grid grid-cols-1 lg:grid-cols-3 short:grid-cols-3 gap-3 items-start">
      {SPECIALIST_ORDER.map((cls, i) => {
        const locked = snap.wave < specialistUnlock(cls);
        const from = SPECIALIST_FROM[cls]!;
        const accent = CLASS_STYLE[cls].accent;
        const mine = snap.operators.filter((o) => o.unitClass === cls);
        const pool = snap.operators.filter((o) => o.unitClass === from);
        return (
          <section key={cls} className="border tp-reveal" style={{ ['--i' as string]: i, ...HAIR, boxShadow: `inset 0 2px 0 ${locked ? 'var(--border-strong)' : accent}` }} aria-label={CLASS_TH[cls]}>
            <div className="p-4 border-b" style={HAIR}>
              <div className="flex items-center gap-3">
                <span style={{ opacity: locked ? 0.45 : 1 }}>
                  <ClassIcon cls={cls} size={46} />
                </span>
                <div className="min-w-0">
                  <div className="text-[18px] leading-tight">{CLASS_TH[cls]}</div>
                  <div className="text-[12px] mt-0.5 flex items-center gap-1.5" style={{ color: locked ? 'var(--signal-amber)' : 'var(--text-muted)' }}>
                    {locked ? (
                      <>
                        <Icon name="lock" size={13} /> {engine.unlockText(specialistUnlock(cls))}
                      </>
                    ) : (
                      <>
                        ฝึกจาก <ClassIcon cls={from} size={14} /> {CLASS_TH[from]} ยศ {RANKS[specialistMinLevel(cls) - 1].code}
                      </>
                    )}
                  </div>
                </div>
              </div>
              <div className="text-[13px] mt-3 leading-snug">{JOB[cls]}</div>
              <ul className="mt-3 flex flex-col gap-1.5 text-[12px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                {classSkillsFor(cls).map((s) => (
                  <li key={s.id} className="flex gap-2">
                    <span className="shrink-0 w-[34px] tabular-nums" style={{ color: locked ? undefined : accent }}>
                      LV {s.level}
                    </span>
                    <span>{s.th}</span>
                  </li>
                ))}
              </ul>
            </div>

            {!locked && (
              <div className="p-3 flex flex-col gap-2">
                {pool.length === 0 && mine.length === 0 && (
                  <div className="text-[12.5px] py-1" style={{ color: 'var(--text-muted)' }}>
                    ยังไม่มี{CLASS_TH[from]}ในทีม
                  </div>
                )}
                {pool.map((op) => {
                  const block = engine.retrainBlock(op.id, cls);
                  return (
                    <SoldierRow key={op.id} op={op} snap={snap}>
                      <TacBuy get="ฝึก" price={SPECIALIST_RULES.RETRAIN_COST} unit="salvage" why={block} disabled={!!block} onClick={() => engine.retrainSpecialist(op.id, cls)} />
                    </SoldierRow>
                  );
                })}
                {mine.map((op) => (
                  <React.Fragment key={op.id}>
                    <SoldierRow op={op} snap={snap}>
                      <span className="text-[12px]" style={{ color: op.wounded ? RED : 'var(--signal-ok)' }}>
                        {op.wounded ? 'บาดเจ็บ' : cls === 'ENGINEER' && op.build ? `อีก ${op.build.wavesLeft} วัน` : 'พร้อม'}
                      </span>
                    </SoldierRow>
                    {cls === 'MEDIC' && (
                      <div className="text-[12px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                        ทำแผลได้ {MEDIC.CHARGES} ครั้งต่อภารกิจ ครั้งละ {MEDIC.HEAL} HP
                        {hasClassSkill(op, 'aid_station') ? ' และรักษาคนบาดเจ็บฟรีหลังภารกิจ' : ' ถึง LV 5 จะรักษาคนบาดเจ็บฟรีหลังภารกิจ'}
                      </div>
                    )}
                    {cls === 'ENGINEER' &&
                      (op.build ? (
                        <div className="text-[12.5px]" style={{ color: accent }}>
                          กำลังสร้าง{TURRETS[op.build.turret].th}
                        </div>
                      ) : (
                        TURRET_ORDER.map((id) => {
                          const t = TURRETS[id];
                          const why = snap.phase !== 'PREP' ? 'สร้างได้ช่วงพัก' : snap.scrap < t.cost ? 'Salvage ไม่พอ' : null;
                          return <Job key={id} title={t.th} note={`${t.desc} · ยิงไกล ${t.range} ม. · ใช้ ${t.waves} วัน`} price={t.cost} why={why} get="สร้าง" onGo={() => engine.startTurretBuild(op.id, id)} />;
                        })
                      ))}
                  </React.Fragment>
                ))}
                {cls === 'ENGINEER' && snap.turrets.length > 0 && (
                  <>
                    <div className="text-[12.5px] mt-1">
                      ป้อมที่ตั้งอยู่ {snap.turrets.length}/{SPECIALIST_RULES.MAX_TURRETS}
                    </div>
                    {snap.turrets.map((t) => (
                      <div key={t.id} className="flex items-center justify-between gap-2 text-[12.5px]">
                        {TURRETS[t.type].th}
                        <TacAlt icon="dismantle" onClick={() => engine.dismantleTurret(t.id)} disabled={snap.phase !== 'PREP'}>
                          รื้อ ได้คืน {Math.round(TURRETS[t.type].cost * 0.4)}
                        </TacAlt>
                      </div>
                    ))}
                  </>
                )}
                {cls === 'DEMO' && mine.length > 0 && (
                  <>
                    <div className="text-[12.5px] mt-1">
                      กับระเบิดในสนาม {snap.mines.length}/{snap.mineCap} · เลือกแล้วแตะพื้นเพื่อวาง
                    </div>
                    {([1, 2, 3] as MineTier[]).map((tier) => {
                      const m = MINES[tier];
                      const why = snap.mines.length >= snap.mineCap ? 'วางครบแล้ว' : snap.scrap < m.cost ? 'Salvage ไม่พอ' : null;
                      return <Job key={tier} title={m.th} note={`ดาเมจ ${m.dmg} · รัศมี ${m.radius} ม.`} price={m.cost} why={why} get="เลือก" onGo={() => engine.armMine(tier)} />;
                    })}
                  </>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  </>
);

function SoldierRow({ op, snap, children }: { op: UISnapshot['operators'][number]; snap: UISnapshot; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2.5 border pr-2" style={HAIR}>
      <OperatorPortraitSvg seed={op.portraitSeed} level={op.level} unitClass={op.unitClass} optic={snap.optic} className="w-[40px] h-[46px]" />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block text-[13px] truncate">{soldierName(op.callsign).name}</span>
        <span className="block text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
          LV {op.level}
        </span>
      </span>
      {children}
    </div>
  );
}

function Job({ title, note, price, why, get, onGo }: { title: string; note: string; price: number; why: string | null; get: string; onGo: () => void }) {
  return (
    <div className="flex items-center gap-3 border px-3 py-2" style={HAIR}>
      <span className="min-w-0 flex-1 leading-snug">
        <span className="block text-[13px]">{title}</span>
        <span className="block text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
          {note}
        </span>
      </span>
      <TacBuy get={get} price={price} unit="salvage" why={why} disabled={!!why} onClick={onGo} />
    </div>
  );
}
