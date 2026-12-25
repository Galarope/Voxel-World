// Plans : { name, w, h, d, data: voxel[] } (index x + z*w + y*w*d). 65535 = « ne pas toucher ».
import { B, BLOCKS } from '../world/blocks.js';
import { rotateVoxel } from '../world/models.js';
import { ON, V } from '../world/constants.js';
import { pack, unpacker, isMicro, patternCount } from '../world/micro.js';

export const SKIP = 65535;
export const rotate = (p) => {
  const { w, h, d, data } = p, out = new Array(data.length);
  for (let y = 0; y < h; y++) for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) { const v = data[x + z * w + y * w * d]; out[(d - 1 - z) + x * d + y * w * d] = v === SKIP ? v : rotateVoxel(v); }
  return { ...p, w: d, d: w, data: out };
};
export function capture(world, a, b, name = 'Mon plan') {
  const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), z0 = Math.min(a.z, b.z), w = Math.abs(a.x - b.x) + 1, h = Math.abs(a.y - b.y) + 1, d = Math.abs(a.z - b.z) + 1, data = [];
  for (let y = 0; y < h; y++) for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) { const v = world.get(x0 + x, y0 + y, z0 + z); data.push(v === 0 ? SKIP : v); }
  return { name, w, h, d, data };
}
export const validBlueprint = (p) => p && [p.w, p.h, p.d].every((n) => Number.isInteger(n) && n > 0 && n <= 128) && Array.isArray(p.data) && p.data.length === p.w * p.h * p.d && p.data.every((v) => Number.isInteger(v) && v >= 0 && (v === SKIP || (BLOCKS[v & 255] && (!isMicro(v) || v >>> 8 < patternCount()))));
export const encode = (p) => { const r = [], { values, m } = pack(p.data); p = { ...p, data: values }; for (let i = 0; i < p.data.length;) { let n = 1; while (p.data[i + n] === p.data[i]) n++; r.push(p.data[i], n); i += n; } return { name: p.name, w: p.w, h: p.h, d: p.d, rle: r, ...(m.length ? { m } : {}) }; };
export const decode = (p) => { if (!p?.rle || p.rle.length > 2e6) return null; const data = [], un = unpacker(p.m); for (let i = 0; i < p.rle.length; i += 2) { if (data.length + p.rle[i + 1] > 3e5) return null; for (let k = 0; k < p.rle[i + 1]; k++) data.push(p.rle[i] === SKIP ? SKIP : un(p.rle[i])); } return { name: String(p.name || 'Plan').slice(0, 40), w: p.w, h: p.h, d: p.d, data }; };

