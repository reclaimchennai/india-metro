/**
 * Colour checks for line colours: WCAG contrast against the background,
 * perceptual distance (CIEDE76 in Lab) between lines, and how two colours
 * look to someone with red–green colour blindness (Machado et al. 2009,
 * deuteranopia, severity 1).
 */
const hex = (h: string): [number, number, number] => {
  const s = h.replace('#', '');
  const f = s.length === 3 ? s.split('').map((c) => c + c).join('') : s.slice(0, 6);
  return [parseInt(f.slice(0, 2), 16) / 255, parseInt(f.slice(2, 4), 16) / 255, parseInt(f.slice(4, 6), 16) / 255];
};
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = (rgb: [number, number, number]) => { const [r, g, b] = rgb.map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

export const contrast = (a: string, b: string) => {
  const la = luminance(hex(a)), lb = luminance(hex(b));
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

const toLab = (rgbLin: [number, number, number]) => {
  const [r, g, b] = rgbLin;
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, y = 0.2126 * r + 0.7152 * g + 0.0722 * b, z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
};
const dE = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Perceptual difference between two colours (ΔE; under ~20 is easy to confuse on a map). */
export const deltaE = (a: string, b: string) => dE(toLab(hex(a).map(lin) as never), toLab(hex(b).map(lin) as never));

const DEUT = [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]];
const PROT = [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]];
const sim = (h: string, m: number[][]) => {
  const c = hex(h).map(lin);
  return m.map((row) => Math.max(0, Math.min(1, row[0] * c[0] + row[1] * c[1] + row[2] * c[2]))) as [number, number, number];
};
/** ΔE between two colours as seen with deuteranopia and protanopia (the smaller). */
export const deltaECvd = (a: string, b: string) => Math.min(dE(toLab(sim(a, DEUT)), toLab(sim(b, DEUT))), dE(toLab(sim(a, PROT)), toLab(sim(b, PROT))));
