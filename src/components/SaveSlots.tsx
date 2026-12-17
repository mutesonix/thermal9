import { useState } from 'react';
import { allSlots, deleteSlot, renameActiveSlot, switchSlot, type SlotSummary } from '../game/slots';
import { Icon } from '../art/uiIcons';

/**
 * 3 profile save slots per player. Each card is one play-through; the active one is what the menu's
 * Continue / Campaign / Load act on. Switching reloads the game on the chosen slot.
 * Delete needs the slot name typed back (it removes campaign, squad, upgrades and Vault of that slot).
 */
const pad = (n: number) => String(n).padStart(2, '0');

function ago(ts: number | null) {
  if (!ts) return '—';
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return 'เมื่อสักครู่';
  if (s < 3600) return `${Math.floor(s / 60)} นาทีที่แล้ว`;
  if (s < 86400) return `${Math.floor(s / 3600)} ชม.ที่แล้ว`;
  return new Date(ts).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
}

export function SaveSlots({ onPicked }: { onPicked?: (n: number) => void }) {
  const [slots, setSlots] = useState<SlotSummary[]>(() => allSlots());
  const [busy, setBusy] = useState<number | null>(null);
  const [del, setDel] = useState<number | null>(null);
  const [typed, setTyped] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState('');
  const refresh = () => setSlots(allSlots());

  return (
    <div className="grid grid-cols-1 gap-2">
      {slots.map((s) => (
        <div
          key={s.n}
          className="tp-item p-3.5 flex flex-col gap-2.5"
          data-on={s.active}
          style={{ boxShadow: s.active ? 'inset 3px 0 0 var(--signal-amber)' : undefined }}
        >
          <div className="flex items-start gap-4">
            <div className="tp-display text-[40px] leading-none w-12" style={{ color: s.active ? 'var(--signal-amber)' : 'var(--text-dim)' }}>
              {s.n}
            </div>
            <div className="flex-1 min-w-0">
              {s.active && renaming ? (
                <form
                  className="flex gap-1.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    renameActiveSlot(name);
                    setRenaming(false);
                    refresh();
                  }}
                >
                  <input
                    autoFocus
                    value={name}
                    maxLength={24}
                    onChange={(e) => setName(e.target.value)}
                    className="flex-1 bg-transparent border px-2 py-1 text-[13px]"
                    style={{ borderColor: 'var(--border-strong)' }}
                  />
                  <button className="tp-chip">OK</button>
                </form>
              ) : (
                <div className="flex items-center gap-2 text-[14px] tracking-[0.04em]" style={{ fontWeight: 500 }}>
                  {s.name}
                  {s.active && (
                    <span className="text-[9.5px] tracking-[0.14em] px-1.5 py-0.5" style={{ background: 'var(--signal-amber)', color: '#000' }}>
                      ACTIVE
                    </span>
                  )}
                </div>
              )}
              <div className="tp-label mt-0.5">เล่นล่าสุด · {s.active && !s.lastPlayed ? 'ตอนนี้' : ago(s.lastPlayed)}</div>
            </div>
            <div className="flex items-end gap-5 text-right">
              <Num label="Districts" v={s.campaign ? `${s.campaign.held}/${s.campaign.total}` : '—'} />
              <Num label="Rank" v={s.campaign?.rank || '—'} />
              <Num label="Medals" v={pad(s.medals)} />
              <Num label="Endless" v={s.endlessUnlocked ? (s.endless ? `W${pad(s.endless.wave)}` : 'OPEN') : <Icon name="lock" size={16} color="var(--text-dim)" />} />
            </div>
          </div>

          {s.empty ? (
            <div className="text-[11.5px]" style={{ color: 'var(--text-dim)' }}>
              ช่องว่าง · เริ่มแคมเปญใหม่ได้เลย
            </div>
          ) : (
            <div className="text-[11.5px] flex flex-wrap gap-x-4 gap-y-1" style={{ color: 'var(--text-muted)' }}>
              {s.campaign && (
                <span className="inline-flex items-center gap-1.5">
                  <Icon name="fob" size={12} /> แคมเปญ ตา {pad(s.campaign.turn)}
                  {s.campaign.won ? ' · ยึดเมืองคืนแล้ว' : s.campaign.inOp ? ` · กำลังรบที่ ${s.campaign.inOp}` : ''}
                </span>
              )}
              {s.campaign && s.campaign.squad.length > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <Icon name="squad" size={12} /> {s.campaign.squad.map((c) => c.split(' ')[0]).join(' · ')}
                </span>
              )}
              {s.bestWave > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <Icon name="wave" size={12} /> Endless สูงสุด wave {pad(s.bestWave)}
                </span>
              )}
            </div>
          )}

          {del === s.n ? (
            <div className="flex flex-wrap items-center gap-2 p-2 border" style={{ borderColor: 'var(--accent-crimson)' }}>
              <span className="text-[11.5px] flex-1 min-w-[200px]" style={{ color: 'var(--accent-crimson)' }}>
                ลบทั้งหมดใน slot นี้ (แคมเปญ ทีม อัปเกรด Vault) กู้คืนไม่ได้ · พิมพ์ DELETE เพื่อยืนยัน
              </span>
              <input
                autoFocus
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                className="w-28 bg-transparent border px-2 py-1 text-[12px]"
                style={{ borderColor: 'var(--accent-crimson)' }}
              />
              <button
                className="tp-chip"
                disabled={typed.trim().toUpperCase() !== 'DELETE'}
                style={{ color: 'var(--accent-crimson)', borderColor: 'var(--accent-crimson)' }}
                onClick={async () => {
                  await deleteSlot(s.n);
                  setDel(null);
                  setTyped('');
                  refresh();
                }}
              >
                ลบถาวร
              </button>
              <button className="tp-chip" onClick={() => (setDel(null), setTyped(''))}>
                ยกเลิก
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap justify-end gap-1.5">
              {s.active ? (
                <>
                  <button className="tp-chip" onClick={() => (setName(s.name), setRenaming((v) => !v))}>
                    ตั้งชื่อ
                  </button>
                  {onPicked && (
                    <button className="aaa-btn-amber px-3 py-1 text-[11px] tracking-[0.12em]" onClick={() => onPicked(s.n)}>
                      เล่น slot นี้ ▶
                    </button>
                  )}
                </>
              ) : (
                <button
                  className="aaa-btn-amber px-3 py-1 text-[11px] tracking-[0.12em] disabled:opacity-50"
                  disabled={busy !== null}
                  onClick={async () => {
                    setBusy(s.n);
                    await switchSlot(s.n); // reloads
                  }}
                >
                  {busy === s.n ? 'กำลังโหลด…' : s.empty ? 'ใช้ slot ว่างนี้ ▶' : 'สลับไป slot นี้ ▶'}
                </button>
              )}
              {!s.empty && (
                <button
                  className="tp-chip inline-flex items-center gap-1"
                  style={{ color: 'var(--accent-crimson)', borderColor: 'var(--accent-crimson)' }}
                  onClick={() => (setDel(s.n), setTyped(''))}
                >
                  <Icon name="dismantle" size={11} /> ลบ
                </button>
              )}
            </div>
          )}
        </div>
      ))}
      <div className="tp-label leading-relaxed">
        1 slot = 1 เส้นทางการเล่น · มีทั้งเซฟอัตโนมัติ (จบ wave / เข้า-ออกภารกิจ) และกดเซฟเองได้ในเมนูหยุดเกม · ซิงก์ทั้ง 3 slot เข้าบัญชี
      </div>
    </div>
  );
}

function Num({ label, v }: { label: string; v: React.ReactNode }) {
  return (
    <div>
      <div className="tp-num text-[18px] leading-none">{v}</div>
      <div className="tp-label !text-[8.5px] mt-1">{label}</div>
    </div>
  );
}
