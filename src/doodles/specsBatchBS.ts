import { along, angle, lerp, round } from "./geom";
import { BONES, HIP_SIDE } from "./rig";
import type { DoodleSpec, Keyframe, Point, Pose, Prop } from "./rig";
import { TOP_VIEWS } from "./sideways";
import { elbowFor } from "./specsBatchAP";
import { tuckedAround } from "./specsBatchJ";
import { elbowBetween, leftmost, oneArm, oneArmHangShoulder, rightmost, SHOULDER_SIDE } from "./specsBatchV";
import { BAR_Y, END_BAR, lowElbow, straightAround } from "./specsBatchW";

/**
 * Batch BS (#443): the steps between the tuck and the full front and back
 * lever, the front lever rows, and two slow negatives. Floor at y = 0, up is
 * negative, the side-view figure faces +x.
 *
 * Same geometry as the tuck and full levers (batches J and W): a front lever
 * lies face up with the head at -x, a back lever face down with the head at
 * +x. The bar is seen end-on, so the thighs can rise past it in the rows.
 * The straddles are drawn from the side and from above: the V shows from above,
 * and the side view sees the legs foreshortened on the body line.
 */

const LEG = 173.6;
/** Shoulder to fingertip, a hair short of locked. */
const REACH = 125.9;

/** Both hands at one spot, so near and far arm lock together. */
const GRIP: Point = [2, BAR_Y];
const HANDS = { near: GRIP, far: GRIP };

/** Shoulder hanging from locked arms, the arms pointing `degrees` down from the bar (90 = plumb). */
const lockedShoulder = (degrees: number): Point => along(GRIP, degrees, REACH);

/** Arms slant up towards the hips: head at -x in the front lever, at +x in the back lever. */
const FRONT_SHOULDER = lockedShoulder(104);
const BACK_SHOULDER = lockedShoulder(76);
const PLUMB_SHOULDER = lockedShoulder(90);

// ---------------------------------------------------------------- lever shapes

/** Lever with bent knees: straight body along `theta` from the shoulder, thighs at `thigh`, shins at `shin` (degrees). */
function bentKneeLever(theta: number, shoulder: Point, thigh: number, shin: number): Pose {
  const pelvis = along(shoulder, theta, 98);
  const near = along(pelvis, thigh, 88);
  const far = along(pelvis, thigh + 1, 88);
  return {
    pelvis,
    chest: along(pelvis, theta + 180, 80),
    head: along(shoulder, theta + 180, 38),
    hands: HANDS,
    knees: { near: { at: near }, far: { at: far } },
    feet: { near: along(near, shin, 86), far: along(far, shin + 1, 86) },
    toes: { near: shin - 25, far: shin - 24 },
  };
}

/** Advanced tuck: flat back, thighs square to the body, knees at a right angle (theta 0 face up, 180 face down). */
const advancedTuck = (theta: number, shoulder: Point): Pose => bentKneeLever(theta, shoulder, theta - 90, theta);

/** Half lay: thighs in line with the level body, shins hanging. */
const halfLay = (): Pose => bentKneeLever(0, FRONT_SHOULDER, 0, 90);

/** Knees tucked to the chest (batch J's shape), turned `theta` around `shoulder`. */
const tucked = (theta: number, shoulder: Point = PLUMB_SHOULDER, headInLine = false): Pose => ({
  ...tuckedAround(theta, shoulder, "tuck", headInLine),
  hands: HANDS,
});

/** Straight body turned `theta` around the shoulder. */
const straight = (theta: number, shoulder: Point): Pose => ({ ...straightAround(theta, shoulder), hands: HANDS });

/** The bar end-on, a hair thick, so the top panel draws it as a line across the hands. */
const TOP_BAR: Prop = { kind: "bar", y: BAR_Y, x1: 1.5, x2: 2.5, grips: [2] };

/** Straddle: each foot this far out to its side (about 38 degrees a leg). */
const STRADDLE_Z = 115;
const STRADDLE_SPLAY = (Math.asin((STRADDLE_Z - HIP_SIDE) / LEG) * 180) / Math.PI;
const STRADDLE_KNEE_Z = round(HIP_SIDE + ((STRADDLE_Z - HIP_SIDE) * BONES.thigh) / LEG);

