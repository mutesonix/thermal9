import { useEffect, useState } from 'react';

const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const pad = (n: number) => String(n).padStart(2, '0');

/** in-world clock: the story is set in Bangkok, 2038, so today's date and the local Bangkok time in that year */
export function useBkkClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(t);
  }, []);
  const bkk = new Date(now.getTime() + 7 * 3600 * 1000);
  return `${pad(bkk.getUTCDate())} ${MON[bkk.getUTCMonth()]} 2038 · ${pad(bkk.getUTCHours())}:${pad(bkk.getUTCMinutes())} ICT`;
}
