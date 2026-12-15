import { FilesetResolver, PoseLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import { bodyHeightOk, sideViewRatio, type Pt } from '@plateline/engine';

// MediaPipe BlazePose 33-landmark indices
const IDX = {
  nose: 0, leftEar: 7, rightEar: 8, leftShoulder: 11, rightShoulder: 12,
  leftHip: 23, rightHip: 24, leftAnkle: 27, rightAnkle: 28,
} as const;

let landmarkerPromise: Promise<PoseLandmarker> | null = null;

/** Loads the on-device model (served from this app, never from a third party). GPU first, CPU if the device refuses. */
export function getPoseLandmarker(): Promise<PoseLandmarker> {
  if (!landmarkerPromise) {
    const make = async (delegate: 'GPU' | 'CPU') => {
      const vision = await FilesetResolver.forVisionTasks('./mediapipe/wasm');
      return PoseLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: './mediapipe/pose_landmarker_lite.task', delegate },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    };
    landmarkerPromise = make('GPU').catch(() => make('CPU'));
    landmarkerPromise.catch(() => { landmarkerPromise = null; });
  }
  return landmarkerPromise;
}

export interface SideFrame {
  ear: Pt; shoulder: Pt; hip: Pt; ankle: Pt;
  facing: 1 | -1;
  /** 0..1, the weakest of the four landmarks */
  minVisibility: number;
  /** left/right shoulder separation as a fraction of torso length: small = true side view */
  sideRatio: number;
}

const vis = (l: NormalizedLandmark | undefined) => l?.visibility ?? 1;

/**
 * Reads the near side (the side with the more visible landmarks) in PIXEL units, no mirroring.
 * Direction comes from nose vs ear in the same coordinates, so front and rear cameras both work.
 */
export function readSideFrame(lms: NormalizedLandmark[] | undefined, w: number, h: number): SideFrame | null {
  if (!lms || lms.length < 29) return null;
  const score = (ids: number[]) => ids.reduce((s, i) => s + vis(lms[i]), 0);
  const left = score([IDX.leftEar, IDX.leftShoulder, IDX.leftHip, IDX.leftAnkle]);
  const right = score([IDX.rightEar, IDX.rightShoulder, IDX.rightHip, IDX.rightAnkle]);
  const useLeft = left >= right;
  const ids = useLeft ? [IDX.leftEar, IDX.leftShoulder, IDX.leftHip, IDX.leftAnkle] : [IDX.rightEar, IDX.rightShoulder, IDX.rightHip, IDX.rightAnkle];
  const px = (i: number): Pt => ({ x: lms[i]!.x * w, y: lms[i]!.y * h });
  const [ear, shoulder, hip, ankle] = ids.map(px) as [Pt, Pt, Pt, Pt];
  const nose = px(IDX.nose);
  return {
    ear, shoulder, hip, ankle,
    facing: nose.x >= ear.x ? 1 : -1,
    minVisibility: Math.min(...ids.map((i) => vis(lms[i]))),
    sideRatio: sideViewRatio(px(IDX.leftShoulder), px(IDX.rightShoulder), shoulder, hip),
  };
}

export interface FrameCheck {
  ok: boolean;
  /** one short sentence, spoken and shown */
  hint: string;
}

/** Gates from docs/POSTURE_REDESIGN.md: visibility, true side view, same distance as the baseline, level phone. */
export function checkSideFrame(
  f: SideFrame | null,
  w: number,
  h: number,
  tilt: { rollDeg: number; pitchDeg: number } | null,
  baselineBodyHeight: number | undefined,
  bodyHeight: number | undefined,
): FrameCheck {
  if (tilt && Math.abs(tilt.rollDeg) > 2) return { ok: false, hint: 'Level the phone sideways.' };
  if (tilt && Math.abs(tilt.pitchDeg) > 5) return { ok: false, hint: 'Stand the phone more upright.' };
  if (!f) return { ok: false, hint: 'I cannot see you. Step into the frame, head to feet.' };
  if (f.minVisibility < 0.6) return { ok: false, hint: 'Show your ear, shoulder, hip and ankle on one side.' };
  const pts = [f.ear, f.shoulder, f.hip, f.ankle];
  if (pts.some((p) => p.x < 0.04 * w || p.x > 0.96 * w || p.y < 0.03 * h || p.y > 0.98 * h)) return { ok: false, hint: 'Move so your whole body fits in the frame.' };
  if (f.sideRatio > 0.15) return { ok: false, hint: 'Turn fully side-on to the phone.' };
  if (bodyHeight !== undefined && !bodyHeightOk(bodyHeight / h, baselineBodyHeight, 0.05)) {
    return { ok: false, hint: bodyHeight / h > (baselineBodyHeight ?? 0) ? 'Move the phone a little further away.' : 'Move the phone a little closer.' };
  }
  return { ok: true, hint: 'Good. Stay relaxed.' };
}
