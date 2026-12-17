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
  classSkillsFor,
  attachmentSellValue,
  categoryColor,
  CATEGORY_CLASS,
  type AttachmentSlot,
  type WeaponCategory,
} from '../config/balance';
import { computeEffectiveWeaponStats, getRankDef } from '../game/combat';
import { GRENADES, type GameEngine } from '../game/engine';
import { WEAPON_TIERS } from '../game/meta';
import type { UISnapshot, WeaponInstance } from '../game/types';
import { WeaponCardSvg } from '../art/tacticalSvg';
import { ClassIcon } from '../art/classIcon';
import { GunsmithBench } from './GunsmithBench';
import { LoadoutBoard } from './LoadoutBoard';
import { FobLogistics, SpecialistPanel } from './FobPanels';

/**
 * ARMORY — technical-poster layout.
 *  left rail  : sections (squad / storage / requisition / mods / fob) with live counts
 *  main stage : the section's list, filterable by weapon family
 *  inspector  : always-on spec sheet + gunsmith + equip/merge for whatever is selected
 */
interface ArmoryModalProps {
  snap: UISnapshot;
  engine: GameEngine;
  onClose: () => void;
}

type Section = 'SQUAD' | 'STORAGE' | 'GUNS' | 'MODS' | 'FOB';
const CATS: (WeaponCategory | 'ALL')[] = ['ALL', 'AR', 'SMG', 'LMG', 'SNIPER', 'SHOTGUN', 'HANDGUN', 'LAUNCHER'];
const SLOTS: (AttachmentSlot | 'ALL')[] = ['ALL', 'optic', 'muzzle', 'rail', 'underbarrel', 'magazine', 'trigger', 'ammo'];

const pad = (n: number, w = 2) => String(Math.max(0, Math.floor(n))).padStart(w, '0');

