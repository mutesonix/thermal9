/**
 * The real-world cards that close the game, after the story, the credits and the post-credit scene
 * (src/components/RealFacts.tsx): white text on black, one card at a time, like the end of a film.
 * Everything shown there is edited here.
 *
 * Rules: only published figures, each with its source and date. No company, agency-at-fault, person or country is
 * blamed, and nothing here may refer to the plot.
 */
export interface FactCard {
  /** one entry per line on a wide screen; long lines still wrap on a phone */
  lines: string[];
  /** shown small under the text; required on every card with a figure */
  source?: string;
  /** seconds fully visible, between the fades */
  hold: number;
}

/** surface-water standard for arsenic in Thailand, mg/L */
export const ARSENIC_STANDARD = 0.01;

/** the readings behind the cards, mg/L: check-ending.ts compares the text with them */
export const READINGS = {
  /** แม่น้ำสาย SA01, sampled 3–7 Aug 2026, round 22: https://www.matichon.co.th/local/news_5896455 */
  peak: 0.284,
  /** points over the standard, sampled 16–20 Nov 2026, round 25: https://www.matichon.co.th/local/news_6013696 */
  latest: { โขง: 1, สาย: 3, กก: 1, รวก: 1 },
  /** https://www.thansettakij.com/economy/676184 */
  waterSystems: 14,
  households: '20,000',
};

export const FACT_CARDS: FactCard[] = [
  { lines: ['เรื่องที่คุณเพิ่งเล่นจบ เป็นเรื่องแต่ง'], hold: 2.6 },
  { lines: ['แต่แม่น้ำที่มีสารหนูเกินมาตรฐาน มีอยู่จริง'], hold: 3.2 },
  {
    lines: ['สิงหาคม 2569', 'แม่น้ำสาย จังหวัดเชียงราย', 'ตรวจพบสารหนูสูงถึง 28 เท่าของค่ามาตรฐาน'],
    source: 'กรมควบคุมมลพิษ ผลตรวจครั้งที่ 22 อ้างตามมติชนออนไลน์ 19 ก.ย. 2569',
    hold: 5.5,
  },
  {
    lines: ['ประปาหมู่บ้าน 14 แห่งในอำเภอแม่สายต้องหยุดจ่ายน้ำ', 'กระทบประชาชนกว่า 20,000 ครัวเรือน'],
    source: 'ฐานเศรษฐกิจ 19 ธ.ค. 2569',
    hold: 5.5,
  },
  {
    lines: ['พฤศจิกายน 2569', 'ค่าในแม่น้ำสายลดลงมากแล้ว', 'แต่ยังพบสารหนูเกินมาตรฐาน 6 จุด', 'ในแม่น้ำสาย กก รวก และโขง'],
    source: 'กรมควบคุมมลพิษ ผลตรวจครั้งที่ 25 อ้างตามมติชนออนไลน์ 14 ธ.ค. 2569',
    hold: 6.5,
  },
  { lines: ['เรื่องในเกมจบแล้ว', 'เรื่องของแม่น้ำยังไม่จบ'], hold: 4.5 },
];
