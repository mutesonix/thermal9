import React from 'react';
import { CLASSES, CLASS_STYLE, RANKS, SPECIALIST_FROM, classSkillsFor, hasClassSkill, type SoldierClassId } from '../config/balance';
import {
  AMMO,
  FOB_UPGRADES,
  FOB_UPGRADE_ORDER,
  MEDIC,
  MEDKIT,
  MINES,
  SPECIALIST_ORDER,
  SPECIALIST_RULES,
  TURRETS,
  TURRET_ORDER,
  fobNextCost,
  fobValue,
  specialistMinLevel,
  specialistUnlock,
  type MineTier,
} from '../config/fob';
import type { GameEngine } from '../game/engine';
import type { UISnapshot } from '../game/types';
import { ClassIcon } from '../art/classIcon';
import { Icon } from '../art/uiIcons';

/** FOB upgrades (barracks / ammo bunker / ordnance locker) + the ammo crate */
export const FobLogistics: React.FC<{ snap: UISnapshot; engine: GameEngine }> = ({ snap, engine }) => {
  const ammoPct = Math.min(100, (snap.ammoStock / Math.max(1, snap.ammoCap)) * 100);
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {FOB_UPGRADE_ORDER.map((id, i) => {
          const def = FOB_UPGRADES[id];
          const lv = snap.fobLevels[id];
          const cost = fobNextCost(id, lv);
          const now = fobValue(id, lv);
          const next = cost !== null ? fobValue(id, lv + 1) : null;
          return (
            <button
              key={id}
              onClick={() => engine.upgradeFob(id)}
              disabled={cost === null || snap.scrap < cost}
              className="tp-item tp-reveal p-3 flex flex-col gap-1 text-left"
              style={{ ['--i' as string]: i }}
            >
              <span className="tp-label">{def.name}</span>
              <span className="flex items-baseline gap-2">
                <span className="tp-num text-[36px]">LV{lv}</span>
                <span className="text-[13px]">
                  {now} {def.unit}
                  {next !== null && <span style={{ color: 'var(--text-dim)' }}> → {next}</span>}
                </span>
              </span>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {def.th}
              </span>
              <span className="text-[11px] tracking-[0.1em]">{cost === null ? 'MAX LEVEL' : `UPGRADE · ${cost} SALVAGE`}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-2 tp-item p-3 flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[180px]">
          <div className="tp-label">Ammunition · แม็กสำรองของทั้งหมู่</div>
          <div className="flex items-baseline gap-2">
            <span className="tp-num text-[32px]" style={{ color: snap.ammoStock < 6 ? 'var(--accent-crimson)' : undefined }}>
              {Math.floor(snap.ammoStock)}
            </span>
            <span className="text-[13px]" style={{ color: 'var(--text-dim)' }}>
              / {snap.ammoCap} แม็ก
            </span>
          </div>
          <div className="tp-bar mt-1">
            <i style={{ width: `${ammoPct}%`, background: snap.ammoStock < 6 ? 'var(--accent-crimson)' : undefined }} />
          </div>
          <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
            ทุกการรีโหลดใช้แม็กจากคลัง (LMG 2 · Rifle 1 · SMG ¾ · Pistol ½) · จบวันได้ฟรี +{AMMO.WAVE_RESUPPLY} · หมดคลัง = รีโหลดช้าลง ×
            {AMMO.DRY_RELOAD_MULT}
          </div>
        </div>
        <button
          onClick={() => engine.buyAmmo()}
          disabled={snap.scrap < AMMO.CRATE_COST || snap.ammoStock >= snap.ammoCap - 0.01 || !!engine.sideOp}
          className="c2-btn-amber px-4 py-2 text-[12px] tracking-[0.1em] disabled:opacity-35"
        >
          {snap.ammoStock >= snap.ammoCap - 0.01 ? 'BUNKER FULL' : `+${AMMO.CRATE_MAGS} MAGS · ${AMMO.CRATE_COST} SALVAGE`}
        </button>
      </div>

      <MedkitStore snap={snap} engine={engine} />
    </>
  );
};

/** Medkits: bought from day 1, used on side ops or to get a wounded soldier back on the line */
const MedkitStore: React.FC<{ snap: UISnapshot; engine: GameEngine }> = ({ snap, engine }) => {
  const wounded = snap.sideOp ? [] : snap.operators.filter((o) => o.wounded);
  return (
    <div className="mt-2 tp-item p-3 flex flex-wrap items-center gap-3">
      <Icon name="medkit" size={34} color="var(--signal-ok)" strokeWidth={1.3} />
      <div className="flex-1 min-w-[180px]">
        <div className="tp-label">Medkit · ชุดปฐมพยาบาล</div>
        <div className="flex items-baseline gap-2">
          <span className="tp-num text-[32px]">{snap.medkits}</span>
          <span className="text-[13px]" style={{ color: 'var(--text-dim)' }}>
            / {MEDKIT.CAP} ชุด
          </span>
        </div>
        <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
          ในภารกิจ: กด X หรือปุ่มบนการ์ดทหาร ฟื้น +{MEDKIT.HEAL} HP ใน {MEDKIT.TIME} วิ (ยิงไม่ได้ระหว่างทำแผล) พกได้ {MEDKIT.PER_OP} ชุดต่อภารกิจ · ที่ฐาน: คนบาดเจ็บหายทันที ไม่ต้องพัก
        </div>
        {wounded.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-2">
            {wounded.map((o) => (
              <button key={o.id} onClick={() => engine.useMedkit(o.id)} disabled={!!engine.medkitBlock(o.id)} className="tp-chip disabled:opacity-35" style={{ color: 'var(--signal-ok)' }}>
                รักษา {o.callsign}
              </button>
            ))}
          </div>
        )}
      </div>
      <button
        onClick={() => engine.buyMedkit()}
        disabled={snap.scrap < MEDKIT.COST || snap.medkits >= MEDKIT.CAP || !!engine.sideOp}
        className="c2-btn-amber px-4 py-2 text-[12px] tracking-[0.1em] disabled:opacity-35"
      >
        {snap.medkits >= MEDKIT.CAP ? 'STORE FULL' : `+1 MEDKIT · ${MEDKIT.COST} SALVAGE`}
      </button>
    </div>
  );
};

/** Late-game specialists: retraining, engineer turret builds, demo minefield */
export const SpecialistPanel: React.FC<{ snap: UISnapshot; engine: GameEngine }> = ({ snap, engine }) => {
  const isLocked = (cls: SoldierClassId) => snap.wave < specialistUnlock(cls);
  const engineers = snap.operators.filter((o) => o.unitClass === 'ENGINEER');
  const demos = snap.operators.filter((o) => o.unitClass === 'DEMO');
  const medics = snap.operators.filter((o) => o.unitClass === 'MEDIC');
  const targetOf = (from: SoldierClassId) => SPECIALIST_ORDER.find((cls) => SPECIALIST_FROM[cls] === from);
  const candidates = snap.operators.filter((o) => {
    const to = targetOf(o.unitClass);
    return !!to && !isLocked(to);
  });

  return (
    <div className="mt-5">
      <div className="tp-label mb-1.5">
        Specialists · หน่วยพิเศษ
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {SPECIALIST_ORDER.map((cls) => (
          <div key={cls} className="tp-item p-3" style={{ boxShadow: `inset 0 2px 0 ${CLASS_STYLE[cls].accent}`, opacity: isLocked(cls) ? 0.6 : 1 }}>
            <div className="flex items-center gap-2">
              <ClassIcon cls={cls} size={20} />
              <span className="text-[13px] font-bold" style={{ color: CLASS_STYLE[cls].accent }}>
                {CLASSES[cls].name}
              </span>
            </div>
            <div className="text-[11px] mt-1 flex items-center gap-1">
              {isLocked(cls) && <Icon name="lock" size={11} />}
              {isLocked(cls) ? engine.unlockText(specialistUnlock(cls)) : `ฝึกจาก ${CLASSES[SPECIALIST_FROM[cls]!].name} ยศ ${RANKS[specialistMinLevel(cls) - 1].code}+`}
            </div>
            <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
              {CLASSES[cls].thaiName} · {CLASSES[cls].desc}
            </div>
            <ul className="text-[11px] mt-1.5 space-y-0.5">
              {classSkillsFor(cls).map((s) => (
                <li key={s.id}>
                  <span style={{ color: CLASS_STYLE[cls].accent }}>LV{s.level} {s.name}</span>{' '}
                  <span style={{ color: 'var(--text-muted)' }}>{s.th}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {candidates.length > 0 && (
        <div className="mt-2 tp-item p-3">
          <div className="tp-label mb-1">
            Retrain · ฝึกเป็นหน่วยพิเศษ · {SPECIALIST_RULES.RETRAIN_COST} SALVAGE
          </div>
          <div className="flex flex-col gap-1.5">
            {candidates.map((op) => {
              const to = targetOf(op.unitClass)!;
              const block = engine.retrainBlock(op.id, to);
              return (
                <div key={op.id} className="flex items-center gap-2 text-[12px]">
                  <ClassIcon cls={op.unitClass} size={14} />
                  <span className="flex-1 truncate">
                    {op.callsign} · LV{op.level}
                  </span>
                  <button
                    onClick={() => engine.retrainSpecialist(op.id, to)}
                    disabled={!!block}
                    className="tp-chip disabled:opacity-35"
                    title={block ?? ''}
                    style={{ color: CLASS_STYLE[to].accent }}
                  >
                    {block ?? `→ ${CLASSES[to].name}`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {medics.length > 0 && (
        <div className="mt-2 tp-item p-3">
          <div className="tp-label mb-1">Medics · หน่วยแพทย์ (พาไปภารกิจเพื่อให้ทำแผลให้ทีม)</div>
          {medics.map((op) => (
            <div key={op.id} className="text-[12px]" style={{ color: CLASS_STYLE.MEDIC.accent }}>
              {op.callsign} · {op.wounded ? 'บาดเจ็บ' : 'พร้อม'}
              <span style={{ color: 'var(--text-muted)' }}>
                {' '}
                · ทำแผลได้ {MEDIC.CHARGES} ครั้งต่อภารกิจ (+{MEDIC.HEAL} HP) · {hasClassSkill(op, 'aid_station') ? 'รักษาคนบาดเจ็บฟรีหลังภารกิจ' : 'ถึง LV.5 จะรักษาคนบาดเจ็บฟรีหลังภารกิจ'}
              </span>
            </div>
          ))}
        </div>
      )}

      {engineers.length > 0 && (
        <div className="mt-2 tp-item p-3">
          <div className="tp-label mb-1">
            Turrets · ป้อมปืน {snap.turrets.length}/{SPECIALIST_RULES.MAX_TURRETS} (สร้างเสร็จหลังเคลียร์วัน)
          </div>
          {engineers.map((op) => (
            <div key={op.id} className="mb-2">
              <div className="text-[12px] mb-1" style={{ color: CLASS_STYLE.ENGINEER.accent }}>
                {op.callsign}
                {op.build ? ` · กำลังสร้าง ${TURRETS[op.build.turret].name} — อีก ${op.build.wavesLeft} วัน` : ' · ว่าง'}
              </div>
              {!op.build && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                  {TURRET_ORDER.map((id) => {
                    const t = TURRETS[id];
                    return (
                      <button
                        key={id}
                        onClick={() => engine.startTurretBuild(op.id, id)}
                        disabled={snap.scrap < t.cost || snap.phase !== 'PREP'}
                        className="tp-item p-2 text-left flex flex-col gap-0.5 disabled:opacity-40"
                      >
                        <span className="text-[12px] font-bold">{t.name}</span>
                        <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {t.th} · {t.desc}
                        </span>
                        <span className="text-[10px]">
                          DMG {t.dmg} · {t.rpm} RPM · {t.range} ม.
                        </span>
                        <span className="text-[11px] tracking-[0.08em]">
                          {t.waves} DAY · {t.cost} SALVAGE
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
          {snap.turrets.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-1">
              {snap.turrets.map((t) => (
                <button key={t.id} onClick={() => engine.dismantleTurret(t.id)} disabled={snap.phase !== 'PREP'} className="tp-chip disabled:opacity-35">
                  {TURRETS[t.type].name} · ⌫ รื้อ (+{Math.round(TURRETS[t.type].cost * 0.4)})
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {demos.length > 0 && (
        <div className="mt-2 tp-item p-3">
          <div className="tp-label mb-1">
            Minefield · กับระเบิด {snap.mines.length}/{snap.mineCap} · กดเลือกแล้วแตะบนสนามเพื่อวาง
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
            {([1, 2, 3] as MineTier[]).map((tier) => {
              const m = MINES[tier];
              return (
                <button
                  key={tier}
                  onClick={() => engine.armMine(tier)}
                  disabled={snap.scrap < m.cost || snap.mines.length >= snap.mineCap}
                  className="tp-item p-2 text-left flex flex-col gap-0.5 disabled:opacity-40"
                >
                  <span className="text-[12px] font-bold">
                    T{tier} · {m.name}
                  </span>
                  <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {m.th} · DMG {m.dmg} · รัศมี {m.radius} ม.
                  </span>
                  <span className="text-[11px] tracking-[0.08em]">{m.cost} SALVAGE</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
