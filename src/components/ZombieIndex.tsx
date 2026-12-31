import { useState } from 'react';
import { ENEMIES, WEAKNESS, WEAK_LABEL, type EnemyDef, type EnemyTypeId, type WeakKey } from '../config/balance';
import type { OpticMode } from '../config/balance';
import { EnemyIntelSvg, tintClass } from '../art/tacticalSvg';
import { Icon, type IconName } from '../art/uiIcons';
import { AMBER, HAIR, OK, RED, TacBar, TacFrame, TacRes, TacTile, useEsc } from './Tac';

/** Infected index: pick a face, read what to use on it (weak points in green, what bounces off in red) */
const ORDER: EnemyTypeId[] = ['SHAM', 'RUN', 'RIOT', 'BOMB', 'SPIT', 'ARMR', 'BROOD', 'SPAWN', 'RRUN', 'COLD', 'JUG', 'TYR'];
const TIP: Record<EnemyTypeId, string> = {
  SHAM: 'ตัวเดียวไม่น่ากลัว แต่มาเป็นร้อย ลูกซองและครกเก็บได้ทีละกลุ่ม',
  RUN: 'เร็วและยิงยาก ตั้งเลือกยิงเป้าเป็น “เร็วสุด” ให้คนถือ SMG / ลูกซองคอยดัก',
  RIOT: 'โล่ด้านหน้าหนา ใช้ DMR + กระสุน AP หรือยิงระเบิดลงจากด้านบน (เกราะเหลือ 25)',
  BOMB: 'ยิงให้ตายกลางฝูงจะระเบิดเผาพวกเดียวกัน อย่าปล่อยถึงลวด (−70 FOB)',
  SPIT: 'พ่นกรดใส่คนยิงแรงสุด ติด Suppressor แล้วมันมองไม่เห็น เก็บด้วยซุ่มยิงระยะไกล',
  ARMR: 'กระสุน PEN ต่ำกว่า 55 สะท้อนหมด ต้อง AP / 7.62 / .50 หรือระเบิด',
  BROOD: 'ฆ่าให้ไกลจากลวด ลูก 3 ตัวที่แตกออกมาวิ่งเร็วมาก ใช้ระเบิดหรือ LMG กวาดตอนมันแตก',
  SPAWN: 'ตัวเล็กและไวสุดในเกม ให้คนถือ SMG / ลูกซองตั้งเลือกยิงเป้าเป็น “เร็วสุด”',
  RRUN: 'โล่ด้านหน้าแต่วิ่งเร็ว ยิงสวนตรงๆ เปลืองกระสุน ใช้ AP หรือระเบิดลงจากบน',
  COLD: 'กล้องความร้อนแทบไม่เห็น ยิงพลุส่องหรือรอให้เข้าใกล้ ให้คนถือลูกซองหรือ SMG เฝ้าหน้าลวด',
  JUG: 'มินิบอส เลือดต่ำกว่าครึ่งจะชาร์จ เตรียม A-10 / ครก / เครื่องยิงระเบิดไว้ช่วงนั้น',
  TYR: 'บอสใหญ่ เรียกลูกน้องทุก 20 วิ เลือดต่ำกว่า 40% เกราะแตก ทุ่มระเบิดและ AP ตอนนั้น',
};
/** white-hot bust portraits (public/assets/infected/*.webp, prompts in docs/BASE_INFECTED_ART_PROMPTS.md) */
export const PORTRAIT: Record<EnemyTypeId, string> = {
  SHAM: 'z1_shambler',
  RUN: 'z2_feral_runner',
  RIOT: 'z3_swat_riot',
  BOMB: 'z4_bloater_bomber',
  SPIT: 'z5_acid_spitter',
  ARMR: 'z6_plated',
  BROOD: 'z7_brood_mother',
  SPAWN: 'z7s_brood_spawn',
  RRUN: 'z8_riot_runner',
  COLD: 'z1_shambler', // the same body as the ordinary one, only colder
  JUG: 'mb_juggernaut_breacher',
  TYR: 'bx_omega_siege_tyrant',
};

