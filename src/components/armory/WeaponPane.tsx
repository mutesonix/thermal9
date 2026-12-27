import { ATTACHMENT_BY_ID, ATTACHMENT_TIERS, CAPS, ECONOMY, MK_TIERS, SLOT_LABELS, WEAPON_BY_ID, WEAPON_SLOTS } from '../../config/balance';
import { computeEffectiveWeaponStats, findTwin } from '../../game/combat';
import type { GameEngine } from '../../game/engine';
import { GUN_LORE, GUN_RULES, gunGroup, oneOfAKind } from '../../game/guns';
import { WEAPON_TIERS } from '../../game/meta';
import type { UISnapshot, WeaponInstance } from '../../game/types';
import { ClassIcon } from '../../art/classIcon';
import { WeaponCardSvg } from '../../art/tacticalSvg';
import { Icon } from '../../art/uiIcons';
import { soldierName } from '../hud/soldierName';
import { TacAlt, TacBlock, TacBuy, TacGo } from '../Tac';
import { CAT_TH, FIT, StatBars } from './gunStats';

/** a gun you own: photo, bars, fitted parts, and what can be done with it */
export function WeaponPane({ snap, engine, weapon, onGunsmith, onCleared }: { snap: UISnapshot; engine: GameEngine; weapon: WeaponInstance; onGunsmith: () => void; onCleared: () => void }) {
  const def = WEAPON_BY_ID[weapon.baseId];
  const owner = snap.operators.find((o) => o.weapon?.uid === weapon.uid) ?? null;
  const st = computeEffectiveWeaponStats(weapon, owner, snap.doctrines, false);
  const twin = findTwin(weapon, snap.inventoryWeapons);
  const max = weapon.mk >= CAPS.MAX_MK;
  /** no twin will ever come: Parts bring it to the next Mk. */
  const unique = oneOfAKind(weapon.baseId);
  const next = (weapon.mk + 1) as 2 | 3;
  const keep = !!engine.campaign && gunGroup(weapon.baseId) === 'named';
  const cap = MK_TIERS[weapon.mk].attachmentSlots;

  return (
    <div className="tac-right">
      <TacBlock>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[18px] leading-tight">{def.name}</div>
            <div className="text-[12px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {CAT_TH[def.category]} · {def.caliber}
            </div>
            {weapon.tier && (
              <span className="tier-chip mt-1" data-tier={weapon.tier}>
                {WEAPON_TIERS[weapon.tier].code} {WEAPON_TIERS[weapon.tier].name}
              </span>
            )}
          </div>
          <MkPips mk={weapon.mk} />
        </div>
        <WeaponCardSvg weaponId={weapon.baseId} optic={snap.optic} attachments={weapon.attachments} className="w-full h-[104px] mt-2" />
        {owner && (
          <div className="mt-1 text-[12.5px] flex items-center gap-1.5">
            <ClassIcon cls={owner.unitClass} size={16} /> {soldierName(owner.callsign).name}
            <span style={{ color: FIT[st.proficiency].color }}>· {FIT[st.proficiency].th}</span>
          </div>
        )}
      </TacBlock>

      <TacBlock>
        <StatBars now={st} />
      </TacBlock>

      <TacBlock title="ของแต่งบนปืน" right={`${weapon.attachments.length}/${cap} ชิ้น`}>
        <div className="grid grid-cols-7 gap-1 mb-3">
          {WEAPON_SLOTS[def.category].map((s) => {
            const a = weapon.attachments.map((x) => ATTACHMENT_BY_ID[x]).find((x) => x?.slot === s);
            const c = a ? ATTACHMENT_TIERS[a.tier].color : undefined;
            return (
              <span key={`${s}-${a?.id}`} className="tac-lock aspect-square flex items-center justify-center border" style={{ borderColor: c ?? 'var(--border-hair)', color: c ?? 'var(--text-dim)' }} title={a ? `${SLOT_LABELS[s].th}: ${a.name}` : `${SLOT_LABELS[s].th}: ว่าง`}>
                <Icon name={`slot-${s}`} size={19} strokeWidth={1.3} />
              </span>
            );
          })}
        </div>
        <TacGo icon="mods" onClick={onGunsmith} className="w-full">
          แต่งปืน
        </TacGo>
      </TacBlock>

      {!owner && (
        <TacBlock title="ให้ใครถือ">
          <div className="flex flex-col gap-1.5">
            {snap.operators.map((op) => {
              const check = engine.canEquipWeapon(op.id, weapon.uid);
              const pv = computeEffectiveWeaponStats(weapon, op, snap.doctrines, false);
              return (
                <button key={op.id} type="button" disabled={!check.ok} onClick={() => engine.equipWeapon(op.id, weapon.uid)} className="tp-item px-2.5 py-2 flex items-center gap-2 text-[13px]">
                  <ClassIcon cls={op.unitClass} size={17} />
                  <span className="flex-1 truncate">{soldierName(op.callsign).name}</span>
                  <span className="text-[12px]" style={{ color: check.ok ? FIT[pv.proficiency].color : 'var(--signal-danger)' }}>
                    {check.ok ? FIT[pv.proficiency].th : check.reason}
                  </span>
                </button>
              );
            })}
          </div>
        </TacBlock>
      )}
      {unique && !!weapon.record?.length && (
        <TacBlock title="ใครเคยถือ">
          <ul className="flex flex-col gap-1.5 text-[13px]">
            {weapon.record.map((r, i) => (
              <li key={i} className="flex justify-between gap-2" style={{ color: r.fell ? 'var(--text-muted)' : undefined }}>
                <span className="truncate">
                  {soldierName(r.name).name}
                  {r.fell && <span style={{ color: 'var(--signal-danger)' }}> เสียชีวิต</span>}
                </span>
                <span className="shrink-0 tabular-nums">{r.kills} ศพ</span>
              </li>
            ))}
          </ul>
        </TacBlock>
      )}
      {unique && GUN_LORE[weapon.baseId] && (
        <TacBlock>
          <p className="text-[13px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {GUN_LORE[weapon.baseId].story}
          </p>
        </TacBlock>
      )}
      {(!owner || twin || unique) && !(max && keep) && (
        <TacBlock title={max ? 'ระดับสูงสุดแล้ว' : unique ? `อัปเกรดเป็น Mk.${MK_TIERS[next].roman}` : 'รวมปืนซ้ำ 2 กระบอก ได้ระดับสูงขึ้น'}>
          <div className="flex flex-col gap-1.5">
            {!max && unique && (
              <TacBuy
                get="อัปเกรด"
                price={GUN_RULES.MK_PARTS[next]}
                unit="parts"
                why={engine.sideOp ? 'อัปเกรดไม่ได้ระหว่างภารกิจ' : snap.parts < GUN_RULES.MK_PARTS[next] ? `ใช้ ${GUN_RULES.MK_PARTS[next]} Parts ขาดอีก ${GUN_RULES.MK_PARTS[next] - snap.parts}` : null}
                disabled={!!engine.sideOp || snap.parts < GUN_RULES.MK_PARTS[next]}
                onClick={() => engine.upgradeGun(weapon.uid)}
              />
            )}
            {!max && !unique && (
              <TacAlt icon="gun" onClick={() => engine.mergeWeapon(weapon.uid)} disabled={!twin} color={twin ? 'var(--signal-amber)' : undefined}>
                {twin ? `รวมเป็น Mk.${MK_TIERS[(weapon.mk + 1) as 2 | 3].roman}` : `ต้องมี ${def.name.split(' ')[0]} Mk.${MK_TIERS[weapon.mk].roman} อีกกระบอก`}
              </TacAlt>
            )}
            {!keep && !(unique && owner) && <TacAlt
              icon="dismantle"
              color="var(--signal-danger)"
              onClick={() => {
                engine.dismantleWeapon(weapon.uid);
                onCleared();
              }}
            >
              แยกชิ้นส่วน ได้ {ECONOMY.dismantleWeaponSalvage(def.cost, weapon.mk)} Salvage + 1 Part
            </TacAlt>}
          </div>
        </TacBlock>
      )}
    </div>
  );
}

/** Mk level: three marks, filled up to the gun's level */
export function MkPips({ mk }: { mk: 1 | 2 | 3 }) {
  return (
    <span className="shrink-0 text-right" title={`Mk.${MK_TIERS[mk].roman} · ติดของแต่งได้ ${MK_TIERS[mk].attachmentSlots} ชิ้น`}>
      <span key={mk} className="tp-num tac-lock inline-block text-[22px]" style={{ color: 'var(--signal-amber)' }}>
        Mk.{MK_TIERS[mk].roman}
      </span>
      <span className="flex justify-end gap-[3px] mt-1.5" aria-hidden>
        {[1, 2, 3].map((i) => (
          <i key={i} className="w-3.5 h-[3px]" style={{ background: i <= mk ? 'var(--signal-amber)' : 'rgba(255,255,255,0.14)' }} />
        ))}
      </span>
    </span>
  );
}
