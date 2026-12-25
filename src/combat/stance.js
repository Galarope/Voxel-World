// Équilibre et gestes des ennemis. Le corps repose toujours sur ce qu'il lui reste : jambe coupée → il bascule, plus de jambes → il rampe.
import * as THREE from 'three';
import { weaponGeometry } from './weapons.js';

const LEGS = ['legR', 'legL', 'legR2', 'legL2'], HALF = Math.PI / 2, TAU = Math.PI * 2;
const Q = new THREE.Quaternion(), YAW = new THREE.Quaternion(), LEAN = new THREE.Quaternion(), AX = new THREE.Vector3(), C = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), E = new THREE.Euler();
const PRONE = new THREE.Quaternion().setFromAxisAngle(X, -HALF * 0.94), UP = new THREE.Quaternion();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI, rnd = (a, b) => a + Math.random() * (b - a);

export function setup(f) {
  Object.assign(f, { q: new THREE.Quaternion(), fall: 0, fv: 0, axis: new THREE.Vector3(-1, 0, 0), phase: 'up', downT: 0, base: 0, bv: 0, slide: 0, lean: [0, 0], lv: [0, 0], sqv: 0, turn3: 0, j: {}, leaks: [], hitT: 0, armSide: 1, tired: rnd(2, 5) });
  for (const n of ['armR', 'armL']) if (f.body.by[n]) f.body.by[n].mesh.rotation.order = 'YXZ'; limbs(f); const [lo, hi] = f.body.extent(UP); f.tall = hi - lo; f.base = -lo;
}
/** Bilan des membres, après chaque coup */
export function limbs(f) {
  const b = f.body, had = f.legs, legs = LEGS.map((n) => b.by[n]).filter(Boolean), len = (p) => (p.alive ? Math.max(0, p.def.pivot[1] - p.box[1]) : 0), full = (p) => p.def.pivot[1] - p.def.box[1];
  f.legMax = legs.length; f.legs = legs.filter((p) => p.alive && p.n >= p.def.count * 0.3 && len(p) > full(p) * 0.55).length; f.arms = b.by.armR ? b.has('armR') + b.has('armL') : -1; f.cg = b.center;
  // Pieds inégaux : le bassin penche du côté le plus court
  const side = (s, a) => { const l = legs.filter((p) => Math.sign(p.def.at[a]) === s); return l.length ? l.reduce((q, p) => q + len(p), 0) / l.length : 0; }, wide = legs.length ? Math.abs(legs[0].def.at[0]) * 2 : 1; f.tiltZ = f.legs > 1 ? clamp(Math.atan((side(1, 0) - side(-1, 0)) / wide), -0.8, 0.8) : 0; f.tiltX = f.legMax === 4 && f.legs > 1 ? clamp(Math.atan((side(1, 2) - side(-1, 2)) / wide), -0.8, 0.8) : 0;
  f.crawl = f.legMax === 2 && !f.legs; f.ball = f.legMax === 4 && f.legs < 2; return had !== undefined && f.legs < had;
}
/** Renverse le corps. dir : poussée [x, z] dans le monde ; t : secondes au sol avant de se relever */
export function topple(f, dir, t) {
  if (!f.legMax || f.ball) return; f.downT = Math.max(f.downT, t); f.wind = 0; if (f.phase !== 'up') return; const s = Math.sin(f.yaw), c = Math.cos(f.yaw), x = dir[0] * c - dir[1] * s, z = dir[0] * s + dir[1] * c, l = Math.hypot(x, z) || 1; // repère du corps
  f.axis.set(z / l, 0, -x / l); f.phase = 'fall'; f.fall = 0.08; f.fv = 0.6 + Math.min(4, l);
}
/** Le corps encaisse : il ploie dans le sens du coup */
export function flinch(f, dir, k) { const s = Math.sin(f.yaw), c = Math.cos(f.yaw); f.lv[0] += (dir[0] * s + dir[2] * c) * k; f.lv[1] -= (dir[0] * c - dir[2] * s) * k; }
/** À terre et incapable d'agir (un corps qui rampe agit encore) */
export const helpless = (f) => f.phase === 'fall' || (f.phase === 'lie' && !f.crawl);

