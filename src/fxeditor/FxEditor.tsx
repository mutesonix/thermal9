import { useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine } from '../game/engine';
import { DroneRenderer } from '../render/DroneRenderer';
import type { OpticMode } from '../config/balance';
import {
  DEFAULT_FX,
  type ExplosionVariant,
  type FireKind,
  type FxPresets,
  announceFxFile,
  clearFxOverride,
  filePresetsSnapshot,
  loadFxPresets,
  normalizeFx,
  previewFx,
  readOverride,
  saveFxOverride,
} from '../render/fx/fxPresets';
import { AIR_FIELDS, EXPLOSION_FIELDS, EXPLOSION_VARIANTS, FIRE_FIELDS, FIRE_KINDS, SMOKE_FIELDS, type Field } from './fields';

/**
 * THERMAL-9 FX Editor (fx-editor.html): a separate app, not part of the game UI.
 * The preview is the game's own renderer (same shaders, sensors, ground and lighting), so what you
 * see here is what the game shows. Values are multipliers on the shipped look (1 = unchanged).
 *
 * Saving:
 *  - "บันทึกลงไฟล์เกม" (dev server only): writes public/fx/presets.json, the file every player gets once committed
 *  - "ใช้ในเกม (เบราว์เซอร์นี้)": keeps the values in this browser; any game tab here switches to them live
 *  - Download / load JSON to pass a preset around
 */

type Tab = 'explosion' | 'fire' | 'smoke' | 'air';
const SPOT = { x: -4, z: -14 };
// fires burn off to the side so leftover blast smoke never hides them
const FIRE_SPOT = { x: 9, z: -10 };
const BLAST: Record<ExplosionVariant, { radius: number; heavy: boolean }> = {
  grenade: { radius: 3.6, heavy: false },
  he: { radius: 5.5, heavy: true },
  cluster: { radius: 5.0, heavy: true },
  thermo: { radius: 6.0, heavy: true },
};
const FIRE_R: Record<FireKind, number> = { molotov: 4.2, napalm: 3.4, spread: 1.6 };
const clone = <T,>(o: T): T => JSON.parse(JSON.stringify(o)) as T;

