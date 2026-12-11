/**
 * Heatmap colour system: palettes, banding and contrast stretch.
 *
 * - Spectrum: many-hue, intuitive red → orange → yellow → green → teal → cyan. Most colours,
 *   but red/green neighbours are hard to tell apart with red-green colour-vision deficiency.
 * - Plasma: perceptually uniform multi-hue (lightness rises monotonically); colour-blind safe.
 * - Diverging: blue ↔ red around a neutral grey midpoint; the calmest view.
 */
import type { ClearanceStatus } from '../engine/heatmapCalculator';

export type PaletteId = 'spectrum' | 'plasma' | 'diverging';
export type Shading = 'smooth' | 'banded';

type Rgb = [number, number, number];

const hex = (h: string): Rgb => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const stops = (list: [number, string][]): [number, Rgb][] => list.map(([s, h]) => [s, hex(h)]);

export const PALETTES: Record<PaletteId, { label: string; note: string; stops: [number, Rgb][] }> = {
  spectrum: {
    label: 'Spectrum',
    note: 'Most hues. Red/green neighbours can be hard to separate with colour blindness — use Plasma if so.',
    stops: stops([
      [0, '#4c0519'],
      [10, '#9f1239'],
      [20, '#dc2626'],
      [30, '#f97316'],
      [40, '#fbbf24'],
      [50, '#fde047'],
      [60, '#bef264'],
      [70, '#4ade80'],
      [80, '#10b981'],
      [90, '#06b6d4'],
      [100, '#a5f3fc'],
    ]),
  },
  plasma: {
    label: 'Plasma',
    note: 'Perceptually even and colour-blind safe: brighter always means better.',
    stops: stops([
      [0, '#0d0887'],
      [12.5, '#46039f'],
      [25, '#7201a8'],
      [37.5, '#9c179e'],
      [50, '#bd3786'],
      [62.5, '#d8576b'],
      [75, '#ed7953'],
      [87.5, '#fb9f3a'],
      [100, '#f0f921'],
    ]),
  },
  diverging: {
    label: 'Diverging',
    note: 'Two hues around a grey midpoint: red = weak, blue = strong.',
    stops: stops([
      [0, '#f4a3a3'],
      [20, '#eb6263'],
      [38, '#9a3c3d'],
      [50, '#383838'],
      [62, '#1b569a'],
      [80, '#338ced'],
      [100, '#a9d0f8'],
    ]),
  },
};

export const BAND_STEP = 5;

export interface DisplaySettings {
  palette: PaletteId;
  shading: Shading;
  /** Stretch colours over this scenario's min–max score instead of the fixed 0–100 scale. */
  stretch: boolean;
  showGrid: boolean;
  showScores: boolean;
  showShotPath: boolean;
  /** Court geometry overlay: reply cone, recovery bisector, shot angles. */
  showAngles: boolean;
  /** Crop the run-off so the court fills the view. */
  zoomCourt: boolean;
}

export const DEFAULT_DISPLAY: DisplaySettings = {
  palette: 'spectrum',
  shading: 'banded',
  stretch: false,
  showGrid: false,
  showScores: false,
  showShotPath: true,
  showAngles: false,
  // Phones get the zoomed court: the run-off to the fence costs too much screen.
  zoomCourt: typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches,
};

export function paletteRgb(palette: PaletteId, value: number): Rgb {
  const list = PALETTES[palette].stops;
  const s = Math.min(100, Math.max(0, value));
  for (let i = 1; i < list.length; i++) {
    const [s1, c1] = list[i]!;
    const [s0, c0] = list[i - 1]!;
    if (s <= s1) {
      const t = (s - s0) / (s1 - s0);
      return [0, 1, 2].map((k) => Math.round(c0[k]! + (c1[k]! - c0[k]!) * t)) as Rgb;
    }
  }
  return list[list.length - 1]![1];
}

/** Map a raw 0–100 score to the 0–100 colour position, applying stretch and banding. */
export function colourPosition(score: number, d: Pick<DisplaySettings, 'shading' | 'stretch'>, range: [number, number]): number {
  let v = score;
  if (d.stretch) {
    const [lo, hi] = range;
    v = hi > lo ? ((score - lo) / (hi - lo)) * 100 : 50;
  }
  if (d.shading === 'banded') v = Math.min(100, Math.floor(v / BAND_STEP) * BAND_STEP + BAND_STEP / 2);
  return v;
}

export const rgbCss = ([r, g, b]: Rgb) => `rgb(${r}, ${g}, ${b})`;

/** Relative luminance, for picking legible label ink over a colour. */
export function isLight([r, g, b]: Rgb): boolean {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 140;
}

export function legendGradient(palette: PaletteId, shading: Shading): string {
  if (shading === 'banded') {
    const parts: string[] = [];
    for (let s = 0; s < 100; s += BAND_STEP) {
      const c = rgbCss(paletteRgb(palette, s + BAND_STEP / 2));
      parts.push(`${c} ${s}%`, `${c} ${s + BAND_STEP}%`);
    }
    return `linear-gradient(to right, ${parts.join(', ')})`;
  }
  return `linear-gradient(to right, ${PALETTES[palette].stops.map(([s, c]) => `${rgbCss(c)} ${s}%`).join(', ')})`;
}

/** Reserved status colours: always paired with an icon and a label, never colour alone. */
export const STATUS_STYLE: Record<ClearanceStatus, { label: string; icon: string; color: string; text: string }> = {
  cleared: { label: 'Go', icon: '✓', color: '#0aac23', text: '#ffffff' },
  caution: { label: 'Risky', icon: '!', color: '#fbb315', text: '#0b0b0b' },
  denied: { label: 'Avoid', icon: '✕', color: '#dc3c3d', text: '#ffffff' },
};
