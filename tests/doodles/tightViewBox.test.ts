import { describe, expect, it } from "vitest";
import { GENERATED_DOODLES } from "../../src/data/generated/doodleMap";
import { doodleMarkup } from "../../src/doodles/doodleMarkup";
import { PADDING, specViewBox, tightViewBox } from "../../src/doodles/renderSvg";
import { DOODLE_SPECS } from "../../src/doodles/specs";

const wallPushUp = DOODLE_SPECS.find((spec) => spec.slug === "wall-push-up")!;

function viewBoxOf(svg: string): number[] {
  const match = /viewBox="([^"]+)"/.exec(svg);
  expect(match).not.toBeNull();
  return match![1]!.split(" ").map(Number);
}

describe("tightViewBox: the drawing without the square widening", () => {
  it("keeps the height and narrows a standing figure", () => {
    const wide = specViewBox(wallPushUp);
    const tight = tightViewBox(wallPushUp);
    expect(tight.h).toBeCloseTo(wide.h, 5);
    expect(tight.y).toBeCloseTo(wide.y, 5);
    expect(tight.w).toBeLessThan(wide.w);
    // Still centred inside the square frame.
    expect(tight.x + tight.w / 2).toBeCloseTo(wide.x + wide.w / 2, 5);
  });

  it("is never wider than the framed view, and equals it when the drawing is already wide", () => {
    for (const spec of DOODLE_SPECS.slice(0, 60)) {
      const wide = specViewBox(spec);
      const tight = tightViewBox(spec);
      expect(tight.w, spec.slug).toBeLessThanOrEqual(wide.w + 1e-6);
      expect(tight.w, spec.slug).toBeGreaterThanOrEqual(2 * PADDING);
      if (wide.w > wide.h + 1e-6) {
        expect(tight, spec.slug).toEqual(wide);
      }
    }
  });
});

describe("doodleMarkup with tight", () => {
  it("swaps in the tight viewBox and leaves the default markup alone", () => {
    const path = GENERATED_DOODLES[wallPushUp.id]!;
    const tight = tightViewBox(wallPushUp);
    const box = viewBoxOf(doodleMarkup(path, "Wall push-up", { tight: true }));
    expect(box[0]).toBeCloseTo(tight.x, 0);
    expect(box[2]).toBeCloseTo(tight.w, 0);
    const wide = specViewBox(wallPushUp);
    expect(viewBoxOf(doodleMarkup(path, "Wall push-up"))[2]).toBeCloseTo(wide.w, 0);
  });
});
