import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { CityMap3D } from './CityMap3D';
import { CommandUpgrades } from './CommandUpgrades';
import { Roll } from './motion';
import { getMeta } from '../game/meta';
import type { GameEngine } from '../game/engine';
import type { UISnapshot } from '../game/types';
import {
  ARCHETYPES,
  CAMPAIGN_RULES,
  COMMANDER_RANKS,
  HAZARDS,
  HIVE_RANK,
  MISSIONS,
  abandonCampaign,
  buildOp,
  completeMission0,
  getCampaign,
  getCity,
  mission0CompletedEver,
  newCampaign,
  rankIndex,
  zoneBlock,
  zoneRule,
  type City,
  type CampaignState,
  type Zone,
} from '../game/campaign';
import { campaignGuns, dismissGunReveal, gunLeft, issueSpear, missionInfo } from '../game/campaign';
import { markSeen, spearScenes } from '../game/story';
import { SAK_GUN } from '../game/guns';
import { WeaponCardSvg } from '../art/tacticalSvg';
import { Icon } from '../art/uiIcons';
import { GunReveal } from './GunReveal';
import { StorySceneOverlay } from './StoryScene';
import { SupplyTruck } from './SupplyTruck';
import { DISTRICTS, DISTRICT_RULES, SHORT_TH } from '../game/districts';

/**
 * OPERATION RECLAIM — the tactical map (tacmap).
 * Full-screen city plot in military-map vernacular: friendly units are rectangles, hostile ones diamonds
 * (APP-6 frames, so shape carries the side as well as colour), the front line is drawn where our districts
 * meet theirs, and districts you can't reach yet sit in fog. Details appear only for the selected district.
 */
