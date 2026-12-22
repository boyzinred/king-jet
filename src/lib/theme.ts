// Theme model, presets, palette generation and application to CSS variables.

export type BrushName = 'peach' | 'mint' | 'rose' | 'sky' | 'butter';
export const BRUSHES: { name: BrushName; label: string; meaning: string }[] = [
  { name: 'peach', label: 'Peach', meaning: 'Look here: key squares, outposts, weaknesses' },
  { name: 'mint', label: 'Mint', meaning: 'Good ideas, plans and strong pieces' },
  { name: 'rose', label: 'Rose', meaning: 'Threats and targets' },
  { name: 'sky', label: 'Sky', meaning: 'Information: space, diagonals, reach' },
  { name: 'butter', label: 'Butter', meaning: 'Pieces worth noticing' },
];

export interface Theme {
  id: string;
  name: string;
  builtIn?: boolean;
  dark: boolean;
  colors: {
    bg: string;
    panel: string;
    panelAlt: string;
    text: string;
    muted: string;
    accent: string;
    accentText: string;
    border: string;
    boardLight: string;
    boardDark: string;
    lastMove: string;
    selected: string;
    coordLight: string;
    coordDark: string;
  };
  brushes: Record<BrushName, string>;
  pieces: { set: 'flat' | 'outline' | 'classic'; light: string; lightStroke: string; dark: string; darkStroke: string };
  fonts: { heading: string; body: string; mono: string; size: number };
  radius: number;
  /** How strongly square highlights are tinted (0–100). */
  highlight: number;
}

export const FONTS = {
  heading: ['Fraunces', 'Lora', 'DM Serif Display', 'Young Serif', 'Quicksand', 'Nunito', 'Space Grotesk', 'DM Sans'],
  body: ['DM Sans', 'Nunito', 'Inter', 'Quicksand', 'Lora', 'Atkinson Hyperlegible', 'Work Sans'],
  mono: ['DM Mono', 'JetBrains Mono', 'IBM Plex Mono', 'Space Mono'],
};

const base = (over: Partial<Theme> & Pick<Theme, 'id' | 'name' | 'colors' | 'brushes'>): Theme => ({
  builtIn: true,
  dark: false,
  pieces: { set: 'flat', light: '#FFFDF8', lightStroke: '#6E6878', dark: '#5E5873', darkStroke: '#3E3A4C' },
  fonts: { heading: 'Fraunces', body: 'DM Sans', mono: 'DM Mono', size: 15 },
  radius: 14,
  highlight: 62,
  ...over,
});

const softBrushes = { peach: '#F5AE86', mint: '#76C7A2', rose: '#EC8BA0', sky: '#86B3E6', butter: '#EFCF5E' };

