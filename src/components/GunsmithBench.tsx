import { useState } from 'react';
import {
  ATTACHMENTS,
  ATTACHMENT_BY_ID,
  ATTACHMENT_TIERS,
  MK_TIERS,
  SLOT_LABELS,
  WEAPON_BY_ID,
  WEAPON_SLOTS,
  type AttachmentSlot,
} from '../config/balance';
import type { GameEngine } from '../game/engine';
import type { UISnapshot, WeaponInstance } from '../game/types';
import { GunSvg } from '../art/weaponSvg';

/**
 * Gunsmith bench: the weapon is shown large with its real mount points. Click a point (muzzle, optic,
 * rail, underbarrel, magazine, trigger, ammo) to see what fits there: mount a part from storage,
 * fabricate one with PARTS and mount it in one step, or strip the current part back to storage.
 * Mounting onto an occupied point swaps parts. The Mk tier still limits how many points can be used.
 */
export function GunsmithBench({ snap, engine, weapon }: { snap: UISnapshot; engine: GameEngine; weapon: WeaponInstance }) {
  const def = WEAPON_BY_ID[weapon.baseId];
  const slots = WEAPON_SLOTS[def.category];
  const [slot, setSlot] = useState<AttachmentSlot>(slots[0]);
  const active = slots.includes(slot) ? slot : slots[0];
  const mounted = weapon.attachments.find((a) => ATTACHMENT_BY_ID[a]?.slot === active);
  const cap = MK_TIERS[weapon.mk].attachmentSlots;

  // only BASIC parts can be fabricated; higher classes come from loot (they show up under IN STORAGE)
  const fitting = ATTACHMENTS.filter((a) => a.slot === active && a.tier === 'basic');
  const owned = snap.inventoryAttachments.filter((a) => ATTACHMENT_BY_ID[a.baseId]?.slot === active);

  return (
    <div className="space-y-2">
      <div className="relative c2-surface border px-2 pt-1 pb-2" style={{ borderColor: 'var(--border-hair)' }}>
        <div className="flex justify-between text-[10px] font-mono-tech" style={{ color: 'var(--text-muted)' }}>
          <span>GUNSMITH · CLICK A MOUNT POINT</span>
          <span>
            MOUNTED {weapon.attachments.length}/{cap} (Mk.{MK_TIERS[weapon.mk].roman})
          </span>
        </div>
        <GunSvg
          weaponId={weapon.baseId}
          optic={snap.optic}
          attachments={weapon.attachments}
          className="w-full h-36"
          onSlot={setSlot}
          activeSlot={active}
        />
        <div className="flex flex-wrap gap-1">
          {slots.map((s) => {
            const m = weapon.attachments.find((a) => ATTACHMENT_BY_ID[a]?.slot === s);
            return (
              <button
                key={s}
                onClick={() => setSlot(s)}
                className={`px-1.5 py-0.5 text-[9px] font-mono-tech ${s === active ? 'c2-btn-amber' : 'c2-btn'}`}
                title={m ? ATTACHMENT_BY_ID[m]?.name : 'empty'}
              >
                {SLOT_LABELS[s].en}
                {m ? ' ●' : ''}
              </button>
            );
          })}
        </div>
      </div>

      <div className="c2-surface border p-2 space-y-1.5" style={{ borderColor: 'var(--border-hair)' }}>
        <div className="flex justify-between items-baseline">
          <div className="text-[11px] font-mono-tech font-bold">{SLOT_LABELS[active].en}</div>
          <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
            {SLOT_LABELS[active].th}
          </div>
        </div>

        {mounted ? (
          <div className="flex items-center justify-between gap-2 px-2 py-1 border text-[10px] font-mono-tech" style={{ borderColor: 'var(--border-strong)' }}>
            <div className="min-w-0">
              <div className="font-bold truncate" style={{ color: ATTACHMENT_TIERS[ATTACHMENT_BY_ID[mounted]?.tier ?? 'basic'].color }}>{ATTACHMENT_BY_ID[mounted]?.name}</div>
              <div style={{ color: 'var(--text-muted)' }}>{ATTACHMENT_BY_ID[mounted]?.statText}</div>
            </div>
            <button className="c2-btn px-2 py-1 shrink-0" onClick={() => engine.unmountAttachment(weapon.uid, mounted)}>
              STRIP
            </button>
          </div>
        ) : (
          <div className="text-[10px] font-mono-tech" style={{ color: 'var(--text-dim)' }}>
            EMPTY
          </div>
        )}

        {owned.length > 0 && (
          <div className="space-y-1">
            <div className="text-[9px] font-mono-tech" style={{ color: 'var(--text-muted)' }}>
              IN STORAGE
            </div>
            {owned.map((a) => {
              const d = ATTACHMENT_BY_ID[a.baseId];
              const check = engine.canMountAttachment(weapon, a.baseId);
              return (
                <button
                  key={a.uid}
                  disabled={!check.ok}
                  onClick={() => engine.mountAttachmentOnWeapon(a.uid, weapon.uid)}
                  className="w-full c2-btn px-2 py-1 text-left text-[10px] font-mono-tech"
                  style={{ borderLeft: `2px solid ${ATTACHMENT_TIERS[d.tier].color}` }}
                >
                  <div className="flex justify-between">
                    <span className="font-bold truncate" style={{ color: ATTACHMENT_TIERS[d.tier].color }}>
                      {d.name} · {ATTACHMENT_TIERS[d.tier].label}
                    </span>
                    <span>{mounted ? 'SWAP ▶' : 'MOUNT ▶'}</span>
                  </div>
                  <div style={{ color: check.ok ? 'var(--text-muted)' : 'var(--accent-crimson)' }}>{check.ok ? d.statText : check.reason}</div>
                </button>
              );
            })}
          </div>
        )}

        <div className="space-y-1">
          <div className="text-[9px] font-mono-tech" style={{ color: 'var(--text-muted)' }}>
            FABRICATE & MOUNT · PARTS {snap.parts}
          </div>
          {fitting.length === 0 && (
            <div className="text-[10px]" style={{ color: 'var(--text-dim)' }}>
              ยังไม่มีชุดแต่งสำหรับจุดนี้
            </div>
          )}
          {fitting.map((d) => {
            const check = engine.canMountAttachment(weapon, d.id);
            const can = check.ok && snap.parts >= d.partsCost && mounted !== d.id && !engine.sideOp;
            return (
              <button
                key={d.id}
                disabled={!can}
                onClick={() => engine.buyAndMountAttachment(d.id, weapon.uid)}
                className="w-full c2-btn px-2 py-1 text-left text-[10px] font-mono-tech"
              >
                <div className="flex justify-between gap-2">
                  <span className="font-bold truncate">{d.name}</span>
                  <span className="shrink-0">{d.prototypeOnly ? 'AIRDROP ONLY' : `${d.partsCost} PARTS`}</span>
                </div>
                <div style={{ color: check.ok || mounted === d.id ? 'var(--text-muted)' : 'var(--accent-crimson)' }}>
                  {mounted === d.id ? 'MOUNTED' : check.ok ? `${d.statText} · ${d.tradeoffText}` : check.reason}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
