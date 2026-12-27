import { useState } from 'react';
import { CLASS_STYLE, MK_TIERS, WEAPONS, WEAPON_BY_ID, categoryColor, type WeaponCategory, type WeaponDef } from '../../config/balance';
import { computeEffectiveWeaponStats, isWeaponProficient } from '../../game/combat';
import type { GameEngine } from '../../game/engine';
import { SAK_GUN, gunGroup, oneOfAKind } from '../../game/guns';
import type { UISnapshot } from '../../game/types';
import { ClassIcon } from '../../art/classIcon';
import { OperatorPortraitSvg, WeaponCardSvg } from '../../art/tacticalSvg';
import { Icon } from '../../art/uiIcons';
import { soldierName } from '../hud/soldierName';
import { TacBlock, TacBuy, TacHead, TacPick } from '../Tac';
import { CAT_TH, FIT, StatBars } from './gunStats';

type Op = UISnapshot['operators'][number];
const CATS: (WeaponCategory | 'ALL')[] = ['ALL', 'AR', 'SMG', 'LMG', 'SNIPER', 'SHOTGUN', 'HANDGUN', 'LAUNCHER'];

const countOwned = (snap: UISnapshot, id: string) => snap.inventoryWeapons.filter((x) => x.baseId === id).length + snap.operators.filter((o) => o.weapon?.baseId === id).length;

/** why this gun can't be bought right now; null = it can */
function gunBlock(snap: UISnapshot, engine: GameEngine, w: WeaponDef): string | null {
  if (w.lootOnly) return 'หาได้จากบอสและภารกิจ';
  if (engine.campaign && oneOfAKind(w.id)) return 'หลังยึดเขต จากรถเสบียง';
  if (!engine.gunOnSale(w)) return `ปลดวันที่ ${Number(engine.dayLabel(w.unlockWave))}`;
  if (oneOfAKind(w.id) && countOwned(snap, w.id) > 0) return 'มีได้กระบอกเดียว';
  if (engine.sideOp) return 'ซื้อไม่ได้ระหว่างภารกิจ';
  return snap.scrap < w.cost ? `Salvage ขาด ${w.cost - snap.scrap}` : null;
}