export const PRESETS: Theme[] = [
  base({
    id: 'paper-pastel',
    name: 'Paper Pastel',
    colors: {
      bg: '#FBF8F4', panel: '#FFFFFF', panelAlt: '#F4EFE8', text: '#3D3A45', muted: '#8A8494', accent: '#9C8BD9',
      accentText: '#FFFFFF', border: '#ECE6DD', boardLight: '#F4EDE2', boardDark: '#B8CCB4', lastMove: '#F3DE92',
      selected: '#C9C0EE', coordLight: '#8FA88A', coordDark: '#F4EDE2',
    },
    brushes: softBrushes,
  }),
  base({
    id: 'lavender-haze',
    name: 'Lavender Haze',
    colors: {
      bg: '#F8F6FC', panel: '#FFFFFF', panelAlt: '#EFEBF8', text: '#3A3550', muted: '#8C86A3', accent: '#8E7CC3',
      accentText: '#FFFFFF', border: '#E6E0F3', boardLight: '#F1EEF9', boardDark: '#C8C2E4', lastMove: '#F6DFA0',
      selected: '#A9DCC8', coordLight: '#9C93C4', coordDark: '#F1EEF9',
    },
    brushes: softBrushes,
    pieces: { set: 'flat', light: '#FFFFFF', lightStroke: '#7A7296', dark: '#5B5280', darkStroke: '#3C3558' },
  }),
  base({
    id: 'sea-glass',
    name: 'Sea Glass',
    colors: {
      bg: '#F5FAF8', panel: '#FFFFFF', panelAlt: '#E9F3EF', text: '#2F4440', muted: '#7F9893', accent: '#5FA89A',
      accentText: '#FFFFFF', border: '#DCEBE6', boardLight: '#EEF5F1', boardDark: '#A8CFC4', lastMove: '#F4E2A1',
      selected: '#F3B9A4', coordLight: '#7DAEA1', coordDark: '#EEF5F1',
    },
    brushes: softBrushes,
    fonts: { heading: 'Quicksand', body: 'Nunito', mono: 'DM Mono', size: 15 },
    pieces: { set: 'flat', light: '#FFFFFF', lightStroke: '#5D7A74', dark: '#3F5E58', darkStroke: '#2A403C' },
  }),
  base({
    id: 'rosewater',
    name: 'Rosewater',
    colors: {
      bg: '#FDF7F6', panel: '#FFFFFF', panelAlt: '#F9ECEB', text: '#4A3539', muted: '#A08A8E', accent: '#D9849A',
      accentText: '#FFFFFF', border: '#F2E1E0', boardLight: '#FBEFEF', boardDark: '#E5BBC0', lastMove: '#F5E2A3',
      selected: '#B9D7EE', coordLight: '#C9959C', coordDark: '#FBEFEF',
    },
    brushes: { ...softBrushes, rose: '#E2738C' },
    fonts: { heading: 'Lora', body: 'DM Sans', mono: 'DM Mono', size: 15 },
    pieces: { set: 'flat', light: '#FFFDFB', lightStroke: '#8C6A70', dark: '#6B4A52', darkStroke: '#47303A' },
  }),
  base({
    id: 'butter-toast',
    name: 'Butter Toast',
    colors: {
      bg: '#FCF8EE', panel: '#FFFFFF', panelAlt: '#F6EED9', text: '#463D2C', muted: '#9D9179', accent: '#D2A24C',
      accentText: '#FFFFFF', border: '#EFE5CD', boardLight: '#FBF4DF', boardDark: '#E1C79B', lastMove: '#BFE0B0',
      selected: '#C9C0EE', coordLight: '#BFA273', coordDark: '#FBF4DF',
    },
    brushes: softBrushes,
    fonts: { heading: 'Young Serif', body: 'Nunito', mono: 'DM Mono', size: 15 },
    pieces: { set: 'flat', light: '#FFFDF7', lightStroke: '#7E6B4D', dark: '#5C4B36', darkStroke: '#3D3123' },
  }),
  base({
    id: 'plum-night',
    name: 'Plum Night',
    dark: true,
    colors: {
      bg: '#221F29', panel: '#2B2733', panelAlt: '#35303F', text: '#ECE8F3', muted: '#A39CB2', accent: '#B9A8F0',
      accentText: '#221F29', border: '#3D3747', boardLight: '#D9D2E8', boardDark: '#9286B2', lastMove: '#E8D58C',
      selected: '#8ED1B8', coordLight: '#7B6F9C', coordDark: '#D9D2E8',
    },
    brushes: { peach: '#F7B08A', mint: '#7ED6AE', rose: '#F28FA6', sky: '#8FBCF0', butter: '#F2D46A' },
    pieces: { set: 'flat', light: '#FFFDF8', lightStroke: '#5E5873', dark: '#3A3448', darkStroke: '#1F1B28' },
  }),
  base({
    id: 'midnight-mint',
    name: 'Midnight Mint',
    dark: true,
    colors: {
      bg: '#1B2224', panel: '#232C2E', panelAlt: '#2C3739', border: '#34403F', text: '#E6F0EC', muted: '#93A8A2',
      accent: '#8ED8C0', accentText: '#1B2224', boardLight: '#D6E8E0', boardDark: '#85AE9F', lastMove: '#EBD68E',
      selected: '#C3B6F0', coordLight: '#6A9486', coordDark: '#D6E8E0',
    },
    brushes: { peach: '#F7B08A', mint: '#7ED6AE', rose: '#F28FA6', sky: '#8FBCF0', butter: '#F2D46A' },
    fonts: { heading: 'Space Grotesk', body: 'Inter', mono: 'JetBrains Mono', size: 15 },
    pieces: { set: 'flat', light: '#FFFFFF', lightStroke: '#4D6660', dark: '#2E4540', darkStroke: '#18241F' },
  }),
];

// ---------- colour helpers ----------

export function hexToHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l * 100];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s * 100, l * 100];
}

