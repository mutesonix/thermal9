/**
 * The real-world card that closes the game, after the story, the credits and the post-credit scene
 * (src/components/RealFacts.tsx). Everything shown there is edited here.
 *
 * Rules: only published figures, each with its source and date. No company, agency-at-fault, person or country is
 * blamed, and nothing here may refer to the plot. The game is sold, so photos must be Tawan's own or licensed in writing.
 */
export interface RiverReading {
  river: string;
  /** points over the standard in this round */
  points: number;
  /** highest arsenic reading, mg/L */
  max: number;
  /** as published, when it was a range */
  label: string;
}

/** surface-water standard for arsenic in Thailand, mg/L */
export const ARSENIC_STANDARD = 0.01;

/** newest round when this was written: update rivers, round, sampled and source together */
export const LATEST_ROUND = {
  round: 25,
  sampled: '16–20 พฤศจิกายน 2569',
  rivers: [
    { river: 'แม่น้ำโขง', points: 1, max: 0.022, label: '0.022' },
    { river: 'แม่น้ำสาย', points: 3, max: 0.019, label: '0.018–0.019' },
    { river: 'แม่น้ำกก', points: 1, max: 0.015, label: '0.015' },
    { river: 'แม่น้ำรวก', points: 1, max: 0.011, label: '0.011' },
  ] as RiverReading[],
  source: 'สำนักงานสิ่งแวดล้อมและควบคุมมลพิษที่ 1 กรมควบคุมมลพิษ ผลตรวจครั้งที่ 25 อ้างตามมติชนออนไลน์ 14 ธ.ค. 2569',
  sourceUrl: 'https://www.matichon.co.th/local/news_6013696',
};

/** highest reading of the year found in the published rounds */
export const PEAK = {
  river: 'แม่น้ำสาย',
  value: 0.284,
  sampled: '3–7 สิงหาคม 2569',
  source: 'กรมควบคุมมลพิษ ผลตรวจครั้งที่ 22 อ้างตามมติชนออนไลน์ 19 ก.ย. 2569',
  sourceUrl: 'https://www.matichon.co.th/local/news_5896455',
};

export const PEOPLE = {
  waterSystems: 14,
  households: '20,000',
  source: 'ฐานเศรษฐกิจ 19 ธ.ค. 2569',
  sourceUrl: 'https://www.thansettakij.com/economy/676184',
};

export const FACTS_AS_OF = '23 ธันวาคม 2569';

/** where the QR code and the button lead: the official list of test rounds. The code is drawn from this link. */
export const READ_MORE = {
  url: 'https://epo01.pcd.go.th/th/information/more/358',
  label: 'ผลตรวจทุกครั้งจากกรมควบคุมมลพิษ',
};

/**
 * Background picture. null = the drawn river, labelled as a drawing.
 * To use a real photo: put it in public/assets/ending/ and write e.g.
 * { src: '/assets/ending/river.jpg', credit: 'ภาพ: Tawan' }. It is turned into the thermal look on screen.
 * No faces, logos or number plates.
 */
export const RIVER_PHOTO: { src: string; credit: string } | null = null;

export const timesOverStandard = (mgPerL: number) => Math.floor(mgPerL / ARSENIC_STANDARD + 1e-6);
