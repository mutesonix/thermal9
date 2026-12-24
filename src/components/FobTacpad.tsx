import { useMemo, useState, type ReactNode } from 'react';
import { useBkkClock } from './useBkkClock';
import { BaseBuilder } from './BaseBuilder';
import { CityMap3D } from './CityMap3D';
import { FobHolo } from './FobHolo';
import { FobSkyline } from './FobSkyline';
import { GlideMark, Roll } from './motion';
import { GameEngine } from '../game/engine';
import { getMeta } from '../game/meta';
import {
  ARCHETYPES,
  COMMANDER_RANKS,
  HAZARDS,
  MISSIONS,
  campaignBase,
  campaignSalvage,
  completeMission0,
  getCampaign,
  getCity,
  mission0CompletedEver,
  rankIndex,
  zoneBlock,
  zoneRule,
  type CampaignState,
  type City,
} from '../game/campaign';
import { DISTRICTS, DISTRICT_RULES, SHORT_TH } from '../game/districts';
import { ROOM_ORDER, activeJobs, baseEffects, type RoomId } from '../game/fobBase';
import { campaignFobState, type StructId } from '../game/fobState';
import { SPEAKER_META, pendingScenes, sceneDelivery, type StoryScene } from '../game/story';
import { Icon, type IconName } from '../art/uiIcons';
import { ClassIcon } from '../art/classIcon';
import { OperatorPortraitSvg, WeaponCardSvg } from '../art/tacticalSvg';
import { getRankDef } from '../game/combat';
import { CLASS_TH } from './armory/gunStats';
import { soldierName } from './hud/soldierName';
import { CLASS_STYLE, WEAPON_BY_ID, type OpticMode, type SoldierClassId } from '../config/balance';

/**
 * FOB TACPAD — the FOB hub drawn as the rugged tactical tablet Thana carries (Tawan, 2026-12-18).
 *
 *   ┌ status bar: unit / rank · in-world clock + grid · mail (badge) · settings · back ┐
 *   ├ app rail ┬ main pane (MAP live 3D city · BASE · SQUAD) ┬ TASKING · COMMS · SITREP ┤
 *   └ readouts: districts · turn · salvage · medals · rank XP bar                     ┘
 *
 * The map tab is the real campaign city (CityMap3D) as a live preview; the full tacmap opens from it
 * (optionally on the district picked here). Mail lives as an icon with an unread badge, not a banner.
 * Missions are listed in TASKING by priority: Mission 0 → op in progress → counterattacks → districts
 * that can be attacked → Hive. Rooms without their own screen (Command, Intel, Training, Comms) open overlays.
 */

export type TacOverlay = 'upgrades' | 'tutorial' | 'intel' | 'comms' | 'settings';
type Tab = 'map' | 'base' | 'squad';

const pad = (n: number | string) => String(n).padStart(2, '0');
const FRIEND = '#7fb6d9';
const HOSTILE = 'var(--accent-crimson)';
const AMBER = 'var(--signal-amber)';

type Operator = { id: number; callsign: string; unitClass: SoldierClassId; level: number; portraitSeed?: number; kills?: number; weapon?: { baseId: string; mk?: number; attachments?: string[] } | null };

function defaultZone(city: City | null, camp: CampaignState | null): number | null {
  if (!city || !camp) return null;
  if (camp.active) return camp.active.op.zoneId;
  const contested = city.zones.find((z) => camp.zones[z.id].status === 'contested' && !zoneBlock(z.id));
  return (contested ?? city.zones.find((z) => !zoneBlock(z.id)))?.id ?? city.lzId;
}

