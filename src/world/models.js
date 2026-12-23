// Modèles non cubiques, décrits par des boîtes en 1/16 de bloc.
// boxes(v, mask) -> [{ b:[x0,y0,z0,x1,y1,z1], t:[haut,côté,bas], sway }]   (résultat mis en cache)
import { B, BLOCKS, T, faceTile, CONNECT, CABLED, OPAQUE, SOLID, SHAPE, finalizeTiles } from './blocks.js';
import { ON, DIR6, OPP, SHIFT, offset, withShift } from './constants.js';

const t1 = (n) => { const i = T(n); return [i, i, i]; };
const TX = {
  dark: t1('planks_dark'), oak: t1('planks_oak'), log: t1('log_oak'), gold: t1('gold'), metal: t1('metal'), fire: t1('torch_fire'),
  red: t1('c_red'), cobble: t1('cobble'), led: t1('mech_led'), black: t1('c_black'), white: t1('c_white'), yellow: t1('c_yellow'),
  birch: t1('planks_birch'), glass: t1('glass_red'), core: t1('foe_core'), gel: t1('gel'), essence: t1('essence'),
};
finalizeTiles();

// Rotation horizontale d'une boîte dessinée pour le « nord » (face 2) vers la face f (2..5)
function rotH(b, f) {
  let [x0, y0, z0, x1, y1, z1] = b;
  for (let i = 2; i < f; i++) [x0, z0, x1, z1] = [16 - z1, x0, 16 - z0, x1];
  return [x0, y0, z0, x1, y1, z1];
}
// Boîte dessinée « posée au sol » (attachée à la face du bas) → attachée à la face f du voxel
function attach(b, f) {
  const [x0, y0, z0, x1, y1, z1] = b;
  if (f === 1) return b;
  if (f === 0) return [x0, 16 - y1, z0, x1, 16 - y0, z1];
  return rotH([x0, z0, y0, x1, z1, y1], f); // sol -> mur nord
}

const flower = (c) => [
  { b: [7, 0, 7, 9, 7, 9], t: c.stem }, { b: [9, 2, 7, 11, 4, 9], t: c.stem },
  { b: [5, 7, 5, 11, 10, 11], t: c.petal }, { b: [7, 10, 7, 9, 11, 9], t: TX.yellow },
];
const blades = (tile) => [
  { b: [2, 0, 3, 4, 9, 5], t: tile }, { b: [6, 0, 10, 8, 12, 12], t: tile }, { b: [11, 0, 5, 13, 10, 7], t: tile },
  { b: [7, 0, 2, 9, 6, 4], t: tile }, { b: [12, 0, 12, 14, 7, 14], t: tile }, { b: [3, 0, 12, 5, 6, 14], t: tile },
];

