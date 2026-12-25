// Ennemis du mode Aventure : apparition (nuit, grottes, lieux gardés), comportement, dégâts voxel par voxel, nuits rouges.
import * as THREE from 'three';
import { gather, move, raycast, rayBox } from '../player/physics.js';
import { B, BLOCKS, T } from '../world/blocks.js';
import { VoxelBody, takeMaterial, giveMaterial } from '../combat/VoxelBody.js';
import { setup, limbs, topple, flinch, helpless, balance, gestures } from '../combat/stance.js';
import { weaponGeometry } from '../combat/weapons.js';
import { FOES, modelOf } from '../combat/foes.js';
import { RUNES } from '../combat/runes.js';

const TMP = new THREE.Vector3(), REGION = 104, TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), wrap = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
// Part du corps détruite pour 100 % de dégâts, selon le coup
const BITE = { sword: 0.42, hammer: 0.75, bow: 0.32, blast: 1.1, spike: 0.6 };
const GUARDS = { cottage: ['walker', 'archer', 'walker'], tower: ['archer', 'walker', 'archer', 'walker'], circle: ['golem', 'archer', 'archer'], pyramid: ['golem', 'walker', 'archer', 'golem', 'walker', 'archer'], well: ['gel', 'gel', 'gel', 'gel', 'gel'], island: ['archer', 'archer', 'archer'], camp: ['walker', 'archer', 'walker', 'boomer', 'walker', 'archer'] };
/** Force selon le niveau (le jour, plus ce qu'ajoute le lieu) : elle croît au rythme des armes et de l'armure, puis les dépasse lentement */
const TOUGH = (l) => 1 + 0.1 * Math.min(l - 1, 20) + 0.04 * Math.max(0, l - 21), BLOW = (l) => Math.min(2.4, 1 + 0.045 * (l - 1));
const RATE = [0.45, 1, 1.5], VIGOR = [0.7, 1, 1.3]; // réglage « Ennemis » : leur nombre, leur vie
const WAVES = [19.4, 21.8, 0.4]; // heures des assauts d'une nuit rouge
/** Visages des nuits rouges. pool : troupe, dans l'ordre d'arrivée ; n : effectif ; mid, end : renforts des 2e et 3e assauts [ennemi, nombre selon le jour, options] ; loot : prime de l'aube */
export const NIGHTS = {
  classic: { name: 'Nuit rouge', eve: 'rejoignez votre base', pool: ['walker', 'archer', 'walker', 'boomer', 'walker', 'gel'], mid: ['golem', (d) => 1 + (d / 9 | 0)], end: ['titan', () => 1], loot: [] },
  wings: { name: 'Nuit des ailes', eve: 'ils passeront par-dessus les murs. Arcs et tourelles !', pool: ['bat', 'walker', 'bat', 'archer', 'bat', 'bat'], n: 1.15, mid: ['bat', (d) => 2 + (d / 9 | 0), { elite: true }], end: ['bat', (d) => 3 + (d / 6 | 0), { elite: true }], loot: [['arrow', 30], ['crystal', 4]] },
  sappers: { name: 'Nuit des sapeurs', eve: 'vos murs vont sauter. Arrêtez-les avant', pool: ['boomer', 'walker', 'boomer', 'mole', 'boomer', 'archer'], n: 0.95, mid: ['golem', (d) => 1 + (d / 9 | 0)], end: ['titan', () => 1], loot: [['tnt', 6], ['stone_bricks', 40]] },
  mist: { name: 'Nuit de brume', eve: 'vous ne les verrez pas venir. Éclairez les abords', pool: ['walker', 'wolf', 'walker', 'gel', 'wolf', 'walker'], n: 1.3, mid: ['wolf', (d) => 3 + (d / 6 | 0), { elite: true }], end: ['golem', (d) => 2 + (d / 12 | 0)], loot: [['potion', 2], ['lamp', 4]] },
  chief: { name: 'Nuit du chef', eve: 'un chef de guerre mène l’assaut. Abattez-le et sa troupe se disperse', pool: ['walker', 'archer', 'walker', 'walker', 'mole', 'boomer'], mid: ['chief', () => 1], end: ['golem', () => 1], loot: [['gold', 3]] },
};
const CHIEFS = ['Gorvak', 'Ursha la Borgne', 'Drom Brise-Porte', 'Sire Cendre', 'Nakht', 'Vieille Ronce', 'Orme-Noir'], SOFT = new Set(['sand', 'dirt', 'grass', 'dry_grass', 'snow', 'snow_grass', 'gravel', 'clay', 'farmland', 'sandstone', 'moss'].map((k) => B[k])), STAY = ['gel', 'mole', 'wolf', 'lurker', 'gelbaby']; // STAY : le soleil ne leur fait rien

export class Foes {
  constructor(game, scene) { this.g = game; this.scene = scene; this.list = []; this.t = 3; this.gt = 2; this.day = 1; this.wave = 0; this.cleared = new Set(); this.active = new Map(); this.prev = game.hour; this.warned = 0; this.fell = false; this.came = 0; this.slain = 0; this.auto = true; }
  dispose() { this.list.forEach((f) => this.free(f)); this.list = []; }
  free(f) { this.scene.remove(f.obj); f.body.dispose(); giveMaterial(f.mat); }
  /** siege : les assaillants restent (le joueur est tombé, son foyer tient encore) */
  clear(siege) { const stay = siege && this.g.siege.hearth ? this.list.filter((f) => f.raid && !f.dead) : []; this.list = this.list.filter((f) => !stay.includes(f)); this.dispose(); this.list = stay; this.active.clear(); }
  get on() { return this.g.mode === 'adventure'; }
  get night() { const h = this.g.hour; return h >= 18.9 || h < 5.6; }
  get redDay() { return this.day % 3 === 0; }
  get red() { return this.on && this.redDay && this.night; }
  /** Quelle nuit rouge attend ce jour-là : la première est ordinaire, puis chacune change. Tout vient de la graine, rien à sauvegarder */
  nightOf(day) { const i = Math.floor(day / 3) - 1, L = ['wings', 'sappers', 'mist', 'chief', 'classic']; return i < 1 ? 'classic' : L[(i - 1 + (this.g.meta?.seed >>> 0 || 0) % 4) % 5]; }
  /** La nuit d'après minuit appartient encore au jour rouge : le compteur ne tourne qu'à l'aube */
  get tonight() { return NIGHTS[this.nightOf(this.day)]; }

