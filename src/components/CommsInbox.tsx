import { useEffect, useMemo, useState } from 'react';
import { getCampaign, getCity, rankIndex } from '../game/campaign';
import { SPEAKER_META, allScenes, isSeen, markSeen, type StoryScene } from '../game/story';
import { StoryPortrait } from './StoryScene';

type CommsTab = 'inbox' | 'intel' | 'archive';

function isUnlockedMail(scene: StoryScene): boolean {
  const c = getCampaign();
  if (!c) return false;
  const t = scene.trigger;
  if (t.kind === 'rank') return t.index <= Math.max(c.rankPaid, rankIndex(c.xp));
  if (t.kind === 'firstCapture') {
    const city = getCity();
    return !!city?.zones.some((z) => z.archetype === t.archetype && c.zones[z.id]?.everCaptured);
  }
  return false;
}

/**
 * FOB Comms & Intel Terminal (S4):
 * - INBOX: Dir. Pakorn rank messages + district first-capture radio logs
 * - INTEL: Dr. Pim (SOURCE) Headwater encrypted leaks (1..5)
 * - ARCHIVE: Replay any seen story cutscene/dialogue
 */
export function CommsInbox({
  onClose,
  onPlayScene,
}: {
  onClose: () => void;
  onPlayScene: (scene: StoryScene) => void;
}) {
  const camp = getCampaign();
  const scenes = allScenes();
  const [tab, setTab] = useState<CommsTab>('inbox');
  const [, setSeenTick] = useState(0);

  const inboxScenes = useMemo(() => scenes.filter(isUnlockedMail), [scenes]);
  const intelScenes = useMemo(
    () =>
      scenes
        .filter((s) => s.trigger.kind === 'intel')
        .sort((a, b) => (a.trigger.kind === 'intel' && b.trigger.kind === 'intel' ? a.trigger.count - b.trigger.count : 0)),
    [scenes],
  );
  const archiveScenes = useMemo(() => scenes.filter((s) => isSeen(s.id, camp)), [scenes, camp]);

  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const unread = inboxScenes.find((s) => !isSeen(s.id, camp));
    return (unread ?? inboxScenes[0] ?? intelScenes[0])?.id ?? null;
  });

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  const intelCount = camp?.intelFound ?? 0;
  const listForTab = tab === 'inbox' ? inboxScenes : tab === 'intel' ? intelScenes : archiveScenes;
  const selected = listForTab.find((s) => s.id === selectedId) ?? listForTab[0] ?? null;

  const isItemUnlocked = (scene: StoryScene): boolean => {
    if (scene.trigger.kind !== 'intel') return true;
    return intelCount >= scene.trigger.count;
  };

  const selectItem = (scene: StoryScene) => {
    setSelectedId(scene.id);
    if (isItemUnlocked(scene) && !isSeen(scene.id, camp)) {
      markSeen(scene.id);
      setSeenTick((t) => t + 1);
    }
  };

  const unreadInbox = inboxScenes.filter((s) => !isSeen(s.id, camp)).length;
  const unreadIntel = intelScenes.filter((s) => isItemUnlocked(s) && !isSeen(s.id, camp)).length;

  return (
    <div className="fixed inset-0 z-[90] bg-[#040507] flex flex-col select-none" style={{ fontFamily: 'var(--font-ui)' }}>
      <div className="sensor-overlay absolute inset-0 pointer-events-none" />

      {/* Top header */}
      <div className="relative px-5 sm:px-8 py-4 border-b flex flex-wrap items-center justify-between gap-3" style={{ borderColor: 'var(--border-hair)' }}>
        <div>
          <div className="tp-label" style={{ color: 'var(--signal-amber)' }}>
            FOB ANCHOR // COMMS &amp; INTEL TERMINAL
          </div>
          <h2 className="tp-display text-[30px] sm:text-[36px] leading-none mt-0.5">ศูนย์สื่อสารและข่าวกรอง</h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="tp-chip font-mono">INTEL {Math.min(5, intelCount)}/5</span>
          <button type="button" className="tp-chip" onClick={onClose}>
            ESC · BACK
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="relative px-5 sm:px-8 py-2.5 border-b flex flex-wrap gap-2" style={{ borderColor: 'var(--border-hair)' }}>
        <button
          type="button"
          data-on={tab === 'inbox'}
          onClick={() => setTab('inbox')}
          className="tp-chip"
        >
          INBOX · ข้อความ ({inboxScenes.length}){unreadInbox > 0 ? ` · NEW ${unreadInbox}` : ''}
        </button>
        <button
          type="button"
          data-on={tab === 'intel'}
          onClick={() => setTab('intel')}
          className="tp-chip"
        >
          INTEL · แฟ้มต้นน้ำ ({Math.min(intelCount, intelScenes.length)}/{intelScenes.length}){unreadIntel > 0 ? ` · NEW ${unreadIntel}` : ''}
        </button>
        <button
          type="button"
          data-on={tab === 'archive'}
          onClick={() => setTab('archive')}
          className="tp-chip"
        >
          ARCHIVE · ย้อนดูฉาก ({archiveScenes.length})
        </button>
      </div>

      {/* Main split pane */}
      <div className="relative flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[340px_1fr] overflow-hidden">
        {/* Left list */}
        <div className="border-b md:border-b-0 md:border-r overflow-y-auto aaa-scroll p-3 space-y-2" style={{ borderColor: 'var(--border-hair)' }}>
          {listForTab.length === 0 ? (
            <div className="p-4 border text-[12px]" style={{ borderColor: 'var(--border-hair)', color: 'var(--text-dim)' }}>
              {tab === 'inbox'
                ? 'ยังไม่มีข้อความเข้า — เลื่อนยศหรือยึดเขตเพื่อรับรายงาน'
                : 'ยังไม่มีฉากที่บันทึกไว้'}
            </div>
          ) : (
            listForTab.map((scene) => {
              const unlocked = isItemUnlocked(scene);
              const unread = unlocked && !isSeen(scene.id, camp);
              const firstSpeaker = scene.lines[0]?.speaker ?? 'narrator';
              const meta = SPEAKER_META[firstSpeaker];
              const active = selected?.id === scene.id;
              return (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => selectItem(scene)}
                  className="w-full text-left p-3 border transition-colors"
                  style={{
                    borderColor: active ? 'var(--signal-amber)' : 'var(--border-hair)',
                    background: active ? 'rgba(232,163,61,0.1)' : 'rgba(10,12,16,0.85)',
                    opacity: unlocked ? 1 : 0.55,
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                    <span style={{ color: unlocked ? meta.accent : 'var(--text-dim)' }}>
                      {unlocked ? `${meta.code} · ${meta.name}` : 'ENCRYPTED FILE'}
                    </span>
                    {unread && (
                      <span className="px-1.5 py-0.5 text-[9px]" style={{ background: 'var(--signal-amber)', color: '#000' }}>
                        NEW
                      </span>
                    )}
                    {!unlocked && <span style={{ color: 'var(--text-dim)' }}>LOCKED</span>}
                  </div>
                  <div className="text-[13px] mt-1 font-medium" style={{ color: 'var(--text-main)' }}>
                    {unlocked ? scene.subject ?? scene.id : `แฟ้มข่าวกรอง #${scene.trigger.kind === 'intel' ? scene.trigger.count : '?'}`}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right reader */}
        <div className="overflow-y-auto aaa-scroll p-5 sm:p-8">
          {!selected ? (
            <div className="text-[13px]" style={{ color: 'var(--text-dim)' }}>
              เลือกรายการทางซ้ายเพื่อเปิดอ่าน
            </div>
          ) : !isItemUnlocked(selected) ? (
            <div className="max-w-xl border p-6" style={{ borderColor: 'var(--border-hair)', background: 'rgba(10,12,16,0.9)' }}>
              <div className="tp-label" style={{ color: 'var(--accent-crimson)' }}>
                ENCRYPTED TRANSMISSION
              </div>
              <h3 className="text-[20px] mt-1 font-semibold">ข้อมูลยังถูกเข้ารหัส</h3>
              <p className="text-[13px] mt-2" style={{ color: 'var(--text-muted)' }}>
                ทำภารกิจเก็บข่าวกรอง (Intel) ในเขตเมืองให้สำเร็จเพื่อถอดรหัสแฟ้มลับจาก ดร.พิม (SOURCE)
              </p>
            </div>
          ) : (
            <div className="max-w-2xl space-y-4">
              <div className="border-b pb-4 flex flex-wrap items-center justify-between gap-3" style={{ borderColor: 'var(--border-hair)' }}>
                <div>
                  <div className="font-mono text-[10.5px] tracking-[0.16em]" style={{ color: 'var(--signal-amber)' }}>
                    {selected.trigger.kind.toUpperCase()} // {selected.id.toUpperCase()}
                  </div>
                  <h3 className="text-[22px] sm:text-[26px] font-semibold mt-1">{selected.subject ?? selected.id}</h3>
                </div>
                <button type="button" className="aaa-btn-amber px-3.5 py-2 text-[11px] tracking-[0.14em]" onClick={() => onPlayScene(selected)}>
                  REPLAY SCENE ▶
                </button>
              </div>

              <div className="space-y-3">
                {selected.lines.map((l, idx) => {
                  const meta = SPEAKER_META[l.speaker];
                  return (
                    <div key={idx} className="border p-4 flex items-start gap-4" style={{ borderColor: 'var(--border-hair)', background: 'rgba(10,12,16,0.88)' }}>
                      <StoryPortrait speaker={l.speaker} mood={l.mood} size={64} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="text-[14px] font-semibold" style={{ color: meta.accent }}>
                            {meta.name}
                          </span>
                          <span className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
                            {meta.role}
                          </span>
                        </div>
                        <p className="text-[14px] sm:text-[15px] leading-relaxed mt-1.5" style={{ color: 'var(--text-main)' }}>
                          {l.th}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
