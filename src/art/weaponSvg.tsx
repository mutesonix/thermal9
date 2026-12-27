import React from 'react';
import { ATTACHMENT_BY_ID, WEAPON_BY_ID, WEAPON_SLOTS, type AttachmentSlot, type OpticMode } from '../config/balance';

// ============================================================================
// WEAPON TECHNICAL ILLUSTRATIONS (side profile, muzzle to the right)
// Every gun is assembled from real-proportioned parts (metres) — stock, lower/upper receiver,
// pistol grip + trigger guard, magazine, handguard with M-LOK slots, Picatinny rail teeth,
// barrel, muzzle device, sights, bipod — so mounted attachments sit on true mount points:
//   muzzle → barrel end · optic → top rail over the receiver · rail → handguard top-front
//   underbarrel → handguard bottom · magazine → magwell · trigger → trigger guard · ammo → ejection port
// ============================================================================

type Stock = 'collapsible' | 'fixed' | 'precision' | 'brace' | 'none' | 'folding' | 'shotgun' | 'barrett';
type Mag = 'stanag' | 'curved' | 'pistol' | 'smg' | 'vector' | 'tube' | 'box' | 'belt' | 'heavy' | 'none';
type Muzzle = 'birdcage' | 'brake' | 'thread' | 'none' | 'brakeLarge' | 'flash';

interface GunSpec {
  L: number; // overall length (m)
  stock: Stock;
  stockLen: number;
  recv: [number, number]; // receiver x-range
  recvH: number; // receiver height (top at 0)
  grip: number; // x of pistol grip
  mag: Mag;
  magX: number;
  magLen: number;
  hg: [number, number] | null; // handguard x-range
  hgH: number;
  barrelD: number;
  muzzle: Muzzle;
  rail: [number, number] | null; // top picatinny
  bipod?: boolean;
  pump?: boolean; // shotgun forend
  ironSights?: boolean;
  carryHandle?: boolean;
  slide?: boolean; // handgun slide
}

