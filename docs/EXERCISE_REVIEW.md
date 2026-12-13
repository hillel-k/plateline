# Exercise bank review (exercises.seed.ts, 95 entries)

Scope: rounded shoulders / thoracic kyphosis, hypertrophy, home kit (bands, bodyweight, adjustable dumbbells, pull-up bar, door anchor, optional bench). No source edited. Labels: fix-now / consider / fine. Biomechanics claims are general exercise-science knowledge; uncertain ones are marked (uncertain). No medical claims. EVIDENCE.md says posture benefits are weak-evidence, so these are "plausible and sensible" calls, not proven ones.

## 0. How the generator shapes the findings

- Slot pick order is: fewest uses this week, then `rank` (compound before isolation, loadable before bodyweight), then alphabetical name. `rank` is only a tiebreak. Once the compounds in a pattern have each been used once, an unused isolation outranks a used compound. Example: bands + bodyweight, 3 full-body days. Day 3 `h_push` becomes `band_chest_fly`; `v_pull` can become `band_straight_arm_pulldown`.
- Alphabetical order puts "Band external rotation" first among the equal-rank rear-delt picks, so it is the day-1 `rear_delt` choice whenever a door anchor exists.
- File order inside a progressionGroup is not read by the generator (only used for the one-per-workout rule). Order still matters for any progression UI.

## 1. fix-now

1. **pull_up group order.** File order is pull_up, chin_up, assisted_pull_up. Easiest-first means assisted_pull_up, chin_up, pull_up. Fix: move `assisted_pull_up` to the first line of the group, `chin_up` second (chin-up is usually easier because of more biceps help).
2. **push_up group order.** File order is push_up (0.64), feet_elevated (0.74), incline (0.50, defined later). Fix: move `incline_push_up` above `push_up`; order incline, push_up, feet_elevated.
3. **scap_push_up cue is anatomically misleading.** "...push the floor away and round the upper back slightly" teaches thoracic flexion, which is the wrong direction for this user. Scapular protraction happens at the shoulder blade, not by bending the spine. Fix: `'Arms straight. Sink the chest between the shoulder blades, then push the floor away and spread the blades wide. Keep ribs down and the spine still.'`
4. **band_external_rotation (and db_side_lying_external_rotation) sit in `rear_delt`.** They are rotator-cuff isolation with tiny loads, not a rear-delt builder, and the first one is the alphabetical day-1 pick. Fix: set `pattern: 'cuff'` on both (new pattern; add `['cuff']` to POSTURE_SLOTS for lower days or as an optional finisher). Also remove `S('upper_back')` from both (side-lying/standing ER barely trains it). The rear_delts primary is a stand-in because no cuff muscle exists (consider adding `rotator_cuff` to the muscle list).
5. **band_good_morning / db_good_morning are `back_ext` and hijack that slot.** Both are loaded compounds (rank 0), so the posture `back_ext` slot always picks a good morning over prone_cobra / back_extension_floor, i.e. a second hinge instead of upper-back/spinal extensor work, and it duplicates the RDL day. Fix: `pattern: 'hinge'` on both (keep muscles). Leaves `back_ext` for back_extension_floor and prone_cobra.
6. **Isolations that win main slots (see section 0).** Fix: `band_chest_fly`, `db_chest_fly` -> `pattern: 'chest_iso'`; `band_straight_arm_pulldown`, `db_pullover` -> `pattern: 'lat_iso'`. Neither pattern is in SLOTS; add them to the `upper` slot list as an optional accessory if wanted. Also removes extra chest-biased work from the main push slot.
7. **bird_dog muscles.** Abs listed as the only primary. Bird dog mainly loads the back extensors/glutes with trunk stabilisation (uncertain on abs share). Fix: `muscles: [P('lower_back'), S('abs'), S('glutes')]`. Credits volume to the right place.

## 2. consider

**Muscles**
- `prone_t_raise`: cue says "thumbs up". Thumbs-up (external rotation) horizontal abduction tends to shift work from rear delts toward mid/lower trap (EMG-based, uncertain). Fix: `[P('upper_back'), S('rear_delts'), S('lower_traps')]`, or change cue to palms down for rear delts.
- Rows (`band_row`, `band_single_arm_row`, `inverted_row`, `suspension_row`, `db_chest_supported_row`, `barbell_row`): lats listed primary alongside upper_back. For a posture goal, volume accounting is cleaner with `S('lats')` on the chest-supported and inverted variants (elbows-flared, scapular emphasis). Keep P on `db_row`.
- `band_straight_arm_pulldown`: serratus secondary is a weak guess (uncertain). Fix: `S('triceps')` instead.
- `pike_push_up`: add `S('side_delts')` to match the other overhead presses.
- `reverse_lunge`, `step_up`: add `S('adductors')` for parity with split squats (minor).
- `db_hammer_curl`: brachialis/brachioradialis have no muscle name; leave biceps P (fine).

