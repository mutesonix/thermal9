import { ROOM_ORDER, type BaseState, type RoomId } from '../game/fobBase';

/**
 * FOB surface skyline above the room cut-away (FrontEnd BaseView).
 * One wide background (sky_base) + white-hot props keyed out of their black backdrop (alpha webp, glow kept).
 * Props on the back row sit a little higher and dimmer so the base reads with depth. Built rooms in the excavation grid (fobBase.ts) add props on the surface; a room still under
 * construction shows scaffolding where its prop will appear. The HQ flag rises with commander rank (drawn here).
 * Art: public/assets/base/skyline/*.webp (prompts: FOB_SKYLINE_ART_PROMPTS.md, PR #24), cropped to content so each
 * prop's base sits on its bottom edge.
 */
const SRC = (id: string) => `/assets/base/skyline/${id}.webp`;
/** strip aspect (width / height) and the ground line, % from the bottom */
const ASPECT = 1180 / 240;
const GROUND = 9;

/** display height of each prop, % of strip height (sets the relative scale between props) */
const H: Record<string, number> = {
  sky_generator: 50,
  sky_workshop: 30,
  sky_comms_1: 40,
  sky_comms_2: 60,
  sky_comms_3: 82,
  sky_hq: 40,
  sky_hut: 20,
  sky_humvee: 24,
  sky_truck: 24,
  sky_bunker: 17,
  sky_hesco: 13,
  sky_watchtower: 64,
  sky_scaffold: 38,
};

interface Prop {
  key: string;
  img: string;
  /** centre, % of strip width */
  x: number;
  /** draw order (higher = in front) */
  z?: number;
  /** back row: raised a little, smaller and dimmer */
  back?: boolean;
}

/** slots per room kind, left → right; built rooms fill them in order, jobs in progress get scaffolding */
const SLOTS: Record<RoomId, { x: number; img: (n: number) => string }[]> = {
  generator: [3.5, 9, 14.5].map((x) => ({ x, img: () => 'sky_generator' })),
  workshop: [23, 31].map((x) => ({ x, img: () => 'sky_workshop' })),
  // one mast that grows with each comms room
  comms: [1, 2, 3].map((n) => ({ x: 39, img: () => `sky_comms_${n}` })),
  quarters: [67, 73, 79].map((x) => ({ x, img: () => 'sky_hut' })),
  motorpool: [66, 75, 83.5].map((x, i) => ({ x, img: () => (i === 1 ? 'sky_truck' : 'sky_humvee') })),
  engineering: [
    { x: 91, img: () => 'sky_hesco' },
    { x: 97.5, img: () => 'sky_watchtower' },
  ],
};

function propsFor(base: BaseState | null): Prop[] {
  const out: Prop[] = [
    { key: 'hq', img: 'sky_hq', x: 50, z: 3 },
    { key: 'hut0', img: 'sky_hut', x: 61, z: 1, back: true },
    { key: 'bunker', img: 'sky_bunker', x: 91, z: 3 },
  ];
  if (!base) return out;
  const built: Record<RoomId, number> = { generator: 0, workshop: 0, motorpool: 0, comms: 0, quarters: 0, engineering: 0 };
  const building: Record<RoomId, number> = { ...built };
  for (const c of base.cells) {
    if (c.room) built[c.room]++;
    if (c.job && c.job.kind !== 'dig') building[c.job.kind]++;
  }
  for (const id of ROOM_ORDER) {
    const slots = SLOTS[id];
    const n = Math.min(built[id], slots.length);
    if (id === 'comms') {
      if (n > 0) out.push({ key: 'comms', img: slots[n - 1].img(n), x: slots[0].x, z: 1 });
      else if (building.comms) out.push({ key: 'comms-s', img: 'sky_scaffold', x: slots[0].x, z: 1 });
      continue;
    }
    // huts and the second workshop stand on the back row; vehicles and the HESCO wall park in front
    const back = (i: number) => id === 'quarters' || (id === 'workshop' && i === 1);
    const z = id === 'motorpool' || id === 'engineering' ? 5 : 2;
    for (let i = 0; i < n; i++) out.push({ key: `${id}${i}`, img: slots[i].img(i), x: slots[i].x, z: back(i) ? 1 : z, back: back(i) });
    for (let i = n; i < Math.min(n + building[id], slots.length); i++)
      out.push({ key: `${id}${i}-s`, img: 'sky_scaffold', x: slots[i].x, z: back(i) ? 1 : 2, back: back(i) });
  }
  return out;
}

export function FobSkyline({ base, rank, rankCount }: { base: BaseState | null; rank: number; rankCount: number }) {
  const props = propsFor(base).sort((a, b) => (a.z ?? 0) - (b.z ?? 0));
  // flag on the HQ roof: pole height grows with commander rank
  const hqTop = GROUND + H.sky_hq;
  const pole = 8 + (rankCount > 1 ? (rank / (rankCount - 1)) * 22 : 0);
  return (
    <div className="relative w-full overflow-hidden select-none" style={{ aspectRatio: `${ASPECT}`, background: '#000' }} aria-hidden>
      <img
        src={SRC('sky_base')}
        alt=""
        draggable={false}
        className="absolute inset-0 w-full h-full object-cover"
        style={{ objectPosition: '50% 100%', filter: 'brightness(0.62)' }}
      />
      {props.map((p) => (
        <img
          key={p.key}
          src={SRC(p.img)}
          alt=""
          draggable={false}
          className="absolute"
          style={{
            left: `${p.x}%`,
            bottom: `${GROUND + (p.back ? 5 : 0)}%`,
            height: `${H[p.img] * (p.back ? 0.85 : 1)}%`,
            width: 'auto',
            maxWidth: 'none',
            transform: 'translateX(-50%)',
            filter: p.back ? 'brightness(0.72)' : undefined,
            zIndex: p.z ?? 0,
          }}
        />
      ))}
      <div className="absolute" style={{ left: '50%', bottom: `${hqTop - 2}%`, height: `${pole + 2}%`, width: 1, background: 'rgba(255,255,255,0.8)', zIndex: 6 }}>
        <span className="absolute left-px top-0 block" style={{ width: 14, height: 9, background: 'var(--signal-amber)', clipPath: 'polygon(0 0, 100% 50%, 0 100%)', opacity: 0.9 }} />
      </div>
      {/* surface line */}
      <div className="absolute inset-x-0 bottom-0 h-[1px]" style={{ background: 'rgba(255,255,255,0.35)', zIndex: 7 }} />
    </div>
  );
}
