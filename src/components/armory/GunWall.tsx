import { WEAPON_BY_ID } from '../../config/balance';
import { getCampaign, getCity } from '../../game/campaign';
import { GUN_LORE, NAMED_GUNS, districtGun, gunKills } from '../../game/guns';
import type { UISnapshot, WeaponInstance } from '../../game/types';
import { WeaponCardSvg } from '../../art/tacticalSvg';
import { Icon } from '../../art/uiIcons';
import { soldierName } from '../hud/soldierName';
import { TacHead } from '../Tac';
import { CAT_TH } from './gunStats';

/** where a named gun lies in this city: the district's own name, or the general hint; null = not in this city */
function whereIs(id: string): string | null {
  const city = getCity();
  if (!city) return GUN_LORE[id].hint;
  const z = city.zones.find((o) => districtGun(city, o.id) === id);
  if (z) return getCampaign()?.zones[z.id].status === 'enemy' ? `${GUN_LORE[id].hint} (${z.name})` : `${z.name} ยึดแล้ว รอรถเสบียง`;
  return id === 'SPEAR' || id === 'M2' ? GUN_LORE[id].hint : null;
}

/** the wall of named guns (campaign): one hook each, dark until the gun is brought home */
export function GunWall({ snap, sel, onSel }: { snap: UISnapshot; sel: string | null; onSel: (uid: string) => void }) {
  const holders = new Map<string, { w: WeaponInstance; who: string | null }>();
  for (const w of snap.inventoryWeapons) holders.set(w.baseId, { w, who: null });
  for (const o of snap.operators) if (o.weapon) holders.set(o.weapon.baseId, { w: o.weapon, who: soldierName(o.callsign).name });
  const list = NAMED_GUNS.filter((id) => holders.has(id) || whereIs(id));
  const have = list.filter((id) => holders.has(id)).length;
  return (
    <>
      <TacHead title="ปืนมีชื่อ" note={`มีอย่างละกระบอกเดียวทั้งเมือง ไม่มีขาย ได้แล้ว ${have} จาก ${list.length}`} />
      <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 gap-2">
        {list.map((id, i) => {
          const def = WEAPON_BY_ID[id];
          const got = holders.get(id);
          if (!got)
            return (
              <div key={id} className="tp-reveal border border-dashed p-3 flex flex-col" style={{ ['--i' as string]: i, borderColor: 'var(--border-hair)' }}>
                <div className="gun-shade">
                  <WeaponCardSvg weaponId={id} optic={snap.optic} className="w-full h-[84px]" />
                </div>
                <div className="mt-2 text-[13px] flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                  <Icon name="lock" size={13} /> {CAT_TH[def.category]}
                </div>
                <div className="text-[12.5px] mt-1 flex items-start gap-1.5">
                  <Icon name="map" size={14} className="shrink-0 mt-[2px]" /> {whereIs(id)}
                </div>
              </div>
            );
          const kills = gunKills(got.w);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={sel === got.w.uid}
              onClick={() => onSel(got.w.uid)}
              className="tp-item tp-reveal p-3 flex flex-col text-left"
              style={{ ['--i' as string]: i, borderColor: sel === got.w.uid ? 'var(--signal-amber)' : undefined, background: sel === got.w.uid ? 'var(--signal-amber-bg)' : undefined }}
            >
              <WeaponCardSvg weaponId={id} optic={snap.optic} attachments={got.w.attachments} className="w-full h-[84px]" />
              <span className="mt-2 flex items-baseline justify-between gap-2">
                <span className="text-[14px] truncate">{def.name}</span>
                <span className="shrink-0 text-[12px] tabular-nums" style={{ color: 'var(--signal-amber)' }}>
                  {kills} ศพ
                </span>
              </span>
              <span className="text-[12.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {got.who ? `${got.who} ถืออยู่` : 'อยู่ในคลัง'}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}
