import { useState } from 'react';
import { WEAPON_BY_ID, type OpticMode } from '../config/balance';
import { buyFromTruck, campaignGuns, campaignSalvage, truckBlock } from '../game/campaign';
import { GUN_LORE } from '../game/guns';
import { WeaponCardSvg } from '../art/tacticalSvg';
import { CAT_TH } from './armory/gunStats';
import { TacBar, TacBuy, TacFrame, TacRes, useEsc } from './Tac';

/** the supply truck at FOB Anchor after a captured district: a few guns, room in the budget for one */
export function SupplyTruck({ optic, onClose, onBought }: { optic: OpticMode; onClose: () => void; onBought: () => void }) {
  const [ask, setAsk] = useState<string | null>(null);
  useEsc(onClose);
  const offers = campaignGuns().truck?.offers ?? [];
  return (
    <TacFrame size="lg" z={90} label="รถเสบียง" onDismiss={onClose}>
      <TacBar back="แผนที่" onBack={onClose} title="Supply truck" sub="รถเสบียงจากคลังกลาง">
        <TacRes icon="salvage" value={campaignSalvage() ?? 0} label="Salvage" amber />
      </TacBar>
      <div className="flex-1 min-h-0 overflow-y-auto aaa-scroll px-3 sm:px-5 py-4 short:py-2">
        <div className="text-[13.5px] mb-3" style={{ color: 'var(--text-muted)' }}>
          ซื้อได้คันละ 1 กระบอก แล้วรถจะออกไป คันใหม่มาหลังยึดเขตถัดไป
        </div>
        <div className={`grid grid-cols-1 gap-2 ${offers.length > 2 ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
          {offers.map((o, i) => {
            const def = WEAPON_BY_ID[o.id];
            const why = truckBlock(o.id);
            return (
              <div key={o.id} className="tp-item tp-reveal p-4 short:p-2.5 flex flex-col" style={{ ['--i' as string]: i }}>
                <div className="flex justify-between gap-2 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  <span>{CAT_TH[def.category]}</span>
                  {o.missed && <span style={{ color: 'var(--signal-amber)' }}>มีชื่อ มาคันนี้คันเดียว</span>}
                </div>
                <WeaponCardSvg weaponId={o.id} optic={optic} className="w-full h-[96px] short:h-[56px] my-2" />
                <div className="text-[18px] leading-tight">{def.name}</div>
                <div className="text-[13px] leading-relaxed mt-1.5 mb-3 flex-1" style={{ color: 'var(--text-muted)' }}>
                  {GUN_LORE[o.id].story}
                </div>
                <div className="grid grid-cols-4 gap-1 mb-3 text-center text-[12px]">
                  {[
                    ['ดาเมจ', def.dmg * (def.pellets ?? 1)],
                    ['ระยะ', `${def.range} ม.`],
                    ['แม็ก', def.mag],
                    ['รีโหลด', `${def.reload} วิ`],
                  ].map(([k, v]) => (
                    <span key={k} className="border py-1" style={{ borderColor: 'var(--border-hair)' }}>
                      <span className="block tabular-nums">{v}</span>
                      <span className="block text-[11px]" style={{ color: 'var(--text-dim)' }}>
                        {k}
                      </span>
                    </span>
                  ))}
                </div>
                <TacBuy
                  get={ask === o.id ? 'กดอีกครั้งเพื่อซื้อ' : 'ซื้อ'}
                  quiet={ask !== o.id}
                  price={o.price}
                  unit="salvage"
                  why={why}
                  disabled={!!why}
                  className="w-full"
                  onClick={() => {
                    if (ask !== o.id) return setAsk(o.id); // the others leave with the truck: one tap is not enough
                    if (buyFromTruck(o.id)) onBought();
                  }}
                />
              </div>
            );
          })}
        </div>
      </div>
    </TacFrame>
  );
}
