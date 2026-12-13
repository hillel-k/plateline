import { useEffect } from 'react';
import { isoDate } from './dates';
import type { Plan } from './plan';
import type { Profile } from './profile';

/** Local reminders: no push server. They fire while the app (or the installed web app) is alive on the phone. */
export const remindersSupported = () => typeof Notification !== 'undefined';

export async function askPermission(): Promise<NotificationPermission> {
  if (!remindersSupported()) return 'denied';
  return Notification.permission === 'default' ? Notification.requestPermission() : Notification.permission;
}

export async function notify(title: string, body: string) {
  const opts: NotificationOptions = { body, icon: './icon-192.png', tag: 'plateline-reminder' };
  const reg = await navigator.serviceWorker?.getRegistration();
  if (reg) await reg.showNotification(title, opts);
  else new Notification(title, opts);
}

const at = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  const d = new Date();
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
};

const SENT = 'plateline.reminded';

/** On the day a workout is planned, send one reminder at the chosen time. */
export function useReminders(profile: Profile, plan: Plan) {
  const { on, time } = profile.reminders;
  const w = plan.next;
  const name = w?.name, minutes = w?.minutes, short = w?.short.minutes, today = !!w?.today;
  useEffect(() => {
    if (!on || !remindersSupported() || Notification.permission !== 'granted' || !today) return;
    const day = isoDate();
    if (localStorage.getItem(SENT) === day) return;
    const ms = at(time).getTime() - Date.now();
    if (ms < 0) return;
    const t = window.setTimeout(() => {
      localStorage.setItem(SENT, day);
      void notify(`${name} today`, `About ${minutes} min, or ${short} min if you are short on time.`);
    }, ms);
    return () => window.clearTimeout(t);
  }, [on, time, today, name, minutes, short]);
}