/** Pose finale : orientation, appui au sol, hauteur du corps. room(h) : y a-t-il la place de se redresser ? */
export function balance(f, dt, g, room) {
  const { K, q } = f;
  if (f.phase === 'fall') { // pendule inversé
    f.fv += (9.8 / Math.max(0.35, K.h * 0.42) * Math.sin(f.fall) + 0.8) * dt; f.fall += f.fv * dt; if (f.fall >= HALF) { f.fall = HALF; if (f.fv > 2.4) { land(f, g, f.fv); f.fv *= -0.2; } else { f.phase = 'lie'; f.fv = 0; } } q.setFromAxisAngle(f.axis, f.fall);
  } else if (f.phase === 'lie') {
    f.downT -= dt; if (f.crawl) { if (f.downT < 0.25) { if (!f.rolled) { f.rolled = true; C.set(0, 1, 0).applyQuaternion(q); const a = Math.atan2(-C.x, -C.z); f.yaw += a; q.premultiply(YAW.setFromAxisAngle(Y, -a)); } q.slerp(PRONE, 1 - Math.exp(-dt * 5)); } } /* il roule sur le ventre, tête du côté où il est tombé */ else if (f.downT <= 0 && !f.stun) { if (room(K.h)) f.phase = 'up'; else f.downT = 0.5; }
  } else if (f.ball) { f.turn3 += Math.hypot(f.vel.x, f.vel.z) * dt / 0.45; q.setFromAxisAngle(X, -f.turn3); } else q.slerp(UP, 1 - Math.exp(-dt * 4.5));
  if (f.crawl && f.phase === 'up') { f.phase = 'fall'; f.fall = 0.1; f.fv = 0.5; f.axis.set(-1, 0, 0); }
  for (let i = 0; i < 2; i++) { f.lv[i] += (-f.lean[i] * 90 - f.lv[i] * 9) * dt; f.lean[i] = clamp(f.lean[i] + f.lv[i] * dt, -0.7, 0.7); }
  const up = f.phase === 'up' && !f.ball; LEAN.setFromEuler(E.set(up ? f.lean[0] + f.tiltX + (f.nod || 0) : f.lean[0] * 0.3, 0, up ? f.lean[1] + f.tiltZ + (f.sway || 0) : f.lean[1] * 0.3)); LEAN.multiply(q);
  // Appui : le point le plus bas du corps touche le sol ; sinon il tombe
  const [lo, hi] = f.body.extent(LEAN), rest = -lo; if (f.base > rest + 0.002) { f.bv -= 20 * dt; f.base += f.bv * dt; if (f.base <= rest) { if (f.bv < -1.6) land(f, g, -f.bv * 0.8); f.base = rest; f.bv = 0; } } else { f.base += (rest - f.base) * Math.min(1, dt * 16); f.bv = 0; }
  f.slide += ((up ? 0 : 1) - f.slide) * Math.min(1, dt * 7); f.h = clamp(K.h * (hi - lo) / f.tall, Math.min(K.h, 0.34), K.h * 1.02); YAW.setFromAxisAngle(Y, f.yaw); f.obj.quaternion.copy(YAW).multiply(LEAN); C.set(0, f.cg, 0).applyQuaternion(f.obj.quaternion).multiplyScalar(-f.slide);
  f.sqv += (-f.squash * 210 - f.sqv * (f.K.act === 'hop' ? 7 : 15)) * dt; f.squash = clamp(f.squash + f.sqv * dt, -0.35, 0.35); const s = f.squash, k = f.puff || 1; f.obj.scale.set((1 + s) * k, (1 - s) * k, (1 + s) * k); f.obj.position.set(f.pos.x + C.x, f.pos.y + f.stepOff + f.base * (1 - s) * k, f.pos.z + C.z); f.obj.updateMatrixWorld(true);
}
function land(f, g, v) { const p = f.pos, w = g.world.get(Math.floor(p.x), Math.floor(p.y - 0.3), Math.floor(p.z)); g.audio.thud(p.x, p.y, p.z, Math.min(1.2, 0.25 + v * 0.12 * Math.sqrt(f.K.mass))); if (w & 255) g.fx.dust(p.x, p.y, p.z, w, 5 + Math.min(8, f.K.mass * 3), 1.8); f.sqv += 0.9; if (f.K.mass > 2) g.fx.shake = Math.max(g.fx.shake, 0.22); }

