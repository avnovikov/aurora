import { HIP_SIDE, blendPose, dist, solvePose } from "./rig";
import type { DoodleSpec, Keyframe, Point, Pose, Prop, Sideways } from "./rig";
import { FLOOR_PROP, along, angle, lerp, round } from "./geom";
import { LOCKED, lockedShoulderY, rep, straightBody } from "./specsBatchC";

/**
 * Batch BR (#443): the planche and press steps of the elite goal paths. Floor at
 * y = 0, up is negative, the figure faces +x. One view (side) except the
 * three straddles, whose legs open sideways (side + front). The family shares the geometry of the tuck, straddle and full planche (hands at x 0,
 * locked arms leaning forward) and of the press to handstand (hands at x 52).
 *
 *   straight-arm frog stand       elbows locked, knees resting on the upper arms (Crow Pose bends the arms)
 *   advanced tuck planche         back flat, thighs straight down (tuck: back round, knees at the chest)
 *   half-lay planche              hips straight, knees bent, shins up
 *   tuck / advanced tuck /        the same shapes on parallettes, so the knees have room at the bottom
 *   straddle planche push-up      (straddle: two views)
 *   incline one-arm push-up       near hand on a bench, free hand behind the back
 *   wall HSPU negative            slow lower to the mat, feet down, kick up again
 *   wall press negative           slow straddle lower with locked arms, stand, kick up again (two views)
 *   elevated straddle press       press to handstand from a low box, legs wide (two views)
 */

const LEG = 173.6;
const SPINE = 98;
const BENT = { near: { bend: 1 }, far: { bend: 1 } } as const;
const both = <T>(value: T): { near: T; far: T } => ({ near: value, far: value });
const still = (pose: Pose, hold = 0): Keyframe => ({ pose, hold });
const TWO_VIEWS = ["side", "front"] as const;
/** Feet `z` out to each side (two views). */
const feetOut = (z: number): Sideways => ({ feet: { near: -z, far: z } });
/** Side-view length of a straight leg whose foot is `z` out to the side. */
const legFlat = (z: number): number => Math.sqrt(LEG ** 2 - (z - HIP_SIDE) ** 2);
/** Shares strictly between 0 and 1, so `n` transitions join two poses. */
const between = (n: number): number[] => Array.from({ length: n - 1 }, (_, i) => (i + 1) / n);

/** The same movement from `a` to `b` cut into `n` transitions (a slower stretch within one spec's transition time): the frames in between. */
const slow = (a: Pose, b: Pose, n: number): Keyframe[] =>
  between(n).map((t) => still(blendPose(solvePose(a), solvePose(b), a, b, t)));

/** Upper intersection of the circles round `a` (radius ra) and `b` (radius rb). */
function apex(a: Point, ra: number, b: Point, rb: number): Point {
  const d = dist(a, b);
  const x = (ra * ra - rb * rb + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, ra * ra - x * x));
  const [ux, uy] = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
  const side = ux > 0 ? 1 : -1;
  return [round(a[0] + ux * x + uy * h * side), round(a[1] + uy * x - ux * h * side)];
}

/** Chest `chord` from the pinned pelvis, turned until the shoulder is a locked arm from `hand` (unrounded: 0.1 kinks the elbow). */
function lockChest(pose: Pose, chord: number, hand: Point, lo: number, hi: number): Point {
  const [px, py] = pose.pelvis as Point;
  const at = (degrees: number): Point => {
    const r = (degrees * Math.PI) / 180;
    return [px + Math.cos(r) * chord, py + Math.sin(r) * chord];
  };
  const gap = (degrees: number): number => dist(solvePose({ ...pose, chest: at(degrees) }).arms.near.root, hand) - LOCKED;
  const rising = gap(hi) > gap(lo);
  let [a, b] = [lo, hi];
  for (let i = 0; i < 50; i += 1) {
    const mid = (a + b) / 2;
    if (gap(mid) > 0 === rising) b = mid;
    else a = mid;
  }
  return at((a + b) / 2);
}

// ---------------------------------------------------------------- planche shapes

interface Shape {
  pelvis: Point;
  /** Pelvis to chest: 80 is a flat back, 77 a rounded one. */
  chord: number;
  thigh: number;
  shin: number;
}

