// TNT : mise à feu, réactions en chaîne, cratères, souffle.
import { B, BLOCKS, TILE_EMISSIVE, matOf } from '../world/blocks.js';
import { CH, offset } from '../world/constants.js';
import { dropOf } from '../player/Inventory.js';

const TOUGH = { stone: 1.12, metal: 2.4, glass: 0.8, dirt: 0.95, wood: 1, sand: 0.95 };
export class Explosions {
  constructor(game) { this.g = game; this.live = []; }
  ignite(x, y, z, fuse, act) {
    const { g } = this, v = g.world.get(x, y, z), id = v & 255; if (id !== B.tnt && id !== B.mega_tnt) return;
    act = act || { label: 'Explosion', ch: [], items: new Map(), live: true };
    g.history.record(act.label, () => g.world.set(x, y, z, 0), act);
    const o = offset(v), f = fuse ?? (id === B.mega_tnt ? 3.2 : 2); this.live.push({ x: x + o[0] + 0.5, y: y + o[1] + 0.5, z: z + o[2] + 0.5, vy: fuse ? 2 + Math.random() * 2 : 3, v, t: f, f, r: id === B.mega_tnt ? 9.5 : 4.3, act }); g.audio.fuse(x, y, z, f);
  }
  update(dt) {
    const { g } = this, w = g.world, boom = []; let i = 0;
    for (const e of this.live) {
      e.t -= dt; e.vy -= 20 * dt; const ny = e.y + e.vy * dt; const fx = Math.floor(e.x), fy = Math.floor(ny - 0.5), fz = Math.floor(e.z); let top = -1; for (const b of w.collisionBoxes(fx, fy, fz)) if (e.x - fx >= b[0] && e.x - fx <= b[3] && e.z - fz >= b[2] && e.z - fz <= b[5]) top = Math.max(top, b[4]); if (ny - 0.5 < fy + top) { e.vy = 0; e.y = fy + top + 0.5; } else e.y = ny;
      if (e.t <= 0) { boom.push(e); continue; } this.live[i++] = e;
      const p = 1 - e.t / e.f, blink = Math.sin(p * p * 60) > 0, s = 0.98 + (e.t < 0.25 ? (0.25 - e.t) * 1.4 : 0), l = g.fx.light(e.x, e.y, e.z);
      g.fx.big.addVoxel(e.v, e.x, e.y, e.z, s, l[0], l[1], blink ? 0.7 : 0); if (Math.random() < dt * 40) g.fx.sparks(e.x, e.y + 0.55, e.z, g.fx.fireTile, 1, 1.4, 0.4);
    }
    this.live.length = i; for (const e of boom) this.explode(e);
  }
  explode({ x, y, z, r, act }) {
    const { g } = this, w = g.world, cx = Math.floor(x), cy = Math.floor(y), cz = Math.floor(z), R = Math.ceil(r), hit = [], wet = w.id(cx, cy, cz) === B.water; if (wet) r *= 0.55;
    for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const Y = cy + dy; if (Y < 1 || Y >= CH) continue; const v = w.get(cx + dx, Y, cz + dz), id = v & 255; if (!id || id === B.water || BLOCKS[id].hard === Infinity) continue;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) * (TOUGH[matOf(v).snd] || 1) + Math.random() * 1.1; if (d < r) hit.push([cx + dx, Y, cz + dz, v]);
    }
    const every = Math.max(1, Math.ceil(hit.length / (90 * g.fx.quality)));
    g.history.record(act.label, () => {
      hit.forEach(([X, Y, Z, v], i) => {
        const id = v & 255; if (id === B.tnt || id === B.mega_tnt) { this.ignite(X, Y, Z, 0.12 + Math.random() * 0.35, act); return; }
        w.set(X, Y, Z, 0); if (i % every === 0) g.fx.debris(X, Y, Z, v, x, y - 1, z, r * 4);
        if (g.mode !== 'creative' && (BLOCKS[id].key.endsWith('_ore') || id === B.crystal || Math.random() < 0.3)) g.tools.gain(v);
      });
    }, act);
    g.stats.boom++; g.fx.explosion(x, y, z, r); g.audio.explosion(x, y, z, r);
    const e = g.player, dx = e.pos.x - x, dy = e.pos.y + 0.9 - y, dz = e.pos.z - z, d = Math.hypot(dx, dy, dz); g.fx.shake = Math.min(1.4, g.fx.shake + Math.max(0, r * 3 - d) / (r * 2.2));
    for (const a of g.walkers()) { const ax = a.pos.x - x, ay = a.pos.y + 0.9 - y, az = a.pos.z - z, q = Math.hypot(ax, ay, az), k = Math.max(0, 1 - q / (r * 2.4)) * r * 3.4; if (k > 0 && !a.flying) { a.vel.x += (ax / (q + 0.3)) * k; a.vel.y += Math.min(20, (Math.abs(ay) / (q + 0.3)) * k + k * 0.55); a.vel.z += (az / (q + 0.3)) * k; a.onGround = false; } }
    g.combat.blast(x, y, z, r * 1.7, r * 5);
  }
}
export { TILE_EMISSIVE };
