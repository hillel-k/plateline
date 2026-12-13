import { FilesetResolver, PoseLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import type { Pt } from '@plateline/engine';

export type LandmarkKey = 'elbow' | 'wrist' | 'tragus' | 'c7' | 'acromion' | 'hip';

export interface PoseGuess {
  pts: Record<LandmarkKey, Pt>;
  facing: 1 | -1;
  autoSeededC7: true;
}

export interface FramingStatus {
  ok: boolean;
  still: boolean;
  facing: 1 | -1 | null;
  hint: string;
  /** normalized (0..1) mirrored points for live overlay feedback */
  preview?: { ear: Pt; shoulder: Pt; elbow: Pt; wrist: Pt; hip: Pt };
}

// MediaPipe BlazePose 33-landmark indices
const IDX = {
  nose: 0,
  leftEar: 7,
  rightEar: 8,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftHip: 23,
  rightHip: 24,
} as const;

let landmarkerPromise: Promise<PoseLandmarker> | null = null;
let currentMode: 'VIDEO' | 'IMAGE' = 'VIDEO';

export async function getPoseLandmarker(mode: 'VIDEO' | 'IMAGE'): Promise<PoseLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks('./mediapipe/wasm');
      try {
        return await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: './mediapipe/pose_landmarker_lite.task',
            delegate: 'GPU',
          },
          runningMode: mode,
          numPoses: 1,
          minPoseDetectionConfidence: 0.5,
          minPosePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      } catch {
        // Fallback to CPU WASM if WebGL delegate fails on a device
        return await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: './mediapipe/pose_landmarker_lite.task',
            delegate: 'CPU',
          },
          runningMode: mode,
          numPoses: 1,
          minPoseDetectionConfidence: 0.5,
          minPosePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      }
    })();
    currentMode = mode;
  }
  const lm = await landmarkerPromise;
  if (currentMode !== mode) {
    await lm.setOptions({ runningMode: mode });
    currentMode = mode;
  }
  return lm;
}

export function warmupPoseLandmarker(): void {
  getPoseLandmarker('VIDEO').catch(() => {
    landmarkerPromise = null;
  });
}

/** Lightweight One Euro Filter for smoothing live 2D landmarks without lag. */
export class OneEuro2D {
  private prevX: number | null = null;
  private prevY: number | null = null;
  private dx = 0;
  private dy = 0;
  private prevT: number | null = null;

  constructor(private minCutoff = 1.2, private beta = 0.04, private dCutoff = 1.0) {}

  reset(): void {
    this.prevX = null;
    this.prevY = null;
    this.dx = 0;
    this.dy = 0;
    this.prevT = null;
  }

  filter(x: number, y: number, tMs: number): Pt {
    if (this.prevX === null || this.prevY === null || this.prevT === null) {
      this.prevX = x;
      this.prevY = y;
      this.prevT = tMs;
      return { x, y };
    }
    const dt = Math.max(1 / 120, (tMs - this.prevT) / 1000);
    this.prevT = tMs;
    const alphaD = this.alpha(dt, this.dCutoff);
    const rawDx = (x - this.prevX) / dt;
    const rawDy = (y - this.prevY) / dt;
    this.dx = alphaD * rawDx + (1 - alphaD) * this.dx;
    this.dy = alphaD * rawDy + (1 - alphaD) * this.dy;
    const speed = Math.hypot(this.dx, this.dy);
    const cutoff = this.minCutoff + this.beta * speed;
    const a = this.alpha(dt, cutoff);
    this.prevX = a * x + (1 - a) * this.prevX;
    this.prevY = a * y + (1 - a) * this.prevY;
    return { x: this.prevX, y: this.prevY };
  }

  private alpha(dt: number, cutoff: number): number {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }
}

function vis(l: NormalizedLandmark | undefined): number {
  return l?.visibility ?? 1;
}

