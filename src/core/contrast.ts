/**
 * Text on a line's colour: black or white, whichever reads better (WCAG 2 contrast ratio). One of the two always
 * reaches 4.58:1 or more, so a label set this way always passes the 4.5:1 that WCAG AA asks of normal text.
 * Used for GTFS route_text_color (scripts/gtfs_export.ts) and docs/colours.md.
 */
const channel = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** Relative luminance of a hex colour ('#1565c0', '1565c0' or '#abc'). */
export const luminance = (hex: string): number => {
  const s = hex.replace('#', '');
  const f = s.length === 3 ? s.split('').map((c) => c + c).join('') : s.slice(0, 6);
  if (!/^[0-9a-f]{6}$/i.test(f)) throw new Error(`not a hex colour: ${hex}`);
  const [r, g, b] = [0, 2, 4].map((k) => channel(parseInt(f.slice(k, k + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG contrast ratio of two colours, 1 to 21. */
export const contrastRatio = (a: string, b: string): number => {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

/** Black or white text for a background colour, with the ratio it reaches. */
export const textOn = (background: string): { color: '000000' | 'FFFFFF'; ratio: number } => {
  const black = contrastRatio(background, '000000'), white = contrastRatio(background, 'FFFFFF');
  return black > white ? { color: '000000', ratio: black } : { color: 'FFFFFF', ratio: white };
};
