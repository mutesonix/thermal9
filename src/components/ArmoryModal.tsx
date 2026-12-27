import React, { useRef, useState } from 'react';
import { ATTACHMENT_BY_ID, CAPS, DOCTRINE_BY_ID, ECONOMY, WEAPONS, WEAPON_BY_ID } from '../config/balance';
import { SPECIALIST_ORDER, specialistUnlock } from '../config/fob';
import type { GameEngine } from '../game/engine';
import { gunGroup } from '../game/guns';
import type { UISnapshot, WeaponInstance } from '../game/types';
import { isWeaponProficient } from '../game/combat';
import { ClassIcon } from '../art/classIcon';
import { soldierName } from './hud/soldierName';
import { WeaponCardSvg } from '../art/tacticalSvg';
import { Icon } from '../art/uiIcons';
import { GunsmithScreen } from './GunsmithScreen';
import { LoadoutBoard } from './LoadoutBoard';
import { FobUpgradeBoard } from './FobUpgradeBoard';
import { SpecialistPanel, SupplyBoard } from './FobPanels';
import { GunWall } from './armory/GunWall';
import { GunShop, ShopGunPane } from './armory/GunShop';
import { PartPane, PartStore } from './armory/PartStore';
import { WeaponPane } from './armory/WeaponPane';
import { FIT } from './armory/gunStats';
import { HAIR, TacAlt, TacBar, TacEmpty, TacFrame, TacHead, TacRail, TacRes, type RailItem } from './Tac';

/**
 * ARMORY, drawn as the tacpad (Tawan, 2026-12-23). One rail, no nested tabs:
 *   squad  : soldiers + gun rack (drag / tap)      | right: the picked gun
 *   guns   : gun shop, for a soldier or storage    | right: that gun against the one the soldier holds
 *   parts  : part shop and the drops that exist    | right: the picked part
 *   wall   : the named guns, found and not (campaign)      | right: the picked gun
 *   store  : parts you own                         | right: the picked part, mount or sell
 *   fob    : base hologram, upgrades, supplies
 *   spec   : medic / engineer / bomb planter
 */
interface ArmoryModalProps {
  snap: UISnapshot;
  engine: GameEngine;
  onClose: () => void;
  /** close the armory and look over the base with the drone */
  onViewBase?: () => void;
}

type Page = 'squad' | 'guns' | 'wall' | 'parts' | 'store' | 'fob' | 'spec';

