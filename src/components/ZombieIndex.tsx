import { useEffect, useState } from 'react';
import { ENEMIES, WEAKNESS, WEAK_LABEL, type EnemyTypeId, type WeakKey } from '../config/balance';
import type { OpticMode } from '../config/balance';
import { EnemyIntelSvg, tintClass } from '../art/tacticalSvg';

/** Infected index (bestiary): stats, behaviour and weak points for every type — armory poster frame */
const ORDER: EnemyTypeId[] = ['SHAM', 'RUN', 'RIOT', 'BOMB', 'SPIT', 'ARMR', 'BROOD', 'SPAWN', 'RRUN', 'JUG', 'TYR'];
const CODE: Record<EnemyTypeId, string> = { SHAM: 'Z1', RUN: 'Z2', RIOT: 'Z3', BOMB: 'Z4', SPIT: 'Z5', ARMR: 'Z6', BROOD: 'Z7', SPAWN: 'Z7S', RRUN: 'Z8', JUG: 'MB', TYR: 'BX' };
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
  JUG: 'mb_juggernaut_breacher',
  TYR: 'bx_omega_siege_tyrant',
};
const pad = (n: number) => String(n).padStart(2, '0');

export function ZombieIndex({ optic, onClose }: { optic: OpticMode; onClose: () => void }) {
  const [sel, setSel] = useState<EnemyTypeId>('SHAM');
  const [noArt, setNoArt] = useState<Partial<Record<EnemyTypeId, true>>>({});
  const d = ENEMIES[sel];
  const weak = (Object.entries(WEAKNESS[sel]) as [WeakKey, number][]).sort((a, b) => b[1] - a[1]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-2 sm:p-5 tp-fade" style={{ background: 'rgba(4,4,4,0.88)', fontFamily: 'var(--font-ui)' }}>
      <div className="w-full max-w-[1000px] h-[94dvh] lg:h-[min(700px,90vh)] flex flex-col border overflow-hidden" style={{ borderColor: 'var(--border-strong)', background: 'rgba(5,5,5,0.95)' }}>
        <div className="px-5 pt-4 pb-3 flex flex-wrap items-end justify-between gap-4 border-b" style={{ borderColor: 'var(--border-hair)' }}>
          <div className="flex items-end gap-4">
            <div className="tp-display text-[48px]">IX</div>
            <div className="pb-1">
              <div className="text-[10px] tracking-[0.3em]" style={{ color: 'var(--text-muted)' }}>
                INTEL INDEX · INFECTED CLASSIFICATION
              </div>
              <div className="tp-head mt-1">Infected index</div>
              <div className="tp-label mt-0.5">ข้อมูลซอมบี้ทุกชนิด · จุดอ่อนต่อปืน กระสุน และระเบิด</div>
            </div>
          </div>
          <div className="flex items-end gap-6">
            <div className="text-right">
              <div className="tp-num text-[28px] leading-none">{pad(ORDER.length)}</div>
              <div className="tp-label mt-1">Types</div>
            </div>
            <button className="tp-chip mb-1" onClick={onClose}>
              ESC · Close
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)]">
          <nav className="border-b lg:border-b-0 lg:border-r flex lg:flex-col overflow-x-auto lg:overflow-y-auto lg:py-2 h-[66px] min-h-[66px] lg:h-auto" style={{ borderColor: 'var(--border-hair)' }}>
            {ORDER.map((id) => {
              const e = ENEMIES[id];
              return (
                <button key={id} data-on={sel === id} onClick={() => setSel(id)} className="tp-tab shrink-0 !w-auto min-w-[160px] lg:!w-full lg:min-w-0 !py-2">
                  <span className="flex flex-col">
                    <span className="text-[13px] tracking-[0.04em]" style={{ fontWeight: 450 }}>
                      {e.name}
                    </span>
                    <span className="text-[10px]" style={{ color: 'var(--text-dim)' }}>
                      {e.thaiName}
                    </span>
                  </span>
                  <span className="tp-num text-[14px]" style={{ color: e.isBoss || e.isMiniBoss ? 'var(--accent-crimson)' : undefined }}>
                    {CODE[id]}
                  </span>
                </button>
              );
            })}
          </nav>

          <main key={sel} className="lg:overflow-y-auto px-4 sm:px-6 py-4 flex flex-col gap-4 tp-reveal">
            <div className="flex items-start gap-4">
              {noArt[sel] ? (
                <EnemyIntelSvg type={sel} optic={optic} className="w-28 h-28" />
              ) : (
                <img
                  src={`/assets/infected/${PORTRAIT[sel]}.webp`}
                  alt={d.name}
                  draggable={false}
                  onError={() => setNoArt((m) => ({ ...m, [sel]: true }))}
                  className={`w-36 h-36 sm:w-48 sm:h-48 shrink-0 object-cover border ${optic === 'whot' ? '' : tintClass(optic)}`}
                  style={{ borderColor: 'var(--border-hair)' }}
                />
              )}
              <div className="flex-1 min-w-0">
                <div className="tp-label">
                  {CODE[sel]} · {d.isBoss ? 'BOSS' : d.isMiniBoss ? 'MINI-BOSS' : 'INFECTED'} · พบตั้งแต่วันที่ {pad(d.unlockWave)}
                </div>
                <div className="tp-head mt-1 !text-[20px]">{d.name}</div>
                <div className="tp-label">{d.thaiName}</div>
                <p className="text-[12.5px] leading-relaxed mt-2" style={{ color: 'var(--text-muted)' }}>
                  {d.desc}
                </p>
              </div>
            </div>

            <div className="tp-grid grid-cols-3 sm:grid-cols-6">
              {[
                ['HP', d.hp.toLocaleString()],
                ['Armor', d.armor],
                ['Speed', `${d.speed}`],
                ['FOB dmg/s', d.fobDps],
                ['Salvage', d.salvage],
                ['XP', d.xp],
              ].map(([k, v]) => (
                <div key={k} className="tp-cell">
                  <div className="tp-num text-[22px] leading-none">{v}</div>
                  <div className="tp-label mt-1">{k}</div>
                </div>
              ))}
            </div>

            <div>
              <div className="tp-label mb-2">WEAK POINTS · ดาเมจที่ได้รับเทียบกับปกติ</div>
              <div className="flex flex-col gap-1.5 max-w-[620px]">
                {weak.map(([k, m]) => {
                  const good = m > 1;
                  const color = good ? 'var(--text-success, #5fd07a)' : 'var(--accent-crimson)';
                  return (
                    <div key={k} className="grid grid-cols-[150px_1fr_56px] items-center gap-3 text-[12px]">
                      <span>{WEAK_LABEL[k]}</span>
                      <span className="h-[4px] relative" style={{ background: 'var(--border-hair)' }}>
                        <span className="absolute left-1/2 top-[-3px] bottom-[-3px] w-px" style={{ background: 'var(--border-strong)' }} />
                        <span
                          className="absolute top-0 bottom-0"
                          style={{
                            background: color,
                            left: good ? '50%' : `${50 - (1 - m) * 100}%`,
                            width: `${Math.abs(m - 1) * 100}%`,
                          }}
                        />
                      </span>
                      <span className="tp-num text-right" style={{ color }}>
                        ×{m.toFixed(2)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="text-[10.5px] mt-2" style={{ color: 'var(--text-dim)' }}>
                เขียว = แพ้ทาง (โดนแรงขึ้น) · แดง = ต้านทาน (โดนเบาลง) · ปืนและกระสุนคูณกัน เช่น DMR + กระสุน AP
              </div>
            </div>

            <div className="tp-cell max-w-[620px]" style={{ borderLeft: '2px solid var(--text-main)' }}>
              <div className="tp-label">FIELD TIP</div>
              <div className="text-[12.5px] mt-1 leading-relaxed">{TIP[sel]}</div>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
