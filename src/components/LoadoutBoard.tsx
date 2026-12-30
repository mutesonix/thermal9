import { useEffect, useRef, useState } from 'react';
import { CLASS_STYLE, ECONOMY, MK_TIERS, SOLDIER_PERKS, WEAPON_BY_ID, categoryColor, classSkillsFor } from '../config/balance';
import { computeEffectiveWeaponStats, findTwin, getRankDef, getXpProgress } from '../game/combat';
import { gunGroup } from '../game/guns';
import type { GameEngine } from '../game/engine';
import { WEAPON_TIERS } from '../game/meta';
import { TIRED_TH, isTired } from '../game/tired';
import type { UISnapshot, WeaponInstance } from '../game/types';
import { OperatorPortraitSvg, WeaponCardSvg } from '../art/tacticalSvg';
import { Icon, type IconName } from '../art/uiIcons';
import { ClassIcon } from '../art/classIcon';
import { CAT_TH, CLASS_TH, FIT } from './armory/gunStats';
import { soldierName } from './hud/soldierName';
import { TacAlt } from './Tac';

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

const LONG_PRESS_MS = 220;
const MOUSE_SLOP = 5;

export function LoadoutBoard({
  snap,
  engine,
  selectedUid,
  onSelect,
  onShop,
}: {
  snap: UISnapshot;
  engine: GameEngine;
  selectedUid: string | null;
  onSelect: (uid: string) => void;
  onShop?: () => void;
}) {
  const [drag, setDragState] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const overRef = useRef<string | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number; baseId: string } | null>(null);
  const [scrap, setScrap] = useState<string | null>(null);
  /** the soldier whose skill list is open */
  const [skillsOf, setSkillsOf] = useState<number | null>(null);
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
  /** a named gun is never taken apart in the campaign: there is no second one */
  const keeps = (uid: string) => !!engine.campaign && gunGroup(allWeapons.find((w) => w.uid === uid)?.baseId ?? 'G19') === 'named';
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
      {/* ── soldiers: the person leads, the gun is one of their slots ───── */}
      <div className="grid grid-cols-1 xl:grid-cols-2 2xl:grid-cols-3 gap-2">
        {snap.operators.map((op, i) => {
          const rank = getRankDef(op.level);
          const accent = CLASS_STYLE[op.unitClass].accent;
          const def = op.weapon ? WEAPON_BY_ID[op.weapon.baseId] : null;
          const st = op.weapon ? computeEffectiveWeaponStats(op.weapon, op, snap.doctrines, false) : null;
          const zid = `op:${op.id}`;
          const xp = getXpProgress(op.level, op.xp);
          const hp = Math.max(0, Math.round(op.hp ?? 100));
          const hpColor = op.wounded || hp < 35 ? 'var(--signal-danger)' : hp < 70 ? 'var(--signal-amber)' : 'var(--signal-ok)';
          const skills = classSkillsFor(op.unitClass);
          const known = skills.filter((s) => op.level >= s.level).length + op.perks.length;
          const open = skillsOf === op.id;
          return (
            <div
              key={op.id}
              {...zone(zid, (d) => (d.from === 'storage' ? engine.equipWeapon(op.id, d.uid) : d.opId !== op.id && engine.swapWeapons(d.opId, op.id)))}
              className="tp-item tp-reveal flex flex-col transition-[outline,background]"
              style={{ ['--i' as string]: i, ...hot(zid) }}
            >
              <div className="flex gap-3 p-3 pb-2.5">
                <OperatorPortraitSvg seed={op.portraitSeed} level={op.level} unitClass={op.unitClass} optic={snap.optic} className="w-[74px] h-[90px]" />
                <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                  <div className="flex items-baseline gap-2">
                    <span className="text-[16px] truncate" style={{ fontWeight: 500 }}>
                      {soldierName(op.callsign).name}
                    </span>
                    <span className="text-[12px] shrink-0" style={{ color: 'var(--signal-amber)' }}>
                      {rank.code}
                    </span>
                    {op.wounded ? (
                      <span className="ml-auto shrink-0 text-[12px]" style={{ color: 'var(--signal-danger)' }}>
                        บาดเจ็บ
                      </span>
                    ) : (
                      !snap.sideOp &&
                      isTired(op, snap.operators.length) && (
                        <span className="ml-auto shrink-0 text-[12px] flex items-center gap-1" style={{ color: 'var(--text-muted)' }} title={`ไปภารกิจต่อ: ${TIRED_TH.effect}`}>
                          <Icon name="tired" size={12} /> {TIRED_TH.label}
                        </span>
                      )
                    )}
                  </div>
                  <div className="text-[12.5px] flex items-center gap-1.5">
                    <ClassIcon cls={op.unitClass} size={16} /> {CLASS_TH[op.unitClass]}
                    <span className="ml-auto inline-flex items-center gap-1" style={{ color: 'var(--text-muted)' }} title="ฆ่าแล้ว">
                      <Icon name="kills" size={13} /> {op.kills}
                    </span>
                  </div>
                  <Bar icon="hp" label={`${hp} HP`} pct={hp} color={hpColor} />
                  <Bar icon="xp" label={`LV ${op.level}`} pct={xp.pct} color="var(--signal-amber)" title={xp.pct >= 100 ? 'พร้อมเลื่อนยศ' : `${xp.currentInTier}/${xp.tierSpan} XP`} />
                </div>
              </div>

              {/* carried gun */}
              <div className="px-3">
                {op.weapon && def && st ? (
                  <div
                    key={op.weapon.uid}
                    {...dragSource({ from: 'op', uid: op.weapon.uid, opId: op.id }, op.weapon.baseId)}
                    onClick={click(() => onSelect(op.weapon!.uid))}
                    className="tac-left relative cursor-grab active:cursor-grabbing border flex items-center gap-3 px-2.5 py-2"
                    style={{
                      touchAction: 'pan-y',
                      WebkitTouchCallout: 'none',
                      borderColor: selectedUid === op.weapon.uid ? 'var(--signal-amber)' : 'var(--border-hair)',
                      background: selectedUid === op.weapon.uid ? 'var(--signal-amber-bg)' : 'rgba(255,255,255,0.025)',
                    }}
                    title="ลากไปให้คนอื่น ลากลงคลัง หรือแตะเพื่อดูรายละเอียด"
                  >
                    <WeaponCardSvg weaponId={op.weapon.baseId} optic={snap.optic} attachments={op.weapon.attachments} className="w-[128px] h-[46px] shrink-0 pointer-events-none" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] truncate">{def.name}</div>
                      <div className="text-[12px] mt-0.5 flex flex-wrap gap-x-2.5" style={{ color: 'var(--text-muted)' }}>
                        <span>Mk.{MK_TIERS[op.weapon.mk].roman}</span>
                        <span className="inline-flex items-center gap-1" title="ของแต่ง">
                          <Icon name="mod" size={12} />
                          {op.weapon.attachments.length}/{st.attachmentSlots}
                        </span>
                        <span style={{ color: FIT[st.proficiency].color }}>{FIT[st.proficiency].th.split(' ')[0]}</span>
                        {op.weapon.tier && <span>{WEAPON_TIERS[op.weapon.tier].code}</span>}
                      </div>
                      <TwinTag weapon={op.weapon} stored={snap.inventoryWeapons} />
                    </div>
                  </div>
                ) : (
                  <div className="text-[13px] py-5 border border-dashed flex items-center justify-center gap-2" style={{ borderColor: 'var(--signal-danger)', color: 'var(--signal-danger)' }}>
                    <Icon name="gun" size={18} /> ไม่มีปืน ลากปืนมาวางตรงนี้
                  </div>
                )}
              </div>

              <div className="flex items-stretch gap-1.5 px-3 py-2.5">
                {armed && (
                  <TacAlt icon="gun" color="var(--signal-amber)" className="flex-1" onClick={() => engine.equipWeapon(op.id, armed.uid)}>
                    ถือ {WEAPON_BY_ID[armed.baseId]?.name.split(' ')[0]}
                  </TacAlt>
                )}
                {/* the picked gun only: modding is the amber button of its panel */}
                {op.weapon && selectedUid === op.weapon.uid && (
                  <TacAlt icon="unequip" onClick={() => engine.unequipWeapon(op.id)}>
                    ถอดปืน
                  </TacAlt>
                )}
                <button type="button" onClick={() => setSkillsOf(open ? null : op.id)} aria-expanded={open} className="ml-auto text-[12.5px] px-1.5 inline-flex items-center gap-1.5 hover:underline" style={{ color: open ? accent : 'var(--text-muted)' }}>
                  <Icon name="perk" size={14} /> ทักษะ {known}/{skills.length + op.perks.length}
                </button>
              </div>
              {open && (
                <ul className="px-3 pb-3 flex flex-col gap-1.5 text-[12px] leading-snug tp-fade">
                  {op.perks.map((pid) => {
                    const perk = SOLDIER_PERKS.find((p) => p.id === pid);
                    return (
                      <li key={pid} className="flex gap-2">
                        <Icon name="perk" size={14} color="var(--signal-amber)" className="mt-0.5 w-[34px]" />
                        <span>
                          {perk?.thaiName} · <span style={{ color: 'var(--text-muted)' }}>{perk?.desc}</span>
                        </span>
                      </li>
                    );
                  })}
                  {skills.map((sk) => {
                    const on = op.level >= sk.level;
                    return (
                      <li key={sk.id} className="flex gap-2" style={{ color: on ? undefined : 'var(--text-dim)' }}>
                        <span className="shrink-0 w-[34px]" style={{ color: on ? accent : undefined }}>
                          LV {sk.level}
                        </span>
                        <span>{sk.th}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      {/* ── gun rack + scrap bin ─────────────────────────── */}
      <div className={`grid grid-cols-1 gap-2 ${drag ? 'md:grid-cols-[minmax(0,1fr)_150px]' : ''}`}>
        <div {...zone('storage', (d) => d.from === 'op' && engine.unequipWeapon(d.opId))} className="p-3 border transition-[outline,background]" style={{ borderColor: 'var(--border-hair)', ...hot('storage') }}>
          <div className="flex items-center gap-2 mb-2.5 text-[14px]">
            <Icon name="storage" size={17} /> ปืนในคลัง
            <span style={{ color: 'var(--text-muted)' }}>{snap.inventoryWeapons.length}</span>
          </div>
          {snap.inventoryWeapons.length === 0 && (
            <div className="text-[13px] py-3 flex flex-wrap items-center gap-3" style={{ color: 'var(--text-muted)' }}>
              ยังไม่มีปืนสำรอง
              {onShop && (
                <TacAlt icon="shop" onClick={onShop}>
                  ไปซื้อปืน
                </TacAlt>
              )}
            </div>
          )}
          <div className="grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-2">
            {snap.inventoryWeapons.map((w) => {
              const def = WEAPON_BY_ID[w.baseId];
              const on = selectedUid === w.uid;
              return (
                <div
                  key={w.uid}
                  {...dragSource({ from: 'storage', uid: w.uid }, w.baseId)}
                  onClick={click(() => onSelect(w.uid))}
                  className="tac-lock relative cursor-grab active:cursor-grabbing px-2.5 pt-2 pb-2 border hover:bg-white/[0.04]"
                  style={{
                    touchAction: 'pan-y',
                    WebkitTouchCallout: 'none',
                    borderColor: on ? 'var(--signal-amber)' : 'var(--border-hair)',
                    background: on ? 'var(--signal-amber-bg)' : undefined,
                  }}
                >
                  <div className="flex items-center gap-1.5 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                    {def && <Icon name={`cat-${def.category}`} size={15} color={categoryColor(def.category)} />}
                    <span className="truncate">{def ? CAT_TH[def.category] : ''}</span>
                    <span className="ml-auto shrink-0">
                      Mk.{MK_TIERS[w.mk].roman}
                      {w.tier ? ` ${WEAPON_TIERS[w.tier].code}` : ''}
                    </span>
                  </div>
                  <WeaponCardSvg weaponId={w.baseId} optic={snap.optic} attachments={w.attachments} className="w-full h-[54px] my-1 pointer-events-none" />
                  <div className="text-[12.5px] truncate">{def?.name}</div>
                  <TwinTag weapon={w} stored={snap.inventoryWeapons} />
                </div>
              );
            })}
          </div>
        </div>
        {/* the bin only shows while a gun is in hand; a stored gun also has the button in its panel */}
        {drag && <div
          {...zone('scrap', (d) => (keeps(d.uid) ? engine.showRadio('ปืนมีชื่อ มีกระบอกเดียว แยกชิ้นส่วนไม่ได้') : setScrap(d.uid)))}
          className="p-3 border border-dashed flex md:flex-col items-center justify-center text-center gap-2 min-h-[72px] text-[12.5px] transition-[outline,background]"
          style={{ borderColor: 'var(--signal-danger)', color: 'var(--signal-danger)', ...hot('scrap') }}
        >
          <Icon name="dismantle" size={26} strokeWidth={1.3} />
          ลากปืนมาทิ้งที่นี่ เพื่อแยกชิ้นส่วน
        </div>}
      </div>

      {scrapW && scrapDef && (
        <div ref={scrapBarRef} className="flex flex-wrap items-center gap-3 p-3 border tac-drop" style={{ borderColor: 'var(--signal-danger)', background: 'var(--signal-danger-bg)' }}>
          <WeaponCardSvg weaponId={scrapW.baseId} optic={snap.optic} className="w-28 h-10 shrink-0" />
          <span className="text-[13px] leading-snug flex-1 min-w-[200px]">
            แยกชิ้นส่วน {scrapDef.name} Mk.{MK_TIERS[scrapW.mk].roman} ได้ {ECONOMY.dismantleWeaponSalvage(scrapDef.cost, scrapW.mk)} Salvage + 1 Part
            {scrapW.attachments.length > 0 && ' ของแต่งกลับเข้าคลัง'}
            {scrapW.tier && <span style={{ color: 'var(--signal-danger)' }}> ปืนนี้เป็นของถาวรใน Vault</span>}
          </span>
          <TacAlt
            icon="dismantle"
            color="var(--signal-danger)"
            onClick={() => {
              engine.scrapWeapon(scrapW.uid);
              setScrap(null);
            }}
          >
            แยกชิ้นส่วน
          </TacAlt>
          <TacAlt onClick={() => setScrap(null)}>เก็บไว้</TacAlt>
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

function Bar({ icon, label, pct, color, title }: { icon: IconName; label: string; pct: number; color: string; title?: string }) {
  return (
    <div className="flex items-center gap-2" title={title}>
      <Icon name={icon} size={13} color={color} />
      <div className="flex-1 h-[5px]" style={{ background: 'rgba(255,255,255,0.1)' }}>
        <div className="tac-grow tac-slide h-full" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color }} />
      </div>
      <span className="text-[12px] tabular-nums w-[48px] text-right" style={{ color: 'var(--text-muted)' }}>
        {label}
      </span>
    </div>
  );
}

/** a second gun of the same kind and Mk. is in storage: the two can be merged from the gun's own panel */
function TwinTag({ weapon, stored }: { weapon: WeaponInstance; stored: WeaponInstance[] }) {
  if (!findTwin(weapon, stored)) return null;
  return (
    <div className="mt-1 text-[11.5px] leading-snug inline-flex items-center gap-1" style={{ color: 'var(--signal-amber)' }}>
      <Icon name="gun" size={12} /> ปืนซ้ำ รวมเป็น Mk.{MK_TIERS[(weapon.mk + 1) as 2 | 3].roman} ได้
    </div>
  );
}
