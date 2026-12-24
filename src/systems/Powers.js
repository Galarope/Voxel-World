// Pouvoirs reçus des sanctuaires : double saut, planeur, ruée, grappin, ailes. Un pouvoir = une entrée ici + sa règle de mouvement.
import { T } from '../world/blocks.js';
import { raycast } from '../player/physics.js';

const REACH = 38, DASH = 1.5, WIND = 32; // portée du grappin ; recharge de la ruée ; secondes de vol
/** key : touche (nom de la touche d'origine) ; how : mode d'emploi affiché au moment du don */
export const POWERS = {
  jump: { name: 'Double saut', icon: 'M12 4v9M8 8l4-4 4 4M6 20h12M8 16h8', text: 'Sautez une seconde fois en l’air', how: (g) => `${g.input.label('Space')} en l’air : un second saut` },
  dash: { name: 'Ruée', key: 'KeyT', icon: 'M3 8h9M3 12h13M3 16h9M15 6l6 6-6 6', text: 'Un élan foudroyant, sans danger tant qu’il dure', how: (g) => `${g.input.label('KeyT')} : foncer, sans danger tant que dure l’élan` },
  glide: { name: 'Planeur', icon: 'M2 12c5-7 15-7 20 0-5-2-15-2-20 0zM12 9v11', text: 'Gardez la touche de saut enfoncée en tombant', how: (g) => `Gardez ${g.input.label('Space')} enfoncé en tombant : vous planez` },
  grapple: { name: 'Grappin', key: 'KeyV', icon: 'M4 20L15 9M12 5l7 0 0 7M19 5l-6 6', text: 'S’accroche au bloc visé et vous y tire', how: (g) => `${g.input.label('KeyV')} : le grappin vous tire vers le bloc visé` },
  wings: { name: 'Ailes', icon: 'M12 8c-3-5-8-5-10-3 1 6 5 9 10 9 5 0 9-3 10-9-2-2-7-2-10 3zM12 14v6', text: 'Sautez deux fois de suite pour voler ; le souffle revient au sol', how: (g) => `${g.input.label('Space')} deux fois : vous volez, tant que le souffle tient` },
};

export class Powers {
  constructor(game) { this.g = game; this.tap = 0; this.left = 0; this.gliding = false; this.cd = 0; this.dashT = 0; this.hook = null; this.wind = 1; this.tile = { rope: T('planks_dark'), a: T('c_orange'), b: T('c_white'), hot: T('c_yellow') }; }
  has(p) { return this.g.quest.power(p); }
  gain(p) { this.wind = 1; this.left = p === 'jump' ? 1 : this.left; }
  /** Le joueur quitte le sol d'un saut normal */
  hop() { this.tap = this.g.input.taps; this.left = this.has('jump') ? 1 : 0; }

