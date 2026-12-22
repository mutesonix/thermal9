// Round 30: procedural downtown for the side ops. Every op start rolls a new street grid from its seed:
// avenue / cross-street widths (2 or 4 lanes), block sizes, lots, building heights and facade styles,
// barricaded street ends, checkpoints, wrecks and street furniture. Pure data like the rest of arena.ts:
// the renderer dresses it with the Downtown City MegaKit + Cones & Barriers models (cityKit.ts) and falls
// back to boxes if those files are missing.
//
// Everything sits on a 6 m lattice so the kit's street tiles (6 m long) and facade modules (2 m wide,
// 3 m per floor) line up: street runs and block sides are multiples of 6, sidewalks are 3 m.
import { ARENA_X, rng, routeLength, type ArenaLayout, type Block, type Junction, type NavGraph, type Pt, type Rect, type Spawn, type Street } from './arena';

const SW = 3; // sidewalk width

type R = ReturnType<typeof rng>;
const pick = <T>(R: R, list: T[]) => list[Math.floor(R.next() * list.length)];

interface Line {
  c: number;
  a: number;
}

export function buildDowntown(seed: number, mode: 'escort' | 'hold'): ArenaLayout {
  // one stream per system (procedural-gen skill): tweaking the dressing never reshuffles the street layout,
  // so a district seed keeps giving the same streets across game updates
  const R = rng(seed);
  const RLots = rng(seed ^ 0x51a7e);
  const REnds = rng(seed ^ 0xe4d5);
  const RRoute = rng(seed ^ 0x7a0e);
  const RDress = rng(seed ^ 0xd7e55);
  const escort = mode === 'escort';
  const nA = 3; // avenues (run along z)
  const nC = escort ? 4 : 3; // cross streets (run along x)

  // ---- lay out the lines. Avenues left→right, cross streets top (+z, the team's start) → bottom (-z)
  const main = escort ? 1 : -1;
  const avW = Array.from({ length: nA }, (_, i) => (i === main || R.chance(escort ? 0.25 : 0.35) ? 6 : 3));
  const crW = Array.from({ length: nC }, () => (R.chance(0.25) ? 6 : 3));
  const blockW = Array.from({ length: nA - 1 }, () => pick(R, escort ? [30, 36, 42] : [24, 30, 36]));
  const blockD = Array.from({ length: nC - 1 }, () => pick(R, escort ? [24, 30, 36] : [24, 30, 36]));
  const outer = { l: pick(R, [18, 24]), r: pick(R, [18, 24]), t: escort ? 24 : pick(R, [18, 24]), b: escort ? 24 : pick(R, [18, 24]) };

  const av: Line[] = [];
  let x = 0;
  for (let i = 0; i < nA; i++) {
    if (i > 0) x += avW[i - 1] + SW + blockW[i - 1] + SW + avW[i];
    av.push({ c: x, a: avW[i] });
  }
  const cr: Line[] = [];
  let z = 0;
  for (let j = 0; j < nC; j++) {
    if (j > 0) z -= crW[j - 1] + SW + blockD[j - 1] + SW + crW[j];
    cr.push({ c: z, a: crW[j] });
  }
  // centre the map on the arena origin: escort starts on the main avenue, the hunt holds the middle junction
  const ox = ARENA_X - (escort ? av[main].c : av[1].c);
  const oz = escort ? 6 - cr[0].c : -20 - cr[1].c;
  for (const l of av) l.c += ox;
  for (const l of cr) l.c += oz;

  const xL = av[0].c - av[0].a - SW - outer.l;
  const xR = av[nA - 1].c + av[nA - 1].a + SW + outer.r;
  const zT = cr[0].c + cr[0].a + SW + outer.t;
  const zB = cr[nC - 1].c - cr[nC - 1].a - SW - outer.b;

  const walk: Rect[] = [];
  const strips: ArenaLayout['strips'] = [];
  const blocks: Block[] = [];
  const streets: Street[] = [];
  const junctions: Junction[] = [];
  const seedOf = () => Math.floor(RLots.next() * 1e6);

  // ---- streets: walkable rects (full width incl. sidewalks) and the kit runs between junctions
  for (const l of av) {
    walk.push({ x0: l.c - l.a - SW, x1: l.c + l.a + SW, z0: zB, z1: zT });
    strips.push({ x0: l.c - l.a - SW, x1: l.c - l.a, z0: zB, z1: zT, kind: 'sidewalk' }, { x0: l.c + l.a, x1: l.c + l.a + SW, z0: zB, z1: zT, kind: 'sidewalk' });
    // runs: top edge → first junction, between junctions, last junction → bottom edge
    const cuts = [zT, ...cr.flatMap((k) => [k.c + k.a + SW, k.c - k.a - SW]), zB];
    for (let i = 0; i < cuts.length; i += 2) streets.push({ axis: 'z', c: l.c, a: l.a, s0: cuts[i + 1], s1: cuts[i] });
    for (let s = zT - 3; s > zB; s -= 6) if (!cr.some((k) => Math.abs(k.c - s) < k.a + SW)) strips.push({ x0: l.c - 0.08, x1: l.c + 0.08, z0: s - 1.5, z1: s + 1.5, kind: 'stripe' });
  }
  for (const k of cr) {
    walk.push({ x0: xL, x1: xR, z0: k.c - k.a - SW, z1: k.c + k.a + SW });
    strips.push({ x0: xL, x1: xR, z0: k.c - k.a - SW, z1: k.c - k.a, kind: 'sidewalk' }, { x0: xL, x1: xR, z0: k.c + k.a, z1: k.c + k.a + SW, kind: 'sidewalk' });
    const cuts = [xL, ...av.flatMap((l) => [l.c - l.a - SW, l.c + l.a + SW]), xR];
    for (let i = 0; i < cuts.length; i += 2) streets.push({ axis: 'x', c: k.c, a: k.a, s0: cuts[i], s1: cuts[i + 1] });
  }
  for (const l of av) for (const k of cr) junctions.push({ x: l.c, z: k.c, ax: l.a, az: k.a });

  // ---- nav graph: junctions + street ends, linked along every street
  const nodes: Pt[] = [];
  const links: [number, number][] = [];
  const nodeAt = (p: Pt) => {
    const i = nodes.findIndex((n) => Math.abs(n.x - p.x) < 0.01 && Math.abs(n.z - p.z) < 0.01);
    if (i >= 0) return i;
    nodes.push(p);
    return nodes.length - 1;
  };
  const EDGE = 4; // street ends: the barricade is at the edge, the node just inside it
  for (const l of av) {
    const ids = [nodeAt({ x: l.c, z: zT - EDGE }), ...cr.map((k) => nodeAt({ x: l.c, z: k.c })), nodeAt({ x: l.c, z: zB + EDGE })];
    for (let i = 1; i < ids.length; i++) links.push([ids[i - 1], ids[i]]);
  }
  for (const k of cr) {
    const ids = [nodeAt({ x: xL + EDGE, z: k.c }), ...av.map((l) => nodeAt({ x: l.c, z: k.c })), nodeAt({ x: xR - EDGE, z: k.c })];
    for (let i = 1; i < ids.length; i++) links.push([ids[i - 1], ids[i]]);
  }
  const nav: NavGraph = { nodes, links };

  // ---- city blocks → lots → buildings
  const xs = [xL, ...av.flatMap((l) => [l.c - l.a - SW, l.c + l.a + SW]), xR];
  const zs = [zT, ...cr.flatMap((k) => [k.c + k.a + SW, k.c - k.a - SW]), zB];
  const gx = (av[0].c + av[nA - 1].c) / 2;
  const gz = (cr[0].c + cr[nC - 1].c) / 2;
  for (let bi = 0; bi < xs.length; bi += 2) {
    for (let bj = 0; bj < zs.length; bj += 2) {
      const b = { x0: xs[bi], x1: xs[bi + 1], z1: zs[bj], z0: zs[bj + 1] };
      // which sides of this block face a street (bit 1:+x 2:-x 4:+z 8:-z)
      const street = (bi + 2 < xs.length ? 1 : 0) | (bi > 0 ? 2 : 0) | (bj > 0 ? 4 : 0) | (bj + 2 < zs.length ? 8 : 0);
      fillBlock(RLots, b, street, blocks, seedOf, Math.hypot((b.x0 + b.x1) / 2 - gx, (b.z0 + b.z1) / 2 - gz));
    }
  }

  // ---- street ends: barricaded (jersey line + type-3 barriers + cones), a building closes the view beyond
  const ends: { p: Pt; dir: Pt; a: number; node: number }[] = [];
  for (const l of av) {
    ends.push({ p: { x: l.c, z: zT }, dir: { x: 0, z: 1 }, a: l.a, node: nodeAt({ x: l.c, z: zT - EDGE }) });
    ends.push({ p: { x: l.c, z: zB }, dir: { x: 0, z: -1 }, a: l.a, node: nodeAt({ x: l.c, z: zB + EDGE }) });
  }
  for (const k of cr) {
    ends.push({ p: { x: xL, z: k.c }, dir: { x: -1, z: 0 }, a: k.a, node: nodeAt({ x: xL + EDGE, z: k.c }) });
    ends.push({ p: { x: xR, z: k.c }, dir: { x: 1, z: 0 }, a: k.a, node: nodeAt({ x: xR - EDGE, z: k.c }) });
  }
  for (const e of ends) barricade(REnds, e.p, e.dir, e.a, blocks, seedOf);

  // ---- route, spawns, extraction
  const route: Pt[] = [];
  const spawns: Spawn[] = [];
  let extraction: Pt | null = null;
  const D = (p: Pt, q: Pt) => Math.hypot(p.x - q.x, p.z - q.z);
  if (escort) {
    // down the main avenue, maybe a jog one block over at a cross street, down to the pickup by the last one
    // a jog costs a block of walking, so a jogging route ends one cross street earlier (keeps the op ~150 m)
    const jogAt = RRoute.chance(0.6) ? 1 + Math.floor(RRoute.next() * (nC - 3)) : -1;
    const side = RRoute.chance(0.5) ? -1 : 1;
    const a0 = av[main];
    const a1 = jogAt > 0 ? av[main + side] : a0;
    route.push({ x: a0.c, z: cr[0].c + cr[0].a + SW + 3 });
    if (jogAt > 0) {
      route.push({ x: a0.c, z: cr[jogAt].c });
      route.push({ x: a1.c, z: cr[jogAt].c });
    }
    const last = cr[jogAt > 0 ? nC - 2 : nC - 1];
    extraction = { x: a1.c, z: last.c - last.a - SW - 9 };
    route.push(extraction);
    blocks.push({ kind: 'pad', x: extraction.x, z: extraction.z - 1, w: 7, d: 7, h: 0.05 });
    const routeLen = routeLength(route);
    // distance along the route of the route point nearest p
    const alongOf = (p: Pt) => {
      let best = 0;
      let bd = Infinity;
      for (let s = 0; s <= routeLen; s += 1) {
        const q = pointOn(route, s);
        const d = D(p, q);
        if (d < bd) {
          bd = d;
          best = s;
        }
      }
      return best;
    };
    // [0] = far end of the final avenue (the big ones come from there), [1] = behind the start
    const farEnd = ends.find((e) => e.dir.z < 0 && Math.abs(e.p.x - a1.c) < 0.1)!;
    spawns.push({ ...nodes[farEnd.node], mouth: { x: a1.c, z: extraction.z - 5 }, along: routeLen });
    const topEnd = ends.find((e) => e.dir.z > 0 && Math.abs(e.p.x - a0.c) < 0.1)!;
    spawns.push({ ...nodes[topEnd.node], mouth: { x: a0.c, z: route[0].z + 3 }, along: 0 });
    // every junction the route passes: contacts come down the arms the team is not walking
    for (const jn of junctions) {
      const p = { x: jn.x, z: jn.z };
      const s = alongOf(p);
      if (D(pointOn(route, s), p) > 0.5) continue;
      for (const dir of [{ x: 1, z: 0 }, { x: -1, z: 0 }, { x: 0, z: 1 }, { x: 0, z: -1 }]) {
        // skip the arms the route uses (a step from the junction along the arm stays on the route)
        const probe = { x: p.x + dir.x * 6, z: p.z + dir.z * 6 };
        if (D(pointOn(route, alongOf(probe)), probe) < 0.5) continue;
        const reachEnd = stepToNode(nodes, p, dir);
        if (!reachEnd) continue;
        const len = Math.min(48, D(p, reachEnd));
        const sp = { x: p.x + dir.x * len, z: p.z + dir.z * len };
        const ah = dir.x !== 0 ? jn.ax : jn.az; // half width of the street the team is on
        spawns.push({ ...sp, mouth: { x: p.x + dir.x * (ah + SW + 1.5), z: p.z + dir.z * (ah + SW + 1.5) }, along: s });
      }
    }
    checkpoint(RDress, route, junctions, blocks);
  } else {
    const hub = { x: av[1].c, z: cr[1].c };
    route.push({ x: hub.x, z: hub.z + 4 });
    // contacts pour in from the ring of junctions round the hub and the ends of the hub's own two streets
    // (far street ends would mean 100 m+ walks and a slow trickle; the level-design skill's pacing check)
    const feeders: Pt[] = [];
    for (const n of nodes) {
      const dxi = Math.abs(n.x - hub.x) < 0.1;
      const dzi = Math.abs(n.z - hub.z) < 0.1;
      if (dxi && dzi) continue;
      const isJunction = av.some((l) => Math.abs(l.c - n.x) < 0.1) && cr.some((k) => Math.abs(k.c - n.z) < 0.1);
      if (isJunction || dxi || dzi) feeders.push(n);
    }
    for (const sp of feeders) {
      // mouth: the hub arm they arrive on
      const path = navPath0(nav, hub, sp);
      const via = path.length > 1 ? path[1] : sp;
      const dx = Math.sign(via.x - hub.x);
      const dz = Math.sign(via.z - hub.z);
      const off = dx !== 0 ? av[1].a + SW + 1.5 : cr[1].a + SW + 1.5;
      spawns.push({ ...sp, mouth: { x: hub.x + dx * off, z: hub.z + dz * off }, along: 0 });
    }
    // sandbagged hold point round the hub + abandoned cars across it
    for (let i = 0; i < 4; i++) {
      const ang = RDress.range(0, Math.PI * 2);
      const d = RDress.range(7, 10);
      blocks.push({ kind: 'car', x: hub.x + Math.cos(ang) * d, z: hub.z + Math.sin(ang) * d, w: 1.85, d: 4.4, h: 1.45, rot: RDress.range(0, 3) });
    }
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) blocks.push({ kind: 'jersey', x: hub.x + sx * (av[1].a - 1), z: hub.z + sz * (cr[1].a - 1), w: 2.5, d: 0.8, h: 1.1, rot: Math.atan2(sx, sz) + Math.PI / 2, variant: Math.floor(RDress.next() * 4) });
  }

  wrecksAndFurniture(RDress, av, cr, xL, xR, zT, zB, route, blocks);
  // no car parked inside another one (their nav boxes would merge and the models clip): the later one goes, and
  // so do cones and light barriers that ended up under a car
  const solid = blocks.filter((b) => b.kind === 'car' || b.kind === 'cone' || b.kind === 'barrier').sort((p, q) => Number(q.kind === 'car') - Number(p.kind === 'car'));
  const kept: Block[] = [];
  for (const b of solid) {
    if (kept.some((c) => boxesOverlap(c, b))) blocks.splice(blocks.indexOf(b), 1);
    else if (b.kind === 'car') kept.push(b);
  }
  // the wrecked sedans are full procedural meshes: keep the ones nearest the action
  const centre = route[Math.floor(route.length / 2)];
  const cars = blocks.filter((b) => b.kind === 'car').sort((p, q) => D(p, centre) - D(q, centre));
  for (const c of cars.slice(16)) blocks.splice(blocks.indexOf(c), 1);

  const bounds = { x0: xL - 30, x1: xR + 30, z0: zB - 30, z1: zT + 30 };
  return { kind: escort ? 'street' : 'plaza', seed, walk, route, routeLen: routeLength(route), spawns, blocks, bounds, strips, extraction, roads: { streets, junctions }, nav };
}

