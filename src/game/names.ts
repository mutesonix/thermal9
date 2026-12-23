/**
 * Soldier names. Every ordinary soldier gets a generated Thai name, "ชื่อ นามสกุล", stored in `callsign`.
 * Tight spots in the UI show only the first word, so a first name must stay unique inside a squad.
 * Story characters (จ่าศักดิ์, ธนา) have fixed names; the lists below avoid the story's names.
 */
const MALE = [
  'กฤษณ์', 'กล้า', 'กิตติ', 'เกรียงไกร', 'ขจร', 'คมสัน', 'จักรพงษ์', 'เจษฎา', 'ชลธี', 'ชัยวัฒน์',
  'ชาญชัย', 'ณรงค์', 'ณัฐพล', 'เดชา', 'ดำรง', 'ทรงพล', 'ธวัชชัย', 'ธีรเดช', 'นพดล', 'นที',
  'บุญมี', 'ประเสริฐ', 'ปริญญา', 'พงศกร', 'พิชิต', 'ไพโรจน์', 'ภาคิน', 'ภูผา', 'มานพ', 'ยุทธนา',
  'รณชัย', 'วรวุฒิ', 'วิชัย', 'ศรายุทธ', 'สมชาย', 'สิงหา', 'สุรเดช', 'อนุชา', 'อดิศร', 'เอกชัย',
];
const FEMALE = [
  'กมลชนก', 'กัญญา', 'จิราพร', 'ชลธิชา', 'ณัฐริกา', 'ธิดารัตน์', 'นภัสสร', 'นวลจันทร์', 'บุษบา', 'ปาริชาต',
  'พรทิพย์', 'มะลิ', 'รัตนา', 'วราภรณ์', 'วิไล', 'ศิริพร', 'สายฝน', 'สุนิสา', 'อรทัย', 'อารีรัตน์',
];
const SURNAMES = [
  'แก้วมณี', 'คำแสน', 'จันทร์เพ็ญ', 'ใจกล้า', 'ชัยมงคล', 'ดวงแก้ว', 'ทองดี', 'ทองสุข', 'ธงชัย', 'นาคสวัสดิ์',
  'บุญเรือง', 'บัวทอง', 'ปานทอง', 'พรหมมา', 'พันธุ์ดี', 'เพชรรัตน์', 'ภูเขียว', 'มีสุข', 'ยอดเพชร', 'รักษาดี',
  'เรืองศรี', 'วงศ์คำ', 'ศรีสุข', 'ศรีทอง', 'สายทอง', 'สิงห์ทอง', 'สุขเกษม', 'แสงทอง', 'แสนสุข', 'หาญกล้า',
  'อินทร์แก้ว', 'อ่อนศรี', 'คงกระพัน', 'ขุนทอง', 'ไชยวงศ์', 'กองแก้ว', 'สมบูรณ์', 'โพธิ์ศรี', 'มั่นคง', 'วิเศษชัย', 'เสือทอง',
];

/** the word the HUD shows when there is no room for the full name */
export const shortName = (callsign: string) => callsign.split(' ')[0];

/** portrait variant 2 is a woman in the character art set, so those soldiers get a woman's name */
const firstNames = (portraitSeed: number) => (Math.abs(Math.floor(portraitSeed)) % 3 === 1 ? FEMALE : MALE);

/** a new soldier's name; `taken` = names already in the squad, whose first names are not used again */
export function randomSoldierName(portraitSeed: number, taken: readonly string[] = []): string {
  const used = new Set(taken.map(shortName));
  const pool = firstNames(portraitSeed).filter((n) => !used.has(n));
  const pick = (list: readonly string[]) => list[Math.floor(Math.random() * list.length)];
  return `${pick(pool)} ${pick(SURNAMES)}`;
}

/** the English callsigns soldiers had before 2026-12-22 */
const OLD_CALLSIGN = /^(ALPHA-1|BRAVO-2|CHARLIE-3|DELTA-4|ECHO-5|FOXTROT-6) \/\/ |^UNIT-\d+$|^THANA \(THERMAL\)$/;
export const isOldCallsign = (callsign: string | undefined) => !!callsign && OLD_CALLSIGN.test(callsign);

/**
 * Thai name for a soldier from an old save. Always the same one for the same soldier: the save-slot card, the squad
 * and the mid-op checkpoint are converted separately and must agree. The steps are coprime with the list lengths,
 * so soldiers with nearby ids never share a name.
 */
export function nameForOldSoldier(id: number, portraitSeed = 0): string {
  const first = firstNames(portraitSeed);
  return `${first[(id * 7 + 3) % first.length]} ${SURNAMES[(id * 11 + 5) % SURNAMES.length]}`;
}
