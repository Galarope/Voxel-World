// Mécanismes : propagation des signaux entre sources, câbles et récepteurs.
//  source (levier, bouton, plaque, horloge, capteur, inverseur) → câbles → récepteur
import { B, BLOCKS, CABLED } from '../world/blocks.js';
import { DIR6, OPP, ON, V, pkey, unkey } from '../world/constants.js';

const SRC = new Set([B.lever, B.button, B.plate, B.clock, B.sensor]);
const SINK = new Set(BLOCKS.filter((b) => b?.sink).map((b) => b.id));
const PERIOD = [2, 1, 0.5, 0.25];
const TICK = 0.1;

export class Signals {
  constructor(game) { this.g = game; this.dirty = new Set(); this.power = new Map(); this.timers = new Map(); this.clocks = new Set(); this.sensors = new Set(); this.fans = new Set(); this.acc = 0; this.time = 0; }
  onChunk(c) { // recense les blocs actifs d'un chunk chargé
    for (let i = 0; i < c.blocks.length; i++) {
      const v = c.blocks[i], id = v & 255; if (id < 70 || (id > 90 && id !== B.dart) || !CABLED[id]) continue;
      const k = pkey(c.cx * 16 + (i & 15), i >> 8, c.cz * 16 + (i >> 4 & 15)), on = (v >> 8) & ON;
      if (id === B.clock) this.clocks.add(k); else if (id === B.sensor) this.sensors.add(k); else if (id === B.fan && on) this.fans.add(k); else if ((id === B.button || id === B.plate) && on) this.timers.set(k, 0.3);
      else if (id === B.inverter) this.dirty.add(k);
    }
  }
  onBlock(x, y, z, a, b) {
    const ia = a & 255, ib = b & 255; if (!CABLED[ia] && !CABLED[ib]) return;
    const k = pkey(x, y, z);
    if (ia !== ib) { this.clocks.delete(k); this.sensors.delete(k); this.fans.delete(k); this.timers.delete(k); this.power.delete(k); if (SINK.has(ib)) this.power.set(k, false); if (ib === B.clock) this.clocks.add(k); if (ib === B.sensor) this.sensors.add(k); }
    if (ib === B.fan) { if ((b >> 8) & ON) this.fans.add(k); else this.fans.delete(k); }
    this.dirty.add(k); for (const d of DIR6) this.dirty.add(pkey(x + d[0], y + d[1], z + d[2]));
  }
  setOn(x, y, z, on) { const w = this.g.world, v = w.get(x, y, z), m = v >> 8, n = on ? m | ON : m & ~ON; if (n !== m) w.set(x, y, z, V(v & 255, n)); }
  // Le voisin dans la direction f alimente-t-il cette cellule ?
  supply(x, y, z, f) {
    const d = DIR6[f], v = this.g.world.get(x + d[0], y + d[1], z + d[2]), id = v & 255; if (!((v >> 8) & ON)) return false;
    return id === B.cable || SRC.has(id) || (id === B.inverter && ((v >> 8) & 7) === OPP[f]);
  }
  powered(x, y, z) { for (let f = 0; f < 6; f++) if (this.supply(x, y, z, f)) return true; return false; }

  update(dt) {
    this.time += dt; this.acc += dt; if (this.acc < TICK) return; this.acc %= TICK;
    const { g } = this, w = g.world;
    for (const [k, t] of this.timers) if (t - TICK <= 0) { this.timers.delete(k); const p = unkey(k); if (w.isLoaded(p[0], p[2])) { this.setOn(...p, false); if (w.id(...p) === B.button) g.audio.click(false, ...p); } } else this.timers.set(k, t - TICK);
    for (const e of g.walkers()) { this.press(Math.floor(e.pos.x), Math.floor(e.pos.y + 0.05), Math.floor(e.pos.z)); const s = g.world.shiftedAt(e.pos.x, e.pos.y + 0.05, e.pos.z); if (s) this.press(s.x, s.y, s.z); }
    for (const k of this.clocks) { const p = unkey(k); if (!w.isLoaded(p[0], p[2])) { this.clocks.delete(k); continue; } const v = w.get(...p); this.setOn(...p, Math.floor(this.time / PERIOD[(v >> 8) & 3]) & 1); }
    const night = g.sky.night > 0.45; for (const k of this.sensors) { const p = unkey(k); if (!w.isLoaded(p[0], p[2])) { this.sensors.delete(k); continue; } this.setOn(...p, night); }
    if (this.dirty.size) this.solve();
  }
  press(x, y, z) { const v = this.g.world.get(x, y, z); if ((v & 255) !== B.plate) return; if (!((v >> 8) & ON)) { this.setOn(x, y, z, true); this.g.audio.click(true, x, y, z); } this.timers.set(pkey(x, y, z), 0.35); }

