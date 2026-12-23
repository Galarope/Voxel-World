// Effets visuels : animations de pose/destruction, particules, explosions, flashs lumineux.
import { offset } from '../world/constants.js';
import { CubeBatch } from './CubeBatch.js';
import { mats, uniforms } from './materials.js';
import { B, T, SHAPE, BLOCKS, faceTile } from '../world/blocks.js';

const R = (a = 1) => (Math.random() * 2 - 1) * a;
const easeBack = (t) => { const c = 1.9, q = t - 1; return 1 + (c + 1) * q * q * q + c * q * q; };

export class Effects {
  constructor(scene, world) {
    this.world = world;
    this.batch = new CubeBatch(scene, 3200, mats.cubes, { shadow: false });
    this.big = new CubeBatch(scene, 1200, mats.cubes, { shadow: true });
    this.parts = []; this.anims = []; this.shake = 0; this.flash = null; this.quality = 1;
  }
  light(x, y, z) { const l = this.world.getLight(Math.floor(x), Math.floor(y), Math.floor(z)); return [(l >> 4) / 15, (l & 15) / 15]; }

  spawn(o) { if (this.parts.length > 2600) this.parts.splice(0, 60); this.parts.push({ vx: 0, vy: 0, vz: 0, g: 16, drag: 0.6, life: 0.8, size: 0.12, rx: R(3), ry: R(3), sx: R(6), sy: R(6), hit: true, glow: 0, t: 0, ...o }); }

  place(x, y, z, v, delay = 0) { const o = offset(v); x += o[0]; y += o[1]; z += o[2]; if (this.anims.length < 700) this.anims.push({ k: 'in', x, y, z, v, t: -delay, d: 0.2 }); }
  /** Mini-voxels : (x,y,z) coin, s taille */
  sub(k, x, y, z, s, v, delay = 0) { if (this.anims.length < 700) this.anims.push({ k, x: x + s / 2 - 0.5, y: y + s / 2 - 0.5, z: z + s / 2 - 0.5, v, s, t: -delay, d: 0.18, r: R(0.8) }); }
  vanish(x, y, z, v, delay = 0) { const o = offset(v); x += o[0]; y += o[1]; z += o[2]; if (this.anims.length < 700) this.anims.push({ k: 'out', x, y, z, v, t: -delay, d: 0.18, r: R(0.8) }); }
  fly(x, y, z, v) { this.anims.push({ k: 'fly', x: x + 0.5, y: y + 0.5, z: z + 0.5, v, t: 0, d: 0.42 }); } // bloc ramassé, aspiré par le joueur

