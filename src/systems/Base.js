// La base : foyer (réapparition, soins, repos, zone protégée ; assiégé les nuits rouges) et tourelles.
import { B, T } from '../world/blocks.js';
import { pkey, unkey, offset } from '../world/constants.js';

export const SHIELD = 24; // rayon sans apparition d'ennemis autour du foyer
export const HEARTH = { max: [150, 240, 360, 520], names: ['Foyer de pierre', 'Foyer renforcé', 'Foyer doré', 'Foyer de cristal'], costs: [null, [['cobble', 40], ['metal', 8]], [['gold', 8], ['essence', 30]], [['crystal', 16], ['essence', 70]]] };
const HARM = [0.6, 1, 1.4]; // réglage « Ennemis »
export class Base {
  constructor(game) { this.g = game; this.at = null; this.old = []; this.given = false; this.tier = 0; this.hp = HEARTH.max[0]; this.out = false; this.calm = 99; this.said = 0; this.turrets = new Map(); this.tile = { metal: T('metal'), dark: T('c_black'), fire: T('torch_fire') }; }
  get max() { return HEARTH.max[this.tier]; }
  /** Coup reçu par le foyer ; à zéro il s'éteint jusqu'à l'aube, et la zone n'est plus protégée */
  hurt(n, f, mute) {
    const { g } = this, a = this.at; if (!a || this.out || g.mode !== 'adventure') return; this.hp -= n * HARM[g.settings.danger ?? 1]; this.calm = 0; g.ui.adv.siege?.(); g.fx.burst(a[0], a[1], a[2], B.cobble, 6); g.audio.hit('stone'); if (!mute && this.said < g.clock) { this.said = g.clock + 14; g.ui.toast('Votre foyer est attaqué', 'warn'); } if (this.hp > 0) return;
    this.hp = 0; this.out = true; g.siege.stale = true; g.fx.explosion(a[0] + 0.5, a[1] + 0.6, a[2] + 0.5, 1.6); g.audio.death(); g.ui.discover('Foyer éteint', 'Plus de protection avant l’aube', g.foes.day, 0);
  }
  dawn(held) { this.out = false; this.hp = held ? this.max : this.max * 0.5; }
  cost() { const t = this.tier + 1; return t > 3 ? null : HEARTH.costs[t].map(([k, n]) => [B[k], n]); }
  upgrade() { const c = this.cost(), { inv } = this.g; if (!c || !this.at || c.some(([id, n]) => inv.count(id) < n)) return false; for (const [id, n] of c) inv.take(id, n); const q = this.hp / this.max; this.tier++; this.hp = q * this.max; this.g.audio.forge(); return true; }
  shields(x, z) { return !!this.at && !this.out && Math.hypot(this.at[0] - x, this.at[2] - z) < SHIELD; }
  close(p, r) { return !!this.at && Math.hypot(this.at[0] + 0.5 - p.x, this.at[1] - p.y, this.at[2] + 0.5 - p.z) < r; }
  /** Le dernier foyer posé ou touché devient la base ; les précédents (old) prennent le relais s'il disparaît */
  set(x, y, z) { const { g } = this, k = [x, y, z].join(); this.old = [...this.old, this.at].filter((q) => q && q.join() !== k); this.at = [x, y, z]; g.ui.toast('Votre base est ici : ' + (g.mode === 'adventure' ? `aucun ennemi n’apparaît à moins de ${SHIELD} blocs` : 'la minimap en montre toujours la direction')); }
  lose(x, y, z) { const k = [x, y, z].join(); this.old = this.old.filter((q) => q.join() !== k); if (this.at?.join() !== k) return; this.at = this.old.pop() || null; this.g.ui.toast(this.at ? 'Votre base revient au foyer précédent' : 'Votre base n’a plus de foyer', 'warn'); }
  /** Un foyer offert par monde, hors créatif où les blocs sont illimités */
  give() { const { g } = this; if (this.given || g.mode === 'creative') return; this.given = !!this.at || g.inv.count(B.hearth) > 0 || g.inv.add(B.hearth, 1) === 0; }
  use(x, y, z) {
    const { g } = this, moved = !this.at || this.at.join() !== [x, y, z].join(); if (moved) { this.set(x, y, z); g.audio.discover(); return; } if (this.out) return g.ui.toast('Éteint : il se rallumera à l’aube', 'warn'); if (g.mode !== 'adventure') return g.ui.toast('Le foyer de votre base');
    const near = g.foes.list.some((f) => !f.dead && f.aggro > 0 && f.pos.distanceTo(g.player.pos) < 30); if (g.foes.red) return g.ui.toast('Impossible de dormir pendant une nuit rouge', 'warn'); if (!g.foes.night) return g.ui.toast('On se repose ici la nuit, pour attendre le jour'); if (near) return g.ui.toast('Des ennemis rôdent tout près', 'warn');
    g.ui.adv.sleep(() => { g.hour = 6.05; g.combat.hp = g.combat.max; g.weather.left = Math.min(g.weather.left ?? 60, 60); g.save.save(); });
  }
  /** Où réapparaître : à côté du foyer, sinon au point de départ */
  spot(at = this.at) {
    const w = this.g.world, s = this.g.spawn; if (!at) return [s.x, w.topY(Math.floor(s.x), Math.floor(s.z)) + 1.02, s.z]; const [x, y, z] = at, free = (a, b, c) => !w.collisionBoxes(a, b, c).length;
    for (let r = 1; r < 4; r++) for (let dy = 1; dy >= -2; dy--) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dz)) === r && free(x + dx, y + dy, z + dz) && free(x + dx, y + dy + 1, z + dz) && !free(x + dx, y + dy - 1, z + dz)) return [x + dx + 0.5, y + dy + 0.3, z + dz + 0.5]; return [x + 0.5, y + 1.05, z + 0.5];
  }
  onChunk(c) { for (let i = 0; i < c.blocks.length; i++) if ((c.blocks[i] & 255) === B.turret) this.turrets.set(pkey(c.cx * 16 + (i & 15), i >> 8, c.cz * 16 + (i >> 4 & 15)), { cd: 1, yaw: 0 }); }
  onBlock(x, y, z, a, b) { const A = a & 255, C = b & 255; if (A === C) return; if (A === B.turret) this.turrets.delete(pkey(x, y, z)); if (C === B.turret) this.turrets.set(pkey(x, y, z), { cd: 1, yaw: 0 }); if (C === B.hearth) this.set(x, y, z); if (A === B.hearth) this.lose(x, y, z); }
  update(dt) {
    const { g } = this, w = g.world, me = g.player.pos;
    for (const [k, t] of this.turrets) {
      const [x, y, z] = unkey(k); if (Math.abs(x - me.x) + Math.abs(z - me.z) > 70) continue; const v = w.get(x, y, z); if ((v & 255) !== B.turret) { if (w.isLoaded(x, z)) this.turrets.delete(k); continue; } const o = offset(v), p = [x + o[0] + 0.5, y + o[1] + 0.72, z + o[2] + 0.5]; t.cd -= dt;
      if ((t.scan = (t.scan || 0) - dt) <= 0) { t.scan = 0.3; t.f = null; let bd = 16; for (const f of g.foes.list) { const d = Math.hypot(f.pos.x - p[0], f.pos.y + f.h * 0.6 - p[1], f.pos.z - p[2]); if (f.dead || d > bd) continue; const u = [f.pos.x - p[0], f.pos.y + f.h * 0.6 - p[1], f.pos.z - p[2]].map((q) => q / d * 0.75); if (g.foes.sightline(p.map((q, i) => q + u[i]), [f.pos.x, f.pos.y + f.h * 0.6, f.pos.z])) { bd = d; t.f = f; } } }
      let pitch = 0; if (t.f && !t.f.dead) { const f = t.f, d = [f.pos.x - p[0], 0, f.pos.z - p[2]], l = Math.hypot(d[0], d[2]), T0 = l / 30; d[0] += f.vel.x * T0; d[2] += f.vel.z * T0; d[1] = f.pos.y + f.h * 0.6 - p[1] + 5 * T0 * T0; t.yaw = Math.atan2(d[0], d[2]); pitch = Math.atan2(d[1], l); if (t.cd <= 0) { t.cd = 1.25; const n = Math.hypot(...d), u = d.map((q) => q / n); g.combat.launch({ x: p[0] + u[0] * 0.75, y: p[1] + u[1] * 0.75, z: p[2] + u[2] * 0.75, v: u.map((q) => q * 30), g: 10, dmg: 7.5, turret: true }); g.audio.bow(0.5, ...p); t.kick = 1; } } else t.yaw += dt * 0.35;
      t.kick = Math.max(0, (t.kick || 0) - dt * 6); const s = Math.sin(t.yaw), c = Math.cos(t.yaw), l = g.fx.light(x, y + 1, z), at = (f, r, u, a, b, e, tl) => g.fx.batch.add(p[0] + s * f + c * r, p[1] + u + f * Math.sin(pitch) * 0.9, p[2] + c * f - s * r, a, b, e, 0, t.yaw, 0, tl, tl, tl, l[0], l[1], 0.03); const q = 0.42 - t.kick * 0.12; at(q, 0.09, 0, 0.09, 0.09, 0.42, this.tile.dark); at(q, -0.09, 0, 0.09, 0.09, 0.42, this.tile.dark); at(q + 0.2, 0, 0, 0.32, 0.13, 0.08, this.tile.metal);
    }
    this.calm += dt; if (!this.out && this.hp < this.max && this.calm > 6 && !g.foes.red) this.hp = Math.min(this.max, this.hp + this.max * dt * 0.02); // jamais pendant une nuit rouge
    const a = this.at; if (a && !this.out && w.id(...a) === B.hearth && Math.random() < dt * 9 && Math.hypot(a[0] - me.x, a[2] - me.z) < 40) { const o = offset(w.get(...a)); g.fx.spawn({ x: a[0] + o[0] + 0.35 + Math.random() * 0.3, y: a[1] + o[1] + 0.8, z: a[2] + o[2] + 0.35 + Math.random() * 0.3, vy: 0.9, tile: this.tile.fire, glow: 0.9, g: -0.7, life: 0.9, size: 0.06, hit: false }); }
  }
  serialize() { return { at: this.at, old: this.old, given: this.given, hp: this.hp, out: this.out, tier: this.tier }; }
  deserialize(d) { if (Array.isArray(d)) d = { at: d }; this.at = d?.at || null; this.old = d?.old || []; this.given = !!d?.given; this.tier = d?.tier | 0; this.hp = d?.hp ?? this.max; this.out = !!d?.out; } // tableau seul : anciennes sauvegardes
}
