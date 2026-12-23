import { useState } from 'react';
import { checkForAppUpdate, installAppUpdate, isTauriDesktop, useAppUpdater } from '../updater';

/**
 * Reusable Technical-Poster update button (ready to drop into MainMenu or Settings anytime).
 */
export function UpdateButton({ className = '' }: { className?: string }) {
  const u = useAppUpdater();
  const busy = u.status === 'checking' || u.status === 'downloading' || u.status === 'installing';
  const isAvailable = u.status === 'available';
  const isError = u.status === 'error';

  const onClick = () => {
    if (isAvailable) void installAppUpdate();
    else void checkForAppUpdate();
  };

  let label = `v${u.currentVersion} · CHECK UPDATE`;
  if (u.status === 'checking') label = 'CHECKING UPDATES…';
  else if (u.status === 'up-to-date') label = `v${u.currentVersion} · UP TO DATE ✓`;
  else if (u.status === 'available') label = `UPDATE v${u.latestVersion ?? ''} ▶`;
  else if (u.status === 'downloading') label = `DOWNLOADING ${u.progressPct ?? 0}%`;
  else if (u.status === 'installing') label = 'INSTALLING & RESTARTING…';
  else if (u.status === 'error') label = 'UPDATE ERROR · RETRY';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      title={u.error || (isAvailable ? 'คลิกเพื่อดาวน์โหลดและติดตั้งเวอร์ชันใหม่' : 'เช็กเวอร์ชันใหม่')}
      className={`relative overflow-hidden px-3 py-1.5 text-[11px] font-mono-tech tracking-[0.08em] border transition-colors ${className}`}
      style={{
        fontFamily: 'var(--font-ui)',
        borderColor: isAvailable
          ? '#d4a24c'
          : isError
          ? 'var(--accent-crimson, #c4554f)'
          : 'var(--border-strong, #363636)',
        background: isAvailable
          ? '#d4a24c'
          : isError
          ? 'rgba(196, 85, 79, 0.14)'
          : 'rgba(10, 10, 10, 0.88)',
        color: isAvailable ? '#080807' : isError ? 'var(--accent-crimson, #c4554f)' : 'var(--text-main, #e9e9e7)',
        fontWeight: isAvailable ? 600 : 500,
      }}
    >
      {u.status === 'downloading' && typeof u.progressPct === 'number' && (
        <span
          aria-hidden
          className="absolute inset-y-0 left-0 pointer-events-none transition-[width] duration-150"
          style={{ width: `${u.progressPct}%`, background: 'rgba(212, 162, 76, 0.25)' }}
        />
      )}
      <span className="relative z-10">{label}</span>
    </button>
  );
}

/**
 * Floating Desktop Tester Update Widget:
 *  - Renders ONLY inside Tauri Desktop (`isTauriDesktop()`), keeping the web UI untouched.
 *  - Gives PC testers a permanent low-profile version/check chip and expands on available updates.
 */
export function DesktopUpdateWidget() {
  const u = useAppUpdater();
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  const [showNotes, setShowNotes] = useState(false);

  if (!isTauriDesktop()) return null;

  const showBanner =
    u.status === 'downloading' ||
    u.status === 'installing' ||
    u.status === 'error' ||
    (u.status === 'available' && u.latestVersion !== dismissedVersion);

  if (!showBanner) {
    return (
      <div
        className="fixed bottom-2.5 left-2.5 z-[95] flex items-center gap-1.5"
        style={{ fontFamily: 'var(--font-ui)' }}
      >
        <button
          type="button"
          onClick={() => void checkForAppUpdate()}
          disabled={u.status === 'checking'}
          className="px-2 py-1 text-[10px] font-mono-tech tracking-[0.08em] border transition-colors"
          style={{
            background: 'rgba(6, 7, 7, 0.82)',
            borderColor: 'var(--border-strong, #363636)',
            color: u.status === 'up-to-date' ? '#79b885' : 'var(--text-muted, #8a8a87)',
          }}
          title="เช็กอัปเดตเวอร์ชันใหม่สำหรับตัวเกม PC"
        >
          {u.status === 'checking'
            ? 'CHECKING…'
            : u.status === 'up-to-date'
            ? `PC v${u.currentVersion} · LATEST ✓`
            : `PC v${u.currentVersion} · ↻ UPDATE`}
        </button>
      </div>
    );
  }

  return (
    <div
      className="tac-left fixed bottom-3 left-3 z-[95] w-[min(320px,calc(100vw-24px))] border p-3 shadow-2xl"
      style={{
        fontFamily: 'var(--font-ui)',
        background: 'rgba(8, 9, 9, 0.94)',
        borderColor: u.status === 'error' ? 'var(--accent-crimson, #c4554f)' : '#d4a24c',
        borderLeft: `3px solid ${u.status === 'error' ? 'var(--accent-crimson, #c4554f)' : '#d4a24c'}`,
      }}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div
            className="text-[9.5px] font-mono-tech tracking-[0.14em]"
            style={{ color: u.status === 'error' ? 'var(--accent-crimson, #c4554f)' : '#d4a24c' }}
          >
            {u.status === 'error' ? 'UPDATER ERROR' : 'NEW PC BUILD AVAILABLE'}
          </div>
          <div className="text-[13px] font-semibold mt-0.5" style={{ color: 'var(--text-main, #e9e9e7)' }}>
            {u.status === 'error'
              ? 'ไม่สามารถอัปเดตได้'
              : `THERMAL-9 v${u.latestVersion ?? u.currentVersion}`}
          </div>
        </div>
        {(u.status === 'available' || u.status === 'error') && (
          <button
            type="button"
            onClick={() => setDismissedVersion(u.latestVersion ?? '__err__')}
            className="px-1.5 py-0.5 text-[10px] font-mono-tech border"
            style={{ borderColor: 'var(--border-hair, #1f1f1f)', color: 'var(--text-muted, #8a8a87)' }}
            title="ซ่อนไว้ก่อน"
          >
            ×
          </button>
        )}
      </div>

      {u.error && (
        <div className="mt-1.5 text-[10.5px] leading-snug break-words" style={{ color: 'var(--text-muted, #8a8a87)' }}>
          {u.error}
        </div>
      )}

      {u.notes && (
        <div className="mt-1.5">
          <button
            type="button"
            onClick={() => setShowNotes((v) => !v)}
            className="text-[10px] font-mono-tech underline"
            style={{ color: 'var(--text-muted, #8a8a87)' }}
          >
            {showNotes ? 'ซ่อนรายละเอียด' : 'ดูรายละเอียดอัปเดต'}
          </button>
          {showNotes && (
            <pre
              className="mt-1 max-h-24 overflow-y-auto p-1.5 text-[10px] whitespace-pre-wrap border"
              style={{
                borderColor: 'var(--border-hair, #1f1f1f)',
                background: 'rgba(0,0,0,0.45)',
                color: 'var(--text-muted, #8a8a87)',
              }}
            >
              {u.notes}
            </pre>
          )}
        </div>
      )}

      <div className="mt-2.5 flex items-center gap-2">
        <UpdateButton className="flex-1 text-center" />
      </div>
    </div>
  );
}