const SPECS: Record<string, GunSpec> = {
  G19: { L: 0.19, stock: 'none', stockLen: 0, recv: [0, 0.185], recvH: 0.034, grip: 0.028, mag: 'pistol', magX: 0.03, magLen: 0.1, hg: null, hgH: 0, barrelD: 0.012, muzzle: 'none', rail: [0.11, 0.16], slide: true },
  M9A4: { L: 0.22, stock: 'none', stockLen: 0, recv: [0, 0.205], recvH: 0.036, grip: 0.03, mag: 'pistol', magX: 0.032, magLen: 0.11, hg: null, hgH: 0, barrelD: 0.013, muzzle: 'thread', rail: [0.12, 0.18], slide: true },
  SAK357: { L: 0.28, stock: 'none', stockLen: 0, recv: [0, 0.14], recvH: 0.05, grip: 0.03, mag: 'none', magX: 0.03, magLen: 0, hg: null, hgH: 0, barrelD: 0.016, muzzle: 'none', rail: [0.03, 0.1], ironSights: true },
  MP5: { L: 0.7, stock: 'collapsible', stockLen: 0.2, recv: [0.2, 0.47], recvH: 0.06, grip: 0.27, mag: 'smg', magX: 0.4, magLen: 0.17, hg: [0.47, 0.6], hgH: 0.05, barrelD: 0.018, muzzle: 'thread', rail: [0.24, 0.44], ironSights: true },
  VEC: { L: 0.62, stock: 'folding', stockLen: 0.18, recv: [0.18, 0.48], recvH: 0.085, grip: 0.24, mag: 'vector', magX: 0.27, magLen: 0.16, hg: [0.48, 0.56], hgH: 0.05, barrelD: 0.018, muzzle: 'thread', rail: [0.2, 0.47] },
  M4: { L: 0.84, stock: 'collapsible', stockLen: 0.26, recv: [0.26, 0.5], recvH: 0.055, grip: 0.31, mag: 'stanag', magX: 0.4, magLen: 0.18, hg: [0.5, 0.72], hgH: 0.05, barrelD: 0.016, muzzle: 'birdcage', rail: [0.27, 0.71] },
  AK74: { L: 0.94, stock: 'folding', stockLen: 0.27, recv: [0.27, 0.59], recvH: 0.055, grip: 0.34, mag: 'curved', magX: 0.44, magLen: 0.2, hg: [0.59, 0.76], hgH: 0.052, barrelD: 0.016, muzzle: 'brake', rail: [0.3, 0.75], ironSights: true },
  H416: { L: 0.9, stock: 'collapsible', stockLen: 0.26, recv: [0.26, 0.52], recvH: 0.058, grip: 0.31, mag: 'stanag', magX: 0.41, magLen: 0.18, hg: [0.52, 0.8], hgH: 0.054, barrelD: 0.017, muzzle: 'flash', rail: [0.27, 0.79] },
  SPEAR: { L: 0.98, stock: 'folding', stockLen: 0.25, recv: [0.25, 0.54], recvH: 0.064, grip: 0.31, mag: 'box', magX: 0.42, magLen: 0.15, hg: [0.54, 0.86], hgH: 0.058, barrelD: 0.019, muzzle: 'brake', rail: [0.26, 0.85] },
  M870: { L: 0.95, stock: 'shotgun', stockLen: 0.33, recv: [0.33, 0.55], recvH: 0.07, grip: 0.37, mag: 'tube', magX: 0.55, magLen: 0.33, hg: null, hgH: 0, barrelD: 0.022, muzzle: 'none', rail: [0.36, 0.53], pump: true, ironSights: true },
  BEN: { L: 1.01, stock: 'collapsible', stockLen: 0.3, recv: [0.3, 0.56], recvH: 0.07, grip: 0.34, mag: 'tube', magX: 0.56, magLen: 0.36, hg: [0.56, 0.75], hgH: 0.042, barrelD: 0.022, muzzle: 'none', rail: [0.32, 0.54], ironSights: true },
  SR25: { L: 1.03, stock: 'precision', stockLen: 0.28, recv: [0.28, 0.56], recvH: 0.062, grip: 0.33, mag: 'box', magX: 0.44, magLen: 0.13, hg: [0.56, 0.86], hgH: 0.056, barrelD: 0.02, muzzle: 'brake', rail: [0.29, 0.85] },
  M82: { L: 1.45, stock: 'barrett', stockLen: 0.36, recv: [0.36, 0.86], recvH: 0.1, grip: 0.43, mag: 'heavy', magX: 0.55, magLen: 0.15, hg: [0.86, 1.05], hgH: 0.08, barrelD: 0.03, muzzle: 'brakeLarge', rail: [0.45, 0.85], bipod: true, carryHandle: true },
  M249: { L: 0.89, stock: 'collapsible', stockLen: 0.25, recv: [0.25, 0.6], recvH: 0.09, grip: 0.31, mag: 'belt', magX: 0.42, magLen: 0.15, hg: [0.6, 0.74], hgH: 0.06, barrelD: 0.02, muzzle: 'flash', rail: [0.33, 0.58], bipod: true, carryHandle: true },
  RPK: { L: 1.06, stock: 'fixed', stockLen: 0.28, recv: [0.28, 0.6], recvH: 0.056, grip: 0.35, mag: 'curved', magX: 0.45, magLen: 0.27, hg: [0.6, 0.76], hgH: 0.05, barrelD: 0.017, muzzle: 'flash', rail: [0.31, 0.58], bipod: true, ironSights: true },
  PKM: { L: 1.19, stock: 'fixed', stockLen: 0.34, recv: [0.34, 0.75], recvH: 0.085, grip: 0.42, mag: 'belt', magX: 0.55, magLen: 0.17, hg: [0.75, 0.88], hgH: 0.04, barrelD: 0.022, muzzle: 'flash', rail: [0.45, 0.72], bipod: true, carryHandle: true },
  M2: { L: 1.65, stock: 'none', stockLen: 0.18, recv: [0.12, 0.95], recvH: 0.18, grip: 0.06, mag: 'belt', magX: 0.55, magLen: 0.22, hg: [0.95, 1.12], hgH: 0.08, barrelD: 0.03, muzzle: 'flash', rail: [0.4, 0.8], bipod: true },
};

// --- palette (grayscale; the card applies the optic tint) -------------------------------
const PAL = {
  metal: '#c9cfcb',
  metalDark: '#8f9893',
  poly: '#aeb6b1',
  shadow: '#4d5651',
  line: '#3a423e',
  detail: '#6e7873',
  highlight: '#e6ebe8',
  att: '#dfe5e1', // attachments slightly brighter so they read as added parts
};

interface Anchors {
  muzzle: [number, number];
  optic: [number, number];
  rail: [number, number];
  underbarrel: [number, number];
  magazine: [number, number];
  trigger: [number, number];
  ammo: [number, number];
}

/** Pixel-space geometry for a spec (viewBox 0 0 480 150, barrel axis at y = 62) */
function layout(spec: GunSpec) {
  // handguns would otherwise be blown up 5x; cap the scale and centre them
  const pxPerM = Math.min(410 / spec.L, 1150);
  const ox = 28 + (410 - spec.L * pxPerM) / 2;
  const X = (m: number) => ox + m * pxPerM;
  const S = (m: number) => m * pxPerM;
  const top = 62 - S(spec.recvH) * 0.55; // receiver top line
  const bot = top + S(spec.recvH);
  return { X, S, top, bot, pxPerM };
}

function railTeeth(x0: number, x1: number, y: number, s: number, fill: string) {
  const els: React.ReactElement[] = [];
  const pitch = Math.max(3, s * 0.01);
  els.push(<rect key="rb" x={x0} y={y - pitch * 0.55} width={x1 - x0} height={pitch * 0.55} fill={fill} />);
  for (let x = x0 + pitch * 0.3, i = 0; x < x1 - pitch * 0.4; x += pitch, i++) {
    els.push(<rect key={`t${i}`} x={x} y={y - pitch * 1.05} width={pitch * 0.55} height={pitch * 0.55} fill={fill} />);
  }
  return els;
}