  burst(x, y, z, v, n = 16, s = 1) { const o = offset(v); x += o[0]; y += o[1]; z += o[2];
    if (!(v & 255)) return;
    for (let i = 0; i < n * this.quality; i++) {
      const px = x + Math.random() * s, py = y + Math.random() * s, pz = z + Math.random() * s;
      this.spawn({ x: px, y: py, z: pz, vx: (px - x - s / 2) * 5 + R(1), vy: (py - y) * 4 + 1 + Math.random() * 2, vz: (pz - z - s / 2) * 5 + R(1), tile: faceTile(v, Math.random() < 0.3 ? 0 : 3), life: 0.45 + Math.random() * 0.5, size: (0.08 + Math.random() * 0.12) * (0.4 + 0.6 * s) });
    }
  }
  chip(p, n, v) { // éclats pendant le minage
    this.spawn({ x: p.x + n[0] * 0.05, y: p.y + n[1] * 0.05, z: p.z + n[2] * 0.05, vx: n[0] * 2 + R(1.2), vy: n[1] * 2 + 1.5, vz: n[2] * 2 + R(1.2), tile: faceTile(v, 3), life: 0.4, size: 0.09 });
  }
  dust(x, y, z, v, n = 6, sp = 1.6) { for (let i = 0; i < n; i++) this.spawn({ x: x + R(0.3), y: y + 0.05, z: z + R(0.3), vx: R(sp), vy: 0.6 + Math.random() * 1.2, vz: R(sp), tile: faceTile(v, 0), life: 0.35 + Math.random() * 0.3, size: 0.07 + Math.random() * 0.06, g: 7 }); }
  splash(x, y, z, n = 14) { const t = T('c_white'), q = T('petal_blue'); for (let i = 0; i < n; i++) this.spawn({ x: x + R(0.35), y, z: z + R(0.35), vx: R(2.4), vy: 2 + Math.random() * 3.4, vz: R(2.4), tile: i & 1 ? t : q, life: 0.5 + Math.random() * 0.3, size: 0.07 + Math.random() * 0.08, hit: false }); }
  hearts(x, y, z, n = 7) { const t = T('petal_red'), q = T('c_pink'); for (let i = 0; i < n; i++) this.spawn({ x: x + R(0.4), y: y + Math.random() * 0.4, z: z + R(0.4), vx: R(0.7), vy: 1.4 + Math.random(), vz: R(0.7), tile: i & 1 ? t : q, glow: 0.35, g: -0.6, life: 0.9 + Math.random() * 0.4, size: 0.11, hit: false }); }
  sparks(x, y, z, tile, n = 8, sp = 2, life = 0.5) { for (let i = 0; i < n; i++) this.spawn({ x, y, z, vx: R(sp), vy: R(sp) + 0.8, vz: R(sp), tile, glow: 0.7, g: 3, life: life * (0.6 + Math.random() * 0.6), size: 0.07, hit: false }); }
  confetti(x, y, z, n = 60) { const c = ['c_red', 'c_yellow', 'c_lime', 'c_cyan', 'c_blue', 'c_pink', 'c_orange', 'c_purple'].map(T); for (let i = 0; i < n; i++) this.spawn({ x: x + R(0.3), y, z: z + R(0.3), vx: R(3.5), vy: 4 + Math.random() * 5, vz: R(3.5), tile: c[i % 8], g: 7, drag: 1.8, life: 1.5 + Math.random(), size: 0.1, glow: 0.12 }); }
  firework(x, y, z) {
    const pal = [['c_red', 'c_yellow'], ['c_cyan', 'c_white'], ['c_pink', 'c_purple'], ['c_lime', 'c_yellow'], ['c_blue', 'c_white'], ['c_orange', 'gold']][(Math.random() * 6) | 0].map(T), ring = Math.random() < 0.35, sp = 9 + Math.random() * 5;
    const n = 170 * this.quality;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, u = ring ? R(0.08) : R(1), q = Math.sqrt(1 - u * u), s = sp * (i % 3 ? 1 : 0.55);
      this.spawn({ x, y, z, vx: Math.cos(a) * q * s, vy: u * s, vz: Math.sin(a) * q * s, tile: pal[i % 3 ? 0 : 1], glow: 1, g: 4.5, drag: 1.7, life: 1.3 + Math.random() * 0.9, size: 0.22, hit: false });
    }
    this.setFlash(x, y, z, 60, [1.6, 1.3, 1.1], 0.7);
  }
  explosion(x, y, z, r) {
    const s = T('c_white'), g = T('c_gray'), o = T('torch_fire');
    for (let i = 0; i < 50 * this.quality + r * 10; i++) { const a = Math.random() * 6.28, u = R(1), q = Math.sqrt(1 - u * u), sp = r * (1 + Math.random() * 1.6); this.spawn({ x, y, z, vx: Math.cos(a) * q * sp, vy: u * sp + 2, vz: Math.sin(a) * q * sp, tile: i % 3 === 0 ? o : i % 3 === 1 ? g : s, glow: i % 3 === 0 ? 1.2 : 0.15, g: -1.5, drag: 3.2, life: 0.5 + Math.random() * 0.9, size: 0.25 + Math.random() * r * 0.13, hit: false }); }
    this.setFlash(x, y, z, r * 7, [3.6, 2.2, 1], 0.45);
  }
  debris(x, y, z, v, cx, cy, cz, f) { const dx = x + 0.5 - cx, dy = y + 0.5 - cy, dz = z + 0.5 - cz, d = Math.hypot(dx, dy, dz) + 0.5, k = f / d; this.spawn({ x: x + 0.5, y: y + 0.5, z: z + 0.5, vx: dx * k + R(2), vy: Math.abs(dy * k) + 3 + Math.random() * 5, vz: dz * k + R(2), tile: faceTile(v, 3), life: 1.3 + Math.random() * 0.9, size: 0.25 + Math.random() * 0.22, g: 20, drag: 0.2 }); }
  setFlash(x, y, z, r, c, d) { this.flash = { x, y, z, r, c, d, t: 0 }; }

  update(dt, eye) {
    const { batch, big, world } = this; batch.begin(); big.begin();
    let w = 0;
    for (const p of this.parts) {
      p.t += dt; if (p.t >= p.life) continue;
      const k = Math.exp(-p.drag * dt); p.vy -= p.g * dt; p.vx *= k; p.vz *= k; if (p.drag > 1) p.vy *= k;
      const ny = p.y + p.vy * dt;
      if (p.hit && world.solidAt(p.x, ny - p.size / 2, p.z)) { if (p.vy < 0) { p.vy *= -0.32; p.vx *= 0.6; p.vz *= 0.6; p.sx *= 0.4; p.sy *= 0.4; } else p.vy = 0; } else p.y = ny;
      const nx = p.x + p.vx * dt, nz = p.z + p.vz * dt;
      if (p.hit && world.solidAt(nx, p.y, nz)) { p.vx *= -0.3; p.vz *= -0.3; } else { p.x = nx; p.z = nz; }
      p.rx += p.sx * dt; p.ry += p.sy * dt;
      const q = p.t / p.life, s = p.size * (q > 0.6 ? 1 - (q - 0.6) / 0.4 : 1), l = this.light(p.x, p.y, p.z);
      batch.add(p.x, p.y, p.z, s, s, s, p.rx, p.ry, 0, p.tile, p.tile, p.tile, l[0], l[1], p.glow ? p.glow * 0.45 * (1 - q * 0.5) : 0);
      this.parts[w++] = p;
    }
    this.parts.length = w;
    w = 0;
    for (const a of this.anims) {
      a.t += dt; if (a.t >= a.d) continue; this.anims[w++] = a; if (a.t < 0) continue;
      const q = a.t / a.d;
      if (a.k === 'fly') {
        const e = q * q, y = a.y + Math.sin(q * 3) * 0.5; const l = this.light(a.x, a.y, a.z);
        big.addVoxel(a.v, a.x + (eye.x - a.x) * e, y + (eye.y - 0.5 - y) * e, a.z + (eye.z - a.z) * e, 0.32 * (1 - e * 0.6), l[0], l[1], 0.1, 1, a.t * 6, a.t * 8); continue;
      }
      const x = a.x + 0.5, y = a.y + 0.5, z = a.z + 0.5, cube = SHAPE[a.v & 255] === 1; let sky = 0, blk = 0;
      for (const [dx, dy, dz] of [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) { const l = this.light(x + dx, y + dy, z + dz); sky = Math.max(sky, l[0]); blk = Math.max(blk, l[1]); }
      if (a.k === 'in') { if (cube) { const s = (1.24 - 0.235 * easeBack(q)) * (a.s || 1); big.addVoxel(a.v, x, y, z, s, sky, blk, 0.22 * (1 - q)); } } else if (cube) { const s = (1 - q * q) * 0.96 * (a.s || 1); big.addVoxel(a.v, x, y + q * 0.12, z, s, sky, blk, 0.1, 1, q * a.r, q * a.r); }
    }
    this.anims.length = w;
    // big.end() / batch.end() sont appelés par finish(), une fois que les systèmes ont ajouté leurs blocs
    const f = this.flash, P = uniforms.uPtPos.value[0], C = uniforms.uPtCol.value[0];
    if (f) { f.t += dt; const k = Math.max(0, 1 - f.t / f.d); P.set(f.x, f.y, f.z, f.r); C.setRGB(f.c[0] * k, f.c[1] * k, f.c[2] * k); if (!k) this.flash = null; } else C.setRGB(0, 0, 0);
    this.shake = Math.max(0, this.shake - dt * 1.8);
  }
  finish() { this.big.end(); this.batch.end(); }
}
export { R as jitter, BLOCKS, B };
