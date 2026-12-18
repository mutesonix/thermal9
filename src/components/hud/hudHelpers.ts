import type { MineTier } from '../../config/fob';
import type { GameEngine } from '../../game/engine';
import type { UISnapshot } from '../../game/types';

type ArmedSupport = UISnapshot['armedSupport'];

/** Cancel whichever fire support, grenade, or mine is currently armed. */
export function cancelArmedSupport(engine: GameEngine, armed: ArmedSupport) {
  if (!armed) return;
  if (armed === 'mortar' || armed === 'a10' || armed === 'napalm') {
    engine.armSupport(armed);
    return;
  }
  if (armed.startsWith('mine')) {
    engine.armMine(Number(armed.slice(4)) as MineTier);
    return;
  }
  engine.armGrenade(armed as 'frag' | 'flash' | 'stun' | 'flare' | 'molotov');
}

/** Human-readable HUD designation label for an armed support or ordnance item. */
export function getArmedLabel(armed: NonNullable<ArmedSupport>): { title: string; action: string } {
  if (armed === 'mortar') return { title: '60MM MORTAR', action: 'CLICK FIELD TO DESIGNATE' };
  if (armed === 'a10') return { title: 'A-10 30MM STRAFE', action: 'CLICK FIELD TO DESIGNATE' };
  if (armed === 'napalm') return { title: 'NAPALM RUN', action: 'CLICK FIELD TO DESIGNATE' };
  if (armed.startsWith('mine')) return { title: `MINE T${armed.slice(4)}`, action: 'TAP FIELD TO PLANT' };
  const map: Record<'frag' | 'flash' | 'stun' | 'flare' | 'molotov', string> = {
    frag: 'M67 FRAG',
    flash: 'M84 FLASHBANG',
    stun: 'CONCUSSION',
    flare: 'RED PARA FLARE',
    molotov: 'MOLOTOV',
  };
  return { title: map[armed as keyof typeof map] ?? armed.toUpperCase(), action: 'CLICK FIELD TO THROW' };
}