/** Tuck planche: back round, knees pulled in to the arms (as hf_32). */
const TUCK: Shape = { pelvis: [-40, -108], chord: 77, thigh: 50, shin: 208 };
/** Advanced tuck: back flat and level, thighs at a right angle to it, shins back. */
const ADVANCED: Shape = { pelvis: [-39, -111], chord: 79.9, thigh: 90, shin: 192 };
/** Half-lay: thighs in line with the body, shins pointing up; a little more lean. */
const HALF_LAY: Shape = { pelvis: [-34, -109.5], chord: 79.9, thigh: 179, shin: 268 };

const mix = (a: Shape, b: Shape, t: number): Shape => ({
  pelvis: [lerp(a.pelvis[0], b.pelvis[0], t), lerp(a.pelvis[1], b.pelvis[1], t)],
  chord: lerp(a.chord, b.chord, t),
  thigh: lerp(a.thigh, b.thigh, t),
  shin: lerp(a.shin, b.shin, t),
});

/** Both legs folded: thighs along `thigh` from the hips, shins along `shin`. */
function folded(pelvis: Point, thigh: number, shin: number): Pick<Pose, "knees" | "feet" | "toes"> {
  const knee = along(pelvis, thigh, 88);
  return { knees: both({ at: knee }), feet: both(along(knee, shin, 86)), toes: both(shin) };
}

/** A planche on locked arms over `hand`. */
function planche(shape: Shape, hand: Point = [0, 0]): Pose {
  const pelvis: Point = [hand[0] + shape.pelvis[0], hand[1] + shape.pelvis[1]];
  const base: Pose = {
    pelvis,
    spine: { bend: -1 },
    hands: both(hand),
    ...folded(pelvis, shape.thigh, shape.shin),
  };
  const chest = lockChest(base, shape.chord, hand, -40, 30);
  return { ...base, chest, head: along(chest, 25, 55.5) };
}

/** Hold `from` briefly, move to `to`, hold it, and back, with the arms locked all the way. */
function extend(from: Shape, to: Shape, steps: number): Keyframe[] {
  const way = between(steps).map((t) => still(planche(mix(from, to, t))));
  return [still(planche(from), 0.6), ...way, still(planche(to), 2), ...[...way].reverse()];
}

// ---------------------------------------------------------------- straight-arm frog stand

const FROG_HAND: Point = [0, 0];
/** How far up the arm the knee rests (the elbow is at 66). */
const FROG_KNEE = 86;
const FROG_LEANS = [8, 13, 18, 22, 26];

/** Knees on the upper arms of locked arms leaning `lean` degrees past the hands; feet on the toes until the last of the lean. */
function frog(lean: number): Pose {
  const arm = -90 + lean;
  const shoulder = along(FROG_HAND, arm, LOCKED);
  const knee = along(FROG_HAND, arm, FROG_KNEE);
  const pelvis = apex(knee, 88, shoulder, 95);
  const up = Math.max(0, (lean - 18) / 8);
  const down: Point = [round(knee[0] - Math.sqrt(86 ** 2 - (knee[1] + 16) ** 2)), -16];
  const shin = lerp(angle(knee, down), 187, up);
  const base: Pose = {
    pelvis,
    spine: { bend: -1 },
    hands: both(FROG_HAND),
    knees: both({ at: knee }),
    feet: both(along(knee, shin, 86)),
    toes: both(lerp(55, 190, up)),
  };
  const deg = angle(pelvis, shoulder);
  const chest = lockChest(base, 77.5, FROG_HAND, deg - 30, deg + 30);
  return { ...base, chest, head: along(chest, 18, 55.5) };
}

// ---------------------------------------------------------------- planche push-ups on parallettes

const PB_Y = -72;
const PB_HAND: Point = [0, PB_Y];
const PARALLETTES: Prop = { kind: "parallettes", y: PB_Y, xs: [0] };
/** Bottom: chest near hand height, the shoulders still ahead of the hands. */
const PB_BOTTOM: Point = [66, PB_Y - 44];