  spawn(kind, x, y, z, o = {}) {
    const K = FOES[kind], mat = takeMaterial(), body = new VoxelBody(modelOf(kind), mat), obj = body.root, lvl = this.day + (o.lvl || 0), elite = o.elite ?? (!K.boss && kind !== 'gelbaby' && lvl > 3 && Math.random() < Math.min(0.4, (lvl - 3) * 0.035)), hp = K.hp * TOUGH(lvl) * (elite ? 1.8 : 1) * VIGOR[this.g.settings.danger ?? 1], pow = Math.min(K.act === 'fuse' ? 1.6 : 9, BLOW(lvl) * (elite ? 1.3 : 1)); obj.position.set(x, y, z); this.scene.add(obj);
    const f = { kind, K, body, obj, mat, pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), hw: K.hw, h: K.h, step: K.step || 0.6, onGround: false, stepped: 0, hp, max: hp, yaw: Math.random() * TAU, ty: 0, cd: rnd(0.4, 1.2), wind: 0, stun: 0, flash: 0, ph: Math.random() * 6, wait: rnd(0, 2), go: 0, aggro: 0, sight: Math.random() * 0.4, sees: false, side: 0, stuck: 0, talk: rnd(2, 9), squash: 0, spike: 0, arrows: 0, sun: 0, grudge: 0, pow, title: elite ? K.name + ' d’élite' : K.name, ...o, elite };
    f.ty = f.yaw; setup(f); obj.position.y += f.base; this.list.push(f); obj.updateMatrixWorld(true); return f;
  }

  // — Coups reçus
  /** hit : { dmg, type, point, dir, axes, knock, part, core } ; retourne { d, dead, crit } */
  hit(f, h) {
    const { g } = this, K = f.K; if (f.dead || f.under) return { d: 0 }; const head = h.part?.def.name === 'head', crit = h.core ? 1.9 : head && K.brain && h.type !== 'blast' ? 1.4 : 1, d = h.dmg * (K.armor[h.type] ?? 1) * crit;
    f.hp -= d; const firm = !!f.site && f.hp > f.max * 0.1; /* un gardien reste entier jusqu'au bout */ const n = Math.max(3, Math.round(f.body.total * Math.min(1, d / f.max) * (BITE[h.type] || 0.5))), r = f.body.carve(h.point, h.axes, n, firm ? 40 : f.hp > f.max * 0.5 ? 30 : 1, K.brain && f.hp > f.max * 0.25 ? Math.max(0.34, f.hp / f.max * 0.8) : 0); /* on ne décapite qu'un ennemi déjà affaibli */
    this.debris(r.voxels, f.body.S, h); this.shed(f, r, h); f.flash = 1; f.sqv += 1.2 + d / f.max * 4; if (h.type !== 'spike') flinch(f, h.dir, Math.min(6, (1.5 + d / f.max * 7) / Math.sqrt(K.mass))); f.aggro = Math.max(f.aggro, 12); if (h.type !== 'spike') for (const o of this.list) if (o !== f && o.pos.distanceTo(f.pos) < 9) o.aggro = Math.max(o.aggro, 8);
    const k = (h.knock || 0) / K.mass; f.vel.x += h.dir[0] * k; f.vel.z += h.dir[2] * k; if (k > 2) { f.vel.y = Math.max(f.vel.y, Math.min(7, k * 0.55)); f.onGround = false; } if (h.stun) { f.stun = Math.max(f.stun, h.stun / Math.sqrt(K.mass)); if (K.act !== 'fuse') f.wind = 0; }
    if (limbs(f) && f.legMax === 2) { topple(f, [h.dir[0] * 2 + rnd(-0.5, 0.5), h.dir[2] * 2 + rnd(-0.5, 0.5)], f.legs ? 0.9 : 0.5); } else if (k > 6.5 && K.act !== 'hop') topple(f, [h.dir[0] * 3, h.dir[2] * 3], 0.35 + (h.stun || 0.4));
    const beheaded = K.brain && f.hp < f.max * 0.35 && !f.body.has('head', 0.3); if (r.lost.length) g.audio.snap(f.pos.x, f.pos.y + 1, f.pos.z);
    const dead = f.hp <= 0 || (!firm && (beheaded || f.body.left < f.body.total * 0.22)); if (dead) this.kill(f, h); else g.audio.foe(K.voice, f.pos.x, f.pos.y + 1, f.pos.z, 1.35); return { d, dead, crit: crit > 1 };
  }
  debris(vox, S, h) { // chaque voxel détruit devient une particule de sa couleur
    const { fx } = this.g; vox = vox.filter((v) => !v.c); const max = 150 * fx.quality, every = Math.max(1, vox.length / max), d = h.dir, blow = { sword: 3.2, hammer: 6.5, bow: 2.2, blast: 8 }[h.type] || 2, s = h.side || [0, 0, 0];
    for (let q = 0; q < vox.length; q += every) { const { p, t, g } = vox[q | 0], a = [p[0] - h.point[0], p[1] - h.point[1], p[2] - h.point[2]], l = Math.hypot(...a) + 0.12, k = Math.random() * blow, out = h.type === 'hammer' || h.type === 'blast' ? 1.2 : 0.5; fx.spawn({ x: p[0], y: p[1], z: p[2], vx: d[0] * k + s[0] * k * 0.8 + a[0] / l * k * out + rnd(-0.8, 0.8), vy: d[1] * k * 0.4 + s[1] * k * 0.5 + rnd(0.6, 3.2), vz: d[2] * k + s[2] * k * 0.8 + a[2] / l * k * out + rnd(-0.8, 0.8), tile: t, glow: g ? 0.5 : 0, life: rnd(0.7, 1.7), size: S * 1.02, g: 17 }); }
  }
  /** Les morceaux tranchés tombent pour de bon ; la plaie laisse couler de l'essence */
  shed(f, r, h) {
    const { g } = this, blow = { sword: 2.6, hammer: 5, bow: 2, blast: 7 }[h.type] || 1.2, s = h.side || [0, 0, 0]; for (const c of r.chunks || []) g.gibs.add(c, [f.vel.x * 0.5 + h.dir[0] * blow + s[0] * blow * 0.7 + rnd(-0.8, 0.8), 1.6 + rnd(0, 2) + Math.max(0, h.dir[1]) * blow, f.vel.z * 0.5 + h.dir[2] * blow + s[2] * blow * 0.7 + rnd(-0.8, 0.8)]);
    for (const n of r.lost) { const d = f.body.by[n].def; if (d.need) f.leaks.push({ d, t: 2.6 }); }
  }
  /** Mort : le corps s'effondre en morceaux ; plus le coup est violent, plus il éclate */
  fallApart(f, h) {
    const { g } = this, keep = { sword: 1, bow: 1, hammer: 0.7, blast: 0.35, sun: 0 }[h.type] ?? 0.9, r = f.body.collapse(f.K.act === 'fuse' && h.type === 'blast' ? 0 : keep), c0 = [f.pos.x, f.pos.y + f.h * 0.4, f.pos.z], blow = { sword: 2.4, hammer: 5.5, bow: 2.2, blast: 7.5 }[h.type] || 1; this.debris(r.voxels, f.body.S, h);
    for (const c of r.chunks) { const e = c.matrix.elements, v = [e[12] - c0[0], e[13] - c0[1], e[14] - c0[2]], l = Math.hypot(...v) + 0.3; g.gibs.add(c, v.map((q, i) => f.vel.getComponent(i) * 0.5 + h.dir[i] * blow * (0.7 + Math.random() * 0.5) + q / l * (1.2 + blow * 0.25) + (i === 1 ? rnd(0.5, 2.4) : rnd(-0.6, 0.6))), { spin: 3 + blow, life: rnd(4.5, 7.5) * (f.K.boss ? 1.6 : 1) }); }
  }
  /** Flèche plantée : elle suit la partie du corps touchée */
  stick(f, part, point, d) { if (f.dead || !part?.alive || (f.pins = (f.pins || 0) + 1) > 7) return; const m = new THREE.Mesh(weaponGeometry('arrow'), f.mat); m.castShadow = true; m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), new THREE.Vector3(...d)); m.position.set(point[0] + d[0] * 0.2, point[1] + d[1] * 0.2, point[2] + d[2] * 0.2); m.scale.setScalar(0.72); m.updateMatrix(); m.applyMatrix4(part.mesh.matrixWorld.clone().invert()); part.mesh.add(m); }
  room(f, h) { const p = f.pos, w = f.hw * 0.8; return !gather(this.g.world, p.x - w, p.y + 0.4, p.z - w, p.x + w, p.y + h, p.z + w).some((b) => b[1] < p.y + h && b[4] > p.y + 0.4 && b[0] < p.x + w && b[3] > p.x - w && b[2] < p.z + w && b[5] > p.z - w); }
  kill(f, h, quiet) {
    if (f.dead) return; f.dead = true; f.hp = 0; /* décapité ou en morceaux, il lui restait de la vie */ const { g } = this, K = f.K, p = f.pos; this.fallApart(f, h); g.audio.crumble(p.x, p.y, p.z, K.mass); this.free(f);
    if (f.raid && h.type !== 'sun') this.slain++; if (quiet) return; g.stats.kills = (g.stats.kills || 0) + 1; g.discovery.find('foe_' + f.kind, K.name, 'Ennemi vaincu');
    for (const [k, a, b, q] of K.drops) if (Math.random() < q) g.pickups.drop(B[k], (a + (Math.random() * (b - a + 1) | 0)) * (f.elite && k === 'essence' ? 3 : 1), p.x, p.y + f.h * 0.5, p.z); if (f.arrows) g.pickups.drop(B.arrow, Math.ceil(f.arrows * 0.6), p.x, p.y + 0.5, p.z);
    if (K.split) for (let i = 0; i < 2; i++) { const a = Math.random() * TAU, q = this.spawn(K.split, p.x + Math.cos(a) * 0.3, p.y + 0.2, p.z + Math.sin(a) * 0.3, { aggro: 10, raid: f.raid, key: f.key, home: f.home }); q.vel.set(Math.cos(a) * 3.5, 5, Math.sin(a) * 3.5); }
    if (f.kind === 'boomer') g.combat.blast(p.x, p.y + 0.6, p.z, 3.2, 9, { player: false, skip: f });
    if (K.boss) { g.ui.discover(K.name + ' terrassé', 'Victoire', g.stats.kills, 0); g.fx.confetti(p.x, p.y + 2, p.z, 90); g.fx.shake = 1; }
    if (f.key && !this.list.some((o) => o !== f && !o.dead && o.key === f.key)) { this.active.delete(f.key); this.cleared.add(f.key); g.ui.toast(f.key[0] === 'd' ? 'Salle nettoyée' : 'Lieu libéré : son coffre est à vous'); g.audio.discover(); }
    if (f.chief) this.rout(f); if (f.site) g.bosses.fell(f);
  }
  /** Le chef tombe : ses assaillants perdent courage, le dernier assaut sera maigre */
  rout(f) { const { g } = this, l = this.list.filter((o) => o !== f && !o.dead && o.raid); this.routed = this.day; for (const o of l) { o.raid = false; o.aggro = 0; o.stun = 1.6; o.hp *= 0.5; this.slain++; } g.ui.discover(`${f.title.split(',')[0]} est tombé`, 'Sa troupe se disperse', 0, 0); g.audio.discover(); const k = Object.keys(RUNES)[(Math.random() * 5) | 0]; g.pickups.drop(B['rune_' + k], 1, f.pos.x, f.pos.y + 1, f.pos.z); }
  near(x, y, z, r) { return this.list.filter((f) => !f.dead && !f.under && Math.hypot(f.pos.x - x, f.pos.y + f.h / 2 - y, f.pos.z - z) < r + f.hw); }
  /** Ennemi visé : voxel exact d'abord, sinon le plus proche du regard (wide, en mètres) */
  pick(o, d, max, wide = 0) {
    let best = null; for (const f of this.list) { if (f.dead || f.under) continue; const q = f.hw + 0.55, r = rayBox(o, d, [f.pos.x - q, f.pos.y - 0.2, f.pos.z - q, f.pos.x + q, f.pos.y + f.h + 0.5, f.pos.z + q]); if (!r || r[0] > max) continue; const h = f.body.raycast(o, d, max); if (h && (!best || h.t < best.t)) best = { ...h, f }; }
    if (!best && wide) for (const f of this.list) { if (f.dead || f.under || Math.hypot(f.pos.x - o[0], f.pos.y + f.h / 2 - o[1], f.pos.z - o[2]) > max + f.h) continue; const h = f.body.closest(o, d, max, wide); if (h && (!best || h.t < best.t)) best = { ...h, f }; }
    return best;
  }
  blocked(x, y, z) { return this.list.some((a) => a.pos.x + a.hw > x && a.pos.x - a.hw < x + 1 && a.pos.z + a.hw > z && a.pos.z - a.hw < z + 1 && a.pos.y + a.h > y && a.pos.y < y + 1); }
  sightline(a, b) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); return l < 0.3 || !raycast(this.g.world, a, d.map((v) => v / l), l - 0.2, true); }

  // — Apparitions
  safe(x, z) { return this.g.base.shields(x, z); }
  ground(x, z) { const w = this.g.world, y = w.topY(x, z); if (y < 2 || w.id(x, y, z) === B.water || w.id(x, y + 1, z) === B.water) return -1; return BLOCKS[w.id(x, y, z)].leaves ? -1 : y + 1; }
  dark(x, y, z) { return (this.g.world.getLight(x, y, z) & 15) < 7; }
  ring(a, b, tries = 12, c = null) { const { g } = this, me = g.player.pos, p = c ? { x: c[0], z: c[2] } : me; for (let i = 0; i < tries; i++) { const t = Math.random() * TAU, d = rnd(a, b), x = Math.floor(p.x + Math.cos(t) * d), z = Math.floor(p.z + Math.sin(t) * d); if (!g.world.isLoaded(x, z) || this.safe(x, z) || (c && Math.hypot(x - me.x, z - me.z) < 14)) continue; const y = this.ground(x, z); if (y > 0) return [x, y, z]; } return null; }
  director(dt) {
    const { g } = this, w = g.world, p = g.player.pos, k = RATE[g.settings.danger ?? 1]; this.t -= dt; if (this.t > 0) return; this.t = (this.night ? 2.3 : 1.1) / k;
    this.list = this.list.filter((f) => { const far = Math.hypot(f.pos.x - p.x, f.pos.z - p.z) > (f.raid ? 90 : Math.min(72, w.radius * 16 - 6)); if (far) { f.dead = true; if (f.key) this.active.delete(f.key); this.free(f); } return !far; });
    const wild = this.list.filter((f) => !f.key && !f.raid && !f.K.swim).length, X = Math.floor(p.x), Z = Math.floor(p.z), deep = p.y < w.topY(X, Z) - 7 && (w.getLight(X, Math.floor(p.y + 1), Z) >> 4) < 4;
    if (g.bosses.on || (deep && w.gen.dungeonsNear(p.x, p.z, 0).some((d) => Math.abs(d.x - p.x) < 25 && Math.abs(d.z - p.z) < 25))) return; // un donjon a ses propres habitants
    if ((this.day > 1 || this.night || deep) && Math.random() < 0.4) this.lure(p, deep, k);
    if (deep) { // grottes : danger permanent, sauf là où c'est éclairé
      if (wild >= 9 * k) return; for (let i = 0; i < 10; i++) { const x = X + Math.round(rnd(-26, 26)), z = Z + Math.round(rnd(-26, 26)); if (Math.hypot(x - p.x, z - p.z) < 11 || !w.isLoaded(x, z) || this.safe(x, z)) continue; let y = Math.floor(p.y) + 7; for (let q = 0; q < 16; q++, y--) if (y > 2 && !w.collisionBoxes(x, y, z).length && !w.collisionBoxes(x, y + 1, z).length && w.opaque(x, y - 1, z) && w.id(x, y, z) !== B.water) { const l = w.getLight(x, y, z); if (l >> 4 < 4 && (l & 15) < 6 && !this.sightline([x + 0.5, y + 1.5, z + 0.5], [p.x, p.y + 1.5, p.z])) { const room = !w.collisionBoxes(x, y + 2, z).length, low = Math.max(0, Math.min(3, (36 - y) / 9)), r = Math.random() + low * 0.05; this.spawn(r < 0.36 ? 'walker' : r < 0.62 ? 'archer' : r < 0.74 ? 'bat' : r < 0.86 ? 'gel' : r < 0.95 || !room ? 'boomer' : 'golem', x + 0.5, y + 0.01, z + 0.5, { lvl: Math.round(low * 2) }); return; } } } // plus on descend, plus c'est rude
      return;
    }
    const cap = (this.night ? Math.min(14, 6.3 + this.day * 0.6) * (this.red ? 0.6 : 1) : 4) * k; /* une nuit rouge a déjà ses assaillants */ if (wild >= cap || (!this.night && Math.random() < 0.6)) return; const s = this.ring(this.night ? 22 : 28, 44, 5); if (!s || !this.dark(...s)) return;
    let bows = this.list.filter((f) => f.kind === 'archer' && !f.key).length; /* ils restent à distance : sans limite, ils s'accumulent */ const r = Math.random(), wild1 = this.native(w.gen.biomeAt(s[0], s[2])), kind = wild1 || (!this.night ? 'gel' : r < 0.45 ? 'walker' : r < 0.7 ? 'archer' : r < 0.84 ? 'gel' : r < 0.94 || this.day < 3 ? (this.day > 1 ? 'boomer' : 'walker') : 'golem'), put = (q, x, y, z) => { if (q === 'archer' && ++bows > cap * 0.2) q = 'walker'; this.spawn(q, x + 0.5, y + 0.01, z + 0.5, { night: this.night && !STAY.includes(q), under: q === 'mole' }); }; put(kind, s[0], s[1] + (kind === 'bat' ? 6 : 0), s[2]); if (kind === 'wolf') for (let i = Math.min(cap - wild - 1, this.night ? 2 : 1); i >= 1; i--) { const x = s[0] + Math.round(rnd(-3, 3)), z = s[2] + Math.round(rnd(-3, 3)), y = this.ground(x, z); if (y > 0 && Math.abs(y - s[1]) < 4 && !this.safe(x, z)) put('wolf', x, y, z); }
    if (this.night && kind === 'walker' && Math.random() < 0.3) for (let i = Math.min(cap - wild - 1, 1 + Math.random() * Math.min(4, 1 + this.day * 0.4)); i >= 1; i--) { const x = s[0] + Math.round(rnd(-3, 3)), z = s[2] + Math.round(rnd(-3, 3)), y = this.ground(x, z); if (y > 0 && Math.abs(y - s[1]) < 4 && !this.safe(x, z)) put(Math.random() < 0.2 ? 'archer' : 'walker', x, y, z); } // la nuit, les rôdeurs vont en bande
  }
  /** Ce que le biome ajoute aux ennemis communs → ennemi, ou null */
  native(b) { const r = Math.random(), n = this.night; if (b === 'desert' || b === 'savanna') return r < (b === 'desert' ? 0.6 : 0.3) * (n ? 0.75 : 1) ? 'mole' : null; if (b === 'snow' || b === 'mountain') return (n || this.day > 1) && r < (n ? 0.4 : 0.55) ? 'wolf' : null; return n && this.day > 1 && r < (b === 'forest' || b === 'mushroom' ? 0.26 : 0.16) ? 'bat' : null; }
  /** Les eaux profondes ont leurs habitants */
  lure(p, deep, k) {
    if (this.list.filter((f) => f.K.swim).length >= (this.night || deep ? 3 : 2) * k) return; const w = this.g.world; for (let i = 0; i < 8; i++) { const a = Math.random() * TAU, d = rnd(12, 34), x = Math.floor(p.x + Math.cos(a) * d), z = Math.floor(p.z + Math.sin(a) * d); if (!w.isLoaded(x, z) || this.safe(x, z)) continue; let y = deep ? Math.floor(p.y) + 5 : w.topY(x, z); if (deep) for (let q = 0; q < 14 && w.id(x, y, z) !== B.water; q++) y--; if (y > 3 && w.id(x, y, z) === B.water && w.id(x, y - 1, z) === B.water && w.id(x, y - 2, z) === B.water) { this.spawn('lurker', x + 0.5, y - 1.5, z + 0.5); return; } }
  }
  keyAt(x, z) { const s = this.g.world.gen.region(Math.floor(x / REGION), Math.floor(z / REGION)); return s && Math.hypot(s.x - x, s.z - z) < s.kind.r + 3 ? s.x + ',' + s.z : null; }
  guarded(x, z, y = -1) { const q = y >= 0 && this.g.world.gen.roomAt(x, y, z), k = q ? this.den(q.d, q.room) : this.keyAt(x, z); return !!k && this.active.has(k); }
  den(d, q) { return `${d.key}:${q.f}${q.c}`; }
  /** Les salles d'un donjon se peuplent à l'approche, une fois */
  dens() {
    const { g } = this, w = g.world, p = g.player.pos, free = (x, y, z) => !w.collisionBoxes(x, y, z).length && w.id(x, y, z) !== B.plate; if (p.y > 40) return;
    for (const d of w.gen.dungeonsNear(p.x, p.z, 8)) for (const q of d.rooms) {
      if (!q.foes.length || Math.abs(p.y - q.y - 1) > 6 || Math.hypot(q.x - p.x, q.z - p.z) > 21) continue; const key = this.den(d, q), boss = q.type === 'vault'; if (this.cleared.has(key) || this.active.has(key) || !w.isLoaded(q.x - 8, q.z - 8) || !w.isLoaded(q.x + 8, q.z + 8) || !w.isLoaded(q.x + 8, q.z - 8) || !w.isLoaded(q.x - 8, q.z + 8)) continue; let n = 0;
      q.foes.forEach((kind, i) => { for (let t = 0; t < 16; t++) { const x = Math.floor(q.x + rnd(-q.rx + 1, q.rx)), z = Math.floor(q.z + rnd(-q.rz + 1, q.rz)), y = q.y + 1; if (Math.hypot(x - p.x, z - p.z) < 5 || !free(x, y, z) || !free(x, y + 1, z) || (kind === 'golem' && !free(x, y + 2, z)) || !w.collisionBoxes(x, y - 1, z).length) continue; const f = this.spawn(kind, x + 0.5, y + 0.02, z + 0.5, { key, home: [q.x + 0.5, q.z + 0.5], leash: 20, lvl: boss ? 5 : q.f ? 3 : 1, ...(boss && !i ? { elite: true } : {}) }); if (boss && !i) f.title = 'Gardien du trésor'; n++; break; } }); if (n) this.active.set(key, n); /* sinon le joueur occupe toute la place : on réessaie */
    }
  }
  guards(dt) { // chaque lieu à trésor a ses gardiens, une fois
    this.gt -= dt; if (this.gt > 0) return; this.gt = 1; const { g } = this, w = g.world, p = g.player.pos; this.dens();
    for (let rz = -1; rz <= 1; rz++) for (let rx = -1; rx <= 1; rx++) {
      const s = w.gen.region(Math.floor(p.x / REGION) + rx, Math.floor(p.z / REGION) + rz); if (!s) continue; const key = s.x + ',' + s.z; if (this.cleared.has(key) || this.active.has(key)) continue; const d = Math.hypot(s.x - p.x, s.z - p.z); if (d > 46 || !w.isLoaded(s.x - 9, s.z - 9) || !w.isLoaded(s.x + 9, s.z + 9) || !w.isLoaded(s.x - 9, s.z + 9) || !w.isLoaded(s.x + 9, s.z - 9)) continue;
      if (this.safe(s.x, s.z)) { this.cleared.add(key); continue; } let n = 0;
      (GUARDS[s.kind.key] || ['walker']).forEach((kind, i, l) => { const a = i / l.length * TAU + 0.6, r = s.kind.floating ? 3 : s.kind.r + 1.5, x = Math.floor(s.x + Math.cos(a) * r), z = Math.floor(s.z + Math.sin(a) * r), y = this.ground(x, z); if (y < 0 || Math.hypot(x - p.x, z - p.z) < 7) return; n++; this.spawn(kind, x + 0.5, y + 0.01, z + 0.5, { key, home: [s.x, s.z] }); }); if (n) this.active.set(key, n);
    }
  }
  /** Horloge : jours, annonces, assauts des nuits rouges */
  calendar(dt) {
    const { g } = this, h = g.hour, was = this.prev; this.prev = h; const step = (h - was + 24) % 24, crossed = (v) => { const q = (v - was + 24) % 24; return step < 12 && q > 0 && q <= step; };
    if (crossed(6)) { const red = this.redDay; this.day++; this.wave = 0; if (red) this.verdict(); else g.ui.toast(`Jour ${this.day}${this.redDay ? ` — la prochaine nuit sera rouge${this.nightOf(this.day) === 'classic' ? '' : ' : ' + this.tonight.name.toLowerCase()}` : ''}`); this.fell = false; for (const f of this.list) f.raid = false; }
    if (this.redDay && crossed(16)) { g.ui.toast(`${this.tonight.name} ce soir : ${this.tonight.eve}`, 'warn'); g.audio.horn(); } if (this.red && this.warned !== this.day) { this.warned = this.day; g.ui.discover(this.tonight.name, g.base.at ? 'Ils viennent éteindre votre foyer' : 'Ils savent où vous êtes', this.day, 0); g.audio.horn(); }
    g.sky.blood += ((this.red ? 1 : 0) - g.sky.blood) * Math.min(1, dt * 0.8); g.sky.mist = (g.sky.mist || 0) + ((this.red && this.tonight === NIGHTS.mist ? 1 : 0) - (g.sky.mist || 0)) * Math.min(1, dt * 0.35);
    if (this.red && this.wave < WAVES.length && (h >= 12 ? h : h + 24) >= (WAVES[this.wave] >= 12 ? WAVES[this.wave] : WAVES[this.wave] + 24) && g.combat.alive) this.assault(++this.wave);
  }
  /** Aube d'une nuit rouge : la récompense va à qui a défendu son foyer, ou s'est battu s'il n'en a pas */
  verdict() {
    const { g } = this, b = g.base, p = g.player.pos, face = this.nightOf(this.day - 1), N = NIGHTS[face], folk = g.village.count, safe = !g.village.fallen, held = b.at ? !b.out : !this.fell && this.slain >= Math.max(1, this.came * 0.4), k = this.fell ? 0.5 : 1; g.village.fallen = 0; g.siege.dawn(!!b.at && held); b.dawn(held); this.came = this.slain = 0;
    if (!held) return g.ui.toast(b.at ? 'Votre foyer s’est éteint : pas de récompense, et les brèches restent ouvertes' : 'Le jour se lève. Sans foyer défendu ni combat, pas de récompense', 'warn');
    g.ui.discover(`${N.name} ${b.at ? 'repoussée' : 'survécue'}`, b.at ? 'Votre foyer a tenu' : 'Le jour se lève', this.day - 1, 0); g.stats.reds = (g.stats.reds || 0) + 1; g.discovery.find('red_' + face, N.name, 'Repoussée'); if (folk) g.ui.toast(safe ? `Tous vos habitants sont saufs : ils vous offrent ${folk * 3} écus` : 'Des habitants ont été blessés cette nuit', safe ? undefined : 'warn');
    for (const [id, n] of [['essence', 14 + this.day * 2], ['potion', 2], ['metal', 3 + (this.day / 3 | 0)], ['gold', 2 + (this.day / 6 | 0)], ['coin', 4 + this.day + (folk && safe ? folk * 3 : 0)], ...N.loot]) if (B[id]) g.pickups.drop(B[id], Math.ceil(n * k), p.x + rnd(-1, 1), p.y + 2.5, p.z + rnd(-1, 1));
  }
  assault(i) {
    const { g } = this, k = RATE[g.settings.danger ?? 1], b = g.base, p = g.player.pos, near = !!b.at && Math.hypot(b.at[0] - p.x, b.at[2] - p.z) < 72, away = !!b.at && !b.out && !near, N = this.tonight, n = Math.round(Math.min(15, (2 + i + this.day * 0.55) * k * (N.n || 1)) * (away ? 0.5 : 1) * (this.routed === this.day ? 0.5 : 1)); g.audio.horn(); g.ui.toast(away ? `Assaut ${i} sur ${WAVES.length} : votre foyer est attaqué sans vous` : `Assaut ${i} sur ${WAVES.length}`, 'warn'); if (away) b.hurt(b.max * 0.4, null, true);
    const go = (kind, o) => { const s = this.ring(24, 40, 40, near ? b.at : null); if (!s) return null; this.came++; return this.spawn(kind, s[0] + 0.5, s[1] + (kind === 'bat' ? 7 : 0.01), s[2] + 0.5, { raid: true, night: true, aggro: 1e9, ...o }); }; for (let q = 0; q < n; q++) go(N.pool[q % N.pool.length]);
    const more = i === 2 ? N.mid : i === 3 && this.routed !== this.day ? N.end : null; if (more) for (let q = more[1](this.day); q > 0; q--) if (more[0] !== 'chief') go(more[0], more[2]); else { const name = CHIEFS[(this.day / 3 + ((g.meta?.seed >>> 0) % 7)) % 7 | 0], f = go('golem', { elite: true, lvl: 2, title: name + ', chef de guerre' }); if (f) { f.max = f.hp = f.max * 1.5; f.chief = true; g.ui.discover(name, 'Chef de guerre · abattez-le', this.day, 0); } }
  }

  // — Boucle
  update(dt) {
    const { g } = this; if (!this.on) { if (this.list.length) this.clear(); g.sky.blood = g.sky.mist = 0; this.prev = g.hour; return; }
    dt = Math.min(dt, 0.05); this.calendar(dt); if (this.auto) { this.director(dt); this.guards(dt); }
    for (const f of this.list.slice()) if (!f.dead) this.think(f, dt); this.list = this.list.filter((f) => !f.dead);
  }
  think(f, dt) {
    const { g } = this, w = g.world, K = f.K, me = g.player, live = g.combat.alive, X = Math.floor(f.pos.x), Z = Math.floor(f.pos.z); if (!w.isLoaded(X, Z)) return;
    if (f.mark && ((f.markT -= dt) <= 0 || f.mark.sleep || f.mark.who.ko || !g.village.list.includes(f.mark))) f.mark = null; const siege = g.siege, home = f.raid ? siege.prey(f) : null, mark = home || f.site ? null : f.mark, aim = home || mark?.pos || me.pos, px = me.pos.x - f.pos.x, pz = me.pos.z - f.pos.z, py = me.pos.y - f.pos.y, pd = Math.hypot(px, pz); // home : le foyer assiégé, sinon la cible est le joueur
    const dx = aim.x - f.pos.x, dz = aim.z - f.pos.z, dy = aim.y - f.pos.y, dist = Math.hypot(dx, dz), body = f.body, limp = !f.legMax ? 1 : f.crawl ? [0.05, 0.24, 0.4][f.arms] : f.ball ? 0.8 : f.legMax === 2 ? [0, 0.75, 1][f.legs] : [0, 0, 0.55, 0.8, 1][f.legs], arms = (f.arms < 0 ? 1 : [0.4, 0.7, 1][f.arms]) * (f.crawl ? 0.7 : 1), out = f.stun > 0 || helpless(f);
    f.cd -= dt; f.stun = Math.max(0, f.stun - dt); f.aggro = Math.max(0, f.aggro - dt); f.grudge -= dt; f.flash = Math.max(0, f.flash - dt * 7);
    if ((f.sight -= dt) <= 0) { f.sight = 0.35 + Math.random() * 0.15; const range = f.raid ? 90 : (this.night ? 28 : 18) * (g.sky.mist > 0.5 ? 0.6 : 1) * (me.crouch ? 0.5 : 1); f.view = !!home && this.sightline([f.pos.x, f.pos.y + f.h * 0.85, f.pos.z], [home.x, home.y + 1.25, home.z]); f.sees = live && pd < range && Math.abs(py) < 20 && this.sightline([f.pos.x, f.pos.y + f.h * 0.85, f.pos.z], [me.pos.x, me.pos.y + 1.3, me.pos.z]); if (f.sees) f.aggro = Math.max(f.aggro, 7); if (g.village.list.length && !f.site && !K.swim && !f.mark) { const v = g.village.prey(f, f.sees ? pd : 99); if (v) { f.mark = v; f.markT = 5; } } }
    let hunt = !!home || !!mark || (live && (f.aggro > 0 || f.raid)); if (f.home && Math.hypot(f.pos.x - f.home[0], f.pos.z - f.home[1]) > (f.leash || 26)) { f.aggro = 0; hunt = false; f.ty = Math.atan2(f.pos.x - f.home[0], f.pos.z - f.home[1]); f.go = 1; f.wait = 1; }
    if ((f.burn > 0 || f.venom > 0 || f.chill > 0) && this.ail(f, dt)) return;
    // Soleil : les créatures de la nuit se désagrègent
    if (f.night && !this.night && g.sky.day > 0.35 && (w.getLight(X, Math.floor(f.pos.y + f.h), Z) >> 4) > 12 && (f.sun -= dt) <= 0) { f.sun = 0.12; const r = body.crumble(Math.ceil(body.total * 0.025)); this.debris(r.voxels, body.S, { type: 'sun', dir: [0, 0.3, 0], point: [f.pos.x, f.pos.y + 1, f.pos.z] }); if (body.left < body.total * 0.35) { this.kill(f, { type: 'sun', dir: [0, 0.2, 0], point: [f.pos.x, f.pos.y + 1, f.pos.z] }, true); return; } }
    // Plaies ouvertes ; sans bras ni jambes, il s'éteint peu à peu
    for (const l of f.leaks) if ((l.t -= dt) > 0 && Math.random() < dt * 26 * g.fx.quality) { const up = body.by[l.d.parent], o = up ? up.def.pivot : [0, 0, 0]; TMP.set(...l.d.at.map((v, i) => (v - o[i]) * body.S)).applyMatrix4(up?.alive ? up.mesh.matrixWorld : f.obj.matrixWorld); g.fx.spawn({ x: TMP.x, y: TMP.y, z: TMP.z, vx: rnd(-0.7, 0.7), vy: rnd(0, 1.4), vz: rnd(-0.7, 0.7), tile: g.gibs.tile, glow: 0.8, g: 9, life: 0.7, size: body.S * 0.7 }); }
    if (f.crawl && !f.arms && f.phase === 'lie') { f.hp -= f.max * 0.09 * dt; if (Math.random() < dt * 9) f.leaks.push({ d: body.by.legR.def, t: 0.2 }); if (f.hp <= 0) { this.kill(f, { type: 'spike', dir: [0, 0.2, 0], point: [f.pos.x, f.pos.y + 0.2, f.pos.z] }); return; } }
    // Piques
    if ((f.spike -= dt) <= 0) { f.spike = 0.25; const y = Math.floor(f.pos.y + 0.1); if (w.id(X, y, Z) === B.spikes || w.shiftedAt(f.pos.x, f.pos.y + 0.1, f.pos.z)?.v % 256 === B.spikes) { f.spike = 0.55; g.audio.hit('metal'); if (this.hit(f, { dmg: 5.5, type: 'spike', point: [f.pos.x, f.pos.y + 0.1, f.pos.z], dir: [0, 1, 0], axes: [[[1, 0, 0], f.hw], [[0, 1, 0], 0.25], [[0, 0, 1], f.hw]] }).dead) return; } }

    const wet = w.id(X, Math.floor(f.pos.y + f.h * 0.5), Z) === B.water; if (K.swim) { if (!wet) { f.hp -= f.max * 0.06 * dt; if (f.hp <= 0) { this.kill(f, { type: 'spike', dir: [0, 0.2, 0], point: [f.pos.x, f.pos.y + 0.3, f.pos.z] }); return; } } /* échoué, il suffoque */ hunt = hunt && this.soaked(); }
    if (K.swim ? wet : K.fly && body.has('wingR', 0.35) && body.has('wingL', 0.35)) { f.loose = true; this.glide(f, dt, { hunt, home, aim, dist, dy, pd, out, live }); this.finish(f, dt, hunt, wet, pd); return; } f.loose = false; if (K.burrow) this.burrow(f, dt, hunt, dist, out);
    let sp = 0; const reach = K.reach + 0.35, close = dist < reach + f.hw * 0.5 + (home ? 0.45 : 0) && dy < f.h + 0.6 && dy > -1.9, bowman = K.act === 'bow' && body.has('armR') && body.has('bow'), led = f.raid && !f.chief && this.list.some((o) => o.chief && !o.dead && o.pos.distanceTo(f.pos) < 18);
    if (hunt && !out) {
      const see = home ? f.view : mark ? true : f.sees, way = f.raid && dist > 1.4 && !mark && (home || !siege.hearth) ? siege.lead(f) : null, lob = !!home && way?.far && dist < 26; if (way && !way.far) f.side = 0; f.ty = way?.yaw ?? Math.atan2(-dx, -dz) + f.side; sp = K.sp * (f.under ? 1.5 : led ? 1.25 : 1); f.ram = false;
      if (f.under) f.cd = Math.max(f.cd, 0.2); if (K.pounce && see && !home && !mark && f.onGround && f.legs > 2 && f.cd <= 0 && !f.wind && dist > 2.6 && dist < 6.5 && Math.abs(dy) < 2) { f.cd = K.cd * rnd(1, 1.6); f.rush = 0.5; f.rx = dx / dist * Math.min(12, dist * 2.1); f.rz = dz / dist * Math.min(12, dist * 2.1); f.vel.y = 5.2; f.onGround = false; f.leapt = 0.75; g.audio.foe(K.voice, f.pos.x, f.pos.y + 1, f.pos.z, 1.5); }
      if (f.leapt > 0) { f.leapt -= dt; f.cd = Math.max(f.cd, 0.3); if (pd < f.hw + 1 && Math.abs(py) < 1.6) { f.leapt = 0; f.rush = 0; f.hitT = 0.28; g.combat.hurt(K.dmg * f.pow, { x: f.pos.x, z: f.pos.z }, `Vaincu par un ${K.name.toLowerCase()}`, 7); } }
      if (bowman) { if (see && dist < 15) sp = dist < 6 ? -K.sp * 0.8 : 0; if (see && dist < 22 && f.cd <= 0 && !f.wind) { f.wind = K.wind; g.audio.foe(K.voice, f.pos.x, f.pos.y + 1, f.pos.z, 1.6); } } else if (((K.rock && see && dist > 8 && dist < 26) || (lob && K.act !== 'fuse')) && f.cd <= 0 && !f.wind) { f.wind = K.wind; f.toss = true; } else if (close && f.cd <= 0 && !f.wind && (see || dist < (home ? f.hw + 1.6 : 1.6))) { f.wind = K.wind; f.toss = false; f.armSide = f.arms === 1 ? (body.has('armR') ? 1 : -1) : Math.random() < 0.34 ? 0 : Math.random() < 0.5 ? 1 : -1; if (K.act === 'fuse') g.audio.fuse(f.pos.x, f.pos.y, f.pos.z, K.wind); }
      if (close && !bowman && dist < f.hw + (home ? 1.05 : 0.55)) sp = 0;
      if (way?.wall && !f.wind) { if (K.act === 'fuse') { f.wind = K.wind; g.audio.fuse(f.pos.x, f.pos.y, f.pos.z, K.wind); } else { sp = 0; siege.gnaw(f, way.wall, dt); } } else if (f.raid && K.mass > 2 && f.bump && !f.wind && !close) f.ram = siege.ram(f, dt);
    } else if (!out) { const prowl = this.night && live && !f.home && pd < 64 && Math.abs(py) < 14 && !this.safe(me.pos.x, me.pos.z); /* la nuit, ils flairent qui dort dehors ; près du foyer, ils perdent la piste */ if ((f.wait -= dt) <= 0) { f.go = Math.random() < (prowl ? 0.75 : 0.5) ? 1 : 0; f.wait = rnd(1.5, prowl ? 3.5 : 5); if (f.go) f.ty = prowl && Math.random() < 0.55 ? Math.atan2(-px, -pz) + rnd(-0.7, 0.7) : f.home && Math.random() < 0.6 ? Math.atan2(f.pos.x - f.home[0], f.pos.z - f.home[1]) + rnd(-0.6, 0.6) : f.yaw + rnd(-1.5, 1.5); } sp = f.go * K.sp * (prowl ? 0.6 : 0.4); }
    if (f.wind > 0 && !out) { sp = K.act === 'fuse' ? K.sp * 0.55 : K.act === 'melee' ? sp * 0.35 : 0; f.ty = Math.atan2(-dx, -dz); f.wind -= dt; if (f.wind <= 0) { f.wind = 0; f.hitT = 0.28; f.cd = K.cd * rnd(0.85, 1.25); if (K.act === 'melee' && f.onGround && dist > 0.8) { f.vel.x -= Math.sin(f.yaw) * 3.2; f.vel.z -= Math.cos(f.yaw) * 3.2; } if (this.strike(f, dist, dy, reach, arms, bowman, home)) return; } }
    if (f.crawl) sp *= 0.35 + 1.1 * Math.abs(Math.sin(f.ph)); sp *= limp * (f.chill > 0 ? f.slow : 1); if (!out) f.yaw += wrap(f.ty - f.yaw) * Math.min(1, dt * (K.mass > 2 ? 3.5 : f.crawl ? 2.2 : 7)); const fx = -Math.sin(f.yaw), fz = -Math.cos(f.yaw), water = w.id(X, Math.floor(f.pos.y + 0.4), Z) === B.water, stray = K.fly || K.swim, hop = K.act === 'hop' || stray; /* aile perdue ou hors de l'eau : il sautille */ if (stray) sp *= 0.3;
    const lame = f.legMax === 2 && f.legs === 1 && f.phase === 'up'; if ((hop || lame) && f.onGround && !water) sp *= 0.05; const k = 1 - Math.exp(-dt * (out ? 3 : f.onGround ? 9 : hop || lame ? 0.4 : 1.6)); if (!out || f.onGround) { f.vel.x += (fx * sp - f.vel.x) * k; f.vel.z += (fz * sp - f.vel.z) * k; }
    if (sp > 0 && !hunt && f.onGround) { const a = Math.floor(f.pos.x + fx), c = Math.floor(f.pos.z + fz), b = Math.floor(f.pos.y + 0.1); let q = 0; while (q < 4 && !w.collisionBoxes(a, b - 1 - q, c).length) q++; if (q > 2 || w.id(a, b - 1, c) === B.water) { f.ty += 2; f.go = 0; } }
    for (const o of this.list) if (o !== f && !o.dead) { const a = f.pos.x - o.pos.x, b = f.pos.z - o.pos.z, q = Math.hypot(a, b), m = f.hw + o.hw; if (q < m && Math.abs(f.pos.y - o.pos.y) < 1.5) { f.vel.x += a / (q + 0.05) * dt * 12; f.vel.z += b / (q + 0.05) * dt * 12; } } if (live && pd < f.hw + 0.3 && py < f.h && py > -1.7) { f.vel.x -= px / (pd + 0.05) * dt * 26; f.vel.z -= pz / (pd + 0.05) * dt * 26; }
    if (f.rush > 0) { f.rush -= dt; f.vel.x = f.rx; f.vel.z = f.rz; } // élan d'un gardien
    f.vel.y = water ? f.vel.y + (2.2 - f.vel.y) * dt * 5 : Math.max(-32, f.vel.y - 24 * dt); const vy = f.vel.y, c = move(w, f, f.vel.x * dt, f.vel.y * dt, f.vel.z * dt), air = !f.onGround; f.onGround = c.ground;
    if (c.y) { if (vy < -3 && BLOCKS[w.id(X, Math.floor(f.pos.y - 0.2), Z)].bouncy) f.vel.y = Math.min(18, -vy * 0.95 + 1); else f.vel.y = 0; if (vy < -17) { if (this.hit(f, { dmg: (-vy - 15) * 1.6, type: 'spike', point: [f.pos.x, f.pos.y, f.pos.z], dir: [0, 1, 0], axes: [[[1, 0, 0], 0.4], [[0, 1, 0], 0.3], [[0, 0, 1], 0.4]] }).dead) return; } if (air && vy < -4) { f.sqv += Math.min(5, -vy * 0.35); if (vy < -13 && f.legMax === 2) topple(f, [f.vel.x + rnd(-1, 1), f.vel.z + rnd(-1, 1)], 0.7); if (hop) g.audio.squish(f.pos.x, f.pos.y, f.pos.z, f.h); if (K.boss) { g.fx.shake = Math.max(g.fx.shake, 0.5 - pd * 0.02); g.audio.stomp(f.pos.x, f.pos.y, f.pos.z); } } }
    if (hop && f.onGround && !f.stun && sp > 0) { if ((f.leap = (f.leap || 0) - dt) <= 0) { f.leap = hunt ? rnd(0.25, 0.6) : rnd(0.8, 2); const j = K.sp * (stray ? 0.45 : hunt ? 1.45 : 0.8); f.vel.set(fx * j, stray ? 4 : hunt ? 7.4 : 5, fz * j); f.onGround = false; f.sqv = -4; } }
    if (lame && f.onGround && !out && sp > 0) { f.vel.set(fx * K.sp * 0.8, 3.7, fz * K.sp * 0.8); f.onGround = false; f.sqv -= 1.5; if ((f.tired -= 0.38) <= 0) { f.tired = rnd(2, 5); topple(f, [fx * 2 + rnd(-1, 1), fz * 2 + rnd(-1, 1)], 0.8); } } // cloche-pied, jusqu'à perdre l'équilibre
    f.bump = c.x || c.z; if (f.bump && f.onGround && sp > 0 && !hop && !lame && !out && !f.ram) { f.vel.y = K.boss ? 9.6 : f.crawl ? 6.4 : 7.7; f.stuck += dt * 6; } else f.stuck = Math.max(0, f.stuck - dt); // saute, puis contourne l'obstacle
    if (f.stuck > 1.2) { f.stuck = 0; f.side = f.side ? 0 : (Math.random() < 0.5 ? 1 : -1) * rnd(0.8, 1.5); f.turn = 1.3; } if (f.side && (f.turn -= dt) <= 0) f.side = 0; this.finish(f, dt, hunt, water, pd);
  }
  /** Feu, venin, givre laissés par une rune. Retourne true s'il en meurt */
  ail(f, dt) {
    const { g } = this, p = f.pos, puff = (tile, n) => { if (Math.random() < dt * n) g.fx.sparks(p.x + rnd(-f.hw, f.hw), p.y + rnd(0.1, f.h), p.z + rnd(-f.hw, f.hw), tile, 1, 0.7, 0.5); };
    if (f.burn > 0) { f.burn -= dt; f.hp -= f.burnD * dt; puff(g.fx.fireTile, 26); if (f.burn <= 0) f.burnD = 0; } if (f.venom > 0) { f.venom -= dt; f.hp -= f.venomD * dt; puff(T('gel'), 9); if (f.venom <= 0) f.venomD = 0; } if (f.chill > 0) { f.chill -= dt; puff(T('ice'), 7); }
    if (f.hp > 0) return false; this.kill(f, { type: 'spike', dir: [0, 0.2, 0], point: [p.x, p.y + 0.4, p.z] }); return true;
  }
  finish(f, dt, hunt, water, pd) {
    const { g } = this, K = f.K; if (f.pos.y < -15) { f.dead = true; this.free(f); return; }
    if (!f.under && (f.talk -= dt) <= 0) { f.talk = rnd(5, 14); if (pd < 26) g.audio.foe(K.voice, f.pos.x, f.pos.y + 1, f.pos.z, 0.9); } gestures(f, dt, g, hunt, water); balance(f, dt, g, (h) => this.room(f, h)); this.shade(f, dt);
  }
  /** Le joueur est-il à portée d'un nageur : dans l'eau, ou en barque ? */
  soaked() { const { g } = this, p = g.player.pos; return !!g.rides.seat?.boat || g.world.id(Math.floor(p.x), Math.floor(p.y + 0.35), Math.floor(p.z)) === B.water; }
  /** Dans les airs ou dans l'eau : ni pas, ni saut. Il tourne autour de sa proie, prend son élan, pique, mord, remonte */
  glide(f, dt, { hunt, home, aim, dist, dy, pd, out, live }) {
    const { g } = this, w = g.world, K = f.K, p = f.pos, v = f.vel, swim = !!K.swim, high = home ? 0.6 : 1.1, t = [p.x, p.y, p.z]; let sp = K.sp, grip = swim ? 3 : 2.6; f.spin ??= Math.random() < 0.5 ? -1 : 1; f.orbit = (f.orbit ?? Math.random() * TAU) + dt * f.spin * (swim ? 0.6 : 0.8); f.wait -= dt;
    if (out) { grip = 1.2; sp = 0; if (!swim) v.y -= 15 * dt; } else if (hunt) {
      const gap = Math.hypot(dist, dy + high - f.h / 2); if (f.wind > 0) { if ((f.wind -= dt) <= 0) { f.wind = 0; f.dive = swim ? 1.3 : 1.9; g.audio.whoosh(1.3, p.x, p.y, p.z); } } else if (f.dive > 0) {
        f.dive -= dt; t[0] = aim.x + (home ? 0 : g.player.vel.x * 0.18); t[1] = aim.y + high - f.h / 2; t[2] = aim.z + (home ? 0 : g.player.vel.z * 0.18); sp *= swim ? 1.8 : 2.3; grip = 5;
        if (gap < K.reach + f.hw && (home || f.mark || this.sightline([p.x, p.y + f.h / 2, p.z], [aim.x, aim.y + 1, aim.z]))) { f.dive = 0; f.hitT = 0.28; f.cd = K.cd * rnd(0.85, 1.3); if (home) g.base.hurt(K.dmg * f.pow, f); else if (f.mark) g.village.hurt(f.mark, K.dmg * f.pow * 0.7, f); else g.combat.hurt(K.dmg * f.pow, { x: p.x, z: p.z }, `Vaincu par un${K.fem ? 'e' : ''} ${K.name.toLowerCase()}`, 4); if (!swim) v.y = 6; } else if (f.dive <= 0) f.cd = K.cd * 0.5;
      } else { const r = swim ? 3.4 : 5; t[0] = aim.x + Math.cos(f.orbit) * r; t[1] = aim.y + (swim ? 0 : 3.6 + Math.sin(g.clock * 1.7 + f.max) * 0.7); t[2] = aim.z + Math.sin(f.orbit) * r; if (f.lane && home) { t[0] = f.lane[0]; t[1] = f.lane[1]; t[2] = f.lane[2]; } if (f.cd <= 0 && dist < 13 && (f.sees || f.view || f.raid)) { f.wind = K.wind; g.audio.foe(K.voice, p.x, p.y, p.z, 1.5); } }
    } else {
      if (f.wait <= 0 || !f.spot) { f.wait = rnd(2, 5); const a = Math.random() * TAU, d = rnd(3, 9), hunts = !swim && this.night && live && pd < 60 && Math.random() < 0.4, c = f.home ? { x: f.home[0], z: f.home[1] } : hunts ? g.player.pos : p, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, top = w.topY(Math.floor(x), Math.floor(z)); f.spot = [x, swim ? p.y + rnd(-1.5, 1.5) : p.y < top - 4 ? p.y + rnd(-1.5, 2) : top + rnd(4, 8), z]; }
      t[0] = f.spot[0]; t[1] = f.spot[1]; t[2] = f.spot[2]; sp *= 0.5;
    }
    const d = [t[0] - p.x, t[1] - p.y, t[2] - p.z], l = Math.hypot(...d) || 1, k = 1 - Math.exp(-dt * grip), q = Math.min(sp, l * 3) / l * (f.chill > 0 ? f.slow : 1); v.x += (d[0] * q - v.x) * k; v.z += (d[2] * q - v.z) * k; if (!out || swim) v.y += (d[1] * q - v.y) * k; v.y = Math.max(-26, v.y);
    if (swim) { const wet = (x, y, z) => w.id(Math.floor(x), Math.floor(y), Math.floor(z)) === B.water, m = f.hw + 0.25; if (v.x && !wet(p.x + Math.sign(v.x) * m, p.y + 0.3, p.z)) v.x = 0; if (v.z && !wet(p.x, p.y + 0.3, p.z + Math.sign(v.z) * m)) v.z = 0; if (v.y > 0 && !wet(p.x, p.y + f.h * 0.75, p.z)) v.y = 0; }
    if (!out) { f.ty = f.dive > 0 || f.wind > 0 ? Math.atan2(p.x - aim.x, p.z - aim.z) : Math.hypot(v.x, v.z) > 0.5 ? Math.atan2(-v.x, -v.z) : f.ty; f.yaw += wrap(f.ty - f.yaw) * Math.min(1, dt * 6); }
    const c = move(w, f, v.x * dt, v.y * dt, v.z * dt); f.onGround = c.ground; f.bump = c.x || c.z;
    if (c.x || c.y || c.z) { f.wait = Math.min(f.wait, 0.4); if (f.dive > 0 && f.raid) { const n = Math.hypot(...d) || 1, u = d.map((q) => q / n), m = [p.x, p.y + f.h / 2, p.z], e = [f.hw, f.h / 2, f.hw]; let b = null, bd = 9; for (let i = 0; i < 27; i++) { const o = [i % 3 - 1, ((i / 3) | 0) % 3 - 1, ((i / 9) | 0) - 1], q = m.map((c, j) => Math.floor(c + o[j] * e[j] + u[j] * 0.45)); if (!w.get(...q)) continue; const r = q.map((c, j) => c + 0.5 - m[j]), a = r[0] * u[0] + r[1] * u[1] + r[2] * u[2], far = Math.hypot(...r.map((c, j) => c - u[j] * a)); if (far < bd) { bd = far; b = q; } } if (b && g.siege.wall(...b) < 255) { g.siege.chip(...b, 1.6); f.lane ??= m.map((c, j) => c - u[j] * 2.6); } else f.lane = null; /* même ligne jusqu'à ce qu'elle soit ouverte */ g.audio.hit('stone'); f.dive = 0; f.cd = K.cd * 0.35; v.y = 3; } /* un mur ou un toit : il l'entame, puis reprend de la hauteur */ else if (f.bump && !swim) { v.y = Math.max(v.y, 4); f.orbit += dt * 4 * f.spin; } if (c.y) v.y = out ? 0 : v.y; }
    for (const o of this.list) if (o !== f && o.loose && !o.dead) { const a = p.x - o.pos.x, b = p.z - o.pos.z, m = Math.hypot(a, b); if (m < 1.1 && Math.abs(p.y - o.pos.y) < 1) { v.x += a / (m + 0.05) * dt * 9; v.z += b / (m + 0.05) * dt * 9; } }
  }
  /** Fouisseur : hors de vue et hors d'atteinte sous un sol meuble, il jaillit au contact */
  burrow(f, dt, hunt, dist, out) {
    const { g } = this, w = g.world, p = f.pos, v = w.get(Math.floor(p.x), Math.floor(p.y - 0.2), Math.floor(p.z)), soft = SOFT.has(v & 255), show = () => { f.under = false; f.obj.visible = true; };
    if (f.under) { f.obj.visible = false; f.downFor = (f.downFor || 0) + dt; if (Math.hypot(f.vel.x, f.vel.z) > 0.4 && Math.random() < dt * 22) g.fx.dust(p.x, p.y, p.z, v & 255 ? v : B.sand, 2, 1.2); if (Math.random() < dt * 1.6) g.audio.mat('sand', p.x, p.y, p.z, 0.5, 0.6); if (f.onGround && !soft) show(); else if (hunt && dist < 2.4) { show(); f.up = rnd(5, 8); f.vel.y = 6.5; f.onGround = false; f.cd = 0.25; f.sqv = -5; g.fx.dust(p.x, p.y, p.z, v & 255 ? v : B.sand, 26, 4); g.audio.stomp(p.x, p.y, p.z); g.audio.foe(f.K.voice, p.x, p.y + 1, p.z, 1.2); } return; }
    f.up = (f.up || 0) - dt; if (f.up <= 0 && f.onGround && soft && !out && !f.wind && f.legs > 1 && (!hunt || dist > 3.5)) { f.under = true; f.downFor = 0; f.phase = 'up'; g.fx.dust(p.x, p.y, p.z, v, 18, 2.6); g.audio.mat('sand', p.x, p.y, p.z, 1, 0.6); }
  }
  /** Fin de l'élan : le coup part. Retourne true si l'ennemi est mort (boumeur) */
  strike(f, dist, dy, reach, arms, bowman, home) {
    const { g } = this, K = f.K, me = g.player, p = f.pos, from = { x: p.x, y: p.y, z: p.z }; g.audio.whoosh(0.7, p.x, p.y + 1, p.z);
    if (K.act === 'fuse') { this.kill(f, { type: 'blast', dir: [0, 0.5, 0], point: [p.x, p.y + 0.6, p.z] }, true); g.fx.explosion(p.x, p.y + 0.7, p.z, 2.6); g.audio.explosion(p.x, p.y, p.z, 2.4); g.fx.shake = Math.min(1.2, g.fx.shake + Math.max(0, 1 - dist / 9)); if (f.raid) g.siege.blow(p.x, p.y + 0.6, p.z, 2.1); if (home && dist < 4.2) g.base.hurt(K.dmg * f.pow, f); g.combat.blast(p.x, p.y + 0.6, p.z, 3.9, K.dmg * f.pow, { label: 'Soufflé par un boumeur' }); return true; }
    if (bowman || f.toss) { const y = p.y + f.h * (f.toss ? 1 : 0.8), sp = f.toss ? 19 : 25, t = dist / sp, G = f.toss ? 13 : 9, T = home || f.mark?.pos || me.pos, lead = home || f.mark ? 0 : t * 0.55, big = f.toss && K.rock, aim = [T.x + me.vel.x * lead - p.x, T.y + (home ? 0.7 : 1.1) - y + 0.5 * G * t * t, T.z + me.vel.z * lead - p.z], l = Math.hypot(...aim), s = f.toss ? 0.03 : 0.045; g.combat.launch({ x: p.x - Math.sin(f.yaw) * (f.hw + 0.3), y, z: p.z - Math.cos(f.yaw) * (f.hw + 0.3), v: aim.map((q) => (q / l + rnd(-s, s)) * sp), g: G, dmg: (f.toss ? (big ? 7 : 2) : K.dmg) * f.pow, foe: true, rock: f.toss, small: f.toss && !big, raid: f.raid, label: big ? 'Écrasé par un rocher' : f.toss ? 'Lapidé' : 'Transpercé par un archer d’os' }); if (f.toss) f.cd = Math.max(f.cd, 2.6); g.audio.bow(0.6, p.x, y, p.z); f.toss = false; return false; }
    if (K.act === 'slam') { g.fx.shake = Math.max(g.fx.shake, 0.6 - dist * 0.04); g.audio.stomp(p.x, p.y, p.z); const v = g.world.get(Math.floor(p.x), Math.floor(p.y - 0.3), Math.floor(p.z)) || B.stone; for (let i = 0; i < 3; i++) g.fx.dust(p.x - Math.sin(f.yaw) * reach * 0.6, p.y, p.z - Math.cos(f.yaw) * reach * 0.6, v, 9, 4); }
    if (home && dist < reach + 0.9 + f.hw * 0.5) g.base.hurt(K.dmg * f.pow * arms, f); if (home && K.act !== 'slam') return false; if (!home && f.mark) { if (dist < reach + 0.5 + f.hw * 0.5) g.village.hurt(f.mark, K.dmg * f.pow * arms * 0.7, f); return false; }
    const face = Math.abs(wrap(Math.atan2(p.x - me.pos.x, p.z - me.pos.z) - f.yaw)), q = Math.hypot(me.pos.x - p.x, me.pos.z - p.z), v = me.pos.y - p.y; if (q < reach + 0.45 + f.hw * 0.5 && v < f.h + 0.6 && v > -1.9 && (face < 1.1 || q < 1) && this.sightline([p.x, p.y + f.h * 0.7, p.z], [me.pos.x, me.pos.y + 1, me.pos.z])) g.combat.hurt(K.dmg * f.pow * arms, from, K.boss && f.site ? `Vaincu par ${K.name}` : `Vaincu par ${K.fem ? 'une ' : 'un '}${K.name.toLowerCase()}`, K.act === 'slam' ? 11 : 5); return false;
  }
  shade(f, dt) { // lumière du lieu, éclair des coups, mèche
    const { g } = this, w = g.world, K = f.K, q = f.wind > 0 ? 1 - f.wind / K.wind : 0, fuse = f.puff;
    const l = w.lightAt({ x: f.pos.x, y: f.pos.y + f.h * 0.6, z: f.pos.z }), u = f.mat.userData.u, bl = l[1] ** 2; const c0 = 0.16 + 0.84 * l[0] * l[0]; if (f.elite || f.rage) f.mat.color.setRGB(c0 * 1.25, c0 * 0.62, c0 * 0.72); else if (f.chill > 0) f.mat.color.setRGB(c0 * 0.6, c0 * 0.9, c0 * 1.3); else if (f.venom > 0) f.mat.color.setRGB(c0 * 0.8, c0 * 1.15, c0 * 0.6); else f.mat.color.setScalar(c0); u.uLit.value.set(1.1 * bl + 0.05, 0.75 * bl + 0.055, 0.42 * bl + 0.08); const fl = f.flash * 0.55 + (fuse > 1 && Math.sin(q * q * 50) > 0 ? 0.5 : 0); u.uFlash.value.setRGB(fl, fl * 0.85, fl * 0.8);
    if (f.kind === 'boomer' && Math.random() < dt * (f.wind > 0 ? 40 : 6)) g.fx.sparks(f.obj.position.x, f.pos.y + f.h + 0.3, f.obj.position.z, g.fx.fireTile, 1, 0.9, 0.35);
  }
  serialize() { return { day: this.day, wave: this.wave, cleared: [...this.cleared], fell: this.fell, prev: this.prev, warned: this.warned, came: this.came, slain: this.slain, routed: this.routed }; }
  deserialize(d) { if (!d) return; this.day = d.day || 1; this.wave = d.wave | 0; this.cleared = new Set(d.cleared || []); this.fell = !!d.fell; this.prev = d.prev ?? this.g.hour; this.warned = d.warned | 0; this.came = d.came | 0; this.slain = d.slain | 0; this.routed = d.routed | 0; }
}
