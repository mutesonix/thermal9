import { useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine, NOBODY } from './game/engine';
import { SoundEngine, type MusicKey } from './game/audio';
import { PSX_CHARACTERS, startPreload } from './preload';
import type { UISnapshot } from './game/types';
import { DroneRenderer } from './render/DroneRenderer';
import { IS_TOUCH } from './game/device';
import { LoadingScreen, INITIAL_LOAD, type LoadState } from './components/LoadingScreen';
import { startServiceWorker } from './pwa';
import { LootFeed } from './components/LootFeed';
import { SearchMarks } from './components/SearchMarks';
import { SearchPanel } from './components/SearchPanel';
import { EventPanel } from './components/EventPanel';
import { SideOpHud } from './components/SideOps';
import { SideOpBoard } from './components/SideOpBoard';
import { warmOpMap } from './components/OpMap';
import { TutorialModal } from './components/Tutorial';
import { ZombieIndex } from './components/ZombieIndex';
import { EnemyIntelSvg } from './art/tacticalSvg';
import { Icon } from './art/uiIcons';
import { GunReveal } from './components/GunReveal';
import { ArmoryModal } from './components/ArmoryModal';
import { FlirHud } from './components/FlirHud';
import { MainMenu } from './components/MainMenu';
import { FrontEnd, type FrontView } from './components/FrontEnd';
import { CampaignScreen } from './components/CampaignScreen';
import { IntroSequence, introSeen } from './components/IntroSequence';
import { TestWelcome, testWelcomeWanted } from './components/TestNotes';
import { Guide } from './components/Guide';
import { SelectionTracker } from './components/SelectionTracker';
import { TargetDesignator } from './components/TargetDesignator';
import { StoryPortrait, StorySceneOverlay } from './components/StoryScene';
import { EndingSequence } from './components/EndingSequence';
import { ChapterCard, Mission0Hud } from './components/Mission0Hud';
import { SAK_CALLSIGN, getCampaign, newCampaign, nextCampaignSeed } from './game/campaign';
import { slotCampaign } from './game/slots';
import { warmCityMaps } from './components/CityMap3D';
import { campaignFobState } from './game/fobState';
import { fobHoloView } from './render/fob/fobHolo';
import { UNCHARTED_SEED } from './components/FrontMenu';
import { OPENED_BY_SWITCH } from './game/slots';
import { SPEAKER_META, markSeen, prepScene, sceneById, type StoryScene } from './game/story';
import { DebugOverlay } from './components/DebugOverlay';
import { PromotionModal } from './components/Promotion';
import { AirdropModal, BriefingModal, DebriefModal, GameOverModal, SideOpResultModal } from './components/Reports';
import { ModelLab } from './lab/ModelLab';
import { CityLab } from './lab/CityLab';
import { currentUser } from './account';
import { DevPanel } from './components/DevPanel';
import { TopTelemetryBar } from './components/hud/TopTelemetryBar';
import { SquadDock } from './components/hud/SquadDock';
import { UnitInspectorDrawer } from './components/hud/UnitInspectorDrawer';
import { CommandDeck } from './components/hud/CommandDeck';
import { BattleBanner } from './components/hud/BattleBanner';
import { ForecastCard } from './components/hud/ForecastCard';
import { HudBar } from './components/hud/bits';
import { cancelArmedSupport } from './components/hud/hudHelpers';
import { loadMission0Layout } from './game/mission0Layout';
import { mission0LayoutProblems } from './game/mission0';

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

