import { useEffect, useState, type ReactNode } from 'react';
import { GameEngine, type SaveSummary } from '../game/engine';
import type { UISnapshot } from '../game/types';
import { getMeta } from '../game/meta';
import { CommandUpgrades } from './CommandUpgrades';
import { AccountBar } from './AccountScreens';

/**
 * Main menu / pause menu. Sits over the live FLIR viewport (the drone keeps loitering behind it),
 * left-aligned like an ISR terminal: title block, menu stack, save slots, settings.
 */
type Mode = 'title' | 'pause';

function fmtAgo(ts: number) {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return 'JUST NOW';
  if (s < 3600) return `${Math.floor(s / 60)} MIN AGO`;
  if (s < 86400) return `${Math.floor(s / 3600)} H AGO`;
  return new Date(ts).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }).toUpperCase();
}

function SlotLine({ s }: { s: SaveSummary }) {
  return (
    <div className="text-[11px] tracking-[0.08em] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
      {s.slot === 'auto' ? 'AUTOSAVE' : 'MANUAL SAVE'} · WAVE {String(s.wave).padStart(2, '0')} · {s.squad} OPS · {s.kills} KIA ·
      FOB {Math.round((s.baseHp / Math.max(1, s.baseMaxHp)) * 100)}% · {fmtAgo(s.savedAt)}
    </div>
  );
}

