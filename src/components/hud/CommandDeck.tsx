import { ECONOMY, SUPPORTS } from '../../config/balance';
import { MINES } from '../../config/fob';
import { GRENADES, type GameEngine } from '../../game/engine';
import type { UISnapshot } from '../../game/types';
import { cancelArmedSupport } from './hudHelpers';

interface CommandDeckProps {
  snap: UISnapshot;
  engine: GameEngine;
  onOpenArmory: () => void;
  onOpenSideOps: () => void;
}

const GRENADE_KEYS = [
  ['frag', 'G', 'FRAG'],
  ['flash', 'H', 'FLASH'],
  ['stun', 'J', 'STUN'],
  ['flare', 'K', 'FLARE'],
  ['molotov', 'L', 'MOLOTOV'],
] as const;

/**
 * Phase-Aware Bottom Tactical Command Deck:
 *  Left  : Fire Support (Q/E/N) + Squad Orders (R/F) with visual cooldown curtains + Smart Ordnance Rack
 *  Right : Armory (TAB) + Contextual PREP actions (Repair only if damaged, Side Ops if >= W2, Start Day CTA)
 *          or clean COMBAT status readout.
 */
export function CommandDeck({ snap, engine, onOpenArmory, onOpenSideOps }: CommandDeckProps) {
  const repairCost = ECONOMY.repairCost(snap.wave);
  const canRepair =
    snap.phase === 'PREP' &&
    snap.repairsThisWave < ECONOMY.MAX_REPAIRS_PER_WAVE &&
    snap.baseHp < snap.baseMaxHp &&
    snap.scrap >= repairCost;
  const damaged = snap.baseHp < snap.baseMaxHp;
  const unarmedCount = snap.operators.filter((o) => !o.weapon).length;

  const nestNext =
    snap.campaign && snap.campaign.kind === 'capture' && snap.wave === snap.campaign.finalWave
      ? snap.campaign.boss
      : null;
  const isMajorBossNext = snap.wave % 10 === 0 || nestNext === 'major';
  const isMiniBossNext = !isMajorBossNext && (snap.wave % 10 === 5 || nestNext === 'mini');

  const ownedGrenades = GRENADE_KEYS.filter(([t]) => snap.grenades[t] > 0);
  const hasOrdnance = ownedGrenades.length > 0 || snap.mineCap > 0;

  // Cooldown curtain fractions (0..1)
  const mortarCdPct = Math.min(100, (snap.cooldowns.mortar / SUPPORTS.MORTAR.cooldown) * 100);
  const a10CdPct = Math.min(100, (snap.cooldowns.a10 / SUPPORTS.A10.cooldown) * 100);
  const napalmCdPct = Math.min(100, (snap.cooldowns.napalm / SUPPORTS.NAPALM.cooldown) * 100);
  const rapidCdPct = Math.min(100, (snap.cooldowns.flare / SUPPORTS.FIRE_DISCIPLINE.cooldown) * 100);
  const uavCdPct = Math.min(100, (snap.cooldowns.uav / SUPPORTS.UAV.cooldown) * 100);

  return (
    <footer
      className="aaa-layer aaa-dock-bottom pointer-events-none absolute bottom-2 left-2 right-2 z-30 flex items-end justify-between gap-2"
      style={{
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
      }}
    >
      {/* ── Left/Center: Combat Support & Smart Ordnance Rail ───────────── */}
      <div className="pointer-events-auto aaa-dock p-1 flex items-stretch gap-1 font-mono-tech text-[10.5px] aaa-scroll-x min-w-0">
        {/* Fire Support */}
        <SupportTile
          hotkey="Q"
          label="MORTAR"
          armed={snap.armedSupport === 'mortar'}
          cdPct={mortarCdPct}
          disabled={snap.cooldowns.mortar > 0 || (snap.armedSupport !== 'mortar' && snap.scrap < SUPPORTS.MORTAR.cost)}
          onClick={() => engine.armSupport('mortar')}
          sub={
            snap.cooldowns.mortar > 0
              ? `CD ${snap.cooldowns.mortar.toFixed(0)}s`
              : `${SUPPORTS.MORTAR.cost} SALV`
          }
        />

        <SupportTile
          hotkey="E"
          label="A-10"
          armed={snap.armedSupport === 'a10'}
          cdPct={a10CdPct}
          disabled={
            snap.cooldowns.a10 > 0 ||
            (snap.armedSupport !== 'a10' &&
              ((snap.wave < SUPPORTS.A10.unlockWave && !engine.devNoCooldown) ||
                snap.a10SortiesLeft <= 0 ||
                snap.scrap < SUPPORTS.A10.cost))
          }
          onClick={() => engine.armSupport('a10')}
          sub={
            snap.wave < SUPPORTS.A10.unlockWave && !engine.devNoCooldown
              ? `D${engine.dayLabel(SUPPORTS.A10.unlockWave)}`
              : snap.a10SortiesLeft <= 0
              ? 'EMPTY'
              : snap.cooldowns.a10 > 0
              ? `CD ${snap.cooldowns.a10.toFixed(0)}s`
              : `${SUPPORTS.A10.cost} · ×${snap.a10SortiesLeft}`
          }
        />

        <SupportTile
          hotkey="N"
          label="NAPALM"
          armed={snap.armedSupport === 'napalm'}
          cdPct={napalmCdPct}
          disabled={
            snap.cooldowns.napalm > 0 ||
            (snap.armedSupport !== 'napalm' &&
              ((snap.wave < SUPPORTS.NAPALM.unlockWave && !engine.devNoCooldown) ||
                snap.scrap < SUPPORTS.NAPALM.cost ||
                !!engine.sideOp))
          }
          onClick={() => engine.armSupport('napalm')}
          sub={
            snap.wave < SUPPORTS.NAPALM.unlockWave && !engine.devNoCooldown
              ? `D${engine.dayLabel(SUPPORTS.NAPALM.unlockWave)}`
              : snap.cooldowns.napalm > 0
              ? `CD ${snap.cooldowns.napalm.toFixed(0)}s`
              : `${SUPPORTS.NAPALM.cost} SALV`
          }
        />

        <div className="w-px my-0.5 shrink-0" style={{ background: 'var(--border-hair)' }} />

        {/* Squad Orders */}
        <SupportTile
          hotkey="R"
          label="RAPID"
          armed={snap.fireDisciplineTimer > 0}
          cdPct={rapidCdPct}
          activePct={snap.fireDisciplineTimer > 0 ? Math.min(100, (snap.fireDisciplineTimer / SUPPORTS.FIRE_DISCIPLINE.duration) * 100) : 0}
          disabled={snap.cooldowns.flare > 0}
          onClick={() => engine.triggerFireDiscipline()}
          sub={
            snap.fireDisciplineTimer > 0
              ? `${snap.fireDisciplineTimer.toFixed(1)}s`
              : snap.cooldowns.flare > 0
              ? `CD ${snap.cooldowns.flare.toFixed(0)}s`
              : 'READY'
          }
        />

        <SupportTile
          hotkey="F"
          label="UAV MARK"
          armed={snap.uavTimer > 0}
          cdPct={uavCdPct}
          activePct={snap.uavTimer > 0 ? Math.min(100, (snap.uavTimer / SUPPORTS.UAV.duration) * 100) : 0}
          disabled={snap.cooldowns.uav > 0 || snap.phase !== 'COMBAT' || snap.scrap < SUPPORTS.UAV.cost}
          onClick={() => engine.triggerUavMark()}
          sub={
            snap.uavTimer > 0
              ? `${snap.uavTimer.toFixed(1)}s`
              : snap.cooldowns.uav > 0
              ? `CD ${snap.cooldowns.uav.toFixed(0)}s`
              : `${SUPPORTS.UAV.cost} SALV`
          }
        />

        <div className="w-px my-0.5 shrink-0" style={{ background: 'var(--border-hair)' }} />

        {/* Smart Ordnance Rack: only show owned grenades / unlocked mines */}
        {hasOrdnance ? (
          <>
            {ownedGrenades.map(([t, key, label]) => (
              <SupportTile
                key={t}
                hotkey={key}
                label={label}
                armed={snap.armedSupport === t}
                disabled={false}
                onClick={() => engine.armGrenade(t)}
                sub={`×${snap.grenades[t]}`}
                title={GRENADES[t].name}
              />
            ))}
            {snap.mineCap > 0 &&
              ([1, 2, 3] as const).map((tier) => (
                <SupportTile
                  key={`mine${tier}`}
                  hotkey={`M${tier}`}
                  label={`MINE T${tier}`}
                  armed={snap.armedSupport === `mine${tier}`}
                  disabled={snap.mines.length >= snap.mineCap || snap.scrap < MINES[tier].cost}
                  onClick={() => engine.armMine(tier)}
                  sub={`${MINES[tier].cost} · ${snap.mines.length}/${snap.mineCap}`}
                  title={MINES[tier].name}
                />
              ))}
          </>
        ) : (
          <button
            onClick={onOpenArmory}
            className="aaa-btn px-2.5 py-1 text-left shrink-0 flex flex-col justify-center"
            title="ซื้อระเบิดมือใน Armory → FOB"
          >
            <span className="text-[9.5px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              ORDNANCE
            </span>
            <span className="text-[9.5px]" style={{ color: 'var(--text-dim)' }}>
              0 · BUY [TAB]
            </span>
          </button>
        )}

        {snap.armedSupport && (
          <button
            onClick={() => cancelArmedSupport(engine, snap.armedSupport)}
            className="aaa-btn-danger px-2 py-1 shrink-0 flex items-center gap-1 text-[10px] font-semibold"
            title="ยกเลิกการเล็ง (Esc)"
          >
            <span className="aaa-keycap">ESC</span>
            <span>CANCEL</span>
          </button>
        )}
      </div>

      {/* ── Right: Armory & Phase-Aware Primary Actions ─────────────────── */}
      <div className="pointer-events-auto aaa-dock p-1 flex items-center gap-1.5 font-mono-tech shrink-0">
        <button
          onClick={onOpenArmory}
          className="aaa-btn px-2.5 py-1.5 text-[11px] font-semibold tracking-[0.06em] flex items-center gap-2 whitespace-nowrap"
          title="Armory & Gunsmith (TAB)"
        >
          <span className="aaa-keycap">TAB</span>
          <span>ARMORY</span>
          <span
            className="px-1 text-[10px] font-semibold"
            style={{
              background: unarmedCount > 0 ? 'var(--signal-danger)' : 'var(--signal-amber-bg)',
              color: unarmedCount > 0 ? '#fff' : 'var(--signal-amber)',
            }}
          >
            {unarmedCount > 0 ? `! ${unarmedCount}` : snap.inventoryWeapons.length + snap.inventoryAttachments.length}
          </span>
        </button>

        {snap.phase === 'PREP' && damaged && (
          <button
            onClick={() => engine.repairFob()}
            disabled={!canRepair}
            className="aaa-btn px-2.5 py-1 text-left whitespace-nowrap hidden sm:block"
            title={`ซ่อม FOB +${ECONOMY.REPAIR_HP} HP`}
          >
            <span className="font-semibold block text-[10.5px]">
              REPAIR ({snap.repairsThisWave}/{ECONOMY.MAX_REPAIRS_PER_WAVE})
            </span>
            <span className="text-[9.5px]" style={{ color: canRepair ? 'var(--signal-amber)' : 'var(--text-muted)' }}>
              {repairCost} SALV
            </span>
          </button>
        )}

        {snap.phase === 'PREP' && (snap.wave >= 2 || !!snap.campaign) && (() => {
          // campaign: district missions are compulsory (open only when due); endless: optional, one per break
          const camp = snap.campaign;
          const due = !!camp?.missionDue;
          const off = camp ? !due : snap.sideOpUsedThisBreak;
          const sub = camp
            ? due
              ? 'บังคับ · ออกเลย'
              : camp.nextMissionWave !== null
              ? `ถัดไปก่อนวันที่ ${camp.nextMissionWave - camp.firstWave + 1}`
              : 'ครบแล้ว'
            : snap.sideOpUsedThisBreak
            ? 'USED'
            : 'LOOT RUN · ไม่บังคับ';
          return (
            <button
              onClick={onOpenSideOps}
              disabled={off}
              className={`px-2.5 py-1 text-left whitespace-nowrap aaa-btn ${due ? 'aaa-pulse-amber' : ''}`}
              style={{
                borderColor: off ? 'var(--border-hair)' : 'rgba(224, 83, 61, 0.7)',
                background: off ? undefined : due ? 'rgba(224, 83, 61, 0.3)' : 'rgba(224, 83, 61, 0.16)',
                color: off ? 'var(--text-dim)' : '#ff9a82',
              }}
            >
              <span className="font-semibold block text-[10.5px] tracking-[0.06em]">◆ {camp ? 'DISTRICT OPS' : 'SIDE OPS'}</span>
              <span className="text-[9.5px] block opacity-80">{sub}</span>
            </button>
          );
        })()}

        {snap.phase === 'PREP' ? (
          snap.campaign?.missionDue ? (
            <button
              onClick={onOpenSideOps}
              className="px-4 py-2 text-[11.5px] sm:text-[12.5px] tracking-[0.1em] whitespace-nowrap font-semibold aaa-btn-danger"
              title="แคมเปญ: ต้องออกภารกิจของเขตก่อน จึงจะเริ่มวันถัดไปได้"
            >
              MISSION FIRST ▶
            </button>
          ) : (
          <button
            onClick={() => engine.startNextWave()}
            className={`px-4 py-2 text-[11.5px] sm:text-[12.5px] tracking-[0.1em] whitespace-nowrap font-semibold ${
              isMajorBossNext || isMiniBossNext ? 'aaa-btn-danger' : 'aaa-btn-amber aaa-pulse-amber'
            }`}
          >
            {isMajorBossNext
              ? `BOSS DAY ${engine.dayLabel(snap.wave)} ▶`
              : isMiniBossNext
              ? `MINI-BOSS ${engine.dayLabel(snap.wave)} ▶`
              : `START DAY ${engine.dayLabel(snap.wave)} ▶`}
          </button>
          )
        ) : (
          <div
            className="px-3 py-1.5 border text-[11px] font-semibold tracking-[0.08em] whitespace-nowrap"
            style={{
              borderColor: 'var(--signal-danger)',
              background: 'var(--signal-danger-bg)',
              color: 'var(--signal-danger)',
            }}
          >
            {snap.sideOp ? `SIDE OP · ${snap.sideOp.hostiles}` : `HOSTILES · ${snap.hostilesRemaining}`}
          </div>
        )}
      </div>
    </footer>
  );
}

function SupportTile({
  hotkey,
  label,
  sub,
  armed,
  disabled,
  cdPct = 0,
  activePct = 0,
  onClick,
  title,
}: {
  hotkey: string;
  label: string;
  sub: string;
  armed: boolean;
  disabled: boolean;
  cdPct?: number;
  activePct?: number;
  onClick: () => void;
  title?: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`relative overflow-hidden px-2 py-1 text-left shrink-0 min-w-[66px] flex flex-col justify-between ${
        armed ? 'aaa-btn-armed' : 'aaa-btn'
      }`}
    >
      {cdPct > 0 && <div className="aaa-cd-fill" style={{ height: `${cdPct}%` }} />}
      {activePct > 0 && <div className="aaa-active-bar" style={{ width: `${activePct}%` }} />}

      <div className="relative z-10 flex items-center justify-between gap-1.5">
        <span className="aaa-keycap">{hotkey}</span>
        <span className="font-semibold text-[10px] tracking-[0.04em]">{label}</span>
      </div>
      <div
        className="relative z-10 text-[9.5px] mt-0.5 truncate"
        style={{ color: armed ? 'var(--signal-amber)' : 'var(--text-muted)' }}
      >
        {sub}
      </div>
    </button>
  );
}
