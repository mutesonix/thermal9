import { useEffect, useState } from 'react';

/** Depth of field on / off: a choice for this device (like display and volume), not part of a save slot. */
const STORE_KEY = 'thermal9.dof.v1';

let on = (() => {
  try {
    return localStorage.getItem(STORE_KEY) !== 'off';
  } catch {
    return true;
  }
})();
const listeners = new Set<(on: boolean) => void>();

export const depthOfFieldOn = () => on;

export function setDepthOfField(next: boolean) {
  on = next;
  try {
    localStorage.setItem(STORE_KEY, next ? 'on' : 'off');
  } catch {
    /* storage blocked: the choice lasts for this run */
  }
  for (const fn of listeners) fn(on);
}

export function onDepthOfField(fn: (on: boolean) => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

export function useDepthOfField(): boolean {
  const [value, setValue] = useState(on);
  useEffect(() => {
    setValue(on);
    return onDepthOfField(setValue);
  }, []);
  return value;
}