const D = 300; // district size in map units
const W = D * 3;
const FRIEND = '#7fb6d9';
const HOSTILE = 'var(--accent-crimson)';
const pad = (n: number) => String(n).padStart(2, '0');

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function CampaignScreen({
  snap,
  engine,
  onBack,
  onLaunched,
  onStartMission0,
  focusZone,
}: {
  snap: UISnapshot;
  /** district picked on the FOB tacpad preview */
  focusZone?: number | null;
  engine: GameEngine;
  onBack: () => void;
  onLaunched: () => void;
  onStartMission0: () => void;
}) {
  const [showUpgrades, setShowUpgrades] = useState(false);
  const [showTruck, setShowTruck] = useState(false);
  const [, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);
  useState(issueSpear); // a save already past the rank gets the SPEAR here
  const camp = getCampaign();
  const city = getCity();
  const reveal = camp ? campaignGuns().reveals[0] : undefined;
  // the SPEAR comes with its letters: they are read before the gun is shown
  const letter = reveal?.id === 'SPEAR' ? spearScenes()[0] : undefined;
  const truck = camp ? campaignGuns().truck : null;
  const [sel, setSel] = useState<number | null>(() => focusZone ?? firstActionable());
  const [showLog, setShowLog] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);
  const [flat, setFlat] = useState(false); // no WebGL: fall back to the flat tacmap

  const launch = (id: number) => {
    if (zoneBlock(id)) return;
    if (engine.startCampaignOp(buildOp(id))) onLaunched();
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (showTruck || reveal) return; // they take the keys
      if (showUpgrades) {
        if (e.key === 'Escape') setShowUpgrades(false);
        return;
      }
      if (e.key === 'Escape') {
        if (showLog) setShowLog(false);
        else onBack();
      } else if (e.key === 'Enter' && sel !== null && !zoneBlock(sel) && (e.target as HTMLElement)?.tagName !== 'BUTTON') launch(sel);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  if (showUpgrades) return <CommandUpgrades optic={snap.optic} onBack={() => setShowUpgrades(false)} />;

  if (!camp || !city) {
    return (
      <Shell>
        <div className="absolute inset-0 flex items-center justify-center p-6">
          <div className="max-w-[520px]">
            <div className="tp-display tac-wipe text-[56px] leading-none">Reclaim</div>
            <p className="tac-up text-[15px] leading-relaxed mt-4" style={{ color: 'var(--text-muted)' }}>
              เมือง 9 เขตถูกฝูงผู้ติดเชื้อยึด ยึดคืนทีละเขตจากฐานส่งกำลัง ป้องกันเขตที่ถูกตีกลับ แล้วบุกรังใหญ่กลางเมือง
            </p>
            <div className="tac-up flex gap-3 items-center" style={{ ['--i' as string]: 2 }}>
              <BigButton
                onClick={() => {
                  newCampaign();
                  setSel(firstActionable());
                  refresh();
                }}
              >
                เริ่มแคมเปญ
              </BigButton>
              <button data-feel="back" onClick={onBack} className="mt-6 px-4 py-4 text-[14px]" style={{ color: 'var(--text-muted)' }}>
                กลับเมนู
              </button>
            </div>
          </div>
        </div>
      </Shell>
    );
  }

  const r = rankIndex(camp.xp);
  const rank = COMMANDER_RANKS[r];
  const next = COMMANDER_RANKS[r + 1];
  const contested = city.zones.filter((z) => camp.zones[z.id].status === 'contested');

  return (
    <Shell>
      {flat ? <TacMap city={city} camp={camp} sel={sel} onSelect={setSel} /> : <CityMap3D city={city} camp={camp} sel={sel} optic={snap.optic} onSelect={setSel} onFail={() => setFlat(true)} />}

      {/* top-left: who you are */}
      <div className="tac-left absolute left-4 top-4 sm:left-6 sm:top-5 pointer-events-none" style={{ paddingLeft: 'env(safe-area-inset-left)' }}>
        <div className="flex items-baseline gap-3">
          <span className="tp-display text-[34px] leading-none">{rank.code}</span>
          <span className="text-[14px]" style={{ color: 'var(--text-muted)' }}>
            {rank.th}
          </span>
        </div>
        <div className="mt-2 h-[2px] w-[180px]" style={{ background: 'var(--border-strong)' }}>
          <div className="tac-grow tac-slide h-full" style={{ width: `${next ? Math.min(100, ((camp.xp - rank.xp) / (next.xp - rank.xp)) * 100) : 100}%`, background: 'var(--text-main)' }} />
        </div>
        {next && (
          <div className="mt-1.5 text-[12px]" style={{ color: 'var(--text-dim)' }}>
            อีก {next.xp - camp.xp} XP ถึง{next.th}
          </div>
        )}
      </div>

      {/* top-centre: what needs you now */}
      <div className="absolute left-1/2 -translate-x-1/2 top-16 sm:top-5 flex flex-col items-center gap-2 w-[min(520px,88vw)] sm:w-[min(520px,60vw)]">
        {!camp.mission0Done && (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              data-feel="go"
              className="tac-drop tac-alarm px-4 py-2 border text-[13px] font-medium"
              style={{ borderColor: 'var(--signal-amber)', color: 'var(--signal-amber)', background: 'rgba(5,5,5,0.88)' }}
              onClick={onStartMission0}
            >
              เล่น Mission 0 (Tutorial) ▶
            </button>
            {mission0CompletedEver() && (
              <button
                className="px-3 py-2 border text-[12px]"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)', background: 'rgba(5,5,5,0.88)' }}
                onClick={() => {
                  completeMission0(true);
                  refresh();
                }}
              >
                ข้าม (Skip)
              </button>
            )}
          </div>
        )}
        {camp.active && (
          <button
            data-guide="map-resume"
            data-feel="go"
            className="tac-drop tac-alarm px-5 py-2.5 border text-[14px] bg-[rgba(5,5,5,0.8)] hover:bg-white hover:text-black"
            style={{ borderColor: 'var(--text-main)' }}
            onClick={() => engine.resumeCampaignOp() && onLaunched()}
          >
            เล่นต่อ: {camp.active.op.name}
          </button>
        )}
        {contested.map((z, i) => (
          <button
            key={z.id}
            className="tac-drop tac-alarm px-4 py-1.5 text-[13px] border"
            style={{ ['--i' as string]: i + 1, borderColor: HOSTILE, color: HOSTILE, background: 'rgba(5,5,5,0.8)' }}
            onClick={() => setSel(z.id)}
          >
            {z.name} ถูกตีกลับ เหลือ {camp.zones[z.id].deadline} ตา
          </button>
        ))}
        {camp.won && <div className="tp-display tac-stamp text-[40px] text-center">เมืองถูกยึดคืนแล้ว</div>}
      </div>

      {/* top-right: turn + exit */}
      <div className="tac-right absolute right-4 top-4 sm:right-6 sm:top-5 flex items-center gap-5" style={{ paddingRight: 'env(safe-area-inset-right)' }}>
        <div className="text-right">
          <div className="tp-num text-[26px] leading-none"><Roll value={pad(camp.turn)} delta /></div>
          <div className="text-[12px] mt-1" style={{ color: 'var(--text-dim)' }}>
            ตา
          </div>
        </div>
        <button
          onClick={() => setShowUpgrades(true)}
          className="px-3 py-2 border text-[13px] text-(--signal-amber) bg-[rgba(5,5,5,0.7)] hover:bg-white hover:text-black"
          style={{ borderColor: 'var(--signal-amber)' }}
          title="อัปเกรดถาวร · เหรียญบัญชาการ"
        >
          ★ {String(getMeta().medals).padStart(2, '0')} · Command upgrades
        </button>
        <button data-feel="back" onClick={onBack} className="px-3 py-2 border text-[13px] bg-[rgba(5,5,5,0.7)] hover:bg-white hover:text-black" style={{ borderColor: 'var(--border-strong)' }}>
          เมนู
        </button>
      </div>

      {/* right side: the supply truck is in */}
      {truck && (
        <button
          onClick={() => setShowTruck(true)}
          className="tac-right absolute right-4 top-20 sm:right-6 sm:top-24 w-[210px] border px-3 py-2.5 text-left hover:bg-[rgba(30,24,12,0.95)]"
          style={{ borderColor: 'var(--signal-amber)', background: 'rgba(5,5,5,0.88)', marginRight: 'env(safe-area-inset-right)' }}
        >
          <span className="flex items-center gap-2 text-[14px]" style={{ color: 'var(--signal-amber)' }}>
            <Icon name="shop" size={18} /> รถเสบียงมาถึงแล้ว
          </span>
          <span className="flex gap-1.5 mt-2">
            {truck.offers.map((o) => (
              <WeaponCardSvg key={o.id} weaponId={o.id} optic={snap.optic} className="flex-1 min-w-0 h-[26px]" />
            ))}
          </span>
          <span className="block text-[12px] mt-1.5" style={{ color: 'var(--text-muted)' }}>
            เลือกซื้อได้ 1 กระบอก
          </span>
        </button>
      )}
      {showTruck && (
        <SupplyTruck
          optic={snap.optic}
          onClose={() => setShowTruck(false)}
          onBought={() => {
            setShowTruck(false);
            refresh();
          }}
        />
      )}
      {letter && (
        <StorySceneOverlay
          key={letter.id}
          scene={letter}
          onDone={() => {
            markSeen(letter.id);
            refresh();
          }}
        />
      )}
      {reveal && !letter && (
        <GunReveal
          key={reveal.id}
          reveal={reveal}
          optic={snap.optic}
          z={95}
          onDone={() => {
            dismissGunReveal();
            refresh();
          }}
        />
      )}

      {/* bottom-left: log drawer toggle */}
      <button
        className="tac-left absolute left-4 bottom-4 sm:left-6 sm:bottom-5 px-3 py-2 border text-[13px] bg-[rgba(5,5,5,0.7)] hover:bg-white hover:text-black"
        style={{ borderColor: 'var(--border-strong)' }}
        onClick={() => setShowLog((v) => !v)}
        aria-expanded={showLog}
      >
        บันทึกการรบ
      </button>
      {showLog && (
        <div className="tac-up absolute left-4 bottom-16 sm:left-6 w-[min(380px,88vw)] border p-4" style={{ borderColor: 'var(--border-strong)', background: 'rgba(5,5,5,0.94)' }}>
          <ul className="flex flex-col gap-1.5 max-h-[40vh] overflow-y-auto">
            {camp.log.slice(0, 20).map((l, i) => (
              <li key={i} className="tp-reveal text-[13px] leading-snug" style={{ ['--i' as string]: Math.min(i, 10), color: i === 0 ? 'var(--text-main)' : 'var(--text-muted)' }}>
                {l}
              </li>
            ))}
          </ul>
          <div className="mt-3 pt-3 border-t flex justify-between items-center" style={{ borderColor: 'var(--border-hair)' }}>
            <span className="text-[12px]" style={{ color: 'var(--text-dim)' }}>
              เมือง #{camp.seed.toString(36)}
            </span>
            <button
              className="text-[12px]"
              style={{ color: confirmNew ? HOSTILE : 'var(--text-muted)' }}
              onClick={() => {
                if (!confirmNew) return setConfirmNew(true);
                abandonCampaign();
                newCampaign();
                setConfirmNew(false);
                setShowLog(false);
                setSel(firstActionable());
                refresh();
              }}
            >
              {confirmNew ? 'กดอีกครั้งเพื่อทิ้งแคมเปญนี้' : 'เริ่มเมืองใหม่'}
            </button>
          </div>
        </div>
      )}

      {/* bottom-centre: the selected district, and the one decision it offers */}
      {sel !== null && !showLog && <DistrictCard zone={city.zones[sel]} gun={gunLeft(city, camp, sel)} optic={snap.optic} camp={camp} onLaunch={() => launch(sel)} onClose={() => setSel(null)} />}
    </Shell>
  );
}

