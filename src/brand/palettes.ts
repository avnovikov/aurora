/**
 * The eight dawn palettes. Values are copied from `docs/design/DESIGN.md` (front matter,
 * `palettes:`) and are already contrast-checked; change them there first.
 * Heart-rate band colours live here too: they are chosen per palette so the
 * training pulse stays readable on that palette's surface.
 */

import { HEART_RATE_ZONES, type HeartRateZone } from "../pulse/hrZones";

export const COLOUR_ROLES = [
  "background",
  "surface",
  "foreground",
  "muted",
  "accent",
  "onAccent",
  "alert",
  "edge",
  "controlEdge",
] as const;

export type ColourRole = (typeof COLOUR_ROLES)[number];

export const PALETTE_KEYS = ["rassvet", "alvorada", "ushas", "revontulet", "fajr", "eos", "zorya", "shachar"] as const;

export type PaletteKey = (typeof PALETTE_KEYS)[number];

export interface Palette {
  key: PaletteKey;
  label: string;
  language: string;
  meaning: string;
  colors: Record<ColourRole, string>;
  /** Band colours for the training pulse, each at least 4.5:1 on `surface`. */
  heartRate: Record<HeartRateZone, string>;
}

export const DEFAULT_PALETTE: PaletteKey = "rassvet";

export const PALETTES: readonly Palette[] = [
  {
    key: "rassvet",
    label: "Rassvet",
    language: "Russian",
    meaning: "Dawn. The soul mark; brass on near-black.",
    colors: {
      background: "#070708",
      surface: "#121214",
      foreground: "#e8e8ea",
      muted: "#9a9a9e",
      accent: "#c4a574",
      onAccent: "#070708",
      alert: "#e15a4a",
      edge: "#2a2a2e",
      controlEdge: "#636369",
    },
    heartRate: {
      very_light: "#8eb6ff",
      light: "#7dcea0",
      moderate: "#e6c98a",
      hard: "#f0a04a",
      maximum: "#ff7a6e",
    },
  },
  {
    key: "alvorada",
    label: "Alvorada",
    language: "Portuguese",
    meaning: "Daybreak. Full morning light; ink on paper.",
    colors: {
      background: "#f4f1ea",
      surface: "#ffffff",
      foreground: "#161514",
      muted: "#5f5b55",
      accent: "#8a6420",
      onAccent: "#ffffff",
      alert: "#b3261e",
      edge: "#dcd6ca",
      controlEdge: "#8a847a",
    },
    heartRate: {
      very_light: "#1a4f8b",
      light: "#146c3e",
      moderate: "#8a5a12",
      hard: "#b45309",
      maximum: "#9f1d1d",
    },
  },
  {
    key: "ushas",
    label: "Ushas",
    language: "Sanskrit",
    meaning: "The Vedic goddess of dawn. Fluorescent orange page, plum-black type, violet accent.",
    colors: {
      background: "#ff6a1a",
      surface: "#ff8a45",
      foreground: "#1f0a14",
      muted: "#4a1608",
      accent: "#3a1270",
      onAccent: "#ffffff",
      alert: "#5c0030",
      edge: "#e05200",
      controlEdge: "#6a1e00",
    },
    heartRate: {
      very_light: "#102a6b",
      light: "#0c3d22",
      moderate: "#2a0a52",
      hard: "#3a1200",
      maximum: "#4a0028",
    },
  },
  {
    key: "revontulet",
    label: "Revontulet",
    language: "Finnish",
    meaning: "Northern lights, literally fox fires. Lime page, black type, web blue accent.",
    colors: {
      background: "#99ff33",
      surface: "#c2ff80",
      foreground: "#000000",
      muted: "#2b4a0a",
      accent: "#0033cc",
      onAccent: "#ffffff",
      alert: "#a3001b",
      edge: "#7ad61f",
      controlEdge: "#3d6b0f",
    },
    heartRate: {
      very_light: "#0033aa",
      light: "#064a22",
      moderate: "#5c3200",
      hard: "#8b0018",
      maximum: "#1a0a00",
    },
  },
  {
    key: "fajr",
    label: "Fajr",
    language: "Arabic",
    meaning: "First light before sunrise, while the sky is still violet. Violet column, white type, fluorescent orange accent.",
    colors: {
      background: "#5b2a86",
      surface: "#4c2073",
      foreground: "#ffffff",
      muted: "#e6d4f5",
      accent: "#ff9a3d",
      onAccent: "#1f0a14",
      alert: "#ff9ad2",
      edge: "#7a4aa8",
      controlEdge: "#c7a8e6",
    },
    heartRate: {
      very_light: "#9ec1ff",
      light: "#9ee6b8",
      moderate: "#ffb15a",
      hard: "#ffe27a",
      maximum: "#ffb0dc",
    },
  },
  {
    key: "eos",
    label: "Eos",
    language: "Greek",
    meaning: "The rosy-fingered dawn goddess. Warm paper, fluorescent magenta accent.",
    colors: {
      background: "#fbf6ee",
      surface: "#ffffff",
      foreground: "#1a0f14",
      muted: "#6b5560",
      accent: "#d0006f",
      onAccent: "#ffffff",
      alert: "#b33a00",
      edge: "#f2d2de",
      controlEdge: "#8a6f7a",
    },
    heartRate: {
      very_light: "#1a4f8b",
      light: "#146c3e",
      moderate: "#8a4a00",
      hard: "#a33b00",
      maximum: "#9a0058",
    },
  },
  {
    key: "zorya",
    label: "Zorya",
    language: "Ukrainian",
    meaning: "The dawn star and the Slavic dawn goddess. Sky-blue page, white type, sunflower accent.",
    colors: {
      background: "#0057b7",
      surface: "#004a9c",
      foreground: "#ffffff",
      muted: "#d6e6ff",
      accent: "#ffd500",
      onAccent: "#0b1a33",
      alert: "#ffccd5",
      edge: "#2a74c9",
      controlEdge: "#9fc3f0",
    },
    heartRate: {
      very_light: "#bfe0ff",
      light: "#a8f0c0",
      moderate: "#ffd500",
      hard: "#ffb15a",
      maximum: "#ffb0dc",
    },
  },
  {
    key: "shachar",
    label: "Shachar",
    language: "Hebrew",
    meaning: "Dawn. Pastel apricot page, ink type, tekhelet blue accent.",
    colors: {
      background: "#ffd9c7",
      surface: "#ffe9de",
      foreground: "#1a0f14",
      muted: "#5c4038",
      accent: "#1f4fa3",
      onAccent: "#ffffff",
      alert: "#a3001b",
      edge: "#f2bfa8",
      controlEdge: "#8a6a5e",
    },
    heartRate: {
      very_light: "#1a4f8b",
      light: "#146c3e",
      moderate: "#7a4a00",
      hard: "#a33b00",
      maximum: "#9a0058",
    },
  },
];