/** Bottom of a planche push-up: level torso, elbows bent back, legs as given. */
function lowPlanche(shoulder: Point, pelvis: Point, chord: number, legs: Pick<Pose, "knees" | "feet" | "toes">): Pose {
  const chest = along(pelvis, angle(pelvis, shoulder), chord);
  return { pelvis, spine: { bend: -1 }, chest, head: along(chest, 25, 55.5), hands: both(PB_HAND), elbows: BENT, ...legs };
}

const TUCK_LOW: Point = [-34, PB_Y - 52];
const ADVANCED_LOW: Point = [PB_BOTTOM[0] - SPINE, PB_BOTTOM[1]];

/** Straddle planche, straight from shoulders to feet, legs wide (shorter in the side view), `tilt` degrees feet-up. */
function straddle(shoulder: Point, tilt: number): Pose {
  const pelvis = along(shoulder, 180 + tilt, SPINE);
  const chest = along(pelvis, tilt, 80);
  return {
    pelvis,
    chest,
    head: along(along(chest, tilt, 20), 30, 36),
    hands: both(PB_HAND),
    elbows: BENT,
    feet: both(along(pelvis, 180 + tilt, legFlat(STRADDLE_Z))),
    toes: both(180 + tilt),
  };
}

/** Feet well past the shoulders, as the straddle planche (hf_33). */
const STRADDLE_Z = 78;
const STRADDLE_TOP = along(PB_HAND, -62, LOCKED);

const pushUp = (top: Pose, bottom: Pose): Keyframe[] => [still(top, 0.5), still(bottom, 0.3)];

// ---------------------------------------------------------------- incline one-arm push-up

const BENCH: Prop = { kind: "box", x: 68, y: -70, w: 100, h: 70 };
const BENCH_HAND: Point = [92, -72];
const INCLINE_FOOT: Point = [-150, -18];

/** Straight body on the toes, near hand on the bench, far hand resting on the lower back (as hf_8). */
function inclineOneArm(shoulderY: number): Pose {
  const { pelvis, chest } = straightBody(INCLINE_FOOT, shoulderY);
  const deg = angle(pelvis, chest);
  return {
    pelvis,
    chest,
    hands: { near: BENCH_HAND, far: along(along(pelvis, deg, 30), deg - 90, 12) },
    elbows: BENT,
    feet: both(INCLINE_FOOT),
    toes: both(62),
  };
}

// ---------------------------------------------------------------- wall negatives

/**
 * Back to the wall: the figure kicks up facing it, so the wall is on the +x side,
 * the heels rest on it and the head comes down between the hands and the wall.
 */
const WALL_FACE = 142;
/** The press negative needs a little more room: the shoulders and head lean towards the wall. */
const PRESS_WALL_FACE = 156;
const wallAt = (face: number): Prop => ({ kind: "box", x: face, y: -430, w: 14, h: 430 });
const MAT_TOP = -8;
const MAT: Prop = { kind: "box", x: 72, y: MAT_TOP, w: WALL_FACE - 72, h: -MAT_TOP };
const HS_HAND: Point = [52, 0];

/** Straight body from `shoulder` up to the heels on the wall at `face`. */
function onWall(shoulder: Point, head: Point, face: number): Pose {
  const deg = (-Math.acos((face - 4 - shoulder[0]) / (SPINE + LEG)) * 180) / Math.PI;
  const pelvis = along(shoulder, deg, SPINE);
  return {
    pelvis,
    chest: along(shoulder, deg, 18),
    head,
    hands: both(HS_HAND),
    elbows: BENT,
    feet: both(along(pelvis, deg, LEG)),
    // Heels on the wall, toes up and away from it.
    toes: both(-115),
  };
}

/** Arms and body in one line leaning to the wall. */
const topShoulder = (face: number): Point =>
  along(HS_HAND, (-Math.acos((face - 4 - HS_HAND[0]) / (LOCKED + SPINE + LEG)) * 180) / Math.PI, LOCKED);
const HS_TOP = topShoulder(WALL_FACE);
const HS_LOW: Point = [HS_HAND[0] + 36, -68];

