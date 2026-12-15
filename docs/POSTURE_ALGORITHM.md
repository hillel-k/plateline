# Rounded-shoulder focus: what the program does and why

Status: a rule set built from the evidence in EVIDENCE.md and PROTOCOLS.md. The trial evidence is mostly low to moderate quality and the exact sets and reps in many trials were not visible to us, so the doses below are our reading, not a proven prescription. Nothing here claims to fix kyphosis.

## What the trials support (summary)
- Back-extensor strengthening is the best-supported single component (mostly older adults). Trials used about 3 sessions a week for 6 to 12 weeks.
- Scapular strengthening (lower and middle trapezius, serratus) combined with chest stretching beat stretching alone in small rounded-shoulder trials.
- Stretching alone, posture reminders, taping and deep-neck-flexor work alone have weak or no support.
- No trial shows that general hypertrophy training or a push/pull ratio fixes posture.

## Rules when "Posture focus" is on
1. Back extension, scapular work, and rotator-cuff external rotation (`cuff`) appear across the week (`count(['scap', 'back_ext', 'cuff']) >= 3`, `count(['back_ext']) >= 2`), keeping `posture >= 10` sets and `pull + posture` between `1.2x` and `2.2x` of pushing volume. Tests: `test/posture.test.ts`.
2. When a gym lacks vertical pulling (e.g., dumbbells + bench only), upper-body sessions substitute an extra horizontal pull so push never overwhelms pull. Both biceps (incline curls prioritized) and triceps (long-length overhead extensions prioritized before push-up variations) remain balanced across upper sessions.
3. Free weights, barbells, and cables rank above resistance bands and bodyweight-only lifts in multi-equipment gyms, preserving mechanical tension and stretched-position hypertrophy.
4. Accessory sets trim from 3 to 2 before dropping core, hip-hinge, or knee-flexion hamstring curls (`hamstring_curl`: *Bourne et al., 2017, PMID: 27660368*; *Maeo et al., 2021, PMID: 33009197*). Full-body posture days rotate hip hinge, glute bridge/thrust, and leg curl across the week.
5. Default 5-minute mobility routine (`buildMobility(5)`) orders all four targets in sequence: pelvic-tilted hip flexor stretch -> thoracic extension over a roll -> doorway chest stretch -> supine/standing chin tucks (*Sheikhhoseini et al., 2018, PMID: 30107937*) -> Wall Angels (*Kofoed & Palmsten, 2024, PMID: 39371191*).
6. Outcome tracking is now the solo phone check described in `docs/POSTURE_REDESIGN.md` (`postureTrend.ts`: pelvis inclinometer, side-photo head and shoulder offsets, personal-noise trend gating). The older wall/floor battery (`postureCheck.ts`) remains as optional manual extras and uses zero-ML wall/floor distance metrics (Tragus-to-Wall natural & tucked `MDC = 2.5 cm`, Occiput-to-Wall `MDC = 2.0 cm`, Supine Acromion-to-Floor `MDC = 1.2 cm`), Wall Angel ordinal scoring (`0–3`), built-in endurance hold timers (Posterior-tilt Plank, Prone Y / Scapular Hold `MDC = 30 s`, Deep Neck Flexor Hold `MDC = 19 s`), and an optional on-device level-locked Visual Mirror photo stored locally in IndexedDB with zero calculated camera degrees.

7. After the slots are filled, a second pass tops up any muscle under its weekly floor (fractional sets; see EVIDENCE.md section 7) by raising a 2-set exercise to 3 or adding one accessory, inside the time cap. With posture on, the posture drills keep the slot dose: the pass never adds, raises, trims or borrows from them, and each posture pattern appears in at most 3 sessions a week (the trial frequency). Tests: `test/generate.test.ts`.

## Known limits
- Dose, order and ratio are tunable defaults tailored for muscle growth alongside thoracic kyphosis, rounded shoulders, upper crossed syndrome, and anterior pelvic tilt.
- Not medical advice. Pain, a rigid curve, or Occiput-to-Wall `>= 6.5 cm` (*Wiyanad et al., 2018, PMID: 30278361*) belongs with a physiotherapist or clinician.

## Anterior pelvic tilt (APT) integration — Europe PMC evidence
- **Overall certainty (GRADE: very low for static standing APT):** A systematic review (*Falk Brekke et al., 2020, EFORT Open Reviews, PMID: 32071772 / PMC7017593*) and subsequent home-exercise feasibility study (*Falk Brekke et al., 2022, PMID: 35777262*) found small, inconsistent changes in resting standing APT angle (typically <2°) from isolated stretching or abdominal work alone.
- **What multimodal & technique trials support (6–8 weeks, ~3×/week):** Combined programs pairing **posterior-pelvic-tilt hip flexor stretching**, **gluteal activation**, and **deep-core stabilization** improved lumbar lordosis angle, gluteus maximus recruitment, and dynamic pelvic control during gait (*Ghaffari et al., 2026, PLOS One, PMID: 41779719 / PMC12959714*; *Shalamzari et al., 2024, PMID: 38654368 / PMC11036689*; *Mendiguchia et al., 2021, PMID: 33172346*).
- **Main-workout & warm-up integration when posture focus is on:**
  1. **Hip-extension slot (`banded_glute_bridge`, `glute_bridge`, `band_hip_thrust`):** Prioritized in `generateProgram` with pelvic-tuck / knee-band cues (*Choi et al., 2015, PMID: 25262160* — banded hip abduction during bridging increased gluteus maximus EMG and reduced APT angle).
  2. **Anti-extension core slot (`dead_bug`, `bird_dog`, `band_pallof_press`):** Prioritized over hip-flexor-heavy crunches and included on `legs` days (*Shalamzari et al., 2024, PMID: 38654368*; *Kim & Shin, 2025, PMID: 41301208 / PMC12650635*).
  3. **Warm-up hip flexor stretch (`hip_flexor`):** Uses an active posterior-pelvic-tilt cue (*González-de-la-Flor et al., 2024, PMID: 39462416 / PMC11515218* — tucking the pelvis under reduced reactive hip-flexor stiffness, `p = 0.003`).
