import { describe, expect, it } from "vitest";
import { heartRateZone } from "../../src/pulse/hrZones";

const maxBpm = 185;

describe("heartRateZone", () => {
  it("places a reading in one of five Polar bands from max heart rate", () => {
    expect(heartRateZone(110, maxBpm)).toBe("very_light");
    expect(heartRateZone(111, maxBpm)).toBe("light");
    expect(heartRateZone(129, maxBpm)).toBe("light");
    expect(heartRateZone(130, maxBpm)).toBe("moderate");
    expect(heartRateZone(140, maxBpm)).toBe("moderate");
    expect(heartRateZone(147, maxBpm)).toBe("moderate");
    expect(heartRateZone(148, maxBpm)).toBe("hard");
    expect(heartRateZone(166, maxBpm)).toBe("hard");
    expect(heartRateZone(167, maxBpm)).toBe("maximum");
  });

  it("keeps a pulse below 50% of max in very light and a pulse above max in maximum", () => {
    expect(heartRateZone(40, maxBpm)).toBe("very_light");
    expect(heartRateZone(200, maxBpm)).toBe("maximum");
  });

  it("rejects a reading or max that cannot form bands", () => {
    expect(() => heartRateZone(Number.NaN, maxBpm)).toThrow(/bpm/);
    expect(() => heartRateZone(120, 0)).toThrow(/max/);
  });
});
