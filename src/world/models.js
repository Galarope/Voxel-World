// Modèles non cubiques, décrits par des boîtes en 1/16 de bloc.
// boxes(v, mask) -> [{ b:[x0,y0,z0,x1,y1,z1], t:[haut,côté,bas], sway }]   (résultat mis en cache)
import { B, BLOCKS, T, faceTile, CONNECT, CABLED, OPAQUE, SOLID, SHAPE, finalizeTiles } from './blocks.js';
import { ON, DIR6, OPP, SHIFT, offset, withShift } from './constants.js';

const t1 = (n) => { const i = T(n); return [i, i, i]; };
const TX = {
  dark: t1('planks_dark'), oak: t1('planks_oak'), log: t1('log_oak'), gold: t1('gold'), metal: t1('metal'), fire: t1('torch_fire'),
  red: t1('c_red'), cobble: t1('cobble'), led: t1('mech_led'), black: t1('c_black'), white: t1('c_white'), yellow: t1('c_yellow'),
  birch: t1('planks_birch'), glass: t1('glass_red'), core: t1('foe_core'), gel: t1('gel'), essence: t1('essence'),
  leaf: t1('crop_leaf'), green: t1('wheat_green'), wheat: t1('wheat_gold'), carrot: t1('carrot'), tomato: t1('tomato'), bread: t1('bread'), egg: t1('egg'), compost: t1('compost'), wet: t1('liquid_water'), pumpkin: [T('pumpkin_top'), T('pumpkin'), T('pumpkin_top')], face: [T('pumpkin_top'), T('pumpkin_face'), T('pumpkin_top')], hay: [T('hay_top'), T('hay'), T('hay_top')],
  brick: t1('dungeon_brick'), rune: t1('rune'), slate: t1('slate'), fish: t1('fish'), koi: t1('fish_gold'), broth: t1('broth'), yolk: t1('yolk'),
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
const blades = (tile) => [[2, 3, 8], [4, 7, 12], [5, 12, 7], [7, 4, 14], [8, 9, 10], [10, 6, 13], [11, 12, 11], [13, 3, 7], [13, 9, 9], [3, 11, 10], [9, 13, 6], [6, 1, 6]].flatMap(([x, z, h], i) => [{ b: [x, 0, z, x + 1, h, z + 1], t: tile }, ...(h > 8 ? [{ b: [x + (i & 1 ? 1 : -1), h - 4, z, x + (i & 1 ? 2 : 0), h + 1, z + 1], t: tile }] : [])]);

/** Cultures : 9 pieds par case, un peu irréguliers ; s = stade de croissance (3 = mûr) */
const CROP = {
  wheat_crop: (s) => { const r = []; for (let i = 0; i < 9; i++) { const x = 2 + (i % 3) * 5 + (i * 7 % 3 - 1), z = 2 + (i / 3 | 0) * 5 + (i * 5 % 3 - 1), h = [2, 6, 11, 11][s] + (i * 11 % 4), t = s === 3 ? TX.wheat : TX.green; r.push({ b: [x, -1, z, x + 1, h, z + 1], t }); if (s > 0) r.push({ b: [x + 1, -1, z + 1, x + 2, h - 3, z + 2], t }); if (s > 1) r.push({ b: [x - 1, h - 1, z - 1, x + 2, h + (s === 3 ? 5 : 3), z + 2], t: s === 3 ? TX.wheat : TX.green }); } return r; },
  carrot_crop: (s) => [[3, 3], [11, 4], [4, 11], [12, 12], [8, 8]].flatMap(([x, z], i) => { const h = [1, 4, 6, 8][s] + (i & 1); return [{ b: [x, -1, z, x + 1, h, z + 1], t: TX.leaf }, ...(s ? [{ b: [x - 2, h - 3, z, x, h, z + 1], t: TX.green }, { b: [x + 1, h - 2, z, x + 3, h + 1, z + 1], t: TX.leaf }, { b: [x, h - 3, z - 2, x + 1, h, z], t: TX.leaf }, { b: [x, h - 2, z + 1, x + 1, h + 1, z + 3], t: TX.green }] : []), ...(s > 2 ? [{ b: [x - 1, -1, z - 1, x + 2, 1, z + 2], t: TX.carrot }] : [])]; }),
  tomato_crop: (s) => { const h = [3, 7, 12, 14][s], r = [{ b: [7, -1, 7, 9, 16, 9], t: TX.oak }, { b: [5, -1, 6, 11, h - 1, 10], t: TX.leaf }]; if (s) r.push({ b: [3, 2, 4, 9, h - 1, 9], t: TX.leaf }, { b: [8, 3, 8, 13, h, 13], t: TX.green }); if (s > 1) r.push({ b: [4, 7, 8, 8, h, 12], t: TX.green }, { b: [9, 6, 3, 13, h - 2, 8], t: TX.leaf }); const f = [[2, 6, 5], [12, 8, 10], [6, 4, 12], [10, 10, 2], [4, 11, 6], [9, 3, 3]]; if (s === 2) for (const [x, y, z] of f) r.push({ b: [x, y, z, x + 2, y + 2, z + 2], t: TX.yellow }); if (s === 3) for (const [x, y, z] of f) r.push({ b: [x, y, z, x + 3, y + 3, z + 3], t: TX.tomato }); return r; },
  pumpkin_crop: (s) => { const r = [{ b: [7, -1, 7, 9, [2, 3, 3, 2][s], 9], t: TX.leaf }], q = [[2, 3], [11, 2], [3, 11], [11, 11], [6, 1], [1, 7]].slice(0, [2, 4, 6, 6][s]); for (const [x, z] of q) r.push({ b: [x, 2, z, x + 4, 3, z + 4], t: TX.leaf }, { b: [x + 1, -1, z + 1, x + 2, 2, z + 2], t: TX.green }); if (s === 2) r.push({ b: [5, -1, 5, 10, 4, 10], t: TX.green }); if (s === 3) r.push({ b: [3, -1, 3, 13, 8, 13], t: TX.pumpkin }, { b: [7, 8, 7, 9, 10, 9], t: TX.leaf }); return r; },
};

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
  if (b.crop) return CROP[b.key](m & 3).map((q) => ({ ...q, sway: 0.4 }));
  switch (b.key) {
    case 'farmland': return [{ b: [0, 0, 0, 16, 13, 16], t: tx }, ...[0, 4, 8, 12].map((x) => ({ b: [x, 13, 0, x + 3, 15, 16], t: tx }))];
    case 'sprinkler': return [{ b: [5, -1, 5, 11, 1, 11], t: TX.metal }, { b: [7, 1, 7, 9, 12, 9], t: TX.metal }, { b: [3, 12, 7, 13, 14, 9], t: TX.gold }, { b: [7, 12, 3, 9, 14, 13], t: TX.gold }, { b: [7, 14, 7, 9, 15, 9], t: TX.wet }];
    case 'trough': { const f = (m & 3) + 2, n = m >> 4 & 3; return [[0, 3, 3, 16, 5, 13], [0, 5, 3, 16, 9, 5], [0, 5, 11, 16, 9, 13], [0, 5, 5, 2, 9, 11], [14, 5, 5, 16, 9, 11]].map((q) => ({ b: rotH(q, f), t: TX.oak })).concat([[1, 0, 4, 3, 3, 12], [13, 0, 4, 15, 3, 12]].map((q) => ({ b: rotH(q, f), t: TX.dark })), n ? [{ b: rotH([2, 5, 5, 14, 5 + n, 11], f), t: TX.wheat }] : []); }
    case 'scarecrow': { const f = (m & 3) + 2; return [[[7, 0, 7, 9, 17, 9], TX.log], [[0, 14, 7, 16, 16, 9], TX.log], [[4, 7, 6, 12, 17, 10], TX.red], [[1, 13, 6, 4, 17, 10], TX.red], [[12, 13, 6, 15, 17, 10], TX.red], [[4, 17, 4, 12, 24, 12], TX.pumpkin], [[4, 17, 3, 12, 24, 4], TX.face], [[2, 24, 2, 14, 25, 14], TX.wheat], [[5, 25, 5, 11, 28, 11], TX.wheat], [[5, 5, 7, 11, 7, 9], TX.wheat]].map(([q, t]) => ({ b: rotH(q, f), t })); }
    case 'gate': { const f = (m & 3) + 2; return (on ? [[0, 5, 6, 2, 16, 8], [14, 5, 6, 16, 16, 8], [0, 6, 8, 2, 9, 15], [0, 12, 8, 2, 15, 15], [0, 6, 13, 2, 15, 15], [14, 6, 8, 16, 9, 15], [14, 12, 8, 16, 15, 15], [14, 6, 13, 16, 15, 15]] : [[0, 5, 7, 2, 16, 9], [14, 5, 7, 16, 16, 9], [2, 12, 7, 14, 15, 9], [2, 6, 7, 14, 9, 9], [6, 9, 7, 10, 12, 9]]).map((q) => ({ b: rotH(q, f), t: tx })); }
    case 'hoe': return [{ b: [7, 0, 7, 9, 16, 9], t: TX.log }, { b: [2, 13, 6, 10, 15, 10], t: TX.metal }, { b: [1, 9, 5, 4, 15, 11], t: TX.metal }];
    case 'bucket': case 'bucket_water': case 'bucket_milk': return [{ b: [4, 1, 4, 12, 2, 12], t: TX.metal }, { b: [3, 2, 3, 13, 10, 4], t: TX.metal }, { b: [3, 2, 12, 13, 10, 13], t: TX.metal }, { b: [3, 2, 4, 4, 10, 12], t: TX.metal }, { b: [12, 2, 4, 13, 10, 12], t: TX.metal }, { b: [3, 10, 7, 4, 15, 9], t: TX.cobble }, { b: [12, 10, 7, 13, 15, 9], t: TX.cobble }, { b: [4, 14, 7, 12, 15, 9], t: TX.oak }, ...(b.key === 'bucket' ? [] : [{ b: [4, 7, 4, 12, 9, 12], t: b.key === 'bucket_milk' ? TX.white : TX.wet }])];
    case 'shears': return [{ b: [5, 7, 7, 7, 15, 8], t: TX.metal }, { b: [9, 7, 8, 11, 15, 9], t: TX.metal }, { b: [6, 6, 7, 10, 8, 9], t: TX.cobble }, { b: [3, 1, 7, 7, 6, 9], t: TX.red }, { b: [9, 1, 7, 13, 6, 9], t: TX.red }];
    case 'wheat_seeds': case 'pumpkin_seeds': return [[4, 1, 5], [8, 1, 4], [10, 1, 8], [6, 1, 9], [3, 1, 9], [7, 3, 6], [9, 1, 11]].map(([x, y, z], i) => ({ b: [x, y, z, x + 2, y + 2, z + 3], t: b.key === 'wheat_seeds' ? (i & 1 ? TX.wheat : TX.green) : i & 1 ? TX.white : TX.bread }));
    case 'wheat': return [...[[5, 6], [8, 5], [10, 8], [6, 9], [8, 8]].flatMap(([x, z], i) => [{ b: [x, 0, z, x + 1, 10 + i % 3, z + 1], t: TX.wheat }, { b: [x - 1, 9 + i % 3, z - 1, x + 2, 15 + i % 2, z + 2], t: TX.wheat }]), { b: [4, 4, 4, 12, 6, 11], t: TX.oak }];
    case 'carrot': return [{ b: [6, 5, 6, 10, 10, 10], t: TX.carrot }, { b: [7, 1, 7, 9, 5, 9], t: TX.carrot }, { b: [7, 10, 7, 9, 14, 9], t: TX.leaf }, { b: [5, 11, 7, 7, 15, 9], t: TX.leaf }, { b: [9, 11, 7, 11, 15, 9], t: TX.leaf }];
    case 'tomato': return [{ b: [4, 2, 4, 12, 9, 12], t: TX.tomato }, { b: [5, 1, 5, 11, 10, 11], t: TX.tomato }, { b: [5, 10, 7, 11, 11, 9], t: TX.leaf }, { b: [7, 10, 5, 9, 11, 11], t: TX.leaf }, { b: [7, 11, 7, 9, 13, 9], t: TX.leaf }];
    case 'bread': return [{ b: [1, 2, 4, 15, 7, 12], t: TX.bread }, { b: [2, 7, 5, 14, 9, 11], t: TX.bread }, ...[4, 8, 12].map((x) => ({ b: [x - 1, 9, 5, x, 10, 11], t: TX.egg }))];
    case 'pie': return [{ b: [2, 1, 2, 14, 3, 14], t: TX.bread }, { b: [1, 3, 1, 15, 5, 15], t: TX.bread }, { b: [3, 5, 3, 13, 6, 13], t: TX.carrot }, { b: [7, 6, 7, 9, 8, 9], t: TX.white }];
    case 'egg': return [{ b: [5, 2, 5, 11, 8, 11], t: TX.egg }, { b: [6, 1, 6, 10, 10, 10], t: TX.egg }];
    case 'compost': return [{ b: [2, 1, 2, 14, 4, 14], t: TX.compost }, { b: [4, 4, 4, 12, 7, 12], t: TX.compost }, { b: [6, 7, 6, 9, 9, 9], t: TX.compost }, { b: [9, 7, 5, 10, 11, 6], t: TX.leaf }, { b: [8, 10, 5, 12, 11, 6], t: TX.leaf }];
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
    case 'bed': { const f = (m & 3) + 2; return [[[1, 0, 1, 15, 4, 16], TX.oak], [[1, 4, 1, 15, 7, 16], TX.white], [[0, 4, 6, 16, 8, 16], TX.red], [[0, 7, 6, 16, 8, 8], TX.white], [[3, 7, 2, 13, 9, 5], TX.white], [[0, 0, 0, 16, 12, 1], TX.dark]].map(([q, t]) => ({ b: rotH(q, f), t })); }
    case 'altar': return [{ b: [1, 0, 1, 15, 3, 15], t: TX.brick }, { b: [4, 3, 4, 12, 9, 12], t: TX.slate }, { b: [2, 9, 2, 14, 12, 14], t: TX.brick }, { b: [4, 12, 4, 12, 13, 12], t: TX.rune }, { b: [6, 14, 6, 10, 20, 10], t: on ? TX.gold : TX.essence }, { b: [7, 13, 7, 9, 21, 9], t: on ? TX.gold : TX.essence }];
    case 'coin': return [{ b: [5, 2, 7, 11, 12, 9], t: TX.gold }, { b: [3, 4, 7, 13, 10, 9], t: TX.gold }, { b: [6, 5, 6, 10, 9, 10], t: TX.yellow }];
    case 'boat': return [{ b: [3, 2, 1, 13, 4, 15], t: TX.oak }, { b: [2, 4, 2, 4, 8, 14], t: TX.dark }, { b: [12, 4, 2, 14, 8, 14], t: TX.dark }, { b: [4, 4, 1, 12, 9, 2], t: TX.dark }, { b: [4, 4, 14, 12, 8, 15], t: TX.dark }, { b: [4, 6, 9, 12, 7, 11], t: TX.birch }];
    case 'rod': return [{ b: [7, 0, 7, 9, 6, 9], t: TX.dark }, { b: [7, 6, 7, 9, 18, 8], t: TX.oak }, { b: [7, 18, 6, 8, 24, 7], t: TX.birch }, { b: [9, 4, 7, 11, 7, 9], t: TX.metal }, { b: [7, 12, 3, 8, 24, 4], t: TX.white }, { b: [6, 10, 2, 9, 13, 5], t: TX.red }];
    case 'fish': case 'fish_gold': case 'fish_grilled': { const c = b.key === 'fish_gold' ? TX.koi : b.key === 'fish' ? TX.fish : TX.bread; return [{ b: [3, 5, 6, 11, 11, 10], t: c }, { b: [2, 6, 7, 3, 10, 9], t: c }, { b: [11, 6, 7, 13, 10, 9], t: c }, { b: [13, 4, 7, 15, 12, 9], t: c }, { b: [5, 11, 7, 9, 13, 9], t: c }, { b: [4, 8, 5, 5, 9, 11], t: TX.black }, ...(b.key === 'fish_grilled' ? [[5, 4, 5, 6, 11, 11], [7, 4, 5, 8, 11, 11], [9, 4, 5, 10, 11, 11]].map((q) => ({ b: q, t: TX.dark })) : [])]; }
    case 'soup': case 'salad': case 'stew': { const w = b.key === 'stew' ? TX.cobble : b.key === 'soup' ? TX.dark : TX.birch; return [{ b: [5, 1, 5, 11, 2, 11], t: w }, { b: [3, 2, 3, 13, 7, 4], t: w }, { b: [3, 2, 12, 13, 7, 13], t: w }, { b: [3, 2, 4, 4, 7, 12], t: w }, { b: [12, 2, 4, 13, 7, 12], t: w }, { b: [4, 2, 4, 12, 6, 12], t: b.key === 'salad' ? TX.leaf : TX.broth }, ...(b.key === 'salad' ? [{ b: [5, 6, 6, 8, 8, 9], t: TX.tomato }, { b: [8, 6, 8, 11, 7, 11], t: TX.carrot }, { b: [8, 6, 5, 10, 8, 7], t: TX.green }] : b.key === 'stew' ? [{ b: [5, 6, 5, 8, 8, 8], t: TX.carrot }, { b: [8, 6, 8, 11, 8, 11], t: TX.tomato }, { b: [11, 6, 6, 12, 14, 7], t: TX.oak }] : [{ b: [6, 6, 7, 9, 7, 10], t: TX.white }])]; }
    case 'omelette': return [{ b: [2, 1, 2, 14, 2, 14], t: TX.white }, { b: [3, 2, 4, 13, 4, 12], t: TX.yolk }, { b: [5, 4, 6, 8, 5, 9], t: TX.tomato }, { b: [9, 4, 7, 11, 5, 10], t: TX.leaf }];
    case 'scroll': return [{ b: [2, 6, 6, 14, 10, 10], t: TX.birch }, { b: [1, 5, 5, 2, 11, 11], t: TX.oak }, { b: [14, 5, 5, 15, 11, 11], t: TX.oak }, { b: [7, 5, 5, 9, 11, 11], t: TX.red }];
    case 'hearth': return [{ b: [1, 0, 1, 15, 3, 15], t: TX.cobble }, { b: [2, 3, 6, 14, 6, 10], t: TX.log }, { b: [6, 3, 2, 10, 6, 14], t: TX.log }, { b: [5, 6, 5, 11, 11, 11], t: TX.fire }, { b: [6, 11, 6, 9, 15, 9], t: TX.fire }, ...[[1, 1], [13, 1], [1, 13], [13, 13]].map(([x, z]) => ({ b: [x, 3, z, x + 2, 6, z + 2], t: TX.cobble }))];
    case 'spikes': return [{ b: [1, 0, 1, 15, 1, 15], t: TX.black }, ...[2, 7, 12].flatMap((x) => [2, 7, 12].flatMap((z) => [{ b: [x - 1, 1, z - 1, x + 2, 5, z + 2], t: TX.metal }, { b: [x, 5, z, x + 1, 9, z + 1], t: TX.white }]))];
    case 'turret': return [{ b: [2, 0, 2, 14, 3, 14], t: TX.cobble }, { b: [6, 3, 6, 10, 9, 10], t: TX.dark }, { b: [4, 9, 4, 12, 14, 12], t: TX.metal }, { b: [6, 14, 6, 10, 15, 10], t: TX.essence }];
    case 'rune_life': case 'rune_fire': case 'rune_venom': case 'rune_frost': case 'rune_storm': return [{ b: [3, 1, 6, 13, 13, 10], t: TX.slate }, { b: [5, 0, 6, 11, 15, 10], t: TX.slate }, { b: [6, 3, 5, 10, 12, 11], t: b.tiles }, { b: [5, 5, 5, 11, 9, 11], t: b.tiles }];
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
    if (kind === 1 ? f > 1 && (OPAQUE[n] || CONNECT[n] === 1 || n === B.gate) : CABLED[n]) mask |= 1 << f;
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
    else if (id === B.gate) r = (v >> 8) & ON ? NONE : [rotH([0, 0, 6, 16, 20, 10], ((v >> 8) & 3) + 2).map((n) => n / 16)];
    else if (id === B.farmland) r = [[0, 0, 0, 1, 15 / 16, 1]];
    else if (id === B.scarecrow) r = [[0.3, 0, 0.3, 0.7, 1.4, 0.7]];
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
    r[1] = Math.max(0, r[1]); hitCache.set(k, r); // un pied enfoncé dans la terre labourée ne compte pas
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
