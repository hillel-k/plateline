/** Tiny zero-dependency Web Audio cues for hands-free endurance timers and level-locked mirror photos. */
class SoundCues {
  private ctx: AudioContext | null = null;

  unlock(): void {
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      if (!this.ctx) this.ctx = new AC();
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch { /* ignore */ }
  }

  tone(freq: number, ms: number, gain = 0.08, delayMs = 0): void {
    try {
      if (!this.ctx || this.ctx.state !== 'running') return;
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
