import { missionInfo } from '../../game/campaign';
import { ECONOMY, SUPPORTS } from '../../config/balance';
import { MEDKIT, MINES } from '../../config/fob';
import { GRENADES, type GameEngine } from '../../game/engine';
import type { UISnapshot } from '../../game/types';
import { Icon, type IconName } from '../../art/uiIcons';
import { Roll, useReact } from '../motion';
import { cancelArmedSupport } from './hudHelpers';

interface CommandDeckProps {
  snap: UISnapshot;
  engine: GameEngine;
  onOpenArmory: () => void;
  onOpenSideOps: () => void;
}

const GRENADE_KEYS = [
  ['frag', 'G', 'FRAG', 'grenade'],
  ['flash', 'H', 'FLASH', 'flash'],
  ['stun', 'J', 'STUN', 'grenade'],
  ['flare', 'K', 'FLARE', 'flare'],
  ['molotov', 'L', 'MOLOTOV', 'molotov'],
] as const;

/**
 * Bottom strip of the battle tacpad:
 *  left  : fire support (Q/E/N), squad orders (R/F), grenades and mines, each with its cooldown curtain
 *  right : armory (TAB), repair, side op and the button that starts the day (or what is left to kill)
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
  // people are trapped in the houses: nothing that falls from the sky
  const noHeavy = engine.districtRule() === 'civilians';
  // a strike shows up on the day it can be called, not before
  const a10Open = snap.wave >= SUPPORTS.A10.unlockWave || engine.devNoCooldown;
  const napalmOpen = !engine.sideOp && (snap.wave >= SUPPORTS.NAPALM.unlockWave || engine.devNoCooldown);
  const hasOrdnance = ownedGrenades.length > 0 || snap.mineCap > 0;

  // Cooldown curtain fractions (0..1)
  const mortarCdPct = Math.min(100, (snap.cooldowns.mortar / SUPPORTS.MORTAR.cooldown) * 100);
  const a10CdPct = Math.min(100, (snap.cooldowns.a10 / SUPPORTS.A10.cooldown) * 100);
  const napalmCdPct = Math.min(100, (snap.cooldowns.napalm / SUPPORTS.NAPALM.cooldown) * 100);
  const rapidCdPct = Math.min(100, (snap.cooldowns.flare / SUPPORTS.FIRE_DISCIPLINE.cooldown) * 100);
  const uavCdPct = Math.min(100, (snap.cooldowns.uav / SUPPORTS.UAV.cooldown) * 100);

  /** the way to the district's named gun is open */
  const gunRun = snap.campaign?.optionalOpen.find((m) => m === 'home' || m === 'cache');
  return (
    <footer className="aaa-layer hud-panel hud-strip hud-strip-bottom z-30">
      <div className="flex items-stretch flex-1 min-w-0 aaa-scroll-x" onWheel={(e) => (e.currentTarget.scrollLeft += e.deltaY + e.deltaX)}>
        {/* Fire Support */}
        <SupportTile
          hotkey="Q"
          icon="mortar"
          label="MORTAR"
          armed={snap.armedSupport === 'mortar'}
          cdPct={mortarCdPct}
          disabled={noHeavy || snap.cooldowns.mortar > 0 || (snap.armedSupport !== 'mortar' && snap.scrap < SUPPORTS.MORTAR.cost)}
          onClick={() => engine.armSupport('mortar')}
          sub={
            noHeavy
              ? 'ห้ามใช้'
              : snap.cooldowns.mortar > 0
              ? `CD ${snap.cooldowns.mortar.toFixed(0)}s`
              : `${SUPPORTS.MORTAR.cost} SALV`
          }
        />

        {a10Open && (
          <SupportTile
            hotkey="E"
            icon="jet"
            label="A-10"
            armed={snap.armedSupport === 'a10'}
            cdPct={a10CdPct}
            disabled={
              noHeavy ||
              snap.cooldowns.a10 > 0 ||
              (snap.armedSupport !== 'a10' &&
                (snap.a10SortiesLeft <= 0 || snap.scrap < SUPPORTS.A10.cost))
            }
            onClick={() => engine.armSupport('a10')}
            sub={
              noHeavy
                ? 'ห้ามใช้'
                : snap.a10SortiesLeft <= 0
                ? 'EMPTY'
                : snap.cooldowns.a10 > 0
                ? `CD ${snap.cooldowns.a10.toFixed(0)}s`
                : `${SUPPORTS.A10.cost} · ×${snap.a10SortiesLeft}`
            }
          />
        )}

        {napalmOpen && (
          <SupportTile
            hotkey="N"
            icon="flame"
            label="NAPALM"
            armed={snap.armedSupport === 'napalm'}
            cdPct={napalmCdPct}
            disabled={
              noHeavy ||
              snap.cooldowns.napalm > 0 ||
              (snap.armedSupport !== 'napalm' &&
                snap.scrap < SUPPORTS.NAPALM.cost)
            }
            onClick={() => engine.armSupport('napalm')}
            sub={
              noHeavy
                ? 'ห้ามใช้'
                : snap.cooldowns.napalm > 0
                ? `CD ${snap.cooldowns.napalm.toFixed(0)}s`
                : `${SUPPORTS.NAPALM.cost} SALV`
            }
          />
        )}

        <div className="w-[5px] shrink-0 border-r" style={{ borderColor: 'var(--border-hair)' }} />

        {/* Squad Orders */}
        <SupportTile
          hotkey="R"
          icon="rapid"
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
          icon="drone"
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

        <div className="w-[5px] shrink-0 border-r" style={{ borderColor: 'var(--border-hair)' }} />

        {/* First aid: the worst-hurt soldier on a side op, a wounded one at the FOB */}
        {(!!snap.sideOp || (snap.phase === 'PREP' && (snap.medkits > 0 || snap.operators.some((o) => o.wounded)))) && !snap.mission0 && (
          <SupportTile
            hotkey="X"
            icon="medkit"
            label="MEDKIT"
            armed={false}
            disabled={!engine.medkitPatient()}
            onClick={() => engine.useMedkit()}
            sub={`×${snap.medkits}`}
            title={snap.sideOp ? `ทำแผลคนที่เลือดน้อยสุด +${MEDKIT.HEAL} HP` : 'รักษาทหารที่บาดเจ็บให้กลับมารบได้ทันที'}
          />
        )}

        {/* Smart Ordnance Rack: only show owned grenades / unlocked mines */}
        {hasOrdnance ? (
          <>
            {ownedGrenades.map(([t, key, label, icon]) => (
              <SupportTile
                key={t}
                hotkey={key}
                icon={icon}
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
                  icon="mine"
                  label={`MINE T${tier}`}
                  armed={snap.armedSupport === `mine${tier}`}
                  disabled={snap.mines.length >= snap.mineCap || snap.scrap < MINES[tier].cost}
                  onClick={() => engine.armMine(tier)}
                  sub={`${MINES[tier].cost} · ${snap.mines.length}/${snap.mineCap}`}
                  title={MINES[tier].name}
                />
              ))}
          </>
        ) : snap.phase === 'PREP' && (
          <button onClick={onOpenArmory} className="hud-tile" title="ซื้อระเบิดมือใน Armory → FOB">
            <span className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
              ไม่มีระเบิดมือ
            </span>
            <span className="text-[10.5px]" style={{ color: 'var(--signal-amber)' }}>
              ซื้อที่ ARMORY
            </span>
          </button>
        )}

        {snap.armedSupport && (
          <button
            onClick={() => cancelArmedSupport(engine, snap.armedSupport)}
            className="hud-key tac-left"
            data-feel="back"
            style={{ color: 'var(--signal-danger)', background: 'var(--signal-danger-bg)' }}
            title="ยกเลิกการเล็ง (Esc)"
          >
            <span className="aaa-keycap">ESC</span>
            <span>ยกเลิก</span>
          </button>
        )}
      </div>

      {/* ── Right: Armory & Phase-Aware Primary Actions ─────────────────── */}
      <div className="flex items-stretch shrink-0 border-l" style={{ borderColor: 'var(--border-hair)' }}>
        <button data-guide="deck-armory" onClick={onOpenArmory} className="hud-tile !min-w-0" title="คลังแสงและแต่งปืน (TAB)">
          <span className="flex items-center gap-2 text-[12px]">
            <Icon name="cat-AR" size={18} />
            ARMORY
            <span className="aaa-keycap hide-compact">TAB</span>
          </span>
          <span className="text-[10.5px]" style={{ color: unarmedCount > 0 ? 'var(--signal-danger)' : 'var(--text-muted)' }}>
            {unarmedCount > 0 ? `ไม่มีปืน ${unarmedCount} นาย` : `ของในคลัง ${snap.inventoryWeapons.length + snap.inventoryAttachments.length}`}
          </span>
        </button>

        {snap.phase === 'PREP' && damaged && (
          <button
            data-guide="deck-repair"
            data-feel="buy"
            onClick={() => engine.repairFob()}
            disabled={!canRepair}
            className="hud-tile !min-w-0 hidden sm:flex"
            title={`ซ่อม FOB +${ECONOMY.REPAIR_HP} HP`}
          >
            <span className="flex items-center gap-2 text-[12px]">
              <Icon name="fob" size={16} />
              ซ่อม FOB <Roll value={snap.repairsThisWave} />/{ECONOMY.MAX_REPAIRS_PER_WAVE}
            </span>
            <span className="text-[10.5px]" style={{ color: canRepair ? 'var(--signal-amber)' : 'var(--text-muted)' }}>
              {repairCost} SALVAGE
            </span>
          </button>
        )}

        {/* endless: optional, one per break. Campaign missions take over the main button when due (below) */}
        {snap.phase === 'PREP' && snap.wave >= 2 && !snap.campaign && !snap.sideOpUsedThisBreak && (
          <button onClick={onOpenSideOps} className="hud-tile !min-w-0" style={{ background: 'rgba(224, 83, 61, 0.14)', color: '#ff9a82' }}>
            <span className="flex items-center gap-2 text-[12px]">
              <Icon name="task" size={18} />
              SIDE OPS
            </span>
            <span className="text-[10.5px]">หาของ · ไม่บังคับ</span>
          </button>
        )}

        {/* campaign: missions nobody has to go on, once the compulsory one is out of the way */}
        {snap.phase === 'PREP' && !snap.campaign?.missionDue && !!snap.campaign?.optionalOpen.length && (
          <button onClick={onOpenSideOps} data-guide="deck-optional" className="hud-tile !min-w-0" style={gunRun ? { background: 'var(--signal-amber-bg)', color: 'var(--signal-amber)' } : undefined}>
            <span className="flex items-center gap-2 text-[12px]">
              <Icon name="task" size={18} />
              {gunRun ? missionInfo(gunRun, snap.campaign.gun).th : 'ค้นของในซอย'}
            </span>
            <span className="text-[10.5px]">ไม่บังคับ</span>
          </button>
        )}

        {snap.phase === 'PREP' ? (
          snap.campaign?.missionDue ? (
            <button
              data-guide="deck-ops"
              onClick={onOpenSideOps}
              className="px-5 flex items-center gap-3 text-left whitespace-nowrap aaa-btn-danger tac-up tac-alarm"
              title="แคมเปญ: ต้องออกภารกิจของเขตก่อน จึงจะเริ่มวันถัดไปได้"
            >
              <Icon name="task" size={24} strokeWidth={1.4} />
              <span>
                <span className="block text-[13px] tracking-[0.06em]">DISTRICT OPS ▶</span>
                <span className="block text-[11px]">ต้องทำภารกิจก่อน</span>
              </span>
            </button>
          ) : (
            <button
              data-guide="deck-start"
              data-feel="go"
              onClick={() => engine.startNextWave()}
              className={`px-5 text-[13px] tracking-[0.06em] whitespace-nowrap ${isMajorBossNext || isMiniBossNext ? 'aaa-btn-danger tac-up tac-alarm' : 'aaa-btn-amber tac-go'}`}
            >
              {isMajorBossNext
                ? `BOSS DAY ${engine.dayLabel(snap.wave)} ▶`
                : isMiniBossNext
                ? `MINI-BOSS ${engine.dayLabel(snap.wave)} ▶`
                : `START DAY ${engine.dayLabel(snap.wave)} ▶`}
            </button>
          )
        ) : null}
      </div>
    </footer>
  );
}

