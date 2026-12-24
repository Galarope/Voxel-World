// Le village : un lit dans une pièce fermée, avec une porte et de la lumière, et quelqu'un vient y vivre.
// Les habitants sortent le jour, rentrent dormir la nuit, commercent et confient de petites missions.
import * as THREE from 'three';
import { B, BLOCKS, SHAPE, T } from '../world/blocks.js';
import { ON, pkey } from '../world/constants.js';
import { move, rayBox } from '../player/physics.js';
import { VoxelBody, giveMaterial, makePart, takeMaterial } from '../combat/VoxelBody.js';
import { balance, gestures, setup } from '../combat/stance.js';

const TAU = Math.PI * 2, wrap = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI, rnd = (a, b) => a + Math.random() * (b - a), pick = (l) => l[(Math.random() * l.length) | 0], DAY = 15 * 60, MAX = 10;
const NAMES = ['Ambre', 'Basile', 'Camille', 'Dune', 'Églantine', 'Félix', 'Garance', 'Hugo', 'Iris', 'Jules', 'Kerann', 'Lison', 'Maëlle', 'Noé', 'Olive', 'Prune', 'Quentin', 'Rose', 'Sacha', 'Théo', 'Ulysse', 'Violette', 'Wendy', 'Yuna', 'Zélie'];
/**
 * Métiers. sells / buys : [objet, quantité, écus, amitié requise, seulement en Aventure] ; asks : demandes possibles [objet, quantité, écus]
 */
export const JOBS = {
  farmer: { name: 'Potager', top: 'c_green', leg: 'planks_dark', hat: 'hay', buys: [['wheat', 12, 3, 0], ['carrot', 10, 3, 0], ['tomato', 10, 3, 0], ['pumpkin', 4, 4, 0], ['egg', 6, 4, 1]], sells: [['compost', 6, 4, 0], ['pumpkin_seeds', 5, 3, 0], ['hay', 6, 5, 0], ['sprinkler', 1, 7, 1], ['stew', 1, 6, 2], ['scarecrow', 1, 9, 2]], asks: [['wheat', 16, 8], ['pumpkin', 5, 9], ['egg', 5, 8], ['pie', 2, 12], ['bread', 4, 9]] },
  smith: { name: 'Forge', top: 'c_gray', leg: 'c_black', hat: 'c_black', buys: [['iron_ore', 6, 5, 0], ['coal_ore', 12, 4, 0], ['gold_ore', 3, 6, 1]], sells: [['metal', 4, 8, 0], ['cable', 12, 6, 0], ['gold', 3, 14, 1], ['door_metal', 1, 6, 1], ['dart', 1, 10, 2], ['turret', 1, 20, 2, true], ['crystal', 6, 30, 3]], asks: [['iron_ore', 10, 11], ['coal_ore', 20, 9], ['gold_ore', 5, 14], ['crystal', 4, 13]] },
  mason: { name: 'Taille de pierre', top: 'c_orange', leg: 'c_gray', hat: 'c_yellow', buys: [['cobble', 40, 3, 0], ['clay', 16, 4, 0], ['sand', 32, 3, 0]], sells: [['stone_bricks', 24, 4, 0], ['bricks', 24, 5, 0], ['marble', 20, 6, 0], ['glass', 16, 5, 1], ['dungeon_brick', 24, 9, 2], ['obsidian', 8, 14, 3]], asks: [['cobble', 60, 8], ['clay', 20, 9], ['sandstone', 24, 9], ['slate', 20, 10]] },
  fisher: { name: 'Pêche', top: 'c_blue', leg: 'c_white', hat: 'c_yellow', buys: [['fish', 5, 5, 0], ['fish_gold', 1, 12, 0]], sells: [['rod', 1, 7, 0], ['fish_grilled', 3, 5, 0], ['boat', 1, 12, 0], ['scroll', 1, 16, 2]], asks: [['fish', 6, 10], ['fish_grilled', 3, 11], ['fish_gold', 1, 20]] },
  tailor: { name: 'Teinture', top: 'c_pink', leg: 'c_purple', hat: 'c_red', buys: [['c_white', 12, 4, 0], ['lavender', 8, 3, 0], ['flower_blue', 8, 3, 0]], sells: [['c_red', 16, 5, 0], ['c_cyan', 16, 5, 0], ['c_purple', 16, 5, 0], ['bed', 1, 8, 0], ['glass_blue', 12, 7, 1], ['trampoline', 1, 9, 2]], asks: [['c_white', 16, 9], ['flower_red', 10, 7], ['lavender', 12, 8], ['c_yellow', 10, 8]] },
  sage: { name: 'Grimoires', top: 'c_purple', leg: 'c_blue', hat: 'c_blue', buys: [['crystal', 4, 7, 0], ['mushroom', 8, 3, 0], ['essence', 6, 5, 1, true]], sells: [['scroll', 1, 14, 0], ['rune', 6, 9, 0], ['potion', 2, 9, 0, true], ['phantom', 6, 12, 1], ['soup', 2, 7, 1], ['crystal', 6, 22, 2]], asks: [['mushroom', 10, 8], ['crystal', 5, 14], ['glowshroom', 6, 12], ['fish_gold', 1, 18]] },
};
const TALK = {
  hello: ['Belle journée, non ?', 'Vous avez vu cette vue ?', 'J’ai dormi comme une souche.', 'Il paraît que des couloirs courent sous nos pieds…', 'Mon ancien village n’avait pas d’aussi jolis toits.', 'Les capybaras sont de bon conseil.'],
  night: ['Il est tard. Fermez bien les portes.', 'Je rentre, il fait nuit.'], red: ['Le ciel est rouge ! Restez à l’abri.'], friend: ['Ah, vous voilà ! Je pensais justement à vous.', 'Sans vous, ce village n’existerait pas.'], job: { farmer: ['La terre est bonne par ici. Reste à l’arroser.'], smith: ['Le métal, ça s’écoute avant de se frapper.'], mason: ['Une belle pierre n’est jamais tout à fait droite.'], fisher: ['La pluie ? Le meilleur moment pour pêcher.'], tailor: ['Ce mur manque de couleur, si je puis me permettre.'], sage: ['Quatre autels, quatre gardiens. Les livres ne mentent pas.'] },
};

