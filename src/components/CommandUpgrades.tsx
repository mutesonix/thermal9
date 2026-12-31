import { useState } from 'react';
import { WEAPON_BY_ID, type OpticMode } from '../config/balance';
import { campaignFobState, type StructId } from '../game/fobState';
import {
  buyUpgrade,
  canBuyUpgrade,
  getMeta,
  lvl,
  refundAll,
  removeFromVault,
  UPGRADES,
  WEAPON_TIERS,
  type Branch,
} from '../game/meta';
import { WeaponCardSvg } from '../art/tacticalSvg';
import type { IconName } from '../art/uiIcons';
import { SoundEngine } from '../game/audio';
import { FobHolo } from './FobHolo';
import { FobUpgradeRow } from './FobUpgradeRow';
import { HAIR, RED, TacAlt, TacBar, TacEmpty, TacFrame, TacHead, TacRail, TacRes, type RailItem } from './Tac';

const BRANCHES: { id: Branch; th: string; icon: IconName }[] = [
  { id: 'FIREPOWER', th: 'อำนาจการยิง', icon: 'dmg' },
  { id: 'SUPPORT', th: 'สกิลสนับสนุน', icon: 'signal' },
  { id: 'LOGISTICS', th: 'ส่งกำลังบำรุง', icon: 'logistics' },
  { id: 'FORTIFICATION', th: 'ป้อมปราการ', icon: 'fob' },
  { id: 'SQUAD', th: 'กำลังพล', icon: 'squad' },
];
type Page = Branch | 'VAULT';
const idsOf = (b: Branch) => UPGRADES.filter((u) => u.branch === b).map((u): StructId => `cmd:${u.id}`);

/**
 * COMMAND UPGRADES (permanent, across runs) + VAULT of recovered tiered weapons.
 * COMMAND MEDALS are earned when a run ends; upgrades apply from the next operation.
 * Every upgrade is a thing in the FOB yard (render/fob/fobStructures.ts): the hologram shows where it stands
 * and what the next level adds, the battlefield shows it once bought.
 */
