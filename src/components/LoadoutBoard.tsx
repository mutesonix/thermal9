import { useEffect, useRef, useState } from 'react';
import { CLASSES, CLASS_STYLE, ECONOMY, MK_TIERS, WEAPON_BY_ID, classSkillsFor } from '../config/balance';
import { computeEffectiveWeaponStats, getRankDef } from '../game/combat';
import type { GameEngine } from '../game/engine';
import { WEAPON_TIERS } from '../game/meta';
import type { UISnapshot, WeaponInstance } from '../game/types';
import { WeaponCardSvg } from '../art/tacticalSvg';
import { ClassIcon } from '../art/classIcon';

/**
 * Squad loadout as a drag-and-drop board:
 *   soldier cards (drop a gun here = equip; drag between soldiers = swap)
 *   storage rail  (drop a soldier's gun here = unequip)
 *   dismantle bin (drop any gun here = scrap for salvage + 1 part, after a confirm)
 * Touch / no-drag fallback: tap a gun in storage, then EQUIP on a soldier.
 */
type Drag = { from: 'storage'; uid: string } | { from: 'op'; uid: string; opId: number };

const CAT_TH: Record<string, string> = { HANDGUN: 'ปืนพก', SMG: 'ปืนกลมือ', AR: 'ไรเฟิล', SHOTGUN: 'ลูกซอง', SNIPER: 'ซุ่มยิง', LMG: 'ปืนกล', LAUNCHER: 'เครื่องยิงระเบิด' };

