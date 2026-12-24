// Édition fine : la construction se fait en blocs entiers ou en cubes de ½ ou ¼ de bloc.
// « size » = côté en mini-voxels (4 = bloc entier, 2 = ½, 1 = ¼) ; une « unité » est un cube de ce côté.
import { B, BLOCKS, OPAQUE, PLANT, REPLACE } from '../world/blocks.js';
import { CH, DIR6, pkey } from '../world/constants.js';
import { FULL_OF, intern, isMicro, microable, sidx, toPattern } from '../world/micro.js';
import { overlapsBlock } from '../player/physics.js';

export const SIZES = [4, 2, 1], SCALES = [4, 2, 1], SIZE_NAME = { 4: 'Réel', 2: '½', 1: '¼' }; // SCALES : échelle des plans à coller
/** Ce bloc peut-il être retaillé ? (les objets et mécanismes restent entiers) */
export const editable = (v) => { const id = v & 255; return isMicro(v) || microable(id) || !!FULL_OF[BLOCKS[id]?.key]; };
/** Unités touchées par un rayon : dans la matière, et juste devant */
export function unitsAt(h, size) {
  const u = size / 4, at = (s) => { const [x, y, z] = ['x', 'y', 'z'].map((k, i) => Math.floor((h.point[k] + h.n[i] * s) / u)); return { x, y, z }; };
  return { inside: at(-0.004), outside: at(0.004) };
}

/**
 * Calcule la modification d'une liste d'unités [x,y,z,…] sans l'écrire.
 * mode : 'add' (remplit le vide), 'remove', 'paint' (change la matière existante) ; mat peut être une fonction (i) => id.
 * → { list: [x,y,z,voxel,ancien], used: Map id→mini-voxels, lost: Map id→mini-voxels, units: indices modifiés }
 */
export function patch(world, units, size, mat, mode, player) {
  const k = 4 / size, sh = k === 4 ? 2 : k === 2 ? 1 : 0, u = size / 4, cells = new Map(), used = new Map(), lost = new Map(), done = [], inc = (m, id) => m.set(id, (m.get(id) || 0) + 1);
  for (let i = 0; i < units.length; i += 3) {
    const ux = units[i], uy = units[i + 1], uz = units[i + 2], x = ux >> sh, y = uy >> sh, z = uz >> sh, id = typeof mat === 'function' ? mat(i / 3) : mat; if (y < 1 || y >= CH) continue;
    if (mode === 'add' && player && overlapsBlock(player, ux * u, uy * u, uz * u, [[0, 0, 0, u, u, u]])) continue;
    const key = pkey(x, y, z); let c = cells.get(key);
    if (c === undefined) { const old = world.get(x, y, z); c = world.isLoaded(x, z) && !(PLANT[old & 255] && !REPLACE[old & 255]) ? { x, y, z, old, p: toPattern(old) } : { p: null }; cells.set(key, c); }
    if (!c.p) continue; let hit = false, n = 0; const bx = (ux & k - 1) * size, by = (uy & k - 1) * size, bz = (uz & k - 1) * size;
    for (let a = 0; a < size; a++) for (let b = 0; b < size; b++) for (let d = 0; d < size; d++) {
      const j = sidx(bx + d, by + a, bz + b), m = c.p[j]; if (mode === 'add' ? m : !m || m === id) continue;
      if (m) inc(lost, m); if (mode === 'remove') c.p[j] = 0; else { c.p[j] = id; inc(used, id); } hit = c.hit = true; n++;
    }
    if (n === 64 && mode === 'add') c.v = id; // bloc entier dans une case vide : un vrai bloc, le sable tombe
    if (hit) done.push(i);
  }
  return { list: [...cells.values()].filter((c) => c.hit).map((c) => [c.x, c.y, c.z, c.v ?? intern(c.p), c.old]), used, lost, units: done };
}

/** Mini-voxels de surface reliés au point de départ et de même matière */
export function flood(world, s, max) {
  const m = world.getSub(s.x, s.y, s.z), seen = new Set([s.x + ',' + s.y + ',' + s.z]), q = [[s.x, s.y, s.z]], out = []; if (m <= 0) return out;
  for (let i = 0; i < q.length && out.length < max * 3; i++) {
    const [x, y, z] = q[i]; out.push(x, y, z);
    for (const d of DIR6) { const a = x + d[0], b = y + d[1], c = z + d[2], k = a + ',' + b + ',' + c; if (seen.has(k) || world.getSub(a, b, c) !== m) continue; seen.add(k); if (DIR6.some((e) => { const n = world.getSub(a + e[0], b + e[1], c + e[2]); return n <= 0 || !OPAQUE[n]; })) q.push([a, b, c]); }
  }
  return out;
}

/** Unités du segment a → b (tracé continu à main levée) */
export function segment(a, b) { const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y), Math.abs(b.z - a.z)), out = []; for (let i = n ? 1 : 0; i <= n; i++) { const t = n ? i / n : 0; out.push(Math.round(a.x + (b.x - a.x) * t), Math.round(a.y + (b.y - a.y) * t), Math.round(a.z + (b.z - a.z) * t)); } return out; }

// — Maquettes : un plan réduit au ½ ou au ¼
const STAND_IN = { door: 'planks_dark', door_metal: 'metal', fence: 'planks_oak', fence_metal: 'metal', torch: 'lamp', slamp: 'lamp', water: 'c_cyan', chest: 'planks_dark', trampoline: 'c_pink' };
/** → { w, h, d, units: [x,y,z,…] en mini-voxels, mats: [id…] } */
export function miniature(clip, size) {
  const g = 4 / size, need = Math.max(1, g * g * g / 4), units = [], mats = [], cache = new Map();
  const shrink = (v) => { // size³ mini-voxels, matière majoritaire de chaque groupe
    const id = v & 255, b = BLOCKS[id], alt = STAND_IN[b.key] || (b.cat === 'mech' && b.shape === 'cube' ? 'c_gray' : null); let p = alt ? new Uint8Array(64).fill(B[alt]) : b.plant || b.replace ? null : toPattern(v); if (!p) return [];
    const out = [];
    for (let y = 0; y < size; y++) for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
      const n = new Map(); let t = 0; for (let a = 0; a < g; a++) for (let c = 0; c < g; c++) for (let e = 0; e < g; e++) { const m = p[sidx(x * g + e, y * g + a, z * g + c)]; if (m) { t++; n.set(m, (n.get(m) || 0) + 1); } }
      if (t >= need) out.push([x, y, z, [...n].sort((q, r) => r[1] - q[1])[0][0]]);
    }
    return out;
  };
  clip.data.forEach((v, i) => {
    if (!v || v === 65535) return; let s = cache.get(v); if (!s) cache.set(v, (s = shrink(v)));
    const x = i % clip.w, z = (i / clip.w | 0) % clip.d, y = i / (clip.w * clip.d) | 0; for (const [a, b, c, m] of s) { units.push(x * size + a, y * size + b, z * size + c); mats.push(m); }
  });
  return { w: clip.w * size, h: clip.h * size, d: clip.d * size, units, mats };
}