/** short names; the long ones in WEAK_LABEL wrap badly on tiles */
const WEAK_TH: Record<WeakKey, string> = { ...WEAK_LABEL, SNIPER: 'ซุ่มยิง', EXPLOSIVE: 'ระเบิดทุกชนิด' };
const strong = (m: number) => m > 1;
/** plain words for the four things that decide how to fight it */
const TRAITS: { icon: IconName; th: string; get: (d: EnemyDef) => number; show?: (v: number) => string }[] = [
  { icon: 'hp', th: 'เลือด', get: (d) => d.hp },
  { icon: 'fob', th: 'เกราะ', get: (d) => d.armor },
  { icon: 'rapid', th: 'ความเร็ว', get: (d) => d.speed, show: (v) => `${v}` },
  { icon: 'dmg', th: 'ทำลายฐาน', get: (d) => d.fobDps, show: (v) => `${v}/วิ` },
];
const WEAK_ICON: Record<WeakKey, IconName> = {
  HANDGUN: 'cat-HANDGUN',
  SMG: 'cat-SMG',
  AR: 'cat-AR',
  SHOTGUN: 'cat-SHOTGUN',
  SNIPER: 'cat-SNIPER',
  LMG: 'cat-LMG',
  LAUNCHER: 'cat-LAUNCHER',
  AP: 'pen',
  OTM: 'slot-ammo',
  EXPLOSIVE: 'grenade',
};
const isBig = (id: EnemyTypeId) => !!(ENEMIES[id].isBoss || ENEMIES[id].isMiniBoss);

