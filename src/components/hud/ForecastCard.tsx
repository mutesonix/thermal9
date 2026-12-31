import { useState, type ReactNode } from 'react';
import type { GameEngine } from '../../game/engine';
import { DISTRICT_RULES, FRONT_TH, SHORT_TH, THEME_TH, WEATHER_TH, forecastHint, type HordeFront, type Weather } from '../../game/districts';
import type { UISnapshot } from '../../game/types';
import { Icon, type IconName } from '../../art/uiIcons';
import { soldierName } from './soldierName';

const WEATHER_ICON: Record<Weather, IconName> = { CLEAR: 'hit', FOG: 'cloud', RAIN: 'cloud', BLACKOUT: 'power', JAMMED: 'signal' };
const RED = 'var(--signal-danger)';
const AMBER = 'var(--signal-amber)';

/** the wall at the bottom, an arrow for every way most of them come */
function FrontGlyph({ front }: { front: HordeFront }) {
  const on = { road: front === 'road', left: front === 'left' || front === 'both', right: front === 'right' || front === 'both' };
  const c = (lit: boolean) => (lit ? RED : 'var(--border-strong)');
  return (
    <svg width="22" height="18" viewBox="0 0 22 18" fill="none" strokeWidth="1.8" aria-hidden="true">
      <path d="M2 16.5h18" stroke="var(--text-main)" />
      <path d="M11 1v9m-3-3 3 3 3-3" stroke={c(on.road)} />
      <path d="M1 6h5m-2.5-2.5L6 6 3.5 8.5" stroke={c(on.left)} />
      <path d="M21 6h-5m2.5-2.5L16 6l2.5 2.5" stroke={c(on.right)} />
    </svg>
  );
}

/**
 * The break before a day: what the next one brings (weather, horde, side, the district's rule) and what works
 * against it. In a narrow district it is also where the player picks who mans the wall. Folds to one line.
 */