function firstActionable(): number | null {
  const c = getCity();
  const camp = getCampaign();
  if (!c || !camp) return null;
  const contested = c.zones.find((z) => camp.zones[z.id].status === 'contested' && !zoneBlock(z.id));
  return (contested ?? c.zones.find((z) => !zoneBlock(z.id)))?.id ?? null;
}

// ------------------------------------------------------------------------------------------------ the map
function TacMap({ city, camp, sel, onSelect }: { city: City; camp: CampaignState; sel: number | null; onSelect: (id: number) => void }) {
  // street grid per district, from the district's own seed (same city, same streets)
  const streets = useMemo(
    () =>
      city.zones.map((z) => {
        const R = rng(z.mapSeed);
        const x0 = z.gx * D;
        const y0 = z.gy * D;
        const lines: [number, number, number, number][] = [];
        const nv = 3 + Math.floor(R() * 3);
        const nh = 3 + Math.floor(R() * 3);
        for (let i = 1; i <= nv; i++) {
          const x = x0 + (i / (nv + 1)) * D + (R() - 0.5) * 18;
          lines.push([x, y0 + 8, x + (R() - 0.5) * 14, y0 + D - 8]);
        }
        for (let i = 1; i <= nh; i++) {
          const y = y0 + (i / (nh + 1)) * D + (R() - 0.5) * 18;
          lines.push([x0 + 8, y, x0 + D - 8, y + (R() - 0.5) * 14]);
        }
        return lines;
      }),
    [city]
  );
  const st = (id: number) => camp.zones[id].status;
  const friendly = (id: number) => st(id) !== 'enemy';
  // forward line: shared edges between a district we hold and one they hold
  const front: [number, number, number, number][] = [];
  for (const z of city.zones)
    for (const o of city.zones) {
      if (o.id <= z.id || Math.abs(o.gx - z.gx) + Math.abs(o.gy - z.gy) !== 1) continue;
      if (friendly(z.id) === friendly(o.id)) continue;
      if (o.gx !== z.gx) {
        const x = Math.max(o.gx, z.gx) * D;
        front.push([x, z.gy * D + 10, x, z.gy * D + D - 10]);
      } else {
        const y = Math.max(o.gy, z.gy) * D;
        front.push([z.gx * D + 10, y, z.gx * D + D - 10, y]);
      }
    }

  return (
    <svg viewBox={`-60 -60 ${W + 120} ${W + 120}`} preserveAspectRatio="xMidYMid meet" className="absolute inset-0 w-full h-full" role="img" aria-label="แผนที่ยุทธวิธีของเมือง">
      <defs>
        <pattern id="tm-grid" width="30" height="30" patternUnits="userSpaceOnUse">
          <path d="M30 0H0V30" fill="none" stroke="var(--border-hair)" strokeWidth="0.6" />
        </pattern>
      </defs>
      <rect x={-2000} y={-2000} width={W + 4000} height={W + 4000} fill="url(#tm-grid)" />
      {city.zones.map((z) => {
        const fog = st(z.id) === 'enemy' && !!zoneBlock(z.id);
        return (
          <g key={`g${z.id}`} opacity={fog ? 0.45 : 1}>
            <rect x={z.gx * D + 4} y={z.gy * D + 4} width={D - 8} height={D - 8} fill={friendly(z.id) ? 'rgba(127,182,217,0.06)' : 'rgba(196,85,79,0.05)'} />
            {streets[z.id].map(([a, b, c, d], i) => (
              <line key={i} x1={a} y1={b} x2={c} y2={d} stroke="var(--border-strong)" strokeWidth="1.4" strokeOpacity="0.55" />
            ))}
          </g>
        );
      })}
      {/* main routes between districts (cut roads are simply absent) */}
      {city.zones.flatMap((z) =>
        z.neighbors
          .filter((n) => n > z.id)
          .map((n) => {
            const o = city.zones[n];
            return (
              <line
                key={`r${z.id}-${n}`}
                x1={z.gx * D + D / 2}
                y1={z.gy * D + D / 2}
                x2={o.gx * D + D / 2}
                y2={o.gy * D + D / 2}
                stroke="var(--text-dim)"
                strokeWidth="3"
                strokeOpacity="0.6"
              />
            );
          })
      )}
      {front.map(([a, b, c, d], i) => (
        <line key={`f${i}`} x1={a} y1={b} x2={c} y2={d} stroke={FRIEND} strokeWidth="3" strokeDasharray="14 6" />
      ))}
      {city.zones.map((z) => (
        <Marker key={z.id} z={z} camp={camp} on={sel === z.id} onClick={() => onSelect(z.id)} />
      ))}
    </svg>
  );
}

