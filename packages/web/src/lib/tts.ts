import { useEffect, useState } from 'react';

const MUTE_KEY = 'plateline.ttsMuted';
const MUTE_EVENT = 'plateline:tts-mute';

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch { /* ignore */ }
  try {
    window.dispatchEvent(new CustomEvent(MUTE_EVENT, { detail: muted }));
  } catch { /* ignore */ }
}

function scoreVoice(v: SpeechSynthesisVoice): number {
  const lang = v.lang.toLowerCase();
  if (!lang.startsWith('en')) return -1;
  const name = v.name.toLowerCase();
  if (name.includes('espeak')) return 0;

  let score = 10;
  if (lang === 'en-us') score += 8;
  else if (lang === 'en-gb') score += 5;

  if (/(natural|neural|online|enhanced|premium)/i.test(v.name)) score += 30;
  if (/(google us english|google uk english|samantha|daniel|karen|serena|aria|jenny|guy|ava|allison)/i.test(v.name)) score += 20;
  if (!v.localService) score += 5;
  if (v.default) score += 2;
  return score;
}

class TtsSpeaker {
  private voice: SpeechSynthesisVoice | null = null;
  private initialized = false;

  private ensureInit(): void {
    if (this.initialized || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    this.initialized = true;
    const pick = () => {
      try {
        const voices = window.speechSynthesis.getVoices();
        if (!voices.length) return;
        let best: SpeechSynthesisVoice | null = null;
        let bestScore = -1;
        for (const v of voices) {
          const s = scoreVoice(v);
          if (s > bestScore) {
            bestScore = s;
            best = v;
          }
        }
        if (best) this.voice = best;
      } catch { /* ignore */ }
    };
    pick();
    try {
      window.speechSynthesis.addEventListener?.('voiceschanged', pick);
    } catch { /* ignore */ }
  }

  /** Warm up speechSynthesis on a user tap so subsequent automatic cues are allowed on mobile. */
  unlock(): void {
    this.ensureInit();
  }

  stop(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
    } catch { /* ignore */ }
  }

  speak(text: string): void {
    if (readMuted()) return;
    const clean = text.trim();
    if (!clean || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    this.ensureInit();
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(clean);
      if (this.voice) {
        u.voice = this.voice;
        u.lang = this.voice.lang;
      } else {
        u.lang = 'en-US';
      }
      u.rate = 0.98;
      u.pitch = 1.0;
      u.volume = 1.0;
      window.speechSynthesis.speak(u);
    } catch { /* ignore */ }
  }
}

export const tts = new TtsSpeaker();

export function useTtsMuted(): [boolean, () => void] {
  const [muted, setMuted] = useState<boolean>(readMuted);

  useEffect(() => {
    const onSync = (e: Event) => {
      const next = (e as CustomEvent<boolean>).detail;
      if (typeof next === 'boolean') setMuted(next);
      else setMuted(readMuted());
    };
    window.addEventListener(MUTE_EVENT, onSync);
    return () => window.removeEventListener(MUTE_EVENT, onSync);
  }, []);

  const toggle = () => {
    const next = !muted;
    setMuted(next);
    writeMuted(next);
    if (next) tts.stop();
    else tts.unlock();
  };

  return [muted, toggle];
}
