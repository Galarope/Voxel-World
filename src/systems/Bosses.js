// Les gardiens des sanctuaires : un combat dans une arène, des attaques annoncées au sol, une seconde phase sous la moitié de leur vie.
// Ajouter une attaque = une méthode ici et son nom dans SKILLS.
import { B, T } from '../world/blocks.js';
import { SHRINES } from '../world/sites.js';

const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);
/** list : attaques possibles ; brood : renforts appelés ; tile : couleur des avertissements */
const SKILLS = {
  treant: { list: ['roots', 'brood'], brood: ['gel', 'walker'], tile: 'c_lime', spike: 'log_oak' },
  scarab: { list: ['charge', 'rocks'], brood: ['walker'], tile: 'c_yellow', spike: 'sandstone' },
  queen: { list: ['leap', 'brood', 'leap'], brood: ['gelbaby', 'gelbaby', 'gel'], tile: 'c_pink', spike: 'leaves_mush' },
  wraith: { list: ['volley', 'nova', 'blink'], brood: ['archer'], tile: 'c_cyan', spike: 'ice', ball: 'ice' },
  king: { list: ['rocks', 'nova', 'roots', 'charge', 'brood'], brood: ['archer', 'walker', 'boomer'], tile: 'c_purple', spike: 'obsidian', ball: 'rune' },
};

export class Bosses {
  constructor(game) { this.g = game; this.f = null; this.site = null; this.zones = []; this.later = []; }
  get on() { return !!this.f; }
  /** Réveille le gardien d'un sanctuaire */
  /** awake : nombre de victoires passées contre sa forme éveillée, plus un ; 0 pour le premier combat */
  start(site, awake = 0) {
    const { g } = this, S = SHRINES[site.key], p = g.player.pos, a = Math.atan2(site.z + 0.5 - p.z, site.x + 0.5 - p.x), d = S.r * 0.5, f = g.foes.spawn(S.boss, site.x + 0.5 + Math.cos(a) * d, site.y + 1.05, site.z + 0.5 + Math.sin(a) * d, { home: [site.x + 0.5, site.z + 0.5], leash: S.r + 7, aggro: 1e9, elite: false, site: site.key, ...(awake ? { lvl: 3 + awake * 3 } : {}) }); this.awake = awake; if (awake) { f.title = f.K.name.split(',')[0] + ' éveillé'; f.max = f.hp = f.max * 1.3; f.awake = true; }
    Object.assign(this, { f, site, cd: 3.2, rage: false, away: 0, last: '', zones: [], later: [] }); f.cd = 2; f.stun = 1.2; g.ui.discover(awake ? f.title : f.K.name, awake ? `Éveil ${awake}` : S.name, g.foes.day, 0); g.audio.horn(); g.fx.shake = 0.9; g.fx.setFlash(f.pos.x, f.pos.y + 2, f.pos.z, 26, [1.6, 1.3, 1.9], 0.8); for (let i = 0; i < 40; i++) g.fx.sparks(f.pos.x, f.pos.y + rnd(0, f.h), f.pos.z, T(SKILLS[S.boss].tile), 1, 4, 1); return f;
  }
  stop(quiet) { const { g } = this, f = this.f; this.f = null; this.zones.length = this.later.length = 0; for (const o of g.foes.list) if (!o.dead && (o === f || o.brood)) { o.dead = true; g.foes.free(o); } g.foes.list = g.foes.list.filter((o) => !o.dead); if (!quiet) g.ui.toast('Le gardien se rendort. Revenez à l’autel pour le défier'); }
  /** Appelé par Foes.kill quand un gardien tombe */
  fell(f) { if (f !== this.f) return; const key = this.site.key, { awake } = this; this.stop(true); if (awake) this.g.quest.rewin(key, f); else this.g.quest.win(key); }