// ------------------------------------------------------------------------------------------------
function pointOn(route: Pt[], s: number): Pt {
  let left = s;
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1];
    const b = route[i];
    const seg = Math.hypot(b.x - a.x, b.z - a.z);
    if (left <= seg || i === route.length - 1) {
      const t = seg > 0 ? Math.min(1, left / seg) : 0;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
    }
    left -= seg;
  }
  return { ...route[route.length - 1] };
}

/** two turned ground boxes overlap (separating axis test) */
function boxesOverlap(a: Block, b: Block): boolean {
  const axes = (k: Block) => {
    const c = Math.cos(k.rot ?? 0);
    const s = Math.sin(k.rot ?? 0);
    return [{ x: c, z: -s, h: k.w / 2 }, { x: s, z: c, h: k.d / 2 }];
  };
  const A = axes(a);
  const B = axes(b);
  for (const u of [...A, ...B]) {
    const reach = (ax: typeof A) => ax.reduce((n, v) => n + Math.abs(v.x * u.x + v.z * u.z) * v.h, 0);
    if (Math.abs((a.x - b.x) * u.x + (a.z - b.z) * u.z) >= reach(A) + reach(B)) return false;
  }
  return true;
}

/** nearest graph node straight along `dir` from p */
function stepToNode(nodes: Pt[], p: Pt, dir: Pt): Pt | null {
  let best: Pt | null = null;
  let bd = Infinity;
  for (const n of nodes) {
    const dx = n.x - p.x;
    const dz = n.z - p.z;
    const along = dx * dir.x + dz * dir.z;
    const across = Math.abs(dx * dir.z - dz * dir.x);
    if (along > 1 && across < 0.1 && along < bd) {
      bd = along;
      best = n;
    }
  }
  return best;
}

