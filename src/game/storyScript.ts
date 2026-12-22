import type { StoryScene } from './story';

/**
 * Story scripts (S2 fills real Thai dialogue and bg assets against the S1 schema).
 * Stub lines below strictly reference facts in docs/STORY_PLAN.md only.
 */
export const STORY_SCENES: readonly StoryScene[] = [
  // ---- Mission 0 (tutorial dialogue)
  {
    id: 'm0_hospital_start',
    trigger: { kind: 'mission0', beat: 'hospital_start' },
    delivery: 'cutscene',
    subject: 'M0 · ลานจอดรถโรงพยาบาล',
    music: 'elegy',
    lines: [
      { speaker: 'dao', mood: 'afraid', th: 'ธนา! เสียงระเบิดตรงทางออก... คนไข้ข้างในแตกตื่นกันหมดแล้ว!' },
      { speaker: 'thana', mood: 'command', th: 'จับมือผมไว้แน่นๆ ดาว อย่าเดินห่าง รถจอดตายขวางลานเต็มไปหมด เราต้องเดินลัดออกทางถนนเลียบแม่น้ำกาง' },
    ],
  },
  {
    id: 'm0_riverside_escort',
    trigger: { kind: 'mission0', beat: 'riverside_escort' },
    delivery: 'radio',
    subject: 'M0 · ถนนเลียบแม่น้ำกาง',
    lines: [
      { speaker: 'dao', mood: 'afraid', th: 'พวกนั้นไล่หลังเรามาแล้ว! ธนา ระวังด้านข้างด้วย!' },
      { speaker: 'thana', mood: 'command', th: 'เห็นพวกมันแล้ว! ก้มหัวไว้ดาว อย่าหยุดเดิน ข้างหน้ามีจุดตั้งรับตำรวจตรงสี่แยก!' },
    ],
  },
  {
    id: 'm0_intersection_sak',
    trigger: { kind: 'mission0', beat: 'intersection_sak' },
    delivery: 'radio',
    subject: 'M0 · สี่แยกรถตำรวจ (จ่าศักดิ์)',
    lines: [
      { speaker: 'sak', mood: 'laugh', th: 'ผู้พันธนา! ยังไม่ตายจริงๆ ด้วย! ผมจ่าศักดิ์เองครับ ตอนนี้มาตั้งด่านตำรวจขวางสี่แยกอยู่!' },
      { speaker: 'thana', mood: 'command', th: 'จ่าศักดิ์! นี่ดาว ภรรยาผม รีบขยับแนวกระสอบทรายอุดปากซอยทั้งสองฝั่งเดี๋ยวนี้ ฝูงกำลังไล่หลังมา!' },
      { speaker: 'sak', mood: 'determined', th: 'รับทราบครับผู้พัน! พวกเราเปิดไฟสัญญาณล่อจุดไว้แล้ว วางแนวกระสอบทรายเสร็จยิงต้านพร้อมกันได้เลย!' },
    ],
  },
  {
    id: 'm0_wave2_cop_kia',
    trigger: { kind: 'mission0', beat: 'wave2_cop_kia' },
    delivery: 'radio',
    subject: 'M0 · ระลอกที่ 2',
    lines: [
      { speaker: 'sak', mood: 'shocked', th: 'ด้านข้างแตกแล้ว! หมวดทางรถคันซ้ายโดนรุม—ไม่รอดแล้วครับผู้พัน!' },
      { speaker: 'thana', mood: 'command', th: 'กัดฟันไว้จ่า! ถอยชิดรถตำรวจ อย่าปล่อยให้มันหลุดเข้ามาถึงดาว!' },
    ],
  },
  {
    id: 'm0_wave3_miniboss',
    trigger: { kind: 'mission0', beat: 'wave3_miniboss' },
    delivery: 'radio',
    subject: 'M0 · ฝูงใหญ่บุกประชิด · ฮ. กู้ภัยมาถึง',
    music: 'bossMajor',
    lines: [
      { speaker: 'sak', mood: 'shout', th: 'เสียงใบพัด! ฮ. Bell Huey กำลังลดระดับลงมาตรงสี่แยกแล้ว—แต่ข้างหลังมันแห่กันมาเป็นร้อยเลยครับ!' },
      { speaker: 'dao', mood: 'afraid', th: 'ธนา มันเยอะเกินไป! เสียงระเบิดดังมาจากหัวถนน!' },
      { speaker: 'thana', mood: 'command', th: 'ยิงสกัดเปิดทางไว้แค่ไม่กี่วินาที! พอ ฮ. แตะจุดรับตัวเราจะขึ้นพร้อมกันทุกคน!' },
    ],
  },
  {
    id: 'm0_heli_crash',
    trigger: { kind: 'mission0', beat: 'heli_crash' },
    delivery: 'cutscene',
    subject: 'M0 · เหตุ ฮ. ตกและดาวหายตัวไป',
    music: 'elegy',
    lines: [
      { speaker: 'dao', mood: 'afraid', th: 'ธนา!! ช่วยด้วย—มีอะไรบางอย่างดึงตัวฉันออกไปจากประตู ฮ.!!' },
      { speaker: 'thana', mood: 'rage', th: 'ดาว!! ปล่อยมือไม่ได้นะ—เครื่องเสียการทรงตัวแล้ว!' },
      { speaker: 'sak', mood: 'shout', th: 'ผู้พันจับไว้ให้แน่น! เครื่องกำลังตกทางฝั่งแม่น้ำกาง—!!' },
    ],
  },

  // ---- Rank-up comms / mail (Dir. Pakorn, ศบฟ.)
  {
    id: 'rank_1_1lt',
    trigger: { kind: 'rank', index: 1 },
    delivery: 'mail',
    subject: 'ศบฟ. · คำสั่งเลื่อนยศ 1LT (ร้อยโท)',
    lines: [
      { speaker: 'pakorn', mood: 'kind', th: '[PLACEHOLDER - S2] ผอ.ปกรณ์ (ศบฟ.) ติดต่อแสดงความยินดีกับการเลื่อนยศ 1LT' },
    ],
  },
  {
    id: 'rank_2_cpt',
    trigger: { kind: 'rank', index: 2 },
    delivery: 'mail',
    subject: 'ศบฟ. · คำสั่งเลื่อนยศ CPT (ร้อยเอก)',
    lines: [
      { speaker: 'pakorn', mood: 'concerned', th: '[PLACEHOLDER - S2] ผอ.ปกรณ์ รายงานสถานการณ์ปลอมหลังเลื่อนยศ CPT' },
    ],
  },
  {
    id: 'rank_3_maj',
    trigger: { kind: 'rank', index: 3 },
    delivery: 'mail',
    subject: 'ศบฟ. · คำสั่งเลื่อนยศ MAJ (พันตรี)',
    lines: [
      { speaker: 'pakorn', mood: 'annoyed', th: '[PLACEHOLDER - S2] ผอ.ปกรณ์ ปกปิดความจริงเรื่องโครงการต้นน้ำหลังเลื่อนยศ MAJ' },
    ],
  },
  {
    id: 'rank_4_ltc',
    trigger: { kind: 'rank', index: 4 },
    delivery: 'mail',
    subject: 'ศบฟ. · คำสั่งเลื่อนยศ LTC (พันโท) และอนุมัติบุก Hive',
    lines: [
      { speaker: 'pakorn', mood: 'kind', th: '[PLACEHOLDER - S2] ผอ.ปกรณ์ สั่งเปิดปฏิบัติการบุก The Hive หลังเลื่อนยศ LTC' },
    ],
  },
  {
    id: 'rank_5_col',
    trigger: { kind: 'rank', index: 5 },
    delivery: 'mail',
    subject: 'ศบฟ. · คำสั่งเลื่อนยศ COL (พันเอก)',
    lines: [
      { speaker: 'pakorn', mood: 'cold', th: '[PLACEHOLDER - S2] ผอ.ปกรณ์ อ้างคำสั่งหน่วยเหนือหลังเลื่อนยศ COL' },
    ],
  },
  {
    id: 'rank_6_mg',
    trigger: { kind: 'rank', index: 6 },
    delivery: 'mail',
    subject: 'ศบฟ. · คำสั่งเลื่อนยศ MG (พลตรี)',
    lines: [
      { speaker: 'pakorn', mood: 'triumph', th: '[PLACEHOLDER - S2] ผอ.ปกรณ์ ประกาศภารกิจขั้นสุดท้ายหลังเลื่อนยศ MG' },
    ],
  },

  // ---- Intel files (Dr. Pim, callsign SOURCE)
  {
    id: 'intel_1',
    trigger: { kind: 'intel', count: 1 },
    delivery: 'mail',
    subject: 'SOURCE // แฟ้มลับ 01: โครงการต้นน้ำ',
    lines: [
      { speaker: 'pim', mood: 'whisper', th: '[PLACEHOLDER - S2] ดร.พิม (SOURCE) ส่งข้อมูลลับชุดที่ 1 เกี่ยวกับโครงการต้นน้ำ' },
    ],
  },
  {
    id: 'intel_2',
    trigger: { kind: 'intel', count: 2 },
    delivery: 'mail',
    subject: 'SOURCE // แฟ้มลับ 02: รายชื่อ 23 ร่างต้นน้ำ',
    lines: [
      { speaker: 'pim', mood: 'guilt', th: '[PLACEHOLDER - S2] ดร.พิม (SOURCE) ส่งข้อมูลลับชุดที่ 2 เกี่ยวกับทารกทั้ง 23 ราย' },
    ],
  },
  {
    id: 'intel_3',
    trigger: { kind: 'intel', count: 3 },
    delivery: 'mail',
    subject: 'SOURCE // แฟ้มลับ 03: ศบฟ. และแม่น้ำกาง',
    lines: [
      { speaker: 'pim', mood: 'urgent', th: '[PLACEHOLDER - S2] ดร.พิม (SOURCE) ส่งข้อมูลลับชุดที่ 3 เชื่อมโยง ศบฟ. และแม่น้ำกาง' },
    ],
  },
  {
    id: 'intel_4',
    trigger: { kind: 'intel', count: 4 },
    delivery: 'mail',
    subject: 'SOURCE // แฟ้มลับ 04: ต้นน้ำ-17 (น้ำ)',
    lines: [
      { speaker: 'pim', mood: 'guilt', th: '[PLACEHOLDER - S2] ดร.พิม (SOURCE) ส่งข้อมูลลับชุดที่ 4 ระบุรหัสต้นน้ำ-17 (น้ำ)' },
    ],
  },
  {
    id: 'intel_5',
    trigger: { kind: 'intel', count: 5 },
    delivery: 'mail',
    subject: 'SOURCE // แฟ้มลับ 05: หลักฐานฉบับเต็ม',
    lines: [
      { speaker: 'pim', mood: 'urgent', th: '[PLACEHOLDER - S2] ดร.พิม (SOURCE) ส่งหลักฐานชิ้นสุดท้ายแฉความจริงทั้งหมด' },
    ],
  },

  // ---- First capture per district archetype (nest boss tags ต้นน้ำ-01..23)
  {
    id: 'capture_residential',
    trigger: { kind: 'firstCapture', archetype: 'residential' },
    delivery: 'radio',
    subject: 'รายงานยึดเขต · ย่านที่พักอาศัย',
    lines: [
      { speaker: 'thana', mood: 'worried', th: '[PLACEHOLDER - S2] ยึดเขตที่พักอาศัยสำเร็จ พบป้ายรหัสต้นน้ำจากบอสประจำรัง' },
    ],
  },
  {
    id: 'capture_market',
    trigger: { kind: 'firstCapture', archetype: 'market' },
    delivery: 'radio',
    subject: 'รายงานยึดเขต · ย่านตลาด',
    lines: [
      { speaker: 'sak', mood: 'determined', th: '[PLACEHOLDER - S2] ยึดเขตตลาดสำเร็จ ตรวจสอบรหัสต้นน้ำจากบอสประจำรัง' },
    ],
  },
  {
    id: 'capture_industrial',
    trigger: { kind: 'firstCapture', archetype: 'industrial' },
    delivery: 'radio',
    subject: 'รายงานยึดเขต · นิคมอุตสาหกรรม',
    lines: [
      { speaker: 'thana', th: '[PLACEHOLDER - S2] ยึดนิคมอุตสาหกรรมสำเร็จ พบหลักฐานโครงการต้นน้ำ' },
    ],
  },
  {
    id: 'capture_harbor',
    trigger: { kind: 'firstCapture', archetype: 'harbor' },
    delivery: 'radio',
    subject: 'รายงานยึดเขต · ท่าเรือแม่น้ำกาง',
    lines: [
      { speaker: 'thana', th: '[PLACEHOLDER - S2] ยึดเขตท่าเรือริมแม่น้ำกางสำเร็จ' },
    ],
  },
  {
    id: 'capture_hospital',
    trigger: { kind: 'firstCapture', archetype: 'hospital' },
    delivery: 'radio',
    subject: 'รายงานยึดเขต · โรงพยาบาล',
    lines: [
      { speaker: 'thana', mood: 'grief', th: '[PLACEHOLDER - S2] ยึดเขตโรงพยาบาลสำเร็จ ย้อนรอยจุดเริ่มต้นเหตุการณ์' },
    ],
  },
  {
    id: 'capture_downtown',
    trigger: { kind: 'firstCapture', archetype: 'downtown' },
    delivery: 'radio',
    subject: 'รายงานยึดเขต · ใจกลางเมือง',
    lines: [
      { speaker: 'news', th: '[PLACEHOLDER - S2] ยึดเขตใจกลางเมืองสำเร็จ เส้นทางสู่ The Hive เปิดออก' },
    ],
  },

  // ---- Hive campaign climax & ending
  {
    id: 'hive_pre',
    trigger: { kind: 'hive', phase: 'pre' },
    delivery: 'cutscene',
    subject: 'HIVE // ก่อนเข้าพื้นที่รังใหญ่',
    music: 'elegy',
    lines: [
      { speaker: 'thana', mood: 'grief', th: '[PLACEHOLDER - S2] ก่อนบุก The Hive: ดาวและแกนกลางต้นน้ำ-17 อยู่ที่นี่' },
    ],
  },
  {
    id: 'hive_recon',
    trigger: { kind: 'hive', phase: 'recon' },
    delivery: 'radio',
    subject: 'HIVE // ลาดตระเวนใต้รัง',
    lines: [
      { speaker: 'pim', mood: 'panic', th: '[PLACEHOLDER - S2] ลาดตระเวนใต้ The Hive พบร่องรอยฐานวิจัยลับ' },
    ],
  },
  {
    id: 'hive_boss_p1',
    trigger: { kind: 'hive', phase: 'boss' },
    delivery: 'radio',
    subject: 'HIVE // ระยะที่ 1: เกรี้ยวกราด',
    music: 'bossMajor',
    lines: [
      { speaker: 'nam', th: '[PLACEHOLDER - S2] The Hive ระยะที่ 1: เกรี้ยวกราด (Rage)' },
    ],
  },
  {
    id: 'hive_boss_p2',
    trigger: { kind: 'hive', phase: 'boss' },
    delivery: 'radio',
    subject: 'HIVE // ระยะที่ 2: ร่ำไห้',
    lines: [
      { speaker: 'dao', mood: 'sorry', th: '[PLACEHOLDER - S2] The Hive ระยะที่ 2: ร่ำไห้ (Weeping) — อย่ายิงแกนกลางที่ทำร้ายดาว' },
    ],
  },
  {
    id: 'hive_boss_p3',
    trigger: { kind: 'hive', phase: 'boss' },
    delivery: 'radio',
    subject: 'HIVE // ระยะที่ 3: เงียบงัน',
    lines: [
      { speaker: 'dao', mood: 'resolve', th: '[PLACEHOLDER - S2] The Hive ระยะที่ 3: เงียบงัน (Silent) — ดาวช่วยเปิดจุดอ่อน' },
    ],
  },
  {
    id: 'hive_end_podium',
    trigger: { kind: 'hive', phase: 'end' },
    delivery: 'cutscene',
    subject: 'ENDING // พิธีรับเหรียญ',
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
    delivery: 'cutscene',
    subject: 'POST-CREDIT // ต้นน้ำ-24',
    music: 'elegy',
    lines: [
      { speaker: 'narrator', th: '[PLACEHOLDER - S2] ฉากหลังเครดิต: ต้นน้ำ-24' },
    ],
  },
];
