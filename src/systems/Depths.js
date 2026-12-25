// Les profondeurs : grottes à thème (lac, forêt luisante, fournaise), roche en fusion qui brûle, étincelles et spores.
// Le terrain vient de Generator.layers ; ce système ne fait que l'animer.
import { B, T } from '../world/blocks.js';

export const DEPTHS = { lake: ['deep_lake', 'Lac souterrain', 'Une eau noire, que rien ne ride'], wood: ['deep_wood', 'Forêt luisante', 'Des arbres sans soleil'], fire: ['deep_fire', 'Fournaise', 'La roche y coule encore'] };
export class Depths {
  constructor(game) { this.g = game; this.t = 1; this.hot = 0; this.near = null; this.ember = T('torch_fire'); this.spore = T('glow_cap'); }
  update(dt) {
    const { g } = this, w = g.world, p = g.player.pos; if (!w.gen.caverns || p.y > 46) { this.near = null; return; }
    if ((this.t -= dt) <= 0) { this.t = 0.6; this.near = w.gen.cavernAt(p.x, p.y, p.z); if (this.near) g.discovery.find(...DEPTHS[this.near.kind]); }
    const x = Math.floor(p.x), z = Math.floor(p.z), under = w.id(x, Math.floor(p.y - 0.1), z) === B.magma; this.hot = under ? this.hot + dt : 0;
    if (this.hot > 0.25) { this.hot = -0.45; if (g.combat.alive) { g.combat.hurt(2.2, null, 'Brûlé par la roche en fusion'); g.fx.sparks(p.x, p.y + 0.1, p.z, this.ember, 10, 2.4, 0.6); } }
    if (Math.random() < dt * 60 * g.fx.quality) { const a = x + Math.round((Math.random() - 0.5) * 26), c = z + Math.round((Math.random() - 0.5) * 26); let y = Math.floor(p.y) + 5; for (let q = 0; q < 12 && y > 1; q++, y--) { const id = w.id(a, y, c); if (!id) continue; if (w.id(a, y + 1, c)) break; if (id === B.magma) g.fx.spawn({ x: a + Math.random(), y: y + 1.05, z: c + Math.random(), vx: (Math.random() - 0.5) * 0.5, vy: 0.8 + Math.random() * 1.6, vz: (Math.random() - 0.5) * 0.5, tile: this.ember, glow: 1, g: -0.4, life: 1.6, size: 0.05 + Math.random() * 0.06, hit: false }); else if (id === B.glow_moss) g.fx.spawn({ x: a + Math.random(), y: y + 1.2 + Math.random() * 2, z: c + Math.random(), vx: (Math.random() - 0.5) * 0.3, vy: 0.12, vz: (Math.random() - 0.5) * 0.3, tile: this.spore, glow: 0.9, g: 0, life: 4, size: 0.045, hit: false }); break; } }
  }
}