export function MainMenu({
  mode,
  snap,
  engine,
  onResume,
  onNewGame,
  onLoaded,
  onMainMenu,
  openUpgrades,
}: {
  openUpgrades?: boolean;
  mode: Mode;
  snap: UISnapshot;
  engine: GameEngine;
  onResume: () => void;
  onNewGame: () => void;
  onLoaded: () => void;
  onMainMenu: () => void;
}) {
  const [auto, setAuto] = useState<SaveSummary | null>(() => GameEngine.readSave('auto'));
  const [manual, setManual] = useState<SaveSummary | null>(() => GameEngine.readSave('manual'));
  const [panel, setPanel] = useState<'main' | 'load' | 'settings'>('main');
  const [confirmNew, setConfirmNew] = useState(false);
  const [showUpgrades, setShowUpgrades] = useState(openUpgrades ?? false);
  const refresh = () => {
    setAuto(GameEngine.readSave('auto'));
    setManual(GameEngine.readSave('manual'));
  };
  useEffect(refresh, [mode]);
  const latest = auto && manual ? (auto.savedAt >= manual.savedAt ? auto : manual) : auto ?? manual;

  const Item = ({
    label,
    sub,
    onClick,
    disabled,
    primary,
  }: {
    label: string;
    sub?: ReactNode;
    onClick: () => void;
    disabled?: boolean;
    primary?: boolean;
  }) => (
    <button
      onClick={onClick}
      disabled={disabled}
      className="group w-full text-left py-2.5 pl-4 pr-3 border-l-2 transition-colors disabled:opacity-30 disabled:cursor-not-allowed tp-reveal hover:bg-white/[0.03]"
      style={{
        borderColor: primary ? 'var(--accent-amber)' : 'var(--border-strong)',
        background: 'transparent',
      }}
    >
      <div className="flex items-baseline gap-3 group-hover:translate-x-1.5 transition-transform duration-300">
        <span className="tp-mi text-[10px] tracking-[0.2em] tabular-nums" style={{ color: 'var(--text-dim)' }} />
        <span className="text-[15px] tracking-[0.18em]" style={{ fontWeight: 450 }}>
          {label}
        </span>
      </div>
      {sub}
    </button>
  );

  const resumeOrContinue = mode === 'pause';
  const canSave = engine.canSave();

  if (showUpgrades) return <CommandUpgrades optic={snap.optic} onBack={() => setShowUpgrades(false)} />;

  return (
    <div className="fixed inset-0 z-[80] flex select-none" style={{ fontFamily: 'var(--font-ui)' }}>
      {/* Darken left 45% for legibility; the live sensor feed stays visible on the right */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(4,4,4,0.985) 0%, rgba(4,4,4,0.95) 30%, rgba(4,4,4,0.62) 55%, rgba(4,4,4,0.45) 100%)',
        }}
      />
      <div className="relative z-10 w-[440px] max-w-[92vw] h-full flex flex-col justify-between gap-6 px-6 sm:px-12 py-5 sm:py-10 overflow-y-auto" style={{ paddingLeft: 'max(24px, env(safe-area-inset-left))' }}>
        {/* Title block */}
        <div>
          <div className="text-[10px] tracking-[0.3em]" style={{ color: 'var(--text-muted)' }}>
            JSOC // ISR TASK FORCE · MQ-9 ISR-04
          </div>
          <div className="mt-4 flex items-start justify-between tp-reveal">
            <div className="tp-display text-[64px] menu-big">T9</div>
            <div className="pt-1.5 text-right">
              <div className="tp-head">Overwatch</div>
              <div className="tp-label">Thermal module</div>
            </div>
            <div className="tp-display text-[64px] menu-big">{String(latest?.wave ?? 1).padStart(2, '0')}</div>
          </div>
          <div className="mt-3 tp-rule" />
          <div className="mt-3 text-[11px] tracking-[0.12em] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            DRONE OVERWATCH · FOB DEFENSE · CORRIDOR-B
            <br />
            ป้องกันฐาน FOB จากฝูงผู้ติดเชื้อผ่านกล้องโดรน
          </div>
        </div>

        {/* Menu stack */}
        {panel === 'main' && (
          <div className="flex flex-col gap-1.5 tp-mi-list">
            {resumeOrContinue ? (
              <Item label="RESUME" primary onClick={onResume} />
            ) : (
              <Item
                label="CONTINUE OPERATION"
                primary
                disabled={!latest}
                sub={latest ? <SlotLine s={latest} /> : <div className="text-[11px]" style={{ color: 'var(--text-dim)' }}>NO SAVED OPERATION</div>}
                onClick={() => {
                  if (latest && engine.loadGame(latest.slot)) onLoaded();
                }}
              />
            )}
            {resumeOrContinue && (
              <Item
                label="SAVE OPERATION"
                disabled={!canSave}
                sub={
                  <div className="text-[11px] tracking-[0.08em]" style={{ color: 'var(--text-muted)' }}>
                    {canSave ? 'MANUAL SLOT · OVERWRITES PREVIOUS' : 'AVAILABLE BETWEEN WAVES ONLY'}
                  </div>
                }
                onClick={() => {
                  engine.saveGame('manual');
                  refresh();
                }}
              />
            )}
            {!confirmNew ? (
              <Item
                label="NEW OPERATION"
                primary={!latest && !resumeOrContinue}
                onClick={() => (latest || resumeOrContinue ? setConfirmNew(true) : onNewGame())}
              />
            ) : (
              <Item
                label="CONFIRM NEW OPERATION"
                sub={
                  <div className="text-[11px] tracking-[0.08em]" style={{ color: 'var(--accent-crimson)' }}>
                    CURRENT PROGRESS SINCE THE LAST SAVE WILL BE LOST
                  </div>
                }
                onClick={() => {
                  setConfirmNew(false);
                  onNewGame();
                }}
              />
            )}
            <Item label="LOAD" disabled={!auto && !manual} onClick={() => setPanel('load')} />
            <Item
              label="COMMAND UPGRADES"
              sub={
                <div className="text-[11px] tracking-[0.08em]" style={{ color: 'var(--text-muted)' }}>
                  {getMeta().intel} INTEL · VAULT {getMeta().vault.length} WEAPONS
                </div>
              }
              onClick={() => setShowUpgrades(true)}
            />
            <Item label="SETTINGS" onClick={() => setPanel('settings')} />
            {resumeOrContinue && <Item label="MAIN MENU" onClick={onMainMenu} />}
          </div>
        )}

        {panel === 'load' && (
          <div className="flex flex-col gap-1.5 tp-mi-list">
            {[auto, manual].map(
              (s) =>
                s && (
                  <div key={s.slot} className="flex items-stretch gap-2">
                    <div className="flex-1">
                      <Item
                        label={s.slot === 'auto' ? 'AUTOSAVE' : 'MANUAL SAVE'}
                        sub={<SlotLine s={s} />}
                        onClick={() => {
                          if (engine.loadGame(s.slot)) onLoaded();
                        }}
                      />
                    </div>
                    <button
                      className="px-3 text-[10px] tracking-[0.15em] border-l"
                      style={{ color: 'var(--text-muted)', borderColor: 'var(--border-hair)' }}
                      onClick={() => {
                        GameEngine.deleteSave(s.slot);
                        refresh();
                      }}
                    >
                      DELETE
                    </button>
                  </div>
                )
            )}
            <Item label="BACK" onClick={() => setPanel('main')} />
          </div>
        )}

        {panel === 'settings' && (
          <div className="flex flex-col gap-3 text-[12px] tracking-[0.12em]">
            <Row label="SENSOR">
              {(['whot', 'bhot', 'nvg'] as const).map((m) => (
                <Chip key={m} on={snap.optic === m} onClick={() => engine.setOptic(m)}>
                  {m.toUpperCase()}
                </Chip>
              ))}
            </Row>
            <Row label="RENDER">
              {(['HIGH', 'LOW'] as const).map((q) => (
                <Chip key={q} on={snap.quality === q} onClick={() => snap.quality !== q && engine.toggleQuality()}>
                  {q}
                </Chip>
              ))}
            </Row>
            <Row label="AUDIO">
              <Chip on={!snap.muted} onClick={() => snap.muted && engine.toggleMute()}>
                ON
              </Chip>
              <Chip on={snap.muted} onClick={() => !snap.muted && engine.toggleMute()}>
                OFF
              </Chip>
            </Row>
            <div className="mt-1">
              <Item label="BACK" onClick={() => setPanel('main')} />
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="text-[10px] tracking-[0.16em] leading-relaxed" style={{ color: 'var(--text-dim)' }}>
          <div className="mb-2">
            <AccountBar />
          </div>
          AUTOSAVE AFTER EVERY CLEARED WAVE · ESC = MENU
          <br />
          1/2/3 SENSOR · Q MORTAR · E A-10 · R FIRE DISCIPLINE · TAB ARMORY
          <br />
          BUILD SPEC v2.1 · {new Date().getFullYear()}
        </div>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <div className="w-20" style={{ color: 'var(--text-muted)' }}>
        {label}
      </div>
      <div className="flex gap-1">{children}</div>
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} className={`px-3 py-1 ${on ? 'c2-btn-amber' : 'c2-btn'}`}>
      {children}
    </button>
  );
}
