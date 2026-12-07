import { Pix, alpha, hash, mix, shade, type Hex } from './pixel';

/**
 * Landmark sprites, drawn by hand in code one pixel-rectangle at a time.
 * Each is an original drawing of the building's silhouette and materials,
 * not a copy of any photograph. `night` swaps to the dark-theme palette:
 * stone dimmed, openings lit warm.
 */

interface Ctx { p: Pix; night: boolean }
interface SpriteDef { w: number; h: number; draw: (c: Ctx) => void }

const STONE = {
  red: '#b5553a', redDark: '#8e3f2b', redLight: '#c96a4c',
  buff: '#dcc39a', buffDark: '#c2a476', buffLight: '#ecdcbc',
  marble: '#f3eee4', marbleShade: '#d6cebf',
  granite: '#cfccc3', graniteDark: '#a9a59a',
  gold: '#d9a441', iron: '#3a3f47', glass: '#bfe3ee',
};
const OPEN = (night: boolean): Hex => (night ? '#e9b45a' : '#4a2c22'); // doorways: dark by day, lamplit by night
const ground = (p: Pix, x0: number, x1: number, y: number) => {
  for (let x = x0; x <= x1; x++) p.px(x, y, alpha('#000000', 0.16 - 0.1 * Math.abs((x - (x0 + x1) / 2) / ((x1 - x0) / 2 || 1))));
};