export function LoadoutBoard({
  snap,
  engine,
  selectedUid,
  onSelect,
}: {
  snap: UISnapshot;
  engine: GameEngine;
  selectedUid: string | null;
  onSelect: (uid: string) => void;
}) {
  const [drag, setDragState] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null); // ref so drop handlers never see a stale render
  const setDrag = (d: Drag | null) => {
    dragRef.current = d;
    setDragState(d);
  };
  const [over, setOver] = useState<string | null>(null);
  const [scrap, setScrap] = useState<string | null>(null);
  const scrapBarRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scrap) scrapBarRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [scrap]);

  const armed = snap.inventoryWeapons.find((w) => w.uid === selectedUid) ?? null; // tap-to-equip fallback
  const allWeapons: WeaponInstance[] = [...snap.inventoryWeapons, ...snap.operators.map((o) => o.weapon).filter((w): w is WeaponInstance => !!w)];
  const scrapW = scrap ? allWeapons.find((w) => w.uid === scrap) ?? null : null;
  const scrapDef = scrapW ? WEAPON_BY_ID[scrapW.baseId] : null;

  const zone = (id: string, onDrop: (d: Drag) => void) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!dragRef.current) return;
      e.preventDefault();
      if (over !== id) setOver(id);
    },
    onDragLeave: () => over === id && setOver(null),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      const d = dragRef.current;
      if (d) onDrop(d);
      setDrag(null);
      setOver(null);
    },
  });
  const dragProps = (d: Drag) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', d.uid);
      setDrag(d);
    },
    onDragEnd: () => {
      setDrag(null);
      setOver(null);
    },
  });
  const hot = (id: string) => (over === id ? { outline: '1px solid var(--text-main)', background: 'rgba(255,255,255,0.06)' } : drag ? { outline: '1px dashed var(--border-strong)' } : {});

  return (
    <div className="flex flex-col gap-4">
      <div className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
        ลากปืนจากคลังไปวางบนทหาร = ติดตั้ง · ลากปืนระหว่างทหาร = สลับกัน · ลากกลับลงคลัง = ถอด · ลากลงช่อง DISMANTLE = แยกชิ้นส่วน
        <span style={{ color: 'var(--text-dim)' }}> (มือถือ: แตะปืนในคลัง แล้วกด EQUIP ที่ทหาร)</span>
      </div>

      {/* ── soldiers ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {snap.operators.map((op, i) => {
          const rank = getRankDef(op.level);
          const cls = CLASSES[op.unitClass];
          const accent = CLASS_STYLE[op.unitClass].accent;
          const def = op.weapon ? WEAPON_BY_ID[op.weapon.baseId] : null;
          const st = op.weapon ? computeEffectiveWeaponStats(op.weapon, op, snap.doctrines, false) : null;
          const zid = `op:${op.id}`;
          return (
            <div
              key={op.id}
              {...zone(zid, (d) => (d.from === 'storage' ? engine.equipWeapon(op.id, d.uid) : engine.swapWeapons(d.opId, op.id)))}
              className="tp-item tp-reveal p-3 flex flex-col gap-2 transition-[outline,background]"
              data-on={!!op.weapon && selectedUid === op.weapon.uid}
              style={{ ['--i' as string]: i, boxShadow: `inset 2px 0 0 ${accent}`, ...hot(zid) }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <ClassIcon cls={op.unitClass} size={24} />
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] truncate" style={{ fontWeight: 500 }}>
                    {rank.code} {op.callsign}
                  </div>
                  <div className="tp-label" style={{ color: accent }}>
                    {cls.name} · LV {op.level} · {op.kills} KILLS{op.wounded ? ' · WIA' : ''}
                  </div>
                </div>
              </div>

              {op.weapon && def && st ? (
                <div
                  {...dragProps({ from: 'op', uid: op.weapon.uid, opId: op.id })}
                  onClick={() => onSelect(op.weapon!.uid)}
                  className="cursor-grab active:cursor-grabbing border px-2.5 py-2"
                  style={{ borderColor: 'var(--border-hair)', background: 'rgba(255,255,255,0.025)' }}
                  title="ลากเพื่อสลับ / ถอด / แยกชิ้นส่วน · คลิกเพื่อเปิดช่างปืน"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="tp-label">IN HAND · {CAT_TH[def.category] ?? def.category}</span>
                    <span
                      className="tp-label"
                      style={{ color: st.proficiency === 'PENALTY' ? 'var(--accent-crimson)' : st.proficiency === 'OPTIMAL' ? accent : undefined }}
                    >
                      {st.proficiency === 'PENALTY' ? 'ผิดสาย −HIT' : st.proficiency === 'OPTIMAL' ? 'ตรงสาย' : st.proficiency}
                    </span>
                  </div>
                  <div className="text-[15px] mt-0.5 truncate" style={{ fontWeight: 500 }}>
                    {def.name}{' '}
                    <span style={{ color: 'var(--text-muted)' }}>Mk.{MK_TIERS[op.weapon.mk].roman}</span>
                    {op.weapon.tier && <span style={{ color: 'var(--text-muted)' }}> · {WEAPON_TIERS[op.weapon.tier].code}</span>}
                  </div>
                  <WeaponCardSvg weaponId={op.weapon.baseId} optic={snap.optic} attachments={op.weapon.attachments} className="w-full h-10 mt-1 pointer-events-none" />
                  <div className="grid grid-cols-4 gap-2 mt-1 text-[10.5px]">
                    <span>HIT {st.baseHitPct}%</span>
                    <span>PEN {st.pen}</span>
                    <span>{st.range}m</span>
                    <span>MOD {op.weapon.attachments.length}/{st.attachmentSlots}</span>
                  </div>
                </div>
              ) : (
                <div className="text-[11px] py-4 text-center border border-dashed" style={{ borderColor: 'var(--accent-crimson)', color: 'var(--accent-crimson)' }}>
                  UNARMED · ลากปืนมาวางตรงนี้
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1">
                {classSkillsFor(op.unitClass).map((sk) => {
                  const on = op.level >= sk.level;
                  return (
                    <span
                      key={sk.id}
                      title={sk.th}
                      className="text-[9.5px] tracking-[0.1em] px-1.5 py-0.5 border"
                      style={{ borderColor: on ? accent : 'var(--border-hair)', color: on ? accent : 'var(--text-dim)' }}
                    >
                      {sk.name}
                      {!on && ` · LV${sk.level}`}
                    </span>
                  );
                })}
                <span className="ml-auto flex gap-1">
                  {armed && (
                    <button className="tp-chip !py-0.5" onClick={() => engine.equipWeapon(op.id, armed.uid)}>
                      EQUIP ← {WEAPON_BY_ID[armed.baseId]?.name.split(' ')[0]}
                    </button>
                  )}
                  {op.weapon && (
                    <button onClick={() => engine.unequipWeapon(op.id)} className="tp-chip !py-0.5">
                      Unequip
                    </button>
                  )}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── storage rail + dismantle bin ─────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_170px] gap-2">
        <div {...zone('storage', (d) => d.from === 'op' && engine.unequipWeapon(d.opId))} className="p-2.5 border transition-[outline,background]" style={{ borderColor: 'var(--border-hair)', ...hot('storage') }}>
          <div className="flex items-baseline justify-between mb-2">
            <span className="tp-label">STORAGE · ปืนที่ไม่มีคนถือ</span>
            <span className="tp-num text-[16px]">{String(snap.inventoryWeapons.length).padStart(2, '0')}</span>
          </div>
          {snap.inventoryWeapons.length === 0 && (
            <div className="text-[11px] py-3" style={{ color: 'var(--text-dim)' }}>
              ว่าง · ซื้อปืนที่หน้า Requisition หรือลากปืนของทหารมาเก็บ
            </div>
          )}
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-1.5">
            {snap.inventoryWeapons.map((w) => {
              const def = WEAPON_BY_ID[w.baseId];
              const on = selectedUid === w.uid;
              return (
                <div
                  key={w.uid}
                  {...dragProps({ from: 'storage', uid: w.uid })}
                  onClick={() => onSelect(w.uid)}
                  className="cursor-grab active:cursor-grabbing px-2 py-1.5 border"
                  style={{ borderColor: on ? 'var(--text-main)' : 'var(--border-hair)', background: on ? 'rgba(255,255,255,0.06)' : undefined }}
                >
                  <div className="tp-label truncate">
                    {CAT_TH[def?.category ?? ''] ?? def?.category}
                    {w.tier ? ` · ${WEAPON_TIERS[w.tier].code}` : ''}
                  </div>
                  <div className="text-[11.5px] truncate">
                    {def?.name} <span style={{ color: 'var(--text-muted)' }}>Mk.{MK_TIERS[w.mk].roman}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div
          {...zone('scrap', (d) => setScrap(d.uid))}
          className="p-2.5 border border-dashed flex flex-col items-center justify-center text-center gap-1 min-h-[86px] transition-[outline,background]"
          style={{ borderColor: 'var(--accent-crimson)', color: 'var(--accent-crimson)', ...hot('scrap') }}
        >
          <span className="tp-num text-[20px]">⌫</span>
          <span className="text-[11px] tracking-[0.12em]">DISMANTLE</span>
          <span className="text-[10px]" style={{ color: 'var(--text-dim)' }}>
            ลากปืนมาเพื่อแยกชิ้นส่วน
          </span>
        </div>
      </div>

      {scrapW && scrapDef && (
        <div ref={scrapBarRef} className="flex flex-wrap items-center gap-3 p-2.5 border tp-fade" style={{ borderColor: 'var(--accent-crimson)' }}>
          <span className="text-[12px] flex-1 min-w-[200px]">
            แยกชิ้นส่วน {scrapDef.name} Mk.{MK_TIERS[scrapW.mk].roman}? ได้ +{ECONOMY.dismantleWeaponSalvage(scrapDef.cost, scrapW.mk)} Salvage · +1 Part
            {scrapW.attachments.length > 0 && ' · ของแต่งบนปืนกลับเข้าคลัง'}
            {scrapW.tier && ' · ⚠ ปืน Vault'}
          </span>
          <button
            className="tp-chip"
            style={{ color: 'var(--accent-crimson)', borderColor: 'var(--accent-crimson)' }}
            onClick={() => {
              engine.scrapWeapon(scrapW.uid);
              setScrap(null);
            }}
          >
            CONFIRM
          </button>
          <button className="tp-chip" onClick={() => setScrap(null)}>
            CANCEL
          </button>
        </div>
      )}
    </div>
  );
}
