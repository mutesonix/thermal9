import { useState } from 'react';
import { ECONOMY } from '../config/balance';
import { FOB_UPGRADES, FOB_UPGRADE_ORDER, fobNextCost, fobValue, type FobUpgradeId } from '../config/fob';
import type { GameEngine } from '../game/engine';
import { fobState, type StructId } from '../game/fobState';
import type { UISnapshot } from '../game/types';
import { FOB_STRUCTURE } from '../render/fob/fobStructures';
import { Icon, type IconName } from '../art/uiIcons';
import { FobHolo } from './FobHolo';
import { FobUpgradeRow } from './FobUpgradeRow';

const ICON: Record<FobUpgradeId, IconName> = { barracks: 'squad', bunker: 'logistics', locker: 'grenade' };
const IDS: StructId[] = ['wall', ...FOB_UPGRADE_ORDER];

/** Armory → FOB command: the base as a hologram, and the salvage upgrades that change it */
export function FobUpgradeBoard({ snap, engine, onViewBase }: { snap: UISnapshot; engine: GameEngine; onViewBase?: () => void }) {
  const [sel, setSel] = useState<StructId>('wall');
  const state = fobState(engine, !!engine.campaign);
  const wallCost = ECONOMY.wallUpgradeCost(snap.wallLevel);
  const poor = (cost: number | null) => (cost !== null && snap.scrap < cost ? 'Salvage ไม่พอ' : null);
  const adds = (id: StructId, lv: number) => lv < (FOB_STRUCTURE.get(id)?.max ?? 0);
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_372px] short:grid-cols-2 gap-3">
      <FobHolo state={state} focus={sel} ids={IDS} onPick={setSel} className="h-[300px] short:h-[240px] lg:h-auto lg:min-h-[430px]">
        <div className="absolute left-3 top-2.5 pointer-events-none">
          <div className="tp-label">FOB Thermal · ผังฐาน</div>
          <div className="text-[11.5px] mt-1" style={{ color: 'var(--text-muted)' }}>
            ลากเพื่อหมุน · ล้อเมาส์เพื่อซูม
          </div>
        </div>
        {onViewBase && (
          <button type="button" onClick={onViewBase} className="tp-chip absolute right-3 bottom-3 inline-flex items-center gap-1.5" style={{ background: 'rgba(3,3,3,0.8)' }}>
            <Icon name="range" size={12} /> ดูฐานในสนาม · B
          </button>
        )}
      </FobHolo>
      <div className="flex flex-col gap-2">
        <FobUpgradeRow
          icon="fob"
          name="Hesco wall"
          th="กำแพง FOB"
          level={snap.wallLevel}
          max={null}
          now={`HP ฐาน ${Math.round(snap.baseMaxHp)}`}
          next={`${Math.round(snap.baseMaxHp) + ECONOMY.WALL_UPGRADE_HP}`}
          price={wallCost}
          unit="salvage"
          block={poor(wallCost)}
          adds={adds('wall', snap.wallLevel)}
          on={sel === 'wall'}
          onPick={() => setSel('wall')}
          onBuy={() => engine.upgradeWall()}
        />
        {FOB_UPGRADE_ORDER.map((id) => {
          const def = FOB_UPGRADES[id];
          const lv = snap.fobLevels[id];
          const cost = fobNextCost(id, lv);
          return (
            <FobUpgradeRow
              key={id}
              icon={ICON[id]}
              name={def.name}
              th={def.th}
              level={lv}
              max={def.values.length}
              now={`${fobValue(id, lv)} ${def.unit}`}
              next={cost === null ? null : `${fobValue(id, lv + 1)} ${def.unit}`}
              price={cost}
              unit="salvage"
              block={poor(cost)}
              adds={adds(id, lv)}
              on={sel === id}
              onPick={() => setSel(id)}
              onBuy={() => engine.upgradeFob(id)}
            />
          );
        })}
      </div>
    </div>
  );
}