const S: Record<string, SpriteDef> = {
  // ── Delhi ────────────────────────────────────────────────
  'india-gate': {
    w: 30, h: 35,
    draw: ({ p, night }) => {
      ground(p, 1, 28, 34);
      p.block(2, 31, 26, 3, STONE.buffDark);                 // plinth
      p.block(5, 10, 20, 21, STONE.buff);                    // body
      for (let y = 11; y < 31; y++) { p.px(8, y, shade(STONE.buff, 0.08)); p.px(21, y, shade(STONE.buff, 0.08)); }
      p.arch(15, 30, 8, 16, OPEN(night));                    // the great arch
      p.arch(15, 30, 10, 18, shade(STONE.buff, 0.1));
      p.arch(15, 30, 8, 16, OPEN(night));
      p.block(4, 8, 22, 2, STONE.buffLight);                 // cornice
      p.block(7, 3, 16, 5, STONE.buff);                      // attic
      for (let x = 9; x <= 20; x += 2) p.px(x, 5, STONE.buffDark); // inscription
      p.rect(12, 1, 6, 2, STONE.buffDark);                   // bowl on top
      p.rect(13, 0, 4, 1, STONE.buffDark);
      if (night) p.rect(14, 0, 2, 1, '#ffd27a');
    },
  },
  'qutub-minar': {
    w: 15, h: 48,
    draw: ({ p }) => {
      ground(p, 0, 14, 47);
      p.block(2, 44, 11, 3, mix(STONE.red, STONE.buff, 0.4));
      const tiers: [number, number, number, Hex][] = [ // top, height, half-width, colour
        [31, 13, 5, STONE.red], [20, 10, 4, STONE.red], [12, 7, 3, STONE.red],
        [6, 5, 3, STONE.marble], [2, 3, 2, STONE.marble],
      ];
      tiers.forEach(([top, h, hw, c], k) => {
        p.solid(7, top, h, hw, (u) => 1 - 0.12 * (1 - u), c);
        if (k < 3) for (let y = top; y < top + h; y++) for (let x = 7 - hw + 1; x <= 7 + hw - 1; x += 2) p.px(x, y, shade(c, 0.1)); // flutes
        if (k < 4) {
          p.block(7 - hw - 1, top - 1, hw * 2 + 3, 1, STONE.redDark, false); // balcony
          p.px(7 - hw - 1, top, alpha(STONE.redDark, 0.6)); p.px(7 + hw + 1, top, alpha(STONE.redDark, 0.6));
        }
        if (k === 3) for (let x = 7 - hw; x <= 7 + hw; x++) p.px(x, top + 2, STONE.red); // red band in the marble storey
      });
      p.rect(6, 0, 3, 2, STONE.redDark);
    },
  },
  'red-fort': {
    w: 46, h: 32,
    draw: ({ p, night }) => {
      ground(p, 0, 45, 31);
      p.block(0, 17, 46, 13, STONE.red);                     // rampart
      for (let x = 0; x < 46; x += 3) p.rect(x, 16, 2, 1, STONE.red); // merlons
      p.block(14, 9, 18, 21, STONE.redLight);                // gate block
      p.rect(14, 9, 18, 1, STONE.marble);                    // marble cornice
      p.arch(23, 29, 6, 12, OPEN(night));
      for (const x of [16, 30]) for (let y = 12; y < 29; y += 4) p.rect(x - 1, y, 2, 2, shade(STONE.redLight, 0.25));
      for (const tx of [9, 35]) {                            // octagonal flanking towers
        p.block(tx, 7, 5, 23, STONE.red);
        p.rect(tx, 6, 5, 1, STONE.marble);
        p.dome(tx + 2, 6, 3, STONE.marble);
        p.px(tx + 2, 2, STONE.gold);
      }
      for (const cx of [17, 20, 26, 29]) {                   // chhatris along the gate
        p.px(cx - 1, 8, STONE.marble); p.px(cx + 1, 8, STONE.marble);
        p.dome(cx, 8, 2, STONE.marble);
      }
      p.rect(23, 0, 1, 9, STONE.iron);                       // the flag
      p.rect(24, 0, 6, 1, '#ff9933'); p.rect(24, 1, 6, 1, '#ffffff'); p.rect(24, 2, 6, 1, '#138808');
      p.px(26, 1, '#000080');
    },
  },
  'lotus-temple': {
    w: 38, h: 22,
    draw: ({ p }) => {
      ground(p, 1, 36, 21);
      p.rect(3, 19, 32, 2, '#7ec4e6'); p.rect(5, 19, 6, 1, '#b4e0f4'); p.rect(24, 20, 7, 1, '#b4e0f4'); // pools
      p.block(6, 17, 26, 2, '#d9d4c8', false);
      const petal = (cx: number, base: number, hw: number, h: number, lean: number) => {
        for (let j = 0; j < h; j++) {
          const u = j / (h - 1);                           // 0 base … 1 tip
          const half = Math.round(hw * Math.sqrt(1 - u) * (1 - 0.15 * u));
          const x0 = cx + Math.round(lean * u);
          for (let i = -half; i <= half; i++) {
            const k = i < -half / 2 ? -0.06 : i >= half - 0 && half > 0 ? 0.2 : 0;
            p.px(x0 + i, base - j, shade(STONE.marble, k));
          }
        }
      };
      petal(19, 16, 4, 16, 0);
      petal(15, 16, 4, 13, -1); petal(23, 16, 4, 13, 1);
      petal(11, 16, 5, 10, -2); petal(27, 16, 5, 10, 2);
      petal(6, 16, 4, 6, -3); petal(32, 16, 4, 6, 3);
    },
  },
  'jama-masjid': {
    w: 42, h: 36,
    draw: ({ p, night }) => {
      ground(p, 0, 41, 35);
      p.block(2, 28, 38, 6, STONE.red);                      // platform and steps
      for (let y = 30; y < 34; y += 2) p.rect(14, y, 14, 1, shade(STONE.red, -0.15));
      p.block(8, 18, 26, 10, STONE.red);                     // prayer hall
      p.rect(8, 18, 26, 1, STONE.marble);
      p.arch(21, 27, 6, 8, OPEN(night));
      for (const x of [11, 31]) p.arch(x, 27, 3, 5, OPEN(night));
      for (const x of [15, 27]) p.arch(x, 27, 2, 5, OPEN(night));
      const striped = (cx: number, base: number, half: number, h: number) => {
        p.onion(cx, base, half, h, STONE.marble);
        for (let x = cx - half + 2; x <= cx + half - 2; x += 3) for (let y = base - h + 4; y < base - 1; y++)
          if (p.get(x, y)) p.px(x, y, '#6f6a66');            // black marble stripes
        p.px(cx, base - h - 1, STONE.gold); p.px(cx, base - h - 2, STONE.gold);
      };
      striped(21, 18, 5, 10);
      striped(13, 18, 3, 6); striped(29, 18, 3, 6);
      for (const mx of [3, 37]) {                            // minarets
        for (let y = 6; y < 28; y++) {
          const band = Math.floor((y - 6) / 3) % 2 === 0 ? STONE.red : STONE.marble;
          p.px(mx, y, shade(band, -0.15)); p.px(mx + 1, y, band); p.px(mx + 2, y, shade(band, 0.22));
        }
        p.rect(mx - 1, 13, 5, 1, STONE.redDark); p.rect(mx - 1, 20, 5, 1, STONE.redDark);
        p.px(mx, 5, STONE.marble); p.px(mx + 2, 5, STONE.marble);
        p.dome(mx + 1, 5, 2, STONE.marble);
        p.px(mx + 1, 2, STONE.gold);
      }
    },
  },
  'humayun-tomb': {
    w: 42, h: 32,
    draw: ({ p, night }) => {
      ground(p, 0, 41, 31);
      p.block(1, 23, 40, 7, STONE.red);                      // arcaded platform
      p.rect(1, 23, 40, 1, STONE.marble);
      for (let x = 3; x < 39; x += 4) p.rect(x, 25, 2, 4, OPEN(night));
      p.block(9, 13, 24, 10, STONE.red);                     // tomb
      for (const x of [9, 32]) p.rect(x, 13, 1, 10, STONE.marble);
      p.rect(9, 13, 24, 1, STONE.marble);
      p.rect(17, 14, 8, 9, STONE.marble);                    // great iwan
      p.arch(21, 22, 6, 8, OPEN(night));
      for (const x of [12, 28]) p.arch(x + 0.5, 21, 3, 5, OPEN(night));
      p.block(15, 10, 12, 3, STONE.marble);                  // drum
      p.onion(21, 10, 7, 9, STONE.marble);                   // double dome
      p.rect(21, 0, 1, 2, STONE.gold);
      for (const cx of [12, 30]) { p.px(cx - 1, 12, STONE.marble); p.px(cx + 1, 12, STONE.marble); p.dome(cx, 12, 2, STONE.marble); p.px(cx, 9, STONE.gold); }
    },
  },
  'signature-bridge': {
    w: 44, h: 38,
    draw: ({ p }) => {
      const steel = '#c7ccd3';
      // inclined, bent pylon
      p.line(12, 35, 20, 3, steel); p.line(13, 35, 21, 3, shade(steel, -0.15)); p.line(14, 35, 22, 3, shade(steel, 0.25));
      p.line(26, 35, 22, 8, steel); p.line(27, 35, 23, 8, shade(steel, 0.25));
      p.rect(18, 1, 6, 4, STONE.glass); p.rect(18, 1, 6, 1, shade(STONE.glass, -0.2));   // glass viewing box
      for (let k = 0; k < 9; k++) {                          // fan of stays
        p.line(21, 6 + k, 30 + k * 1.6, 34, alpha('#8b939c', 0.85), 1);
        p.line(20, 6 + k, 10 - k * 1.1, 34, alpha('#8b939c', 0.6), 2);
      }
      p.block(0, 34, 44, 2, '#9aa3ad', false);               // deck
      p.rect(0, 36, 44, 1, alpha('#000000', 0.12));
    },
  },

  // ── Chennai ──────────────────────────────────────────────
  'chennai-lighthouse': {
    w: 15, h: 44,
    draw: ({ p, night }) => {
      ground(p, 0, 14, 43);
      const th = 30, base = 42;
      for (let y = 0; y < th; y++) {
        const hw = Math.round(3.5 - 1.2 * (y / th));
        const c = Math.floor(y / 5) % 2 === 0 ? '#c8372d' : '#f2efe8';
        for (let x = -hw; x <= hw; x++) p.px(7 + x, base - y, x === -hw ? shade(c, -0.18) : x === hw ? shade(c, 0.22) : c);
        if (y % 6 === 3) p.px(7, base - y, '#15171b');
      }
      p.rect(2, 11, 11, 1, STONE.iron);                      // gallery
      p.rect(3, 10, 1, 1, STONE.iron); p.rect(11, 10, 1, 1, STONE.iron);
      p.rect(5, 7, 5, 3, night ? '#ffe27a' : '#f3dc8a');    // lantern
      p.px(7, 7, STONE.iron); p.px(7, 9, STONE.iron);
      p.rect(5, 5, 5, 2, '#a8321f'); p.rect(6, 4, 3, 1, '#a8321f'); p.px(7, 3, STONE.iron);
      if (night) for (let i = 1; i < 6; i++) { p.px(9 + i, 8, alpha('#ffe27a', 0.6 - i * 0.1)); p.px(5 - i, 8, alpha('#ffe27a', 0.6 - i * 0.1)); }
    },
  },
  'kapaleeshwarar': {
    w: 28, h: 42,
    draw: ({ p, night }) => {
      ground(p, 0, 27, 41);
      p.block(2, 34, 24, 6, '#d7c7a6');                      // granite base storey
      p.arch(14, 39, 4, 5, OPEN(night));
      const paint = ['#d6463a', '#2f78c4', '#f2c230', '#3a9a5b', '#f08c3a', '#9b59b6', '#ffffff'];
      let y = 34, hw = 11, n = 0;
      while (hw >= 4) {                                      // painted tiers of figures
        for (let j = 0; j < 4; j++) for (let x = -hw; x <= hw; x++) {
          const base = j === 3 ? '#e8dcc0' : paint[Math.floor(hash(x * 7 + j * 13 + n * 31, 3) * paint.length)];
          const k = x === -hw ? -0.15 : x >= hw - 1 ? 0.25 : 0;
          p.px(14 + x, y - 1 - j, shade(base, k + (j === 3 ? 0 : 0.05)));
        }
        y -= 4; hw -= 1.5; n++;
        hw = Math.round(hw * 2) / 2;
      }
      p.block(9, y - 3, 11, 3, '#e8dcc0');                   // barrel-vault crown
      p.rect(10, y - 4, 9, 1, shade('#e8dcc0', -0.1));
      for (let x = 10; x <= 18; x += 2) { p.px(x, y - 5, STONE.gold); p.px(x, y - 6, STONE.gold); } // kalasams
    },
  },
  'chennai-central': {
    w: 44, h: 38,
    draw: ({ p, night }) => {
      const brick = '#b5452f';
      ground(p, 0, 43, 37);
      p.block(0, 22, 44, 14, brick);
      for (const y of [22, 28]) p.rect(0, y, 44, 1, STONE.marble);
      for (let x = 2; x < 42; x += 3) { p.rect(x, 24, 1, 3, night ? '#ffd27a' : STONE.marble); p.rect(x, 30, 1, 4, night ? '#ffd27a' : STONE.marble); }
      for (const tx of [1, 40]) { p.block(tx, 16, 4, 6, brick); p.dome(tx + 1.5, 16, 2, STONE.marble); }
      p.block(17, 6, 10, 16, brick);                         // clock tower
      p.rect(17, 6, 1, 16, STONE.marble); p.rect(26, 6, 1, 16, STONE.marble);
      p.solid(22, 8, 5, 2, (u) => Math.sin(Math.PI * (0.15 + 0.7 * u)), STONE.marble); // clock face
      p.px(22, 9, STONE.iron); p.px(22, 10, STONE.iron); p.px(23, 10, STONE.iron);
      p.solid(22, 0, 6, 5, (u) => u, brick);                 // pyramidal roof
      p.px(22, 0, STONE.gold);
      p.arch(22, 35, 4, 6, OPEN(night));
    },
  },
  'valluvar-kottam': {
    w: 30, h: 38,
    draw: ({ p }) => {
      const stone = '#b9ab93';
      ground(p, 0, 29, 37);
      p.block(3, 26, 24, 6, stone);                          // chariot base
      for (const wx of [7, 22]) {                            // wheels
        p.solid(wx, 29, 7, 3, (u) => Math.sin(Math.PI * (0.1 + 0.8 * u)), shade(stone, 0.35));
        p.px(wx, 32, shade(stone, -0.2));
        p.line(wx - 2, 32, wx + 2, 32, shade(stone, 0.15)); p.line(wx, 30, wx, 34, shade(stone, 0.15));
      }
      p.block(6, 18, 18, 8, stone);                          // shrine
      p.rect(13, 20, 4, 6, shade(stone, 0.4));
      let y = 18, hw = 9;
      while (hw >= 3) { p.block(15 - hw, y - 2, hw * 2 + 1, 2, shade(stone, -0.06 * (9 - hw) / 3)); y -= 2; hw -= 1; } // stepped vimana
      p.dome(15, y, 3, stone);
      p.px(15, y - 4, STONE.gold);
      p.line(3, 27, 0, 34, shade(stone, 0.2)); p.line(26, 27, 29, 34, shade(stone, 0.2)); // horses' traces
    },
  },

  // ── Mumbai ───────────────────────────────────────────────
  'gateway-of-india': {
    w: 40, h: 36,
    draw: ({ p, night }) => {
      const basalt = '#d2b07c';
      ground(p, 0, 39, 35);
      p.rect(0, 33, 40, 2, '#7ec4e6');                       // the harbour at its feet
      p.block(3, 30, 34, 3, shade(basalt, 0.15));
      p.block(6, 12, 28, 18, basalt);                        // central block
      p.arch(20, 29, 10, 16, OPEN(night));                   // great arch
      for (const x of [9, 31]) p.arch(x, 29, 3, 7, OPEN(night));
      for (const x of [9, 31]) p.arch(x, 19, 3, 4, OPEN(night));
      p.rect(6, 12, 28, 1, shade(basalt, -0.15));
      p.block(9, 8, 22, 4, basalt);                          // attic with jali
      for (let x = 11; x < 30; x += 2) p.px(x, 10, shade(basalt, 0.25));
      for (const tx of [2, 33]) {                            // four corner turrets (two seen)
        p.block(tx, 6, 5, 24, basalt);
        p.rect(tx - 1, 6, 7, 1, shade(basalt, -0.15));
        p.dome(tx + 2, 6, 3, shade(basalt, -0.1));
        p.px(tx + 2, 2, STONE.gold);
      }
      for (const tx of [12, 26]) { p.block(tx, 4, 3, 4, basalt); p.dome(tx + 1, 4, 2, shade(basalt, -0.1)); }
      p.dome(20, 8, 4, shade(basalt, -0.1));
      p.px(20, 3, STONE.gold);
    },
  },
  'csmt': {
    w: 46, h: 40,
    draw: ({ p, night }) => {
      const stone = '#d9c6a3', red = '#a8452f';
      ground(p, 0, 45, 39);
      p.block(0, 22, 46, 16, stone);                         // wings
      for (const y of [22, 28, 33]) p.rect(0, y, 46, 1, red);
      for (let x = 2; x < 44; x += 3) { p.arch(x + 0.5, 27, 2, 4, night ? '#ffd27a' : '#5a6b7a'); p.arch(x + 0.5, 32, 2, 4, night ? '#ffd27a' : '#5a6b7a'); }
      p.block(15, 12, 16, 26, stone);                        // central block
      p.arch(23, 37, 6, 9, OPEN(night));
      p.rect(15, 12, 16, 1, red);
      p.solid(23, 2, 11, 7, (u) => Math.sqrt(Math.sin(Math.PI * (0.06 + 0.94 * u) / 2)), '#7f8e86'); // the great dome, weathered copper
      for (let x = 18; x < 29; x += 2) p.px(x, 10, shade('#7f8e86', 0.25));
      p.rect(22, 0, 3, 2, STONE.gold);                       // Progress, on top
      for (const tx of [1, 41, 13, 31]) {                    // gothic turrets
        p.block(tx, 15, 4, 7, stone);
        p.solid(tx + 1.5, 10, 5, 2, (u) => u, red);
      }
    },
  },
  'sea-link': {
    w: 48, h: 34,
    draw: ({ p }) => {
      const conc = '#c9ccd1';
      p.rect(0, 30, 48, 3, '#7ec4e6');
      for (let x = 0; x < 48; x += 5) p.rect(x, 31, 2, 1, '#b4e0f4');
      for (const cx of [14, 34]) {                           // inverted-Y pylons
        p.line(cx - 4, 28, cx, 2, conc); p.line(cx + 4, 28, cx, 2, shade(conc, 0.25));
        p.line(cx - 3, 28, cx, 4, shade(conc, -0.15));
        for (let k = 0; k < 7; k++) {
          p.line(cx, 4 + k * 2, cx - 6 - k * 1.6, 26, alpha('#8b939c', 0.75), 2);
          p.line(cx, 4 + k * 2, cx + 6 + k * 1.6, 26, alpha('#8b939c', 0.75), 2);
        }
      }
      p.block(0, 26, 48, 2, '#9aa3ad', false);               // deck
      for (let x = 4; x < 48; x += 10) p.rect(x, 28, 2, 2, shade(conc, 0.2));
    },
  },

  // ── Pune ─────────────────────────────────────────────────
  'shaniwar-wada': {
    w: 44, h: 32,
    draw: ({ p }) => {
      const stone = '#a99b86', brick = '#a06a4c';
      ground(p, 0, 43, 31);
      p.block(0, 14, 44, 16, stone);                         // fort wall
      for (let x = 0; x < 44; x += 3) p.rect(x, 13, 2, 1, stone);
      for (const bx of [0, 36]) {                            // round bastions
        p.solid(bx + 4, 8, 22, 4, () => 1, shade(stone, -0.05));
        for (let x = bx; x < bx + 9; x += 3) p.rect(x, 7, 2, 1, stone);
      }
      p.block(15, 6, 14, 24, brick);                         // Dilli Darwaza
      p.rect(15, 6, 14, 1, shade(brick, -0.2));
      p.arch(22, 29, 8, 15, '#5a3b26');                      // the great door
      for (let y = 17; y < 29; y += 3) for (let x = 19; x < 26; x += 2) p.px(x, y, '#c9c3b8'); // anti-elephant spikes
      for (const cx of [18, 26]) { p.px(cx - 1, 5, stone); p.px(cx + 1, 5, stone); p.dome(cx, 5, 2, shade(brick, -0.15)); }
      p.rect(22, 0, 1, 6, STONE.iron);                       // the Bhagwa
      p.rect(23, 0, 3, 1, '#ff8a1e'); p.rect(23, 1, 4, 1, '#ff8a1e'); p.rect(23, 2, 3, 1, '#ff8a1e');
    },
  },

  // ── Kolkata ──────────────────────────────────────────────
  'howrah-bridge': {
    w: 50, h: 30,
    draw: ({ p }) => {
      const steel = '#8e9aa6';
      p.rect(0, 26, 50, 3, '#8fb9c9');                       // the Hooghly
      for (let x = 2; x < 50; x += 6) p.rect(x, 27, 3, 1, '#b4d6e2');
      p.block(0, 22, 50, 2, '#6f7b86', false);               // deck
      for (const tx of [6, 42]) { p.block(tx - 2, 2, 5, 20, steel); p.rect(tx - 3, 2, 7, 1, shade(steel, -0.2)); }
      // cantilever truss: top chords sweeping down to the suspended span
      for (let x = 0; x <= 50; x++) {
        const d = Math.min(Math.abs(x - 6), Math.abs(x - 42));
        const y = 3 + Math.min(9, Math.round(d * 0.45));
        p.px(x, y, steel); p.px(x, y + 1, shade(steel, 0.2));
      }
      for (let x = 2; x < 50; x += 4) p.line(x, 21, x + 2, 5 + Math.min(9, Math.round(Math.min(Math.abs(x - 6), Math.abs(x - 42)) * 0.45)), alpha(steel, 0.8));
    },
  },
  'victoria-memorial': {
    w: 46, h: 36,
    draw: ({ p, night }) => {
      ground(p, 0, 45, 35);
      p.rect(2, 33, 42, 2, '#9fc7a0');                       // lawns
      p.block(2, 22, 42, 11, STONE.marble);
      for (let x = 4; x < 42; x += 3) p.arch(x + 0.5, 31, 2, 5, OPEN(night));
      p.block(13, 15, 20, 7, STONE.marble);
      p.arch(23, 21, 4, 5, OPEN(night));
      p.block(17, 11, 12, 4, STONE.marble);                  // drum
      p.dome(23, 11, 6, STONE.marble);
      p.rect(23, 1, 1, 4, '#3b3a3a'); p.px(22, 3, '#3b3a3a'); p.px(24, 2, '#3b3a3a'); p.px(25, 1, '#3b3a3a'); // the bronze Angel of Victory, trumpet raised
      for (const tx of [4, 40]) { p.block(tx - 1, 16, 4, 6, STONE.marble); p.dome(tx + 1, 16, 2, STONE.marble); }
    },
  },

  // ── Hyderabad ────────────────────────────────────────────
  'charminar': {
    w: 36, h: 42,
    draw: ({ p, night }) => {
      const lime = '#e2d6bd';
      ground(p, 0, 35, 41);
      p.block(5, 20, 26, 20, lime);                          // the square body
      p.arch(18, 39, 10, 15, OPEN(night));                   // great arch
      p.rect(5, 20, 26, 1, shade(lime, 0.15));
      p.block(6, 14, 24, 6, lime);                           // upper storeys with small arches
      for (let x = 8; x < 29; x += 3) p.arch(x + 0.5, 19, 2, 3, OPEN(night));
      p.rect(5, 13, 26, 1, shade(lime, 0.2));
      for (const mx of [3, 30]) {                            // the four minarets (two seen)
        for (let y = 6; y < 40; y++) { p.px(mx, y, shade(lime, -0.15)); p.px(mx + 1, y, lime); p.px(mx + 2, y, shade(lime, 0.22)); }
        for (const by of [14, 22, 30]) p.rect(mx - 1, by, 5, 1, shade(lime, 0.25));
        p.dome(mx + 1, 6, 2, lime); p.px(mx + 1, 2, STONE.gold);
      }
      p.dome(18, 13, 3, lime); p.px(18, 9, STONE.gold);
    },
  },

  // ── Kochi ────────────────────────────────────────────────
  'fishing-nets': {
    w: 46, h: 30,
    draw: ({ p }) => {
      const wood = '#7a5a3a';
      p.rect(0, 25, 46, 5, '#7ec4e6');
      for (let x = 1; x < 46; x += 5) p.rect(x, 27, 3, 1, '#b4e0f4');
      for (const [bx, s0] of [[6, 1], [26, 0.85]] as const) {
        const tipX = bx + Math.round(16 * s0), tipY = 4;
        p.line(bx, 24, tipX, tipY, wood); p.line(bx + 1, 24, tipX + 1, tipY, shade(wood, 0.2));   // cantilever boom
        p.line(bx, 24, bx - 4, 12, wood);                                                          // counterweight arm
        for (let k = 0; k < 4; k++) p.px(bx - 4 + (k % 2), 12 + k, '#9a9a9a');                     // stones
        // the net, hanging from the boom tip as a curved square
        for (let i = 0; i <= 10; i++) {
          p.line(tipX, tipY, tipX - 7 + i * 1.4, tipY + 14 + Math.round(Math.sin((i / 10) * Math.PI) * 2), alpha('#5b6b6f', 0.55), 2);
        }
        for (let i = -7; i <= 7; i++) p.px(tipX + i, tipY + 14 + Math.round(Math.sin(((i + 7) / 14) * Math.PI) * 2), '#5b6b6f');
      }
      p.block(0, 24, 46, 1, wood, false);                    // the shore platform
    },
  },

  // ── Gujarat ──────────────────────────────────────────────
  'sidi-saiyyed': {
    w: 34, h: 34,
    draw: ({ p }) => {
      const st = '#cdb48c', dark = '#4a3a2a';
      ground(p, 0, 33, 33);
      p.block(2, 4, 30, 28, st);
      p.arch(17, 30, 24, 25, dark);                          // the window opening
      // the Tree of Life in stone lacework: trunk, curling branches, palm fronds
      p.rect(16, 18, 2, 12, st);
      for (let k = 0; k < 5; k++) {
        const y = 18 - k * 2;
        p.line(17, y + 2, 7 + k, y - 4, st); p.line(17, y + 2, 27 - k, y - 4, st);
      }
      for (let k = 0; k < 6; k++) { p.line(11 + k * 2, 26, 9 + k * 3, 30, alpha(st, 0.8)); }
      for (let x = 8; x < 27; x += 3) p.px(x, 12 + ((x * 7) % 4), st);
    },
  },
  'surat-castle': {
    w: 40, h: 28,
    draw: ({ p, night }) => {
      const st = '#b8a68a';
      ground(p, 0, 39, 27);
      p.block(0, 10, 40, 16, st);
      for (let x = 0; x < 40; x += 3) p.rect(x, 9, 2, 1, st);
      for (const bx of [3, 33]) { p.solid(bx + 2, 4, 22, 4, () => 1, shade(st, -0.05)); for (let x = bx - 2; x < bx + 7; x += 3) p.rect(x, 3, 2, 1, st); }
      p.block(16, 6, 8, 20, shade(st, 0.08));
      p.arch(20, 25, 6, 10, OPEN(night));
      p.rect(19, 0, 1, 6, STONE.iron); p.rect(20, 0, 5, 1, '#ff9933'); p.rect(20, 1, 5, 1, '#ffffff'); p.rect(20, 2, 5, 1, '#138808');
    },
  },

  // ── Maharashtra / Madhya Pradesh ─────────────────────────
  'deekshabhoomi': {
    w: 40, h: 34,
    draw: ({ p, night }) => {
      ground(p, 0, 39, 33);
      p.block(2, 26, 36, 6, '#d8d2c6');                      // the round hall's base
      for (let x = 5; x < 36; x += 4) p.arch(x + 0.5, 31, 2, 4, OPEN(night));
      p.solid(20, 4, 23, 16, (u) => Math.sqrt(Math.sin((Math.PI / 2) * u)), STONE.marble); // the stupa dome
      for (let y = 10; y < 26; y += 5) for (let x = 6; x < 35; x++) if (p.get(x, y)) p.px(x, y, STONE.marbleShade);
      p.rect(19, 1, 3, 3, STONE.marbleShade); p.rect(18, 0, 5, 1, STONE.marbleShade);
    },
  },
  'taj-ul-masajid': {
    w: 44, h: 38,
    draw: ({ p, night }) => {
      const pink = '#c98f86';
      ground(p, 0, 43, 37);
      p.block(6, 22, 32, 14, pink);
      p.arch(22, 35, 8, 11, OPEN(night));
      for (const x of [11, 33]) p.arch(x, 35, 4, 7, OPEN(night));
      for (const cx of [14, 22, 30]) { p.onion(cx, 22, cx === 22 ? 5 : 4, cx === 22 ? 9 : 7, STONE.marble); p.px(cx, cx === 22 ? 12 : 14, STONE.gold); }
      for (const mx of [1, 40]) {                            // the two tall octagonal minarets
        for (let y = 6; y < 36; y++) { p.px(mx, y, shade(pink, -0.15)); p.px(mx + 1, y, pink); p.px(mx + 2, y, shade(pink, 0.22)); }
        for (const by of [14, 24]) p.rect(mx - 1, by, 5, 1, shade(pink, 0.25));
        p.onion(mx + 1, 6, 2, 4, STONE.marble); p.px(mx + 1, 1, STONE.gold);
      }
    },
  },
  'rajwada': {
    w: 32, h: 40,
    draw: ({ p, night }) => {
      const st = '#b9a48a', wood = '#8a5a3a';
      ground(p, 0, 31, 39);
      p.block(2, 26, 28, 12, st);                            // stone lower storeys
      p.arch(16, 37, 8, 10, OPEN(night));
      for (let y = 6; y < 26; y += 5) {                      // timber upper storeys, jharokha balconies
        const inset = Math.round((26 - y) / 6);
        p.block(3 + inset, y, 26 - inset * 2, 5, wood);
        for (let x = 5 + inset; x < 27 - inset; x += 3) p.rect(x, y + 1, 1, 3, night ? '#ffd27a' : shade(wood, 0.35));
        p.rect(2 + inset, y + 4, 28 - inset * 2, 1, shade(wood, -0.25));
      }
      p.rect(8, 4, 16, 2, shade(wood, 0.1));
    },
  },

  // ── Uttar Pradesh / Rajasthan / Bihar ────────────────────
  'rumi-darwaza': {
    w: 40, h: 40,
    draw: ({ p, night }) => {
      const st = '#e0cfae';
      ground(p, 0, 39, 39);
      p.block(4, 20, 32, 18, st);
      p.arch(20, 37, 12, 22, OPEN(night));                   // the tall gate, opening up into a half-dome
      p.arch(20, 37, 16, 26, shade(st, 0.08));
      p.arch(20, 37, 12, 22, OPEN(night));
      for (let x = 6; x < 35; x += 2) p.px(x, 21 + (x % 4 === 0 ? 0 : 1), shade(st, 0.2)); // floral frieze
      for (let k = 0; k < 7; k++) p.dome(8 + k * 4, 14 - Math.round(Math.sin((k / 6) * Math.PI) * 4), 1, st); // crown of buds
      p.rect(19, 2, 3, 6, st); p.dome(20, 2, 2, st);           // chhatri on top
    },
  },
  'jk-temple': {
    w: 40, h: 36,
    draw: ({ p, night }) => {
      ground(p, 0, 39, 35);
      p.block(2, 26, 36, 8, STONE.marble);
      for (let x = 5; x < 36; x += 4) p.rect(x, 28, 2, 5, OPEN(night));
      for (const [cx, h, hw] of [[8, 12, 4], [20, 22, 6], [32, 12, 4]] as const) { // three shikharas
        p.solid(cx, 26 - h, h, hw, (u) => Math.sqrt(u), STONE.marble);
        for (let y = 26 - h + 2; y < 26; y += 3) for (let x = cx - hw; x <= cx + hw; x++) if (p.get(x, y)) p.px(x, y, STONE.marbleShade);
        p.px(cx, 26 - h - 1, STONE.gold); p.px(cx, 26 - h - 2, '#ff8a1e');
      }
    },
  },
  'taj-mahal': {
    w: 48, h: 40,
    draw: ({ p, night }) => {
      ground(p, 0, 47, 39);
      p.block(4, 34, 40, 4, STONE.marbleShade);              // plinth
      p.block(12, 20, 24, 14, STONE.marble);
      p.arch(24, 33, 8, 11, OPEN(night));
      p.rect(19, 21, 10, 1, STONE.marbleShade);
      for (const x of [15, 33]) { p.arch(x, 26, 3, 4, OPEN(night)); p.arch(x, 32, 3, 4, OPEN(night)); }
      p.block(19, 17, 10, 3, STONE.marble);                  // drum
      p.onion(24, 17, 8, 14, STONE.marble);
      p.rect(24, 0, 1, 3, STONE.gold);
      for (const cx of [15, 33]) { p.dome(cx, 20, 3, STONE.marble); p.px(cx, 16, STONE.gold); }
      for (const mx of [2, 45]) {                            // minarets, leaning just so
        for (let y = 10; y < 34; y++) { p.px(mx - 1, y, shade(STONE.marble, -0.1)); p.px(mx, y, STONE.marble); p.px(mx + 1, y, STONE.marbleShade); }
        for (const by of [16, 23, 30]) p.rect(mx - 2, by, 5, 1, STONE.marbleShade);
        p.dome(mx, 10, 2, STONE.marble);
      }
    },
  },
  'hawa-mahal': {
    w: 40, h: 42,
    draw: ({ p, night }) => {
      const pink = '#e3876f';
      ground(p, 0, 39, 41);
      // stacked tiers of jharokhas, narrowing to a crown
      const tiers: [number, number][] = [[34, 18], [28, 18], [22, 15], [16, 11], [10, 7]];
      tiers.forEach(([y, hw], k) => {
        p.block(20 - hw, y, hw * 2, 6, k % 2 ? shade(pink, -0.05) : pink);
        for (let x = 20 - hw + 1; x < 20 + hw - 1; x += 3) {
          p.dome(x + 1, y + 2, 1, '#f3e7da');
          p.rect(x, y + 2, 2, 3, night ? '#ffd27a' : '#7a3b2c');
        }
      });
      p.block(2, 40, 36, 1, shade(pink, 0.3), false);
      for (const cx of [14, 20, 26]) { p.dome(cx, 10, 2, pink); p.px(cx, 6, STONE.gold); }
    },
  },
  'golghar': {
    w: 40, h: 28,
    draw: ({ p }) => {
      const lime = '#e6dccb';
      ground(p, 0, 39, 27);
      p.solid(20, 4, 22, 18, (u) => Math.sqrt(Math.sin((Math.PI / 2) * Math.min(1, u * 1.1))), lime); // the beehive granary
      p.line(4, 26, 18, 3, shade(lime, 0.25)); p.line(5, 26, 19, 3, shade(lime, 0.15)); // the outside stairway
      p.rect(18, 2, 4, 2, shade(lime, 0.1));
      p.rect(18, 22, 4, 4, '#6a5a48');
    },
  },

  'augharnath': {
    w: 30, h: 38,
    draw: ({ p, night }) => {
      ground(p, 0, 29, 37);
      p.block(2, 30, 26, 6, '#e8e1d2');                      // temple platform
      p.block(6, 22, 18, 8, STONE.marble);
      p.arch(15, 29, 4, 6, OPEN(night));
      p.solid(15, 6, 16, 6, (u) => Math.sqrt(u), STONE.marble); // the shikhara
      for (let y = 9; y < 22; y += 3) for (let x = 9; x <= 21; x++) if (p.get(x, y)) p.px(x, y, STONE.marbleShade);
      p.px(15, 5, STONE.gold); p.px(15, 4, STONE.gold);
      p.rect(15, 0, 1, 4, STONE.iron); p.rect(16, 0, 3, 1, '#ff8a1e'); p.rect(16, 1, 2, 1, '#ff8a1e');
    },
  },

  // ── Bengaluru ────────────────────────────────────────────
  'vidhana-soudha': {
    w: 48, h: 32,
    draw: ({ p, night }) => {
      ground(p, 0, 47, 31);
      p.block(0, 17, 48, 13, STONE.granite);
      for (let x = 2; x < 46; x += 2) p.rect(x, 20, 1, 9, night ? '#e9c47a' : STONE.graniteDark); // colonnade
      p.rect(0, 17, 48, 1, shade(STONE.granite, -0.15));
      p.block(16, 12, 16, 18, shade(STONE.granite, -0.05)); // portico
      p.solid(24, 8, 4, 9, (u) => u, STONE.granite);          // pediment
      for (let x = 18; x < 31; x += 2) p.rect(x, 15, 1, 14, STONE.graniteDark);
      p.block(19, 5, 10, 3, STONE.granite);                    // drum
      p.dome(24, 5, 5, mix(STONE.granite, '#ffffff', 0.25));
      p.rect(24, 0, 1, 1, STONE.gold);
      for (const cx of [5, 43]) { p.block(cx - 3, 13, 7, 4, STONE.granite); p.dome(cx, 13, 3, STONE.granite); p.px(cx, 9, STONE.gold); }
    },
  },
  'lalbagh-glasshouse': {
    w: 40, h: 22,
    draw: ({ p }) => {
      ground(p, 0, 39, 21);
      const frame = '#f6f6f2';
      p.block(1, 12, 38, 8, STONE.glass);
      p.solid(20, 4, 9, 9, (u) => Math.sqrt(u), STONE.glass); // central pavilion
      p.rect(1, 11, 38, 1, frame);
      for (let x = 1; x < 39; x += 3) p.rect(x, 12, 1, 8, frame);
      for (let x = 13; x <= 27; x += 2) for (let y = 4; y < 12; y++) if (p.get(x, y)) p.px(x, y, frame);
      p.rect(19, 2, 3, 2, frame);
      p.rect(1, 19, 38, 1, shade(STONE.glass, 0.35));
    },
  },
  'nandi': {
    w: 28, h: 20,
    draw: ({ p, night }) => {
      const g = night ? '#6d6862' : '#3c3a38';
      ground(p, 0, 27, 19);
      p.block(2, 15, 24, 3, '#b9b3a6');                      // pedestal
      p.solid(14, 6, 9, 10, (u) => Math.sqrt(Math.sin(Math.PI * (0.08 + 0.92 * u) / 2)), g); // body
      p.rect(4, 11, 6, 4, g);                                 // folded forelegs
      p.solid(6, 2, 7, 3, () => 1, g);                       // head
      p.px(4, 1, g); p.px(8, 1, g);                           // horns
      p.px(5, 1, shade(g, -0.3)); p.px(7, 1, shade(g, -0.3));
      p.rect(9, 9, 3, 1, STONE.gold);                         // bells
      p.rect(12, 5, 4, 2, shade(g, -0.15));                   // hump
      for (let x = 8; x < 22; x += 3) p.px(x, 8, shade(g, -0.35)); // oiled sheen
    },
  },
};

