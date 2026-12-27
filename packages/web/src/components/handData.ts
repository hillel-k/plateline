/* Pure data: how the hands look in each exercise's 3D guide. */

/** fist = holding a band, weight or bar; relaxed = empty hand; flat = straight fingers, pressed down when near the floor. */
export type HandShape = 'fist' | 'relaxed' | 'flat';
/**
 * Which way the palm faces, relative to the body:
 * neutral = toward the midline; over = overhand (down with the forearm forward, ahead with it up);
 * under = underhand (the opposite); front / down = that way; fly = facing each other when together, ahead when open.
 */
export type Palm = 'neutral' | 'over' | 'under' | 'front' | 'down' | 'fly';
export interface HandSpec { shape: HandShape; palm: Palm; /** height of what the hands rest on */ support: number }

const PALMS: Record<Exclude<Palm, 'neutral'>, string> = {
  over: 'pull_up assisted_pull_up negative_pull_up scap_pull_up hanging_knee_raise inverted_row lat_pulldown band_pulldown band_straight_arm_pulldown band_pushdown ' +
    'band_overhead_press band_single_arm_overhead_press db_shoulder_press bench_press db_bench_press db_incline_press band_chest_press band_serratus_punch ' +
    'back_squat leg_press deadlift band_rdl db_rdl band_good_morning barbell_row band_bent_over_row',
  under: 'chin_up band_curl db_curl db_incline_curl rib_setup_seated rib_seated_reach',
  front: 'wall_angel band_wall_slide reverse_snow_angel doorway_pec prone_w_raise superman back_extension_floor prone_swimmer',
  down: 'fig_wall_sit_reach band_pull_apart band_face_pull suspension_face_pull band_w_pull band_lateral_raise db_lateral_raise band_reverse_fly db_reverse_fly db_chest_supported_reverse_fly',
  fly: 'band_chest_fly db_chest_fly',
};

/** Hands on the floor (or a bench or box), or open and straight. */
const FLAT = 'push_up incline_push_up feet_elevated_push_up close_grip_push_up diamond_push_up archer_push_up scap_push_up pike_push_up elevated_pike_push_up ' +
  'side_plank_hip_raise rkc_plank bird_dog cat_camel band_glute_kickback glute_bridge banded_glute_bridge frog_pump single_leg_glute_bridge sliding_leg_curl db_leg_curl ' +
  'reverse_crunch hollow_body_hold bicycle_crunch dead_bug prone_y_raise prone_t_raise prone_w_raise prone_swimmer prone_cobra superman back_extension_floor reverse_snow_angel rib_setup_child rib_child_pose fig_all_fours_ball fig_inchworm_reach fig_wall_sit_reach fig_hemi_extension fig_hooklying_band fig_ninety_ninety fig_seated_box_reach';

/** Exercises with a band or weight that the hands do not hold. */
const EMPTY = 'band_leg_curl band_hip_thrust band_wall_slide';
const HELD = 'pull_up chin_up assisted_pull_up negative_pull_up scap_pull_up hanging_knee_raise inverted_row suspension_row suspension_face_pull lat_pulldown leg_press back_squat bench_press deadlift barbell_row';

const has = (list: string, id: string) => list.split(' ').includes(id);
const SUPPORT: Record<string, number> = { incline_push_up: 0.43 };

export function handSpec(id: string): HandSpec {
  const palm = (Object.keys(PALMS) as (keyof typeof PALMS)[]).find((k) => has(PALMS[k], id)) ?? 'neutral';
  const held = !has(EMPTY, id) && (has(HELD, id) || /^(band|db)_/.test(id));
  return { shape: has(FLAT, id) ? 'flat' : held ? 'fist' : 'relaxed', palm, support: SUPPORT[id] ?? 0 };
}
