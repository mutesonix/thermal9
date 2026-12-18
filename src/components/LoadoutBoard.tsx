import { useEffect, useRef, useState } from 'react';
import { CATEGORY_CLASS, CLASSES, CLASS_STYLE, ECONOMY, MK_TIERS, SOLDIER_PERKS, WEAPON_BY_ID, categoryColor, classSkillsFor } from '../config/balance';
import { computeEffectiveWeaponStats, getRankDef, getXpProgress } from '../game/combat';
import type { GameEngine } from '../game/engine';
import { WEAPON_TIERS } from '../game/meta';
import type { UISnapshot, WeaponInstance } from '../game/types';
import { OperatorPortraitSvg, WeaponCardSvg } from '../art/tacticalSvg';
import { Icon, type IconName } from '../art/uiIcons';
import { ClassIcon } from '../art/classIcon';

/**
 * Squad loadout board (round 16 revamp).
 *   soldier cards : the soldier leads (portrait, rank, HP/XP, perks, skills); the gun is their PRIMARY slot.
 *                   Drop a gun on the card = equip, drag between soldiers = swap
 *   storage rack  : photo tiles; drop a soldier's gun here = unequip
 *   dismantle bin : drop any gun here (or press its ⌫ button) = scrap for salvage + 1 part, after a confirm
 *
 * Drag runs on Pointer Events (not HTML5 drag-and-drop) so it works the same with a mouse, an
 * Apple Pencil and a finger on iPad / iPhone. Touch starts a drag on a short press so the page
 * can still be scrolled with a normal swipe.
 */
type Drag = { from: 'storage'; uid: string } | { from: 'op'; uid: string; opId: number };

const CAT_TH: Record<string, string> = { HANDGUN: 'ปืนพก', SMG: 'ปืนกลมือ', AR: 'ไรเฟิล', SHOTGUN: 'ลูกซอง', SNIPER: 'ซุ่มยิง', LMG: 'ปืนกล', LAUNCHER: 'เครื่องยิงระเบิด' };
const LONG_PRESS_MS = 220;
const MOUSE_SLOP = 5;

