// Objets au sol : butin des ennemis, contenu des coffres brisés, affaires laissées à la mort. Le joueur les attire en passant.
import { BLOCKS, faceTile, SHAPE } from '../world/blocks.js';
import { boxes } from '../world/models.js';

const MAX = 400;
export class Pickups {
  constructor(game) { this.g = game; this.list = []; this.full = 0; }
  drop(id, n, x, y, z, o = {}) {
    if (!id || n <= 0) return; const m = !o.grave && this.list.find((p) => p.id === id && !p.grave && Math.hypot(p.x - x, p.y - y, p.z - z) < 1.6); if (m) { m.n += n; return; }
    if (this.list.length >= MAX) { const i = this.list.findIndex((p) => !p.grave); this.list.splice(Math.max(0, i), 1); }
    this.list.push({ id, n, x, y, z, vx: (Math.random() - 0.5) * 3, vy: 3 + Math.random() * 2, vz: (Math.random() - 0.5) * 3, t: 0, ...o });
  }
  update(dt) {
    const { g } = this, w = g.world, p = g.player.pos, take = g.mode !== 'creative' && (g.state === 'play' || g.state === 'panel'); this.full -= dt; let k = 0;
    for (const i of this.list) {
      i.t += dt; const far = Math.abs(i.x - p.x) + Math.abs(i.z - p.z); if (far > 90 || !w.isLoaded(Math.floor(i.x), Math.floor(i.z))) { this.list[k++] = i; continue; }
      const dx = p.x - i.x, dy = p.y + 0.8 - i.y, dz = p.z - i.z, d = Math.hypot(dx, dy, dz);
      if (take && i.t > 0.6 && d < 3 && !(i.wait > g.clock)) {
        if (d < 0.9) { const rest = g.inv.add(i.id, i.n); if (rest < i.n) { g.audio.pickup(); g.ui.adv.got(i.id, i.n - rest); } if (!rest) continue; i.n = rest; i.wait = g.clock + 2; if (this.full <= 0) { this.full = 4; g.ui.toast('Inventaire plein', 'warn'); } }
        const s = 9 * dt / (d + 0.1); i.x += dx * s; i.y += dy * s; i.z += dz * s; i.vy = 0;
      } else if (!i.rest || w.solidAt(i.x, i.y - 0.25, i.z) === false) {
        i.vy = Math.max(-20, i.vy - 18 * dt); const q = Math.exp(-dt * 1.5); i.vx *= q; i.vz *= q; if (!w.solidAt(i.x + i.vx * dt, i.y, i.z)) i.x += i.vx * dt; if (!w.solidAt(i.x, i.y, i.z + i.vz * dt)) i.z += i.vz * dt; const ny = i.y + i.vy * dt; i.rest = false;
        if (i.vy < 0 && (w.solidAt(i.x, ny - 0.2, i.z) || w.collisionBoxes(Math.floor(i.x), Math.floor(ny - 0.2), Math.floor(i.z)).some((b) => ny - 0.2 - Math.floor(ny - 0.2) < b[4]))) { i.vy = i.vx = i.vz = 0; i.rest = true; if (w.solidAt(i.x, i.y, i.z)) i.y += 0.3; } else i.y = Math.max(0.5, ny);
      }
      this.list[k++] = i; if (far < 60) this.draw(i, g.clock);
    }
    this.list.length = k;
  }
  draw(i, t) {
    const { fx } = this.g, l = fx.light(i.x, i.y, i.z), a = t * 1.8 + i.x, y = i.y + 0.08 + Math.sin(t * 2.4 + i.z) * 0.06, gl = 0.1 + (i.grave ? 0.15 + Math.sin(t * 4) * 0.1 : 0); if (SHAPE[i.id] === 1) { fx.big.addVoxel(i.id, i.x, y, i.z, 0.27, l[0], l[1], gl, 1, 0, a); return; }
    const s = BLOCKS[i.id].item ? 0.42 : 0.34, c = Math.cos(a), n = Math.sin(a); for (const { b, t: q } of boxes(i.id | (BLOCKS[i.id].orient === 'attach' ? 256 : 0))) { const X = ((b[0] + b[3]) / 32 - 0.5) * s, Y = ((b[1] + b[4]) / 32 - 0.4) * s, Z = ((b[2] + b[5]) / 32 - 0.5) * s; fx.batch.add(i.x + X * c + Z * n, y + Y, i.z - X * n + Z * c, (b[3] - b[0]) / 16 * s, (b[4] - b[1]) / 16 * s, (b[5] - b[2]) / 16 * s, 0, a, 0, q[0], q[1], q[2], l[0], l[1], gl); }
  }
  serialize() { return this.list.map((i) => [i.id, i.n, +i.x.toFixed(2), +i.y.toFixed(2), +i.z.toFixed(2), i.grave ? 1 : 0]); }
  deserialize(d) { this.list = (d || []).filter((i) => BLOCKS[i[0]]).map(([id, n, x, y, z, gr]) => ({ id, n, x, y, z, vx: 0, vy: 0, vz: 0, t: 1, grave: !!gr })); }
}
export { faceTile };