export const ArmoryModal: React.FC<ArmoryModalProps> = ({ snap, engine, onClose }) => {
  const [section, setSection] = useState<Section>('SQUAD');
  const [cat, setCat] = useState<WeaponCategory | 'ALL'>('ALL');
  const [slot, setSlot] = useState<AttachmentSlot | 'ALL'>('ALL');
  const [selectedKind, setSelectedKind] = useState<'WEAPON' | 'MOD' | null>(null);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);

  const inspectorRef = useRef<HTMLElement | null>(null);
  const select = (kind: 'WEAPON' | 'MOD', uid: string) => {
    setSelectedKind(kind);
    setSelectedUid(uid);
    // Stacked (phone / tablet portrait) layout: bring the gunsmith into view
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

  const recruitCost = ECONOMY.recruitCost(snap.operators.length);
  const repairCost = ECONOMY.repairCost(snap.wave);
  const wallCost = ECONOMY.wallUpgradeCost(snap.wallLevel);
  const canRepair =
    snap.phase === 'PREP' &&
    snap.repairsThisWave < ECONOMY.MAX_REPAIRS_PER_WAVE &&
    snap.baseHp < snap.baseMaxHp &&
    snap.scrap >= repairCost;

  const storageCount = snap.inventoryWeapons.length + snap.inventoryAttachments.length;
  const unarmed = snap.operators.filter((o) => !o.weapon).length;
  const nadeCount = snap.grenades.frag + snap.grenades.flash + snap.grenades.stun;

  const sections: { id: Section; no: string; label: string; th: string; count: string; alert?: boolean }[] = [
    { id: 'SQUAD', no: '01', label: 'Squad loadout', th: 'ทหารและปืนที่ถือ', count: `${snap.operators.length}/${snap.squadCap}`, alert: unarmed > 0 },
    { id: 'STORAGE', no: '02', label: 'Storage', th: 'ปืน/ชุดแต่งในคลัง', count: pad(storageCount) },
    { id: 'GUNS', no: '03', label: 'Requisition', th: 'ซื้อปืน (Salvage)', count: pad(WEAPONS.filter((w) => engine.weaponUnlocked(w.unlockWave)).length) },
    { id: 'MODS', no: '04', label: 'Attachments', th: 'ซื้อชุดแต่ง (Parts)', count: pad(ATTACHMENTS.filter((a) => !a.prototypeOnly).length) },
    { id: 'FOB', no: '05', label: 'FOB & ordnance', th: 'กำแพง ซ่อม ระเบิด', count: pad(nadeCount) },
  ];

  const filteredStorage = useMemo(
    () => snap.inventoryWeapons.filter((w) => cat === 'ALL' || WEAPON_BY_ID[w.baseId]?.category === cat),
    [snap.inventoryWeapons, cat]
  );
  const filteredMods = useMemo(
    () => snap.inventoryAttachments.filter((a) => slot === 'ALL' || ATTACHMENT_BY_ID[a.baseId]?.slot === slot),
    [snap.inventoryAttachments, slot]
  );

  return (
    <div className="fixed inset-0 z-40 bg-black/88 flex items-center justify-center p-2 sm:p-4 tp-fade" style={{ fontFamily: 'var(--font-ui)' }}>
      <div
        className="w-full max-w-[1240px] h-[96dvh] lg:h-[92vh] flex flex-col overflow-hidden border"
        style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-void)' }}
      >
        {/* ── Header: poster title + resources as big numerals ───────────────── */}
        <div className="px-5 pt-4 pb-3 flex flex-wrap items-end justify-between gap-4 border-b" style={{ borderColor: 'var(--border-hair)' }}>
          <div className="flex items-end gap-4">
            <div className="tp-display text-[46px]">A1</div>
            <div className="pb-1">
              <div className="tp-head">Armory &amp; gunsmith</div>
              <div className="tp-label mt-0.5">คลังแสง · ปรับแต่งอาวุธ · กำลังพล</div>
            </div>
          </div>
          <div className="flex items-end gap-6">
            <Stat label="Salvage" value={snap.scrap} />
            <Stat label="Parts" value={snap.parts} />
            <Stat label="Wave" value={pad(snap.wave)} />
            <button onClick={onClose} className="tp-chip mb-1">
              ESC · Close
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden grid grid-cols-1 lg:grid-cols-[210px_minmax(0,1fr)_340px]">
          {/* ── Left rail ─────────────────────────────────────────────────── */}
          <nav
            className="border-b lg:border-b-0 lg:border-r flex lg:flex-col overflow-x-auto lg:overflow-visible lg:py-3 sticky top-0 lg:static z-10 h-[74px] min-h-[74px] lg:h-auto lg:min-h-0"
            style={{ borderColor: 'var(--border-hair)', background: 'var(--bg-void)' }}
          >
            {sections.map((s, i) => (
              <button
                key={s.id}
                data-on={section === s.id}
                onClick={() => setSection(s.id)}
                className="tp-tab tp-reveal shrink-0 !w-auto min-w-[160px] lg:!w-full lg:min-w-0"
                style={{ ['--i' as string]: i }}
              >
                <span className="flex flex-col">
                  <span className="text-[10px] tracking-[0.2em]" style={{ color: 'var(--text-dim)' }}>
                    {s.no}
                  </span>
                  <span className="text-[13px] tracking-[0.04em]" style={{ fontWeight: 450 }}>
                    {s.label}
                  </span>
                  <span className="text-[10px]" style={{ color: 'var(--text-dim)' }}>
                    {s.th}
                  </span>
                </span>
                <span className="tp-num text-[20px]" style={{ color: s.alert ? 'var(--accent-crimson)' : undefined }}>
                  {s.count}
                </span>
              </button>
            ))}
            <div className="hidden lg:block mt-auto px-4 pt-4 tp-label leading-relaxed">
              ซื้อปืนซ้ำ → Merge Mk.I→III
              <br />
              Mk เพิ่มช่องแต่ง 1 / 2 / 3
              <br />
              ปืนนอกสาย −15 HIT
            </div>
          </nav>

          {/* ── Main stage ────────────────────────────────────────────────── */}
          <main className="min-w-0 lg:overflow-y-auto px-3 sm:px-5 py-4" key={section}>
            {section === 'SQUAD' && (
              <>
                <SectionHead no="01" title="Squad loadout" sub="ใครถือปืนอะไร · ลากวางเพื่อติดตั้ง สลับ หรือแยกชิ้นส่วน">
                  <button
                    onClick={() => engine.recruitOperator()}
                    disabled={snap.operators.length >= snap.squadCap || snap.scrap < recruitCost}
                    className="tp-chip disabled:opacity-35"
                  >
                    {snap.operators.length >= snap.squadCap ? `Barracks full · upgrade FOB` : `+ Recruit · ${recruitCost}`}
                  </button>
                </SectionHead>
                <LoadoutBoard snap={snap} engine={engine} selectedUid={selectedUid} onSelect={(uid) => select('WEAPON', uid)} />

                {snap.doctrines.length > 0 && (
                  <div className="mt-4">
                    <div className="tp-label mb-1.5">
                      Active doctrines {snap.doctrines.length}/{CAPS.MAX_DOCTRINES}
                    </div>
                    <div className="tp-grid grid-cols-2">
                      {snap.doctrines.map((did) => (
                        <div key={did} className="tp-cell">
                          <div className="text-[12px]">{DOCTRINE_BY_ID[did].name}</div>
                          <div className="tp-label">{DOCTRINE_BY_ID[did].thaiName}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {section === 'STORAGE' && (
              <>
                <SectionHead no="02" title="Storage" sub="ปืนที่ยังไม่มีคนถือ และชุดแต่งที่ยังไม่ติดตั้ง" />
                <CatFilter cat={cat} setCat={setCat} />
                {filteredStorage.length === 0 && (
                  <Empty>
                    ไม่มีปืน{cat === 'ALL' ? '' : ` ประเภท ${cat}`}ในคลัง —{' '}
                    <button className="underline" onClick={() => setSection('GUNS')}>
                      ไปหน้า Requisition
                    </button>
                  </Empty>
                )}
                <div className="grid grid-cols-2 xl:grid-cols-3 gap-2">
                  {filteredStorage.map((w, i) => (
                    <WeaponTile
                      key={w.uid}
                      w={w}
                      i={i}
                      on={selectedUid === w.uid}
                      optic={snap.optic}
                      onClick={() => select('WEAPON', w.uid)}
                      dupes={snap.inventoryWeapons.filter((x) => x.baseId === w.baseId && x.mk === w.mk).length}
                    />
                  ))}
                </div>

                <div className="mt-5 mb-2 flex items-baseline justify-between">
                  <div className="tp-head">Attachments in storage</div>
                  <div className="tp-num text-[20px]">{pad(snap.inventoryAttachments.length)}</div>
                </div>
                <SlotFilter slot={slot} setSlot={setSlot} />
                {filteredMods.length === 0 && <Empty>ยังไม่มีชุดแต่ง{slot === 'ALL' ? '' : ` ช่อง ${SLOT_LABELS[slot].en}`} — ซื้อในหน้า Attachments</Empty>}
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
                          <span>{SLOT_LABELS[def.slot].en}</span>
                          <span style={{ color: ATTACHMENT_TIERS[def.tier].color }}>{ATTACHMENT_TIERS[def.tier].label}</span>
                        </span>
                        <span className="text-[12px]" style={{ fontWeight: 500, color: def.tier === 'basic' ? undefined : ATTACHMENT_TIERS[def.tier].color }}>
                          {def.name}
                        </span>
                        <span className="text-[10.5px]" style={{ color: 'var(--text-main)' }}>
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
              </>
            )}

            {section === 'GUNS' && (
              <>
                <SectionHead no="03" title="Requisition" sub="ซื้อปืน Mk.I ด้วย Salvage · ซื้อซ้ำเพื่อ Merge" />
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
                          <span>{owned > 0 ? `OWNED ${owned}` : ''}</span>
                        </div>
                        <WeaponCardSvg weaponId={w.id} optic={snap.optic} className="w-full h-16" />
                        <div className="text-[12px] truncate" style={{ fontWeight: 500 }}>
                          {w.name}
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <Mini label="Dmg" v={w.pellets > 1 ? `${w.dmg}×${w.pellets}` : w.dmg} />
                          <Mini label="Pen" v={w.pen} warn={w.pen >= 55} />
                          <Mini label="Rng" v={`${w.range}m`} />
                        </div>
                        <button
                          onClick={() => engine.buyWeapon(w.id)}
                          disabled={!canAfford || !!engine.sideOp}
                          className="mt-1 py-1.5 text-[11px] tracking-[0.12em] c2-btn-amber disabled:opacity-35"
                        >
                          {w.lootOnly ? 'LOOT ONLY · BOSS / SIDE OPS' : locked ? `LOCKED · WAVE ${w.unlockWave}` : m2Owned ? 'EMPLACEMENT OWNED' : `BUY · ${w.cost}`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {section === 'MODS' && (
              <>
                <SectionHead no="04" title="Attachments" sub="ร้านขายแค่ BASIC · class อื่นต้อง loot จากซอมบี้ / มินิบอส / บอส" />
                <SlotFilter slot={slot} setSlot={setSlot} />
                {/* Loot class legend */}
                <div className="flex flex-wrap gap-x-4 gap-y-1 mb-3 text-[10px] tracking-[0.12em]">
                  {TIER_ORDER.map((t) => (
                    <span key={t} className="flex items-center gap-1.5">
                      <i className="inline-block w-2 h-2" style={{ background: ATTACHMENT_TIERS[t].color }} />
                      <span style={{ color: ATTACHMENT_TIERS[t].color }}>{ATTACHMENT_TIERS[t].label}</span>
                      <span style={{ color: 'var(--text-dim)' }}>· {ATTACHMENT_TIERS[t].source}</span>
                    </span>
                  ))}
                </div>
                <div className="tp-grid grid-cols-1">
                  {[...ATTACHMENTS]
                    .filter((a) => slot === 'ALL' || a.slot === slot)
                    .sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier))
                    .map((att, i) => {
                      const tier = ATTACHMENT_TIERS[att.tier];
                      const owned = snap.inventoryAttachments.filter((x) => x.baseId === att.id).length;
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
                                <span className="ml-2 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                  ×{owned} IN STORAGE
                                </span>
                              )}
                            </div>
                            <div className="text-[10.5px]">{att.statText}</div>
                            <div className="text-[10px]" style={{ color: 'var(--text-dim)' }}>
                              {att.tradeoffText}
                            </div>
                          </div>
                          {att.tier === 'basic' ? (
                            <button
                              onClick={() => engine.buyAttachment(att.id)}
                              disabled={snap.parts < att.partsCost || !!engine.sideOp}
                              className="px-3 py-1.5 text-[11px] tracking-[0.1em] c2-btn-amber shrink-0 disabled:opacity-35"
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

            {section === 'FOB' && (
              <>
                <SectionHead no="05" title="FOB & ordnance" sub="อัปเกรดฐาน (ทหาร / กระสุน / ระเบิด) ซื้อกระสุน ซ่อมฐาน และหน่วยพิเศษ" />
                <FobLogistics snap={snap} engine={engine} />
                <div className="mt-4 tp-label mb-1.5">Wall &amp; repairs</div>
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => engine.upgradeWall()} disabled={snap.scrap < wallCost} className="tp-item tp-reveal p-4 flex flex-col gap-2">
                    <span className="tp-label">Hesco wall</span>
                    <span className="tp-num text-[44px]">LV{snap.wallLevel}</span>
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      +{ECONOMY.WALL_UPGRADE_HP} max HP · ลวดหนามหน่วงศัตรู
                    </span>
                    <span className="text-[11px] tracking-[0.1em]">UPGRADE · {wallCost} SALVAGE</span>
                  </button>
                  <button onClick={() => engine.repairFob()} disabled={!canRepair} className="tp-item tp-reveal p-4 flex flex-col gap-2" style={{ ['--i' as string]: 1 }}>
                    <span className="tp-label">
                      Repair {snap.repairsThisWave}/{ECONOMY.MAX_REPAIRS_PER_WAVE}
                    </span>
                    <span className="tp-num text-[44px]">{Math.round((snap.baseHp / Math.max(1, snap.baseMaxHp)) * 100)}%</span>
                    <div className="tp-bar">
                      <i style={{ width: `${(snap.baseHp / Math.max(1, snap.baseMaxHp)) * 100}%` }} />
                    </div>
                    <span className="text-[11px] tracking-[0.1em]">
                      {snap.phase === 'PREP' ? `+${ECONOMY.REPAIR_HP} HP · ${repairCost} SALVAGE` : 'PREP PHASE ONLY'}
                    </span>
                  </button>
                </div>
                <div className="mt-4 tp-label mb-1.5">Ordnance · เก็บได้ {snap.grenadeCap} ลูกต่อชนิด</div>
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
                <SpecialistPanel snap={snap} engine={engine} />
              </>
            )}
          </main>

          {/* ── Inspector / gunsmith ─────────────────────────────────────── */}
          <aside
            ref={inspectorRef}
            className="border-t lg:border-t-0 lg:border-l lg:overflow-y-auto px-4 py-4"
            style={{ borderColor: 'var(--border-hair)', background: 'var(--bg-panel)' }}
          >
            <div className="flex items-baseline justify-between">
              <div className="tp-head">Gunsmith</div>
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
                  จาก Squad หรือ Storage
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
                    <div className="text-[11.5px] mt-1.5">{def.statText}</div>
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
                              <span className="block text-[10px]" style={{ color: check.ok ? 'var(--text-muted)' : 'var(--accent-crimson)' }}>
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
}: {
  snap: UISnapshot;
  engine: GameEngine;
  weapon: WeaponInstance;
  owner: UISnapshot['operators'][number] | null;
  onCleared: () => void;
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
        <div className="tp-display text-[40px] shrink-0">{MK_TIERS[weapon.mk].roman}</div>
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

      <div className="mt-4">
        <GunsmithBench snap={snap} engine={engine} weapon={weapon} />
      </div>

      {isInStorage && (
        <>
          <div className="tp-label mt-4 mb-1.5">Equip to</div>
          <div className="flex flex-col gap-1">
            {snap.operators.map((op) => {
              const check = engine.canEquipWeapon(op.id, weapon.uid);
              const pv = computeEffectiveWeaponStats(weapon, op, snap.doctrines, false);
              const accent = CLASS_STYLE[op.unitClass].accent;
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
                          color: pv.proficiency === 'PENALTY' ? 'var(--accent-crimson)' : pv.proficiency === 'OPTIMAL' ? accent : undefined,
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
              className="py-2 c2-btn-amber text-[11px] tracking-[0.12em] disabled:opacity-35"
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

function WeaponTile({
  w,
  i,
  on,
  optic,
  onClick,
  dupes,
}: {
  w: WeaponInstance;
  i: number;
  on: boolean;
  optic: UISnapshot['optic'];
  onClick: () => void;
  dupes: number;
}) {
  const st = computeEffectiveWeaponStats(w, null, [], false);
  return (
    <button
      onClick={onClick}
      data-on={on}
      className="tp-item tp-reveal p-2.5 flex flex-col gap-1.5"
      style={{ ['--i' as string]: i, boxShadow: `inset 2px 0 0 ${categoryColor(st.category as WeaponCategory)}` }}
    >
      <div className="flex justify-between items-center tp-label">
        <span style={{ color: categoryColor(st.category as WeaponCategory) }}>{st.category}</span>
        <span className="flex items-center gap-1">
          {w.tier && (
            <span className="tier-chip" data-tier={w.tier}>
              {WEAPON_TIERS[w.tier].code}
            </span>
          )}
          Mk.{MK_TIERS[w.mk].roman}
        </span>
      </div>
      <WeaponCardSvg weaponId={w.baseId} optic={optic} attachments={w.attachments} className="w-full h-12" />
      <div className="text-[12px] truncate" style={{ fontWeight: 500 }}>
        {st.name}
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Mini label="Pen" v={st.pen} />
        <Mini label="Mods" v={`${w.attachments.length}/${st.attachmentSlots}`} />
        <Mini label="Merge" v={dupes >= 2 && w.mk < CAPS.MAX_MK ? 'READY' : '—'} />
      </div>
    </button>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="text-right">
      <div className="tp-num text-[30px]">{value}</div>
      <div className="tp-label mt-0.5">{label}</div>
    </div>
  );
}

function Mini({ label, v, warn }: { label: string; v: React.ReactNode; warn?: boolean }) {
  return (
    <div>
      <div className="text-[12.5px] tabular-nums" style={{ fontWeight: 400, color: warn ? 'var(--text-main)' : undefined }}>
        {v}
      </div>
      <div className="tp-label !text-[8.5px]">{label}</div>
    </div>
  );
}

function SectionHead({ no, title, sub, children }: { no: string; title: string; sub: string; children?: React.ReactNode }) {
  return (
    <div className="mb-3">
      <div className="flex items-end justify-between gap-3">
        <div className="flex items-end gap-3">
          <span className="tp-display text-[34px]">{no}</span>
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
        <button key={c} data-on={cat === c} onClick={() => setCat(c)} className="tp-chip">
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
        <button key={s} data-on={slot === s} onClick={() => setSlot(s)} className="tp-chip">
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
