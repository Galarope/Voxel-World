// Éclairage voxel incrémental (Minecraft-like) : ciel dans le quartet haut, blocs lumineux dans le quartet bas.
import { CS, CH, OPP, idx } from './constants.js';
import { attOf, emission } from './blocks.js';
import { blocked } from './micro.js';

const DX = [0, 0, 0, 1, 0, -1], DY = [1, -1, 0, 0, 0, 0], DZ = [0, 0, -1, 0, 1, 0];

class Queue { // file FIFO d'entiers (x, y, z, niveau)
  constructor() { this.a = new Int32Array(1 << 16); this.h = 0; this.t = 0; }
  push(x, y, z, l) {
    if (this.t + 4 > this.a.length) { const b = new Int32Array(this.a.length * 2); b.set(this.a); this.a = b; }
    const a = this.a, t = this.t; a[t] = x; a[t + 1] = y; a[t + 2] = z; a[t + 3] = l; this.t = t + 4;
  }
  clear() { this.h = this.t = 0; }
}

export class LightEngine {
  constructor(world) { this.w = world; this.changed = []; this.add = new Queue(); this.rem = new Queue(); }

  mark(x, y, z) { this.changed.push(x, y, z); }

  // Répercute toutes les modifications en attente
  flush() {
    const c = this.changed; if (!c.length) return;
    this.changed = [];
    this.channel(c, 4); this.channel(c, 0);
  }

  channel(c, sh) {
    const { w, add, rem } = this, keep = sh ? 0x0F : 0xF0;
    add.clear(); rem.clear();
    for (let i = 0; i < c.length; i += 3) {
      const x = c[i], y = c[i + 1], z = c[i + 2], ch = w.chunkAt(x, z); if (!ch) continue;
      const j = idx(x & 15, y, z & 15), l = (ch.light[j] >> sh) & 15;
      if (l) { ch.light[j] &= keep; rem.push(x, y, z, l); w.lightDirty(x, y, z); }
    }
    while (rem.h < rem.t) {
      const a = rem.a, h = rem.h, x = a[h], y = a[h + 1], z = a[h + 2], l = a[h + 3]; rem.h += 4;
      for (let f = 0; f < 6; f++) {
        const nx = x + DX[f], ny = y + DY[f], nz = z + DZ[f]; if (ny < 0 || ny >= CH) continue;
        const ch = w.chunkAt(nx, nz); if (!ch) continue;
        const j = idx(nx & 15, ny, nz & 15), n = (ch.light[j] >> sh) & 15; if (!n) continue;
        if (n < l || (sh && f === 1 && l === 15 && n === 15)) {
          ch.light[j] &= keep; rem.push(nx, ny, nz, n); w.lightDirty(nx, ny, nz);
          if (!sh) { const e = emission(ch.blocks[j]); if (e) { ch.light[j] |= e; add.push(nx, ny, nz, e); } }
        } else add.push(nx, ny, nz, n);
      }
    }
    for (let i = 0; i < c.length; i += 3) {
      const x = c[i], y = c[i + 1], z = c[i + 2], ch = w.chunkAt(x, z); if (!ch) continue;
      const j = idx(x & 15, y, z & 15), v = ch.blocks[j];
      const e = sh ? (y === CH - 1 && attOf(v) === 0 && !(blocked(v) & 1) ? 15 : 0) : emission(v);
      if (e > ((ch.light[j] >> sh) & 15)) { ch.light[j] = (ch.light[j] & keep) | (e << sh); add.push(x, y, z, e); w.lightDirty(x, y, z); }
      for (let f = 0; f < 6; f++) {
        const nx = x + DX[f], ny = y + DY[f], nz = z + DZ[f]; if (ny < 0 || ny >= CH) continue;
        const nc = w.chunkAt(nx, nz); if (!nc) continue;
        const n = (nc.light[idx(nx & 15, ny, nz & 15)] >> sh) & 15; if (n > 1) add.push(nx, ny, nz, n);
      }
    }
    this.spread(sh);
  }

  spread(sh) {
    const { w, add } = this, keep = sh ? 0x0F : 0xF0;
    while (add.h < add.t) {
      const a = add.a, h = add.h, x = a[h], y = a[h + 1], z = a[h + 2]; add.h += 4;
      const c0 = w.chunkAt(x, z), i0 = idx(x & 15, y, z & 15), l = (c0.light[i0] >> sh) & 15; if (l < 2) continue; const wall = blocked(c0.blocks[i0]);
      for (let f = 0; f < 6; f++) {
        const nx = x + DX[f], ny = y + DY[f], nz = z + DZ[f]; if (ny < 0 || ny >= CH || wall >> f & 1) continue;
        const ch = (nx >> 4 === c0.cx && nz >> 4 === c0.cz) ? c0 : w.chunkAt(nx, nz); if (!ch) continue;
        const j = idx(nx & 15, ny, nz & 15), at = attOf(ch.blocks[j]); if (at === 15 || blocked(ch.blocks[j]) >> OPP[f] & 1) continue;
        const nl = sh && f === 1 && l === 15 && at === 0 ? 15 : l - (at < 1 ? 1 : at);
        if (nl > ((ch.light[j] >> sh) & 15)) { ch.light[j] = (ch.light[j] & keep) | (nl << sh); add.push(nx, ny, nz, nl); w.lightDirty(nx, ny, nz); }
      }
    }
  }

  // Raccorde la lumière d'un chunk fraîchement chargé avec ses voisins
  stitch(c) {
    const { w, add } = this;
    for (const sh of [4, 0]) {
      add.clear();
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = w.chunk(c.cx + dx, c.cz + dz); if (!n) continue;
        const top = Math.min(CH - 1, Math.max(c.maxY, n.maxY) + 1);
        for (let k = 0; k < CS; k++) {
          const ax = dx ? (dx > 0 ? 15 : 0) : k, az = dz ? (dz > 0 ? 15 : 0) : k, bx = dx ? 15 - ax : k, bz = dz ? 15 - az : k;
          for (let y = 0; y <= top; y++) {
            const la = (c.light[idx(ax, y, az)] >> sh) & 15, lb = (n.light[idx(bx, y, bz)] >> sh) & 15;
            if (la > lb + 1) add.push(c.cx * 16 + ax, y, c.cz * 16 + az, la); else if (lb > la + 1) add.push(n.cx * 16 + bx, y, n.cz * 16 + bz, lb);
          }
        }
      }
      this.spread(sh);
    }
  }
}
