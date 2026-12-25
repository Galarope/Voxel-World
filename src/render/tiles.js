// Textures 100 % procédurales : facettes low-poly douces, palette chaleureuse. Une couche par texture.
import * as THREE from 'three';
import { TILE_NAMES, COLORS, GLASS_COLORS } from '../world/blocks.js';
import { rng, hashStr, clamp } from '../core/noise.js';

export const TS = 64;
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const css = (c, k = 1, a = 1) => `rgba(${c.map((v) => clamp(Math.round(v * k), 0, 255)).join(',')},${a})`;

// Fond facetté : grille de triangles à luminosité légèrement variable, raccord parfait entre blocs
function facets(g, r, col, n = 4, amp = 0.05) {
  const c = hex(col), s = TS / n;
  g.fillStyle = css(c); g.fillRect(0, 0, TS, TS);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) {
    g.fillStyle = css(c, 1 + (r() * 2 - 1) * amp); g.beginPath();
    const x = i * s, y = j * s, d = (i + j) & 1;
    const p = d ? (k ? [[0, 0], [s, 0], [0, s]] : [[s, 0], [s, s], [0, s]]) : (k ? [[0, 0], [s, 0], [s, s]] : [[0, 0], [s, s], [0, s]]);
    p.forEach(([a, b], q) => g[q ? 'lineTo' : 'moveTo'](x + a, y + b)); g.fill();
  }
}
const rect = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
function round(g, c, x, y, w, h, r = 4) { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }
function bevel(g, a = 0.13, w = 3) {
  rect(g, `rgba(255,255,255,${a})`, 0, 0, TS, w); rect(g, `rgba(255,255,255,${a * 0.6})`, 0, w, w, TS - w * 2);
  rect(g, `rgba(30,15,40,${a})`, 0, TS - w, TS, w); rect(g, `rgba(30,15,40,${a * 0.6})`, TS - w, w, w, TS - w * 2);
}
const poly = (g, c, pts) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fill(); };
const disc = (g, c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
function flecks(g, r, cols, n, s0, s1) { // petits éclats, dupliqués aux bords pour le raccord
  for (let i = 0; i < n; i++) {
    const x = r() * TS, y = r() * TS, s = s0 + r() * (s1 - s0), c = cols[(r() * cols.length) | 0], a = r() * 6;
    for (const ox of [-TS, 0, TS]) for (const oy of [-TS, 0, TS]) poly(g, c, [0, 1, 2, 3].map((k) => [x + ox + Math.cos(a + k * 1.6) * s, y + oy + Math.sin(a + k * 1.6) * s * 0.8]));
  }
}
const planks = (col, dk) => (g, r) => {
  const c = hex(col);
  for (let i = 0; i < 4; i++) {
    const k = 0.95 + r() * 0.1; rect(g, css(c, k), 0, i * 16, TS, 16);
    for (let q = 0; q < 3; q++) rect(g, css(c, k * 0.94), r() * 40, i * 16 + 4 + q * 4, 12 + r() * 20, 1.5);
    rect(g, css(c, 1.1), 0, i * 16, TS, 1.5); rect(g, dk, 0, i * 16 + 14.5, TS, 1.5);
    const x = (i % 2 ? 18 : 46); rect(g, dk, x, i * 16, 1.5, 16);
  }
};
const bark = (col, dk, lt) => (g, r) => {
  rect(g, col, 0, 0, TS, TS);
  for (let i = 0; i < 8; i++) { rect(g, i & 1 ? dk : lt, i * 8 + 1, 0, 3 + r() * 3, TS); }
  for (let i = 0; i < 9; i++) rect(g, dk, r() * 60, r() * 56, 4, 6 + r() * 8);
};
const rings = (bk, wood) => (g) => {
  rect(g, bk, 0, 0, TS, TS); round(g, wood, 6, 6, 52, 52, 6); const c = hex(wood);
  round(g, css(c, 0.88), 14, 14, 36, 36, 6); round(g, wood, 18, 18, 28, 28, 5); round(g, css(c, 0.86), 25, 25, 14, 14, 4);
};
const leaves = (col, l, d) => (g, r) => { facets(g, r, col, 4, 0.07); g.globalAlpha = 0.5; flecks(g, r, [d], 7, 5, 9); flecks(g, r, [l], 9, 4, 8); g.globalAlpha = 1; };
const ore = (cols) => (g, r) => { PAINT.stone(g, r); for (const [x, y] of [[16, 18], [44, 14], [30, 38], [50, 46], [13, 50]]) { const s = 6 + r() * 3; poly(g, cols[1], [[x - s, y], [x, y - s], [x + s, y], [x, y + s]]); poly(g, cols[0], [[x - s, y], [x, y - s], [x + s * 0.3, y - 1], [x, y + s * 0.4]]); } };
const side = (top) => (g, r) => { // bord supérieur dégoulinant sur la terre
  PAINT.dirt(g, r); const c = hex(top);
  for (let i = 0; i < 8; i++) { const h = 21 + ((i * 5) % 7) * 2; rect(g, css(c, 0.8), i * 8, 0, 8, h + 3); rect(g, css(c, i & 1 ? 1.02 : 0.96), i * 8, 0, 8, h); }
};
const solid = (col) => (g, r) => { facets(g, r, col, 4, 0.03); bevel(g, 0.12); };
const glass = (col, a) => (g) => {
  g.clearRect(0, 0, TS, TS); const c = hex(col);
  rect(g, css(c, 1, a), 0, 0, TS, TS); poly(g, 'rgba(255,255,255,.34)', [[10, 34], [34, 10], [42, 10], [10, 42]]); poly(g, 'rgba(255,255,255,.22)', [[38, 54], [54, 38], [54, 43], [43, 54]]);
  g.strokeStyle = css(c, 1.05, 0.92); g.lineWidth = 6; g.strokeRect(1, 1, 62, 62);
};
const mech = (g, r) => { facets(g, r, '#5b6478', 2, 0.03); bevel(g, 0.2); for (const [x, y] of [[8, 8], [56, 8], [8, 56], [56, 56]]) disc(g, '#98a4ba', x, y, 3); };
const panel = (g, r, c) => { mech(g, r); round(g, '#39404f', 11, 11, 42, 42, 7); if (c) round(g, c, 15, 15, 34, 34, 5); };
const arrow = (g, c) => { poly(g, c, [[32, 12], [50, 32], [39, 32], [39, 52], [25, 52], [25, 32], [14, 32]]); };
const txt = (g, s, c, y, sz) => { g.fillStyle = c; g.font = `900 ${sz}px Arial Black, Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 32, y); };
const tnt = (mega) => (g) => {
  for (let i = 0; i < 4; i++) { rect(g, i & 1 ? '#d8433d' : '#e8574b', i * 16, 0, 16, 64); rect(g, 'rgba(60,0,20,.25)', i * 16 + 14, 0, 2, 64); }
  rect(g, mega ? '#33303d' : '#fff4dd', 0, 20, 64, 24); txt(g, mega ? 'MÉGA' : 'TNT', mega ? '#ffc93c' : '#3a2b3a', 33, mega ? 17 : 21);
};

const PAINT = {
  stone(g, r) { facets(g, r, '#a3a1ab', 4, 0.055); flecks(g, r, ['rgba(125,122,136,.55)', 'rgba(200,198,208,.5)'], 5, 3, 7); },
  grass_top(g, r) { facets(g, r, '#86cc5c', 4, 0.035); flecks(g, r, ['rgba(160,222,112,.5)', 'rgba(112,186,82,.4)'], 6, 2, 4.5); },
  grass_side: side('#86cc5c'), dry_grass_side: side('#dcb552'), snow_side: side('#f3f7fd'),
  dirt(g, r) { facets(g, r, '#b5855a', 4, 0.05); flecks(g, r, ['rgba(146,102,68,.5)', 'rgba(204,158,114,.5)'], 7, 2.5, 5); },
  sand(g, r) { facets(g, r, '#f3dc9c', 4, 0.025); flecks(g, r, ['rgba(222,192,124,.6)', 'rgba(255,240,196,.7)'], 9, 1.5, 3); },
  water(g, r) { facets(g, r, '#ffffff', 4, 0.03); },
  log_oak: bark('#8a6242', '#6f4c32', '#9f7550'), log_oak_top: rings('#7a5538', '#d9ab72'),
  log_birch(g, r) { rect(g, '#f1ebdf', 0, 0, 64, 64); for (let i = 0; i < 6; i++) rect(g, '#dcd3c4', i * 11, 0, 4, 64); for (let i = 0; i < 9; i++) rect(g, '#4c4650', r() * 50, r() * 60, 6 + r() * 12, 3); },
  log_birch_top: rings('#e6dece', '#ecd19c'), log_pine: bark('#644639', '#4d352d', '#775547'), log_pine_top: rings('#5a3f34', '#c08c5e'),
  leaves_oak: leaves('#62b354', '#86d068', '#4b9a4a'), leaves_birch: leaves('#a4cf4e', '#c8e76f', '#83b540'), leaves_pine: leaves('#3a8c68', '#55aa7c', '#2b7159'),
  leaves_cherry: leaves('#f7a8c8', '#ffd3e4', '#e886b0'), leaves_autumn: leaves('#ee8a3c', '#ffb656', '#d4603a'),
  planks_oak: planks('#d49f64', '#a87443'), planks_birch: planks('#ecd3a2', '#c9a873'), planks_dark: planks('#7d533c', '#573628'),
  glass: glass('#d8f3ff', 0.16),
  cobble(g, r) { rect(g, '#7c7a86', 0, 0, 64, 64); for (const [x, y, w, h] of [[2, 2, 26, 18], [31, 2, 31, 14], [2, 23, 17, 20], [22, 23, 22, 17], [47, 19, 15, 24], [2, 46, 28, 16], [33, 43, 11, 19], [47, 46, 15, 16]]) { const k = 0.93 + r() * 0.17; round(g, css([168, 166, 176], k), x, y, w, h, 5); round(g, css([188, 186, 196], k), x + 2, y + 1.5, w - 6, h - 6, 4); } },
  gravel(g, r) { facets(g, r, '#a39a98', 4, 0.05); flecks(g, r, ['#8a8180', '#c0b7b3', '#b0a09a', '#777078'], 26, 3, 6); },
  snow(g, r) { facets(g, r, '#f5f9ff', 4, 0.018); flecks(g, r, ['rgba(214,228,248,.6)'], 5, 2, 5); },
  ice(g) { g.clearRect(0, 0, 64, 64); rect(g, 'rgba(160,214,250,.78)', 0, 0, 64, 64); poly(g, 'rgba(255,255,255,.5)', [[6, 30], [30, 6], [38, 6], [6, 38]]); poly(g, 'rgba(255,255,255,.35)', [[30, 60], [60, 30], [60, 34], [34, 60]]); },
  cactus(g) { for (let i = 0; i < 4; i++) { rect(g, i & 1 ? '#4da159' : '#5fb868', i * 16, 0, 16, 64); rect(g, '#3c8a4c', i * 16 + 14, 0, 2, 64); for (let k = 0; k < 4; k++) rect(g, '#f2f3c8', i * 16 + 6, 6 + k * 16 + (i & 1) * 8, 3, 3); } },
  cactus_top(g) { rect(g, '#4da159', 0, 0, 64, 64); round(g, '#6cc574', 8, 8, 48, 48, 10); round(g, '#83d587', 20, 20, 24, 24, 8); },
  sandstone_top(g, r) { facets(g, r, '#ecd08b', 4, 0.03); bevel(g, 0.08); },
  sandstone(g, r) { facets(g, r, '#e8c981', 4, 0.03); rect(g, '#f4de9f', 0, 0, 64, 9); rect(g, '#d3ae66', 0, 9, 64, 2); rect(g, '#dcb972', 0, 34, 64, 5); rect(g, '#d3ae66', 0, 60, 64, 4); },
  coal_ore: ore(['#5c5866', '#35323d']), iron_ore: ore(['#f3c5a0', '#d1946c']), gold_ore: ore(['#ffe27a', '#f0b429']),
  crystal(g, r) { facets(g, r, '#6fe0f0', 4, 0.16); poly(g, 'rgba(255,255,255,.55)', [[8, 26], [26, 8], [32, 14], [14, 32]]); poly(g, 'rgba(160,120,255,.45)', [[64, 30], [64, 64], [30, 64]]); },
  bedrock(g, r) { facets(g, r, '#4a4756', 4, 0.25); },
  dry_grass_top(g, r) { facets(g, r, '#dcb552', 4, 0.045); flecks(g, r, ['rgba(243,212,116,.6)', 'rgba(196,150,62,.5)'], 8, 2, 4.5); },
  clay(g, r) { facets(g, r, '#b9a7b4', 4, 0.03); },
  moss(g, r) { PAINT.stone(g, r); flecks(g, r, ['#77b255', '#8cc765', '#639a4a'], 13, 4, 8); },
  mush_cap(g, r) { facets(g, r, '#d9534f', 4, 0.05); for (const [x, y, s] of [[16, 16, 8], [46, 24, 6], [26, 46, 7], [54, 54, 5]]) disc(g, '#fff0e0', x, y, s); },
  mush_stem(g, r) { facets(g, r, '#f3e6d2', 4, 0.03); for (let i = 0; i < 4; i++) rect(g, 'rgba(205,184,160,.4)', i * 16 + 5, 0, 3, 64); },
  pumpkin(g) { for (let i = 0; i < 4; i++) { rect(g, i & 1 ? '#ef8f2e' : '#f8a03c', i * 16, 0, 16, 64); rect(g, '#cf7122', i * 16 + 14, 0, 2, 64); } rect(g, 'rgba(255,220,140,.35)', 0, 0, 64, 6); },
  pumpkin_top(g, r) { facets(g, r, '#f8a03c', 2, 0.04); for (let i = 0; i < 4; i++) { g.save(); g.translate(32, 32); g.rotate(i * Math.PI / 4); rect(g, '#d97a26', -32, -1.5, 64, 3); g.restore(); } round(g, '#5c8a3c', 24, 24, 16, 16, 4); },
  pumpkin_face(g, r) { PAINT.pumpkin(g, r); const c = '#ffe680'; poly(g, c, [[10, 26], [18, 12], [26, 26]]); poly(g, c, [[38, 26], [46, 12], [54, 26]]); poly(g, c, [[8, 36], [18, 42], [24, 37], [32, 43], [40, 37], [46, 42], [56, 36], [48, 54], [16, 54]]); },
  stone_bricks(g, r) { rect(g, '#807e8b', 0, 0, 64, 64); for (const [x, y, w] of [[1, 1, 62], [1, 33, 30], [33, 33, 30]]) { const k = 0.96 + r() * 0.08; round(g, css([172, 170, 181], k), x, y, w, 30, 3); round(g, css([186, 184, 195], k), x + 2, y + 2, w - 6, 24, 3); } },
  bricks(g, r) { rect(g, '#e6cdb8', 0, 0, 64, 64); for (let j = 0; j < 4; j++) for (let i = -1; i < 3; i++) { const k = 0.93 + ((i * 7 + j * 5) % 4 + 4) % 4 * 0.05; rect(g, css([206, 98, 78], k), i * 32 + (j & 1) * 16 + 1, j * 16 + 1, 30, 14); rect(g, css([224, 120, 96], k), i * 32 + (j & 1) * 16 + 1, j * 16 + 1, 30, 3); } },
  metal(g, r) { facets(g, r, '#c9d3e0', 2, 0.03); bevel(g, 0.22, 4); for (const [x, y] of [[11, 11], [53, 11], [11, 53], [53, 53]]) { disc(g, '#93a0b5', x, y, 3.5); disc(g, '#eef3fa', x - 0.8, y - 0.8, 1.8); } },
  gold(g, r) { facets(g, r, '#ffcf4a', 4, 0.06); bevel(g, 0.3, 4); poly(g, 'rgba(255,255,255,.45)', [[12, 30], [30, 12], [36, 12], [12, 36]]); },
  lamp(g) { rect(g, '#a8703c', 0, 0, 64, 64); round(g, '#ffd98a', 5, 5, 54, 54, 8); round(g, '#fff3c8', 13, 13, 38, 38, 8); rect(g, '#c98a4a', 30, 4, 4, 56); rect(g, '#c98a4a', 4, 30, 56, 4); },
  torch_fire(g) { rect(g, '#ffb13d', 0, 0, 64, 64); round(g, '#ffe98a', 10, 10, 44, 44, 10); },
  marble(g, r) { facets(g, r, '#f3efec', 4, 0.02); g.strokeStyle = 'rgba(176,168,182,.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 20); g.lineTo(22, 28); g.lineTo(38, 18); g.lineTo(64, 20); g.moveTo(22, 28); g.lineTo(30, 64); g.moveTo(30, 0); g.lineTo(38, 18); g.stroke(); bevel(g, 0.1, 2); },
  slate(g, r) { for (let j = 0; j < 4; j++) for (let i = -1; i < 3; i++) { const k = 0.92 + r() * 0.16; round(g, css([84, 96, 122], k), i * 32 + (j & 1) * 16, j * 16, 31, 18, 5); rect(g, 'rgba(30,34,54,.45)', i * 32 + (j & 1) * 16, j * 16 + 14, 32, 2); } },
  door_wood(g, r) { PAINT.planks_oak(g, r); g.strokeStyle = '#9a6638'; g.lineWidth = 6; g.strokeRect(3, 3, 58, 58); round(g, '#e6b87a', 14, 12, 36, 40, 4); round(g, '#c98f55', 18, 16, 28, 32, 3); },
  door_metal(g, r) { facets(g, r, '#8e9bb0', 2, 0.03); g.strokeStyle = '#5f6b80'; g.lineWidth = 6; g.strokeRect(3, 3, 58, 58); for (let i = 0; i < 5; i++) poly(g, i & 1 ? '#3a3f4c' : '#ffc93c', [[8 + i * 10, 48], [18 + i * 10, 48], [14 + i * 10, 56], [4 + i * 10, 56]]); },
  cable: solid('#6b4a57'), cable_on(g) { rect(g, '#ff6d5a', 0, 0, 64, 64); round(g, '#ffd0a0', 14, 14, 36, 36, 8); },
  mech, inv_front(g, r) { panel(g, r, '#55434c'); disc(g, '#7c4a50', 32, 32, 9); }, inv_front_on(g, r) { panel(g, r, '#ff8a5a'); disc(g, '#fff0b8', 32, 32, 10); },
  clock(g, r) { mech(g, r); disc(g, '#e9e2d4', 32, 32, 21); rect(g, '#4a4350', 30, 16, 4, 18); rect(g, '#4a4350', 30, 30, 14, 4); }, clock_on(g, r) { mech(g, r); disc(g, '#ffd98a', 32, 32, 21); rect(g, '#8a4a2a', 30, 30, 4, 18); rect(g, '#8a4a2a', 20, 30, 14, 4); },
  slamp(g, r) { mech(g, r); round(g, '#7a6a5e', 9, 9, 46, 46, 8); round(g, '#8f7d6e', 16, 16, 32, 32, 7); }, slamp_on(g, r) { mech(g, r); round(g, '#ffcf6b', 7, 7, 50, 50, 8); round(g, '#fff6d6', 14, 14, 36, 36, 8); },
  tnt: tnt(false), mega_tnt: tnt(true), tnt_top(g) { rect(g, '#e8574b', 0, 0, 64, 64); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) disc(g, '#b93631', 8 + i * 16, 8 + j * 16, 6); disc(g, '#3a3f4c', 32, 32, 5); },
  platform(g, r) { facets(g, r, '#5cc0c8', 2, 0.04); bevel(g, 0.2, 4); round(g, '#3f9aa6', 12, 12, 40, 40, 6); for (let i = 0; i < 3; i++) rect(g, '#7fd8da', 16, 19 + i * 11, 32, 4); },
  platform_front(g, r) { facets(g, r, '#5cc0c8', 2, 0.04); bevel(g, 0.2, 4); arrow(g, '#fff6d6'); },
  stop(g, r) { panel(g, r, '#6a4a55'); rect(g, '#a06070', 18, 28, 28, 8); }, stop_on(g, r) { panel(g, r, '#ff7a6a'); rect(g, '#fff0dc', 18, 28, 28, 8); },
  note(g, r) { PAINT.planks_dark(g, r); bevel(g, 0.2, 4); disc(g, '#ffe0a0', 24, 44, 8); disc(g, '#ffe0a0', 44, 40, 8); rect(g, '#ffe0a0', 28, 14, 4, 30); rect(g, '#ffe0a0', 48, 12, 4, 28); poly(g, '#ffe0a0', [[28, 14], [52, 8], [52, 17], [28, 23]]); },
  fw(g) { for (let i = -2; i < 6; i++) poly(g, i & 1 ? '#fff1dc' : '#5a7fe8', [[i * 16, 64], [i * 16 + 16, 64], [i * 16 + 48, 0], [i * 16 + 32, 0]]); rect(g, '#ffc93c', 0, 0, 64, 8); rect(g, '#ffc93c', 0, 56, 64, 8); },
  fw_top(g) { rect(g, '#ffc93c', 0, 0, 64, 64); poly(g, '#f2604c', Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5 - Math.PI / 2, s = i & 1 ? 10 : 25; return [32 + Math.cos(a) * s, 32 + Math.sin(a) * s]; })); },
  phantom(g, r) { facets(g, r, '#a78bea', 4, 0.07); bevel(g, 0.2, 4); disc(g, '#e6dcff', 22, 28, 5); disc(g, '#e6dcff', 42, 28, 5); round(g, '#e6dcff', 24, 40, 16, 5, 2); }, phantom_on: solid('#d8c8ff'),
  tramp(g) { rect(g, '#4a7fe0', 0, 0, 64, 64); rect(g, '#f06a8a', 0, 0, 64, 16); g.strokeStyle = '#dfe8fa'; g.lineWidth = 4; for (let i = 0; i < 3; i++) { g.beginPath(); for (let k = 0; k < 6; k++) g.lineTo(10 + i * 22 + (k & 1 ? 7 : -5), 20 + k * 8); g.stroke(); } },
  tramp_top(g) { rect(g, '#4a7fe0', 0, 0, 64, 64); round(g, '#f06a8a', 5, 5, 54, 54, 14); round(g, '#ff9ab0', 14, 14, 36, 36, 12); round(g, '#ffd0da', 24, 24, 16, 16, 8); },
  fan(g, r) { panel(g, r); g.save(); g.translate(32, 32); for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); poly(g, '#a9b6cc', [[2, 0], [16, -7], [17, 5]]); } g.restore(); disc(g, '#ffc93c', 32, 32, 4); },
  fan_on(g, r) { panel(g, r); g.save(); g.translate(32, 32); for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); poly(g, '#8fe8ff', [[2, 0], [17, -4], [17, 4]]); } g.restore(); disc(g, '#fff0b8', 32, 32, 5); },
  sensor(g, r) { panel(g, r, '#4a70b8'); for (let i = 0; i < 3; i++) { rect(g, '#7ba4e6', 18, 18 + i * 10, 28, 6); } }, sensor_on(g, r) { panel(g, r, '#8a6ae0'); disc(g, '#ffeab0', 32, 32, 11); disc(g, '#8a6ae0', 37, 28, 9); },
  grass_blade(g, r) { facets(g, r, '#83d357', 2, 0.1); }, dry_blade(g, r) { facets(g, r, '#ecc862', 2, 0.1); }, stem: (g) => rect(g, '#5aa84a', 0, 0, 64, 64),
  glow_cap(g, r) { facets(g, r, '#5ff0c0', 2, 0.1); disc(g, '#d8fff0', 20, 20, 7); disc(g, '#d8fff0', 44, 40, 6); }, mech_led: (g) => rect(g, '#7dff9a', 0, 0, 64, 64),
  essence(g, r) { facets(g, r, '#b06bff', 4, 0.16); poly(g, 'rgba(255,235,255,.6)', [[8, 26], [26, 8], [32, 14], [14, 32]]); }, foe_core(g, r) { facets(g, r, '#ff5fd2', 2, 0.1); },
  farmland(g, r) { facets(g, r, '#9a6c48', 4, 0.06); flecks(g, r, ['rgba(120,80,52,.6)', 'rgba(186,140,100,.5)'], 10, 2, 5); }, farmland_wet(g, r) { facets(g, r, '#694630', 4, 0.07); flecks(g, r, ['rgba(78,50,36,.7)', 'rgba(126,92,68,.5)'], 10, 2, 5); poly(g, 'rgba(150,180,210,.14)', [[6, 20], [20, 6], [30, 6], [6, 30]]); },
  crop_leaf(g, r) { facets(g, r, '#58a848', 2, 0.12); }, wheat_green(g, r) { facets(g, r, '#9ccb50', 2, 0.1); }, wheat_gold(g, r) { facets(g, r, '#efc052', 4, 0.09); for (let i = 0; i < 4; i++) rect(g, 'rgba(196,142,46,.35)', i * 16 + 6, 0, 3, 64); },
  carrot(g, r) { facets(g, r, '#f58a38', 2, 0.07); for (let i = 0; i < 4; i++) rect(g, 'rgba(206,98,28,.45)', 8 + (i & 1) * 22, 6 + i * 15, 20, 3); }, tomato(g, r) { facets(g, r, '#ea4a3e', 2, 0.07); poly(g, 'rgba(255,255,255,.4)', [[10, 24], [24, 10], [30, 12], [12, 30]]); },
  bread(g, r) { facets(g, r, '#d9974c', 4, 0.06); flecks(g, r, ['rgba(180,112,48,.5)', 'rgba(246,200,130,.5)'], 8, 2, 5); }, egg(g, r) { facets(g, r, '#fbf0dc', 2, 0.03); flecks(g, r, ['rgba(222,190,150,.6)'], 5, 1.5, 3); }, compost(g, r) { facets(g, r, '#5b4634', 4, 0.12); flecks(g, r, ['#7a9a4a', '#8a6a4a', '#3f3026'], 14, 2, 5); },
  liquid_water(g, r) { facets(g, r, '#48a8e0', 4, 0.07); poly(g, 'rgba(255,255,255,.45)', [[8, 26], [26, 8], [34, 8], [8, 34]]); },
  hay(g, r) { facets(g, r, '#e6bb50', 4, 0.04); for (let i = 0; i < 40; i++) rect(g, r() < 0.5 ? 'rgba(196,146,48,.55)' : 'rgba(255,230,140,.6)', r() * 64, r() * 64, 8 + r() * 14, 1.6); for (const y of [12, 46]) { rect(g, '#b0533a', 0, y, 64, 5); rect(g, '#d0705a', 0, y, 64, 1.5); } }, hay_top(g, r) { facets(g, r, '#dcae44', 4, 0.04); for (let i = 0; i < 46; i++) disc(g, r() < 0.5 ? '#f3d27a' : '#b98a34', r() * 64, r() * 64, 1.6 + r() * 1.6); bevel(g, 0.1); },
  dungeon_brick(g, r) { rect(g, '#363a52', 0, 0, 64, 64); for (const [x, y, w] of [[1, 1, 38], [41, 1, 22], [1, 17, 18], [21, 17, 42], [1, 33, 38], [41, 33, 22], [1, 49, 18], [21, 49, 42]]) { const k = 0.9 + r() * 0.2; round(g, css([92, 98, 128], k), x, y, w, 14, 3); round(g, css([108, 114, 146], k), x + 2, y + 1.5, w - 6, 9, 2); } flecks(g, r, ['rgba(110,170,120,.45)'], 4, 2, 4); },
  rune(g, r) { facets(g, r, '#3d4468', 4, 0.05); bevel(g, 0.18); g.strokeStyle = '#7df0ff'; g.lineWidth = 4; g.lineJoin = 'round'; g.beginPath(); g.moveTo(32, 10); g.lineTo(50, 32); g.lineTo(32, 54); g.lineTo(14, 32); g.closePath(); g.moveTo(32, 10); g.lineTo(32, 54); g.moveTo(22, 32); g.lineTo(42, 32); g.stroke(); disc(g, '#e2fdff', 32, 32, 5); },
  obsidian(g, r) { facets(g, r, '#2c2440', 4, 0.22); poly(g, 'rgba(170,130,240,.38)', [[8, 26], [26, 8], [32, 14], [14, 32]]); poly(g, 'rgba(120,90,200,.3)', [[60, 34], [60, 58], [36, 58]]); },
  dart(g, r) { panel(g, r, '#2b2f3b'); for (const [x, y] of [[24, 24], [40, 24], [24, 40], [40, 40]]) disc(g, '#ff8a5a', x, y, 3.5); disc(g, '#0f1118', 32, 32, 7); },
  fish(g, r) { facets(g, r, '#6fb4d8', 4, 0.08); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) disc(g, 'rgba(210,238,250,.45)', 8 + i * 16 + (j & 1) * 8, 8 + j * 16, 5); }, fish_gold(g, r) { facets(g, r, '#f7a63a', 4, 0.08); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) disc(g, 'rgba(255,236,160,.55)', 8 + i * 16 + (j & 1) * 8, 8 + j * 16, 5); },
  broth(g, r) { facets(g, r, '#c98a4c', 4, 0.05); disc(g, '#f3e6d2', 20, 24, 8); disc(g, '#d9534f', 42, 40, 7); disc(g, '#86cc5c', 44, 18, 4); }, yolk(g, r) { facets(g, r, '#ffd25a', 4, 0.05); },
  skin_a: (g, r) => facets(g, r, '#f2c29b', 2, 0.02), skin_b: (g, r) => facets(g, r, '#c98d62', 2, 0.02), skin_c: (g, r) => facets(g, r, '#7f5239', 2, 0.02),
  magma(g, r) { facets(g, r, '#ff7a24', 4, 0.2); flecks(g, r, ['#ffc04a', '#ffe08a'], 6, 3, 6); flecks(g, r, ['#4a2430', '#38202e', '#5c2c30'], 11, 6, 11); },
  ether_ore: ore(['#c9fff4', '#3fe0c8']), ether(g, r) { facets(g, r, '#48dcc8', 3, 0.2); bevel(g, 0.2); poly(g, 'rgba(255,255,255,.55)', [[10, 30], [30, 10], [36, 14], [14, 36]]); disc(g, '#e8fffb', 44, 46, 4); },
  glow_moss(g, r) { facets(g, r, '#1f7f80', 4, 0.1); flecks(g, r, ['#3fc0a8', '#2a9a90', '#8ff0d0'], 16, 2, 4.5); }, glow_shroom(g, r) { facets(g, r, '#3a78e8', 4, 0.08); for (const [x, y, s] of [[16, 18, 7], [44, 12, 5], [38, 42, 8], [12, 48, 4]]) disc(g, '#8fd8f4', x, y, s); },
  mosaic(g, r) { rect(g, '#e9dcc4', 0, 0, 64, 64); const c = ['#e2705a', '#f2b84a', '#4aa3a8', '#4a6fb8', '#f4ead6']; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const d = Math.max(Math.abs(i - 3.5), Math.abs(j - 3.5)) | 0; g.globalAlpha = 0.88 + r() * 0.12; rect(g, c[(d + (i + j) % 2 * (d === 2 ? 1 : 0)) % 5], i * 8 + 0.8, j * 8 + 0.8, 6.4, 6.4); } g.globalAlpha = 1; },
  gilded(g, r) { PAINT.marble(g, r); g.strokeStyle = '#e8b23c'; g.lineWidth = 5; g.strokeRect(5, 5, 54, 54); poly(g, '#ffd469', [[32, 17], [47, 32], [32, 47], [17, 32]]); poly(g, '#e8b23c', [[32, 24], [40, 32], [32, 40], [24, 32]]); },
  starlamp(g, r) { facets(g, r, '#2f3f86', 3, 0.08); bevel(g, 0.2, 4); poly(g, '#ffe58a', Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5 - Math.PI / 2, s = i & 1 ? 9 : 23; return [32 + Math.cos(a) * s, 32 + Math.sin(a) * s]; })); disc(g, '#fffbe0', 32, 32, 6); },
  rune_life: solid('#7dff8a'), rune_fire: solid('#ff8a3a'), rune_venom: solid('#b8f03a'), rune_frost: solid('#8fe4ff'), rune_storm: solid('#d6a8ff'),
  gel(g, r) { facets(g, r, '#8fe05a', 4, 0.07); poly(g, 'rgba(255,255,255,.5)', [[8, 24], [24, 8], [32, 8], [8, 32]]); },
};
for (const [k, c] of Object.entries({ red: '#f0564e', yellow: '#ffd23f', blue: '#5f8df5', purple: '#a97bea' })) PAINT['petal_' + k] = (g, r) => facets(g, r, c, 2, 0.08);
for (const [k, , c] of COLORS) PAINT['c_' + k] = solid(c);
for (const [k, , c] of GLASS_COLORS) PAINT['glass_' + k] = glass(c, 0.42);

export const tileColors = []; // couleur moyenne par tuile (particules, carte…)
export function buildTileArray() {
  const n = TILE_NAMES.length, data = new Uint8Array(TS * TS * 4 * n), cv = document.createElement('canvas');
  cv.width = cv.height = TS; const g = cv.getContext('2d', { willReadFrequently: true });
  TILE_NAMES.forEach((name, i) => {
    g.globalAlpha = 1; g.clearRect(0, 0, TS, TS);
    if (!PAINT[name]) console.warn('texture manquante :', name);
    (PAINT[name] || solid('#ff00ff'))(g, rng(hashStr(name)));
    const px = g.getImageData(0, 0, TS, TS).data, o = i * TS * TS * 4, sum = [0, 0, 0];
    for (let y = 0; y < TS; y++) data.set(px.subarray(y * TS * 4, (y + 1) * TS * 4), o + (TS - 1 - y) * TS * 4);
    for (let k = 0; k < px.length; k += 4) for (let c = 0; c < 3; c++) sum[c] += px[k + c];
    tileColors[i] = sum.map((s) => s / (TS * TS * 255));
  });
  const t = new THREE.DataArrayTexture(data, TS, TS, n);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
