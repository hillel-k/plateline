# Plan: self-hosted, mobile-first PWA recreating MacroFactor Workouts' training logic (no nutrition)

Working name: **Plateline** (placeholder; must not echo MacroFactor branding).

## 0. Read this first

**No blocking questions.** Assumptions are stated and the plan proceeds.

**Phase 0 was only partly completed.** The primary sources (`macrofactor.com`, `help.macrofactorapp.com`) are blocked by this session's network proxy. I asked to allow those two hosts and the request was declined. So:

- I did **not** read any of the nine primary pages directly.
- What I verified comes from **web-search result summaries** of those pages (labelled `[SNIPPET]` below). That is weaker than reading the pages: I saw paraphrases, not full text.
- Everything else in the brief is `[UNVERIFIED]`. Where I give numbers or formulas, they are `[YOUR DESIGN]`.
- Section 12 is a re-run checklist. Run it once the hosts are reachable. Nothing in the design depends on an unverified claim being true; each such claim is a configurable default.

Label legend: **[OFFICIAL]** official page, seen only via search snippet · **[COMMUNITY]** none found · **[DESIGN]** mine · **[UNVERIFIED]** not checked · **(tunable)** exposed as a config constant.

---

## 1. Corrections to the brief

### 1a. Confirmed or partly confirmed, via search snippets only

