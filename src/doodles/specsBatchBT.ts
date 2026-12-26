import type { DoodleSpec, Keyframe, Point, Pose, Prop, Side, Sideways } from "./rig";
import type { Point3 } from "./rig3d";
import { chain, dirs, flat, LEG as LEG_BONES, type Plan } from "./limbs3";
import { TOP_VIEWS, TWO_VIEWS } from "./sideways";
import { along, angle, chestOf, FLOOR_PROP, round, shoulderOf } from "./geom";
import { flag, POLE } from "./specsBatchBP";

/**
 * Batch BT (#443): the steps on the way to the human flag, the iron cross, the
 * manna, the dragon flag and the dragon squat, each drawn in the geometry of
 * the move it leads to (hf_112, hf_130, hf_106 / hf_107, hf_108,
 * hf_71). Floor at y = 0, up is negative, the side-view figure faces +x. Never
 * import ./specs (circular).
 *
 * Left out: ntc_rings_turned_out_support. The turn-out is the hands and rings
 * rotating about the arm, which a straight arm and a round ring can't show.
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

// ---------------------------------------------------------------- tucked flags (side + top)
//
// The chest faces the viewer, so tucked knees come towards the viewer. The whole
// body is rolled 90 degrees to that side: the far shoulder and hip on top, the near ones
// under them, and the thighs fold forward out of the page, which the view from above shows.

const FACING: Sideways = { twist: 90, hipTwist: 90, hands: { near: 0, far: 0 } };
/** The pole as thick from above as from the side. */
const ROUND_POLE: Prop = { ...POLE, frontHalf: 6 } as Prop;

interface TuckLegs {
  /** Hips flexed forward of the body line, and knees bent (degrees). */
  hip: number;
  knee: number;
}

/** Thighs folded in to the chest, heels back by the hips. */
const TUCKED: TuckLegs = { hip: 138, knee: 157 };
/** Thighs at a right angle to the body, shins level with it. */
const OPENED: TuckLegs = { hip: 90, knee: 90 };

/** The flag of hf_112 at `drop` degrees below level, seen by its chest, with both legs placed in 3D by `leg` from each hip. */
function facingFlag(hold: number, drop: number, leg: (hip: Point3, away: Point) => Plan & { toe: number; turn: number }): Keyframe {
  const base = flag(drop, 0, 125.9);
  const [pelvis, chest] = [base.pelvis as Point, base.chest as Point];
  const up = angle(pelvis, chest);
  // Away from the pole along the body line.
  const away = along([0, 0], up + 180, 1000).map((v) => v / 1000) as unknown as Point;
  const at = (side: Side): Point3 => [...along(pelvis, up + 90, side === "near" ? -8 : 8), 0];
  const [n, f] = [leg(at("near"), away), leg(at("far"), away)];
  return {
    hold,
    pose: {
      ...base,
      // Tipped a little away from the top arm, which comes close when the body hangs low.
      head: along(along(pelvis, up, 100), up - 0.24 * drop, 36),
      knees: { near: { at: flat(n.mid) }, far: { at: flat(f.mid) } },
      feet: { near: flat(n.end), far: flat(f.end) },
      toes: { near: n.toe, far: f.toe },
    },
    sideways: {
      ...FACING,
      knees: { near: { at: round(n.mid[2]) }, far: { at: round(f.mid[2]) } },
      feet: { near: round(n.end[2]), far: round(f.end[2]) },
      toes: { near: n.turn, far: f.turn },
    },
  };
}

/** `degrees` forward (towards the viewer, -z) of the body line `away`. */
function forward([x, y]: Point, degrees: number): Point3 {
  const r = (degrees * Math.PI) / 180;
  return [x * Math.cos(r), y * Math.cos(r), -Math.sin(r)];
}

const tuckedFlag = (hold: number, drop: number, { hip, knee }: TuckLegs): Keyframe =>
  facingFlag(hold, drop, (root, away) => ({
    ...dirs(root, LEG_BONES, forward(away, hip), forward(away, hip - knee)),
    toe: round(angle([0, 0], away)),
    turn: round(knee - hip),
  }));

