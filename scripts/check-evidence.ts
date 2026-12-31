// Evidence attached to story scenes: every piece belongs to a real scene line, and every listed picture exists.
//   npx tsx scripts/check-evidence.ts
import { existsSync, readdirSync } from 'node:fs';
import art from '../src/config/evidenceArt.json';
import { EVIDENCE } from '../src/game/evidence';
import { STORY_SCENES } from '../src/game/storyScript';

const errors: string[] = [];
const photos = new Set<string>();
const owner = new Map<string, unknown>();
for (const [sceneId, items] of Object.entries(EVIDENCE)) {
  const scene = STORY_SCENES.find((s) => s.id === sceneId);
  if (!scene) errors.push(`no such scene: ${sceneId}`);
  for (const e of items) {
    if (scene && (e.at < 0 || e.at >= scene.lines.length)) errors.push(`${e.id}: line ${e.at} is outside ${sceneId}`);
    if (owner.has(e.id) && owner.get(e.id) !== e) errors.push(`duplicate id: ${e.id}`);
    owner.set(e.id, e);
    if (e.kind === 'photo') photos.add(e.id);
  }
}
for (const id of art as string[]) {
  if (!photos.has(id)) errors.push(`evidenceArt.json lists an unknown photo: ${id}`);
  if (!existsSync(`public/assets/evidence/${id}.webp`)) errors.push(`missing file for ${id}`);
}
const files = existsSync('public/assets/evidence') ? readdirSync('public/assets/evidence').filter((f) => f.endsWith('.webp')) : [];
for (const f of files) if (!(art as string[]).includes(f.replace('.webp', ''))) errors.push(`${f} is not listed in evidenceArt.json, so it never shows`);

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`check-evidence OK: ${owner.size} pieces, ${photos.size} photos, ${art.length} with a picture. Still to make: ${[...photos].filter((p) => !(art as string[]).includes(p)).join(', ') || 'none'}`);
