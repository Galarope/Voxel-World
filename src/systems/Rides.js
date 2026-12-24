// Montures : la barque sur l'eau, le cheval sur terre. Tant qu'on y est assis, c'est elles qui portent le joueur.
import * as THREE from 'three';
import { move, rayBox } from '../player/physics.js';
import { B } from '../world/blocks.js';
import { boxes } from '../world/models.js';

const TAU = Math.PI * 2, wrap = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI, SIZE = 2.3;

export class Rides {
  constructor(game) { this.g = game; this.boats = []; this.seat = null; }
  get on() { return !!this.seat; }
  /** Hauteur des yeux une fois assis */
  get eye() { return this.seat?.boat ? 1.3 : this.seat.h + 0.9; }
  launch(x, y, z, yaw) { const b = { boat: true, pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), yaw, hw: 0.68, h: 0.6, step: 0.3, onGround: false, sp: 0, rock: Math.random() * 6 }; this.boats.push(b); return b; }
  target(max) { const { g } = this, e = g.player.eye, d = g.player.forward; let best = null, bt = Math.min(max, 4.5); for (const b of this.boats) { if (b === this.seat) continue; const r = rayBox([e.x, e.y, e.z], d, [b.pos.x - 0.8, b.pos.y - 0.1, b.pos.z - 0.8, b.pos.x + 0.8, b.pos.y + 0.75, b.pos.z + 0.8]); if (r && r[0] < bt) { bt = r[0]; best = b; } } return best; }
  mount(s) {
    const { g } = this; if (this.seat || (!s.boat && !(s.K.ride && s.tame && s.age >= 1))) return false; this.seat = s; g.player.flying = false; g.powers.release(); if (!s.boat) { s.act = null; s.happy = s.panic = 0; s.love = 0; s.step = 1.1; g.audio.animal(s.K.voice, s.pos.x, s.pos.y, s.pos.z, 1.1); g.discovery.find('ride_horse', 'En selle', 'Une prairie, un cheval, l’horizon'); } else { g.audio.place('wood', s.pos.x, s.pos.y, s.pos.z); g.discovery.find('ride_boat', 'À flot', 'Le large n’attend que vous'); }
    g.ui.toast(`${g.input.label('KeyC')} pour ${s.boat ? 'débarquer' : 'descendre'}`); this.place(); return true;
  }
  /** quiet : le joueur est emmené ailleurs, on ne cherche pas où le poser */
  leave(quiet) {
    const { g } = this, s = this.seat, w = g.world, p = g.player; if (!s) return; this.seat = null; if (!s.boat) { s.step = 0.55; s.wait = 4; s.go = 0; g.animals.tame(s); } if (quiet) return; const free = (x, y, z) => !w.collisionBoxes(x, y, z).length;
    for (const r of [1.2, 1.9]) for (let i = 0; i < 10; i++) { const a = s.yaw + Math.PI / 2 + i * TAU / 10, x = s.pos.x + Math.cos(a) * r, z = s.pos.z + Math.sin(a) * r, X = Math.floor(x), Z = Math.floor(z); for (const dy of [0, 1, -1]) { const Y = Math.floor(s.pos.y + 0.2) + dy; if (free(X, Y, Z) && free(X, Y + 1, Z) && !free(X, Y - 1, Z)) { p.teleport(x, Y + 0.02, z); return; } } } p.teleport(s.pos.x, s.pos.y + 0.7, s.pos.z);
  }
  pick(b) { const { g } = this; if (b === this.seat) return; this.boats.splice(this.boats.indexOf(b), 1); g.fx.burst(Math.floor(b.pos.x), b.pos.y, Math.floor(b.pos.z), B.planks_oak, 16); g.audio.break('wood', b.pos.x, b.pos.y, b.pos.z); if (g.mode !== 'creative') g.pickups.drop(B.boat, 1, b.pos.x, b.pos.y + 0.5, b.pos.z); }
  place() { const p = this.g.player, s = this.seat; p.pos.set(s.pos.x, s.pos.y + (s.boat ? 0.12 : 0), s.pos.z); p.vel.copy(s.vel); p.onGround = true; }

  /** Appelé par le joueur à la place de ses propres pas */
  drive(dt) {
    const { g } = this, s = this.seat, k = g.input, w = g.world; if (k.pressed('crouch') && g.state === 'play') return this.leave(); if (!s.boat && !g.animals.list.includes(s)) { this.seat = null; return; } dt = Math.min(dt, 0.05); const f = k.axis('fwd'), q = k.axis('side'), fast = k.down('sprint');
    if (s.boat) { const wet = this.float(s, dt), top = wet ? (fast ? 13 : 9.5) : 1.2; s.sp += (f * (f < 0 ? top * 0.45 : top) - s.sp) * Math.min(1, dt * (wet ? 1.3 : 5)); s.yaw -= q * dt * (1.1 + Math.min(1, Math.abs(s.sp) / 5)) * (wet ? 1 : 0.4) * (s.sp < -0.5 ? -1 : 1); const e = Math.min(1, dt * 3.4); s.vel.x += (-Math.sin(s.yaw) * s.sp - s.vel.x) * e; s.vel.z += (-Math.cos(s.yaw) * s.sp - s.vel.z) * e; const c = this.slide(s, dt); if (c.x || c.z) s.sp *= Math.exp(-dt * 8); s.lean = (s.lean || 0) + (q * Math.min(1, Math.abs(s.sp) / 8) * 0.12 - (s.lean || 0)) * Math.min(1, dt * 4); if (wet && Math.abs(s.sp) > 3 && Math.random() < dt * 22) g.fx.splash(s.pos.x + Math.sin(s.yaw) * 1.1, s.pos.y + 0.25, s.pos.z + Math.cos(s.yaw) * 1.1, 2); } else {
      const a = g.player.yaw, sin = Math.sin(a), cos = Math.cos(a), l = Math.hypot(f, q), wet = w.id(Math.floor(s.pos.x), Math.floor(s.pos.y + 0.5), Math.floor(s.pos.z)) === B.water, top = l ? (wet ? 3 : fast ? 14 : 8) * g.buffs.k('speed') : 0, x = l ? (-sin * f + cos * q) / l : 0, z = l ? (-cos * f - sin * q) / l : 0; s.sp = (s.sp || 0) + (top - (s.sp || 0)) * Math.min(1, dt * (top > (s.sp || 0) ? 1.7 : 5)); if (l) { s.ty = Math.atan2(-x, -z); const t = wrap(s.ty - s.yaw) * Math.min(1, dt * 5); s.yaw += t; s.turning = t / dt; } else s.turning = 0; const e = Math.min(1, dt * (s.onGround ? 7 : 1.5)); s.vel.x += (-Math.sin(s.yaw) * s.sp - s.vel.x) * e; s.vel.z += (-Math.cos(s.yaw) * s.sp - s.vel.z) * e;
      s.vel.y = wet ? s.vel.y + (2 - s.vel.y) * dt * 5 : Math.max(-34, s.vel.y - 25 * dt); if (k.down('jump') && s.onGround) { s.vel.y = 10.4 * g.buffs.k('jump'); s.onGround = false; s.squash = 0.14; } const vy = s.vel.y, c = this.slide(s, dt); if (c.x || c.z) s.sp *= Math.exp(-dt * 6); if (c.y && vy < -20) g.combat.landed(vy * 0.8); s.wet = wet; s.go = l ? 1 : 0; s.fast = 1; s.eyes = null; s.dist = 0;
      if (s.onGround && Math.hypot(s.vel.x, s.vel.z) > 3 && (this.trot = (this.trot || 0) + dt * Math.hypot(s.vel.x, s.vel.z)) > 2.6) { this.trot = 0; const v = w.get(Math.floor(s.pos.x), Math.floor(s.pos.y - 0.2), Math.floor(s.pos.z)); if (v & 255) { g.audio.step('dirt', 1); g.fx.dust(s.pos.x, s.pos.y, s.pos.z, v, 4, 2); } }
    } this.place();
  }
  slide(s, dt) { const c = move(this.g.world, s, s.vel.x * dt, s.vel.y * dt, s.vel.z * dt); s.onGround = c.ground; if (c.x) s.vel.x = 0; if (c.z) s.vel.z = 0; if (c.y) s.vel.y = 0; s.stepped = 0; return c; }
  /** Pousse la barque vers la surface. Retourne true si elle flotte */
  float(b, dt) { const w = this.g.world, x = Math.floor(b.pos.x), z = Math.floor(b.pos.z); let Y = Math.floor(b.pos.y) + 2, i = 0; while (i < 4 && w.id(x, Y, z) !== B.water) { Y--; i++; } if (i > 3 || (i > 2 && b.pos.y > Y + 1.3)) { b.vel.y = Math.max(-25, b.vel.y - 22 * dt); return false; } const want = Y + 0.62; b.vel.y += (Math.max(-5, Math.min(4, (want - b.pos.y) * 7)) - b.vel.y) * Math.min(1, dt * 9); return Math.abs(want - b.pos.y) < 0.7; }

  update(dt) {
    const { g } = this, p = g.player.pos, t = g.clock; for (const b of this.boats) {
      if (Math.abs(b.pos.x - p.x) + Math.abs(b.pos.z - p.z) > 110 || !g.world.isLoaded(Math.floor(b.pos.x), Math.floor(b.pos.z))) continue; if (b !== this.seat) { this.float(b, Math.min(dt, 0.05)); const q = Math.exp(-dt * 1.6); b.vel.x *= q; b.vel.z *= q; b.sp *= q; this.slide(b, Math.min(dt, 0.05)); if (b.pos.y < -10) b.pos.y = 120; }
      const s = Math.sin(b.yaw), c = Math.cos(b.yaw), roll = (b.lean || 0) + Math.sin(t * 1.3 + b.rock) * 0.025, up = b.pos.y + Math.sin(t * 1.7 + b.rock) * 0.03, l = g.fx.light(b.pos.x, b.pos.y + 0.6, b.pos.z); for (const { b: q, t: k } of boxes(B.boat)) { const x = ((q[0] + q[3]) / 32 - 0.5) * SIZE, y = ((q[1] + q[4]) / 32 - 0.12) * SIZE, z = ((q[2] + q[5]) / 32 - 0.5) * SIZE; g.fx.big.add(b.pos.x + x * c + z * s, up + y - x * roll, b.pos.z - x * s + z * c, (q[3] - q[0]) / 16 * SIZE, (q[4] - q[1]) / 16 * SIZE, (q[5] - q[2]) / 16 * SIZE, 0, b.yaw, 0, k[0], k[1], k[2], l[0], l[1], 0.02); }
    }
  }
  serialize() { return this.boats.map((b) => [b.pos.x, b.pos.y, b.pos.z, b.yaw].map((v) => +v.toFixed(2))); }
  deserialize(d) { this.boats = []; for (const [x, y, z, a] of d || []) this.launch(x, y, z, a); }
}
