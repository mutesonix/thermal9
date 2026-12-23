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
import { computeEffectiveWeaponStats } from '../game/combat';
import type { GameEngine } from '../game/engine';
import type { UISnapshot, WeaponInstance } from '../game/types';
import { GunSvg } from '../art/weaponSvg';
import { GUN_MOUNTS, MountedGunPhoto } from '../art/mountedGun';
import { ClassIcon } from '../art/classIcon';
import { Icon } from '../art/uiIcons';
import { BENCH_STATS, CAT_TH, FIT, StatBars } from './armory/gunStats';
import { PartArt } from './armory/PartArt';
import { MkPips } from './armory/WeaponPane';
import { soldierName } from './hud/soldierName';
import { HAIR, TacAlt, TacBar, TacBuy, TacFrame, TacRes, useEsc } from './Tac';
import { GlideMark, useReact } from './motion';

/**
 * GUNSMITH — full-screen mod bench on the tacpad (reference: big centred gun, labelled mount callouts, stats with
 * deltas on the left, slot tabs + part cards along the bottom).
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
const LABEL_W = 184;

type Preview = { slot: AttachmentSlot; id: string | null } | null;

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

  useEsc(onClose);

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

  // a part goes on or comes off: the gun clicks
  const gun = useReact<HTMLDivElement, string>(weapon.attachments.join(), () => 'snap');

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

  const previewName = preview ? (preview.id ? ATTACHMENT_BY_ID[preview.id]?.name : `ถอด${SLOT_LABELS[preview.slot].th}`) : null;

  return (
    <TacFrame z={90} label="แต่งปืน">
      <TacBar back="คลังแสง" onBack={onClose} title="Gunsmith" sub="แต่งปืน">
        <TacRes icon="parts" value={snap.parts} label="Parts" amber />
        <TacRes icon="salvage" value={snap.scrap} label="Salvage" />
      </TacBar>

      <div className="flex-1 min-h-0 flex flex-col short:flex-row">
      {/* ── stats + stage ─────────────────────────────────────────────── */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[300px_1fr]">
        <aside className="hidden lg:block border-r px-4 py-4 overflow-y-auto aaa-scroll" style={HAIR}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[20px] leading-tight">{def.name}</div>
              <div className="text-[12px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {CAT_TH[def.category]} · {def.caliber}
              </div>
            </div>
            <MkPips mk={weapon.mk} />
          </div>
          {owner && (
            <div className="mt-2 text-[12.5px] flex items-center gap-1.5">
              <ClassIcon cls={owner.unitClass} size={16} /> {soldierName(owner.callsign).name}
              <span style={{ color: FIT[cur.proficiency].color }}>· {FIT[cur.proficiency].th}</span>
            </div>
          )}
          <div className="text-[12.5px] mt-4 mb-3 min-h-[36px] leading-snug" style={{ color: previewName ? 'var(--signal-amber)' : 'var(--text-muted)' }}>
            {previewName ? `ถ้าใส่ ${previewName}`.replace('ถ้าใส่ ถอด', 'ถ้าถอด') : 'ชี้ชิ้นส่วนด้านล่าง เพื่อดูว่าค่าไหนขึ้นหรือลง'}
          </div>
          <StatBars rows={BENCH_STATS} now={nxt ?? cur} was={nxt ? cur : null} />
          <div className="mt-5 text-[13px] flex items-center justify-between">
            ติดของแต่งแล้ว
            <span className="flex items-center gap-1.5" style={{ color: used >= cap ? 'var(--signal-amber)' : 'var(--text-muted)' }}>
              {Array.from({ length: cap }, (_, i) => (
                <i key={i} className="w-3 h-3 border" style={{ borderColor: i < used ? 'var(--signal-amber)' : 'var(--border-strong)', background: i < used ? 'var(--signal-amber)' : undefined }} />
              ))}
              {used}/{cap}
            </span>
          </div>
          {used >= cap && weapon.mk < 3 && (
            <div className="text-[12px] mt-1.5 leading-snug" style={{ color: 'var(--text-muted)' }}>
              รวมปืนซ้ำ 2 กระบอกเป็น Mk สูงขึ้น เพื่อเพิ่มช่อง
            </div>
          )}
        </aside>

        <main className="min-h-0 min-w-0 flex items-center justify-center px-4 py-3">
          <div className="relative w-full max-w-[1280px]" style={{ aspectRatio: `${VB_W} / ${VB_H}`, maxHeight: '100%' }}>
            {/* gun */}
            <div
              ref={gun}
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
            <svg className="short:hidden absolute inset-0 w-full h-full pointer-events-none" viewBox={`0 0 ${VB_W} ${VB_H}`}>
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
                    {on && <circle cx={c.ax} cy={c.ay} r={12} fill="none" stroke={col} strokeWidth={1} opacity={0.5} className="tac-lock" />}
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
                  className="absolute short:hidden text-left px-2.5 py-1.5 border transition-colors"
                  style={{
                    left: `${(c.lx / VB_W) * 100}%`,
                    top: `${(y / VB_H) * 100}%`,
                    width: `${(LABEL_W / VB_W) * 100}%`,
                    transform: 'translate(-50%, -50%)',
                    borderColor: on ? 'var(--signal-amber)' : 'var(--border-strong)',
                    background: on ? 'rgba(40,31,15,0.92)' : 'rgba(10,11,12,0.82)',
                  }}
                >
                  <div className="flex items-center gap-1.5 text-[12.5px]" style={{ color: on ? 'var(--signal-amber)' : 'var(--text-main)' }}>
                    <Icon name={`slot-${c.s}`} size={13} />
                    <span className="truncate">{SLOT_LABELS[c.s].th}</span>
                  </div>
                  <div key={m ?? 'none'} className="tac-wipe text-[12px] truncate mt-0.5" style={{ color: m ? ATTACHMENT_TIERS[ATTACHMENT_BY_ID[m].tier].color : 'var(--text-dim)' }}>
                    {m ? ATTACHMENT_BY_ID[m].name : 'ว่าง'}
                  </div>
                </button>
              );
            })}
          </div>
        </main>
      </div>

      {/* ── the parts for the picked slot ─────────────────────────────── */}
      <footer className="shrink-0 border-t short:border-t-0 short:border-l short:w-[290px] short:flex short:flex-col short:min-h-0" style={HAIR}>
        <div className="shrink-0 flex overflow-x-auto aaa-scroll border-b" style={HAIR} role="group" aria-label="ตำแหน่งบนปืน">
          {slots.map((s) => {
            const on = s === slot;
            const m = mountedIn(s);
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                onClick={() => setActive(s)}
                className="relative isolate shrink-0 min-h-[44px] px-3.5 border-r inline-flex items-center gap-2 text-[13px] hover:bg-white/[0.05]"
                style={{ ...HAIR, color: on ? 'var(--signal-amber)' : m ? 'var(--text-main)' : 'var(--text-muted)' }}
              >
                {on && <GlideMark bar="bottom" />}
                <Icon name={`slot-${s}`} size={18} strokeWidth={1.4} />
                {SLOT_LABELS[s].th}
                {m && <i className="w-1.5 h-1.5" style={{ background: 'var(--signal-ok)' }} title="ติดแล้ว" />}
              </button>
            );
          })}
        </div>

        <div className="flex short:flex-col gap-2 px-3 py-2.5 overflow-x-auto short:overflow-y-auto aaa-scroll min-h-[188px] short:min-h-0">
          {mounted && (
            <PartCard id={mounted} state="mounted" {...hover(null)}>
              <TacAlt icon="unequip" disabled={locked} onClick={() => engine.unmountAttachment(weapon.uid, mounted)} className="w-full">
                ถอดออก
              </TacAlt>
            </PartCard>
          )}
          {owned.map((a) => {
            const check = engine.canMountAttachment(weapon, a.baseId);
            return (
              <PartCard key={a.uid} id={a.baseId} state="storage" {...hover(a.baseId)}>
                <TacBuy quiet get={mounted ? 'เปลี่ยนเป็นชิ้นนี้' : 'ติดตั้ง'} why={check.ok ? null : check.reason} disabled={!check.ok || locked} onClick={() => engine.mountAttachmentOnWeapon(a.uid, weapon.uid)} className="flex-1" />
                <TacAlt icon="dismantle" disabled={locked} onClick={() => engine.sellAttachment(a.uid)}>
                  {attachmentSellValue(a.baseId)}
                </TacAlt>
              </PartCard>
            );
          })}
          {fabricable.map((d) => {
            const check = engine.canMountAttachment(weapon, d.id);
            const why = !check.ok ? check.reason : snap.parts < d.partsCost ? `Parts ขาด ${d.partsCost - snap.parts}` : null;
            return (
              <PartCard key={d.id} id={d.id} state="fabricate" {...hover(d.id)}>
                <TacBuy quiet get="ซื้อและติดเลย" price={d.partsCost} unit="parts" why={why} disabled={!!why || locked} onClick={() => engine.buyAndMountAttachment(d.id, weapon.uid)} className="w-full" />
              </PartCard>
            );
          })}
          {!mounted && owned.length === 0 && fabricable.length === 0 && (
            <div className="self-center px-2 text-[13px]" style={{ color: 'var(--text-muted)' }}>
              ยังไม่มีชิ้นส่วนสำหรับตำแหน่งนี้ หาได้จากผู้ติดเชื้อและบอส
            </div>
          )}
        </div>
      </footer>
      </div>
    </TacFrame>
  );
}