/** graph-only shortest path between two nodes (used at generation time) */
function navPath0(nav: NavGraph, from: Pt, to: Pt): Pt[] {
  const idx = (p: Pt) => nav.nodes.findIndex((n) => Math.abs(n.x - p.x) < 0.01 && Math.abs(n.z - p.z) < 0.01);
  const s = idx(from);
  const t = idx(to);
  if (s < 0 || t < 0) return [];
  const N = nav.nodes.length;
  const dist = new Array<number>(N).fill(Infinity);
  const prev = new Array<number>(N).fill(-1);
  const done = new Array<boolean>(N).fill(false);
  dist[s] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < N; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0 || u === t) break;
    done[u] = true;
    for (const [a, b] of nav.links) {
      const v = a === u ? b : b === u ? a : -1;
      if (v < 0) continue;
      const nd = dist[u] + Math.hypot(nav.nodes[u].x - nav.nodes[v].x, nav.nodes[u].z - nav.nodes[v].z);
      if (nd < dist[v]) {
        dist[v] = nd;
        prev[v] = u;
      }
    }
  }
  const out: Pt[] = [];
  for (let i = t; i >= 0; i = prev[i]) out.unshift(nav.nodes[i]);
  return out;
}

/**
 * Lots along a city block. Long blocks get two rows of buildings back to back, short ones one row; lot widths
 * are whole facade modules (2 m). A few lots stay empty: a car park, a burnt-out ruin, a pocket plaza.
 */