export function isPaletteKey(value: unknown): value is PaletteKey {
  return typeof value === "string" && (PALETTE_KEYS as readonly string[]).includes(value);
}

/** The palette for `key`, or Rassvet when the key is unknown. */
export function paletteFor(key: unknown): Palette {
  const wanted = isPaletteKey(key) ? key : DEFAULT_PALETTE;
  return PALETTES.find((palette) => palette.key === wanted)!;
}

/** CSS custom property for a role: `onAccent` → `--on-accent`. */
export function roleVariable(role: ColourRole): string {
  return "--" + role.replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase());
}

/** CSS custom property for a heart-rate band: `very_light` → `--hr-very-light`. */
export function heartRateVariable(zone: HeartRateZone): string {
  return `--hr-${zone.replaceAll("_", "-")}`;
}

function applyColourRoles(html: HTMLElement, palette: Palette): void {
  for (const role of COLOUR_ROLES) {
    html.style.setProperty(roleVariable(role), palette.colors[role]);
  }
}

function applyHeartRateColours(html: HTMLElement, palette: Palette): void {
  for (const zone of HEART_RATE_ZONES) {
    html.style.setProperty(heartRateVariable(zone), palette.heartRate[zone]);
  }
}

/**
 * Recolours the app: `data-palette` on `<html>`, the role custom properties,
 * the heart-rate band colours, and the browser/status-bar theme colour.
 * Returns the key actually applied.
 */
export function applyPalette(key: unknown, doc: Document = document): PaletteKey {
  const palette = paletteFor(key);
  const html = doc.documentElement;
  html.setAttribute("data-palette", palette.key);
  applyColourRoles(html, palette);
  applyHeartRateColours(html, palette);
  const meta = doc.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) {
    meta.content = palette.colors.background;
  }
  return palette.key;
}
