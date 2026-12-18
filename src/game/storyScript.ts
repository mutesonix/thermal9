import type { StoryScene } from './story';

/**
 * Story scripts (S2 fills real Thai dialogue and bg assets against the S1 schema).
 * Stub lines below strictly reference facts in docs/STORY_PLAN.md only.
 */
export const STORY_SCENES: readonly StoryScene[] = [
  // ---- Mission 0 (tutorial beats)
  {
    id: 'm0_hospital_start',
    trigger: { kind: 'mission0', beat: 'hospital_start' },
    music: 'elegy',
    lines: [
      { speaker: 'narrator', th: '[PLACEHOLDER - S2] ธนา (THERMAL) พาดาวออกจากลานจอดรถโรงพยาบาล' },
    ],
  },
  {
    id: 'm0_riverside_escort',
    trigger: { kind: 'mission0', beat: 'riverside_escort' },
    lines: [
      { speaker: 'dao', th: '[PLACEHOLDER - S2] ดาวเดินตามธนาไปตามถนนเลียบแม่น้ำกาง' },
    ],
  },
  {
    id: 'm0_intersection_sak',
    trigger: { kind: 'mission0', beat: 'intersection_sak' },
    lines: [
      { speaker: 'sak', th: '[PLACEHOLDER - S2] จ่าศักดิ์ อดีตลูกน้องธนา ประจำการที่สี่แยกรถตำรวจ' },
    ],
  },
  {
    id: 'm0_wave2_cop_kia',
    trigger: { kind: 'mission0', beat: 'wave2_cop_kia' },
    lines: [
      { speaker: 'thana', th: '[PLACEHOLDER - S2] ตำรวจที่สี่แยกถูกฝูงผู้ติดเชื้อสังหารในระลอกที่สอง' },
    ],
  },
  {
    id: 'm0_wave3_miniboss',
    trigger: { kind: 'mission0', beat: 'wave3_miniboss' },
    music: 'boss',
    lines: [
      { speaker: 'sak', th: '[PLACEHOLDER - S2] ศัตรูระดับมินิบอสบุกเข้าประชิดสี่แยก' },
    ],
  },
  {
    id: 'm0_heli_crash',
    trigger: { kind: 'mission0', beat: 'heli_crash' },
    music: 'elegy',
    lines: [
      { speaker: 'thana', th: '[PLACEHOLDER - S2] ฮ. มารับแต่ถูก Hive ชิงตัวดาวไปก่อนเครื่องตก' },
    ],
  },

  // ---- Rank-up scenes (Dir. Pakorn, ศบฟ.)
  {
    id: 'rank_1_1lt',
    trigger: { kind: 'rank', index: 1 },
    lines: [
      { speaker: 'pakorn', th: '[PLACEHOLDER - S2] ผอ.ปกรณ์ (ศบฟ.) ติดต่อแสดงความยินดีกับการเลื่อนยศ 1LT' },
    ],
  },
  {
    id: 'rank_2_cpt',
    trigger: { kind: 'rank', index: 2 },
    lines: [
      { speaker: 'pakorn', th: '[PLACEHOLDER - S2] ผอ.ปกรณ์ รายงานสถานการณ์ปลอมหลังเลื่อนยศ CPT' },
    ],
  },
  {
    id: 'rank_3_maj',
    trigger: { kind: 'rank', index: 3 },
    lines: [
      { speaker: 'pakorn', th: '[PLACEHOLDER - S2] ผอ.ปกรณ์ ปกปิดความจริงเรื่องโครงการต้นน้ำหลังเลื่อนยศ MAJ' },
    ],
  },
  {
    id: 'rank_4_ltc',
    trigger: { kind: 'rank', index: 4 },
    lines: [
      { speaker: 'pakorn', th: '[PLACEHOLDER - S2] ผอ.ปกรณ์ สั่งเปิดปฏิบัติการบุก The Hive หลังเลื่อนยศ LTC' },
    ],
  },
  {
    id: 'rank_5_col',
    trigger: { kind: 'rank', index: 5 },
    lines: [
      { speaker: 'pakorn', th: '[PLACEHOLDER - S2] ผอ.ปกรณ์ อ้างคำสั่งหน่วยเหนือหลังเลื่อนยศ COL' },
    ],
  },
  {
    id: 'rank_6_mg',
    trigger: { kind: 'rank', index: 6 },
    lines: [
      { speaker: 'pakorn', th: '[PLACEHOLDER - S2] ผอ.ปกรณ์ ประกาศภารกิจขั้นสุดท้ายหลังเลื่อนยศ MG' },
    ],
  },

  // ---- Intel files (Dr. Pim, callsign SOURCE)
  {
    id: 'intel_1',
    trigger: { kind: 'intel', count: 1 },
    lines: [
      { speaker: 'pim', th: '[PLACEHOLDER - S2] ดร.พิม (SOURCE) ส่งข้อมูลลับชุดที่ 1 เกี่ยวกับโครงการต้นน้ำ' },
    ],
  },
  {
    id: 'intel_2',
    trigger: { kind: 'intel', count: 2 },
    lines: [
      { speaker: 'pim', th: '[PLACEHOLDER - S2] ดร.พิม (SOURCE) ส่งข้อมูลลับชุดที่ 2 เกี่ยวกับทารกทั้ง 23 ราย' },
    ],
  },
  {
    id: 'intel_3',
    trigger: { kind: 'intel', count: 3 },
    lines: [
      { speaker: 'pim', th: '[PLACEHOLDER - S2] ดร.พิม (SOURCE) ส่งข้อมูลลับชุดที่ 3 เชื่อมโยง ศบฟ. และแม่น้ำกาง' },
    ],
  },
  {
    id: 'intel_4',
    trigger: { kind: 'intel', count: 4 },
    lines: [
      { speaker: 'pim', th: '[PLACEHOLDER - S2] ดร.พิม (SOURCE) ส่งข้อมูลลับชุดที่ 4 ระบุรหัสต้นน้ำ-17 (น้ำ)' },
    ],
  },
  {
    id: 'intel_5',
    trigger: { kind: 'intel', count: 5 },
    lines: [
      { speaker: 'pim', th: '[PLACEHOLDER - S2] ดร.พิม (SOURCE) ส่งหลักฐานชิ้นสุดท้ายแฉความจริงทั้งหมด' },
    ],
  },

  // ---- First capture per district archetype (nest boss tags ต้นน้ำ-01..23)
  {
    id: 'capture_residential',
    trigger: { kind: 'firstCapture', archetype: 'residential' },
    lines: [
      { speaker: 'thana', th: '[PLACEHOLDER - S2] ยึดเขตที่พักอาศัยสำเร็จ พบป้ายรหัสต้นน้ำจากบอสประจำรัง' },
    ],
  },
  {
    id: 'capture_market',
    trigger: { kind: 'firstCapture', archetype: 'market' },
    lines: [
      { speaker: 'sak', th: '[PLACEHOLDER - S2] ยึดเขตตลาดสำเร็จ ตรวจสอบรหัสต้นน้ำจากบอสประจำรัง' },
    ],
  },
  {
    id: 'capture_industrial',
    trigger: { kind: 'firstCapture', archetype: 'industrial' },
    lines: [
      { speaker: 'thana', th: '[PLACEHOLDER - S2] ยึดนิคมอุตสาหกรรมสำเร็จ พบหลักฐานโครงการต้นน้ำ' },
    ],
  },
  {
    id: 'capture_harbor',
    trigger: { kind: 'firstCapture', archetype: 'harbor' },
    lines: [
      { speaker: 'thana', th: '[PLACEHOLDER - S2] ยึดเขตท่าเรือริมแม่น้ำกางสำเร็จ' },
    ],
  },
  {
    id: 'capture_hospital',
    trigger: { kind: 'firstCapture', archetype: 'hospital' },
    lines: [
      { speaker: 'thana', th: '[PLACEHOLDER - S2] ยึดเขตโรงพยาบาลสำเร็จ ย้อนรอยจุดเริ่มต้นเหตุการณ์' },
    ],
  },
  {
    id: 'capture_downtown',
    trigger: { kind: 'firstCapture', archetype: 'downtown' },
    lines: [
      { speaker: 'news', th: '[PLACEHOLDER - S2] ยึดเขตใจกลางเมืองสำเร็จ เส้นทางสู่ The Hive เปิดออก' },
    ],
  },

  // ---- Hive campaign climax & ending
  {
    id: 'hive_pre',
    trigger: { kind: 'hive', phase: 'pre' },
    music: 'elegy',
    lines: [
      { speaker: 'thana', th: '[PLACEHOLDER - S2] ก่อนบุก The Hive: ดาวและแกนกลางต้นน้ำ-17 อยู่ที่นี่' },
    ],
  },
  {
    id: 'hive_recon',
    trigger: { kind: 'hive', phase: 'recon' },
    lines: [
      { speaker: 'pim', th: '[PLACEHOLDER - S2] ลาดตระเวนใต้ The Hive พบร่องรอยฐานวิจัยลับ' },
    ],
  },
  {
    id: 'hive_boss_p1',
    trigger: { kind: 'hive', phase: 'boss' },
    music: 'bossMajor',
    lines: [
      { speaker: 'nam', th: '[PLACEHOLDER - S2] The Hive ระยะที่ 1: เกรี้ยวกราด (Rage)' },
    ],
  },
  {
    id: 'hive_boss_p2',
    trigger: { kind: 'hive', phase: 'boss' },
    lines: [
      { speaker: 'dao', th: '[PLACEHOLDER - S2] The Hive ระยะที่ 2: ร่ำไห้ (Weeping) — อย่ายิงแกนกลางที่ทำร้ายดาว' },
    ],
  },
  {
    id: 'hive_boss_p3',
    trigger: { kind: 'hive', phase: 'boss' },
    lines: [
      { speaker: 'dao', th: '[PLACEHOLDER - S2] The Hive ระยะที่ 3: เงียบงัน (Silent) — ดาวช่วยเปิดจุดอ่อน' },
    ],
  },
  {
    id: 'hive_end_podium',
    trigger: { kind: 'hive', phase: 'end' },
    music: 'elegy',
    lines: [
      { speaker: 'news', th: '[PLACEHOLDER - S2] พิธีรับเหรียญต่อหน้าสื่อและนายกรัฐมนตรีกับ ผอ.ปกรณ์' },
    ],
    choices: [
      { id: 'smile', th: 'ยิ้มรับเหรียญ' },
      { id: 'truth', th: 'พูดความจริง' },
    ],
  },
  {
    id: 'hive_end_postcredit',
    trigger: { kind: 'hive', phase: 'end' },
    music: 'elegy',
    lines: [
      { speaker: 'narrator', th: '[PLACEHOLDER - S2] ฉากหลังเครดิต: ต้นน้ำ-24' },
    ],
  },
];
