import { describe, expect, it } from "vitest";
import {
  REST_ADD_SECONDS,
  shouldAddRest,
  shouldOfferRestedGoOn,
} from "../../src/ui/restPulse";
import { REST_EXTEND } from "../../src/voice/lines";
import { GET_READY_AT_SECONDS_LEFT } from "../../src/voice/restCue";

describe("shouldOfferRestedGoOn", () => {
  it.each(["very_light", "light"] as const)(
    "asks when the pulse is %s just above Get ready",
    (zone) => {
      expect(
        shouldOfferRestedGoOn({
          zone,
          secondsLeft: GET_READY_AT_SECONDS_LEFT + 1,
          alreadyAsked: false,
        }),
      ).toBe(true);
    },
  );

  it.each(["moderate", "hard", "maximum"] as const)(
    "stays quiet in %s",
    (zone) => {
      expect(
        shouldOfferRestedGoOn({ zone, secondsLeft: 40, alreadyAsked: false }),
      ).toBe(false);
    },
  );

  it("asks only once", () => {
    expect(
      shouldOfferRestedGoOn({
        zone: "very_light",
        secondsLeft: 40,
        alreadyAsked: true,
      }),
    ).toBe(false);
  });

  it("stays quiet in the Get ready window", () => {
    expect(
      shouldOfferRestedGoOn({
        zone: "very_light",
        secondsLeft: GET_READY_AT_SECONDS_LEFT,
        alreadyAsked: false,
      }),
    ).toBe(false);
  });

  it("stays quiet without a reading", () => {
    expect(
      shouldOfferRestedGoOn({
        zone: null,
        secondsLeft: 40,
        alreadyAsked: false,
      }),
    ).toBe(false);
  });
});

describe("shouldAddRest", () => {
  it.each(["moderate", "hard", "maximum"] as const)(
    "adds time while the pulse is in %s",
    (zone) => {
      expect(shouldAddRest(zone)).toBe(true);
    },
  );

  it("ends the rest when the pulse is light or very light", () => {
    expect(shouldAddRest("light")).toBe(false);
    expect(shouldAddRest("very_light")).toBe(false);
  });

  it("ends the rest when there is no reading", () => {
    expect(shouldAddRest(null)).toBe(false);
  });
});

describe("REST_EXTEND copy", () => {
  it("names the same seconds the timer adds", () => {
    expect(REST_EXTEND.text).toBe(
      `Still up, mate. Another ${REST_ADD_SECONDS}.`,
    );
  });
});