const SKINS = ['skin_a', 'skin_b', 'skin_c']; SKINS.forEach(T); // déclarées avant que les textures soient peintes
const eq = (v, ...l) => l.includes(v), models = new Map();
/** Corps d'un habitant : habits du métier, visage et coiffure à lui */
function person(job, look) {
  const key = job + look.join(); if (models.has(key)) return models.get(key); const J = JOBS[job], [skin, hair, style] = look, S = SKINS[skin % 3], H = ['planks_dark', 'c_black', 'planks_oak', 'c_orange', 'c_white'][hair % 5];
  const torso = makePart('torso', [7, 7, 4], [3.5, 0, 2], [0, 7, 0], (x, y, z) => (y === 0 ? 'planks_dark' : z === 0 && x > 1 && x < 5 && y < 6 && eq(job, 'smith', 'farmer', 'mason') ? 'planks_oak' : y === 6 && eq(x, 3) ? S : J.top));
  const head = makePart('head', [6, 9, 6], [3, 0, 3], [3.5, 7, 2], (x, y, z) => { const edge = eq(x, 0, 5) || eq(z, 0, 5); if (y > 6) return style % 3 === 0 && (y === 7 ? true : !edge) ? J.hat : 0; if (y === 6) return style % 3 === 0 ? J.hat : edge && (x + z) % 5 === 0 ? 0 : H; if (z === 5 || (y === 5) || (style % 3 === 1 && eq(x, 0, 5) && z > 2)) return H; if (z === 0 && y === 3 && eq(x, 1, 4)) return 'c_black'; if (z === 0 && y === 1 && x > 1 && x < 4) return 'c_red'; return S; }, { parent: 'torso' });
  const limb = (n, at, tile, tip, par) => makePart(n, [3, 7, 3], [1.5, 6.5, 1.5], at, (x, y) => (y < 2 ? tip : tile), { parent: par }), m = { S: 0.088, parts: [torso, head, limb('armR', [8.4, 6.5, 2], J.top, S, 'torso'), limb('armL', [-1.4, 6.5, 2], J.top, S, 'torso'), limb('legR', [1.75, 6.5, 0], J.leg, 'c_black'), limb('legL', [-1.75, 6.5, 0], J.leg, 'c_black')] }; models.set(key, m); return m;
}
const NONE = new THREE.BufferGeometry(), Y = new THREE.Vector3(0, 1, 0), LIE = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)).multiply(new THREE.Quaternion().setFromAxisAngle(Y, Math.PI)); // sur le dos, tête vers l'oreiller
const KIND = { h: 1.72, hw: 0.28, mass: 1, act: 'melee', sp: 1.65, wind: 1 };

