// Vie ambiante : lucioles, papillons, oiseaux, bancs de poissons, feuilles et pétales qui tombent, pollen, bulles, poussières de cristal.
import { offset } from '../world/constants.js';
import { B, T } from '../world/blocks.js';

export class Ambience {
  constructor(game) { this.g = game; this.t = 0; this.flies = []; this.birds = []; this.fish = []; this.bt = 3; this.ft = 1; this.tiles = { petal: T('leaves_cherry'), leaf: T('leaves_autumn'), glow: T('petal_yellow'), cyan: T('crystal'), spore: T('glow_cap'), leafy: { [B.leaves_oak]: T('leaves_oak'), [B.leaves_birch]: T('leaves_birch') }, bubble: T('c_white'), bird: [['c_black', 'c_gray'], ['c_white', 'c_gray'], ['c_orange', 'c_black']].map((l) => l.map(T)), scale: ['c_orange', 'c_yellow', 'c_blue', 'c_pink', 'c_cyan', 'metal'].map(T), wing: ['petal_yellow', 'petal_blue', 'petal_red', 'c_white', 'petal_purple'].map(T) }; }
  update(dt) {
    const { g } = this, w = g.world, p = g.player.pos, fx = g.fx; this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.05;
      for (let i = 0; i < 5; i++) { // sonde quelques blocs au hasard autour du joueur
        const x = Math.floor(p.x + (Math.random() - 0.5) * 34), y = Math.floor(p.y + (Math.random() - 0.35) * 18), z = Math.floor(p.z + (Math.random() - 0.5) * 34), id = w.id(x, y, z), e = { x: x + Math.random(), y: y - 0.1, z: z + Math.random() };
        if ((id === B.leaves_cherry || id === B.leaves_autumn) && !w.id(x, y - 1, z)) fx.spawn({ ...e, vx: 0.5 + Math.random() * 0.6, vy: -0.5, vz: (Math.random() - 0.5) * 0.8, tile: id === B.leaves_cherry ? this.tiles.petal : this.tiles.leaf, g: 0.35, drag: 0.05, life: 5, size: 0.09, sx: 2, sy: 2 });
        else if (this.tiles.leafy[id] && Math.random() < 0.22 && !w.id(x, y - 1, z)) fx.spawn({ ...e, vx: 0.4 + Math.random() * 0.6, vy: -0.4, vz: (Math.random() - 0.5) * 0.8, tile: this.tiles.leafy[id], g: 0.3, drag: 0.05, life: 5, size: 0.075, sx: 1.8, sy: 1.8 });
        else if (id === B.water && Math.random() < (g.player.under ? 0.5 : 0.03)) { const s = 0.03 + Math.random() * 0.04; fx.spawn({ ...e, y: y + 0.3, vy: 0.9, tile: this.tiles.bubble, glow: 0.25, g: -1.2, drag: 1.4, life: g.player.under ? 1.6 : 0.5, size: s, hit: false }); }
        else if (!id && g.sky.day > 0.6 && g.weather.wet < 0.1 && Math.random() < 0.3 && w.getLight(x, y, z) >> 4 > 13) fx.spawn({ ...e, vx: 0.3 + Math.random() * 0.3, vy: 0.1, vz: Math.random() * 0.4 - 0.2, tile: this.tiles.glow, glow: 0.7, g: -0.02, drag: 0.1, life: 4, size: 0.022, hit: false }); // pollen dans la lumière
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
    if (g.settings.quality) { this.flock(dt, p, fx); this.school(dt, p, w, fx); }
  }
  /** Vols d'oiseaux : ils tournent, planent, et filent quand la nuit ou l'orage arrive */
  flock(dt, p, fx) {
    const { g } = this, ok = g.sky.day > 0.35 && g.weather.wet < 0.4; if ((this.bt -= dt) <= 0 && ok && this.birds.length < 2) { this.bt = 14 + Math.random() * 30; const a = Math.random() * 6.28, n = 4 + (Math.random() * 7 | 0), y = Math.max(p.y + 16, 78) + Math.random() * 18; this.birds.push({ x: p.x + Math.cos(a) * 95, z: p.z + Math.sin(a) * 95, y, a: a + Math.PI + (Math.random() - 0.5) * 0.7, turn: (Math.random() - 0.5) * 0.12, t: 0, c: this.tiles.bird[Math.random() * 3 | 0], l: Array.from({ length: n }, (_, i) => { const r = (i + 1) >> 1, s = i & 1 ? 1 : -1; return { u: -r * 1.7 + Math.random() * 0.7, v: r * s * 1.5 + Math.random() * 0.7, h: Math.random() * 1.1, p: Math.random() * 6 }; }) }); }
    this.birds = this.birds.filter((b) => { b.t += dt; b.a += b.turn * dt * Math.sin(b.t * 0.21); const sp = 8.5, c = Math.cos(b.a), s = Math.sin(b.a); b.x += c * sp * dt; b.z += s * sp * dt; if (Math.hypot(b.x - p.x, b.z - p.z) > 125 || b.t > 60) return false;
      for (const q of b.l) { const glide = Math.max(0, Math.sin(b.t * 0.5 + q.p * 0.3)), f = Math.sin(b.t * 10 + q.p) * (1 - glide * 0.85), x = b.x + c * q.u - s * q.v, z = b.z + s * q.u + c * q.v, y = b.y + q.h + Math.sin(b.t * 0.9 + q.p) * 0.4 - f * 0.05, yaw = -b.a; fx.batch.add(x, y, z, 0.42, 0.12, 0.13, 0, yaw, 0, b.c[0], b.c[0], b.c[1], 1, 0, 0); fx.batch.add(x + c * 0.27, y + 0.03, z + s * 0.27, 0.13, 0.12, 0.12, 0, yaw, 0, b.c[0], b.c[0], b.c[0], 1, 0, 0); for (const k of [1, -1]) { const w = 0.42, dx = -s * k, dz = c * k; fx.batch.add(x + dx * w * 0.5 * Math.cos(f * 0.8), y + Math.sin(f * 0.8) * w * 0.5, z + dz * w * 0.5 * Math.cos(f * 0.8), 0.2, 0.03, w, 0, yaw, 0, b.c[0], b.c[0], b.c[1], 1, 0, 0); } } return true; });
  }
  /** Bancs de poissons, qui fuient le joueur */
  school(dt, p, w, fx) {
    if ((this.ft -= dt) <= 0 && this.fish.length < 26) { this.ft = 0.7; for (let q = 0; q < 10; q++) { const x = Math.floor(p.x + (Math.random() - 0.5) * 46), z = Math.floor(p.z + (Math.random() - 0.5) * 46), y = 38 + (Math.random() * 4 | 0); if (Math.abs(p.y - y) < 30 && w.id(x, y, z) === B.water && w.id(x, y - 1, z) === B.water) { const c = this.tiles.scale[Math.random() * 6 | 0], a = Math.random() * 6.28, n = 3 + (Math.random() * 4 | 0); for (let i = 0; i < n; i++) this.fish.push({ x: x + Math.random(), y: y + Math.random() * 0.8 - 0.3, z: z + Math.random(), a, t: 0, p: Math.random() * 6, c, s: 0.8 + Math.random() * 0.5, v: 1 }); break; } } }
    this.fish = this.fish.filter((f) => { f.t += dt; const dx = f.x - p.x, dz = f.z - p.z, d = Math.hypot(dx, dz); if (d > 40 || f.t > 90) return false; const flee = d < 3.5 && Math.abs(f.y - p.y) < 3; if (flee) { f.a = Math.atan2(dz, dx); f.v = 4; } else f.v += (0.9 - f.v) * dt; f.a += Math.sin(f.t * 0.6 + f.p) * dt * 0.5; const c = Math.cos(f.a), s = Math.sin(f.a), X = Math.floor(f.x + c * 0.7), Z = Math.floor(f.z + s * 0.7), Y = Math.floor(f.y + 0.15); if (w.id(X, Y, Z) !== B.water) { f.a += dt * 5; if (w.id(Math.floor(f.x), Y, Math.floor(f.z)) !== B.water) return false; } else { f.x += c * f.v * f.s * dt; f.z += s * f.v * f.s * dt; } f.y += Math.sin(f.t * 0.8 + f.p) * dt * 0.08;
      const l = fx.light(f.x, f.y, f.z), k = f.s, w2 = Math.sin(f.t * (6 + f.v * 5) + f.p) * 0.45, yaw = -f.a; fx.batch.add(f.x, f.y, f.z, 0.3 * k, 0.15 * k, 0.08 * k, 0, yaw, 0, f.c, f.c, this.tiles.bubble, l[0], l[1], 0); fx.batch.add(f.x - Math.cos(f.a + w2) * 0.2 * k, f.y, f.z - Math.sin(f.a + w2) * 0.2 * k, 0.13 * k, 0.12 * k, 0.03 * k, 0, -(f.a + w2), 0, f.c, f.c, f.c, l[0], l[1], 0); return true; });
  }
}
