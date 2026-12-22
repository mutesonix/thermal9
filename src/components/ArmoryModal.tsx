import React, { useMemo, useRef, useState } from 'react';
import {
  ATTACHMENTS,
  ATTACHMENT_BY_ID,
  ATTACHMENT_TIERS,
  TIER_ORDER,
  CAPS,
  CLASSES,
  CLASS_STYLE,
  DOCTRINE_BY_ID,
  ECONOMY,
  MK_TIERS,
  SLOT_LABELS,
  WEAPONS,
  WEAPON_BY_ID,
  attachmentSellValue,
  categoryColor,
  CATEGORY_CLASS,
  type AttachmentSlot,
  type WeaponCategory,
} from '../config/balance';
import { SPECIALIST_ORDER, specialistUnlock } from '../config/fob';
import { computeEffectiveWeaponStats, getRankDef, isWeaponProficient } from '../game/combat';
import { GRENADES, type GameEngine } from '../game/engine';
import { WEAPON_TIERS } from '../game/meta';
import type { UISnapshot, WeaponInstance } from '../game/types';
import { OperatorPortraitSvg, WeaponCardSvg } from '../art/tacticalSvg';
import { ClassIcon } from '../art/classIcon';
import { Icon, type IconName } from '../art/uiIcons';
import { GunsmithBench } from './GunsmithBench';
import { GunsmithScreen } from './GunsmithScreen';
import { LoadoutBoard } from './LoadoutBoard';
import { FobLogistics, SpecialistPanel } from './FobPanels';

/**
 * ARMORY — AAA 3-pillar technical-poster layout:
 *  01 SQUAD & GEAR   : Loadout (drag/swap/equip + weapon storage) | Mod Storage (parts in inventory)
 *  02 QUARTERMASTER  : Weapons (Salvage + 1-click Quick-Equip banner) | Attachments (Parts + Buyable/Loot toggle)
 *  03 FOB COMMAND    : Logistics & Ordnance (Upgrades, Ammo, Wall, Repair, Grenades) | Specialists
 *  Inspector (right) : Always-on GunsmithBench, Merge Mk.I->III, Equip/Dismantle
 */
interface ArmoryModalProps {
  snap: UISnapshot;
  engine: GameEngine;
  onClose: () => void;
}

type Section = 'SQUAD' | 'SHOP' | 'FOB';
type SquadSub = 'LOADOUT' | 'MODS';
type ShopSub = 'WEAPONS' | 'ATTACHMENTS';
type FobSub = 'LOGISTICS' | 'SPECIALISTS';

const CATS: (WeaponCategory | 'ALL')[] = ['ALL', 'AR', 'SMG', 'LMG', 'SNIPER', 'SHOTGUN', 'HANDGUN', 'LAUNCHER'];
const SLOTS: (AttachmentSlot | 'ALL')[] = ['ALL', 'optic', 'muzzle', 'rail', 'underbarrel', 'magazine', 'trigger', 'ammo'];

const pad = (n: number, w = 2) => String(Math.max(0, Math.floor(n))).padStart(w, '0');

