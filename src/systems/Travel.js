// Objets de voyage : barque à mettre à flot, canne à pêche, carte au trésor.
import { B, BLOCKS, T } from '../world/blocks.js';
import { line } from './Powers.js';

/** Prises : [objet, min, max, chance, seulement en Aventure] */
const CATCH = [['fish', 1, 1, 60], ['fish', 2, 2, 9], ['fish_gold', 1, 1, 6], ['coin', 2, 6, 8], ['clay', 3, 6, 4], ['planks_dark', 2, 6, 4], ['crystal', 1, 3, 4], ['metal', 1, 3, 3], ['scroll', 1, 1, 3], ['gel', 1, 3, 5, true], ['potion', 1, 1, 3, true]];

export class Travel {
  constructor(game) { this.g = game; this.line = null; this.tile = { cork: T('c_red'), top: T('c_white'), thread: T('c_white') }; }
  /** Première eau dans la ligne du regard */
  water(max = 6) { const { g } = this, e = g.player.eye, d = g.player.forward, w = g.world; for (let t = 0.3; t < max; t += 0.1) { const x = Math.floor(e.x + d[0] * t), y = Math.floor(e.y + d[1] * t), z = Math.floor(e.z + d[2] * t), id = w.id(x, y, z); if (id === B.water) return [e.x + d[0] * t, y, e.z + d[2] * t]; if (w.opaque(x, y, z)) return null; } return null; }
  label(k) { return k === 'boat' ? 'Mettre à flot' : k === 'scroll' ? 'Lire' : !this.line ? 'Lancer la ligne' : this.line.bite > 0 ? 'Ferrer !' : 'Ramener la ligne'; }
  use(id) {
    const { g } = this, k = BLOCKS[id].key, p = g.player; if (k === 'boat') { const q = this.water(); if (!q) return g.tools.hint('Visez de l’eau pour mettre la barque à flot'); if (!g.inv.take(id, 1)) return; g.rides.launch(q[0], q[1] + 0.7, q[2], p.yaw); g.audio.splash(); g.fx.splash(q[0], q[1] + 0.9, q[2], 18); g.hand.hit(); return; }
    if (k === 'scroll') { const q = g.atlas.reveal(); if (!q) return g.ui.toast('La carte ne montre rien que vous ne connaissiez déjà'); if (!g.inv.take(id, 1)) return; g.audio.discover(); g.ui.discover(q.name, 'Révélé sur votre carte', 0, 0); return; }
    if (this.line) return this.pull(); const d = p.forward, e = p.eye; this.line = { x: e.x + d[0] * 0.8, y: e.y, z: e.z + d[2] * 0.8, v: [d[0] * 12 + p.vel.x * 0.4, d[1] * 12 + 3.5, d[2] * 12 + p.vel.z * 0.4], wet: false, wait: 0, bite: 0, t: 0 }; g.audio.whoosh(1.3); g.hand.hit();
  }
  pull() {
    const { g } = this, l = this.line; this.line = null; g.hand.hit(); g.audio.whoosh(1.1); if (!l.wet || l.bite <= 0) return; g.fx.splash(l.x, l.y + 0.1, l.z, 16); g.audio.splash(); const pool = CATCH.filter((c) => !c[4] || g.mode === 'adventure'); let r = Math.random() * pool.reduce((s, c) => s + c[3], 0); const c = pool.find((q) => (r -= q[3]) <= 0) || pool[0], n = c[1] + (Math.random() * (c[2] - c[1] + 1) | 0), p = g.player.pos;
    g.stats.fish = (g.stats.fish || 0) + (c[0].startsWith('fish') ? n : 0); g.ui.toast(`${BLOCKS[B[c[0]]].name} × ${n}`); if (c[0].startsWith('fish')) g.discovery.find('fish', 'Première prise', 'La patience paie'); if (c[0] === 'fish_gold') g.discovery.find('fish_gold', 'Carpe dorée', 'Une légende locale'); if (g.mode === 'creative') return; g.pickups.drop(B[c[0]], n, l.x, l.y + 0.5, l.z); const it = g.pickups.list[g.pickups.list.length - 1], dx = p.x - l.x, dz = p.z - l.z; it.vx = dx * 1.25; it.vz = dz * 1.25; it.vy = 9 + Math.max(0, p.y - l.y) * 1.5;
  }
  update(dt) {
    const l = this.line; if (!l) return; const { g } = this, w = g.world, p = g.player, held = g.tools.build && BLOCKS[g.inv.heldId]?.key === 'rod'; if (!held || Math.hypot(l.x - p.pos.x, l.z - p.pos.z) > 26) { this.line = null; return; } l.t += dt; const X = Math.floor(l.x), Z = Math.floor(l.z);
    if (!l.wet) { l.v[1] -= 16 * dt; for (let i = 0, k = ['x', 'y', 'z']; i < 3; i++) l[k[i]] += l.v[i] * dt; const Y = Math.floor(l.y); if (w.id(X, Y, Z) === B.water) { let s = Y; while (w.id(X, s + 1, Z) === B.water) s++; l.wet = true; l.y = s + 0.88; let n = 0; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (w.id(X + a, s, Z + b) === B.water) n++; l.big = n > 11; l.wait = (4 + Math.random() * 9) * (g.weather.wet > 0.3 ? 0.55 : 1) * (l.big ? 1 : 2.4); g.fx.splash(l.x, l.y, l.z, 8); g.audio.swim(); if (!l.big) g.tools.hint('Peu de poissons dans si peu d’eau'); } else if (w.solidAt(l.x, l.y, l.z) || l.t > 5) { this.line = null; g.tools.hint('Lancez la ligne dans l’eau'); return; } } else if (l.bite > 0) { if ((l.bite -= dt) <= 0) { l.wait = 3 + Math.random() * 7; g.tools.hint('Il s’est échappé…'); } if (Math.random() < dt * 14) g.fx.splash(l.x, l.y, l.z, 2); } else if ((l.wait -= dt) <= 0) { l.bite = 1.35; g.audio.splash(); g.fx.splash(l.x, l.y, l.z, 10); g.ui.toast('Ça mord !'); }
    const y = l.y + (l.bite > 0 ? -0.22 + Math.sin(l.t * 24) * 0.05 : l.wet ? Math.sin(l.t * 2.2) * 0.03 : 0), q = g.fx.light(l.x, l.y + 0.5, l.z), b = g.fx.batch, f = p.forward, r = Math.hypot(f[0], f[2]) || 1, up = [-f[0] * f[1] / r, r, -f[2] * f[1] / r], a = [0, 1, 2].map((i) => p.eye.getComponent(i) + f[i] * 1.15 - up[i] * 0.06 + (i === 0 ? f[2] : i === 2 ? -f[0] : 0) / r * 0.07); /* le bout de la canne, tel qu'on le voit à l'écran */ b.add(l.x, y, l.z, 0.14, 0.14, 0.14, 0, 0.6, 0, this.tile.cork, this.tile.cork, this.tile.cork, q[0], q[1], 0.1); b.add(l.x, y + 0.1, l.z, 0.07, 0.1, 0.07, 0, 0.6, 0, this.tile.top, this.tile.top, this.tile.top, q[0], q[1], 0.1);
    let o = a; const n = 7, sag = l.wet ? 0.5 : 0.15; for (let i = 1; i <= n; i++) { const k = i / n, c = [a[0] + (l.x - a[0]) * k, a[1] + (y + 0.12 - a[1]) * k - Math.sin(k * Math.PI) * sag, a[2] + (l.z - a[2]) * k], u = c.map((v, j) => v - o[j]), m = Math.hypot(...u); if (m > 1e-3) line(g, o, u.map((v) => v / m), m, 0.004 + 0.012 * k, this.tile.thread); o = c; }
  }
}
