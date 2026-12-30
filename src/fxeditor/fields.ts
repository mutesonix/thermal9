import type { AirPreset, ExplosionPreset, ExplosionVariant, FireKind, FirePreset, SmokePreset } from '../render/fx/fxPresets';

/** One slider or colour picker in the FX Editor. Numbers are multipliers: 1 = the shipped look. */
export interface Field<T> {
  key: keyof T & string;
  label: string;
  hint?: string;
  min?: number;
  max?: number;
  step?: number;
  color?: boolean;
}

export const EXPLOSION_VARIANTS: { id: ExplosionVariant; label: string }[] = [
  { id: 'grenade', label: 'Grenade · ระเบิดมือ' },
  { id: 'he', label: 'HE · ปืนครก / RPG' },
  { id: 'cluster', label: 'Cluster · ลูกปราย' },
  { id: 'thermo', label: 'Thermobaric · เทอร์โมบาริก' },
];

export const FIRE_KINDS: { id: FireKind; label: string }[] = [
  { id: 'molotov', label: 'Molotov · ไฟขวด' },
  { id: 'napalm', label: 'Napalm · นาปาล์ม' },
  { id: 'spread', label: 'Spread · ไฟลามเล็ก / ศพไหม้' },
];

export const EXPLOSION_FIELDS: Field<ExplosionPreset>[] = [
  { key: 'size', label: 'ขนาดระเบิด', hint: 'รัศมีทั้งหมด', min: 0.2, max: 3 },
  { key: 'fireballSize', label: 'ขนาดลูกไฟ', min: 0, max: 3 },
  { key: 'fireballHeat', label: 'ความร้อนลูกไฟ', hint: 'แกนขาว-เหลืองนานแค่ไหน', min: 0, max: 3 },
  { key: 'smokeLife', label: 'ควันค้างนาน', min: 0.1, max: 4 },
  { key: 'smokeOpacity', label: 'ความทึบควัน', min: 0, max: 2 },
  { key: 'dust', label: 'ฝุ่นพื้น (จำนวน)', min: 0, max: 3 },
  { key: 'debris', label: 'เศษซาก (จำนวน)', min: 0, max: 3 },
  { key: 'debrisSpeed', label: 'เศษซากกระเด็นแรง', min: 0.2, max: 3 },
  { key: 'sparks', label: 'สะเก็ดลากควัน (จำนวน)', min: 0, max: 3 },
  { key: 'sparkTrail', label: 'ควันสะเก็ดค้างนาน', min: 0.1, max: 4 },
  { key: 'flash', label: 'แสงแฟลช', min: 0, max: 3 },
  { key: 'shake', label: 'กล้องสั่น', min: 0, max: 3 },
  { key: 'shockwave', label: 'วงคลื่นกระแทก', min: 0, max: 3 },
  { key: 'scorch', label: 'รอยไหม้พื้น', min: 0, max: 3 },
  { key: 'smokeColor', label: 'สีควัน (NVG / CCTV)', color: true },
  { key: 'dustColor', label: 'สีฝุ่น (NVG / CCTV)', color: true },
  { key: 'smokeColorThermal', label: 'เฉดควัน (FLIR)', color: true },
];

export const FIRE_FIELDS: Field<FirePreset>[] = [
  { key: 'flameHeight', label: 'ความสูงเปลวไฟ', min: 0, max: 3 },
  { key: 'flameWidth', label: 'ความกว้างเปลวไฟ', min: 0.2, max: 3 },
  { key: 'brightness', label: 'ความสว่างไฟ', min: 0, max: 2 },
  { key: 'speed', label: 'ความเร็วเปลว', min: 0.2, max: 3 },
  { key: 'embers', label: 'ถ่านแดงบนพื้น', min: 0, max: 2 },
  { key: 'light', label: 'แสงไฟส่องรอบ (NVG / CCTV)', min: 0, max: 3 },
  { key: 'smokeRate', label: 'ควัน (ความถี่)', min: 0, max: 4 },
  { key: 'smokeSize', label: 'ขนาดก้อนควัน', min: 0.2, max: 3 },
  { key: 'smokeLife', label: 'ควันค้างนาน', min: 0.2, max: 4 },
  { key: 'smokeOpacity', label: 'ความทึบควัน', min: 0, max: 2 },
  { key: 'smokeRise', label: 'ควันลอยสูง', min: 0, max: 3 },
  { key: 'smokeColor', label: 'สีควัน (NVG / CCTV)', color: true },
  { key: 'smokeColorThermal', label: 'เฉดควัน (FLIR)', color: true },
];

export const AIR_FIELDS: Field<AirPreset>[] = [
  { key: 'wind', label: 'ความแรงลม', min: 0, max: 4 },
  { key: 'turbulence', label: 'ลมหมุนวน (curl noise)', min: 0, max: 4 },
  { key: 'blast', label: 'แรงดันระเบิดผลักควัน / ไฟ', min: 0, max: 3 },
  { key: 'scatter', label: 'แสงไฟเรืองในควัน', min: 0, max: 3 },
  { key: 'shafts', label: 'ลำแสงรอบไฟ', min: 0, max: 3 },
  { key: 'volume', label: 'ความหนาระเบิด volumetric (0 = ใช้แบบเก่า)', min: 0, max: 2 },
];

export const SMOKE_FIELDS: Field<SmokePreset>[] = [
  { key: 'trailWidth', label: 'ความกว้างควันสะเก็ด', min: 0.2, max: 3 },
  { key: 'trailOpacity', label: 'ความทึบควันสะเก็ด', min: 0, max: 2 },
  { key: 'trailHead', label: 'ขนาดจุดร้อนหัวสะเก็ด', min: 0, max: 3 },
  { key: 'gunSmoke', label: 'ควันปืน', min: 0, max: 3 },
  { key: 'trailColor', label: 'สีควันสะเก็ด (NVG / CCTV)', color: true },
  { key: 'trailColorThermal', label: 'เฉดควันสะเก็ด (FLIR)', color: true },
];
