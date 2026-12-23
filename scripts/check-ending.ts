// Verification script for S7: podium choice, intel-branched epilogue, credits disclaimer & ending persistence.
//   npx tsx scripts/check-ending.ts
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
const E = await import('../src/game/ending');
const S = await import('../src/game/story');
const { CREDITS } = await import('../src/game/credits');

const errors: string[] = [];
const assert = (cond: boolean, msg: string) => {
  if (!cond) errors.push(msg);
};

// 1. Outcome branching by podium choice + intelFound
assert(E.resolveEndingOutcome('smile', 0) === 'smile', 'smile at 0 intel should be smile');
assert(E.resolveEndingOutcome('smile', 5) === 'smile', 'smile at 5 intel should be smile');
assert(E.resolveEndingOutcome('truth', 0) === 'truth_partial', 'truth at 0 intel should be truth_partial');
assert(E.resolveEndingOutcome('truth', 4) === 'truth_partial', 'truth at 4 intel should be truth_partial');
assert(E.resolveEndingOutcome('truth', 5) === 'truth_full', 'truth at 5 intel should be truth_full');

// 2. All ending scenes exist with Neon Elegy music and expected podium choices
const podium = S.sceneById('hive_end_podium');
assert(!!podium && podium.music === 'elegy', 'hive_end_podium missing or not using elegy music');
assert(
  !!(podium?.choices?.some((c) => c.id === 'smile') && podium?.choices?.some((c) => c.id === 'truth')),
  'hive_end_podium missing smile/truth choices',
);
for (const outcome of ['smile', 'truth_full', 'truth_partial'] as const) {
  const sc = S.sceneById(E.epilogueSceneId(outcome));
  assert(!!sc && sc.music === 'elegy', `epilogue scene for ${outcome} missing or not using elegy`);
}
const post = S.sceneById('hive_end_postcredit');
assert(!!post && post.music === 'elegy', 'hive_end_postcredit missing or not using elegy');

// 3. Persistence via recordEnding; the hub offers only the podium, and nothing once the ending is done
const camp = C.newCampaign(555);
const hubEnding = () => S.pendingScenes().filter((s) => s.trigger.kind === 'hive').map((s) => s.id).join();
assert(hubEnding() === '', 'ending offered before the campaign is won');
camp.won = true;
assert(hubEnding() === 'hive_end_podium', `won campaign should offer only the podium, got "${hubEnding()}"`);
C.recordEnding('truth_full');
assert(camp.endingOutcome === 'truth_full', 'recordEnding did not update live campaign');
assert(hubEnding() === '', 'ending still offered after it was played');
const persisted = JSON.parse(store['thermal9.campaign.v1']) as { endingOutcome?: string };
assert(persisted.endingOutcome === 'truth_full', 'recordEnding did not persist to localStorage');

// 4. Credits carry fiction disclaimer
assert(CREDITS.claims.some((line) => /fiction/i.test(line)), 'CREDITS.claims must carry a fiction disclaimer');

// 5. Real-world card: every figure has a dated source, matches the standard, and blames nobody
const F = await import('../src/game/realFacts');
assert(F.LATEST_ROUND.rivers.every((r) => r.max > F.ARSENIC_STANDARD && r.label.endsWith(String(r.max))), 'a listed river is not over the standard, or its label and bar differ');
assert(F.timesOverStandard(F.PEAK.value) === 28, 'peak multiple is not 28');
for (const f of [F.LATEST_ROUND, F.PEAK, F.PEOPLE]) assert(/25\d\d$/.test(f.source) && f.sourceUrl.startsWith('https://'), `source without a date or link: ${f.source}`);
assert(F.READ_MORE.url.startsWith('https://'), 'QR link is not https');
assert(!/เหมือง|บริษัท|จีน|เมียนมา/.test(JSON.stringify(F)), 'the real-world card must not blame anyone');
assert(F.RIVER_PHOTO === null || !!F.RIVER_PHOTO.credit, 'river photo has no credit');

if (errors.length) {
  console.error(`check-ending FAILED (${errors.length} error(s)):`);
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}

console.log('check-ending OK: 3 ending branches (smile / truth_partial / truth_full), Neon Elegy cues, persistence, fiction disclaimer & real-world card verified.');