export const SPRITE_IDS = Object.keys(S);

/** Sprite size in pixels (for layout before anything is rasterised). */
export const spriteSize = (id: string): { w: number; h: number } => S[id] ?? { w: 24, h: 24 };

const cache = new Map<string, Pix>();
/** `mono`: the quiet grey pictogram the app map uses (metro-app style); posters keep full colour. */
export const spritePix = (id: string, night: boolean, mono = false): Pix | null => {
  const def = S[id];
  if (!def) return null;
  const key = `${id}|${night}|${mono}`;
  let p = cache.get(key);
  if (!p) {
    p = new Pix(def.w + 2, def.h + 2);
    const inner = new Pix(def.w, def.h);
    def.draw({ p: inner, night });
    for (let y = 0; y < def.h; y++) for (let x = 0; x < def.w; x++) {
      let c = inner.get(x, y);
      if (c && mono) {
        const n = parseInt(c.slice(1, 7), 16);
        const y = Math.round(0.3 * (n >> 16 & 255) + 0.59 * (n >> 8 & 255) + 0.11 * (n & 255));
        const t = night ? 0.18 + (y / 255) * 0.32 : 0.5 + (y / 255) * 0.4;   // squeeze into a light (or dark) grey band
        const v = Math.round(t * 255).toString(16).padStart(2, '0');
        c = `#${v}${v}${v}` + c.slice(7);
      } else if (c && night && !/^#(ffd27a|ffe27a|e9b45a|e9c47a|ff9933|138808|ffffff|000080|ff8a1e)/i.test(c)) c = mix(c, '#1b2330', 0.28);
      if (c) p.px(x + 1, y + 1, c);
    }
    if (!mono) p.outline(night ? alpha('#05080c', 0.55) : alpha('#5b4a36', 0.42));
    cache.set(key, p);
  }
  return p;
};