/** A straight-body keyframe with the legs opened into a wide, level V (straight knees, toes pointed along the legs). */
function straddled(body: Pose, theta: number, hold: number): Keyframe {
  return {
    hold,
    pose: {
      ...body,
      knees: { near: { dir: theta }, far: { dir: theta } },
      feet: { near: { dir: theta, length: LEG - BONES.thigh }, far: { dir: theta, length: LEG - BONES.thigh } },
      toes: { near: theta, far: theta },
    },
    sideways: {
      knees: { near: { at: -STRADDLE_KNEE_Z }, far: { at: STRADDLE_KNEE_Z } },
      feet: { near: -STRADDLE_Z, far: STRADDLE_Z },
      toes: { near: -STRADDLE_SPLAY, far: STRADDLE_SPLAY },
    },
  };
}

const hang = (): Pose => ({ ...tuckedAround(90, PLUMB_SHOULDER, 89), hands: HANDS });
const tuckLever = (): Pose => tucked(0, FRONT_SHOULDER, true);

/** Tucked, turning up from the hang (the arms slant back as the hips rise). Short steps keep the arms straight on the way. */
const tuckRise = (theta: number): Pose => tucked(theta, lockedShoulder(104 - (theta * 14) / 90));

const tuckUp: Keyframe[] = [
  { hold: 0.4, pose: hang() },
  { hold: 0.05, pose: tucked(90) },
  ...[67, 45, 22].map((theta) => ({ hold: 0, pose: tuckRise(theta) })),
  { hold: 0.3, pose: tuckLever() },
];
const tuckDown: Keyframe[] = [
  { hold: 0.1, pose: tuckLever() },
  ...[22, 45, 67].map((theta) => ({ hold: 0, pose: tuckRise(theta) })),
  { hold: 0.05, pose: tucked(90) },
];

/** Shoulder to pelvis with the lower back rounded (98 when straight). */
const ROUNDED = 94;

/**
 * Turning upside down with the feet passing under the bar between the arms:
 * back rounded, thighs on the chest, shins folded onto the thighs and the feet
 * drawn in, so ankles and toes stay well below the bar.
 */
function passUnder(theta: number): Pose {
  const pelvis = along(PLUMB_SHOULDER, theta, ROUNDED);
  // Pelvis to waist (40) and waist to shoulder (58) meet at the waist, bowed out to the back.
  const lower = BONES.pelvisWaist;
  const upper = 98 - lower;
  const bow = (Math.acos((upper ** 2 + ROUNDED ** 2 - lower ** 2) / (2 * upper * ROUNDED)) * 180) / Math.PI;
  const waist = along(PLUMB_SHOULDER, theta + bow, upper);
  const spine = theta + bow + 180;
  const chest = along(waist, spine, BONES.waistChest);
  const thigh = theta - 162;
  const near = along(pelvis, thigh, BONES.thigh);
  const far = along(pelvis, thigh + 1, BONES.thigh);
  return {
    pelvis,
    chest,
    head: along(along(chest, spine, BONES.chestNeck), spine - 20, BONES.neckHead),
    hands: HANDS,
    knees: { near: { at: near }, far: { at: far } },
    feet: { near: along(near, thigh + 157, BONES.shin), far: along(far, thigh + 158, BONES.shin) },
    toes: { near: theta - 115, far: theta - 114 },
  };
}

/** Tucked, turning over backwards from the hang to upside down and past it, feet passing under the bar. */
const turnOver: Pose[] = [
  ...[90, 60, 30, 0, -30].map((theta) => tucked(theta)),
  ...[-55, -75, -95].map(passUnder),
  tucked(-118),
];
const swing = (poses: Pose[]): Keyframe[] => poses.map((pose) => ({ hold: 0, pose }));
const tuckBehind = (): Pose => tucked(-140, lockedShoulder(83), true);
const tuckBackLever = (): Pose => tucked(180, BACK_SHOULDER, true);

// ---------------------------------------------------------------- rows

/** A lever pose rowed up: both arms bent to the bar, elbows driven down behind the body. */
function rowed(pose: Pose, shoulder: Point): Pose {
  return {
    ...pose,
    elbows: { near: { at: lowElbow(shoulder, HANDS.near) }, far: { at: lowElbow(shoulder, HANDS.far) } },
  };
}

/** Top of the tuck row: the tucked knees stop just under the bar. */
const TUCK_ROW_TOP: Point = [-32, BAR_Y + 76];
/** Top of the other rows: the same as the front lever row, the bar over the ribs. */
const ROW_TOP: Point = [-52, BAR_Y + 34];