export function FxEditor() {
  const host = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const rendererRef = useRef<DroneRenderer | null>(null);
  const [ready, setReady] = useState(false);
  const [p, setP] = useState<FxPresets>(() => clone(DEFAULT_FX));
  const [saved, setSaved] = useState('');
  const [tab, setTab] = useState<Tab>('explosion');
  const [variant, setVariant] = useState<ExplosionVariant>('he');
  const [fireKind, setFireKind] = useState<FireKind>('molotov');
  const [optic, setOptic] = useState<OpticMode>('nvg');
  const [auto, setAuto] = useState(true);
  const [every, setEvery] = useState(4);
  const [canWriteFile, setCanWriteFile] = useState(false);
  const [hasOverride, setHasOverride] = useState(false);
  const [status, setStatus] = useState('');
  const fireIds = useRef(900000);

  // boot: shared presets, then the game renderer on an empty field
  useEffect(() => {
    let alive = true;
    void loadFxPresets().then((cur) => {
      if (!alive) return;
      setP(cur);
      setSaved(JSON.stringify(cur));
      setHasOverride(!!readOverride());
    });
    fetch('/__fx/save')
      .then((r) => r.ok && r.headers.get('content-type')?.includes('json'))
      .then((ok) => alive && setCanWriteFile(!!ok))
      .catch(() => {});
    const engine = new GameEngine();
    engine.previewOptic('nvg');
    engineRef.current = engine;
    const r = new DroneRenderer(host.current!, engine);
    rendererRef.current = r;
    void r.worldReady.then(() => alive && setReady(true));
    const onResize = () => r.handleResize();
    addEventListener('resize', onResize);
    (window as unknown as Record<string, unknown>).__fxEditor = { engine, renderer: r };
    return () => {
      alive = false;
      removeEventListener('resize', onResize);
      r.dispose();
    };
  }, []);

  // every change previews instantly in this window (the game reads the same live FX object)
  useEffect(() => previewFx(p), [p]);

  useEffect(() => {
    engineRef.current?.previewOptic(optic);
  }, [optic]);

  const detonate = useCallback(
    (v: ExplosionVariant = variant) => {
      const e = engineRef.current;
      if (!e) return;
      const b = BLAST[v];
      e.thermalEvents.push({ type: 'explosion', x: SPOT.x, y: 0.3, z: SPOT.z, radius: b.radius, heavy: b.heavy, variant: v });
    },
    [variant]
  );

  const light = useCallback(
    (k: FireKind = fireKind) => {
      const e = engineRef.current;
      if (!e) return;
      e.fires = e.fires.filter((f) => f.id < 900000);
      e.fires.push({ id: fireIds.current++, x: FIRE_SPOT.x, z: FIRE_SPOT.z, r: FIRE_R[k], life: 12, max: 12, dps: 0, kind: k });
    },
    [fireKind]
  );

  const shoot = useCallback(() => {
    const e = engineRef.current;
    if (!e) return;
    for (let i = 0; i < 6; i++)
      window.setTimeout(() => e.thermalEvents.push({ type: 'muzzle', x: SPOT.x - 3, y: 1.3, z: SPOT.z, yaw: Math.PI / 2, heavy: false }), i * 110);
  }, []);

  // auto-repeat: explosions every N s, fire kept burning, gun bursts on the smoke tab
  useEffect(() => {
    if (!ready || !auto) return;
    const run = () => {
      if (tab === 'explosion') detonate();
      else if (tab === 'fire') light();
      else if (tab === 'air') {
        // a fire next to a blast shows wind, pressure and light at once
        light();
        window.setTimeout(() => detonate(), 1500);
      } else {
        detonate('cluster');
        shoot();
      }
    };
    run();
    const id = window.setInterval(run, (tab === 'fire' || tab === 'air' ? Math.max(every, 10) : every) * 1000);
    return () => window.clearInterval(id);
  }, [ready, auto, every, tab, detonate, light, shoot]);

  // fire tab: clear the preview fire when leaving it
  useEffect(() => {
    const e = engineRef.current;
    if (e && tab !== 'fire' && tab !== 'air') e.fires = e.fires.filter((f) => f.id < 900000);
  }, [tab]);

  const set = <S extends 'explosion' | 'fire'>(section: S, sub: string, key: string, value: number | string) =>
    setP((cur) => {
      const n = clone(cur);
      ((n[section] as unknown as Record<string, Record<string, unknown>>)[sub])[key] = value;
      return n;
    });
  const setFlat = (section: 'smoke' | 'air', key: string, value: number | string) =>
    setP((cur) => {
      const n = clone(cur);
      (n[section] as unknown as Record<string, unknown>)[key] = value;
      return n;
    });

  const flash = (msg: string) => {
    setStatus(msg);
    window.setTimeout(() => setStatus((s) => (s === msg ? '' : s)), 3500);
  };

  const saveFile = async () => {
    try {
      const res = await fetch('/__fx/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
      if (!res.ok) throw new Error(await res.text());
      announceFxFile(p);
      clearFxOverride(); // the file is now the truth; drop this browser's test values
      setHasOverride(false);
      setSaved(JSON.stringify(p));
      flash('บันทึกลง public/fx/presets.json แล้ว · เกมที่เปิดอยู่เปลี่ยนตามทันที');
    } catch (err) {
      flash('บันทึกไฟล์ไม่ได้: ' + String(err));
    }
  };

  const saveBrowser = () => {
    saveFxOverride(p);
    setHasOverride(true);
    setSaved(JSON.stringify(p));
    flash('ใช้ค่านี้ในเกมบนเบราว์เซอร์นี้แล้ว · แท็บเกมที่เปิดอยู่เปลี่ยนตามทันที');
  };

  const dropBrowser = () => {
    clearFxOverride();
    setHasOverride(false);
    const f = filePresetsSnapshot();
    setP(f);
    setSaved(JSON.stringify(f));
    flash('ล้างค่าทดสอบแล้ว · กลับไปใช้ค่าจากไฟล์เกม');
  };

  const download = () => {
    const blob = new Blob([JSON.stringify(p, null, 2) + '\n'], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'presets.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const upload = (file: File) => {
    void file.text().then((t) => {
      try {
        setP(normalizeFx(JSON.parse(t)));
        flash('โหลด ' + file.name + ' แล้ว (ยังไม่ได้บันทึก)');
      } catch {
        flash('ไฟล์ JSON ไม่ถูกต้อง');
      }
    });
  };

  const resetSection = () => {
    setP((cur) => {
      const n = clone(cur);
      if (tab === 'explosion') n.explosion[variant] = clone(DEFAULT_FX.explosion[variant]);
      else if (tab === 'fire') n.fire[fireKind] = clone(DEFAULT_FX.fire[fireKind]);
      else if (tab === 'air') n.air = clone(DEFAULT_FX.air);
      else n.smoke = clone(DEFAULT_FX.smoke);
      return n;
    });
  };

  const dirty = saved !== '' && saved !== JSON.stringify(p);

  return (
    <div className="fxe">
      <style>{CSS}</style>
      <aside className="fxe-panel">
        <header>
          <div className="fxe-title">THERMAL-9 · FX EDITOR</div>
          <div className="fxe-sub">ระเบิด · ไฟ · ควัน — ค่า 1.00 = แบบที่เกมใช้อยู่</div>
        </header>

        <nav className="fxe-tabs">
          {(['explosion', 'fire', 'smoke', 'air'] as Tab[]).map((t) => (
            <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
              {t === 'explosion' ? 'ระเบิด' : t === 'fire' ? 'ไฟ' : t === 'smoke' ? 'ควัน' : 'ลม · แสง'}
            </button>
          ))}
        </nav>

        {tab === 'explosion' && (
          <select value={variant} onChange={(e) => setVariant(e.target.value as ExplosionVariant)}>
            {EXPLOSION_VARIANTS.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        )}
        {tab === 'fire' && (
          <select value={fireKind} onChange={(e) => setFireKind(e.target.value as FireKind)}>
            {FIRE_KINDS.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        )}

        <div className="fxe-fields">
          {tab === 'explosion' &&
            EXPLOSION_FIELDS.map((f) => (
              <FieldRow key={f.key} f={f} value={p.explosion[variant][f.key]} def={DEFAULT_FX.explosion[variant][f.key]} onChange={(v) => set('explosion', variant, f.key, v)} />
            ))}
          {tab === 'fire' &&
            FIRE_FIELDS.map((f) => (
              <FieldRow key={f.key} f={f} value={p.fire[fireKind][f.key]} def={DEFAULT_FX.fire[fireKind][f.key]} onChange={(v) => set('fire', fireKind, f.key, v)} />
            ))}
          {tab === 'smoke' &&
            SMOKE_FIELDS.map((f) => <FieldRow key={f.key} f={f} value={p.smoke[f.key]} def={DEFAULT_FX.smoke[f.key]} onChange={(v) => setFlat('smoke', f.key, v)} />)}
          {tab === 'air' && AIR_FIELDS.map((f) => <FieldRow key={f.key} f={f} value={p.air[f.key]} def={DEFAULT_FX.air[f.key]} onChange={(v) => setFlat('air', f.key, v)} />)}
        </div>
        <button className="fxe-ghost" onClick={resetSection}>
          คืนค่าเดิมของหมวดนี้
        </button>

        <footer className="fxe-save">
          <div className="fxe-state">
            {dirty ? <span className="warn">● ยังไม่ได้บันทึก</span> : <span className="ok">● บันทึกแล้ว</span>}
            {hasOverride && <span className="warn"> · เบราว์เซอร์นี้ใช้ค่าทดสอบอยู่</span>}
          </div>
          <button className="fxe-primary" disabled={!canWriteFile} onClick={saveFile} title={canWriteFile ? '' : 'ใช้ได้เมื่อเปิดผ่าน dev server (START_FX_EDITOR.bat)'}>
            บันทึกลงไฟล์เกม (presets.json)
          </button>
          {!canWriteFile && <div className="fxe-note">บันทึกลงไฟล์ได้เมื่อเปิดจากเครื่อง (START_FX_EDITOR.bat) · บนเว็บใช้ปุ่มด้านล่างหรือดาวน์โหลด JSON</div>}
          <button onClick={saveBrowser}>ใช้ในเกม (เบราว์เซอร์นี้)</button>
          <div className="fxe-row">
            <button onClick={download}>ดาวน์โหลด JSON</button>
            <label className="fxe-file">
              โหลด JSON
              <input type="file" accept="application/json,.json" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            </label>
          </div>
          {hasOverride && (
            <button className="fxe-ghost" onClick={dropBrowser}>
              ล้างค่าทดสอบ (กลับไปใช้ไฟล์เกม)
            </button>
          )}
          {status && <div className="fxe-status">{status}</div>}
        </footer>
      </aside>

      <main className="fxe-view">
        <div ref={host} className="fxe-canvas" />
        {!ready && <div className="fxe-loading">กำลังโหลดฉากจากตัวเกม…</div>}
        <div className="fxe-bar">
          {(['whot', 'bhot', 'nvg', 'cctv'] as OpticMode[]).map((o) => (
            <button key={o} className={optic === o ? 'on' : ''} onClick={() => setOptic(o)}>
              {o.toUpperCase()}
            </button>
          ))}
          <span className="sep" />
          {(tab === 'explosion' || tab === 'air') && <button onClick={() => detonate()}>💥 ระเบิด</button>}
          {(tab === 'fire' || tab === 'air') && <button onClick={() => light()}>🔥 จุดไฟ</button>}
          {tab === 'smoke' && (
            <>
              <button onClick={() => detonate('cluster')}>💥 สะเก็ด</button>
              <button onClick={shoot}>ยิงปืน</button>
            </>
          )}
          <label>
            <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> เล่นซ้ำทุก
          </label>
          <input type="number" min={1} max={30} value={every} onChange={(e) => setEvery(Math.max(1, Number(e.target.value) || 4))} />
          <span>วิ</span>
          <span className="sep" />
          <button onClick={() => rendererRef.current?.resetCamera()}>รีเซ็ตกล้อง</button>
        </div>
        <div className="fxe-hint">ลากเพื่อหมุนกล้อง · ล้อเมาส์ซูม — ฉาก แสง และเซนเซอร์เหมือนในเกมจริง</div>
      </main>
    </div>
  );
}

function FieldRow<T>({ f, value, def, onChange }: { f: Field<T>; value: unknown; def: unknown; onChange: (v: number | string) => void }) {
  if (f.color) {
    return (
      <div className="fxe-field">
        <span className="lbl">{f.label}</span>
        <input type="color" value={String(value)} onChange={(e) => onChange(e.target.value)} />
        <button className="mini" title="ค่าเดิม" onClick={() => onChange(String(def))} disabled={value === def}>
          ↺
        </button>
      </div>
    );
  }
  const v = Number(value);
  return (
    <div className="fxe-field">
      <span className="lbl" title={f.hint}>
        {f.label}
      </span>
      <input type="range" min={f.min ?? 0} max={f.max ?? 3} step={f.step ?? 0.05} value={v} onChange={(e) => onChange(Number(e.target.value))} onDoubleClick={() => onChange(Number(def))} />
      <input className="num" type="number" step={f.step ?? 0.05} value={Number(v.toFixed(2))} onChange={(e) => Number.isFinite(Number(e.target.value)) && onChange(Number(e.target.value))} />
      <button className="mini" title="ค่าเดิม" onClick={() => onChange(Number(def))} disabled={v === def}>
        ↺
      </button>
    </div>
  );
}

const CSS = `
.fxe{position:fixed;inset:0;display:flex;font-family:'MiSans Thai',system-ui,sans-serif;color:#d8e0d4;background:#050505;font-size:13px}
.fxe-panel{width:360px;flex:none;display:flex;flex-direction:column;gap:10px;padding:14px;background:#0c0f0c;border-right:1px solid #1f2a1f;overflow-y:auto}
.fxe-title{font-weight:700;letter-spacing:.12em;color:#9fe29a}
.fxe-sub{opacity:.6;font-size:12px;margin-top:2px}
.fxe-tabs{display:flex;gap:4px}
.fxe button,.fxe select,.fxe .fxe-file{background:#161c16;color:#d8e0d4;border:1px solid #2b382b;border-radius:4px;padding:6px 10px;font:inherit;cursor:pointer}
.fxe button:hover:not(:disabled),.fxe .fxe-file:hover{border-color:#5d8a5a}
.fxe button:disabled{opacity:.35;cursor:default}
.fxe button.on{background:#2a4a28;border-color:#6fb06a;color:#fff}
.fxe-tabs button{flex:1}
.fxe-fields{display:flex;flex-direction:column;gap:6px}
.fxe-field{display:grid;grid-template-columns:1fr 110px 54px 26px;align-items:center;gap:6px}
.fxe-field .lbl{font-size:12px;line-height:1.2}
.fxe-field input[type=range]{width:100%;accent-color:#7fd07a}
.fxe-field input[type=color]{grid-column:2 / 4;width:100%;height:24px;background:none;border:1px solid #2b382b;border-radius:4px;padding:0}
.fxe .num{width:54px;background:#0a0d0a;color:#d8e0d4;border:1px solid #2b382b;border-radius:4px;padding:3px 4px;font:inherit;font-size:12px}
.fxe .mini{padding:2px 0;width:26px}
.fxe-ghost{background:transparent!important;opacity:.8}
.fxe-save{margin-top:auto;display:flex;flex-direction:column;gap:6px;border-top:1px solid #1f2a1f;padding-top:10px}
.fxe-primary{background:#2a4a28!important;border-color:#6fb06a!important;color:#fff!important;font-weight:600}
.fxe-row{display:flex;gap:6px}.fxe-row>*{flex:1;text-align:center}
.fxe-file input{display:none}
.fxe-note{font-size:11px;opacity:.55}
.fxe-state .ok{color:#7fd07a}.fxe-state .warn{color:#f0b24a}
.fxe-status{font-size:12px;color:#9fe29a}
.fxe-view{position:relative;flex:1;min-width:0}
.fxe-canvas{position:absolute;inset:0}
.fxe-loading{position:absolute;inset:0;display:grid;place-items:center;background:#050505;color:#9fe29a;letter-spacing:.1em}
.fxe-bar{position:absolute;left:12px;right:12px;top:12px;display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:8px;background:rgba(8,10,8,.82);border:1px solid #1f2a1f;border-radius:6px}
.fxe-bar .sep{width:1px;height:20px;background:#2b382b;margin:0 4px}
.fxe-bar input[type=number]{width:46px;background:#0a0d0a;color:#d8e0d4;border:1px solid #2b382b;border-radius:4px;padding:4px;font:inherit}
.fxe-hint{position:absolute;left:12px;bottom:10px;font-size:11px;opacity:.55}
`;