function pickNearSide(lms: NormalizedLandmark[]) {
  const leftScore =
    vis(lms[IDX.leftEar]) +
    vis(lms[IDX.leftShoulder]) +
    vis(lms[IDX.leftElbow]) +
    vis(lms[IDX.leftWrist]) +
    vis(lms[IDX.leftHip]);
  const rightScore =
    vis(lms[IDX.rightEar]) +
    vis(lms[IDX.rightShoulder]) +
    vis(lms[IDX.rightElbow]) +
    vis(lms[IDX.rightWrist]) +
    vis(lms[IDX.rightHip]);

  // If visibility is tied, use z (more negative = closer to camera)
  const leftZ = (lms[IDX.leftShoulder]?.z ?? 0) + (lms[IDX.leftHip]?.z ?? 0);
  const rightZ = (lms[IDX.rightShoulder]?.z ?? 0) + (lms[IDX.rightHip]?.z ?? 0);
  const useLeft = Math.abs(leftScore - rightScore) > 0.25 ? leftScore > rightScore : leftZ < rightZ;

  return useLeft
    ? {
        ear: lms[IDX.leftEar]!,
        shoulder: lms[IDX.leftShoulder]!,
        elbow: lms[IDX.leftElbow]!,
        wrist: lms[IDX.leftWrist]!,
        hip: lms[IDX.leftHip]!,
      }
    : {
        ear: lms[IDX.rightEar]!,
        shoulder: lms[IDX.rightShoulder]!,
        elbow: lms[IDX.rightElbow]!,
        wrist: lms[IDX.rightWrist]!,
        hip: lms[IDX.rightHip]!,
      };
}

function mirrorPt(l: NormalizedLandmark, mirrorX: boolean): Pt {
  return { x: mirrorX ? 1 - l.x : l.x, y: l.y };
}

/**
 * Evaluates whether the user is properly framed in a side profile and holding still.
 * `mirrorX` should be true when reading raw front-camera video (whose canvas output is mirrored).
 */
export function evaluateFraming(
  lms: NormalizedLandmark[] | undefined,
  mirrorX: boolean,
  tilt: { pitch: number; roll: number } | null,
  prevAnchor: Pt | null,
): FramingStatus {
  if (tilt && (Math.abs(tilt.pitch) > 5 || Math.abs(tilt.roll) > 5)) {
    const dir =
      Math.abs(tilt.pitch) > 5
        ? `Tilt phone ${tilt.pitch > 0 ? 'forward' : 'back'} (${Math.abs(tilt.pitch)}°)`
        : `Level phone sideways (${Math.abs(tilt.roll)}°)`;
    return { ok: false, still: false, facing: null, hint: dir };
  }

  if (!lms || lms.length < 25) {
    return { ok: false, still: false, facing: null, hint: 'Step back so your head to hips are visible.' };
  }

  const side = pickNearSide(lms);
  const minVis = Math.min(vis(side.ear), vis(side.shoulder), vis(side.elbow), vis(side.wrist), vis(side.hip));
  if (minVis < 0.5) {
    return { ok: false, still: false, facing: null, hint: 'Make sure your head, arm, and hip are clearly visible.' };
  }

  const ear = mirrorPt(side.ear, mirrorX);
  const shoulder = mirrorPt(side.shoulder, mirrorX);
  const elbow = mirrorPt(side.elbow, mirrorX);
  const wrist = mirrorPt(side.wrist, mirrorX);
  const hip = mirrorPt(side.hip, mirrorX);
  const nose = mirrorPt(lms[IDX.nose]!, mirrorX);

  const pts = [ear, shoulder, elbow, wrist, hip];
  const outOfBounds = pts.some((p) => p.x < 0.05 || p.x > 0.95 || p.y < 0.05 || p.y > 0.95);
  if (outOfBounds) {
    return { ok: false, still: false, facing: null, hint: 'Center yourself inside the outline.', preview: { ear, shoulder, elbow, wrist, hip } };
  }

  const torsoH = Math.hypot(hip.x - shoulder.x, hip.y - shoulder.y);
  if (torsoH < 0.18) {
    return { ok: false, still: false, facing: null, hint: 'Step a little closer to the camera.', preview: { ear, shoulder, elbow, wrist, hip } };
  }
  if (torsoH > 0.62) {
    return { ok: false, still: false, facing: null, hint: 'Step back a little (about 1.5 m away).', preview: { ear, shoulder, elbow, wrist, hip } };
  }

  // Side-profile check: nose should be clearly left or right of the ear
  const noseDx = nose.x - ear.x;
  if (Math.abs(noseDx) < 0.025) {
    return { ok: false, still: false, facing: null, hint: 'Turn sideways so your side profile faces the camera.', preview: { ear, shoulder, elbow, wrist, hip } };
  }
  const facing: 1 | -1 = noseDx > 0 ? 1 : -1;

  // Forearm hanging roughly down
  const faLen = Math.hypot(wrist.x - elbow.x, wrist.y - elbow.y);
  const armCos = faLen > 0.02 ? (wrist.y - elbow.y) / faLen : 0;
  const armDeg = (Math.acos(Math.max(-1, Math.min(1, armCos))) * 180) / Math.PI;
  if (armDeg > 28) {
    return { ok: false, still: false, facing, hint: 'Let your near arm hang straight down at your side.', preview: { ear, shoulder, elbow, wrist, hip } };
  }

  const anchor = { x: (ear.x + shoulder.x) / 2, y: (ear.y + shoulder.y) / 2 };
  const motion = prevAnchor ? Math.hypot(anchor.x - prevAnchor.x, anchor.y - prevAnchor.y) : 1;
  const still = motion < 0.012;

  return {
    ok: true,
    still,
    facing,
    hint: still ? 'Hold still…' : 'Framed! Hold still for capture…',
    preview: { ear, shoulder, elbow, wrist, hip },
  };
}

