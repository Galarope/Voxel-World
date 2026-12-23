// Plateformes mobiles : un groupe de blocs identiques contigus se déplace dans le sens de sa flèche,
// jusqu'à un obstacle, une borne d'arrêt ou 32 blocs — puis repart dans l'autre sens.
import { B } from '../world/blocks.js';
import { DIR6, OPP, V, CH, SHIFT, offset, pkey } from '../world/constants.js';
import { dynamicBoxes, aabb, move } from '../player/physics.js';

const RANGE = 32, SPEED = 4.2;
export class Platforms {
  constructor(game) { this.g = game; this.live = []; this.back = new Map(); this.rest = new Map(); }
  launch(x, y, z) {
    const { g } = this, w = g.world, v0 = w.get(x, y, z); if ((v0 & 255) !== B.platform) return false; const dir = (v0 >> 8) & 7, d = DIR6[dir];
    const seen = new Set([pkey(x, y, z)]), list = [[x, y, z]];
    for (let i = 0; i < list.length && list.length < 256; i++) for (const q of DIR6) { const p = [list[i][0] + q[0], list[i][1] + q[1], list[i][2] + q[2]], k = pkey(...p); if (!seen.has(k) && w.get(...p) === v0) { seen.add(k); list.push(p); } }
    const now = g.clock; for (const k of seen) if ((this.rest.get(k) || 0) > now) { setTimeout(() => g.world === w && !this.live.some((p) => p.seen === seen) && this.launch(x, y, z), 1300); return false; }
    let max = RANGE; for (const k of seen) if (this.back.has(k)) { max = this.back.get(k); this.back.delete(k); }
    const p = { list, dir, d, off: 0, cell: 0, max, sp: 0, seen, v: v0 }; if (!this.canStep(p, 1, seen)) { g.ui.toast('La plateforme est bloquée'); return false; }
    for (const q of list) w.set(...q, 0); this.live.push(p); g.audio.motor(x, y, z, true); return true;
  }
  canStep(p, n, own) { const w = this.g.world, d = p.d; return p.list.every(([x, y, z]) => { const X = x + d[0] * n, Y = y + d[1] * n, Z = z + d[2] * n; return Y > 0 && Y < CH && w.isLoaded(X, Z) && ((own && own.has(pkey(X, Y, Z))) || w.replaceable(X, Y, Z)); }); }
  atStop(p, n) { // une borne touche-t-elle le flanc de la plateforme à cette position ?
    const w = this.g.world; return p.list.some(([x, y, z]) => DIR6.some((q, f) => f !== p.dir && f !== OPP[p.dir] && w.id(x + p.d[0] * n + q[0], y + p.d[1] * n + q[1], z + p.d[2] * n + q[2]) === B.stop));
  }
  call(x, y, z) { // borne activée : appelle (ou lance) la plateforme alignée la plus proche
    const w = this.g.world; let best = null;
    for (let f = 0; f < 6; f++) { const q = DIR6[f]; for (let ax = 0; ax < 3; ax++) { const e = [0, 0, 0]; e[ax] = 1; if (q[ax]) continue; for (let i = 0; i <= RANGE; i++) for (const s of i ? [1, -1] : [1]) { const p = [x + q[0] + e[0] * i * s, y + q[1] + e[1] * i * s, z + q[2] + e[2] * i * s], v = w.get(...p); if ((v & 255) !== B.platform) continue; const d = DIR6[(v >> 8) & 7]; if (!d[ax]) continue; if (i && d[ax] !== -s) continue; if (!best || i < best.i) best = { i, p }; } } }
    if (best) return this.launch(...best.p); if (!this.live.length) this.g.ui.toast('Aucune plateforme alignée avec cette borne'); return false;
  }
  update(dt) {
    const { g } = this; dynamicBoxes.length = 0; let k = 0;
    for (const p of this.live) {
      p.sp = Math.min(SPEED, p.sp + dt * 7); let off = p.off + p.sp * Math.min(dt, 0.1), done = false;
      while (off >= p.cell + 1 && !done) { p.cell++; if (p.cell >= p.max || !this.canStep(p, p.cell + 1) || (p.cell > 0 && this.atStop(p, p.cell))) { off = p.cell; done = true; } }
      const dl = off - p.off, [dx, dy, dz] = p.d, o = offset(p.v); p.off = off;
      const boxes = p.list.map(([a, b, c]) => { const x = a + o[0] + dx * off, y = b + o[1] + dy * off, z = c + o[2] + dz * off; return [x, y, z, x + 1, y + 1, z + 1]; });
      for (const e of g.walkers()) { // transporte ceux qui sont dessus, pousse ceux qui sont devant
        const a = aabb(e), on = boxes.some((b) => a[0] < b[3] - 0.01 && a[3] > b[0] + 0.01 && a[2] < b[5] - 0.01 && a[5] > b[2] + 0.01 && a[1] > b[4] - dy * dl - 0.16 && a[1] < b[4] - dy * dl + 0.16);
        const inn = !on && boxes.some((b) => a[0] < b[3] && a[3] > b[0] && a[1] < b[4] && a[4] > b[1] && a[2] < b[5] && a[5] > b[2]);
        if (on || inn) { if (dy > 0 && on) { e.pos.y += dy * dl; if (e.vel.y < 0) e.vel.y = 0; } else move(g.world, e, dx * dl, dy * dl, dz * dl); if (on) e.onGround = true; }
      }
      if (done) { this.land(p); continue; } this.live[k++] = p; dynamicBoxes.push(...boxes);
      boxes.forEach((b) => { const l = g.fx.light(b[0] + 0.5, b[1] + 1.1, b[2] + 0.5); g.fx.big.addVoxel(p.v, b[0] + 0.5, b[1] + 0.5, b[2] + 0.5, 1, l[0], l[1]); });
    }
    this.live.length = k;
  }
  land(p) {
    const { g } = this, w = g.world, v = V(B.platform, OPP[p.dir]) | SHIFT(p.v) << 16; let key = null;
    for (const [x, y, z] of p.list) { const X = x + p.d[0] * p.cell, Y = y + p.d[1] * p.cell, Z = z + p.d[2] * p.cell; if (w.replaceable(X, Y, Z)) { w.set(X, Y, Z, v); const q = pkey(X, Y, Z); key = q; this.rest.set(q, g.clock + 1.2); } else g.fx.burst(X, Y, Z, v); }
    if (key !== null) this.back.set(key, p.cell); if (this.rest.size > 2000) this.rest.clear(); g.audio.motor(...p.list[0], false);
  }
  settle() { for (const p of this.live) this.land(p); this.live.length = 0; dynamicBoxes.length = 0; } // à la sauvegarde
  serialize() { this.settle(); return [...this.back].slice(-200); }
  deserialize(d) { this.back = new Map(d || []); }
}
