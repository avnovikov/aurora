import type { DoodleSpec, Keyframe, Point, Pose, Prop, Side } from "./rig";
import { along, angle, chestOf, FLOOR_PROP, round, shoulderOf } from "./geom";
import { flag, POLE } from "./specsBatchBP";

/**
 * Batch BT (#443): the steps on the way to the human flag, the iron cross, the
 * manna, the dragon flag and the dragon squat, each drawn in the geometry of
 * the move it leads to (hf_112, hf_130 / hf_133, hf_106 / hf_107, hf_108,
 * hf_71). Floor at y = 0, up is negative, the side-view figure faces +x. Never
 * import ./specs (circular).
 */

const THIGH = 88;
const SHIN = 85.95;
/** Hip to ankle, knee straight. */
const LEG = 173.99;

// ---------------------------------------------------------------- human flag steps (front view, as hf_112)

/** One leg by direction (degrees): the thigh, then the shin and foot. */
type LegDirs = readonly [thigh: number, shin: number];

/** The flag of hf_112 at `drop` degrees below level, with the legs set by direction. */
function flagLegs(drop: number, near: LegDirs, far: LegDirs = near): Pose {
  const base = flag(drop, 0, 125.9);
  const pelvis = base.pelvis as Point;
  const across = angle(pelvis, base.chest as Point) + 90;
  const leg = (side: Side, [thigh, shin]: LegDirs): { knee: Point; foot: Point } => {
    const knee = along(along(pelvis, across, side === "near" ? -8 : 8), thigh, THIGH);
    return { knee, foot: along(knee, shin, SHIN) };
  };
  const [n, f] = [leg("near", near), leg("far", far)];
  return {
    ...base,
    knees: { near: { at: n.knee }, far: { at: f.knee } },
    feet: { near: n.foot, far: f.foot },
    toes: { near: near[1], far: far[1] },
  };
}

/** Hands on the pole, body leaning away from it, both feet still on the floor, up on the toes to lift off. */
function flagStand(): Pose {
  const base = flag(50, 0, 125.9);
  const pelvis = base.pelvis as Point;
  const spine = angle(pelvis, base.chest as Point);
  const across = spine + 90;
  // The head tips a little away from the top arm.
  const head = along(along(pelvis, spine, 100), spine - 12, 36);
  // Each leg nearly straight from its own hip, the near foot stepped in towards the pole.
  const foot = (offset: number): Point => {
    const [x, y] = along(pelvis, across, offset);
    return [round(x - Math.sqrt(Math.max(0, 172.5 ** 2 - (-19 - y) ** 2))), -19];
  };
  return { ...base, head, knees: { near: { bend: 1 }, far: { bend: 1 } }, feet: { near: foot(-8), far: foot(8) }, toes: { near: 72, far: 72 } };
}

/** Knees drawn in under the body towards the chest, heels by the hips. */
const TUCK: LegDirs = [142, -6];
/** Hips opened to a right angle, knees still bent. */
const OPEN_TUCK: LegDirs = [90, 0];

// ---------------------------------------------------------------- ring steps (front view, as hf_130 / hf_133)

const ARM = 125.97;
/** Shoulder's distance from the centre line. */
const SHOULDER = 22;
/** The straps' fixed points, this far either side of the centre line. */
const RING_HALF = 26;

interface Rings {
  anchorY: number;
  strap: number;
}

/** Shoulder height of locked arms on rings `x` out from the centre line, each on its own strap. */
function ringArms({ anchorY, strap }: Rings, x: number): { shoulderY: number; hands: Record<Side, Point> } {
  const handY = anchorY + Math.sqrt(strap ** 2 - (x - RING_HALF) ** 2);
  return {
    shoulderY: round(handY - Math.sqrt(ARM ** 2 - (x - SHOULDER) ** 2)),
    hands: { near: [-x, round(handY)], far: [x, round(handY)] },
  };
}

/** Upright on the rings, arms locked, legs long; with `floor`, the feet stand on the floor and the knees give a little. */
function onRings(rings: Rings, x: number, floor = false): Pose {
  const { shoulderY, hands } = ringArms(rings, x);
  const pelvisY = round(shoulderY + 98);
  const footY = floor ? 0 : pelvisY + LEG;
  return {
    pelvis: [0, pelvisY],
    chest: [0, round(shoulderY + 18)],
    hands,
    elbows: { near: { bend: -1 }, far: { bend: 1 } },
    knees: { near: { bend: 1 }, far: { bend: -1 } },
    feet: { near: [-8, footY], far: [8, footY] },
    toes: floor ? { near: 180, far: 0 } : { near: 100, far: 80 },
  };
}