/** Hands on the pole, leaning towards it, both feet still on the floor and up on the toes to lift off. */
const standingFlag = (hold: number): Keyframe =>
  facingFlag(hold, 50, (root) => {
    const foot: Point3 = [root[0], -19, 4];
    return { ...chain(root, LEG_BONES, foot, [root[0], -90, -200]), toe: 90, turn: -18 };
  });

// ---------------------------------------------------------------- foot-assisted cross (front view, as hf_130)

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
/** The standing heel is at the box's back edge; narrow, so the free foot shows past its side from the front. */
const STEP: Prop = { kind: "box", x: -10, y: BOX_TOP, w: 130, h: -BOX_TOP, frontHalf: 34 };
/** Hands reach out to the sides and a little forward. */
const HAND_OUT = 117;
const HAND_AHEAD = 46.6;

interface FreeLeg {
  dir: number;
  length: number;
  z: number;
  toe: number;
}

/** Standing on the near leg, `t` 0 tall to 1 at the bottom; the free (far) leg passes behind it and out past it on the other side. */
function dragonSquat(hold: number, t: number, free: FreeLeg): Keyframe {
  const pelvis: Point = [round(-44 * t), round(BOX_TOP - 170 + 112 * t)];
  const spine = -88 + 30 * t;
  const [sx, sy] = shoulderOf(pelvis, spine);
  const hand: Point = [round(sx + HAND_AHEAD), sy];
  const z = -4 * t;
  return {
    hold,
    pose: {
      pelvis,
      chest: chestOf(pelvis, spine),
      hands: { near: hand, far: hand },
      feet: { near: [8, BOX_TOP], far: { dir: free.dir, length: free.length } },
      toes: { near: 0, far: free.toe },
    },
    sideways: {
      pelvis: z,
      hands: { near: round(z - 22 - HAND_OUT), far: round(z + 22 + HAND_OUT) },
      feet: { near: -10, far: free.z },
    },
  };
}

const PASSING: FreeLeg = { dir: 122, length: 150, z: -48, toe: 105 };

export const BATCH_BT_SPECS: DoodleSpec[] = [
  {
    id: "ntc_tuck_human_flag",
    slug: "tuck-human-flag",
    title: "Tuck Human Flag",
    views: TOP_VIEWS,
    props: [ROUND_POLE, FLOOR_PROP],
    transition: 0.6,
    frames: [standingFlag(0.4), tuckedFlag(0, 24, TUCKED), tuckedFlag(1.6, 0, TUCKED), tuckedFlag(0, 24, TUCKED)],
  },
  {
    id: "ntc_advanced_tuck_human_flag",
    slug: "advanced-tuck-human-flag",
    title: "Advanced Tuck Human Flag",
    views: TOP_VIEWS,
    props: [ROUND_POLE, FLOOR_PROP],
    transition: 0.8,
    frames: [tuckedFlag(0.4, 0, TUCKED), tuckedFlag(1.8, 0, OPENED)],
  },
  {
    // Kicked up with the legs long and together, then opened: a tuck comes towards the viewer, which this view can't show.
    id: "ntc_straddle_human_flag",
    slug: "straddle-human-flag",
    title: "Straddle Human Flag",
    view: "front",
    props: [POLE, FLOOR_PROP],
    transition: 0.8,
    frames: [
      { hold: 0.3, pose: flagLegs(28, [28, 28]) },
      { hold: 1.8, pose: flagLegs(0, [36, 36], [-36, -36]) },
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
    // Two views: the side shows the depth and the free leg passing behind; the front
    // shows it crossing out past the standing leg, the foot below the box top.
    id: "ntc_elevated_dragon_squat",
    slug: "elevated-dragon-squat",
    title: "Elevated Dragon Squat",
    views: TWO_VIEWS,
    props: [STEP, FLOOR_PROP],
    transition: 0.7,
    frames: [
      dragonSquat(0.4, 0, { dir: 100, length: 140, z: 12, toe: 60 }),
      dragonSquat(0, 0.5, PASSING),
      dragonSquat(0.6, 1, { dir: 135, length: 173.8, z: -104, toe: 150 }),
      dragonSquat(0, 0.5, PASSING),
    ],
  },
];
