// Mini-voxels : un bloc peut être subdivisé en 4×4×4 cellules. Chaque motif (64 octets = 64 matériaux,
// 0 = vide) est unique et immuable ; le voxel ne contient que son numéro : V(B.micro, numéro).
// Tout le reste du moteur (annulation, plans, eau, lumière…) continue ainsi de manipuler de simples entiers.
import { B, BLOCKS, OPAQUE, GRAVITY, EMIT, microMain, microEmit } from './blocks.js';
import { V, DIR6 } from './constants.js';
import { boxes, microHook } from './models.js';

export const MICRO = B.micro, N = 4, CELLS = 64;
export const sidx = (x, y, z) => x | (z << 2) | (y << 4);
let data = new Uint8Array(CELLS * 512), count = 1, block = new Uint8Array(512); // numéro 0 réservé
const known = new Map();
const zero = new Uint8Array(CELLS);

export const patternCount = () => count;
export const isMicro = (v) => (v & 255) === MICRO;
export const subOf = (v, i) => data[(v >>> 8) * CELLS + i];
export const patternOf = (v) => data.slice((v >>> 8) * CELLS, (v >>> 8) * CELLS + CELLS);
export const bytesFrom = (i) => data.slice(i * CELLS, count * CELLS);
/** Faces que la lumière ne traverse pas (bits DIR6) */
export const blocked = (v) => ((v & 255) === MICRO ? block[v >>> 8] : 0);
/** Matériaux utilisables en mini-voxels : blocs pleins, sans mécanisme */
export const microable = (id) => { const b = BLOCKS[id]; return !!b && b.shape === 'cube' && b.cat !== 'mech' && id !== B.bedrock; };

/** Décompose un voxel en 64 cellules, ou null s'il n'est pas subdivisible (porte, levier…) */
export function toPattern(v) {
  const id = v & 255, b = BLOCKS[id];
  if (!id || b.replace || b.plant) return zero.slice();
  if (id === MICRO) return patternOf(v);
  if (microable(id)) return new Uint8Array(CELLS).fill(id);
  if (b.model === 'slab' || b.model === 'stairs') {
    const p = new Uint8Array(CELLS), m = B[FULL_OF[b.key]];
    for (const { b: q } of boxes(v & 0xffff)) for (let y = q[1] / 4; y < q[4] / 4; y++) for (let z = q[2] / 4; z < q[5] / 4; z++) for (let x = q[0] / 4; x < q[3] / 4; x++) p[sidx(x, y, z)] = m;
    return p;
  }
  return null;
}
export const FULL_OF = { slab_oak: 'planks_oak', slab_stone: 'stone_bricks', slab_brick: 'bricks', slab_marble: 'marble', stairs_oak: 'planks_oak', stairs_stone: 'stone_bricks', stairs_brick: 'bricks' };

/** Motif -> voxel. Un motif vide redevient de l'air, un motif uniforme redevient un bloc normal. */
export function intern(p) {
  const a = p[0]; let same = true; for (let i = 1; i < CELLS; i++) if (p[i] !== a) { same = false; break; }
  if (same && (!a || !GRAVITY[a])) return a;
  const k = String.fromCharCode(...p); let i = known.get(k);
  if (i === undefined) { i = push(p); known.set(k, i); }
  return V(MICRO, i);
}
function push(p) {
  if ((count + 1) * CELLS > data.length) { const d = new Uint8Array(data.length * 2); d.set(data); data = d; const b = new Uint8Array(block.length * 2); b.set(block); block = b; }
  data.set(p, count * CELLS); analyse(p, count); return count++;
}
/** Côté worker : ajoute les motifs reçus, dans le même ordre que le thread principal */
export function appendPatterns(bytes) { for (let o = 0; o < bytes.length; o += CELLS) push(bytes.subarray(o, o + CELLS)); }

