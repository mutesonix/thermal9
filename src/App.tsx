import { useEffect, useRef, useState } from 'react';
import {
  ATTACHMENT_BY_ID,
  CAPS,
  CLASSES,
  CLASS_STYLE,
  ECONOMY,
  MK_TIERS,
  SOLDIER_PERKS,
  SUPPORTS,
  type TargetPriority,
} from './config/balance';
import { computeEffectiveWeaponStats, getRankDef, getXpProgress } from './game/combat';
import { GameEngine, GRENADES } from './game/engine';
import { MINES } from './config/fob';
import { SoundEngine } from './game/audio';
import type { UISnapshot } from './game/types';
import { DroneRenderer } from './render/DroneRenderer';
import { ClassTag } from './art/classIcon';
import { IS_TOUCH } from './game/device';
import { LoadingScreen, type LoadState } from './components/LoadingScreen';
import { LootFeed } from './components/LootFeed';
import { SideOpHud, SideOpResultModal, SideOpsModal } from './components/SideOps';
import { TutorialModal } from './components/Tutorial';
import { ZombieIndex } from './components/ZombieIndex';
import { soundsDownloaded } from './game/audio';
import { EnemyIntelSvg, OperatorPortraitSvg, WeaponCardSvg } from './art/tacticalSvg';
import { ArmoryModal } from './components/ArmoryModal';
import { FlirHud } from './components/FlirHud';
import { MainMenu } from './components/MainMenu';
import { CampaignScreen } from './components/CampaignScreen';
import { IntroSequence, introSeen } from './components/IntroSequence';
import { CampaignCoach } from './components/CampaignCoach';
import { SelectionTracker } from './components/SelectionTracker';
import { TargetDesignator } from './components/TargetDesignator';
import { AirdropModal, BriefingModal, DebugOverlay, GameOverModal, PromotionModal } from './components/Modals';
import { ModelLab } from './lab/ModelLab';
import { CityLab } from './lab/CityLab';
import { opticUnlocked } from './game/meta';
import { currentUser } from './account';
import { DevPanel } from './components/DevPanel';

export default function App() {
  const isModelLab =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('lab') === '1';
  if (isModelLab) {
    return <ModelLab />;
  }
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('citylab') === '1') {
    return <CityLab />;
  }
  return <GameApp />;
}