  // — Avertissements : un cercle au sol, puis le coup
  zone(o) { this.zones.push({ r: 1.7, t: 1, dmg: 4, max: 1, ...o, max: o.t ?? 1 }); }
  wait(t, fn) { this.later.push({ t, fn }); }
  get pow() { return this.f?.pow || 1; }
  floor(x, y, z) { const w = this.g.world; let Y = Math.floor(y + 1.2); for (let i = 0; i < 7; i++, Y--) if (w.collisionBoxes(Math.floor(x), Y - 1, Math.floor(z)).length) return Y; return Math.floor(y); }
  burst(q) {
    const { g } = this, S = SKILLS[this.f?.kind] || SKILLS.king, id = B[q.spike || S.spike], n = Math.round(22 * g.fx.quality); for (let i = 0; i < n; i++) { const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * q.r; g.fx.spawn({ x: q.x + Math.cos(a) * d, y: q.y + 0.1, z: q.z + Math.sin(a) * d, vx: Math.cos(a) * 1.5, vy: rnd(4, 9), vz: Math.sin(a) * 1.5, tile: T(S.tile), g: 20, life: rnd(0.5, 0.9), size: rnd(0.12, 0.3) }); } g.fx.burst(Math.floor(q.x), q.y, Math.floor(q.z), id, 14); g.audio.stomp(q.x, q.y, q.z); g.fx.shake = Math.max(g.fx.shake, 0.3);
    const p = g.player, d = Math.hypot(p.pos.x - q.x, p.pos.z - q.z); if (d < q.r + 0.25 && p.pos.y < q.y + 1.5 && p.pos.y > q.y - 1.5) { g.combat.hurt(q.dmg * this.pow, { x: q.x, z: q.z }, q.label, q.knock ?? 4); if (g.combat.alive) p.vel.y = Math.max(p.vel.y, 7); }
  }