/** Wall handstand push-up depth: 0 locked, 1 the head resting on the mat. */
function hspu(depth: number): Pose {
  const shoulder: Point = [round(lerp(HS_TOP[0], HS_LOW[0], depth)), round(lerp(HS_TOP[1], HS_LOW[1], depth))];
  return onWall(shoulder, [round(shoulder[0] + lerp(24, 18, depth)), round(lerp(HS_TOP[1] + 28, MAT_TOP - 25, depth))], WALL_FACE);
}

/** The hips fold and the legs come down off the wall, the head still light on the mat. */
function hspuFold(): Pose {
  const pelvis = along(HS_LOW, -88, SPINE);
  return {
    pelvis,
    chest: along(HS_LOW, -88, 18),
    head: hspu(1).head,
    hands: both(HS_HAND),
    elbows: BENT,
    ...folded(pelvis, 140, 170),
  };
}

// ---------------------------------------------------------------- straight-arm press (up or down)

/** Locked arms leaning `lean` past the hands, torso along `torso` from the shoulders to the hips, straight legs along `near` and `far`. */
interface Press {
  lean: number;
  torso: number;
  near: number;
  far: number;
  /** How far out to each side the feet are (two views); together at `HIP_SIDE`. */
  spread: number;
}

const press = (lean: number, torso: number, legs: number, spread: number = HIP_SIDE): Press => ({ lean, torso, near: legs, far: legs, spread });

/** Unrounded: a 0.1 step at the shoulder kinks a locked elbow. */
function exact(from: Point, degrees: number, length: number): Point {
  const r = (degrees * Math.PI) / 180;
  return [from[0] + Math.cos(r) * length, from[1] + Math.sin(r) * length];
}

/** `toe` for feet standing on something; otherwise the feet point along the legs. */
function pressPose(p: Press, toe?: number): Pose {
  const shoulder = exact(HS_HAND, -90 + p.lean, LOCKED);
  const pelvis = exact(shoulder, p.torso, SPINE);
  const leg = legFlat(p.spread);
  return {
    pelvis,
    chest: exact(shoulder, p.torso, 18),
    // Eyes on the floor by the hands.
    head: exact(shoulder, p.torso + 138, 37),
    hands: both(HS_HAND),
    elbows: BENT,
    feet: { near: exact(pelvis, p.near, leg), far: exact(pelvis, p.far, leg) },
    toes: { near: toe ?? p.near, far: toe ?? p.far },
  };
}

/** A press shape as a two-view keyframe. */
const pressFrame = (p: Press, hold = 0, toe?: number): Keyframe => ({ ...still(pressPose(p, toe), hold), sideways: feetOut(p.spread) });

/** The press shape with the feet standing at `ankle`: the hips sit where the straight legs and the torso meet. */
function standAt(lean: number, ankle: Point, spread: number = HIP_SIDE): Press {
  const shoulder = exact(HS_HAND, -90 + lean, LOCKED);
  const pelvis = apex(ankle, legFlat(spread), shoulder, SPINE);
  return press(lean, angle(shoulder, pelvis), angle(pelvis, ankle) - 360, spread);
}

/** Shapes joined through halfway ones, so the shoulders travel round the hands and the elbows stay locked. */
function halved(path: Press[]): Press[] {
  const half = (a: number, b: number): number => (a + b) / 2;
  return path.flatMap((p, i) => {
    const q = path[i + 1];
    if (!q) return [p];
    return [p, { lean: half(p.lean, q.lean), torso: half(p.torso, q.torso), near: half(p.near, q.near), far: half(p.far, q.far), spread: half(p.spread, q.spread) }];
  });
}

const ANKLE: Point = [-34, -15];
/** Feet down behind the hands, hips high, arms straight. */
const FEET_DOWN = standAt(8, ANKLE);
const feetDown = (): Pose => pressPose(FEET_DOWN, 55);

/** Wall handstand as a press shape: arms, body and legs in one line, heels on the wall at `face`. */
function wallLine(face: number): Press {
  const line = (-Math.acos((face - 4 - HS_HAND[0]) / (LOCKED + SPINE + LEG)) * 180) / Math.PI;
  return press(90 + line, line, line);
}

