// Physique des blocs : gravité (sable, gravier), supports, écoulement de l'eau.
import { B, BLOCKS, GRAVITY, SOLID, REPLACE, PLANT, SHAPE, OPAQUE, matOf } from '../world/blocks.js';
import { DIR6, V, CH, pkey, unkey } from '../world/constants.js';
import { supported } from '../world/pose.js';

export class Physics {
  constructor(game) { this.g = game; this.q = new Map(); this.falling = []; this.water = new Map(); this.wt = 0; }
  onBlock(x, y, z, a, b) {
    const act = this.g.history.cur; this.q.set(pkey(x, y, z), act); for (const d of DIR6) this.q.set(pkey(x + d[0], y + d[1], z + d[2]), act);
    if ((a & 255) === B.water || (b & 255) === B.water || !(b & 255) || PLANT[b & 255] || SOLID[a & 255]) { this.wet(x, y, z); for (const d of DIR6) this.wet(x + d[0], y + d[1], z + d[2]); }
  }
  wet(x, y, z) { const id = this.g.world.id(x, y, z); if (id === B.water || REPLACE[id] || PLANT[id]) this.water.set(pkey(x, y, z), 1); }
  free(v) { const id = v & 255; return REPLACE[id] === 1 || PLANT[id] === 1; }

  update(dt) {
    const { g } = this, w = g.world;
    if (this.q.size) {
      const items = [...this.q]; this.q.clear(); let n = 0;
      for (const [k, act] of items) {
        const [x, y, z] = unkey(k); if (y < 1 || y >= CH || !w.isLoaded(x, z)) continue; const v = w.get(x, y, z), id = v & 255; if (!id) continue;
        if (GRAVITY[id]) { if (this.free(w.get(x, y - 1, z)) && y > 1) { if (n++ < 90 && this.falling.length < 500) { this.scope(act, () => w.set(x, y, z, 0)); this.falling.push({ x, y, z, v, vy: 0, act }); } else this.q.set(k, act); } } else if (!supported(w, v, x, y, z)) {
          this.scope(act, () => { w.set(x, y, z, 0); g.tools.loot(x, y, z, v); }); g.fx.burst(x, y, z, v, 6); g.audio.break(matOf(v).snd, x, y, z, 0.4);
        }
      }
    }
    let i = 0;
    for (const f of this.falling) {
      if (f.act && f.act.live === false) continue; // action annulée pendant la chute
      f.vy = Math.min(30, f.vy + 24 * dt); f.y -= f.vy * dt; let done = false;
      for (;;) { const cy = Math.floor(f.y); if (cy < 1) { done = true; break; } if (!w.isLoaded(f.x, f.z) || !this.free(w.get(f.x, cy, f.z))) { f.y = cy + 1; if (f.y < f.y + 1 && !this.free(w.get(f.x, cy + 1, f.z))) { done = true; g.fx.burst(f.x, cy + 1, f.z, f.v, 10); break; } this.scope(f.act, () => w.set(f.x, cy + 1, f.z, f.v)); g.fx.dust(f.x + 0.5, cy + 1, f.z + 0.5, f.v, 5); g.audio.place(BLOCKS[f.v & 255].snd, f.x, cy, f.z, 0.5); done = true; } break; }
      if (done) continue; this.falling[i++] = f;
      const l = g.fx.light(f.x + 0.5, f.y + 0.5, f.z + 0.5); g.fx.big.addVoxel(f.v, f.x + 0.5, f.y + 0.5, f.z + 0.5, 0.98, l[0], l[1]);
    }
    this.falling.length = i;
    this.wt += dt; if (this.wt > 0.16) { this.wt = 0; if (this.water.size) this.flow(); }
  }
  scope(act, fn) { if (act && act.live !== false) this.g.history.record(act.label, fn, act); else fn(); }

  // Eau : niveau 0 = source, 1-6 = courant qui s'étale puis s'assèche
  flow() {
    const w = this.g.world, items = [...this.water.keys()]; this.water.clear(); const out = [];
    for (let i = 0; i < items.length; i++) {
      if (i > 500) { this.water.set(items[i], 1); continue; }
      const [x, y, z] = unkey(items[i]); if (y < 1 || y >= CH || !w.isLoaded(x, z)) continue; const v = w.get(x, y, z), id = v & 255, cur = id === B.water ? v >> 8 : -1;
      if (cur === 0 || (cur < 0 && !REPLACE[id] && !PLANT[id])) continue;
      let lv = 99, src = 0;
      if (w.id(x, y + 1, z) === B.water) lv = 1; else for (let f = 2; f < 6; f++) {
        const X = x + DIR6[f][0], Z = z + DIR6[f][2], n = w.get(X, y, Z); if ((n & 255) !== B.water) continue; const l = n >> 8, b = w.get(X, y - 1, Z), bi = b & 255;
        if (l === 0) src++; if (l === 0 || SOLID[bi]) lv = Math.min(lv, l + 1);
      }
      const bv = w.get(x, y - 1, z); if (src >= 2 && (SOLID[bv & 255] || bv === B.water)) lv = 0;
      if (lv > 6 ? cur > 0 : lv !== cur) out.push([x, y, z, lv > 6 ? 0 : V(B.water, lv), id]);
    }
    for (const [x, y, z, v, id] of out) { if (PLANT[id]) this.g.fx.burst(x, y, z, id, 4); w.set(x, y, z, v); }
  }
  serialize() { return this.falling.map((f) => [f.x, f.y, f.z, f.v]); }
  deserialize(d) { this.falling = (d || []).map(([x, y, z, v]) => ({ x, y, z, v, vy: 0, act: null })); }
}
export { SHAPE, OPAQUE };