function buildGun(spec: GunSpec, attachments: readonly string[], gid = 'g'): { body: React.ReactElement; anchors: Anchors; scale: number } {
  const { X, S, top, bot } = layout(spec);
  // shaded fills (vertical gradients) give each part a machined / moulded read instead of flat cut-outs
  const C = {
    ...PAL,
    metal: `url(#${gid}-metal)`,
    metalDark: `url(#${gid}-dark)`,
    poly: `url(#${gid}-poly)`,
    att: `url(#${gid}-att)`,
  };
  const y0 = 62;
  const has = (id: string) => attachments.includes(id);
  const parts: React.ReactElement[] = [];
  const p = (key: string, el: React.ReactElement) => parts.push(React.cloneElement(el, { key }));
  const sw = 1.1;

  const barrelEnd = spec.L - (spec.muzzle === 'none' ? 0 : spec.muzzle === 'brakeLarge' ? 0.1 : 0.05);
  const bR = Math.max(1.6, S(spec.barrelD) / 2);

  // ---------------------------------------------------------------- stock
  const sx0 = X(0);
  const sx1 = X(spec.stockLen);
  if (spec.stock === 'collapsible') {
    p('buffer', <rect x={sx0 + S(0.05)} y={top + 2} width={sx1 - sx0 - S(0.05)} height={S(0.03)} fill={C.metalDark} stroke={C.line} strokeWidth={sw} />);
    p('stock', <path d={`M${sx0},${top - 2} L${sx0 + S(0.16)},${top} L${sx0 + S(0.17)},${top + S(0.05)} L${sx0 + S(0.1)},${bot + S(0.045)} L${sx0},${bot + S(0.055)} Z`} fill={C.poly} stroke={C.line} strokeWidth={sw} />);
    p('butt', <rect x={sx0 - 2} y={top - 2} width={5} height={bot + S(0.055) - top + 2} fill={C.shadow} />);
  } else if (spec.stock === 'fixed' || spec.stock === 'shotgun') {
    p('stock', <path d={`M${sx0},${top + S(0.005)} L${sx1},${top + S(0.012)} L${sx1},${bot - S(0.005)} L${sx0 + S(0.08)},${bot + S(0.06)} L${sx0},${bot + S(0.07)} Z`} fill={C.poly} stroke={C.line} strokeWidth={sw} />);
    p('butt', <rect x={sx0 - 2.5} y={top} width={5} height={bot + S(0.07) - top} fill={C.shadow} />);
  } else if (spec.stock === 'precision') {
    p('stock', <path d={`M${sx0},${top - S(0.02)} H${sx0 + S(0.2)} L${sx1},${top + S(0.01)} V${bot} L${sx0 + S(0.16)},${bot + S(0.02)} L${sx0 + S(0.05)},${bot + S(0.075)} H${sx0} Z`} fill={C.poly} stroke={C.line} strokeWidth={sw} />);
    p('cheek', <rect x={sx0 + S(0.04)} y={top - S(0.035)} width={S(0.13)} height={S(0.018)} fill={C.metalDark} stroke={C.line} strokeWidth={0.8} />);
    p('monopod', <rect x={sx0 + S(0.05)} y={bot + S(0.075)} width={3} height={S(0.03)} fill={C.metalDark} />);
  } else if (spec.stock === 'folding') {
    p('stock', <path d={`M${sx0},${top} H${sx1 - S(0.02)} L${sx1},${top + S(0.02)} V${bot - S(0.01)} H${sx1 - S(0.03)} L${sx0 + S(0.05)},${bot + S(0.04)} H${sx0} Z M${sx0 + S(0.05)},${top + S(0.02)} H${sx1 - S(0.05)} V${bot - S(0.015)} H${sx0 + S(0.06)} Z`} fill={C.poly} fillRule="evenodd" stroke={C.line} strokeWidth={sw} />);
    p('hinge', <circle cx={sx1 - S(0.012)} cy={top + S(0.03)} r={S(0.008)} fill={C.shadow} />);
  } else if (spec.stock === 'barrett') {
    p('stock', <path d={`M${sx0},${top + S(0.01)} H${sx1} V${bot + S(0.02)} L${sx0 + S(0.12)},${bot + S(0.05)} L${sx0},${bot + S(0.09)} Z`} fill={C.metalDark} stroke={C.line} strokeWidth={sw} />);
    p('pad', <rect x={sx0 - 4} y={top} width={6} height={bot + S(0.09) - top} fill={C.shadow} />);
    p('monopod', <rect x={sx0 + S(0.1)} y={bot + S(0.05)} width={4} height={S(0.07)} fill={C.metalDark} />);
  }

  // ---------------------------------------------------------------- receiver
  const rx0 = X(spec.recv[0]);
  const rx1 = X(spec.recv[1]);
  if (spec.slide) {
    // handgun: polymer frame + steel slide with serrations
    p('frame', <path d={`M${rx0},${bot - S(0.006)} H${rx1 - S(0.02)} L${rx1 - S(0.03)},${bot + S(0.008)} H${X(spec.grip + 0.035)} V${bot + S(0.004)} H${rx0} Z`} fill={C.poly} stroke={C.line} strokeWidth={sw} />);
    p('slide', <rect x={rx0} y={top} width={rx1 - rx0} height={bot - top} rx={2} fill={C.metal} stroke={C.line} strokeWidth={sw} />);
    for (let i = 0; i < 7; i++) p(`ser${i}`, <line x1={rx0 + 5 + i * 3.2} y1={top + 3} x2={rx0 + 5 + i * 3.2} y2={bot - 3} stroke={C.detail} strokeWidth={1.2} />);
    p('port', <rect x={X(0.07)} y={top + 2} width={S(0.03)} height={(bot - top) * 0.4} fill={C.shadow} />);
    p('rearsight', <rect x={rx0 + 2} y={top - 3} width={4} height={3} fill={C.shadow} />);
    p('frontsight', <rect x={rx1 - 6} y={top - 3} width={3} height={3} fill={C.shadow} />);
  } else {
    p('upper', <path d={`M${rx0},${top} H${rx1} V${(top + bot) / 2} H${rx0} Z`} fill={C.metal} stroke={C.line} strokeWidth={sw} />);
    p('lower', <path d={`M${rx0},${(top + bot) / 2} H${rx1} V${bot - 2} Q${rx1},${bot} ${rx1 - 3},${bot} H${rx0 + 3} Q${rx0},${bot} ${rx0},${bot - 2} Z`} fill={C.metalDark} stroke={C.line} strokeWidth={sw} />);
    // ejection port + dust cover + forward assist / charging handle details
    p('port', <rect x={X((spec.recv[0] + spec.recv[1]) / 2 - 0.02)} y={top + (bot - top) * 0.18} width={S(0.05)} height={(bot - top) * 0.22} fill={C.shadow} />);
    p('pins', <g>{[0.25, 0.75].map((f, i) => <circle key={i} cx={rx0 + (rx1 - rx0) * f} cy={(top + bot) / 2 + (bot - top) * 0.22} r={1.4} fill={C.shadow} />)}</g>);
    p('selector', <circle cx={X(spec.grip + 0.02)} cy={(top + bot) / 2 + (bot - top) * 0.12} r={2.2} fill={C.highlight} stroke={C.line} strokeWidth={0.7} />);
  }

  // ---------------------------------------------------------------- pistol grip & trigger guard
  const gx = X(spec.grip);
  const gw = S(0.032);
  const gh = S(spec.slide ? 0.095 : 0.11);
  p('grip', <path d={`M${gx},${bot - 1} L${gx + gw},${bot - 1} L${gx + gw - S(0.012)},${bot + gh} Q${gx - S(0.01)},${bot + gh + 3} ${gx - S(0.02)},${bot + gh - 4} Z`} fill={C.poly} stroke={C.line} strokeWidth={sw} />);
  for (let i = 1; i < 4; i++) p(`gs${i}`, <line x1={gx - S(0.002) * i} y1={bot + (gh * i) / 4} x2={gx + gw - S(0.008)} y2={bot + (gh * i) / 4 - 1} stroke={C.detail} strokeWidth={0.8} />);
  const tgx0 = gx + gw - 1;
  const tgx1 = tgx0 + S(spec.slide ? 0.045 : 0.06);
  p('guard', <path d={`M${tgx0},${bot} V${bot + S(0.035)} H${tgx1 - 4} Q${tgx1},${bot + S(0.035)} ${tgx1},${bot}`} fill="none" stroke={C.line} strokeWidth={1.8} />);
  const trig = has('geissele');
  p('trigger', <path d={`M${tgx0 + S(0.02)},${bot} q${trig ? -1 : 2},${S(0.018)} ${trig ? -1 : -3},${S(0.024)}`} fill="none" stroke={trig ? C.highlight : C.shadow} strokeWidth={trig ? 2.4 : 1.8} />);

  // ---------------------------------------------------------------- magazine
  const mx = X(spec.magX);
  const ml = S(spec.magLen);
  const extMag = has('surefire_60') && spec.mag === 'stanag';
  let magBottom = bot;
  if (spec.mag === 'stanag') {
    const len = extMag ? ml * 1.65 : ml;
    const w = S(0.07);
    p('mag', <path d={`M${mx},${bot - 1} H${mx + w} L${mx + w + len * 0.12},${bot + len} H${mx + len * 0.12} Z`} fill={extMag ? C.att : C.metalDark} stroke={C.line} strokeWidth={sw} />);
    for (let i = 1; i < (extMag ? 7 : 4); i++) p(`mr${i}`, <line x1={mx + 3 + (len * 0.12 * i) / (extMag ? 7 : 4)} y1={bot + (len * i) / (extMag ? 7 : 4)} x2={mx + w - 3 + (len * 0.12 * i) / (extMag ? 7 : 4)} y2={bot + (len * i) / (extMag ? 7 : 4)} stroke={C.detail} strokeWidth={0.8} />);
    p('magwell', <rect x={mx - 2} y={bot - S(0.02)} width={w + 4} height={S(0.03)} fill={C.metalDark} stroke={C.line} strokeWidth={sw} />);
    magBottom = bot + len;
  } else if (spec.mag === 'curved') {
    const w = S(0.07);
    p('mag', <path d={`M${mx},${bot - 1} H${mx + w} Q${mx + w + ml * 0.25},${bot + ml * 0.6} ${mx + w + ml * 0.5},${bot + ml} L${mx + ml * 0.5},${bot + ml * 1.05} Q${mx + ml * 0.2},${bot + ml * 0.6} ${mx},${bot - 1} Z`} fill={C.metalDark} stroke={C.line} strokeWidth={sw} />);
    p('magrib', <path d={`M${mx + w * 0.5},${bot + 2} Q${mx + w * 0.5 + ml * 0.25},${bot + ml * 0.6} ${mx + w * 0.4 + ml * 0.5},${bot + ml}`} fill="none" stroke={C.detail} strokeWidth={0.9} />);
    magBottom = bot + ml;
  } else if (spec.mag === 'pistol') {
    // flush magazine in the grip: show baseplate only
    p('baseplate', <rect x={gx - S(0.02)} y={bot + gh - 3} width={gw + 2} height={4} fill={C.metalDark} />);
  } else if (spec.mag === 'smg' || spec.mag === 'vector') {
    const w = S(spec.mag === 'vector' ? 0.035 : 0.05);
    const curve = spec.mag === 'smg' ? ml * 0.22 : 0;
    p('mag', <path d={`M${mx},${bot - 1} H${mx + w} Q${mx + w + curve},${bot + ml * 0.6} ${mx + w + curve * 1.4},${bot + ml} H${mx + curve * 1.4} Q${mx + curve * 0.5},${bot + ml * 0.6} ${mx},${bot - 1} Z`} fill={C.metalDark} stroke={C.line} strokeWidth={sw} />);
    magBottom = bot + ml;
  } else if (spec.mag === 'box' || spec.mag === 'heavy') {
    const w = S(spec.mag === 'heavy' ? 0.12 : 0.085);
    p('mag', <path d={`M${mx},${bot - 1} H${mx + w} L${mx + w + 2},${bot + ml} H${mx + 2} Z`} fill={C.metalDark} stroke={C.line} strokeWidth={sw} />);
    p('magbase', <rect x={mx} y={bot + ml - 2} width={w + 4} height={4} fill={C.shadow} />);
    magBottom = bot + ml;
  } else if (spec.mag === 'belt') {
    const w = S(0.11);
    p('ammobox', <rect x={mx} y={bot + 2} width={w} height={ml} rx={2} fill={C.poly} stroke={C.line} strokeWidth={sw} />);
    p('boxlid', <rect x={mx + 3} y={bot + 6} width={w - 6} height={ml * 0.18} fill={C.metalDark} />);
    for (let i = 0; i < 6; i++) p(`link${i}`, <rect x={mx + w - 4 + i * 0} y={bot - 2 - i * 2.2} width={6} height={2} fill={C.highlight} stroke={C.line} strokeWidth={0.5} transform={`rotate(${-20 + i * 6} ${mx + w} ${bot})`} />);
    magBottom = bot + ml;
  }

  // ---------------------------------------------------------------- handguard / pump / barrel
  if (spec.hg) {
    const hx0 = X(spec.hg[0]);
    const hx1 = X(spec.hg[1]);
    const hh = S(spec.hgH);
    p('hg', <rect x={hx0} y={y0 - hh / 2} width={hx1 - hx0} height={hh} rx={2} fill={C.poly} stroke={C.line} strokeWidth={sw} />);
    for (let x = hx0 + 6, i = 0; x < hx1 - 8; x += 9, i++) p(`mlok${i}`, <rect x={x} y={y0 + hh * 0.05} width={5} height={hh * 0.22} rx={1.5} fill={C.shadow} />);
    p('hgEnd', <rect x={hx1 - 3} y={y0 - hh / 2 + 2} width={3} height={hh - 4} fill={C.metalDark} />);
  }
  if (spec.pump) {
    const px0 = X(spec.magX + 0.04);
    p('tube', <rect x={X(spec.magX)} y={y0 + bR + 1} width={S(spec.magLen)} height={S(0.025)} rx={3} fill={C.metalDark} stroke={C.line} strokeWidth={sw} />);
    p('forend', <rect x={px0} y={y0 + bR - 2} width={S(0.17)} height={S(0.045)} rx={4} fill={C.poly} stroke={C.line} strokeWidth={sw} />);
    for (let i = 0; i < 8; i++) p(`fr${i}`, <line x1={px0 + 6 + i * 7} y1={y0 + bR + 1} x2={px0 + 6 + i * 7} y2={y0 + bR + S(0.04) - 3} stroke={C.detail} strokeWidth={1} />);
  } else if (spec.mag === 'tube') {
    p('tube', <rect x={X(spec.magX)} y={y0 + bR + 1} width={S(spec.magLen)} height={S(0.024)} rx={3} fill={C.metalDark} stroke={C.line} strokeWidth={sw} />);
  }
  const barrelStart = spec.hg ? X(spec.hg[1]) : rx1;
  const bx1 = X(barrelEnd);
  if (bx1 > barrelStart) {
    p('barrel', <rect x={barrelStart - 2} y={y0 - bR} width={bx1 - barrelStart + 2} height={bR * 2} fill={C.metal} stroke={C.line} strokeWidth={sw} />);
    if (spec.bipod) {
      const bpX = X((spec.hg ? spec.hg[1] : spec.recv[1]) - 0.02);
      p('bipodL', <line x1={bpX} y1={y0 + bR} x2={bpX + S(0.08)} y2={y0 + S(0.2)} stroke={C.metalDark} strokeWidth={3} strokeLinecap="round" />);
      p('bipodR', <line x1={bpX + 4} y1={y0 + bR} x2={bpX - S(0.05)} y2={y0 + S(0.19)} stroke={C.detail} strokeWidth={2.4} strokeLinecap="round" />);
    }
    if (spec.ironSights || spec.stock === 'folding') {
      p('fsb', <path d={`M${bx1 - S(0.06)},${y0 - bR} V${y0 - bR - S(0.035)} H${bx1 - S(0.045)} V${y0 - bR} Z`} fill={C.metalDark} stroke={C.line} strokeWidth={0.8} />);
    }
  }
  // gas block for rifles with handguards
  if (spec.hg && !spec.pump && spec.mag !== 'belt' && spec.mag !== 'tube') {
    p('gasblock', <rect x={X(spec.hg[1]) + 2} y={y0 - bR - 2} width={S(0.025)} height={bR * 2 + 4} fill={C.metalDark} stroke={C.line} strokeWidth={0.8} />);
  }

  // ---------------------------------------------------------------- muzzle device
  const muzzleX = X(spec.L);
  const suppressed = has('socom_rc2') && WEAPON_SLOTS[categoryOf(spec)].includes('muzzle');
  if (!suppressed) {
    const md = (len: number, h: number, fill = C.metalDark) => <rect x={bx1} y={y0 - h / 2} width={len} height={h} rx={1} fill={fill} stroke={C.line} strokeWidth={0.9} />;
    if (spec.muzzle === 'birdcage' || spec.muzzle === 'flash') {
      p('muzzle', md(S(0.05), bR * 2.4));
      for (let i = 0; i < 3; i++) p(`slot${i}`, <rect x={bx1 + 3 + i * (S(0.05) / 3.2)} y={y0 - bR * 0.8} width={1.6} height={bR * 1.6} fill={C.shadow} />);
    } else if (spec.muzzle === 'brake' || spec.muzzle === 'brakeLarge') {
      const len = S(spec.muzzle === 'brakeLarge' ? 0.1 : 0.05);
      p('muzzle', md(len, bR * (spec.muzzle === 'brakeLarge' ? 3 : 2.6)));
      for (let i = 0; i < (spec.muzzle === 'brakeLarge' ? 2 : 3); i++) p(`port${i}`, <rect x={bx1 + len * (0.2 + i * 0.3)} y={y0 - bR * 1.1} width={len * 0.12} height={bR * 2.2} fill={C.shadow} />);
    } else if (spec.muzzle === 'thread') {
      p('muzzle', md(Math.max(3, S(0.012)), bR * 1.6, C.metal));
    }
  }

  // ---------------------------------------------------------------- top rail / carry handle
  if (spec.rail) p('rail', <g>{railTeeth(X(spec.rail[0]), X(spec.rail[1]), top, S(0.5), C.metalDark)}</g>);
  if (spec.carryHandle && !attachments.some((a) => ATTACHMENT_BY_ID[a]?.slot === 'optic')) {
    const cx = X((spec.recv[0] + spec.recv[1]) / 2);
    p('carry', <path d={`M${cx - S(0.08)},${top - 2} V${top - S(0.05)} H${cx + S(0.08)} V${top - 2}`} fill="none" stroke={C.metalDark} strokeWidth={3} />);
  }

  // ---------------------------------------------------------------- anchors (mount points)
  const opticX = X(spec.rail ? (spec.rail[0] + Math.min(spec.rail[1], spec.recv[1])) / 2 : (spec.recv[0] + spec.recv[1]) / 2);
  const railX = spec.hg ? X(spec.hg[0] + (spec.hg[1] - spec.hg[0]) * 0.6) : spec.slide ? X(spec.recv[1] - 0.04) : X(spec.recv[1] - 0.05);
  const anchors: Anchors = {
    muzzle: [muzzleX, y0],
    optic: [opticX, top - 4],
    rail: [railX, spec.hg ? y0 - S(spec.hgH) / 2 - 2 : bot + 2],
    underbarrel: [spec.hg ? X(spec.hg[0] + (spec.hg[1] - spec.hg[0]) * 0.35) : X(spec.recv[1] - 0.05), spec.hg ? y0 + S(spec.hgH) / 2 : bot],
    magazine: [mx + S(0.035), Math.max(bot + 8, (bot + magBottom) / 2)],
    trigger: [tgx0 + S(0.02), bot + S(0.02)],
    ammo: [X((spec.recv[0] + spec.recv[1]) / 2 - 0.01), top + (bot - top) * 0.3],
  };

  // ---------------------------------------------------------------- mounted attachments
  const S01 = (m: number) => S(m);
  for (const id of attachments) {
    const def = ATTACHMENT_BY_ID[id];
    if (!def || !WEAPON_SLOTS[categoryOf(spec)].includes(def.slot)) continue;
    if (id === 'socom_rc2') {
      const len = Math.max(22, S01(0.17));
      const h = Math.max(bR * 3.2, 9);
      // threads straight onto the barrel (replaces the flash hider / brake)
      const sx = bx1 - 2;
      p('supp', <g>
        <rect x={sx} y={y0 - h / 2} width={len} height={h} rx={h * 0.35} fill={C.att} stroke={C.line} strokeWidth={1.2} />
        {[0.25, 0.45, 0.65].map((f, i) => <line key={i} x1={sx + len * f} y1={y0 - h / 2 + 1.5} x2={sx + len * f} y2={y0 + h / 2 - 1.5} stroke={C.detail} strokeWidth={0.9} />)}
      </g>);
      anchors.muzzle = [sx + len, y0];
    } else if (id === 'lpvo') {
      const [ax, ay] = anchors.optic;
      const len = Math.max(48, S01(0.27));
      const r = Math.max(4.5, S01(0.017));
      p('lpvo', <g>
        {[-0.28, 0.28].map((f, i) => <rect key={i} x={ax + len * f - 3} y={ay - r - 4} width={6} height={r + 6} fill={C.metalDark} stroke={C.line} strokeWidth={0.8} />)}
        <path d={`M${ax - len / 2},${ay - r * 2.6} L${ax - len * 0.33},${ay - r * 2} H${ax + len * 0.3} L${ax + len / 2},${ay - r * 2.9} V${ay - r * 0.4} L${ax + len * 0.3},${ay - r * 1.1} H${ax - len * 0.33} L${ax - len / 2},${ay - r * 0.6} Z`} fill={C.att} stroke={C.line} strokeWidth={1.2} />
        <rect x={ax - 4} y={ay - r * 3.3} width={8} height={r * 1.3} rx={1.5} fill={C.metalDark} stroke={C.line} strokeWidth={0.8} />
        <circle cx={ax + 6} cy={ay - r * 1.6} r={3} fill={C.metalDark} stroke={C.line} strokeWidth={0.8} />
      </g>);
    } else if (id === 'xm157') {
      const [ax, ay] = anchors.optic;
      const len = Math.max(44, S01(0.22));
      const h = Math.max(12, S01(0.06));
      p('xm157', <g>
        <rect x={ax - len / 2} y={ay - h - 2} width={len} height={h} rx={3} fill={C.att} stroke={C.line} strokeWidth={1.2} />
        <rect x={ax + len / 2 - 3} y={ay - h - 4} width={6} height={h + 4} rx={2} fill={C.metalDark} stroke={C.line} strokeWidth={0.8} />
        <rect x={ax - len * 0.2} y={ay - h - 7} width={len * 0.35} height={6} rx={1.5} fill={C.metalDark} stroke={C.line} strokeWidth={0.8} />
        <rect x={ax - len / 2 + 4} y={ay - h + 2} width={len * 0.3} height={h * 0.45} fill={C.shadow} />
      </g>);
    } else if (id === 't2_reddot') {
      const [ax, ay] = anchors.optic;
      const r = Math.max(5, S01(0.016));
      p('t2', <g>
        <path d={`M${ax - r * 1.6},${ay} H${ax + r * 1.6} L${ax + r},${ay - r * 0.9} H${ax - r} Z`} fill={C.metalDark} stroke={C.line} strokeWidth={0.8} />
        <rect x={ax - r * 1.3} y={ay - r * 2.9} width={r * 2.6} height={r * 2} rx={r * 0.9} fill={C.att} stroke={C.line} strokeWidth={1.1} />
        <rect x={ax - 2} y={ay - r * 3.4} width={4} height={r * 0.6} fill={C.metalDark} />
      </g>);
    } else if (id === 'peq15') {
      const [ax, ay] = anchors.rail;
      const w = Math.max(18, S01(0.09));
      const h = Math.max(8, S01(0.035));
      p('peq', <g>
        <rect x={ax - w / 2} y={ay - h} width={w} height={h} rx={1.5} fill={C.att} stroke={C.line} strokeWidth={1.1} />
        <circle cx={ax + w / 2 - 4} cy={ay - h / 2} r={2.4} fill={C.shadow} />
        <circle cx={ax + w / 2 - 9} cy={ay - h / 2} r={1.8} fill={C.shadow} />
      </g>);
    } else if (id === 'vfg') {
      const [ax, ay] = anchors.underbarrel;
      const h = Math.max(18, S01(0.09));
      const w = Math.max(7, S01(0.028));
      p('vfg', <path d={`M${ax - w / 2},${ay} H${ax + w / 2} L${ax + w / 2 - 1},${ay + h} Q${ax},${ay + h + 3} ${ax - w / 2 + 1},${ay + h} Z`} fill={C.att} stroke={C.line} strokeWidth={1.1} />);
    } else if (id === 'tungsten_ap') {
      const [ax, ay] = anchors.ammo;
      p('ap', <g>
        <rect x={ax - 9} y={ay - 2.5} width={14} height={5} rx={1} fill={C.att} stroke={C.line} strokeWidth={0.8} />
        <path d={`M${ax + 5},${ay - 2.5} Q${ax + 11},${ay} ${ax + 5},${ay + 2.5} Z`} fill={C.shadow} />
      </g>);
    }
  }

  return { body: <g>{parts}</g>, anchors, scale: 410 / spec.L };
}