function build(v, mask) {
  const id = v & 255, m = v >> 8, b = BLOCKS[id], on = !!(m & ON), d = m & 7;
  const tx = on ? b.onTiles : b.tiles;
  const solid = [{ b: [0, 0, 0, 16, 16, 16], t: tx }];
  if (b.model === 'slab') return [{ b: m & 1 ? [0, 8, 0, 16, 16, 16] : [0, 0, 0, 16, 8, 16], t: tx }];
  if (b.model === 'stairs') {
    const f = (m & 3) + 2, up = m & 4;
    return [{ b: up ? [0, 8, 0, 16, 16, 16] : [0, 0, 0, 16, 8, 16], t: tx }, { b: rotH(up ? [0, 0, 0, 16, 8, 8] : [0, 8, 0, 16, 16, 8], f), t: tx }];
  }
  if (CONNECT[id] === 1) {
    const r = [{ b: [6, 0, 6, 10, 16, 10], t: tx }];
    for (let f = 2; f < 6; f++) if (mask >> f & 1) r.push({ b: rotH([7, 11, 0, 9, 14, 6], f), t: tx }, { b: rotH([7, 4, 0, 9, 7, 6], f), t: tx });
    return r;
  }
  if (CONNECT[id] === 2) {
    const r = [{ b: [6, 6, 6, 10, 10, 10], t: tx }];
    if (mask & 1) r.push({ b: [7, 10, 7, 9, 16, 9], t: tx });
    if (mask & 2) r.push({ b: [7, 0, 7, 9, 6, 9], t: tx });
    for (let f = 2; f < 6; f++) if (mask >> f & 1) r.push({ b: rotH([7, 7, 0, 9, 9, 6], f), t: tx });
    return r;
  }
  switch (b.key) {
    case 'torch': {
      const f = d === 0 ? 1 : d;
      if (f === 1) return [{ b: [7, 0, 7, 9, 9, 9], t: TX.oak }, { b: [6, 9, 6, 10, 13, 10], t: TX.fire }];
      return [{ b: rotH([7, 3, 0, 9, 5, 5], f), t: TX.oak }, { b: rotH([7, 4, 3, 9, 11, 5], f), t: TX.oak }, { b: rotH([6, 11, 2, 10, 15, 6], f), t: TX.fire }];
    }
    case 'lever': {
      const arm = on ? [[7, 2, 8, 9, 6, 10], [7, 6, 10, 9, 10, 12]] : [[7, 2, 6, 9, 6, 8], [7, 6, 4, 9, 10, 6]];
      const knob = on ? [6, 9, 11, 10, 13, 15] : [6, 9, 1, 10, 13, 5];
      return [{ b: attach([5, 0, 3, 11, 3, 13], d), t: TX.cobble }, ...arm.map((a) => ({ b: attach(a, d), t: TX.oak })), { b: attach(knob, d), t: on ? TX.led : TX.red }];
    }
    case 'button': return [{ b: attach([4, 0, 4, 12, 1, 12], d), t: TX.metal }, { b: attach([5, 1, 5, 11, on ? 2 : 4, 11], d), t: on ? TX.led : TX.red }];
    case 'plate': return [{ b: [1, 0, 1, 15, on ? 1 : 2, 15], t: on ? TX.led : TX.metal }];
    case 'door': case 'door_metal': {
      // m : bits 0-1 orientation, bit 2 moitié haute, bit 3 ouverte, bit 4 charnière à droite
      let f = (m & 3) + 2; const top = m & 4, right = m & 16;
      if (on) f = 2 + ((f - 2 + (right ? 1 : 3)) & 3);
      const r = [{ b: rotH([0, 0, 0, 16, 16, 3], f), t: tx }];
      const kx = (!!right !== on) ? 2 : 12;
      if (!top) r.push({ b: rotH([kx, 13, 3, kx + 2, 15, 4], f), t: TX.gold });
      return r;
    }
    case 'ladder': {
      const r = [[2, 0, 0, 4, 16, 2], [12, 0, 0, 14, 16, 2]];
      for (let y = 2; y < 16; y += 4) r.push([4, y, 0, 12, y + 2, 1]);
      return r.map((q) => ({ b: rotH(q, d < 2 ? 2 : d), t: tx }));
    }
    case 'phantom': return on ? [[0, 0, 0], [13, 0, 0], [0, 13, 0], [0, 0, 13], [13, 13, 0], [13, 0, 13], [0, 13, 13], [13, 13, 13]].map(([x, y, z]) => ({ b: [x, y, z, x + 3, y + 3, z + 3], t: tx })) : solid;
    case 'chest': {
      const f = (m & 3) + 2, w = TX.oak;
      return on // ouvert
        ? [{ b: [1, 0, 1, 15, 8, 15], t: w }, { b: rotH([1, 8, 12, 15, 15, 15], f), t: w }, { b: [3, 8, 3, 13, 9, 11], t: TX.gold }]
        : [{ b: [1, 0, 1, 15, 8, 15], t: w }, { b: [1, 9, 1, 15, 13, 15], t: w }, { b: [2, 8, 2, 14, 9, 14], t: TX.dark }, { b: rotH([7, 6, 0, 9, 10, 1], f), t: TX.gold }];
    }
    case 'crate': {
      const f = (m & 3) + 2, edge = [[0, 0, 0, 2, 11, 2], [14, 0, 0, 16, 11, 2], [0, 0, 14, 2, 11, 16], [14, 0, 14, 16, 11, 16]].map((q) => ({ b: q, t: TX.dark }));
      return [{ b: [1, 0, 1, 15, 10, 15], t: TX.birch }, ...edge, ...(on ? [{ b: rotH([0, 11, 12, 16, 16, 16], f), t: TX.dark }, { b: [2, 10, 2, 14, 11, 14], t: TX.oak }] : [{ b: [0, 11, 0, 16, 15, 16], t: TX.dark }, { b: rotH([6, 8, 0, 10, 13, 1], f), t: TX.metal }])];
    }
    case 'hearth': return [{ b: [1, 0, 1, 15, 3, 15], t: TX.cobble }, { b: [2, 3, 6, 14, 6, 10], t: TX.log }, { b: [6, 3, 2, 10, 6, 14], t: TX.log }, { b: [5, 6, 5, 11, 11, 11], t: TX.fire }, { b: [6, 11, 6, 9, 15, 9], t: TX.fire }, ...[[1, 1], [13, 1], [1, 13], [13, 13]].map(([x, z]) => ({ b: [x, 3, z, x + 2, 6, z + 2], t: TX.cobble }))];
    case 'spikes': return [{ b: [1, 0, 1, 15, 1, 15], t: TX.black }, ...[2, 7, 12].flatMap((x) => [2, 7, 12].flatMap((z) => [{ b: [x - 1, 1, z - 1, x + 2, 5, z + 2], t: TX.metal }, { b: [x, 5, z, x + 1, 9, z + 1], t: TX.white }]))];
    case 'turret': return [{ b: [2, 0, 2, 14, 3, 14], t: TX.cobble }, { b: [6, 3, 6, 10, 9, 10], t: TX.dark }, { b: [4, 9, 4, 12, 14, 12], t: TX.metal }, { b: [6, 14, 6, 10, 15, 10], t: TX.essence }];
    case 'essence': return [{ b: [5, 3, 5, 11, 11, 11], t: TX.essence }, { b: [6, 1, 6, 10, 13, 10], t: TX.essence }, { b: [3, 5, 6, 13, 9, 10], t: TX.essence }];
    case 'arrow': return [{ b: [7, 1, 7, 9, 12, 9], t: TX.oak }, { b: [6, 12, 6, 10, 14, 10], t: TX.metal }, { b: [7, 14, 7, 9, 16, 9], t: TX.metal }, { b: [5, 1, 7, 11, 4, 9], t: TX.white }, { b: [7, 1, 5, 9, 4, 11], t: TX.white }];
    case 'potion': return [{ b: [4, 1, 4, 12, 8, 12], t: TX.red }, { b: [5, 8, 5, 11, 10, 11], t: TX.white }, { b: [6, 10, 6, 10, 13, 10], t: TX.white }, { b: [6, 13, 6, 10, 15, 10], t: TX.oak }];
    case 'gel': return [{ b: [3, 1, 3, 13, 8, 13], t: TX.gel }, { b: [5, 8, 5, 11, 10, 11], t: TX.gel }];
    case 'tallgrass': case 'dry_tall': return blades(b.tiles).map((q) => ({ ...q, sway: 1 }));
    case 'flower_red': case 'flower_blue': return flower({ stem: [b.tiles[1], b.tiles[1], b.tiles[1]], petal: [b.tiles[0], b.tiles[0], b.tiles[0]] }).map((q) => ({ ...q, sway: 1 }));
    case 'flower_yellow': {
      const s = [b.tiles[1], b.tiles[1], b.tiles[1]], p = [b.tiles[0], b.tiles[0], b.tiles[0]];
      return [{ b: [7, 0, 7, 9, 11, 9], t: s }, { b: [9, 4, 7, 12, 6, 9], t: s }, { b: [3, 11, 5, 13, 13, 11], t: p }, { b: [5, 11, 3, 11, 13, 13], t: p }, { b: [6, 13, 6, 10, 14, 10], t: TX.log }].map((q) => ({ ...q, sway: 1 }));
    }
    case 'lavender': {
      const s = [b.tiles[1], b.tiles[1], b.tiles[1]], p = [b.tiles[0], b.tiles[0], b.tiles[0]];
      return [[4, 5, 6], [9, 4, 8], [7, 10, 5]].flatMap(([x, z, h]) => [{ b: [x, 0, z, x + 2, h, z + 2], t: s, sway: 1 }, { b: [x, h, z, x + 2, h + 5, z + 2], t: p, sway: 1 }]);
    }
    case 'mushroom': case 'glowshroom': {
      const s = [b.tiles[1], b.tiles[1], b.tiles[1]], p = [b.tiles[0], b.tiles[0], b.tiles[0]];
      return [{ b: [7, 0, 6, 9, 5, 8], t: s }, { b: [4, 5, 3, 12, 8, 11], t: p }, { b: [11, 0, 11, 12, 3, 12], t: s }, { b: [10, 3, 10, 13, 5, 13], t: p }];
    }
    case 'dead_bush': return [[7, 0, 7, 9, 5, 9], [4, 4, 7, 7, 6, 8], [3, 6, 7, 4, 10, 8], [9, 5, 8, 12, 7, 9], [12, 7, 8, 13, 11, 9], [8, 5, 4, 9, 9, 7]].map((q) => ({ b: q, t: b.tiles }));
    case 'crystal_small': return [[6, 0, 6, 10, 11, 10], [3, 0, 8, 6, 6, 11], [10, 0, 4, 13, 7, 7], [8, 0, 11, 10, 4, 13]].map((q) => ({ b: attach(q, d), t: b.tiles }));
  }
  return solid;
}

