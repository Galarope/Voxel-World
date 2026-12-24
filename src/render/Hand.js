// Ce que le joueur tient : deux bras articulés (épaule, coude, poignet, doigts) refermés sur l'arme, l'outil ou le bloc.
// Repère : celui de la caméra (x à droite, y en haut, -z devant). On anime l'objet ; les bras suivent par cinématique inverse.
import * as THREE from 'three';
import { mats, uniforms } from './materials.js';
import { BLOCKS, EMIT } from '../world/blocks.js';
import { bodyMaterial } from '../combat/VoxelBody.js';
import { bowGeometry, weaponGeometry } from '../combat/weapons.js';
import { displayVoxel, itemMesh } from './items.js';

const V3 = THREE.Vector3, v3 = (a) => new V3(...a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), TAU = Math.PI * 2, wrap = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
const EASE = { l: (t) => t, i: (t) => t * t, o: (t) => 1 - (1 - t) * (1 - t), s: (t) => t * t * (3 - 2 * t), b: (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2 };
const M = new THREE.Matrix4();
/** Orientation d'un objet : d = où pointe son axe y (lame, manche), e = où regarde son axe x (tranchant, face qui frappe) */
function basis(d, e, q = new THREE.Quaternion()) { const y = (Array.isArray(d) ? v3(d) : d.clone()).normalize(), x = Array.isArray(e) ? v3(e) : e.clone(); x.addScaledVector(y, -x.dot(y)).normalize(); return q.setFromRotationMatrix(M.makeBasis(x, y, new V3().crossVectors(x, y))); }
const key = (t, ease, p, d, e) => ({ t, ease, p: v3(p), q: basis(d, e) });

const REST = {
  sword: key(1, 's', [0.45, -0.4, -0.94], [-0.3, 0.84, -0.46], [0.72, 0.1, -0.66]),
  hammer: key(1, 's', [0.17, -0.47, -0.92], [0.44, 0.8, -0.26], [0.75, -0.3, -0.6]),
  pick: key(1, 's', [0.44, -0.45, -0.95], [-0.12, 0.86, -0.42], [0.5, 0.05, -0.86]),
  bow: key(1, 's', [-0.24, -0.27, -0.98], [0.42, 0.9, -0.06], [0.88, -0.4, 0.26]),
};
const DRAWN = key(1, 's', [0.0, -0.17, -1.1], [0.16, 0.98, 0.1], [0.98, -0.16, -0.13]);
// Gestes : hit = instant de l'impact dans la suite d'images
const MOVES = {
  sword: { hit: 0.2, trail: [0.08, 0.4], keys: [key(0.1, 'o', [0.6, 0, -0.74], [0.62, 0.74, 0.24], [-0.7, -0.4, -0.6]), key(0.2, 'i', [0.24, -0.24, -1], [0.22, 0.58, -0.78], [-0.85, -0.5, -0.2]), key(0.34, 'o', [-0.3, -0.33, -0.94], [-0.84, 0.2, -0.5], [-0.35, -0.7, 0.3]), key(0.5, 'o', [-0.42, -0.42, -0.84], [-0.94, -0.06, -0.28], [-0.1, -0.7, 0.6])] },
  swordB: { hit: 0.2, trail: [0.08, 0.4], keys: [key(0.1, 'o', [-0.34, -0.02, -0.8], [-0.7, 0.7, 0.1], [0.7, -0.4, -0.6]), key(0.2, 'i', [0.0, -0.26, -1], [-0.2, 0.58, -0.78], [0.87, -0.5, -0.2]), key(0.34, 'o', [0.44, -0.32, -0.94], [0.76, 0.2, -0.6], [0.4, -0.7, 0.3]), key(0.5, 'o', [0.56, -0.4, -0.84], [0.92, -0.04, -0.36], [0.1, -0.7, 0.6])] },
  stab0: { hit: 0.4, trail: [0.2, 0.42], keys: [key(0.2, 'o', [0.56, -0.36, -0.42], [-0.3, 0.34, -1], [0.5, 1, 0.2]), key(0.4, 'i', [0.32, -0.33, -1.08], [-0.21, 0.24, -1], [0.5, 1, 0.2]), key(0.58, 'o', [0.34, -0.34, -1.03], [-0.22, 0.25, -1], [0.5, 1, 0.2])] },
  stab1: { hit: 0.4, trail: [0.2, 0.42], keys: [key(0.2, 'o', [0.16, -0.46, -0.42], [-0.04, 0.4, -1], [-0.6, 1, 0.3]), key(0.4, 'i', [0.0, -0.36, -1.08], [0.02, 0.27, -1], [-0.6, 1, 0.3]), key(0.58, 'o', [0.02, -0.37, -1.03], [0.01, 0.28, -1], [-0.6, 1, 0.3])] },
  stab2: { hit: 0.36, trail: [0.18, 0.42], keys: [key(0.18, 'o', [0.52, -0.44, -0.32], [-0.26, 0.4, -1], [1, 0.4, 0]), key(0.36, 'i', [0.24, -0.3, -1.26], [-0.13, 0.18, -1], [1, 0.3, 0]), key(0.68, 'o', [0.26, -0.31, -1.2], [-0.14, 0.19, -1], [1, 0.3, 0])] },
  hammer: { hit: 0.36, trail: [0.24, 0.42], keys: [key(0.2, 's', [0.3, 0.06, -0.62], [0.4, 0.72, 0.56], [0.1, -0.6, 0.72]), key(0.26, 'l', [0.31, 0.1, -0.6], [0.42, 0.62, 0.66], [0.1, -0.7, 0.62]), key(0.36, 'i', [0.04, -0.34, -1], [-0.04, -0.14, -0.99], [0, 1, -0.14]), key(0.42, 'o', [0.05, -0.29, -0.98], [-0.02, 0, -1], [0, 1, 0]), key(0.6, 's', [0.05, -0.38, -0.98], [-0.03, -0.12, -0.99], [0, 1, -0.1])] },
  pick: { hit: 0.52, keys: [key(0.32, 'o', [0.47, -0.1, -0.74], [0.24, 0.86, 0.42], [0.1, 0.42, -0.9]), key(0.52, 'i', [0.25, -0.31, -1.02], [-0.16, 0.12, -0.98], [0, -1, -0.12]), key(0.64, 'o', [0.27, -0.27, -0.99], [-0.14, 0.24, -0.95], [0, -0.96, -0.24])] },
  bow: { hit: 0.05, keys: [key(0.18, 'o', [0.01, -0.12, -1.1], [0.1, 0.98, -0.14], [0.99, -0.1, -0.04]), key(0.45, 's', [-0.06, -0.18, -1.02], [0.26, 0.96, 0.06], [0.95, -0.26, 0])] },
};
const SCALE = { sword: 0.95, hammer: 0.88, pick: 0.88, bow: 0.8 }, TIP = { sword: [0.22, 0.86], hammer: [0.4, 0.72] };
const TRAIL = ['#dfe6ee', '#f2f7ff', '#ffe08a', '#8ff0ff'], METAL = [null, ['#c9ced8', '#8e95a5'], ['#ffd15c', '#d79a2b'], ['#9af2ff', '#4fc3dd']];
function pose(from, keys, rest, t, out) { let t0 = 0, a = from; for (let i = 0; i <= keys.length; i++) { const k = keys[i] || rest; if (t <= k.t || i === keys.length) { const q = EASE[k.ease](clamp((t - t0) / (k.t - t0), 0, 1)); out.p.lerpVectors(a.p, k.p, q); out.q.slerpQuaternions(a.q, k.q, q); return out; } t0 = k.t; a = k; } return out; }

/** Boîte colorée, compatible avec le matériau des corps en voxels */
function box(w, h, d, hex, x = 0, y = 0, z = 0) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); const n = g.attributes.position.count, c = new THREE.Color(hex), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(n), 1)); return g; }
const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; return o; };