export function ForecastCard({ snap, engine, compact }: { snap: UISnapshot; engine: GameEngine; compact: boolean }) {
  const [open, setOpen] = useState(!compact);
  const f = snap.forecast;
  if (!f) return null;
  const rule = snap.campaign?.rule ? DISTRICT_RULES[snap.campaign.rule] : null;
  const sig = snap.campaign?.signature;
  const hint = forecastHint(f, sig);
  const horde = f.boss ? 'วันบอส' : THEME_TH[f.theme];
  const camp = snap.campaign;
  const mission = camp && camp.nextMissionWave !== null ? `ภารกิจเขต${camp.missionDue ? 'ต้องทำก่อนเริ่มวันนี้' : `มาก่อนวันที่ ${camp.nextMissionWave - camp.firstWave + 1}`}` : null;
  const wall = snap.operators.filter((o) => !o.resting);
  // phones have little height: who mans the wall is the only thing to press here, so it goes first
  const picker = snap.wallCap !== null && (
    <div className="px-3 pt-1.5 pb-2.5 border-t" style={{ borderColor: 'var(--border-hair)' }}>
      <div className="flex justify-between gap-2 text-[11.5px] mb-1.5">
        <span>
          เฝ้าป้อม {wall.length}/{snap.wallCap} นาย {snap.operators.some((o) => o.resting) && <span style={{ color: 'var(--text-muted)' }}>· แตะคนที่พักเพื่อสลับ</span>}
        </span>
        {snap.narrowHorde !== null && <span style={{ color: 'var(--text-muted)' }}>ฝูงเหลือ {Math.round(snap.narrowHorde * 100)}%</span>}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {snap.operators.map((o) => {
          const on = !o.resting;
          const out = !!o.wounded || !o.weapon;
          return (
            <button
              key={o.id}
              type="button"
              data-feel="tab"
              aria-pressed={on}
              disabled={out}
              onClick={() => engine.postToWall(o.id)}
              className="px-2.5 min-h-[34px] border text-[12px] flex items-center gap-1.5 disabled:opacity-45"
              style={{ borderColor: on ? AMBER : 'var(--border-strong)', background: on ? 'var(--signal-amber-bg)' : undefined, color: on ? AMBER : 'var(--text-main)' }}
            >
              <Icon name={on ? 'fob' : 'soldier'} size={13} />
              {soldierName(o.callsign).name}
              <span style={{ color: 'var(--text-muted)' }}>{o.wounded ? 'บาดเจ็บ' : o.weapon ? o.weapon.baseId : 'ไม่มีปืน'}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
  return (
    <section className="hud-panel tac-drop w-full" data-guide="forecast" aria-label="พยากรณ์วันถัดไป">
      <button type="button" className="hud-head w-full text-left" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className="flex items-center gap-2 min-w-0">
          <Icon name="range" size={14} color={AMBER} />
          <span className="truncate">พยากรณ์วันที่ {Number(engine.dayLabel())}</span>
        </span>
        {!open && (
          <span className="flex items-center gap-3 min-w-0 text-[11.5px] normal-case tracking-normal">
            <span className="flex items-center gap-1.5 truncate" style={f.night !== 'CLEAR' ? { color: AMBER } : undefined}>
              <Icon name={WEATHER_ICON[f.night]} size={13} /> {WEATHER_TH[f.night]}
            </span>
            <span className="truncate" style={f.boss ? { color: RED } : undefined}>{horde}</span>
            <FrontGlyph front={f.front} />
            {snap.wallCap !== null ? (
              <span style={{ color: AMBER }}>
                เฝ้าป้อม {wall.length}/{snap.wallCap}
              </span>
            ) : (
              rule && <span className="truncate" style={{ color: AMBER }}>{rule.th}</span>
            )}
          </span>
        )}
        <span className="shrink-0 text-[11px]" style={{ color: 'var(--text-muted)' }}>{open ? 'ย่อ' : 'ดู'}</span>
      </button>
      {open && (
        <div className="overflow-y-auto" style={{ maxHeight: 'max(120px, calc(100dvh - 200px))' }}>
          {compact && picker}
          <div className={`grid ${rule ? 'grid-cols-4' : 'grid-cols-3'} border-t`} style={{ borderColor: 'var(--border-hair)' }}>
            <Cell label="อากาศ" color={f.night !== 'CLEAR' ? AMBER : undefined} art={<Icon name={WEATHER_ICON[f.night]} size={18} />} text={WEATHER_TH[f.night]} />
            <Cell label="ฝูง" color={f.boss ? RED : f.theme ? AMBER : undefined} art={<Icon name="kills" size={18} />} text={horde} note={sig && snap.wave > 1 ? `มี${SHORT_TH[sig]}ปน` : undefined} />
            <Cell label="มาทาง" art={<FrontGlyph front={f.front} />} text={FRONT_TH[f.front]} />
            {rule && <Cell label="กฎของเขต" color={AMBER} art={<Icon name="map" size={18} />} text={rule.th} />}
          </div>
          {(hint || rule || mission) && (
            <div className="px-3 py-2 border-t text-[12px] leading-[1.5]" style={{ borderColor: 'var(--border-hair)' }}>
              {rule && <div style={{ color: 'var(--text-muted)' }}>{rule.effect}</div>}
              <div>
                {[hint, rule?.tip].filter(Boolean).join(' · ')}
              </div>
              {mission && <div style={{ color: 'var(--text-muted)' }}>{mission}</div>}
            </div>
          )}
          {!compact && picker}
        </div>
      )}
    </section>
  );
}

function Cell({ label, art, text, note, color }: { label: string; art: ReactNode; text: string; note?: string; color?: string }) {
  return (
    <div className="px-2.5 py-2 border-r last:border-r-0 min-w-0" style={{ borderColor: 'var(--border-hair)' }}>
      <div className="hud-label">{label}</div>
      <div className="flex items-center h-[22px] mt-1" style={{ color }}>
        {art}
      </div>
      <div className="text-[12.5px] leading-[1.35] mt-1" style={{ color }}>
        {text}
      </div>
      {note && (
        <div className="text-[11px] leading-[1.35]" style={{ color: 'var(--text-muted)' }}>
          {note}
        </div>
      )}
    </div>
  );
}
