import art from '../config/evidenceArt.json';

/**
 * Evidence that comes with a story scene: papers the game sets in type, and photos Tawan generates.
 * Shown over the scene from line `at`, and kept under the text in Comms. The dialogue itself is in storyScript.ts.
 *
 * A photo's file is public/assets/evidence/<id>.webp and its id goes in src/config/evidenceArt.json. Until then the
 * scene shows nothing for it and Comms shows its note as text. Prompts: docs/EVIDENCE_ART_PROMPTS.md.
 * Papers stay as text on purpose: image models misspell Thai, and the text can be corrected here.
 */
interface EvidenceBase {
  id: string;
  /** scene line (from 0) where it comes up */
  at: number;
  title: string;
}

export interface Paper extends EvidenceBase {
  kind: 'paper';
  /** letter = handwritten page, no header */
  look: 'form' | 'letter';
  /** the office; on a government paper each ' · ' starts a new line */
  from?: string;
  /** set on government papers only: the document number. It also gives the paper the state seal (see EvidenceCard) */
  official?: string;
  rows?: readonly (readonly [string, string])[];
  body?: readonly string[];
  /** a stamp that starts with ลับ is a secrecy mark: top and bottom of the sheet, as on real secret papers */
  stamp?: string;
  /** signature block; pen = whose signature (same number, same hand), none = the line was left empty */
  sign?: { name: string; role: string; pen?: 0 | 1 | 2 | 3 | 4 };
}

export interface Photo extends EvidenceBase {
  kind: 'photo';
  /** the note written on the back / in the log */
  note: string;
}

export type Evidence = Paper | Photo;

const SAK_LETTER: Paper = {
  id: 'sak_letter', kind: 'paper', look: 'letter', at: 1, title: 'จดหมายบนโต๊ะกินข้าว',
  body: ['พ่อ', 'พ่อเอาปืนไปเถอะ ผมกับแม่ขึ้นเรือแล้ว ลุงข้างบ้านไปด้วย ไม่ต้องห่วง', 'ผมยิงไปสองนัด ขอโทษนะ ประตูหลังเลยพัง', 'ข้าวอยู่ในหม้อ ถ้ายังไม่บูด'],
};