  solve() {
    const w = this.g.world, todo = this.dirty; this.dirty = new Set(); const seen = new Set(), sinks = new Set(), inv = [], set = [];
    for (const k of todo) {
      const [x, y, z] = unkey(k); if (!w.isLoaded(x, z)) continue; const v = w.get(x, y, z), id = v & 255;
      if (SINK.has(id)) sinks.add(k); else if (id === B.inverter) inv.push([x, y, z, v]); else if (id === B.cable && !seen.has(k)) {
        // Inonde le réseau de câbles relié
        const net = [[x, y, z, v]]; seen.add(k); let on = false;
        for (let i = 0; i < net.length && net.length < 4096; i++) { const [a, b, c] = net[i]; for (let f = 0; f < 6; f++) { const d = DIR6[f], X = a + d[0], Y = b + d[1], Z = c + d[2], n = w.get(X, Y, Z); if ((n & 255) === B.cable) { const q = pkey(X, Y, Z); if (!seen.has(q)) { seen.add(q); net.push([X, Y, Z, n]); } } else if (!on && this.supply(a, b, c, f)) on = true; } }
        for (const [a, b, c, n] of net) if (!!((n >> 8) & ON) !== on) set.push([a, b, c, on]);
      }
    }
    for (const [x, y, z, v] of inv) { const m = (v >> 8) & 7, on = !this.supply(x, y, z, OPP[m]); if (!!((v >> 8) & ON) !== on) set.push([x, y, z, on]); }
    for (const s of set) this.setOn(...s); // marque à nouveau les voisins : la suite se résout au prochain tick
    for (const k of sinks) this.sink(k, ...unkey(k));
  }
  sink(k, x, y, z) {
    const { g } = this, w = g.world, v = w.get(x, y, z), id = v & 255; let on = this.powered(x, y, z);
    if (BLOCKS[id].orient === 'door') { const up = (v >> 8) & 4; if (up) { y--; k = pkey(x, y, z); } on = this.powered(x, y, z) || this.powered(x, y + 1, z); }
    const was = this.power.get(k); this.power.set(k, on);
    if (id === B.slamp || id === B.phantom) { if (!!((v >> 8) & ON) !== on) { this.setOn(x, y, z, on); if (id === B.phantom) g.fx.sparks(x + 0.5, y + 0.5, z + 0.5, 35, 0); } return; }
    if (id === B.dart) { if (on && !was) this.shoot(x, y, z, (v >> 8) & 7); return; }
    if (was === undefined || was === on) return;
    if (BLOCKS[id].orient === 'door') return g.setDoor(x, y, z, on);
    if (id === B.fan) { this.setOn(x, y, z, on); return; }
    if (id === B.stop) { this.setOn(x, y, z, on); if (on) g.platforms.call(x, y, z); return; }
    if (!on) return;
    if (id === B.tnt || id === B.mega_tnt) g.explosions.ignite(x, y, z); else if (id === B.platform) g.platforms.launch(x, y, z); else if (id === B.note) g.playNote(x, y, z); else if (id === B.firework) g.launchFirework(x, y, z);
  }

  /** Lance-fléchettes : droit devant, sur tout ce qui passe */
  shoot(x, y, z, f) { const { g } = this, d = DIR6[f] || DIR6[0]; g.combat.launch({ x: x + 0.5 + d[0] * 0.7, y: y + 0.5 + d[1] * 0.7, z: z + 0.5 + d[2] * 0.7, v: d.map((q) => q * 24), g: 5, dmg: 4, trap: true, label: 'Percé par une fléchette' }); g.audio.bow(0.55, x, y, z); g.fx.sparks(x + 0.5 + d[0] * 0.6, y + 0.5 + d[1] * 0.6, z + 0.5 + d[2] * 0.6, g.fx.rainTile, 4, 1, 0.3); }

  // Souffleurs : poussent joueur, animaux et particules
  wind(dt) {
    const { g } = this, w = g.world, me = g.player.pos;
    for (const k of this.fans) {
      const [x, y, z] = unkey(k); if (Math.abs(x - me.x) + Math.abs(z - me.z) > 60) continue; const v = w.get(x, y, z); if ((v & 255) !== B.fan) { this.fans.delete(k); continue; }
      const f = (v >> 8) & 7, d = DIR6[f]; let len = 0; while (len < 12 && !w.collisionBoxes(x + d[0] * (len + 1), y + d[1] * (len + 1), z + d[2] * (len + 1)).length) len++;
      if (Math.random() < dt * 14) { const q = 0.35; g.fx.spawn({ x: x + 0.5 + d[0] * 0.6 + (Math.random() - 0.5) * q * 2, y: y + 0.5 + d[1] * 0.6 + (Math.random() - 0.5) * q * 2, z: z + 0.5 + d[2] * 0.6 + (Math.random() - 0.5) * q * 2, vx: d[0] * 9, vy: d[1] * 9, vz: d[2] * 9, tile: g.fx.rainTile, g: 0, drag: 0.3, life: len / 9, size: 0.06, glow: 0.3, hit: false }); }
      for (const e of g.walkers()) {
        const r = [e.pos.x - x - 0.5, e.pos.y + 0.6 - y - 0.5, e.pos.z - z - 0.5], a = r[0] * d[0] + r[1] * d[1] + r[2] * d[2]; if (a < 0 || a > len + 1) continue;
        if (Math.hypot(r[0] - d[0] * a, r[1] - d[1] * a, r[2] - d[2] * a) > 0.95 || e.flying) continue;
        const s = (1 - a / (len + 3)) * 60 * dt; e.vel.x += d[0] * s; e.vel.z += d[2] * s; if (d[1] > 0) { e.vel.y = Math.min(13, e.vel.y + s + 14 * dt); } else e.vel.y += d[1] * s;
      }
    }
  }
}
