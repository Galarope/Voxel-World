// Structures à découvrir. Chacune : { key, name, r (rayon), biomes?, floating?, build(ctx) }
// ctx : { x, y, z, put, r(), ground(dx,dz), V, tree }
import { B } from './blocks.js';

const fillDown = (c, dx, dz, v) => { for (let y = c.y; y > c.y - 7; y--) c.put(c.x + dx, y, c.z + dz, v); };
const clear = (c, r, h) => { for (let y = 1; y <= h; y++) for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) c.put(c.x + x, c.y + y, c.z + z, 0); };

export const STRUCTURES = [
  {
    key: 'cottage', name: 'Chaumière oubliée', r: 5, biomes: ['plains', 'forest', 'cherry', 'autumn', 'snow'],
    build(c) {
      const { put, x, y, z, V } = c;
      clear(c, 5, 8);
      for (let dz = -3; dz <= 3; dz++) for (let dx = -4; dx <= 4; dx++) {
        fillDown(c, dx, dz, B.cobble); put(x + dx, y, z + dz, B.planks_oak);
        const ex = Math.abs(dx) === 4, ez = Math.abs(dz) === 3;
        if (ex || ez) for (let h = 1; h <= 3; h++) put(x + dx, y + h, z + dz, ex && ez ? B.log_oak : h === 1 ? B.cobble : h === 2 && (dx === 2 || dx === -2 || (ex && dz === 0)) ? B.glass : B.planks_birch);
      }
      for (let k = 0; k <= 4; k++) for (let dx = -5; dx <= 5; dx++) for (const s of [-1, 1]) {
        put(x + dx, y + 3 + k, z + s * (4 - k), k === 4 ? B.slab_brick : V(B.stairs_brick, s > 0 ? 0 : 2));
        if (Math.abs(dx) === 4) for (let q = 0; q < 4 - k; q++) put(x + dx, y + 3 + k, z + s * q, B.planks_birch);
      }
      put(x, y + 1, z + 3, V(B.door, 2)); put(x, y + 2, z + 3, V(B.door, 6)); put(x, y, z + 4, B.slab_stone);
      put(x - 3, y + 1, z - 2, V(B.chest, 2)); put(x + 3, y + 1, z - 2, B.lamp); put(x + 3, y + 1, z + 2, B.pumpkin | (2 << 8));
      put(x - 2, y + 2, z + 4, V(B.torch, 2)); put(x + 2, y + 2, z + 4, V(B.torch, 2));
    },
  },
  {
    key: 'tower', name: 'Tour en ruine', r: 5,
    build(c) {
      const { put, x, y, z, V, r } = c, H = 9 + (r() * 6 | 0);
      clear(c, 4, 4);
      for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
        const d = Math.sqrt(dx * dx + dz * dz); if (d > 4.3) continue;
        fillDown(c, dx, dz, B.cobble);
        const wall = d > 3.2, broken = r() * 5 + (dx > 1 ? 3 : 0);
        for (let h = 1; h <= H; h++) {
          if (wall) { if (h < H - broken && !(dz > 2 && dx === 0 && h < 3)) put(x + dx, y + h, z + dz, r() < 0.25 ? B.moss : r() < 0.3 ? B.cobble : B.stone_bricks); } else if (h % 5 === 0 && !(dx === 2 && dz === 0) && r() < 0.9) put(x + dx, y + h, z + dz, B.planks_dark);
        }
      }
      for (let h = 1; h < H - 3; h++) { put(x + 2, y + h, z, V(B.ladder, 3)); put(x + 3, y + h, z, B.stone_bricks); }
      const f = Math.floor((H - 1) / 5) * 5; put(x - 1, y + f + 1, z - 1, V(B.chest, 2)); put(x - 1, y + f, z - 1, B.planks_dark); put(x, y + 1, z - 2, B.lamp);
    },
  },
  {
    key: 'circle', name: 'Cercle de pierres', r: 7,
    build(c) {
      const { put, x, z, r, ground, V } = c;
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2, dx = Math.round(Math.cos(a) * 6), dz = Math.round(Math.sin(a) * 6), g = ground(dx, dz), h = 2 + (r() * 3 | 0);
        for (let k = 0; k <= h; k++) put(x + dx, g + k, z + dz, r() < 0.4 ? B.moss : B.stone);
      }
      const g = ground(0, 0);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { put(x + dx, g, z + dz, B.slate); put(x + dx, g + 1, z + dz, 0); }
      put(x, g + 1, z, B.crystal); put(x, g + 2, z, V(B.crystal_small, 1)); put(x + 1, g + 1, z + 1, V(B.chest, 2));
    },
  },
  {
    key: 'pyramid', name: 'Pyramide du désert', r: 11, biomes: ['desert'],
    build(c) {
      const { put, x, y, z, V, r } = c, R = 10;
      for (let k = 0; k <= R; k++) for (let dz = -(R - k); dz <= R - k; dz++) for (let dx = -(R - k); dx <= R - k; dx++) {
        const inner = Math.abs(dx) < 4 && Math.abs(dz) < 4 && k > 0 && k < 5;
        put(x + dx, y + k, z + dz, inner ? 0 : k === R ? B.gold : B.sandstone);
        if (k === 0) fillDown(c, dx, dz, B.sandstone);
      }
      for (let dz = 4; dz <= R; dz++) for (let h = 1; h <= 2; h++) put(x, y + h, z + dz, 0);
      put(x, y + 1, z - 2, V(B.chest, 2)); put(x - 1, y + 1, z - 2, B.gold); put(x + 1, y + 1, z - 2, B.gold);
      for (const [a, b] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) put(x + a, y + 1, z + b, B.lamp);
      // Pièges festifs : une dalle de pression qui tire des feux d'artifice
      put(x, y + 1, z + 1, B.plate); put(x - 3, y + 1, z + 1, B.firework); put(x - 1, y + 1, z + 1, B.cable); put(x - 2, y + 1, z + 1, B.cable);
      if (r() < 0.5) put(x + 3, y + 1, z + 1, B.crystal);
    },
  },
  {
    key: 'well', name: 'Vieux puits', r: 3,
    build(c) {
      const { put, x, y, z } = c;
      clear(c, 2, 5);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const mid = !dx && !dz;
        for (let k = -6; k <= 1; k++) put(x + dx, y + k, z + dz, mid ? (k === -6 ? B.crystal : k < 0 ? B.water : 0) : B.cobble);
        put(x + dx, y + 4, z + dz, B.slab_oak);
      }
      for (const s of [-1, 1]) for (let k = 2; k <= 3; k++) put(x + s, y + k, z, B.fence);
      put(x, y + 3, z, B.lamp); put(x + 2, y + 1, z + 1, B.chest);
    },
  },
  {
    key: 'island', name: 'Île flottante', r: 8, floating: true,
    build(c) {
      const { put, x, y, z, V, r, tree } = c, R = 7;
      for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
        const d = Math.sqrt(dx * dx + dz * dz) + r() * 0.9; if (d > R) continue;
        const depth = Math.round((1 - (d / R) ** 1.6) * 8 + r());
        for (let k = 0; k <= depth; k++) put(x + dx, y - k, z + dz, k === 0 ? B.grass : k < 3 ? B.dirt : r() < 0.06 ? B.crystal : B.stone);
        if (r() < 0.2) put(x + dx, y + 1, z + dz, r() < 0.5 ? B.tallgrass : r() < 0.5 ? B.flower_red : B.lavender);
      }
      tree(x - 2, y + 1, z - 1, 'cherry', c.seed);
      put(x + 3, y + 1, z + 2, V(B.chest, 2)); put(x + 4, y, z, B.water);
    },
  },
  {
    key: 'camp', name: 'Campement', r: 5, biomes: ['plains', 'forest', 'savanna', 'desert', 'snow', 'autumn', 'mushroom'],
    build(c) {
      const { put, x, y, z, V } = c;
      clear(c, 4, 4);
      for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) if (dx * dx + dz * dz < 20) { for (let q = 1; q < 4; q++) put(x + dx, y - q, z + dz, B.dirt); put(x + dx, y, z + dz, (dx + dz) & 3 ? B.dirt : B.gravel); }
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(x + a, y + 1, z + b, B.slab_stone);
      put(x, y + 1, z, V(B.torch, 1));
      for (let dz = -1; dz <= 1; dz++) { for (const s of [-1, 1]) { put(x - 3 + s, y + 1, z + dz, V(B.stairs_oak, s > 0 ? 3 : 1)); } put(x - 3, y + 2, z + dz, B.c_red); put(x - 3 + 1, y + 2, z + dz, 0); }
      put(x + 3, y + 1, z, V(B.chest, 3)); put(x + 3, y + 1, z + 1, B.log_oak); put(x + 1, y + 1, z + 3, B.log_oak);
    },
  },
];
