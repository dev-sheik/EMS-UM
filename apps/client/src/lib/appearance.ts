/** Colour palette and light/dark choice. Kept per browser, so it needs no backend call. */

export const PALETTES = [
  { id: 'blue', name: 'Institutional blue', brand: 'hsl(214 58% 30%)', accent: 'hsl(38 92% 48%)' },
  { id: 'forest', name: 'Forest green and orange', brand: 'hsl(152 42% 30%)', accent: 'hsl(28 92% 48%)' },
  { id: 'graphite', name: 'Graphite and emerald', brand: 'hsl(222 12% 30%)', accent: 'hsl(160 92% 38%)' },
  { id: 'plum', name: 'Plum and lime', brand: 'hsl(292 38% 30%)', accent: 'hsl(86 92% 48%)' },
  { id: 'charcoal', name: 'Charcoal and orange', brand: 'hsl(30 8% 30%)', accent: 'hsl(24 92% 48%)' },
] as const;

export type PaletteId = (typeof PALETTES)[number]['id'];
export type ThemeMode = 'system' | 'light' | 'dark';

export interface Appearance {
  palette: PaletteId;
  mode: ThemeMode;
}

const PALETTE_KEY = 'ems:palette';
const MODE_KEY = 'ems:theme';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function loadAppearance(): Appearance {
  const palette = PALETTES.find((p) => p.id === read(PALETTE_KEY))?.id ?? 'blue';
  const stored = read(MODE_KEY);
  const mode: ThemeMode = stored === 'light' || stored === 'dark' ? stored : 'system';
  return { palette, mode };
}

/** Sets the attributes the stylesheet reads. Institutional blue and System are the defaults. */
export function applyAppearance({ palette, mode }: Appearance): void {
  const root = document.documentElement;
  if (palette === 'blue') root.removeAttribute('data-palette');
  else root.setAttribute('data-palette', palette);
  if (mode === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', mode);
}

export function saveAppearance(appearance: Appearance): void {
  try {
    localStorage.setItem(PALETTE_KEY, appearance.palette);
    localStorage.setItem(MODE_KEY, appearance.mode);
  } catch {
    // Storage can be unavailable; the choice still applies for this visit.
  }
  applyAppearance(appearance);
}