function GunDefs({ gid }: { gid: string }) {
  const g = (id: string, a: string, b: string, c2: string) => (
    <linearGradient id={`${gid}-${id}`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor={a} />
      <stop offset="0.45" stopColor={b} />
      <stop offset="1" stopColor={c2} />
    </linearGradient>
  );
  return (
    <defs>
      {g('metal', '#eef2ef', '#c4cbc7', '#8c9590')}
      {g('dark', '#a9b2ad', '#7f8984', '#565f5a')}
      {g('poly', '#c6cdc9', '#a3aca7', '#79837e')}
      {g('att', '#ffffff', '#dfe5e1', '#a8b0ab')}
    </defs>
  );
}

function categoryOf(spec: GunSpec) {
  const entry = Object.entries(SPECS).find(([, s]) => s === spec);
  return WEAPON_BY_ID[entry?.[0] ?? 'M4']?.category ?? 'AR';
}

function tintClass(optic: OpticMode): string {
  return optic === 'nvg' ? 'optic-tint-nvg' : optic === 'bhot' ? 'optic-tint-bhot' : 'optic-tint-whot';
}

/** Weapon card / gunsmith illustration. With `onSlot`, mount points become clickable hotspots. */
export const GunSvg: React.FC<{
  weaponId: string;
  attachments?: readonly string[];
  optic: OpticMode;
  className?: string;
  onSlot?: (slot: AttachmentSlot) => void;
  activeSlot?: AttachmentSlot | null;
  showSlots?: boolean;
}> = ({ weaponId, attachments = [], optic, className = 'w-full h-16', onSlot, activeSlot, showSlots }) => {
  const spec = SPECS[weaponId] ?? SPECS.M4;
  const gid = 'gun' + React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const { body, anchors } = buildGun(spec, attachments, gid);
  const cat = WEAPON_BY_ID[weaponId]?.category ?? 'AR';
  const slots = WEAPON_SLOTS[cat];
  const occupied = new Set(attachments.map((a) => ATTACHMENT_BY_ID[a]?.slot));
  return (
    <svg viewBox="0 0 480 150" className={`${className} ${tintClass(optic)}`} preserveAspectRatio="xMidYMid meet">
      <GunDefs gid={gid} />
      <g>{body}</g>
      {(showSlots || onSlot) &&
        slots.map((slot) => {
          const [x, y] = anchors[slot];
          const on = activeSlot === slot;
          const filled = occupied.has(slot);
          return (
            <g key={slot} style={{ cursor: onSlot ? 'pointer' : undefined }} onClick={() => onSlot?.(slot)}>
              <circle cx={x} cy={y} r={on ? 9 : 7} fill={filled ? '#f2f2ef' : 'rgba(5,5,5,0.55)'} stroke="#f2f2ef" strokeWidth={on ? 2 : 1.2} />
              <circle cx={x} cy={y} r={2.2} fill={filled ? '#050505' : '#f2f2ef'} />
              {on && <circle cx={x} cy={y} r={13} fill="none" stroke="#f2f2ef" strokeWidth={0.8} strokeDasharray="2 3" />}
            </g>
          );
        })}
    </svg>
  );
};

/** Exported for the gunsmith (label placement) */
export function gunAnchors(weaponId: string, attachments: readonly string[] = []) {
  return buildGun(SPECS[weaponId] ?? SPECS.M4, attachments).anchors;
}
