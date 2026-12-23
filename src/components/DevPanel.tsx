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

const THEMES: [string, string][] = [
  ['AUTO', 'AUTO · สุ่มปกติ'],
  ['SWARM', 'SWARM · ฝูงมด WWZ'],
  ['TIDE', 'TIDE · คลื่นซอมบี้เดิน'],
  ['RUNNERS', 'RUNNERS · ฝูงวิ่ง'],
  ['ARMOR', 'ARMOR · เกราะ/โล่'],
  ['BROOD', 'BROOD · ตัวท้อง'],
];

/** one-click wave previews: label, wave, theme */
const PRESETS: [string, number, string][] = [
  ['WWZ SWARM', 12, 'SWARM'],
  ['TIDE W8', 8, 'TIDE'],
  ['STAMPEDE W9', 9, 'RUNNERS'],
  ['ARMOR W11', 11, 'ARMOR'],
  ['JUGGERNAUT W5', 5, 'AUTO'],
  ['TYRANT W10', 10, 'AUTO'],
  ['LATE W25', 25, 'AUTO'],
];

/**
 * Round 24 (Tawan): test console for the admin account (and the local dev server). Everything here
 * acts on the admin's own run / save only. Opened from the DEV button in the top bar or with F9.
 */
export function DevPanel({ engine, snap, onClose }: { engine: GameEngine; snap: UISnapshot; onClose: () => void }) {
  const enemyIds = Object.keys(ENEMIES) as EnemyTypeId[];
  const [enemy, setEnemy] = useState<EnemyTypeId | 'MIX'>('MIX');
  const [count, setCount] = useState(40);
  const [noCd, setNoCd] = useState(engine.devNoCooldown);
  const [theme, setTheme] = useState('AUTO');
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
        <button className={btn} onClick={() => engine.devGive('medkits')}>FILL MEDKITS</button>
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

      <Section title="PROMO / RECORDING · อัดคลิปโปรโมท">
        <button className={`${btn} ${noCd ? 'c2-btn-amber' : ''}`} onClick={() => { engine.setDevNoCooldown(!engine.devNoCooldown); setNoCd(engine.devNoCooldown); }}>
          NO COOLDOWN {noCd ? 'ON' : 'OFF'}
        </button>
        <button className={`${btn} ${god ? 'c2-btn-amber' : ''}`} onClick={() => { engine.devGod = !engine.devGod; setGod(engine.devGod); }}>
          GOD MODE {god ? 'ON' : 'OFF'}
        </button>
      </Section>

      <Section title="SPAWN INFECTED · เสกซอมบี้ (ไหลเข้ามาจากซอย/ปลายถนน)">
        <select className={sel} style={{ borderColor: 'var(--border-strong)' }} value={enemy} onChange={(e) => setEnemy(e.target.value as EnemyTypeId | 'MIX')}>
          <option value="MIX">MIX · HORDE BLEND</option>
          {enemyIds.map((id) => (
            <option key={id} value={id}>
              {id} · {ENEMIES[id].name}
            </option>
          ))}
        </select>
        <input className={`${sel} w-16`} style={{ borderColor: 'var(--border-strong)' }} type="number" min={1} max={500} value={count}
          onChange={(e) => setCount(Math.max(1, Math.min(500, Number(e.target.value) || 1)))} />
        <button className={btn} onClick={() => engine.devSpawn(enemy, count)}>SPAWN</button>
        <button className={btn} onClick={() => engine.devClearEnemies()}>CLEAR FIELD</button>
      </Section>
      <div className="flex flex-wrap gap-1.5 mt-1.5">
        {[50, 150, 300, 500].map((n) => (
          <button key={n} className={btn} onClick={() => engine.devSpawn('MIX', n)}>HORDE {n}</button>
        ))}
      </div>

      <Section title="DAY PREVIEW · ดูตัวอย่างวัน (เริ่มทันที)">
        <input className={`${sel} w-16`} style={{ borderColor: 'var(--border-strong)' }} type="number" min={1} max={60} value={wave}
          onChange={(e) => setWave(Number(e.target.value) || 1)} />
        <select className={sel} style={{ borderColor: 'var(--border-strong)' }} value={theme} onChange={(e) => setTheme(e.target.value)}>
          {THEMES.map(([id, label]) => (
            <option key={id} value={id}>{label}</option>
          ))}
        </select>
        <button className={btn} onClick={() => engine.devPreviewWave(wave, theme)}>PLAY DAY</button>
      </Section>
      <div className="flex flex-wrap gap-1.5 mt-1.5">
        {PRESETS.map(([label, w, t]) => (
          <button key={label} className={btn} onClick={() => { setWave(w); setTheme(t); engine.devPreviewWave(w, t); }}>{label}</button>
        ))}
      </div>

      <Section title="DAY · วัน">
        <button className={btn} onClick={() => engine.devSetWave(wave)} disabled={snap.phase !== 'PREP'}>SET NEXT DAY = {wave}</button>
      </Section>
      <div className="mt-2 text-[10px]" style={{ color: 'var(--text-dim)' }}>
        PLAY DAY ล้างสนามแล้วเริ่มวันนั้นทันที · SET NEXT DAY ใช้ได้ระหว่างพักวัน · กล้อง/อัปเกรดบางอย่างมีผลตั้งแต่ภารกิจถัดไป
      </div>
    </div>
  );
}
