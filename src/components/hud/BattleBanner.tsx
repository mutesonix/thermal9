import { useEffect, useRef, useState } from 'react';
import type { GameEngine } from '../../game/engine';
import { FRONT_TH } from '../../game/districts';
import type { UISnapshot } from '../../game/types';
import { reducedMotion } from '../motion';
import { opView } from '../SideOps';

interface Banner {
  key: number;
  title: string;
  note: string;
  color?: string;
}
const SHOW_MS = 1900; // same as .tac-banner

/**
 * The big moments of a fight, drawn across the picture for two seconds: the day starts, a mission starts, a
 * boss walks in. It also heats up the edges of the picture when the FOB is hit. Never takes a tap.
 */
export function BattleBanner({ snap, engine, quiet }: { snap: UISnapshot; engine: GameEngine; /** a menu is up */ quiet: boolean }) {
  const [banner, setBanner] = useState<Banner | null>(null);
  const hurt = useRef<HTMLDivElement>(null);
  const fighting = snap.phase === 'COMBAT';
  const boss = snap.activeBoss?.name ?? null;
  const op = snap.sideOp?.id ?? null;
  const was = useRef({ fighting, boss, hp: snap.baseHp, op });
  const lastHurt = useRef(0);

  useEffect(() => {
    const before = was.current;
    was.current = { fighting, boss, hp: snap.baseHp, op };
    if (quiet) return;
    if (fighting && snap.baseHp < before.hp && !op && !reducedMotion() && performance.now() - lastHurt.current > 500) {
      lastHurt.current = performance.now();
      hurt.current?.animate([{ opacity: 0 }, { opacity: 0.85, offset: 0.15 }, { opacity: 0 }], { duration: 480, easing: 'ease-out' });
    }
    const key = performance.now();
    if (boss && boss !== before.boss) setBanner({ key, title: snap.activeBoss!.name, note: snap.activeBoss!.major ? 'บอสใหญ่มาแล้ว' : 'มินิบอสมาแล้ว', color: 'var(--signal-danger)' });
    else if (op && op !== before.op) setBanner({ key, title: opView(snap, op).name, note: 'เริ่มภารกิจ' });
    else if (fighting && !before.fighting && !op) setBanner({ key, title: `วันที่ ${engine.dayLabel(snap.wave)}`, note: `ผู้ติดเชื้อกำลังมา · ${FRONT_TH[engine.dayForecast().front]}` });
    // reacts to these moments only; the rest of the snapshot is read as it is then
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fighting, boss, op, snap.baseHp, quiet]);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), SHOW_MS);
    return () => clearTimeout(t);
  }, [banner]);

  return (
    <>
      <div ref={hurt} className="tac-hurt" />
      {banner && (
        <div key={banner.key} className="tac-banner" style={{ color: banner.color }} role="status">
          <b>{banner.title}</b>
          <span>{banner.note}</span>
        </div>
      )}
    </>
  );
}