function fillBlock(R: R, b: Rect, street: number, out: Block[], seedOf: () => number, fromCentre: number) {
  const w = b.x1 - b.x0;
  const d = b.z1 - b.z0;
  // rows run along the block's long axis
  const alongX = w >= d;
  const span = alongX ? w : d;
  const depth = alongX ? d : w;
  const rows = depth >= 22 ? 2 : 1;
  const tall = Math.max(0, 1 - fromCentre / 120); // taller towards the middle of the grid
  for (let r = 0; r < rows; r++) {
    const rowDepth = depth / rows;
    let s = 0;
    while (s < span - 0.5) {
      let len = 2 * Math.round(R.range(4, 9)); // 8..18 m
      if (span - s - len < 8) len = span - s; // no slivers at the end of the row
      const c0 = s + len / 2;
      // block-local → world
      const cx = alongX ? b.x0 + c0 : b.x0 + rowDepth * (r + 0.5);
      const cz = alongX ? b.z1 - rowDepth * (r + 0.5) : b.z1 - c0;
      const lw = alongX ? len : rowDepth;
      const ld = alongX ? rowDepth : len;
      // faces of this lot that look onto a street
      let faces = 0;
      if (cx + lw / 2 >= b.x1 - 0.01 && street & 1) faces |= 1;
      if (cx - lw / 2 <= b.x0 + 0.01 && street & 2) faces |= 2;
      if (cz + ld / 2 >= b.z1 - 0.01 && street & 4) faces |= 4;
      if (cz - ld / 2 <= b.z0 + 0.01 && street & 8) faces |= 8;
      const roll = R.next();
      if (faces && roll < 0.07) emptyLot(R, cx, cz, lw, ld, faces, out, 'parking');
      else if (faces && roll < 0.12) emptyLot(R, cx, cz, lw, ld, faces, out, 'ruin');
      else {
        const floors = Math.max(2, Math.min(7, Math.round(R.range(2, 4.2) + tall * R.range(0, 3))));
        out.push({ kind: 'bldg', x: cx, z: cz, w: lw, d: ld, h: floors * 3, faces, seed: seedOf(), style: Math.floor(R.next() * 3) });
      }
      s += len;
    }
  }
}