function Marker({ z, camp, on, onClick }: { z: Zone; camp: CampaignState; on: boolean; onClick: () => void }) {
  const s = camp.zones[z.id];
  const cx = z.gx * D + D / 2;
  const cy = z.gy * D + D / 2;
  const ours = s.status !== 'enemy';
  const open = !zoneBlock(z.id);
  const fog = !ours && !open;
  const hive = z.archetype === 'hive';
  const col = ours ? FRIEND : HOSTILE;
  return (
    <g
      onClick={onClick}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onClick()}
      role="button"
      tabIndex={0}
      aria-label={`${z.name}, ${ours ? (s.status === 'contested' ? 'ถูกตีกลับ' : 'ฝ่ายเรา') : 'ศัตรู'}`}
      className="tm-marker"
      opacity={fog ? 0.5 : 1}
      style={{ cursor: 'pointer' }}
    >
      <rect x={cx - 80} y={cy - 70} width={160} height={160} fill="transparent" />
      {ours ? (
        <>
          <rect x={cx - 34} y={cy - 22} width={68} height={44} fill="rgba(5,5,5,0.85)" stroke={col} strokeWidth="3" />
          {z.archetype === 'lz' ? (
            <text x={cx} y={cy + 7} textAnchor="middle" fill={col} fontSize="18" style={{ fontFamily: 'var(--font-ui)', fontWeight: 600 }}>
              HQ
            </text>
          ) : (
            <path d={`M${cx - 34} ${cy - 22}L${cx + 34} ${cy + 22}M${cx + 34} ${cy - 22}L${cx - 34} ${cy + 22}`} stroke={col} strokeWidth="2" />
          )}
          {s.status === 'contested' && <rect x={cx - 42} y={cy - 30} width={84} height={60} fill="none" stroke={HOSTILE} strokeWidth="3" className="rc-pulse" />}
        </>
      ) : (
        <>
          <path d={`M${cx} ${cy - 36}L${cx + 36} ${cy}L${cx} ${cy + 36}L${cx - 36} ${cy}Z`} fill={hive ? 'rgba(196,85,79,0.35)' : 'rgba(5,5,5,0.85)'} stroke={col} strokeWidth="3" />
          {hive ? (
            <circle cx={cx} cy={cy} r={9} fill={col} />
          ) : (
            <path d={`M${cx - 18} ${cy - 18}L${cx + 18} ${cy + 18}M${cx + 18} ${cy - 18}L${cx - 18} ${cy + 18}`} stroke={col} strokeWidth="2" />
          )}
          {/* echelon marks above the frame = district difficulty */}
          {z.tier >= 1 && z.tier <= 4 &&
            Array.from({ length: z.tier }, (_, k) => <circle key={k} cx={cx - (z.tier - 1) * 7 + k * 14} cy={cy - 48} r={4} fill={col} />)}
        </>
      )}
      <text x={cx} y={cy + 64} textAnchor="middle" fill="var(--text-main)" fontSize="17" style={{ fontFamily: 'var(--font-ui)', fontWeight: 450 }}>
        {z.name}
      </text>
      {z.hazard && !ours && (
        <text x={cx} y={cy + 84} textAnchor="middle" fill={HOSTILE} fontSize="13" style={{ fontFamily: 'var(--font-ui)' }}>
          {HAZARDS[z.hazard].th}
        </text>
      )}
      {on && (
        <path
          className="tac-lock"
          d={`M${cx - 58} ${cy - 40}v-14h14M${cx + 58} ${cy - 40}v-14h-14M${cx - 58} ${cy + 40}v14h14M${cx + 58} ${cy + 40}v14h-14`}
          fill="none"
          stroke="var(--text-main)"
          strokeWidth="2.5"
        />
      )}
    </g>
  );
}

