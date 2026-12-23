import type { FobUpgradeId } from '../config/fob';
import { campaignBase, getCampaign } from './campaign';
import type { BaseState, RoomId } from './fobBase';
import { UPGRADES, lvl } from './meta';

/**
 * What stands on the FOB, as one flat table: every upgrade the player can buy → its level.
 * The battlefield (render/fob/fobField.ts) and the FOB hologram in the upgrade screens (components/FobHolo.tsx)
 * both draw from this table, so what the hologram shows is what the drone sees.
 *
 *   wall / barracks / bunker / locker   bought with salvage inside an operation
 *   room:<RoomId>                       number of finished rooms of FOB Anchor (campaign base)
 *   cmd:<upgrade id>                    Command Upgrades bought with medals
 */
export type StructId = 'wall' | FobUpgradeId | `room:${RoomId}` | `cmd:${string}`;
export type FobLevels = Partial<Record<StructId, number>>;
export interface FobState {
  levels: FobLevels;
  /** rooms still under construction (scaffolding stands where the next one goes) */
  building: Partial<Record<StructId, number>>;
}

interface RunLevels {
  wallLevel: number;
  fobLevels: Record<FobUpgradeId, number>;
}

function addRooms(out: FobState, base: BaseState | null) {
  if (!base) return;
  for (const c of base.cells) {
    if (c.room) out.levels[`room:${c.room}`] = (out.levels[`room:${c.room}`] ?? 0) + 1;
    if (c.job && c.job.kind !== 'dig') out.building[`room:${c.job.kind}`] = (out.building[`room:${c.job.kind}`] ?? 0) + 1;
  }
}

/** `run` = the operation being played (or its saved squad), `campaign` = FOB Anchor's rooms count too */
export function fobState(run: RunLevels | null, campaign: boolean): FobState {
  const out: FobState = {
    levels: {
      wall: run?.wallLevel ?? 1,
      barracks: run?.fobLevels.barracks ?? 1,
      bunker: run?.fobLevels.bunker ?? 1,
      locker: run?.fobLevels.locker ?? 1,
    },
    building: {},
  };
  if (campaign) addRooms(out, campaignBase());
  for (const u of UPGRADES) {
    const l = lvl(u.id);
    if (l > 0) out.levels[`cmd:${u.id}`] = l;
  }
  return out;
}

/** between operations: the campaign squad's own FOB levels */
export function campaignFobState(): FobState {
  const r = getCampaign()?.roster as Partial<RunLevels> | null | undefined;
  return fobState(r?.fobLevels ? { wallLevel: r.wallLevel ?? 1, fobLevels: r.fobLevels } : null, true);
}
