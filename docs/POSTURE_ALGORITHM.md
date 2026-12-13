# Rounded-shoulder focus: what the program does and why

Status: a rule set built from the evidence in EVIDENCE.md and PROTOCOLS.md. The trial evidence is mostly low to moderate quality and the exact sets and reps in many trials were not visible to us, so the doses below are our reading, not a proven prescription. Nothing here claims to fix kyphosis.

## What the trials support (summary)
- Back-extensor strengthening is the best-supported single component (mostly older adults). Trials used about 3 sessions a week for 6 to 12 weeks.
- Scapular strengthening (lower and middle trapezius, serratus) combined with chest stretching beat stretching alone in small rounded-shoulder trials.
- Stretching alone, posture reminders, taping and deep-neck-flexor work alone have weak or no support.
- No trial shows that general hypertrophy training or a push/pull ratio fixes posture.

## Rules when "Rounded shoulders focus" is on
1. Back extension and shoulder-blade work appear in at least 3 sessions a week (tested for 3 to 6 workouts per week). Tests: `test/posture.test.ts`.
2. Back extension is 3 sets and shoulder-blade and rear-delt work is 2 sets (trials: about 3 x 8 and 2 to 3 x 8-10), in each exercise's rep range, at the same effort rule as everything else. Frequency of 3 sessions a week matches the large trial; the set counts are indirect, see PROTOCOLS.md.
3. Rear-delt work replaces side-delt work on upper days. Triceps replaces biceps on upper days.
4. Weekly sets are reported as pushing, pulling, and shoulder-blade and back work, and pulling plus shoulder-blade work is kept at 1.2 to 1.8 times pushing. The ratio is our design choice, not an evidence-based number.
5. Optional mobility routine (about 5 minutes), ordered by support: upper-back extension over a roll, doorway chest stretch (2 rounds of 20 s per side; trials used 10 to 30 s), open book, neck side stretch, chin tuck (about 10 holds of 5 s), cat-camel, wall slide. Evidence labels are shown in the app.
6. One-line form cues. Cues were audited for anatomical accuracy by a second review pass (EXERCISE_REVIEW.md).

## Known limits
- Dose, order and ratio are tunable defaults.
- No outcome tracking yet (no posture photo or angle measurement), so the app cannot show whether it works for you.
- Not medical advice. Pain, a rigid curve or fast change belongs with a clinician.

## Anterior pelvic tilt (APT) integration — Europe PMC evidence
- **Overall certainty (GRADE: very low for static standing APT):** A systematic review (*Falk Brekke et al., 2020, EFORT Open Reviews, PMID: 32071772 / PMC7017593*) and subsequent home-exercise feasibility study (*Falk Brekke et al., 2022, PMID: 35777262*) found small, inconsistent changes in resting standing APT angle (typically <2°) from isolated stretching or abdominal work alone.
- **What multimodal & technique trials support (6–8 weeks, ~3×/week):** Combined programs pairing **posterior-pelvic-tilt hip flexor stretching**, **gluteal activation**, and **deep-core stabilization** improved lumbar lordosis angle, gluteus maximus recruitment, and dynamic pelvic control during gait (*Ghaffari et al., 2026, PLOS One, PMID: 41779719 / PMC12959714*; *Shalamzari et al., 2024, PMID: 38654368 / PMC11036689*; *Mendiguchia et al., 2021, PMID: 33172346*).
- **Main-workout & warm-up integration when posture focus is on:**
  1. **Hip-extension slot (`banded_glute_bridge`, `glute_bridge`, `band_hip_thrust`):** Prioritized in `generateProgram` with pelvic-tuck / knee-band cues (*Choi et al., 2015, PMID: 25262160* — banded hip abduction during bridging increased gluteus maximus EMG and reduced APT angle).
  2. **Anti-extension core slot (`dead_bug`, `bird_dog`, `band_pallof_press`):** Prioritized over hip-flexor-heavy crunches and included on `legs` days (*Shalamzari et al., 2024, PMID: 38654368*; *Kim & Shin, 2025, PMID: 41301208 / PMC12650635*).
  3. **Warm-up hip flexor stretch (`hip_flexor`):** Uses an active posterior-pelvic-tilt cue (*González-de-la-Flor et al., 2024, PMID: 39462416 / PMC11515218* — tucking the pelvis under reduced reactive hip-flexor stiffness, `p = 0.003`).