export function hsl(h: number, s: number, l: number): string {
  h = ((h % 360) + 360) % 360;
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${to(f(0))}${to(f(8))}${to(f(4))}`.toUpperCase();
}

/** Builds a complete pastel theme from one seed colour. */
export function generateTheme(seed: string, dark: boolean, name = 'My theme'): Theme {
  const [h, s0] = hexToHsl(seed);
  const s = Math.max(28, Math.min(s0, 60));
  const id = `custom-${Date.now().toString(36)}`;
  const light = !dark;
  return {
    id,
    name,
    dark,
    colors: light
      ? {
          bg: hsl(h, 40, 97.5), panel: '#FFFFFF', panelAlt: hsl(h, 35, 94), text: hsl(h, 14, 25), muted: hsl(h, 8, 55),
          accent: hsl(h, s, 66), accentText: '#FFFFFF', border: hsl(h, 28, 90), boardLight: hsl(h, 45, 94.5),
          boardDark: hsl(h, s * 0.75, 76), lastMove: hsl(48, 80, 78), selected: hsl(h + 150, 45, 80),
          coordLight: hsl(h, s * 0.6, 58), coordDark: hsl(h, 45, 94.5),
        }
      : {
          bg: hsl(h, 14, 13), panel: hsl(h, 13, 17), panelAlt: hsl(h, 12, 22), text: hsl(h, 25, 93), muted: hsl(h, 10, 66),
          accent: hsl(h, s + 15, 78), accentText: hsl(h, 14, 13), border: hsl(h, 11, 25), boardLight: hsl(h, 30, 87),
          boardDark: hsl(h, s * 0.55, 60), lastMove: hsl(48, 70, 73), selected: hsl(h + 150, 45, 72),
          coordLight: hsl(h, s * 0.45, 45), coordDark: hsl(h, 30, 87),
        },
    brushes: {
      peach: hsl(22, 85, 76), mint: hsl(152, 42, 63), rose: hsl(347, 72, 74), sky: hsl(212, 66, 72), butter: hsl(47, 82, 65),
    },
    pieces: {
      set: 'flat',
      light: '#FFFFFF',
      lightStroke: hsl(h, 12, 45),
      dark: hsl(h, 18, 32),
      darkStroke: hsl(h, 22, 18),
    },
    fonts: { heading: 'Fraunces', body: 'DM Sans', mono: 'DM Mono', size: 15 },
    radius: 14,
    highlight: 62,
  };
}

export function randomPastel(): string {
  return hsl(Math.random() * 360, 45 + Math.random() * 20, 70);
}

export function cloneTheme(t: Theme, name?: string): Theme {
  const copy: Theme = JSON.parse(JSON.stringify(t));
  copy.id = `custom-${Date.now().toString(36)}`;
  copy.name = name ?? `${t.name} (copy)`;
  delete copy.builtIn;
  return copy;
}

/** Fills in anything missing from an imported or older theme. */
export function normaliseTheme(t: Partial<Theme>): Theme {
  const d = PRESETS[0];
  return {
    ...d,
    ...t,
    builtIn: false,
    id: t.id ?? `custom-${Date.now().toString(36)}`,
    name: t.name ?? 'Imported theme',
    colors: { ...d.colors, ...(t.colors ?? {}) },
    brushes: { ...d.brushes, ...(t.brushes ?? {}) },
    pieces: { ...d.pieces, ...(t.pieces ?? {}) },
    fonts: { ...d.fonts, ...(t.fonts ?? {}) },
  } as Theme;
}

// ---------- applying ----------

const loadedFonts = new Set<string>();
function loadFont(family: string) {
  if (!family || loadedFonts.has(family)) return;
  loadedFonts.add(family);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}:wght@400;500;600;700&display=swap`;
  document.head.appendChild(link);
}

export function themeVars(t: Theme): Record<string, string> {
  const c = t.colors;
  const vars: Record<string, string> = {
    '--bg': c.bg, '--panel': c.panel, '--panel-alt': c.panelAlt, '--text': c.text, '--muted': c.muted,
    '--accent': c.accent, '--accent-text': c.accentText, '--border': c.border,
    '--board-light': c.boardLight, '--board-dark': c.boardDark, '--last-move': c.lastMove, '--selected': c.selected,
    '--coord-light': c.coordLight, '--coord-dark': c.coordDark,
    '--font-heading': `'${t.fonts.heading}', Georgia, serif`,
    '--font-body': `'${t.fonts.body}', system-ui, sans-serif`,
    '--font-mono': `'${t.fonts.mono}', ui-monospace, monospace`,
    '--font-size': `${t.fonts.size}px`,
    '--radius': `${t.radius}px`,
    '--radius-sm': `${Math.round(t.radius * 0.6)}px`,
    '--hl-strength': `${t.highlight}%`,
  };
  for (const b of BRUSHES) vars[`--hl-${b.name}`] = t.brushes[b.name];
  return vars;
}

export function applyTheme(t: Theme, el: HTMLElement = document.documentElement) {
  for (const [k, v] of Object.entries(themeVars(t))) el.style.setProperty(k, v);
  if (el === document.documentElement) {
    el.dataset.dark = String(t.dark);
    el.style.colorScheme = t.dark ? 'dark' : 'light';
    [t.fonts.heading, t.fonts.body, t.fonts.mono].forEach(loadFont);
  }
}

export function previewFonts(t: Theme) {
  [t.fonts.heading, t.fonts.body, t.fonts.mono].forEach(loadFont);
}