/** Kick up as in the freestanding handstand: the far leg swings up first, the near leg pushes off and follows to the wall at `face`. */
function kickUp(face: number): Keyframe[] {
  const swing: Press = { ...FEET_DOWN, far: -164 };
  const split: Press = { lean: 10, torso: -92, near: -165, far: -95, spread: HIP_SIDE };
  const planted: Pose = { ...pressPose(swing), toes: { near: 55, far: -164 } };
  const quarter = [...halved(halved([swing, split])).slice(1), ...halved([split, wallLine(face)]).slice(1, -1)];
  return [...slow(feetDown(), planted, 2), still(planted), ...quarter.map((p) => still(pressPose(p)))];
}

/** Standing tall behind the hand spot, arms hanging. */
function standing(): Pose {
  return {
    pelvis: [-34, -173],
    chest: [-34, -253],
    hands: { near: [-28, -147], far: [-32, -147] },
    elbows: BENT,
    feet: both<Point>([-34, 0]),
    toes: both(0),
  };
}

/** Straddle of the presses: each straight leg about 32 degrees out, the feet landing wide of the hands. */
const WIDE = 100;
/** From the front the wall runs well outside the wide feet. */
const PRESS_WALL: Prop = { kind: "box", x: PRESS_WALL_FACE, y: -430, w: 14, h: 430, frontHalf: 150 };

/** Wall handstand to feet: the legs open wide overhead, then fold down past the hips as the shoulders lean past the hands. */
const PRESS_DOWN: Press[] = [
  press(12, -82, -84, 56),
  press(10, -89, -94, WIDE),
  press(10, -90, -114, WIDE),
  press(12, -92, -142, WIDE),
  press(13, -94, -170, WIDE),
  press(14, -97, -196, WIDE),
  press(14, -104, -216, WIDE),
  press(14, -116, -234, WIDE),
  standAt(14, ANKLE, WIDE),
];

function pressNegative(): Keyframe[] {
  const down = halved([wallLine(PRESS_WALL_FACE), ...PRESS_DOWN]);
  const last = down[down.length - 1];
  const landed = pressPose(last, 60);
  const together = feetOut(HIP_SIDE);
  const rise = 4;
  return [
    // Heels on the wall, toes up and away from it.
    pressFrame(down[0], 0.7, -115),
    ...down.slice(1, -1).map((p) => pressFrame(p)),
    pressFrame(last, 0.3, 60),
    // The feet come in under the hips as the body stands up.
    ...slow(landed, standing(), rise).map((f, i) => ({ ...f, sideways: feetOut(lerp(WIDE, HIP_SIDE, (i + 1) / rise)) })),
    { ...still(standing(), 0.4), sideways: together },
    ...[...slow(standing(), feetDown(), 3), still(feetDown()), ...kickUp(PRESS_WALL_FACE)].map((f) => ({ ...f, sideways: together })),
  ];
}

function hspuNegative(): Keyframe[] {
  const low = hspu(1);
  const steps = 12;
  return [
    still(hspu(0), 0.7),
    ...between(steps).map((d) => still(hspu(d))),
    still(low, 0.4),
    ...slow(low, hspuFold(), 3),
    still(hspuFold()),
    ...slow(hspuFold(), feetDown(), 2),
    still(feetDown(), 0.3),
    ...kickUp(WALL_FACE),
  ];
}

// ---------------------------------------------------------------- elevated straddle press

const PRESS_BOX: Prop = { kind: "box", x: -92, y: -44, w: 84, h: 44, frontHalf: 130 };

/** Feet wide on the box, lean, hips over the hands, feet float, wide legs up and together only overhead; then back down the same way. */
function elevatedPress(): Keyframe[] {
  const lean = halved([standAt(2, [-38, -46], WIDE), standAt(9, [-38, -51], WIDE), standAt(16, [-38, -60], WIDE)]);
  // Heels lift as the weight goes forward, the toes staying on the box.
  const onBox = lean.map((p, i) => {
    const lift = -44 - (pressPose(p).feet?.near?.[1] ?? -44);
    return pressFrame(p, i === 0 ? 0.5 : 0, (Math.asin(Math.max(0, lift - 1.5) / 20) * 180) / Math.PI);
  });
  const lift = halved([lean[lean.length - 1], press(15, -100, -224, WIDE), press(12, -93, -195, WIDE), press(8, -90, -155, WIDE), press(4, -92, -115, WIDE), press(1, -94, -91)]);
  const up = lift.slice(1, -1).map((p) => pressFrame(p));
  const top = pressFrame(lift[lift.length - 1], 1);
  return [...onBox, ...up, top, ...[...up].reverse(), ...onBox.slice(1).reverse()];
}