function make(name, w, h, d, fn) {
  const data = new Array(w * h * d).fill(SKIP);
  fn((x, y, z, v) => { if (x >= 0 && y >= 0 && z >= 0 && x < w && y < h && z < d) data[x + z * w + y * w * d] = v; });
  return { name, w, h, d, data, builtin: true };
}
const N = 0, E = 1, S = 2, W = 3; // orientation des escaliers / portes (bits 0-1)
export const BUILTIN = [
  make('Petite maison', 9, 9, 9, (p) => {
    for (let z = 1; z < 8; z++) for (let x = 1; x < 8; x++) { p(x, 0, z, B.planks_oak); for (let y = 1; y < 5; y++) { const ex = x === 1 || x === 7, ez = z === 1 || z === 7; p(x, y, z, ex && ez ? B.log_oak : ex || ez ? (y === 1 ? B.stone_bricks : (y === 2 || y === 3) && (x === 3 || x === 5 || z === 3 || z === 5) ? B.glass : B.planks_birch) : 0); } }
    p(4, 1, 7, V(B.door, S)); p(4, 2, 7, V(B.door, S | 4)); p(4, 0, 8, V(B.slab_stone, 0)); p(3, 3, 8, V(B.torch, 2)); p(5, 3, 8, V(B.torch, 2));
    for (let k = 0; k < 5; k++) for (let x = 0; x < 9; x++) { p(x, 4 + k, k, k === 4 ? B.slab_brick : V(B.stairs_brick, S)); p(x, 4 + k, 8 - k, k === 4 ? B.slab_brick : V(B.stairs_brick, N)); if ((x === 1 || x === 7) && k) for (let z = k + 1; z < 8 - k; z++) p(x, 4 + k, z, B.planks_birch); }
    p(4, 7, 4, B.lamp); p(2, 1, 2, V(B.chest, S)); p(6, 1, 2, V(B.stairs_oak, N)); p(6, 1, 6, V(B.pumpkin, 2)); p(2, 1, 6, B.lavender);
  }),
  make('Tour de guet', 7, 17, 7, (p) => {
    for (let y = 0; y < 17; y++) for (let z = 0; z < 7; z++) for (let x = 0; x < 7; x++) {
      const dx = Math.abs(x - 3), dz = Math.abs(z - 3), r = Math.max(dx, dz), c = dx === 3 && dz === 3;
      if (y < 11) { if (r === 2) p(x, y, z, dx === 2 && dz === 2 ? B.cobble : y % 4 === 2 && (dx === 0 || dz === 0) && z !== 5 ? B.glass : B.stone_bricks); else if (r < 2) p(x, y, z, y === 0 ? B.slate : 0); } else if (y === 11) p(x, y, z, c ? V(B.slab_stone, 1) : B.stone_bricks); else if (y === 12) { if (r === 3) p(x, y, z, (x + z) & 1 ? B.stone_bricks : B.fence); } else if (c && y < 15) p(x, y, z, B.log_pine); else if (y === 15) p(x, y, z, r === 3 ? V(B.stairs_brick, z === 0 ? S : z === 6 ? N : x === 0 ? E : W) : B.bricks); else if (y === 16 && r < 2) p(x, y, z, r === 0 ? B.lamp : B.slab_brick);
    }
    for (let y = 1; y <= 11; y++) p(3, y, 2, V(B.ladder, 2)); p(3, 1, 5, V(B.door, S)); p(3, 2, 5, V(B.door, S | 4)); p(4, 5, 4, B.lamp);
  }),
  make('Pont en bois', 5, 6, 17, (p) => {
    for (let z = 0; z < 17; z++) { const h = z < 3 ? z : z > 13 ? 16 - z : 3, st = z < 3 ? V(B.stairs_oak, S) : z > 13 ? V(B.stairs_oak, N) : 0; for (let x = 0; x < 5; x++) p(x, h, z, st || (x === 0 || x === 4 ? B.planks_dark : B.planks_oak)); if (!st) { p(0, h + 1, z, B.fence); p(4, h + 1, z, B.fence); if (z % 5 === 3) for (const x of [0, 4]) { p(x, h + 2, z, B.lamp); for (let y = 0; y < 3; y++) p(x, y, z, B.log_oak); } } }
  }),
  make('Ferme', 17, 6, 13, (p) => { // potager arrosé, enclos à portillon et abri à foin
    const crop = [B.wheat_crop, B.carrot_crop, B.tomato_crop, B.pumpkin_crop]; for (let z = 0; z < 13; z++) for (let x = 0; x < 17; x++) p(x, 0, z, B.grass);
    for (let z = 2; z < 11; z++) for (let x = 1; x < 7; x++) { const ch = x === 4 && z > 2 && z < 10; p(x, 0, z, ch ? B.water : V(B.farmland, ON)); if (!ch) p(x, 1, z, V(crop[(z - 2) >> 1 & 3], (x + z) % 3 + 1)); } p(4, 1, 2, V(B.scarecrow, S)); p(4, 1, 10, 0); p(4, 0, 10, B.grass);
    for (let i = 0; i < 9; i++) for (const [x, z] of [[8 + i, 0], [8 + i, 12]]) p(x, 1, z, B.fence); for (let z = 1; z < 12; z++) for (const x of [8, 16]) p(x, 1, z, B.fence); p(8, 1, 6, V(B.gate, W)); p(7, 0, 6, B.gravel);
    for (let z = 1; z < 5; z++) for (let x = 11; x < 16; x++) { if ((x === 11 || x === 15) && (z === 1 || z === 4)) for (let y = 1; y < 4; y++) p(x, y, z, B.log_oak); p(x, 4, z, V(B.stairs_oak, z < 3 ? S : N)); if (z === 2 || z === 3) p(x, 5, z, B.slab_oak); } p(12, 1, 1, B.hay); p(13, 1, 1, B.hay); p(12, 2, 1, B.hay); p(14, 1, 1, B.chest); p(13, 3, 4, B.lamp);
    p(10, 1, 9, V(B.trough, S | 3 << 4)); p(11, 1, 9, V(B.trough, S | 3 << 4)); for (let x = 13; x < 15; x++) for (let z = 9; z < 11; z++) p(x, 0, z, B.water);
  }),
  make('Fontaine', 9, 6, 9, (p) => {
    for (let z = 0; z < 9; z++) for (let x = 0; x < 9; x++) { const d = Math.hypot(x - 4, z - 4); if (d > 4.4) continue; p(x, 0, z, B.marble); if (d > 3.3) p(x, 1, z, B.slab_marble); else p(x, 1, z, B.water); }
    for (let y = 1; y < 4; y++) p(4, y, 4, B.marble); p(4, 4, 4, B.water); p(4, 0, 4, B.lamp); for (const [x, z] of [[2, 2], [6, 2], [2, 6], [6, 6]]) p(x, 0, z, B.lamp);
  }),
  make('Ascenseur', 5, 13, 5, (p) => {
    const E3 = [1, 2, 3];
    for (let y = 0; y < 13; y++) { for (const [x, z] of [[0, 0], [4, 0], [0, 4], [4, 4]]) p(x, y, z, B.metal); for (const k of E3) p(k, y, 0, y ? B.glass : B.slate); }
    for (const y of [0, 10]) for (const k of E3) { p(0, y, k, B.slate); p(k, y, 4, B.slate); p(4, y, k, k === 2 ? B.stop : B.slate); }
    for (const y of [1, 11]) p(4, y, 2, V(B.button, 1)); // posés sur les bornes : appellent ou lancent la plateforme
    for (const z of E3) for (const x of E3) p(x, 0, z, V(B.platform, 0));
  }),
  make('Boîte à musique', 9, 3, 3, (p) => {
    for (let x = 0; x < 9; x++) for (let z = 0; z < 3; z++) p(x, 0, z, B.planks_dark);
    [[1, 0, 4], [2, 2, 7], [2, 4, 1], [3, 7, 5]].forEach(([speed, n1, n2], i) => { const x = 1 + i * 2; p(x, 1, 1, V(B.clock, speed)); p(x, 1, 0, V(B.note, n1)); p(x, 1, 2, V(B.note, n2)); p(x, 2, 1, B.slamp); });
  }),
  make('Grand trampoline', 5, 4, 5, (p) => { for (let z = 0; z < 5; z++) for (let x = 0; x < 5; x++) { p(x, 0, z, x === 0 || z === 0 || x === 4 || z === 4 ? B.c_orange : B.trampoline); } for (const [x, z] of [[0, 0], [4, 0], [0, 4], [4, 4]]) { p(x, 1, z, B.fence); p(x, 2, z, B.lamp); } }),
  make('Arc-en-ciel', 23, 12, 2, (p) => { const c = ['c_red', 'c_orange', 'c_yellow', 'c_lime', 'c_cyan', 'c_blue', 'c_purple'].map((k) => B[k]); for (let y = 0; y < 12; y++) for (let x = 0; x < 23; x++) { const d = Math.hypot(x - 11, y) - 0.2, i = Math.round(11 - d); if (i >= 0 && i < 7) { p(x, y, 0, c[i]); p(x, y, 1, c[i]); } } }),
];
/** Plans gagnés avec le carnet (systems/Rewards.js) */
export const SPECIAL = [
  make('Moulin', 11, 18, 11, (p) => {
    for (let y = 0; y < 12; y++) for (let z = 0; z < 11; z++) for (let x = 0; x < 11; x++) { const d = Math.hypot(x - 5, z - 5), R = 4.6 - y * 0.12; if (d > R) continue; const edge = d > R - 1.1; p(x, y, z, y === 0 ? B.cobble : edge ? (y < 3 ? B.cobble : (y === 5 || y === 9) && (x === 5 || z === 5) ? B.glass : B.marble) : y === 6 ? B.planks_oak : 0); }
    for (let k = 0; k < 5; k++) for (let z = 0; z < 11; z++) for (let x = 0; x < 11; x++) if (Math.hypot(x - 5, z - 5) < 4.3 - k * 0.95) p(x, 12 + k, z, B.planks_dark);
    p(5, 1, 9, V(B.door, S)); p(5, 2, 9, V(B.door, S | 4)); for (let z = 6; z < 9; z++) for (const y of [1, 2]) p(5, y, z, 0); for (let y = 1; y < 10; y++) p(5, y, 2, V(B.ladder, 2)); p(3, 1, 5, B.hay); p(7, 1, 5, B.hay); p(5, 5, 5, B.lamp); p(5, 11, 5, B.lamp);
    for (let k = 1; k < 6; k++) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { p(5 + a * k, 11 + b * k, 10, B.log_oak); if (k > 1) p(5 + a * k - b, 11 + b * k + a, 10, B.c_white); } p(5, 11, 10, B.log_pine); p(5, 11, 9, B.log_pine);
  }),
  make('Phare', 11, 24, 11, (p) => {
    for (let y = 0; y < 18; y++) for (let z = 0; z < 11; z++) for (let x = 0; x < 11; x++) { const d = Math.hypot(x - 5, z - 5), R = y < 2 ? 5.2 : 4.1 - y * 0.06; if (d > R) continue; p(x, y, z, y === 0 || d > R - 1.15 ? (y < 2 ? B.stone_bricks : (y >> 2) & 1 ? B.c_red : B.marble) : 0); }
    for (let y = 1; y < 18; y++) p(5, y, 3, V(B.ladder, 2)); for (const y of [1, 2]) { p(5, y, 8, V(B.door, S | (y === 2 ? 4 : 0))); p(5, y, 9, 0); p(5, y, 10, 0); }
    for (let z = 0; z < 11; z++) for (let x = 0; x < 11; x++) { const d = Math.hypot(x - 5, z - 5); if (d < 4.7) { if (!(x === 5 && z === 3)) p(x, 18, z, B.slate); if (d > 3.7) p(x, 19, z, B.fence_metal); } if (Math.abs(d - 2.2) < 0.6) for (let y = 19; y < 22; y++) p(x, y, z, x === 5 && z < 4 && y < 21 ? 0 : B.glass); if (d < 3.2) p(x, 22, z, B.c_red); if (d < 1.6) p(x, 23, z, B.c_red); } for (let y = 19; y < 22; y++) p(5, y, 5, B.starlamp);
  }),
  make('Colosse', 13, 17, 7, (p) => {
    const box = (x0, y0, z0, x1, y1, z1, f) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) p(x, y, z, f(x, y, z)); }, rock = (x, y, z) => ((x * 7 + y * 13 + z * 5) % 17 < 3 ? B.moss : (x + y * 2 + z * 3) % 5 === 0 ? B.cobble : B.stone);
    box(1, 0, 0, 11, 0, 6, () => B.marble); box(3, 1, 2, 5, 5, 4, rock); box(7, 1, 2, 9, 5, 4, rock); box(2, 6, 1, 10, 11, 5, rock); box(0, 4, 2, 1, 11, 4, rock); box(11, 4, 2, 12, 11, 4, rock); box(4, 12, 1, 8, 15, 5, rock); for (const x of [5, 7]) p(x, 14, 1, B.lamp); box(5, 8, 1, 7, 9, 1, () => B.crystal); for (const [x, z] of [[4, 1], [8, 1], [4, 5], [8, 5], [6, 3]]) p(x, 16, z, B.gold);
  }),
];
