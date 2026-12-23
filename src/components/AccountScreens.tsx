import { TEST_STAGE } from '../game/credits';
import { useEffect, useState, type FormEvent } from 'react';
import { adminDelete, adminListUsers, adminSaveUser, currentUser, guestToLogin, login, logout, playLocal, type AdminUserRow, type AccountUser } from '../account';

/** Full-screen sign-in shown before the game loads (hosted build only). */
export function LoginScreen({ onDone }: { onDone: (u: AccountUser) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!username || !password || busy) return;
    setBusy(true);
    setErr('');
    const r = await login(username.trim(), password);
    setBusy(false);
    if (r.ok) onDone(r.user);
    else setErr(r.error === 'invalid' ? 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง · INVALID CREDENTIALS' : r.error === 'offline' ? 'ไม่มีอินเทอร์เน็ต · NO CONNECTION' : 'SERVER ERROR');
  };
  const field = 'w-full bg-transparent border-b py-2 text-[15px] tracking-[0.08em] outline-none focus:border-white';
  return (
    <div className="fixed inset-0 flex items-center justify-center p-6 select-none" style={{ background: '#040404', fontFamily: 'var(--font-ui)', color: 'var(--text-primary, #eee)' }}>
      <form onSubmit={submit} className="w-[360px] max-w-full flex flex-col gap-6">
        <div>
          <div className="text-[10px] tracking-[0.3em]" style={{ color: 'var(--text-muted)' }}>
            JSOC // ISR TASK FORCE · CLOSED {TEST_STAGE.toUpperCase()}
          </div>
          <div className="mt-4 flex items-start justify-between">
            <div className="tp-display text-[64px] menu-big">T9</div>
            <div className="pt-1.5 text-right">
              <div className="tp-head">Operator</div>
              <div className="tp-label">Sign in</div>
            </div>
          </div>
          <div className="mt-3 tp-rule" />
        </div>
        <label className="block">
          <div className="tp-label">Callsign · ชื่อผู้ใช้</div>
          <input className={field} style={{ borderColor: 'var(--border-strong)' }} autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} />
        </label>
        <label className="block">
          <div className="tp-label">Access code · รหัสผ่าน</div>
          <input className={field} style={{ borderColor: 'var(--border-strong)' }} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {err && (
          <div className="text-[11px] tracking-[0.08em]" style={{ color: 'var(--accent-crimson, #e66)' }}>
            {err}
          </div>
        )}
        <button type="submit" disabled={busy} className="py-3 border text-[13px] tracking-[0.25em] hover:bg-white hover:text-black transition-colors disabled:opacity-40" style={{ borderColor: 'var(--border-strong)' }}>
          {busy ? 'AUTHENTICATING…' : 'SIGN IN ▶'}
        </button>
        <button type="button" disabled={busy} onClick={() => onDone(playLocal())}
          className="-mt-3 py-2.5 border border-dashed text-[12px] tracking-[0.22em] hover:bg-white hover:text-black transition-colors disabled:opacity-40"
          style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}>
          PLAY WITHOUT SIGN-IN · เล่นแบบไม่ล็อกอิน
        </button>
        <div className="text-[10px] tracking-[0.16em] leading-relaxed" style={{ color: 'var(--text-dim)' }}>
          PROGRESS IS SAVED TO YOUR ACCOUNT · เซฟผูกกับบัญชี เล่นต่อได้ทุกเครื่อง
          <br />
          GUEST: SAVED ON THIS DEVICE ONLY · โหมด Guest เซฟไว้ในเครื่องนี้เท่านั้น
          <br />
          GOOGLE / DISCORD SIGN-IN · NEXT PATCH
        </div>
      </form>
    </div>
  );
}

/** Small account line for the main menu: who is signed in, admin console, sign out. */
export function AccountBar() {
  const user = currentUser();
  const [admin, setAdmin] = useState(false);
  if (!user) return null;
  if (user.role === 'guest' || user.signedOut)
    return (
      <div className="flex items-center gap-3 text-[10px] tracking-[0.16em]" style={{ color: 'var(--text-muted)' }}>
        <span>
          <span style={{ color: 'var(--text-primary, #eee)' }}>{user.signedOut ? user.name.toUpperCase() : 'GUEST'}</span> · LOCAL SAVE (THIS DEVICE)
        </span>
        <button className="underline underline-offset-4 hover:text-white" onClick={guestToLogin}>
          SIGN IN
        </button>
      </div>
    );
  return (
    <>
      <div className="flex items-center gap-3 text-[10px] tracking-[0.16em]" style={{ color: 'var(--text-muted)' }}>
        <span>
          OPERATOR <span style={{ color: 'var(--text-primary, #eee)' }}>{user.name.toUpperCase()}</span> · CLOUD SAVE
        </span>
        {user.role === 'admin' && (
          <button className="underline underline-offset-4 hover:text-white" onClick={() => setAdmin(true)}>
            ADMIN
          </button>
        )}
        <button className="underline underline-offset-4 hover:text-white" onClick={() => void logout()}>
          SIGN OUT
        </button>
      </div>
      {admin && <AdminPanel onClose={() => setAdmin(false)} />}
    </>
  );
}