export const ArmoryModal: React.FC<ArmoryModalProps> = ({ snap, engine, onClose }) => {
  const [section, setSection] = useState<Section>('SQUAD');
  const [squadSub, setSquadSub] = useState<SquadSub>('LOADOUT');
  const [shopSub, setShopSub] = useState<ShopSub>('WEAPONS');
  const [fobSub, setFobSub] = useState<FobSub>('LOGISTICS');
  const [showLootCodex, setShowLootCodex] = useState(false);

  const [cat, setCat] = useState<WeaponCategory | 'ALL'>('ALL');
  const [slot, setSlot] = useState<AttachmentSlot | 'ALL'>('ALL');
  const [selectedKind, setSelectedKind] = useState<'WEAPON' | 'MOD' | null>(null);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [quickEquipUid, setQuickEquipUid] = useState<string | null>(null);
  /** Quartermaster: the soldier the next purchase is for (null = into storage, then the Quick-Equip banner) */
  const [buyForId, setBuyForId] = useState<number | null>(null);
  /** full-screen Gunsmith bench for this weapon uid */
  const [gunsmithUid, setGunsmithUid] = useState<string | null>(null);
  const closeGunsmith = React.useCallback(() => setGunsmithUid(null), []);

  const inspectorRef = useRef<HTMLElement | null>(null);
  const select = (kind: 'WEAPON' | 'MOD', uid: string) => {
    setSelectedKind(kind);
    setSelectedUid(uid);
    if (window.innerWidth < 1024) {
      requestAnimationFrame(() => inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  };

  const selectedWeapon =
    selectedKind === 'WEAPON'
      ? snap.inventoryWeapons.find((w) => w.uid === selectedUid) ??
        snap.operators.find((o) => o.weapon?.uid === selectedUid)?.weapon ??
        null
      : null;
  const selectedWeaponOwner = selectedWeapon ? snap.operators.find((o) => o.weapon?.uid === selectedWeapon.uid) ?? null : null;
  const selectedMod = selectedKind === 'MOD' ? snap.inventoryAttachments.find((a) => a.uid === selectedUid) ?? null : null;

  const quickEquipWeapon = quickEquipUid ? snap.inventoryWeapons.find((w) => w.uid === quickEquipUid) ?? null : null;
  const quickEquipDef = quickEquipWeapon ? WEAPON_BY_ID[quickEquipWeapon.baseId] : null;

  const recruitCost = ECONOMY.recruitCost(snap.operators.length);
  const repairCost = ECONOMY.repairCost(snap.wave);
  const wallCost = ECONOMY.wallUpgradeCost(snap.wallLevel);
  const canRepair =
    snap.phase === 'PREP' &&
    snap.repairsThisWave < ECONOMY.MAX_REPAIRS_PER_WAVE &&
    snap.baseHp < snap.baseMaxHp &&
    snap.scrap >= repairCost;

  const unarmed = snap.operators.filter((o) => !o.weapon).length;
  const buyForOp = buyForId != null ? snap.operators.find((o) => o.id === buyForId) ?? null : null;
  const nadeCount = snap.grenades.frag + snap.grenades.flash + snap.grenades.stun + snap.grenades.flare + snap.grenades.molotov;
  const unlockedWeaponsCount = WEAPONS.filter((w) => engine.weaponUnlocked(w.unlockWave)).length;
  const specialistsLocked = SPECIALIST_ORDER.every((cls) => snap.wave < specialistUnlock(cls));

  const sections: { id: Section; no: string; icon: IconName; label: string; th: string; count: string; alert?: boolean }[] = [
    { id: 'SQUAD', no: '01', icon: 'squad', label: 'Squad & gear', th: 'กำลังพล · คลังปืน/ชุดแต่ง', count: `${snap.operators.length}/${snap.squadCap}`, alert: unarmed > 0 },
    { id: 'SHOP', no: '02', icon: 'shop', label: 'Quartermaster', th: 'เบิกปืน · ซื้อชุดแต่ง', count: pad(unlockedWeaponsCount) },
    { id: 'FOB', no: '03', icon: 'fob', label: 'FOB command', th: 'ฐาน · กระสุน · หน่วยพิเศษ', count: pad(nadeCount) },
  ];

  const filteredMods = useMemo(
    () => snap.inventoryAttachments.filter((a) => slot === 'ALL' || ATTACHMENT_BY_ID[a.baseId]?.slot === slot),
    [snap.inventoryAttachments, slot]
  );

  const handleBuyWeapon = (weaponId: string) => {
    const prevCount = engine.inventoryWeapons.length;
    engine.buyWeapon(weaponId);
    if (engine.inventoryWeapons.length > prevCount) {
      const bought = engine.inventoryWeapons[engine.inventoryWeapons.length - 1];
      if (bought) {
        const forOp = buyForId != null ? snap.operators.find((o) => o.id === buyForId) : null;
        if (forOp && engine.canEquipWeapon(forOp.id, bought.uid).ok) {
          engine.equipWeapon(forOp.id, bought.uid);
          setQuickEquipUid(null);
        } else setQuickEquipUid(bought.uid);
        select('WEAPON', bought.uid);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/88 flex items-center justify-center p-2 sm:p-4 tp-fade" style={{ fontFamily: 'var(--font-ui)' }}>
      <div
        className="aaa-dock-strong w-full max-w-[1260px] h-[96dvh] lg:h-[92vh] flex flex-col overflow-hidden"
        style={{ borderColor: 'var(--border-strong)' }}
      >
        {/* ── Header: poster title + semantic resources ─────────────────── */}
        <div className="px-5 pt-3.5 pb-3 flex flex-wrap items-end justify-between gap-4 border-b" style={{ borderColor: 'var(--border-hair)', background: 'rgba(5,5,5,0.72)' }}>
          <div className="flex items-end gap-4">
            <div className="tp-display text-[44px]" style={{ color: 'var(--signal-amber)' }}>A1</div>
            <div className="pb-1">
              <div className="tp-head">Armory &amp; quartermaster</div>
              <div className="tp-label mt-0.5">คลังแสง · ปรับแต่งอาวุธ · เบิกยุทโธปกรณ์</div>
            </div>
          </div>
          <div className="flex items-end gap-6">
            <Stat icon="salvage" label="Salvage" value={snap.scrap} accent="var(--signal-amber)" />
            <Stat icon="parts" label="Parts" value={snap.parts} />
            <Stat icon="wave" label="Day" value={engine.dayLabel(snap.wave)} />
            <button onClick={onClose} className="tp-chip mb-1 inline-flex items-center gap-1.5">
              <Icon name="close" size={11} /> ESC · Close
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden grid grid-cols-1 lg:grid-cols-[216px_minmax(0,1fr)_346px]">
          {/* ── Left rail: 3 Clear Pillars ──────────────────────────────── */}
          <nav
            className="border-b lg:border-b-0 lg:border-r flex lg:flex-col overflow-x-auto lg:overflow-visible lg:py-3 sticky top-0 lg:static z-10 h-[74px] min-h-[74px] lg:h-auto lg:min-h-0"
            style={{ borderColor: 'var(--border-hair)', background: 'rgba(5,5,5,0.65)' }}
          >
            {sections.map((s, i) => (
              <button
                key={s.id}
                data-on={section === s.id}
                onClick={() => setSection(s.id)}
                className="tp-tab tp-reveal shrink-0 !w-auto min-w-[170px] lg:!w-full lg:min-w-0"
                style={{
                  ['--i' as string]: i,
                  borderLeftColor: section === s.id ? 'var(--signal-amber)' : undefined,
                }}
              >
                <span className="flex items-start gap-2.5">
                  <Icon name={s.icon} size={22} color={section === s.id ? 'var(--signal-amber)' : 'var(--text-muted)'} className="mt-0.5" />
                <span className="flex flex-col">
                  <span className="text-[10px] tracking-[0.2em]" style={{ color: section === s.id ? 'var(--signal-amber)' : 'var(--text-dim)' }}>
                    {s.no}
                  </span>
                  <span className="text-[13px] tracking-[0.04em]" style={{ fontWeight: 500 }}>
                    {s.label}
                  </span>
                  <span className="text-[10px]" style={{ color: 'var(--text-dim)' }}>
                    {s.th}
                  </span>
                </span>
                </span>
                <span className="tp-num text-[20px]" style={{ color: s.alert ? 'var(--signal-danger)' : undefined }}>
                  {s.count}
                </span>
              </button>
            ))}

            <div className="hidden lg:block mt-auto px-4 pt-4 tp-label leading-relaxed space-y-1">
              <div>ซื้อปืนซ้ำ → Merge Mk.I→III</div>
              <div>Mk เพิ่มช่องแต่ง 1 / 2 / 3</div>
              <div style={{ color: 'var(--signal-danger)' }}>ปืนนอกสาย −15 HIT</div>
            </div>
          </nav>

          {/* ── Main stage ──────────────────────────────────────────────── */}
          <main className="min-w-0 lg:overflow-y-auto aaa-scroll px-3 sm:px-5 py-4" key={section}>
            {section === 'SQUAD' && (
              <>
                <SectionHead no="01" icon="squad" title="Squad & gear" sub="จัดปืนให้ทหาร · ลากสลับ หรือจัดการชุดแต่งในคลัง">
                  <div className="flex items-center gap-1.5">
                    <SubTab icon="soldier" on={squadSub === 'LOADOUT'} onClick={() => setSquadSub('LOADOUT')}>
                      LOADOUT ({snap.inventoryWeapons.length})
                    </SubTab>
                    <SubTab icon="mods" on={squadSub === 'MODS'} onClick={() => setSquadSub('MODS')}>
                      MOD STORAGE ({snap.inventoryAttachments.length})
                    </SubTab>
                  </div>
                </SectionHead>

                {squadSub === 'LOADOUT' ? (
                  <>
                    <div className="mb-3 flex justify-end">
                      <button
                        onClick={() => engine.recruitOperator()}
                        disabled={snap.operators.length >= snap.squadCap || snap.scrap < recruitCost}
                        className={`px-3 py-1.5 text-[11px] font-mono-tech inline-flex items-center gap-1.5 ${
                          snap.operators.length < snap.squadCap && snap.scrap >= recruitCost ? 'aaa-btn-amber' : 'aaa-btn'
                        }`}
                      >
                        <Icon name="recruit" size={13} />
                        {snap.operators.length >= snap.squadCap ? `BARRACKS FULL (${snap.squadCap})` : `+ RECRUIT PVT · ${recruitCost} SALV`}
                      </button>
                    </div>
                    <LoadoutBoard snap={snap} engine={engine} selectedUid={selectedUid} onSelect={(uid) => select('WEAPON', uid)} onGunsmith={(uid) => { select('WEAPON', uid); setGunsmithUid(uid); }} />

                    {snap.doctrines.length > 0 && (
                      <div className="mt-4">
                        <div className="tp-label mb-1.5 flex items-center gap-1.5">
                          <Icon name="doctrine" size={12} /> Active doctrines {snap.doctrines.length}/{CAPS.MAX_DOCTRINES}
                        </div>
                        <div className="tp-grid grid-cols-2">
                          {snap.doctrines.map((did) => (
                            <div key={did} className="tp-cell">
                              <div className="text-[12px]" style={{ color: 'var(--signal-ok)' }}>{DOCTRINE_BY_ID[did].name}</div>
                              <div className="tp-label">{DOCTRINE_BY_ID[did].thaiName}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <SlotFilter slot={slot} setSlot={setSlot} />
                    {filteredMods.length === 0 ? (
                      <Empty>
                        ยังไม่มีชุดแต่ง{slot === 'ALL' ? '' : ` ช่อง ${SLOT_LABELS[slot].en}`} ในคลัง —{' '}
                        <button
                          className="underline"
                          style={{ color: 'var(--signal-amber)' }}
                          onClick={() => {
                            setSection('SHOP');
                            setShopSub('ATTACHMENTS');
                          }}
                        >
                          ไปหน้า Quartermaster
                        </button>
                      </Empty>
                    ) : (
                      <div className="grid grid-cols-2 xl:grid-cols-3 gap-2">
                        {filteredMods.map((a, i) => {
                          const def = ATTACHMENT_BY_ID[a.baseId];
                          if (!def) return null;
                          return (
                            <div
                              key={a.uid}
                              role="button"
                              onClick={() => select('MOD', a.uid)}
                              data-on={selectedUid === a.uid}
                              className="tp-item tp-reveal p-2.5 flex flex-col gap-1 cursor-pointer"
                              style={{ ['--i' as string]: i, borderLeft: `2px solid ${ATTACHMENT_TIERS[def.tier].color}` }}
                            >
                              <span className="tp-label flex justify-between gap-2">
                                <span className="inline-flex items-center gap-1"><Icon name={`slot-${def.slot}`} size={12} /> {SLOT_LABELS[def.slot].en}</span>
                                <span style={{ color: ATTACHMENT_TIERS[def.tier].color }}>{ATTACHMENT_TIERS[def.tier].label}</span>
                              </span>
                              <span className="text-[12px]" style={{ fontWeight: 500, color: def.tier === 'basic' ? undefined : ATTACHMENT_TIERS[def.tier].color }}>
                                {def.name}
                              </span>
                              <span className="text-[10.5px]" style={{ color: 'var(--signal-ok)' }}>
                                {def.statText}
                              </span>
                              <span className="text-[10px]" style={{ color: 'var(--text-dim)' }}>
                                {def.tradeoffText}
                              </span>
                              <button
                                className="tp-chip !py-1 mt-1 self-start"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  engine.sellAttachment(a.uid);
                                  if (selectedUid === a.uid) {
                                    setSelectedKind(null);
                                    setSelectedUid(null);
                                  }
                                }}
                              >
                                SELL · +{attachmentSellValue(def.id)} SALVAGE
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </>
            )}

            {section === 'SHOP' && (
              <>
                <SectionHead no="02" icon="shop" title="Quartermaster" sub="เบิกปืน Mk.I ด้วย Salvage · หรือผลิตชุดแต่ง Basic ด้วย Parts">
                  <div className="flex items-center gap-1.5">
                    <SubTab icon="gun" on={shopSub === 'WEAPONS'} onClick={() => setShopSub('WEAPONS')}>
                      WEAPONS
                    </SubTab>
                    <SubTab icon="mods" on={shopSub === 'ATTACHMENTS'} onClick={() => setShopSub('ATTACHMENTS')}>
                      ATTACHMENTS
                    </SubTab>
                  </div>
                </SectionHead>

                {shopSub === 'WEAPONS' ? (
                  <>
                    {/* 1-Click Quick-Equip Banner after purchasing a weapon */}
                    {quickEquipWeapon && quickEquipDef && (
                      <div
                        className="mb-3 p-3 border tp-fade"
                        style={{ borderColor: 'var(--signal-amber)', background: 'var(--signal-amber-bg)' }}
                      >
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="text-[11.5px] font-mono-tech font-semibold" style={{ color: 'var(--signal-amber)' }}>
                            REQUISITIONED · {quickEquipDef.name} Mk.I — ติดตั้งให้ทหารคนไหน?
                          </div>
                          <button
                            onClick={() => setQuickEquipUid(null)}
                            className="aaa-btn px-2 py-0.5 text-[10px] font-mono-tech"
                          >
                            เก็บในคลัง ×
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {snap.operators.map((op) => {
                            const check = engine.canEquipWeapon(op.id, quickEquipWeapon.uid);
                            const prof = isWeaponProficient(op.unitClass, quickEquipWeapon.baseId);
                            return (
                              <button
                                key={op.id}
                                disabled={!check.ok}
                                onClick={() => {
                                  engine.equipWeapon(op.id, quickEquipWeapon.uid);
                                  setQuickEquipUid(null);
                                }}
                                className="aaa-btn px-2.5 py-1 text-[10.5px] font-mono-tech flex items-center gap-1.5"
                                title={check.ok ? undefined : check.reason}
                              >
                                <ClassIcon cls={op.unitClass} size={13} />
                                <span className="font-semibold">{op.callsign.split(' ')[0]}</span>
                                <span
                                  style={{
                                    color:
                                      prof === 'OPTIMAL'
                                        ? 'var(--signal-ok)'
                                        : prof === 'PENALTY'
                                        ? 'var(--signal-danger)'
                                        : 'var(--text-muted)',
                                  }}
                                >
                                  {prof === 'OPTIMAL' ? 'ตรงสาย' : prof === 'PENALTY' ? 'ผิดสาย' : 'ใช้ได้'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Buy for whom: pick the soldier first, the cards then show fit for that soldier */}
                    <div className="mb-3">
                      <div className="tp-label mb-1.5 flex items-center gap-1.5">
                        <Icon name="soldier" size={12} /> ซื้อให้ใคร · BUY FOR
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          data-on={buyForId == null}
                          onClick={() => setBuyForId(null)}
                          className="tp-chip inline-flex items-center gap-1.5"
                        >
                          <Icon name="storage" size={13} /> STORAGE
                        </button>
                        {snap.operators.map((op) => {
                          const held = op.weapon ? WEAPON_BY_ID[op.weapon.baseId] : null;
                          return (
                            <button
                              key={op.id}
                              data-on={buyForId === op.id}
                              onClick={() => setBuyForId(op.id)}
                              className="tp-chip inline-flex items-center gap-2 !py-1"
                              style={buyForId === op.id ? { borderColor: CLASS_STYLE[op.unitClass].accent } : undefined}
                            >
                              <OperatorPortraitSvg seed={op.portraitSeed} level={op.level} unitClass={op.unitClass} optic={snap.optic} className="w-6 h-7" />
                              <span className="flex flex-col items-start leading-tight">
                                <span className="inline-flex items-center gap-1">
                                  <ClassIcon cls={op.unitClass} size={11} /> {op.callsign.split(' ')[0]}
                                </span>
                                <span className="text-[9px]" style={{ color: held ? 'var(--text-dim)' : 'var(--accent-crimson)' }}>
                                  {held ? held.name.split(' ').slice(0, 2).join(' ') : 'UNARMED'}
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <CatFilter cat={cat} setCat={setCat} />
                    <div className="grid grid-cols-2 xl:grid-cols-3 gap-2">
                      {WEAPONS.filter((w) => cat === 'ALL' || w.category === cat).map((w, i) => {
                        const locked = !engine.weaponUnlocked(w.unlockWave);
                        const m2Owned =
                          w.isEmplacement &&
                          (snap.inventoryWeapons.some((x) => x.baseId === 'M2') || snap.operators.some((o) => o.weapon?.baseId === 'M2'));
                        const owned =
                          snap.inventoryWeapons.filter((x) => x.baseId === w.id).length +
                          snap.operators.filter((o) => o.weapon?.baseId === w.id).length;
                        const canAfford = snap.scrap >= w.cost && !locked && !m2Owned && !w.lootOnly;
                        return (
                          <div
                            key={w.id}
                            className="tp-item tp-reveal p-2.5 flex flex-col gap-1.5"
                            style={{ ['--i' as string]: i, opacity: locked ? 0.45 : 1, boxShadow: `inset 2px 0 0 ${categoryColor(w.category)}` }}
                          >
                            <div className="flex justify-between tp-label">
                              <span>
                                <span style={{ color: categoryColor(w.category) }}>{CLASSES[CATEGORY_CLASS[w.category]].name.toUpperCase()}</span> · {w.category}
                              </span>
                              <span className="flex items-center gap-2">
                                {buyForOp && (() => {
                                  const prof = isWeaponProficient(buyForOp.unitClass, w.id);
                                  return (
                                    <span style={{ color: prof === 'OPTIMAL' ? 'var(--signal-ok)' : prof === 'PENALTY' ? 'var(--signal-danger)' : 'var(--text-muted)' }}>
                                      {prof === 'OPTIMAL' ? 'ตรงสาย' : prof === 'PENALTY' ? 'ผิดสาย −15' : 'ใช้ได้'}
                                    </span>
                                  );
                                })()}
                                <span style={{ color: owned > 0 ? 'var(--signal-ok)' : undefined }}>{owned > 0 ? `OWNED ${owned}` : ''}</span>
                              </span>
                            </div>
                            <WeaponCardSvg weaponId={w.id} optic={snap.optic} className="w-full h-16" />
                            <div className="text-[12px] truncate" style={{ fontWeight: 500 }}>
                              {w.name}
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              <Mini icon="dmg" label="Dmg" v={w.pellets > 1 ? `${w.dmg}×${w.pellets}` : w.dmg} />
                              <Mini icon="pen" label="Pen" v={w.pen} warn={w.pen >= 55} />
                              <Mini icon="range" label="Rng" v={`${w.range}m`} />
                            </div>
                            <button
                              onClick={() => handleBuyWeapon(w.id)}
                              disabled={!canAfford || !!engine.sideOp}
                              className={`mt-1 py-1.5 text-[11px] tracking-[0.12em] ${canAfford && !engine.sideOp ? 'aaa-btn-amber' : 'aaa-btn'}`}
                            >
                              {w.lootOnly
                                ? 'LOOT ONLY · BOSS / SIDE OPS'
                                : locked
                                ? `LOCKED · DAY ${engine.dayLabel(w.unlockWave)}`
                                : m2Owned
                                ? 'EMPLACEMENT OWNED'
                                : buyForOp
                                ? `BUY + EQUIP ${buyForOp.callsign.split(' ')[0]} · ${w.cost}`
                                : `BUY · ${w.cost}`}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <div className="flex gap-1">
                        <SubTab icon="shop" on={!showLootCodex} onClick={() => setShowLootCodex(false)}>
                          BUYABLE (BASIC)
                        </SubTab>
                        <SubTab icon="codex" on={showLootCodex} onClick={() => setShowLootCodex(true)}>
                          ALL / LOOT CODEX
                        </SubTab>
                      </div>
                      <span className="text-[10px] font-mono-tech" style={{ color: 'var(--text-muted)' }}>
                        ร้านขายเฉพาะ BASIC · ระดับสูงกว่าหาจาก Loot
                      </span>
                    </div>

                    <SlotFilter slot={slot} setSlot={setSlot} />

                    {showLootCodex && (
                      <div className="flex flex-wrap gap-x-4 gap-y-1 mb-3 text-[10px] tracking-[0.12em]">
                        {TIER_ORDER.map((t) => (
                          <span key={t} className="flex items-center gap-1.5">
                            <i className="inline-block w-2 h-2" style={{ background: ATTACHMENT_TIERS[t].color }} />
                            <span style={{ color: ATTACHMENT_TIERS[t].color }}>{ATTACHMENT_TIERS[t].label}</span>
                            <span style={{ color: 'var(--text-dim)' }}>· {ATTACHMENT_TIERS[t].source}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="tp-grid grid-cols-1">
                      {[...ATTACHMENTS]
                        .filter((a) => (slot === 'ALL' || a.slot === slot) && (showLootCodex || a.tier === 'basic'))
                        .sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier))
                        .map((att, i) => {
                          const tier = ATTACHMENT_TIERS[att.tier];
                          const owned = snap.inventoryAttachments.filter((x) => x.baseId === att.id).length;
                          const canBuy = att.tier === 'basic' && snap.parts >= att.partsCost && !engine.sideOp;
                          return (
                            <div
                              key={att.id}
                              className="tp-cell tp-reveal flex items-center gap-3"
                              style={{ ['--i' as string]: i, borderLeft: `2px solid ${tier.color}` }}
                            >
                              <div className="w-[92px] shrink-0">
                                <div className="tp-label">{SLOT_LABELS[att.slot].en}</div>
                                <div className="text-[9.5px] tracking-[0.14em] mt-0.5" style={{ color: tier.color }}>
                                  {tier.label}
                                </div>
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-[12px]" style={{ fontWeight: 500, color: att.tier === 'basic' ? undefined : tier.color }}>
                                  {att.name}
                                  {owned > 0 && (
                                    <span className="ml-2 text-[10px]" style={{ color: 'var(--signal-ok)' }}>
                                      ×{owned} IN STORAGE
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10.5px]" style={{ color: 'var(--signal-ok)' }}>{att.statText}</div>
                                <div className="text-[10px]" style={{ color: 'var(--text-dim)' }}>
                                  {att.tradeoffText}
                                </div>
                              </div>
                              {att.tier === 'basic' ? (
                                <button
                                  onClick={() => engine.buyAttachment(att.id)}
                                  disabled={!canBuy}
                                  className={`px-3 py-1.5 text-[11px] tracking-[0.1em] shrink-0 ${canBuy ? 'aaa-btn-amber' : 'aaa-btn'}`}
                                >
                                  {att.partsCost} PARTS
                                </button>
                              ) : (
                                <span className="px-3 py-1.5 text-[10px] tracking-[0.12em] shrink-0 border text-center w-[112px]" style={{ borderColor: 'var(--border-hair)', color: 'var(--text-dim)' }}>
                                  LOOT ONLY
                                </span>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  </>
                )}
              </>
            )}

            {section === 'FOB' && (
              <>
                <SectionHead no="03" icon="fob" title="FOB command" sub="อัปเกรดฐาน กระสุน กำแพง ระเบิด และหน่วยพิเศษ">
                  <div className="flex items-center gap-1.5">
                    <SubTab icon="logistics" on={fobSub === 'LOGISTICS'} onClick={() => setFobSub('LOGISTICS')}>
                      LOGISTICS &amp; ORDNANCE
                    </SubTab>
                    <SubTab icon="specialist" on={fobSub === 'SPECIALISTS'} onClick={() => setFobSub('SPECIALISTS')}>
                      SPECIALISTS {specialistsLocked && <Icon name="lock" size={11} />}
                    </SubTab>
                  </div>
                </SectionHead>

                {fobSub === 'LOGISTICS' ? (
                  <>
                    <FobLogistics snap={snap} engine={engine} />
                    <div className="mt-4 tp-label mb-1.5 flex items-center gap-1.5"><Icon name="fob" size={12} /> Wall &amp; repairs</div>
                    <div className="grid grid-cols-2 gap-2">
                      <button onClick={() => engine.upgradeWall()} disabled={snap.scrap < wallCost} className="tp-item tp-reveal p-4 flex flex-col gap-2">
                        <span className="tp-label">Hesco wall</span>
                        <span className="tp-num text-[44px]">LV{snap.wallLevel}</span>
                        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          +{ECONOMY.WALL_UPGRADE_HP} max HP · ลวดหนามหน่วงศัตรู
                        </span>
                        <span className="text-[11px] tracking-[0.1em]" style={{ color: snap.scrap >= wallCost ? 'var(--signal-amber)' : undefined }}>
                          UPGRADE · {wallCost} SALVAGE
                        </span>
                      </button>
                      <button onClick={() => engine.repairFob()} disabled={!canRepair} className="tp-item tp-reveal p-4 flex flex-col gap-2" style={{ ['--i' as string]: 1 }}>
                        <span className="tp-label">
                          Repair {snap.repairsThisWave}/{ECONOMY.MAX_REPAIRS_PER_WAVE}
                        </span>
                        <span className="tp-num text-[44px]">{Math.round((snap.baseHp / Math.max(1, snap.baseMaxHp)) * 100)}%</span>
                        <div className="tp-bar">
                          <i style={{ width: `${(snap.baseHp / Math.max(1, snap.baseMaxHp)) * 100}%` }} />
                        </div>
                        <span className="text-[11px] tracking-[0.1em]" style={{ color: canRepair ? 'var(--signal-amber)' : undefined }}>
                          {snap.phase === 'PREP' ? `+${ECONOMY.REPAIR_HP} HP · ${repairCost} SALVAGE` : 'PREP PHASE ONLY'}
                        </span>
                      </button>
                    </div>
                    <div className="mt-4 tp-label mb-1.5 flex items-center gap-1.5"><Icon name="grenade" size={12} /> Ordnance · เก็บได้ {snap.grenadeCap} ลูกต่อชนิด</div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {(['frag', 'flash', 'stun', 'flare', 'molotov'] as const).map((t, i) => (
                        <button
                          key={t}
                          disabled={snap.scrap < GRENADES[t].cost || snap.grenades[t] >= snap.grenadeCap || !!engine.sideOp}
                          onClick={() => engine.buyGrenade(t)}
                          className="tp-item tp-reveal p-3 flex flex-col gap-1"
                          style={{ ['--i' as string]: i + 2 }}
                        >
                          <span className="tp-label">{GRENADES[t].name}</span>
                          <span className="tp-num text-[38px]">
                            ×{snap.grenades[t]}
                            <span className="text-[14px]" style={{ color: 'var(--text-dim)' }}>
                              /{snap.grenadeCap}
                            </span>
                          </span>
                          <span className="text-[11px] tracking-[0.1em]">
                            {snap.grenades[t] >= snap.grenadeCap ? 'LOCKER FULL' : `+1 · ${GRENADES[t].cost} SALVAGE`}
                          </span>
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <SpecialistPanel snap={snap} engine={engine} />
                )}
              </>
            )}
          </main>

          {/* ── Inspector / gunsmith ─────────────────────────────────────── */}
          <aside
            ref={inspectorRef}
            className="border-t lg:border-t-0 lg:border-l lg:overflow-y-auto aaa-scroll px-4 py-4"
            style={{ borderColor: 'var(--border-hair)', background: 'var(--bg-panel)' }}
          >
            <div className="flex items-baseline justify-between">
              <div className="tp-head flex items-center gap-2" style={{ color: 'var(--signal-amber)' }}><Icon name="mod" size={15} /> Gunsmith</div>
              <div className="tp-label">Inspector</div>
            </div>
            <div className="tp-rule my-2" />

            {!selectedWeapon && !selectedMod && (
              <div className="py-16 text-center">
                <div className="tp-display text-[64px]" style={{ color: 'var(--border-strong)' }}>
                  —
                </div>
                <div className="tp-label mt-2 leading-relaxed">
                  เลือกปืนหรือชุดแต่ง
                  <br />
                  จาก Squad หรือ Mod Storage
                </div>
              </div>
            )}

            {selectedWeapon && (
              <WeaponInspector
                key={selectedWeapon.uid}
                snap={snap}
                engine={engine}
                weapon={selectedWeapon}
                owner={selectedWeaponOwner}
                onOpenGunsmith={() => setGunsmithUid(selectedWeapon.uid)}
                onCleared={() => {
                  setSelectedKind(null);
                  setSelectedUid(null);
                }}
              />
            )}

            {selectedMod &&
              (() => {
                const def = ATTACHMENT_BY_ID[selectedMod.baseId];
                if (!def) return null;
                const targets = [
                  ...snap.operators
                    .filter((o) => o.weapon)
                    .map((o) => ({ label: `${o.callsign.split(' ')[0]} · ${WEAPON_BY_ID[o.weapon!.baseId]?.name}`, weapon: o.weapon!, cls: o.unitClass })),
                  ...snap.inventoryWeapons.map((w) => ({
                    label: `Storage · ${WEAPON_BY_ID[w.baseId]?.name} Mk.${MK_TIERS[w.mk].roman}`,
                    weapon: w,
                    cls: null,
                  })),
                ];
                return (
                  <div className="tp-fade" key={selectedMod.uid}>
                    <div className="tp-label">{SLOT_LABELS[def.slot].en}</div>
                    <div className="text-[16px] mt-0.5" style={{ fontWeight: 500 }}>
                      {def.name}
                    </div>
                    <div className="text-[11.5px] mt-1.5" style={{ color: 'var(--signal-ok)' }}>{def.statText}</div>
                    <div className="text-[10.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {def.tradeoffText}
                    </div>
                    <button
                      className="tp-chip mt-3"
                      onClick={() => {
                        engine.sellAttachment(selectedMod.uid);
                        setSelectedKind(null);
                        setSelectedUid(null);
                      }}
                    >
                      SELL · +{attachmentSellValue(def.id)} SALVAGE
                    </button>
                    <div className="tp-label mt-4 mb-1.5">Mount on</div>
                    <div className="flex flex-col gap-1">
                      {targets.map(({ label, weapon, cls }) => {
                        const check = engine.canMountAttachment(weapon, selectedMod.baseId);
                        return (
                          <button
                            key={weapon.uid}
                            disabled={!check.ok}
                            onClick={() => {
                              engine.mountAttachmentOnWeapon(selectedMod.uid, weapon.uid);
                              select('WEAPON', weapon.uid);
                            }}
                            className="tp-item px-2.5 py-2 flex items-center gap-2"
                          >
                            {cls && <ClassIcon cls={cls} size={14} />}
                            <span className="min-w-0 flex-1">
                              <span className="block text-[11.5px] truncate">{label}</span>
                              <span className="block text-[10px]" style={{ color: check.ok ? 'var(--signal-ok)' : 'var(--signal-danger)' }}>
                                {check.ok ? `SLOTS ${weapon.attachments.length}/${MK_TIERS[weapon.mk].attachmentSlots} · MOUNT →` : check.reason}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
          </aside>
        </div>
      </div>
      {gunsmithUid && <GunsmithScreen snap={snap} engine={engine} weaponUid={gunsmithUid} onClose={closeGunsmith} />}
    </div>
  );
};

// ----------------------------------------------------------------------------
function WeaponInspector({
  snap,
  engine,
  weapon,
  owner,
  onCleared,
  onOpenGunsmith,
}: {
  snap: UISnapshot;
  engine: GameEngine;
  weapon: WeaponInstance;
  owner: UISnapshot['operators'][number] | null;
  onCleared: () => void;
  onOpenGunsmith: () => void;
}) {
  const def = WEAPON_BY_ID[weapon.baseId];
  const st = computeEffectiveWeaponStats(weapon, owner, snap.doctrines, false);
  const isInStorage = !owner;
  const duplicate = isInStorage
    ? snap.inventoryWeapons.find((o) => o.uid !== weapon.uid && o.baseId === weapon.baseId && o.mk === weapon.mk)
    : null;

  const spec: [string, string | number][] = [
    ['Dmg', st.pellets > 1 ? `${st.dmgPerPellet}×${st.pellets}` : st.dmgPerPellet],
    ['Rpm', st.rpm],
    ['Hit', `${st.baseHitPct}`],
    ['Pen', st.pen],
    ['Rng', st.range],
    ['Rld', st.reload],
  ];

  return (
    <div className="tp-fade">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="tp-label">
            {def.category} · {def.caliber}
          </div>
          <div className="text-[16px] leading-tight mt-0.5" style={{ fontWeight: 500 }}>
            {def.name}
          </div>
          {weapon.tier && (
            <span className="tier-chip mt-1 inline-block" data-tier={weapon.tier}>
              {WEAPON_TIERS[weapon.tier].code} {WEAPON_TIERS[weapon.tier].name}
            </span>
          )}
        </div>
        <div className="tp-display text-[40px] shrink-0" style={{ color: 'var(--signal-amber)' }}>
          {MK_TIERS[weapon.mk].roman}
        </div>
      </div>

      <div className="tp-frame tp-scan border mt-3 p-2" style={{ borderColor: 'var(--border-hair)' }}>
        <WeaponCardSvg weaponId={weapon.baseId} optic={snap.optic} attachments={weapon.attachments} className="w-full h-28" />
      </div>

      <div className="tp-grid grid-cols-3 mt-3">
        {spec.map(([k, v], i) => (
          <div key={k} className="tp-cell tp-reveal" style={{ ['--i' as string]: i }}>
            <div className="tp-num text-[24px]">{v}</div>
            <div className="tp-label mt-1">{k}</div>
          </div>
        ))}
      </div>

      {owner && (
        <div className="mt-3 flex items-center gap-2 text-[11px]" style={{ color: CLASS_STYLE[owner.unitClass].accent }}>
          <ClassIcon cls={owner.unitClass} size={14} />
          <span>
            {owner.callsign.split(' ')[0]} · {st.proficiencyLabel}
          </span>
        </div>
      )}

      <button className="aaa-btn-amber w-full mt-4 px-3 py-2 text-[12px] inline-flex items-center justify-center gap-2" onClick={onOpenGunsmith}>
        <Icon name="mods" size={14} /> Open gunsmith · full bench
      </button>

      <div className="mt-3">
        <GunsmithBench snap={snap} engine={engine} weapon={weapon} />
      </div>

      {isInStorage && (
        <>
          <div className="tp-label mt-4 mb-1.5">Equip to</div>
          <div className="flex flex-col gap-1">
            {snap.operators.map((op) => {
              const check = engine.canEquipWeapon(op.id, weapon.uid);
              const pv = computeEffectiveWeaponStats(weapon, op, snap.doctrines, false);
              return (
                <button
                  key={op.id}
                  disabled={!check.ok}
                  onClick={() => engine.equipWeapon(op.id, weapon.uid)}
                  className="tp-item px-2.5 py-2 flex items-center gap-2"
                >
                  <ClassIcon cls={op.unitClass} size={16} />
                  <span className="min-w-0 flex-1">
                    <span className="flex justify-between text-[11.5px]">
                      <span className="truncate">{op.callsign.split(' ')[0]}</span>
                      <span
                        className="tp-label"
                        style={{
                          color:
                            pv.proficiency === 'PENALTY'
                              ? 'var(--signal-danger)'
                              : pv.proficiency === 'OPTIMAL'
                              ? 'var(--signal-ok)'
                              : undefined,
                        }}
                      >
                        {pv.proficiency}
                      </span>
                    </span>
                    <span className="block text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {check.ok ? `HIT ${pv.baseHitPct}% · RPM ${pv.rpm}${op.weapon ? ' · swaps current gun' : ''}` : check.reason}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-col gap-1.5">
            <button
              onClick={() => engine.mergeWeapon(weapon.uid)}
              disabled={!duplicate || weapon.mk >= CAPS.MAX_MK}
              className={`py-2 text-[11px] tracking-[0.12em] ${duplicate && weapon.mk < CAPS.MAX_MK ? 'aaa-btn-amber' : 'aaa-btn'}`}
            >
              {weapon.mk >= CAPS.MAX_MK
                ? 'MAX TIER · Mk.III'
                : duplicate
                ? `MERGE DUPLICATE → Mk.${MK_TIERS[(weapon.mk + 1) as 2 | 3].roman}`
                : 'NEED A DUPLICATE TO MERGE'}
            </button>
            <button
              onClick={() => {
                engine.dismantleWeapon(weapon.uid);
                onCleared();
              }}
              className="py-1.5 tp-chip"
            >
              Dismantle · +{ECONOMY.dismantleWeaponSalvage(def.cost, weapon.mk)} salvage · +1 part
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function SubTab({ on, onClick, icon, children }: { on: boolean; onClick: () => void; icon?: IconName; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`px-2.5 py-1 text-[10.5px] font-mono-tech tracking-[0.08em] inline-flex items-center gap-1.5 ${on ? 'aaa-btn-amber' : 'aaa-btn'}`}
    >
      {icon && <Icon name={icon} size={13} />}
      {children}
    </button>
  );
}

function Stat({ label, value, accent, icon }: { label: string; value: number | string; accent?: string; icon?: IconName }) {
  return (
    <div className="text-right">
      <div className="tp-num text-[30px]" style={accent ? { color: accent } : undefined}>{value}</div>
      <div className="tp-label mt-0.5 inline-flex items-center gap-1">
        {icon && <Icon name={icon} size={11} color={accent} />}
        {label}
      </div>
    </div>
  );
}

function Mini({ label, v, warn, icon }: { label: string; v: React.ReactNode; warn?: boolean; icon?: IconName }) {
  return (
    <div>
      <div className="text-[12.5px] tabular-nums" style={{ fontWeight: 400, color: warn ? 'var(--text-main)' : undefined }}>
        {v}
      </div>
      <div className="tp-label !text-[8.5px] inline-flex items-center gap-1">
        {icon && <Icon name={icon} size={9} />}
        {label}
      </div>
    </div>
  );
}

function SectionHead({ no, title, sub, icon, children }: { no: string; title: string; sub: string; icon?: IconName; children?: React.ReactNode }) {
  return (
    <div className="mb-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-end gap-3">
          {icon && <Icon name={icon} size={30} color="var(--signal-amber)" className="mb-1" />}
          <span className="tp-display text-[34px]" style={{ color: 'var(--signal-amber)' }}>{no}</span>
          <div className="pb-0.5">
            <div className="tp-head">{title}</div>
            <div className="tp-label">{sub}</div>
          </div>
        </div>
        {children}
      </div>
      <div className="tp-rule mt-2" />
    </div>
  );
}

function CatFilter({ cat, setCat }: { cat: WeaponCategory | 'ALL'; setCat: (c: WeaponCategory | 'ALL') => void }) {
  return (
    <div className="flex flex-wrap gap-1 mb-3">
      {CATS.map((c) => (
        <button key={c} data-on={cat === c} onClick={() => setCat(c)} className="tp-chip inline-flex items-center gap-1.5">
          <Icon name={c === 'ALL' ? 'all' : `cat-${c}`} size={14} />
          {c}
        </button>
      ))}
    </div>
  );
}

function SlotFilter({ slot, setSlot }: { slot: AttachmentSlot | 'ALL'; setSlot: (s: AttachmentSlot | 'ALL') => void }) {
  return (
    <div className="flex flex-wrap gap-1 mb-3">
      {SLOTS.map((s) => (
        <button key={s} data-on={slot === s} onClick={() => setSlot(s)} className="tp-chip inline-flex items-center gap-1.5">
          <Icon name={s === 'ALL' ? 'all' : `slot-${s}`} size={13} />
          {s === 'ALL' ? 'ALL' : SLOT_LABELS[s].en}
        </button>
      ))}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="py-8 text-center text-[11px] border border-dashed mb-3" style={{ borderColor: 'var(--border-hair)', color: 'var(--text-dim)' }}>
      {children}
    </div>
  );
}
