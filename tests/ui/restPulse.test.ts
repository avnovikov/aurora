import { describe, expect, it } from "vitest";
import {
  REST_ADD_SECONDS,
  shouldAddRest,
  shouldOfferRestedGoOn,
  type RestedOfferInput,
} from "../../src/ui/restPulse";
import { REST_EXTEND } from "../../src/voice/lines";
import { GET_READY_AT_SECONDS_LEFT } from "../../src/voice/restCue";

const REST_DURATION_60 = 60;
/** 3/4 of a 60s rest has elapsed when 15 seconds remain. */
const AFTER_THREE_QUARTERS_60 = 15;
/** Still one second short of 3/4 on a 60s rest. */
const JUST_BEFORE_THREE_QUARTERS_60 = 16;

function restedOffer(
  overrides: Partial<RestedOfferInput> = {},
): RestedOfferInput {
  return {
    zone: "very_light",
    secondsLeft: AFTER_THREE_QUARTERS_60,
    restDuration: REST_DURATION_60,
    alreadyAsked: false,
    ...overrides,
  };
}

describe("shouldOfferRestedGoOn", () => {
  it.each(["very_light", "light"] as const)(
    "asks when the pulse is %s after 3/4 of rest and just above Get ready",
    (zone) => {
      expect(
        shouldOfferRestedGoOn(
          restedOffer({ zone, secondsLeft: GET_READY_AT_SECONDS_LEFT + 1 }),
        ),
      ).toBe(true);
    },
  );

  it("asks at the 3/4 mark of a 60s rest when the pulse is very light", () => {
    expect(shouldOfferRestedGoOn(restedOffer())).toBe(true);
  });

  it("stays quiet before 3/4 of rest even when the pulse is very light", () => {
    expect(
      shouldOfferRestedGoOn(
        restedOffer({ secondsLeft: JUST_BEFORE_THREE_QUARTERS_60 }),
      ),
    ).toBe(false);
  });

  it("stays quiet as soon as rest starts when the pulse is already very light", () => {
    expect(
      shouldOfferRestedGoOn(restedOffer({ secondsLeft: REST_DURATION_60 })),
    ).toBe(false);
  });

  it.each(["moderate", "hard", "maximum"] as const)(
    "stays quiet in %s after 3/4 of rest",
    (zone) => {
      expect(shouldOfferRestedGoOn(restedOffer({ zone }))).toBe(false);
    },
  );

  it("asks only once", () => {
    expect(shouldOfferRestedGoOn(restedOffer({ alreadyAsked: true }))).toBe(
      false,
    );
  });

  it("stays quiet in the Get ready window", () => {
    expect(
      shouldOfferRestedGoOn(
        restedOffer({ secondsLeft: GET_READY_AT_SECONDS_LEFT }),
      ),
    ).toBe(false);
  });

  it("stays quiet without a reading", () => {
    expect(shouldOfferRestedGoOn(restedOffer({ zone: null }))).toBe(false);
  });

  it("stays quiet on a 30s rest, including the Get ready door", () => {
    expect(
      shouldOfferRestedGoOn(
        restedOffer({
          secondsLeft: AFTER_THREE_QUARTERS_60,
          restDuration: REST_ADD_SECONDS,
        }),
      ),
    ).toBe(false);
    expect(
      shouldOfferRestedGoOn(
        restedOffer({
          secondsLeft: GET_READY_AT_SECONDS_LEFT + 1,
          restDuration: REST_ADD_SECONDS,
        }),
      ),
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