function PartCard({ id, state, children, ...rest }: { id: string; state: 'mounted' | 'storage' | 'fabricate'; children?: React.ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  const d = ATTACHMENT_BY_ID[id];
  if (!d) return null;
  const tier = ATTACHMENT_TIERS[d.tier];
  const on = state === 'mounted';
  return (
    <div
      {...rest}
      tabIndex={0}
      className="tp-reveal w-[244px] short:w-full shrink-0 border flex flex-col px-3 py-2 outline-none focus-visible:ring-1"
      style={{ borderColor: on ? 'var(--signal-ok)' : 'var(--border-hair)', background: on ? 'var(--signal-ok-bg)' : undefined, boxShadow: `inset 0 2px 0 ${tier.color}` }}
    >
      <div className="flex items-center gap-3">
        <span className="w-[76px] shrink-0">
          <PartArt def={d} className="h-[50px]" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] leading-tight" style={{ fontWeight: 500 }}>
            {d.name}
          </div>
          <div className="text-[11.5px] mt-0.5" style={{ color: on ? 'var(--signal-ok)' : tier.color }}>
            {on ? 'ติดอยู่' : state === 'storage' ? `${tier.th} · มีในคลัง` : tier.th}
          </div>
        </div>
      </div>
      <div className="text-[12px] leading-snug mt-1.5" style={{ color: 'var(--signal-ok)' }}>
        {d.statText}
      </div>
      <div className="text-[11.5px] leading-snug" style={{ color: 'var(--text-muted)' }}>
        {d.tradeoffText}
      </div>
      <div className="mt-auto flex gap-1.5 pt-2">{children}</div>
    </div>
  );
}