function emptyLot(R: R, cx: number, cz: number, w: number, d: number, faces: number, out: Block[], kind: 'parking' | 'ruin') {
  // low boundary wall on the street sides, broken in places
  const wallSide = (axis: 'x' | 'z', sign: number) => {
    const len = axis === 'x' ? d : w;
    const n = Math.max(1, Math.round(len / 3));
    for (let i = 0; i < n; i++) {
      if (R.chance(kind === 'ruin' ? 0.35 : 0.2)) continue;
      const t = -len / 2 + (i + 0.5) * (len / n);
      const x = axis === 'x' ? cx + sign * (w / 2 - 0.2) : cx + t;
      const z = axis === 'z' ? cz + sign * (d / 2 - 0.2) : cz + t;
      out.push({ kind: 'wall', x, z, w: axis === 'x' ? 0.3 : len / n, d: axis === 'x' ? len / n : 0.3, h: kind === 'ruin' ? R.range(1.2, 3.2) : 1.1 });
    }
  };
  if (faces & 1) wallSide('x', 1);
  if (faces & 2) wallSide('x', -1);
  if (faces & 4) wallSide('z', 1);
  if (faces & 8) wallSide('z', -1);
  if (kind === 'parking') {
    const n = Math.floor((w * d) / 60);
    for (let i = 0; i < Math.min(3, n); i++) out.push({ kind: 'car', x: cx + R.range(-w / 3, w / 3), z: cz + R.range(-d / 3, d / 3), w: 1.85, d: 4.4, h: 1.45, rot: R.range(-0.4, 0.4) + (R.chance(0.5) ? Math.PI / 2 : 0) });
    for (let i = 0; i < 4; i++) out.push({ kind: 'cone', x: cx + R.range(-w / 2.5, w / 2.5), z: cz + R.range(-d / 2.5, d / 2.5), w: 0.4, d: 0.4, h: 0.6, rot: R.range(0, 6), variant: Math.floor(R.next() * 3), tipped: R.chance(0.3) });
  } else {
    for (let i = 0; i < 5; i++) out.push({ kind: 'rubble', x: cx + R.range(-w / 3, w / 3), z: cz + R.range(-d / 3, d / 3), w: R.range(2, 4), d: R.range(2, 4), h: R.range(0.8, 2), rot: R.range(0, 3) });
    out.push({ kind: 'shed', x: cx, z: cz, w: w * 0.5, d: d * 0.5, h: 3, faces: 15, seed: Math.floor(R.next() * 1e6), style: 0 });
  }
}

