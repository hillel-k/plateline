/**
 * Seed exercises: names, movement patterns and muscle roles are our own classification.
 * No third-party descriptions, images or videos. Extend freely; the engine only reads this shape.
 */
import type { Exercise, ExerciseMuscle } from './catalog';

const P = (muscle: string): ExerciseMuscle => ({ muscle, role: 'primary' });
const S = (muscle: string): ExerciseMuscle => ({ muscle, role: 'secondary' });

export const SEED_EXERCISES: Exercise[] = [
  // ---- bodyweight
  { id: 'push_up', name: 'Push-up', pattern: 'h_push', mechanic: 'compound', loadSource: 'bodyweight', bwCoef: 0.64, muscles: [P('chest'), S('front_delts'), S('triceps')], repRange: [8, 20], progressionGroup: 'push_up' },
  { id: 'feet_elevated_push_up', name: 'Feet-elevated push-up', pattern: 'h_push', mechanic: 'compound', loadSource: 'bodyweight', bwCoef: 0.74, requires: ['step_or_box'], muscles: [P('chest'), S('front_delts'), S('triceps')], repRange: [8, 20], progressionGroup: 'push_up' },
  { id: 'pike_push_up', name: 'Pike push-up', pattern: 'v_push', mechanic: 'compound', loadSource: 'bodyweight', bwCoef: 0.6, muscles: [P('front_delts'), S('triceps'), S('chest')], repRange: [6, 15] },
  { id: 'pull_up', name: 'Pull-up', pattern: 'v_pull', mechanic: 'compound', loadSource: 'bodyweight', bwCoef: 1, requires: ['pullup_bar'], muscles: [P('lats'), S('biceps'), S('upper_back')], repRange: [5, 12], progressionGroup: 'pull_up' },
  { id: 'chin_up', name: 'Chin-up', pattern: 'v_pull', mechanic: 'compound', loadSource: 'bodyweight', bwCoef: 1, requires: ['pullup_bar'], muscles: [P('lats'), P('biceps'), S('upper_back')], repRange: [5, 12], progressionGroup: 'pull_up' },
  { id: 'assisted_pull_up', name: 'Band-assisted pull-up', pattern: 'v_pull', mechanic: 'compound', loadSource: 'assist_band', bwCoef: 1, requires: ['pullup_bar'], muscles: [P('lats'), S('biceps'), S('upper_back')], repRange: [5, 12], progressionGroup: 'pull_up' },
  { id: 'inverted_row', name: 'Inverted row', pattern: 'h_pull', mechanic: 'compound', loadSource: 'bodyweight', bwCoef: 0.55, requires: ['sturdy_table'], muscles: [P('upper_back'), P('lats'), S('biceps'), S('rear_delts')], repRange: [8, 15] },
  { id: 'bodyweight_squat', name: 'Bodyweight squat', pattern: 'squat', mechanic: 'compound', loadSource: 'bodyweight', bwCoef: 0.65, muscles: [P('quads'), P('glutes')], repRange: [12, 25], progressionGroup: 'squat_bw' },
  { id: 'split_squat', name: 'Split squat', pattern: 'squat', mechanic: 'compound', loadSource: 'bodyweight', bwCoef: 0.8, unilateral: true, muscles: [P('quads'), P('glutes'), S('adductors')], repRange: [8, 15], progressionGroup: 'squat_bw' },
  { id: 'single_leg_rdl_bw', name: 'Single-leg Romanian deadlift (bodyweight)', pattern: 'hinge', mechanic: 'compound', loadSource: 'bodyweight', bwCoef: 0.6, unilateral: true, muscles: [P('hamstrings'), P('glutes'), S('lower_back')], repRange: [8, 15] },
  { id: 'glute_bridge', name: 'Glute bridge', pattern: 'hip_extension', mechanic: 'isolation', loadSource: 'bodyweight', bwCoef: 0.5, muscles: [P('glutes'), S('hamstrings')], repRange: [12, 25] },
  { id: 'single_leg_calf_raise', name: 'Single-leg calf raise', pattern: 'calf', mechanic: 'isolation', loadSource: 'bodyweight', bwCoef: 1, unilateral: true, muscles: [P('calves')], repRange: [10, 25] },
  { id: 'dead_bug', name: 'Dead bug', pattern: 'core', mechanic: 'isolation', loadSource: 'bodyweight', bwCoef: 0.3, muscles: [P('abs')], repRange: [10, 20] },
  // ---- bands
  { id: 'band_chest_press', name: 'Band chest press', pattern: 'h_push', mechanic: 'compound', loadSource: 'loop_band', muscles: [P('chest'), S('front_delts'), S('triceps')], repRange: [10, 20] },
  { id: 'band_overhead_press', name: 'Band overhead press', pattern: 'v_push', mechanic: 'compound', loadSource: 'loop_band', muscles: [P('front_delts'), S('triceps'), S('side_delts')], repRange: [10, 20] },
  { id: 'band_row', name: 'Band row', pattern: 'h_pull', mechanic: 'compound', loadSource: 'loop_band', muscles: [P('upper_back'), P('lats'), S('biceps'), S('rear_delts')], repRange: [10, 20] },
  { id: 'band_pulldown', name: 'Band pulldown', pattern: 'v_pull', mechanic: 'compound', loadSource: 'loop_band', requires: ['door_anchor'], muscles: [P('lats'), S('biceps'), S('upper_back')], repRange: [10, 20] },
  { id: 'band_lateral_raise', name: 'Band lateral raise', pattern: 'side_delt', mechanic: 'isolation', loadSource: 'loop_band', muscles: [P('side_delts')], repRange: [12, 25] },
  { id: 'band_pull_apart', name: 'Band pull-apart', pattern: 'rear_delt', mechanic: 'isolation', loadSource: 'loop_band', muscles: [P('rear_delts'), S('upper_back')], repRange: [12, 25] },
  { id: 'band_curl', name: 'Band curl', pattern: 'biceps', mechanic: 'isolation', loadSource: 'loop_band', muscles: [P('biceps')], repRange: [10, 20] },
  { id: 'band_pushdown', name: 'Band triceps pushdown', pattern: 'triceps', mechanic: 'isolation', loadSource: 'loop_band', requires: ['door_anchor'], muscles: [P('triceps')], repRange: [10, 20] },
  { id: 'band_overhead_triceps', name: 'Band overhead triceps extension', pattern: 'triceps', mechanic: 'isolation', loadSource: 'loop_band', muscles: [P('triceps')], repRange: [10, 20] },
  { id: 'band_squat', name: 'Band squat', pattern: 'squat', mechanic: 'compound', loadSource: 'loop_band', muscles: [P('quads'), P('glutes')], repRange: [10, 20] },
  { id: 'band_rdl', name: 'Band Romanian deadlift', pattern: 'hinge', mechanic: 'compound', loadSource: 'loop_band', muscles: [P('hamstrings'), P('glutes'), S('lower_back')], repRange: [10, 20] },
  { id: 'band_hip_thrust', name: 'Band hip thrust', pattern: 'hip_extension', mechanic: 'compound', loadSource: 'loop_band', muscles: [P('glutes'), S('hamstrings')], repRange: [10, 20] },
  { id: 'band_face_pull', name: 'Band face pull', pattern: 'rear_delt', mechanic: 'isolation', loadSource: 'loop_band', requires: ['door_anchor'], muscles: [P('rear_delts'), S('upper_back')], repRange: [12, 25] },
  // ---- dumbbells
  { id: 'db_bench_press', name: 'Dumbbell bench press', pattern: 'h_push', mechanic: 'compound', loadSource: 'dumbbells', requires: ['bench'], muscles: [P('chest'), S('front_delts'), S('triceps')], repRange: [6, 12] },
  { id: 'db_shoulder_press', name: 'Dumbbell shoulder press', pattern: 'v_push', mechanic: 'compound', loadSource: 'dumbbells', muscles: [P('front_delts'), S('triceps'), S('side_delts')], repRange: [6, 12] },
  { id: 'db_row', name: 'One-arm dumbbell row', pattern: 'h_pull', mechanic: 'compound', loadSource: 'dumbbells', unilateral: true, muscles: [P('lats'), P('upper_back'), S('biceps'), S('rear_delts')], repRange: [8, 12] },
  { id: 'db_goblet_squat', name: 'Goblet squat', pattern: 'squat', mechanic: 'compound', loadSource: 'dumbbells', muscles: [P('quads'), P('glutes'), S('abs')], repRange: [8, 15] },
  { id: 'db_rdl', name: 'Dumbbell Romanian deadlift', pattern: 'hinge', mechanic: 'compound', loadSource: 'dumbbells', muscles: [P('hamstrings'), P('glutes'), S('lower_back')], repRange: [8, 12] },
  { id: 'db_lateral_raise', name: 'Dumbbell lateral raise', pattern: 'side_delt', mechanic: 'isolation', loadSource: 'dumbbells', muscles: [P('side_delts')], repRange: [10, 20] },
  { id: 'db_curl', name: 'Dumbbell curl', pattern: 'biceps', mechanic: 'isolation', loadSource: 'dumbbells', muscles: [P('biceps')], repRange: [8, 15] },
  // ---- barbell
  { id: 'back_squat', name: 'Barbell back squat', pattern: 'squat', mechanic: 'compound', loadSource: 'barbell', requires: ['rack'], muscles: [P('quads'), P('glutes'), S('adductors'), S('lower_back')], repRange: [5, 10] },
  { id: 'bench_press', name: 'Barbell bench press', pattern: 'h_push', mechanic: 'compound', loadSource: 'barbell', requires: ['bench', 'rack'], muscles: [P('chest'), S('front_delts'), S('triceps')], repRange: [5, 10] },
  { id: 'deadlift', name: 'Barbell deadlift', pattern: 'hinge', mechanic: 'compound', loadSource: 'barbell', muscles: [P('hamstrings'), P('glutes'), P('lower_back'), S('upper_back'), S('quads')], repRange: [3, 8] },
  { id: 'barbell_row', name: 'Barbell row', pattern: 'h_pull', mechanic: 'compound', loadSource: 'barbell', muscles: [P('upper_back'), P('lats'), S('biceps'), S('rear_delts'), S('lower_back')], repRange: [6, 12] },
  // ---- machines / cables
  { id: 'leg_press', name: 'Leg press', pattern: 'squat', mechanic: 'compound', loadSource: 'machine_stack', muscles: [P('quads'), P('glutes')], repRange: [8, 15] },
  { id: 'lat_pulldown', name: 'Lat pulldown', pattern: 'v_pull', mechanic: 'compound', loadSource: 'cable_stack', muscles: [P('lats'), S('biceps'), S('upper_back')], repRange: [8, 12] },
  // ---- upper back, scapular and posture work (bodyweight, bands)
  { id: 'prone_y_raise', name: 'Prone Y raise', pattern: 'scap', mechanic: 'isolation', loadSource: 'bodyweight', bwCoef: 0.06, muscles: [P('lower_traps'), S('rear_delts'), S('upper_back')], repRange: [10, 20] },
  { id: 'prone_t_raise', name: 'Prone T raise', pattern: 'rear_delt', mechanic: 'isolation', loadSource: 'bodyweight', bwCoef: 0.06, muscles: [P('rear_delts'), S('upper_back'), S('lower_traps')], repRange: [10, 20] },
  { id: 'back_extension_floor', name: 'Floor back extension', pattern: 'back_ext', mechanic: 'isolation', loadSource: 'bodyweight', bwCoef: 0.3, muscles: [P('lower_back'), S('glutes'), S('upper_back')], repRange: [8, 20] },
  { id: 'scap_push_up', name: 'Scapular push-up', pattern: 'scap', mechanic: 'isolation', loadSource: 'bodyweight', bwCoef: 0.5, muscles: [P('serratus'), S('chest')], repRange: [8, 20] },
  { id: 'band_wall_slide', name: 'Band wall slide', pattern: 'scap', mechanic: 'isolation', loadSource: 'loop_band', muscles: [P('lower_traps'), P('serratus'), S('rear_delts')], repRange: [10, 20] },
  { id: 'band_reverse_fly', name: 'Band reverse fly', pattern: 'rear_delt', mechanic: 'isolation', loadSource: 'loop_band', muscles: [P('rear_delts'), S('upper_back')], repRange: [12, 25] },
  { id: 'band_external_rotation', name: 'Band external rotation', pattern: 'rear_delt', mechanic: 'isolation', loadSource: 'loop_band', requires: ['door_anchor'], muscles: [P('rear_delts'), S('upper_back')], repRange: [12, 25], unilateral: true },
  { id: 'band_single_arm_row', name: 'Band single-arm row', pattern: 'h_pull', mechanic: 'compound', loadSource: 'loop_band', requires: ['door_anchor'], unilateral: true, muscles: [P('upper_back'), P('lats'), S('biceps'), S('rear_delts')], repRange: [10, 20] },
  { id: 'band_straight_arm_pulldown', name: 'Band straight-arm pulldown', pattern: 'v_pull', mechanic: 'isolation', loadSource: 'loop_band', requires: ['door_anchor'], muscles: [P('lats'), S('serratus')], repRange: [12, 20] },
  { id: 'band_good_morning', name: 'Band good morning', pattern: 'back_ext', mechanic: 'compound', loadSource: 'loop_band', muscles: [P('lower_back'), P('glutes'), S('hamstrings')], repRange: [10, 20] },
  { id: 'suspension_row', name: 'Suspension row', pattern: 'h_pull', mechanic: 'compound', loadSource: 'bodyweight', bwCoef: 0.55, requires: ['suspension_trainer'], muscles: [P('upper_back'), P('lats'), S('biceps'), S('rear_delts')], repRange: [8, 15] },
  { id: 'suspension_face_pull', name: 'Suspension face pull', pattern: 'rear_delt', mechanic: 'isolation', loadSource: 'bodyweight', bwCoef: 0.35, requires: ['suspension_trainer'], muscles: [P('rear_delts'), S('upper_back'), S('lower_traps')], repRange: [10, 20] },
  // ---- more bodyweight
  { id: 'incline_push_up', name: 'Incline push-up', pattern: 'h_push', mechanic: 'compound', loadSource: 'bodyweight', bwCoef: 0.5, requires: ['step_or_box'], muscles: [P('chest'), S('front_delts'), S('triceps')], repRange: [8, 20], progressionGroup: 'push_up' },
  { id: 'close_grip_push_up', name: 'Close-grip push-up', pattern: 'triceps', mechanic: 'compound', loadSource: 'bodyweight', bwCoef: 0.66, muscles: [P('triceps'), S('chest'), S('front_delts')], repRange: [6, 15] },
  { id: 'reverse_lunge', name: 'Reverse lunge', pattern: 'squat', mechanic: 'compound', loadSource: 'bodyweight', bwCoef: 0.8, unilateral: true, muscles: [P('quads'), P('glutes')], repRange: [8, 15], progressionGroup: 'squat_bw' },
  { id: 'step_up', name: 'Step-up', pattern: 'squat', mechanic: 'compound', loadSource: 'bodyweight', bwCoef: 0.8, unilateral: true, requires: ['step_or_box'], muscles: [P('quads'), P('glutes')], repRange: [8, 15], progressionGroup: 'squat_bw' },
  { id: 'rear_foot_split_squat', name: 'Rear-foot-elevated split squat', pattern: 'squat', mechanic: 'compound', loadSource: 'bodyweight', bwCoef: 0.85, unilateral: true, requires: ['step_or_box'], muscles: [P('quads'), P('glutes'), S('adductors')], repRange: [6, 12], progressionGroup: 'squat_bw' },
  { id: 'single_leg_glute_bridge', name: 'Single-leg glute bridge', pattern: 'hip_extension', mechanic: 'isolation', loadSource: 'bodyweight', bwCoef: 0.65, unilateral: true, muscles: [P('glutes'), S('hamstrings')], repRange: [8, 20] },
  { id: 'bird_dog', name: 'Bird dog', pattern: 'core', mechanic: 'isolation', loadSource: 'bodyweight', bwCoef: 0.2, unilateral: true, muscles: [P('abs'), S('lower_back'), S('glutes')], repRange: [8, 16] },
  { id: 'hanging_knee_raise', name: 'Hanging knee raise', pattern: 'core', mechanic: 'isolation', loadSource: 'bodyweight', bwCoef: 0.4, requires: ['pullup_bar'], muscles: [P('abs')], repRange: [8, 15] },
  { id: 'band_pallof_press', name: 'Band Pallof press', pattern: 'core', mechanic: 'isolation', loadSource: 'loop_band', requires: ['door_anchor'], unilateral: true, muscles: [P('abs'), P('obliques')], repRange: [10, 15] },
  { id: 'band_glute_kickback', name: 'Band glute kickback', pattern: 'hip_extension', mechanic: 'isolation', loadSource: 'loop_band', unilateral: true, muscles: [P('glutes')], repRange: [12, 25] },
  { id: 'band_chest_fly', name: 'Band chest fly', pattern: 'h_push', mechanic: 'isolation', loadSource: 'loop_band', requires: ['door_anchor'], muscles: [P('chest'), S('front_delts')], repRange: [12, 20] },
  // ---- more dumbbell
  { id: 'db_incline_press', name: 'Incline dumbbell press', pattern: 'h_push', mechanic: 'compound', loadSource: 'dumbbells', requires: ['bench'], muscles: [P('chest'), S('front_delts'), S('triceps')], repRange: [6, 12] },
  { id: 'db_chest_fly', name: 'Dumbbell chest fly', pattern: 'h_push', mechanic: 'isolation', loadSource: 'dumbbells', requires: ['bench'], muscles: [P('chest'), S('front_delts')], repRange: [10, 15] },
  { id: 'db_chest_supported_row', name: 'Chest-supported dumbbell row', pattern: 'h_pull', mechanic: 'compound', loadSource: 'dumbbells', requires: ['bench'], muscles: [P('upper_back'), P('lats'), S('biceps'), S('rear_delts')], repRange: [8, 14] },
  { id: 'db_reverse_fly', name: 'Dumbbell reverse fly', pattern: 'rear_delt', mechanic: 'isolation', loadSource: 'dumbbells', muscles: [P('rear_delts'), S('upper_back')], repRange: [12, 20] },
  { id: 'db_pullover', name: 'Dumbbell pullover', pattern: 'v_pull', mechanic: 'isolation', loadSource: 'dumbbells', requires: ['bench'], muscles: [P('lats'), S('chest'), S('triceps')], repRange: [10, 15] },
  { id: 'db_overhead_triceps', name: 'Overhead dumbbell triceps extension', pattern: 'triceps', mechanic: 'isolation', loadSource: 'dumbbells', muscles: [P('triceps')], repRange: [10, 15] },
  { id: 'db_incline_curl', name: 'Incline dumbbell curl', pattern: 'biceps', mechanic: 'isolation', loadSource: 'dumbbells', requires: ['bench'], muscles: [P('biceps')], repRange: [8, 14] },
  { id: 'db_hammer_curl', name: 'Hammer curl', pattern: 'biceps', mechanic: 'isolation', loadSource: 'dumbbells', muscles: [P('biceps')], repRange: [8, 14] },
  { id: 'db_hip_thrust', name: 'Dumbbell hip thrust', pattern: 'hip_extension', mechanic: 'compound', loadSource: 'dumbbells', requires: ['bench'], muscles: [P('glutes'), S('hamstrings')], repRange: [8, 15] },
  { id: 'db_split_squat', name: 'Dumbbell split squat', pattern: 'squat', mechanic: 'compound', loadSource: 'dumbbells', unilateral: true, muscles: [P('quads'), P('glutes'), S('adductors')], repRange: [8, 12] },
  { id: 'db_single_leg_rdl', name: 'Single-leg dumbbell Romanian deadlift', pattern: 'hinge', mechanic: 'compound', loadSource: 'dumbbells', unilateral: true, muscles: [P('hamstrings'), P('glutes'), S('lower_back')], repRange: [8, 12] },
  { id: 'db_calf_raise', name: 'Dumbbell calf raise', pattern: 'calf', mechanic: 'isolation', loadSource: 'dumbbells', muscles: [P('calves')], repRange: [10, 20] },
  { id: 'db_good_morning', name: 'Dumbbell good morning', pattern: 'back_ext', mechanic: 'compound', loadSource: 'dumbbells', muscles: [P('lower_back'), P('glutes'), S('hamstrings')], repRange: [10, 15] },
];

export const SEED_BY_ID: Record<string, Exercise> = Object.fromEntries(SEED_EXERCISES.map((e) => [e.id, e]));
