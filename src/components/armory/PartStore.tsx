import { useState } from 'react';
import { ATTACHMENTS, ATTACHMENT_BY_ID, ATTACHMENT_TIERS, MK_TIERS, SLOT_LABELS, TIER_ORDER, WEAPON_BY_ID, attachmentPartsValue, attachmentSellValue, type AttachmentDef, type AttachmentSlot } from '../../config/balance';
import type { GameEngine } from '../../game/engine';
import type { UISnapshot } from '../../game/types';
import { ClassIcon } from '../../art/classIcon';
import { WeaponCardSvg } from '../../art/tacticalSvg';
import { Icon } from '../../art/uiIcons';
import { soldierName } from '../hud/soldierName';
import { TacAlt, TacBlock, TacBuy, TacEmpty, TacHead, TacPick } from '../Tac';
import { PartArt, PartTile } from './PartArt';

const SLOTS: (AttachmentSlot | 'ALL')[] = ['ALL', 'optic', 'muzzle', 'rail', 'underbarrel', 'magazine', 'trigger', 'ammo'];
/** where a tier comes from, in the player's words */
const SOURCE_TH: Record<AttachmentDef['tier'], string> = {
  basic: 'ซื้อที่ฐาน',
  tactical: 'ผู้ติดเชื้อ (หายาก)',
  spec: 'ตัวพิเศษ / มินิบอส',
  elite: 'บอส / รางวัลภารกิจ',
  proto: 'บอส / ภารกิจเจาะรัง',
};

/** mode "shop": basic parts for Parts, plus the drops that exist · mode "owned": the parts in storage */
export function PartStore({ mode, snap, engine, sel, onSel, onShop }: { mode: 'shop' | 'owned'; snap: UISnapshot; engine: GameEngine; sel: string | null; onSel: (id: string) => void; onShop?: () => void }) {
  const [slot, setSlot] = useState<AttachmentSlot | 'ALL'>('ALL');
  const [src, setSrc] = useState<'buy' | 'loot'>('buy');
  const inSlot = (d?: AttachmentDef) => !!d && (slot === 'ALL' || d.slot === slot);
  const slots = <TacPick items={SLOTS.map((s) => ({ id: s, label: s === 'ALL' ? 'ทั้งหมด' : SLOT_LABELS[s].th, icon: s === 'ALL' ? ('all' as const) : (`slot-${s}` as const) }))} value={slot} onPick={setSlot} label="ตำแหน่งบนปืน" />;

  if (mode === 'owned') {
    const mine = snap.inventoryAttachments.filter((a) => inSlot(ATTACHMENT_BY_ID[a.baseId]));
    return (
      <>
        <TacHead title="ของแต่งที่มี" note="แตะชิ้นที่ต้องการ แล้วเลือกปืนที่จะติดทางขวา" />
        <div className="mb-3">{slots}</div>
        {mine.length === 0 ? (
          <TacEmpty icon="mods">
            ยังไม่มีของแต่ง{slot === 'ALL' ? '' : `สำหรับ${SLOT_LABELS[slot].th}`}
            <div className="mt-3">
              <TacAlt icon="shop" onClick={onShop}>
                ไปซื้อของแต่ง
              </TacAlt>
            </div>
          </TacEmpty>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-4 gap-2">
            {mine.map((a, i) => (
              <PartTile key={a.uid} index={i} def={ATTACHMENT_BY_ID[a.baseId]} on={sel === a.uid} onPick={() => onSel(a.uid)} />
            ))}
          </div>
        )}
      </>
    );
  }

  const list = ATTACHMENTS.filter((a) => inSlot(a) && (src === 'buy' ? a.tier === 'basic' : a.tier !== 'basic')).sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier));
  return (
    <>
      <TacHead title="ซื้อของแต่ง" note={src === 'buy' ? 'ของพื้นฐานซื้อด้วย Parts ได้เลย' : 'ของระดับสูงไม่มีขาย ต้องเก็บจากศัตรู'}>
        <TacPick
          items={[
            { id: 'buy', label: 'ซื้อได้', icon: 'parts' },
            { id: 'loot', label: 'ต้องเก็บจากศัตรู', icon: 'kills' },
          ]}
          value={src}
          onPick={setSrc}
          label="ที่มาของของแต่ง"
        />
      </TacHead>
      <div className="mb-3">{slots}</div>
      <div className="grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-4 gap-2">
        {list.map((d, i) => (
          <PartTile key={d.id} index={i} def={d} on={sel === d.id} owned={snap.inventoryAttachments.filter((x) => x.baseId === d.id).length} onPick={() => onSel(d.id)}>
            {d.tier === 'basic' ? (
              <TacBuy quiet
                get="ซื้อ"
                price={d.partsCost}
                unit="parts"
                className="w-full"
                why={engine.sideOp ? 'ซื้อไม่ได้ระหว่างภารกิจ' : snap.parts < d.partsCost ? `Parts ขาด ${d.partsCost - snap.parts}` : null}
                disabled={!!engine.sideOp || snap.parts < d.partsCost}
                onClick={() => {
                  onSel(d.id);
                  engine.buyAttachment(d.id);
                }}
              />
            ) : (
              <span className="min-h-[30px] flex items-center gap-1.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                <Icon name="kills" size={14} /> {SOURCE_TH[d.tier]}
              </span>
            )}
          </PartTile>
        ))}
      </div>
    </>
  );
}