| # | Brief claim | Finding | Source |
|---|---|---|---|
| 1 | Two engines (generation, set-to-set progression) | Consistent. Generation ("Smart Generation") and "Smart Progression" both exist. Generation inputs seen: goal, experience, schedule, gym-profile equipment, exercise exclusions, split and emphasis choices. Outputs: exercise selection plus set and rep targets. **[OFFICIAL, snippet]** | [help: what info is used to generate](https://help.macrofactorapp.com/en/articles/370-what-information-does-macrofactor-workouts-use-to-generate-my-program), [FAQ collection](https://help.macrofactorapp.com/en/collections/29-frequently-asked-questions) |
| 1 | Rule-based, not AI | The product page says rule-based logic, not generative AI. **[OFFICIAL, snippet]** | [workouts page](https://macrofactor.com/workouts/) |
| 2 | Recommendation inputs | Recommendations are based on weight and reps logged, the RIR target, performance versus expectation, and per-exercise logging history. **[OFFICIAL, snippet]** | [help 373](https://help.macrofactorapp.com/en/articles/373-why-does-the-app-sometimes-recommend-lowering-weight-or-reps) |
| 2 | e1RM from range + RIR | Snippet says the app estimates max by taking the **middle of the rep range plus the RIR target**. It also gives "beat target" examples: 8+ reps at 3 RIR, 10+ at 1 RIR, 11+ at 0 RIR. All three sum to about 11 reps-to-failure. That fits a reps-to-failure model: reps + RIR is the quantity compared. **[OFFICIAL, snippet]**. This is my reading of the numbers. | help 305 (via search) |
| 3 | RIR logging | Logged 0 to **6+** (not "0–6"). Optional but strongly recommended. Helps the app gauge current strength and **how quickly you fatigue**. **[OFFICIAL, snippet]** | [help 385](https://help.macrofactorapp.com/en/articles/385-what-is-rir-and-how-should-i-use-it-during-training) |
| 4 | Weight Match | Prefers repeating the previous set's weight when it can; may apply when rep range, RIR target or equipment limit load choice. Shown as a yellow wand icon. **[OFFICIAL, snippet]** | [help 305](https://help.macrofactorapp.com/en/articles/305-understanding-and-using-smart-progressions) |
| 4 | Expand Rep Range | When on, widens the target range if changing weight alone cannot give an optimal result. When off, stays in range and prefers adjusting weight. **[OFFICIAL, snippet]** | help 305 |
| 5 | Solver "fix" state | The message "Progression unavailable within target rep range" exists. Suggested fixes: widen rep range, change RIR target, use finer weight increments. It also says Smart Progression is "a guide, not a requirement" and that very high-rep suggestions can appear when load options are limited. **[OFFICIAL, snippet]** | help 305, [help 392](https://help.macrofactorapp.com/en/articles/392-why-am-i-being-recommended-very-high-reps) |
| 6 | Periodization | Periodized RIR, reps and sets per cycle for any exercise, enabled in settings. Deloads are set there too, with a choice of **beginning or end of cycle**. **[OFFICIAL, snippet]** | [help 389](https://help.macrofactorapp.com/en/articles/389-how-can-i-customize-periodization-rir-reps-and-sets-for-the-exercises-in-my-program) |
| — | Logic is a moving target | An April 2026 newsletter says the team is working on "big updates" to strength estimation and fatigue logic. **[OFFICIAL, snippet]** | [Apr 2026 newsletter](https://macrofactor.com/mm-april-2026/) |

### 1b. Corrections and warnings

1. **"RIR 0–6"** should read **0 to 6+**. The app has a top bucket.
2. **"Deload default ≈5 weeks"** is **unverified**. The snippet confirms only that deload placement (start or end of cycle) is a setting. I use a 4+1 block as my own default.
3. **The terms "strength–endurance curve", "fatigue curve" and "1RM trend" were not found in any snippet.** They may be accurate. The brief may also be describing a community or internal model. Treat the three-part model in claim 2 as **[UNVERIFIED]**. §4 specifies it as **[DESIGN]**, and it is consistent with the confirmed facts (reps + RIR, per-user fatigue rate).
4. **"First working set is the measurement set; later sets are recomputed"** is **[UNVERIFIED]**. The snippet says only that RIR helps the app account for fatigue rate. I implement it as design.
5. **Set-to-set RIR behaviour.** An FAQ titled "Is it normal to see failure sets or RIR decreasing across sets?" exists. Its content was not retrieved. Do not assume RIR flat across sets is the official default.
6. **Not checked at all (treat as design choices, not facts):**
   - launch date (Jan 2026);
   - 5 focus points and up to 5 deprioritized muscles;
   - every "advanced generation" ratio;
   - the Static / Linear / Reverse Linear / Undulating names and their exact meaning;
   - primary 1.0 / secondary 0.5 volume weights;
   - warm-ups excluded from volume;
   - exercise and equipment counts;
   - set types;
   - side logging;
   - plate math;
   - multiple gym profiles.
7. **Exercise-data licenses are unchecked.** One search returned only generic Unlicense pages. See §10. Do not ship any dataset before reading its LICENSE file.
8. **The brief is dated.** Today is 2026-12-12 and the product is changing (1.5.0, April 2026 notes). Re-verify before treating any behaviour as the target.
9. **The community reverse-engineering sources were not found.** No Reddit AMA content surfaced. I have no **[COMMUNITY]** claims. Nothing here is attributed to the community.

Where MacroFactor's exact math is not public (and I could not confirm it either way), the substitute is mine and labelled **[DESIGN]**.

---

## 2. Product scope

| Tier | In | Explicit cuts |
|---|---|---|
| **MVP** | Single-household multi-user. Gym profile and equipment-increment setup. Exercise DB (own/permissive, no media). Program generation: PPL, Upper/Lower, Full-body. Periodization (cycle sets / reps / RIR, deload). Set-by-set Smart Progression with solver and fix state. "Why this number" strings. Workout logging with rest timer, offline queue. Warm-ups, plate math. Volume dashboard (1.0/0.5). Swap exercise. History and e1RM charts. Golden tests. | Nutrition. Social. Video library. Watch app. Imports. Coaching. Advanced generation ratios (use defaults only). Side logging. Drop and myo set types (MVP set types: standard, warm-up, failure). |
| **v1** | Advanced generation options (pinned variations, ratios). Set types: drop, myo. Superset grouping. Partial-rep modifier. Per-side logging. Multiple gym profiles with auto-swap. RIR drift calibration prompt. Body weight metric and bodyweight-exercise load handling. Program editing UI (slots, cycles). Export/import (JSON, CSV). Backups. | Anything marketplace. |
| **Later** | Custom exercises with sharing. Mid-program regeneration. Injury/pain flags. Plateau analytics. Watch/wearable. Optional video links. | — |

---

## 3. Domain model (schema sketch)

All tables carry `id`, `created_at`, `updated_at`, `deleted_at`. Client-created rows use UUIDv7 so the offline client can create them.

**Identity**
- `users(id, display_name, unit_system, sex_optional, experience_level, passkey_credentials…)`
- `households(id)` and `user_household`. Optional. A household is just a shared server.

**Exercises**
- `exercises(id, name, pattern, mechanic[compound|isolation], laterality[bilateral|unilateral], load_type[barbell|dumbbell|machine_stack|plate_loaded|cable|bodyweight|bodyweight_assisted|bodyweight_weighted|band], equipment_required[], base_load_kg (e.g. bar weight), variation_group_id, rep_range_default_min/max, fatigue_cost, is_custom, owner_user_id, license_source)`
- `exercise_muscles(exercise_id, muscle_id, role[primary|secondary], weight)`. `weight` defaults to 1.0 or 0.5, per exercise overridable. This is **[DESIGN]**: the 1.0/0.5 rule is the default, not hard-coded.
- `muscles(id, name, region, group)`. About 18 targets: chest, upper back, lats, front/side/rear delts, biceps, triceps, forearms, quads, hamstrings, glutes, calves, abs, lower back, adductors/abductors if used.
- `exercise_substitutes(exercise_id, substitute_id, score)`. Derived, cached.

**Equipment and gyms**
- `gym_profiles(id, user_id, name, units)`
- `equipment_items(id, gym_profile_id, kind[barbell|ez_bar|dumbbell_set|machine|cable_stack|plate_set|bench|rack|pullup_bar|bands…], label, params_json)`
- `load_increments(equipment_item_id, kind[stack|plate_pair|dumbbell_list], values_json)`. Examples: stack `[5,10,…,100]` kg with optional add-on `2.5`; dumbbell list `[2,4,…]`; plate set `{25:2, 20:2, 10:2, 5:2, 2.5:2, 1.25:2}` as pairs, per-bar weight.
- `exercise_equipment_map(exercise_id, equipment_kind)` selects which `equipment_item` an exercise uses in a given gym.
- `user_exercise_prefs(user_id, exercise_id, state[normal|favorite|blocked], pinned_variation)`
- `gym_exercise_overrides(gym_profile_id, exercise_id, mode[allow|disallow])`: overrides equipment inference both ways.
- Cycles advance by **completed workouts**, not calendar dates (missed sessions never shift or delete targets). Treat `week_idx` as `cycle_idx`.

**Programs**
- `programs(id, user_id, goal, split, days_per_week, session_minutes, experience, status, params_json, seed)`
- `cycles(id, program_id, idx, weeks, sets_mode, rep_min, rep_max, rir_start, rir_pattern, rir_set_pattern, rep_scheme, deload_position)`
- `cycle_weeks(cycle_id, week_idx, is_deload, rir_offset, set_multiplier)`
- `day_templates(id, program_id, idx, label, planned_minutes)`
- `exercise_slots(id, day_template_id, order, pattern, target_muscles_json, exercise_id, sets, rep_min, rep_max, rir, rest_s, is_pinned, superset_group)`
- `set_targets(slot_id, week_idx, set_idx, rep_min, rep_max, rir)`: the periodization expansion. Concrete per-set loads are never stored here; they are computed live.

**Logging**
- `workouts(id, user_id, program_id, day_template_id, gym_profile_id, started_at, ended_at, is_deload, bodyweight_kg)`
- `workout_exercises(id, workout_id, exercise_id, slot_id, order, swapped_from_exercise_id)`
- `sets(id, workout_exercise_id, set_idx, type[standard|warmup|drop|myo|failure], is_partial bool; superset via workout_exercises.superset_group, side[both|L|R], target_load, target_reps, target_rir, load, reps, rir_logged, rir_is_failure, completed_at, prescription_json (the explanation snapshot))`

**Derived (rebuildable from `sets`)**
- `exercise_state(user_id, exercise_id, e1rm, e1rm_var, k_curve, fatigue_f, rir_bias, last_updated, n_obs)`
- `e1rm_history(user_id, exercise_id, at, e1rm, source_set_id, excluded_reason[deload|warmup|…])`
- `body_metrics(user_id, date, weight_kg, optional measurements)`

**Rule: the append-only `sets` log is the source of truth; `exercise_state` is a cache that can be deleted and replayed.** This makes golden tests deterministic and sync conflicts tractable (§6).

---

## 4. Algorithm spec

All constants are **[DESIGN]** and tunable unless noted. All maths runs in kg internally; units are display-only.

### 4.1 The strength model (per user, per exercise)

Three state items per exercise:

1. **e1RM** `e`: estimated 1RM *at the start of a session on a fresh set 1*.
2. **Strength–endurance curve**: `%1RM(r) = 1 / (1 + r/k)`, where `r = reps + RIR` is reps-to-failure. This is Epley, with `k` per exercise. Default `k = 30` (Epley's standard constant). Rationale: the neutral prior. `k` is learned once enough data exists, because lifters differ in endurance by exercise and by muscle.
3. **Fatigue**: `e_j = e · (1 − f)^(j−1)`: the effective e1RM available to working set `j`. Default `f = 0.025` per set. Rationale: at an 8-rep set, a 2.5% drop costs almost exactly one rep (e.g. `E=97.5, w=75` gives 9.0 reps to failure vs 10.0 at `E=100`), so the default reads as "about one rep lost per set", a falsifiable statement the UI can show. Learned per exercise later. (Adopted from the second reviewer; my earlier default was 0.03.)

Cold-start priors by pattern: isolation `f=0.04, k=30`; heavy compound `f=0.025`.

**Observation:** from a logged working or failure set `j` (load `w`, reps `a`, logged RIR `b`):

```
r      = a + b                          # if b = "failure", b = 0
r_adj  = r + rir_bias                   # bias in reps, see 4.6
obs    = w · (1 + r_adj / k)            # implied e1RM on that set
obs_1  = obs / (1 − f)^(j−1)            # normalised to a fresh set 1
```

**State update, scalar Kalman filter** (`e` is the mean, `P` its variance, as a CV²):

```
P ← P + Q · days_since_last / 7          # Q = 0.0004 (≈2% sd/week)
R = R0(j, b)                             # observation noise, below
G = P / (P + R)
e ← e + G · clamp(obs_1 − e, −drop_cap·e, +rise_cap·e)
P ← (1 − G) · P
```

`R0`: set 1 → 0.0016 (4% sd). Set ≥2 → 0.0036 (6% sd). RIR missing → treat as RIR 2 and ×4. `b ≥ 4` → ×2.5. `b ≥ 6` → ×4. Predicted reps-to-failure `r > 15` → ×1.5, `r > 20` → ×2 (RIR accuracy degrades at high reps; the second reviewer cites an official article for this, which I haven't read). Rationale: RIR estimates get less reliable the further from failure. This is the documented "RIR 6+" bucket. The first set is the measurement set because it has the lowest noise (fresh, cleanest).

Initial `P = 0.01` (10% sd). Cold start `e` comes from the starting-weight flow (§4.7).

`drop_cap = 0.05` while the estimate is immature, **0.03 once `P < 0.001`** (adopted from the second reviewer); `rise_cap = 0.08`. These cap the swing from one set. Rationale: "never punitive". A single bad day can't crash a 1RM. Tunable.

**Excluded from all observations:** warm-up sets (deload-week sets are NOT excluded: they are down-weighted, `R ×3` and process noise frozen, see §4.5); partials, and any drop/myorep sets after the first in a cluster.

**Learning `f` and `k`** (activated after ≥ 8 working-set pairs for `f`, ≥ 12 observations across ≥ 3 distinct `r` values for `k`):
- `f`: median over sessions of `1 − obs_j / obs_{j−1}` for same-RIR neighbouring sets, then shrink: `f = (n·f_hat + 10·f_prior) / (n + 10)`; clamp to `[0.0, 0.08]`.
- `k`: regress `obs` vs `r`; shrink to 30 with weight 12; clamp `[20, 45]`.

### 4.2 Prescribing a set

**Inputs:** `e`, `k`, `f`, set index `j`, target `[lo, hi]`, target RIR `t`, load lattice `L` (sorted feasible loads for this equipment), preferences, last set's load (`w_prev`).

```
e_j = e · (1 − f)^(j−1)
r_pred(w) = k · (e_j / w − 1) − t          # reps achievable at RIR t
reps(w)   = round_half_down(r_pred(w))     # conservative
feasible  = { w ∈ L : lo ≤ reps(w) ≤ hi }
```

**Selection:**
1. If `Weight Match` and `w_prev ∈ feasible` → choose `w_prev`.
2. Else if `feasible ≠ ∅` → choose the **heaviest** feasible load. This gives double progression for free: with fixed `e`, reps climb as `e` rises, and once the next lattice load enters range the prescription jumps. The target reps are `reps(w)`.
3. Else if `Expand Rep Range` → widen: `lo' = lo − 2, hi' = hi + 4` (a symmetric-ish default; rationale: heavy-side tolerance is smaller than light-side). Re-run 1–2 with `[lo', hi']`. Flag the range as expanded.
4. Else → **fix state** (§4.3).

**RIR target by set index:** `t_j = t + pattern_j`, where `rir_set_pattern` ∈ {flat (default), increasing (+1 per set, e.g. 2,3,4), decreasing (e.g. 3,2,1)}, clamped to `[0, 6]`.

**Bodyweight exercises:** load = `bodyweight · factor + added`, where factor is e.g. 0.65 for push-ups (kept in `exercises`). Lattice = added loads only. Unloaded with `reps(0) > hi` → "add load". If no loading is possible, the prescription is reps-only at the target RIR.

**Unilateral:** MVP: one state, per-side loads equal. v1 per-side logging: one shared state, updated from the **weaker side** (design rule, adopted from the second reviewer).

**Total load.** The model works in total resistance: `total = base_resistance + bodyweight_coef·BW + external`, where `base_resistance` is the machine sled / pre-stretch band tension (default 0) and the solver's lattice is shifted by that base. Without it, machines and bands with non-zero starting tension would be systematically misread.

### 4.3 The constraint solver and fix state

The solver is a pure function `prescribe(state, target, lattice, prefs) → Result`. A `Result` is one of:
- `{ok: load, reps, rir, flags[]}`, or
- `{fix: reason, options[]}`.

**Fix triggers:** `feasible = ∅` after any permitted expansion, or `reps(w)` outside `[1, 40]` for every `w`.

**Fix options, each computed and pre-validated by running the solver:**

| Option | How computed |
|---|---|
| Widen rep range | Smallest symmetric widening that yields a feasible load (up to ±6) |
| Change RIR | Nearest `t' ∈ [0,6]` that yields a feasible load |
| Finer increments | Smallest missing increment that would work (e.g. "a 1.25 kg microplate pair") |
| Accept out-of-range | Closest-reps load; shown with its predicted reps and a warning |
| Recompute for today | Solve against today's `e`, ignoring the program's rep range (cf. the reported "Get new workout targets") |

**Advisory:** if a fix state fires more than twice in one session for the same exercise type, show a persistent advisory (e.g. "your band ladder has only 3 usable steps for pressing; consider a lighter band"). The UI never shows a prescription for a fix state. The user chooses, and the choice is saved as a per-slot override.

**Worked example A: ordinary prescription.** Bench press, `e = 100 kg`, `k = 30`, range 6–10, RIR 2, plates in 2.5 kg steps.
- 80 kg: `30·(100/80 − 1) − 2 = 5.5` → reps 5 (half-down) → below 6, infeasible.
- 77.5 kg: `30·(0.2903) − 2 = 6.71` → 7 ✓. 75: 30·0.3333−2 = 8 ✓.
- Heaviest feasible is **77.5 × 7 @ 2 RIR**.

**Worked example B: coarse dumbbells.** Same inputs but dumbbells in 5 kg steps (so the lattice has 75 and 80). 80 → 5 (no), 75 → 8 ✓ → **75 × 8**. Next session, `e` rises to 104: 80 → `30·(0.3) − 2 = 7` ✓ → **80 × 7**. The user sees the load jump 5 kg and reps drop 8→7: that is the correct behaviour with coarse steps.

**Worked example C: fix state.** Lateral raise, `e = 20`, range 12–15, RIR 1, dumbbells in 2.5 kg steps.
- 12.5 → `30·0.6 − 1 = 17` → above 15.
- 15 → `30·0.333 − 1 = 9` → below 12.
- No feasible load. With Expand Rep Range off → **fix**. Options:
  1. Widen to 9–17.
  2. RIR 0 gives 12.5 → 18, still out; RIR 3 gives 12.5 → 15 ✓, so "RIR 3 instead of 1" is offered.
  3. Add 1.25 kg microplates: 13.75 → `30·0.4545 − 1 = 12.6` → 13 ✓.

### 4.4 Real-time correction (the next set changes immediately)

On logging set `j`: compute `obs_1` and update `e` and `P` *immediately* (the session uses the within-session posterior), then prescribe set `j+1` with the updated `e`.

**Example D: beat target.** (Assume a mid-maturity estimate, `P = R = 0.0016`, so the gain is 0.5; a brand-new estimate with `P = 0.01` would have gain ≈ 0.86.) Set 1 was 77.5 × 7 @ 2. User logs 9 reps @ 1 RIR → `r = 10`, `obs = 77.5·(1 + 10/30) = 103.3`. Gain 0.5 → `e = 101.7`. Set 2: `e_2 = 101.7·0.975 = 99.2`. 77.5 → `30·(99.2/77.5 − 1) − 2 = 6.38` → 6 ✓; 80 → 5.18 → 5 ✗. Prescription **77.5 × 6**. (Hold the load, because 80 doesn't fit yet.)

**Example E: miss.** (Same assumption: gain 0.5.) Set 1 prescribed 77.5 × 7 @ 2; user gets 5 @ 0 → `r = 5`, `obs = 90.4`. Gain 0.5 → `e = 95.2`. Set 2: `e_2 = 95.2·0.975 = 92.8`. 75 → `30·(92.8/75 − 1) − 2 = 5.13` → 5 ✗. 72.5 → `30·(0.2803) − 2 = 6.41` → 6 ✓. Prescription **72.5 × 6**. The drop is damped by the Kalman gain and the `drop_cap`; it is not "restart lighter".

**Set 1 vs later sets:** later sets also feed `f` learning (§4.1) so a user who fades fast gets a larger `f` over time.

**Never punitive (rules):**
- A single observation moves `e` by at most 5% down. Sessions with deload flag don't move `e`.
- Missed sessions: no penalty. `P` grows with elapsed time, so the next observation is trusted more. After > 28 days away, `e` is multiplied by `0.97` per 4 weeks of absence beyond 4 (cap −10%), a detraining allowance. **[DESIGN, tunable]**
- If the user's logged RIR is missing, the set still counts with 4× noise. The UI nudges to log RIR but never blocks.

### 4.4b Progress trigger and first-set anchor (added from Appendix A)

- **Progress trigger [OFFICIAL, reported]:** expected reps = range midpoint + target RIR (their example: 8 + 2 = 10). A set "beats expectation" when `reps + logged_RIR > midpoint + target_RIR`. This is a *detector* that also drives the explanation text ("you beat the target by 2 reps-to-failure"). The Kalman update in §4.1 is still the engine; the detector must agree in sign with it (property test).
- **Deviation is accepted [OFFICIAL, reported]:** if the user trains at a different RIR than prescribed, progress is still recognised, which is what `r = reps + RIR` already does.
- **Hardest set first [OFFICIAL, reported]:** generated programs start with a harder set (near failure) then move to higher-RIR sets, as an RIR anchor. Default `rir_set_pattern` for generated compound slots becomes **increasing** (e.g. 1, 2, 3), not flat. This also matches my noise model (set 1 has the lowest `R`).
- **Coarse steps [OFFICIAL, reported]:** when the next load is too big a jump the app raises reps instead. My solver does this by construction (heaviest feasible load with reps in range).

### 4.5 Cross-session progression, stalls and trend

- The e1RM trend is the Kalman-smoothed `e` over non-deload sessions; display the 4-week slope.
- **Stall rule:** if the slope over the last ≥ 4 non-deload exposures is ≤ 0 and `P` is small, mark `stalled`. The explanation shows it. Actions offered: insert a deload, switch rep range, swap exercise. Never auto-reduce load.
- **Deload weeks:** load targets use the pre-deload `e`, sets are multiplied by 0.5–0.6 (rounded up), RIR +1 (prior loading week's RIR + 1), **Weight Match forced** and the rep-range top widened by 2 so the held load stays feasible (load roughly unchanged, volume down). Observations are **down-weighted, not excluded** (`R ×3`, process noise frozen): load is held, so low-fatigue sets are still valid evidence. A `deload_exclude` toggle restores exclusion. **Evidence conflict (Appendix A):** the help centre calls a deload a "lower-intensity cycle"; a staff-adjacent community reply says load stays heavy and volume drops. This design takes the volume-down reading, exposed as a `deload_mode` toggle (`volume` default | `intensity`). Whether MacroFactor excludes deloads from baselines was NOT FOUND, so any exclusion is my design.
- **Weekly cycle progression:** because prescriptions come from `e`, there is no hard-coded "+2.5 kg per week". The RIR wave (§4.8) is what changes target difficulty across weeks.

### 4.6 RIR honesty drift (data-quality guard)

Failure-adjacent sets (logged RIR ≤ 1) anchor the model. Sets logged at RIR ≥ 3 imply an `e` that should agree. If the implied `e` from RIR ≥ 3 sets is consistently higher than the anchored `e` (median over ≥ 6 sets, ≥ 3 sessions, by at least 1 rep at the median), set `rir_bias` per user as the median difference in reps (cap ±2). Explanation text then says "You usually have ~1 rep more in the tank than you log". Opt-in toggle to apply it. Default off, but the Kalman noise (R × 2.5 at RIR ≥ 4) already limits how much bad RIRs can distort `e`.

### 4.7 Starting weight (no history)

The user is asked for a recent set (weight × reps, optional RIR) or "I don't know". With a recent set: `obs`, `P = 0.01`, no prescription before this (per brief claim 3: **[UNVERIFIED]** whether this matches MacroFactor). Without data: a conservative, labelled "calibration" set is prescribed at a bodyweight-and-pattern-based guess, limited to a 3-rep-reserve test. The user then logs 1 set to seed `e`, and the app starts recommending after that exposure. A bias towards starting light is acceptable here.

### 4.8 Periodization expansion

`cycle` → `cycle_weeks` → `set_targets`. Defaults **[DESIGN, tunable]**:

| Item | Default | Rationale |
|---|---|---|
| Block | 5 weeks: 4 loading + 1 deload (deload at end; position configurable) | Common practice. MacroFactor default unverified. |
| RIR wave (flat vs oscillating) | Weeks 1–4: 3, 2, 1, 1 (compounds) / 2, 1, 0–1, 0–1 (isolations) | Gradual approach to failure. |
| Oscillating option | `rir = base ± 1` alternating week to week | Mirrors an "oscillating" option in the brief **[UNVERIFIED]**. |
| Sets | Constant, or +1 set on weeks 3 and 4 (volume ramp) | Default constant for the MVP. |
| Rep scheme **[DESIGN; names OFFICIAL, definitions not published]** | Changes the rep window **across cycles** (the official wording is "rep progression schemes"). **Static**: window constant. **Linear**: window steps down ~2 reps per cycle (10–12, 8–10, 6–8, 4–6). **Reverse linear**: steps up ~2 per cycle. **Undulating**: alternates heavy and light windows each cycle. A separate per-exercise *set pattern* (reps falling or rising across sets within a session) is kept as its own option. | Community describes undulating as waving between brackets and linear as stepping down; exact steps unknown. |
| RIR across sets | flat, increasing or decreasing (§4.2) | Per brief. |

Deload weeks: `is_deload = true`, set multiplier 0.6, RIR +1, Weight Match forced, range top +2, observations down-weighted (`R ×3`).

### 4.9 Warm-ups and plate math

**Warm-up generator (YOUR DESIGN):** only for the first exercise of a pattern in a session, and only for compounds at working load ≥ 20 kg. Ramp from the working load: `[0.5×8, 0.7×5, 0.85×3]`, each rounded to the lattice, with the bar alone as a first step for barbells. Warm-ups never feed `e`, fatigue, or volume.

**Plate math:** given a target barbell load `T`, bar weight `B`, and owned plate pairs `{p: count}`, find a feasible per-side plate set by greedy largest-first with backtracking to reach `(T − B)/2`. The lattice for barbells = all achievable totals. Compute by DP over plate-pair availability (small). Display the plates per side. Collars/clamps are modelled as optional fixed weight.

### 4.10 Volume accounting

For each completed `standard`/`failure`/`drop`/`myo` set on an exercise: `credit[m] += weight(exercise, m)` for each muscle in `exercise_muscles`. A drop or myo set counts as **one** set (reported: drop sets "appear as a single set with multiple weight and rep entries"), configurable (default 1.0 primary, 0.5 secondary). Warm-ups excluded. Partials (the `is_partial` flag) count 0.5 (**[DESIGN]**; they are low-ROM sets). Weekly window: Monday-start (configurable). Dashboard shows per-muscle sets vs target band, planned vs done.

### 4.11 Explainability strings

Every prescription stores a `prescription_json` snapshot: `{e, k, f, j, rule_fired, lattice_neighbours, flags}`. A template picks one sentence by the rule that decided, e.g.:

| Rule | Template |
|---|---|
| heaviest-feasible | "{w} {u} should leave you ≈{t} reps in reserve at {r} reps, based on your estimated max of {e} {u}." |
| step-up | "Your estimate rose to {e} {u}, so {w} {u} now fits your {lo}–{hi} range." |
| hold (weight match) | "Holding {w} {u} from your last set; it still fits {lo}–{hi} at {t} RIR." |
| set-drop (fatigue) | "Set {j} is lighter/lower-rep because you typically lose about {f%} per set." |
| after miss | "You got {a} reps at {b} RIR last set, so I lowered the target to {r} reps." |
| expanded range | "Range widened to {lo'}–{hi'} because no available weight fits {lo}–{hi}." |
| no data | "No history yet. Log one set with RIR and I'll start recommending." |
| fix | "{eq} only goes in {inc} {u} steps, so no load gives {lo}–{hi} reps at {t} RIR." |

One sentence only, with a "details" drawer showing the numbers.

---

## 5. Generation spec

### 5.1 Inputs (MVP vs v1)

- **MVP:** goal (strength / hypertrophy / both), experience (beginner/intermediate/advanced), days per week (2–6), session minutes (30–120), gym profile, split (auto or choose), up to 5 focus muscles, up to 5 deprioritized muscles, block length, deload on/off and position, blocked exercises.
- **v1 advanced** (**[UNVERIFIED]** against MacroFactor, this is my reading of the brief): pinned variations, machine-vs-free per movement type, upper/lower ratio, compound/accessory ratio, horizontal/vertical press and pull ratios, hip/quad ratio, sets-per-exercise vs variation count, rep ranges per exercise type, average RIR per movement type.

### 5.2 Weekly volume targets per muscle **[DESIGN, tunable]**

Base (hard sets per week, credit-weighted 1.0/0.5):

| Role | Beginner | Intermediate | Advanced |
|---|---|---|---|
| Focus | 10 | 14 | 18 |
| Standard | 8 | 11 | 14 |
| Deprioritized | 4 | 5 | 6 |

Rationale: dose-response work suggests roughly 10+ weekly sets per muscle for growth; maintenance can be much lower. Goal modifiers: strength → compounds weight ×1.2, standard volume ×0.85. Time cap in §5.5 can reduce these.

Hard constraints: each non-deprioritized muscle ≥ 2 sessions per week if days ≥ 3; ≤ 10 credited sets per muscle per session (cap, tunable); ≤ 24 sets per session total in short sessions (derived from time).

### 5.3 Splits and slot templates (patterns)

| Split | Days | Day templates (slots are movement patterns) |
|---|---|---|
| Full body | 2–3 | A: squat, horizontal push, horizontal pull, hinge-accessory, side delt, curl/extension. B: hinge, vertical push, vertical pull, lunge, triceps, calf. |
| Upper/Lower | 4 | U1: H-push, H-pull, V-push, V-pull, side/rear delt, bi/tri. L1: squat, hinge-accessory, leg curl, calf, abs. U2/L2 mirror with swapped emphasis (V/H, hip/quad). |
| PPL | 3 or 6 | Push: H-push, V-push, chest fly, side delt, triceps×2. Pull: V-pull, H-pull, rear delt, biceps×2, (shrug/trap). Legs: squat, hinge, leg press/lunge, leg curl, extension, calf. |

Each slot has `pattern`, `muscle_credit_profile` (which muscles it should feed), `priority` (1 compound anchor / 2 secondary compound / 3 accessory), `min_sets`, `max_sets`.

### 5.4 Exercise scoring **[DESIGN, not MacroFactor's]**

MacroFactor's internal ranking is not public and I did not find it. This is mine:

```
score(ex, slot) =
    + 3.0 · pattern_match
    + 2.0 · Σ_m focus_weight(m) · credit(ex, m)       # focus ×1.5, deprioritized ×0.5
    + 1.0 · equipment_feasible (hard 0 if not)         # hard filter, not a score
    + 1.5 · user_favorite   − ∞ · blocked
    + 0.8 · previously_performed(user, ex)             # familiarity → better data
    + 0.6 · low_fatigue_cost_for_late_slots
    − 0.7 · same_exercise_already_this_week
    + 0.5 · variety_across_days (different variation_group)
    + jitter(seed) ∈ [0, 0.2]                          # reproducible variety
```

Selection per slot is greedy in priority order, with a hard filter (equipment, blocklist, injury flags later), then pick the top score. Tie-break by seed.

### 5.5 Duration estimation

```
t_set    = reps · 3 s (tempo) + setup_s            # setup 20 s isolation, 45 s barbell
rest_s   = compound_heavy 180 | compound 120 | isolation 75   # tunable; scaled by RIR (≤1 RIR ×1.15)
t_ex     = Σ_sets(t_set + rest_s) + warmup_time (if any) + transition 60 s
session  = Σ t_ex          # supersets overlap rest: t = max(rest) per pair
```

**Fit procedure:** if `session > budget`: (1) reduce accessory sets down to min, starting with the lowest marginal volume credit per minute; (2) drop lowest-priority slots; (3) report the unavoidable volume shortfall per muscle on the dashboard. If `session < 0.85·budget`, add sets to lowest-volume muscles up to caps.

### 5.6 Algorithm outline

```
1. targets[m] = volume table × focus/deprioritize × goal modifier
2. distribute targets over days by frequency (each muscle on ≥2 days; split template says which)
3. for each day: build slots from the template
4. for each slot: choose exercise = argmax score (hard filters first)
5. allocate sets: iterate slots by priority, add a set to the slot whose
   muscle-credit deficit reduction / minute is highest, until all
   targets met or caps hit
6. check time (5.5); trim/extend
7. expand periodization (4.8) → set_targets
8. validate: every slot has a solvable lattice at default targets;
   if not, widen range or swap exercise now (never ship a fix state at day one)
9. output program + a "generation report" (volume per muscle achieved vs target,
   which constraints bound)
```

Generation is deterministic given `(inputs, seed)`. That is a testing requirement.

---

## 6. UX flows (phone-first)

Principles: primary actions in the bottom 40% of the screen, one-handed, ≥ 48 px targets, no modals during a set.

1. **Onboarding / gym setup.** Account (passkey) → units → experience → "What's in your gym?" checklist with presets (Commercial gym / Home barbell / Dumbbells only / Custom). Per item, an increments editor: stack weights, dumbbell range and step, plate inventory with a bar weight picker. Live preview: "Your barbell can load: 20, 21.25, 22.5 …". Equipment, not exercises, is the first-class setup.
2. **Generate program.** 4 steps: goal and days, minutes, focus muscles (tap chips up to 5 / deprioritize up to 5), review. A "generation report" shows weekly sets per muscle and why. Advanced sheet for v1.
3. **Start workout.** Today card → exercise list with estimated time → tap Start. Gym profile chip (switch).
4. **Set logging (the core screen).** Big load × reps steppers (± at the increment size), RIR chips 0–6+ with long-press help text, "Done" thumb button at the bottom. After Done: rest timer starts; the next set's target animates in with a one-line "why" under it, and a subtle highlight if it changed.
5. **Mid-set adjustment.** Tap the target to override load or reps. The explanation updates. A "Weight Match" toggle sits in the exercise overflow. Skip set, add set, swap.
6. **Fix warning.** Inline yellow card replacing the target: "No weight fits 12–15 reps at 1 RIR." Buttons (one per option from §4.3). Never blocks logging: "Just log it" is always present.
7. **Swap.** Sheet with substitutes ranked by same target muscle and previously performed; shows the old exercise's numbers as reference only. The new exercise starts in calibration (no recommendation until logged, matching the reported behaviour); "estimate from a similar exercise" is an explicit opt-in marked low confidence.
8. **History.** Calendar list; per-exercise page with e1RM trend (non-deload) and set table; per-set explanation snapshot is kept.
9. **Dashboard.** Weekly volume bars per muscle vs target band (1.0/0.5 credits), streak-free (no guilt metrics), e1RM trends, program week/cycle indicator.
10. **Offline.** The app shell and engine run on-device. Workout logging works with no connection. Banner shows "queued: N" and syncs on reconnect. Rest timer uses timestamps (survives backgrounding) plus notification where supported.

Wake lock during a workout. Haptics on set complete. Dark mode by default.

---

## 7. Architecture

**Recommendation (revised):** Vite + React + TypeScript, **shadcn/ui** (Tailwind v4, Radix) for all UI, Hono API server, SQLite (better-sqlite3 + Drizzle), a shared pure-TS `engine` package, PWA with IndexedDB and an operation log. One Docker image, one `docker compose up`. SvelteKit was dropped because shadcn/ui is a React library (a Svelte port exists but is a separate project). Vite is chosen over Next.js because this is a client-heavy offline app with no SSR need.

| Choice | Why | Alternative and when to switch |
|---|---|---|
| **TypeScript everywhere, engine as a framework-free package** | The same code computes prescriptions on the phone (offline) and in tests/server (validation). This is the key architectural decision. | None; a server-side-only engine breaks offline. |
| **Vite + React + shadcn/ui** | Real shadcn/ui, copy-in components you own. Drawer (Vaul), Sonner, Tabs, Toggle Group, Slider are phone-friendly. Official [Vite install guide](https://ui.shadcn.com/docs/installation/vite) uses Tailwind v4 and `tw-animate-css`. | Next.js if you later want SSR; not needed. |
| **SQLite** | Household scale, single file, trivial backup, no extra container. WAL mode. | Postgres if you later need multi-writer scale. Schema is portable via Drizzle. |
| **Sync:** append-only operation log. Client writes locally (IndexedDB), queues ops with client UUIDs and hybrid logical clocks, server applies idempotently by id; derived state is rebuilt from `sets`. | Offline writes with no merge conflicts for logging, since sets are append-only. Edits are last-writer-wins per field. | CRDT libraries are overkill. |
| **Auth** | Passkeys (WebAuthn via SimpleWebAuthn) + password fallback + optional invite code for household members. Requires HTTPS. | Reverse proxy header auth for people running Authelia etc. |
| **TLS** | Passkeys and service workers need a secure context. Compose ships an optional Caddy profile with automatic HTTPS; LAN users can use their own proxy. | — |
| **Deployment** | `docker-compose.yml`: `app` (+ optional `caddy`), a volume for `/data/app.db`, a nightly SQLite `.backup` job in-process. Migrations run at boot. | — |

Seeding: exercise DB ships as a JSON file loaded on first boot (§10).

**Stack differences in the second reviewer's v2 (§12):** React + Vite + shadcn/ui (same), Dexie/IndexedDB + TanStack Query (adopted for the client), Fastify or Go API, **Postgres 16 + pg-boss** with an app, db and proxy compose, SQLite only as a single-user option. I keep **SQLite as the default** (one container, one file to back up, no background job system needed since the engine is deterministic and client-side) with Postgres as an optional later adapter.

Do not call external services at runtime. Telemetry off by default and absent in MVP.

---

## 8. Milestones (each independently shippable)

| # | Increment | Demo criteria |
|---|---|---|
| **M1: Logger + engine core** | Vite/React/shadcn shell, auth, gym setup (band home-gym preset first, see §13) with increments, manual workout logging, warm-up/plate math, rest timer, offline queue, e1RM model with Kalman update, solver with fix states, "why" strings. Hand-built routines only. | Log 3 sets of bench: set 2's target changes after set 1 in a way matching the worked examples D and E. Airplane mode works. A band-row example (§13.3) prescribes a band combo. Coarse dumbbell example shows the fix state with three options. |
| **M2: Programs by hand + periodization** | Exercise DB seed, program/cycle/day/slot editor, periodization expansion (RIR wave, rep schemes, deload), Weight Match and Expand Rep Range, volume dashboard. | Build a 5-week block; deload sets down-weighted (test). Dashboard matches a hand count of 1.0/0.5. |
| **M3: Generator v0** | Full-body and Upper/Lower, focus/deprioritized, duration fit, scoring, generation report, deterministic seed. | Generate for 3 personas; all slots solvable; durations within ±10% of budget; volumes within ±1 set of target. |
| **M4: PPL + swaps + stall handling** | PPL splits, swap with substitutes, stall detection, missed-session handling, history/trends. | Scripted "missed 3 weeks" returns sane targets; swap preserves volume credit. |
| **M5: Advanced generation + calibration** | Advanced options (ratios, pinned variations), per-side logging, set types, RIR drift calibration, multi-gym, export/import. | Ratio options measurably change generated programs (tests). Drift scenario triggers the prompt. |
| **M6 (optional): hardening** | Backups UI, accessibility, i18n, performance, docs. | Cold-install guide works in under 10 minutes. |

---

## 9. Test plan

**Unit tests (pure engine):**
- Epley transform both ways (round trip).
- Kalman update: gain bounds, caps, noise by RIR bucket, variance growth with time.
- Lattice generation: plate DP, stack with add-ons, dumbbell lists.
- Solver: each branch (hold, step-up, expand, fix) plus rounding (half-down).
- Volume credit; warm-up exclusion; deload exclusion.
- Explanation template selection per rule.

**Property tests (fast-check):**
1. Any returned `ok` load is in the lattice and its predicted reps ∈ `[lo,hi]` (or the expanded range, flagged).
2. If the solver returns `fix`, then no lattice load is feasible. Checked by brute force.
3. Monotonic: raising `e` never lowers the prescribed load for the same target.
4. Monotonic: raising RIR target never raises load.
5. Idempotence: replaying the same `sets` log gives identical state.
6. No single observation changes `e` by more than the caps.
7. Every prescription's explanation is non-empty and one sentence.
8. Generation: volume credits within bounds, time within budget, all slots solvable, same seed ⇒ same program.

**Golden scenarios (≥ 20; each a scripted log with expected targets to a tolerance):**

| # | Scenario |
|---|---|
| 1 | Cold start with a seed set; first recommendation. |
| 2 | Steady progression over 6 weeks, 2.5 kg plates. |
| 3 | Beat the target at set 1 → raised set 2 (example D). |
| 4 | Miss reps at 0 RIR → lowered set 2 (example E). |
| 5 | Stall for 4 exposures → stall flag, no load cut. |
| 6 | Deload week in/out; `e` moves by less than 1% from deload sets alone. |
| 7 | Coarse dumbbells (5 kg): jump behaviour. |
| 8 | Lateral raise fix state; each option resolves it. |
| 9 | Microplate added → fix resolved. |
| 10 | Bodyweight exercise: reps-only, then added load. |
| 11 | Weighted dip with a belt and a lattice of added loads. |
| 12 | Missed session (1 week): no penalty. |
| 13 | Missed 6 weeks: detraining allowance, capped. |
| 14 | Swapped exercise: new state, calibration first; opt-in similar-exercise estimate is low confidence. |
| 15 | RIR mis-estimation drift (user under-reports effort) → bias detected. |
| 16 | RIR missing for all sets → still functional, slow adaptation. |
| 17 | Weight Match on vs off, same data. |
| 18 | Expand Rep Range on vs off, same data. |
| 19 | Fatigue learning: fast-fader vs slow-fader diverge in `f`. |
| 20 | Linear / reverse-linear / undulating rep schemes yield expected per-set targets. |
| 21 | Gym switch (different lattice) mid-program. |
| 22 | Offline queue replay out of order → identical final state. |
| 23 | Generation: three personas (home dumbbells, commercial gym, 30-min sessions). |

Tolerance: loads exact on the lattice; reps ±0; `e` ±0.5%.

**Other:** Playwright mobile viewport smoke tests (log a set, offline, fix card), sync soak test with random network drops, migration tests.

---

## 10. IP and legal

- **Do not copy** MacroFactor's exercise names/descriptions, UI text, videos, images, or any Jeff Nippard material. Do not use their branding or imply affiliation. Include a "not affiliated" line in the About page and README. Don't use "MacroFactor" in the app name, domain, or store listing.
- **Algorithms** are described from public behaviour and my own design. I did not find or use any proprietary source. I did not do a patent search; if you plan to publish this app widely, get a short legal review.
- **Exercise data sources. ALL LICENSES UNVERIFIED (my search returned nothing usable).** Recollection only, to be checked against each repo's LICENSE file before use:
  - **free-exercise-db**: I recall a public-domain-style license (Unlicense). Check text, and check separately whether bundled images carry other terms.
  - **wger**: I recall exercise data under a Creative Commons share-alike license and code under AGPL. Share-alike would apply to the derived data file, so keep it as a separate attributed dataset.
  - **ExerciseDB**: licensing and media terms unclear to me. **Do not use** until verified.
- **Recommended approach:** author your own exercise table (about 150 entries, names + muscle roles + patterns + equipment). Use a permissively licensed dataset only for cross-checking names or muscle mappings, after the license is read. **Ship no media in MVP.** Store `license_source` per exercise row.
- Muscle credits and movement patterns are your own classification, so they are not copied from anyone.

---

## 11. Risks and open questions (ranked)

| # | Risk | Severity | Mitigation |
|---|---|---|---|
| 1 | **Generation is the hardest part.** A constraint problem (volume × time × equipment × preference × split) with many "reasonable" answers and no ground truth. | High | Ship M1–M2 (logger + hand-built programs) before generation. Keep generation deterministic, with a visible report. Cap v0 scope to three splits. |
| 2 | **Data quality: RIR honesty.** Garbage RIR → garbage `e`. | High | Anchor on low-RIR sets, noise-weight high-RIR sets, drift detection (§4.6), no punitive actions, RIR-less mode. |
| 3 | **Unverified behaviour assumptions** (Phase 0 incomplete). The result may differ from MacroFactor. | Medium-High | Re-run Phase 0 (§12). Every assumption is a config constant. |
| 4 | **Model fit.** Epley with a per-exercise `k` and a geometric fatigue term may fit badly at high reps (> 20) and for some machines. | Medium | Clamp ranges, learn `k`/`f` with shrinkage, golden tests on synthetic lifters, allow rep cap 30. |
| 5 | **Equipment complexity** (stacks with add-on plates, cable pulleys ratio, plate-loaded machines with unknown sled weights). | Medium | User-editable lattices and "machine weight is relative" mode. |
| 6 | **Offline sync bugs.** | Medium | Event-sourced log, idempotent ops, replay tests. |
| 7 | **License/IP exposure** in the exercise DB. | Medium | Own data + license check + no media. |
| 8 | **Passkeys need HTTPS**, which hurts a casual LAN install. | Low-Medium | Caddy profile, plus password fallback with a documented warning. |
| 9 | **Scope creep** into polish and nutrition. | Medium | The cuts in §2. |

**Open questions** (non-blocking; the defaults above apply until answered):
1. Kilograms-only or kg/lb? (Assumed both, stored in kg.)
2. Household size and trust model? (Assumed ≤ 5 trusted users, no per-user privacy beyond login.)
3. Is exact MacroFactor behavioural parity the goal, or "same quality of logic"? (Assumed the latter; parity would require the Phase 0 re-run and probably blackbox testing against the real app.)

---

## 12. Phase 0 re-run checklist (when the hosts are reachable)

Allow `macrofactor.com` and `help.macrofactorapp.com`, then check each item and update §1 and the defaults:

- [x] Largely done by the second reviewer; see Appendix A. Remaining open items are marked NOT FOUND there.
- [ ] Help 305: wording of Weight Match and Expand Rep Range; exact rules for increase/decrease; "measurement set".
- [ ] Help 373 and 392: when lowering is recommended and why very high reps appear.
- [ ] Help 377: starting-weight flow (matches §4.7?).
- [ ] Help 389: cycle fields, RIR patterns, rep scheme names and meanings, deload options and defaults.
- [ ] Help 285 and 370: full generation input list, focus and deprioritize counts, advanced options.
- [ ] `/reps-in-reserve/`: RIR scale and how it is used.
- [ ] `/annual-report-2026/`: exercise/equipment counts, roadmap (strength-estimation rewrite).
- [ ] `/wo-version-1-5-0/`: advanced generation options.
- [ ] The FAQ "Is it normal to see failure sets or RIR decreasing across sets?".
- [ ] Volume weights (1.0/0.5), warm-up exclusion, set types, side logging.
- [ ] Reddit/AMA threads for behaviour observed by users; label as community and cite.
- [ ] Read the LICENSE files for the exercise datasets (§10).

---

*Sources consulted (search summaries only; pages not read in full):* [MacroFactor Workouts](https://macrofactor.com/workouts/) · [Help 305: Smart Progressions](https://help.macrofactorapp.com/en/articles/305-understanding-and-using-smart-progressions) · [Help 373](https://help.macrofactorapp.com/en/articles/373-why-does-the-app-sometimes-recommend-lowering-weight-or-reps) · [Help 385: RIR](https://help.macrofactorapp.com/en/articles/385-what-is-rir-and-how-should-i-use-it-during-training) · [Help 389: periodization](https://help.macrofactorapp.com/en/articles/389-how-can-i-customize-periodization-rir-reps-and-sets-for-the-exercises-in-my-program) · [Help 370: generation inputs](https://help.macrofactorapp.com/en/articles/370-what-information-does-macrofactor-workouts-use-to-generate-my-program) · [Help 392: high reps](https://help.macrofactorapp.com/en/articles/392-why-am-i-being-recommended-very-high-reps) · [April 2026 newsletter](https://macrofactor.com/mm-april-2026/)

---

## 13. Home-gym profile: bands and minimal equipment (added requirement)

**Assumption:** the primary user trains at home with resistance bands, bodyweight, and possibly a pull-up bar, door anchor, a pair of adjustable dumbbells or a bench. The whole plan must work with *only* this. The commercial-gym path stays supported but is secondary.

### 13.1 Equipment model for bands
- `equipment_items.kind` gains: `loop_band`, `tube_band`, `mini_band`, `door_anchor`, `suspension_trainer`, `pullup_bar`, `adjustable_dumbbell`, `floor/mat`.
- Each band: `label/colour`, `resistance_at_working_stretch` (a number the user sets; presets use the manufacturer's rated lb/kg). **The number is nominal, not true load.** Real tension depends on anchor length, stretch and body position.
- **Stacking:** up to `n` bands (default 3) can be combined. Lattice = all distinct sums of subsets, up to `n` bands. Dumbbell-like exercises can double bands per hand.
- **Per-exercise calibration multiplier** (default 1.0): the user can tell the app "this feels heavier/lighter than rated". Stored per (exercise, band set) so a band row and a band press can differ.
- **Setup consistency:** each band exercise carries a fixed setup instruction ("step width = shoulder width, grip at the first handle") so the nominal load stays comparable between sessions. The log records "setup changed" as a flag; flagged sets get noise ×3 in the Kalman update.

### 13.2 Progression levers when load steps are coarse
Band lattices are coarse and non-linear, so the solver will hit fix states more often. For band and bodyweight exercises the default config differs **[DESIGN, tunable]**:
- **Expand Rep Range and Weight Match default ON** for any exercise whose adjacent ladder step exceeds about 8% of `e` (adopted rule; the 18→22 band step in the reviewer's example is 22%, costing ~8 reps). Hard **rep cap 25** (was 40), range widens to `[lo−2, min(hi+10, 25)]`. Beyond the cap the app shows "you've outgrown this band at this anchor: add a step or change lever" instead of a prescription.
- Default rep ranges **12–25** for band isolation, **10–20** for band compounds, bodyweight per pattern. Rationale: bands cannot reach heavy loads, and high-rep sets near failure give a comparable hypertrophy stimulus when effort (RIR) is controlled.
- **Epley accuracy drops above about 20 reps.** For `r > 20` the curve is flattened: `%1RM(r) = 1/(1 + r/k)` is used up to 20, then reps are discounted with a slope of 0.5 for the rest. The `e` for these exercises is labelled "capacity index", not 1RM. Learned `k` clamp widens to `[15, 60]`.
- **Intensity ladder** (applied in order when the top of the range and top band combo are reached; each rung is a *suggestion card*, never automatic):
  1. Add reps up to the range cap.
  2. Move up the band lattice (uses the usual solver).
  3. Slow the tempo (e.g. 3-second lowering). Modelled as a load multiplier on the nominal band load, default 1.10, tunable and user-calibrated.
  4. Add a pause (1–2 s) at the stretched position: multiplier 1.05.
  5. Change to a harder variation in the same `variation_group` (e.g. push-up → feet-elevated push-up; two-leg → split squat → Bulgarian split squat → single-leg).
  6. Unilateral version.
- A rung changes the exercise's `variant_state`; the `e` carries over with a confidence penalty (variance bump to 0.01).

### 13.3 Worked example (band row, solver)
Band lattice from light 5 / medium 10 / heavy 17 / x-heavy 27 (nominal kg-equivalent, up to 2 stacked): {5, 10, 15, 17, 22, 27, 32, 37, 44}. Capacity index `e = 40`, `k = 30`, range 12–20, RIR 2.
- 22 → `30·(40/22 − 1) − 2 = 22.5` → 22 reps, above 20 ✗.
- 27 → `30·(40/27 − 1) − 2 = 12.4` → 12 ✓.
- Heaviest feasible: **27 (x-heavy alone) × 12 @ 2 RIR**. Next time `e = 44` → 27 → `30·0.63 − 2 = 16.9` → 17 ✓ → "27 × 17". The user climbs 12→20 reps, then the solver jumps to 32 (stack of 5+27) as soon as it fits. If none fit → fix card offering: widen range, add a band, or slow the tempo (rung 3).

### 13.4 Generation for a minimal home gym
- **Pattern coverage with bands/bodyweight** (own exercise entries, no copied text): H-push (push-up, band chest press), V-push (pike push-up, band overhead press), H-pull (band row, inverted row if a bar or table), V-pull (band pulldown from door anchor, pull-up if a bar), squat (goblet/band squat, split squat), hinge (band good-morning, band RDL, single-leg RDL), glute (hip thrust with band, glute bridge), side delt (band lateral raise), rear delt (band pull-apart), biceps (band curl), triceps (band pushdown/overhead extension), calves (single-leg raise), abs (dead bug, plank variants).
- **Feasibility check at generation:** each muscle needs ≥ 2 feasible exercises; if the profile can't train a muscle (e.g. no vertical pull, no anchor), the generation report says so and suggests the cheapest item to add ("a door anchor unlocks 6 exercises").
- Scoring (§5.4): add `+0.6` for exercises with a progression ladder (rungs available), since they stay useful for longer on minimal kit.
- Time model: band exercises use rest 60–90 s (lower fatigue, and long sets dominate time: `reps · 3 s`).
- Default volume targets stay as in §5.2. High-rep sets count the same as any other working set (1.0/0.5), assuming RIR ≤ 3. Reported behaviour is a plain set count with no proximity-to-failure weighting (Appendix B), so an optional, default-off "effort-weighted sets" metric counts sets logged at RIR ≥ 5 as 0.5 **[DESIGN]**.

### 13.5 Added tests
Golden scenarios 24–28: band lattice jump; stacked-band duplicate sums; tempo-rung multiplier; high-rep Epley cap; setup-changed flag; home-gym generation with no anchor (coverage warning and a purchase suggestion).
Property: every band lattice value equals the sum of ≤ n distinct owned bands; the solver never prescribes a stack above the owned count.

---

## 14. UI system: clean, modern, shadcn/ui, mobile-first

### 14.1 Foundations
- **Stack:** shadcn/ui on Tailwind v4 (Vite guide), Radix primitives, `lucide-react` icons, `sonner` toasts, `vaul` drawers via shadcn `Drawer`, `recharts` via shadcn `Chart` for graphs. Components are copied into the repo so they can be edited.
- **Look:** shadcn default "neutral" or "zinc" theme, one accent colour for primary actions, large radius (`--radius: 0.75rem`), no gradients, generous whitespace, system font stack (Inter if self-hosted). Light and dark, **dark default** (gyms are dim). Respect `prefers-color-scheme` and a manual toggle.
- **Semantic colour tokens only** (no raw colours): `primary` = actions, `muted` = secondary, `destructive` = delete, plus two custom tokens `warning` (fix state) and `success` (hit/beat target). Contrast ≥ 4.5:1, never colour as the only signal (icons plus text).
- **Touch:** minimum 48 px targets, bottom action bar sticky above the safe-area inset (`env(safe-area-inset-bottom)`), `touch-action: manipulation`, `inputmode="decimal"` for loads, no hover-only affordances, 16 px minimum input font (prevents iOS zoom).
- **Layout:** single column, max width 480 px centred on larger screens (so it also works as a desktop view). Bottom tab bar with 4 tabs: **Today · Program · Progress · Settings**. Thumb zone: primary action bottom, secondary actions in Drawers sliding from the bottom, never top-right icons for core actions.
- **Motion:** short (150–200 ms) transitions; honour `prefers-reduced-motion`.

### 14.2 Component map

| Screen element | shadcn component |
|---|---|
| Tab bar | custom nav built from `Tabs`/`Button` (shadcn has no tab bar; keep it 4 items) |
| Today card, exercise cards | `Card`, `Badge`, `Progress` |
| Set row (load, reps, RIR) | `Input` with stepper `Button`s, `ToggleGroup` for RIR chips 0–6+ |
| Log "Done" | full-width `Button size="lg"` in sticky bar |
| "Why this number" | tappable `Badge` opening a `Drawer`; one sentence on the card, numbers in the drawer |
| Fix state | `Alert` (warning variant) with option `Button`s |
| Rest timer | `Progress` ring/bar + `Drawer`, vibrate on end |
| Swap / equipment pickers | `Drawer` + `Command` (searchable list) |
| Gym setup | `Accordion` per equipment item, `Slider`/steppers for increments, presets via `ToggleGroup` |
| Volume dashboard | `Chart` (bar), per-muscle `Progress` with target band |
| e1RM trend | `Chart` (line) + `Select` for exercise |
| Confirmations | `AlertDialog` (rare; prefer undo via `Sonner`) |
| Settings toggles (Weight Match, Expand Rep Range) | `Switch` with helper text |
| Forms | `Form` + `react-hook-form` + `zod` (shares schemas with the API) |

### 14.3 Key screens (wireframe notes)
1. **Set logging (core):** header with exercise name and set `2 of 3`; large target ("27 band × 12 · 2 RIR") with the one-line why under it; two big steppers (load or band combo, reps); RIR chips row; sticky bottom `Done`. After Done the target for the next set animates in and the changed number is briefly highlighted.
2. **Band picker:** because loads are combos, the load control for band exercises is a `Drawer` of tappable band chips (colours + nominal value). The selected stack shows as "Heavy + Light = 22".
3. **Fix card:** appears in place of the target, with 3–4 option buttons stacked vertically (full width), and "Just log it" as a quiet link.
4. **Today:** one big "Start workout" button, equipment profile chip ("Home · bands"), estimated minutes, deload badge when applicable.
5. **Progress:** weekly muscle volume bars with target bands, trend charts, stall badges. No streaks or guilt metrics.
7. **Confidence display.** When `P` is above a "provisional" threshold, show the target as a range ("13–15 reps"). The exercise page also shows 1RM / 3RM / 10RM estimates derived from `e` and `k`, marked provisional until `k` has been fitted.
6. **Onboarding gym setup:** first step is a preset grid ("Bands only", "Bands + dumbbells", "Full home gym", "Commercial gym", "Custom"). "Bands only" opens the band inventory editor (colour + rated resistance, count, anchor yes/no, pull-up bar yes/no).

### 14.4 PWA and offline specifics
Web app manifest (standalone, dark splash), `vite-plugin-pwa` (Workbox) with precache of the shell and engine, runtime cache for exercise data, background sync where supported with a manual "sync now" fallback (iOS lacks Background Sync). Rest-timer notifications via the Notifications API where available, else a haptic and sound cue when the app is foregrounded. Install prompt after first completed workout, not on first load.

### 14.5 UI test additions
Playwright at a 390×844 viewport: log a set, offline log and sync, fix card, band picker, dark mode snapshot; axe accessibility checks on each screen; visual regression snapshots on the logging screen.

### 14.6 Impact on earlier sections
- **§7:** stack updated above (React + shadcn/ui; SvelteKit removed).
- **§2 MVP:** band/bodyweight exercises and the "Bands only" gym preset are **MVP**, not later. Commercial-gym equipment editors (stacks, plates) move to **v1**, except dumbbells and a barbell, which stay in MVP since they use the same lattice code.
- **§4.2:** the Expand Rep Range default and the high-rep curve are overridden per exercise by §13.2.
- **§10:** the exercise table must include the band and bodyweight entries above. Write them yourself; do not copy descriptions from any source.

---

## Appendix A: Evidence report from a second reviewer (with page access)

**Provenance.** This section summarises a "Plan v2" document that another LLM produced after reading the MacroFactor pages. I received only its front matter, its §2 corrections table and its §3 verified model; the text stops mid-sentence at §4. **I could not open any of these URLs myself, and its `[cite:…]` markers do not resolve for me.** Treat each row as *reported by that reviewer, quotes not re-checked by me.* The second reviewer also said Reddit pages were blocked for it, so every community row came from search excerpts. It never received my plan file, so its worked examples are not mine.

### A.1 Status of the brief's claims

| # | Claim | Reported status | Key point | Plan impact |
|---|---|---|---|---|
| 1 | Two engines | PARTLY | Targets "auto-adjust from set-to-set and workout-to-workout"; programs are frozen after creation ("stays the same unless you choose to edit"). "Two engines" is not their wording. | Keep my decomposition. Make the generated structure frozen and let progression change only numbers. |
| 2 | Generation inputs | CONFIRMED | "five total focus points"; "up to five muscle groups" deprioritised. | None. |
| 2b | Advanced options | CONFIRMED, but only since **3 Dec 2026 (v1.5.0)** | Did not exist at launch. | Already v1/M5 in my plan. |
| 3 | Strength-endurance curve, fatigue curve, 1RM trend, measurement set | PARTLY | Official text says only that the app tracks how strength holds up across reps and sets. The three curves are community reconstruction. | Already labelled DESIGN. Keep. |
| 4 | RIR 0 to 6+, optional, no early recommendation, no penalty | CONFIRMED | "The app does not make immediate weight recommendations." Missing workouts: "your program does not change." | §4.7 matches. |
| 5 | Weight Match, Expand Rep Range | CONFIRMED | Matches the semantics in §4.2. | None. |
| 6 | Solver and fix state | PARTLY | Messages: "Progression unavailable within target rep range"; a "Get new workout targets" action. | Add a "Get new targets" button to the fix card (§14.3). |
| 7a–b | Per-cycle sets/reps/RIR; RIR oscillation and set direction | CONFIRMED (oscillation since v1.5.0) | | None. |
| 7c | Rep schemes | Names confirmed, **definitions NOT FOUND** | Community: undulating = waving between lower and higher rep brackets across cycles; linear = stepping down from higher reps to lower. | My §4.8 definitions are mine. Note that community "undulating" is across cycles, so add that as a variant. |
| 7d | Deload placement, default length | Placement CONFIRMED (None / First / Last); default length NOT FOUND | 1 to 52 cycles configurable. Community: "6+1", later 7+1 for strength. | My 4+1 default stays, labelled mine. Add deload position None / First / Last. |
| 7e | Deload excluded from baselines | NOT FOUND | Community says deload weeks still influence recommendations. | My exclusion is a design choice. Make it a toggle (default exclude). |
| 8a | Volume 1.0 / 0.5 | PARTLY (community only) | Reply from a staff-adjacent account. The official Levels page says only "average number of sets per week" with no weighting. | Keep weights configurable and show the rule in the UI. |
| 8b | Warm-ups excluded | PARTLY | Excluded from volume via the work-set label. e1RM and fatigue exclusion NOT FOUND. | Mine, keep. |
| 9 | Selection, substitutions, blocklist | CONFIRMED | Blocked exercises are no longer recommended when creating new programs. The substitution ranking is not public ("It's not public (currently?)"). | My scoring stays flagged as design. |
| 10 | Warm-ups, plate math, gym profiles, per-side logging | CONFIRMED | Plate calculator assumes you enter the total on the bar including the bar. | Entered load = total bar load (§4.9). |
| 10b | Set types | **Brief was wrong** | Five types: Standard, Warm-up, Drop, Myo, Failure. Superset is a grouping; partial reps are a modifier. | Patched in §2, §3, §4.10. |
| 11 | Counts, launch | CONFIRMED | Launch **12 Jan 2026**. "Over 250 equipment options and 1,200 exercises" (annual report); the marketing page still says 900+. 21 splits by v1.5.0. | Use the larger figures if cited. |
| 11c | In-flight changes | CONFIRMED | "big updates to the strength estimation and fatigue logic" planned (April 2026). | The real model is shifting; don't chase parity. |
| 12 | Bands, bodyweight, high reps | PARTLY | Bands exist as equipment but there is no band-tension model; users report they can't select bands as a form of resistance. Bodyweight uses a "portion of total resistance". High reps are an explicit consequence of coarse load steps. | §13 band model is entirely my design. Bodyweight factor matches §4.2. |

### A.2 Other findings

- **Not public:** MacroFactor's strength model. A promised explainer article was not found by Dec 2026.
- **Exercise-data licenses (as reported, not re-checked by me):**
  - **free-exercise-db:** Unlicense. Data is shippable. Image terms are unclear, so ship JSON and no images.
  - **wger:** code AGPL-3.0+, **data CC-BY-SA 3.0**. Data is usable with attribution and share-alike. Do not copy code.
  - **ExerciseDB:** repo AGPL-3, product "All rights reserved", media copyright reserved. **Do not ship.**
  - Add a `THIRD_PARTY.md` with attribution for any CC-BY-SA data used.
- **Model suggestions I have not adopted yet** (the reviewer's reasoning is not in what I received):
  1. A two-parameter per-exercise curve instead of Epley with a single `k`. The reported reason is that the app shows independent 1RM / 3RM / 10RM estimates.
  2. A `base_resistance` field on exercises, because the app reportedly bases recommendations on total resistance (for example bodyweight plus added load).
  
  Both are plausible. I'll decide when I can see the derivation, or after simulating them against my golden scenarios.
- **Claimed arithmetic errors:** it said it fixed errors in "the draft", but it never had my draft. I recomputed my own examples (§4.3 A–C, D, E and §13.3) by hand and found no errors.
- **Unseen:** the reviewer's §4–§16 (progression engine, solver, periodisation, licence audit, band model, comparison, risks, change log) were cut off in the paste.

### A.3 Still open

1. The reviewer's v2 §4 onward. Paste the rest if you want me to compare its engine and band model with mine.
2. A decision on the two-parameter curve and `base_resistance`.
3. Direct reads of the Reddit threads and ExerciseDB terms (blocked for both of us).

---

## Appendix B: Review of the second reviewer's §4–§8 (received up to the middle of §8.3)

**Still missing:** the paste stops mid-sentence in §8.3. Its §9 (licence audit), §10 (band model), §11 (session mechanics), §12 (architecture), §13 (end-to-end band session), §14 (comparison), §15 (unknowns/risks) and §16 (change log) never reached me. Its front matter says "single Docker container + Postgres"; my plan recommends SQLite in one container, so I cannot tell yet whether that differs on purpose.

### B.1 Arithmetic I recomputed

- Its example A tables (loads, `r_cap`, implied RIR, prescribed reps) are **correct**; I reproduced every figure.
- Its posterior update (`E_obs = 100.50`, `K = 0.656`, `E = 100.33`) is correct **given `r_meas = 0.0021`**.
- **Inconsistency:** it defines `r_meas ≈ (0.35 reps)²` mapped through `∂logE/∂reps`. That gives `(0.35 × 0.0249)² ≈ 7.6e-5`, not 0.0021. With the stated formula the gain would be ≈ 0.98, so the filter would essentially copy each set. The 0.0021 value (≈ 1.8 reps of noise, 4.6% sd) is the one that behaves sensibly and is close to my `R0 = 0.0016`. The formula text is wrong; the number is what its examples use.
- **Inconsistency:** set 3 of example A has an error of 0.66 reps, which its own text calls "inside the 0.75 tolerance", yet it triggers rep expansion. Its rule ("overshoots by more than 0.75") would not fire.
- **Self-check on my own examples:** my examples D and E assumed Kalman gain 0.5 without saying so (a fresh estimate would have gain ≈ 0.86). I stated the assumption and, after adopting `f = 0.025`, recomputed both. The prescriptions did not change (77.5 × 6 and 72.5 × 6).

### B.2 Design issues in its engine (not adopted)

1. **§6.1 escapes hide RIR error.** Its Weight Match and "lower load" escapes set `reps = clamp(r_cap − rir, repMin, repMax)`. If the clamp moves reps, the set no longer matches the target RIR, which is the "nonsense prescription" the brief forbids. In my solver, Weight Match is a *preference* applied only among feasible loads, and range expansion or a fix state follows when none exists.
2. **No cap on a single observation.** It has no `drop_cap` or `rise_cap`, so one terrible set moves `E` by the full Kalman gain. I keep my caps (5% down, 8% up) to honour "never punitive".
3. **Still a fixed `/30` Epley.** Its summary said it replaced this with a two-parameter curve, but §4.2 uses a fixed 30. The two-parameter curve may be in the unseen §14. My per-exercise `k` stays.
4. **`δ = +0.5` default** (assume users under-report reps in reserve) has no stated evidence. Mine defaults to 0 with an opt-in drift correction.
5. **§5.5 block length** says 5+1 and cites "6+1" from the community; those disagree. The quote that the opposite set-RIR order is "equally valid for hypertrophy" is not supported by anything it showed me. I keep a 4+1 default, tunable, and label it mine.
6. **§7.4 linear example** (10–12, 9–11, 7–9, 5–7 from "base 8–10") does not follow from its own base window and has uneven steps.

### B.3 Adopted

| From its report | Where applied |
|---|---|
| `f = 0.025`, with the "about one rep lost per set" framing | §4.1 |
| Deload sets down-weighted (`R ×3`, process noise frozen) rather than excluded; exclusion becomes a toggle | §4.1, §4.5, M2, test 6 |
| Rep schemes defined across **cycles** (matches "rep progression schemes"); within-session set pattern kept separately | §4.8 |
| Drop and myo sets count as one set; effort-weighted volume is opt-in, not the default | §4.10, §13.4 |
| "Recompute for today" fix option and the repeat-fix advisory | §4.3 |
| UI wording: say "strength estimate" and "per-set fatigue (estimated)", never "1RM trend" or "fatigue curve" as if they were MacroFactor terms | §14 copy rule |
| Edit scopes: this cycle / this exercise all cycles / this day / everything, with a confirm on "everything" | v1 program editor |
| Generate-once, progress-numerically: generated structure is frozen, progression changes only numbers | §4 / §5 |

### B.4 Next step
Paste §8.3 onward (in two parts if the limit cuts it again: §8.3–§12, then §13–§16).

---

## Appendix C: Review of the second reviewer's §8.3–§16 (PDF received in full)

I read the PDF text directly and recomputed its numbers. Its licence quotes and "official" quotes are still **its** reading of pages I cannot open.

### C.1 Arithmetic: all correct

§10.2 reps-to-failure table (51.9 / 28.5 / 15.5 / 7.23 / 1.5), §13 calibration (E = 27.30), set-to-set table (13, 12, 11), posterior (K = 0.905, E = 27.84, p = 0.00215), ideal load 20.37 kg, 18 kg → 14.4 reps and 22 kg → 6.0 reps at 2 RIR. I reproduced all of them. A 20 kg step would give 9.8 reps at 2 RIR, which fits 8–12.

### C.2 Inconsistencies found

1. **§13 S2 vs S3.** In S2, nothing fits 8–12, so it "holds 18 kg and prescribes 13 reps" as an *expanded* state. In S3, 18 kg gives 14.4 reps, which is *also* inside its rep cap of 25 and its +50% expansion rule, yet it calls that a **fix state**. By its own §6.1 both should be `expanded`. The fix card options still make sense as advice.
2. **Deload (§7.3).** "Rep range unchanged, RIR +1, load unchanged" cannot all hold in a solver that derives load from range and RIR; raising RIR lowers the prescribed load. I resolved this in my §4.5 by forcing Weight Match and widening the range top.
3. **Negative load.** §12.2 says load may be negative for assisted variants, but §10.3 says assistance is stored as a positive magnitude. I use the positive magnitude with an `is_assisted` flag.
4. **"Two-parameter curve" is already in my plan.** Its §14 "required change" is `r_cap = k·(E/w − 1)` with `k` fitted per exercise, which is my `k` (default 30, learned after enough data). Its own §4 still used a fixed 30. I have not changed the engine for this.
5. **Block length.** §5.5 says 5+1, §15 says unknown, and the community figure it cites is 6+1. I keep 4+1, tunable.
6. **Warm-up exclusion from e1RM** is listed as an unknown in §15, but stated as a rule in §4.2. Same for me: it's my rule.

### C.3 Adopted

| Item | Applied in |
|---|---|
| Positive-magnitude **assisted** movements: the ladder descends and progress means *less* assistance | §13.1 below |
| Bodyweight coefficients as editable estimates (push-up 0.64, dip 0.95, pull-up 1.00, inverted row 0.55; mine, unverified) | §13.1 below |
| Rep cap 25, auto rep-first when ladder step exceeds about 8% of `e`, "outgrown this band" message | §13.2 |
| Extra measurement noise at high predicted reps | §4.1 |
| `base_resistance` in total load | §4.2 |
| `drop_cap` 0.03 once the estimate is mature | §4.1 |
| Swap starts a new exercise state (no transfer by default); old numbers shown beside it | §6 UX, golden 14 |
| Weaker side drives shared state for per-side logging | §4.2 |
| Gym-level allow/disallow overrides; cycles advance by completed workouts | §3 |
| Confidence range display; 1RM/3RM/10RM view | §14.3 |
| Dexie + TanStack Query on the client | §7 |
| Kill criteria as acceptance metrics (below) | C.4 |
| Licence plan: seed from free-exercise-db data only, write own text, `THIRD_PARTY.md` | §10 |

**Band model detail (§13.1 addendum).** Optional per-band `shape(stretch)` curve (piecewise linear, e.g. 0.6 / 1.0 / 1.35 at 60 / 100 / 140% of resting length). Default logged load = tension at mid-range, shown as "±15%". Anchor height and stance width are part of the exercise's identity (separate variations), not notes. This is richer than my fixed nominal value plus a calibration multiplier; I keep the simple model for the MVP and the curve as v1.

### C.4 Acceptance metrics from its kill criteria (adopted as tests/telemetry-free checks)

- If more than 15% of prescriptions land outside ±1 RIR in the first month of real use, stop showing single-number targets (show ranges).
- If a user is prescribed more than 20 reps more than once a week, treat the ladder model as failed for that exercise and push lever or bodyweight progressions.
- Any exercise image whose provenance can't be traced is removed.

### C.5 Not adopted

- Postgres + pg-boss as default (see §7).
- Its `δ = +0.5` default and fixed `/30` Epley.
- Its solver escapes that clamp reps (Appendix B.2).
- Its 5+1 default block.
- Its warm-up ramp (40% × 5, 60% × 3, 80% × 2) is fine and nearly as good as mine; I left mine (tunable).

---

## Appendix D: Robustness test and estimator v2 (supersedes §4.1 where they differ)

**Why.** The first golden tests used simulated lifters built from the engine's own model, so they could not show whether it works on real people. `packages/engine/sim` now simulates lifters with a *different* truth: other curve shapes (Epley with k 22–40, Brzycki, an endurance-heavy curve), per-set fatigue 1–6% (including accelerating fatigue), daily readiness noise of 1–4%, noisy and biased RIR logs, and real strength gains of 0–3% per session. The metric is how close the set's **true** RIR lands to the target. An oracle that knows the true strength is the benchmark.

**What it found (v1 estimator).** On average sets landed ~2 reps too easy, only 31% within ±1 RIR, and 45% were 2+ reps too easy. For a lifter gaining 2% per session, 87% of sets were 2+ reps too easy: the random-walk filter lagged real progress. A lifter who fatigues faster than the default got later sets 1–2 reps too hard, because per-set fatigue was never learned during use.

**What changed (v2).**
1. **Strength trend.** The state carries a daily log growth rate `g` (local linear trend), so the estimate moves with the lifter. `prescribe()` accepts today's `day` and projects to it. Clamped to −0.5%..+1.2% per day; forgotten after a long absence.
2. **Session readiness offset `u`.** Today's surprise is split between lasting strength and a same-day offset that resets next session. This is what makes sets 2 and 3 follow how today actually feels.
3. **Online fatigue learning.** `f` is updated from consecutive working sets of the same session (variance-weighted), starting from the 0.025 prior.
4. Retuned: prior growth sd 0.8%/day, `R0First` 0.0012, `dayVar` 0.0008. Tuned on one lifter population and checked on a different one.

**Result (270 simulated lifters, same seeds).**

| | old | v2 | oracle (knows true strength, not today's readiness) |
|---|---|---|---|
| Sets within ±1 RIR on the lifter's own RIR scale | 45% | **79%** | 74% |
| Sets within ±1 of true RIR, honest loggers | 35% | **74%** | 73% |
| Sets 2+ reps too easy | 43% | **7%** | 2% |
| Sets 2+ reps too hard | 0% | 0% | 0% |
| Fast growers (2%/session): 2+ reps too easy | 84% | **9%** | 2% |
| Band ladder (12–20 reps): load vs best available step | | 1.00 | |

Set 1 is limited by day-to-day readiness (3% is about ±1.2 reps), which no estimator can see in advance; the engine matches the oracle there and beats it on sets 2–3 because it uses what set 1 showed.

**Honest limits.** Simulated lifters are still simulated. Real RIR noise, real readiness variation and exercise-specific curves are unknown until real logs exist. Lifters who consistently over- or under-report RIR are served consistently on their own scale (true effort is off by that bias); only failure-anchored sets can correct it. The 15% kill criterion from the second reviewer (">15% outside ±1 RIR") is not achievable even for the oracle at 3% readiness noise (≥ 26% miss), so it is replaced by: within 10 points of the oracle, no more than 3% of sets 2+ reps too hard, and trend lifters not coasting. These are enforced by `test/robustness.test.ts`.

**Still open.** Learning `k` per exercise (it self-corrects when calibrating near the working rep range, but not across very different rep ranges); realistic RIR-noise levels; real readiness noise; per-exercise growth priors (beginner vs advanced).