/** Un bras. s = 1 : droit, -1 : gauche (miroir). Repère de la main : y le long du manche, la paume regarde -x, le poignet est vers +z */
class Arm {
  constructor(scene, mat, s) {
    this.s = s; this.hand = new THREE.Group(); this.fore = new THREE.Group(); this.upper = mesh(box(0.2, 0.2, 0.6, '#d9543f', 0, 0, 0.3), mat); scene.add(this.hand, this.fore, this.upper);
    const flesh = new THREE.Group(); flesh.scale.x = s; this.hand.add(flesh); flesh.add(mesh(box(0.05, 0.172, 0.16, '#f2c29b', 0.062, 0, 0.022), mat), mesh(box(0.052, 0.03, 0.05, '#e9b48b', 0.063, 0.072, -0.036), mat));
    this.fingers = ['#f4c7a1', '#eebc93', '#f2c29b', '#e9b48b'].map((c, i) => { const a = new THREE.Group(), b = new THREE.Group(); a.position.set(0.064, 0.064 - i * 0.043, -0.056); a.add(mesh(box(0.038, 0.04, 0.112, c, 0, 0, -0.05), mat), b); b.position.z = -0.1; b.add(mesh(box(0.036, 0.038, 0.082, c, 0, 0, -0.034), mat)); flesh.add(a); return [a, b]; });
    const t = new THREE.Group(), u = new THREE.Group(); t.position.set(0.058, 0.098, 0.07); t.add(mesh(box(0.042, 0.042, 0.1, '#eebc93', 0, 0, -0.04), mat), u); u.position.z = -0.085; u.add(mesh(box(0.04, 0.04, 0.066, '#f4c7a1', 0, 0, -0.026), mat)); flesh.add(t); this.thumb = [t, u];
    // Avant-bras : poignet, revers, manche rayée
    this.fore.add(mesh(box(0.115, 0.115, 0.1, '#eebc93', 0, 0, 0.03), mat), mesh(box(0.2, 0.2, 0.07, '#fff0dc', 0, 0, 0.105), mat), mesh(box(0.178, 0.178, 0.56, '#e8604c', 0, 0, 0.4), mat), mesh(box(0.184, 0.184, 0.05, '#ffd9a0', 0, 0, 0.26), mat));
    this.guard = METAL.map((c) => { if (!c) return null; const g = new THREE.Group(); g.add(mesh(box(0.212, 0.212, 0.2, c[0], 0, 0, 0.34), mat), mesh(box(0.226, 0.226, 0.035, c[1], 0, 0, 0.23), mat), mesh(box(0.226, 0.226, 0.035, c[1], 0, 0, 0.45), mat), mesh(box(0.06, 0.03, 0.14, c[1], 0, 0.115, 0.34), mat)); g.visible = false; this.fore.add(g); return g; });
    this.curl = 1; this.at = new V3(); this.shoulder = new V3(0.4 * s, -0.62, 0.02); this.pole = new V3(0.55 * s, -1, 0.35);
  }
  show(v) { this.hand.visible = this.fore.visible = this.upper.visible = v; }
  /** G : centre de la prise ; y : axe du manche ; back : direction préférée du poignet (sinon, vers le coude) */
  hold(G, y, curl, dt, back = null, open = 0) {
    this.curl += (curl - this.curl) * Math.min(1, dt * 14); const c = this.curl; this.fingers.forEach(([a, b], i) => { a.rotation.y = c * (1.66 + i * 0.03); b.rotation.y = c * 1.72 - open * 0.3; }); this.thumb[0].rotation.set(0, 0.5 + c * 1.1, 0); this.thumb[1].rotation.y = -0.2 - c * 1.05;
    const Yh = y.clone().normalize(), Zh = (back || this.shoulder.clone().sub(G).add(new V3(0.12 * this.s, 0.1, 0.25))).clone(); Zh.addScaledVector(Yh, -Zh.dot(Yh)).normalize(); const Xh = new V3().crossVectors(Yh, Zh); this.hand.quaternion.setFromRotationMatrix(M.makeBasis(Xh, Yh, Zh)); this.hand.position.copy(G);
    // Coude : deux os de longueur fixe entre l'épaule et le poignet ; l'épaule avance si le bras est trop court
    const W = G.clone().addScaledVector(Zh, 0.125).addScaledVector(Xh, 0.05 * this.s), S = this.shoulder.clone(), D = W.clone().sub(S), a = 0.6, b = 0.62, max = (a + b) * 0.985; let d = D.length(); D.divideScalar(d); if (d > max) { S.addScaledVector(D, d - max); d = max; } const P = this.pole.clone().addScaledVector(D, -this.pole.dot(D)).normalize(), l = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - l * l)), E = S.clone().addScaledVector(D, l).addScaledVector(P, h);
    const bone = (o, from, to) => { const z = to.clone().sub(from).normalize(), x = new V3().crossVectors(Math.abs(z.y) > 0.95 ? Zh : new V3(0, 1, 0), z).normalize(); o.quaternion.setFromRotationMatrix(M.makeBasis(x, new V3().crossVectors(z, x), z)); o.position.copy(from); }; bone(this.fore, W, E); bone(this.upper, E, S);
  }
}

