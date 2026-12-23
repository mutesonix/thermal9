import { useState } from 'react';
import { campaignBase, campaignSalvage, getCampaign, rankIndex, saveCampaign, spendCampaignSalvage, COMMANDER_RANKS } from '../game/campaign';
import {
  BASE_RULES,
  ROOMS,
  ROOM_ORDER,
  activeJobs,
  adjacentSame,
  baseEffects,
  buildBlock,
  canReach,
  demolish,
  digBlock,
  digCost,
  startBuild,
  startDig,
  type RoomId,
} from '../game/fobBase';
import { Icon } from '../art/uiIcons';

/**
 * FOB Anchor excavation grid (campaign base): dig rock, build rooms, watch jobs finish turn by turn.
 * The room looked at here is lit in the FOB hologram above it (FobTacpad's Base tab).
 * Rules and effects live in src/game/fobBase.ts; salvage is the squad's own (roster.scrap).
 */
export function BaseBuilder({ onChange, room: shown, onRoom }: { onChange?: () => void; /** room lit in the hologram above */ room?: RoomId | null; onRoom?: (r: RoomId) => void } = {}) {
  const [, setTick] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  const refresh = () => {
    setTick((t) => t + 1);
    onChange?.();
  };
  const base = campaignBase();
  const camp = getCampaign();
  if (!base || !camp) return null;
  const salvage = campaignSalvage();
  const funds = salvage ?? 0;
  const rank = rankIndex(camp.xp);
  const fx = baseEffects(base);
  const jobs = activeJobs(base);

  const pay = (cost: number) => {
    if (cost <= 0 || !spendCampaignSalvage(cost)) return false;
    return true;
  };
  const doDig = (i: number) => {
    const cost = startDig(base, i, funds);
    if (cost && pay(cost)) saveCampaign();
    else base.cells[i].job = null;
    refresh();
  };
  const doBuild = (i: number, room: RoomId) => {
    const cost = startBuild(base, i, room, funds, rank);
    if (cost && pay(cost)) saveCampaign();
    else base.cells[i].job = null;
    refresh();
  };
  const doDemolish = (i: number) => {
    const refund = demolish(base, i);
    if (refund > 0) spendCampaignSalvage(-refund);
    saveCampaign();
    refresh();
  };

  const chips: string[] = [];
  if (fx.parts) chips.push(`Parts +${fx.parts} / ออกรบ`);
  if (fx.supply) chips.push(`Salvage +${fx.supply} / ตา`);
  if (fx.xpMult > 1) chips.push(`XP +${Math.round((fx.xpMult - 1) * 100)}%`);
  if (fx.squad) chips.push(`ทีม +${fx.squad}`);
  if (fx.wall) chips.push(`กำแพง +${fx.wall}`);

  const cell = sel !== null ? base.cells[sel] : null;

  return (
    <section className="mt-6">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-2">
        <div>
          <div className="tp-label flex items-center gap-1.5">
            <Icon name="fob" size={12} /> Excavation · ผังฐานใต้ดิน
          </div>
          <div className="text-[12px] mt-1" style={{ color: 'var(--text-muted)' }}>
            ขุดหิน → สร้างห้อง · งานเดินตามตา (1 ตา = ออกรบ 1 ครั้ง) · ห้องชนิดเดียวกันติดกันได้โบนัส
          </div>
        </div>
        <div className="flex items-end gap-5 text-right">
          <div>
            <div className="tp-label inline-flex items-center gap-1">
              <Icon name="salvage" size={11} /> Salvage
            </div>
            <div className="tp-num text-[20px]">{salvage ?? '—'}</div>
          </div>
          <div>
            <div className="tp-label inline-flex items-center gap-1">
              <Icon name="dmg" size={11} /> Power
            </div>
            <div className="tp-num text-[20px]" style={{ color: fx.powerUsed >= fx.powerMax ? 'var(--signal-amber)' : undefined }}>
              {fx.powerUsed}/{fx.powerMax}
            </div>
          </div>
          <div>
            <div className="tp-label">Jobs</div>
            <div className="tp-num text-[20px]">
              {jobs}/{BASE_RULES.PROJECTS}
            </div>
          </div>
        </div>
      </div>

      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {chips.map((c) => (
            <span key={c} className="text-[10.5px] px-2 py-0.5 border" style={{ borderColor: 'rgba(255,255,255,0.3)', color: 'var(--text-main)' }}>
              {c}
            </span>
          ))}
        </div>
      )}

      {salvage === null && (
        <div className="text-[12px] mb-2 px-3 py-2 border" style={{ borderColor: 'var(--signal-amber)', color: 'var(--signal-amber)' }}>
          ออกรบครั้งแรกก่อน ทีมจะได้เสบียง (Salvage) มาใช้สร้างฐาน
        </div>
      )}

      <div
        className="grid gap-px border"
        style={{ gridTemplateColumns: `repeat(${BASE_RULES.COLS}, minmax(0, 1fr))`, borderColor: 'rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.08)' }}
      >
        {base.cells.map((c, i) => {
          const on = sel === i;
          const reach = canReach(base, i);
          const room = c.room ? ROOMS[c.room] : null;
          const job = c.job;
          const jobRoom = job && job.kind !== 'dig' ? ROOMS[job.kind] : null;
          const rock = !c.dug;
          const adj = adjacentSame(base, i);
          let title = '';
          let sub = '';
          if (job?.kind === 'dig') {
            title = 'กำลังขุด';
            sub = `เหลือ ${job.turns} ตา`;
          } else if (jobRoom) {
            title = jobRoom.name;
            sub = `กำลังสร้าง · เหลือ ${job!.turns} ตา`;
          } else if (room) {
            title = room.name;
            sub = room.effect;
          } else if (rock) {
            title = reach ? 'หิน · ขุดได้' : 'หิน';
            sub = reach ? `${digCost(i)} salvage · ${BASE_RULES.DIG_TURNS} ตา` : 'ขุดช่องข้างๆ ก่อน';
          } else {
            title = 'ว่าง';
            sub = 'เลือกเพื่อสร้างห้อง';
          }
          return (
            <button
              key={i}
              onClick={() => {
                setSel(on ? null : i);
                const r = c.room ?? (job && job.kind !== 'dig' ? job.kind : null);
                if (r) onRoom?.(r);
              }}
              className="tp-reveal relative text-left p-3 min-h-[112px] flex flex-col justify-between gap-2 hover:bg-white/[0.05]"
              style={{
                ['--i' as string]: i,
                background: rock
                  ? `repeating-linear-gradient(135deg, rgba(${reach ? '15,16,16' : '6,7,7'},0.96) 0 7px, rgba(${reach ? '27,29,29' : '12,13,13'},0.96) 7px 8px)`
                  : room
                    ? 'linear-gradient(180deg, rgba(255,255,255,0.13), rgba(255,255,255,0.03))'
                    : 'rgba(6,7,7,0.92)',
                boxShadow: on ? 'inset 0 0 0 1px var(--signal-amber)' : job ? 'inset 0 0 0 1px rgba(232,163,61,0.35)' : undefined,
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <Icon
                  name={room?.icon ?? jobRoom?.icon ?? (rock ? 'dismantle' : 'all')}
                  size={22}
                  strokeWidth={1.4}
                  color={room ? 'var(--text-main)' : job ? 'var(--signal-amber)' : 'var(--text-dim)'}
                />
                {adj && <span className="tp-label" style={{ color: 'var(--text-main)' }}>โบนัส +</span>}
                {job && (
                  <span className="tp-label" style={{ color: 'var(--signal-amber)' }}>
                    T-{job.turns}
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <div className="text-[14px] leading-tight truncate" style={{ fontWeight: 500, color: rock && !reach ? 'var(--text-dim)' : undefined }}>
                  {title}
                </div>
                <div className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                  {sub}
                </div>
              </div>
              {job && (
                <div className="absolute left-0 right-0 bottom-0 h-[2px]" style={{ background: 'rgba(255,255,255,0.08)' }}>
                  <div
                    className="tac-grow tac-slide h-full"
                    style={{
                      background: 'var(--signal-amber)',
                      width: `${(1 - job.turns / (job.kind === 'dig' ? BASE_RULES.DIG_TURNS : ROOMS[job.kind].turns)) * 100 + 8}%`,
                    }}
                  />
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* actions for the selected cell */}
      {sel !== null && cell && (
        <div key={sel} className="tac-up border border-t-0 p-3" style={{ borderColor: 'rgba(255,255,255,0.12)', background: 'rgba(8,8,8,0.95)' }}>
          {!cell.dug && !cell.job && (
            <ActionRow
              icon="dismantle"
              name="ขุดพื้นที่"
              th={`เปิดช่องนี้ไว้สร้างห้อง · ${BASE_RULES.DIG_TURNS} ตา`}
              cost={digCost(sel)}
              block={digBlock(base, sel, salvage === null ? -1 : funds)}
              label="ขุด"
              onGo={() => doDig(sel)}
            />
          )}
          {cell.dug && !cell.room && !cell.job && (
            <div className="space-y-1.5">
              <div className="tp-label mb-1">สร้างห้อง</div>
              {ROOM_ORDER.map((id) => {
                const d = ROOMS[id];
                const block = buildBlock(base, sel, id, salvage === null ? -1 : funds, rank);
                return (
                  <ActionRow
                    key={id}
                    icon={d.icon}
                    name={d.name}
                    th={`${d.th} · ${d.effect}${d.adjacency ? ` · ${d.adjacency}` : ''}`}
                    cost={d.cost}
                    extra={`${d.power < 0 ? `ไฟ +${-d.power}` : `ไฟ ${d.power}`} · ${d.turns} ตา`}
                    block={block === 'ยศยังไม่ถึง' ? `ต้องยศ ${COMMANDER_RANKS[d.rank].code}` : block}
                    label="สร้าง"
                    lit={shown === id}
                    onLook={() => onRoom?.(id)}
                    onGo={() => doBuild(sel, id)}
                  />
                );
              })}
            </div>
          )}
          {cell.job && cell.job.kind !== 'dig' && (
            <ActionRow icon="close" name={`ยกเลิกการสร้าง ${ROOMS[cell.job.kind].name}`} th="ได้ Salvage คืนเต็มจำนวน" cost={0} block={null} label="ยกเลิก" onGo={() => doDemolish(sel)} />
          )}
          {cell.job?.kind === 'dig' && (
            <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
              กำลังขุด · เสร็จหลังออกรบอีก {cell.job.turns} ครั้ง
            </div>
          )}
          {cell.room && (
            <ActionRow
              icon="dismantle"
              name={`รื้อ ${ROOMS[cell.room].name}`}
              th={`${ROOMS[cell.room].effect} · คืน Salvage ${Math.round(BASE_RULES.REFUND * 100)}%`}
              cost={0}
              refund={Math.round(ROOMS[cell.room].cost * BASE_RULES.REFUND)}
              block={
                ROOMS[cell.room].power < 0 &&
                baseEffects({ ...base, cells: base.cells.map((x, k) => (k === sel ? { ...x, room: null } : x)) }).powerUsed >
                  baseEffects({ ...base, cells: base.cells.map((x, k) => (k === sel ? { ...x, room: null } : x)) }).powerMax
                  ? 'ห้องอื่นยังใช้ไฟจากที่นี่'
                  : null
              }
              label="รื้อ"
              danger
              onGo={() => doDemolish(sel)}
            />
          )}
        </div>
      )}
    </section>
  );
}

function ActionRow({
  icon,
  name,
  th,
  cost,
  refund,
  extra,
  block,
  label,
  danger,
  lit,
  onLook,
  onGo,
}: {
  icon: Parameters<typeof Icon>[0]['name'];
  name: string;
  th: string;
  cost: number;
  refund?: number;
  extra?: string;
  block: string | null;
  label: string;
  danger?: boolean;
  /** its building is lit in the hologram */
  lit?: boolean;
  onLook?: () => void;
  onGo: () => void;
}) {
  return (
    <div
      className={`flex items-center gap-3 px-2 py-1.5 border ${onLook ? 'cursor-pointer hover:bg-white/[0.05]' : ''}`}
      style={{ borderColor: lit ? 'var(--signal-amber)' : 'var(--border-hair)' }}
      onClick={onLook}
    >
      <Icon name={icon} size={18} strokeWidth={1.4} color={block ? 'var(--text-dim)' : 'var(--text-main)'} />
      <div className="min-w-0 flex-1">
        <div className="text-[13px]" style={{ fontWeight: 500, color: block ? 'var(--text-muted)' : undefined }}>
          {name}
        </div>
        <div className="text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
          {th}
        </div>
      </div>
      {extra && (
        <span className="text-[11px] shrink-0 hidden sm:inline" style={{ color: 'var(--text-muted)' }}>
          {extra}
        </span>
      )}
      {cost > 0 && (
        <span className="tp-num text-[14px] shrink-0 inline-flex items-center gap-1">
          <Icon name="salvage" size={11} /> {cost}
        </span>
      )}
      {refund ? (
        <span className="tp-num text-[14px] shrink-0" style={{ color: 'var(--signal-ok)' }}>
          +{refund}
        </span>
      ) : null}
      <button
        data-feel={danger ? 'back' : 'buy'}
        className={`${danger ? 'tp-chip' : 'aaa-btn-amber'} px-3 py-1 text-[11px] shrink-0`}
        disabled={!!block}
        onClick={onGo}
        title={block ?? undefined}
        style={danger ? { color: 'var(--accent-crimson)', borderColor: 'var(--accent-crimson)' } : undefined}
      >
        {block ?? label}
      </button>
    </div>
  );
}
