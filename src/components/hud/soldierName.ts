/**
 * Every HUD surface shows a soldier through this one helper.
 * "ALPHA-1 // MILLER" → name MILLER, tag ALPHA-1. Any other callsign is the name as it stands.
 * `short` is the first name of a Thai "ชื่อ นามสกุล", for spots without room for both.
 */
export function soldierName(callsign: string): { name: string; short: string; tag: string | null } {
  const at = callsign.indexOf('//');
  const tag = at < 0 ? null : callsign.slice(0, at).trim() || null;
  const rest = at < 0 ? callsign.trim() : callsign.slice(at + 2).trim();
  const name = rest || tag || callsign;
  return { name, short: /[\u0E00-\u0E7F]/.test(name) ? name.split(/\s+/)[0] : name, tag: rest ? tag : null };
}