const STICK = { torch: [0, -0.32, 0, 0.62], arrow: [0, -0.1, 0, 0.7], potion: [0, 0.2, 0, 0.5], lever: [0, -0.2, 0, 0.55], crystal_small: [0, -0.3, 0, 0.55], bucket: [0, 0.43, 0, 0.52], bucket_water: [0, 0.43, 0, 0.52], bucket_milk: [0, 0.43, 0, 0.52], hoe: [0, -0.24, 0, 0.95], can: [0, 0.3, 0, 0.55], rod: [0, -0.28, 0, 0.95], coin: [0, 0, 0, 0.42], scroll: [0, 0, 0, 0.5], fish: [0.3, 0, 0, 0.6], fish_gold: [0.3, 0, 0, 0.6], boat: [0, 0, 0, 0.6] };
/** Ce qui repose au creux de la main ouverte : [échelle, hauteur au-dessus de la paume] */
const PALM = { bread: [0.42, 0.04], pie: [0.44, 0.06], egg: [0.4, 0.045], compost: [0.42, 0.08], wheat_seeds: [0.46, 0.15], pumpkin_seeds: [0.46, 0.15], tomato: [0.42, 0.05], fish_grilled: [0.46, 0.02], soup: [0.44, 0.06], salad: [0.44, 0.06], stew: [0.46, 0.06], omelette: [0.44, 0.06] };
export class Hand {
  constructor() {
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(55, 1, 0.05, 10); this.sun = new THREE.DirectionalLight(); this.hemi = new THREE.HemisphereLight(); this.scene.add(this.sun, this.sun.target, this.hemi);
    this.mat = bodyMaterial(); this.steel = bodyMaterial(); this.R = new Arm(this.scene, this.mat, 1); this.L = new Arm(this.scene, this.mat, -1); this.item = null; this.id = -1; this.t = 0; this.swing = 1; this.equip = 1; this.act = null; this.at = 1; this.armor = 0; this.leftIn = 0;
    this.now = { p: new V3(0.45, -0.4, -0.94), q: new THREE.Quaternion() }; this.from = { p: new V3(), q: new THREE.Quaternion() }; this.sway = [0, 0]; this.sv = [0, 0]; this.runK = 0; this.drawK = 0;
    this.string = [0, 1].map(() => mesh(box(0.013, 1, 0.013, '#f4efe2'), this.steel)); this.nocked = mesh(weaponGeometry('arrow'), this.steel);
    // Traînée de lame : un ruban calculé à partir du geste lui-même
    this.N = 18; const g = (this.ribbon = new THREE.BufferGeometry()), idx = []; for (let i = 0; i < this.N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(idx); for (const [a, n] of [['position', 3], ['color', 4]]) g.setAttribute(a, new THREE.BufferAttribute(new Float32Array(this.N * 2 * n), n).setUsage(THREE.DynamicDrawUsage)); this.trail = mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); this.trail.visible = false; this.scene.add(this.trail);
  }
  get armed() { return typeof this.id === 'string'; }
  /** flip < 0 : de droite à gauche ; wind : secondes jusqu'à l'impact */
  attack(k, dur, flip, wind) { const m = (this.act = MOVES[k === 'sword' && flip > 0 ? 'swordB' : k]); this.at = 0; this.dur = Math.max(0.3, dur * 1.05); this.warp = wind ? Math.min(0.8, wind / this.dur) : m.hit; this.from.p.copy(this.now.p); this.from.q.copy(this.now.q); this.swing = 1; }
  /** Porte ce qu'on tient à la bouche (dur : secondes) */
  eat(dur) { this.eatT = this.eatD = dur; }
  setItem(id) { if (id === this.id) return; this.id = id; this.equip = 0; this.pending = true; }
  hit() { if (typeof this.id === 'string' && this.id.startsWith('w:pick')) { if (this.at >= 1) this.attack('pick', 0.36); } else if (this.swing > 0.55) this.swing = 0; }
  make() {
    const g = new THREE.Group(); this.weapon = null; this.hold = null;
    if (this.armed) { const [, k, t] = this.id.split(':'); this.weapon = k; this.tier = +t; if (k === 'bow') { const [mid, up, low] = bowGeometry(+t); this.limbs = [up, low].map((q, i) => { const o = new THREE.Group(), m = mesh(q, this.steel); o.position.y = (i ? -1 : 1) * 0.1; m.position.y = -o.position.y; o.add(m); return o; }); g.add(mesh(mid, this.steel), ...this.limbs, ...this.string, this.nocked); } else g.add(mesh(weaponGeometry(k, +t), this.steel)); g.scale.setScalar(SCALE[k]); return g; }
    if (!this.id) return null; const b = BLOCKS[this.id], m = itemMesh(displayVoxel(this.id), mats.hand), pl = (this.palm = PALM[b.key]), st = pl ? null : STICK[b.key] || (b.plant ? [0, -0.36, 0, 0.62] : b.item ? [0, -0.12, 0, 0.55] : null); g.add(m); this.hold = st; if (st) m.position.set(-st[0], -st[1], -st[2]); g.scale.setScalar(st ? st[3] : pl ? pl[0] : 0.27); return g;
  }
  update(dt, player, light, sky, aspect, draw = 0) {
    this.t += dt; this.swing = Math.min(1, this.swing + dt * 3.9); this.equip = Math.min(1, this.equip + dt * 3.6); this.at = Math.min(1, this.at + dt / (this.dur || 0.4));
    if (this.pending && (this.equip > 0.36 || !this.item)) { this.pending = false; if (this.item) this.scene.remove(this.item); this.item = this.make(); if (this.item) this.scene.add(this.item); this.act = null; this.at = 1; }
    // Inertie : l'objet traîne derrière le regard, puis revient
    const dy = wrap(player.yaw - (this.py ?? player.yaw)), dp = player.pitch - (this.pp ?? player.pitch); this.py = player.yaw; this.pp = player.pitch; const pull = [clamp(dy / dt * 0.016, -0.11, 0.11), clamp(-dp / dt * 0.014, -0.09, 0.09)]; for (let i = 0; i < 2; i++) { this.sv[i] += ((pull[i] - this.sway[i]) * 150 - this.sv[i] * 17) * Math.min(dt, 0.03); this.sway[i] += this.sv[i] * Math.min(dt, 0.03); }
    const b = player.bob, amp = player.bobAmp, busy = this.act && this.at < 1, hs = Math.hypot(player.vel.x, player.vel.z); this.runK += ((player.sprint && hs > 5 && !player.flying && !busy && !draw ? 1 : 0) - this.runK) * Math.min(1, dt * 7); this.drawK += ((draw > 0 ? Math.min(1, draw * 2.6) : 0) - this.drawK) * Math.min(1, dt * 16);
    // Dégainer : l'objet descend, change, et remonte avec un léger dépassement
    const e = this.equip, down = this.pending ? EASE.s(Math.min(1, e / 0.36)) : e < 1 ? 1 - EASE.b(clamp((e - 0.36) / 0.64, 0, 1)) : 0;
    const calm = busy ? 0.25 : 1 - this.drawK * 0.75, off = new V3(Math.cos(b) * 0.026 * amp * calm + this.sway[0], -Math.abs(Math.sin(b)) * 0.034 * amp * calm - down * 0.62 + Math.sin(this.t * 1.7) * 0.006 * calm - clamp(player.vyS * 0.009, -0.09, 0.09) - player.dip * 0.35 + this.sway[1] - this.runK * 0.05, Math.sin(b * 2) * 0.008 * amp * calm + this.runK * 0.06);
    const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(-down * 0.9 + this.sway[1] * 1.6 - this.runK * 0.22 + Math.sin(b * 2) * 0.014 * amp, this.sway[0] * 2.4 + down * 0.3, Math.cos(b) * 0.03 * amp * calm + this.runK * 0.42 + Math.sin(this.t * 1.1) * 0.008 - this.sway[0] * 0.9));
    const it = this.item, { R, L, now } = this; let left = false; L.show(false); R.show(true); this.trail.visible = false;
    if (it && this.weapon) {
      const k = this.weapon, rest = REST[k]; if (busy) { const m = this.act, t = this.at < this.warp ? this.at / this.warp * m.hit : m.hit + (this.at - this.warp) / (1 - this.warp) * (1 - m.hit); pose(this.from, m.keys, rest, t, now); if (m.trail && TIP[k]) this.ribbonAt(m, rest, t, off, k); } else { now.p.copy(rest.p); now.q.copy(rest.q); }
      if (k === 'bow' && this.drawK > 0.001) { now.p.lerp(DRAWN.p, this.drawK); now.q.slerp(DRAWN.q, this.drawK); if (draw >= 1) { now.p.x += Math.sin(this.t * 31) * 0.0016; now.p.y += Math.sin(this.t * 37) * 0.0016; } }
      it.position.copy(now.p).add(off); it.quaternion.copy(now.q).premultiply(tilt); it.updateMatrixWorld(true); const Y = new V3(0, 1, 0).applyQuaternion(it.quaternion), at = (x, y, z) => new V3(x, y, z).applyMatrix4(it.matrixWorld);
      if (k === 'bow') { this.archery(draw, at, Y, dt); left = true; } else if (k === 'hammer') { R.hold(at(0, 0.19, 0), Y, 1, dt); L.hold(at(0, -0.06, 0), Y, 1, dt); left = true; } else R.hold(at(0, k === 'pick' ? 0.02 : -0.012, 0), Y, 1, dt);
    } else {
      const sw = Math.sin(this.swing * Math.PI), s2 = Math.sin(Math.sqrt(this.swing) * Math.PI), st = this.hold, G = new V3(0.5, st ? -0.4 : -0.38, -0.98).add(off).add(new V3(-s2 * 0.24, sw * 0.13 - s2 * 0.02, -sw * 0.2)), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-sw * 0.8, s2 * 0.35, s2 * 0.12)).premultiply(tilt), bite = this.eatT > 0 ? Math.min(1, Math.min(this.eatD - this.eatT, this.eatT) * 7) : 0; if (this.eatT > 0) { this.eatT -= dt; G.lerp(new V3(0.1, -0.27 + Math.sin(this.eatT * 26) * 0.018, -0.62), bite); q.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.55 * bite, 0.5 * bite, 0.35 * bite))); } const dir = (x, y, z) => new V3(x, y, z).applyQuaternion(q); now.p.copy(G);
      if (!it) R.hold(G.add(new V3(0.06, -0.1, 0.05)), dir(-0.15, 0.95, -0.3), 0.9, dt); else if (st) { const hang = st[1] > 0.38, tip = hang ? dir(0, 1, 0) : dir(-0.16, 0.95, -0.24); if (hang) G.y += 0.1; it.position.copy(G); it.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(hang ? 0.05 : -0.2, -0.5, hang ? 0 : 0.14))); if (hang) R.hold(G, dir(0.9, 0.1, -0.42), 1, dt, dir(0.55, -0.1, 0.8)); else R.hold(G, tip, st[3] === 0.5 ? 0.78 : 1, dt); } else { // bloc posé sur la paume
        it.position.copy(G).add(dir(0.02, this.palm ? this.palm[1] + 0.045 : 0.09, -0.04)); it.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.06, -0.72, 0))); R.hold(G.clone().add(dir(0.045, -0.078, 0.01)), dir(0.72, 0.28, -0.63), this.palm ? 0.16 : 0.42, dt, dir(0.5, -0.5, 0.7)); }
    }
    this.leftIn += ((left ? 1 : 0) - this.leftIn) * Math.min(1, dt * 9); if (left) L.show(true); [R, L].forEach((a) => a.guard.forEach((g, i) => { if (g) g.visible = i === this.armor; }));
    this.lights(light, sky, player, aspect);
  }
  /** Arc : la main gauche tient la poignée, la droite tire la corde ; les branches plient */
  archery(draw, at, Y, dt) {
    const S = 0.034, z0 = 8 * S, z1 = z0 + 0.36 * draw, bend = draw * 0.2; this.limbs.forEach((l, i) => { l.rotation.x = (i ? -1 : 1) * bend; }); const c = Math.cos(bend), s = Math.sin(bend), l = 15 * S - 0.1, ty = 0.1 + l * c - z0 * s, tz = l * s + z0 * c - 0.02;
    this.string.forEach((q, i) => { const y = i ? -ty : ty, L = Math.hypot(ty, z1 - tz); q.scale.y = L; q.position.set(0, y / 2, (tz + z1) / 2); q.rotation.x = Math.atan2(tz - z1, y) + (y < 0 ? Math.PI : 0); }); const busy = this.act && this.at < 0.55; this.nocked.visible = draw > 0; this.nocked.position.set(0.012, 0.02, z1 - 26 * S * 0.98);
    this.L.hold(at(0, -0.02, 0), Y, 1, dt); const G = draw > 0 ? at(0.02, 0.01, z1 + 0.035) : null, rest = new V3(0.36, -0.47, -0.8).add(new V3(this.sway[0], this.sway[1] - (1 - EASE.b(this.equip)) * 0.4, 0)); this.rp ??= rest.clone(); this.rp.lerp(G || (busy ? new V3(0.26, -0.24, -0.34) : rest), 1 - Math.exp(-dt * (G ? 30 : busy ? 26 : 9))); this.R.hold(this.rp, G ? Y.clone() : new V3(-0.1, 0.9, -0.4), draw > 0 ? 0.92 : 0.7, dt, G ? new V3(0.35, -0.25, 1) : null);
  }
  /** Le ruban suit le geste dans le temps : il est exact même à basse cadence */
  ribbonAt(m, rest, t, off, k) {
    const [a, z] = m.trail; if (t < a || t > z + 0.16) return; const P = this.ribbon.attributes.position, K = this.ribbon.attributes.color, o = { p: new V3(), q: new THREE.Quaternion() }, c = new THREE.Color(TRAIL[this.tier || 0]), [b0, b1] = TIP[k], q = new V3(), end = Math.min(t, z), span = k === 'hammer' ? 0.08 : 0.13, dim = t > z ? 1 - (t - z) / 0.16 : 1;
    for (let i = 0; i < this.N; i++) { const f = i / (this.N - 1), T = Math.max(a, end - f * span); pose(this.from, m.keys, rest, T, o); const w = (1 - f) ** 1.4 * dim * (k === 'hammer' ? 0.22 : 0.46); q.set(0, b0 * SCALE[k], 0).applyQuaternion(o.q).add(o.p).add(off); P.setXYZ(i * 2, q.x, q.y, q.z); K.setXYZW(i * 2, c.r, c.g, c.b, w * 0.05); q.set(0, b1 * SCALE[k], 0).applyQuaternion(o.q).add(o.p).add(off); P.setXYZ(i * 2 + 1, q.x, q.y, q.z); K.setXYZW(i * 2 + 1, c.r, c.g, c.b, w); }
    P.needsUpdate = K.needsUpdate = true; this.trail.visible = true;
  }
  lights(light, sky, player, aspect) {
    const lum = Math.max(light[0] * light[0], 0.03), bl = light[1] ** 1.9; mats.hand.userData.lightOverride.value.set(light[0], Math.max(light[1], EMIT[this.id] ? 0.7 : 0)); const self = EMIT[this.id] ? 0.25 : 0; for (const m of [this.mat, this.steel]) m.userData.u.uLit.value.set(1, 0.74, 0.46).multiplyScalar(bl * 0.75 + self + 0.03);
    this.sun.color.copy(sky.sun.color); this.sun.intensity = sky.sun.intensity * light[0] * 0.85; this.hemi.color.copy(sky.hemi.color); this.hemi.groundColor.copy(sky.hemi.groundColor); this.hemi.intensity = sky.hemi.intensity * (0.12 + lum * 0.88);
    this.sun.position.copy(sky.dir).multiplyScalar(sky.dir.y > -0.06 ? 1 : -1).applyQuaternion(player.camera.quaternion.clone().invert()); // le soleil, dans le repère de la caméra
    if (this.cam.aspect !== aspect) { this.cam.aspect = aspect; this.cam.updateProjectionMatrix(); }
    // Bloc lumineux en main : vraie lumière qui suit le joueur
    const e = this.id > 0 ? EMIT[this.id] : 0, C = uniforms.uPtCol.value[1]; if (e) { const f = 0.055 * e * (1 + Math.sin(this.t * 9) * 0.03); C.setRGB(1.5 * f, 1.0 * f, 0.55 * f); if (this.id === 26 || this.id === 109 || this.id === 105) C.setRGB(0.5 * f, 1.2 * f, 1.4 * f); } else C.setRGB(0, 0, 0);
    const p = player.camera.position; uniforms.uPtPos.value[1].set(p.x, p.y - 0.2, p.z, 13);
  }
}
