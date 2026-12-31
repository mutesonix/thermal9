import type { StoryLine, StoryMood, StoryScene } from './story';

/**
 * THERMAL story script (Thai). Plot and reveal order: docs/STORY_PLAN.md + the story doc.
 *
 * Writing rules (Tawan, 2026-12-22): read like a realistic film script. People talk the way they would in
 * that moment. No กู / มึง (Tawan, 2026-12-22: reads unnatural); drop pronouns where spoken Thai would. No line describes a sound or narrates the
 * action ("เสียงใบพัด…", "ฮ. กำลังลดระดับ…"): the picture and the audio carry that, the dialogue never does.
 * Registers: Sak → Thana ผม/ผู้พัน, Thana → Sak ผม/จ่า or drops it (old unit); Thana is never jokey: few words, dry, warm only with Dao; Thana ↔ Dao พี่/ดาว; Pakorn always polite (ท่าน/ผม);
 * Pim ฉัน/คุณ, short and careful; Nam only a few child words.
 */

type Who = 'thana' | 'dao' | 'sak' | 'pakorn' | 'pim';
const say = (speaker: Who) => (mood: StoryMood, th: string): StoryLine => ({ speaker, mood, th });
const T = say('thana');
const D = say('dao');
const S = say('sak');
const P = say('pakorn');
const PIM = say('pim');
const NAM = (th: string): StoryLine => ({ speaker: 'nam', th });
const NEWS = (th: string): StoryLine => ({ speaker: 'news', th });
/** a place / time card only, never a description of what happens */
const CARD = (th: string): StoryLine => ({ speaker: 'narrator', th });