/** street end at the map edge: jersey barriers across the asphalt, type-3 barriers + cones in front */
function barricade(R: R, p: Pt, dir: Pt, a: number, out: Block[], seedOf: () => number) {
  const acrossX = dir.z !== 0; // barrier line runs along x when the street runs along z
  const yaw = acrossX ? 0 : Math.PI / 2;
  const n = Math.ceil((2 * a + 2 * SW) / 2.5);
  for (let i = 0; i < n; i++) {
    if (R.chance(0.1)) continue; // a gap someone pushed through
    const t = -(n * 2.5) / 2 + (i + 0.5) * 2.5;
    const back = 0.8 + R.range(-0.15, 0.15);
    out.push({ kind: 'jersey', x: p.x - dir.x * back + (acrossX ? t : 0), z: p.z - dir.z * back + (acrossX ? 0 : t), w: 2.5, d: 0.8, h: 1.1, rot: yaw + R.range(-0.08, 0.08), variant: Math.floor(R.next() * 4) });
  }
  for (let i = 0; i < 2; i++) {
    const t = R.range(-a + 1, a - 1);
    out.push({ kind: 'barrier', x: p.x - dir.x * 2.6 + (acrossX ? t : 0), z: p.z - dir.z * 2.6 + (acrossX ? 0 : t), w: 2.2, d: 1, h: 1.5, rot: yaw + R.range(-0.25, 0.25), variant: R.chance(0.6) ? 0 : 1 });
  }
  for (let i = 0; i < 5; i++) {
    const t = R.range(-a, a);
    out.push({ kind: 'cone', x: p.x - dir.x * R.range(2, 5) + (acrossX ? t : 0), z: p.z - dir.z * R.range(2, 5) + (acrossX ? 0 : t), w: 0.4, d: 0.4, h: 0.6, rot: R.range(0, 6), variant: Math.floor(R.next() * 3), tipped: R.chance(0.35) });
  }
  // the view down the street ends on a building facing back up it
  const bw = 2 * a + 2 * SW + 6;
  out.push({ kind: 'bldg', x: p.x + dir.x * 7, z: p.z + dir.z * 7, w: acrossX ? bw : 12, d: acrossX ? 12 : bw, h: 3 * Math.round(R.range(3, 5)), faces: dir.x > 0 ? 2 : dir.x < 0 ? 1 : dir.z > 0 ? 8 : 4, seed: seedOf(), style: Math.floor(R.next() * 3) });
}