// ---------------------------------------------------------------- muscle-up negative (bar end-on, box behind)

const BAR_HAND: Point = [0, BAR_Y];
const BOX_TOP = -150;
const BOX: Prop = { kind: "box", x: -194, y: BOX_TOP, w: 112, h: -BOX_TOP };
/** Ankle standing on the box, toes to its front edge. */
const ON_BOX: Point = [-101, BOX_TOP - 3];

interface Over {
  shoulder: Point;
  /** Torso lean from vertical (+ forward over the bar). */
  lean: number;
  /** Straight legs hang at this angle from the hips (90 = straight down). */
  legs: number;
  /** Head tipped forward of the spine line. */
  tilt: number;
}

/** Body behind the bar (at -x), anywhere from the hang to the support above it. */
function over({ shoulder, lean, legs, tilt }: Over, ankle?: Point, toe = 0): Pose {
  const pelvis = along(shoulder, 90 + lean, 98);
  const near = along(pelvis, legs, LEG);
  const far = along(pelvis, legs - 1, LEG);
  const locked = Math.hypot(BAR_HAND[0] - shoulder[0], BAR_HAND[1] - shoulder[1]) > REACH - 0.5;
  const elbow = locked ? { bend: 1 as const } : { at: elbowFor(shoulder, BAR_HAND) };
  return {
    pelvis,
    chest: along(pelvis, -90 + lean, 80),
    head: along(along(pelvis, -90 + lean, 100), -90 + lean + tilt, 36),
    hands: { near: BAR_HAND, far: BAR_HAND },
    elbows: { near: elbow, far: elbow },
    knees: ankle
      ? { near: { bend: -1 }, far: { bend: -1 } }
      : { near: { at: along(pelvis, angle(pelvis, near), 88) }, far: { at: along(pelvis, angle(pelvis, far), 88) } },
    feet: ankle ? { near: ankle, far: [ankle[0] - 3, ankle[1]] } : { near, far },
    toes: ankle ? { near: toe, far: toe } : { near: legs - 25, far: legs - 25 },
  };
}

const between = (a: Over, b: Over, t: number): Over => ({
  shoulder: [round(lerp(a.shoulder[0], b.shoulder[0], t)), round(lerp(a.shoulder[1], b.shoulder[1], t))],
  lean: lerp(a.lean, b.lean, t),
  legs: lerp(a.legs, b.legs, t),
  tilt: lerp(a.tilt, b.tilt, t),
});

/** `steps` keyframes from `a` (exclusive) to `b`. */
const lowerTo = (a: Over, b: Over, steps: number): Keyframe[] =>
  Array.from({ length: steps }, (_, i) => ({ hold: 0, pose: over(between(a, b, (i + 1) / steps)) }));

/** Locked support, the bar at the front of the hips. */
const MU_SUPPORT: Over = { shoulder: along(BAR_HAND, -91, REACH), lean: 9, legs: 95, tilt: 10 };
/** Bottom of the dip: chest forward over the bar, elbows up behind. */
const MU_DIP: Over = { shoulder: [30, -475], lean: 40, legs: 99, tilt: 10 };
/** Halfway back through the turnover: shoulders rolled behind the bar, bar close to the chest. */
const MU_TURN: Over = { shoulder: [-36, -466], lean: 8, legs: 92, tilt: -6 };
const MU_CHIN: Over = { shoulder: [-44, -404], lean: -8, legs: 85, tilt: -16 };
const MU_HANG: Over = { shoulder: along(BAR_HAND, 108, REACH), lean: -4, legs: 87, tilt: -12 };
/** Crouched on the box with the hands on the bar, ready to jump. */
const MU_CROUCH: Over = { shoulder: [-60, -342], lean: 4, legs: 90, tilt: -14 };

