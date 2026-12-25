// Le joueur en mode Aventure : armes, attaques spéciales, flèches, vie, armure, mort et améliorations.
import { raycast, rayBox, aabb } from '../player/physics.js';
import { B, BLOCKS, T, matOf } from '../world/blocks.js';
import { RUNES, apply, runeCost } from '../combat/runes.js';
import { ARMOR, COSTS, DIG_COSTS, HEAL, PICK_COSTS, TIER_DMG, WEAPONS } from '../combat/weapons.js';

const HURT = [0.6, 1, 1.4]; // réglage « Ennemis »
const KIT = [['crate', 1], ['torch', 12], ['arrow', 40], ['planks_oak', 32], ['potion', 2]];
// Attaques spéciales en trois temps : écart entre deux coups, dégâts de chacun (en coups normaux)
const GAP = { stab: 0.23, bolt: 0.17 }, STAB = [0.9, 0.9, 1.6], BOLT = 1.6, WIDE = 1.9, ARC = [[-2.5, 3.3], [0, 2.9], [2.5, 3.3]]; // éclairs : écart de côté, distance devant
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export class Combat {
  constructor(game) {
    this.g = game; this.max = 20; this.hp = 20; this.lv = { sword: 0, hammer: 0, bow: 0, pick: 0 }; this.armor = 0; this.runes = {}; this.sel = 0; this.cd = 0; this.draw = 0; this.spec = [0, 0, 0]; this.safe = 0; this.calm = 99; this.pending = this.combo = null; this.rays = []; this.flip = 1; this.kit = false; this.grave = null; this.target = null; this.seen = 0;
    this.shots = []; this.stuck = []; this.tile = { bolt: T('crystal'), core: T('c_white'), shaft: T('planks_oak'), tip: T('metal'), tail: T('c_white'), hot: T('torch_fire'), rock: T('stone'), red: T('c_red'), pink: T('essence') };
  }
  get on() { return this.g.mode === 'adventure'; }
  get armed() { return this.on && this.g.tools.hand === 'weapon'; }
  get alive() { return this.on && this.hp > 0 && this.g.state !== 'dead'; }
  get weapon() { return WEAPONS[this.sel]; }
  get handId() { return `w:${this.weapon.key}:${this.lv[this.weapon.key]}`; }
  /** Entrée dans le mode : équipement de départ, une seule fois par monde */
  enter() { if (this.kit) return; this.kit = true; for (const [k, n] of KIT) this.g.inv.add(B[k], n); }
  select(i) { if (i === this.sel) return; this.sel = i; this.draw = 0; this.pending = this.combo = null; if (this.armed) { this.g.inv.onChange(); this.g.ui.setTool(this.g.tools.tool); this.g.audio.ui('tick'); } }
  power(i = this.sel) { const w = WEAPONS[i]; return w.dmg * TIER_DMG[this.lv[w.key]] * this.g.buffs.k('force'); }

  // — Vie
  hurt(n, from, label, knock = 5) {
    const { g } = this; if (!this.alive || this.safe > 0) return; n *= HURT[g.settings.danger ?? 1] * ARMOR.cut[this.armor]; this.hp -= n; this.safe = 0.45; this.calm = 0; g.fx.shake = Math.min(1.1, g.fx.shake + 0.25 + n * 0.05); g.audio.hurt(); g.ui.adv.hurt(n);
    if (from) { const p = g.player, dx = p.pos.x - from.x, dz = p.pos.z - from.z, l = Math.hypot(dx, dz) + 0.1; if (!p.flying) { p.vel.x += dx / l * knock; p.vel.z += dz / l * knock; if (p.onGround) p.vel.y = Math.min(6, 2 + knock * 0.3); p.onGround = false; } } if (this.hp <= 0) this.die(label);
  }
  heal(n) { if (this.hp >= this.max) return false; this.hp = Math.min(this.max, this.hp + n); return true; }
  drink() { const { g } = this; if (!this.alive) return; if (!g.inv.count(B.potion)) return g.ui.toast('Plus de potion : l’atelier en prépare avec de la gelée et un coquelicot', 'warn'); if (!this.heal(HEAL)) return g.ui.toast('Votre vie est déjà pleine'); g.inv.take(B.potion, 1); g.audio.heal(); const p = g.player.pos; g.fx.hearts(p.x + g.player.forward[0], p.y + 1, p.z + g.player.forward[2], 6); }
  landed(vy) { if (this.on && vy < -15) this.hurt((-vy - 14) * 0.95, null, 'Tombé de trop haut'); }
  die(label = 'Vaincu') { // tout ce qu'on porte reste sur place ; armes, armure et coffres sont conservés
    const { g } = this, p = g.player.pos, y = Math.max(p.y, 2); this.hp = 0; this.draw = 0; this.pending = this.combo = null; let n = 0; g.inv.slots.forEach((s, i) => { if (!s) return; n += s.n; g.pickups.drop(s.id, s.n, p.x + (Math.random() - 0.5) * 1.6, y + 0.6, p.z + (Math.random() - 0.5) * 1.6, { grave: true }); g.inv.slots[i] = null; }); g.inv.used.clear();
    this.grave = n ? { x: p.x, y, z: p.z } : this.grave; g.stats.deaths = (g.stats.deaths || 0) + 1; g.foes.fell = true; for (const f of g.foes.list) { f.aggro = 0; f.wind = 0; } g.audio.death(); g.over(label, n);
  }
  revive() { this.hp = this.max; this.safe = 2.5; this.calm = 99; this.shots.length = 0; this.combo = null; }

  // — Attaques
  axes() { const d = this.g.player.forward, r = norm([-d[2], 0, d[0]]), u = cross(r, d); return { d, r, u }; }
  /** Ennemi à portée de coup, sans mur entre les deux */
  front(reach = this.weapon.reach || 3.3, wide = 0.5) { const { g } = this, e = g.player.eye, o = [e.x, e.y, e.z], d = g.player.forward, wall = g.tools.hit?.t ?? Infinity, h = g.foes.pick(o, d, reach, wide); return h && h.t < wall + 0.35 && g.foes.sightline(o, h.point) ? h : null; }
  /** Clics quand une arme est en main ; dt, bouton gauche tenu, clic gauche, clic droit, bloc visé */
  control(dt, L, l1, r1, h) {
    const { g } = this, W = this.weapon; if (r1) { if (h && g.tools.usable(h)) g.tools.use(h); else this.special(); }
    if (W.key === 'bow') {
      if (this.draw > 0 && !L) { const q = this.draw; this.draw = 0; g.ui.mining(0); if (q > 0.12) this.loose(q); } else if (L && this.cd <= 0) { if (!this.draw) { if (!l1) return; if (!g.inv.count(B.arrow)) { g.ui.toast('Plus de flèches : l’atelier en fabrique avec des planches et des pavés', 'warn'); return; } g.audio.stretch(); } this.draw = Math.min(1, this.draw + dt / W.draw); g.ui.mining(Math.max(0.01, this.draw)); }
      return;
    }
    const f = this.cd <= 0 || this.pending ? this.front() : null; if (L && this.cd <= 0 && (f || l1)) this.swing();
  }
  /** Vitesse de la pioche : la pierre et le métal sont son affaire ; la forge l'améliore */
  mineRate(b) { return (['stone', 'metal', 'glass'].includes(b.snd) ? 2 : 1.4) * (this.g.mode === 'creative' ? 1 : TIER_DMG[this.lv.pick] ** 0.7) * this.g.buffs.k('dig'); }
  swing() { const W = this.weapon; this.cd = W.cd; this.flip = -this.flip; this.pending = { t: W.wind, W, i: this.sel, flip: this.flip }; this.g.hand.attack(W.key, W.cd, this.flip, W.wind); this.g.audio.whoosh(W.key === 'hammer' ? 0.55 : 1.15); this.g.tools.mine = 0; this.g.ui.mining(0); }
  land({ W, i, flip }) {
    const { g } = this, { d, r, u } = this.axes(), first = this.front(W.reach + 0.3, 0.6); if (!first) return this.clink(); const side = W.key === 'sword' ? r.map((q, k) => q * 0.85 * flip - u[k] * 0.52) : [0, -1, 0], S = W.key === 'sword' ? side : r, N = norm(cross(S, d)), e = g.player.eye, o = [e.x, e.y, e.z];
    const strike = (h, k) => { const res = g.foes.hit(h.f, { dmg: this.power(i) * k, type: W.key, point: h.point, dir: d, side, axes: W.bite(d, S, N), knock: W.knock * k, stun: W.stun, part: h.part, core: h.core }); this.feedback(h.f, res, W.key); return res; }; const res = strike(first, 1); g.audio.impact(W.key, res.crit); g.freeze = res.crit || W.key === 'hammer' ? 0.07 : 0.03; if (W.key === 'hammer') g.fx.shake = Math.max(g.fx.shake, 0.35);
    let n = 1; for (const f of g.foes.near(e.x, e.y - 0.6, e.z, W.reach)) { if (f === first.f || n >= W.max) continue; const v = [f.pos.x - e.x, f.pos.z - e.z], l = Math.hypot(...v) || 1, q = Math.acos(Math.max(-1, Math.min(1, (v[0] * d[0] + v[1] * d[2]) / l / (Math.hypot(d[0], d[2]) || 1)))); if (q > W.arc) continue; const h = f.body.closest(o, norm([v[0], f.pos.y + f.h * 0.6 - e.y, v[1]]), W.reach + 0.4, 0.6); if (h && g.foes.sightline(o, h.point)) { n++; strike({ ...h, f }, 0.75); } }
    if (W.splash) for (const f of g.foes.near(...first.point, W.splash)) if (f !== first.f) this.strikeAll(f, first.point, 0.5, 'hammer', W);
  }
  /** Une arme sur un bloc : ça tinte, rien ne casse */
  clink() { const { g } = this, h = g.tools.hit; if (!h || h.t > 3.4) return; g.audio.hit(matOf(h.v).snd); for (let i = 0; i < 4; i++) g.fx.chip(h.point, h.n, h.v); g.tools.hint(`Les armes ne cassent pas les blocs : prenez la pioche, touche ${g.tools.pickKey}`); }
  /** Coup venu d'un point (éclaboussure, onde, explosion) */
  strikeAll(f, c, k, type, W, base = this.power(1)) { const p = [Math.max(f.pos.x - f.hw, Math.min(f.pos.x + f.hw, c[0])), Math.max(f.pos.y + 0.1, Math.min(f.pos.y + f.h, c[1])), Math.max(f.pos.z - f.hw, Math.min(f.pos.z + f.hw, c[2]))], dir = norm([f.pos.x - c[0], 0.15, f.pos.z - c[2]]), res = this.g.foes.hit(f, { dmg: base * k, type, point: p, dir, axes: [[[1, 0, 0], 0.4], [[0, 1, 0], 0.4], [[0, 0, 1], 0.4]], knock: W?.knock ?? 9, stun: W?.stun }); this.feedback(f, res, type === 'hammer' ? 'hammer' : null); return res; }
  /** Après chaque coup du joueur ; w : l'arme, si sa rune doit agir */
  feedback(f, res, w) { if (!res.d) return; if (w && this.runes[w]) apply(this.g, f, res.d, this.runes[w]); f.grudge = 5; this.target = f; this.seen = 4; this.g.ui.adv.mark(res); }
  special() {
    const { g } = this, i = this.sel, W = this.weapon; if (this.spec[i] > 0) return g.ui.toast(`${W.special} : encore ${Math.ceil(this.spec[i])} s`);
    if (W.key === 'bow') { if (!g.inv.take(B.arrow, 1)) return g.ui.toast('Il faut une flèche', 'warn'); this.draw = 0; this.loose(1, true); } else {
      const sword = W.key === 'sword'; this.pending = null; this.combo = { act: sword ? 'stab' : 'bolt', n: 0, t: sword ? 0.12 : 0.26 }; this.cd = sword ? 0.85 : W.cd; g.tools.mine = 0; if (sword) g.hand.attack('stab0', 0.34, 1, 0.12); else { g.hand.attack('hammer', 0.9, 1, 0.26); g.audio.whoosh(0.5); }
    } this.spec[i] = W.scd;
  }
  /** Estoc : étroit, un peu plus long qu'un coup d'épée, il traverse tous ceux qui sont dans l'axe. Le troisième est une fente. */
  stab({ n }) {
    const { g } = this, W = WEAPONS[0], { d, r, u } = this.axes(), e = g.player.eye, p = g.player, o = [e.x, e.y, e.z], last = n === 2, reach = last ? 4 : 3.3, wall = g.tools.hit?.t ?? Infinity; let hit = 0, crit = false;
    if (p.onGround && !p.crouch) { const k = last ? 6 : 2.5; p.vel.x += d[0] * k; p.vel.z += d[2] * k; } g.audio.whoosh(last ? 0.8 : 1.3 + n * 0.2); this.rays.push({ a: o.map((q, i) => q + d[i] * 1.3 + r[i] * [0.16, -0.12, 0.04][n] - u[i] * [0.16, 0.1, 0.12][n]), u: d, n: Math.max(0.5, Math.min(reach, wall) - 1.3), w: last ? 0.1 : 0.065, t: 0, life: last ? 0.22 : 0.16 });
    for (const f of g.foes.near(...o, reach + 0.6)) { const h = f.body.raycast(o, d, reach) || f.body.closest(o, d, reach, last ? 0.7 : 0.6); if (!h || h.t > wall + 0.35 || !g.foes.sightline(o, h.point)) continue; const res = g.foes.hit(f, { dmg: this.power(0) * STAB[n] * (hit ? 0.75 : 1), type: 'sword', point: h.point, dir: d, side: [0, 0, 0], axes: W.stab(d, r, u), knock: last ? 10 : 1, stun: last ? 0.5 : 0.3, part: h.part, core: h.core }); this.feedback(f, res, 'sword'); hit++; crit ||= res.crit; g.fx.sparks(...h.point, this.tile.core, last ? 8 : 4, 2.4, 0.3); }
    if (hit) { g.audio.impact('sword', crit || last); g.freeze = last ? 0.07 : 0.03; g.fx.shake = Math.max(g.fx.shake, last ? 0.35 : 0.12); }
  }
  /** Le sol le plus proche de la hauteur y ; null au milieu d'un mur ou au-dessus du vide */
  floor(x, y, z) { const w = this.g.world, X = Math.floor(x), Z = Math.floor(z), free = (Y) => !w.collisionBoxes(X, Y, Z).length; y = Math.floor(y + 0.05); for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4, -5, -6]) if (free(y + k) && free(y + k + 1) && !free(y + k - 1)) return y + k; return null; }
  /** Colonne d'éclair : trois tombent en arc devant soi, de gauche à droite, chacune sur le sol qu'elle trouve */
  bolt(C) {
    const { g } = this, p = g.player; if (!C.n) { const v = g.world.get(Math.floor(p.pos.x), Math.floor(p.pos.y - 0.3), Math.floor(p.pos.z)) || B.stone; C.o = [p.pos.x, p.pos.y, p.pos.z]; C.u = [-Math.sin(p.yaw), -Math.cos(p.yaw)]; g.audio.impact('hammer', true); g.freeze = 0.05; g.fx.dust(p.pos.x + C.u[0] * 1.2, p.pos.y, p.pos.z + C.u[1] * 1.2, matOf(v).id, 12, 3); }
    const [s, q] = ARC[C.n], x = C.o[0] + C.u[0] * q - C.u[1] * s, z = C.o[2] + C.u[1] * q + C.u[0] * s, y = this.floor(x, C.o[1], z); if (y === null) return; let h = 2; while (h < 17 && !g.world.opaque(Math.floor(x), y + h, Math.floor(z))) h++;
    this.rays.push({ x, y, z, h, t: 0, life: 0.75 }); g.audio.zap(x, y + 1, z, C.n); g.fx.setFlash(x, y + 1.6, z, 17, [1.5, 2.3, 3.8], 0.35); g.fx.shake = Math.max(g.fx.shake, 0.55); g.gibs.push(x, y, z, 2.6, 7); const under = matOf(g.world.get(Math.floor(x), y - 1, Math.floor(z))).id || B.stone;
    for (let k = 0; k < 22; k++) { const a = k / 22 * 6.283, s = k & 1; g.fx.spawn({ x: x + Math.cos(a) * 0.3, y: y + 0.15, z: z + Math.sin(a) * 0.3, vx: Math.cos(a) * (s ? 6.5 : 4), vy: s ? 1.2 : 3 + Math.random() * 3, vz: Math.sin(a) * (s ? 6.5 : 4), tile: s ? this.tile.bolt : BLOCKS[under].tiles[0], glow: s ? 1.2 : 0, g: s ? 2 : 15, drag: 2.4, life: s ? 0.4 : 0.7, size: s ? 0.09 : 0.14, hit: !s }); }
    for (const f of g.foes.list.slice()) if (!f.dead && Math.hypot(f.pos.x - x, f.pos.z - z) < WIDE + f.hw && f.pos.y < y + h && f.pos.y + f.h > y - 1) { this.strikeAll(f, [x, f.pos.y + f.h * 0.75, z], BOLT, 'hammer', { knock: 4, stun: 1.2 }); if (!f.dead) f.vel.y = Math.max(f.vel.y, 3.5 / Math.sqrt(f.K.mass)); }
  }
  /** Arc de foudre entre deux points */
  arc(a, b) { const v = b.map((q, i) => q - a[i]), l = Math.hypot(...v) || 1; this.rays.push({ a, u: v.map((q) => q / l), n: l, w: 0.09, t: 0, life: 0.2 }); }
  /** Traits de lumière : sillage des estocs et colonnes d'éclair, redessinés brisés à chaque instant */
  glare(dt) {
    const { batch } = this.g.fx, { core, bolt } = this.tile, seg = (a, b, w, t) => { const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...v) || 1; batch.add((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, w, w, l + w * 0.5, Math.atan2(-v[1], v[2]), Math.asin(Math.max(-1, Math.min(1, v[0] / l))), 0, t, t, t, 1, 1, 1); };
    this.rays = this.rays.filter((q) => { const k = 1 - (q.t += dt) / q.life; if (k <= 0) return false;
      if (q.u) { const s = q.n * (1 - k) * 0.6, at = (l) => q.a.map((v, i) => v + q.u[i] * l); seg(at(s), at(q.n), q.w * k, core); return true; }
      if ((q.next ??= 0) <= q.t) { q.next = q.t + 0.05; q.path = [0.34, 0.6, 0.85].map((r, j) => { const l = [[q.x, q.y, q.z]]; for (let y = 0.7 + Math.random() * 0.5; y < q.h; y += 0.8 + Math.random() * 0.7) { const a = Math.random() * 6.283, m = r * (0.35 + Math.random() * 0.65); l.push([q.x + Math.cos(a) * m, q.y + y, q.z + Math.sin(a) * m]); } l.push([q.x, q.y + q.h, q.z]); return l; }); }
      q.path.forEach((l, j) => { for (let i = 1; i < l.length; i++) seg(l[i - 1], l[i], [0.2, 0.1, 0.07][j] * (0.35 + k * 0.65), j ? bolt : core); }); return true; });
  }
  /** Dégâts d'explosion. player: false épargne le joueur ; skip : ennemi ignoré */
  blast(x, y, z, r, dmg, { player = true, skip = null, label = 'Pris dans une explosion' } = {}) { const { g } = this; g.gibs.push(x, y, z, r * 1.3, 11); for (const f of g.foes.near(x, y, z, r)) if (f !== skip) { const q = Math.hypot(f.pos.x - x, f.pos.y + f.h / 2 - y, f.pos.z - z); this.strikeAll(f, [x, y, z], Math.max(0.25, 1 - Math.max(0, q - f.hw) / (r * 1.15)), 'blast', null, dmg); } if (!player || !this.alive) return; const p = g.player.pos, q = Math.hypot(p.x - x, p.y + 0.9 - y, p.z - z); if (q < r) this.hurt(dmg * (1 - q / r * 0.75), { x, z }, label, 9); }

  // — Projectiles
  loose(q, hot = false) { const { g } = this, e = g.player.eye, d = g.player.forward, sp = 16 + 30 * q; if (!hot && !g.inv.take(B.arrow, 1)) return; this.cd = this.weapon.cd; const { r } = this.axes(); this.launch({ x: e.x + d[0] * 0.4 + r[0] * 0.1, y: e.y + d[1] * 0.4 - 0.1, z: e.z + d[2] * 0.4 + r[2] * 0.1, v: d.map((k) => k * sp), g: 11, dmg: this.power(2) * (0.3 + 0.7 * q), hot, full: q >= 1 }); g.audio.bow(0.7 + q * 0.5); g.hand.attack('bow', 0.25, 1); }
  launch(s) { if (this.shots.length < 120) this.shots.push({ t: 0, ...s }); }
  fly(dt) {
    const { g } = this, w = g.world, me = g.player; let n = 0;
    for (const s of this.shots) {
      s.t += dt; s.v[1] -= s.g * dt; const L = Math.hypot(...s.v), d = s.v.map((q) => q / L), len = L * dt, o = [s.x, s.y, s.z], wall = raycast(w, o, d, len, true); let max = wall ? wall.t : len, done = !!wall || s.t > 8 || s.y < -5;
      if (s.foe || s.trap) { const a = aabb(me), r = this.alive && rayBox(o, d, a.map((q, i) => q + (i < 3 ? -0.05 : 0.05))); if (r && r[0] <= max) { this.hurt(s.dmg, { x: s.x - d[0], z: s.z - d[2] }, s.label, s.rock ? 9 : 3); done = true; if (s.rock) this.crash(s); if (s.ball) g.fx.burst(s.x - 0.5, s.y - 0.5, s.z - 0.5, s.ball, 8); continue; } } if (s.foe && !s.trap && !s.raid) { const v = g.village.list.find((v) => { if (!v.obj.visible || v.sleep || v.who.ko) return false; const q = rayBox(o, d, [v.pos.x - 0.35, v.pos.y, v.pos.z - 0.35, v.pos.x + 0.35, v.pos.y + 1.8, v.pos.z + 0.35]); return q && q[0] <= max; }); if (v) { g.village.hurt(v, s.dmg * 0.7, { pos: { x: s.x - d[0], z: s.z - d[2] } }); if (s.rock) this.crash(s); continue; } } if (!s.foe) {
        const h = g.foes.pick(o, d, max); if (h) { const f = h.f; if (s.hot) { this.burst(h.point); continue; } const { r, u } = this.frame(d), res = g.foes.hit(f, { dmg: s.dmg, type: 'bow', point: h.point, dir: d, axes: WEAPONS[2].bite(d, r, u), knock: s.full ? 4.5 : 2.5, part: h.part, core: h.core }); if (!s.turret && !s.trap) { this.feedback(f, res, 'bow'); g.audio.impact('bow', res.crit); f.arrows++; } if (!res.dead) g.foes.stick(f, h.part, h.point, d); continue; }
      }
      if (done) { if (wall) { const p = [wall.point.x, wall.point.y, wall.point.z]; if (s.raid) { if ((wall.v & 255) === B.hearth) g.base.hurt(s.dmg * 0.8); else g.siege.chip(wall.x, wall.y, wall.z, s.rock && !s.small ? 5 : s.rock ? 1.2 : 0.3); } if (s.rock) { s.x = p[0]; s.y = p[1]; s.z = p[2]; this.crash(s); } else if (s.ball) g.fx.burst(p[0] - 0.5, p[1] - 0.5, p[2] - 0.5, s.ball, 8); else if (s.hot) this.burst(p); else { g.audio.thunk(...p); g.fx.chip(wall.point, wall.n, wall.v); if (this.stuck.push({ p: p.map((q, i) => q - d[i] * 0.22), d, t: 0, own: !s.foe && !s.turret && !s.trap }) > 70) this.stuck.shift(); } } continue; }
      s.x += d[0] * len; s.y += d[1] * len; s.z += d[2] * len; this.shots[n++] = s; if (s.rock) { const l = g.fx.light(s.x, s.y, s.z); g.fx.big.addVoxel(s.small ? B.cobble : B.slate, s.x, s.y, s.z, s.small ? 0.3 : 0.75, l[0], l[1], 0, 1, s.t * 5, s.t * 4); } else if (s.ball) { const l = g.fx.light(s.x, s.y, s.z); g.fx.big.addVoxel(s.ball, s.x, s.y, s.z, 0.38, l[0], l[1], 0.45, 1, s.t * 6, s.t * 8); } else this.drawArrow([s.x, s.y, s.z], d, s.hot); if (s.hot && Math.random() < 0.8) g.fx.sparks(s.x, s.y, s.z, this.tile.hot, 1, 0.6, 0.4);
    }
    this.shots.length = n; const p = me.pos; this.stuck = this.stuck.filter((a) => { a.t += dt; if (a.t > 90 || Math.abs(a.p[0] - p.x) + Math.abs(a.p[2] - p.z) > 90) return false; if (a.own && a.t > 0.4 && this.alive && Math.hypot(a.p[0] - p.x, a.p[1] - p.y - 0.8, a.p[2] - p.z) < 1.5 && g.inv.add(B.arrow, 1) === 0) { g.audio.pickup(); return false; } this.drawArrow(a.p, a.d); return true; });
  }
  frame(d) { const r = norm(Math.abs(d[1]) > 0.98 ? [1, 0, 0] : [-d[2], 0, d[0]]); return { r, u: cross(r, d) }; }
  drawArrow(p, d, hot) { const b = this.g.fx.batch, l = this.g.fx.light(...p), a = Math.atan2(-d[1], d[2]), y = Math.asin(Math.max(-1, Math.min(1, d[0]))), at = (k, s, len, t, gl) => b.add(p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k, s, s, len, a, y, 0, t, t, t, l[0], l[1], gl); at(0, 0.035, 0.6, this.tile.shaft, 0.05); at(0.31, 0.075, 0.1, hot ? this.tile.hot : this.tile.tip, hot ? 1 : 0.1); at(-0.25, 0.09, 0.13, this.tile.tail, 0.05); }
  crash(s) { const { g } = this; if (s.small) { g.fx.burst(s.x - 0.5, s.y - 0.5, s.z - 0.5, B.cobble, 6); g.audio.thunk(s.x, s.y, s.z); return; } g.fx.burst(s.x - 0.5, s.y - 0.5, s.z - 0.5, B.slate, 22); g.audio.stomp(s.x, s.y, s.z); g.fx.shake = Math.max(g.fx.shake, 0.3); }
  burst(p) { const { g } = this; g.fx.explosion(...p, 2.2); g.audio.explosion(...p, 2); this.blast(...p, 3.6, this.power(2) * 1.5, { player: false }); } // sans abîmer les blocs

  // — Améliorations
  tier(k) { return k === 'armor' ? this.armor : this.lv[k]; }
  cost(k) { const t = this.tier(k) + 1; return t > 3 ? null : (k === 'armor' ? ARMOR.costs : k !== 'pick' ? COSTS : this.on ? DIG_COSTS : PICK_COSTS)[t].map(([b, n]) => [B[b], n]); }
  upgrade(k) { const c = this.cost(k), { inv, storage } = this.g; if (!c || !storage.spend(c)) return false; if (k === 'armor') this.armor++; else this.lv[k]++; inv.onChange(); this.g.audio.forge(); return true; }

  /** Sertit une rune ; celle qu'elle remplace revient dans le sac */
  socket(w, r) { const { g } = this, cur = this.runes[w], c = runeCost(cur, r)?.map(([k, n]) => [B[k], n]); if (!RUNES[r] || !c || !g.storage.spend(c)) return false; if (cur && cur.k !== r) g.inv.give(B['rune_' + cur.k], cur.n); this.runes[w] = { k: r, n: cur?.k === r ? cur.n + 1 : 1 }; g.inv.onChange(); g.audio.forge(); return true; }

  update(dt) {
    const { g } = this; if (!this.on) { this.draw = 0; this.target = this.combo = null; this.rays.length = 0; if (this.shots.length || this.stuck.length) this.fly(dt); return; }
    this.cd = Math.max(0, this.cd - dt); this.safe = Math.max(0, this.safe - dt); this.calm += dt; this.spec = this.spec.map((s) => Math.max(0, s - dt)); if (!this.armed || g.state !== 'play') { this.draw = 0; if (g.state !== 'play') this.pending = this.combo = null; }
    if (this.pending && (this.pending.t -= dt) <= 0) { const q = this.pending; this.pending = null; this.land(q); }
    const C = this.combo; if (C && (C.t -= dt) <= 0) { this[C.act](C); if (++C.n > 2) this.combo = null; else { C.t += GAP[C.act]; if (C.act === 'stab') g.hand.attack('stab' + C.n, 0.34, 1, 0.12); } } this.glare(dt);
    if (this.alive && this.hp < this.max) { const home = g.base.close(g.player.pos, 12); if (this.calm > (home ? 3 : 7)) this.hp = Math.min(this.max, this.hp + dt * (home ? 1.6 : 0.45)); }
    if (this.grave && Math.hypot(this.grave.x - g.player.pos.x, this.grave.y - g.player.pos.y, this.grave.z - g.player.pos.z) < 3 && this.alive) this.grave = null; this.fly(dt);
    const T = this.target; if (T && (T.dead || !g.foes.list.includes(T))) this.seen = T.hp > 0 ? 0 : Math.min(this.seen, 0.5); // tué : sa barre se vide puis s'efface ; disparu : elle s'efface aussitôt
    if ((this.seen -= dt) <= 0) this.target = null; if (this.alive) { const e = g.player.eye, h = g.foes.pick([e.x, e.y, e.z], g.player.forward, Math.min(26, (g.tools.hit?.t ?? 26))); if (h) { this.target = h.f; this.seen = Math.max(this.seen, 0.6); } this.aim = !!h; }
  }
  serialize() { return { hp: this.hp, lv: this.lv, armor: this.armor, runes: this.runes, sel: this.sel, kit: this.kit, guided: this.guided, grave: this.grave }; }
  deserialize(d) { if (!d) return; this.hp = d.hp ?? 20; Object.assign(this.lv, d.lv); this.armor = d.armor | 0; for (const w of WEAPONS) { const r = d.runes?.[w.key]; if (RUNES[r?.k] && r.n >= 1 && r.n <= 3) this.runes[w.key] = { k: r.k, n: r.n | 0 }; } this.sel = d.sel | 0; this.kit = !!d.kit; this.guided = !!d.guided; this.grave = d.grave || null; }
}