/** ?ending=1 plays the ending, ?ending=facts opens on its last card */
const ENDING_PREVIEW = (() => {
  const v = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('ending');
  return v === '1' || v === 'facts' ? v : null;
})();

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
  /** looking over the FOB yard instead of the kill zone (B, prep phase only) */
  const [baseView, setBaseView] = useState(false);
  const [showBriefing, setShowBriefing] = useState(false);
  const [showSideOps, setShowSideOps] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [showIntel, setShowIntel] = useState(false);
  const [showDev, setShowDev] = useState(false);
  // admin accounts (and the local dev server) get the DEV test console
  const devAllowed = import.meta.env.DEV || currentUser()?.role === 'admin';
  // Title menu on launch; pause menu (ESC / MENU button) in game (?map=1 jumps to campaign map)
  const [menuMode, setMenuMode] = useState<'title' | 'pause' | 'campaign' | null>(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('map') === '1') {
      if (!getCampaign()) newCampaign(12345);
      return 'campaign';
    }
    return 'title';
  });
  const menuModeRef = useRef(menuMode);
  menuModeRef.current = menuMode;
  const overlaysRef = useRef({ armory: false, briefing: false, debug: false, sideOps: false });
  // front end (its own screens, never over the battlefield): slot picker → hub → FOB base → fight
  // ?fob=1 opens straight on the campaign FOB tacpad, ?fob=endless on the endless one (dev / screenshots)
  const [frontView, setFrontView] = useState<FrontView>(() => {
    const fob = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('fob') : null;
    if (fob === 'endless') return 'base-endless';
    if (fob === '1') {
      if (!getCampaign()) newCampaign(12345);
      return 'base-campaign';
    }
    return OPENED_BY_SWITCH ? 'hub' : 'slots';
  });
  const [worldReady, setWorldReady] = useState(false);
  // district picked on the FOB tacpad preview, opened on the full tacmap
  const [mapFocus, setMapFocus] = useState<number | null>(null);
  const [showDebug, setShowDebug] = useState(false);
  // Mission 0 opens on a "BANGKOK 2038" card that fades over the menu (Tawan, round 2)
  const [chapterCard, setChapterCard] = useState(false);
  // Mission 0 reads its map from the Blender layout (public/models/mission0/layout.glb) when there is one
  const [m0LayoutWarn, setM0LayoutWarn] = useState<string[]>([]);
  const startMission0 = useCallback(() => {
    void loadMission0Layout().then(() => {
      if (engine.startMission0()) setMenuMode(null);
      if (import.meta.env.DEV) setM0LayoutWarn(mission0LayoutProblems());
    });
  }, [engine]);
  const [showEnding, setShowEnding] = useState(() => {
    if (typeof window === 'undefined') return false;
    return ENDING_PREVIEW !== null;
  });
  const [endingIntelOverride] = useState<number | null>(() => {
    if (typeof window === 'undefined') return null;
    const v = new URLSearchParams(window.location.search).get('intel');
    if (v === null) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  });
  const [previewStory, setPreviewStory] = useState<StoryScene | null>(() => {
    if (typeof window === 'undefined') return null;
    const id = new URLSearchParams(window.location.search).get('story');
    return id ? sceneById(id) ?? null : null;
  });
  const [radioVisible, setRadioVisible] = useState(false);
  // Phone / iPad-portrait layout: map full screen, roster + unit panels become slide-in drawers
  const compactQuery = '(max-width: 1023px), (max-height: 560px)';
  // Only touch devices (iPhone/iPad/Android) ever switch layout; a PC keeps the desktop UI at any window size
  const [compact, setCompact] = useState(() => IS_TOUCH && window.matchMedia(compactQuery).matches);
  const compactRef = useRef(compact);
  compactRef.current = compact;
  const [drawer, setDrawer] = useState<'squad' | 'unit' | null>(null);
  // opens when a soldier is picked, so the break starts with a clear view
  const [inspectorOpen, setInspectorOpen] = useState(false);
  // the picked soldier is waiting for someone to trade places with
  const [swapping, setSwapping] = useState(false);
  const swappingRef = useRef(swapping);
  swappingRef.current = swapping;
  const prevPhaseRef = useRef(snap.phase);
  const [dismissRotate, setDismissRotate] = useState(false);
  const [booted, setBooted] = useState(false);
  // first launch plays the whole intro; later launches open on the title card (?mission0=1 / ?story=... skips intro)
  const [intro, setIntro] = useState<'full' | 'title' | null>(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('mission0') === '1' || sp.get('map') === '1' || !!sp.get('fob') || ENDING_PREVIEW || sp.get('story')) return null;
    }
    if (OPENED_BY_SWITCH) return null;
    return introSeen() ? 'title' : 'full';
  });
  // tester greeting between the loading screen and the intro; launches that skip the intro skip it too
  const [welcome, setWelcome] = useState(() => intro !== null && testWelcomeWanted());
  const [load, setLoad] = useState<LoadState>(INITIAL_LOAD);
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

  // Auto-collapse right Unit Dossier when combat begins so the 3D battlefield opens up
  useEffect(() => {
    if (prevPhaseRef.current === 'PREP' && snap.phase === 'COMBAT') {
      setInspectorOpen(false);
    }
    prevPhaseRef.current = snap.phase;
  }, [snap.phase]);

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
    const unsubLoad: (() => void)[] = [];
    let alive = true;
    if (canvasMountRef.current && !rendererRef.current) {
      const preload = startPreload();
      const r = new DroneRenderer(canvasMountRef.current, engine, preload.models);
      rendererRef.current = r;
      // download chunks arrive hundreds of times a second: refresh the bar ten times a second at most
      let assetTimer = 0;
      unsubLoad.push(
        preload.onProgress((assets) => {
          if (assetTimer) return;
          assetTimer = window.setTimeout(() => {
            assetTimer = 0;
            setLoad((l) => ({ ...l, assets: { models: { ...assets.models }, images: { ...assets.images }, sound: { ...assets.sound } } }));
          }, 100);
        }),
        () => window.clearTimeout(assetTimer),
        r.onLoadProgress((world) => setLoad((l) => ({ ...l, world })))
      );
      // The menu opens only when everything is in: every file, the battlefield, Mission 0 and all shaders,
      // so nothing is left to load (and stutter) once the player is in control
      const world = r.worldReady
        .then(() => r.warmUp(PSX_CHARACTERS, (done, total) => alive && setLoad((l) => ({ ...l, warm: { done, total } }))))
        // city maps: this player's campaigns first, then the city a new campaign would get, then the empty-slot backdrop
        .then(() => document.fonts?.ready)
        .then(() => warmCityMaps([getCampaign()?.seed, nextCampaignSeed(), ...[1, 2, 3].map((n) => slotCampaign(n)?.seed), UNCHARTED_SEED].filter((v): v is number => v !== undefined), (done, total) => alive && setLoad((l) => ({ ...l, maps: { done, total } }))))
        .then(() => warmOpMap())
        .then(() => fobHoloView()?.warm(campaignFobState()))
        .catch((e) => console.warn('[warmup] failed', e))
        .then(() => alive && setWorldReady(true));
      const fonts = document.fonts?.ready ?? Promise.resolve();
      void Promise.all([world, preload.all, fonts]).then(() => {
        if (!alive) return;
        setLoad((l) => ({ ...l, ready: true }));
        window.setTimeout(() => alive && setBooted(true), 700);
      });
    }
    return () => {
      alive = false;
      unsubLoad.forEach((off) => off());
      unsub();
      if (rendererRef.current) {
        rendererRef.current.dispose();
        rendererRef.current = null;
      }
    };
  }, [engine]);

  // Nothing of the battlefield shows behind the front end / city map: stop drawing it there
  // (only once the world has finished loading, so loading never stalls)
  useEffect(() => {
    if (rendererRef.current) rendererRef.current.suspended = worldReady && (menuMode === 'title' || menuMode === 'campaign');
  }, [menuMode, worldReady]);

  // Soundtrack + ambience. Story intro shots: Neon Elegy; title card / save slots / mode select: 9th Hope (main
  // theme); FOB base: Quiet Tension; campaign city map: Tactical Planning; in battle the battlefield ambience,
  // with Ostinato of Dread over it while a mini-boss / nest boss is up and Wall of Noise for a full boss.
  const [introStage, setIntroStage] = useState<'story' | 'title'>('title');
  const inFront = menuMode === 'title' || menuMode === 'campaign';
  const m0Stage = snap.mission0?.stage ?? null;
  const inMission0 = m0Stage !== null;
  // Mission 0 score: Neon Elegy in the car park, Quiet Tension on the run to the roadblock, Ostinato of Dread
  // for the intersection, Wall of Noise for the horde + extraction; the crash itself has no music (rotor,
  // screams, impact), then Neon Elegy comes back over the black-out, narration and intro clips
  const m0Crash = m0Stage === 'done' && snap.mission0?.pendingBeat !== 'heli_crash';
  const mission0Music: MusicKey | null =
    m0Stage === 'hospital_start'
      ? 'elegy'
      : m0Stage === 'riverside_wave1' || m0Stage === 'intersection_prep'
      ? 'base'
      : m0Stage === 'wave2_defense'
      ? 'boss'
      : m0Stage === 'wave3_miniboss' || m0Stage === 'heli_extract'
      ? 'bossMajor'
      : m0Stage === 'done'
      ? m0Crash
        ? null
        : 'elegy'
      : null;
  const bossMusic: MusicKey | null = snap.activeBoss ? (snap.activeBoss.major ? 'bossMajor' : 'boss') : mission0Music;
  const music: MusicKey | null = showEnding
    ? 'elegy'
    : intro
    ? introStage === 'story'
      ? 'elegy'
      : 'mainTheme'
    : menuMode === 'campaign'
      ? 'planning'
      : menuMode === 'title'
        ? frontView === 'base-campaign' || frontView === 'base-endless'
          ? 'base'
          : 'mainTheme'
        : bossMusic;
  // Browsers only allow audio after a user gesture, so the first click/key unlocks it.
  useEffect(() => {
    const apply = () => {
      // Mission 0 runs without the battlefield bed: its military radio chatter doesn't fit a civilian escape
      // (Tawan, round 7). Everywhere else keeps it.
      SoundEngine.playLoop(inFront || intro || inMission0 || showEnding ? null : 'ambient', 0.16);
      SoundEngine.playMusic(music, inFront || intro || showEnding ? 0.38 : 0.3);
    };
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
  }, [music, inFront, intro, inMission0, showEnding]);
  // the offline copy is written after the game is in, so it never competes with the loading screen for bandwidth
  useEffect(() => {
    if (booted) startServiceWorker();
  }, [booted]);

  const mission0UrlRan = useRef(false);
  useEffect(() => {
    if (!booted || !worldReady || mission0UrlRan.current) return;
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('mission0') === '1') {
      mission0UrlRan.current = true;
      if (!getCampaign()) newCampaign();
      startMission0();
    }
  }, [booted, worldReady, startMission0]);

  // Sync modal pause flag to engine
  // Between-day conversations + Hive pre/recon scenes: shown in the campaign prep break before deploying
  // the button guide holds the fight still while it points at a fire-support button
  const [guidePause, setGuidePause] = useState(false);
  const [storyTick, setStoryTick] = useState(0);
  const prepStory: StoryScene | null =
    snap.campaign && snap.phase === 'PREP' && !snap.sideOp && !snap.mission0 && !menuMode && !previewStory && !snap.pendingDebrief && !snap.pendingAirdrop && !snap.pendingPromotionModal && !snap.lastSideOpResult && !showArmory && !showSideOps && !showBriefing
      ? prepScene(snap.campaign, undefined, snap.operators.some((o) => o.callsign === SAK_CALLSIGN))
      : null;
  void storyTick;

  useEffect(() => {
    engine.setPausedByModal(showArmory || showBriefing || showSideOps || showTutorial || showIntel || menuMode !== null || previewStory !== null || prepStory !== null || showEnding || guidePause);
  }, [engine, guidePause, showArmory, showBriefing, showSideOps, showTutorial, showIntel, menuMode, previewStory, prepStory, showEnding]);

  const canViewBase = snap.phase === 'PREP' && !snap.sideOp && !snap.mission0;
  useEffect(() => {
    if (!canViewBase) setBaseView(false);
  }, [canViewBase]);
  useEffect(() => {
    rendererRef.current?.toggleBaseView(baseView && canViewBase);
  }, [baseView, canViewBase]);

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
      else if ((e.key === 'x' || e.key === 'X') && !engine.pausedByModal) engine.useMedkit();
      else if (e.key === ' ') {
        e.preventDefault();
        engine.toggleGameSpeed();
      } else if (e.key === 'i' || e.key === 'I') {
        if (!compactRef.current) setInspectorOpen((prev) => !prev);
      } else if (e.key === 'b' || e.key === 'B') {
        if (engine.phase === 'PREP' && !engine.sideOp) setBaseView((prev) => !prev);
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
        // First ESC closes overlays or cancels an armed strike; otherwise opens pause menu
        const o = overlaysRef.current;
        const anyOpen = o.armory || o.briefing || o.debug || o.sideOps || !!engine.pendingPromotionModal || !!engine.pendingDebrief;
        setShowArmory(false);
        setShowBriefing(false);
        setShowDebug(false);
        setShowSideOps(false);
        setShowTutorial(false);
        setShowIntel(false);
        if (engine.pendingDebrief) engine.closeDebrief();
        else if (engine.pendingPromotionModal) engine.dismissPromotionModal();
        if (!anyOpen) {
          if (engine.armedSupport) {
            cancelArmedSupport(engine, engine.armedSupport);
          } else if (swappingRef.current) {
            setSwapping(false);
          } else if (engine.selectedOperatorId !== NOBODY) {
            engine.deselectOperator();
          } else {
            setMenuMode('pause');
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [engine]);

  overlaysRef.current = { armory: showArmory, briefing: showBriefing, debug: showDebug, sideOps: showSideOps || showTutorial || showIntel };
  const selectedOp = snap.operators.find((o) => o.id === snap.selectedOperatorId);
  const picked = selectedOp?.id;
  // nobody picked: no dossier; a swap also ends when the phone roster is shut
  useEffect(() => {
    if (picked === undefined) setInspectorOpen(false);
  }, [picked]);
  useEffect(() => {
    if (picked === undefined || (compact && drawer !== 'squad')) setSwapping(false);
  }, [picked, compact, drawer]);

  return (
    <div className={`c2-shell aaa-shell ${compact ? 'c2-compact' : ''} ${IS_TOUCH ? 'c2-touch' : ''}`}>
      {/* FULL-BLEED 3D DRONE VIEWPORT */}
      <main className="relative w-full h-full overflow-hidden bg-black">
        {/* Isolated WebGL canvas mount */}
        <div ref={canvasMountRef} className="w-full h-full cursor-crosshair" />

        {/* Subtle scanline / vignette glass */}
        <div className="sensor-overlay absolute inset-0" />

        {/* Compact (phone / iPad portrait): edge tabs open the roster & unit drawers */}
        {compact && !snap.mission0 && (
          <>
            <button className="c2-edge-tab" data-guide="edge-squad" data-side="left" onClick={() => setDrawer((d) => (d === 'squad' ? null : 'squad'))}>
              SQUAD {snap.operators.length}
            </button>
            {selectedOp && (
              <button className="c2-edge-tab" data-guide="edge-unit" data-side="right" onClick={() => setDrawer((d) => (d === 'unit' ? null : 'unit'))}>
                UNIT
              </button>
            )}
          </>
        )}

        {/* Gunship / ISR FLIR symbology (atmospheric layer + high-priority armed cue) */}
        {snap.mission0?.stage !== 'done' && <FlirHud snap={snap} rendererRef={rendererRef} />}

        {/* Active Boss HP Banner with Enemy Intel SVG (clear of the top strip) */}
        {/* one column under the top strip, so a boss inside a side op never covers the mission panel */}
        <div className="absolute left-1/2 -translate-x-1/2 z-20 w-[min(520px,92vw)] flex flex-col gap-1.5" style={{ top: (compact ? 54 : 68) + (snap.armedSupport ? 56 : 0) }}>
        {snap.activeBoss && (
          <div key={snap.activeBoss.name} className="hud-panel tac-drop px-3 py-2 flex flex-col gap-1.5" style={{ borderColor: 'var(--signal-danger)' }}>
            <div className="flex items-center gap-2.5">
              <EnemyIntelSvg type={snap.activeBoss.type} optic={snap.optic} className="w-10 h-10" />
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-center text-[12.5px] mb-1.5 gap-2">
                  <span className="font-semibold tracking-wider truncate flex items-center gap-1.5" style={{ color: 'var(--signal-danger)' }}>
                    {snap.activeBoss.storyTag && (
                      <span
                        className="px-1.5 py-0.5 text-[10px] shrink-0"
                        style={{ background: 'rgba(232,163,61,0.18)', border: '1px solid var(--signal-amber)', color: 'var(--signal-amber)' }}
                      >
                        {snap.activeBoss.storyTag}
                      </span>
                    )}
                    <span className="truncate">
                      {snap.activeBoss.name} · เกราะ {snap.activeBoss.armor}
                    </span>
                  </span>
                  <span className="font-semibold shrink-0">
                    {Math.max(0, Math.ceil(snap.activeBoss.hp)).toLocaleString()} / {snap.activeBoss.maxHp.toLocaleString()}
                  </span>
                </div>
                <HudBar pct={(snap.activeBoss.hp / snap.activeBoss.maxHp) * 100} color="var(--signal-danger)" height={6} ghost="var(--text-main)" />
              </div>
            </div>

            {snap.hiveBoss && (
              <div className="pt-1 border-t flex flex-wrap items-center justify-between gap-2 text-[11.5px]" style={{ borderColor: 'var(--border-hair)' }}>
                <span key={snap.hiveBoss.phaseLabelTh} className="tac-drop" style={{ color: snap.hiveBoss.weakPointOpen ? 'var(--signal-amber)' : 'var(--text-main)' }}>
                  {snap.hiveBoss.phaseLabelTh}
                </span>
                <div className="flex items-center gap-2">
                  <span style={{ color: snap.hiveBoss.daoHp < 40 ? 'var(--signal-danger)' : 'var(--text-muted)' }}>
                    ดาว {Math.round(snap.hiveBoss.daoHp)}%
                  </span>
                  <div className="w-16 h-1.5 bg-black border" style={{ borderColor: 'var(--border-hair)' }}>
                    <div
                      className="h-full transition-all"
                      style={{
                        width: `${Math.max(0, Math.min(100, (snap.hiveBoss.daoHp / snap.hiveBoss.daoMaxHp) * 100))}%`,
                        background: snap.hiveBoss.daoHp < 40 ? 'var(--signal-danger)' : '#e5e7eb',
                      }}
                    />
                  </div>
                  {snap.hiveBoss.tendrilsAlive > 0 && (
                    <button
                      type="button"
                      onClick={() => engine.focusHiveTendrils()}
                      className="px-2 py-0.5 text-[10px] border hover:bg-white/10"
                      style={{ borderColor: 'var(--signal-amber)', color: 'var(--signal-amber)' }}
                    >
                      หนวดรัง {snap.hiveBoss.tendrilsAlive}/{snap.hiveBoss.tendrilsTotal} · เล็งหนวดรัง
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
        {!snap.mission0 && <SideOpHud snap={snap} engine={engine} compact={compact} />}
        </div>

        {/* Non-blocking Hive boss phase radio callout (S6) */}
        {snap.hiveBoss?.activeSceneId && !menuMode && !snap.mission0 && (() => {
          const hs = sceneById(snap.hiveBoss.activeSceneId);
          const line = hs?.lines[0];
          if (!hs || !line) return null;
          const meta = SPEAKER_META[line.speaker];
          return (
            <div className="absolute bottom-[190px] left-1/2 -translate-x-1/2 z-20 pointer-events-none w-[min(92vw,520px)]">
              <div key={hs.id} className="tac-up border p-2.5 flex items-center gap-3 shadow-xl" style={{ background: 'rgba(6,8,10,0.92)', borderColor: meta.accent }}>
                <StoryPortrait speaker={line.speaker} mood={line.mood} size={52} />
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-mono-tech" style={{ color: meta.accent }}>
                    {meta.name} · {hs.subject ?? 'HIVE'}
                  </div>
                  <div className="text-[13px] mt-0.5 leading-snug" style={{ color: 'var(--text-main)' }}>
                    {line.th}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* prep phase: swing the drone back over the base */}
        {canViewBase && !menuMode && (
          <button
            type="button"
            onClick={() => setBaseView((v) => !v)}
            data-feel="tab"
            className="tp-chip tac-drop absolute left-1/2 -translate-x-1/2 top-[64px] z-20 inline-flex items-center gap-1.5"
            style={{ background: 'rgba(3,3,3,0.72)', color: baseView ? 'var(--signal-amber)' : undefined, borderColor: baseView ? 'var(--signal-amber)' : undefined }}
            aria-pressed={baseView}
          >
            <Icon name={baseView ? 'back' : 'fob'} size={12} /> {baseView ? 'กลับแนวยิง' : 'ดูฐาน'} · B
          </button>
        )}

        {canViewBase && !menuMode && !baseView && snap.forecast && (
          <div className="absolute left-1/2 -translate-x-1/2 top-[98px] z-[26] w-[min(480px,94vw)]">
            <ForecastCard snap={snap} engine={engine} compact={compact} />
          </div>
        )}

        {/* TOC Radio Toast */}
        <div
          className={`absolute bottom-[150px] left-1/2 -translate-x-1/2 z-[27] pointer-events-none transition-opacity duration-200 max-w-[92%] ${
            radioVisible && snap.mission0?.stage !== 'done' ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div
            key={snap.radioMessage}
            className={`${radioVisible ? 'tac-drop' : 'tac-leave'} px-3 py-1.5 text-[12.5px] whitespace-nowrap overflow-hidden text-ellipsis`}
            style={{ background: 'var(--hud-bg)', borderLeft: '2px solid var(--signal-amber)', color: 'var(--text-main)' }}
          >
            TOC // {snap.radioMessage}
          </div>
        </div>
        {!snap.mission0 && <BattleBanner snap={snap} engine={engine} quiet={!!menuMode} />}
        {!snap.mission0 && <LootFeed feed={snap.lootFeed} />}
      </main>

      {/* FLOATING C2 HUD DOCKS (hidden in Mission 0: it has its own minimal HUD) */}
      {!snap.mission0 && (
        <>
        <TopTelemetryBar
          snap={snap}
          engine={engine}
          rendererRef={rendererRef}
          showDebug={showDebug}
          onToggleDebug={() => setShowDebug((v) => !v)}
          devAllowed={devAllowed}
          showDev={showDev}
          onToggleDev={() => setShowDev((v) => !v)}
          onOpenIntel={() => setShowIntel(true)}
          onOpenTutorial={() => setShowTutorial(true)}
          onOpenMenu={() => setMenuMode('pause')}
        />

        <SquadDock
          snap={snap}
          engine={engine}
          compact={compact}
          drawerOpen={drawer === 'squad'}
          swapping={swapping}
          onSwapping={setSwapping}
          onTapOperator={(id) => {
            if (id === picked) return swapping ? setSwapping(false) : engine.deselectOperator();
            if (swapping && picked !== undefined) {
              if (engine.swapPosts(picked, id)) setSwapping(false);
              return;
            }
            engine.selectOperator(id);
            if (!compact) setInspectorOpen(true);
          }}
          onOpenArmory={() => setShowArmory(true)}
        />

        <UnitInspectorDrawer
          snap={snap}
          engine={engine}
          operator={selectedOp}
          open={compact ? drawer === 'unit' : inspectorOpen}
          compact={compact}
          onOpen={() => setInspectorOpen(true)}
          onClose={() => (compact ? setDrawer(null) : setInspectorOpen(false))}
          onOpenArmory={() => setShowArmory(true)}
        />

        <CommandDeck
          snap={snap}
          engine={engine}
          onOpenArmory={() => setShowArmory(true)}
          onOpenSideOps={() => setShowSideOps(true)}
        />
        </>
      )}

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
      {showArmory && (
        <ArmoryModal
          snap={snap}
          engine={engine}
          onClose={() => setShowArmory(false)}
          onViewBase={
            snap.phase === 'PREP' && !snap.sideOp
              ? () => {
                  setShowArmory(false);
                  setBaseView(true);
                }
              : undefined
          }
        />
      )}
      {!snap.mission0 && menuMode === null && <SearchPanel snap={snap} engine={engine} />}
      {!snap.mission0 && menuMode === null && <EventPanel snap={snap} engine={engine} />}
      {showSideOps && <SideOpBoard snap={snap} engine={engine} onClose={() => setShowSideOps(false)} />}
      <SideOpResultModal snap={snap} engine={engine} />
      {snap.gunReveal && menuMode === null && !prepStory && <GunReveal key={snap.gunReveal.id} reveal={snap.gunReveal} optic={snap.optic} doctrines={snap.doctrines} onDone={() => engine.dismissGunReveal()} />}
      {showTutorial && <TutorialModal onClose={() => setShowTutorial(false)} />}
      {showIntel && <ZombieIndex optic={snap.optic} onClose={() => setShowIntel(false)} />}
      {showDev && devAllowed && <DevPanel engine={engine} snap={snap} onClose={() => setShowDev(false)} />}
      <DebriefModal snap={snap} engine={engine} />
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
        onEnding={() => {
          engine.closeCampaignOp();
          setShowEnding(true);
        }}
        onUpgrades={() => {
          engine.resetGame();
          setFrontView('base-endless');
          setMenuMode('title');
        }}
      />
      {showDebug && <DebugOverlay snap={snap} engine={engine} onClose={() => setShowDebug(false)} />}
      <SelectionTracker
        engine={engine}
        rendererRef={rendererRef}
        hidden={!!menuMode || showArmory || showBriefing || !!snap.mission0}
        leader={!compact || drawer === 'squad'}
      />
      <SearchMarks engine={engine} rendererRef={rendererRef} hidden={!!menuMode || showArmory || showBriefing || !!snap.mission0} />
      <TargetDesignator engine={engine} rendererRef={rendererRef} hidden={!!menuMode || showArmory || showBriefing} />
      {!booted && <LoadingScreen state={load} onSkip={() => {
        rendererRef.current?.skipWarmUp();
        setBooted(true);
      }} />}
      {booted && welcome && <TestWelcome onClose={() => setWelcome(false)} />}
      {booted && !welcome && intro && <IntroSequence key={intro} titleOnly={intro === 'title'} onStage={setIntroStage} onDone={() => setIntro(null)} />}
      {booted && (
        <Guide
          snap={snap}
          engine={engine}
          rendererRef={rendererRef}
          screen={menuMode === 'title' ? (frontView === 'base-campaign' ? 'fob' : null) : menuMode === 'campaign' ? 'map' : menuMode === null && snap.campaign && !snap.mission0 ? 'field' : null}
          blocked={!!intro || chapterCard || !!previewStory || !!prepStory || showEnding || showBriefing || showTutorial || showIntel}
          compact={compact}
          onStep={() => setDrawer(null)}
          onPause={setGuidePause}
        />
      )}
      {booted && menuMode === 'campaign' && (
        <CampaignScreen
          snap={snap}
          focusZone={mapFocus}
          engine={engine}
          onBack={() => {
            if (snap.campaign) setMenuMode('pause');
            else {
              setFrontView('base-campaign');
              setMenuMode('title');
            }
          }}
          onLaunched={() => {
            setMenuMode(null);
          }}
          onStartMission0={() => {
            if (!getCampaign()) newCampaign();
            setChapterCard(true);
          }}
        />
      )}
      {booted && menuMode === 'title' && (
        <FrontEnd
          view={frontView}
          setView={setFrontView}
          snap={snap}
          engine={engine}
          covered={!!intro || chapterCard}
          worldReady={worldReady}
          onCampaignMap={(z) => {
            setMapFocus(z ?? null);
            setMenuMode('campaign');
          }}
          onStartMission0={() => {
            if (!getCampaign()) newCampaign();
            setChapterCard(true);
          }}
          onContinueEndless={(slot) => engine.loadGame(slot) && setMenuMode(null)}
          onNewEndless={() => {
            engine.resetGame();
            setMenuMode(null);
            setShowBriefing(true);
          }}
          onIntro={() => setIntro('full')}
          onEnding={() => setShowEnding(true)}
        />
      )}
      {booted && menuMode === 'pause' && (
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
          onMainMenu={() => {
            setFrontView(snap.campaign ? 'base-campaign' : 'base-endless');
            setMenuMode('title');
          }}
        />
      )}
      {snap.mission0 && (
        <Mission0Hud
          snap={snap}
          engine={engine}
          rendererRef={rendererRef}
          hold={chapterCard}
          onMission0Complete={() => {
            setFrontView('base-campaign');
            setMenuMode('title');
          }}
        />
      )}
      {m0LayoutWarn.length > 0 && (
        <div
          onClick={() => setM0LayoutWarn([])}
          style={{ position: 'fixed', left: 12, bottom: 12, zIndex: 9999, maxWidth: 560, maxHeight: '40vh', overflow: 'auto', padding: '10px 14px', background: 'rgba(40,10,0,0.88)', border: '1px solid #ff9a3a', color: '#ffd9b0', font: '12px/1.5 monospace', cursor: 'pointer' }}
        >
          <b>layout.glb ของ Mission 0 มีคำเตือน {m0LayoutWarn.length} ข้อ (คลิกเพื่อปิด)</b>
          {m0LayoutWarn.map((w, i) => (
            <div key={i}>• {w}</div>
          ))}
        </div>
      )}
      {booted && showEnding && (
        <EndingSequence
          startAt={ENDING_PREVIEW === 'facts' ? 'facts' : undefined}
          intelFound={endingIntelOverride ?? getCampaign()?.intelFound ?? 0}
          onDone={() => {
            setShowEnding(false);
            setFrontView('hub');
            setMenuMode('title');
          }}
        />
      )}
      {previewStory && <StorySceneOverlay scene={previewStory} onDone={() => setPreviewStory(null)} />}
      {prepStory && (
        <StorySceneOverlay
          key={prepStory.id}
          scene={prepStory}
          onDone={() => {
            markSeen(prepStory.id);
            setStoryTick((t) => t + 1);
          }}
        />
      )}
      {chapterCard && (
        <ChapterCard
          onCovered={startMission0}
          onDone={() => setChapterCard(false)}
        />
      )}
    </div>
  );
}
