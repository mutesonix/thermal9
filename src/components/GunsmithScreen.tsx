import React, { useEffect, useMemo, useState } from 'react';
import {
  ATTACHMENTS,
  ATTACHMENT_BY_ID,
  ATTACHMENT_TIERS,
  MK_TIERS,
  SLOT_LABELS,
  WEAPON_BY_ID,
  WEAPON_SLOTS,
  attachmentSellValue,
  type AttachmentSlot,
} from '../config/balance';
import { computeEffectiveWeaponStats, type ComputedWeaponStats } from '../game/combat';
import type { GameEngine } from '../game/engine';
import type { UISnapshot, WeaponInstance } from '../game/types';
import { GunSvg } from '../art/weaponSvg';
import { ATTACHMENT_PHOTOS, GUN_MOUNTS, MountedGunPhoto, attachmentArtUrl } from '../art/mountedGun';
import { Icon } from '../art/uiIcons';

/**
 * GUNSMITH — full-screen mod bench (reference: big centred gun, labelled mount callouts, stats with deltas on
 * the left, slot tabs + part cards along the bottom).
 *
 * Stage geometry lives in one 1000×560 viewBox: the 3:1 gun photo sits at x 80..920, y 140..420, so a mount
 * anchor (canvas fraction from gunMounts.json) maps to (80 + x·840, 140 + y·280). Callout labels sit in a row
 * above or below the gun and are spread so they never overlap; a leader line joins each label to its anchor.
 */
const VB_W = 1000;
const VB_H = 560;
const PH = { x: 80, y: 140, w: 840, h: 280 };
const ROW_TOP = 46;
const ROW_BOT = VB_H - 46;
const LABEL_W = 176;

type Preview = { slot: AttachmentSlot; id: string | null } | null;

interface StatRow {
  key: string;
  label: string;
  get: (s: ComputedWeaponStats) => number;
  fmt: (v: number) => string;
  lowerIsBetter?: boolean;
  max: number;
}

const STATS: StatRow[] = [
  { key: 'dmg', label: 'Damage', get: (s) => s.dmgPerPellet * s.pellets, fmt: (v) => v.toFixed(0), max: 600 },
  { key: 'rpm', label: 'Fire rate', get: (s) => s.rpm, fmt: (v) => `${v.toFixed(0)} rpm`, max: 1200 },
  { key: 'hit', label: 'Accuracy', get: (s) => s.baseHitPct, fmt: (v) => `${v.toFixed(0)}%`, max: 100 },
  { key: 'range', label: 'Range', get: (s) => s.range, fmt: (v) => `${v.toFixed(0)} m`, max: 110 },
  { key: 'pen', label: 'Penetration', get: (s) => s.pen, fmt: (v) => v.toFixed(0), max: 100 },
  { key: 'crit', label: 'Crit chance', get: (s) => s.critPct, fmt: (v) => `${v.toFixed(0)}%`, max: 60 },
  { key: 'mag', label: 'Magazine', get: (s) => s.mag, fmt: (v) => v.toFixed(0), max: 120 },
  { key: 'reload', label: 'Reload', get: (s) => s.reload, fmt: (v) => `${v.toFixed(1)} s`, lowerIsBetter: true, max: 12 },
  { key: 'pause', label: 'Burst pause', get: (s) => s.pause, fmt: (v) => `${v.toFixed(2)} s`, lowerIsBetter: true, max: 2 },
  { key: 'dps', label: 'Sustained', get: (s) => s.dmgPerPellet * s.pellets * s.sustainedShotsPerSec, fmt: (v) => `${v.toFixed(0)} dps`, max: 1500 },
];

/** spread labels along a row: keep each near its anchor, at least `gap` apart, inside [lo, hi] */
function spread(xs: number[], gap: number, lo: number, hi: number) {
  const n = xs.length;
  if (!n) return [];
  const g = Math.min(gap, n > 1 ? (hi - lo) / (n - 1) : gap);
  const out = xs.map((x) => Math.max(lo, Math.min(hi, x)));
  for (let i = 1; i < n; i++) out[i] = Math.max(out[i], out[i - 1] + g);
  if (out[n - 1] > hi) out[n - 1] = hi;
  for (let i = n - 2; i >= 0; i--) out[i] = Math.min(out[i], out[i + 1] - g);
  return out;
}

