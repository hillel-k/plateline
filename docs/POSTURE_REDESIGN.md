# Posture check redesign: simple, solo, phone-only

Status: implemented (2026-12-15), all three phases. Engine: `packages/engine/src/postureTrend.ts` (+ tests). Web: `PelvisTiltStep`, `SideBurstStep`, `PostureCheck`, `PosturePage` trend cards, `lib/posturePose.ts`, `lib/postureV3.ts`. Not yet validated on a real phone: the sensor sign convention (positive = more anterior tilt), landmark quality on loose clothing, and the floors. Treat the first weeks as calibration. Evidence was read at abstract level on Europe PMC; IDs below are PMIDs. "Not validated" means no study we found checks the exact self-measured version.

## 1. What the current check does (as of a953204)

`PostureCheck.tsx` (835 lines) has **4 steps and up to 9 numeric inputs + 1 photo**:

| Step | Inputs | Engine (`postureCheck.ts`) |
|---|---|---|
| 1 Wall & floor | tragus-to-wall relaxed + tucked, occiput-to-wall, L/R supine acromion-to-floor (cm or cards), Wall Angel 0-3 | `measurePostureBattery`, `postureFindings` |
| 2 Holds | posterior-tilt plank, prone Y hold, chin-tuck hold (s) | MDC gates in `POSTURE_THRESHOLDS` |
| 3 Mirror | optional level-locked side photo + ghost overlay (`postureMirror.ts`, IndexedDB) | none, no numbers |
| 4 Review | deltas vs first battery via `comparePostureAssessments` | |

The MediaPipe pipeline (`lib/posturePose.ts`, `public/mediapipe/*`, ~35 MB) and the side-photo geometry (`measurePosture`, CVA, gravity frame from phone roll/pitch) were **deleted in a953204** and can be restored from `a953204^`.

### Where complexity and error come from
- **Solo is not practical for most items.** Holding a book at the tragus and measuring to the wall, or sliding a ruler under your own shoulder while lying flat, needs a second person or contortions. Self-reading a tape adds parallax and rounding error.
- **APT is not measured at all.** The only "pelvis" item is a plank hold, which is endurance, not alignment.
- **Holds measure capacity, not posture.** They depend on motivation and fatigue, with large MDCs (30 s scapular, 19 s DNF). They can improve while posture stays the same.
- **Constrained stance.** The tragus-to-wall instructions put heels, glutes and shoulder blades on the wall, so they measure what you can do in a forced position, not your habitual posture.
- **Code issues.** `cardsToCm` uses 0.32 mm per card, so 16 cards = 0.5 cm, but the UI placeholders suggest "16 cards" ≈ "5.0 cm" (5 cm would be about 156 cards). The acromion MDC (1.2 cm) is cited from a pec-minor-length study, not from acromion-to-floor.
- **No repeat or aggregation.** Each item is entered once and compared with the first check. There is no within-session repeat, no median, and no trend across checks, so one bad day can look like "real change".
- **Photo has no number.** The mirror photo helps reproducibility (ghost overlay, level gate) but gives no trend.

## 2. What the evidence says a phone can and cannot do