const muscleUpNegative: Keyframe[] = [
  { hold: 0.7, pose: over(MU_SUPPORT) },
  ...lowerTo(MU_SUPPORT, MU_DIP, 2),
  ...lowerTo(MU_DIP, MU_TURN, 3),
  ...lowerTo(MU_TURN, MU_CHIN, 2),
  ...lowerTo(MU_CHIN, MU_HANG, 2),
  // Feet back onto the box behind, then a jump up to the support.
  { hold: 0.2, pose: over(MU_HANG) },
  { hold: 0, pose: over(MU_HANG, [-50, -108], 34) },
  { hold: 0, pose: over(MU_HANG, [-66, BOX_TOP - 30], 10) },
  { hold: 0.2, pose: over(MU_CROUCH, ON_BOX) },
  { hold: 0, pose: over(MU_CHIN, [ON_BOX[0] + 6, BOX_TOP - 20], 20) },
  { hold: 0, pose: over({ ...MU_TURN, legs: 104 }) },
];

// ---------------------------------------------------------------- one-arm negative (front view)

/** The working (near) hand stays at x = 0; the other hand's place on the bar. */
const SECOND_HAND: Point = [80, BAR_Y];
const BOTH_CX = 40;

/** Both hands on the bar, shoulders at `shoulderY`. */
function bothHands(shoulderY: number): Pose {
  const single = oneArm(BOTH_CX, shoulderY);
  const near: Point = [BOTH_CX - SHOULDER_SIDE, shoulderY];
  const far: Point = [BOTH_CX + SHOULDER_SIDE, shoulderY];
  const hands = { near: [0, BAR_Y] as Point, far: SECOND_HAND };
  const locked = Math.hypot(near[0], shoulderY - BAR_Y) > REACH - 1;
  return {
    ...single,
    hands,
    elbows: locked
      ? { near: { bend: -1 }, far: { bend: 1 } }
      : { near: { at: elbowBetween(near, hands.near, leftmost) }, far: { at: elbowBetween(far, SECOND_HAND, rightmost) } },
  };
}

const ONE_ARM_TOP_Y = -404;
const BOTH_HANG_Y = round(BAR_Y + Math.sqrt(REACH ** 2 - (BOTH_CX - SHOULDER_SIDE) ** 2));
const ONE_HANG_CX = SHOULDER_SIDE + 4;
const ONE_HANG_Y = oneArmHangShoulder(ONE_HANG_CX);

/** The free arm out to the side, on its way between the bar and the hip. */
function freeArmOut(pose: Pose, cx: number, shoulderY: number, degrees: number): Pose {
  const shoulder: Point = [cx + SHOULDER_SIDE, shoulderY];
  return {
    ...pose,
    hands: { ...pose.hands, far: along(shoulder, degrees, 125.9) },
    elbows: { ...pose.elbows, far: { at: along(shoulder, degrees, 60) } },
  };
}

/** Just let go at the top: the free hand drops off the bar beside the shoulder, elbow by the ribs, then opens down to the side. */
function letGo(): Pose {
  const pose = oneArm(BOTH_CX, ONE_ARM_TOP_Y);
  const elbow = along([BOTH_CX + SHOULDER_SIDE, ONE_ARM_TOP_Y], 88, 60);
  return { ...pose, hands: { ...pose.hands, far: along(elbow, -58, 65.9) }, elbows: { ...pose.elbows, far: { at: elbow } } };
}

/** Lowering on one arm: `t` 0 = chin over the bar, 1 = straight arm. */
const oneArmLower = (t: number): Pose =>
  oneArm(round(lerp(BOTH_CX, ONE_HANG_CX, t)), round(lerp(ONE_ARM_TOP_Y, ONE_HANG_Y, t)));

const LOWER_STEPS = [0.2, 0.4, 0.6, 0.8, 1];

const oneArmNegative: Keyframe[] = [
  { hold: 0.4, pose: bothHands(BOTH_HANG_Y) },
  { hold: 0.4, pose: bothHands(ONE_ARM_TOP_Y) },
  { hold: 0, pose: letGo() },
  { hold: 0.4, pose: oneArmLower(0) },
  ...LOWER_STEPS.map((t) => ({ hold: t === 1 ? 0.4 : 0, pose: oneArmLower(t) })),
  { hold: 0, pose: freeArmOut(oneArmLower(1), ONE_HANG_CX, ONE_HANG_Y, 0) },
];

