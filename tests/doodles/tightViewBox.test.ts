import { describe, expect, it } from "vitest";
import { GENERATED_DOODLES } from "../../src/data/generated/doodleMap";
import { doodleMarkup } from "../../src/doodles/doodleMarkup";
import { PADDING, specViewBox, type ViewBox } from "../../src/doodles/renderSvg";
import { sampleTimeline } from "../../src/doodles/rig";
import { DOODLE_SPECS } from "../../src/doodles/specs";

const wallPushUp = DOODLE_SPECS.find((spec) => spec.slug === "wall-push-up")!;
const wallTimeline = sampleTimeline(wallPushUp);
const wallFramed = specViewBox(wallPushUp, wallTimeline);
const wallTight = specViewBox(wallPushUp, wallTimeline, { tight: true });

function viewBoxOf(svg: string): ViewBox {
  const match = /viewBox="([^"]+)"/.exec(svg);
  expect(match).not.toBeNull();
  const [x = 0, y = 0, w = 0, h = 0] = match![1]!.split(" ").map(Number);
  return { x, y, w, h };
}

describe("tight framing: the drawing without the square widening", () => {
  it("keeps the height and centre and narrows a standing figure", () => {
    expect(wallTight.h).toBeCloseTo(wallFramed.h, 5);
    expect(wallTight.y).toBeCloseTo(wallFramed.y, 5);
    expect(wallTight.w).toBeLessThan(wallFramed.w);
    expect(wallTight.x + wallTight.w / 2).toBeCloseTo(wallFramed.x + wallFramed.w / 2, 5);
  });

  it("is never wider than the framed view, and equals it when the drawing is already wide", () => {
    for (const spec of DOODLE_SPECS.slice(0, 30)) {
      const timeline = sampleTimeline(spec);
      const framed = specViewBox(spec, timeline);
      const tight = specViewBox(spec, timeline, { tight: true });
      expect(tight.w, spec.slug).toBeLessThanOrEqual(framed.w + 1e-6);
      expect(tight.w, spec.slug).toBeGreaterThanOrEqual(2 * PADDING);
      if (framed.w > framed.h + 1e-6) {
        expect(tight, spec.slug).toEqual(framed);
      }
    }
  });
});

describe("doodleMarkup with tight", () => {
  it("renders the tight viewBox and leaves the default markup alone", () => {
    const path = GENERATED_DOODLES[wallPushUp.id]!;
    const tight = viewBoxOf(doodleMarkup(path, "Wall push-up", { tight: true }));
    expect(tight.x).toBeCloseTo(wallTight.x, 0);
    expect(tight.w).toBeCloseTo(wallTight.w, 0);
    expect(viewBoxOf(doodleMarkup(path, "Wall push-up")).w).toBeCloseTo(wallFramed.w, 0);
  });
});