export const ArmoryModal: React.FC<ArmoryModalProps> = ({ snap, engine, onClose, onViewBase }) => {
  const [page, setPage] = useState<Page>('squad');
  // the pane beside the soldiers is never empty: it opens on the first gun in the squad
  const [gunUid, setGunUid] = useState<string | null>(() => snap.operators.find((o) => o.weapon)?.weapon?.uid ?? snap.inventoryWeapons[0]?.uid ?? null);
  const [shopGun, setShopGun] = useState('M4');
  const [shopPart, setShopPart] = useState('t2_reddot');
  const [partUid, setPartUid] = useState<string | null>(null);
  /** the soldier the next gun is bought for (null = into storage, then "who takes it?") */
  const [buyForId, setBuyForId] = useState<number | null>(null);
  const [justBought, setJustBought] = useState<string | null>(null);
  const [gunsmithUid, setGunsmithUid] = useState<string | null>(null);
  const closeGunsmith = React.useCallback(() => setGunsmithUid(null), []);

  const paneRef = useRef<HTMLElement | null>(null);
  /** on a phone the pane sits under the list: bring it into view */
  const showPane = () => {
    if (window.innerWidth < 1024 && window.innerHeight > 520) requestAnimationFrame(() => paneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  const go = (p: Page) => {
    setPage(p);
    setJustBought(null);
  };

  const findGun = (uid: string | null): WeaponInstance | null =>
    snap.inventoryWeapons.find((w) => w.uid === uid) ?? snap.operators.find((o) => o.weapon?.uid === uid)?.weapon ?? null;
  const gun = findGun(gunUid);
  const buyFor = snap.operators.find((o) => o.id === buyForId) ?? null;
  const bought = snap.inventoryWeapons.find((w) => w.uid === justBought) ?? null;
  const part = snap.inventoryAttachments.find((a) => a.uid === partUid) ?? snap.inventoryAttachments[0] ?? null;

  const recruitCost = ECONOMY.recruitCost(snap.operators.length);
  const full = snap.operators.length >= snap.squadCap;
  const unarmed = snap.operators.filter((o) => !o.weapon).length;
  const unlocked = WEAPONS.filter((w) => engine.gunOnSale(w)).length;
  const specLocked = SPECIALIST_ORDER.every((cls) => snap.wave < specialistUnlock(cls));

  const buyGun = (id: string) => {
    const before = engine.inventoryWeapons.length;
    engine.buyWeapon(id);
    const w = engine.inventoryWeapons[before];
    if (!w) return;
    setGunUid(w.uid);
    if (buyFor && engine.canEquipWeapon(buyFor.id, w.uid).ok) {
      engine.equipWeapon(buyFor.id, w.uid);
      setJustBought(null);
    } else setJustBought(w.uid);
  };

  const rail: RailItem<Page>[] = [
    { id: 'squad', icon: 'squad', th: 'ทีม', en: 'Squad', badge: unarmed || `${snap.operators.length}/${snap.squadCap}`, alert: unarmed > 0 },
    { id: 'guns', icon: 'gun', th: 'ซื้อปืน', en: 'Weapons', badge: unlocked },
    ...(engine.campaign ? [{ id: 'wall' as const, icon: 'range' as const, th: 'ปืนมีชื่อ', en: 'Named guns' }] : []),
    { id: 'parts', icon: 'mods', th: 'ซื้อของแต่ง', en: 'Parts shop' },
    { id: 'store', icon: 'storage', th: 'ของแต่งที่มี', en: 'Storage', badge: snap.inventoryAttachments.length },
    { id: 'fob', icon: 'fob', th: 'ฐานและเสบียง', en: 'FOB' },
    { id: 'spec', icon: 'specialist', th: 'หน่วยพิเศษ', en: 'Specialists', badge: specLocked ? <Icon name="lock" size={12} /> : undefined },
  ];
  const hasPane = page !== 'fob' && page !== 'spec';

  return (
    <TacFrame z={40} label="คลังแสง" guide="armory">
      <TacBar back="สนามรบ" onBack={onClose} title="Armory" sub="คลังแสง">
        <TacRes icon="salvage" value={snap.scrap} label="Salvage" amber />
        <TacRes icon="parts" value={snap.parts} label="Parts" />
        <span className="hidden sm:block">
          <TacRes icon="wave" value={engine.dayLabel(snap.wave)} label="วันที่" />
        </span>
      </TacBar>

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row short:flex-row">
        <TacRail items={rail} value={page} onPick={go} label="หมวดในคลังแสง" />

        <div className="flex-1 min-h-0 min-w-0 overflow-y-auto lg:overflow-hidden short:overflow-hidden aaa-scroll flex flex-col lg:flex-row short:flex-row">
          <main className="min-w-0 lg:flex-1 short:flex-1 lg:overflow-y-auto short:overflow-y-auto aaa-scroll px-3 sm:px-5 py-4 short:px-3 short:py-2" key={page}>
            {page === 'squad' && (
              <>
                <TacHead title="ทีม" note="ลากปืนไปวางบนทหารเพื่อเปลี่ยนปืน หรือแตะปืนเพื่อดูรายละเอียด">
                  <TacAlt icon="recruit" onClick={() => engine.recruitOperator()} disabled={full || snap.scrap < recruitCost}>
                    {full ? `ค่ายเต็ม ${snap.squadCap} นาย` : 'รับทหารใหม่'}
                    {!full && (
                      <span className="inline-flex items-center gap-1" style={{ color: 'var(--signal-amber)' }}>
                        <Icon name="salvage" size={13} /> {recruitCost}
                      </span>
                    )}
                  </TacAlt>
                </TacHead>
                <LoadoutBoard
                  snap={snap}
                  engine={engine}
                  selectedUid={gunUid}
                  onSelect={(uid) => {
                    setGunUid(uid);
                    showPane();
                  }}
                  onShop={() => go('guns')}
                />
                {snap.doctrines.length > 0 && (
                  <div className="mt-4">
                    <div className="text-[13px] mb-2 flex items-center gap-1.5">
                      <Icon name="doctrine" size={15} color="var(--signal-ok)" /> โบนัสทั้งทีม {snap.doctrines.length}/{CAPS.MAX_DOCTRINES}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {snap.doctrines.map((id) => (
                        <div key={id} className="border px-3 py-2" style={HAIR}>
                          <div className="text-[13px]">{DOCTRINE_BY_ID[id].thaiName}</div>
                          <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                            {DOCTRINE_BY_ID[id].desc}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {page === 'guns' && (
              <>
                {bought && <WhoTakesIt snap={snap} engine={engine} weapon={bought} onDone={() => setJustBought(null)} />}
                <GunShop
                  snap={snap}
                  engine={engine}
                  sel={shopGun}
                  onSel={(id) => {
                    setShopGun(id);
                    showPane();
                  }}
                  buyFor={buyFor}
                  onBuyFor={setBuyForId}
                  onBuy={buyGun}
                />
              </>
            )}

            {page === 'wall' && (
              <GunWall
                snap={snap}
                sel={gunUid}
                onSel={(uid) => {
                  setGunUid(uid);
                  showPane();
                }}
              />
            )}
            {page === 'parts' && (
              <PartStore
                mode="shop"
                snap={snap}
                engine={engine}
                sel={shopPart}
                onSel={(id) => {
                  setShopPart(id);
                  showPane();
                }}
              />
            )}
            {page === 'store' && (
              <PartStore
                mode="owned"
                snap={snap}
                engine={engine}
                sel={part?.uid ?? null}
                onSel={(uid) => {
                  setPartUid(uid);
                  showPane();
                }}
                onShop={() => go('parts')}
              />
            )}

            {page === 'fob' && (
              <>
                <TacHead title="ฐานและเสบียง" />
                <FobUpgradeBoard snap={snap} engine={engine} onViewBase={onViewBase} />
                <div data-guide="supply">
                  <SupplyBoard snap={snap} engine={engine} />
                </div>
              </>
            )}
            {page === 'spec' && <SpecialistPanel snap={snap} engine={engine} />}
          </main>

          {hasPane && (
            <aside ref={paneRef} className="shrink-0 lg:w-[340px] short:w-[250px] border-t lg:border-t-0 short:border-t-0 lg:border-l short:border-l lg:overflow-y-auto short:overflow-y-auto aaa-scroll" style={HAIR}>
              {(page === 'squad' || page === 'wall') &&
                (gun && (page === 'squad' || gunGroup(gun.baseId) === 'named') ? (
                  <WeaponPane key={gun.uid} snap={snap} engine={engine} weapon={gun} onGunsmith={() => setGunsmithUid(gun.uid)} onCleared={() => setGunUid(null)} />
                ) : (
                  <div className="p-4">
                    <TacEmpty icon="gun">แตะปืนของทหารหรือปืนในคลัง</TacEmpty>
                  </div>
                ))}
              {page === 'guns' && <ShopGunPane snap={snap} engine={engine} id={shopGun} buyFor={buyFor} onBuy={buyGun} />}
              {page === 'parts' && <PartPane snap={snap} engine={engine} def={ATTACHMENT_BY_ID[shopPart]} uid={null} />}
              {page === 'store' && part && (
                <PartPane
                  snap={snap}
                  engine={engine}
                  def={ATTACHMENT_BY_ID[part.baseId]}
                  uid={part.uid}
                  onMounted={(uid) => {
                    setGunUid(uid);
                    setPartUid(null);
                  }}
                />
              )}
            </aside>
          )}
        </div>
      </div>
      {gunsmithUid && <GunsmithScreen snap={snap} engine={engine} weaponUid={gunsmithUid} onClose={closeGunsmith} />}
    </TacFrame>
  );
};

/** a gun just went into storage: hand it to someone in one tap */
function WhoTakesIt({ snap, engine, weapon, onDone }: { snap: UISnapshot; engine: GameEngine; weapon: WeaponInstance; onDone: () => void }) {
  return (
    <div className="mb-4 p-3 border tp-fade flex flex-wrap items-center gap-3" style={{ borderColor: 'var(--signal-amber)', background: 'var(--signal-amber-bg)' }}>
      <WeaponCardSvg weaponId={weapon.baseId} optic={snap.optic} className="w-[120px] h-10" />
      <div className="text-[13px] min-w-[120px]">
        <div>ได้ {WEAPON_BY_ID[weapon.baseId]?.name}</div>
        <div style={{ color: 'var(--signal-amber)' }}>ให้ใครถือ</div>
      </div>
      <div className="flex-1 flex flex-wrap gap-1.5">
        {snap.operators.map((op) => {
          const check = engine.canEquipWeapon(op.id, weapon.uid);
          return (
            <TacAlt
              key={op.id}
              disabled={!check.ok}
              onClick={() => {
                engine.equipWeapon(op.id, weapon.uid);
                onDone();
              }}
            >
              <SoldierFit snap={snap} opId={op.id} baseId={weapon.baseId} />
            </TacAlt>
          );
        })}
        <TacAlt icon="storage" onClick={onDone}>
          เก็บเข้าคลัง
        </TacAlt>
      </div>
    </div>
  );
}

function SoldierFit({ snap, opId, baseId }: { snap: UISnapshot; opId: number; baseId: string }) {
  const op = snap.operators.find((o) => o.id === opId)!;
  const fit = FIT[isWeaponProficient(op.unitClass, baseId)];
  return (
    <>
      <ClassIcon cls={op.unitClass} size={15} /> {soldierName(op.callsign).short}
      <span className="text-[12px]" style={{ color: fit.color }}>
        {fit.th}
      </span>
    </>
  );
}