export function CommandUpgrades({ optic, onBack }: { optic: OpticMode; onBack: () => void }) {
  const meta = getMeta();
  const [, force] = useState(0);
  const [page, setPage] = useState<Page>('FIREPOWER');
  const [sel, setSel] = useState<StructId>(idsOf('FIREPOWER')[0]);
  /** vault gun waiting for the second press that throws it away */
  const [drop, setDrop] = useState<(typeof meta.vault)[number]['uid'] | null>(null);
  const refresh = () => force((n) => n + 1);

  const rail: RailItem<Page>[] = [
    ...BRANCHES.map((b) => ({ id: b.id, icon: b.icon, th: b.th })),
    { id: 'VAULT', icon: 'storage', th: 'คลังปืน', badge: meta.vault.length || undefined },
  ];
  const branch = BRANCHES.find((b) => b.id === page);

  return (
    <TacFrame z={90} label="อัปเกรดถาวร">
      <TacBar back="กลับ" onBack={onBack} title="Command" sub="อัปเกรดถาวร มีผลตั้งแต่ปฏิบัติการถัดไป">
        <TacRes icon="doctrine" value={meta.medals} label="เหรียญ" amber />
      </TacBar>

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row short:flex-row">
        <TacRail
          items={rail}
          value={page}
          onPick={(id) => {
            setPage(id);
            setDrop(null);
            if (id !== 'VAULT') setSel(idsOf(id)[0]);
          }}
          label="สายอัปเกรด"
        />

        {branch ? (
          // the list is on the left like on every other screen (alpha feedback, 2026-12-23); stacked, the picture goes on top
          <div className="flex-1 min-h-0 min-w-0 flex flex-col-reverse justify-end lg:flex-row lg:justify-start short:flex-row short:justify-start">
            <div className="flex-1 min-h-0 lg:flex-none lg:w-[400px] short:flex-none short:w-[360px] flex flex-col border-t lg:border-t-0 short:border-t-0 lg:border-r short:border-r" style={HAIR}>
              <div className="flex-1 min-h-0 overflow-y-auto aaa-scroll p-3 short:p-2 flex flex-col gap-2" key={branch.id}>
                {UPGRADES.filter((u) => u.branch === branch.id).map((u) => {
                  const cur = lvl(u.id);
                  const c = canBuyUpgrade(u.id);
                  const need = u.requires && lvl(u.requires.id) < u.requires.level ? UPGRADES.find((x) => x.id === u.requires!.id) : null;
                  const id: StructId = `cmd:${u.id}`;
                  return (
                    <FobUpgradeRow
                      key={u.id}
                      icon={branch.icon}
                      name={u.name}
                      th={u.th}
                      level={cur}
                      max={u.maxLevel}
                      now={cur > 0 ? u.effect(cur) : null}
                      next={cur < u.maxLevel ? u.effect(cur + 1) : null}
                      price={c.cost}
                      unit="★"
                      block={c.ok ? null : need ? `ต้องมี ${need.th} ${u.requires!.level}` : 'เหรียญไม่พอ'}
                      adds={cur < u.maxLevel}
                      on={sel === id}
                      onPick={() => setSel(id)}
                      onBuy={() => {
                        if (!buyUpgrade(u.id)) return;
                        SoundEngine.playUpgrade();
                        refresh();
                      }}
                    />
                  );
                })}
              </div>
              <div className="shrink-0 flex items-center justify-between gap-3 px-3 py-2 border-t text-[11.5px] leading-snug" style={{ ...HAIR, color: 'var(--text-muted)' }}>
                <span>1 เหรียญต่อ 5 วันที่รอด บอส 1 ตัว หรือ 150 คิล</span>
                <button
                  type="button"
                  className="shrink-0 underline underline-offset-2 hover:text-white"
                  onClick={() => {
                    refundAll();
                    refresh();
                  }}
                >
                  คืนเหรียญทั้งหมด
                </button>
              </div>
            </div>
            <FobHolo state={campaignFobState()} focus={sel} ids={idsOf(branch.id)} onPick={setSel} className="shrink-0 h-[34dvh] lg:h-auto lg:flex-1 short:h-auto short:flex-1 !border-0" />
          </div>
        ) : (
          <div className="flex-1 min-h-0 min-w-0 overflow-auto aaa-scroll px-3 sm:px-5 py-4 short:py-2">
            <TacHead title="คลังปืน" note="ปืนพิเศษ เก็บถาวร ทีมได้ทุกกระบอกตอนเริ่มปฏิบัติการใหม่" />
            {meta.vault.length === 0 && <TacEmpty icon="gun">คลังยังว่าง ผ่านวันที่ 5 เพื่อรับกระบอกแรก</TacEmpty>}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {meta.vault.map((v) => {
                const def = WEAPON_BY_ID[v.baseId];
                const t = WEAPON_TIERS[v.tier];
                return (
                  <div key={v.uid} className="tp-item p-3 flex flex-col">
                    <div className="flex justify-between items-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
                      <span className="tier-chip" data-tier={v.tier}>
                        {t.code} {t.name}
                      </span>
                      ได้มาวันที่ {v.foundWave}
                    </div>
                    <WeaponCardSvg weaponId={v.baseId} optic={optic} className="w-full h-[84px] my-2" />
                    <div className="text-[15px]" style={{ fontWeight: 500 }}>
                      {def?.name}
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] mt-1.5 mb-3" style={{ color: 'var(--signal-ok)' }}>
                      <span>ดาเมจ +{t.dmgPct}%</span>
                      <span>แม่น +{t.accPp}</span>
                      <span>เจาะ +{t.pen}</span>
                    </div>
                    <TacAlt
                      icon="dismantle"
                      color={drop === v.uid ? RED : undefined}
                      className="mt-auto self-start"
                      onClick={() => {
                        if (drop !== v.uid) return setDrop(v.uid);
                        setDrop(null);
                        removeFromVault(v.uid);
                        refresh();
                      }}
                    >
                      {drop === v.uid ? 'กดอีกครั้ง ทิ้งถาวร' : 'ทิ้ง'}
                    </TacAlt>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </TacFrame>
  );
}