const cache = new Map();
export const microHook = { boxes: null, rotate: null }; // branché par micro.js (évite une dépendance circulaire)
export function boxes(v, mask = 0) {
  if ((v & 255) === 110) return microHook.boxes(v);
  if (SHIFT(v)) return shifted(v, mask);
  const k = v | (mask << 16);
  let r = cache.get(k);
  if (!r) cache.set(k, (r = build(v, mask)));
  return r;
}

// Objet décalé : mêmes boîtes, translatées ; les cubes gardent leurs textures par face
const moved = new Map(), slide = (b, o, k = 1) => b.map((n, i) => n + o[i % 3] * k);
function shifted(v, mask) {
  const k = v * 64 + mask; let r = moved.get(k); if (r) return r; const o = offset(v), base = v & 0xffff, faces = SHAPE[v & 255] === 1 ? [0, 1, 2, 3, 4, 5].map((f) => faceTile(base, f)) : null;
  moved.set(k, (r = boxes(base, mask).map((q) => ({ ...q, b: slide(q.b, o, 16), oy: o[1] * 16, faces })))); return r;
}

// Masque de connexions (barrières, câbles) selon les 6 voisins
export function connectMask(id, get) {
  const kind = CONNECT[id];
  let mask = 0;
  for (let f = 0; f < 6; f++) {
    const n = get(DIR6[f]) & 255;
    if (kind === 1 ? f > 1 && (OPAQUE[n] || CONNECT[n] === 1) : CABLED[n]) mask |= 1 << f;
  }
  return mask;
}