export function FobTacpad({
  mode,
  worldReady,
  optic,
  openOverlay,
  onPlayStory,
  onCampaignMap,
  onStartMission0,
  onContinueEndless,
  onNewEndless,
  onBack,
}: {
  mode: 'campaign' | 'endless';
  worldReady: boolean;
  optic: OpticMode;
  openOverlay: (o: TacOverlay) => void;
  onPlayStory: (scene: StoryScene) => void;
  onCampaignMap: (zoneId?: number) => void;
  onStartMission0: () => void;
  onContinueEndless: (slot: 'auto' | 'manual') => void;
  onNewEndless: () => void;
  onBack: () => void;
}) {
  const [tab, setTab] = useState<Tab>('map');
  const [, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);
  const camp = mode === 'campaign' ? getCampaign() : null;
  const city = mode === 'campaign' ? getCity() : null;
  const [sel, setSel] = useState<number | null>(() => defaultZone(city, camp));
  const [mapFailed, setMapFailed] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);

  const meta = getMeta();
  const auto = GameEngine.readSave('auto');
  const manual = GameEngine.readSave('manual');
  const latest = auto && manual ? (auto.savedAt >= manual.savedAt ? auto : manual) : (auto ?? manual);
  const roster = ((camp?.roster as { operators?: Operator[] } | null)?.operators ?? []) as Operator[];
  const pending = camp ? pendingScenes(camp) : [];
  const needM0 = mode === 'campaign' && (!camp || !camp.mission0Done);

  const apps: { id: string; icon: IconName; label: string; th: string; badge?: string; act: () => void; on?: boolean }[] =
    mode === 'campaign'
      ? [
          { id: 'map', icon: 'map', label: 'Map', th: 'แผนที่', on: tab === 'map', act: () => setTab('map') },
          { id: 'base', icon: 'fob', label: 'Base', th: 'ผังฐาน', on: tab === 'base', badge: camp?.base && activeJobs(camp.base) ? String(activeJobs(camp.base)) : undefined, act: () => setTab('base') },
          { id: 'squad', icon: 'squad', label: 'Squad', th: 'ทีม', on: tab === 'squad', act: () => setTab('squad') },
          { id: 'comms', icon: 'mail', label: 'Comms', th: 'ข้อความ', badge: pending.length ? String(pending.length) : undefined, act: () => openOverlay('comms') },
          { id: 'cmd', icon: 'doctrine', label: 'Command', th: 'อัปเกรด', act: () => openOverlay('upgrades') },
          { id: 'intel', icon: 'codex', label: 'Intel', th: 'ผู้ติดเชื้อ', act: () => openOverlay('intel') },
          { id: 'train', icon: 'hit', label: 'Training', th: 'วิธีเล่น', act: () => openOverlay('tutorial') },
        ]
      : [
          { id: 'map', icon: 'wave', label: 'Sector', th: 'แนวตั้งรับ', on: tab === 'map', act: () => setTab('map') },
          { id: 'cmd', icon: 'doctrine', label: 'Command', th: 'อัปเกรด', act: () => openOverlay('upgrades') },
          { id: 'intel', icon: 'codex', label: 'Intel', th: 'ผู้ติดเชื้อ', act: () => openOverlay('intel') },
          { id: 'train', icon: 'hit', label: 'Training', th: 'วิธีเล่น', act: () => openOverlay('tutorial') },
        ];

  return (
    <div className="relative flex-1 min-h-0 flex flex-col overflow-y-auto lg:overflow-hidden aaa-scroll px-3 sm:px-6 pt-3 sm:pt-4 pb-3">
      {/* the device: a hairline bezel with drafting corners */}
      <div className="tp-frame tac-boot relative shrink-0 lg:shrink lg:flex-1 lg:min-h-0 flex flex-col border" style={{ borderColor: 'var(--border-strong)', background: 'rgba(6,7,7,0.86)' }}>
        <StatusBar mode={mode} camp={camp} unread={pending.length} onMail={() => openOverlay('comms')} onSettings={() => openOverlay('settings')} onBack={onBack} />

        <div className="lg:flex-1 lg:min-h-0 flex flex-col lg:flex-row">
          {/* app rail */}
          <nav className="shrink-0 flex lg:flex-col overflow-x-auto aaa-scroll border-b lg:border-b-0 lg:border-r" style={{ borderColor: 'var(--border-hair)' }} aria-label="Tacpad apps">
            {apps.map((a, i) => (
              <button
                key={a.id}
                type="button"
                data-guide={`app-${a.id}`}
                onClick={a.act}
                className="relative isolate shrink-0 flex flex-col items-center justify-center gap-1 w-[68px] lg:w-[78px] h-[60px] lg:h-[70px] tp-reveal hover:bg-white/[0.05]"
                style={{
                  ['--i' as string]: i,
                  color: a.on ? AMBER : 'var(--text-muted)',
                }}
                aria-current={a.on ? 'page' : undefined}
              >
                {a.on && <GlideMark />}
                <Icon name={a.icon} size={20} strokeWidth={1.4} />
                <span className="text-[9px] tracking-[0.14em] uppercase">{a.label}</span>
                {a.badge && (
                  <span className="absolute top-1.5 right-2 min-w-[15px] h-[15px] px-1 text-[9px] leading-[15px] text-center font-mono" style={{ background: AMBER, color: '#090909' }}>
                    {a.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>

          {/* main pane */}
          <section className={`relative flex-1 min-w-0 min-h-[280px] lg:h-auto lg:min-h-0 flex flex-col ${mode === 'campaign' && tab === 'map' ? 'h-[min(62vh,460px)]' : ''}`}>
            {mode === 'endless' ? (
              <SectorPane
                worldReady={worldReady}
                latest={latest}
                bestWave={meta.bestWave}
                confirmNew={confirmNew}
                onContinue={() => latest && worldReady && onContinueEndless(latest.slot)}
                onNew={() => {
                  if (!worldReady) return;
                  if (!confirmNew) return setConfirmNew(true);
                  onNewEndless();
                }}
              />
            ) : tab === 'map' ? (
              <MapPane
                city={city}
                camp={camp}
                sel={sel}
                optic={optic}
                failed={mapFailed}
                worldReady={worldReady}
                needM0={needM0}
                onFail={() => setMapFailed(true)}
                onSelect={setSel}
                onOpen={(z) => onCampaignMap(z ?? undefined)}
                onStartMission0={onStartMission0}
              />
            ) : tab === 'base' ? (
              <BasePane camp={camp} onChange={refresh} />
            ) : (
              <SquadPane roster={roster} sakRecruited={!!camp?.sakRecruited} />
            )}
          </section>

          {/* right column: what to do next */}
          <aside className="shrink-0 lg:w-[340px] xl:w-[370px] border-t lg:border-t-0 lg:border-l flex flex-col lg:min-h-0" style={{ borderColor: 'var(--border-hair)' }}>
            <div className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto aaa-scroll">
              {mode === 'campaign' ? (
                <>
                  <Tasking
                    city={city}
                    camp={camp}
                    needM0={needM0}
                    worldReady={worldReady}
                    onStartMission0={onStartMission0}
                    onSkipM0={
                      mission0CompletedEver()
                        ? () => {
                            completeMission0(true);
                            refresh();
                          }
                        : undefined
                    }
                    onFocus={(z) => {
                      setTab('map');
                      setSel(z);
                    }}
                    onOpen={(z) => onCampaignMap(z)}
                  />
                  <CommsCard pending={pending} intel={camp?.intelFound ?? 0} onPlay={onPlayStory} onInbox={() => openOverlay('comms')} />
                  <Sitrep log={camp?.log ?? []} />
                </>
              ) : (
                <EndlessTasking latest={latest} bestWave={meta.bestWave} medals={meta.medals} onUpgrades={() => openOverlay('upgrades')} />
              )}
            </div>
          </aside>
        </div>

        <Readouts mode={mode} camp={camp} city={city} medals={meta.medals} bestWave={meta.bestWave} />
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ status bar
function StatusBar({
  mode,
  camp,
  unread,
  onMail,
  onSettings,
  onBack,
}: {
  mode: 'campaign' | 'endless';
  camp: CampaignState | null;
  unread: number;
  onMail: () => void;
  onSettings: () => void;
  onBack: () => void;
}) {
  const clock = useBkkClock();
  const rank = camp ? COMMANDER_RANKS[rankIndex(camp.xp)] : null;
  return (
    <header className="shrink-0 flex items-center gap-3 px-3 sm:px-4 h-[46px] border-b" style={{ borderColor: 'var(--border-hair)' }}>
      <button type="button" data-feel="back" onClick={onBack} className="flex items-center gap-1.5 tp-chip !px-2" title="กลับเมนู (ESC)">
        <Icon name="back" size={12} /> HUB
      </button>
      <img src="/brand/thermal9-mark.svg" alt="" className="h-5 w-auto opacity-80 hidden sm:block" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />
      <div className="min-w-0 leading-tight">
        <div className="text-[12px] tracking-[0.14em] uppercase truncate" style={{ color: 'var(--text-main)' }}>
          {mode === 'campaign' ? 'FOB Anchor' : 'FOB Holdout'} <span style={{ color: 'var(--text-dim)' }}>// TACPAD</span>
        </div>
        <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
          {mode === 'campaign' ? (rank ? `ผู้บัญชาการ ${rank.code} · ${rank.th}` : 'ยังไม่เริ่มแคมเปญ') : 'ตั้งรับไม่สิ้นสุด'}
        </div>
      </div>
      <div className="flex-1" />
      <div className="hidden lg:flex items-center gap-4 whitespace-nowrap font-mono text-[10px] tracking-[0.12em]" style={{ color: 'var(--text-muted)' }}>
        <span>BANGKOK · 13°44′N 100°31′E</span>
        <span style={{ color: 'var(--text-main)' }}>{clock}</span>
        <span className="flex items-center gap-1" style={{ color: 'var(--accent-phosphor)' }}>
          <Icon name="signal" size={12} /> LINK
        </span>
      </div>
      <div className="flex items-center gap-1">
        {mode === 'campaign' && (
          <IconBtn icon="mail" title={unread ? `ข้อความใหม่ ${unread}` : 'กล่องข้อความ'} onClick={onMail} badge={unread || undefined} pulse={unread > 0} />
        )}
        <IconBtn icon="mod" title="ตั้งค่า" onClick={onSettings} />
      </div>
    </header>
  );
}

function IconBtn({ icon, title, onClick, badge, pulse }: { icon: IconName; title: string; onClick: () => void; badge?: number; pulse?: boolean }) {
  return (
    <button type="button" onClick={onClick} title={title} aria-label={title} className="relative w-9 h-9 flex items-center justify-center hover:bg-white/[0.06]" style={{ color: badge ? AMBER : 'var(--text-muted)' }}>
      <Icon name={icon} size={18} strokeWidth={1.4} />
      {badge !== undefined && (
        <span className={`absolute top-0 right-0 min-w-[16px] h-[16px] px-1 text-[10px] leading-[16px] text-center font-mono ${pulse ? 'tacpad-pulse' : ''}`} style={{ background: AMBER, color: '#090909' }}>
          {badge}
        </span>
      )}
    </button>
  );
}

// ------------------------------------------------------------------------------------------------ map pane
function MapPane({
  city,
  camp,
  sel,
  optic,
  failed,
  worldReady,
  needM0,
  onFail,
  onSelect,
  onOpen,
  onStartMission0,
}: {
  city: City | null;
  camp: CampaignState | null;
  sel: number | null;
  optic: OpticMode;
  failed: boolean;
  worldReady: boolean;
  needM0: boolean;
  onFail: () => void;
  onSelect: (id: number) => void;
  onOpen: (zoneId: number | null) => void;
  onStartMission0: () => void;
}) {
  if (!city || !camp) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-[440px]">
          <PaneHead icon="map" title="Tacmap · ยังไม่มีข้อมูล" note="ยังไม่มีแคมเปญใน slot นี้" />
          <p className="text-[13px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            เมือง 9 เขตถูกฝูงผู้ติดเชื้อยึด เปิดแผนที่เพื่อเริ่มยึดคืนทีละเขตจากฐานส่งกำลัง
          </p>
          <button type="button" disabled={!worldReady} className="aaa-btn-amber mt-4 px-5 py-2.5 text-[12px] tracking-[0.12em] disabled:opacity-40" onClick={() => onOpen(null)}>
            เปิด TACMAP · เริ่มแคมเปญ ▶
          </button>
        </div>
      </div>
    );
  }
  const z = sel !== null ? city.zones[sel] : null;
  const zs = z ? camp.zones[z.id] : null;
  const block = z ? zoneBlock(z.id) : null;
  const side = !zs ? '' : zs.status === 'player' ? 'ยึดแล้ว' : zs.status === 'contested' ? 'ถูกตีกลับ' : block ? 'ยังเข้าไม่ถึง' : 'ข้าศึก';
  const sideCol = !zs ? 'var(--text-muted)' : zs.status === 'player' ? FRIEND : zs.status === 'contested' ? '#d9906c' : HOSTILE;
  const held = camp.zones.filter((s) => s.status !== 'enemy').length;
  return (
    <div className="relative flex-1 min-h-0 overflow-hidden">
      {failed ? (
        <div className="absolute inset-0 flex items-center justify-center text-[12px]" style={{ color: 'var(--text-dim)' }}>
          อุปกรณ์นี้แสดงแผนที่ 3D ไม่ได้ · เปิด TACMAP เพื่อดูแผนที่แบบเรียบ
        </div>
      ) : (
        <CityMap3D city={city} camp={camp} sel={sel} optic={optic} onSelect={onSelect} onFail={onFail} />
      )}

      {/* corner labels */}
      <div className="absolute left-3 top-3 pointer-events-none">
        <div className="tp-label flex items-center gap-1.5" style={{ color: 'var(--text-main)' }}>
          <span className="inline-block w-1.5 h-1.5 rounded-full tacpad-pulse" style={{ background: 'var(--accent-crimson)' }} /> Tacmap · live
        </div>
        <div className="font-mono text-[10px] mt-1" style={{ color: 'var(--text-muted)' }}>
          OPERATION RECLAIM · TURN {pad(camp.turn)} · HELD {held}/{camp.zones.length}
        </div>
      </div>
      <div className="absolute right-3 top-3 pointer-events-none hidden sm:flex flex-col gap-1 items-end font-mono text-[9.5px] tracking-[0.1em]" style={{ color: 'var(--text-muted)' }}>
        {/* the map is monochrome: who holds a district reads as brightness */}
        <Legend col="#f2f2ef" label="FRIENDLY" />
        <Legend col="#b0b0ae" label="CONTESTED" />
        <Legend col="#6e6e6c" label="HOSTILE" />
        <Legend col="#2a2a2a" label="NO INTEL" />
      </div>

      {/* bottom: the district picked on the preview + open the full map */}
      <div className="absolute left-0 right-0 bottom-0 p-3 sm:p-4" style={{ background: 'linear-gradient(0deg, rgba(5,6,6,0.94) 30%, rgba(5,6,6,0) 100%)' }}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          {z && zs ? (
            <div className="min-w-0 max-w-[520px]">
              <div className="flex items-center gap-2 font-mono text-[10px] tracking-[0.14em]">
                <span style={{ color: sideCol }}>■ {side}</span>
                <span style={{ color: 'var(--text-dim)' }}>
                  {z.archetype === 'lz' ? 'LZ' : z.archetype === 'hive' ? 'HIVE' : `TIER ${z.tier}`} · {ARCHETYPES[z.archetype].name.toUpperCase()}
                </span>
              </div>
              <div className="tp-display text-[30px] sm:text-[36px] leading-none mt-1 truncate">{z.name}</div>
              <div className="text-[12px] mt-1.5 flex flex-wrap gap-x-3 gap-y-1" style={{ color: 'var(--text-muted)' }}>
                <span>{ARCHETYPES[z.archetype].th}</span>
                {z.hazard && zs.status !== 'player' && <span style={{ color: '#d9906c' }}>⚠ {HAZARDS[z.hazard].th}</span>}
                {zs.status === 'contested' && <span style={{ color: '#d9906c' }}>เหลือ {zs.deadline} ตา</span>}
                {z.missions.length > 0 && zs.status !== 'player' && <span>ภารกิจ: {z.missions.map((m) => MISSIONS[m].th).join(' · ')}</span>}
              </div>
              {zs.status !== 'player' && DISTRICTS[z.archetype] && (
                <div className="text-[12px] mt-1">
                  {zoneRule(z.id) && <span style={{ color: AMBER }}>{DISTRICT_RULES[zoneRule(z.id)!].th} · </span>}
                  ชุกชุม{SHORT_TH[DISTRICTS[z.archetype]!.signature]}
                </div>
              )}
              {block && zs.status !== 'player' && z.archetype !== 'lz' && (
                <div className="text-[11px] mt-1" style={{ color: 'var(--text-dim)' }}>
                  🔒 {block}
                </div>
              )}
            </div>
          ) : (
            <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
              แตะเขตบนแผนที่เพื่อดูข้อมูล
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {needM0 && (
              <button type="button" disabled={!worldReady} className="aaa-btn-amber px-4 py-2.5 text-[12px] tracking-[0.12em] disabled:opacity-40" onClick={onStartMission0}>
                เริ่ม MISSION 0 ▶
              </button>
            )}
            <button
              type="button"
              data-guide="open-map"
              disabled={!worldReady}
              className={`${needM0 ? 'tp-chip !py-2.5 !px-4' : 'aaa-btn-amber px-5 py-2.5 text-[12px] tracking-[0.12em]'} disabled:opacity-40`}
              onClick={() => onOpen(sel)}
            >
              {camp.active ? `เล่นต่อ · ${camp.active.op.name} ▶` : z && !block && zs?.status !== 'player' ? `เปิด TACMAP · ${z.name} ▶` : 'เปิด TACMAP ▶'}
            </button>
          </div>
        </div>
        {!worldReady && (
          <div className="tp-label mt-2" style={{ color: AMBER }}>
            กำลังเตรียมสนามรบ…
          </div>
        )}
      </div>
    </div>
  );
}

function Legend({ col, label }: { col: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      {label}
      <i className="inline-block w-2.5 h-2.5" style={{ background: col }} />
    </span>
  );
}

// ------------------------------------------------------------------------------------------------ base
const ROOM_IDS = ROOM_ORDER.map((r): StructId => `room:${r}`);

/** The base above ground (hologram of the battlefield's own models, or Tawan's skyline art) over the dig below it */
function BasePane({ camp, onChange }: { camp: CampaignState | null; onChange: () => void }) {
  const [view, setView] = useState<'holo' | 'art'>('holo');
  const [room, setRoom] = useState<RoomId | null>(null);
  return (
    <div className="flex-1 min-h-0 overflow-y-auto aaa-scroll p-3 sm:p-4">
      <div className="flex items-start justify-between gap-3">
        <PaneHead icon="fob" title="FOB Anchor · ผังฐาน" note="ห้องที่สร้างใต้ดินจะขึ้นเป็นสิ่งก่อสร้างในสนามรบด้วย" />
        <div className="flex gap-1 shrink-0">
          <button type="button" className="tp-chip" data-on={view === 'holo'} onClick={() => setView('holo')}>
            โฮโลแกรม
          </button>
          <button type="button" className="tp-chip" data-on={view === 'art'} onClick={() => setView('art')}>
            ภาพฐาน
          </button>
        </div>
      </div>
      {view === 'holo' ? (
        <FobHolo state={campaignFobState()} focus={room && `room:${room}`} ids={ROOM_IDS} onPick={(id) => setRoom(id.slice(5) as RoomId)} className="h-[260px] sm:h-[340px] xl:h-[400px]" />
      ) : (
        <FobSkyline base={campaignBase()} rank={camp ? rankIndex(camp.xp) : 0} rankCount={COMMANDER_RANKS.length} />
      )}
      {camp ? <div data-guide="dig"><BaseBuilder onChange={onChange} room={room} onRoom={setRoom} /></div> : <Empty>เริ่มแคมเปญก่อนจึงจะขุดและสร้างห้องได้</Empty>}
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ endless sector
function SectorPane({
  worldReady,
  latest,
  bestWave,
  confirmNew,
  onContinue,
  onNew,
}: {
  worldReady: boolean;
  latest: { wave: number; slot: 'auto' | 'manual' } | null;
  bestWave: number;
  confirmNew: boolean;
  onContinue: () => void;
  onNew: () => void;
}) {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto aaa-scroll p-3 sm:p-4 flex flex-col">
      <PaneHead icon="wave" title="Sector Holdout · แนวตั้งรับ" note="ตั้งรับไม่สิ้นสุด · ฝูงจะหนาขึ้นทุกวัน" />
      <FobSkyline base={null} rank={0} rankCount={COMMANDER_RANKS.length} />
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="tp-label">Best day</div>
          <div className="tp-num text-[64px]" style={{ color: AMBER }}>
            {pad(bestWave)}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {latest && (
            <button type="button" disabled={!worldReady} className="aaa-btn-amber px-5 py-2.5 text-[12px] tracking-[0.12em] disabled:opacity-40" onClick={onContinue}>
              CONTINUE · DAY {pad(latest.wave)} ▶
            </button>
          )}
          <button
            type="button"
            disabled={!worldReady}
            className={`${latest ? 'tp-chip !py-2.5 !px-4' : 'aaa-btn-amber px-5 py-2.5 text-[12px] tracking-[0.12em]'} disabled:opacity-40`}
            style={confirmNew ? { color: 'var(--accent-crimson)', borderColor: 'var(--accent-crimson)' } : undefined}
            onClick={onNew}
          >
            {confirmNew ? 'ยืนยัน · เริ่มใหม่ทับเซฟ Endless' : latest ? 'NEW OPERATION' : 'เริ่มตั้งรับ ▶'}
          </button>
        </div>
      </div>
      {!worldReady && (
        <div className="tp-label mt-2" style={{ color: AMBER }}>
          กำลังเตรียมสนามรบ…
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ squad
function SquadPane({ roster, sakRecruited }: { roster: Operator[]; sakRecruited: boolean }) {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto aaa-scroll p-3 sm:p-4">
      <PaneHead icon="squad" title={`ทีม ${roster.length} นาย`} note="จัดปืนและแต่งปืนได้ที่ FOB ในสนาม ช่วงพักก่อนแต่ละวัน" />
      {roster.length === 0 ? (
        <Empty>{sakRecruited ? 'ทีมจะขึ้นที่นี่หลังออกรบครั้งแรก' : 'ยังไม่มีทีม · ทีมเริ่มต้นจะพร้อมเมื่อออกรบครั้งแรก'}</Empty>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
          {roster.map((o, i) => {
            const gun = o.weapon ? WEAPON_BY_ID[o.weapon.baseId] : null;
            return (
              <div key={o.id ?? i} className="p-3 border tp-reveal flex gap-3" style={{ ['--i' as string]: i, borderColor: 'var(--border-hair)', background: 'rgba(8,8,8,0.95)' }}>
                <OperatorPortraitSvg seed={o.portraitSeed ?? o.id} level={o.level} unitClass={o.unitClass} optic="whot" className="w-[66px] h-[92px] shrink-0" />
                <div className="min-w-0 flex-1 flex flex-col">
                  <div className="flex items-baseline gap-2">
                    <span className="text-[15px] truncate" style={{ fontWeight: 500 }}>
                      {soldierName(o.callsign).name}
                    </span>
                    <span className="ml-auto shrink-0 text-[12.5px]" style={{ color: 'var(--signal-amber)' }}>
                      {getRankDef(o.level).code}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[12px] mt-0.5" style={{ color: CLASS_STYLE[o.unitClass].accent }}>
                    <ClassIcon cls={o.unitClass} size={15} /> {CLASS_TH[o.unitClass]}
                    <span className="ml-auto inline-flex items-center gap-1" style={{ color: 'var(--text-muted)' }} title="กำจัดได้">
                      <Icon name="kills" size={13} /> {o.kills ?? 0}
                    </span>
                  </div>
                  {gun && o.weapon ? (
                    <div className="mt-auto pt-1.5 flex items-center gap-2 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                      <WeaponCardSvg weaponId={gun.id} optic="whot" attachments={o.weapon.attachments} className="w-[104px] h-[34px] shrink-0" />
                      <span className="leading-tight">{gun.name}</span>
                    </div>
                  ) : (
                    <div className="mt-auto pt-1.5 text-[12px]" style={{ color: 'var(--signal-danger)' }}>
                      ยังไม่มีปืน
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ tasking
type Task = { key: string; tag: string; title: string; th: string; tone: 'amber' | 'red' | 'blue' | 'dim'; zone?: number; act?: () => void; actLabel?: string; extra?: ReactNode };

function Tasking({
  city,
  camp,
  needM0,
  worldReady,
  onStartMission0,
  onSkipM0,
  onFocus,
  onOpen,
}: {
  city: City | null;
  camp: CampaignState | null;
  needM0: boolean;
  worldReady: boolean;
  onStartMission0: () => void;
  onSkipM0?: () => void;
  onFocus: (zoneId: number) => void;
  onOpen: (zoneId?: number) => void;
}) {
  const tasks = useMemo(() => {
    const t: Task[] = [];
    if (needM0) {
      t.push({
        key: 'm0',
        tag: 'PRIORITY · MISSION 0',
        title: 'คืนแรกที่โรงพยาบาล',
        th: 'พาดาวออกจากโรงพยาบาลไปสมทบจ่าศักดิ์ที่สี่แยก',
        tone: 'amber',
        act: onStartMission0,
        actLabel: 'เริ่ม ▶',
        extra: onSkipM0 && (
          <button type="button" className="tp-chip" onClick={onSkipM0}>
            ข้าม
          </button>
        ),
      });
    }
    if (!city || !camp) return t;
    if (camp.active) {
      const op = camp.active.op;
      t.push({ key: 'active', tag: op.kind === 'defend' ? 'IN PROGRESS · DEFEND' : 'IN PROGRESS · CAPTURE', title: op.name, th: 'ภารกิจค้างอยู่ · กลับไปเล่นต่อ', tone: 'amber', zone: op.zoneId, act: () => onOpen(op.zoneId), actLabel: 'เล่นต่อ ▶' });
    }
    for (const z of city.zones) {
      const s = camp.zones[z.id];
      if (s.status === 'contested') {
        t.push({ key: `c${z.id}`, tag: `COUNTERATTACK · ${s.deadline} TURN${s.deadline === 1 ? '' : 'S'}`, title: z.name, th: `ป้องกันเขต · ถ้าไม่ตอบโต้ภายใน ${s.deadline} ตา เขตจะเสีย`, tone: 'red', zone: z.id });
      }
    }
    for (const z of city.zones) {
      const s = camp.zones[z.id];
      if (s.status !== 'enemy' || z.archetype === 'hive' || zoneBlock(z.id)) continue;
      const ms = z.missions.filter((m) => !s.missionsDone.includes(m));
      t.push({
        key: `e${z.id}`,
        tag: `CAPTURE · TIER ${z.tier}${z.hazard ? ` · ${z.hazard.toUpperCase()}` : ''}`,
        title: z.name,
        th: ms.length ? `ภารกิจย่อย: ${ms.map((m) => MISSIONS[m].th).join(' · ')}` : ARCHETYPES[z.archetype].th,
        tone: 'blue',
        zone: z.id,
      });
    }
    const hive = city.zones[city.hiveId];
    if (camp.zones[hive.id].status !== 'player') {
      const b = zoneBlock(hive.id);
      t.push({ key: 'hive', tag: b ? 'HIVE · LOCKED' : 'HIVE · ASSAULT READY', title: hive.name, th: b ?? 'บุกรังใหญ่กลางเมือง · ภารกิจสุดท้าย', tone: b ? 'dim' : 'red', zone: hive.id });
    }
    return t;
  }, [city, camp, needM0, onStartMission0, onSkipM0, onOpen]);

  const tone = { amber: AMBER, red: HOSTILE, blue: FRIEND, dim: 'var(--text-dim)' } as const;
  return (
    <section data-guide="tasking" className="p-3 sm:p-4 border-b" style={{ borderColor: 'var(--border-hair)' }}>
      <ColHead icon="task" title="Tasking · ภารกิจ" right={`${tasks.length}`} />
      <div className="flex flex-col gap-1.5">
        {tasks.map((t, i) => (
          <div
            key={t.key}
            role={t.zone !== undefined ? 'button' : undefined}
            tabIndex={t.zone !== undefined ? 0 : undefined}
            onClick={() => t.zone !== undefined && onFocus(t.zone)}
            onKeyDown={(e) => e.key === 'Enter' && t.zone !== undefined && onFocus(t.zone)}
            className={`relative border pl-3 pr-2.5 py-2 tp-reveal ${t.zone !== undefined ? 'cursor-pointer hover:bg-white/[0.04]' : ''}`}
            style={{ ['--i' as string]: i, borderColor: t.tone === 'amber' ? 'var(--signal-amber-border)' : 'var(--border-hair)', background: t.tone === 'amber' ? 'var(--signal-amber-bg)' : 'rgba(10,10,10,0.6)' }}
          >
            <i className="absolute left-0 top-0 bottom-0 w-[2px]" style={{ background: tone[t.tone] }} />
            <div className="font-mono text-[9.5px] tracking-[0.14em]" style={{ color: tone[t.tone] }}>
              {t.tag}
            </div>
            <div className="flex items-center justify-between gap-2 mt-0.5">
              <div className="min-w-0">
                <div className="text-[14px] truncate" style={{ fontWeight: 500, color: t.tone === 'dim' ? 'var(--text-muted)' : 'var(--text-main)' }}>
                  {t.title}
                </div>
                <div className="text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                  {t.th}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                {t.extra}
                {t.act ? (
                  <button type="button" data-guide={`task-${t.key}`} disabled={!worldReady} className="aaa-btn-amber px-2.5 py-1 text-[10.5px] tracking-[0.1em] disabled:opacity-40" onClick={t.act}>
                    {t.actLabel}
                  </button>
                ) : (
                  t.zone !== undefined &&
                  t.tone !== 'dim' && (
                    <button type="button" disabled={!worldReady} className="tp-chip disabled:opacity-40" onClick={() => onOpen(t.zone)} title="เปิดบน TACMAP">
                      MAP ▶
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        ))}
        {tasks.length === 0 && <Empty>ไม่มีภารกิจค้าง</Empty>}
      </div>
    </section>
  );
}

function EndlessTasking({ latest, bestWave, medals, onUpgrades }: { latest: { wave: number } | null; bestWave: number; medals: number; onUpgrades: () => void }) {
  return (
    <section className="p-3 sm:p-4">
      <ColHead icon="task" title="Tasking · ภารกิจ" />
      <div className="border pl-3 pr-2.5 py-2 relative" style={{ borderColor: 'var(--signal-amber-border)', background: 'var(--signal-amber-bg)' }}>
        <i className="absolute left-0 top-0 bottom-0 w-[2px]" style={{ background: AMBER }} />
        <div className="font-mono text-[9.5px] tracking-[0.14em]" style={{ color: AMBER }}>
          HOLD THE LINE
        </div>
        <div className="text-[14px] mt-0.5" style={{ fontWeight: 500 }}>
          {latest ? `เล่นต่อวันที่ ${pad(latest.wave)}` : 'เริ่มรอบตั้งรับใหม่'}
        </div>
        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
          ทำลายสถิติวันที่ {pad(bestWave)}
        </div>
      </div>
      <button type="button" onClick={onUpgrades} className="mt-2 w-full border px-3 py-2 text-left hover:bg-white/[0.04]" style={{ borderColor: 'var(--border-hair)' }}>
        <div className="font-mono text-[9.5px] tracking-[0.14em]" style={{ color: 'var(--text-muted)' }}>
          COMMAND · ★ {pad(medals)}
        </div>
        <div className="text-[13px]">ใช้เหรียญอัปเกรดถาวร</div>
      </button>
    </section>
  );
}

// ------------------------------------------------------------------------------------------------ comms + sitrep
function CommsCard({ pending, intel, onPlay, onInbox }: { pending: StoryScene[]; intel: number; onPlay: (s: StoryScene) => void; onInbox: () => void }) {
  return (
    <section className="p-3 sm:p-4 border-b" style={{ borderColor: 'var(--border-hair)' }}>
      <ColHead icon="mail" title="Comms · ข้อความ" right={pending.length ? `NEW ${pending.length}` : `INTEL ${Math.min(5, intel)}/5`} accent={pending.length > 0} />
      {pending.length === 0 ? (
        <button type="button" onClick={onInbox} className="w-full text-left text-[12px] py-1 hover:underline" style={{ color: 'var(--text-muted)' }}>
          ไม่มีข้อความใหม่ · เปิดกล่องข้อความ / ย้อนดูฉาก ▸
        </button>
      ) : (
        <div className="flex flex-col gap-1">
          {pending.slice(0, 3).map((s) => {
            const sp = SPEAKER_META[s.lines[0]?.speaker ?? 'narrator'];
            const mail = sceneDelivery(s) === 'mail';
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => (mail ? onInbox() : onPlay(s))}
                className="flex items-center gap-2.5 text-left px-2 py-1.5 border hover:bg-white/[0.04]"
                style={{ borderColor: 'var(--border-hair)' }}
              >
                <Icon name={mail ? 'mail' : 'signal'} size={15} color={AMBER} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[12.5px] truncate">{s.subject ?? s.id}</span>
                  <span className="block font-mono text-[9.5px] tracking-[0.1em] truncate" style={{ color: 'var(--text-dim)' }}>
                    {sp?.code ?? ''} {sp?.name ?? ''} · {mail ? 'MAIL' : 'RADIO / SCENE'}
                  </span>
                </span>
                <span className="font-mono text-[10px]" style={{ color: AMBER }}>
                  {mail ? 'OPEN' : 'PLAY'} ▶
                </span>
              </button>
            );
          })}
          {pending.length > 3 && (
            <button type="button" className="tp-chip self-start mt-1" onClick={onInbox}>
              INBOX ({pending.length})
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function Sitrep({ log }: { log: string[] }) {
  return (
    <section className="p-3 sm:p-4">
      <ColHead icon="signal" title="Sitrep · รายงาน" />
      {log.length === 0 ? (
        <Empty>ยังไม่มีรายงาน</Empty>
      ) : (
        <ul className="flex flex-col gap-1 font-mono text-[10.5px] leading-snug" style={{ color: 'var(--text-muted)' }}>
          {log.slice(0, 6).map((l, i) => (
            <li key={i} style={{ color: i === 0 ? 'var(--text-main)' : undefined, opacity: 1 - i * 0.12 }}>
              {l}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ------------------------------------------------------------------------------------------------ readouts
function Readouts({ mode, camp, city, medals, bestWave }: { mode: 'campaign' | 'endless'; camp: CampaignState | null; city: City | null; medals: number; bestWave: number }) {
  const r = camp ? rankIndex(camp.xp) : 0;
  const rank = COMMANDER_RANKS[r];
  const next = COMMANDER_RANKS[r + 1];
  const pct = camp && next ? Math.max(0, Math.min(1, (camp.xp - rank.xp) / (next.xp - rank.xp))) : 1;
  const base = mode === 'campaign' ? campaignBase() : null;
  const fx = baseEffects(base);
  const cells: { label: string; v: string; accent?: string }[] =
    mode === 'campaign'
      ? [
          { label: 'Districts', v: camp && city ? `${camp.zones.filter((s) => s.status !== 'enemy').length}/${city.zones.length}` : '—' },
          { label: 'Turn', v: camp ? pad(camp.turn) : '—' },
          { label: 'Salvage', v: String(campaignSalvage() ?? 0) },
          { label: 'Power', v: base ? `${fx.powerUsed}/${fx.powerMax}` : '—' },
          { label: 'Medals', v: pad(medals), accent: AMBER },
        ]
      : [
          { label: 'Best day', v: pad(bestWave) },
          { label: 'Medals', v: pad(medals), accent: AMBER },
        ];
  return (
    <footer className="shrink-0 border-t flex flex-wrap items-stretch" style={{ borderColor: 'var(--border-hair)' }}>
      {cells.map((c) => (
        <div key={c.label} className="px-3 sm:px-4 py-2 border-r min-w-[84px]" style={{ borderColor: 'var(--border-hair)' }}>
          <div className="tp-num text-[20px] leading-none" style={c.accent ? { color: c.accent } : undefined}>
            <Roll value={c.v} delta />
          </div>
          <div className="tp-label mt-1">{c.label}</div>
        </div>
      ))}
      {mode === 'campaign' && camp && (
        <div className="flex-1 min-w-[220px] px-3 sm:px-4 py-2 flex flex-col justify-center">
          <div className="flex items-center justify-between gap-2 font-mono text-[10px] tracking-[0.1em]">
            <span style={{ color: 'var(--text-main)' }}>
              {rank.code} · {rank.th}
            </span>
            <span style={{ color: 'var(--text-muted)' }}>{next ? `${camp.xp}/${next.xp} XP → ${next.code}` : 'MAX RANK'}</span>
          </div>
          <div className="tp-bar mt-1.5">
            <i style={{ width: `${pct * 100}%`, background: AMBER }} />
          </div>
          {next && (
            <div className="text-[10px] mt-1 truncate" style={{ color: 'var(--text-dim)' }}>
              ยศถัดไป: {next.unlockText}
            </div>
          )}
        </div>
      )}
    </footer>
  );
}

// ------------------------------------------------------------------------------------------------ bits
function PaneHead({ icon, title, note }: { icon: IconName; title: string; note?: string }) {
  return (
    <div className="mb-3">
      <div className="tp-head flex items-center gap-2">
        <Icon name={icon} size={14} color={AMBER} /> {title}
      </div>
      {note && (
        <div className="text-[11.5px] mt-1" style={{ color: 'var(--text-muted)' }}>
          {note}
        </div>
      )}
    </div>
  );
}

function ColHead({ icon, title, right, accent }: { icon: IconName; title: string; right?: string; accent?: boolean }) {
  return (
    <div className="flex items-center justify-between mb-2">
      <span className="tp-label flex items-center gap-1.5" style={{ color: 'var(--text-main)' }}>
        <Icon name={icon} size={12} color={AMBER} /> {title}
      </span>
      {right && (
        <span className="font-mono text-[10px] tracking-[0.12em]" style={{ color: accent ? AMBER : 'var(--text-dim)' }}>
          {right}
        </span>
      )}
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="text-[12px] py-3" style={{ color: 'var(--text-dim)' }}>
      {children}
    </div>
  );
}