| Method | Captures | Reliability found | Solo effort | Verdict |
|---|---|---|---|---|
| Side photo, CVA (tragus-C7 vs horizontal), rater-marked | Forward head | Pooled test-retest ICC 0.904 for CVA in smartphone apps (SR of 29 studies, PMID 41398198). Surgimap app ICC 0.97-0.99, MDC 1.3-1.7° (PMID 37810069). Both used examiner-placed landmarks and camera. | Medium (C7 hard to self-mark) | Best evidence for neck. Use as a **trend** only; absolute CVA from auto landmarks is not validated. |
| Side photo, auto pose landmarks (ear, shoulder, hip) | Head and shoulder offset proxies | We found no validation of MediaPipe or BlazePose for static sagittal posture. The PostureScreen app was biased against VICON for shoulder and hip shift, and only head shift agreed (PMID 31000345). | Low (auto) | Trend only, same setup, with gates. Not an absolute "CVA". |
| Smartphone inclinometer on sacrum, standing | **Pelvic tilt (sacral slope)** and lumbar curve | iHandy app, examiner-placed: sacral slope ICC 0.97, SEM 1.6°, MDC95 4.5°; lumbar curve MDC95 5.9° (PMID 27843650). PALM caliper pelvic tilt, between-day SDC around 1.5-4° (PMID 24725788). | Low (phone held to the sacrum by your own hand) | **Best available for APT.** Self-placement is not validated, so measure your own repeatability. |
| Photo or video of ASIS/PSIS, pose hip landmark | APT | Pose models output a hip joint centre, not ASIS or PSIS, so they cannot give pelvic tilt. Kinovea needs markers (PMID 39797041). | n/a | Do not use for APT. |
| Tragus-to-wall (tape) | Forward head plus thoracic | Test-retest ICC 0.85-0.86, LoA about ±2.5 cm (PMID 32466740). SR in PMID 30248033. | High solo | Keep as an optional manual item only. |
| Acromion-to-wall / acromion-to-table index | Rounded shoulders | Intra-rater ICC 0.77-0.94, inter-rater 0.82-0.85, and AWI is redundant with ATI (r 0.80) (PMID 31000344). Older techniques had ICC 0.89-0.91 but validity against X-ray was not established (PMID 8979174). | High solo (needs a ruler at the shoulder) | Reliable with an examiner, awkward alone. |
| Self-selected foot position | Confounder | Foot placement is not reproducible between days (CV 15%). Trace your feet (PMID 38101271). | Low | **Standardise the feet with floor tape.** |
| Endurance holds | Capacity | Large MDCs (already in code) | Medium | Not a posture outcome. Move them out of the posture trend. |

What a phone **cannot** validly give here:
- an absolute APT angle comparable to X-ray
- an absolute "rounded shoulder" value
- a CVA value comparable to clinic norms from auto landmarks

What it **can** give, with one fixed setup, the same person and the same time of day: **within-person trends** whose noise you measure and then gate.

## 3. Proposed protocol: "Pelvis, then photo" (about 3 min, 2 steps + optional)

### One-time setup (reused every check)
- A **floor tape outline of your feet** about 1.5 m from a plain wall, side-on to the phone. One-time tracing of your natural stance, per PMID 38101271.
- A **phone spot**: same shelf or chair plus books (or a cheap tripod), at about chest height, 2.0-2.5 m away, marked with tape. Rear camera if propped (better lens), front camera if you want to watch the guide.
- An eye-level dot on the wall in front of you, to fix gaze.
- Same conditions every time: weekly, the same time of day (morning, before training), tight top or shirtless, shorts, barefoot.

### Step 1: Pelvis (phone in hand, about 45 s) → **APT number**
1. Stand on the foot tracing. March 3 steps on the spot, then stand relaxed and look at the dot.
2. Hold the phone's long edge vertical, screen out, flat on the **sacrum** (the flat bone just above the buttock crease). The app beeps when it is still: pitch varies less than 0.5° over 1.5 s.
3. It records the median `beta` (DeviceOrientation pitch) over 2 s and gives a double beep.
4. Step off, re-stand, and repeat **3×**. Session value = median of 3; spread = max − min.

Metric: `sacralDeg` = angle of the phone's long axis from vertical, which is the sacral slope proxy used in PMID 27843650. Higher means more anterior tilt. No ML is used.

Optional (later): also record full anterior and posterior tilt to get **position within range** = (habitual − posterior) / (anterior − posterior). This cancels soft tissue and placement offsets. It is not validated, so treat it as a trend only.