// ------------------------------------------------------------------------------------------------ district card
function DistrictCard({ zone, gun, optic, camp, onLaunch, onClose }: { zone: Zone; gun: string | null; optic: UISnapshot['optic']; camp: CampaignState; onLaunch: () => void; onClose: () => void }) {
  const s = camp.zones[zone.id];
  const block = zoneBlock(zone.id);
  const defend = s.status === 'contested';
  const ours = s.status === 'player';
  const waves = defend ? CAMPAIGN_RULES.DEFEND_WAVES : CAMPAIGN_RULES.TIER_WAVES[zone.tier];
  const facts: string[] = [];
  if (zone.archetype === 'lz') facts.push('ฐานส่งกำลังของเรา');
  else if (ours) facts.push(`ภัยคุกคาม ${s.threat}/${CAMPAIGN_RULES.THREAT_COUNTER}`);
  else {
    facts.push(`${waves} วัน`);
    if (!defend) facts.push(zone.tier >= 4 ? 'บอส Omega Tyrant' : 'บอส Juggernaut');
    if (zone.hazard) facts.push(HAZARDS[zone.hazard].th);
  }
  const missions = !ours ? zone.missions : [];
  const rule = zoneRule(zone.id);
  return (
    <div
      data-guide="map-card"
      className="absolute left-1/2 -translate-x-1/2 bottom-4 sm:bottom-6 w-[min(560px,94vw)] border tac-up"
      style={{ borderColor: 'var(--border-strong)', background: 'rgba(5,5,5,0.92)', marginBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="px-5 pt-4 pb-4 flex gap-5 items-end">
        <div key={zone.id} className="tac-left flex-1 min-w-0">
          <div className="text-[13px]" style={{ color: 'var(--text-dim)' }}>
            {ARCHETYPES[zone.archetype].th}
          </div>
          <div className="tac-wipe text-[24px] leading-tight mt-0.5" style={{ fontWeight: 500 }}>
            {zone.name}
          </div>
          <div className="text-[14px] mt-1.5" style={{ color: 'var(--text-muted)' }}>
            {facts.join('  ·  ')}
          </div>
          {!ours && DISTRICTS[zone.archetype] && (
            <div className="text-[13px] leading-[1.55] mt-2">
              {rule && (
                <div>
                  <span style={{ color: 'var(--signal-amber)' }}>{DISTRICT_RULES[rule].th}</span>
                  <span style={{ color: 'var(--text-muted)' }}> · {DISTRICT_RULES[rule].effect}</span>
                </div>
              )}
              <div style={{ color: 'var(--text-muted)' }}>
                ชุกชุม: <span style={{ color: 'var(--text-main)' }}>{SHORT_TH[DISTRICTS[zone.archetype]!.signature]}</span> · ปืนที่เหมาะ: {DISTRICTS[zone.archetype]!.guns}
              </div>
            </div>
          )}
          {gun && (
            <div className="mt-2.5 flex items-center gap-3 text-[13px]" style={{ color: 'var(--text-muted)' }}>
              <span className="gun-shade shrink-0">
                <WeaponCardSvg weaponId={gun} optic={optic} className="w-[96px] h-[32px]" />
              </span>
              <span>
                <span style={{ color: 'var(--signal-amber)' }}>มีปืนอยู่ในเขตนี้หนึ่งกระบอก</span> · {`ภารกิจ${missionInfo(gun === SAK_GUN ? 'home' : zone.archetype === 'hive' ? 'recon' : 'cache', gun).th}`}
              </span>
            </div>
          )}
          {missions.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {missions.map((m, i) => {
                const done = s.missionsDone.includes(m);
                return (
                  <span key={m} className="tac-up px-2 py-1 border text-[12px]" style={{ ['--i' as string]: i + 2, borderColor: 'var(--border-strong)', opacity: done ? 0.4 : 1 }} title={MISSIONS[m].reward}>
                    {MISSIONS[m].th}
                    {done ? ' ✓' : ''}
                  </span>
                );
              })}
            </div>
          )}
          {block && !ours && zone.archetype !== 'lz' && (
            <div className="text-[13px] mt-3" style={{ color: 'var(--text-dim)' }}>
              {block}
              {zone.archetype === 'hive' && !block.includes('ยศ') ? ` · ต้องได้ยศ${COMMANDER_RANKS[HIVE_RANK].th}ด้วย` : ''}
            </div>
          )}
        </div>
        {!block && !ours && (
          <button
            data-guide="map-launch"
            data-feel="go"
            onClick={onLaunch}
            className="tac-alarm shrink-0 px-6 py-3.5 text-[15px] border transition-colors hover:bg-white hover:text-black focus-visible:outline focus-visible:outline-2"
            style={{ borderColor: defend ? HOSTILE : 'var(--text-main)', color: defend ? HOSTILE : undefined }}
            autoFocus
          >
            {defend ? 'ป้องกัน' : zone.archetype === 'hive' ? 'บุกรัง' : 'บุกยึด'}
          </button>
        )}
      </div>
      <button data-feel="back" className="absolute right-2 top-2 w-8 h-8 text-[18px]" style={{ color: 'var(--text-dim)' }} onClick={onClose} aria-label="ปิด">
        ×
      </button>
    </div>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-[85] select-none overflow-hidden" style={{ fontFamily: 'var(--font-ui)', background: '#050606' }}>
      {children}
    </div>
  );
}

function BigButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button data-feel="go" onClick={onClick} className="tac-alarm mt-6 px-8 py-4 text-[16px] border hover:bg-white hover:text-black focus-visible:outline focus-visible:outline-2" style={{ borderColor: 'var(--text-main)' }} autoFocus>
      {children}
    </button>
  );
}