/** Gestes : chaque articulation rejoint sa pose avec un peu de retard, rien ne saute d'une image à l'autre */
export function gestures(f, dt, g, hunt, water) {
  const K = f.K, b = f.body.by, hs = Math.hypot(f.vel.x, f.vel.z), S = Math.min(1, hs / 2.2), run = Math.min(1, hs / 3.4), heavy = K.mass > 2, t = g.clock, q = f.wind > 0 ? clamp(1 - f.wind / K.wind, 0, 1) : 0, wind = f.wind > 0 ? Math.min(1, q * 1.6) : 0; f.hitT = Math.max(0, f.hitT - dt); const blow = f.hitT > 0 ? Math.min(1, f.hitT / 0.12) : 0;
  f.ph += dt * hs * (heavy ? 2.4 : 4.4) / Math.sqrt(K.h / 1.8) * (f.crawl ? 2.2 : 1); f.stepOff = ((f.stepOff || 0) - f.stepped) * Math.exp(-dt * 14); f.stepped = 0; f.puff = K.act === 'fuse' && f.wind > 0 ? 1 + q * 0.26 + Math.sin(q * q * 50) * 0.04 : 1; f.nod = f.sway = 0;
  const set = (n, x, y = 0, z = 0, rate = 13) => { const p = b[n]; if (!p?.alive) return; const j = (f.j[n] ??= [0, 0, 0]), k = 1 - Math.exp(-dt * rate); j[0] += (x - j[0]) * k; j[1] += (y - j[1]) * k; j[2] += (z - j[2]) * k; p.mesh.rotation.set(j[0], j[1], j[2]); };
  const s = Math.sin(f.ph), c = Math.cos(f.ph), me = g.player, look = hunt ? clamp(wrap(Math.atan2(f.pos.x - me.pos.x, f.pos.z - me.pos.z) - f.yaw), -0.9, 0.9) : Math.sin(t * 0.7 + f.max) * 0.45 * (1 - S * 0.6), tip = hunt ? clamp((me.pos.y + 1.5 - f.pos.y - f.h) * 0.14, -0.5, 0.5) : Math.sin(t + f.max * 3) * 0.08;
  if (!b.torso) return; const idle = Math.sin(t * 1.9 + f.max * 7), air = !f.onGround && f.phase === 'up' && Math.abs(f.vel.y) > 3.5; b.torso.mesh.scale.y = 1 + idle * 0.012; if (f.stun > 0) f.sway += Math.sin(t * 9 + f.max) * 0.05;
  if (b.tail) set('tail', Math.sin(t * 2.3 + f.max) * 0.08 + (K.burrow ? (f.wind > 0 ? 0.35 : 0) - blow * 0.7 : run * 0.25), K.swim ? Math.sin(t * (5 + hs * 2) + f.max) * 0.55 : Math.sin(t * 3.4 + f.max) * 0.22, 0, blow ? 30 : 14);
  if (b.clawR) for (const [n, k] of [['clawR', 1], ['clawL', -1]]) set(n, wind * 0.5, k * (-0.18 + wind * 0.5 - blow * 0.75) + Math.sin(t * 2 + f.max + k) * 0.06, 0, blow ? 30 : 11);
  if (K.fly || K.swim) { // ni pattes ni pas : l'assiette suit l'élan
    const free = f.loose, climb = clamp(f.vel.y * 0.09, -0.8, 0.6); f.nod += free ? climb : 0; f.sway += free ? clamp(wrap(f.ty - f.yaw), -0.5, 0.5) * 0.6 : 0; set('torso', wind * 0.3 - blow * 0.4, 0, 0, 10); set('head', tip * 0.6 - blow * 0.4, look * 0.5, 0, 9); set('finR', 0, 0, -0.3 + idle * 0.3); set('finL', 0, 0, 0.3 - idle * 0.3);
    if (K.fly) { const beat = !free ? Math.sin(t * 5 + f.max) * 0.25 - 0.35 : f.dive > 0 ? 0.75 : Math.sin((f.beat = (f.beat || f.max) + dt * (f.wind > 0 ? 26 : 13 + Math.max(0, f.vel.y) * 2))) * 0.8 + 0.12, back = f.dive > 0 ? 0.55 : 0; set('wingR', 0, -back, beat, 40); set('wingL', 0, back, -beat, 40); } return;
  }
  if (K.act === 'fuse') { // petites pattes qui trottinent, corps qui se dandine
    const a = s * 0.9 * S; set('legR', a); set('legL', -a); set('legR2', -a); set('legL2', a); const fear = f.wind > 0 ? Math.sin(t * 60) * 0.06 : 0; f.sway += c * 0.13 * S + fear; f.nod += -0.12 * run - blow * 0.2; set('torso', 0, look * 0.35, 0, 6); set('fuse', Math.sin(t * 7 + f.ph) * 0.16 + run * 0.35, 0, c * 0.2 * S); return;
  }
  if (f.crawl) { // rampe : les bras tirent le corps l'un après l'autre
    const n = f.arms, both = n === 2 ? 1 : 0, r = Math.sin(f.ph), reach = 2.62; if (n) { set('torso', 0.1 + 0.08 * Math.abs(r) + wind * 0.3 - blow * 0.35, r * 0.14 * both, r * 0.16, 10); const bow = K.act === 'bow', up = bow ? wind * 0.35 : wind * 1.1 - blow * 0.1; set('armR', reach + r * 0.42 + up, 0, 0.4 - r * 0.2, blow ? 30 : 14); set('armL', reach - r * 0.42 + up, 0, -0.4 - r * 0.2 + (bow ? wind * 0.5 : 0), blow ? 30 : 14); /* les bras se lèvent puis claquent devant : jamais sous le corps, qu'ils soulèveraient */ } else { set('torso', Math.sin(t * 5) * 0.1, Math.sin(t * 3.1) * 0.25, Math.sin(t * 4) * 0.2, 9); }
    set('head', 0.95 + tip * 0.6 + Math.sin(t * 6 + f.max) * 0.04, look * 0.5, 0, 8); bowGrip(f, set, 0.4, 0); return;
  }
  if (f.phase !== 'up') { // à terre : il se débat
    const a = Math.sin(t * 7 + f.max), d = Math.cos(t * 6 + f.max), face = Math.max(0, -f.axis.x), arm = 1.2 + 1.55 * face, leg = 0.35 - 0.55 * face, m = 1 - face * 0.55; set('torso', 0, a * 0.08, 0); set('armR', arm + a * 0.6 * m, 0, 0.7, 10); set('armL', arm - d * 0.6 * m, 0, -0.7, 10); set('legR', leg + d * 0.3 * m, 0, 0, 10); set('legL', leg - a * 0.3 * m, 0, 0, 10); /* face contre terre, les bras passent devant */ set('head', 0.35 + d * 0.1, a * 0.2, 0); bowGrip(f, set, 0, 0); return;
  }
  const amp = (heavy ? 0.52 : 0.72) * S, one = f.legs === 1; if (one) { set('legR', air ? 0.35 : -0.05); set('legL', air ? 0.35 : -0.05); } else if (air) { set('legR', 0.45 + Math.sin(t * 13) * 0.25); set('legL', -0.3 - Math.sin(t * 13) * 0.25); } else { set('legR', s * amp, 0, 0, 24); set('legL', -s * amp, 0, 0, 24); set('legR2', -s * amp, 0, 0, 24); set('legL2', s * amp, 0, 0, 24); }
  if (one) { const lift = b.legR.alive && f.legs ? 1 : -1; f.sway += (b.legR.alive && b.legR.n > b.legL.n ? -0.13 : 0.13) * Math.abs(lift) + Math.sin(t * 4 + f.max) * 0.07; f.nod += Math.sin(t * 3.1 + f.max) * 0.05; }
  const flail = one || air ? 1 : 0, sw = s * 0.55 * S;
  if (K.act === 'bow') {
    const draw = f.wind > 0 ? Math.min(1, q * 1.5) : 0, aim = hunt && !flail ? 1 : 0, tw = aim * 0.62; set('torso', -0.05 * run + draw * 0.04, tw + s * 0.08 * S * (1 - aim), c * 0.04 * S, 9); set('head', tip, look - tw, 0, 9);
    set('armR', aim ? 1.5 + clamp(tip, -0.3, 0.3) : 0.12 - sw * 0.6 + flail * 1.1, aim ? -tw : 0, flail * 0.9, 10); set('armL', aim ? 1.45 - draw * 0.12 : sw + flail * 1.3, aim ? 0.62 - tw - draw * 1.05 : 0, flail * -0.9, draw ? 6 : 12); bowGrip(f, set, aim, draw); return;
  }
  const smash = K.act === 'slam' || f.armSide === 0, R = smash || f.armSide > 0, L = smash || f.armSide < 0, zombie = hunt && !heavy && !K.calm ? 1.32 : 0, sway = Math.sin(t * 2.1 + f.max) * 0.07;
  const twist = smash ? 0 : (wind * 0.42 - blow * 0.6) * f.armSide; set('torso', wind * (heavy ? 0.24 : 0.14) - blow * (heavy ? 0.55 : 0.35) - run * 0.1, -s * 0.13 * S - twist, c * (heavy ? 0.09 : 0.05) * S, blow ? 26 : 12); set('head', tip - run * 0.08 + (f.stun > 0 ? 0.4 : 0) - blow * 0.15, look + twist, Math.sin(t * 1.3 + f.max) * 0.05, 9);
  const arm = (on, k) => { const free = flail ? 1.7 + Math.sin(t * 8 + k) * 0.7 : zombie + sway * k - k * sw; return on && wind ? 0.6 + 2.35 * wind : on && blow ? 0.35 : free; }; set('armR', arm(R, 1), blow && R && !smash ? 0.35 : 0, flail ? 1 : 0.06 + (heavy ? 0.1 : 0), blow ? 34 : 12); set('armL', arm(L, -1), blow && L && !smash ? -0.35 : 0, flail ? -1 : -0.06 - (heavy ? 0.1 : 0), blow ? 34 : 12);
}
/** L'arc reste droit quel que soit le bras, et une flèche s'encoche pendant qu'il vise */
function bowGrip(f, set, aim, draw) {
  const bow = f.body.by.bow, arm = f.body.by.armR; if (!bow?.alive || !arm.alive) return; const a = f.j.armR || [0, 0, 0]; set('bow', -a[0] + 0.12 * (1 - aim), 0, aim * -0.18, 30);
  if (!f.nock) { f.nock = new THREE.Mesh(weaponGeometry('arrow'), f.mat); f.nock.castShadow = true; f.nock.position.set(-0.03, 0.02, 0); bow.mesh.add(f.nock); } f.nock.visible = draw > 0; f.nock.position.z = -0.5 + draw * 0.26;
}