  // — Attaques
  roots(f) { const { g } = this, n = this.rage ? 5 : 3; for (let i = 0; i < n; i++) this.wait(i * 0.45, () => { const p = g.player, x = p.pos.x + p.vel.x * 0.3, z = p.pos.z + p.vel.z * 0.3; this.zone({ x, z, y: this.floor(x, p.pos.y, z), r: 1.7, t: 0.95, dmg: 5, label: `Pris dans les racines : ${f.K.name}` }); }); }
  rocks(f) { const { g } = this, n = this.rage ? 11 : 7; for (let i = 0; i < n; i++) this.wait(i * 0.22, () => { const p = g.player.pos, a = Math.random() * TAU, d = i % 3 ? rnd(1.5, 7) : 0, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, y = this.floor(x, p.y, z); this.zone({ x, z, y, r: 1.2, t: 1.25, mute: true }); g.combat.launch({ x, y: y + 13, z, v: [0, -4, 0], g: 11, dmg: 6 * this.pow, foe: true, rock: true, label: 'Écrasé par un rocher' }); }); }
  shard(f, a, up, sp, dmg, h) { const S = SKILLS[f.kind]; this.g.combat.launch({ x: f.pos.x + Math.cos(a) * (f.hw + 0.4), y: f.pos.y + h, z: f.pos.z + Math.sin(a) * (f.hw + 0.4), v: [Math.cos(a) * sp, up, Math.sin(a) * sp], g: 0, dmg: dmg * this.pow, foe: true, ball: B[S.ball || S.spike], label: `Vaincu par ${f.K.name}` }); }
  /** Éventail d'éclats vers le joueur */
  volley(f) { const { g } = this, waves = this.rage ? 3 : 2; f.stun = 0.4; for (let w = 0; w < waves; w++) this.wait(0.45 + w * 0.55, () => { const p = g.player.pos, a0 = Math.atan2(p.z - f.pos.z, p.x - f.pos.x), d = Math.hypot(p.x - f.pos.x, p.z - f.pos.z), n = this.rage ? 7 : 5; g.audio.bow(0.5, f.pos.x, f.pos.y + 1, f.pos.z); for (let i = 0; i < n; i++) this.shard(f, a0 + (i - (n - 1) / 2) * 0.17 + w * 0.06, (p.y + 0.9 - f.pos.y - 1) / Math.max(2, d) * 17, 17, 4, 1); }); }
  /** Anneau qui s'élargit au ras du sol : on saute par-dessus */
  nova(f) { const { g } = this, waves = this.rage ? 2 : 1; this.zone({ x: f.pos.x, z: f.pos.z, y: this.floor(f.pos.x, f.pos.y, f.pos.z), r: 2.6, t: 0.9, dmg: 4, label: `Balayé par ${f.K.name}` }); for (let w = 0; w < waves; w++) this.wait(0.9 + w * 0.7, () => { g.audio.whoosh(0.5, f.pos.x, f.pos.y, f.pos.z); for (let i = 0; i < 22; i++) this.shard(f, (i + w * 0.5) / 22 * TAU, 0, 9.5, 3.5, 0.4); }); }
  brood(f) { const { g } = this, S = SKILLS[f.kind], n = Math.min(this.rage ? 3 : 2, 5 - g.foes.list.filter((o) => o.brood && !o.dead).length); for (let i = 0; i < n; i++) { const a = Math.random() * TAU, d = f.hw + 1.6, x = f.pos.x + Math.cos(a) * d, z = f.pos.z + Math.sin(a) * d; const q = g.foes.spawn(S.brood[i % S.brood.length], x, this.floor(x, f.pos.y, z) + 0.05, z, { brood: true, aggro: 1e9, elite: false, home: f.home, leash: f.leash }); q.stun = 0.6; g.fx.sparks(x, q.pos.y + 0.8, z, T(S.tile), 14, 2.4, 0.8); } g.audio.foe(f.K.voice, f.pos.x, f.pos.y + 1, f.pos.z, 0.6); }
  /** Bond sur le joueur */
  leap(f) { const { g } = this, p = g.player.pos, t = 1.05, d = Math.hypot(p.x - f.pos.x, p.z - f.pos.z), k = Math.min(1, 13 / (d || 1)), x = f.pos.x + (p.x - f.pos.x) * k, z = f.pos.z + (p.z - f.pos.z) * k; this.zone({ x, z, y: this.floor(x, p.y, z), r: 3.1, t, dmg: 7, knock: 9, label: `Aplati par ${f.K.name}` }); f.rush = t; f.rx = (x - f.pos.x) / t; f.rz = (z - f.pos.z) / t; f.vel.y = 12 * t; f.onGround = false; f.sqv = -5; g.audio.whoosh(0.5, f.pos.x, f.pos.y, f.pos.z); }
  /** Charge en ligne droite ; un mur, un pilier l'assomme */
  charge(f) {
    const { g } = this, p = g.player.pos, a = Math.atan2(p.z - f.pos.z, p.x - f.pos.x), c = Math.cos(a), s = Math.sin(a); f.stun = Math.max(f.stun, 0.85); f.yaw = f.ty = Math.atan2(-c, -s); g.audio.foe(f.K.voice, f.pos.x, f.pos.y + 1, f.pos.z, 0.5);
    for (let i = 1; i < 8; i++) { const x = f.pos.x + c * i * 2, z = f.pos.z + s * i * 2; this.zone({ x, z, y: this.floor(x, f.pos.y, z), r: 1.1, t: 0.8, mute: true }); } this.wait(0.85, () => { f.stun = 0; f.rush = 1; f.rx = c * 16; f.rz = s * 16; f.ram = true; f.gore = true; g.audio.whoosh(0.4, f.pos.x, f.pos.y, f.pos.z); });
  }
  blink(f) { const { g } = this, s = this.site, R = SHRINES[s.key].r - 4, p = g.player.pos, puff = () => g.fx.sparks(f.pos.x, f.pos.y + 1.2, f.pos.z, T('c_white'), 26, 3, 0.7); puff(); let best = null; for (let i = 0; i < 12; i++) { const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * R, x = s.x + 0.5 + Math.cos(a) * d, z = s.z + 0.5 + Math.sin(a) * d, q = Math.abs(Math.hypot(x - p.x, z - p.z) - 9), y = this.floor(x, s.y + 1, z); if (g.world.collisionBoxes(Math.floor(x), y, Math.floor(z)).length || g.world.collisionBoxes(Math.floor(x), y + 1, Math.floor(z)).length) continue; if (!best || q < best[3]) best = [x, y, z, q]; } if (best) { f.pos.set(best[0], best[1] + 0.05, best[2]); f.vel.set(0, 0, 0); puff(); g.audio.snap(...best); } this.volley(f); }

