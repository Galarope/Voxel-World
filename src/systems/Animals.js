// Les animaux : ils broutent, dorment, suivent qui les nourrit, font des petits, donnent lait, laine et œufs. Rien ne leur fait de mal.
// Sauvages, ils vont et viennent avec le paysage ; apprivoisés (nourris ou caressés), ils restent et sont sauvegardés.
import * as THREE from 'three';
import { move, rayBox } from '../player/physics.js';
import { B, BLOCKS, CONNECT, OPAQUE } from '../world/blocks.js';
import { SEA, unkey, V } from '../world/constants.js';
import { Beast, KINDS } from '../render/beasts.js';
import { giveMaterial, takeMaterial } from '../combat/VoxelBody.js';

const GROW = 480, REST = 200, LOVE = 40, WOOL = 220, CROWD = 14, KEEP = 60; // secondes ; bêtes de la même espèce par enclos ; bêtes apprivoisées par monde
const TAU = Math.PI * 2, wrap = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI, rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), GROUND = [B.grass, B.dry_grass, B.snow_grass, B.sand];
for (const k in KINDS) KINDS[k].eats = KINDS[k].food.map((f) => B[f]);

export class Animals {
  constructor(game, scene) { this.g = game; this.scene = scene; this.list = []; this.t = 2; }
  dispose() { this.list.forEach((a) => this.free(a)); this.list = []; }
  free(a) { this.scene.remove(a.obj); a.beast.dispose(); giveMaterial(a.mat); }
  spawn(kind, x, y, z, o = {}) {
    const K = KINDS[kind], alt = o.alt ?? (Math.random() * (K.alt?.length || 1)) | 0, a = { kind, K, age: 1, tame: false, shorn: 0, rest: 0, love: 0, egg: rnd(90, 240), pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), step: 0.55, onGround: false, yaw: Math.random() * TAU, ty: 0, go: 0, wait: Math.random() * 3, ph: Math.random() * 6, happy: 0, squash: 0, panic: 0, talk: rnd(4, 18), blink: rnd(1, 5), act: null, actT: 0, home: null, seen: this.g.farm?.clock || 0, m: { graze: 0, down: 0, look: [0, 0], ear: 0, wag: 0, flap: 0, gal: 0, spd: 0 }, ...o, alt };
    a.ty = a.yaw; a.mat = takeMaterial(); a.beast = new Beast(kind, alt, this.look(a), a.mat); a.obj = a.beast.mesh; a.obj.position.copy(a.pos); this.scene.add(a.obj); this.size(a); if (a.tame) a.home ??= [x, z]; this.list.push(a); return a;
  }
  look(a) { return { shorn: a.shorn > 0, tame: a.tame, baby: a.age < 1 }; }
  dress(a) { a.beast.dress(a.kind, a.alt, this.look(a)); }
  size(a) { a.k = 0.48 + 0.52 * a.age; a.hw = a.K.hw * (0.4 + 0.6 * a.age); a.h = a.K.h * a.k; }

  populate(dt) {
    this.t -= dt; if (this.t > 0) return; this.t = 0.8; const { g } = this, p = g.player.pos, w = g.world, max = Math.min(92, w.radius * 16 - 8); let wild = 0;
    this.list = this.list.filter((a) => { if (a === g.rides.seat) return true; const far = Math.hypot(a.pos.x - p.x, a.pos.z - p.z) > max; if (a.tame) return true; if (far) this.free(a); else wild++; return !far; });
    if (wild >= g.settings.animals) return; const ang = Math.random() * TAU, d = 20 + Math.random() * 42, x = Math.floor(p.x + Math.cos(ang) * d), z = Math.floor(p.z + Math.sin(ang) * d); if (!w.isLoaded(x, z)) return;
    const y = w.topY(x, z), top = w.id(x, y, z), wet = top === B.water || w.id(x, y + 1, z) === B.water; if (!wet && !GROUND.includes(top)) return; const bio = w.gen.biomeAt(x, z);
    if (wet) { if (bio === 'snow' || bio === 'desert' || Math.random() < 0.6 || this.list.filter((a) => a.kind === 'duck').length > 5) return; const n = 2 + (Math.random() * 3 | 0), alt = Math.random() * 3 | 0; for (let i = 0; i < n; i++) this.spawn('duck', x + 0.5 + rnd(-1.5, 1.5), SEA + 0.9, z + 0.5 + rnd(-1.5, 1.5), { alt: i ? (alt + 1) % 3 : alt }); return; }
    const pool = Object.keys(KINDS).filter((k) => KINDS[k].biomes.includes(bio)); if (!pool.length) return; const kind = pool[(Math.random() * pool.length) | 0], n = kind === 'capy' ? 1 : 2 + (Math.random() * 2 | 0), alt = Math.random() < 0.7 ? 0 : undefined;
    for (let i = 0; i < n; i++) { const X = x + i * 1.8, yy = w.topY(Math.floor(X), z); if (Math.abs(yy - y) < 3 && GROUND.includes(w.id(Math.floor(X), yy, z))) this.spawn(kind, X + 0.5, yy + 1.01, z + 0.5 + rnd(-0.8, 0.8), { alt, age: i === 2 ? 0.2 : 1 }); }
  }

  update(dt) {
    this.populate(dt); const { g } = this, w = g.world, farm = g.farm, held = g.state === 'play' && g.tools.build ? g.inv.heldId : 0; dt = Math.min(dt, 0.05);
    for (const a of this.list) {
      const on = w.isLoaded(Math.floor(a.pos.x), Math.floor(a.pos.z)); a.obj.visible = on; if (!on) continue;
      if (farm.clock - a.seen > 3) this.late(a, Math.min(3600, farm.clock - a.seen)); a.seen = farm.clock; this.live(a, dt); if (a !== g.rides.seat) { this.think(a, dt, held); this.walk(a, dt); } this.animate(a, dt);
    }
    this.jostle();
  }
  /** Temps passé loin du joueur : il a compté aussi pour elles */
  late(a, t) { if (a.age < 1) { a.age = Math.min(1, a.age + t / GROW); this.size(a); this.dress(a); } a.rest = Math.max(0, a.rest - t); if (a.shorn > 0 && (a.shorn -= t) <= 0) this.dress(a); a.egg = Math.max(1, a.egg - t); }
  live(a, dt) {
    const { g } = this; a.rest = Math.max(0, a.rest - dt); a.love = Math.max(0, a.love - dt); a.panic = Math.max(0, a.panic - dt); a.happy = Math.max(0, a.happy - dt);
    if (a.age < 1) { const was = a.age; a.age = Math.min(1, a.age + dt / GROW); this.size(a); if (a.age >= 1 && was < 1) { this.dress(a); g.fx.sparks(a.pos.x, a.pos.y + a.h, a.pos.z, BLOCKS[B.c_yellow].tiles[0], 8); } }
    if (a.shorn > 0 && (a.shorn -= dt) <= 0) { a.shorn = 0; this.dress(a); a.squash = 0.18; }
    if (a.love > 0 && Math.random() < dt * 1.6) g.fx.hearts(a.pos.x, a.pos.y + a.h, a.pos.z, 1);
    if (a.K.lays && a.tame && a.age >= 1 && (a.egg -= dt) <= 0) { a.egg = rnd(130, 280); if (g.mode !== 'creative' && !a.wet) { g.pickups.drop(B.egg, 1, a.pos.x, a.pos.y + 0.2, a.pos.z); a.squash = 0.3; a.act = null; g.audio.animal(a.K.voice, a.pos.x, a.pos.y, a.pos.z, 1.2); } }
  }
  near(a, test, r) { let best = null, bd = r; for (const b of this.list) if (b !== a && b.kind === a.kind && test(b)) { const d = Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z); if (d < bd && Math.abs(b.pos.y - a.pos.y) < 4) { bd = d; best = b; } } return best && [best, bd]; }
  crowd(a) { let n = 0; for (const b of this.list) if (b.kind === a.kind && Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z) < 20) n++; return n; }

  /** Où aller, que faire */
  think(a, dt, held) {
    const { g } = this, me = g.player, K = a.K, dx = me.pos.x - a.pos.x, dz = me.pos.z - a.pos.z, dist = Math.hypot(dx, dz), to = (x, z) => { a.ty = Math.atan2(a.pos.x - x, a.pos.z - z); }; a.dist = dist; a.eyes = null; a.fast = 1; a.wait -= dt; a.actT -= dt;
    if (a.panic > 0) { a.act = null; to(a.pos.x - dx, a.pos.z - dz); a.ty += Math.sin(a.panic * 3) * 0.6; a.go = 1; a.fast = 3; return; }
    if (a.love > 0) { const m = this.near(a, (b) => b.love > 0 && b.age >= 1, 12); if (m) { a.act = null; to(m[0].pos.x, m[0].pos.z); a.eyes = m[0].pos; a.go = m[1] > a.hw * 2 + 0.35 ? 1 : 0; a.fast = 1.4; if (!a.go) this.birth(a, m[0]); return; } }
    if (held && K.eats.includes(held) && dist < 9 && Math.abs(me.pos.y - a.pos.y) < 4) { a.act = null; to(me.pos.x, me.pos.z); a.go = dist > 1.7 + a.hw ? 1 : 0; a.fast = 1.7; a.eyes = me.eye; a.wait = 1; return; }
    if (a.happy > 0) { a.act = null; to(me.pos.x, me.pos.z); a.go = dist > 2.2 ? 1 : 0; a.fast = 1.7; a.eyes = me.eye; return; }
    if (a.tame && a.age >= 1 && !a.rest && !a.love && (a.look4 = (a.look4 ?? Math.random() * 4) - dt) <= 0) { a.look4 = 4; a.bowl = this.bowl(a); }
    if (a.bowl) { const [x, y, z] = a.bowl, v = g.world.get(x, y, z); if ((v & 255) !== B.trough || !(v >> 12 & 3) || a.rest) a.bowl = null; else { const d = Math.hypot(x + 0.5 - a.pos.x, z + 0.5 - a.pos.z); a.act = null; to(x + 0.5, z + 0.5); a.go = d > 0.85 + a.hw ? 1 : 0; if (!a.go) { a.m.want = 1; if ((a.eat = (a.eat || 0) + dt) > 1.6) { a.eat = 0; a.bowl = null; g.world.set(x, y, z, V(B.trough, (v >> 8 & 15) | ((v >> 12 & 3) - 1) << 4)); this.court(a); } } else if ((a.eat = (a.eat || 0) - dt) < -14) { a.eat = 0; a.bowl = null; a.look4 = 20; } return; } }
    if (a.age < 1) { const m = this.near(a, (b) => b.age >= 1, 18); if (m && m[1] > 3.2) { a.act = null; to(m[0].pos.x, m[0].pos.z); a.go = 1; a.fast = 1.7; a.wait = 0.5; return; } }
    if (a.act === 'sleep') { a.go = 0; if (g.sky.day > 0.35 || a.wet) { a.act = null; a.wait = rnd(0, 3); } return; }
    if (a.wait > 0) { if (dist < 5 && a.act !== 'graze' && Math.sin(a.ph + g.clock * 0.4) > 0.1) a.eyes = me.eye; return; }
    a.wait = rnd(1.5, 5.5); a.act = null; a.go = 0; const night = g.sky.day < 0.12, r = Math.random();
    if (night && !a.wet && dist > 3 && r < 0.6) { a.act = 'sleep'; return; }
    if (r < 0.45) { // en route : vers la maison, vers le troupeau, ou au hasard
      a.go = 1; a.ty = a.yaw + rnd(-1.5, 1.5); const far = a.home && Math.hypot(a.pos.x - a.home[0], a.pos.z - a.home[1]) > 14; if (far) to(...a.home); else if (Math.random() < K.herd * 0.6) { const m = this.near(a, () => true, 22); if (m && m[1] > 4) to(m[0].pos.x, m[0].pos.z); } a.fast = Math.random() < (a.age < 1 ? 0.5 : 0.08) ? 2.2 : 1; a.run = a.fast;
    } else if (!a.wet && r < 0.45 + K.graze * 0.42) { a.act = 'graze'; a.wait = rnd(3, 8); } else if (K.sits && r > 0.86) { a.act = 'sit'; a.wait = rnd(8, 20); } else if (dist < 6 && Math.random() < 0.6) to(me.pos.x, me.pos.z); else a.ty = a.yaw + rnd(-0.8, 0.8);
  }
  bowl(a) { if (this.crowd(a) >= CROWD - 4) return null; for (const p of this.g.farm.troughs) { const q = unkey(p); if (Math.hypot(q[0] - a.pos.x, q[2] - a.pos.z) < 14 && Math.abs(q[1] - a.pos.y) < 2.5 && this.g.world.get(...q) >> 12 & 3) return q; } return null; }
  court(a) { a.love = LOVE; a.squash = 0.2; this.g.fx.hearts(a.pos.x, a.pos.y + a.h, a.pos.z, 4); }
  birth(a, b) {
    const { g } = this; for (const q of [a, b]) { q.love = 0; q.rest = REST; q.happy = 0; q.wait = 2; } const x = (a.pos.x + b.pos.x) / 2, z = (a.pos.z + b.pos.z) / 2, c = this.spawn(a.kind, x, Math.max(a.pos.y, b.pos.y) + 0.05, z, { age: 0.02, tame: a.tame || b.tame, alt: Math.random() < 0.12 ? undefined : (Math.random() < 0.5 ? a : b).alt }); c.squash = 0.4; if (this.tamed() > KEEP) c.tame = false;
    g.fx.hearts(x, a.pos.y + 0.6, z, 10); g.audio.animal(a.K.voice, x, a.pos.y, z, 1.7); g.stats.births = (g.stats.births || 0) + 1; if (a.dist < 24) g.discovery.find('birth', 'Première naissance', `Un petit ${a.K.name.toLowerCase()} de plus à la ferme`);
  }

  walk(a, dt) {
    const { g } = this, w = g.world, K = a.K, turn = clamp(wrap(a.ty - a.yaw), -1, 1) * Math.min(1, dt * K.turn * 1.4); a.yaw += turn; a.turning = turn / dt;
    const fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw), sp = a.go * K.sp * (a.age < 1 ? 0.8 : 1) * (a.wait > 0 && a.run && a.fast === 1 ? a.run : a.fast), k = 1 - Math.exp(-dt * (a.onGround ? 9 : 1.5)), X0 = Math.floor(a.pos.x), Z0 = Math.floor(a.pos.z), water = w.id(X0, Math.floor(a.pos.y + (K.swims ? 0.12 : 0.3)), Z0) === B.water; if (water && !a.wet && a.vel.y < -3) g.fx.splash(a.pos.x, a.pos.y + 0.4, a.pos.z, 8); a.wet = water;
    a.vel.x += (fx * sp - a.vel.x) * (water ? Math.min(1, dt * 3) : k); a.vel.z += (fz * sp - a.vel.z) * (water ? Math.min(1, dt * 3) : k); a.vel.y = water ? a.vel.y + ((K.swims ? 1.1 : 1.8) - a.vel.y) * dt * 5 : Math.max(K.two ? -3.2 : -30, a.vel.y - 24 * dt); if (K.swims && a.wet && Math.abs(a.vel.y) < 1.2 && w.id(X0, Math.floor(a.pos.y + 0.2), Z0) !== B.water) a.vel.y *= 0.4;
    if (a.go && a.onGround && !a.panic) { // évite les falaises, et l'eau pour qui n'aime pas nager
      const X = Math.floor(a.pos.x + fx * 0.9), Z = Math.floor(a.pos.z + fz * 0.9), Y = Math.floor(a.pos.y + 0.1); let drop = 0; while (drop < 4 && !w.collisionBoxes(X, Y - 1 - drop, Z).length) drop++; if (drop > 2 && !(K.swims && w.id(X, Y - 1, Z) === B.water) || (!K.swims && w.id(X, Y - 1, Z) === B.water)) { a.ty += 1.8; a.go = 0; a.wait = Math.min(a.wait, 0.4); }
    }
    const vy = a.vel.y, c = move(w, a, a.vel.x * dt, a.vel.y * dt, a.vel.z * dt); a.onGround = c.ground;
    if (c.y) { if (vy < -3 && BLOCKS[w.id(X0, Math.floor(a.pos.y - 0.2), Z0)].bouncy) { a.vel.y = Math.min(16, -vy * 0.95 + 1); a.squash = 0.3; } else { if (vy < -5) a.squash = 0.25; a.vel.y = 0; } }
    if ((c.x || c.z) && (a.onGround || water) && a.go) { const q = w.id(Math.floor(a.pos.x + fx * (a.hw + 0.4)), Math.floor(a.pos.y + 0.4), Math.floor(a.pos.z + fz * (a.hw + 0.4))); if (CONNECT[q] === 1 || q === B.gate || BLOCKS[q].crop) { a.ty = a.yaw + (Math.sin(a.ph) > 0 ? 1.9 : -1.9); a.wait = Math.min(a.wait, 0.8); } else a.vel.y = water ? 5 : 7.6; } else if (K.hop && a.go && a.onGround) { a.vel.y = 4.2; } else if ((a.happy > 1 || (a.age < 1 && a.go)) && a.onGround && Math.random() < dt * (a.happy > 1 ? 3 : 0.8)) a.vel.y = 5;
    if (a.pos.y < -10) a.pos.y = 126;
  }
  /** Elles ne se marchent pas dessus, et s'écartent devant le joueur */
  jostle() {
    const L = this.list, p = this.g.player; for (let i = 0; i < L.length; i++) { const a = L[i]; if (!a.obj.visible || a === this.g.rides.seat) continue; const push = (x, y, z, r, f) => { const dx = a.pos.x - x, dz = a.pos.z - z, d = Math.hypot(dx, dz), m = a.hw + r; if (d < m && d > 1e-3 && Math.abs(a.pos.y - y) < 1.2) { const s = (m - d) * f / d; a.vel.x += dx * s; a.vel.z += dz * s; } }; push(p.pos.x, p.pos.y, p.pos.z, 0.36, 3); for (let j = 0; j < L.length; j++) if (j !== i && L[j].obj.visible && L[j] !== this.g.rides.seat) push(L[j].pos.x, L[j].pos.y, L[j].pos.z, L[j].hw, 1.4); }
  }

  animate(a, dt) {
    const { g } = this, w = g.world, K = a.K, { b, rest } = a.beast, m = a.m, hs = Math.hypot(a.vel.x, a.vel.z), ease = (v, to, r) => v + (to - v) * Math.min(1, dt * r), [, , , lh] = K.legs; a.ph0 ??= Math.random() * 40; const T = g.clock + a.ph0;
    // Humeur du corps : tête qui broute, corps couché, regard, galop
    const eat = a.act === 'graze' || m.want ? 1 : 0; m.want = 0; m.graze = ease(m.graze, eat, 4); m.down = ease(m.down, a.act === 'sleep' || a.act === 'sit' ? 1 : a.wet && K.swims ? 0.55 : 0, 3.5); m.spd = ease(m.spd, hs, 10); m.gal = ease(m.gal, hs > K.sp * 1.9 && !K.two ? 1 : 0, 6); m.flap = ease(m.flap, K.two && !a.onGround && !a.wet ? 1 : a.panic > 0 ? 0.8 : a.happy > 3.6 ? 0.7 : 0, 9); m.wag = ease(m.wag, a.happy > 0 || a.love > 0 ? 1 : 0, 4); a.squash *= Math.exp(-dt * 7);
    let ly = Math.sin(T * 0.37) * Math.sin(T * 0.23) * 0.7, lp = Math.sin(T * 0.31) * 0.1; if (a.eyes) { const dx = a.eyes.x - a.pos.x, dz = a.eyes.z - a.pos.z, d = Math.hypot(dx, dz); ly = clamp(wrap(Math.atan2(-dx, -dz) - a.yaw), -1.05, 1.05); lp = clamp(Math.atan2(a.eyes.y - (a.pos.y + rest.head.y + a.h * 0.5), d), -0.5, 0.42); } if (a.act === 'sleep') { ly = 0.5; lp = -0.5; } if (m.gal > 0.4) ly *= 0.3; m.look[0] = ease(m.look[0], ly, 5); m.look[1] = ease(m.look[1], lp, 5);
    // Marche : foulée accordée à la vitesse, diagonales au pas, bonds au galop
    const L = lh * a.k, amp = Math.min(K.two ? 0.75 : 0.85, 0.25 + m.spd * 0.3) * Math.min(1, m.spd * 3), swim = a.wet ? 1 : 0; a.ph += dt * (swim ? 7 : m.spd * Math.PI / (2 * Math.max(0.3, amp) * L + 0.12)); const n = K.two ? 2 : 4, hop = K.hop ? clamp(a.vel.y * 0.16, -0.7, 0.7) : 0;
    for (let i = 0; i < n; i++) {
      const front = i < 2 && !K.two, trot = K.two ? i * Math.PI : i === 0 || i === 3 ? 0 : Math.PI, q = a.ph + trot * (1 - m.gal) + m.gal * (front ? (i & 1) * 0.5 : Math.PI * 0.85 + (i & 1) * 0.5), s = Math.sin(q), up = Math.max(0, Math.cos(q)); let h = s * (swim ? 0.5 : amp) + (K.hop && !a.onGround ? (front ? 0.7 : -0.9) * (0.5 + hop) : !a.onGround && !a.wet && !K.two ? (front ? 0.4 : -0.4) : 0), k = -up * (swim ? 0.7 : 0.35 + amp * 0.9) * Math.min(1, m.spd * 3 + swim);
      if (m.down > 0.01) { h = h * (1 - m.down) + m.down * (front ? 1.35 : swim ? 0 : 1.25); k = k * (1 - m.down) - m.down * (swim ? 0.3 : 2.5); } b['hip' + i].rotation.x = h; b['knee' + i].rotation.x = k; b['hip' + i].position.y = rest['hip' + i].y - (swim ? 0 : m.down * lh * 0.7);
    }
    const bob = Math.abs(Math.sin(a.ph)) * 0.035 * Math.min(1, m.spd) * (1 - m.gal) + m.gal * Math.max(0, Math.sin(a.ph + 0.8)) * 0.09, breath = Math.sin(T * (a.act === 'sleep' ? 1.3 : 2.1)); b.body.position.set(rest.body.x, rest.body.y + bob - m.down * lh * (swim ? 0 : 0.72) + breath * 0.004, rest.body.z);
    b.body.rotation.set(m.gal * Math.sin(a.ph + 0.3) * 0.13 + hop * 0.6 - m.graze * (K.peck ? 0.4 : 0.05), 0, Math.sin(a.ph) * 0.035 * Math.min(1, m.spd) - clamp(a.turning || 0, -3, 3) * 0.012 * m.spd + (a.wet && K.swims ? Math.sin(T * 1.7) * 0.05 : 0) + m.wag * Math.sin(T * 9) * 0.03); const br = 1 + breath * 0.008; b.body.scale.set(br, 1, br);
    // Tête : regarde, mâche, picore ; les petits ont une grosse tête
    const [back, low, ang] = K.reach, peck = K.peck ? Math.max(0, Math.sin(T * 7)) * Math.max(0, Math.sin(T * 1.1)) : 1, gr = m.graze * (K.peck ? 0.25 + peck * 0.75 : 1), chew = m.graze * (K.peck ? 0 : Math.sin(T * 8.5) * 0.045), walkNod = K.two ? Math.sin(a.ph * 2) * 0.05 * Math.min(1, m.spd) : 0;
    b.head.position.set(rest.head.x, rest.head.y - gr * low + Math.sin(a.ph * 2 + 1) * 0.012 * Math.min(1, m.spd), rest.head.z + gr * back + walkNod); b.head.rotation.set(m.look[1] * (1 - m.graze) + gr * ang + chew + m.gal * Math.sin(a.ph + 1.2) * -0.12, m.look[0] * (1 - m.graze * 0.85), a.happy > 0 ? Math.sin(T * 3) * 0.12 : 0, 'YXZ'); b.head.scale.setScalar(1 + (1 - a.age) * 0.5);
    if ((a.blink -= dt) < 0) a.blink = rnd(1.5, 6); b.eye.scale.y = a.act === 'sleep' ? 0.12 : a.blink < 0.13 ? 0.12 : 1;
    // Oreilles, queue, ailes
    if (K.piv.ear) { const tw = Math.max(0, Math.sin(T * 1.9)) ** 24 * Math.sin(T * 40) * 0.35, long = a.kind === 'rabbit'; for (const s of [1, -1]) { const e = b[s > 0 ? 'earL' : 'earR']; e.rotation.set(long ? -m.gal * 0.5 - Math.min(1, m.spd * 0.3) * 0.6 - m.down * 1.2 : 0, 0, s * ((long ? -0.08 : -0.12 - m.spd * 0.05 + (a.eyes ? 0.2 : 0)) - m.down * 0.3) + (s > 0 ? tw : -tw * 0.4)); } }
    const flick = Math.max(0, Math.sin(T * 0.9)) ** 6; b.tail.rotation.set(a.kind === 'cow' ? -0.08 - m.gal * 0.9 : K.two ? Math.sin(T * 2.3) * 0.06 : 0, 0, a.kind === 'cow' ? Math.sin(T * 3.2) * 0.45 * flick : 0); b.tail.rotation.y = (K.two || a.kind === 'cow' ? flick * 0.3 : 0.25 * flick + m.wag * 0.6) * Math.sin(T * 17);
    if (K.piv.wing) for (const s of [1, -1]) b[s > 0 ? 'wingL' : 'wingR'].rotation.z = s * (m.flap * (0.9 + Math.sin(T * 38) * 0.75) + Math.max(0, Math.sin(T * 0.7)) ** 40 * 0.4);
    const sq = a.squash * Math.cos(T * 22), k = a.k; a.obj.position.copy(a.pos); if (a.wet) a.obj.position.y += Math.sin(T * 2.1) * 0.025 - (K.swims ? 0.02 : 0); a.obj.rotation.y = a.yaw; a.obj.scale.set(k * (1 + sq * 0.5), k * (1 - sq), k * (1 + sq * 0.5));
    const l = w.lightAt({ x: a.pos.x, y: a.pos.y + 0.6, z: a.pos.z }), u = a.mat.userData.u; a.mat.color.setScalar(0.12 + 0.88 * l[0] * l[0]); u.uLit.value.set(1, 0.74, 0.46).multiplyScalar(l[1] ** 1.9 * 0.8 + 0.015);
    if (a.act === 'graze' && !K.peck && a.dist < 26 && Math.random() < dt * 1.6 * m.graze) { const f = [-Math.sin(a.yaw), -Math.cos(a.yaw)], r = -rest.head.z * k + 0.5 * k; g.fx.spawn({ x: a.pos.x + f[0] * r, y: a.pos.y + 0.12, z: a.pos.z + f[1] * r, vx: rnd(-0.6, 0.6), vy: 1.2, vz: rnd(-0.6, 0.6), tile: BLOCKS[B.tallgrass].tiles[0], life: 0.5, size: 0.05 }); }
    if (a.wet && hs > 0.4 && a.dist < 26 && Math.random() < dt * 4) g.fx.splash(a.pos.x, a.pos.y + 0.18, a.pos.z, 1);
    if ((a.talk -= dt) <= 0) { a.talk = rnd(8, 28); if (a.dist < 18 && a.act !== 'sleep') g.audio.animal(K.voice, a.pos.x, a.pos.y, a.pos.z, a.age < 1 ? 1.6 : 1); }
  }

  // — Gestes du joueur
  target(max) { const e = this.g.player.eye, d = this.g.player.forward; let best = null, bt = Math.min(max, 4.5); for (const a of this.list) { if (a === this.g.rides.seat) continue; const q = a.hw + 0.12, r = rayBox([e.x, e.y, e.z], d, [a.pos.x - q, a.pos.y, a.pos.z - q, a.pos.x + q, a.pos.y + a.h + 0.15, a.pos.z + q]); if (r && r[0] < bt) { bt = r[0]; best = a; } } return best; }
  tamed() { return this.list.reduce((n, a) => n + a.tame, 0); }
  tame(a) { a.home = [a.pos.x, a.pos.z]; if (a.tame || this.tamed() >= KEEP) return; a.tame = true; this.dress(a); this.g.discovery.find('pet_' + a.kind, `${a.K.name} apprivoisé`, 'Une nouvelle amitié'); }
  /** Clic droit sur une bête, objet en main. Retourne true si l'objet a servi */
  offer(a, id) {
    const { g } = this, { x, y, z } = a.pos, say = (p) => g.audio.animal(a.K.voice, x, y, z, p);
    if (id === B.shears && a.kind === 'sheep') { if (a.age < 1) g.tools.hint('Cet agneau est trop petit pour être tondu'); else if (a.shorn > 0) g.tools.hint('Sa laine repousse : revenez dans quelques minutes'); else { a.shorn = WOOL; this.dress(a); this.tame(a); a.squash = 0.25; const c = B[a.K.wool[a.alt]]; if (g.mode !== 'creative') g.pickups.drop(c, 2 + (Math.random() * 2 | 0), x, y + 0.8, z); g.fx.burst(Math.floor(x), y + 0.3, Math.floor(z), c, 16, 0.8); g.audio.snip(x, y, z); say(1.2); g.discovery.find('wool', 'Première tonte', 'Elle repoussera'); } return true; }
    if (id === B.bucket && a.kind === 'cow') { if (a.age < 1) return false; if (a.milk > g.farm.clock) { g.tools.hint('Elle n’a plus de lait pour le moment'); return true; } a.milk = g.farm.clock + 90; this.tame(a); g.inv.swap(B.bucket, B.bucket_milk); g.audio.pour(true, x, y, z); a.squash = 0.12; a.wait = 2; a.go = 0; say(1); g.discovery.find('milk', 'Lait frais', 'Il faut remercier la vache'); return true; }
    if (!a.K.eats.includes(id)) return false; if (a.age >= 1 && (a.rest > 0 || a.love > 0)) { if (a.rest > 0) g.tools.hint(`${a.K.name} rassasié : laissez-lui un peu de temps`); return false; } if (!g.inv.take(id, 1)) return false;
    this.tame(a); a.panic = 0; g.audio.crunch(x, y + a.h * 0.7, z); g.fx.burst(Math.floor(x), y + a.h * 0.4, Math.floor(z), id, 5, 0.5); say(1.25); if (a.age < 1) { a.age = Math.min(0.999, a.age + 0.12); this.size(a); g.fx.hearts(x, y + a.h, z, 3); return true; }
    if (this.crowd(a) >= CROWD) { a.happy = 5; g.fx.hearts(x, y + a.h, z, 3); g.tools.hint('L’enclos est plein : plus de naissances ici'); a.rest = 30; } else this.court(a); return true;
  }
  pet(a) { const { g } = this; a.happy = 5; a.panic = 0; a.act = null; a.squash = 0.22; g.fx.hearts(a.pos.x, a.pos.y + a.h, a.pos.z); g.audio.animal(a.K.voice, a.pos.x, a.pos.y, a.pos.z, 1.25); g.stats.pets++; this.tame(a); }
  poke(a) { const f = this.g.player.forward; a.vel.x += f[0] * 5; a.vel.z += f[2] * 5; a.vel.y = 5; a.panic = 2.2; a.squash = 0.3; a.happy = 0; a.act = null; this.g.audio.animal(a.K.voice, a.pos.x, a.pos.y, a.pos.z, 1.5); }
  blocked(x, y, z) { return this.list.some((a) => a.pos.x + a.hw > x && a.pos.x - a.hw < x + 1 && a.pos.z + a.hw > z && a.pos.z - a.hw < z + 1 && a.pos.y + a.h > y && a.pos.y < y + 1); }
  serialize() { const r = (v) => +v.toFixed(2); return this.list.filter((a) => a.tame).map((a) => [a.kind, a.alt, r(a.pos.x), r(a.pos.y), r(a.pos.z), +a.age.toFixed(3), r(a.shorn), r(a.rest), r(a.egg), r(a.seen), a.home?.map(r)]); }
  deserialize(d) { for (const [kind, alt, x, y, z, age, shorn, rest, egg, seen, home] of d || []) if (KINDS[kind]) this.spawn(kind, x, y + 0.02, z, { alt, age, shorn, rest, egg, seen, home, tame: true }); }
}
export { OPAQUE, KINDS };
