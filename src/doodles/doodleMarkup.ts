import { EXERCISE_GRAPH } from "../data/exerciseGraph";
import { GENERATED_DOODLES } from "../data/generated/doodleMap";
import { escapeHtml } from "../library/present";
import { fmt, renderDoodleSvg, tightViewBox } from "./renderSvg";
import type { DoodleSpec } from "./rig";
import { DOODLE_SPECS } from "./specs";

/** Generated path → spec, so call sites that only hold a path still inline. */
const SPEC_BY_PATH = new Map<string, DoodleSpec>(
  DOODLE_SPECS.flatMap((spec): [string, DoodleSpec][] => {
    const path = GENERATED_DOODLES[spec.id];
    return path ? [[path, spec]] : [];
  }),
);

/** Rendered SVG per spec id: sampling the timeline is the expensive part. */
const SVG_CACHE = new Map<string, string>();

function svgFor(spec: DoodleSpec): string {
  let svg = SVG_CACHE.get(spec.id);
  if (svg === undefined) {
    svg = renderDoodleSvg(spec).trim();
    SVG_CACHE.set(spec.id, svg);
  }
  return svg;
}

/**
 * Drop cached SVGs. Colours use CSS variables so a palette change does not
 * require this; call when specs change or tests need a clean cache.
 */
export function clearDoodleCache(): void {
  SVG_CACHE.clear();
  TIGHT_CACHE.clear();
}

/**
 * Pre-render doodles for a session (warm-up / cool-down / work) so the first
 * station animates immediately. Safe to call with missing ids/paths.
 */
export function prefetchDoodles(idsOrPaths: readonly (string | undefined)[]): void {
  for (const idOrPath of idsOrPaths) {
    if (!idOrPath) {
      continue;
    }
    const spec = animatedSpecFor(idOrPath);
    if (spec) {
      svgFor(spec);
    }
  }
}

/** Animated spec for an exercise id or doodle path, when one exists. */
function animatedSpecFor(idOrPath: string): DoodleSpec | undefined {
  const path = resolveDoodlePath(idOrPath);
  return path ? SPEC_BY_PATH.get(path) : undefined;
}

/** The doodle path an exercise shows (hand-drawn or animated), or the path itself. */
function resolveDoodlePath(idOrPath: string): string | undefined {
  return idOrPath.startsWith("/") ? idOrPath : EXERCISE_GRAPH[idOrPath]?.doodlePath;
}

/**
 * Doodle markup for an exercise id or a doodle path. An animated doodle is
 * inlined as `<svg class="doodle">` so its `var(--doodle-…)` colours follow the
 * active palette; a hand-drawn JPG stays an `<img class="doodle">`.
 */
/** Tight viewBox attribute per spec id (sampling again is the expensive part). */
const TIGHT_CACHE = new Map<string, string>();

function tightViewBoxAttr(spec: DoodleSpec): string {
  let attr = TIGHT_CACHE.get(spec.id);
  if (attr === undefined) {
    const box = tightViewBox(spec);
    attr = [box.x, box.y, box.w, box.h].map(fmt).join(" ");
    TIGHT_CACHE.set(spec.id, attr);
  }
  return attr;
}

export interface DoodleMarkupOptions {
  /** Crop to the drawing (no square widening), for small spots that need the figure big. */
  tight?: boolean;
}

export function doodleMarkup(
  idOrPath: string | undefined,
  title: string,
  options: DoodleMarkupOptions = {},
): string {
  if (!idOrPath) {
    return "";
  }
  const path = resolveDoodlePath(idOrPath);
  if (!path) {
    return "";
  }
  const label = `Doodle for ${escapeHtml(title)}`;
  const spec = SPEC_BY_PATH.get(path);
  if (!spec) {
    return `<img class="doodle" src="${escapeHtml(path)}" alt="${label}" />`;
  }
  const svg = svgFor(spec).replace(
    /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"([^>]*) aria-label="[^"]*">\s*<title>[^<]*<\/title>/,
    `<svg class="doodle" xmlns="http://www.w3.org/2000/svg"$1 aria-label="${label}">`,
  );
  return options.tight ? svg.replace(/viewBox="[^"]*"/, `viewBox="${tightViewBoxAttr(spec)}"`) : svg;
}