function GameApp() {
  const engineRef = useRef<GameEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new GameEngine();
  }
  const engine = engineRef.current;

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<DroneRenderer | null>(null);

  const [snap, setSnap] = useState<UISnapshot>(() => engine.getSnapshot());
  const [showArmory, setShowArmory] = useState(false);
  const [showBriefing, setShowBriefing] = useState(false);
  const [showSideOps, setShowSideOps] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [showIntel, setShowIntel] = useState(false);
  const [showDev, setShowDev] = useState(false);
  // admin accounts (and the local dev server) get the DEV test console
  const devAllowed = import.meta.env.DEV || currentUser()?.role === 'admin';
  // Title menu on launch; pause menu (ESC / MENU button) in game
  const [menuMode, setMenuMode] = useState<'title' | 'pause' | 'campaign' | null>('title');
  const menuModeRef = useRef(menuMode);
  menuModeRef.current = menuMode;
  const overlaysRef = useRef({ armory: false, briefing: false, debug: false, sideOps: false });
  const [openUpgrades, setOpenUpgrades] = useState(false);
  const [showDebug, setShowDebug] = useState(false);
  const [radioVisible, setRadioVisible] = useState(false);
  // Phone / iPad-portrait layout: map full screen, roster + unit panels become slide-in drawers
  const compactQuery = '(max-width: 1023px), (max-height: 560px)';
  // Only touch devices (iPhone/iPad/Android) ever switch layout; a PC keeps the desktop UI at any window size
  const [compact, setCompact] = useState(() => IS_TOUCH && window.matchMedia(compactQuery).matches);
  const [drawer, setDrawer] = useState<'squad' | 'unit' | null>(null);
  const [dismissRotate, setDismissRotate] = useState(false);
  const [booted, setBooted] = useState(false);
  // first launch plays the whole intro; later launches open on the title card
  const [intro, setIntro] = useState<'full' | 'title' | null>(() => (introSeen() ? 'title' : 'full'));
  const [load, setLoad] = useState<LoadState>({ world: { done: 0, total: 0, label: '' }, sound: { done: 0, total: 0 }, fonts: false });
  useEffect(() => {
    const mq = window.matchMedia(compactQuery);
    const on = () => setCompact(IS_TOUCH && mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  useEffect(() => {
    if (!compact) setDrawer(null);
    // grid change resizes the viewport: let the renderer re-measure
    requestAnimationFrame(() => rendererRef.current?.handleResize());
  }, [compact]);

  // Sync optic body class
  useEffect(() => {
    document.body.classList.remove('optic-whot', 'optic-bhot', 'optic-nvg');
    document.body.classList.add(`optic-${snap.optic}`);
  }, [snap.optic]);

  // Radio toast visibility timer
  useEffect(() => {
    if (snap.radioSeq === 0) return;
    setRadioVisible(true);
    const t = window.setTimeout(() => setRadioVisible(false), 2800);
    return () => window.clearTimeout(t);
  }, [snap.radioSeq]);

  // Subscribe UI to engine snapshots & mount WebGL canvas once
  useEffect(() => {
    const unsub = engine.subscribe((nextSnap) => setSnap(nextSnap));
    let unsubLoad: (() => void) | undefined;
    let alive = true;
    if (canvasMountRef.current && !rendererRef.current) {
      const r = new DroneRenderer(canvasMountRef.current, engine);
      rendererRef.current = r;
      unsubLoad = r.onLoadProgress((world) => setLoad((l) => ({ ...l, world })));
      // Hold the menu until the whole world, every sound file and the fonts are in
      void Promise.all([
        r.worldReady,
        soundsDownloaded((done, total) => setLoad((l) => ({ ...l, sound: { done, total } }))),
        (document.fonts?.ready ?? Promise.resolve()).then(() => setLoad((l) => ({ ...l, fonts: true }))),
      ]).then(() => {
        if (alive) window.setTimeout(() => setBooted(true), 350);
      });
    }
    return () => {
      alive = false;
      unsubLoad?.();
      unsub();
      if (rendererRef.current) {
        rendererRef.current.dispose();
        rendererRef.current = null;
      }
    };
  }, [engine]);

  // Music bed: menu theme on the title screen, battlefield ambience in game.
  // Browsers only allow audio after a user gesture, so the first click/key unlocks it.
  useEffect(() => {
    const apply = () => SoundEngine.playLoop(menuMode === 'title' || menuMode === 'campaign' ? 'menuMusic' : 'ambient', menuMode === 'title' || menuMode === 'campaign' ? 0.3 : 0.16);
    apply();
    const unlock = () => {
      SoundEngine.init();
      apply();
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [menuMode]);

  // Sync modal pause flag to engine
  useEffect(() => {
    engine.setPausedByModal(showArmory || showBriefing || showSideOps || showTutorial || showIntel || menuMode !== null);
  }, [engine, showArmory, showBriefing, showSideOps, showTutorial, showIntel, menuMode]);

  // Global tactical hotkeys
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Menu open: only ESC (resume from pause) is live
      if (menuModeRef.current) {
        if (e.key === 'Escape' && menuModeRef.current === 'pause') setMenuMode(null);
        return;
      }
      if (e.key === '1') engine.setOptic('whot');
      else if (e.key === '2') engine.setOptic('bhot');
      else if (e.key === '3') engine.setOptic('nvg');
      else if (e.key === '4') engine.setOptic('cctv');
      else if (e.key === 'z' || e.key === 'Z') engine.toggleFov();
      else if (e.key === 'q' || e.key === 'Q') engine.armSupport('mortar');
      else if (e.key === 'e' || e.key === 'E') engine.armSupport('a10');
      else if (e.key === 'r' || e.key === 'R') engine.triggerFireDiscipline();
      else if (e.key === 'f' || e.key === 'F') engine.triggerUavMark();
      else if (e.key === 'g' || e.key === 'G') engine.armGrenade('frag');
      else if (e.key === 'h' || e.key === 'H') engine.armGrenade('flash');
      else if (e.key === 'j' || e.key === 'J') engine.armGrenade('stun');
      else if (e.key === 'k' || e.key === 'K') engine.armGrenade('flare');
      else if (e.key === 'l' || e.key === 'L') engine.armGrenade('molotov');
      else if (e.key === 'n' || e.key === 'N') engine.armSupport('napalm');
      else if (e.key === ' ') {
        e.preventDefault();
        engine.toggleGameSpeed();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        setShowArmory((prev) => !prev);
      } else if (e.key === 'F9' && devAllowed) {
        e.preventDefault();
        setShowDev((prev) => !prev);
      } else if (e.key === 'F3') {
        e.preventDefault();
        setShowDebug((prev) => !prev);
      } else if (e.key === 'Escape') {
        // First ESC closes whatever is open; with nothing open it brings up the pause menu
        const o = overlaysRef.current;
        const anyOpen = o.armory || o.briefing || o.debug || o.sideOps || !!engine.pendingPromotionModal;
        setShowArmory(false);
        setShowBriefing(false);
        setShowDebug(false);
        setShowSideOps(false);
        if (engine.pendingPromotionModal) engine.dismissPromotionModal();
        if (!anyOpen) setMenuMode('pause');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [engine]);

  overlaysRef.current = { armory: showArmory, briefing: showBriefing, debug: showDebug, sideOps: showSideOps || showTutorial || showIntel };
  const selectedOp = snap.operators.find((o) => o.id === snap.selectedOperatorId) ?? snap.operators[0];
  const hpPct = Math.max(0, Math.min(100, (snap.baseHp / Math.max(1, snap.baseMaxHp)) * 100));
  const recruitCost = ECONOMY.recruitCost(snap.operators.length);
  const repairCost = ECONOMY.repairCost(snap.wave);
  const canRepair =
    snap.phase === 'PREP' &&
    snap.repairsThisWave < ECONOMY.MAX_REPAIRS_PER_WAVE &&
    snap.baseHp < snap.baseMaxHp &&
    snap.scrap >= repairCost;

  // campaign: the district's last wave is its nest boss, telegraphed like the regular boss waves
  const nestNext = snap.campaign && snap.campaign.kind === 'capture' && snap.wave === snap.campaign.finalWave ? snap.campaign.boss : null;
  const isMajorBossNext = snap.wave % 10 === 0 || nestNext === 'major';
  const isMiniBossNext = !isMajorBossNext && (snap.wave % 10 === 5 || nestNext === 'mini');

  return (
    <div className={`c2-shell ${compact ? 'c2-compact' : ''} ${IS_TOUCH ? 'c2-touch' : ''}`}>
      {/* 1. TOP C2 TELEMETRY BAR */}
      <header
        style={{ gridArea: 'topbar' }}
        className="c2-surface border-b px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 z-20"
      >
        <div className="flex items-center gap-3 text-xs font-mono-tech">
          <div className="px-2 py-0.5 c2-card font-bold tracking-wider whitespace-nowrap hide-compact">
            MQ-9 ISR-04
          </div>
          <div className="hidden xl:flex items-center gap-3 text-[11px] whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
            <span>
              MGRS: <strong style={{ color: 'var(--text-main)' }}>{snap.mgrs}</strong>
            </span>
            <span>ALT: 1,420M</span>
            <span>CORRIDOR-B 130M</span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-4 text-xs">
          <div className="px-2 py-0.5 c2-card whitespace-nowrap">
            <span className="text-[9px] uppercase font-mono-tech block" style={{ color: 'var(--text-muted)' }}>
              {snap.campaign ? `${snap.campaign.name.toUpperCase()} · ${snap.campaign.kind === 'defend' ? 'DEFEND' : 'RECLAIM'}` : 'WAVE · ระลอก'}
            </span>
            <span className="font-bold font-mono-tech">
              {snap.campaign ? `${snap.campaign.waveIndex}/${snap.campaign.waveCount}` : String(snap.wave).padStart(2, '0')}{' '}
              <span style={{ color: snap.phase === 'COMBAT' ? 'var(--accent-crimson)' : 'var(--text-muted)' }}>
                ({snap.phase === 'COMBAT' ? 'ACTIVE' : 'PREP'})
              </span>
            </span>
          </div>

          <div className="min-w-[125px] sm:min-w-[160px]">
            <div className="flex justify-between text-[10px] font-mono-tech mb-0.5">
              <span style={{ color: 'var(--text-muted)' }}>FOB PERIMETER</span>
              <span>
                {Math.max(0, Math.ceil(snap.baseHp))}/{snap.baseMaxHp}
              </span>
            </div>
            <div className="w-full h-2 bg-black border" style={{ borderColor: 'var(--border-hair)' }}>
              <div
                className="h-full transition-all duration-150"
                style={{
                  width: `${hpPct}%`,
                  backgroundColor:
                    hpPct <= 30 ? 'var(--accent-crimson)' : hpPct <= 60 ? 'var(--accent-amber)' : 'var(--text-main)',
                }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 font-mono-tech">
            <div className="px-2 py-0.5 c2-card">
              <span className="text-[9px] block" style={{ color: 'var(--text-muted)' }}>
                SALVAGE
              </span>
              <span className="font-bold" style={{ color: 'var(--accent-amber)' }}>
                {snap.scrap}
              </span>
            </div>
            <div className="px-2 py-0.5 c2-card">
              <span className="text-[9px] block" style={{ color: 'var(--text-muted)' }}>
                PARTS
              </span>
              <span className="font-bold">{snap.parts}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 text-[11px] font-mono-tech">
          {(['whot', 'bhot', 'nvg', 'cctv'] as const).map((m, idx) => (
            <button
              key={m}
              onClick={() => engine.setOptic(m)}
              className={`px-2 py-1 font-bold whitespace-nowrap ${snap.optic === m ? 'c2-btn-amber' : 'c2-btn'} ${opticUnlocked(m) ? '' : 'opacity-35'}`}
              title={opticUnlocked(m) ? `Sensor Mode (${idx + 1})` : 'Locked: Command Upgrades › Sensors'}
            >
              {m.toUpperCase()}
              {!opticUnlocked(m) && ' ⊘'}
            </button>
          ))}
          <button
            onClick={() => engine.toggleFov()}
            className={`px-2 py-1 font-bold whitespace-nowrap ${snap.fovMode === 'NFOV' ? 'c2-btn-amber' : 'c2-btn'}`}
            title="Optical Zoom (Z)"
          >
            {snap.fovMode}
          </button>
          <button
            onClick={() => engine.toggleQuality()}
            className="px-2 py-1 c2-btn whitespace-nowrap hide-compact"
            title="Toggle Render Quality"
          >
            {snap.quality}
          </button>
          <button
            onClick={() => engine.toggleGameSpeed()}
            className={`px-2 py-1 font-bold whitespace-nowrap ${snap.gameSpeed === 2 ? 'c2-btn-amber' : 'c2-btn'}`}
            title="Simulation Speed (Space)"
          >
            {snap.gameSpeed}x
          </button>
          <button
            onClick={() => engine.toggleMute()}
            className="px-2 py-1 c2-btn whitespace-nowrap hide-compact"
            style={{ color: snap.muted ? 'var(--accent-crimson)' : undefined }}
          >
            {snap.muted ? 'SFX:OFF' : 'SFX:ON'}
          </button>
          <button
            onClick={() => setShowDebug((v) => !v)}
            className={`px-2 py-1 whitespace-nowrap hide-compact ${showDebug ? 'c2-btn-amber font-bold' : 'c2-btn'}`}
            title="Balance & TTK Telemetry (F3)"
          >
            F3
          </button>
          {devAllowed && (
            <button onClick={() => setShowDev((v) => !v)} className={`px-2 py-1 ${showDev ? 'c2-btn-amber' : 'c2-btn'}`} title="Admin test tools (F9)">
              DEV
            </button>
          )}
          <button onClick={() => setShowIntel(true)} className="px-2 py-1 c2-btn hide-compact" title="Infected index">
            IX
          </button>
          <button onClick={() => setShowTutorial(true)} className="px-2 py-1 c2-btn hide-compact" title="How to play">
            ?
          </button>
          <button onClick={() => setMenuMode('pause')} className="px-2 py-1 c2-btn whitespace-nowrap" title="Menu / Save (Esc)">
            MENU
          </button>
        </div>
      </header>

      {/* 2. LEFT PANEL: SQUAD ROSTER */}
      <aside
        style={{ gridArea: 'leftbar' }}
        data-drawer="left"
        data-open={drawer === 'squad'}
        className="c2-surface border-r flex flex-col overflow-hidden z-20"
      >
        <div
          className="px-2.5 py-1.5 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border-hair)', backgroundColor: 'var(--bg-void)' }}
        >
          <span className="text-[11px] font-mono-tech font-bold tracking-wider" style={{ color: 'var(--text-muted)' }}>
            SQUAD ROSTER · กำลังพล
          </span>
          <span className="text-[10px] font-mono-tech" style={{ color: 'var(--text-main)' }}>
            {snap.operators.length}/{snap.squadCap}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1.5">
          {snap.operators.map((op) => {
            const isSelected = op.id === snap.selectedOperatorId;
            const rank = getRankDef(op.level);
            const cls = CLASSES[op.unitClass];
            const st = op.weapon
              ? computeEffectiveWeaponStats(op.weapon, op, snap.doctrines, snap.fireDisciplineTimer > 0)
              : null;
            const ammoPct = st
              ? op.reloading > 0
                ? (1 - op.reloading / Math.max(0.1, op.reloadDuration)) * 100
                : (op.ammo / st.mag) * 100
              : 0;

            return (
              <div
                key={op.id}
                data-op-card={op.id}
                onClick={() => engine.selectOperator(op.id)}
                className="p-2 border cursor-pointer transition flex gap-2 text-xs"
                style={{
                  backgroundColor: isSelected ? 'var(--bg-elevated)' : 'var(--bg-card)',
                  borderColor: isSelected ? CLASS_STYLE[op.unitClass].accent : 'var(--border-hair)',
                  boxShadow: `inset 2px 0 0 ${CLASS_STYLE[op.unitClass].accent}`,
                }}
              >
                <OperatorPortraitSvg
                  seed={op.portraitSeed}
                  level={op.level}
                  unitClass={op.unitClass}
                  optic={snap.optic}
                  className="w-[60px] h-10"
                />
                <div className="flex-1 min-w-0 flex flex-col justify-between gap-0.5">
                  <div className="flex justify-between items-center font-mono-tech gap-1">
                    <span className="font-bold truncate">
                      <span style={{ color: 'var(--accent-amber)' }}>{rank.code}</span> {op.callsign.split(' ')[0]}
                    </span>
                    <span className="text-[10px] shrink-0">
                      <ClassTag cls={op.unitClass} label={`${cls.shortTag} L${op.level}`} />
                    </span>
                  </div>

                  {st ? (
                    <>
                      <div className="text-[11px] truncate font-semibold" style={{ color: 'var(--text-muted)' }}>
                        {st.name}
                      </div>
                      <div className="w-full h-1 bg-black border" style={{ borderColor: 'var(--border-hair)' }}>
                        <div
                          className="h-full"
                          style={{
                            width: `${Math.max(0, Math.min(100, ammoPct))}%`,
                            backgroundColor: op.reloading > 0 ? 'var(--accent-amber)' : 'var(--text-main)',
                          }}
                        />
                      </div>
                      <div className="flex justify-between text-[10px] font-mono-tech" style={{ color: 'var(--text-dim)' }}>
                        <span>{op.reloading > 0 ? 'RELOAD' : `${op.ammo}/${st.mag}`}</span>
                        <span style={{ color: op.acidDebuffTimer > 0 ? 'var(--accent-crimson)' : 'var(--text-main)' }}>
                          {op.wounded ? 'WIA · SITS OUT ' : op.acidDebuffTimer > 0 ? 'ACID ' : ''}HIT:{op.currentHitPct}%
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="text-[10px] font-mono-tech" style={{ color: 'var(--accent-crimson)' }}>
                      UNARMED
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="p-2 border-t" style={{ borderColor: 'var(--border-hair)', backgroundColor: 'var(--bg-void)' }}>
          <button
            onClick={() => engine.recruitOperator()}
            disabled={snap.operators.length >= snap.squadCap || snap.scrap < recruitCost}
            className="c2-btn w-full py-1.5 px-2 text-[11px] font-mono-tech font-bold"
          >
            {snap.operators.length >= snap.squadCap ? `BARRACKS FULL (${snap.squadCap}) · UPGRADE FOB` : `+ RECRUIT PVT (${recruitCost})`}
          </button>
        </div>
      </aside>

      {/* 3. CENTER 3D DRONE VIEWPORT */}
      <main style={{ gridArea: 'maparea' }} className="relative w-full h-full overflow-hidden bg-black">
        {/* Isolated WebGL canvas mount */}
        <div ref={canvasMountRef} className="w-full h-full cursor-crosshair" />

        {/* Subtle scanline / vignette glass */}
        <div className="sensor-overlay absolute inset-0" />

        {/* Compact (phone / iPad portrait): edge tabs open the roster & unit drawers */}
        {compact && (
          <>
            <button className="c2-edge-tab" data-side="left" onClick={() => setDrawer((d) => (d === 'squad' ? null : 'squad'))}>
              SQUAD {snap.operators.length}
            </button>
            <button className="c2-edge-tab" data-side="right" onClick={() => setDrawer((d) => (d === 'unit' ? null : 'unit'))}>
              UNIT
            </button>
          </>
        )}

        {/* Gunship / ISR FLIR symbology (crosshair, brackets, heading tape, coordinates, REC) */}
        <FlirHud snap={snap} rendererRef={rendererRef} />

        {/* Compact Gimbal Orbit / Tilt / Reset Bar (Top-Right of Viewport) */}
        <div className="absolute top-2 right-2.5 z-20 flex items-center gap-1 font-mono-tech text-[10px]">
          {snap.nucActive && (
            <div
              className="pointer-events-none px-2 py-0.5 c2-card font-bold"
              style={{ borderColor: 'var(--accent-amber)', color: 'var(--accent-amber)' }}
            >
              NUC
            </div>
          )}
          <button
            onClick={() => rendererRef.current?.nudgeOrbit(-10)}
            className="c2-btn px-1.5 py-0.5"
            title="Rotate Camera Left ([)"
          >
            ◀ ROT
          </button>
          <button
            onClick={() => rendererRef.current?.nudgeOrbit(10)}
            className="c2-btn px-1.5 py-0.5"
            title="Rotate Camera Right (])"
          >
            ROT ▶
          </button>
          <button
            onClick={() => rendererRef.current?.resetCamera()}
            className="c2-btn px-1.5 py-0.5"
            title="Reset Drone Camera (C)"
          >
            RST
          </button>
        </div>

        {/* Active Boss HP Banner with Enemy Intel SVG */}
        {snap.activeBoss && (
          <div
            className="absolute top-2.5 left-1/2 -translate-x-1/2 z-20 w-[94%] max-w-lg c2-card px-3 py-1.5 flex items-center gap-2.5"
            style={{ borderColor: 'var(--accent-crimson)' }}
          >
            <EnemyIntelSvg type={snap.activeBoss.type} optic={snap.optic} className="w-10 h-10" />
            <div className="flex-1 min-w-0">
              <div className="flex justify-between items-center text-[11px] font-mono-tech mb-1 gap-2">
                <span className="font-bold tracking-wider truncate" style={{ color: 'var(--accent-crimson)' }}>
                  HVT · {snap.activeBoss.name} (ARMOR {snap.activeBoss.armor})
                </span>
                <span className="font-bold shrink-0">
                  {Math.max(0, Math.ceil(snap.activeBoss.hp)).toLocaleString()} / {snap.activeBoss.maxHp.toLocaleString()}
                </span>
              </div>
              <div className="w-full h-1.5 bg-black border" style={{ borderColor: 'var(--border-hair)' }}>
                <div
                  className="h-full transition-all duration-100"
                  style={{
                    width: `${Math.max(0, (snap.activeBoss.hp / snap.activeBoss.maxHp) * 100)}%`,
                    backgroundColor: 'var(--accent-crimson)',
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* TOC Radio Toast */}
        <div
          className={`absolute bottom-[120px] left-1/2 -translate-x-1/2 z-20 pointer-events-none transition-opacity duration-200 max-w-[92%] ${
            radioVisible ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div
            className="px-3 py-1 text-xs font-mono-tech whitespace-nowrap overflow-hidden text-ellipsis"
            style={{ background: 'rgba(5,5,5,0.72)', borderLeft: '2px solid var(--accent-amber)', color: 'var(--text-main)' }}
          >
            TOC // {snap.radioMessage}
          </div>
        </div>
        <LootFeed feed={snap.lootFeed} />
        <SideOpHud snap={snap} engine={engine} />
      </main>

      {/* 4. RIGHT PANEL: UNIT INSPECTOR & XCOM PROMOTION */}
      <aside
        style={{ gridArea: 'rightbar' }}
        data-drawer="right"
        data-open={drawer === 'unit'}
        className="c2-surface border-l flex flex-col overflow-hidden z-20"
      >
        <div
          className="px-2.5 py-1.5 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border-hair)', backgroundColor: 'var(--bg-void)' }}
        >
          <span className="text-[11px] font-mono-tech font-bold tracking-wider" style={{ color: 'var(--text-muted)' }}>
            UNIT & PROMOTION · หน่วยรบ
          </span>
          <span className="text-[10px] font-mono-tech" style={{ color: 'var(--text-dim)' }}>
            SPEC-V2
          </span>
        </div>

        {selectedOp && (() => {
          const rank = getRankDef(selectedOp.level);
          const cls = CLASSES[selectedOp.unitClass];
          const xpProg = getXpProgress(selectedOp.level, selectedOp.xp);
          const isMaxRank = selectedOp.level >= 7;
          const st = selectedOp.weapon
            ? computeEffectiveWeaponStats(selectedOp.weapon, selectedOp, snap.doctrines, snap.fireDisciplineTimer > 0)
            : null;
          const canPayPromo = !isMaxRank && xpProg.canFieldPromote && snap.scrap >= xpProg.promoCost;

          return (
            <div className="flex-1 overflow-y-auto p-2.5 text-xs flex flex-col gap-2">
              {/* Dossier Card */}
              <div className="p-2 c2-card flex gap-2.5">
                <OperatorPortraitSvg
                  seed={selectedOp.portraitSeed}
                  level={selectedOp.level}
                  unitClass={selectedOp.unitClass}
                  optic={snap.optic}
                  className="w-[104px] h-16"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-center font-mono-tech">
                    <span className="text-[10px] font-bold" style={{ color: 'var(--accent-amber)' }}>
                      {rank.code} · LV.{selectedOp.level}/7
                    </span>
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      KILLS {selectedOp.kills}
                    </span>
                  </div>
                  <div className="font-bold text-xs mt-0.5 truncate">{selectedOp.callsign}</div>
                  <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {cls.thaiName}
                  </div>
                  <div className="mt-1.5 w-full h-1.5 bg-black border" style={{ borderColor: 'var(--border-hair)' }}>
                    <div
                      className="h-full"
                      style={{ width: `${xpProg.pct}%`, backgroundColor: 'var(--accent-amber)' }}
                    />
                  </div>
                  <div className="flex justify-between text-[9px] font-mono-tech mt-0.5" style={{ color: 'var(--text-dim)' }}>
                    <span>XP {selectedOp.xp}</span>
                    <span>{isMaxRank ? 'MAX' : `${Math.round(xpProg.pct)}%`}</span>
                  </div>
                </div>
              </div>

              {/* Field Promotion Button (Gated at >=50% XP per §B2) */}
              <button
                onClick={() => engine.fieldPromoteOperator(selectedOp.id)}
                disabled={!canPayPromo}
                className="c2-btn-amber w-full py-1.5 px-2 text-left"
              >
                <div className="flex justify-between items-center text-[11px] font-mono-tech font-bold">
                  <span>{isMaxRank ? 'MAX RANK (CPT)' : '▲ FIELD PROMOTION'}</span>
                  <span>{isMaxRank ? '' : `${xpProg.promoCost} SALVAGE`}</span>
                </div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {isMaxRank
                    ? 'ยศสูงสุดแล้ว'
                    : xpProg.canFieldPromote
                    ? selectedOp.level === 1
                      ? 'พร้อมเลื่อนเป็น PFC เพื่อเลือกสายอาชีพ'
                      : 'พร้อมเลื่อนยศทันที'
                    : 'ต้องสะสม XP ≥ 50% ของยศถัดไปจึงเร่งเลื่อนยศได้'}
                </div>
              </button>

              {/* Equipped Weapon Card (Unified Single HIT% Readout) */}
              {selectedOp.weapon && st ? (
                <div className="p-2 c2-card space-y-1.5">
                  <div className="flex justify-between items-center text-[10px] font-mono-tech" style={{ color: 'var(--text-muted)' }}>
                    <span>
                      {st.category} · {st.caliber}
                    </span>
                    <span style={{ color: 'var(--accent-amber)' }}>Mk.{MK_TIERS[st.mk].roman}</span>
                  </div>
                  <WeaponCardSvg
                    weaponId={selectedOp.weapon.baseId}
                    optic={snap.optic}
                    attachments={selectedOp.weapon.attachments}
                    className="w-full h-12"
                  />
                  <div className="font-bold text-xs">{st.name}</div>
                  <div
                    className="px-1.5 py-0.5 border text-[10px] font-mono-tech font-bold"
                    style={{
                      color:
                        st.proficiency === 'PENALTY'
                          ? 'var(--accent-crimson)'
                          : st.proficiency === 'OPTIMAL'
                          ? 'var(--accent-amber)'
                          : 'var(--text-muted)',
                      borderColor:
                        st.proficiency === 'PENALTY'
                          ? 'var(--accent-crimson)'
                          : st.proficiency === 'OPTIMAL'
                          ? 'var(--accent-amber)'
                          : 'var(--border-hair)',
                    }}
                  >
                    {st.proficiencyLabel}
                  </div>

                  {/* Single Unified HIT% readout (§A11) */}
                  <div className="grid grid-cols-2 gap-1 text-[10px] font-mono-tech pt-1 border-t" style={{ borderColor: 'var(--border-hair)' }}>
                    <div>
                      HIT%:{' '}
                      <strong
                        style={{
                          color: selectedOp.currentHitPct < 45 ? 'var(--accent-crimson)' : 'var(--accent-amber)',
                        }}
                      >
                        {selectedOp.currentHitPct}%
                      </strong>
                    </div>
                    <div>
                      RANGE: <strong>{st.range}m</strong>
                    </div>
                    <div>
                      DMG: <strong>{st.dmgPerPellet}{st.pellets > 1 ? `×${st.pellets}` : ''}</strong>
                    </div>
                    <div>
                      PEN: <strong>{st.pen}</strong>
                    </div>
                    <div>
                      RPM: <strong>{st.rpm}</strong>
                    </div>
                    <div>
                      CRIT: <strong>{st.critPct}%</strong>
                    </div>
                  </div>

                  {selectedOp.weapon.attachments.length > 0 && (
                    <div className="pt-1 border-t text-[10px] font-mono-tech space-y-0.5" style={{ borderColor: 'var(--border-hair)', color: 'var(--text-muted)' }}>
                      {selectedOp.weapon.attachments.map((aid) => (
                        <div key={aid} className="truncate">
                          + {ATTACHMENT_BY_ID[aid]?.name ?? aid}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-2 c2-card text-[11px]" style={{ color: 'var(--accent-crimson)' }}>
                  ไม่ได้ติดตั้งอาวุธ — กด [TAB] Armory เพื่อจ่ายอาวุธ
                </div>
              )}

              {/* Soldier Perks */}
              <div className="space-y-1">
                <div className="text-[10px] font-mono-tech" style={{ color: 'var(--text-muted)' }}>
                  SOLDIER PERKS ({selectedOp.perks.length}/{CAPS.MAX_PERKS})
                </div>
                {selectedOp.perks.length > 0 ? (
                  selectedOp.perks.map((pid) => {
                    const p = SOLDIER_PERKS.find((x) => x.id === pid);
                    return p ? (
                      <div key={pid} className="text-[10px] font-mono-tech px-1.5 py-1 c2-card" style={{ color: 'var(--accent-amber)' }}>
                        {p.name} · <span style={{ color: 'var(--text-muted)' }}>{p.thaiName}</span>
                      </div>
                    ) : null;
                  })
                ) : (
                  <div className="text-[10px] font-mono-tech" style={{ color: 'var(--text-dim)' }}>
                    ปลดล็อกที่ยศ CPL / SSG / CPT
                  </div>
                )}
              </div>

              {/* Target Priority */}
              <div className="p-2 c2-card space-y-1 mt-auto">
                <div className="text-[10px] font-mono-tech" style={{ color: 'var(--text-muted)' }}>
                  TARGET PRIORITY
                </div>
                <div className="grid grid-cols-3 gap-1 text-[10px] font-mono-tech">
                  {(
                    [
                      { id: 'CLOSEST', label: 'NEAR' },
                      { id: 'STRONGEST', label: 'HEAVY' },
                      { id: 'FASTEST', label: 'FAST' },
                    ] as { id: TargetPriority; label: string }[]
                  ).map((m) => (
                    <button
                      key={m.id}
                      onClick={() => engine.setOperatorPriority(selectedOp.id, m.id)}
                      className={`py-1 ${selectedOp.targetMode === m.id ? 'c2-btn-amber font-bold' : 'c2-btn'}`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}
      </aside>

      {/* 5. BOTTOM TACTICAL COMMAND DECK */}
      <footer
        style={{ gridArea: 'bottombar' }}
        className="c2-surface border-t px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 z-20"
      >
        <div className="flex items-center gap-1.5 font-mono-tech text-[11px]">
          <button
            onClick={() => engine.armSupport('mortar')}
            disabled={snap.cooldowns.mortar > 0 || (snap.armedSupport !== 'mortar' && snap.scrap < SUPPORTS.MORTAR.cost)}
            className={`px-2.5 py-1 text-left ${snap.armedSupport === 'mortar' ? 'c2-btn-amber' : 'c2-btn'}`}
          >
            <span className="font-bold block">[Q] 60mm MORTAR</span>
            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              {snap.cooldowns.mortar > 0
                ? `CD: ${snap.cooldowns.mortar.toFixed(1)}s`
                : `${SUPPORTS.MORTAR.cost} SALV · TOF ${SUPPORTS.MORTAR.flightTime}s`}
            </span>
          </button>

          <button
            onClick={() => engine.armSupport('a10')}
            disabled={
              snap.cooldowns.a10 > 0 ||
              (snap.armedSupport !== 'a10' &&
                ((snap.wave < SUPPORTS.A10.unlockWave && !engine.devNoCooldown) || snap.a10SortiesLeft <= 0 || snap.scrap < SUPPORTS.A10.cost))
            }
            className={`px-2.5 py-1 text-left ${snap.armedSupport === 'a10' ? 'c2-btn-amber' : 'c2-btn'}`}
          >
            <span className="font-bold block">[E] A-10 STRAFE</span>
            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              {(snap.wave < SUPPORTS.A10.unlockWave && !engine.devNoCooldown)
                ? `LOCKED · WAVE ${SUPPORTS.A10.unlockWave}`
                : snap.a10SortiesLeft <= 0
                ? 'WINCHESTER · NEXT WAVE'
                : snap.cooldowns.a10 > 0
                ? `CD: ${snap.cooldowns.a10.toFixed(1)}s`
                : `${SUPPORTS.A10.cost} SALV · ${snap.a10SortiesLeft} LEFT`}
            </span>
          </button>

          <button
            onClick={() => engine.triggerFireDiscipline()}
            disabled={snap.cooldowns.flare > 0}
            className={`px-2.5 py-1 text-left ${snap.fireDisciplineTimer > 0 ? 'c2-btn-amber' : 'c2-btn'}`}
          >
            <span className="font-bold block">[R] FIRE DISCIPLINE</span>
            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              {snap.fireDisciplineTimer > 0
                ? `RAPID: ${snap.fireDisciplineTimer.toFixed(1)}s`
                : snap.cooldowns.flare > 0
                ? `CD: ${snap.cooldowns.flare.toFixed(1)}s`
                : 'READY · RAPID'}
            </span>
          </button>

          <button
            onClick={() => engine.triggerUavMark()}
            disabled={snap.cooldowns.uav > 0 || snap.phase !== 'COMBAT' || snap.scrap < SUPPORTS.UAV.cost}
            className={`px-2.5 py-1 text-left ${snap.uavTimer > 0 ? 'c2-btn-amber' : 'c2-btn'}`}
          >
            <span className="font-bold block">[F] UAV MARK</span>
            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              {snap.uavTimer > 0
                ? `LASING: ${snap.uavTimer.toFixed(1)}s`
                : snap.cooldowns.uav > 0
                ? `CD: ${snap.cooldowns.uav.toFixed(1)}s`
                : `${SUPPORTS.UAV.cost} SALV · +DMG`}
            </span>
          </button>

          <button
            onClick={() => engine.armSupport('napalm')}
            disabled={
              snap.cooldowns.napalm > 0 ||
              (snap.armedSupport !== 'napalm' && ((snap.wave < SUPPORTS.NAPALM.unlockWave && !engine.devNoCooldown) || snap.scrap < SUPPORTS.NAPALM.cost || !!engine.sideOp))
            }
            className={`px-2.5 py-1 text-left ${snap.armedSupport === 'napalm' ? 'c2-btn-amber' : 'c2-btn'}`}
          >
            <span className="font-bold block">[N] NAPALM</span>
            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              {(snap.wave < SUPPORTS.NAPALM.unlockWave && !engine.devNoCooldown)
                ? `LOCKED · WAVE ${SUPPORTS.NAPALM.unlockWave}`
                : snap.cooldowns.napalm > 0
                ? `CD: ${snap.cooldowns.napalm.toFixed(1)}s`
                : `${SUPPORTS.NAPALM.cost} SALV · FIRE STRIP`}
            </span>
          </button>

          <div className="w-px self-stretch mx-1" style={{ background: 'var(--border-hair)' }} />
          {(
            [
              ['frag', 'G', 'FRAG'],
              ['flash', 'H', 'FLASH'],
              ['stun', 'J', 'STUN'],
              ['flare', 'K', 'FLARE'],
              ['molotov', 'L', 'MOLOTOV'],
            ] as const
          ).map(([t, key, label]) => (
            <button
              key={t}
              onClick={() => engine.armGrenade(t)}
              disabled={snap.grenades[t] <= 0}
              className={`px-2 py-1 text-left ${snap.armedSupport === t ? 'c2-btn-amber' : 'c2-btn'}`}
              title={GRENADES[t].name}
            >
              <span className="font-bold block">
                [{key}] {label}
              </span>
              <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                ×{snap.grenades[t]}
              </span>
            </button>
          ))}
          {snap.mineCap > 0 &&
            ([1, 2, 3] as const).map((tier) => (
              <button
                key={`mine${tier}`}
                onClick={() => engine.armMine(tier)}
                disabled={snap.mines.length >= snap.mineCap || snap.scrap < MINES[tier].cost}
                className={`px-2 py-1 text-left ${snap.armedSupport === `mine${tier}` ? 'c2-btn-amber' : 'c2-btn'}`}
                title={MINES[tier].name}
                style={{ borderColor: '#c58cf0' }}
              >
                <span className="font-bold block">MINE T{tier}</span>
                <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {MINES[tier].cost} · {snap.mines.length}/{snap.mineCap}
                </span>
              </button>
            ))}
          <div className="w-px self-stretch mx-1" style={{ background: 'var(--border-hair)' }} />
          <div className="px-2 py-1 text-left font-mono-tech" title="แม็กสำรองในคลัง (ซื้อเพิ่มใน ARMORY → FOB)">
            <span className="font-bold block text-[11px]" style={{ color: snap.ammoStock < 6 ? 'var(--accent-crimson)' : undefined }}>
              AMMO {Math.floor(snap.ammoStock)}/{snap.ammoCap}
            </span>
            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              {snap.ammoStock < 1 ? 'DRY · RELOAD ×3' : 'MAGS'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowArmory(true)}
            className="c2-btn px-3 py-1.5 text-xs font-bold tracking-wider flex items-center gap-2 whitespace-nowrap"
          >
            <span>[TAB] ARMORY & GEAR</span>
            <span className="px-1.5 text-[11px] font-mono-tech c2-btn-amber">
              {snap.inventoryWeapons.length + snap.inventoryAttachments.length}
            </span>
          </button>

          <button
            onClick={() => engine.repairFob()}
            disabled={!canRepair}
            className="c2-btn px-2.5 py-1 text-[11px] font-mono-tech hidden sm:block text-left whitespace-nowrap"
          >
            <span className="font-bold block">
              REPAIR FOB ({snap.repairsThisWave}/{ECONOMY.MAX_REPAIRS_PER_WAVE})
            </span>
            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              {snap.phase === 'PREP' ? `${repairCost} SALVAGE` : 'PREP ONLY'}
            </span>
          </button>

          {snap.phase === 'PREP' && (
            <button
              onClick={() => setShowSideOps(true)}
              disabled={snap.wave < 2 && !snap.campaign}
              className="px-3 py-1 text-left whitespace-nowrap font-mono-tech"
              style={{
                border: '1px solid #e0533d',
                background: (snap.wave < 2 && !snap.campaign) || snap.sideOpUsedThisBreak ? 'rgba(224,83,61,0.06)' : 'rgba(224,83,61,0.18)',
                color: '#ff8a6e',
                opacity: (snap.wave < 2 && !snap.campaign) || snap.sideOpUsedThisBreak ? 0.55 : 1,
              }}
            >
              <span className="font-bold block text-xs tracking-wider">◆ SIDE OPS</span>
              <span className="text-[10px] block" style={{ color: 'var(--text-muted)' }}>
                {snap.wave < 2 && !snap.campaign ? 'ปลดหลัง WAVE 1' : snap.sideOpUsedThisBreak ? 'ใช้แล้วรอบนี้' : snap.campaign ? `ภารกิจเขต ${snap.campaign.missions.length}` : 'ภารกิจหาของ'}
              </span>
            </button>
          )}
          <button
            onClick={() => engine.startNextWave()}
            disabled={snap.phase !== 'PREP'}
            className="px-4 sm:px-5 py-2 text-xs sm:text-sm font-bold tracking-wider c2-btn-amber whitespace-nowrap"
          >
            {snap.phase === 'PREP'
              ? isMajorBossNext
                ? `BOSS WAVE ${String(snap.wave).padStart(2, '0')} ▶`
                : isMiniBossNext
                ? `MINI-BOSS WAVE ${String(snap.wave).padStart(2, '0')} ▶`
                : `DEPLOY WAVE ${String(snap.wave).padStart(2, '0')} ▶`
              : snap.sideOp
              ? `SIDE OP · HOSTILES: ${snap.sideOp.hostiles}`
              : `HOSTILES: ${snap.hostilesRemaining}`}
          </button>
        </div>
      </footer>

      {compact && drawer && <div className="c2-drawer-scrim" onClick={() => setDrawer(null)} />}
      {compact && !dismissRotate && (
        <div className="c2-rotate-hint">
          <div className="tp-display text-[54px]">⟲</div>
          <div className="tp-head mt-3">Rotate to landscape</div>
          <div className="tp-label mt-1">หมุนจอเป็นแนวนอนเพื่อเล่น</div>
          <button className="tp-chip mt-5" onClick={() => setDismissRotate(true)}>
            Continue in portrait
          </button>
        </div>
      )}

      {/* MODALS & OVERLAYS */}
      {showArmory && <ArmoryModal snap={snap} engine={engine} onClose={() => setShowArmory(false)} />}
      {showSideOps && <SideOpsModal snap={snap} engine={engine} onClose={() => setShowSideOps(false)} />}
      <SideOpResultModal snap={snap} engine={engine} />
      {showTutorial && <TutorialModal onClose={() => setShowTutorial(false)} />}
      {showIntel && <ZombieIndex optic={snap.optic} onClose={() => setShowIntel(false)} />}
      {showDev && devAllowed && <DevPanel engine={engine} snap={snap} onClose={() => setShowDev(false)} />}
      <PromotionModal snap={snap} engine={engine} />
      <AirdropModal snap={snap} engine={engine} />
      {showBriefing && (
        <BriefingModal
          onClose={(autoStart) => {
            setShowBriefing(false);
            if (autoStart && snap.phase === 'PREP') {
              engine.startNextWave();
            }
          }}
        />
      )}
      <GameOverModal
        snap={snap}
        engine={engine}
        onCampaign={() => {
          engine.closeCampaignOp();
          setMenuMode('campaign');
        }}
        onUpgrades={() => {
          engine.resetGame();
          setOpenUpgrades(true);
          setMenuMode('title');
        }}
      />
      {showDebug && <DebugOverlay snap={snap} engine={engine} onClose={() => setShowDebug(false)} />}
      <SelectionTracker
        engine={engine}
        rendererRef={rendererRef}
        hidden={!!menuMode || showArmory || showBriefing || (compact && drawer !== 'squad')}
      />
      <TargetDesignator engine={engine} rendererRef={rendererRef} hidden={!!menuMode || showArmory || showBriefing} />
      {!booted && <LoadingScreen state={load} />}
      {booted && intro && <IntroSequence key={intro} titleOnly={intro === 'title'} onDone={() => setIntro(null)} />}
      {booted && !menuMode && snap.campaign && <CampaignCoach snap={snap} engine={engine} paused={showArmory || showSideOps || showBriefing} />}
      {booted && menuMode === 'campaign' && (
        <CampaignScreen
          snap={snap}
          engine={engine}
          onBack={() => setMenuMode(snap.campaign ? 'pause' : 'title')}
          onLaunched={() => {
            setMenuMode(null);
          }}
        />
      )}
      {booted && (menuMode === 'title' || menuMode === 'pause') && (
        <MainMenu
          onCampaign={() => setMenuMode('campaign')}
          onIntro={() => setIntro('full')}
          mode={menuMode}
          snap={snap}
          engine={engine}
          onResume={() => setMenuMode(null)}
          onNewGame={() => {
            engine.resetGame();
            setMenuMode(null);
            setShowBriefing(true);
          }}
          onLoaded={() => setMenuMode(null)}
          onMainMenu={() => setMenuMode('title')}
          openUpgrades={openUpgrades}
          key={openUpgrades ? 'menu-upg' : 'menu'}
        />
      )}
    </div>
  );
}