export function ZombieIndex({ optic, onClose }: { optic: OpticMode; onClose: () => void }) {
  const [sel, setSel] = useState<EnemyTypeId>('SHAM');
  const [noArt, setNoArt] = useState<Partial<Record<EnemyTypeId, true>>>({});
  useEsc(onClose);
  const d = ENEMIES[sel];
  const weak = (Object.entries(WEAKNESS[sel]) as [WeakKey, number][]).sort((a, b) => b[1] - a[1]);
  const face = (id: EnemyTypeId, className: string) =>
    noArt[id] ? (
      <EnemyIntelSvg type={id} optic={optic} className={className} />
    ) : (
      <img
        src={`/assets/infected/${PORTRAIT[id]}.webp`}
        alt=""
        draggable={false}
        onError={() => setNoArt((m) => ({ ...m, [id]: true }))}
        className={`${className} object-cover ${optic === 'whot' ? '' : tintClass(optic)}`}
      />
    );

  return (
    <TacFrame z={90} label="ข้อมูลผู้ติดเชื้อ">
      <TacBar back="กลับ" onBack={onClose} title="Infected index" sub="ข้อมูลผู้ติดเชื้อ">
        <TacRes icon="acid" value={ORDER.length} label="ชนิด" />
      </TacBar>
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row short:flex-row">
        {/* faces first: pick by looks, not by name */}
        <nav className="shrink-0 lg:w-[312px] short:w-[196px] flex lg:grid short:grid lg:grid-cols-3 short:grid-cols-2 lg:content-start short:content-start gap-1.5 p-2 overflow-x-auto lg:overflow-x-hidden short:overflow-x-hidden lg:overflow-y-auto short:overflow-y-auto aaa-scroll border-b lg:border-b-0 short:border-b-0 lg:border-r short:border-r" style={HAIR} aria-label="ชนิดผู้ติดเชื้อ">
          {ORDER.map((id, i) => {
            const on = id === sel;
            return (
              <button key={id} type="button" aria-pressed={on} onClick={() => setSel(id)} className="shrink-0 w-[84px] lg:w-auto short:w-auto border text-left tp-reveal hover:bg-white/[0.05]" style={{ ['--i' as string]: i, borderColor: on ? AMBER : 'var(--border-hair)', background: on ? 'var(--signal-amber-bg)' : undefined }}>
                {face(id, 'block w-full h-[60px] lg:h-[88px]')}
                <span className="block px-1.5 py-1 text-[11.5px] leading-tight lg:min-h-[36px]" style={{ color: on ? AMBER : isBig(id) ? RED : undefined }}>
                  {ENEMIES[id].name}
                </span>
              </button>
            );
          })}
        </nav>

        <main key={sel} className="flex-1 min-w-0 min-h-0 overflow-y-auto aaa-scroll p-4 sm:p-6 short:p-3 tp-fade">
          <div className="grid grid-cols-1 md:grid-cols-[minmax(200px,340px)_minmax(0,1fr)] short:grid-cols-[190px_minmax(0,1fr)] short:gap-x-4 gap-x-7 gap-y-5 max-w-[1080px]">
            <div>
              <div className="tac-boot border overflow-hidden" style={{ borderColor: isBig(sel) ? RED : 'var(--border-hair)' }}>
                {face(sel, 'block w-full h-[190px] md:h-auto md:aspect-square')}
              </div>
              <div className="grid grid-cols-2 gap-4 mt-4">
                {TRAITS.map((t) => {
                  const v = t.get(d);
                  return <TacTile key={t.th} icon={t.icon} big={t.show ? t.show(v) : v.toLocaleString()} label={t.th} />;
                })}
              </div>
            </div>

            <div>
              <div className="tp-display tac-wipe text-[32px] short:text-[24px] !leading-[1.15]">{d.name}</div>
              <div className="text-[13.5px] mt-1" style={{ color: 'var(--text-muted)' }}>
                {isBig(sel) && <span style={{ color: RED }}>{d.isBoss ? 'บอสใหญ่ · ' : 'มินิบอส · '}</span>}
                {d.thaiName} · พบตั้งแต่วันที่ {d.unlockWave}
              </div>
              <div className="tac-left mt-4 border-l-2 pl-3 text-[14.5px] leading-relaxed" style={{ borderColor: AMBER }}>
                {TIP[sel]}
              </div>
              {[true, false].map((good) => {
                const list = weak.filter(([, m]) => strong(m) === good);
                if (!list.length) return null;
                const color = good ? OK : RED;
                return (
                  <section key={String(good)} className="mt-5">
                    <div className="text-[13.5px] mb-2" style={{ color }}>
                      {good ? 'แพ้ ใช้อันนี้' : 'ทน อย่าใช้อันนี้'}
                    </div>
                    <div className="grid grid-cols-2 xl:grid-cols-3 gap-2">
                      {list.map(([k, m], i) => (
                        <div key={k} className="tp-reveal border px-3 py-2.5 flex items-center gap-3" style={{ ...HAIR, ['--i' as string]: i + 3 }}>
                          <Icon name={WEAK_ICON[k]} size={28} strokeWidth={1.2} color={color} />
                          <span className="min-w-0 leading-tight">
                            <span className="block text-[13.5px]">{WEAK_TH[k]}</span>
                            <span className="block text-[12.5px] tabular-nums mt-0.5" style={{ color }}>
                              {good ? '+' : '−'}
                              {Math.round(Math.abs(m - 1) * 100)}%
                            </span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })}
              <p className="mt-5 text-[13px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {d.desc}
              </p>
              <div className="mt-3 flex gap-5 text-[13px]">
                <span className="flex items-center gap-1.5">
                  <Icon name="salvage" size={16} color={AMBER} /> ได้ {d.salvage} Salvage
                </span>
                <span className="flex items-center gap-1.5">
                  <Icon name="xp" size={16} color="var(--text-muted)" /> {d.xp} XP
                </span>
              </div>
            </div>
          </div>
        </main>
      </div>
    </TacFrame>
  );
}
