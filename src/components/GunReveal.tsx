import { useEffect } from 'react';
import { WEAPON_BY_ID } from '../config/balance';
import { computeEffectiveWeaponStats } from '../game/combat';
import { GUN_LORE, gunGroup, type GunReveal as Reveal } from '../game/guns';
import type { DoctrineId, OpticMode } from '../config/balance';
import { SoundEngine } from '../game/audio';
import { WeaponCardSvg } from '../art/tacticalSvg';
import { CAT_TH, STATS, StatBars } from './armory/gunStats';
import { AMBER, TacFrame, TacGo } from './Tac';

/** the few figures that tell guns apart at a glance */
const ROWS = STATS.filter((r) => ['dmg', 'range', 'mag', 'reload'].includes(r.key));

/** a one-of-a-kind gun came in: its silhouette, then the light goes over it, then its story (styles/guns.css) */
export function GunReveal({ reveal, optic, doctrines = [], z = 72, onDone }: { reveal: Reveal; optic: OpticMode; doctrines?: DoctrineId[]; z?: number; onDone: () => void }) {
  const def = WEAPON_BY_ID[reveal.id];
  useEffect(() => SoundEngine.playGunReveal(), [reveal.id]);
  if (!def) return null;
  const st = computeEffectiveWeaponStats({ uid: '', baseId: def.id, mk: 1, attachments: [] }, null, doctrines, false);
  const named = gunGroup(def.id) === 'named';
  return (
    <TacFrame z={z} label={`ได้ปืน ${def.name}`}>
      <div key={def.id} className="gun-reveal flex-1 min-h-0 overflow-y-auto aaa-scroll flex flex-col items-center justify-center px-5 py-6 short:py-2 text-center">
        <div className="gr-line text-[14px] short:text-[12px]" style={{ ['--at' as string]: '0.1s', color: 'var(--text-muted)' }}>
          {reveal.from}
        </div>
        <div className="relative w-full max-w-[820px] h-[clamp(110px,34vh,290px)] my-5 short:my-1">
          <div className="gr-dark absolute inset-0">
            <WeaponCardSvg weaponId={def.id} optic={optic} className="w-full h-full object-contain" />
          </div>
          <div className="gr-lit absolute inset-0">
            <WeaponCardSvg weaponId={def.id} optic={optic} className="w-full h-full object-contain" />
          </div>
        </div>
        <div className="gr-line tp-display text-[44px] sm:text-[52px] short:text-[26px] !leading-[1.2]" style={{ ['--at' as string]: '1.5s' }}>
          {def.name}
        </div>
        <div className="gr-line text-[14px] short:text-[12px] mt-1" style={{ ['--at' as string]: '1.65s', color: AMBER }}>
          {CAT_TH[def.category]} · {def.caliber} · {named ? 'มีกระบอกเดียว ไม่หายไปกับคนถือ' : 'มีกระบอกเดียว'}
        </div>
        <p className="gr-line max-w-[560px] text-[17px] short:text-[13px] leading-relaxed mt-4 short:mt-1.5" style={{ ['--at' as string]: '2.1s' }}>
          {GUN_LORE[def.id]?.story}
        </p>
        <div className="gr-line w-full max-w-[420px] mt-5 short:mt-2" style={{ ['--at' as string]: '2.5s' }}>
          <StatBars now={st} rows={ROWS} />
        </div>
        <div className="gr-line mt-6 short:mt-2" style={{ ['--at' as string]: '2.7s' }}>
          <TacGo icon="storage" onClick={onDone}>
            เก็บเข้าคลังปืน
          </TacGo>
        </div>
      </div>
    </TacFrame>
  );
}