const SUPPORT: Rings = { anchorY: -560, strap: 300 };
/** Low rings: level arms leave the hips low enough for the feet to stand on the floor. */
const LOW: Rings = { anchorY: -446, strap: 220 };
const LEVEL = SHOULDER + 125.8;

// ---------------------------------------------------------------- high V-sit (side view, as hf_106 / hf_107)

/** Hands flat at x = 0, arms locked, the shoulders a torso from `pelvis`; straight legs at `legs` degrees. */
function vSit(pelvis: Point, legs: number): Pose {
  const d = Math.hypot(pelvis[0], pelvis[1]);
  const a = (98 ** 2 - 125.8 ** 2 + d ** 2) / (2 * d);
  const h = Math.sqrt(98 ** 2 - a ** 2);
  const [ux, uy] = [-pelvis[0] / d, -pelvis[1] / d];
  const shoulder: Point = [pelvis[0] + ux * a + uy * h * -1, pelvis[1] + uy * a + ux * h];
  const spine = angle(pelvis, shoulder);
  const leg = (deg: number): { knee: Point; foot: Point } => ({ knee: along(pelvis, deg, THIGH), foot: along(pelvis, deg, LEG) });
  const [n, f] = [leg(legs), leg(legs - 1)];
  return {
    pelvis,
    chest: chestOf(pelvis, spine),
    head: along(along(pelvis, spine, 100), spine + 14, 36),
    hands: { near: [0, 0], far: [-2, 0] },
    elbows: { near: { bend: 1 }, far: { bend: 1 } },
    knees: { near: { at: n.knee }, far: { at: f.knee } },
    feet: { near: n.foot, far: f.foot },
    toes: { near: legs + 6, far: legs + 5 },
  };
}

// ---------------------------------------------------------------- dragon flag steps (side view, as hf_108)

/** The bench; the hands hold its end, just behind the head. */
const BENCH: Prop = { kind: "box", x: -234, y: -70, w: 284, h: 70 };
const UPPER_BACK: Point = [-160, -84];
const GRIP: Point = [-235, -78];

/** Hips flexed (degrees off the body line) and knee bent, for a tucked leg. */
const TUCK_HIP = 110;
const TUCK_KNEE = 146;

/**
 * On the upper back, hands on the bench end behind the head, the body one line
 * from the shoulders to the hips at `deg` (0 level, -90 upright). The far leg
 * is tucked; the near leg is tucked too, or `long` in line with the body.
 */
function dragonFlag(deg: number, long: boolean): Pose {
  const pelvis = along(UPPER_BACK, deg, 98);
  const thigh = deg - TUCK_HIP;
  const knee = along(pelvis, thigh, THIGH);
  const foot = along(knee, thigh + TUCK_KNEE, SHIN);
  const farKnee = along(pelvis, thigh + 2, THIGH);
  const farFoot = along(farKnee, thigh + TUCK_KNEE + 2, SHIN);
  return {
    pelvis,
    chest: along(UPPER_BACK, deg, 18),
    // Resting on the bench end, sliding a hair towards the shoulders as the body lowers.
    head: [round(-200 + (2 * (deg + 60)) / 47), deg > -20 ? -92 : -93.5],
    hands: { near: GRIP, far: GRIP },
    wrists: { near: 90, far: 90 },
    elbows: { near: { bend: 1 }, far: { bend: 1 } },
    knees: { near: { at: long ? along(pelvis, deg, THIGH) : knee }, far: { at: farKnee } },
    feet: { near: long ? along(pelvis, deg, LEG) : foot, far: farFoot },
    toes: { near: long ? deg : thigh + TUCK_KNEE - 20, far: thigh + TUCK_KNEE - 18 },
  };
}

const lowerAndLift = (long: boolean): Keyframe[] => [
  { hold: 0.4, pose: dragonFlag(-60, long) },
  { hold: 0, pose: dragonFlag(-37, long) },
  { hold: 0.5, pose: dragonFlag(-13, long) },
  { hold: 0, pose: dragonFlag(-37, long) },
];

// ---------------------------------------------------------------- elevated dragon squat (side view, as hf_71)

const BOX_TOP = -70;
/** The standing heel is at the box's back edge, so the free leg has room behind and below it. */
const STEP: Prop = { kind: "box", x: -10, y: BOX_TOP, w: 130, h: -BOX_TOP };