### Step 2: Side photo burst (hands free, about 60 s) → **Neck + Shoulder numbers**
1. Prop the phone on its mark. The **level gate** reuses `VisualMirrorCamera`, but tighter: roll ≤ 2° and pitch ≤ 5°. The ghost of the last check is shown.
2. A 5 s voice countdown. You stand on the tracing (march 3 steps, look at the dot, arms hang relaxed).
3. **Auto-capture**: once landmarks are stable for 1 s, take about 15 frames over 1.5 s. Repeat **3×**, stepping out and back each time (voice prompts).
4. Gates (reject with a spoken hint):
   - Near-side ear, shoulder, hip and ankle visibility ≥ 0.6.
   - **Body height** (ear to ankle) within ±5% of the baseline check. This catches a wrong distance.
   - **True side view**: horizontal L/R shoulder separation < 15% of torso length. This catches a rotated body.

Metrics (gravity frame from phone roll, reusing the old `measurePosture` u/r projection; both are scale-free, so the distance to the phone does not matter):
- `headFwdDeg` = atan2(forward(ear − shoulder), up(ear − shoulder)) in degrees. This is ear-over-shoulder forward lean, a CVA-like proxy (roughly 90° − CVA, but measured to the shoulder landmark, not C7). Lower is better.
- `shoulderFwd` = forward(shoulder − hip) / |shoulder − hip|. This is the shoulder ahead of the hip, as a fraction of torso length. Lower is better. It is confounded by trunk sway, so it is the weakest of the three numbers and should be labelled "experimental".
- Per capture: median of the frames. Per session: median of 3 captures, plus spread.
- **Privacy decision (implemented): no photo or video is ever saved.** Frames are read in memory to find landmarks and discarded; only the numbers are stored. Old mirror photos can be deleted from the Posture page.

### Optional Step 3 (manual extras, collapsed by default)
Tragus-to-wall, supine acromion, and the holds, kept for anyone who wants them. None of them feed the main trend.

### Noise, progress and aggregation
- **Personal noise**: after 3 checks on different days, SEM ≈ SD of those 3 session values (assumes no real change in about 2 weeks). Noise = max(literature floor, 1.96·√2·SEM).
- **Floors** (MDC95 used before personal data exists):

  | Number | Floor | Basis |
  |---|---|---|
  | `sacralDeg` | 5° | 4.5° with an examiner (PMID 27843650), rounded up for self-placement |
  | `headFwdDeg` | 4° | Larger than the image-rating MDC of 1.3-1.7° (PMID 37810069), because between-day habitual posture varies. Matches the ±4-5° retake noise noted in the old code comment. |
  | `shoulderFwd` | 0.05 | No literature. Set it from your own data. |

- **Trend**:
  - baseline = median of the first 3 checks
  - current = median of the last 3 checks
  - slope = Theil-Sen over all checks, which is robust to one bad day
- A **"real change"** needs |current − baseline| ≥ noise **and** a slope with the same sign. Otherwise it says "no clear change yet".
- **Session quality**: if spread > noise/2, ask for one more capture. If it is still high, save the session flagged and leave it out of the trend.

### What the user sees
Three cards (**Pelvis, Neck, Shoulders**), each with:
- a sparkline of session medians, with a grey band = ±noise around the baseline
- one plain sentence, for example:
  - "Pelvis: about 6° less forward tilt than your October baseline. Bigger than the measurement noise (±5°), so this looks real."
  - "Neck: no clear change yet (+1°, noise ±4°)."
- the status words **Improving / No clear change / Worse**

No clinical norms or "good" or "bad" thresholds should be shown, because absolute values are not valid. Add a short note: "This compares you with yourself under the same setup. It is not a diagnosis."

## 4. Implementation plan (smallest useful version first)

### Phase 1: APT inclinometer and trend engine (small, low risk, no ML)
- **Add `packages/engine/src/postureTrend.ts`** (pure functions, about 150 lines):
  - `median`, `sessionValue(samples) → {value, spread}`
  - `personalNoise(sessions, floor)`
  - `theilSen(points)`
  - `trendStatus(series, floor, lowerIsBetter) → {baseline, current, delta, noise, status}`
  - `POSTURE_V3_FLOORS`