/** an abandoned checkpoint at one junction of the escort route: cone chicane + type-2 barriers on the corners */
function checkpoint(R: R, route: Pt[], junctions: Junction[], out: Block[]) {
  const on = junctions.filter((j) => route.some((p) => Math.abs(p.x - j.x) < 0.1) && j.z < route[0].z - 10);
  if (!on.length) return;
  const j = pick(R, on);
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? -1 : 1;
    out.push({ kind: 'cone', x: j.x + side * R.range(0.5, j.ax - 0.6), z: j.z + j.az + 4 + i * 1.3, w: 0.4, d: 0.4, h: 0.6, rot: R.range(0, 6), variant: 2, tipped: R.chance(0.2) });
  }
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    out.push({ kind: 'barrier', x: j.x + sx * (j.ax + 1.2), z: j.z + sz * (j.az + 1.2), w: 0.8, d: 0.7, h: 1.2, rot: R.range(0, 3), variant: 2 });
  }
}

function wrecksAndFurniture(R: R, av: Line[], cr: Line[], xL: number, xR: number, zT: number, zB: number, route: Pt[], out: Block[]) {
  const nearJunction = (x: number, z: number, pad: number) => av.some((l) => cr.some((k) => Math.abs(x - l.c) < l.a + SW + pad && Math.abs(z - k.c) < k.a + SW + pad));
  const onRoute = (x: number, z: number) => {
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1];
      const b = route[i];
      if (Math.abs(a.x - b.x) < 0.1 && Math.abs(x - a.x) < 2.2 && z <= Math.max(a.z, b.z) + 2 && z >= Math.min(a.z, b.z) - 2) return true;
      if (Math.abs(a.z - b.z) < 0.1 && Math.abs(z - a.z) < 2.2 && x <= Math.max(a.x, b.x) + 2 && x >= Math.min(a.x, b.x) - 2) return true;
    }
    return false;
  };
  let cars = 0;
  const MAX_CARS = 12;
  // parked / crashed cars along the kerbs, never in a junction or in the middle of the team's lane
  for (const l of av) {
    for (let z = zT - 8; z > zB + 8; z -= R.range(9, 16)) {
      if (cars >= MAX_CARS || nearJunction(l.c, z, 2) || !R.chance(0.45)) continue;
      const side = R.chance(0.5) ? -1 : 1;
      const x = l.c + side * (l.a - 1.2);
      if (onRoute(x, z)) continue;
      out.push({ kind: 'car', x, z, w: 1.85, d: 4.4, h: 1.45, rot: R.range(-0.25, 0.25) });
      cars++;
    }
  }
  for (const k of cr) {
    for (let x = xL + 8; x < xR - 8; x += R.range(9, 16)) {
      if (cars >= MAX_CARS || nearJunction(x, k.c, 2) || !R.chance(0.35)) continue;
      const side = R.chance(0.5) ? -1 : 1;
      const z = k.c + side * (k.a - 1.2);
      if (onRoute(x, z)) continue;
      out.push({ kind: 'car', x, z, w: 1.85, d: 4.4, h: 1.45, rot: Math.PI / 2 + R.range(-0.25, 0.25) });
      cars++;
    }
  }
  // bollards on the junction corners, planters and dumpsters on the sidewalks, scattered knocked-over cones
  for (const l of av)
    for (const k of cr) {
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        if (!R.chance(0.55)) continue;
        const v = Math.floor(R.next() * 3);
        for (let i = 0; i < 3; i++) out.push({ kind: 'bollard', x: l.c + sx * (l.a + 0.45), z: k.c + sz * (k.a + SW + 0.8 + i * 1.4), w: 0.3, d: 0.3, h: 1.2, variant: v });
      }
    }
  for (const l of av) {
    for (let z = zT - 5; z > zB + 5; z -= R.range(7, 14)) {
      if (nearJunction(l.c, z, 1)) continue;
      const side = R.chance(0.5) ? -1 : 1;
      const r = R.next();
      const x = l.c + side * (l.a + SW * 0.5);
      if (r < 0.3) out.push({ kind: 'planter', x, z, w: 1.9, d: 1.7, h: 0.5, rot: Math.PI / 2 });
      else if (r < 0.45) out.push({ kind: 'dumpster', x: l.c + side * (l.a + SW - 0.9), z, w: 1.5, d: 2.0, h: 1.3, rot: R.range(-0.1, 0.1) });
      else if (r < 0.6) out.push({ kind: 'cone', x: l.c + side * R.range(0.5, l.a), z, w: 0.4, d: 0.4, h: 0.6, rot: R.range(0, 6), variant: Math.floor(R.next() * 3), tipped: true });
      else if (r < 0.7) out.push({ kind: 'rubble', x: l.c + side * (l.a + SW - 0.9), z, w: 1.6, d: 2.2, h: 0.6, rot: R.range(0, 3) });
    }
  }
  for (const k of cr) {
    for (let x = xL + 5; x < xR - 5; x += R.range(8, 15)) {
      if (nearJunction(x, k.c, 1)) continue;
      const side = R.chance(0.5) ? -1 : 1;
      const r = R.next();
      if (r < 0.25) out.push({ kind: 'planter', x, z: k.c + side * (k.a + SW * 0.5), w: 1.9, d: 1.7, h: 0.5 });
      else if (r < 0.4) out.push({ kind: 'barrel', x, z: k.c + side * (k.a + SW - 0.6), w: 0.6, d: 0.6, h: 0.9 });
      else if (r < 0.55) out.push({ kind: 'cone', x, z: k.c + side * R.range(0.5, k.a), w: 0.4, d: 0.4, h: 0.6, rot: R.range(0, 6), variant: Math.floor(R.next() * 3), tipped: true });
    }
  }
}