// — Collisions : liste de boîtes en unités de bloc ([] = traversable)
const FULL = [[0, 0, 0, 1, 1, 1]], NONE = [];
const colCache = new Map();
export function collision(v) {
  const id = v & 255;
  if (!SOLID[id]) return NONE;
  if (SHIFT(v)) { let r = colCache.get(v); if (!r) { const o = offset(v); colCache.set(v, (r = collision(v & 0xffff).map((b) => slide(b, o)))); } return r; }
  if (SHAPE[id] === 1) return FULL;
  let r = colCache.get(v);
  if (!r) {
    if (id === B.phantom) r = (v >> 8) & ON ? NONE : FULL;
    else if (CONNECT[id] === 1) r = [[0.3, 0, 0.3, 0.7, 1.2, 0.7]];
    else r = boxes(v).filter((q) => q.b[3] - q.b[0] > 2 && q.b[4] - q.b[1] > 2 || q.b[5] - q.b[2] > 4).map((q) => q.b.map((n) => n / 16));
    colCache.set(v, r);
  }
  return r;
}
// Collision des barrières : tient compte des voisins
export function fenceCollision(mask) {
  const r = [[0.375, 0, 0.375, 0.625, 1.25, 0.625]];
  for (let f = 2; f < 6; f++) if (mask >> f & 1) r.push(rotH([6, 0, 0, 10, 20, 6], f).map((n) => n / 16));
  return r;
}
// Boîte englobante pour le ciblage à la souris
const hitCache = new Map();
export function hitBox(v, mask = 0) {
  const id = v & 255;
  if (SHIFT(v)) return slide(hitBox(v & 0xffff, mask), offset(v));
  if (SHAPE[id] === 1) return FULL[0];
  const k = v | (mask << 16);
  let r = hitCache.get(k);
  if (!r) {
    r = [1, 1, 1, 0, 0, 0];
    for (const { b } of boxes(v, mask)) for (let i = 0; i < 3; i++) { r[i] = Math.min(r[i], b[i] / 16); r[i + 3] = Math.max(r[i + 3], b[i + 3] / 16); }
    hitCache.set(k, r);
  }
  return r;
}

// — Rotation d'un voxel d'un quart de tour (plans / blueprints)
const TURN = [0, 1, 3, 4, 5, 2];
export function rotateVoxel(v) {
  if ((v & 255) === 110) return microHook.rotate(v);
  if (SHIFT(v)) { const [x, y, z] = offset(v); return withShift(rotateVoxel(v & 0xffff), [-z * 8, y * 8, x * 8]); }
  const b = BLOCKS[v & 255]; let m = v >> 8;
  if (b.orient === 'stairs' || b.orient === 'door' || b.orient === 'h4') m = (m & ~3) | ((m + 1) & 3);
  else if (b.orient === 'attach' || b.orient === 'wall' || b.orient === 'dir6' || b.orient === 'h6') m = (m & ~7) | TURN[m & 7];
  return (v & 255) | (m << 8);
}
export { OPP };