const when = (t: number | null) => (t ? new Date(t).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');

function AdminPanel({ onClose }: { onClose: () => void }) {
  const [rows, setRows] = useState<AdminUserRow[] | null>(null);
  const [name, setName] = useState('');
  const [pass, setPass] = useState('');
  const [role, setRole] = useState('player');
  const [msg, setMsg] = useState('');
  const reload = () => void adminListUsers().then(setRows);
  useEffect(reload, []);
  const add = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await adminSaveUser(name.trim(), pass, role);
    setMsg(ok ? `SAVED ${name.toUpperCase()}` : 'ชื่อ 2-24 ตัว (a-z 0-9 _ . -) รหัสอย่างน้อย 6 ตัว');
    if (ok) {
      setName('');
      setPass('');
      reload();
    }
  };
  const act = async (kind: 'users' | 'saves', u: string) => {
    if (!window.confirm(kind === 'users' ? `ลบบัญชี ${u} และเซฟทั้งหมด?` : `ล้างเซฟของ ${u}?`)) return;
    await adminDelete(kind, u);
    reload();
  };
  const cell = 'py-2 pr-4 whitespace-nowrap';
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-3" style={{ background: 'rgba(0,0,0,0.8)' }}>
      <div className="c2-surface w-[820px] max-w-full max-h-[90dvh] overflow-auto p-5 border" style={{ background: '#070707', borderColor: 'var(--border-strong)' }}>
        <div className="flex items-baseline justify-between">
          <div>
            <div className="tp-label">Admin console</div>
            <div className="tp-head mt-1">Operators · บัญชีผู้เล่น</div>
          </div>
          <button className="text-[11px] tracking-[0.2em] px-3 py-1 border" style={{ borderColor: 'var(--border-strong)' }} onClick={onClose}>
            CLOSE
          </button>
        </div>
        <table className="mt-4 w-full text-[12px] tracking-[0.06em]">
          <thead style={{ color: 'var(--text-muted)' }}>
            <tr className="text-left">
              <th className={cell}>USER</th>
              <th className={cell}>ROLE</th>
              <th className={cell}>LAST LOGIN</th>
              <th className={cell}>CLOUD SAVE</th>
              <th className={cell}>BEST DAY</th>
              <th className={cell} />
            </tr>
          </thead>
          <tbody>
            {(rows ?? []).map((r) => (
              <tr key={r.username} className="border-t" style={{ borderColor: 'var(--border-hair)' }}>
                <td className={cell}>{r.username}</td>
                <td className={cell}>{r.role}</td>
                <td className={cell}>{when(r.last_login)}</td>
                <td className={cell}>{when(r.save_at)}</td>
                <td className={cell}>{r.best_wave ?? '—'}</td>
                <td className={cell + ' text-right'}>
                  <button className="mr-3 underline underline-offset-4" style={{ color: 'var(--text-muted)' }} onClick={() => void act('saves', r.username)}>
                    WIPE SAVE
                  </button>
                  {r.role !== 'admin' && (
                    <button className="underline underline-offset-4" style={{ color: 'var(--accent-crimson, #e66)' }} onClick={() => void act('users', r.username)}>
                      DELETE
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {rows === null && (
              <tr>
                <td className={cell} colSpan={6}>
                  LOADING…
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <form onSubmit={add} className="mt-5 flex flex-wrap items-end gap-3 text-[12px]">
          <label>
            <div className="tp-label">New / reset user</div>
            <input className="bg-transparent border-b py-1 outline-none w-36" style={{ borderColor: 'var(--border-strong)' }} value={name} onChange={(e) => setName(e.target.value)} autoCapitalize="none" />
          </label>
          <label>
            <div className="tp-label">Password</div>
            <input className="bg-transparent border-b py-1 outline-none w-36" style={{ borderColor: 'var(--border-strong)' }} type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="new-password" />
          </label>
          <select className="bg-black border py-1 px-2" style={{ borderColor: 'var(--border-strong)' }} value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="player">player</option>
            <option value="admin">admin</option>
          </select>
          <button className="px-4 py-1.5 border tracking-[0.2em]" style={{ borderColor: 'var(--border-strong)' }}>
            SAVE
          </button>
          {msg && <span style={{ color: 'var(--text-muted)' }}>{msg}</span>}
        </form>
      </div>
    </div>
  );
}
