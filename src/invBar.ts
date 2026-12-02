import type { Box } from './bridge';

// One connected character's Inventory fullness: used / max slots of bag 0 (the main Inventory only).
export type InvBarRow = { name: string; n: string; u: number; m: number };

const INVENTORY_BAG = 0;

// Look of the floating bar. Stored in app settings; the bar window gets changes pushed live.
export type InvBarStyle = {
  size: number;        // text size, px
  font: string;        // '' = the app's own font, otherwise one of INVBAR_FONTS
  bold: boolean;
  outline: boolean;    // hard black edge around the text
  brightness: number;  // 0.5-1.5, scales the colours of the whole bar
  bgOpacity: number;   // 0-1, how solid the bar's background is
  colorOk: string;     // count colour under warnAt
  colorWarn: string;   // from warnAt up to fullAt - 1
  colorFull: string;   // from fullAt up
  warnAt: number;      // slots used where the count turns "getting full"
  fullAt: number;      // slots used where the count turns "nearly full"
};

// Fonts offered in the picker: all ship with Windows, so a name resolves without bundling anything.
export const INVBAR_FONTS = ['Segoe UI', 'Arial', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Georgia', 'Consolas', 'Courier New'];

export const INVBAR_STYLE_DEFAULT: InvBarStyle = {
  size: 11, font: '', bold: false, outline: true, brightness: 1, bgOpacity: 0.85,
  colorOk: '#ffffff', colorWarn: '#facc15', colorFull: '#ef4444', warnAt: 60, fullAt: 70,
};

const HEX = /^#[0-9a-f]{6}$/i;
const clampNum = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

// Accepts anything (a saved file, an event payload) and returns a complete, in-range style. The font is limited
// to the known list because it ends up inside a CSS font-family string.
export function normInvBarStyle(p: unknown): InvBarStyle {
  const o = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
  const D = INVBAR_STYLE_DEFAULT;
  const col = (v: unknown, d: string) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : d);
  const warnAt = Math.round(clampNum(o.warnAt, 1, 98, D.warnAt));
  const fullAt = Math.max(warnAt + 1, Math.round(clampNum(o.fullAt, 2, 99, D.fullAt)));
  return {
    size: Math.round(clampNum(o.size, 8, 28, D.size)),
    font: typeof o.font === 'string' && INVBAR_FONTS.includes(o.font) ? o.font : '',
    bold: o.bold === true,
    outline: o.outline !== false,
    brightness: clampNum(o.brightness, 0.5, 1.5, D.brightness),
    bgOpacity: clampNum(o.bgOpacity, 0, 1, D.bgOpacity),
    colorOk: col(o.colorOk, D.colorOk),
    colorWarn: col(o.colorWarn, D.colorWarn),
    colorFull: col(o.colorFull, D.colorFull),
    warnAt,
    fullAt,
  };
}

// How full an Inventory is, by slots used, against the style's two thresholds.
export type InvLevel = 'ok' | 'warn' | 'full';
export function invLevel(used: number, s: Pick<InvBarStyle, 'warnAt' | 'fullAt'>): InvLevel {
  return used >= s.fullAt ? 'full' : used >= s.warnAt ? 'warn' : 'ok';
}
export function invLevelColor(used: number, s: InvBarStyle): string {
  const l = invLevel(used, s);
  return l === 'full' ? s.colorFull : l === 'warn' ? s.colorWarn : s.colorOk;
}

// Shortest prefix of each name, at least 3 letters, that is unique within the list. Two characters that start
// with the same letters get a longer label instead of the same one twice.
export function shortNames(names: string[]): string[] {
  const lower = names.map((n) => n.toLowerCase());
  return names.map((full, i) => {
    let len = Math.min(3, full.length);
    while (len < full.length && lower.some((o, j) => j !== i && o.startsWith(lower[i].slice(0, len)))) len++;
    return full.slice(0, len);
  });
}

// One row per connected character that has loaded its inventory, in name order so the Inventory strip and the
// floating bar list them the same way. `label` lets the caller apply name anonymization before shortening.
export function invBarRows(boxes: Pick<Box, 'name' | 'inv'>[], label: (name: string) => string = (n) => n): InvBarRow[] {
  const have = boxes
    .map((b) => ({ name: b.name, bag: b.inv?.find((g) => g.id === INVENTORY_BAG) }))
    .filter((x): x is { name: string; bag: NonNullable<typeof x.bag> } => !!x.bag && x.bag.max > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
  const shorts = shortNames(have.map((x) => label(x.name)));
  return have.map((x, i) => ({ name: x.name, n: shorts[i], u: x.bag.used, m: x.bag.max }));
}
