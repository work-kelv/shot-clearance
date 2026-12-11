/**
 * Site colour themes inspired by the four Grand Slams' courts and brand colours (approximate palettes,
 * no logos or names used as branding). Each theme swaps the accent scale (the classes written as
 * `lime-*`), the page and panel backgrounds, and the court surface, through CSS variables.
 */
export type SlamTheme = 'ao' | 'rg' | 'wimbledon' | 'uso';

export const DEFAULT_THEME: SlamTheme = 'wimbledon';

interface ThemeSpec {
  label: string;
  /** Short description of where the colours come from. */
  blurb: string;
  /** Swatches shown in the picker: accent, court, surround. */
  swatches: [string, string, string];
  vars: Record<string, string>;
}

const accent = (c100: string, c200: string, c300: string, c400: string) => ({
  '--color-lime-100': c100,
  '--color-lime-200': c200,
  '--color-lime-300': c300,
  '--color-lime-400': c400,
});

/** Light-mode remap: Tailwind's white / black / slate / sky … classes become ink and tints on a light page. */
const lightInk = (ink: string, secondary: Record<'50' | '100' | '200' | '300' | '400', string>) => ({
  'color-scheme': 'light',
  '--app-ink': ink,
  '--color-white': ink,
  '--color-black': '#b5ae9e',
  '--color-slate-100': '#241a2e',
  '--color-slate-200': '#2e2539',
  '--color-slate-300': '#423a4e',
  '--color-slate-400': '#5b5468',
  '--color-slate-500': '#777184',
  '--color-slate-600': '#9893a1',
  '--color-sky-50': secondary['50'],
  '--color-sky-100': secondary['100'],
  '--color-sky-200': secondary['200'],
  '--color-sky-300': secondary['300'],
  '--color-sky-400': secondary['400'],
  '--color-rose-200': '#9f1239',
  '--color-rose-300': '#be123c',
  '--color-amber-200': '#92400e',
  '--color-amber-300': '#b45309',
  '--color-emerald-200': '#065f46',
  '--color-orange-200': '#9a3412',
  '--color-violet-200': '#5b21b6',
});

/** Warm dark-mode greys (for clay). */
const warmGreys = {
  '--app-ink': '#f3e6da',
  '--color-slate-100': '#fbf1e8',
  '--color-slate-200': '#efdfd1',
  '--color-slate-300': '#dcc6b4',
  '--color-slate-400': '#b39a86',
  '--color-slate-500': '#8a7362',
  '--color-slate-600': '#6b5747',
};

export const SLAM_THEMES: Record<SlamTheme, ThemeSpec> = {
  ao: {
    // Rod Laver Arena: a deeper blue playing court inside a lighter blue surround, dark arena.
    label: 'Australian Open',
    blurb: 'Deep blue court, lighter blue surround, dark arena.',
    swatches: ['#4fc3f7', '#3d8fd2', '#58aeea'],
    vars: {
      ...accent('#d6f1fd', '#a5e0fa', '#4fc3f7', '#22aee8'),
      '--on-accent': '#04121f',
      '--app-bg': '#0a1520',
      '--panel-bg': '#11202f',
      '--court-frame': '#0f1c2b',
      '--court-runoff': '#58aeea',
      '--court-in': '#3d8fd2',
      '--court-stroke': '#2f75b0',
      '--court-label': '#0c3a5e',
    },
  },
  rg: {
    // Court Philippe-Chatrier: terre battue in warm light, deep green walls, sunset glow.
    label: 'Roland-Garros',
    blurb: 'Clay orange throughout, warm browns, deep green walls.',
    swatches: ['#f07a35', '#b85d27', '#0d3b2c'],
    vars: {
      ...accent('#fdd3b5', '#f9a46e', '#f07a35', '#e2621c'),
      ...warmGreys,
      '--on-accent': '#1a0e08',
      '--color-white': '#fff0e3',
      '--color-black': '#120804',
      '--app-bg': '#2a1209',
      '--panel-bg': '#3a1b0d',
      '--color-sky-100': '#c9f0d8',
      '--color-sky-200': '#9fdcb8',
      '--color-sky-300': '#6cc495',
      '--color-sky-400': '#3fa874',
      '--court-frame': '#0d3b2c',
      '--court-runoff': '#a9521f',
      '--court-in': '#b85d27',
      '--court-stroke': '#7a3412',
      '--court-label': '#f6d2bb',
    },
  },
  wimbledon: {
    // Centre Court: white-clad tradition, striped grass, dark green walls, purple and green.
    label: 'Wimbledon',
    blurb: 'White, traditional: striped grass, green and purple.',
    swatches: ['#f4f1e8', '#6e8f45', '#4e2a84'],
    vars: {
      ...accent('#08472a', '#0b5a32', '#0f6b3c', '#0f6b3c'),
      ...lightInk('#1e1230', { '50': '#2e1650', '100': '#3b1d63', '200': '#4e2a84', '300': '#5c3597', '400': '#6b44a8' }),
      '--on-accent': '#ffffff',
      '--app-bg': '#f4f1e8',
      '--panel-bg': '#ffffff',
      '--court-frame': '#2b443b',
      '--court-runoff': '#5f803a',
      '--court-in': '#6e8f45',
      '--court-stripe': 'rgba(255,255,255,0.07)',
      '--court-stroke': '#3f5a2a',
      '--court-label': '#eef4e2',
    },
  },
  uso: {
    // Arthur Ashe: blue court inside a green surround, navy stadium, yellow highlights.
    label: 'US Open',
    blurb: 'Blue court, green surround, navy stadium, yellow accent.',
    swatches: ['#ffd23f', '#4f78c0', '#64926e'],
    vars: {
      ...accent('#fff1c2', '#ffe383', '#ffd23f', '#f5c400'),
      '--on-accent': '#0b1526',
      '--app-bg': '#081429',
      '--panel-bg': '#0e1f3c',
      '--court-frame': '#0d1b33',
      '--court-runoff': '#64926e',
      '--court-in': '#4f78c0',
      '--court-stroke': '#2c4f80',
      '--court-label': '#e3efe5',
    },
  },
};

export const SLAM_ORDER: SlamTheme[] = ['ao', 'rg', 'wimbledon', 'uso'];

const KEY = 'shotclearance.theme';

export function savedTheme(): SlamTheme {
  try {
    const t = localStorage.getItem(KEY) as SlamTheme | null;
    return t && t in SLAM_THEMES ? t : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function applyTheme(t: SlamTheme) {
  const root = document.documentElement;
  // Clear every variable any theme sets, so switching themes never leaves stale overrides.
  for (const spec of Object.values(SLAM_THEMES)) for (const k of Object.keys(spec.vars)) root.style.removeProperty(k);
  for (const [k, v] of Object.entries(SLAM_THEMES[t].vars)) root.style.setProperty(k, v);
  root.dataset.slam = t;
  try {
    localStorage.setItem(KEY, t);
  } catch {
    // ignore
  }
}
