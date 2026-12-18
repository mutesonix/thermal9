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
import { GUN_MOUNTS, MountedGunPhoto } from '../art/mountedGun';
import { WEAPON_PHOTOS, tintClass } from '../art/tacticalSvg';

/**
 * Gunsmith bench (AAA Technical-Poster polish):
 *  - The gun's photo with its fitted parts drawn on (art/mountedGun.tsx) and clickable mount points at the
 *    measured anchors; falls back to the GunSvg illustration when there is no photo
 *  - Slot strip with green occupied indicators
 *  - Visual Mk slot pips (● ○ ○)
 *  - Semantic color-coded stat & trade-off breakdown for each attachment
 */
export function GunsmithBench({ snap, engine, weapon }: { snap: UISnapshot; engine: GameEngine; weapon: WeaponInstance }) {
  const def = WEAPON_BY_ID[weapon.baseId];
  const slots = WEAPON_SLOTS[def.category];
  const [slot, setSlot] = useState<AttachmentSlot>(slots[0]);
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const mount = GUN_MOUNTS[weapon.baseId];
  const usePhoto = failedPhoto !== weapon.baseId && WEAPON_PHOTOS.has(weapon.baseId);
  const active = slots.includes(slot) ? slot : slots[0];
  const mounted = weapon.attachments.find((a) => ATTACHMENT_BY_ID[a]?.slot === active);
  const cap = MK_TIERS[weapon.mk].attachmentSlots;
  const full = weapon.attachments.length >= cap;

  const fitting = ATTACHMENTS.filter((a) => a.slot === active && a.tier === 'basic');
  const owned = snap.inventoryAttachments.filter((a) => ATTACHMENT_BY_ID[a.baseId]?.slot === active);

  return (
    <div className="space-y-2.5">
      {/* Interactive Blueprint + Slot Pips */}
      <div className="relative border px-2.5 pt-2 pb-2.5" style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-panel)' }}>
        <div className="flex justify-between items-center text-[10px] font-mono-tech mb-1">
          <span className="tracking-[0.12em]" style={{ color: 'var(--text-muted)' }}>
            GUNSMITH · CLICK MOUNT POINT
          </span>
          <div className="flex items-center gap-1.5">
            <span style={{ color: 'var(--text-muted)' }}>Mk.{MK_TIERS[weapon.mk].roman}</span>
            <div className="flex items-center gap-1" title={`ใช้ช่องแต่ง ${weapon.attachments.length}/${cap}`}>
              {Array.from({ length: cap }, (_, idx) => {
                const used = idx < weapon.attachments.length;
                return (
                  <span
                    key={idx}
                    className="inline-block w-2 h-2 border"
                    style={{
                      borderColor: used ? 'var(--signal-amber)' : 'var(--border-strong)',
                      background: used ? 'var(--signal-amber)' : 'transparent',
                    }}
                  />
                );
              })}
            </div>
            <span className="font-semibold" style={{ color: full ? 'var(--signal-amber)' : 'var(--text-main)' }}>
              {weapon.attachments.length}/{cap}
            </span>
          </div>
        </div>

        {usePhoto ? (
          <MountedGunPhoto
            weaponId={weapon.baseId}
            attachments={weapon.attachments}
            className="w-full h-36"
            imgClassName={snap.optic === 'whot' ? '' : tintClass(snap.optic)}
            onError={() => setFailedPhoto(weapon.baseId)}
          >
            {mount &&
              slots.map((s) => {
                const p = mount.slots[s];
                if (!p) return null;
                const on = s === active;
                const filled = weapon.attachments.some((a) => ATTACHMENT_BY_ID[a]?.slot === s);
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSlot(s)}
                    title={SLOT_LABELS[s].en}
                    aria-label={SLOT_LABELS[s].en}
                    className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center"
                    style={{
                      left: `${p.x * 100}%`,
                      top: `${p.y * 100}%`,
                      width: on ? 18 : 14,
                      height: on ? 18 : 14,
                      background: filled ? '#f2f2ef' : 'rgba(5,5,5,0.6)',
                      border: `${on ? 2 : 1.2}px solid ${on ? 'var(--signal-amber)' : '#f2f2ef'}`,
                      boxShadow: on ? '0 0 0 4px rgba(0,0,0,0.25), 0 0 10px var(--signal-amber)' : '0 0 0 2px rgba(0,0,0,0.35)',
                    }}
                  >
                    <span className="block w-1 h-1" style={{ background: filled ? '#050505' : '#f2f2ef' }} />
                  </button>
                );
              })}
          </MountedGunPhoto>
        ) : (
          <GunSvg
            weaponId={weapon.baseId}
            optic={snap.optic}
            attachments={weapon.attachments}
            className="w-full h-36"
            onSlot={setSlot}
            activeSlot={active}
          />
        )}

        <div className="flex flex-wrap gap-1 mt-1">
          {slots.map((s) => {
            const m = weapon.attachments.find((a) => ATTACHMENT_BY_ID[a]?.slot === s);
            const isSel = s === active;
            return (
              <button
                key={s}
                onClick={() => setSlot(s)}
                className={`px-2 py-0.5 text-[9.5px] font-mono-tech flex items-center gap-1.5 ${
                  isSel ? 'aaa-btn-amber' : 'aaa-btn'
                }`}
                title={m ? ATTACHMENT_BY_ID[m]?.name : 'Empty slot'}
              >
                {m && (
                  <span
                    className="inline-block w-1.5 h-1.5"
                    style={{ background: isSel ? 'var(--signal-amber-ink)' : 'var(--signal-ok)' }}
                  />
                )}
                <span>{SLOT_LABELS[s].en}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Mount Point Detail */}
      <div className="border p-2.5 space-y-2" style={{ borderColor: 'var(--border-hair)', background: 'var(--bg-panel)' }}>
        <div className="flex justify-between items-baseline border-b pb-1.5" style={{ borderColor: 'var(--border-hair)' }}>
          <div className="text-[11px] font-mono-tech font-semibold tracking-[0.1em]">{SLOT_LABELS[active].en}</div>
          <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
            {SLOT_LABELS[active].th}
          </div>
        </div>

        {/* Currently Mounted Part */}
        {mounted ? (
          <div
            className="flex items-start justify-between gap-2 p-2 border text-[10.5px] font-mono-tech"
            style={{ borderColor: 'var(--signal-ok)', background: 'var(--signal-ok-bg)' }}
          >
            <div className="min-w-0 space-y-0.5">
              <div className="text-[9px] tracking-[0.12em]" style={{ color: 'var(--signal-ok)' }}>
                MOUNTED
              </div>
              <div
                className="font-semibold truncate"
                style={{ color: ATTACHMENT_TIERS[ATTACHMENT_BY_ID[mounted]?.tier ?? 'basic'].color }}
              >
                {ATTACHMENT_BY_ID[mounted]?.name}
              </div>
              <div className="text-[10px]" style={{ color: 'var(--text-main)' }}>
                {ATTACHMENT_BY_ID[mounted]?.statText}
              </div>
              {ATTACHMENT_BY_ID[mounted]?.tradeoffText && (
                <div className="text-[9.5px]" style={{ color: 'var(--signal-danger)' }}>
                  {ATTACHMENT_BY_ID[mounted]?.tradeoffText}
                </div>
              )}
            </div>
            <button className="aaa-btn px-2 py-1 text-[10px] shrink-0" onClick={() => engine.unmountAttachment(weapon.uid, mounted)}>
              STRIP
            </button>
          </div>
        ) : (
          <div className="px-2 py-1.5 border border-dashed text-[10px] font-mono-tech" style={{ borderColor: 'var(--border-hair)', color: 'var(--text-dim)' }}>
            EMPTY SLOT · เลือกชิ้นส่วนจากคลังหรือผลิตใหม่ด้านล่าง
          </div>
        )}

        {/* Compatible Parts in Storage */}
        {owned.length > 0 && (
          <div className="space-y-1">
            <div className="text-[9.5px] font-mono-tech tracking-[0.12em]" style={{ color: 'var(--text-muted)' }}>
              IN STORAGE ({owned.length})
            </div>
            {owned.map((a) => {
              const d = ATTACHMENT_BY_ID[a.baseId];
              const check = engine.canMountAttachment(weapon, a.baseId);
              return (
                <button
                  key={a.uid}
                  disabled={!check.ok}
                  onClick={() => engine.mountAttachmentOnWeapon(a.uid, weapon.uid)}
                  className="w-full aaa-btn px-2 py-1.5 text-left text-[10px] font-mono-tech"
                  style={{ borderLeft: `2px solid ${ATTACHMENT_TIERS[d.tier].color}` }}
                >
                  <div className="flex justify-between items-center gap-2">
                    <span className="font-semibold truncate" style={{ color: ATTACHMENT_TIERS[d.tier].color }}>
                      {d.name} · {ATTACHMENT_TIERS[d.tier].label}
                    </span>
                    <span className="px-1.5 py-0.5 text-[9px] shrink-0" style={{ background: 'var(--signal-amber-bg)', color: 'var(--signal-amber)' }}>
                      {mounted ? 'SWAP ▶' : 'MOUNT ▶'}
                    </span>
                  </div>
                  <div className="mt-0.5" style={{ color: check.ok ? 'var(--signal-ok)' : 'var(--signal-danger)' }}>
                    {check.ok ? d.statText : check.reason}
                  </div>
                  {check.ok && d.tradeoffText && (
                    <div className="text-[9.5px]" style={{ color: 'var(--text-muted)' }}>
                      {d.tradeoffText}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Fabricate & Mount with PARTS */}
        <div className="space-y-1">
          <div className="flex justify-between items-center text-[9.5px] font-mono-tech tracking-[0.12em]" style={{ color: 'var(--text-muted)' }}>
            <span>FABRICATE &amp; MOUNT</span>
            <span style={{ color: snap.parts > 0 ? 'var(--text-main)' : 'var(--signal-danger)' }}>
              PARTS: {snap.parts}
            </span>
          </div>
          {fitting.length === 0 && (
            <div className="text-[10px]" style={{ color: 'var(--text-dim)' }}>
              ไม่มีชุดแต่ง Basic สำหรับจุดนี้ (หาได้จาก Loot)
            </div>
          )}
          {fitting.map((d) => {
            const check = engine.canMountAttachment(weapon, d.id);
            const can = check.ok && snap.parts >= d.partsCost && mounted !== d.id && !engine.sideOp;
            const isMountedHere = mounted === d.id;
            return (
              <button
                key={d.id}
                disabled={!can}
                onClick={() => engine.buyAndMountAttachment(d.id, weapon.uid)}
                className="w-full aaa-btn px-2 py-1.5 text-left text-[10px] font-mono-tech"
              >
                <div className="flex justify-between items-center gap-2">
                  <span className="font-semibold truncate">{d.name}</span>
                  <span
                    className="shrink-0 font-semibold"
                    style={{
                      color: isMountedHere
                        ? 'var(--signal-ok)'
                        : snap.parts >= d.partsCost
                        ? 'var(--signal-amber)'
                        : 'var(--signal-danger)',
                    }}
                  >
                    {isMountedHere ? 'MOUNTED' : d.prototypeOnly ? 'AIRDROP' : `${d.partsCost} PARTS`}
                  </span>
                </div>
                {!isMountedHere && (
                  <div className="mt-0.5 space-y-0.5">
                    <div style={{ color: check.ok ? 'var(--signal-ok)' : 'var(--signal-danger)' }}>
                      {check.ok ? d.statText : check.reason}
                    </div>
                    {check.ok && d.tradeoffText && (
                      <div className="text-[9.5px]" style={{ color: 'var(--text-muted)' }}>
                        {d.tradeoffText}
                      </div>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
