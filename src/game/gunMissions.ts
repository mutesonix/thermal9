import type { SideOpId } from './sideops';

// ============================================================================
// THE NAMED GUNS' OWN MISSIONS (campaign mission `cache`)
//
// Every captured district except the market (`home`) and the Hive (its recon) has one optional mission for the gun
// that lies there. Four ways to play them:
//  • search down an alley to one house (M79), or to a truck that takes long to unload (M32)
//  • find the right one among many: three containers carry the same papers (BEN)
//  • split up: one goes up to the roof, the others hold the door (M82)
//  • fight a way in to a door and keep it (H416), or clear a yard full of drums that can be shot (PKM)
// How far, how long and what lies on the way: SEARCH_PLAN in search.ts. Pure data.
// ============================================================================

export type GunOpId = Extract<SideOpId, 'vet' | 'riot' | 'dock' | 'roof' | 'ward' | 'drums'>;

export interface GunMission {
  op: GunOpId;
  code: string;
  name: string;
  th: string;
  brief: string;
  objective: string;
  reward: string;
  /** where the gun was, for the reveal */
  place: string;
}

export const GUN_MISSIONS: Record<string, GunMission> = {
  M79: {
    op: 'vet',
    code: 'VT',
    name: 'Old Soldier',
    th: 'บ้านทหารผ่านศึก',
    brief: 'บ้านของทหารผ่านศึกคนหนึ่งอยู่ท้ายซอยนี้ เขาเก็บเครื่องยิงลูกระเบิดไว้ในบ้านมาหลายสิบปี ระหว่างทางมีที่ให้ค้นหลายจุด',
    objective: 'ไปให้ถึงบ้านท้ายซอย แล้วคุมหน้าบ้านไว้ 20 วินาที',
    reward: 'เครื่องยิงลูกระเบิด M79',
    place: 'บ้านทหารผ่านศึก',
  },
  M32: {
    op: 'riot',
    code: 'RT',
    name: 'Riot Truck',
    th: 'รถปราบจลาจล',
    brief: 'รถหน่วยปราบจลาจลติดอยู่ในซอยนี้ ลังบนรถยังไม่มีใครเปิด ต้องขนลงทีละลัง ปืนอยู่ลังสุดท้าย',
    objective: 'ไปให้ถึงรถ แล้วคุมไว้จนขนลงครบ 3 ลัง',
    reward: 'เครื่องยิงลูกระเบิด M32 และของในลัง',
    place: 'รถหน่วยปราบจลาจล',
  },
  BEN: {
    op: 'dock',
    code: 'CT',
    name: 'Wrong Label',
    th: 'ตู้ผิดใบกำกับ',
    brief: 'ตู้สินค้าสามตู้แจ้งว่าเป็นเครื่องมือแพทย์ ตู้หนึ่งในนั้นเป็นปืน เปิดผิดตู้ก็เสียงดังเรียกฝูงมาเพิ่ม',
    objective: 'เปิดตู้ที่แจ้งว่าเป็นเครื่องมือแพทย์จนเจอปืน แล้วออกไปให้ได้',
    reward: 'ลูกซอง Benelli M4',
    place: 'ตู้สินค้าในท่าเรือ',
  },
  M82: {
    op: 'roof',
    code: 'RF',
    name: 'Rooftop',
    th: 'ปืนบนดาดฟ้า',
    brief: 'พลซุ่มยิงเคยคุมแนวกั้นจากดาดฟ้าตึกสำนักข่าว ปืนของเขายังอยู่บนนั้น ส่งขึ้นไปหนึ่งคน ที่เหลือคุมทางเข้าตึก',
    objective: 'ไปให้ถึงตึกสำนักข่าว เลือกคนขึ้นดาดฟ้า แล้วคุมทางเข้าไว้ 35 วินาที',
    reward: 'ปืนซุ่มยิง M82',
    place: 'ดาดฟ้าตึกสำนักข่าว',
  },
  H416: {
    op: 'ward',
    code: 'BD',
    name: 'Basement Door',
    th: 'ประตูชั้นใต้ดิน',
    brief: 'หน่วยพิเศษทั้งหน่วยตายอยู่หน้าประตูชั้นใต้ดิน ปืนยังอยู่ตรงนั้น ทางไปมีผู้ติดเชื้อสวมชุดเกราะขวางอยู่',
    objective: 'ฝ่าไปให้ถึงประตูชั้นใต้ดิน แล้วคุมไว้ 45 วินาที',
    reward: 'ปืนเล็กยาว HK416',
    place: 'หน้าประตูชั้นใต้ดินโรงพยาบาล',
  },
  PKM: {
    op: 'drums',
    code: 'CD',
    name: 'Chemical Yard',
    th: 'ลานถังสารเคมี',
    brief: 'ยามของบริษัทเหมืองติดเชื้อคาชุดเกราะอยู่ในลานนี้ กดค้างที่ถังเพื่อสั่งยิงให้ระเบิดใส่ฝูง แต่ถ้าถังอยู่ใกล้ทีม เราเจ็บด้วย',
    objective: 'เคลียร์ยามให้หมด ยิงถังสารเคมีช่วยได้',
    reward: 'ปืนกล PKM',
    place: 'ลานถังสารเคมีของบริษัทเหมือง',
  },
};
export const GUN_OPS = Object.values(GUN_MISSIONS).map((m) => m.op);
export const isGunOp = (id: SideOpId): id is GunOpId => (GUN_OPS as SideOpId[]).includes(id);