export const STORY_SCENES: readonly StoryScene[] = [
  // ---- Mission 0 (tutorial). Trigger points belong to mission0.ts: only the words change here.
  {
    id: 'm0_hospital_start',
    trigger: { kind: 'mission0', beat: 'hospital_start' },
    delivery: 'cutscene',
    subject: 'M0 · ลานจอดรถโรงพยาบาล',
    music: 'elegy',
    lines: [
      D('afraid', 'พี่ เขาวิ่งออกมาจากตึกทำไมกันหมดเลย'),
      T('worried', 'อย่าหันไปดู จับมือพี่ไว้'),
      D('afraid', 'หมอคนเมื่อกี้... เขากัดคนไข้จริงๆ ใช่ไหม'),
      T('command', 'ดาว ฟังพี่นะ รถเราออกไม่ได้แล้ว ทางออกตันหมด'),
      T('command', 'เราเดินไปทางริมน้ำ เดินอยู่ข้างหลังพี่ตลอด ห้ามหยุด'),
    ],
  },
  {
    id: 'm0_riverside_escort',
    trigger: { kind: 'mission0', beat: 'riverside_escort' },
    delivery: 'radio',
    subject: 'M0 · ถนนเลียบแม่น้ำ',
    lines: [
      D('afraid', 'พี่ มีคนเดินตามเรามา'),
      T('command', 'เห็นแล้ว ก้มหัวไว้ เดินต่อ'),
      D('afraid', 'เขาไม่ใช่คนแล้วใช่ไหม'),
      T('worried', 'ไม่ใช่ ตรงไปที่แยกข้างหน้า มีรถตำรวจจอดอยู่'),
    ],
  },
  {
    id: 'm0_intersection_sak',
    trigger: { kind: 'mission0', beat: 'intersection_sak' },
    delivery: 'radio',
    subject: 'M0 · แยกรถตำรวจ',
    lines: [
      S('laugh', 'ผู้พัน! ยังไม่ตายอีกเหรอเนี่ย'),
      T('neutral', 'จ่าศักดิ์? มาทำอะไรแถวนี้'),
      S('laugh', 'ผมอยู่โรงพักนี้มาสามปีแล้วผู้พัน ไม่เคยแวะมาหากันสักครั้ง'),
      T('command', 'เรื่องนั้นไว้ค่อยว่ากัน นี่ดาว เมียผม ฝากดูให้ด้วย'),
      S('neutral', 'สวัสดีครับพี่ดาว เข้าไปนั่งหลังรถคันนี้ครับ อย่าโผล่หัวขึ้นมา'),
      T('command', 'กระสอบทรายมีเท่าไหร่ขนมาให้หมด ปิดซอยซ้ายขวา ให้มันมาได้ทางเดียวคือถนนหลัก'),
      S('worried', 'วิทยุบอก ฮ. จะมารับในสิบนาที'),
      T('command', 'อย่าไปนับเวลา ตั้งแนวก่อน'),
    ],
  },
  {
    id: 'm0_wave2_cop_kia',
    trigger: { kind: 'mission0', beat: 'wave2_cop_kia' },
    delivery: 'radio',
    subject: 'M0 · แยกรถตำรวจ',
    lines: [
      S('shocked', 'เปี๊ยก! ถอยมาหลังรถ! อย่าไปยืนโล่งแบบนั้น'),
      T('command', 'ทุกคนอยู่หลังกระสอบ ยิงตัวที่เข้ามาใกล้ก่อน'),
      S('worried', 'กระสุนเหลือคนละแม็กกว่าๆ เองนะผู้พัน'),
      T('command', 'ยิงทีละนัด ไม่ต้องกราด'),
    ],
  },
  {
    id: 'm0_wave3_miniboss',
    trigger: { kind: 'mission0', beat: 'wave3_miniboss' },
    delivery: 'radio',
    subject: 'M0 · แยกรถตำรวจ',
    music: 'bossMajor',
    lines: [
      S('shout', 'มาอีกแล้วผู้พัน! เยอะกว่าเดิมอีก!'),
      T('command', 'ไม่ต้องถอย ยิงตัวหน้าก่อน อย่าให้มันถึงรถ'),
      D('afraid', 'พี่ ฮ. มาแล้ว'),
      T('command', 'ยังไม่ต้องลุก รอพี่บอก'),
    ],
  },
  {
    id: 'm0_heli_crash',
    trigger: { kind: 'mission0', beat: 'heli_crash' },
    delivery: 'cutscene',
    subject: 'M0 · เหนือแม่น้ำ',
    music: 'elegy',
    lines: [
      D('afraid', 'พี่...'),
      T('rage', 'จับมือพี่ไว้! ดาว! อย่าปล่อย!'),
      D('sorry', 'ขอโทษนะ'),
      S('shout', 'ผู้พัน ปล่อย! เครื่องไม่ไหวแล้ว!'),
      T('rage', 'ดาว!'),
    ],
  },

  // ---- Rank-ups: calls from Dir. Pakorn (ศบฟ.). Each one is a promotion and one more lie.
  {
    id: 'rank_1_1lt',
    trigger: { kind: 'rank', index: 1 },
    delivery: 'mail',
    subject: 'ศบฟ. · คำสั่งแต่งตั้ง ร้อยโท',
    lines: [
      P('kind', 'ยินดีด้วยครับท่านพัน ร้อยโทเป็นยศชั่วคราว ผมรู้ว่ามันน้อยสำหรับท่าน แต่ระเบียบเป็นแบบนี้'),
      T('neutral', 'ผมไม่ได้มาเอายศ'),
      P('kind', 'ผมทราบครับ อีกเรื่อง ทีมเก็บกู้เจอกระเป๋าคุณดาวที่โรงพยาบาล ผมให้ส่งไปที่ห้องท่านแล้ว'),
      T('worried', 'ในกระเป๋ามีรูปอัลตราซาวด์ ลงวันที่หกปีก่อน ผอ. รู้อะไรเรื่องนี้ไหม'),
      P('concerned', 'ไม่ทราบจริงๆ ครับ เรื่องในครอบครัวท่าน ผมไม่ควรก้าวก่าย'),
    ],
  },
  {
    id: 'rank_2_cpt',
    trigger: { kind: 'rank', index: 2 },
    delivery: 'mail',
    subject: 'ศบฟ. · คำสั่งแต่งตั้ง ร้อยเอก',
    lines: [
      P('kind', 'ร้อยเอกครับท่าน ผมส่งคนเพิ่มให้หนึ่งนาย ใช้งานได้เลย'),
      S('worried', 'ผู้พัน เด็กใหม่ที่เขาส่งมา มันเป็นคนเชียงราย บ้านอยู่ริมแม่น้ำกาง'),
      S('worried', 'มันบอกปีนั้นผู้หญิงในหมู่บ้านแท้งลูกกันเป็นสิบ แล้วอยู่ดีๆ ก็มีคนจากกรุงเทพฯ มาแจกเงิน ให้เซ็นกระดาษ'),
      T('worried', 'บ้านดาวก็อยู่ริมน้ำกาง'),
      P('cold', 'ท่านพันครับ ข่าวลือแบบนี้มีทุกพื้นที่ภัยพิบัติ เราทำงานตรงหน้าให้เสร็จก่อนดีกว่า'),
    ],
  },
  {
    id: 'rank_3_maj',
    trigger: { kind: 'rank', index: 3 },
    delivery: 'mail',
    subject: 'ศบฟ. · คำสั่งแต่งตั้ง พันตรี',
    lines: [
      P('kind', 'พันตรีครับ ผมแนบคลิปเก่ามาให้ดู ผลตรวจน้ำแม่น้ำกางเมื่อหกปีก่อน ปลอดภัยทุกจุด ข่าวลือจะได้จบ'),
      NEWS('ผลตรวจคุณภาพน้ำทุกจุดอยู่ในเกณฑ์มาตรฐาน ขอให้พี่น้องประชาชนใช้น้ำได้ตามปกติ ไม่ต้องตื่นตระหนก'),
      T('neutral', 'คนที่ยืนข้างหลังโฆษกในคลิป ถือขวดน้ำแร่อยู่ นั่นคุณ'),
      P('neutral', 'ตอนนั้นผมเป็นแค่เลขาฯ คณะทำงานครับ'),
      T('neutral', 'คุณรู้ตั้งแต่วันนั้นแล้ว'),
      P('annoyed', 'พรุ่งนี้ท่านมีงานต้องทำนะครับ'),
    ],
  },
  {
    id: 'rank_4_ltc',
    trigger: { kind: 'rank', index: 4 },
    delivery: 'mail',
    subject: 'ศบฟ. · คำสั่งแต่งตั้ง พันโท และอนุมัติบุกรัง',
    lines: [
      P('kind', 'พันโทครับ และนี่คือหนังสืออนุมัติให้บุกรัง'),
      P('neutral', 'ภารกิจคือเข้าให้ถึงแกนกลาง ติดตัวส่งสัญญาณ แล้วถอนตัว ทีมแพทย์จะตามเข้าไปรับคุณดาวทีหลัง'),
      T('worried', 'คุณรู้ได้ไงว่าดาวยังอยู่'),
      P('neutral', 'โดรนจับความร้อนรูปร่างคนได้ตรงกลางรัง มีอยู่ร่างเดียวที่พวกมันไม่แตะต้องเลย'),
      T('worried', 'ทำไมมันไม่ทำอะไรเธอ'),
      P('concerned', 'ผมก็อยากรู้เหมือนท่านครับ'),
    ],
  },
  {
    id: 'spear_gift',
    trigger: { kind: 'spear' },
    delivery: 'mail',
    subject: 'ศบฟ. · อนุมัติจ่ายอาวุธ',
    lines: [
      P('kind', 'คลังอนุมัติให้ท่านหนึ่งกระบอกครับ ดีที่สุดที่เรามี'),
      T('neutral', 'เดือนก่อนคุณบอกว่าไม่มี'),
      P('neutral', 'เดือนก่อนท่านยังไม่ได้ไปที่รังครับ'),
      P('neutral', 'ขอแค่ท่านพาตัวส่งสัญญาณไปให้ถึงแกน'),
      T('neutral', 'แล้วตอนกลับล่ะ'),
      P('concerned', 'ตอนกลับ ไว้คุยกันอีกทีครับ'),
    ],
  },
  {
    id: 'rank_5_col',
    trigger: { kind: 'rank', index: 5 },
    delivery: 'mail',
    subject: 'ศบฟ. · คืนยศ พันเอก',
    lines: [
      P('kind', 'ยศพันเอกคืนให้ท่านครบแล้วครับ เหลือเอกสารอีกฉบับ แบบฟอร์มรักษาความลับทางราชการ เซ็นตรงช่องล่าง'),
      T('neutral', 'แบบ ศบฟ.-7'),
      P('neutral', 'ครับ ท่านเคยเห็นเหรอ'),
      T('rage', 'เคย มีลายเซ็นดาวอยู่บนใบหนึ่ง'),
      P('cold', 'ผมแนะนำให้เซ็นนะครับ คนที่ไม่เซ็น ไม่มีใครได้อยู่ในทีมนี้ต่อ'),
    ],
  },
  {
    id: 'rank_6_mg',
    trigger: { kind: 'rank', index: 6 },
    delivery: 'mail',
    subject: 'ศบฟ. · คำสั่งแต่งตั้ง พลตรี',
    lines: [
      P('triumph', 'พลตรีธนา ฟังแล้วเพราะไหมครับ นายกฯ จะติดดาวให้ท่านเองหลังจบภารกิจ'),
      T('neutral', 'ติดตอนนี้เลย เผื่อผมไม่ได้กลับมา'),
      P('concerned', 'ท่านพูดเหมือนรู้อะไรบางอย่าง'),
      T('neutral', 'คุณต้องการแค่รูป จะได้รูปผมตอนเป็นหรือตอนตายก็ไม่ต่างกัน'),
      P('kind', 'ขอให้โชคดีครับท่านนายพล'),
    ],
  },

  // ---- Intel files: Dr. Pim (SOURCE). The truth arrives from the other side, in a fixed order.
  {
    id: 'intel_1',
    trigger: { kind: 'intel', count: 1 },
    delivery: 'mail',
    subject: 'SOURCE // 01 · คนส่งเรื่อง',
    lines: [
      PIM('whisper', 'คุณธนาใช่ไหม ฉันชื่อพิม คุณไม่ต้องรู้ว่าฉันอยู่ที่ไหน'),
      PIM('neutral', 'ปีที่แล้วภรรยาคุณส่งเอกสารมาให้ฉัน ผลเลือดของเธอ กับรายชื่อผู้หญิงยี่สิบสามคนจากหมู่บ้านริมน้ำกาง'),
      PIM('neutral', 'เธอสั่งไว้ว่า ถ้าเธอเป็นอะไรไป ให้มาหาคุณ'),
      T('worried', 'ทำไมดาวไม่บอกผมเอง'),
      PIM('guilt', 'เพราะเธอเซ็นสัญญาไว้ และเพราะเธอกลัวว่าคุณจะทำแบบที่คุณกำลังทำอยู่ตอนนี้'),
    ],
  },
  {
    id: 'intel_2',
    trigger: { kind: 'intel', count: 2 },
    delivery: 'mail',
    subject: 'SOURCE // 02 · ไฟล์เสียงที่ไม่ได้ส่ง',
    lines: [
      PIM('guilt', 'ไฟล์เสียงในโทรศัพท์ดาว อัดไว้เมื่อหกปีก่อน ไม่เคยถูกส่ง ฉันว่าคุณควรฟังเอง'),
      D('warm', 'พี่... ดาวท้องได้สามเดือนแล้วนะ ว่าจะรอบอกตอนพี่กลับจากชายแดน'),
      D('warm', 'ตั้งชื่อไว้แล้วด้วย น้ำ ผู้ชายผู้หญิงก็ใช้ได้'),
      D('hiding', 'แต่วันนี้หมอบอกว่าไม่มีเสียงหัวใจแล้ว เขาให้ดาวเซ็นอะไรไม่รู้เต็มไปหมด ห้ามบอกใคร แม้แต่พี่'),
      D('sorry', 'ดาวขอโทษนะ ดาวจะบอกพี่ว่าดาวป่วยแทน มันง่ายกว่า'),
    ],
  },
  {
    id: 'intel_3',
    trigger: { kind: 'intel', count: 3 },
    delivery: 'mail',
    subject: 'SOURCE // 03 · รายงานที่ไม่ได้แถลง',
    lines: [
      PIM('neutral', 'นี่คือรายงานฉบับจริง ฉบับที่ไม่ได้เอาไปแถลง'),
      PIM('neutral', 'หมู่บ้านริมน้ำกางสามหมู่ ปีเดียวผู้หญิงแท้งยี่สิบสามคน สารตกค้างจากเหมืองต้นน้ำเกินมาตรฐานสี่สิบเท่า'),
      PIM('guilt', 'แทนที่จะสั่งปิดเหมือง เขาตั้งโครงการชื่อ ต้นน้ำ แล้วเก็บร่างเด็กทั้งยี่สิบสามไปศึกษา'),
      T('rage', 'ใครเซ็น'),
      PIM('neutral', 'ประธานคณะทำงานเป็นคนลงนาม เลขาฯ คณะทำงานคือคนที่คุณเรียกว่า ผอ.'),
    ],
  },
  {
    id: 'intel_4',
    trigger: { kind: 'intel', count: 4 },
    delivery: 'mail',
    subject: 'SOURCE // 04 · ตู้หมายเลข 17',
    lines: [
      PIM('guilt', 'ฉันเป็นคนดูแลตู้เก็บตัวอย่างเอง'),
      PIM('neutral', 'สารจากเหมืองทำให้เซลล์ไม่หยุดแบ่งตัว เราเลี้ยงไว้ในน้ำยาเพื่อดูว่ามันจะไปได้ถึงไหน มันไม่ตาย มันโต'),
      PIM('panic', 'แล้วมันเริ่มส่งสัญญาณหากันทั้งยี่สิบสามตู้ ฉันรายงานขึ้นไปสามครั้ง คำตอบคือให้เก็บข้อมูลต่อ'),
      PIM('guilt', 'ตู้ที่สิบเจ็ดโตเร็วที่สุด ป้ายเขียนว่า ต้นน้ำ-17 ชื่อแม่คือดาว'),
      T('grief', 'ลูกผม'),
      PIM('guilt', 'ใช่ ลูกคุณ'),
    ],
  },
  {
    id: 'intel_5',
    trigger: { kind: 'intel', count: 5 },
    delivery: 'mail',
    subject: 'SOURCE // 05 · คำสั่งปฏิบัติการ THERMAL',
    lines: [
      PIM('urgent', 'ไฟล์สุดท้าย ฉันดึงออกมาจากเซิร์ฟเวอร์ ศบฟ. เมื่อคืน'),
      PIM('urgent', 'คำสั่งชื่อ THERMAL ทิ้งระเบิดเทอร์โมบาริกลงกลางรัง ทันทีที่ทีมภาคพื้นไปถึงแกน'),
      PIM('panic', 'ตัวส่งสัญญาณที่เขาให้คุณไปติด ไม่ได้มีไว้นำทางทีมแพทย์ มันคือเป้าให้เครื่องบิน'),
      T('rage', 'ทีมแพทย์ล่ะ'),
      PIM('neutral', 'ไม่มีทีมแพทย์ ไม่เคยมีตั้งแต่แรก'),
      PIM('relief', 'ฉันส่งให้คุณหมดแล้ว จะเอาไปทำอะไรก็แล้วแต่คุณ'),
    ],
  },

  // ---- First capture of each district type
  {
    id: 'capture_residential',
    trigger: { kind: 'firstCapture', archetype: 'residential' },
    delivery: 'radio',
    subject: 'ย่านที่พักอาศัย',
    lines: [
      S('neutral', 'ผู้พัน ตึกนี้ ห้องสี่ศูนย์สอง ห้องเก่าผู้พันใช่ไหม'),
      T('neutral', 'ใช่ ย้ายออกตอนดาวเริ่มป่วย'),
      S('worried', 'ใต้เตียงมีกล่องเปลเด็ก ยังไม่ได้แกะเลยครับ'),
      T('grief', 'ทิ้งไว้ตรงนั้นแหละ'),
    ],
  },
  {
    id: 'capture_market',
    trigger: { kind: 'firstCapture', archetype: 'market' },
    delivery: 'radio',
    subject: 'ย่านตลาด',
    lines: [
      S('neutral', 'ร้านน้ำดื่มหัวตลาด ยี่ห้อต้นธารา คนแย่งกันกวาดไปตั้งแต่วันแรก เหลือแต่ป้าย'),
      T('neutral', 'ต้นธารา ของใคร'),
      S('neutral', 'ข้างขวดเขียนไว้ บริษัทแม่เดียวกับเหมืองที่เชียงราย'),
      T('rage', 'เก็บไว้สักขวด'),
    ],
  },
  {
    id: 'capture_industrial',
    trigger: { kind: 'firstCapture', archetype: 'industrial' },
    delivery: 'radio',
    subject: 'นิคมอุตสาหกรรม',
    lines: [
      S('neutral', 'โกดังนี้ใบขนของเขียนว่าปุ๋ย แต่ถังมีตราเหมืองจากชายแดน'),
      T('command', 'ถ่ายเลขล็อตไว้ทุกถัง'),
      S('laugh', 'ถ่ายไปให้ใครดูผู้พัน ตำรวจก็ตายหมดแล้ว'),
      T('neutral', 'เก็บไว้ก่อน วันหนึ่งจะมีคนถาม'),
    ],
  },
  {
    id: 'capture_harbor',
    trigger: { kind: 'firstCapture', archetype: 'harbor' },
    delivery: 'radio',
    subject: 'ท่าเรือ',
    lines: [
      S('neutral', 'ตู้เย็นใบนี้ต้นทางเชียงราย ปลายทางโรงพยาบาล'),
      S('shocked', 'ข้างในว่าง แต่ประตูมันโป่งออกมาข้างนอก ผู้พัน มันพังออกจากข้างใน'),
      T('command', 'จดเลขตู้ไว้ แล้วเผาทิ้ง'),
    ],
  },
  {
    id: 'capture_hospital',
    trigger: { kind: 'firstCapture', archetype: 'hospital' },
    delivery: 'radio',
    subject: 'โรงพยาบาล',
    lines: [
      S('worried', 'ผู้พัน ชั้นใต้ดิน มีตู้เรียงกันยี่สิบสามช่อง แตกหมดทุกช่อง'),
      T('neutral', 'ช่องที่สิบเจ็ด มีอะไรเขียนไว้ไหม'),
      S('worried', 'ป้ายเขียนด้วยปากกา... น้ำ'),
      T('grief', 'ลายมือดาว'),
    ],
  },
  {
    id: 'capture_downtown',
    trigger: { kind: 'firstCapture', archetype: 'downtown' },
    delivery: 'radio',
    subject: 'ใจกลางเมือง',
    lines: [
      S('neutral', 'ห้องข่าวช่องนี้มีสคริปต์วางไว้บนโต๊ะผู้ประกาศ ข่าวชัยชนะ'),
      S('worried', 'ลงวันที่อีกสามอาทิตย์ข้างหน้า มีชื่อผู้พันด้วย'),
      T('neutral', 'เขียนว่าไง'),
      S('worried', 'พลตรีธนา วีรบุรุษผู้เสียสละ... เสียสละนะผู้พัน เขาไม่ได้เขียนว่ารอด'),
    ],
  },

  // ---- Between-day conversations (campaign prep break, at most one per day; gated so nothing spoils a reveal)
  {
    id: 'day_01_rations',
    trigger: { kind: 'day', n: 1 },
    subject: 'FOB · ก่อนออกงาน',
    lines: [
      S('laugh', 'ผู้พัน กินข้าวยัง เสบียงมีแต่มาม่ากับปลากระป๋อง'),
      T('neutral', 'กินได้ก็กิน'),
      S('laugh', 'ออกจากกองทัพไปหกปี ผู้พันพูดน้อยลงกว่าเดิมอีกนะ'),
      T('neutral', 'กินให้เสร็จ อีกสิบนาทีออก'),
    ],
  },
  // the central store: why guns are scarce (rare-guns plan). Told in three steps, each once the rank allows it
  {
    id: 'depot_1_order',
    trigger: { kind: 'day', n: 2 },
    subject: 'สาย ศบฟ.',
    lines: [
      P('kind', 'ท่านพันครับ ตั้งแต่วันนี้ปืนทุกกระบอกในเมืองต้องส่งเข้าคลังกลางของ ศบฟ. หน่วยของท่านเบิกได้ตามที่จัดสรร'),
      T('neutral', 'จัดสรรให้เท่าไหร่'),
      P('neutral', 'ปืนพื้นฐานครับ ส่วนที่เหลือคลังกำลังตรวจนับ'),
      S('worried', 'โรงพักผมโดนเก็บปืนไปตั้งแต่เช้า ให้เซ็นใบเดียว ไม่มีเขียนจำนวน'),
      T('neutral', 'เจอปืนที่ไหน เก็บไว้เอง ไม่ต้องส่ง'),
    ],
  },
  {
    id: 'day_02_water',
    trigger: { kind: 'day', n: 2 },
    subject: 'FOB · วิทยุสาธารณะ',
    lines: [
      NEWS('ศบฟ. ขอความร่วมมือประชาชนงดใช้น้ำจากแม่น้ำเจ้าพระยาชั่วคราว ให้รับน้ำดื่มได้ที่จุดแจกของรัฐ'),
      S('neutral', 'จุดแจกน้ำแถวสะพานมีคนต่อแถวตั้งแต่ตีสี่ ผู้พัน'),
      T('neutral', 'ไปดูมาแล้วเหรอ'),
      S('worried', 'ไปมา คนแก่เป็นลมไปสองคน น้ำหมดก่อนเที่ยง'),
    ],
  },
  {
    id: 'day_03_piak',
    trigger: { kind: 'day', n: 3 },
    subject: 'FOB · หลังเที่ยงคืน',
    lines: [
      S('worried', 'ผมไปบอกเมียเปี๊ยกมาแล้ว เขาไม่ร้องเลยผู้พัน ถามคำเดียวว่าศพอยู่ไหน'),
      T('neutral', 'แล้วบอกเขาว่าไง'),
      S('worried', 'บอกว่าเผาแล้ว โกหกเขาไป'),
      T('grief', 'โกหกถูกแล้ว'),
    ],
  },
  {
    id: 'day_04_doctor',
    trigger: { kind: 'day', n: 4 },
    subject: 'FOB · ก่อนออกงาน',
    lines: [
      S('neutral', 'พี่ดาวป่วยเป็นอะไรเหรอผู้พัน ตอนนั้นผู้พันลาออกกะทันหันมาก'),
      T('worried', 'หมอว่าเป็นที่เลือด ดาวไม่ค่อยเล่า ไปหาหมอคนเดียวตลอด ไม่ยอมให้ผมไปด้วย'),
      S('neutral', 'แปลกนะ'),
      T('neutral', 'อะไรแปลก'),
      S('worried', 'ไม่มีอะไรครับ'),
    ],
  },
  {
    id: 'day_05_photo',
    trigger: { kind: 'day', n: 5 },
    subject: 'สาย ศบฟ.',
    lines: [
      P('kind', 'อรุณสวัสดิ์ครับท่าน ทีมประชาสัมพันธ์ขอภาพท่านยืนหน้าธงสักรูป'),
      T('neutral', 'ผมกำลังจะออกรบ'),
      P('kind', 'ไม่ถึงนาทีครับ ประชาชนต้องการเห็นหน้าคนที่ปกป้องเขาอยู่'),
      T('neutral', 'ไว้ทีหลัง'),
      P('cold', 'ถ้าท่านกลับมาครับ ผมก็อยากได้รูปตอนนี้ไว้ก่อน'),
    ],
  },
  {
    id: 'day_06_tapwater',
    trigger: { kind: 'day', n: 6, minRank: 2 },
    subject: 'FOB · โรงครัว',
    lines: [
      S('neutral', 'ไอ้หนุ่มเชียงรายมันไม่ยอมดื่มน้ำก๊อกเลยนะผู้พัน ต้มสามรอบแล้วยังไม่เอา'),
      T('neutral', 'บ้านมันเจออะไรมา'),
      S('worried', 'มันว่าปลาตายลอยเต็มแม่น้ำ ผื่นขึ้นกันทั้งหมู่บ้าน ทางการบอกเป็นพยาธิ'),
      T('worried', 'แล้วมันเชื่อไหม'),
      S('neutral', 'เชื่อหรือไม่เชื่อ มันก็ต้องอาบน้ำนั้นทุกวันแหละผู้พัน'),
    ],
  },
  {
    id: 'depot_2_driver',
    trigger: { kind: 'day', n: 6, minRank: 2 },
    subject: 'FOB · ลานจอดรถ',
    lines: [
      S('neutral', 'คนขับรถเสบียงเล่าให้ฟังว่า เมื่อคืนขนลังปืนเข้าคลังกลางไปสิบสองคัน'),
      T('neutral', 'ขนออกกี่คัน'),
      S('worried', 'ไม่มีเลยผู้พัน ที่เขาเอามาขายเราได้ คือลังที่ตกบัญชี'),
      S('laugh', 'เขาว่าคิดราคาคนกันเอง ผมดูแล้วไม่เห็นจะกันเองตรงไหน'),
      T('neutral', 'ซื้อ แล้วอย่าให้ชื่อเขาหลุดไปถึง ศบฟ.'),
    ],
  },
  {
    id: 'day_07_home',
    trigger: { kind: 'day', n: 7 },
    subject: 'FOB · ศูนย์พักพิง',
    lines: [
      S('neutral', 'ชาวบ้านที่เราช่วยมาเมื่อวาน มีป้าคนหนึ่งถามว่าเมื่อไหร่จะได้กลับบ้าน'),
      T('neutral', 'บอกไปว่าเร็วๆ นี้'),
      S('neutral', 'ผู้พันก็ไม่รู้นี่'),
      T('worried', 'ไม่รู้ แต่จ่าจะบอกเขาว่าไม่รู้เหรอ'),
    ],
  },
  {
    id: 'day_08_channel',
    trigger: { kind: 'day', n: 8, minIntel: 1 },
    subject: 'SOURCE · ช่องลับ',
    lines: [
      PIM('whisper', 'อย่าคุยกับฉันในช่องหลัก ศบฟ. ฟังอยู่ทุกช่อง'),
      T('neutral', 'คุณอยู่ไหน'),
      PIM('whisper', 'ที่ที่เขายังหาไม่เจอ ถ้าวันไหนฉันเงียบไป ไม่ต้องตามหา'),
    ],
  },
  {
    id: 'day_09_believe',
    trigger: { kind: 'day', n: 9, minRank: 3 },
    subject: 'FOB · กะดึก',
    lines: [
      S('neutral', 'ผู้พันเชื่อจริงๆ เหรอว่าพี่ดาวยังอยู่'),
      T('neutral', 'ต้องเชื่อ'),
      S('worried', 'ถ้าไม่อยู่ล่ะ'),
      T('grief', 'ก็ต้องไปเห็นกับตา'),
    ],
  },
  {
    id: 'depot_3_ledger',
    trigger: { kind: 'day', n: 9, minRank: 3 },
    subject: 'FOB · บัญชีคลังกลาง',
    lines: [
      S('neutral', 'ได้บัญชีคลังกลางมาแล้วผู้พัน ฉบับจริง ไม่ใช่ที่เขาส่งให้เรา'),
      T('neutral', 'เหลือเท่าไหร่'),
      S('worried', 'เต็มคลังครับ ปืนกลกับปืนซุ่มยิงยังไม่แกะลังเลย'),
      S('worried', 'หน้าสุดท้ายประทับตราไว้ งดจ่ายหน่วยธนา'),
      T('rage', 'เขาอยากให้เราไปถึงรัง แต่ไม่อยากให้เรากลับมา'),
      S('worried', 'ผู้พันจะถามเขาไหม'),
      T('neutral', 'ยัง ถ้าถาม เขาจะรู้ว่าเรารู้'),
    ],
  },
  {
    id: 'day_10_credit',
    trigger: { kind: 'day', n: 10 },
    subject: 'FOB · วิทยุสาธารณะ',
    lines: [
      NEWS('นายกรัฐมนตรีขอบคุณกองกำลังที่ยึดคืนพื้นที่ได้แล้วหลายเขต ภายใต้การบัญชาการของ ศบฟ.'),
      S('laugh', 'ภายใต้การบัญชาการ เขาโทรมาสั่งให้ถ่ายรูปอย่างเดียว'),
      T('neutral', 'ปิดเถอะ จ่า'),
    ],
  },
  {
    id: 'day_11_names',
    trigger: { kind: 'day', n: 11, minIntel: 4 },
    subject: 'SOURCE · ช่องลับ',
    lines: [
      T('neutral', 'ตอนเลี้ยงพวกมันในตู้ คุณเคยคุยกับมันไหม'),
      PIM('guilt', 'ทุกคืน ฉันอ่านชื่อแม่ของแต่ละตู้ให้ฟัง ไม่รู้ทำไมเหมือนกัน'),
      T('worried', 'มันได้ยินไหม'),
      PIM('guilt', 'ตอนนี้ฉันคิดว่าได้ยิน'),
    ],
  },
  {
    id: 'day_12_son',
    trigger: { kind: 'day', n: 12, minRank: 4 },
    subject: 'FOB · ก่อนออกงาน',
    lines: [
      S('neutral', 'ผู้พัน ถ้ารอบหน้าผมไม่รอด ฝากบอกลูกผมด้วยว่าพ่อไม่ได้หนี'),
      T('neutral', 'จ่าต้องกลับไปบอกเอง'),
      S('neutral', 'ครับผู้พัน'),
    ],
  },

  // ---- Sgt. Sak's house (market district, optional mission)
  {
    id: 'home_ask',
    trigger: { kind: 'home', phase: 'ask' },
    subject: 'ย่านตลาด · ก่อนออกงาน',
    lines: [
      S('worried', 'ผู้พัน บ้านผมอยู่ซอยนี้ ขอสิบนาทีได้ไหมครับ'),
      T('neutral', 'ใครอยู่บ้าน'),
      S('worried', 'เมียกับลูกครับ คืนนั้นผมทิ้งปืนไว้ให้ แล้วก็ไปเข้าเวร'),
      T('neutral', 'ไป ทีมจะคุมซอยให้'),
    ],
  },
  {
    id: 'home_ask_alone',
    trigger: { kind: 'home', phase: 'ask', alone: true },
    subject: 'ย่านตลาด · ก่อนออกงาน',
    lines: [
      T('neutral', 'ซอยนี้บ้านจ่าศักดิ์ เขาทิ้งปืนไว้ให้เมียกับลูกตั้งแต่คืนแรก'),
      T('grief', 'เขาไม่ได้กลับไปดู เราไปดูแทนเขา'),
    ],
  },
  {
    id: 'home_after',
    trigger: { kind: 'home', phase: 'after' },
    subject: 'บ้านจ่าศักดิ์',
    lines: [
      S('neutral', 'ไม่มีใครอยู่ครับ ปืนยิงไปสองนัด'),
      S('worried', 'ลูกเขียนทิ้งไว้ว่า พ่อเอาปืนไปเถอะ ผมกับแม่ขึ้นเรือแล้ว'),
      T('neutral', 'ลงวันที่เท่าไหร่'),
      S('worried', 'วันแรกเลยครับ ผมมาช้าไปตั้งนาน'),
      T('neutral', 'เขาขึ้นเรือทัน จ่าไม่ได้มาช้า'),
    ],
  },
  {
    id: 'home_after_alone',
    trigger: { kind: 'home', phase: 'after', alone: true },
    subject: 'บ้านจ่าศักดิ์',
    lines: [
      T('neutral', 'ไม่มีใครอยู่ ปืนยิงไปสองนัด มีจดหมายวางทับไว้'),
      T('neutral', 'ลูกเขาเขียนว่า พ่อเอาปืนไปเถอะ ผมกับแม่ขึ้นเรือแล้ว ลงไว้ตั้งแต่วันแรก'),
      T('grief', 'เก็บจดหมายไว้ ผมจะเอาไปให้ลูกเขาเอง'),
    ],
  },

  // ---- The districts' named guns (optional mission `cache`). Districts come in any order: these hint, they never tell
  // what an intel file or a promotion reveals later.
  {
    id: 'gun_h416_ask',
    trigger: { kind: 'gun', gun: 'H416', phase: 'ask' },
    subject: 'โรงพยาบาล · ก่อนออกงาน',
    lines: [
      S('worried', 'ผู้พัน ชั้นใต้ดินโรงพยาบาลมีหน่วยพิเศษตายคาประตูอยู่หกคน ปืนยังอยู่'),
      T('neutral', 'วันแรกผมก็อยู่ที่นั่น ไม่มีใครพูดถึงหน่วยนี้'),
      S('worried', 'ครับ โรงพยาบาลต้องมีหน่วยนี้ไว้ทำไม'),
      T('command', 'ไปเอาปืนมา ดูด้วยว่าเขาสังกัดไหน'),
    ],
  },
  {
    id: 'gun_h416_ask_alone',
    trigger: { kind: 'gun', gun: 'H416', phase: 'ask', alone: true },
    subject: 'โรงพยาบาล · ก่อนออกงาน',
    lines: [
      T('neutral', 'ชั้นใต้ดินโรงพยาบาลมีหน่วยพิเศษตายคาประตูอยู่หกคน'),
      T('worried', 'วันแรกผมก็อยู่ที่นั่น ไม่มีใครพูดถึงหน่วยนี้'),
      T('command', 'ไปเอาปืนมา ดูด้วยว่าเขาสังกัดไหน'),
    ],
  },
  {
    id: 'gun_h416_after',
    trigger: { kind: 'gun', gun: 'H416', phase: 'after' },
    subject: 'โรงพยาบาล · ได้ปืนกลับมา',
    lines: [
      S('neutral', 'ได้ปืนมาแล้วครับ ไม่มีป้ายชื่อ ไม่มีสังกัด'),
      T('neutral', 'ตอนตาย เขาหันปืนไปทางไหน'),
      S('worried', 'หันเข้าหาประตูครับ ทุกคนเลย'),
      T('worried', 'เขาไม่ได้กันคนเข้า'),
    ],
  },
  {
    id: 'gun_h416_after_alone',
    trigger: { kind: 'gun', gun: 'H416', phase: 'after', alone: true },
    subject: 'โรงพยาบาล · ได้ปืนกลับมา',
    lines: [
      T('neutral', 'ไม่มีป้ายชื่อ ไม่มีสังกัด'),
      T('worried', 'หกคน หันปืนเข้าหาประตูหมด'),
      T('worried', 'เขาไม่ได้กันคนเข้า'),
    ],
  },
  {
    id: 'gun_pkm_ask',
    trigger: { kind: 'gun', gun: 'PKM', phase: 'ask' },
    subject: 'นิคมอุตสาหกรรม · ก่อนออกงาน',
    lines: [
      S('neutral', 'ท้ายนิคมมีป้อมปืนกลผู้พัน ไม่ใช่ของทหาร'),
      T('neutral', 'ของใคร'),
      S('worried', 'รปภ. เอกชนครับ ตั้งไว้เฝ้าลานถังสารเคมี'),
      T('neutral', 'รปภ. ที่ไหนใช้ปืนกล'),
    ],
  },
  {
    id: 'gun_pkm_ask_alone',
    trigger: { kind: 'gun', gun: 'PKM', phase: 'ask', alone: true },
    subject: 'นิคมอุตสาหกรรม · ก่อนออกงาน',
    lines: [
      T('neutral', 'ท้ายนิคมมีป้อมปืนกล ไม่ใช่ของทหาร'),
      T('neutral', 'รปภ. เอกชนตั้งไว้เฝ้าถังสารเคมี'),
      T('command', 'ไปเอาปืนมา'),
    ],
  },
  {
    id: 'gun_pkm_after',
    trigger: { kind: 'gun', gun: 'PKM', phase: 'after' },
    subject: 'นิคมอุตสาหกรรม · ได้ปืนกลับมา',
    lines: [
      S('worried', 'ในป้อมมีสมุดเวรครับ สั่งไว้ว่าใครเข้าใกล้ถังให้ยิงได้เลย'),
      T('neutral', 'ลงวันที่เท่าไหร่'),
      S('worried', 'สองปีก่อนครับ ตอนนั้นยังไม่มีผู้ติดเชื้อสักคน'),
      T('command', 'เก็บสมุดไว้กับปืน'),
    ],
  },
  {
    id: 'gun_pkm_after_alone',
    trigger: { kind: 'gun', gun: 'PKM', phase: 'after', alone: true },
    subject: 'นิคมอุตสาหกรรม · ได้ปืนกลับมา',
    lines: [
      T('neutral', 'ในป้อมมีสมุดเวร สั่งว่าใครเข้าใกล้ถังให้ยิง'),
      T('worried', 'ลงวันที่ไว้สองปีก่อน ตอนนั้นยังไม่มีผู้ติดเชื้อ'),
      T('command', 'เก็บสมุดไว้กับปืน'),
    ],
  },
  {
    id: 'gun_ben_ask',
    trigger: { kind: 'gun', gun: 'BEN', phase: 'ask' },
    subject: 'ท่าเรือ · ก่อนออกงาน',
    lines: [
      S('neutral', 'มีตู้สินค้าใบหนึ่งแจ้งไว้ว่าเป็นเครื่องมือแพทย์ ผู้รับคือ ศบฟ.'),
      T('neutral', 'แล้วไม่ใช่เหรอ'),
      S('worried', 'คนขับเครนบอกว่าหนักเกิน แล้วมีคนถือปืนมาคุมตอนยกลง'),
      T('command', 'ไปเปิดดู'),
    ],
  },
  {
    id: 'gun_ben_ask_alone',
    trigger: { kind: 'gun', gun: 'BEN', phase: 'ask', alone: true },
    subject: 'ท่าเรือ · ก่อนออกงาน',
    lines: [
      T('neutral', 'มีตู้สินค้าใบหนึ่งแจ้งว่าเป็นเครื่องมือแพทย์ ผู้รับคือ ศบฟ.'),
      T('neutral', 'ตอนยกลงมีคนถือปืนมาคุม'),
      T('command', 'ไปเปิดดู'),
    ],
  },
  {
    id: 'gun_ben_after',
    trigger: { kind: 'gun', gun: 'BEN', phase: 'after' },
    subject: 'ท่าเรือ · ได้ปืนกลับมา',
    lines: [
      S('neutral', 'ชั้นวางปืนทั้งตู้เลยครับ สี่สิบช่อง เหลือลูกซองกระบอกเดียว'),
      T('neutral', 'ที่เหลือไปไหน'),
      S('worried', 'มีคนเซ็นรับไปแล้วครับ ก่อนวันแรกสองอาทิตย์'),
      T('worried', 'ก่อนวันแรก'),
    ],
  },
  {
    id: 'gun_ben_after_alone',
    trigger: { kind: 'gun', gun: 'BEN', phase: 'after', alone: true },
    subject: 'ท่าเรือ · ได้ปืนกลับมา',
    lines: [
      T('neutral', 'ปืนสี่สิบช่อง เหลืออยู่กระบอกเดียว'),
      T('neutral', 'ที่เหลือมีคนเซ็นรับไปแล้ว ก่อนวันแรกสองอาทิตย์'),
      T('worried', 'ก่อนวันแรก'),
    ],
  },
  {
    id: 'gun_m82_ask',
    trigger: { kind: 'gun', gun: 'M82', phase: 'ask' },
    subject: 'ใจกลางเมือง · ก่อนออกงาน',
    lines: [
      S('neutral', 'บนดาดฟ้าตึกข่าวมีปืนซุ่มยิงทิ้งไว้ หันลงไปที่แนวกั้น'),
      T('neutral', 'แนวกั้นนั้นมีแต่คนอพยพ'),
      S('worried', 'ครับผู้พัน'),
      T('command', 'ขึ้นไปเอาลงมา'),
    ],
  },
  {
    id: 'gun_m82_ask_alone',
    trigger: { kind: 'gun', gun: 'M82', phase: 'ask', alone: true },
    subject: 'ใจกลางเมือง · ก่อนออกงาน',
    lines: [
      T('neutral', 'บนดาดฟ้าตึกข่าวมีปืนซุ่มยิงทิ้งไว้ หันลงไปที่แนวกั้น'),
      T('worried', 'แนวกั้นนั้นมีแต่คนอพยพ'),
      T('command', 'ขึ้นไปเอาลงมา'),
    ],
  },
  {
    id: 'gun_m82_after',
    trigger: { kind: 'gun', gun: 'M82', phase: 'after' },
    subject: 'ใจกลางเมือง · ได้ปืนกลับมา',
    lines: [
      S('worried', 'มีใบคำสั่งอยู่ข้างปืนครับ ใครข้ามแนวกั้นให้ยิง ไม่ต้องดูว่าติดเชื้อหรือยัง'),
      T('neutral', 'เขายิงไปกี่นัด'),
      S('neutral', 'กระสุนอยู่ครบครับ เขาวางปืนแล้วเดินลงไปเลย'),
      T('neutral', 'ถ้าเจอตัว ชวนมาอยู่กับเรา'),
    ],
  },
  {
    id: 'gun_m82_after_alone',
    trigger: { kind: 'gun', gun: 'M82', phase: 'after', alone: true },
    subject: 'ใจกลางเมือง · ได้ปืนกลับมา',
    lines: [
      T('neutral', 'มีใบคำสั่งอยู่ข้างปืน ใครข้ามแนวกั้นให้ยิง'),
      T('neutral', 'กระสุนอยู่ครบ เขาไม่ได้ยิงสักนัด'),
      T('neutral', 'ถ้าเจอตัว ชวนมาอยู่กับเรา'),
    ],
  },
  {
    id: 'gun_m79_ask',
    trigger: { kind: 'gun', gun: 'M79', phase: 'ask' },
    subject: 'ย่านที่พักอาศัย · ก่อนออกงาน',
    lines: [
      S('neutral', 'ลุงคนหนึ่งที่ศูนย์พักพิงเป็นทหารผ่านศึก บ้านแกอยู่ซอยนี้ แกฝากไปเอาของ'),
      T('neutral', 'ของอะไร'),
      S('laugh', 'เครื่องยิงลูกระเบิดครับ เก็บไว้ในห้องนอนหลายสิบปี เมียแกเพิ่งรู้เมื่อเช้า'),
      T('neutral', 'ไปเอามาให้แก'),
    ],
  },
  {
    id: 'gun_m79_ask_alone',
    trigger: { kind: 'gun', gun: 'M79', phase: 'ask', alone: true },
    subject: 'ย่านที่พักอาศัย · ก่อนออกงาน',
    lines: [
      T('neutral', 'ลุงคนหนึ่งที่ศูนย์พักพิงเป็นทหารผ่านศึก บ้านแกอยู่ซอยนี้'),
      T('neutral', 'แกเก็บเครื่องยิงลูกระเบิดไว้ในห้องนอน'),
      T('command', 'ไปเอามาให้แก'),
    ],
  },
  {
    id: 'gun_m79_after',
    trigger: { kind: 'gun', gun: 'M79', phase: 'after' },
    subject: 'ย่านที่พักอาศัย · ได้ปืนกลับมา',
    lines: [
      S('neutral', 'ห่อผ้าขาวม้าไว้อย่างดีเลยครับ ไม่มีสนิมสักจุด'),
      T('neutral', 'แกว่าไง'),
      S('neutral', 'แกไม่เอาคืนครับ บอกว่าแบกไม่ไหวแล้ว ให้เราใช้'),
      T('faint_smile', 'บอกแกว่าจะดูแลให้เหมือนเดิม'),
    ],
  },
  {
    id: 'gun_m79_after_alone',
    trigger: { kind: 'gun', gun: 'M79', phase: 'after', alone: true },
    subject: 'ย่านที่พักอาศัย · ได้ปืนกลับมา',
    lines: [
      T('neutral', 'แกไม่เอาคืน บอกว่าแบกไม่ไหวแล้ว ให้เราใช้'),
      T('neutral', 'แกดูแลมาหลายสิบปี ไม่มีสนิมสักจุด'),
      T('command', 'อย่าให้มันมาขึ้นสนิมที่เรา'),
    ],
  },
  {
    id: 'gun_m32_ask',
    trigger: { kind: 'gun', gun: 'M32', phase: 'ask' },
    subject: 'ย่านที่พักอาศัย · ก่อนออกงาน',
    lines: [
      S('neutral', 'มีรถปราบจลาจลติดอยู่ในซอย ท้ายรถมีลังยังไม่ได้เปิด'),
      T('neutral', 'คนในรถล่ะ'),
      S('worried', 'ไม่มีใครได้ลงจากรถเลยครับ'),
      T('command', 'ไปเอาลังมา แล้วจดชื่อพวกเขาไว้ด้วย'),
    ],
  },
  {
    id: 'gun_m32_ask_alone',
    trigger: { kind: 'gun', gun: 'M32', phase: 'ask', alone: true },
    subject: 'ย่านที่พักอาศัย · ก่อนออกงาน',
    lines: [
      T('neutral', 'มีรถปราบจลาจลติดอยู่ในซอย ท้ายรถมีลังยังไม่ได้เปิด'),
      T('neutral', 'ไม่มีใครได้ลงจากรถ'),
      T('command', 'ไปเอาลังมา แล้วจดชื่อพวกเขาไว้ด้วย'),
    ],
  },
  {
    id: 'gun_m32_after',
    trigger: { kind: 'gun', gun: 'M32', phase: 'after' },
    subject: 'ย่านที่พักอาศัย · ได้ปืนกลับมา',
    lines: [
      S('worried', 'ผู้พัน ในลังไม่ใช่แก๊สน้ำตา ลูกระเบิดจริงทั้งลัง'),
      T('neutral', 'เขาส่งไปไหน'),
      S('worried', 'ใบเบิกเขียนว่า ควบคุมฝูงชน จุดแจกน้ำ'),
      T('rage', 'คนพวกนั้นแค่มารอน้ำ'),
    ],
  },
  {
    id: 'gun_m32_after_alone',
    trigger: { kind: 'gun', gun: 'M32', phase: 'after', alone: true },
    subject: 'ย่านที่พักอาศัย · ได้ปืนกลับมา',
    lines: [
      T('neutral', 'ในลังไม่ใช่แก๊สน้ำตา ลูกระเบิดจริงทั้งลัง'),
      T('neutral', 'ใบเบิกเขียนว่า ควบคุมฝูงชน จุดแจกน้ำ'),
      T('rage', 'คนพวกนั้นแค่มารอน้ำ'),
    ],
  },

  // ---- The Hive
  {
    id: 'hive_pre',
    trigger: { kind: 'hive', phase: 'pre' },
    delivery: 'cutscene',
    subject: 'HIVE · ขอบรัง',
    music: 'elegy',
    lines: [
      P('neutral', 'ทุกหน่วยพร้อมแล้วครับท่านนายพล ติดตัวส่งสัญญาณเสร็จแจ้งผมทันที'),
      S('determined', 'ผู้พัน ถ้าเจอพี่ดาว ผมแบกเอง'),
      T('command', 'ถ้าเจอดาว พาเธอออกไปเลย ไม่ต้องรอผม'),
      S('determined', 'ไม่มีทาง ออกพร้อมกัน'),
    ],
  },
  {
    id: 'hive_recon',
    trigger: { kind: 'hive', phase: 'recon' },
    delivery: 'radio',
    subject: 'HIVE · ภาพจากโดรน',
    lines: [
      PIM('urgent', 'ภาพจากโดรนเข้ามาแล้ว ตรงกลางรัง... เธอยังหายใจอยู่'),
      PIM('neutral', 'เส้นพวกนั้นต่อเข้าตัวเธอ แต่มันไม่ได้ดูดอะไรเลย มันเหมือนกอดเธอไว้'),
      T('grief', 'ดาว'),
    ],
  },
  // boss callouts show only their first line, over the fight
  {
    id: 'hive_boss_p1',
    trigger: { kind: 'hive', phase: 'boss' },
    delivery: 'radio',
    subject: 'HIVE · ต้นน้ำ-17',
    music: 'bossMajor',
    lines: [NAM('ไม่ให้เอาแม่ไป')],
  },
  {
    id: 'hive_boss_p2',
    trigger: { kind: 'hive', phase: 'boss' },
    delivery: 'radio',
    subject: 'HIVE · ดาว',
    lines: [D('afraid', 'พี่ อย่ายิงตรงกลาง ดาวเจ็บทุกนัด ยิงเส้นที่ต่อมาหาดาว')],
  },
  {
    id: 'hive_boss_p3',
    trigger: { kind: 'hive', phase: 'boss' },
    delivery: 'radio',
    subject: 'HIVE · ดาว',
    lines: [D('resolve', 'ดาวจับเขาไว้แล้ว ยิงตรงที่มันเปิด เร็ว')],
  },

  // ---- Ending
  {
    id: 'hive_end_podium',
    trigger: { kind: 'hive', phase: 'end' },
    delivery: 'cutscene',
    subject: 'ENDING',
    music: 'elegy',
    lines: [
      NAM('พ่อ'),
      D('resolve', 'พี่ไปเถอะ'),
      T('grief', 'ไม่ พี่จะพาดาวออกไป'),
      D('sorry', 'ครั้งที่แล้วดาวปล่อยให้เขาอยู่คนเดียวในตู้นั้น ครั้งนี้ดาวไม่ทิ้งเขาแล้ว'),
      D('warm', 'ขอโทษที่ไม่เคยบอกนะ พี่คงเป็นพ่อที่ดีมาก'),
      S('shout', 'ผู้พัน! เครื่องบินมาก่อนเวลา! ไปเดี๋ยวนี้!'),
      CARD('สามสัปดาห์ต่อมา'),
      NEWS('นายกรัฐมนตรีมอบเหรียญกล้าหาญแก่พลตรีธนา ผู้นำกองกำลังยึดคืนกรุงเทพฯ ท่ามกลางสื่อมวลชนกว่าสองร้อยสำนัก'),
      P('triumph', 'ท่านนายพลครับ นายกฯ จะส่งไมค์ให้ พูดตามที่เราเตรียมไว้ สั้นๆ พอ'),
    ],
    choices: [
      { id: 'smile', th: 'ยิ้มรับเหรียญ' },
      { id: 'truth', th: 'พูดความจริง' },
    ],
  },
  {
    id: 'hive_end_epilogue_smile',
    trigger: { kind: 'hive', phase: 'end' },
    delivery: 'cutscene',
    subject: 'EPILOGUE',
    music: 'elegy',
    lines: [
      T('neutral', 'ผมขอบคุณรัฐบาล ที่ให้โอกาสทหารแก่ๆ คนหนึ่งได้รับใช้ชาติอีกครั้ง'),
      NEWS('นายกฯ ยืนยัน แหล่งน้ำทุกสายปลอดภัยแล้ว ประชาชนกลับเข้าบ้านได้ตั้งแต่สัปดาห์หน้า'),
      P('kind', 'ทำได้ดีมากครับท่าน ช่วงนี้พักผ่อนเยอะๆ นะครับ'),
      CARD('แม่น้ำกาง · เชียงราย'),
      NEWS('ประกาศจากที่ว่าการอำเภอ น้ำประปาใช้ได้ตามปกติ ขอให้พี่น้องอย่าหลงเชื่อข่าวลือในโซเชียล'),
    ],
  },
  {
    id: 'hive_end_epilogue_truth_full',
    trigger: { kind: 'hive', phase: 'end' },
    delivery: 'cutscene',
    subject: 'EPILOGUE',
    music: 'elegy',
    lines: [
      T('neutral', 'ผมมีรายชื่อผู้หญิงยี่สิบสามคน ขออ่านให้ฟังทีละชื่อ'),
      T('grief', 'นางบัวผัน ใจหาญ นางสาวอรทัย คำแสน นางมะลิ ทองดี...'),
      NEWS('ขออภัยในความไม่สะดวก ช่วงต่อไปพบกับ น้ำดื่มต้นธารา สะอาดตั้งแต่ต้นน้ำ'),
      NEWS('ข่าวเช้านี้ คลิปพลตรีธนายอดวิวทะลุสิบล้าน กระทรวงฯ ชี้แจงว่าเอกสารยังไม่ผ่านการตรวจสอบ ข่าวต่อไป นักแสดงสาวเปิดตัวแฟนใหม่'),
      PIM('relief', 'อย่างน้อยตอนนี้ชื่อพวกเขาก็อยู่ในที่ที่คนเห็นแล้วนะคุณธนา'),
    ],
  },
  {
    id: 'hive_end_epilogue_truth_partial',
    trigger: { kind: 'hive', phase: 'end' },
    delivery: 'cutscene',
    subject: 'EPILOGUE',
    music: 'elegy',
    lines: [
      T('neutral', 'ทุกอย่างที่พวกคุณเห็นในเมืองนี้ มันเริ่มที่แม่น้ำที่เชียงราย และคนที่ยืนอยู่ข้างหลังผม...'),
      NEWS('ขออภัยค่ะ สัญญาณจากพื้นที่ขัดข้อง'),
      NEWS('แพทย์ทหารยืนยัน พลตรีธนามีภาวะเครียดหลังเหตุการณ์รุนแรง ขอให้สื่อมวลชนเคารพความเป็นส่วนตัวของท่าน'),
      P('concerned', 'พักเถอะครับท่าน ที่โรงพยาบาลเงียบดี ไม่มีใครรบกวน'),
    ],
  },
  {
    id: 'hive_end_postcredit',
    trigger: { kind: 'hive', phase: 'end' },
    delivery: 'cutscene',
    subject: 'POST-CREDIT',
    music: 'elegy',
    lines: [
      CARD('หกเดือนต่อมา'),
      P('neutral', 'ตัวอย่างล็อตใหม่จากเชียงรายมาถึงแล้วใช่ไหม'),
      P('cold', 'ลงทะเบียนไว้เลย ต้นน้ำ-24'),
    ],
  },
];