  update(dt) {
    const { g } = this, tile = T(SKILLS[this.f?.kind]?.tile || 'c_red'); for (const l of this.later.slice()) if ((l.t -= dt) <= 0) { this.later.splice(this.later.indexOf(l), 1); if (this.f) l.fn(); }
    this.zones = this.zones.filter((q) => { q.t -= dt; if (q.t <= 0) { if (!q.mute) this.burst(q); return false; } const k = 1 - q.t / q.max; for (let i = 0; i < 3; i++) { const a = Math.random() * TAU; g.fx.spawn({ x: q.x + Math.cos(a) * q.r, y: q.y + 0.06, z: q.z + Math.sin(a) * q.r, vy: 0.5 + k * 1.5, tile, glow: 1, g: 0, drag: 1, life: 0.35, size: 0.09 + k * 0.05, hit: false }); g.fx.spawn({ x: q.x + Math.cos(a * 3) * q.r * k, y: q.y + 0.05, z: q.z + Math.sin(a * 3) * q.r * k, tile, glow: 0.8, g: 0, life: 0.2, size: 0.07, hit: false }); } return true; });
    const f = this.f; if (!f) return; if (!g.foes.list.includes(f)) { this.stop(); return; }
    const s = this.site, S = SHRINES[s.key], d = Math.hypot(g.player.pos.x - s.x, g.player.pos.z - s.z); this.away = d > S.r + 13 ? this.away + dt : 0; if (this.away > 5 || !g.combat.alive) { this.stop(); return; } if (!g.combat.target) { g.combat.target = f; } if (g.combat.target === f) g.combat.seen = 1; f.aggro = 1e9;
    if (!this.rage && f.hp < f.max * (this.awake ? 0.7 : 0.5)) { this.rage = f.rage = true; this.cd = 0.8; f.body.restore(); f.stun = 0.9; for (let i = 0; i < 50; i++) { const a = Math.random() * TAU, r = f.hw + 1.4; g.fx.spawn({ x: f.pos.x + Math.cos(a) * r, y: f.pos.y + rnd(0, f.h), z: f.pos.z + Math.sin(a) * r, vx: -Math.cos(a) * 3.2, vz: -Math.sin(a) * 3.2, tile, glow: 0.8, g: 0, life: 0.5, size: 0.14, hit: false }); } g.ui.toast(`${f.K.name} se reforme, et enrage`, 'warn'); g.audio.horn(); g.fx.shake = 1; g.fx.setFlash(f.pos.x, f.pos.y + 2, f.pos.z, 24, [2, 0.8, 0.7], 0.6); }
    if (f.gore) { const p = g.player.pos, q = Math.hypot(p.x - f.pos.x, p.z - f.pos.z); if (q < f.hw + 0.9 && Math.abs(p.y - f.pos.y) < 2) { f.gore = false; g.combat.hurt(8 * this.pow, f.pos, `Percuté par ${f.K.name}`, 14); } if (f.bump || f.rush <= 0) { f.gore = f.ram = false; if (f.bump) { f.rush = 0; f.stun = 2.2; g.fx.shake = 1; g.audio.stomp(f.pos.x, f.pos.y, f.pos.z); g.ui.toast('Il est assommé : frappez !'); } } }
    if (f.stun > 0 || f.phase !== 'up' || f.rush > 0 || (this.cd -= dt * (this.rage ? 1.5 : 1) * (this.awake ? 1.3 : 1)) > 0) return;
    const l = SKILLS[f.kind].list.filter((k) => k !== this.last || SKILLS[f.kind].list.length < 2), k = l[(Math.random() * l.length) | 0]; this.last = k; this.cd = rnd(4.2, 6.2); f.wind = 0; this[k](f);
  }
}