function SupportTile({
  hotkey,
  icon,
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
  icon: IconName;
  label: string;
  sub: string;
  armed: boolean;
  disabled: boolean;
  cdPct?: number;
  activePct?: number;
  onClick: () => void;
  title?: string;
}) {
  // off cooldown: the tile flares once, so it is seen without watching the timer
  const tile = useReact<HTMLButtonElement, boolean>(cdPct > 0, (was, now) => was && !now && 'ready');
  return (
    <button ref={tile} data-guide={`tile-${icon}`} onClick={onClick} disabled={disabled} title={title} className="hud-tile" data-on={armed}>
      {cdPct > 0 && <div className="aaa-cd-fill" style={{ height: `${cdPct}%` }} />}
      {activePct > 0 && <div className="aaa-active-bar" style={{ width: `${activePct}%` }} />}
      <span className="flex items-center justify-between gap-3">
        <Icon name={icon} size={18} strokeWidth={1.5} />
        <span className="aaa-keycap">{hotkey}</span>
      </span>
      <span className="flex items-baseline justify-between gap-2 whitespace-nowrap">
        <span className="text-[11.5px]">{label}</span>
        <span className="text-[10.5px] tabular-nums" style={{ color: armed ? 'var(--signal-amber)' : 'var(--text-muted)' }}>
          {sub}
        </span>
      </span>
    </button>
  );
}