**Equipment / requires**
- `band_hip_thrust` has no `requires`. Without a bench it is a banded glute bridge. Fix: `requires: ['bench']` or rename to "Band glute bridge" and keep it benchless.
- Incline movements (`db_incline_press`, `db_incline_curl`, `db_incline_y_raise`) need an adjustable bench, but only `bench` exists. Fix: add enabler `incline_bench` and require it on these three, or accept the ambiguity.
- A bench user cannot satisfy `step_or_box` (feet_elevated, incline_push_up, step_up, rear_foot_split_squat). Fix in catalog: `SUBSTITUTES.step_or_box = ['bench']` (resolveExercise currently only applies SUBSTITUTES to loadSource, so a small code change would be needed).
- `assisted_pull_up` needs the separate `assist_band` kind; someone with only loop bands cannot use it. Consider mapping assist_band to loop_band or adding a negative pull-up (section 4).
- `single_leg_calf_raise` and `db_calf_raise` are better with a heel-drop (step); evidence note favours stretched positions. Add `requires: ['step_or_box']` only if you accept losing them for step-less users; otherwise add a cue "lower heel below the toes if you have a step".
- `band_row`/`band_chest_press` need no anchor (feet or back wrap). Fine, but the cue/UI should say so.

**bwCoef and load tracking**
- `prone_y_raise` 0.06, `prone_t_raise` 0.06, `prone_w_raise` 0.05, `dead_bug` 0.3, `bird_dog` 0.2: these are not meaningful loads. Two arms are roughly 10 percent of body mass (approximate, uncertain) and lever length changes it, so a computed "kg" jitters with bodyweight and misleads progression. Fix: track reps/tempo/hold only; progress to `db_incline_y_raise` or `band_y_raise` when 20 reps are easy. Engine note: `bwCoef || 1` in resolveExercise means you cannot set 0 to mean "do not track"; a `trackLoad: false` flag would be cleaner.
- `bodyweight_squat` 0.65 vs `split_squat` 0.8: ordering is monotone and plausible (uncertain absolute values). `push_up` 0.64 and `feet_elevated` 0.74 match commonly cited values. `single_leg_calf_raise` 1.0 fine. `glute_bridge` 0.5 vs `single_leg_glute_bridge` 0.65: plausible.

**Redundancy and groups**
- `glute_bridge` -> `single_leg_glute_bridge`: add `progressionGroup: 'glute_bridge'` (bridge first).
- `single_leg_rdl_bw` -> `db_single_leg_rdl`: shared group `'sl_rdl'`.
- `inverted_row` and `suspension_row`: shared group `'inv_row'` (same movement, different kit).
- `close_grip_push_up` (pattern `triceps`): can land with push_up in one day, two push-up variants. Fix: `progressionGroup: 'push_up'`, or move to h_push-adjacent exclusion.
- `db_split_squat` has no group; it can pair with `split_squat` in a lower workout. Fix: `progressionGroup: 'squat_bw'` appended after rear_foot_split_squat, or a separate `'split_squat'` group (split_squat, rear_foot, db_split_squat).
- Four band rear-delt/mid-trap drills (`band_pull_apart`, `band_reverse_fly`, `band_w_pull`, `band_face_pull`) are near-identical in muscles. Keep face pull and pull-apart; consider dropping or grouping `band_reverse_fly`/`band_w_pull`.
- `band_row` vs `band_single_arm_row`: nearly the same; keep, but group them (`'band_row'`).

**Patterns / slots**
- `close_grip_push_up` `triceps` pattern: compound rank beats isolation triceps, so it will usually be the triceps pick. That is acceptable but adds chest/front-delt push for a user who should push less; prefer `band_overhead_triceps` / `db_overhead_triceps` (stretched position, per EVIDENCE). Fix: `pattern: 'h_push'` or add to a group.
- `hanging_knee_raise`, `dead_bug`, `bird_dog`, `band_pallof_press` all `core`; fine, but `dead_bug`/`bird_dog` are motor-control drills and `unilateral` should be true for `dead_bug` (alternating).
- `band_overhead_press`, `db_shoulder_press`, `pike_push_up`: overhead pressing needs thoracic extension and shoulder flexion; with kyphosis people often substitute lumbar extension (general knowledge). Cues exist for two; add one to `pike_push_up`: `'Ribs down, push the floor away, head between the arms.'`.

**Cues missing (fall back to nothing or a pattern cue)**
- No cue: pike_push_up, bodyweight_squat, split_squat, reverse_lunge, step_up, rear_foot_split_squat, single_leg_rdl_bw, db_single_leg_rdl, glute_bridge (and single-leg), dead_bug, bird_dog, hanging_knee_raise, band_pallof_press, band_overhead_triceps, curls. Add short cues at least for hinge/single-leg (`'Hips back, spine long, hips level.'`), dead_bug (`'Low back stays flat, move slowly.'`), bird_dog (`'Hips level, do not arch the lower back.'`).
- `back_extension_floor`: add "stop at neutral, do not crank the lower back" to limit lumbar hyperextension.
- "Chest up" in hinge/pull cues can induce rib flare in some people (low concern). `db_rdl`/`band_rdl`: prefer `'Hips back, ribs down, spine long.'`.

