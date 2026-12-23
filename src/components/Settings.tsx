import { useState, type ReactNode } from 'react';
import { Icon, type IconName } from '../art/uiIcons';
import { setFullscreen, setWindowSize, useDisplay } from '../display';
import { SoundEngine, type VolumeChannel, type VolumeSettings } from '../game/audio';
import type { GameEngine } from '../game/engine';
import type { UISnapshot } from '../game/types';
import { setDepthOfField, useDepthOfField } from '../lens';
import { HAIR, TacBar, TacFrame, TacPick, useEsc } from './Tac';

const CHANNELS: { id: VolumeChannel; en: string; th: string }[] = [
  { id: 'master', en: 'Master', th: 'เสียงรวม' },
  { id: 'sfx', en: 'SFX', th: 'เสียงปืนและเอฟเฟกต์' },
  { id: 'music', en: 'Soundtrack', th: 'เพลง' },
];

/**
 * Every setting of the game, one list for both places that show it (front-end hub and in-game menu).
 * Volumes live in SoundEngine (localStorage), display in display.ts, depth of field in lens.ts.
 */
export function SettingsList({ snap, engine }: { snap: UISnapshot; engine: GameEngine }) {
  const d = useDisplay();
  const dof = useDepthOfField();
  const [vol, setVol] = useState<VolumeSettings>(() => SoundEngine.getVolumes());
  const setVolume = (ch: VolumeChannel, v: number) => {
    SoundEngine.init(); // the slider drag is a user gesture: unlock audio so the change is heard
    SoundEngine.setVolume(ch, v);
    setVol(SoundEngine.getVolumes());
  };
  const size = d.maximized ? 'max' : d.size ? `${d.size.width}x${d.size.height}` : '';
  return (
    <div>
      <Group title="ภาพ">
        <Row icon="flame" th="กล้องความร้อน">
          <TacPick label="กล้องความร้อน" value={snap.playerOptic as string} onPick={(m) => engine.setOptic(m as 'whot' | 'bhot')} items={[{ id: 'whot', label: 'ร้อนเป็นขาว' }, { id: 'bhot', label: 'ร้อนเป็นดำ' }]} />
        </Row>
        <Row icon="drone" th="คุณภาพภาพ">
          <TacPick label="คุณภาพภาพ" value={snap.quality as string} onPick={(q) => snap.quality !== q && engine.toggleQuality()} items={[{ id: 'HIGH', label: 'สูง' }, { id: 'LOW', label: 'ประหยัด' }]} />
        </Row>
        <Row icon="slot-optic" th="ชัดตื้นแบบหนัง" note="ใช้ได้เมื่อคุณภาพภาพสูง">
          <OnOff label="ชัดตื้นแบบหนัง" on={dof} set={setDepthOfField} />
        </Row>
        {d.supported && (
          <Row icon="screen" th="เต็มจอ" note="F11">
            <OnOff label="เต็มจอ" on={d.fullscreen} set={(v) => void setFullscreen(v)} />
          </Row>
        )}
        {d.desktop && !d.fullscreen && (
          <Row icon="screen" th="ขนาดหน้าต่าง">
            <TacPick
              label="ขนาดหน้าต่าง"
              value={size}
              onPick={(id) => {
                const p = d.presets.find((x) => `${x.width}x${x.height}` === id);
                void setWindowSize(p ?? 'max');
              }}
              items={[...d.presets.map((p) => ({ id: `${p.width}x${p.height}`, label: `${p.width}×${p.height}` })), { id: 'max', label: 'ใหญ่สุด' }]}
            />
          </Row>
        )}
      </Group>
      <Group title="เสียง">
        <Row icon="sound" th="เสียง">
          <OnOff label="เสียง" on={!snap.muted} set={(v) => v === snap.muted && engine.toggleMute()} />
        </Row>
        {CHANNELS.map((c) => {
          const pct = Math.round(vol[c.id] * 100);
          return (
            <Row key={c.id} icon={c.id === 'music' ? 'film' : c.id === 'sfx' ? 'gun' : 'sound'} th={c.th}>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={pct}
                aria-label={`${c.en} volume`}
                className="tp-range w-[130px] sm:w-[200px] shrink-0"
                onChange={(e) => setVolume(c.id, Number(e.target.value) / 100)}
                onPointerUp={() => c.id === 'sfx' && SoundEngine.previewSfx()}
                onKeyUp={() => c.id === 'sfx' && SoundEngine.previewSfx()}
              />
              <span className="w-8 text-right text-[13px] tabular-nums" style={{ color: pct ? undefined : 'var(--text-dim)' }}>
                {pct}
              </span>
            </Row>
          );
        })}
      </Group>
    </div>
  );
}

/** the settings as a pad of their own (front-end hub) */
export function SettingsPanel({ snap, engine, onClose }: { snap: UISnapshot; engine: GameEngine; onClose: () => void }) {
  useEsc(onClose);
  return (
    <TacFrame size="md" z={90} label="ตั้งค่า" onDismiss={onClose}>
      <TacBar back="กลับ" onBack={onClose} title="Settings" sub="ตั้งค่า" />
      <div className="flex-1 min-h-0 overflow-y-auto aaa-scroll px-4 sm:px-5 py-3">
        <SettingsList snap={snap} engine={engine} />
      </div>
    </TacFrame>
  );
}

function OnOff({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  return <TacPick label={label} value={on ? 'on' : 'off'} onPick={(v) => (v === 'on') !== on && set(v === 'on')} items={[{ id: 'on', label: 'เปิด' }, { id: 'off', label: 'ปิด' }]} />;
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-4 last:mb-0">
      <div className="text-[12.5px] pb-1.5" style={{ color: 'var(--signal-amber)' }}>
        {title}
      </div>
      {children}
    </section>
  );
}

function Row({ icon, th, note, children }: { icon: IconName; th: string; note?: string; children: ReactNode }) {
  return (
    <div className="border-t min-h-[52px] py-2 flex items-center gap-3" style={HAIR}>
      <Icon name={icon} size={20} strokeWidth={1.4} color="var(--text-muted)" />
      <span className="flex-1 min-w-0 text-[14px] leading-tight">
        {th}
        {note && (
          <span className="block text-[11.5px] mt-0.5" style={{ color: 'var(--text-dim)' }}>
            {note}
          </span>
        )}
      </span>
      <span className="flex items-center gap-2.5 shrink-0 max-w-[62%] justify-end">{children}</span>
    </div>
  );
}