/** one part up close, with every gun it can go on. `uid` null = a shop part, bought and mounted in one tap */
export function PartPane({ snap, engine, def, uid, onMounted }: { snap: UISnapshot; engine: GameEngine; def?: AttachmentDef; uid: string | null; onMounted?: (weaponUid: string) => void }) {
  if (!def) return null;
  const tier = ATTACHMENT_TIERS[def.tier];
  const buyable = def.tier === 'basic';
  const poor = !uid && snap.parts < def.partsCost;
  const targets = [
    ...snap.operators.filter((o) => o.weapon).map((o) => ({ weapon: o.weapon!, who: soldierName(o.callsign).name, cls: o.unitClass })),
    ...snap.inventoryWeapons.map((w) => ({ weapon: w, who: 'ในคลัง', cls: null })),
  ];
  return (
    <div className="tac-right" key={uid ?? def.id}>
      <TacBlock>
        <div className="flex items-center justify-between text-[12px]">
          <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
            <Icon name={`slot-${def.slot}`} size={16} /> {SLOT_LABELS[def.slot].th}
          </span>
          <span style={{ color: tier.color }}>{tier.th}</span>
        </div>
        <PartArt def={def} className="h-[104px] my-2" />
        <div className="text-[18px] leading-tight">{def.name}</div>
        <div className="text-[13px] mt-1.5" style={{ color: 'var(--signal-ok)' }}>
          {def.statText}
        </div>
        <div className="text-[12.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
          {def.tradeoffText}
        </div>
      </TacBlock>
      {uid || buyable ? (
        <TacBlock title={uid ? 'ติดกับปืนไหน' : 'ซื้อแล้วติดเลย'} right={uid ? undefined : `${def.partsCost} Parts`}>
          <div className="flex flex-col gap-1.5">
            {targets.map(({ weapon, who, cls }) => {
              const check = engine.canMountAttachment(weapon, def.id);
              const has = weapon.attachments.includes(def.id);
              const why = has ? 'ติดอยู่แล้ว' : !check.ok ? check.reason : poor ? 'Parts ไม่พอ' : null;
              const swap = weapon.attachments.some((a) => ATTACHMENT_BY_ID[a]?.slot === def.slot);
              return (
                <button
                  key={weapon.uid}
                  type="button"
                  disabled={!!why || !!engine.sideOp}
                  onClick={() => {
                    if (uid) engine.mountAttachmentOnWeapon(uid, weapon.uid);
                    else engine.buyAndMountAttachment(def.id, weapon.uid);
                    onMounted?.(weapon.uid);
                  }}
                  className="tp-item pl-2 pr-2.5 py-1.5 flex items-center gap-2.5"
                >
                  <WeaponCardSvg weaponId={weapon.baseId} optic={snap.optic} className="w-[74px] h-[28px] shrink-0" />
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block text-[12.5px] truncate">
                      {WEAPON_BY_ID[weapon.baseId]?.name.split(' ').slice(0, 2).join(' ')} Mk.{MK_TIERS[weapon.mk].roman}
                    </span>
                    <span className="flex items-center gap-1 text-[11.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                      {cls && <ClassIcon cls={cls} size={12} />} {who}
                    </span>
                  </span>
                  <span className="text-[12px] text-right max-w-[96px] leading-tight" style={{ color: why ? 'var(--text-muted)' : 'var(--signal-amber)' }}>
                    {why ?? (swap ? 'เปลี่ยน' : 'ติดตั้ง')}
                  </span>
                </button>
              );
            })}
          </div>
        </TacBlock>
      ) : (
        <TacBlock title="หาได้จาก">
          <div className="flex items-center gap-2 text-[13px]" style={{ color: tier.color }}>
            <Icon name="kills" size={17} /> {SOURCE_TH[def.tier]}
          </div>
        </TacBlock>
      )}
      {uid && (
        <TacBlock>
          <div className="flex flex-col gap-1.5">
            <TacAlt icon="parts" onClick={() => engine.breakAttachment(uid)} className="w-full">
              แยกชิ้นส่วน ได้ {attachmentPartsValue(def.id)} Parts
            </TacAlt>
            <TacAlt icon="salvage" onClick={() => engine.sellAttachment(uid)} className="w-full">
              ขาย ได้ {attachmentSellValue(def.id)} Salvage
            </TacAlt>
          </div>
        </TacBlock>
      )}
    </div>
  );
}
