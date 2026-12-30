import type { OperatorEntity } from './types';

/**
 * Tired soldiers: whoever was on the last side op is tired until the next op somebody else goes on. One yes/no
 * state, felt on side ops only (the wall never asks for it), and only once the unit is big enough to rotate two teams.
 */
export const TIRED = {
  /** living soldiers in the unit, wounded and reserves included, before any of this exists */
  MIN_UNIT: 6,
  /** a tired soldier starts the op at this HP (full is still SIDE_OP_RULES.OP_HP) */
  START_HP: 75,
  /** and reloads this much slower during it */
  RELOAD_MULT: 1.2,
};

/** what it does, in the player's words */
export const TIRED_TH = {
  label: 'ล้า',
  effect: `เริ่มที่ ${TIRED.START_HP} HP รีโหลดช้าลง ${Math.round((TIRED.RELOAD_MULT - 1) * 100)}%`,
};

export const tiredCounts = (unit: number) => unit >= TIRED.MIN_UNIT;

/** does it show and matter for this soldier, in a unit of this many? */
export const isTired = (op: Pick<OperatorEntity, 'tired'>, unit: number) => !!op.tired && tiredCounts(unit);

/** rested soldiers first, otherwise in the order they came */
export const restedFirst = <T extends Pick<OperatorEntity, 'tired'>>(ops: T[], unit: number): T[] =>
  [...ops].sort((a, b) => Number(isTired(a, unit)) - Number(isTired(b, unit)));

/** An op is over: those who went are tired, everybody who stayed is rested. Returns who is tired now. */
export function settleTired(went: OperatorEntity[], stayed: OperatorEntity[]): OperatorEntity[] {
  const on = tiredCounts(went.length + stayed.length);
  for (const o of went) o.tired = on;
  for (const o of stayed) o.tired = false;
  return on ? went : [];
}
