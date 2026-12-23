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
import { Icon, type IconName } from '../art/uiIcons';
import { SoundEngine } from '../game/audio';
import { FobHolo } from './FobHolo';
import { FobUpgradeRow } from './FobUpgradeRow';
import { GlideMark, Roll } from './motion';
import { RED, TacAlt, TacEmpty, TacHead } from './Tac';

const BRANCHES: { id: Branch; th: string; icon: IconName }[] = [
  { id: 'FIREPOWER', th: 'อำนาจการยิง', icon: 'dmg' },
  { id: 'SUPPORT', th: 'สกิลสนับสนุน', icon: 'signal' },
  { id: 'LOGISTICS', th: 'ส่งกำลังบำรุง', icon: 'logistics' },
  { id: 'FORTIFICATION', th: 'ป้อมปราการ', icon: 'fob' },
  { id: 'SQUAD', th: 'กำลังพล', icon: 'squad' },
];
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
  const [tab, setTab] = useState<'tree' | 'vault'>('tree');
  const [branch, setBranch] = useState<Branch>('FIREPOWER');
  const [sel, setSel] = useState<StructId>(idsOf('FIREPOWER')[0]);
  /** vault gun waiting for the second press that throws it away */
  const [drop, setDrop] = useState<(typeof meta.vault)[number]['uid'] | null>(null);
  const refresh = () => force((n) => n + 1);

  return (
    <div className="fixed inset-0 z-[90] flex p-2 sm:p-4 lg:p-6" style={{ background: '#040404', fontFamily: 'var(--font-ui)' }}>
      <div className="tp-frame tac-boot flex-1 min-w-0 flex flex-col border" style={{ borderColor: 'var(--border-strong)', background: 'rgba(6,7,7,0.92)' }}>
        <header className="shrink-0 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-3 sm:px-5 py-2.5 border-b" style={{ borderColor: 'var(--border-hair)' }}>
          <div className="flex items-center gap-3">
            <Icon name="doctrine" size={22} strokeWidth={1.3} color="var(--signal-amber)" />
            <div>
              <div className="tp-head">Command upgrades · อัปเกรดถาวร</div>
              <div className="text-[11.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                อยู่ข้ามทุกปฏิบัติการ มีผลตั้งแต่ปฏิบัติการถัดไป
              </div>
            </div>
          </div>
          <div className="flex items-center gap-5 whitespace-nowrap">
            <div className="hidden sm:flex gap-5">
              <Readout label="เล่นไป" value={meta.runs} />
              <Readout label="วันสูงสุด" value={meta.bestWave} />
            </div>
            <Readout label="★ เหรียญ" value={meta.medals} amber />
            <div className="flex gap-1">
              <button type="button" className="tp-chip !py-1.5" data-on={tab === 'tree'} onClick={() => setTab('tree')}>
                อัปเกรด
              </button>
              <button type="button" className="tp-chip !py-1.5" data-on={tab === 'vault'} onClick={() => setTab('vault')}>
                คลังปืน {meta.vault.length}
              </button>
              <button type="button" className="tp-chip !py-1.5 inline-flex items-center gap-1" data-feel="back" onClick={onBack}>
                <Icon name="back" size={11} /> กลับ
              </button>
            </div>
          </div>
        </header>

        {tab === 'tree' ? (
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden aaa-scroll">
            <FobHolo state={campaignFobState()} focus={sel} ids={idsOf(branch)} onPick={setSel} className="shrink-0 h-[38dvh] lg:h-auto lg:flex-1 !border-0">
              <div className="absolute left-3 top-2.5 pointer-events-none">
                <div className="tp-label">FOB Thermal · ผังฐาน</div>
                <div className="text-[11.5px] mt-1" style={{ color: 'var(--text-muted)' }}>
                  ลากเพื่อหมุน · ล้อเมาส์เพื่อซูม
                </div>
              </div>
            </FobHolo>
            <div className="lg:w-[430px] shrink-0 lg:min-h-0 flex flex-col border-t lg:border-t-0 lg:border-l" style={{ borderColor: 'var(--border-hair)' }}>
              <nav className="shrink-0 grid grid-cols-5 border-b" style={{ borderColor: 'var(--border-hair)' }} aria-label="สายอัปเกรด">
                {BRANCHES.map((b) => {
                  const on = b.id === branch;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setBranch(b.id);
                        setSel(idsOf(b.id)[0]);
                      }}
                      className="relative isolate flex flex-col items-center gap-1 py-2.5 px-0.5 hover:bg-white/[0.05]"
                      style={{ color: on ? 'var(--signal-amber)' : 'var(--text-muted)' }}
                      aria-pressed={on}
                    >
                      {on && <GlideMark bar="bottom" />}
                      <Icon name={b.icon} size={18} strokeWidth={1.4} />
                      <span className="text-[11px] leading-tight text-center">{b.th}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto aaa-scroll p-3 flex flex-col gap-2" key={branch}>
                {UPGRADES.filter((u) => u.branch === branch).map((u) => {
                  const cur = lvl(u.id);
                  const c = canBuyUpgrade(u.id);
                  const need = u.requires && lvl(u.requires.id) < u.requires.level ? UPGRADES.find((x) => x.id === u.requires!.id) : null;
                  const id: StructId = `cmd:${u.id}`;
                  return (
                    <FobUpgradeRow
                      key={u.id}
                      icon={BRANCHES.find((b) => b.id === branch)!.icon}
                      name={u.name}
                      th={u.th}
                      level={cur}
                      max={u.maxLevel}
                      now={cur > 0 ? u.effect(cur) : 'ยังไม่มี'}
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
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-auto aaa-scroll p-4 sm:p-5">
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

        <footer className="shrink-0 flex flex-wrap justify-between items-center gap-2 px-3 sm:px-5 py-2 border-t text-[11.5px]" style={{ borderColor: 'var(--border-hair)', color: 'var(--text-dim)' }}>
          <span>★ ได้ 1 เหรียญต่อ 5 วันที่รอด · บอส 1 ตัว · 150 คิล · รับตอนจบปฏิบัติการ</span>
          <button
            type="button"
            className="tp-chip"
            onClick={() => {
              refundAll();
              refresh();
            }}
          >
            คืนเหรียญทั้งหมด
          </button>
        </footer>
      </div>
    </div>
  );
}

function Readout({ label, value, amber }: { label: string; value: number; amber?: boolean }) {
  return (
    <div className="text-right">
      <div className="tp-label">{label}</div>
      <div className="tp-num text-[22px]" style={{ color: amber ? 'var(--signal-amber)' : undefined }}>
        <Roll value={value} delta />
      </div>
    </div>
  );
}