const AXES = [[3, 5], [0, 1], [4, 2]]; // axes x, y, z : face +, face − (indices DIR6)
function analyse(p, i) {
  const n = new Map(); let em = 0, filled = 0; for (const m of p) if (m) { filled++; n.set(m, (n.get(m) || 0) + 1); em = Math.max(em, EMIT[m]); }
  microMain[i] = [...n].sort((a, b) => b[1] - a[1])[0]?.[0] || 0; microEmit[i] = em ? Math.max(1, em - (filled < 8 ? 3 : 0)) : 0;
  let mask = 0;
  AXES.forEach(([plus, minus], ax) => {
    // Une paroi fine sépare-t-elle les deux côtés de la cellule le long de cet axe ?
    const co = (j) => (ax === 0 ? j & 3 : ax === 1 ? j >> 4 : j >> 2 & 3), solid = [0, 0, 0, 0], seen = new Uint8Array(CELLS), q = [];
    for (let j = 0; j < CELLS; j++) { if (OPAQUE[p[j]]) solid[co(j)]++; else if (co(j) === 0) { q.push(j); seen[j] = 1; } }
    if (solid[0] === 16) mask |= 1 << minus; if (solid[3] === 16) mask |= 1 << plus;
    let through = false;
    while (q.length && !through) { const j = q.pop(), c = [j & 3, j >> 4, j >> 2 & 3]; if (co(j) === 3) through = true; for (const d of DIR6) { const x = c[0] + d[0], y = c[1] + d[1], z = c[2] + d[2]; if ((x | y | z) & ~3) continue; const k = sidx(x, y, z); if (!seen[k] && !OPAQUE[p[k]]) { seen[k] = 1; q.push(k); } } }
    if (!through && !(mask & (1 << plus | 1 << minus))) mask |= 1 << (solid.indexOf(Math.max(...solid)) < 2 ? minus : plus);
  });
  block[i] = mask;
}

// — Boîtes fusionnées : collisions (tous matériaux confondus) et aperçus (par matériau), en 1/16
function merge(get) {
  const out = [], done = new Uint8Array(CELLS);
  for (let y = 0; y < 4; y++) for (let z = 0; z < 4; z++) for (let x = 0; x < 4; x++) {
    const m = get(sidx(x, y, z)); if (!m || done[sidx(x, y, z)]) continue; const ok = (a, b, c) => get(sidx(a, b, c)) === m && !done[sidx(a, b, c)];
    let X = x + 1, Z = z + 1, Y = y + 1; while (X < 4 && ok(X, y, z)) X++;
    grow: while (Z < 4) { for (let a = x; a < X; a++) if (!ok(a, y, Z)) break grow; Z++; }
    up: while (Y < 4) { for (let c = z; c < Z; c++) for (let a = x; a < X; a++) if (!ok(a, Y, c)) break up; Y++; }
    for (let b = y; b < Y; b++) for (let c = z; c < Z; c++) for (let a = x; a < X; a++) done[sidx(a, b, c)] = 1; out.push({ m, b: [x * 4, y * 4, z * 4, X * 4, Y * 4, Z * 4] });
  }
  return out;
}
const col = new Map(), vis = new Map();
const memo = (map, k, f) => { let r = map.get(k); if (!r) { if (map.size > 20000) map.clear(); map.set(k, (r = f())); } return r; };
export const microCollision = (v) => memo(col, v, () => merge((i) => (subOf(v, i) ? 1 : 0)).map(({ b }) => b.map((n) => n / 16)));
export const microBoxes = (v) => memo(vis, v, () => merge((i) => subOf(v, i)).map(({ m, b }) => ({ b, t: BLOCKS[m].tiles, m })));
export function rotatePattern(v) { const p = new Uint8Array(CELLS); for (let y = 0; y < 4; y++) for (let z = 0; z < 4; z++) for (let x = 0; x < 4; x++) p[sidx(3 - z, y, x)] = subOf(v, sidx(x, y, z)); return intern(p); }
/** Nombre de cellules par matériau */
export function contents(v) { const n = new Map(); for (let i = 0; i < CELLS; i++) { const m = subOf(v, i); if (m) n.set(m, (n.get(m) || 0) + 1); } return n; }

Object.assign(microHook, { boxes: microBoxes, rotate: rotatePattern });

// — Sauvegarde : les numéros étant propres à la session, on enregistre les motifs à côté des voxels
export function pack(values) { // -> { values: numéros locaux, m: octets }
  const map = new Map(), out = values.map((v) => { if (!isMicro(v)) return v; if (!map.has(v)) map.set(v, map.size); return V(MICRO, map.get(v)); }), m = new Uint8Array(map.size * CELLS);
  let o = 0; for (const v of map.keys()) { m.set(patternOf(v), o); o += CELLS; } return { values: out, m };
}
export function unpacker(m) { // m : octets sauvegardés (éventuellement issus d'un fichier importé) -> fonction voxel local → voxel
  const cache = []; for (let o = 0; o + CELLS <= (m?.length || 0); o += CELLS) cache.push(intern(Uint8Array.from({ length: CELLS }, (_, i) => (microable(m[o + i]) ? m[o + i] : 0))));
  return (v) => (isMicro(v) ? cache[v >>> 8] ?? 0 : v);
}
