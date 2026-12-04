import { useState } from 'react';
import { ENEMIES, WEAPONS, type EnemyTypeId } from '../config/balance';
import type { GameEngine } from '../game/engine';
import type { UISnapshot } from '../game/types';

// declared outside the panel so inputs inside keep focus while typing
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-t pt-2.5 mt-2.5" style={{ borderColor: 'var(--border-hair)' }}>
      <div className="tp-label mb-2">{title}</div>
      <div className="flex flex-wrap gap-1.5 items-center">{children}</div>
    </div>
  );
}

/**
 * Round 24 (Tawan): test console for the admin account (and the local dev server). Everything here
 * acts on the admin's own run / save only. Opened from the DEV button in the top bar or with F9.
 */
export function DevPanel({ engine, snap, onClose }: { engine: GameEngine; snap: UISnapshot; onClose: () => void }) {
  const enemyIds = Object.keys(ENEMIES) as EnemyTypeId[];
  const [enemy, setEnemy] = useState<EnemyTypeId>(enemyIds[0]);
  const [count, setCount] = useState(5);
  const [weapon, setWeapon] = useState(WEAPONS[0].id);
  const [mk, setMk] = useState<1 | 2 | 3>(1);
  const [wave, setWave] = useState(snap.wave);
  const [god, setGod] = useState(engine.devGod);

  const btn = 'c2-btn px-2.5 py-1.5 text-[11px] tracking-[0.08em]';
  const sel = 'bg-black border px-2 py-1.5 text-[11px]';

  return (
    <div className="fixed right-3 top-16 z-[95] w-[360px] max-w-[calc(100vw-24px)] max-h-[calc(100dvh-90px)] overflow-y-auto p-3 border"
      style={{ background: 'rgba(6,6,6,0.96)', borderColor: 'var(--border-strong)', fontFamily: 'var(--font-ui)' }}>
      <div className="flex items-center justify-between">
        <div>
          <div className="tp-head">DEV / ADMIN TOOLS</div>
          <div className="tp-label">เครื่องมือทดสอบ · มีผลกับเซฟของ admin เท่านั้น</div>
        </div>
        <button className={btn} onClick={onClose}>CLOSE</button>
      </div>

      <Section title="RESOURCES · ทรัพยากร">
        <button className={btn} onClick={() => engine.devGive('salvage')}>+1000 SALVAGE</button>
        <button className={btn} onClick={() => engine.devGive('parts')}>+10 PARTS</button>
        <button className={btn} onClick={() => engine.devGive('medals')}>+10 ★ MEDALS</button>
        <button className={btn} onClick={() => engine.devGive('ammo')}>FILL AMMO</button>
        <button className={btn} onClick={() => engine.devGive('grenades')}>+5 EACH GRENADE</button>
      </Section>

      <Section title="UNLOCK · ปลดล็อก">
        <button className={btn} onClick={() => engine.devMaxUpgrades()}>ALL UPGRADES + CAMERAS</button>
        <button className={btn} onClick={() => engine.devGiveAllAttachments()}>ALL ATTACHMENTS</button>
        <button className={btn} onClick={() => engine.devResetSideOps()}>RESET SIDE OPS</button>
      </Section>

      <Section title="GIVE WEAPON · เพิ่มปืนเข้าคลัง">
        <select className={sel} style={{ borderColor: 'var(--border-strong)' }} value={weapon} onChange={(e) => setWeapon(e.target.value)}>
          {WEAPONS.map((w) => (
            <option key={w.id} value={w.id}>
              {w.category} · {w.name}
            </option>
          ))}
        </select>
        <select className={sel} style={{ borderColor: 'var(--border-strong)' }} value={mk} onChange={(e) => setMk(Number(e.target.value) as 1 | 2 | 3)}>
          <option value={1}>MK.I</option>
          <option value={2}>MK.II</option>
          <option value={3}>MK.III</option>
        </select>
        <button className={btn} onClick={() => engine.devGiveWeapon(weapon, mk)}>GIVE</button>
      </Section>

      <Section title="SPAWN INFECTED · เสกซอมบี้">
        <select className={sel} style={{ borderColor: 'var(--border-strong)' }} value={enemy} onChange={(e) => setEnemy(e.target.value as EnemyTypeId)}>
          {enemyIds.map((id) => (
            <option key={id} value={id}>
              {id} · {ENEMIES[id].name}
            </option>
          ))}
        </select>
        <input className={`${sel} w-14`} style={{ borderColor: 'var(--border-strong)' }} type="number" min={1} max={60} value={count}
          onChange={(e) => setCount(Math.max(1, Math.min(60, Number(e.target.value) || 1)))} />
        <button className={btn} onClick={() => engine.devSpawn(enemy, count)}>SPAWN</button>
        <button className={btn} onClick={() => engine.devClearEnemies()}>CLEAR FIELD</button>
      </Section>

      <Section title="WAVE · เวฟ">
        <input className={`${sel} w-16`} style={{ borderColor: 'var(--border-strong)' }} type="number" min={1} max={60} value={wave}
          onChange={(e) => setWave(Number(e.target.value) || 1)} />
        <button className={btn} onClick={() => engine.devSetWave(wave)} disabled={snap.phase !== 'PREP'}>SET NEXT WAVE</button>
        <button className={`${btn} ${god ? 'c2-btn-amber' : ''}`} onClick={() => { engine.devGod = !engine.devGod; setGod(engine.devGod); }}>
          GOD MODE {god ? 'ON' : 'OFF'}
        </button>
      </Section>
      <div className="mt-2 text-[10px]" style={{ color: 'var(--text-dim)' }}>
        SET NEXT WAVE ใช้ได้ระหว่างพัก wave · กล้อง/อัปเกรดบางอย่างมีผลตั้งแต่ภารกิจถัดไป
      </div>
    </div>
  );
}