export const EVIDENCE: Readonly<Record<string, readonly Evidence[]>> = {
  // ---- rank-ups
  rank_1_1lt: [
    {
      id: 'bag_list', kind: 'paper', look: 'form', at: 2, title: 'บัญชีของที่เก็บกู้ได้', from: 'ศบฟ. ทีมเก็บกู้ · โรงพยาบาล ชั้น 4', official: 'ที่ ศบฟ 0412/88',
      sign: { name: '████████', role: 'หัวหน้าทีมเก็บกู้', pen: 3 },
      rows: [
        ['กระเป๋าผ้า', '1 ใบ'],
        ['กระเป๋าสตางค์', '1 ใบ มีเงิน 340 บาท'],
        ['บัตรนัดแพทย์', 'ทุกวันที่ 17 ของเดือน'],
        ['ภาพอัลตราซาวด์', '1 ใบ ไม่มีชื่อผู้ป่วย'],
        ['โทรศัพท์', '1 เครื่อง แยกส่งฝ่ายข้อมูล'],
        ['ยา / ใบสั่งยา', 'ไม่พบ'],
      ],
    },
    { id: 'ultrasound', kind: 'photo', at: 3, title: 'ภาพอัลตราซาวด์', note: 'พับสี่ทบ ขอบเปื่อยเหมือนเปิดดูบ่อย ลงวันที่หกปีก่อน' },
  ],
  rank_2_cpt: [
    { id: 'village_river', kind: 'photo', at: 2, title: 'รูปบ้านริมน้ำกาง', note: 'เด็กใหม่พกติดกระเป๋าเสื้อ หลังรูปเขียนว่า ถ่ายก่อนน้ำเปลี่ยนสี' },
  ],
  rank_3_maj: [
    {
      id: 'water_public', kind: 'paper', look: 'form', at: 0, title: 'ผลตรวจน้ำ (ฉบับแถลงข่าว)', from: 'คณะทำงานคุณภาพน้ำ · แม่น้ำกาง', official: 'ที่ คทน 214/1',
      sign: { name: '████████', role: 'ผู้ลงนาม', pen: 0 },
      rows: [
        ['จุดที่ 1 สะพานในเมือง', 'ผ่าน'],
        ['จุดที่ 2 หน้าที่ว่าการอำเภอ', 'ผ่าน'],
        ['จุดที่ 3 โรงกรองน้ำประปา', 'ผ่าน'],
        ['จุดที่ 4 ถึง 9', 'ไม่ได้เก็บตัวอย่าง'],
      ],
      body: ['สรุป: ปลอดภัยทุกจุดที่ตรวจ'],
      stamp: 'เผยแพร่ได้',
    },
    { id: 'press_still', kind: 'photo', at: 2, title: 'ภาพจากคลิปแถลงข่าว', note: 'นาทีที่ 2:14 ชายใส่แว่นแถวหลัง ถือน้ำแร่ขวดแก้ว บนโต๊ะแถลงมีแก้วน้ำประปาที่ไม่มีใครแตะ' },
  ],
  rank_4_ltc: [
    { id: 'hive_thermal', kind: 'photo', at: 3, title: 'ภาพความร้อนกลางรัง', note: 'ร่างเดียวที่อุณหภูมิ 36.8 องศา ทุกอย่างรอบตัวเย็นกว่า และหันเข้าหาเธอ' },
  ],
  rank_5_col: [
    {
      id: 'form_7', kind: 'paper', look: 'form', at: 1, title: 'แบบ ศบฟ.-7', from: 'หนังสือรักษาความลับ · ทางราชการ', official: 'ที่ ศบฟ (ลับมาก) 7/17',
      sign: { name: 'นางดาว ████████', role: 'ผู้ให้คำมั่น', pen: 1 },
      rows: [
        ['ผู้ให้คำมั่น', 'นางดาว ████████'],
        ['เรื่อง', 'การรักษาพยาบาล รหัส ต้นน้ำ-17'],
        ['ค่าชดเชย', '80,000 บาท จ่ายครั้งเดียว'],
        ['ห้ามเปิดเผยต่อ', 'สื่อมวลชน ญาติ และคู่สมรส'],
        ['มีผลบังคับ', 'ตลอดชีวิต'],
      ],
      stamp: 'ลับมาก',
    },
  ],

  // ---- SOURCE files
  intel_1: [
    {
      id: 'blood_result', kind: 'paper', look: 'form', at: 1, title: 'ผลเลือดของดาว', from: 'โรงพยาบาล · คลินิกนัดพิเศษ ชั้น 4',
      rows: [
        ['ชื่อผู้ป่วย', '(เว้นว่าง)'],
        ['รหัส', 'ต้นน้ำ-17'],
        ['ความสมบูรณ์ของเลือด', 'ปกติ'],
        ['ตับ / ไต', 'ปกติ'],
        ['สารตกค้างในเลือด', 'สูง ให้ติดตามทุกเดือน'],
        ['แจ้งผลผู้ป่วย', 'ไม่ต้องแจ้ง'],
      ],
    },
    {
      id: 'mothers_list', kind: 'paper', look: 'letter', at: 2, title: 'รายชื่อที่ดาวเขียนเอง',
      body: [
        'หมู่ 3: บัวผัน ใจหาญ · อรทัย คำแสน · มะลิ ทองดี · คำ\u2060ปัน · จันทร์ฟอง · สายพิณ · แก้วมา',
        'หมู่ 5: นงเยาว์ · ศรีวรรณ · บัวเขียว · อำพร · วันเพ็ญ · ฟองนวล · เรณู · พิกุล',
        'หมู่ 8: สมใจ · ดาว · จันทร์ดี · ละออง · บุญปั๋น · รัตนา · ยุพิน · อุ่นเรือน',
        'ครบ 23 คน โทรถามเองทุกคนแล้ว ไม่มีใครรู้ว่ามีคนอื่นด้วย',
      ],
    },
  ],
  intel_2: [
    {
      id: 'voice_file', kind: 'paper', look: 'form', at: 0, title: 'ข้อมูลไฟล์เสียง', from: 'กู้จากโทรศัพท์ของดาว',
      rows: [
        ['ความยาว', '1 นาที 47 วินาที'],
        ['ผู้รับ', 'พี่'],
        ['สถานะ', 'ยังไม่ได้ส่ง'],
        ['เปิดฟังซ้ำ', '31 ครั้ง ครั้งล่าสุดคืนก่อนการระบาด'],
      ],
    },
    { id: 'name_notebook', kind: 'photo', at: 2, title: 'สมุดตั้งชื่อ', note: 'มีชื่อถูกขีดฆ่าเต็มหน้า เหลือชื่อเดียวที่วงไว้ น้ำ' },
  ],
  intel_3: [
    {
      id: 'water_real', kind: 'paper', look: 'form', at: 1, title: 'ผลตรวจน้ำ (ฉบับจริง)', from: 'คณะทำงานคุณภาพน้ำ · แม่น้ำกาง', official: 'ที่ คทน 214/1',
      sign: { name: '████████', role: 'ผู้ลงนาม', pen: 0 },
      rows: [
        ['จุดที่ 1 ถึง 3 ในเมือง', 'ผ่าน'],
        ['จุดที่ 4 บ่อน้ำ หมู่ 3', 'เกินมาตรฐาน 12 เท่า'],
        ['จุดที่ 6 บ่อน้ำ หมู่ 5', 'เกินมาตรฐาน 26 เท่า'],
        ['จุดที่ 8 ท่าน้ำ หมู่ 8', 'เกินมาตรฐาน 40 เท่า'],
        ['จุดที่ 9 ใต้เหมือง', 'เครื่องวัดอ่านค่าไม่ได้'],
      ],
      body: ['ข้อเสนอ: ปิดเหมือง และแจ้งประชาชนทันที'],
      stamp: 'ไม่เผยแพร่',
    },
    { id: 'mine_aerial', kind: 'photo', at: 2, title: 'ภาพถ่ายทางอากาศ เหมืองต้นน้ำ', note: 'บ่อพักน้ำล้นลงแม่น้ำโดยตรง ถ่ายวันเดียวกับวันแถลงข่าว' },
  ],
  intel_4: [
    { id: 'tank_row', kind: 'photo', at: 0, title: 'ห้องเก็บตัวอย่าง', note: 'ตู้ 23 ใบ ใบที่สิบเจ็ดมีฝ้าเกาะจากข้างใน' },
    {
      id: 'pim_log', kind: 'paper', look: 'form', at: 2, title: 'บันทึกประจำตู้', from: 'โครงการต้นน้ำ · ผู้บันทึก: พิม',
      rows: [
        ['วันที่ 41', 'ตู้ 17 โตขึ้นเท่าตัวในคืนเดียว'],
        ['วันที่ 63', 'ตู้ 17 ขยับ แล้วตู้อื่นขยับตามใน 1 วินาที'],
        ['รายงานครั้งที่ 1', 'ตอบกลับ: ให้เก็บข้อมูลต่อ'],
        ['รายงานครั้งที่ 2', 'ตอบกลับ: ให้เก็บข้อมูลต่อ'],
        ['รายงานครั้งที่ 3', 'ตอบกลับ: ให้เก็บข้อมูลต่อ'],
      ],
    },
  ],
  intel_5: [
    {
      id: 'thermal_order', kind: 'paper', look: 'form', at: 1, title: 'คำสั่งปฏิบัติการ THERMAL', from: 'ศบฟ. · ถึงฝูงบินสนับสนุน', official: 'ที่ ศบฟ (ลับที่สุด) 9/1',
      sign: { name: '████████', role: 'ผู้อนุมัติ', pen: 2 },
      rows: [
        ['อาวุธ', 'เทอร์โมบาริก 2 ลูก'],
        ['เป้าหมาย', 'ตัวส่งสัญญาณของทีมภาคพื้น'],
        ['เวลา', 'ทันทีที่ได้รับสัญญาณ'],
        ['กำลังฝ่ายเราในพื้นที่', '(ขีดทิ้ง)'],
        ['ทีมแพทย์', 'ไม่มี'],
      ],
      stamp: 'ลับที่สุด',
    },
    { id: 'beacon', kind: 'photo', at: 2, title: 'ตัวส่งสัญญาณ', note: 'ด้านหลังมีป้ายเล็กๆ ว่าอุปกรณ์ชี้เป้าอากาศสู่พื้น ถูกขูดออกไม่หมด' },
  ],

  // ---- first capture of each district type
  capture_residential: [
    { id: 'cot_box', kind: 'photo', at: 2, title: 'กล่องเปลเด็กใต้เตียง', note: 'เทปกาวยังไม่ถูกตัด ใบเสร็จติดข้างกล่องลงวันที่หกปีก่อน' },
  ],
  capture_market: [
    { id: 'water_bottle', kind: 'photo', at: 2, title: 'น้ำดื่มต้นธารา', note: 'ฉลากหลังขวด: แหล่งน้ำ เชียงราย ผู้ผลิตเป็นบริษัทลูกของเหมือง' },
  ],
  capture_industrial: [
    {
      id: 'customs_form', kind: 'paper', look: 'form', at: 0, title: 'ใบขนสินค้า', from: 'ด่านชายแดน · ช่องทางเร่งด่วน', official: 'เลขที่ 1180/56',
      sign: { name: 'ไม่มีชื่อ', role: 'ผู้ตรวจสินค้า' },
      rows: [
        ['ชนิดสินค้า', 'ปุ๋ย'],
        ['จำนวน', '212 ถัง'],
        ['ผู้ตรวจ', 'ยกเว้นการตรวจ'],
        ['อุปกรณ์ขนย้าย', 'หน้ากากกันสารพิษ ถุงมือยาวถึงศอก'],
      ],
      stamp: 'ผ่านแล้ว',
    },
    { id: 'barrels', kind: 'photo', at: 1, title: 'ถังในโกดัง', note: 'ล็อต KG-0417 ถึง KG-0628 ถังล่างสุดรั่ว พื้นปูนเป็นรู' },
  ],
  capture_harbor: [
    {
      id: 'waybill', kind: 'paper', look: 'form', at: 0, title: 'ใบส่งของ ตู้ควบคุมอุณหภูมิ', from: 'เชียงราย ถึง กรุงเทพฯ',
      rows: [
        ['สิ่งของ', 'ตัวอย่างทางชีวภาพ'],
        ['อุณหภูมิ', '37 องศา ห้ามต่ำกว่านี้'],
        ['ผู้รับ', 'โรงพยาบาล ชั้นใต้ดิน'],
        ['หมายเหตุคนขับ', 'มีเสียงเคาะในตู้ตั้งแต่นครสวรรค์'],
      ],
    },
    { id: 'reefer_door', kind: 'photo', at: 1, title: 'ประตูตู้เย็นที่ท่าเรือ', note: 'เหล็กโป่งออกด้านนอก สลักขาดทั้งสี่ตัว' },
  ],
  capture_hospital: [
    { id: 'cabinet_17', kind: 'photo', at: 0, title: 'ช่องที่ 17', note: 'ช่องอื่นติดป้ายพิมพ์ มีช่องนี้ช่องเดียวที่เขียนด้วยมือ' },
  ],
  capture_downtown: [
    { id: 'newsroom', kind: 'photo', at: 0, title: 'โต๊ะผู้ประกาศข่าว', note: 'ไฟห้องส่งยังเปิดอยู่ สคริปต์วางเรียงไว้เรียบร้อย' },
    {
      id: 'news_script', kind: 'paper', look: 'form', at: 1, title: 'สคริปต์ข่าวค่ำ', from: 'ออกอากาศในอีกสามสัปดาห์',
      body: [
        '(ยิ้ม) สวัสดีค่ะ คืนนี้เป็นคืนแห่งชัยชนะของคนไทยทุกคน',
        '(ภาพพลุ) รังใหญ่ถูกทำลายแล้ว',
        '(หยุด 2 วินาที สีหน้าเศร้า) พลตรีธนา วีรบุรุษผู้เสียสละ',
        '(ยิ้ม) ช่วงต่อไปพบกับพยากรณ์อากาศ',
      ],
      stamp: 'ตรวจแล้ว ศบฟ.',
    },
  ],

  // ---- the central store, Sgt. Sak's house
  depot_3_ledger: [
    {
      id: 'depot_ledger', kind: 'paper', look: 'form', at: 1, title: 'บัญชีคลังกลาง (ฉบับจริง)', from: 'ศบฟ. · คลังอาวุธ', official: 'ที่ ศบฟ 0305/12',
      sign: { name: '████████', role: 'ผู้คุมคลัง', pen: 4 },
      rows: [
        ['ปืนเล็กยาว', 'รับ 1,840 · จ่าย 96'],
        ['ปืนกล', 'รับ 212 · จ่าย 0'],
        ['ปืนซุ่มยิง', 'รับ 77 · จ่าย 0'],
        ['อารักขาตึก ศบฟ.', 'เบิกได้ไม่จำกัด'],
      ],
      stamp: 'งดจ่ายหน่วยธนา',
    },
  ],
  home_after: [SAK_LETTER],
  home_after_alone: [SAK_LETTER],
};

const HAS_ART = new Set<string>(art as string[]);

/** Picture for a photo, or null while it has not been made yet. */
export function evidenceUrl(e: Evidence): string | null {
  return e.kind === 'photo' && HAS_ART.has(e.id) ? `/assets/evidence/${e.id}.webp` : null;
}

export function evidenceFor(sceneId: string): readonly Evidence[] {
  return EVIDENCE[sceneId] ?? [];
}

/** What lies on the table at this line of the scene: the latest one brought up that can be shown. */
export function evidenceAt(sceneId: string, line: number): Evidence | null {
  let best: Evidence | null = null;
  for (const e of evidenceFor(sceneId)) if (e.at <= line && (e.kind === 'paper' || evidenceUrl(e)) && (!best || e.at >= best.at)) best = e;
  return best;
}