/** Standing on the near leg (`t` 0) to the bottom (`t` 1): the pale free leg passes behind and reaches out below the box's edge. */
function dragonSquat(t: number): Pose {
  const pelvis: Point = [round(-44 * t), round(BOX_TOP - 170 + 112 * t)];
  const spine = -88 + 30 * t;
  const shoulder = shoulderOf(pelvis, spine);
  // The free leg straightens towards the bottom.
  const free = along(pelvis, 100 + 52 * t, t === 1 ? LEG - 0.4 : 140 + 20 * t);
  return {
    pelvis,
    chest: chestOf(pelvis, spine),
    hands: { near: along(shoulder, -6, 125), far: along(shoulder, -3, 125) },
    elbows: { near: { bend: 1 }, far: { bend: 1 } },
    knees: { far: { bend: -1 } },
    feet: { near: [8, BOX_TOP], far: free },
    toes: { near: 0, far: round(60 + 90 * t) },
  };
}

export const BATCH_BT_SPECS: DoodleSpec[] = [
  {
    id: "ntc_tuck_human_flag",
    slug: "tuck-human-flag",
    title: "Tuck Human Flag",
    view: "front",
    props: [POLE, FLOOR_PROP],
    transition: 0.6,
    frames: [
      { hold: 0.4, pose: flagStand() },
      { hold: 0, pose: flagLegs(24, TUCK) },
      { hold: 1.6, pose: flagLegs(0, TUCK) },
      { hold: 0, pose: flagLegs(24, TUCK) },
    ],
  },
  {
    id: "ntc_advanced_tuck_human_flag",
    slug: "advanced-tuck-human-flag",
    title: "Advanced Tuck Human Flag",
    view: "front",
    props: [POLE, FLOOR_PROP],
    transition: 0.8,
    frames: [
      { hold: 0.4, pose: flagLegs(0, TUCK) },
      { hold: 1.8, pose: flagLegs(0, OPEN_TUCK) },
    ],
  },
  {
    id: "ntc_straddle_human_flag",
    slug: "straddle-human-flag",
    title: "Straddle Human Flag",
    view: "front",
    props: [POLE, FLOOR_PROP],
    transition: 0.8,
    frames: [
      { hold: 0.3, pose: flagLegs(14, TUCK) },
      { hold: 1.8, pose: flagLegs(0, [36, 36], [-36, -36]) },
    ],
  },
  {
    // Rings against the hips and the arms along the straps, then turned out: the arms come off the straps.
    id: "ntc_rings_turned_out_support",
    slug: "rings-turned-out-support-hold",
    title: "Rings-Turned-Out Support Hold",
    view: "front",
    straps: { anchor: [0, SUPPORT.anchorY], end: "ring", width: RING_HALF },
    transition: 0.8,
    frames: [
      { hold: 0.5, pose: onRings(SUPPORT, 25) },
      { hold: 1.6, pose: onRings(SUPPORT, 48) },
    ],
  },
  {
    id: "ntc_foot_assisted_iron_cross",
    slug: "foot-assisted-iron-cross",
    title: "Foot-Assisted Iron Cross",
    view: "front",
    props: [FLOOR_PROP],
    straps: { anchor: [0, LOW.anchorY], end: "ring", width: RING_HALF },
    transition: 0.7,
    frames: [
      { hold: 0.4, pose: onRings(LOW, 40) },
      { hold: 0, pose: onRings(LOW, 110) },
      { hold: 1.4, pose: onRings(LOW, LEVEL, true) },
      { hold: 0, pose: onRings(LOW, 110) },
    ],
  },
  {
    id: "ntc_high_v_sit",
    slug: "high-v-sit",
    title: "High V-Sit",
    props: [FLOOR_PROP],
    transition: 0.9,
    frames: [
      { hold: 0.3, pose: vSit([48, -22], 0) },
      { hold: 0.4, pose: vSit([50, -26], -40) },
      { hold: 1.6, pose: vSit([58, -46], -78) },
    ],
  },
  {
    id: "ntc_tuck_dragon_flag",
    slug: "tuck-dragon-flag",
    title: "Tuck Dragon Flag",
    props: [BENCH],
    transition: 0.8,
    frames: lowerAndLift(false),
  },
  {
    id: "ntc_one_leg_dragon_flag",
    slug: "one-leg-dragon-flag",
    title: "One-Leg Dragon Flag",
    props: [BENCH],
    transition: 0.8,
    frames: lowerAndLift(true),
  },
  {
    // One view: the side shows the depth and the free leg passing behind, below
    // the box's edge; its crossing to the other side is towards the viewer.
    id: "ntc_elevated_dragon_squat",
    slug: "elevated-dragon-squat",
    title: "Elevated Dragon Squat",
    props: [STEP, FLOOR_PROP],
    transition: 0.7,
    frames: [
      { hold: 0.4, pose: dragonSquat(0) },
      { hold: 0, pose: dragonSquat(0.5) },
      { hold: 0.6, pose: dragonSquat(1) },
      { hold: 0, pose: dragonSquat(0.5) },
    ],
  },
];
