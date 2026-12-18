// Story data & trigger engine verification (S1).
//   npx tsx scripts/check-story.ts
import { MUSIC_FILES } from '../src/game/audio';
import { REQUIRED_STORY_TRIGGERS, type StorySpeaker } from '../src/game/story';

const store: Record<string, string> = {};
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  get length() {
    return Object.keys(store).length;
  },
  clear() {
    for (const k of Object.keys(store)) delete store[k];
  },
  getItem: (k: string) => (k in store ? store[k] : null),
  key: (i: number) => Object.keys(store)[i] ?? null,
  removeItem: (k: string) => {
    delete store[k];
  },
  setItem: (k: string, v: string) => {
    store[k] = String(v);
  },
};

const C = await import('../src/game/campaign');
const S = await import('../src/game/story');
const { STORY_SCENES } = await import('../src/game/storyScript');

const VALID_SPEAKERS = new Set<StorySpeaker>(['thana', 'dao', 'pakorn', 'pim', 'sak', 'nam', 'news', 'narrator']);
const errors: string[] = [];
const assert = (cond: boolean, msg: string) => {
  if (!cond) errors.push(msg);
};

// 1. Unique ids + valid fields
const seenIds = new Set<string>();
for (const scene of STORY_SCENES) {
  assert(typeof scene.id === 'string' && scene.id.trim().length > 0, 'scene has empty id');
  assert(!seenIds.has(scene.id), `duplicate scene id: ${scene.id}`);
  seenIds.add(scene.id);
  assert(Array.isArray(scene.lines) && scene.lines.length > 0, `scene ${scene.id} has no lines`);
  for (const line of scene.lines) {
    assert(VALID_SPEAKERS.has(line.speaker), `scene ${scene.id} invalid speaker: ${String(line.speaker)}`);
    assert(typeof line.th === 'string' && line.th.trim().length > 0, `scene ${scene.id} has empty line`);
  }
  if (scene.music !== undefined) {
    assert(scene.music in MUSIC_FILES, `scene ${scene.id} invalid music key: ${scene.music}`);
  }
  if (scene.choices !== undefined) {
    const choiceIds = new Set<string>();
    assert(scene.choices.length > 0, `scene ${scene.id} choices array must not be empty`);
    for (const ch of scene.choices) {
      assert(ch.id.trim().length > 0 && ch.th.trim().length > 0, `scene ${scene.id} has blank choice`);
      assert(!choiceIds.has(ch.id), `scene ${scene.id} duplicate choice id: ${ch.id}`);
      choiceIds.add(ch.id);
    }
  }
}

// 2. Every required trigger in docs/STORY_PLAN.md resolves to >= 1 scene
for (const trig of REQUIRED_STORY_TRIGGERS) {
  const matches = S.scenesFor(trig);
  assert(matches.length >= 1, `missing scene for trigger ${JSON.stringify(trig)}`);
}

// 3. Old save migration defaults storySeen to [] and intelFound to 0
store['thermal9.campaign.v1'] = JSON.stringify({
  v: 1,
  seed: 123,
  startedAt: 1,
  turn: 1,
  xp: 0,
  rankPaid: 0,
  zones: [{ status: 'player', threat: 0, deadline: 0, everCaptured: true, missionsDone: [] }],
  roster: null,
  active: null,
  pending: [],
  log: [],
  won: false,
});
const migrated = C.getCampaign();
assert(migrated !== null, 'failed to load legacy campaign save');
assert(Array.isArray(migrated?.storySeen) && migrated.storySeen.length === 0, 'legacy campaign storySeen did not migrate to []');
assert(migrated?.intelFound === 0, 'legacy campaign intelFound did not migrate to 0');

// 4. Trigger progression + markSeen persistence
C.abandonCampaign();
const fresh = C.newCampaign(42);
assert(fresh.storySeen.length === 0 && fresh.intelFound === 0, 'newCampaign did not initialize story fields');
assert(S.pendingScenes().length === 0, 'new campaign should start with 0 pending hub scenes');

// Rank 1 unlock
C.grantXp(C.COMMANDER_RANKS[1].xp);
assert(S.pendingScenes().some((s) => s.trigger.kind === 'rank' && s.trigger.index === 1), 'rank 1 scene missing from pendingScenes');

// Intel 1 unlock
fresh.intelFound = 1;
C.saveCampaign();
assert(S.pendingScenes().some((s) => s.trigger.kind === 'intel' && s.trigger.count === 1), 'intel 1 scene missing from pendingScenes');

// First capture unlock
const city = C.getCity()!;
const resZone = city.zones.find((z) => z.archetype === 'residential');
assert(!!resZone, 'city missing residential zone for test');
if (resZone) {
  fresh.zones[resZone.id].everCaptured = true;
  C.saveCampaign();
  assert(
    S.pendingScenes().some((s) => s.trigger.kind === 'firstCapture' && s.trigger.archetype === 'residential'),
    'firstCapture residential scene missing from pendingScenes',
  );
}

// Mark seen + verify persistence in localStorage
const queued = S.pendingScenes();
assert(queued.length >= 3, `expected at least 3 pending scenes, got ${queued.length}`);
for (const s of queued) S.markSeen(s.id);
assert(S.pendingScenes().length === 0, 'pendingScenes should be empty after markSeen');

const persisted = JSON.parse(store['thermal9.campaign.v1']) as { storySeen: string[] };
for (const s of queued) {
  assert(persisted.storySeen.includes(s.id), `scene ${s.id} was not persisted to localStorage storySeen`);
}

if (errors.length) {
  console.error(`check-story FAILED (${errors.length} error(s)):`);
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}

console.log(`check-story OK: ${STORY_SCENES.length} scenes, ${REQUIRED_STORY_TRIGGERS.length} required triggers, save migration + trigger engine verified.`);
