import { useEffect, useState } from 'react';
import { isoDate } from './dates';

/** Today's date, refreshed when the app comes back to the foreground or runs past midnight. */
export function useToday(): string {
  const [today, setToday] = useState(() => isoDate());
  useEffect(() => {
    const check = () => setToday(isoDate());
    const t = window.setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, []);
  return today;
}