function median(nums: number[]): number {
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/**
 * Converts one or more normalized landmark frames into pixel coordinates for Plateline's 6 landmarks.
 * Uses median across frames when a burst is provided to reduce single-frame jitter.
 */
export function landmarksToPostureGuess(
  frames: NormalizedLandmark[][],
  width: number,
  height: number,
  mirrorX: boolean,
): PoseGuess | null {
  const valid = frames.filter((f) => f.length >= 25);
  if (valid.length === 0) return null;

  const ears: Pt[] = [];
  const shoulders: Pt[] = [];
  const elbows: Pt[] = [];
  const wrists: Pt[] = [];
  const hips: Pt[] = [];
  const noses: Pt[] = [];

  for (const lms of valid) {
    const side = pickNearSide(lms);
    ears.push(mirrorPt(side.ear, mirrorX));
    shoulders.push(mirrorPt(side.shoulder, mirrorX));
    elbows.push(mirrorPt(side.elbow, mirrorX));
    wrists.push(mirrorPt(side.wrist, mirrorX));
    hips.push(mirrorPt(side.hip, mirrorX));
    noses.push(mirrorPt(lms[IDX.nose]!, mirrorX));
  }

  const med = (arr: Pt[]): Pt => ({
    x: median(arr.map((p) => p.x)) * width,
    y: median(arr.map((p) => p.y)) * height,
  });

  const tragus = med(ears);
  const acromion = med(shoulders);
  const elbow = med(elbows);
  const wrist = med(wrists);
  const hip = med(hips);
  const nose = med(noses);

  const facing: 1 | -1 = nose.x >= tragus.x ? 1 : -1;

  // Heuristic C7 seed: posterior (opposite facing) and slightly superior to acromion
  const torsoPx = Math.hypot(hip.x - acromion.x, hip.y - acromion.y);
  const neckRise = Math.max(12, (acromion.y - tragus.y) * 0.28);
  const backShift = Math.max(8, torsoPx * 0.085);
  const c7: Pt = {
    x: Math.max(0, Math.min(width, acromion.x - facing * backShift)),
    y: Math.max(0, Math.min(height, acromion.y - neckRise)),
  };

  return {
    pts: { tragus, c7, acromion, elbow, wrist, hip },
    facing,
    autoSeededC7: true,
  };
}

/** Tiny zero-dependency Web Audio cues so the user doesn't need to look at the screen while sideways. */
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

  tick(): void { this.tone(520, 70, 0.08); }
  locked(): void { this.tone(660, 80, 0.06); }
  shutter(): void {
    this.tone(880, 75, 0.1, 0);
    this.tone(1175, 110, 0.1, 80);
  }
}

export const soundCues = new SoundCues();
