import { useMemo, useState } from 'react';
import { Icon } from '../art/uiIcons';
import { getCampaign, getCity, rankIndex } from '../game/campaign';
import { SPEAKER_META, allScenes, isSeen, markSeen, type StoryScene } from '../game/story';
import { StoryPortrait } from './StoryScene';
import { EvidenceCard } from './EvidenceCard';
import { evidenceFor } from '../game/evidence';
import { AMBER, HAIR, TacAlt, TacBar, TacEmpty, TacFrame, TacHead, TacRail, TacRes, useEsc } from './Tac';
import { GlideMark } from './motion';

type CommsTab = 'inbox' | 'intel' | 'archive';

function isUnlockedMail(scene: StoryScene): boolean {
  const c = getCampaign();
  if (!c) return false;
  const t = scene.trigger;
  if (t.kind === 'rank') return t.index <= Math.max(c.rankPaid, rankIndex(c.xp));
  if (t.kind === 'spear') return c.guns?.spear === true;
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
  scenePlaying,
}: {
  onClose: () => void;
  onPlayScene: (scene: StoryScene) => void;
  /** a scene is on top: ESC belongs to it */
  scenePlaying: boolean;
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

  useEsc(onClose, !scenePlaying);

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
    <TacFrame z={90} label="ศูนย์สื่อสาร">
      <TacBar back="กลับ" onBack={onClose} title="Comms" sub="ข้อความและข่าวกรอง">
        <TacRes icon="codex" value={`${Math.min(intelScenes.length, intelCount)}/${intelScenes.length}`} label="แฟ้มลับ" />
      </TacBar>
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row short:flex-row">
        <TacRail
          label="กล่องข้อความ"
          value={tab}
          onPick={setTab}
          items={[
            { id: 'inbox', icon: 'mail', th: 'ข้อความ', en: 'Inbox', badge: unreadInbox || inboxScenes.length, alert: unreadInbox > 0 },
            { id: 'intel', icon: 'codex', th: 'แฟ้มลับ', en: 'Intel', badge: unreadIntel || undefined, alert: unreadIntel > 0 },
            { id: 'archive', icon: 'film', th: 'ดูฉากย้อนหลัง', en: 'Replay', badge: archiveScenes.length || undefined },
          ]}
        />
        <div className="shrink-0 max-h-[34dvh] lg:max-h-none short:max-h-none lg:w-[330px] short:w-[250px] overflow-y-auto aaa-scroll border-b lg:border-b-0 short:border-b-0 lg:border-r short:border-r" style={HAIR}>
          {listForTab.length === 0 ? (
            <div className="p-3">
              <TacEmpty icon={tab === 'inbox' ? 'mail' : 'film'}>{tab === 'inbox' ? 'ยังไม่มีข้อความ เลื่อนยศหรือยึดเขตเพื่อรับรายงาน' : 'ยังไม่มีฉากที่ดูแล้ว'}</TacEmpty>
            </div>
          ) : (
            listForTab.map((scene, i) => {
              const unlocked = isItemUnlocked(scene);
              const unread = unlocked && !isSeen(scene.id, camp);
              const who = scene.lines[0]?.speaker ?? 'narrator';
              const active = selected?.id === scene.id;
              return (
                <button
                  key={`${tab}-${scene.id}`}
                  type="button"
                  onClick={() => selectItem(scene)}
                  aria-pressed={active}
                  className="relative isolate tp-reveal w-full text-left px-3 py-2.5 border-b flex items-center gap-3 hover:bg-white/[0.04]"
                  style={{ ...HAIR, ['--i' as string]: Math.min(i, 12) }}
                >
                  {active && <GlideMark />}
                  {unlocked ? (
                    <StoryPortrait speaker={who} mood={scene.lines[0]?.mood} size={46} />
                  ) : (
                    <span className="shrink-0 w-[46px] h-[46px] border flex items-center justify-center" style={HAIR}>
                      <Icon name="lock" size={20} color="var(--text-dim)" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1 leading-tight" style={{ color: unlocked ? undefined : 'var(--text-dim)' }}>
                    <span className="block text-[13.5px]" style={{ fontWeight: unread ? 600 : 400 }}>
                      {unlocked ? (scene.subject ?? SPEAKER_META[who].name) : `แฟ้มลับที่ ${scene.trigger.kind === 'intel' ? scene.trigger.count : '?'}`}
                    </span>
                    <span className="block text-[12px] mt-1" style={{ color: 'var(--text-muted)' }}>
                      {unlocked ? SPEAKER_META[who].name : 'ยังเปิดไม่ได้'}
                    </span>
                  </span>
                  {unread && <i className="aaa-pulse-amber shrink-0 w-2.5 h-2.5" style={{ background: AMBER }} title="ยังไม่ได้อ่าน" />}
                </button>
              );
            })
          )}
        </div>

        <main key={selected?.id} className="flex-1 min-w-0 min-h-0 overflow-y-auto aaa-scroll p-4 sm:p-6 short:p-3 tp-fade">
          {!selected ? null : !isItemUnlocked(selected) ? (
            <TacEmpty icon="lock">
              <div className="text-[18px] mb-1" style={{ color: 'var(--text-main)' }}>
                แฟ้มนี้ยังเปิดไม่ได้
              </div>
              ทำภารกิจเก็บข่าวกรองในเมืองให้สำเร็จเพื่อเปิดแฟ้ม
            </TacEmpty>
          ) : (
            <div className="max-w-[760px]">
              <TacHead title={selected.subject ?? SPEAKER_META[selected.lines[0]?.speaker ?? 'narrator'].name}>
                <TacAlt icon="play" color={AMBER} onClick={() => onPlayScene(selected)}>
                  ดูฉากนี้
                </TacAlt>
              </TacHead>
              <div className="flex flex-col">
                {selected.lines.map((l, idx) => {
                  const meta = SPEAKER_META[l.speaker];
                  // the same speaker going on: keep the text under the first portrait
                  const again = idx > 0 && selected.lines[idx - 1].speaker === l.speaker;
                  return (
                    <div key={idx} className={`tp-reveal flex gap-4 ${again ? 'pt-2' : idx ? 'pt-4 mt-4 border-t' : ''}`} style={{ ...HAIR, ['--i' as string]: Math.min(idx * 2, 16) }}>
                      <span className="shrink-0 w-[58px]">{!again && <StoryPortrait speaker={l.speaker} mood={l.mood} size={58} />}</span>
                      <div className="min-w-0 flex-1">
                        {!again && (
                          <div className="text-[13px] mb-1" style={{ color: meta.accent }}>
                            {meta.name}
                          </div>
                        )}
                        <p className="text-[15px] leading-relaxed">{l.th}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
              {evidenceFor(selected.id).length > 0 && (
                <section className="mt-7">
                  <h3 className="text-[15px] font-semibold mb-3">สิ่งที่แนบมา</h3>
                  <div className="flex flex-col items-start gap-4">
                    {evidenceFor(selected.id).map((e) => (
                      <EvidenceCard key={e.id} item={e} />
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </main>
      </div>
    </TacFrame>
  );
}