export const BATCH_BS_SPECS: DoodleSpec[] = [
  {
    id: "ntc_advanced_tuck_front_lever",
    slug: "advanced-tuck-front-lever",
    title: "Advanced tuck front lever",
    props: [END_BAR],
    transition: 0.45,
    frames: [...tuckUp, { hold: 1.8, pose: advancedTuck(0, FRONT_SHOULDER) }, ...tuckDown],
  },
  {
    id: "ntc_straddle_front_lever",
    slug: "straddle-front-lever",
    title: "Straddle front lever",
    views: TOP_VIEWS,
    props: [TOP_BAR],
    transition: 0.45,
    frames: [
      ...tuckUp.slice(0, -1),
      { hold: 0.3, pose: advancedTuck(0, FRONT_SHOULDER) },
      straddled(straight(0, FRONT_SHOULDER), 0, 1.8),
      ...tuckDown,
    ],
  },
  {
    id: "ntc_half_lay_front_lever",
    slug: "half-lay-front-lever",
    title: "Half-lay front lever",
    props: [END_BAR],
    transition: 0.45,
    frames: [
      ...tuckUp.slice(0, -1),
      { hold: 0.3, pose: advancedTuck(0, FRONT_SHOULDER) },
      { hold: 1.8, pose: halfLay() },
      ...tuckDown,
    ],
  },
  {
    id: "ntc_tuck_front_lever_row",
    slug: "tuck-front-lever-row",
    title: "Tuck front lever row",
    props: [END_BAR],
    transition: 0.9,
    frames: [
      { hold: 0.6, pose: tuckLever() },
      { hold: 0.5, pose: rowed(tucked(0, TUCK_ROW_TOP, true), TUCK_ROW_TOP) },
    ],
  },
  {
    id: "ntc_advanced_tuck_front_lever_row",
    slug: "advanced-tuck-front-lever-row",
    title: "Advanced tuck front lever row",
    props: [END_BAR],
    transition: 0.9,
    frames: [
      { hold: 0.6, pose: advancedTuck(0, FRONT_SHOULDER) },
      { hold: 0.5, pose: rowed(advancedTuck(0, ROW_TOP), ROW_TOP) },
    ],
  },
  {
    id: "ntc_straddle_front_lever_row",
    slug: "straddle-front-lever-row",
    title: "Straddle front lever row",
    views: TOP_VIEWS,
    props: [TOP_BAR],
    transition: 0.9,
    frames: [
      straddled(straight(0, FRONT_SHOULDER), 0, 0.6),
      straddled(rowed(straight(0, ROW_TOP), ROW_TOP), 0, 0.5),
    ],
  },
  {
    id: "ntc_advanced_tuck_back_lever",
    slug: "advanced-tuck-back-lever",
    title: "Advanced tuck back lever",
    props: [END_BAR],
    transition: 0.35,
    frames: [
      { hold: 0.4, pose: hang() },
      ...swing(turnOver),
      { hold: 0, pose: tuckBehind() },
      { hold: 0.3, pose: tuckBackLever() },
      { hold: 1.8, pose: advancedTuck(180, BACK_SHOULDER) },
      { hold: 0.1, pose: tuckBackLever() },
      { hold: 0, pose: tuckBehind() },
      ...swing([...turnOver].reverse()),
    ],
  },
  {
    id: "ntc_straddle_back_lever",
    slug: "straddle-back-lever",
    title: "Straddle back lever",
    views: TOP_VIEWS,
    props: [TOP_BAR],
    transition: 0.7,
    frames: [
      // Inverted hang, legs together, then opened wide before lowering.
      { hold: 0.3, pose: straight(-95, PLUMB_SHOULDER) },
      straddled(straight(-95, PLUMB_SHOULDER), -95, 0.3),
      straddled(straight(-125, lockedShoulder(86)), -125, 0),
      straddled(straight(-155, lockedShoulder(81)), -155, 0),
      straddled(straight(180, BACK_SHOULDER), 180, 1.8),
      straddled(straight(-138, lockedShoulder(84)), -138, 0),
      straddled(straight(-95, PLUMB_SHOULDER), -95, 0),
    ],
  },
  {
    id: "ntc_muscle_up_negative",
    slug: "muscle-up-negative",
    title: "Muscle-up negative",
    props: [END_BAR, BOX],
    transition: 0.45,
    frames: muscleUpNegative,
  },
  {
    id: "ntc_one_arm_negative_pull_up",
    slug: "one-arm-negative-pull-up",
    title: "One-arm negative pull-up",
    view: "front",
    props: [{ kind: "bar", y: BAR_Y, x1: -110, x2: 190, grips: [0] }],
    transition: 0.6,
    frames: oneArmNegative,
  },
];
