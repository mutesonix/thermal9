/** What the button guide (Guide.tsx) has already taught on this save slot. */
export interface GuideState {
  seen: string[];
  /** player closed the guide */
  off: boolean;
  /** asked for again from "How to play": runs on any campaign turn, not only the first op */
  replay: boolean;
}

const KEY = 'thermal9.guide.v1';
let cache: GuideState | null = null;

export function guideState(): GuideState {
  if (cache) return cache;
  cache = { seen: [], off: false, replay: false };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) cache = { ...cache, ...(JSON.parse(raw) as Partial<GuideState>) };
  } catch {
    /* storage unavailable or damaged: teach from the start */
  }
  return cache;
}

export function saveGuide(patch: Partial<GuideState>) {
  cache = { ...guideState(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* storage unavailable */
  }
}

export const restartGuide = () => saveGuide({ seen: [], off: false, replay: true });
