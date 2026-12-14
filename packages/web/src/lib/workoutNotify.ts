const WORKOUT_TAG = 'plateline-workout';

export interface WorkoutNotifyOptions {
  title: string;
  body: string;
  resting?: boolean;
  /** True on state transitions (alerts/vibrates), false for silent timer ticks. */
  alert?: boolean;
}

type ExtendedNotificationOptions = NotificationOptions & {
  renotify?: boolean;
  vibrate?: number[];
  actions?: { action: string; title: string }[];
};

export async function showWorkoutNotification({ title, body, resting = false, alert = false }: WorkoutNotifyOptions): Promise<void> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (!reg) return;
    const opts: ExtendedNotificationOptions = {
      body,
      icon: './icon-192.png',
      badge: './icon-192.png',
      tag: WORKOUT_TAG,
      renotify: alert,
      silent: !alert,
      vibrate: alert ? [180, 80, 180] : undefined,
      actions: resting
        ? [
            { action: 'add-15', title: '+15s' },
            { action: 'skip-rest', title: 'Skip rest' },
          ]
        : [],
    };
    await reg.showNotification(title, opts);
  } catch { /* ignore */ }
}

export async function clearWorkoutNotification(): Promise<void> {
  cancelWorkoutTimer();
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const list = await reg?.getNotifications({ tag: WORKOUT_TAG });
    list?.forEach((n) => n.close());
  } catch { /* ignore */ }
}

export function scheduleWorkoutTimer(endsAt: number, title: string, body: string): void {
  try {
    navigator.serviceWorker?.controller?.postMessage({
      type: 'WORKOUT_TIMER_SCHEDULE',
      endsAt,
      title,
      body,
      tag: WORKOUT_TAG,
    });
  } catch { /* ignore */ }
}

export function cancelWorkoutTimer(): void {
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: 'WORKOUT_TIMER_CANCEL' });
  } catch { /* ignore */ }
}

export function updateMediaSession(title: string, artist: string, active: boolean): void {
  try {
    if (!('mediaSession' in navigator)) return;
    if (!active) {
      navigator.mediaSession.playbackState = 'none';
      return;
    }
    if (typeof MediaMetadata !== 'undefined') {
      navigator.mediaSession.metadata = new MediaMetadata({
        title,
        artist,
        album: 'Plateline',
        artwork: [{ src: './icon-192.png', sizes: '192x192', type: 'image/png' }],
      });
    }
    navigator.mediaSession.playbackState = 'playing';
  } catch { /* ignore */ }
}