export function LoadoutBoard({
  snap,
  engine,
  selectedUid,
  onSelect,
  onGunsmith,
}: {
  snap: UISnapshot;
  engine: GameEngine;
  selectedUid: string | null;
  onSelect: (uid: string) => void;
  /** open the full-screen Gunsmith for this weapon (falls back to selecting it) */
  onGunsmith?: (uid: string) => void;
}) {
  const [drag, setDragState] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const overRef = useRef<string | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number; baseId: string } | null>(null);
  const [scrap, setScrap] = useState<string | null>(null);
  const scrapBarRef = useRef<HTMLDivElement>(null);
  const handlers = useRef<Record<string, (d: Drag) => void>>({});
  const suppressClick = useRef(false);

  useEffect(() => {
    if (scrap) scrapBarRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [scrap]);

  // While a finger drag is live, stop iOS from scrolling the page underneath it
  useEffect(() => {
    const block = (e: TouchEvent) => {
      if (dragRef.current) e.preventDefault();
    };
    document.addEventListener('touchmove', block, { passive: false });
    return () => document.removeEventListener('touchmove', block);
  }, []);

  const allWeapons: WeaponInstance[] = [...snap.inventoryWeapons, ...snap.operators.map((o) => o.weapon).filter((w): w is WeaponInstance => !!w)];
  const armed = snap.inventoryWeapons.find((w) => w.uid === selectedUid) ?? null; // tap-to-equip
  const scrapW = scrap ? allWeapons.find((w) => w.uid === scrap) ?? null : null;
  const scrapDef = scrapW ? WEAPON_BY_ID[scrapW.baseId] : null;

  const setOverId = (id: string | null) => {
    if (overRef.current !== id) {
      overRef.current = id;
      setOver(id);
    }
  };
  const zoneAt = (x: number, y: number) => (document.elementFromPoint(x, y)?.closest('[data-drop]') as HTMLElement | null)?.dataset.drop ?? null;

  /** Pointer drag source: mouse/pen start after a few px; touch after a short press */
  const dragSource = (d: Drag, baseId: string) => ({
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      const el = e.currentTarget as HTMLElement;
      const sx = e.clientX;
      const sy = e.clientY;
      const isTouch = e.pointerType === 'touch';
      let live = false;
      let timer = 0;
      const begin = (x: number, y: number) => {
        live = true;
        dragRef.current = d;
        setDragState(d);
        setGhost({ x, y, baseId });
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
        if (isTouch && navigator.vibrate) navigator.vibrate(12);
      };
      const move = (ev: PointerEvent) => {
        if (ev.pointerId !== e.pointerId) return;
        if (!live) {
          const dist = Math.hypot(ev.clientX - sx, ev.clientY - sy);
          if (isTouch) {
            if (dist > 10) cleanup(); // a swipe: let the page scroll
          } else if (dist > MOUSE_SLOP) begin(ev.clientX, ev.clientY);
          return;
        }
        setGhost({ x: ev.clientX, y: ev.clientY, baseId });
        setOverId(zoneAt(ev.clientX, ev.clientY));
      };
      const up = (ev: PointerEvent) => {
        if (ev.pointerId !== e.pointerId) return;
        if (live) {
          const id = zoneAt(ev.clientX, ev.clientY);
          if (id && handlers.current[id]) handlers.current[id](d);
          suppressClick.current = true;
          setTimeout(() => (suppressClick.current = false), 50);
        }
        cleanup();
      };
      const cleanup = () => {
        clearTimeout(timer);
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        if (live) {
          dragRef.current = null;
          setDragState(null);
          setGhost(null);
          setOverId(null);
        }
      };
      if (isTouch) timer = window.setTimeout(() => begin(sx, sy), LONG_PRESS_MS);
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    },
  });

  const zone = (id: string, onDrop: (d: Drag) => void) => {
    handlers.current[id] = onDrop;
    return { 'data-drop': id };
  };
  const hot = (id: string) =>
    over === id ? { outline: '2px solid var(--text-main)', background: 'rgba(255,255,255,0.07)' } : drag ? { outline: '1px dashed var(--border-strong)' } : {};
  const click = (fn: () => void) => () => {
    if (!suppressClick.current) fn();
  };

  return (
    <div className="flex flex-col gap-4 select-none">
      <div className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
        ลากปืนไปวางบนการ์ดทหาร = ติดตั้ง · ลากระหว่างทหาร = สลับ · ลากลงคลัง = ถอด · ลากลงถัง DISMANTLE หรือกด ⌫ = แยกชิ้นส่วน
        <span style={{ color: 'var(--text-dim)' }}> · iPad / iPhone: แตะค้างที่ปืนครู่หนึ่งแล้วลาก</span>
      </div>

      {/* ── soldiers: the person leads, the gun is one of their slots ───── */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-2">
        {snap.operators.map((op, i) => {
          const rank = getRankDef(op.level);
          const cls = CLASSES[op.unitClass];
          const accent = CLASS_STYLE[op.unitClass].accent;
          const def = op.weapon ? WEAPON_BY_ID[op.weapon.baseId] : null;
          const st = op.weapon ? computeEffectiveWeaponStats(op.weapon, op, snap.doctrines, false) : null;
          const zid = `op:${op.id}`;
          const gunColor = def ? categoryColor(def.category) : accent;
          const xp = getXpProgress(op.level, op.xp);
          const hp = Math.max(0, Math.round(op.hp ?? 100));
          const hpColor = op.wounded || hp < 35 ? 'var(--accent-crimson)' : hp < 70 ? 'var(--signal-amber)' : 'var(--signal-ok)';
          return (
            <div
              key={op.id}
              {...zone(zid, (d) => (d.from === 'storage' ? engine.equipWeapon(op.id, d.uid) : d.opId !== op.id && engine.swapWeapons(d.opId, op.id)))}
              className="tp-item tp-reveal p-0 flex flex-col transition-[outline,background] overflow-hidden"
              data-on={!!op.weapon && selectedUid === op.weapon.uid}
              style={{ ['--i' as string]: i, boxShadow: `inset 3px 0 0 ${accent}`, ...hot(zid) }}
            >
              {/* dossier: portrait + identity */}
              <div className="flex gap-3 p-3 pb-2.5">
                <div className="relative shrink-0">
                  <OperatorPortraitSvg seed={op.portraitSeed} level={op.level} unitClass={op.unitClass} optic={snap.optic} className="w-[84px] h-[104px]" />
                  <span
                    className="absolute left-0 bottom-0 flex items-center justify-center w-7 h-7"
                    style={{ background: 'rgba(5,5,5,0.85)', borderTop: `1px solid ${accent}`, borderRight: `1px solid ${accent}` }}
                    title={cls.name}
                  >
                    <ClassIcon cls={op.unitClass} size={18} />
                  </span>
                  {op.wounded && (
                    <span className="absolute right-0 top-0 px-1 text-[9px] tracking-[0.12em]" style={{ background: 'var(--accent-crimson)', color: '#000' }}>
                      WIA
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1 flex flex-col gap-1">
                  <div className="flex items-baseline gap-2 min-w-0">
                    <span className="tp-num text-[13px]" style={{ color: 'var(--signal-amber)' }}>{rank.code}</span>
                    <span className="text-[15px] truncate" style={{ fontWeight: 500 }}>{op.callsign}</span>
                  </div>
                  <div className="tp-label flex flex-wrap items-center gap-x-2.5 gap-y-0.5" style={{ color: accent }}>
                    <span>{cls.name}</span>
                    <span className="inline-flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
                      <Icon name="kills" size={11} /> {op.kills}
                    </span>
                  </div>
                  <Bar icon="hp" label={`HP ${hp}`} pct={hp} color={hpColor} />
                  <Bar icon="xp" label={xp.pct >= 100 ? `LV ${op.level} · MAX` : `LV ${op.level} · ${xp.currentInTier}/${xp.tierSpan} XP`} pct={xp.pct} color="var(--signal-amber)" />
                  <div className="flex flex-wrap items-center gap-1 mt-0.5">
                    {op.perks.map((pid) => {
                      const perk = SOLDIER_PERKS.find((p) => p.id === pid);
                      return (
                        <span key={pid} title={perk ? `${perk.thaiName} · ${perk.desc}` : pid} className="inline-flex items-center gap-1 text-[9.5px] tracking-[0.1em] px-1.5 py-0.5 border" style={{ borderColor: 'var(--signal-amber)', color: 'var(--signal-amber)' }}>
                          <Icon name="perk" size={10} /> {perk?.name ?? pid}
                        </span>
                      );
                    })}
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
                  </div>
                </div>
              </div>

              {/* carried gear: primary weapon slot */}
              <div className="px-3 pb-3">
                <div className="tp-label flex items-center gap-1.5 mb-1">
                  <Icon name="gun" size={12} /> PRIMARY · อาวุธหลัก
                </div>
                {op.weapon && def && st ? (
                  <div
                    {...dragSource({ from: 'op', uid: op.weapon.uid, opId: op.id }, op.weapon.baseId)}
                    onClick={click(() => onSelect(op.weapon!.uid))}
                    className="relative cursor-grab active:cursor-grabbing border flex items-center gap-2.5 px-2 py-1.5"
                    style={{ touchAction: 'pan-y', WebkitTouchCallout: 'none', borderColor: 'var(--border-hair)', background: 'rgba(255,255,255,0.025)', borderLeft: `2px solid ${gunColor}` }}
                    title="ลากเพื่อสลับ / ถอด / แยกชิ้นส่วน · คลิกเพื่อเปิดช่างปืน"
                  >
                    <WeaponCardSvg weaponId={op.weapon.baseId} optic={snap.optic} attachments={op.weapon.attachments} className="w-[132px] h-11 shrink-0 pointer-events-none" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[12.5px] truncate" style={{ fontWeight: 500 }}>
                        {def.name} <span style={{ color: 'var(--text-muted)' }}>Mk.{MK_TIERS[op.weapon.mk].roman}</span>
                        {op.weapon.tier && <span style={{ color: 'var(--text-muted)' }}> · {WEAPON_TIERS[op.weapon.tier].code}</span>}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2.5 text-[10.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        <span className="inline-flex items-center gap-1"><Icon name="hit" size={10} />{st.baseHitPct}%</span>
                        <span className="inline-flex items-center gap-1"><Icon name="pen" size={10} />{st.pen}</span>
                        <span className="inline-flex items-center gap-1"><Icon name="range" size={10} />{st.range}m</span>
                        <span className="inline-flex items-center gap-1"><Icon name="mod" size={10} />{op.weapon.attachments.length}/{st.attachmentSlots}</span>
                      </div>
                      <div
                        className="tp-label mt-0.5"
                        style={{ color: st.proficiency === 'PENALTY' ? 'var(--accent-crimson)' : st.proficiency === 'OPTIMAL' ? accent : undefined }}
                      >
                        {CAT_TH[def.category] ?? def.category} · {st.proficiency === 'PENALTY' ? 'ผิดสาย −HIT' : st.proficiency === 'OPTIMAL' ? 'ตรงสาย' : 'ใช้ได้'}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-[11px] py-4 text-center border border-dashed flex items-center justify-center gap-2" style={{ borderColor: 'var(--accent-crimson)', color: 'var(--accent-crimson)' }}>
                    <Icon name="gun" size={14} /> UNARMED · ลากปืนมาวางตรงนี้
                  </div>
                )}

                <div className="flex flex-wrap gap-1 justify-end mt-2">
                  {armed && (
                    <button className="tp-chip !py-1 inline-flex items-center gap-1" onClick={() => engine.equipWeapon(op.id, armed.uid)}>
                      <Icon name="gun" size={11} /> EQUIP ← {WEAPON_BY_ID[armed.baseId]?.name.split(' ')[0]}
                    </button>
                  )}
                  {op.weapon && (
                    <>
                      <button onClick={() => (onGunsmith ?? onSelect)(op.weapon!.uid)} className="tp-chip !py-1 inline-flex items-center gap-1">
                        <Icon name="mod" size={11} /> Gunsmith
                      </button>
                      <button onClick={() => engine.unequipWeapon(op.id)} className="tp-chip !py-1 inline-flex items-center gap-1">
                        <Icon name="unequip" size={11} /> Unequip
                      </button>
                      <button
                        onClick={() => setScrap(op.weapon!.uid)}
                        className="tp-chip !py-1 inline-flex items-center gap-1"
                        style={{ color: 'var(--accent-crimson)', borderColor: 'var(--accent-crimson)' }}
                      >
                        <Icon name="dismantle" size={11} /> Dismantle
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {/* ── storage rack + dismantle bin ─────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_170px] gap-2">
        <div
          {...zone('storage', (d) => d.from === 'op' && engine.unequipWeapon(d.opId))}
          className="p-2.5 border transition-[outline,background]"
          style={{ borderColor: 'var(--border-hair)', ...hot('storage') }}
        >
          <div className="flex items-baseline justify-between mb-2">
            <span className="tp-label inline-flex items-center gap-1.5"><Icon name="storage" size={12} /> STORAGE · ปืนที่ไม่มีคนถือ</span>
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
              const color = def ? categoryColor(def.category) : 'var(--border-hair)';
              return (
                <div
                  key={w.uid}
                  {...dragSource({ from: 'storage', uid: w.uid }, w.baseId)}
                  onClick={click(() => onSelect(w.uid))}
                  className="relative cursor-grab active:cursor-grabbing px-2 pt-1.5 pb-2 border"
                  style={{
                    touchAction: 'pan-y',
                    WebkitTouchCallout: 'none',
                    borderColor: on ? 'var(--text-main)' : 'var(--border-hair)',
                    borderTop: `2px solid ${color}`,
                    background: on ? 'rgba(255,255,255,0.06)' : undefined,
                  }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="tp-label truncate" style={{ color }}>
                      {def ? CLASSES[CATEGORY_CLASS[def.category]].shortTag : ''} · {CAT_TH[def?.category ?? ''] ?? def?.category}
                      {w.tier ? ` · ${WEAPON_TIERS[w.tier].code}` : ''}
                    </span>
                    <button
                      title="แยกชิ้นส่วน"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        setScrap(w.uid);
                      }}
                      className="shrink-0 px-1.5 leading-none text-[13px]"
                      style={{ color: 'var(--accent-crimson)' }}
                    >
                      ⌫
                    </button>
                  </div>
                  <WeaponCardSvg weaponId={w.baseId} optic={snap.optic} attachments={w.attachments} className="w-full h-14 my-0.5 pointer-events-none" />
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
          <Icon name="dismantle" size={24} />
          <span className="text-[11px] tracking-[0.12em]">DISMANTLE</span>
          <span className="text-[10px]" style={{ color: 'var(--text-dim)' }}>
            ลากปืนมาเพื่อแยกชิ้นส่วน
          </span>
        </div>
      </div>

      {scrapW && scrapDef && (
        <div ref={scrapBarRef} className="flex flex-wrap items-center gap-3 p-2.5 border tp-fade" style={{ borderColor: 'var(--accent-crimson)' }}>
          <WeaponCardSvg weaponId={scrapW.baseId} optic={snap.optic} className="w-28 h-10 shrink-0" />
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

      {/* floating gun under the finger / cursor while dragging */}
      {ghost && (
        <div
          className="fixed z-[200] pointer-events-none"
          style={{ left: ghost.x, top: ghost.y, transform: 'translate(-50%, -60%)', width: 150, filter: 'drop-shadow(0 6px 14px rgba(0,0,0,0.8))' }}
        >
          <WeaponCardSvg weaponId={ghost.baseId} optic={snap.optic} className="w-full h-12" />
        </div>
      )}
    </div>
  );
}

function Bar({ icon, label, pct, color }: { icon: IconName; label: string; pct: number; color: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <Icon name={icon} size={11} color={color} />
      <div className="flex-1 h-[5px]" style={{ background: 'rgba(255,255,255,0.08)' }}>
        <div className="h-full" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color }} />
      </div>
      <span className="text-[9.5px] tabular-nums tracking-[0.06em] w-[118px] text-right truncate" style={{ color: 'var(--text-muted)' }}>
        {label}
      </span>
    </div>
  );
}