## 3. fine (checked)

- Muscles and patterns: push_up, feet_elevated_push_up, incline_push_up, pull_up, chin_up (biceps P is fair), assisted_pull_up, inverted_row, bodyweight_squat, split_squat, glute_bridge, single_leg_glute_bridge, single_leg_calf_raise, band_chest_press, band_overhead_press, band_pulldown, band_lateral_raise, band_pull_apart, band_curl, band_pushdown, band_overhead_triceps, band_squat, band_rdl, band_glute_kickback, band_face_pull (door_anchor correct), band_reverse_fly, band_y_raise, band_wall_slide, db_bench_press, db_shoulder_press, db_row, db_goblet_squat, db_rdl, db_lateral_raise, db_curl, db_incline_curl, db_hammer_curl, db_overhead_triceps, db_hip_thrust, db_calf_raise, db_chest_supported_row, db_reverse_fly, db_incline_y_raise, db_incline_press, prone_y_raise, prone_w_raise, prone_cobra, back_extension_floor, band_single_arm_row (door_anchor correct), suspension_row, suspension_face_pull, hanging_knee_raise (pullup_bar correct), band_pallof_press, back_squat, bench_press, deadlift, barbell_row, leg_press, lat_pulldown (barbell/machine items are unreachable on this kit; harmless).
- repRange: all ranges are sane (6-30 band, matches EVIDENCE 5-30). No change.
- Cues accurate: pull_up family, rows, pulldown, face pull, pull-apart, prone_y_raise ("back pockets" is correct lower-trap direction), band_y_raise, wall slide, lateral raises, pullover, straight-arm pulldown.
- Contraindication scan: no upright row, behind-neck press, dip, or loaded spinal flexion in the bank. Good mornings and RDLs carry a loaded-hinge risk if rounded; cues cover it. Chest isolations (`band_chest_fly`, `db_chest_fly`) are the only items I would demote (item 6). Pushing volume: 10 chest-dominant entries versus 3 vertical pushes and many pulls; generator slots keep pull share high, so OK.

## 4. Gaps to add (concrete)

| id | pattern | loadSource | requires | primary / secondary | note |
|---|---|---|---|---|---|
| scap_pull_up | scap | bodyweight (bwCoef 0.3, uncertain) | pullup_bar | lower_traps P; lats, serratus S | lower-trap work; rep [8,15] |
| negative_pull_up | v_pull | bodyweight (1.0) | pullup_bar | lats P; biceps, upper_back S | group pull_up, before assisted; rep [3,6] |
| db_chest_supported_reverse_fly | rear_delt | dumbbells | bench | rear_delts P; upper_back S | spine-neutral rear delt |
| db_bent_over_row | h_pull | dumbbells | none | upper_back P, lats P; biceps, rear_delts S | benchless two-arm row |
| band_serratus_punch | scap | loop_band | door_anchor | serratus P; chest S | anchored behind, 10-20 |
| band_chin_tuck_row (optional) | scap | loop_band | door_anchor | upper_back P; lower_traps S | optional |
| feet_elevated_pike_push_up | v_push | bodyweight (0.72, uncertain) | step_or_box | front_delts P; triceps, side_delts S | group `pike`, after pike_push_up |
| slider_leg_curl | hamstring_curl (new) | bodyweight (0.4, uncertain) | none (towel) | hamstrings P; glutes, calves S | only knee-flexion drill; bank has none |
| band_leg_curl | hamstring_curl | loop_band | door_anchor | hamstrings P | alternative |
| side_plank_hip_raise | core | bodyweight (0.4) | none | obliques P; abs, glutes S | unilateral, [8,15] |
| db_lying_triceps_extension | triceps | dumbbells | bench | triceps P | stretched position; optional |

Not in bank by design: neck/chin-tuck (no neck muscle in list), thoracic extension mobility (no mobility concept in the schema), bench dips (avoid: shoulder extension under load, uncertain relevance but unnecessary).

## 5. Group audit (fix-now already listed)

- push_up: order wrong (item 2). pull_up: order wrong (item 1). squat_bw: order fine (bodyweight_squat, split_squat, reverse_lunge, step_up, rear_foot_split_squat; reverse_lunge and step_up are arguably equal, fine).
- Missing groups: glute_bridge pair, sl_rdl pair, inverted row pair, band_row pair, split squat family with the DB version (section 2).
- Misuse: none (no group mixes patterns). `squat_bw` includes `bodyweight_squat`, which prevents a bodyweight squat plus a split squat in the same workout, correct.