- Export it from `src/index.ts`.
- **Add `packages/web/src/components/PelvisTiltStep.tsx`**:
  - DeviceOrientation `beta` with stillness detection
  - beeps via the existing `soundCues` and `haptic`
  - 3 reps, median
- **`profile.ts`**: extend `PostureRecord` with `kind: 'v3'`, `sacralDeg?`, `sacralSpread?`. Keep the old fields so existing history still displays.
- **`PostureCheck.tsx`**: the new default flow is Pelvis → (photo, Phase 2) → Save. Move the battery to a collapsed "Manual extras" section.
- **Fix now** (even if nothing else ships): the `cardsToCm` placeholders, and the misattributed acromion MDC comment.
- Size: about 300 lines. Risk: low. The only open question is self-placement repeatability, and the personal-noise logic handles it.

### Phase 2: side photo burst with landmarks (medium, moderate risk)
- **Restore from `a953204^`**:
  - `lib/posturePose.ts` (landmarker loader, `pickNearSide`, `OneEuro2D`, median of frames, `evaluateFraming`)
  - `public/mediapipe/*`, plus the `@mediapipe/tasks-vision` dependency
  - The heavy model load is already lazy. Keep the CSP so it stays on-device.
- **Engine**: add `sideMetrics({ear, shoulder, hip, ankle}, rollDeg, pitchDeg, facing) → {headFwdDeg, shoulderFwd, warnings}` in `postureTrend.ts`. Reuse the gravity-frame projection from the old `measurePosture`.
- **Web**: extend `VisualMirrorCamera` with:
  - auto-capture
  - the gates: body-height ±5%, side-view check, tighter level
  - spoken prompts (reuse `lib/tts.ts`)
  - 3 captures, then save the median metrics plus one mirror frame
- Size: about 400 lines plus the assets. Risk: medium. On-device speed on older Android, and landmark jitter on loose clothing, are handled by the gates and the median.

### Phase 3: PosturePage trends and cleanup (small to medium)
- **`PosturePage.tsx`**: replace the per-metric battery rows with three trend cards, using `trendStatus` and a noise band. Keep `MirrorCompare`.
- Remove the posture findings for holds and Wall Angel from the main view. Keep the battery history readable under "Older checks".
- **Docs**: update `POSTURE_ALGORITHM.md` rule 6 to point here.
- Once v3 has several weeks of data, consider deleting `comparePostureAssessments` and `postureFindings`.

### Tests (vitest, `packages/engine/test/postureTrend.test.ts`)
- `median` and `sessionValue`: odd and even counts, outlier robustness.
- `theilSen`: exact on a linear series; one outlier does not flip the sign.
- `trendStatus`:
  - change < noise → "no clear change"
  - large change in the right direction → "improving"
  - right delta but opposite slope → "no clear change"
  - `lowerIsBetter` respected
  - personal noise never goes below the floor
- `sideMetrics` (synthetic points):
  - ear directly above shoulder → 0°
  - known 3-4-5 offsets → atan values
  - roll compensation: rotating all points by θ with rollDeg = θ gives the same output
  - `facing` = −1 mirrors correctly
  - scale invariance: multiplying all points by k gives the same output
- Property test with the existing `fast-check` dependency: metrics are invariant to translation and scale.
- Keep `postureCheck.test.ts` passing until the battery is removed.

## 5. Honest limits
- Every number is a **within-person trend under a fixed setup**, not a clinical angle.
- Self-placed sacral inclinometry, and landmark-based head and shoulder offsets, have **no direct validation**. The design measures its own noise and only reports change beyond it.
- Expected real changes are small. Trials report about 3-4° in CVA (see `PROTOCOLS.md`) and under 2° in standing APT (see `POSTURE_ALGORITHM.md`). Many users will honestly see "no clear change" for weeks, and the UI should say that plainly rather than invent progress.