export class Village {
  constructor(game) { this.g = game; this.scene = game.scene; this.beds = new Map(); this.list = []; this.lost = []; this.t = 1; this.shut = []; }
  dispose() { for (const v of this.list) this.free(v); this.list = []; }
  free(v) { this.scene.remove(v.obj); v.body.dispose(); giveMaterial(v.mat); }
  get day() { return Math.floor((this.g.meta?.played || 0) / DAY); }

  // — Maisons
  onBlock(x, y, z, a, b) { const A = a & 255, C = b & 255; if (A === C) return; const k = pkey(x, y, z); if (A === B.bed) { const q = this.beds.get(k); this.beds.delete(k); if (q?.who) { const v = this.list.find((o) => o.bed === q); this.lost.push(q.who); if (v) { this.g.ui.toast(`${q.who.name} n’a plus de lit`, 'warn'); this.list.splice(this.list.indexOf(v), 1); this.free(v); } } } if (C === B.bed) this.beds.set(k, { x, y, z, wait: 25, who: null }); }
  /** Inspecte la pièce autour d'un lit → { ok, why } */
  room(x, y, z) {
    const w = this.g.world, door = (id) => BLOCKS[id].orient === 'door' || id === B.gate, wall = (X, Y, Z) => { const id = w.id(X, Y, Z), b = BLOCKS[id]; return SHAPE[id] === 1 || SHAPE[id] === 4 || door(id) || b.model === 'slab' || b.model === 'stairs' || id === B.phantom; };
    const q = [[x, y, z]], seen = new Set([pkey(x, y, z)]); let doors = 0, light = 0, floor = 0; for (let i = 0; i < q.length; i++) { if (q.length > 640) return { ok: false, why: 'la pièce n’est pas fermée, ou bien trop vaste' }; const [a, b, c] = q[i]; light = Math.max(light, w.getLight(a, b, c) & 15); if (wall(a, b - 1, c)) floor++; for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const X = a + dx, Y = b + dy, Z = c + dz, k = pkey(X, Y, Z); if (seen.has(k)) continue; seen.add(k); if (door(w.id(X, Y, Z))) doors++; else if (!wall(X, Y, Z)) q.push([X, Y, Z]); } }
    return !doors ? { ok: false, why: 'il manque une porte' } : light < 8 ? { ok: false, why: 'il fait trop sombre : une torche, une lanterne ?' } : floor < 6 ? { ok: false, why: 'la pièce est trop petite' } : { ok: true, why: '' };
  }
  /** Clic droit sur un lit */
  bed(x, y, z) { const { g } = this, q = this.beds.get(pkey(x, y, z)); if (!q) { this.beds.set(pkey(x, y, z), { x, y, z, wait: 25, who: null }); return this.bed(x, y, z); } if (q.who) return g.ui.toast(`Le lit de ${q.who.name}`); const r = this.room(x, y, z); if (!r.ok) return g.ui.toast('Personne n’habite ici : ' + r.why, 'warn'); g.ui.toast(this.count >= MAX ? 'Le village est au complet' : 'Un logis accueillant ! Quelqu’un viendra bientôt s’y installer'); }
  get count() { let n = 0; for (const q of this.beds.values()) if (q.who) n++; return n; }
  recruit() { const jobs = Object.keys(JOBS), has = [...this.beds.values()].map((q) => q.who?.job), free = jobs.filter((j) => !has.includes(j)), used = [...this.beds.values()].map((q) => q.who?.name); return { name: pick(NAMES.filter((n) => !used.includes(n))), job: pick(free.length ? free : jobs), look: [Math.random() * 3 | 0, Math.random() * 5 | 0, Math.random() * 3 | 0], love: 0, done: 0, day: -1, stock: {}, quest: null }; }
  settle(q, who, at) {
    const { g } = this; q.who = who; let to = at; for (let i = 0; i < 24 && !to; i++) { const a = Math.random() * TAU, r = rnd(12, 20), X = Math.floor(q.x + Math.cos(a) * r), Z = Math.floor(q.z + Math.sin(a) * r), Y = g.foes.ground(X, Z); if (g.world.isLoaded(X, Z) && Y > 0 && Y - q.y < 3 && q.y - Y < 7 && this.stand(X, Y, Z)) to = [X, Y, Z]; } const [x, y, z] = to || this.beside(q); this.spawn(q, x + 0.5, y + 0.02, z + 0.5); g.audio.discover(); g.ui.discover(who.name, `Nouveau voisin · ${JOBS[who.job].name}`, 0, 0); g.discovery.find('neighbor', 'Premier voisin', 'Il y a de la lumière chez vous'); if (this.count >= 4) g.discovery.find('village', 'Un village est né', 'Quatre foyers, quatre histoires');
  }

  // — Habitants
  spawn(bed, x, y, z) {
    const w = bed.who, mat = takeMaterial(), body = new VoxelBody(person(w.job, w.look), mat), obj = body.root; this.scene.add(obj); obj.position.set(x, y, z);
    const v = { villager: true, bed, who: w, K: KIND, body, obj, mat, pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), hw: KIND.hw, h: KIND.h, step: 0.6, onGround: false, stepped: 0, max: Math.random() * 100, yaw: Math.random() * TAU, ty: 0, wind: 0, stun: 0, ph: Math.random() * 6, squash: 0, path: null, at: 0, wait: 1, jam: 0, sleep: false }; v.ty = v.yaw; setup(v); this.list.push(v); return v;
  }
  stand(x, y, z) { const w = this.g.world, ok = (Y) => { const id = w.id(x, Y, z); return id !== B.water && (BLOCKS[id].orient === 'door' ? id === B.door : id === B.gate || w.collisionBoxes(x, Y, z).every((b) => b[4] <= 0.55)); }; if (!ok(y) || !ok(y + 1) || w.collisionBoxes(x, y + 1, z).some(() => BLOCKS[w.id(x, y + 1, z)].orient !== 'door')) return false; return w.collisionBoxes(x, y - 1, z).some((b) => b[4] > 0.4) || w.collisionBoxes(x, y, z).some((b) => b[4] <= 0.55); }
  /** Plus court chemin à pied ; done(x, y, z) dit si l'on est arrivé. Portes comprises */
  route(from, done, max = 2600) {
    const s = [Math.floor(from.x), Math.floor(from.y + 0.3), Math.floor(from.z)], q = [s], prev = new Map([[pkey(...s), -1]]); for (let i = 0; i < q.length && i < max; i++) { const [x, y, z] = q[i]; if (i && done(x, y, z)) { const l = []; for (let k = i; k >= 0; k = prev.get(pkey(...q[k]))) l.push(q[k]); return l.reverse(); } for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const d of [0, 1, -1, -2]) { const X = x + a, Y = y + d, Z = z + c, k = pkey(X, Y, Z); if (Y < 2 || prev.has(k) || Math.abs(X - s[0]) > 34 || Math.abs(Z - s[2]) > 34 || !this.stand(X, Y, Z)) continue; if (d > 0 && this.g.world.collisionBoxes(x, y + 2, z).length) continue; if (d < 0 && this.g.world.collisionBoxes(X, y + 1, Z).length) continue; prev.set(k, i); q.push([X, Y, Z]); break; } } return null;
  }
  think(v, dt) {
    const { g } = this, w = g.world, me = g.player.pos, X = Math.floor(v.pos.x), Z = Math.floor(v.pos.z), far = Math.abs(v.pos.x - me.x) + Math.abs(v.pos.z - me.z) > 100; v.obj.visible = !far && w.isLoaded(X, Z); if (!v.obj.visible) return; const night = g.hour >= 20 || g.hour < 6.3, q = v.bed;
    if (v.sleep) { if (night) return this.lie(v); this.dress(v, true); v.sleep = false; const at = this.beside(q); v.pos.set(at[0] + 0.5, at[1] + 0.02, at[2] + 0.5); v.wait = rnd(0, 6); v.path = null; }
    v.wait -= dt; const d = Math.hypot(v.pos.x - me.x, v.pos.z - me.z), close = d < 3.2 && Math.abs(v.pos.y - me.y) < 2 && !night; let sp = 0;
    if (close) { v.ty = Math.atan2(v.pos.x - me.x, v.pos.z - me.z); v.wait = Math.max(v.wait, 0.6); } else if (v.path) {
      const n = v.path[v.at]; if (!n) { v.path = null; v.wait = rnd(3, 11); if (night) { v.sleep = true; return; } } else { const dx = n[0] + 0.5 - v.pos.x, dz = n[2] + 0.5 - v.pos.z, l = Math.hypot(dx, dz); for (const c of [n, v.path[v.at - 1]]) if (c) { const id = w.get(c[0], c[1], c[2]); if (((id & 255) === B.door || (id & 255) === B.gate) && !((id >> 8) & ON)) { if ((id & 255) === B.gate) w.set(c[0], c[1], c[2], id | ON << 8); else g.setDoor(c[0], c[1], c[2], true); this.shut.push({ p: c, v }); } } if (l < 0.28 && Math.abs(n[1] - v.pos.y) < 1.2) { v.at++; v.jam = 0; } else { v.ty = Math.atan2(-dx, -dz); sp = KIND.sp * (night ? 1.35 : 1); if ((v.jam += dt) > 2.4) { v.jam = 0; v.pos.set(n[0] + 0.5, n[1] + 0.05, n[2] + 0.5); v.at++; } } }
    } else if (v.wait <= 0) this.wander(v, night);
    v.yaw += wrap(v.ty - v.yaw) * Math.min(1, dt * 8); const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), k = 1 - Math.exp(-dt * 9), wet = w.id(X, Math.floor(v.pos.y + 0.4), Z) === B.water; v.vel.x += (fx * sp - v.vel.x) * k; v.vel.z += (fz * sp - v.vel.z) * k; v.vel.y = wet ? v.vel.y + (2.4 - v.vel.y) * dt * 5 : Math.max(-30, v.vel.y - 24 * dt); const c = move(w, v, v.vel.x * dt, v.vel.y * dt, v.vel.z * dt); v.onGround = c.ground; if (c.y) v.vel.y = 0; if ((c.x || c.z) && v.onGround && sp) v.vel.y = 7.4; if (v.pos.y < -10) { v.pos.set(q.x + 0.5, q.y + 1, q.z + 0.5); v.vel.set(0, 0, 0); }
    gestures(v, dt, g, close, wet); if (v.wave > 0) { v.wave -= dt; const a = v.body.by.armR.mesh; a.rotation.set(2.7, 0, Math.sin(g.clock * 13) * 0.35 + 0.25); } balance(v, dt, g, () => true); this.shade(v);
  }
  wander(v, night) {
    const q = v.bed; if (night) { v.path = this.route(v.pos, (x, y, z) => Math.abs(x - q.x) + Math.abs(z - q.z) <= 1 && Math.abs(y - q.y) <= 1); v.at = 1; if (!v.path) { v.jam = 0; if (Math.hypot(v.pos.x - q.x - 0.5, v.pos.z - q.z - 0.5) < 2) v.sleep = true; else if (Math.hypot(v.pos.x - this.g.player.pos.x, v.pos.z - this.g.player.pos.z) > 9 || (v.tries = (v.tries || 0) + 1) > 3) { v.tries = 0; v.sleep = true; } v.wait = 3; } return; }
    const a = Math.random() * TAU, r = rnd(3, 13), x = Math.floor(q.x + Math.cos(a) * r), z = Math.floor(q.z + Math.sin(a) * r), friend = Math.random() < 0.3 && this.list.find((o) => o !== v && !o.sleep && Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) < 20), X = friend ? Math.floor(friend.pos.x) : x, Z = friend ? Math.floor(friend.pos.z) : z; if (!this.g.world.isLoaded(X, Z)) { v.wait = 2; return; } v.path = this.route(v.pos, (a, b, c) => Math.abs(a - X) + Math.abs(c - Z) <= (friend ? 2 : 0), 1500); v.at = 1; v.wait = v.path ? 0 : rnd(1, 3); if (v.path) v.tries = 0; else if (Math.hypot(v.pos.x - q.x, v.pos.z - q.z) > 17 && (v.tries = (v.tries || 0) + 1) > 4) { const [a, b, c] = this.beside(q); v.tries = 0; v.pos.set(a + 0.5, b + 0.02, c + 0.5); }
  }
  beside(q) { for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) for (const d of [0, -1, 1]) if (this.stand(q.x + a, q.y + d, q.z + c) && this.g.world.id(q.x + a, q.y + d, q.z + c) !== B.door) return [q.x + a, q.y + d, q.z + c]; return [q.x, q.y + 1, q.z]; }
  /** Couché, seule la tête dépasse de la couverture */
  dress(v, up) { const b = v.body.by; b.torso.mesh.geometry = up ? v.body.model.geos[0] : NONE; for (const n of ['armR', 'armL', 'legR', 'legL']) b[n].mesh.visible = up; v.lying = !up; }
  lie(v) {
    const q = v.bed, a = [0, -Math.PI / 2, Math.PI, Math.PI / 2][(this.g.world.get(q.x, q.y, q.z) >> 8) & 3]; if (!v.lying) this.dress(v, false); v.pos.set(q.x + 0.5, q.y + 0.55, q.z + 0.5); v.vel.set(0, 0, 0); v.obj.quaternion.setFromAxisAngle(Y, a).multiply(LIE); v.obj.scale.setScalar(0.8); v.obj.position.set(q.x + 0.5 + Math.sin(a) * 1.04, q.y + 0.76 + Math.sin(this.g.clock * 1.6 + v.max) * 0.012, q.z + 0.5 + Math.cos(a) * 1.04); v.body.by.torso.mesh.rotation.set(0, 0, 0); v.body.by.head.mesh.rotation.set(0, 0, 0); this.shade(v);
  }
  shade(v) { const l = this.g.world.lightAt({ x: v.pos.x, y: v.pos.y + 1, z: v.pos.z }), u = v.mat.userData.u, b = l[1] ** 2; v.mat.color.setScalar(0.16 + 0.84 * l[0] * l[0]); u.uLit.value.set(1.1 * b + 0.05, 0.75 * b + 0.055, 0.42 * b + 0.08); }

  // — Commerce et missions
  target(max) { const { g } = this, e = g.player.eye, d = g.player.forward; let best = null, bt = Math.min(max, 4.5); for (const v of this.list) { if (!v.obj.visible) continue; const r = rayBox([e.x, e.y, e.z], d, [v.pos.x - 0.42, v.pos.y - 0.1, v.pos.z - 0.42, v.pos.x + 0.42, v.pos.y + (v.sleep ? 0.7 : 1.8), v.pos.z + 0.42]); if (r && r[0] < bt) { bt = r[0]; best = v; } } return best; }
  talk(v) { const { g } = this; if (v.sleep) return g.ui.toast(`${v.who.name} dort`); this.fresh(v.who); v.path = null; v.wait = 2; v.wave = 1.1; g.audio.ui('ok'); g.ui.village.talk(v); }
  line(v) { const { g } = this, w = v.who, l = g.foes.red ? TALK.red : g.hour >= 19 || g.hour < 6 ? TALK.night : w.love > 2 && Math.random() < 0.4 ? TALK.friend : Math.random() < 0.4 ? TALK.job[w.job] : TALK.hello; return pick(l); }
  /** Au matin : étals regarnis, nouvelle mission */
  fresh(w) { const d = this.day; if (w.day === d && (w.quest || w.rest === d)) return; if (w.day !== d) { w.day = d; w.stock = {}; } if (!w.quest && w.rest !== d) w.quest = this.ask(w); }
  ask(w) {
    const { g } = this, r = Math.random(), k = 1 + Math.min(1, w.done * 0.12); if (g.mode === 'adventure' && r < 0.3) { const n = 4 + Math.min(12, w.done * 2) + (Math.random() * 3 | 0); return { kind: 'slay', n, from: g.stats.kills || 0, pay: Math.round((8 + n * 1.1) * k) }; }
    if (r > 0.8 && w.done > 0) { const l = g.atlas.unknown(); if (l.length) return { kind: 'visit', id: pick(l.slice(0, 4)), pay: Math.round(15 * k) }; } const [id, n, pay] = pick(JOBS[w.job].asks); return { kind: 'bring', id, n, pay: Math.round(pay * k) };
  }
  /** Avancement → [texte, fait, sur] */
  progress(q) { const { g } = this; if (q.kind === 'bring') return [`Apporter ${q.n} × ${BLOCKS[B[q.id]].name}`, g.inv.count(B[q.id]), q.n]; if (q.kind === 'slay') return [`Vaincre ${q.n} ennemis`, (g.stats.kills || 0) - q.from, q.n]; const p = g.atlas.place(q.id); return [`Aller voir : ${p?.name || 'un lieu oublié'}`, q.seen ? 1 : 0, 1]; }
  deliver(v) { const { g } = this, w = v.who, q = w.quest, [, a, n] = this.progress(q); if (a < n) return false; if (q.kind === 'bring' && !g.inv.take(B[q.id], q.n)) return false; g.inv.give(B.coin, q.pay); w.quest = null; w.rest = this.day; w.done++; w.love = Math.min(5, w.love + 1); g.stats.quests = (g.stats.quests || 0) + 1; g.audio.discover(); g.fx.hearts(v.pos.x, v.pos.y + 1.7, v.pos.z, 8); g.discovery.find('quest', 'Première mission', 'On compte sur vous'); return true; }
  offers(w) { const adv = this.g.mode === 'adventure', J = JOBS[w.job], ok = (r) => adv || !r[4]; return { buys: J.buys.filter(ok), sells: J.sells.filter(ok) }; }
  left(w, key) { return 4 - (w.stock[key] || 0); }
  /** Échange. sell : l'habitant vend ; sinon il achète */
  trade(w, [k, n, c, love], sell) { const { inv, audio } = this.g, key = (sell ? 's' : 'b') + k; if (w.love < love || this.left(w, key) < 1) return false; const [give, gn, get, tn] = sell ? [B.coin, c, B[k], n] : [B[k], n, B.coin, c]; if (inv.count(give) < gn || !inv.take(give, gn)) return false; w.stock[key] = (w.stock[key] || 0) + 1; inv.give(get, tn); audio.pickup(); return true; }

  update(dt) {
    const { g } = this, w = g.world, p = g.player.pos; dt = Math.min(dt, 0.05); for (const v of this.list) this.think(v, dt); this.shut = this.shut.filter(({ p: c, v }) => { if (Math.hypot(v.pos.x - c[0] - 0.5, v.pos.z - c[2] - 0.5) < 1.15 && !v.sleep) return true; if (Math.hypot(p.x - c[0] - 0.5, p.z - c[2] - 0.5) < 1.1 || this.list.some((o) => o !== v && Math.hypot(o.pos.x - c[0] - 0.5, o.pos.z - c[2] - 0.5) < 1.1)) return true; const id = w.get(...c); if ((id >> 8) & ON) { if ((id & 255) === B.gate) w.set(...c, id & ~(ON << 8)); else if ((id & 255) === B.door) g.setDoor(...c, false); } return false; });
    if ((this.t -= dt) > 0) return; this.t = 2; const day = g.hour > 6.5 && g.hour < 19.5; for (const q of this.beds.values()) { if (!w.isLoaded(q.x, q.z)) continue; if (w.id(q.x, q.y, q.z) !== B.bed) { this.beds.delete(pkey(q.x, q.y, q.z)); continue; } if (q.who || !day || g.foes.red || this.count >= MAX || Math.hypot(q.x - p.x, q.z - p.z) > 60) continue; if (!this.room(q.x, q.y, q.z).ok) { q.wait = Math.max(q.wait, 12); continue; } if ((q.wait -= 2) <= 0) { this.settle(q, this.lost.pop() || this.recruit()); break; } }
    for (const { who } of this.beds.values()) if (who?.quest?.kind === 'visit' && !who.quest.seen) { const t = g.atlas.place(who.quest.id); if (!t) who.quest = null; else if (Math.hypot(t.x - p.x, t.z - p.z) < 14) { who.quest.seen = true; g.ui.toast(`Mission de ${who.name} : lieu trouvé`); } }
  }
  serialize() { return { beds: [...this.beds.values()].map((q) => { const v = this.list.find((o) => o.bed === q); return { x: q.x, y: q.y, z: q.z, wait: q.wait, who: q.who, at: v && !v.sleep ? v.pos.toArray().map((n) => +n.toFixed(2)) : null }; }), lost: this.lost }; }
  deserialize(d) { for (const q of d?.beds || []) { const b = { x: q.x, y: q.y, z: q.z, wait: q.wait ?? 25, who: JOBS[q.who?.job] ? q.who : null }; this.beds.set(pkey(b.x, b.y, b.z), b); if (b.who) this.spawn(b, ...(q.at || [b.x + 0.5, b.y + 0.6, b.z + 0.5])); } this.lost = (d?.lost || []).filter((w) => JOBS[w?.job]); }
}
