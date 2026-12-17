import { useEffect, useState, type ReactNode } from 'react';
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
  getCampaign,
  getCity,
  newCampaign,
  rankIndex,
  zoneBlock,
  type Zone,
  type ZoneState,
} from '../game/campaign';

/**
 * OPERATION RECLAIM — the city map between ops.
 * One bold element: the district map, drawn like a thermal plot of the city (held districts burn white,
 * infected ones are cold and hatched, the Hive is the hot core). Everything around it stays quiet.
 */
const CELL = 150;
const GAP = 26;
const pad = (n: number) => String(n).padStart(2, '0');

export function CampaignScreen({ engine, onBack, onLaunched }: { snap: UISnapshot; engine: GameEngine; onBack: () => void; onLaunched: () => void }) {
  const [, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);
  const camp = getCampaign();
  const city = getCity();
  // focus on open (game-ui-ux): the first district you can act on is selected, so Enter launches it
  const [sel, setSel] = useState<number | null>(() => {
    const c = getCity();
    if (!c) return null;
    const camp0 = getCampaign();
    const contested = c.zones.find((z) => camp0?.zones[z.id].status === 'contested' && !zoneBlock(z.id));
    return (contested ?? c.zones.find((z) => !zoneBlock(z.id)))?.id ?? null;
  });
  const [confirmNew, setConfirmNew] = useState(false);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onBack();
      else if (e.key === 'Enter' && sel !== null && !zoneBlock(sel) && (e.target as HTMLElement)?.tagName !== 'BUTTON') launch(sel);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  if (!camp || !city) {
    return (
      <Frame onBack={onBack}>
        <div className="flex-1 flex flex-col items-start justify-center gap-4 px-6 max-w-[620px]">
          <div className="tp-head">ยึดเมืองคืนทีละเขต</div>
          <p className="text-[13px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            เมืองถูกสุ่มขึ้นใหม่ทุกแคมเปญ 9 เขต ยึดเขตที่ติดกับฐานของเราทีละเขต ป้องกันเขตที่ถูกตีกลับ ทำภารกิจย่อยหาทหารและข่าวกรอง เลื่อนยศให้ถึง{' '}
            {COMMANDER_RANKS[HIVE_RANK].th} แล้วบุกรังใหญ่กลางเมืองเพื่อปิดแคมเปญ ทีม ปืน และของแต่งติดตัวไปทุกเขต
          </p>
          <Primary
            onClick={() => {
              newCampaign();
              refresh();
            }}
          >
            เริ่มแคมเปญใหม่
          </Primary>
        </div>
      </Frame>
    );
  }

  const r = rankIndex(camp.xp);
  const rank = COMMANDER_RANKS[r];
  const next = COMMANDER_RANKS[r + 1];
  const zone = sel !== null ? city.zones[sel] : null;
  const zs = sel !== null ? camp.zones[sel] : null;
  const block = sel !== null ? zoneBlock(sel) : null;
  const held = camp.zones.filter((z) => z.status !== 'enemy').length;
  const contested = city.zones.filter((z) => camp.zones[z.id].status === 'contested');
  const W = 3 * CELL + 2 * GAP;

  const launch = (id: number) => {
    if (zoneBlock(id)) return;
    if (engine.startCampaignOp(buildOp(id))) onLaunched();
  };

  return (
    <Frame onBack={onBack}>
      {/* rank + turn strip */}
      <div className="px-5 py-3 flex flex-wrap items-center gap-x-8 gap-y-2 border-b" style={{ borderColor: 'var(--border-hair)' }}>
        <div>
          <div className="tp-display text-[34px] leading-none">{rank.code}</div>
          <div className="text-[12px] mt-1" style={{ color: 'var(--text-muted)' }}>
            {rank.th}
          </div>
        </div>
        <div className="min-w-[200px] flex-1 max-w-[340px]">
          <div className="flex justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <span>{camp.xp} XP</span>
            <span>{next ? `${next.th} ที่ ${next.xp}` : 'ยศสูงสุด'}</span>
          </div>
          <div className="h-[3px] mt-1.5" style={{ background: 'var(--border-hair)' }}>
            <div
              className="h-full"
              style={{ width: `${next ? Math.min(100, ((camp.xp - rank.xp) / (next.xp - rank.xp)) * 100) : 100}%`, background: 'var(--accent-amber)' }}
            />
          </div>
          {next && (
            <div className="text-[11px] mt-1.5" style={{ color: 'var(--text-dim)' }}>
              ยศถัดไปปลดล็อก: {next.unlockText}
            </div>
          )}
        </div>
        <Num v={pad(camp.turn)} l="ตา" />
        <Num v={`${held}/9`} l="เขตที่ถือ" />
        <Num v={`+${(held - 1) * CAMPAIGN_RULES.SUPPLY_PER_ZONE}`} l="เสบียงต่อตา" />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* ── the map ───────────────────────────────────────────────── */}
        <div className="relative flex items-center justify-center p-4 lg:p-6 min-h-[360px]">
          <svg viewBox={`-20 -20 ${W + 40} ${W + 40}`} className="w-full max-w-[620px] h-auto" role="img" aria-label="แผนที่เขตในเมือง">
            <defs>
              <pattern id="rc-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="7" stroke="var(--accent-crimson)" strokeOpacity="0.35" strokeWidth="1.4" />
              </pattern>
              <radialGradient id="rc-core">
                <stop offset="0%" stopColor="var(--accent-crimson)" stopOpacity="0.85" />
                <stop offset="100%" stopColor="var(--accent-crimson)" stopOpacity="0.05" />
              </radialGradient>
            </defs>
            {/* roads */}
            {city.zones.flatMap((z) =>
              z.neighbors
                .filter((n) => n > z.id)
                .map((n) => {
                  const o = city.zones[n];
                  const a = centre(z);
                  const b = centre(o);
                  const ours = camp.zones[z.id].status !== 'enemy' && camp.zones[n].status !== 'enemy';
                  return (
                    <line
                      key={`${z.id}-${n}`}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={ours ? 'var(--text-main)' : 'var(--border-strong)'}
                      strokeWidth={ours ? 3 : 2}
                      strokeDasharray={ours ? undefined : '6 6'}
                    />
                  );
                })
            )}
            {city.zones.map((z) => (
              <District key={z.id} z={z} s={camp.zones[z.id]} on={sel === z.id} open={!zoneBlock(z.id)} onClick={() => setSel(z.id)} />
            ))}
          </svg>
          {camp.won && (
            <div className="absolute inset-x-0 top-6 text-center">
              <div className="tp-display text-[40px]">เมืองถูกยึดคืนแล้ว</div>
              <div className="text-[12px] mt-1" style={{ color: 'var(--text-muted)' }}>
                จบแคมเปญใน {camp.turn} ตา
              </div>
            </div>
          )}
        </div>

        {/* ── side sheet ────────────────────────────────────────────── */}
        <aside className="border-t lg:border-t-0 lg:border-l flex flex-col min-h-0" style={{ borderColor: 'var(--border-hair)' }}>
          <div className="flex-1 min-h-0 overflow-y-auto p-5 flex flex-col gap-4">
            {camp.active && (
              <div className="border p-3" style={{ borderColor: 'var(--accent-amber)' }}>
                <div className="text-[13px]">ภารกิจค้างอยู่: {camp.active.op.name}</div>
                <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                  {camp.active.op.kind === 'defend' ? 'ป้องกันเขต' : 'ยึดเขต'} · เล่นต่อจาก wave ที่เคลียร์ล่าสุด
                </div>
                <Primary
                  onClick={() => {
                    if (engine.resumeCampaignOp()) onLaunched();
                  }}
                >
                  เล่นภารกิจต่อ
                </Primary>
              </div>
            )}
            {contested.length > 0 && (
              <div className="text-[12px] leading-relaxed" style={{ color: 'var(--accent-crimson)' }}>
                {contested.map((z) => `${z.name} ถูกตีกลับ เหลือ ${camp.zones[z.id].deadline} ตา`).join(' / ')}
              </div>
            )}

            {zone && zs ? (
              <ZoneSheet zone={zone} s={zs} block={block} onLaunch={() => launch(zone.id)} />
            ) : (
              <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                แตะเขตบนแผนที่เพื่อดูรายละเอียด เขตที่มีกรอบสว่างคือเขตที่ออกรบได้ตอนนี้
              </p>
            )}

            <div>
              <div className="text-[12px] mb-2" style={{ color: 'var(--text-muted)' }}>
                บันทึกการรบ
              </div>
              <ul className="flex flex-col gap-1.5">
                {camp.log.slice(0, 8).map((l, i) => (
                  <li key={i} className="text-[11.5px] leading-snug" style={{ color: i === 0 ? 'var(--text-main)' : 'var(--text-dim)' }}>
                    {l}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="px-5 py-3 border-t flex items-center justify-between gap-2" style={{ borderColor: 'var(--border-hair)' }}>
            <button
              className="text-[11px]"
              style={{ color: confirmNew ? 'var(--accent-crimson)' : 'var(--text-dim)' }}
              onClick={() => {
                if (!confirmNew) return setConfirmNew(true);
                abandonCampaign();
                newCampaign();
                setConfirmNew(false);
                setSel(null);
                refresh();
              }}
            >
              {confirmNew ? 'กดอีกครั้งเพื่อทิ้งแคมเปญนี้และเริ่มเมืองใหม่' : 'เริ่มเมืองใหม่'}
            </button>
            <span className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
              เมือง #{camp.seed.toString(36)}
            </span>
          </div>
        </aside>
      </div>
    </Frame>
  );
}

function centre(z: Zone) {
  return { x: z.gx * (CELL + GAP) + CELL / 2, y: z.gy * (CELL + GAP) + CELL / 2 };
}

function District({ z, s, on, open, onClick }: { z: Zone; s: ZoneState; on: boolean; open: boolean; onClick: () => void }) {
  const x = z.gx * (CELL + GAP);
  const y = z.gy * (CELL + GAP);
  const ours = s.status === 'player';
  const hive = z.archetype === 'hive';
  const fill = ours ? 'var(--text-main)' : 'var(--bg-card)';
  const ink = ours ? 'var(--accent-ink)' : 'var(--text-main)';
  return (
    <g
      onClick={onClick}
      style={{ cursor: 'pointer' }}
      role="button"
      tabIndex={0}
      aria-label={`${z.name}, ${ours ? 'ยึดแล้ว' : s.status === 'contested' ? 'ถูกตีกลับ' : 'ศัตรู'}`}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onClick()}
      className="rc-district"
    >
      <rect x={x} y={y} width={CELL} height={CELL} fill={fill} />
      {!ours && <rect x={x} y={y} width={CELL} height={CELL} fill="url(#rc-hatch)" />}
      {hive && !ours && <circle cx={x + CELL / 2} cy={y + CELL / 2} r={CELL * 0.48} fill="url(#rc-core)" />}
      {s.status === 'contested' && (
        <rect x={x + 3} y={y + 3} width={CELL - 6} height={CELL - 6} fill="none" stroke="var(--accent-crimson)" strokeWidth="4" className="rc-pulse" />
      )}
      <rect
        x={x - 5}
        y={y - 5}
        width={CELL + 10}
        height={CELL + 10}
        fill="none"
        stroke={on ? 'var(--text-main)' : open ? 'var(--text-muted)' : 'transparent'}
        strokeWidth={on ? 2.5 : 1.2}
        strokeDasharray={on ? undefined : '3 4'}
      />
      <text x={x + 12} y={y + 26} fill={ink} fontSize="15" style={{ fontFamily: 'var(--font-ui)', fontWeight: 500 }}>
        {z.name}
      </text>
      <text x={x + 12} y={y + 44} fill={ink} fillOpacity={0.65} fontSize="11" style={{ fontFamily: 'var(--font-ui)' }}>
        {ARCHETYPES[z.archetype].th}
      </text>
      {z.tier >= 1 && z.tier <= 4 && (
        <text x={x + CELL - 12} y={y + CELL - 14} textAnchor="end" fill={ink} fontSize="30" className="tp-num" style={{ fontFamily: 'var(--font-ui)' }}>
          {z.tier}
        </text>
      )}
      {!ours &&
        z.missions.map((m, k) => {
          const done = s.missionsDone.includes(m);
          const bx = x + 12 + k * 34;
          return (
            <g key={m} opacity={done ? 0.35 : 1}>
              <rect x={bx} y={y + 58} width={30} height={18} fill="none" stroke="var(--text-main)" strokeWidth={1} />
              <text x={bx + 15} y={y + 71} textAnchor="middle" fill="var(--text-main)" fontSize="10" style={{ fontFamily: 'var(--font-ui)', letterSpacing: '0.08em' }}>
                {MISSIONS[m].code}
              </text>
            </g>
          );
        })}
      {z.hazard && (
        <text x={x + 12} y={y + CELL - 16} fill={ours ? ink : 'var(--accent-crimson)'} fontSize="11" style={{ fontFamily: 'var(--font-ui)' }}>
          {HAZARDS[z.hazard].th}
        </text>
      )}
    </g>
  );
}

function ZoneSheet({ zone, s, block, onLaunch }: { zone: Zone; s: ZoneState; block: string | null; onLaunch: () => void }) {
  const a = ARCHETYPES[zone.archetype];
  const defend = s.status === 'contested';
  const waves = defend ? CAMPAIGN_RULES.DEFEND_WAVES : CAMPAIGN_RULES.TIER_WAVES[zone.tier];
  return (
    <div className="flex flex-col gap-3">
      <div>
        <div className="tp-head">{zone.name}</div>
        <div className="text-[12px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
          {a.th}
          {zone.tier >= 1 && zone.tier <= 4 ? ` · ระดับ ${zone.tier}` : ''}
          {zone.hazard ? ` · ${HAZARDS[zone.hazard].th}` : ''}
        </div>
      </div>
      {zone.archetype !== 'lz' && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[12px]">
          <dt style={{ color: 'var(--text-dim)' }}>สถานะ</dt>
          <dd>{s.status === 'player' ? 'ยึดแล้ว' : defend ? `ถูกตีกลับ เหลือ ${s.deadline} ตา` : 'ฝูงผู้ติดเชื้อยึดอยู่'}</dd>
          {s.status !== 'player' && (
            <>
              <dt style={{ color: 'var(--text-dim)' }}>จำนวน wave</dt>
              <dd>
                {waves} wave {defend ? '' : `· บอสรัง${zone.tier >= 4 ? ' Omega Tyrant' : ' Juggernaut'}`}
              </dd>
            </>
          )}
          {s.status === 'player' && (
            <>
              <dt style={{ color: 'var(--text-dim)' }}>ภัยคุกคาม</dt>
              <dd>
                {s.threat}/{CAMPAIGN_RULES.THREAT_COUNTER}
              </dd>
            </>
          )}
        </dl>
      )}
      {zone.missions.length > 0 && s.status !== 'player' && (
        <div>
          <div className="text-[12px] mb-1.5" style={{ color: 'var(--text-muted)' }}>
            ภารกิจย่อย (เล่นได้ช่วงพักระหว่าง wave)
          </div>
          <ul className="flex flex-col gap-2">
            {zone.missions.map((m) => (
              <li key={m} className="text-[12px] leading-snug" style={{ opacity: s.missionsDone.includes(m) ? 0.4 : 1 }}>
                <span>{MISSIONS[m].th}</span>
                {s.missionsDone.includes(m) && <span style={{ color: 'var(--text-dim)' }}> (ทำแล้ว)</span>}
                <div className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
                  {MISSIONS[m].reward}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {zone.archetype === 'lz' ? (
        <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
          ฐานส่งกำลังของเรา ไม่ถูกโจมตี
        </p>
      ) : s.status === 'player' ? null : block ? (
        <p className="text-[12px]" style={{ color: 'var(--text-dim)' }}>
          {block}
        </p>
      ) : (
        <Primary onClick={onLaunch}>{defend ? `ป้องกัน ${zone.name}` : zone.archetype === 'hive' ? 'บุกรังใหญ่' : `บุกยึด ${zone.name}`}</Primary>
      )}
    </div>
  );
}

function Frame({ children, onBack }: { children: ReactNode; onBack: () => void }) {
  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center p-2 sm:p-4 select-none tp-fade" style={{ fontFamily: 'var(--font-ui)', background: 'rgba(4,4,4,0.9)' }}>
      <div
        className="relative w-full max-w-[1180px] h-[96dvh] lg:h-[min(800px,92vh)] flex flex-col overflow-hidden border"
        style={{ borderColor: 'var(--border-strong)', background: 'rgba(5,5,5,0.92)', paddingLeft: 'env(safe-area-inset-left)' }}
      >
        <div className="px-5 pt-4 pb-3 flex items-end justify-between gap-4 border-b" style={{ borderColor: 'var(--border-hair)' }}>
          <div>
            <div className="tp-display text-[44px] leading-none">Reclaim</div>
            <div className="text-[12px] mt-1" style={{ color: 'var(--text-muted)' }}>
              แคมเปญยึดเมืองคืน
            </div>
          </div>
          <button onClick={onBack} className="tp-chip mb-1">
            กลับเมนู (Esc)
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Num({ v, l }: { v: string; l: string }) {
  return (
    <div>
      <div className="tp-num text-[24px] leading-none">{v}</div>
      <div className="text-[11px] mt-1" style={{ color: 'var(--text-dim)' }}>
        {l}
      </div>
    </div>
  );
}

function Primary({ children, onClick }: { children: ReactNode; onClick?: () => void }) {
  return (
    <button
      onClick={onClick}
      className="mt-2 self-start px-6 py-3 text-[13px] tracking-[0.06em] border transition-colors hover:bg-white hover:text-black focus-visible:outline focus-visible:outline-2"
      style={{ borderColor: 'var(--border-strong)' }}
    >
      {children}
    </button>
  );
}
