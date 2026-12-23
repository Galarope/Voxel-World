// Vie ambiante : lucioles la nuit, pétales sous les cerisiers, feuilles d'automne, poussières de cristal.
import { offset } from '../world/constants.js';
import { B, T } from '../world/blocks.js';

export class Ambience {
  constructor(game) { this.g = game; this.t = 0; this.flies = []; this.tiles = { petal: T('leaves_cherry'), leaf: T('leaves_autumn'), glow: T('petal_yellow'), cyan: T('crystal'), spore: T('glow_cap'), wing: ['petal_yellow', 'petal_blue', 'petal_red', 'c_white', 'petal_purple'].map(T) }; }
  update(dt) {
    const { g } = this, w = g.world, p = g.player.pos, fx = g.fx; this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.05;
      for (let i = 0; i < 5; i++) { // sonde quelques blocs au hasard autour du joueur
        const x = Math.floor(p.x + (Math.random() - 0.5) * 34), y = Math.floor(p.y + (Math.random() - 0.35) * 18), z = Math.floor(p.z + (Math.random() - 0.5) * 34), id = w.id(x, y, z), e = { x: x + Math.random(), y: y - 0.1, z: z + Math.random() };
        if ((id === B.leaves_cherry || id === B.leaves_autumn) && !w.id(x, y - 1, z)) fx.spawn({ ...e, vx: 0.5 + Math.random() * 0.6, vy: -0.5, vz: (Math.random() - 0.5) * 0.8, tile: id === B.leaves_cherry ? this.tiles.petal : this.tiles.leaf, g: 0.35, drag: 0.05, life: 5, size: 0.09, sx: 2, sy: 2 });
        else if ((id === B.crystal || id === B.crystal_small) && !w.id(x, y + 1, z)) fx.spawn({ ...e, y: y + 1.05, vy: 0.4, tile: this.tiles.cyan, glow: 0.8, g: -0.1, life: 1.6, size: 0.05, hit: false });
        else if (id === B.glowshroom || id === B.leaves_mush) fx.spawn({ ...e, y: y + 0.6, vy: 0.3, vx: Math.random() - 0.5, tile: this.tiles.spore, glow: 0.7, g: -0.05, life: 2.4, size: 0.045, hit: false });
        else if (id === B.torch) { const o = offset(w.get(x, y, z)); fx.spawn({ x: x + o[0] + 0.5, y: y + o[1] + 0.85, z: z + o[2] + 0.5, vy: 0.7, tile: fx.fireTile, glow: 0.9, g: -0.6, life: 0.7, size: 0.05, hit: false }); }
      }
    }
    // Lucioles la nuit, papillons le jour
    const night = g.sky.night > 0.6, day = g.sky.day > 0.6 && g.weather.wet < 0.3, want = (night ? 22 : day ? 7 : 0) * (g.weather.wet > 0.4 ? 0 : 1);
    if (this.flies.length < want && Math.random() < dt * 8) { const x = Math.floor(p.x + (Math.random() - 0.5) * 40), z = Math.floor(p.z + (Math.random() - 0.5) * 40), y = w.topY(x, z); if (y > 0 && Math.abs(y - p.y) < 14 && [B.grass, B.dry_grass].includes(w.id(x, y, z))) this.flies.push({ x: x + 0.5, y: y + 1.5, z: z + 0.5, hy: y + 1.6, a: Math.random() * 6, s: Math.random() * 9, night, t: 0, c: this.tiles.wing[(Math.random() * 5) | 0] }); }
    this.flies = this.flies.filter((f) => {
      f.t += dt; if (Math.hypot(f.x - p.x, f.z - p.z) > 34 || f.t > 40 || (f.night !== night && f.t > 1)) return false; f.a += (Math.random() - 0.5) * dt * (f.night ? 5 : 12); const sp = f.night ? 0.7 : 1.7; f.x += Math.cos(f.a) * sp * dt; f.z += Math.sin(f.a) * sp * dt; f.y = f.hy + Math.sin(f.t * 1.3 + f.s) * 0.7; if (w.opaque(Math.floor(f.x), Math.floor(f.y), Math.floor(f.z))) { f.hy += 1; }
      if (f.night) { const g2 = Math.max(0, Math.sin(f.t * 2 + f.s)); fx.batch.add(f.x, f.y, f.z, 0.07, 0.07, 0.07, 0, 0, 0, this.tiles.glow, this.tiles.glow, this.tiles.glow, 1, 1, g2 * 1.2); } else { const l = fx.light(f.x, f.y, f.z), fl = Math.sin(f.t * 22 + f.s) * 1.1; for (const s of [-1, 1]) fx.batch.add(f.x - Math.sin(f.a) * 0.06 * s, f.y + Math.abs(fl) * 0.04, f.z + Math.cos(f.a) * 0.06 * s, 0.1, 0.015, 0.12, Math.cos(f.a) * fl * s, 0, -Math.sin(f.a) * fl * s, f.c, f.c, f.c, l[0], l[1], 0.05); }
      return true;
    });
  }
}