export function GunsmithScreen({
  snap,
  engine,
  weaponUid,
  onClose,
}: {
  snap: UISnapshot;
  engine: GameEngine;
  weaponUid: string;
  onClose: () => void;
}) {
  const weapon: WeaponInstance | null =
    snap.inventoryWeapons.find((w) => w.uid === weaponUid) ?? snap.operators.find((o) => o.weapon?.uid === weaponUid)?.weapon ?? null;
  const owner = weapon ? snap.operators.find((o) => o.weapon?.uid === weapon.uid) ?? null : null;
  const def = weapon ? WEAPON_BY_ID[weapon.baseId] : null;
  const slots = def ? WEAPON_SLOTS[def.category] : [];
  const [active, setActive] = useState<AttachmentSlot>(slots[0] ?? 'optic');
  const [preview, setPreview] = useState<Preview>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const slot = slots.includes(active) ? active : slots[0];

  // ESC closes the bench only (not the armory underneath, not the pause menu)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      e.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  // the gun left the armory (dismantled / merged away)
  useEffect(() => {
    if (!weapon) onClose();
  }, [weapon, onClose]);

  const previewWeapon = useMemo(() => {
    if (!weapon || !preview) return null;
    const rest = weapon.attachments.filter((a) => ATTACHMENT_BY_ID[a]?.slot !== preview.slot);
    return { ...weapon, attachments: preview.id ? [...rest, preview.id] : rest };
  }, [weapon, preview]);

  if (!weapon || !def || !slot) return null;

  const cur = computeEffectiveWeaponStats(weapon, owner, snap.doctrines, false);
  const nxt = previewWeapon ? computeEffectiveWeaponStats(previewWeapon, owner, snap.doctrines, false) : null;
  const cap = MK_TIERS[weapon.mk].attachmentSlots;
  const used = weapon.attachments.length;
  const mountedIn = (s: AttachmentSlot) => weapon.attachments.find((a) => ATTACHMENT_BY_ID[a]?.slot === s) ?? null;
  const mounted = mountedIn(slot);
  const locked = !!engine.sideOp;

  // ── callout layout ──────────────────────────────────────────────────────
  const mount = GUN_MOUNTS[weapon.baseId];
  const anchors = slots.map((s, i) => {
    const p = mount?.slots[s] ?? { x: 0.15 + (0.7 * i) / Math.max(1, slots.length - 1), y: 0.5 };
    return { s, ax: PH.x + p.x * PH.w, ay: PH.y + p.y * PH.h, top: p.y <= 0.28 };
  });
  const placeRow = (row: typeof anchors) => {
    const sorted = [...row].sort((a, b) => a.ax - b.ax);
    const xs = spread(sorted.map((a) => a.ax), LABEL_W + 14, LABEL_W / 2 + 6, VB_W - LABEL_W / 2 - 6);
    return sorted.map((a, i) => ({ ...a, lx: xs[i] }));
  };
  const callouts = [...placeRow(anchors.filter((a) => a.top)), ...placeRow(anchors.filter((a) => !a.top))];

  // ── cards for the active slot ───────────────────────────────────────────
  const owned = snap.inventoryAttachments.filter((a) => ATTACHMENT_BY_ID[a.baseId]?.slot === slot);
  const ownedIds = new Set(owned.map((a) => a.baseId));
  const fabricable = ATTACHMENTS.filter((a) => a.slot === slot && a.tier === 'basic' && a.id !== mounted && !ownedIds.has(a.id) && !a.prototypeOnly);

  const hover = (id: string | null) => ({
    onMouseEnter: () => setPreview({ slot, id }),
    onMouseLeave: () => setPreview(null),
    onFocus: () => setPreview({ slot, id }),
    onBlur: () => setPreview(null),
  });

  const previewName = preview ? (preview.id ? ATTACHMENT_BY_ID[preview.id]?.name : `Remove ${SLOT_LABELS[preview.slot].en}`) : null;

  return (
    <div
      className="fixed inset-0 z-[90] flex flex-col"
      style={{ background: 'radial-gradient(ellipse at 55% 38%, #1b1d20 0%, #0b0c0e 62%, #060607 100%)', color: 'var(--text-main)' }}
      role="dialog"
      aria-label="Gunsmith"
    >
      {/* ── header ───────────────────────────────────────────────────── */}
      <header className="flex items-center gap-4 px-5 py-3 border-b" style={{ borderColor: 'var(--border-hair)' }}>
        <button className="tp-chip !py-1.5 inline-flex items-center gap-1.5" onClick={onClose} title="ESC">
          <Icon name="close" size={12} /> Armory
        </button>
        <div className="flex items-center gap-2" style={{ color: 'var(--signal-amber)' }}>
          <Icon name="mods" size={18} />
          <span className="tp-head">Gunsmith</span>
        </div>
        <div className="tp-rule-v h-6 w-px" style={{ background: 'var(--border-hair)' }} />
        <div className="min-w-0">
          <div className="tp-display text-[22px] leading-none truncate">{def.name}</div>
          <div className="tp-label mt-1 flex items-center gap-2">
            <span>{def.category}</span>
            <span>·</span>
            <span>{def.caliber}</span>
            <span>·</span>
            <span>Mk.{MK_TIERS[weapon.mk].roman}</span>
            {owner && (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <Icon name="soldier" size={11} /> {owner.callsign.split(' ')[0]} · {cur.proficiencyLabel}
                </span>
              </>
            )}
          </div>
        </div>
        <div className="ml-auto flex items-center gap-5 text-right">
          <div>
            <div className="tp-label">Mount points</div>
            <div className="tp-num text-[18px]" style={{ color: used >= cap ? 'var(--signal-amber)' : undefined }}>
              {used}/{cap}
            </div>
          </div>
          <div>
            <div className="tp-label inline-flex items-center gap-1">
              <Icon name="parts" size={11} /> Parts
            </div>
            <div className="tp-num text-[18px]">{snap.parts}</div>
          </div>
          <div>
            <div className="tp-label inline-flex items-center gap-1">
              <Icon name="salvage" size={11} /> Salvage
            </div>
            <div className="tp-num text-[18px]">{snap.scrap}</div>
          </div>
        </div>
      </header>

      {/* ── stats + stage ─────────────────────────────────────────────── */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[300px_1fr]">
        <aside className="hidden lg:block border-r px-5 py-4 overflow-y-auto aaa-scroll" style={{ borderColor: 'var(--border-hair)' }}>
          <div className="tp-label flex items-center gap-1.5">
            <Icon name="dmg" size={12} /> Weapon stats
          </div>
          <div className="text-[11px] mt-1 h-4 truncate" style={{ color: previewName ? 'var(--signal-amber)' : 'var(--text-dim)' }}>
            {previewName ? `Preview · ${previewName}` : 'Hover a part to preview'}
          </div>
          <div className="mt-3 space-y-2.5">
            {STATS.map((r) => {
              const a = r.get(cur);
              const b = nxt ? r.get(nxt) : a;
              const d = b - a;
              const better = r.lowerIsBetter ? d < 0 : d > 0;
              const changed = Math.abs(d) > 1e-6;
              const col = changed ? (better ? 'var(--signal-ok)' : 'var(--signal-danger)') : undefined;
              const pctA = Math.min(100, (a / r.max) * 100);
              const pctB = Math.min(100, (b / r.max) * 100);
              return (
                <div key={r.key}>
                  <div className="flex items-baseline justify-between text-[12px]">
                    <span style={{ color: 'var(--text-muted)' }}>{r.label}</span>
                    <span className="font-mono-tech">
                      <span style={{ color: col }}>{r.fmt(b)}</span>
                      {changed && (
                        <span className="ml-1.5 text-[10.5px]" style={{ color: col }}>
                          {d > 0 ? '▲' : '▼'}
                          {Math.abs(d) < 1 ? Math.abs(d).toFixed(2) : Math.abs(d).toFixed(0)}
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="relative h-[3px] mt-1" style={{ background: 'var(--border-hair)' }}>
                    <div className="absolute inset-y-0 left-0" style={{ width: `${Math.min(pctA, pctB)}%`, background: 'var(--text-main)' }} />
                    {changed && (
                      <div
                        className="absolute inset-y-0"
                        style={{ left: `${Math.min(pctA, pctB)}%`, width: `${Math.abs(pctB - pctA)}%`, background: col }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="tp-rule my-4" />
          <div className="tp-label mb-2">Mounted</div>
          <div className="space-y-1">
            {slots.map((s) => {
              const m = mountedIn(s);
              return (
                <div key={s} className="flex items-center gap-2 text-[11px]">
                  <Icon name={`slot-${s}`} size={12} color={m ? 'var(--signal-ok)' : 'var(--text-dim)'} />
                  <span style={{ color: 'var(--text-muted)' }} className="w-[92px] shrink-0 truncate">
                    {SLOT_LABELS[s].en}
                  </span>
                  <span className="truncate" style={{ color: m ? ATTACHMENT_TIERS[ATTACHMENT_BY_ID[m].tier].color : 'var(--text-dim)' }}>
                    {m ? ATTACHMENT_BY_ID[m].name : '—'}
                  </span>
                </div>
              );
            })}
          </div>
        </aside>

        <main className="min-h-0 flex items-center justify-center px-4 py-3">
          <div className="relative w-full max-w-[1280px]" style={{ aspectRatio: `${VB_W} / ${VB_H}`, maxHeight: '100%' }}>
            {/* gun */}
            <div
              className="absolute"
              style={{ left: `${(PH.x / VB_W) * 100}%`, top: `${(PH.y / VB_H) * 100}%`, width: `${(PH.w / VB_W) * 100}%`, height: `${(PH.h / VB_H) * 100}%` }}
            >
              {photoFailed ? (
                <GunSvg weaponId={weapon.baseId} optic={snap.optic} attachments={previewWeapon?.attachments ?? weapon.attachments} className="w-full h-full" />
              ) : (
                <MountedGunPhoto
                  weaponId={weapon.baseId}
                  attachments={previewWeapon?.attachments ?? weapon.attachments}
                  className="w-full h-full"
                  imgClassName="drop-shadow-[0_0_18px_rgba(255,255,255,0.08)]"
                  onError={() => setPhotoFailed(true)}
                />
              )}
            </div>

            {/* leader lines + anchors */}
            <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox={`0 0 ${VB_W} ${VB_H}`}>
              {callouts.map((c) => {
                const on = c.s === slot;
                const filled = !!mountedIn(c.s);
                const ly = c.top ? ROW_TOP + 22 : ROW_BOT - 22;
                const col = on ? 'var(--signal-amber)' : filled ? 'rgba(230,230,230,0.75)' : 'rgba(230,230,230,0.35)';
                return (
                  <g key={c.s}>
                    <polyline
                      points={`${c.lx},${ly} ${c.lx},${(ly + c.ay) / 2} ${c.ax},${c.ay}`}
                      fill="none"
                      stroke={col}
                      strokeWidth={on ? 1.6 : 1}
                      strokeDasharray={filled || on ? undefined : '4 4'}
                    />
                    <circle cx={c.ax} cy={c.ay} r={on ? 7 : 5} fill="none" stroke={col} strokeWidth={1.5} />
                    <circle cx={c.ax} cy={c.ay} r={2.2} fill={col} />
                    {on && <circle cx={c.ax} cy={c.ay} r={12} fill="none" stroke={col} strokeWidth={1} opacity={0.5} className="tp-pulse" />}
                  </g>
                );
              })}
            </svg>

            {/* callout labels */}
            {callouts.map((c) => {
              const on = c.s === slot;
              const m = mountedIn(c.s);
              const y = c.top ? ROW_TOP : ROW_BOT;
              return (
                <button
                  key={c.s}
                  onClick={() => setActive(c.s)}
                  className="absolute text-left px-2.5 py-1.5 border transition-colors"
                  style={{
                    left: `${(c.lx / VB_W) * 100}%`,
                    top: `${(y / VB_H) * 100}%`,
                    width: `${(LABEL_W / VB_W) * 100}%`,
                    transform: 'translate(-50%, -50%)',
                    borderColor: on ? 'var(--signal-amber)' : 'var(--border-strong)',
                    background: on ? 'rgba(242,179,61,0.12)' : 'rgba(10,11,12,0.82)',
                  }}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.08em]" style={{ color: on ? 'var(--signal-amber)' : 'var(--text-main)' }}>
                    <Icon name={`slot-${c.s}`} size={13} />
                    <span className="truncate">{SLOT_LABELS[c.s].en}</span>
                    <span className="ml-auto font-mono-tech" style={{ color: m ? 'var(--signal-ok)' : 'var(--text-dim)' }}>
                      [{m ? 1 : 0}/1]
                    </span>
                  </div>
                  <div className="text-[10px] truncate mt-0.5" style={{ color: m ? ATTACHMENT_TIERS[ATTACHMENT_BY_ID[m].tier].color : 'var(--text-dim)' }}>
                    {m ? ATTACHMENT_BY_ID[m].name : 'Empty'}
                  </div>
                </button>
              );
            })}
          </div>
        </main>
      </div>

      {/* ── slot tabs + part cards ────────────────────────────────────── */}
      <footer className="border-t" style={{ borderColor: 'var(--border-hair)', background: 'rgba(8,9,10,0.92)' }}>
        <div className="flex gap-1 px-5 pt-3 overflow-x-auto aaa-scroll">
          {slots.map((s) => {
            const on = s === slot;
            const m = mountedIn(s);
            return (
              <button
                key={s}
                onClick={() => setActive(s)}
                className={`px-3 py-1.5 text-[11px] inline-flex items-center gap-1.5 shrink-0 ${on ? 'aaa-btn-amber' : 'aaa-btn'}`}
              >
                <Icon name={`slot-${s}`} size={13} />
                {SLOT_LABELS[s].en}
                {m && <span className="inline-block w-1.5 h-1.5" style={{ background: on ? 'var(--signal-amber-ink)' : 'var(--signal-ok)' }} />}
              </button>
            );
          })}
          <div className="ml-auto self-center text-[11px] shrink-0 pl-4" style={{ color: 'var(--text-muted)' }}>
            {SLOT_LABELS[slot].th}
            {!mounted && used >= cap && (
              <span className="ml-2" style={{ color: 'var(--signal-amber)' }}>
                · ใช้จุดติดตั้งครบ {used}/{cap} — Merge เป็น Mk สูงขึ้นเพื่อปลดล็อก
              </span>
            )}
          </div>
        </div>

        <div className="flex gap-2.5 px-5 py-3 overflow-x-auto aaa-scroll min-h-[176px]">
          {mounted && (
            <PartCard id={mounted} state="mounted" {...hover(null)}>
              <button className="aaa-btn px-2.5 py-1 text-[11px] inline-flex items-center gap-1" disabled={locked} onClick={() => engine.unmountAttachment(weapon.uid, mounted)}>
                <Icon name="unequip" size={11} /> Unequip
              </button>
            </PartCard>
          )}
          {owned.map((a) => {
            const check = engine.canMountAttachment(weapon, a.baseId);
            return (
              <PartCard key={a.uid} id={a.baseId} state="storage" reason={check.ok ? undefined : check.reason} {...hover(a.baseId)}>
                <button
                  className="aaa-btn-amber px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
                  disabled={!check.ok || locked}
                  onClick={() => engine.mountAttachmentOnWeapon(a.uid, weapon.uid)}
                >
                  <Icon name="mod" size={11} /> {mounted ? 'Swap' : 'Equip'}
                </button>
                <button
                  className="aaa-btn px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
                  disabled={locked}
                  onClick={() => engine.sellAttachment(a.uid)}
                  title="Dismantle for salvage"
                >
                  <Icon name="dismantle" size={11} /> +{attachmentSellValue(a.baseId)}
                </button>
              </PartCard>
            );
          })}
          {fabricable.map((d) => {
            const check = engine.canMountAttachment(weapon, d.id);
            const afford = snap.parts >= d.partsCost;
            return (
              <PartCard key={d.id} id={d.id} state="fabricate" reason={check.ok ? undefined : check.reason} {...hover(d.id)}>
                <button
                  className="aaa-btn px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
                  disabled={!check.ok || !afford || locked}
                  onClick={() => engine.buyAndMountAttachment(d.id, weapon.uid)}
                  style={{ color: afford ? undefined : 'var(--signal-danger)' }}
                >
                  <Icon name="parts" size={11} /> Build · {d.partsCost}
                </button>
              </PartCard>
            );
          })}
          {!mounted && owned.length === 0 && fabricable.length === 0 && (
            <div className="self-center text-[12px]" style={{ color: 'var(--text-dim)' }}>
              ยังไม่มีชุดแต่งสำหรับจุดนี้ · หาได้จาก Loot ของ Infected / บอส
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}

function PartCard({
  id,
  state,
  reason,
  children,
  ...rest
}: {
  id: string;
  state: 'mounted' | 'storage' | 'fabricate';
  reason?: string;
  children?: React.ReactNode;
} & React.HTMLAttributes<HTMLDivElement>) {
  const d = ATTACHMENT_BY_ID[id];
  if (!d) return null;
  const tier = ATTACHMENT_TIERS[d.tier];
  const tag = state === 'mounted' ? 'MOUNTED' : state === 'storage' ? 'IN STORAGE' : 'FABRICATE';
  const tagCol = state === 'mounted' ? 'var(--signal-ok)' : state === 'storage' ? 'var(--signal-amber)' : 'var(--text-muted)';
  return (
    <div
      {...rest}
      tabIndex={0}
      className="w-[232px] shrink-0 border flex flex-col outline-none focus-visible:ring-1"
      style={{
        borderColor: state === 'mounted' ? 'var(--signal-ok)' : 'var(--border-strong)',
        background: state === 'mounted' ? 'var(--signal-ok-bg)' : 'var(--bg-panel)',
        borderTop: `2px solid ${tier.color}`,
      }}
    >
      <div className="flex items-center justify-between px-2.5 pt-1.5 text-[9.5px] tracking-[0.12em]">
        <span style={{ color: tagCol }}>{tag}</span>
        <span style={{ color: tier.color }}>{tier.label}</span>
      </div>
      <div className="h-[58px] flex items-center justify-center px-3">
        {ATTACHMENT_PHOTOS.has(id) ? (
          <img src={attachmentArtUrl(id)} alt="" draggable={false} className="max-h-full max-w-full object-contain" />
        ) : (
          <Icon name={`slot-${d.slot}`} size={34} color="var(--text-dim)" strokeWidth={1.2} />
        )}
      </div>
      <div className="px-2.5 text-[12px] font-semibold truncate" style={{ color: tier.color }}>
        {d.name}
      </div>
      <div className="px-2.5 text-[10.5px] leading-snug mt-0.5" style={{ color: reason ? 'var(--signal-danger)' : 'var(--signal-ok)' }}>
        {reason ?? d.statText}
      </div>
      {!reason && d.tradeoffText && (
        <div className="px-2.5 text-[10px] leading-snug" style={{ color: 'var(--text-muted)' }}>
          {d.tradeoffText}
        </div>
      )}
      <div className="mt-auto flex gap-1.5 justify-end px-2.5 pb-2 pt-2">{children}</div>
    </div>
  );
}