export function GunShop({
  snap,
  engine,
  sel,
  onSel,
  buyFor,
  onBuyFor,
  onBuy,
}: {
  snap: UISnapshot;
  engine: GameEngine;
  sel: string;
  onSel: (id: string) => void;
  buyFor: Op | null;
  onBuyFor: (id: number | null) => void;
  onBuy: (id: string) => void;
}) {
  const [cat, setCat] = useState<WeaponCategory | 'ALL'>('ALL');
  // what you can buy comes first, locked guns after it
  // (named guns are not a shop matter in the campaign: they have their own wall)
  const list = WEAPONS.filter((w) => (cat === 'ALL' || w.category === cat) && (engine.campaign ? gunGroup(w.id) !== 'named' : w.id !== SAK_GUN));
  const open = (w: WeaponDef) => engine.gunOnSale(w);
  const ordered = [...list.filter(open), ...list.filter((w) => !open(w))];
  return (
    <>
      <TacHead title="ซื้อปืน" note="เลือกคนที่จะถือ แล้วแตะปืนเพื่อเทียบกับกระบอกเดิม" />
      <div className="flex gap-2 overflow-x-auto aaa-scroll pb-1 mb-3" role="group" aria-label="ซื้อให้ใคร" data-guide="buy-for">
        <button
          type="button"
          aria-pressed={!buyFor}
          onClick={() => onBuyFor(null)}
          className="shrink-0 w-[92px] h-[66px] border flex flex-col items-center justify-center gap-1 text-[12px] hover:bg-white/[0.05]"
          style={{ borderColor: buyFor ? 'var(--border-hair)' : 'var(--signal-amber)', background: buyFor ? undefined : 'var(--signal-amber-bg)', color: buyFor ? 'var(--text-muted)' : 'var(--signal-amber)' }}
        >
          <Icon name="storage" size={22} strokeWidth={1.4} /> เข้าคลัง
        </button>
        {snap.operators.map((op) => {
          const on = buyFor?.id === op.id;
          return (
            <button
              key={op.id}
              type="button"
              data-soldier
              aria-pressed={on}
              onClick={() => onBuyFor(op.id)}
              className="shrink-0 w-[184px] h-[66px] border flex text-left overflow-hidden hover:bg-white/[0.05]"
              style={{ borderColor: on ? 'var(--signal-amber)' : 'var(--border-hair)', background: on ? 'var(--signal-amber-bg)' : undefined }}
            >
              <OperatorPortraitSvg seed={op.portraitSeed} level={op.level} unitClass={op.unitClass} optic={snap.optic} className="w-[52px] h-[64px]" />
              <span className="min-w-0 flex-1 px-2 py-1 flex flex-col justify-between">
                <span className="flex items-center gap-1.5 text-[12.5px]">
                  <ClassIcon cls={op.unitClass} size={14} /> <span className="truncate">{soldierName(op.callsign).name}</span>
                </span>
                {op.weapon ? (
                  <WeaponCardSvg weaponId={op.weapon.baseId} optic={snap.optic} className="w-[104px] h-[32px]" />
                ) : (
                  <span className="text-[12px]" style={{ color: 'var(--signal-danger)' }}>
                    ไม่มีปืน
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mb-3">
        <TacPick items={CATS.map((c) => ({ id: c, label: c === 'ALL' ? 'ทั้งหมด' : CAT_TH[c], icon: c === 'ALL' ? ('all' as const) : (`cat-${c}` as const) }))} value={cat} onPick={setCat} label="ประเภทปืน" />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-4 gap-2">
        {ordered.map((w, i) => {
          const why = gunBlock(snap, engine, w);
          const locked = !open(w);
          const own = countOwned(snap, w.id);
          const fit = buyFor ? FIT[isWeaponProficient(buyFor.unitClass, w.id)] : null;
          const on = sel === w.id;
          return (
            <div
              key={w.id}
              className="tp-item tp-reveal flex flex-col"
              style={{ ['--i' as string]: Math.min(i, 12), borderColor: on ? 'var(--signal-amber)' : undefined, background: on ? 'var(--signal-amber-bg)' : undefined }}
            >
              <button type="button" onClick={() => onSel(w.id)} aria-pressed={on} className="flex-1 text-left px-3 pt-2.5 pb-2">
                <span className="flex items-center justify-between gap-2 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                  <span className="inline-flex items-center gap-1.5">
                    <Icon name={`cat-${w.category}`} size={16} color={categoryColor(w.category)} /> {CAT_TH[w.category]}
                  </span>
                  {fit ? <span style={{ color: fit.color }}>{fit.th.split(' ')[0]}</span> : own > 0 && <span style={{ color: 'var(--signal-ok)' }}>มี {own}</span>}
                </span>
                <span className="block my-1.5" style={{ opacity: locked ? 0.35 : 1 }}>
                  <WeaponCardSvg weaponId={w.id} optic={snap.optic} className="w-full h-[66px]" />
                </span>
                <span className="block text-[13px] truncate" style={{ fontWeight: 500, color: locked ? 'var(--text-muted)' : undefined }}>
                  {w.name}
                </span>
              </button>
              <div className="px-3 pb-3" data-guide={!why && w.category !== 'HANDGUN' ? 'gun-buy' : undefined}>
                {locked ? (
                  <span className="min-h-[36px] flex items-center gap-1.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    <Icon name={w.lootOnly ? 'kills' : 'lock'} size={14} /> {why}
                  </span>
                ) : (
                  <TacBuy quiet
                    get="ซื้อ"
                    price={w.cost}
                    unit="salvage"
                    why={why}
                    disabled={!!why}
                    className="w-full"
                    onClick={() => {
                      onSel(w.id);
                      onBuy(w.id);
                    }}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

/** the picked shop gun, measured against what the soldier holds now */
export function ShopGunPane({ snap, engine, id, buyFor, onBuy }: { snap: UISnapshot; engine: GameEngine; id: string; buyFor: Op | null; onBuy: (id: string) => void }) {
  const w = WEAPON_BY_ID[id];
  const why = gunBlock(snap, engine, w);
  const now = computeEffectiveWeaponStats({ uid: 'shop', baseId: id, mk: 1, attachments: [] }, buyFor, snap.doctrines, false);
  const held = buyFor?.weapon ?? null;
  const was = held ? computeEffectiveWeaponStats(held, buyFor, snap.doctrines, false) : null;
  const fit = FIT[now.proficiency];
  return (
    <div className="tac-right" key={id}>
      <TacBlock>
        <div className="text-[18px] leading-tight">{w.name}</div>
        <div className="text-[12px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
          {CAT_TH[w.category]} · {w.caliber}
        </div>
        <WeaponCardSvg weaponId={id} optic={snap.optic} className="w-full h-[104px] mt-2" />
        <div className="text-[12.5px] mt-1 leading-snug" style={{ color: 'var(--text-muted)' }}>
          {w.desc}
        </div>
      </TacBlock>
      <TacBlock title={held ? 'เทียบกับกระบอกที่ถืออยู่' : 'ค่าของปืน'} right={held ? `${WEAPON_BY_ID[held.baseId]?.name.split(' ').slice(0, 2).join(' ')} Mk.${MK_TIERS[held.mk].roman}` : 'Mk.I'}>
        <StatBars now={now} was={was} />
      </TacBlock>
      <TacBlock>
        {buyFor && (
          <div className="flex items-center gap-2 text-[13px] mb-2.5">
            <ClassIcon cls={buyFor.unitClass} size={17} />
            <span style={{ color: CLASS_STYLE[buyFor.unitClass].accent }}>{soldierName(buyFor.callsign).name}</span>
            <span style={{ color: fit.color }}>{fit.th}</span>
          </div>
        )}
        <TacBuy get={buyFor ? 'ซื้อและให้ถือเลย' : 'ซื้อเข้าคลัง'} price={w.cost} unit="salvage" why={why} disabled={!!why} onClick={() => onBuy(id)} className="w-full min-h-[48px] !text-[15px]" />
      </TacBlock>
    </div>
  );
}
