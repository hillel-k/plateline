import { useEffect, useRef } from 'react';

export interface Gravity { x: number; y: number; z: number }

/**
 * Latest smoothed accelerometer reading (accelerationIncludingGravity, m/s^2).
 * Android Chrome needs no permission. Returns a ref so a 60 Hz sensor does not re-render React.
 * `ok` stays false when the device has no usable sensor.
 */
export function useGravity(active = true): { g: React.RefObject<Gravity | null>; supported: boolean } {
  const g = useRef<Gravity | null>(null);
  const supported = typeof window !== 'undefined' && 'DeviceMotionEvent' in window;
  useEffect(() => {
    if (!active || !supported) return;
    const on = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (!a || a.x == null || a.y == null || a.z == null) return;
      const prev = g.current;
      const k = 0.35; // light low-pass: removes hand tremor spikes, still responsive
      g.current = prev ? { x: prev.x + k * (a.x - prev.x), y: prev.y + k * (a.y - prev.y), z: prev.z + k * (a.z - prev.z) } : { x: a.x, y: a.y, z: a.z };
    };
    window.addEventListener('devicemotion', on);
    return () => { window.removeEventListener('devicemotion', on); g.current = null; };
  }, [active, supported]);
  return { g, supported };
}