// ---------------------------------------------------------------- specs

export const BATCH_BR_SPECS: DoodleSpec[] = [
  {
    id: "ntc_straight_arm_frog_stand",
    slug: "straight-arm-frog-stand",
    title: "Straight-Arm Frog Stand",
    props: [FLOOR_PROP],
    transition: 0.25,
    frames: [
      still(frog(FROG_LEANS[0]), 0.6),
      ...FROG_LEANS.slice(1, -1).map((l) => still(frog(l))),
      still(frog(FROG_LEANS[FROG_LEANS.length - 1]), 1.8),
      ...FROG_LEANS.slice(1, -1).reverse().map((l) => still(frog(l))),
    ],
  },
  {
    id: "ntc_advanced_tuck_planche",
    slug: "advanced-tuck-planche",
    title: "Advanced Tuck Planche",
    props: [FLOOR_PROP],
    transition: 0.35,
    frames: extend(TUCK, ADVANCED, 3),
  },
  {
    id: "ntc_half_lay_planche",
    slug: "half-lay-planche",
    title: "Half-Lay Planche",
    props: [FLOOR_PROP],
    transition: 0.35,
    frames: extend(ADVANCED, HALF_LAY, 3),
  },
  {
    id: "ntc_tuck_planche_push_up",
    slug: "tuck-planche-push-up",
    title: "Tuck Planche Push-Up",
    props: [FLOOR_PROP, PARALLETTES],
    transition: 0.8,
    frames: pushUp(planche({ ...TUCK, thigh: 44, shin: 202 }, PB_HAND), lowPlanche(PB_BOTTOM, TUCK_LOW, 77, folded(TUCK_LOW, 30, 188))),
  },
  {
    id: "ntc_advanced_tuck_planche_push_up",
    slug: "advanced-tuck-planche-push-up",
    title: "Advanced Tuck Planche Push-Up",
    props: [FLOOR_PROP, PARALLETTES],
    transition: 0.8,
    frames: pushUp(planche(ADVANCED, PB_HAND), lowPlanche(PB_BOTTOM, ADVANCED_LOW, 80, folded(ADVANCED_LOW, 90, 192))),
  },
  {
    id: "ntc_straddle_planche_push_up",
    slug: "straddle-planche-push-up",
    title: "Straddle Planche Push-Up",
    views: TWO_VIEWS,
    props: [FLOOR_PROP, PARALLETTES],
    transition: 0.8,
    frames: pushUp(straddle(STRADDLE_TOP, 1), straddle(PB_BOTTOM, 1)).map((f) => ({ ...f, sideways: feetOut(STRADDLE_Z) })),
  },
  {
    id: "ntc_incline_one_arm_push_up",
    slug: "incline-one-arm-push-up",
    title: "Incline One-Arm Push-Up",
    props: [FLOOR_PROP, BENCH],
    transition: 0.55,
    frames: rep(inclineOneArm, lockedShoulderY(INCLINE_FOOT, BENCH_HAND), -124, 0.4, 0.3),
  },
  {
    id: "ntc_wall_hspu_negative",
    slug: "wall-handstand-push-up-negative",
    title: "Wall Handstand Push-Up Negative",
    props: [FLOOR_PROP, wallAt(WALL_FACE), MAT],
    transition: 0.28,
    frames: hspuNegative(),
  },
  {
    id: "ntc_wall_press_handstand_negative",
    slug: "wall-press-to-handstand-negative",
    title: "Wall Press-to-Handstand Negative",
    views: TWO_VIEWS,
    props: [FLOOR_PROP, PRESS_WALL],
    transition: 0.27,
    frames: pressNegative(),
  },
  {
    id: "ntc_elevated_straddle_press",
    slug: "elevated-straddle-press",
    title: "Elevated Straddle Press to Handstand",
    views: TWO_VIEWS,
    props: [FLOOR_PROP, PRESS_BOX],
    transition: 0.2,
    frames: elevatedPress(),
  },
];
