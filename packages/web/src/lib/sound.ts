/** Tiny zero-dependency Web Audio cues for hands-free endurance timers and background workout dings. */
// Minimal valid silent 8-bit PCM WAV (~0.1s) used only while a workout is active so Android keeps Web Audio awake.
const SILENT_WAV =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

class SoundCues {
  private ctx: AudioContext | null = null;
  private keepAliveEl: HTMLAudioElement | null = null;

  unlock(): void {
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      if (!this.ctx) this.ctx = new AC();
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch { /* ignore */ }
  }

  /** Keep Android Chrome's audio & timer loop awake during an active workout when backgrounded. */
  setBackgroundKeepAlive(active: boolean): void {
    try {
      if (!active) {
        if (this.keepAliveEl) {
          this.keepAliveEl.pause();
          this.keepAliveEl.currentTime = 0;
        }
        return;
      }
      if (!this.keepAliveEl) {
        const el = new Audio(SILENT_WAV);
        el.loop = true;
        el.volume = 0.01;
        this.keepAliveEl = el;
      }
      if (this.keepAliveEl.paused) {
        this.keepAliveEl.play().catch(() => {});
      }
    } catch { /* ignore */ }
  }

  tone(freq: number, ms: number, gain = 0.08, delayMs = 0): void {
    try {
      if (!this.ctx) this.unlock();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      const now = this.ctx.currentTime + delayMs / 1000;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(gain, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + ms / 1000);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + ms / 1000 + 0.02);
    } catch { /* ignore */ }
  }

  /** Clean resonant bell ding for workout state changes (Working <-> Resting, phase changes). */
  ding(delayMs = 0): void {
    this.tone(880, 380, 0.16, delayMs);
    this.tone(1760, 260, 0.06, delayMs);
  }

  /** Double bell ding when rest timer finishes. */
  doubleDing(): void {
    this.ding(0);
    this.ding(190);
  }

  tick(): void { this.tone(520, 65, 0.07); }
  locked(): void { this.tone(660, 80, 0.06); }
  milestone(): void {
    this.tone(660, 75, 0.08, 0);
    this.tone(880, 90, 0.08, 85);
  }
  shutter(): void {
    this.tone(880, 75, 0.1, 0);
    this.tone(1175, 110, 0.1, 80);
  }
}

export const soundCues = new SoundCues();