  /** Au sol ou en l'air, hors eau et vol. jump : touche tenue */
  air(dt, jump, ladder) {
    const { g } = this, p = g.player, v = p.vel; this.gliding = false; if (p.onGround || ladder || p.coyote > 0) { this.tap = g.input.taps; this.left = this.has('jump') ? 1 : 0; return; }
    if (this.left > 0 && g.input.taps !== this.tap && !this.hook) { this.tap = g.input.taps; this.left--; v.y = 8.7 * g.buffs.k('jump'); g.audio.whoosh(1.2); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; g.fx.spawn({ x: p.pos.x + Math.cos(a) * 0.4, y: p.pos.y, z: p.pos.z + Math.sin(a) * 0.4, vx: Math.cos(a) * 3, vy: -1, vz: Math.sin(a) * 3, tile: this.tile.b, g: 0, drag: 3, life: 0.4, size: 0.1, glow: 0.4, hit: false }); } }
    if (jump && v.y < -1.2 && !this.hook && this.has('glide')) { this.gliding = true; const f = p.forward, l = Math.hypot(f[0], f[2]) || 1, dive = Math.max(0, -p.pitch), sp = 10 + dive * 7, k = 1 - Math.exp(-dt * 1.7); v.x += (f[0] / l * sp - v.x) * k; v.z += (f[2] / l * sp - v.z) * k; v.y += 25 * dt; v.y += (-2.1 - dive * 5 - v.y) * Math.min(1, dt * 6); }
  }
  /** Ruée et grappin : ils commandent la vitesse */
  drive(dt) {
    const { g } = this, p = g.player, v = p.vel; if (this.dashT > 0) { this.dashT -= dt; const s = 25 * (this.dashT > 0 ? 1 : 0.4); v.x = this.dir[0] * s; v.z = this.dir[1] * s; v.y = Math.max(v.y, p.flying ? v.y : 0.5); }
    const h = this.hook; if (!h) return; h.t += dt; const d = [h.p[0] - p.pos.x, h.p[1] - p.pos.y - 0.9, h.p[2] - p.pos.z], l = Math.hypot(...d), sp = Math.hypot(v.x, v.y, v.z); h.jam = p.hitWall && sp < 3 ? (h.jam || 0) + dt : 0;
    if (g.input.taps !== h.tap || l < 1.7 || h.t > 4 || h.jam > 0.35) { this.release(true); return; } const k = Math.min(1, dt * 7), q = Math.min(24, 9 + h.t * 40); v.x += (d[0] / l * q - v.x) * k; v.y += (d[1] / l * q + 0.4 - v.y) * k; v.z += (d[2] / l * q - v.z) * k; p.onGround = false; p.coyote = 0;
  }
  release(hop) { if (!this.hook) return; this.hook = null; this.tap = this.g.input.taps; this.left = this.has('jump') ? 1 : 0; const v = this.g.player.vel; if (hop) v.y = Math.max(v.y, 7.5); }
  dash() { const { g } = this, p = g.player; if (!this.has('dash') || this.cd > 0 || g.rides.on) return; const f = g.input.axis('fwd'), s = g.input.axis('side'), l = Math.hypot(f, s), a = p.yaw, F = l ? f / l : 1, S = l ? s / l : 0; this.dir = [-Math.sin(a) * F + Math.cos(a) * S, -Math.cos(a) * F - Math.sin(a) * S]; this.dashT = 0.2; this.cd = DASH; this.release(); g.combat.safe = Math.max(g.combat.safe, 0.32); g.audio.whoosh(1.5); }
  grapple() {
    const { g } = this, p = g.player; if (!this.has('grapple') || g.rides.on) return; if (this.hook) return this.release(true); const e = p.eye, h = raycast(g.world, [e.x, e.y, e.z], p.forward, REACH, true); if (!h) { g.audio.ui('back'); return g.tools.hint('Trop loin pour le grappin'); }
    p.flying = false; this.hook = { p: [h.point.x + h.n[0] * 0.3, h.point.y + h.n[1] * 0.3 + (h.n[1] > 0 ? 1 : 0), h.point.z + h.n[2] * 0.3], at: [h.point.x, h.point.y, h.point.z], t: 0, tap: g.input.taps }; if (p.onGround) p.vel.y = 6; g.audio.bow(0.8); g.audio.thunk(h.point.x, h.point.y, h.point.z); g.fx.chip(h.point, h.n, h.v);
  }
  /** Peut-on s'envoler ? (hors créatif, il faut les ailes et du souffle) */
  fly() { return this.has('wings') && this.wind > 0.08; }

  update(dt) {
    const { g } = this, p = g.player, b = g.fx.batch; this.cd = Math.max(0, this.cd - dt); if (g.mode !== 'creative') { if (p.flying) { this.wind -= dt / WIND; if (this.wind <= 0) { this.wind = 0; p.flying = false; g.ui.toast('À bout de souffle : posez-vous un instant', 'warn'); } } else if (p.onGround || p.wasWater) this.wind = Math.min(1, this.wind + dt / 7); } else this.wind = 1;
    if (this.dashT > 0) for (let i = 0; i < 4; i++) g.fx.spawn({ x: p.pos.x + Math.random() - 0.5, y: p.pos.y + Math.random() * 1.6, z: p.pos.z + Math.random() - 0.5, tile: this.tile.hot, glow: 0.9, g: 0, life: 0.35, size: 0.08, hit: false });
    if (this.gliding) { const s = Math.sin(p.yaw), c = Math.cos(p.yaw), l = g.fx.light(p.pos.x, p.pos.y + 3, p.pos.z), y = p.pos.y + 2.6, X = p.pos.x - s * 0.45, Z = p.pos.z - c * 0.45; for (let i = -3; i <= 3; i++) { const q = Math.abs(i); b.add(X + c * i * 0.52, y - q * q * 0.055, Z - s * i * 0.52, 0.52, 0.07, 1.6 - q * 0.17, 0, p.yaw, 0, ...Array(3).fill(i & 1 ? this.tile.b : this.tile.a), l[0], l[1], 0.05); } if (Math.random() < dt * 12) g.fx.spawn({ x: p.pos.x + rand(2), y: y - 0.3, z: p.pos.z + rand(2), vx: p.vel.x * 0.3, vz: p.vel.z * 0.3, tile: this.tile.b, g: 0, life: 0.5, size: 0.04, glow: 0.3, hit: false }); }
    const h = this.hook; if (h) { const f = p.forward, a = [p.eye.x + f[0] * 0.5 - f[2] * 0.3, p.eye.y - 0.35, p.eye.z + f[2] * 0.5 + f[0] * 0.3], d = h.at.map((q, i) => q - a[i]), n = Math.hypot(...d), u = d.map((q) => q / n), k = Math.min(1, h.t * 9); line(g, a, u, n * k, 0.035, this.tile.rope); }
  }
  serialize() { return { wind: this.wind }; }
  deserialize(d) { this.wind = d?.wind ?? 1; }
}
const rand = (a) => (Math.random() * 2 - 1) * a;
/** Un trait droit (corde, fil) de a dans la direction u, long de n */
export function line(g, a, u, n, w, t) { const l = g.fx.light(...a), y = Math.asin(Math.max(-1, Math.min(1, u[0]))), x = Math.atan2(-u[1], u[2]); g.fx.batch.add(a[0] + u[0] * n / 2, a[1] + u[1] * n / 2, a[2] + u[2] * n / 2, w, w, n, x, y, 0, t, t, t, l[0], l[1], 0.05); }
