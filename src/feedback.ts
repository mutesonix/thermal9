import { isTauriDesktop } from './updater';
import { VERSION_LABEL } from './version';

/**
 * Player feedback is an email to the studio, sent from the player's own mail app or Gmail: the game has no
 * mail server. The message is written in the game (components/TestNotes.tsx) and handed over ready to send.
 */
export const FEEDBACK_EMAIL = 'sunn.studio.cnx@gmail.com';

export type FeedbackKind = 'bug' | 'idea' | 'other';
export type FeedbackVia = 'mail' | 'gmail';

const SUBJECT: Record<FeedbackKind, string> = { bug: 'แจ้งบั๊ก', idea: 'ไอเดีย', other: 'ความเห็น' };

/**
 * Longest link that is safe to hand over. Windows browsers drop a mail link past 2,048 characters without a
 * word, and one Thai letter takes 9 of them once encoded.
 */
const MAX_LINK: Record<FeedbackVia, number> = { mail: 1900, gmail: isTauriDesktop() ? 1900 : 7000 };

/** what the studio needs to reproduce a bug; the panel shows the player this same text */
export function deviceInfo(): string {
  const app = isTauriDesktop() ? 'PC app' : 'Web';
  return `${VERSION_LABEL} · ${app} · ${window.innerWidth}×${window.innerHeight}\n${navigator.userAgent}`;
}

const subjectOf = (kind: FeedbackKind) => `THERMAL-9 feedback: ${SUBJECT[kind]}`;
const bodyOf = (text: string) => `${text.trim()}\n\n---\n${deviceInfo()}`;

function link(via: FeedbackVia, subject: string, body: string) {
  const s = encodeURIComponent(subject);
  const b = encodeURIComponent(body.replace(/\n/g, '\r\n'));
  return via === 'mail'
    ? `mailto:${FEEDBACK_EMAIL}?subject=${s}&body=${b}`
    : `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(FEEDBACK_EMAIL)}&su=${s}&body=${b}`;
}

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** the whole message with its address, for players with neither a mail app nor Gmail */
export const copyFeedback = (kind: FeedbackKind, text: string) => copy(`${FEEDBACK_EMAIL}\n${subjectOf(kind)}\n\n${bodyOf(text)}`);

/** opens a link outside the game, in the browser and in the PC app */
export async function openLink(url: string) {
  if (isTauriDesktop()) {
    // the PC app's web view must not navigate away from the game: Windows opens the link instead
    const { openUrl } = await import('@tauri-apps/plugin-opener');
    await openUrl(url);
  } else if (url.startsWith('mailto:')) window.location.href = url;
  else window.open(url, '_blank', 'noopener');
}

/**
 * Opens the player's mail with the message filled in.
 *  - 'filled': everything is in the draft
 *  - 'paste': too long for a link, so the message is on the clipboard and the draft asks the player to paste it
 *  - 'failed': could not hand it over; the panel tells the player to copy it
 */
export async function sendFeedback(via: FeedbackVia, kind: FeedbackKind, text: string): Promise<'filled' | 'paste' | 'failed'> {
  try {
    const url = link(via, subjectOf(kind), bodyOf(text));
    if (url.length <= MAX_LINK[via]) {
      await openLink(url);
      return 'filled';
    }
    if (!(await copy(bodyOf(text)))) return 'failed';
    await openLink(link(via, subjectOf(kind), 'วางข้อความที่นี่ (กดค้างหรือ Ctrl+V)'));
    return 'paste';
  } catch (err) {
    console.warn('[feedback]', err);
    return 'failed';
  }
}
