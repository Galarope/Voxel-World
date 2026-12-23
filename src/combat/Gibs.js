// Morceaux de corps qui tombent : petits solides rigides (chute, rebond, roulis, frottement), puis ils s'effritent.
import * as THREE from 'three';
import { gridGeometry, takeMaterial, giveMaterial } from './VoxelBody.js';
import { B, T } from '../world/blocks.js';

const V = new THREE.Vector3(), W = new THREE.Vector3(), R = new THREE.Vector3(), Q = new THREE.Quaternion(), S1 = new THREE.Vector3(), rnd = (a, b) => a + Math.random() * (b - a);
const N = new THREE.Vector3(), K = new THREE.Vector3(), OUT = { a: 0, s: 0, d: 0 }, G = 22, BOUNCE = 0.28, GRIP = 0.55, THUDS = 3; // bruits de chute par morceau, pas plus

export class Gibs {
  constructor(game, scene) { this.g = game; this.scene = scene; this.list = []; this.tile = T('essence'); this.hush = 0; }
  get max() { return [12, 28, 52][this.g.settings.quality]; }
  /** c : morceau (VoxelBody.chunk) ; v : vitesse de départ ; o : { life, spin } */
  add(c, v, o = {}) {
    while (this.list.length >= this.max) this.free(this.list.shift());
    const b = c.box, mid = [0, 1, 2].map((k) => (b[k] + b[k + 3]) / 2), mat = takeMaterial(), mesh = new THREE.Mesh(gridGeometry({ dim: c.def.dim, pivot: mid }, c.tile, c.def.glow, c.S), mat); mesh.castShadow = mesh.receiveShadow = true;
    c.matrix.decompose(V, Q, S1); const pos = new THREE.Vector3(...mid.map((m, k) => (m - c.def.pivot[k]) * c.S)).applyMatrix4(c.matrix), half = [0, 1, 2].map((k) => (b[k + 3] - b[k]) / 2 * c.S), spin = o.spin ?? 7;
    const e = { mesh, mat, c, pos, vel: new THREE.Vector3(...v), rot: Q.clone(), av: new THREE.Vector3(rnd(-spin, spin), rnd(-spin, spin) * 0.5, rnd(-spin, spin)), half, inv: 1 / (0.45 * (half[0] ** 2 + half[1] ** 2 + half[2] ** 2) + 0.002), t: 0, life: o.life ?? rnd(6, 9), still: 0, asleep: false, air: 0, hits: 0, touch: 0, jam: 0, kick: 0, look: 0, chk: 0.5, mark: pos.clone(), markQ: Q.clone(), hold: [] };
    this.scene.add(mesh); this.list.push(e); return e;
  }
  /** Souffle : explosion, onde de choc */
  push(x, y, z, r, f) { for (const e of this.list) { V.set(e.pos.x - x, e.pos.y - y + 0.3, e.pos.z - z); const d = V.length(); if (d > r) continue; e.vel.addScaledVector(V, f * (1 - d / r) / (d + 0.2)); e.av.set(rnd(-12, 12), rnd(-6, 6), rnd(-12, 12)); this.wake(e, THUDS - 1); } }
  wake(e, hits = e.hits) { e.asleep = false; e.still = e.touch = 0; e.hits = hits; e.chk = 0.5; e.mark.copy(e.pos); e.markQ.copy(e.rot); }
  /** S'endort, et retient les blocs autour : il ne se réveille que si l'un d'eux change */
  sleep(e) {
    const w = this.g.world, { half: h, pos } = e; e.asleep = true; e.look = 0.4; e.vel.set(0, 0, 0); e.av.set(0, 0, 0); e.hold.length = 0; if (this.depth(pos.x, pos.y, pos.z) >= 0) e.life = Math.min(e.life, e.t + 1); // planté dans un bloc : il ne traîne pas
    for (let i = 0; i < 8; i++) { R.set(i & 1 ? h[0] : -h[0], i & 2 ? h[1] : -h[1], i & 4 ? h[2] : -h[2]).applyQuaternion(e.rot).add(pos); const c = [Math.floor(R.x), Math.floor(R.y - 0.06), Math.floor(R.z)]; e.hold.push([...c, w.get(...c)]); }
  }
  /** Matière à ce point ? → hauteur du dessus au-dessus du point, ou -1 */
  depth(x, y, z) { const w = this.g.world, X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let d = -1; for (const b of w.collisionBoxes(X, Y, Z)) if (x - X >= b[0] && x - X <= b[3] && y - Y >= b[1] && y - Y <= b[4] && z - Z >= b[2] && z - Z <= b[5]) d = Math.max(d, Y + b[4] - y); return d; }
  /** Point pris dans la matière → la sortie la plus proche vers l'air libre (axe a, sens s, profondeur d ; d < 0 : enterré, aucune issue), ou null */
  exit(x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), px = x - X, py = y - Y, pz = z - Z; let inside = false; OUT.d = 1e9;
    for (const b of this.g.world.collisionBoxes(X, Y, Z)) {
      if (px < b[0] || px > b[3] || py < b[1] || py > b[4] || pz < b[2] || pz > b[5]) continue; inside = true;
      for (let k = 0; k < 6; k++) { const a = k >> 1, up = k & 1, c = a === 0 ? px : a === 1 ? py : pz, d = up ? b[a + 3] - c : c - b[a], q = (up ? d : -d) + (up ? 0.004 : -0.004); if (d < OUT.d && this.depth(x + (a === 0 ? q : 0), y + (a === 1 ? q : 0), z + (a === 2 ? q : 0)) < 0) { OUT.a = a; OUT.s = up ? 1 : -1; OUT.d = d; } }
    }
    if (!inside) return null; if (OUT.d > 9) OUT.d = -1; return OUT;
  }
  step(e, dt) {
    const { half: h, pos, vel, av } = e, w = this.g.world, wet = w.id(Math.floor(pos.x), Math.floor(pos.y), Math.floor(pos.z)) === B.water;
    vel.y -= G * dt; if (wet) { vel.y += (G + 6 + (0.5 - vel.y) * 5) * dt; const k = Math.exp(-dt * 2.5); vel.x *= k; vel.z *= k; av.multiplyScalar(k); }
    pos.addScaledVector(vel, dt); const l = av.length(); if (l > 1e-4) e.rot.premultiply(Q.setFromAxisAngle(V.copy(av).divideScalar(l), l * dt)).normalize();
    let n = 0, hit = 0, stuck = false; const lo = [0, 0, 0], hi = [0, 0, 0];
    for (let i = 0; i < 9; i++) { // huit coins, puis le centre
      if (i < 8) R.set(i & 1 ? h[0] : -h[0], i & 2 ? h[1] : -h[1], i & 4 ? h[2] : -h[2]).applyQuaternion(e.rot); else R.set(0, 0, 0); const o = this.exit(pos.x + R.x, pos.y + R.y, pos.z + R.z); if (!o) continue;
      n++; if (o.d < 0) { stuck = true; continue; } const { a, s, d } = o; if (s > 0) hi[a] = Math.max(hi[a], d); else lo[a] = Math.max(lo[a], d);
      N.set(0, 0, 0).setComponent(a, s); V.crossVectors(av, R).add(vel); const vn = V.dot(N); if (vn >= 0) continue; hit = Math.max(hit, -vn);
      // impulsion normale, puis frottement
      W.crossVectors(R, N); const j = -(1 + (vn < -1.2 ? BOUNCE : 0)) * vn / (1 + e.inv * W.lengthSq()) * 0.6; vel.addScaledVector(N, j); av.addScaledVector(W, j * e.inv);
      V.addScaledVector(N, -vn); const vt = V.length(); if (vt > 1e-3) { V.multiplyScalar(-Math.min(GRIP * j, vt * 0.5) / vt); vel.add(V); av.addScaledVector(K.crossVectors(R, V), e.inv); }
    }
    if (n) {
      for (let a = 0; a < 3; a++) { if (hi[a] > 0.05 && lo[a] > 0.05) stuck = true; pos.setComponent(a, pos.getComponent(a) + Math.max(-0.1, Math.min(0.1, hi[a] - lo[a])) * 0.8); }
      if (!wet) e.touch += dt; const k = Math.exp(-dt * (3 + e.touch * 3)), q = Math.exp(-dt * e.touch * 2); av.multiplyScalar(k); vel.x *= q; vel.z *= q; if (stuck) vel.multiplyScalar(0.8);
      // Bruit : seulement après une vraie chute, et quelques fois au plus
      if (hit > 2.2 && e.air > 0.1 && e.hits < THUDS && !wet && !stuck) {
        if (this.hush <= 0) { this.hush = 0.05; this.g.audio.thud?.(pos.x, pos.y, pos.z, Math.min(1, hit * 0.11 * Math.cbrt(e.c.n * e.c.S)) * (1 - e.hits * 0.28)); } e.hits++;
        if (hit > 4) { const v = w.get(Math.floor(pos.x), Math.floor(pos.y - h[1] - 0.2), Math.floor(pos.z)); if (v & 255) this.g.fx.dust(pos.x, pos.y - h[1], pos.z, v, 3, 1.3); }
      }
      e.air = 0;
    } else e.air += dt;
    // Coincé entre deux murs ou enterré : il se tait et se désagrège sans attendre
    e.jam = stuck ? e.jam + dt : Math.max(0, e.jam - dt); if (e.jam > 0.4) { e.hits = THUDS; e.life = Math.min(e.life, e.t + 1); return this.sleep(e); }
    e.still = n && vel.lengthSq() < 0.25 && av.lengthSq() < 1.4 ? e.still + dt : 0; if (e.still > 0.25) return this.sleep(e);
    if ((e.chk -= dt) <= 0) { if (e.air < 0.1 && pos.distanceToSquared(e.mark) < 0.0036 && Math.abs(e.rot.dot(e.markQ)) > 0.995) return this.sleep(e); e.chk = 0.5; e.mark.copy(pos); e.markQ.copy(e.rot); } // il tremble sur place : assez
  }
  update(dt) {
    dt = Math.min(dt, 0.05); this.hush -= dt; const { g } = this, p = g.player, walk = Math.hypot(p.vel.x, p.vel.z); let n = 0;
    for (const e of this.list) {
      e.t += dt; e.kick -= dt; const left = e.life - e.t; if (left <= 0 || e.pos.y < -10 || !g.world.isLoaded(Math.floor(e.pos.x), Math.floor(e.pos.z))) { this.free(e); continue; } this.list[n++] = e;
      if (!e.asleep) { for (let k = 0; k < 2 && !e.asleep; k++) this.step(e, dt / 2); } else if ((e.look -= dt) <= 0) { e.look = 0.4; if (e.hold.some(([x, y, z, v]) => g.world.get(x, y, z) !== v)) this.wake(e); }
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz); if (!p.flying && walk > 0.6 && e.kick <= 0 && !e.jam && d < 0.5 && Math.abs(e.pos.y - p.pos.y) < 0.7) { e.kick = 0.35; const k = 1.5 + walk * 0.55; e.vel.x = dx / (d + 0.05) * k + p.vel.x * 0.4; e.vel.z = dz / (d + 0.05) * k + p.vel.z * 0.4; e.vel.y = Math.max(e.vel.y, 1.6); e.av.set(-e.vel.z * 3, 0, e.vel.x * 3); this.wake(e, Math.max(e.hits, THUDS - 1)); } // coup de pied
      const end = Math.max(0, 1 - left / 0.9); if (end > 0 && Math.random() < dt * 60 * g.fx.quality) this.crumb(e, end); const s = 1 - end * end * 0.75; e.mesh.position.copy(e.pos); e.mesh.quaternion.copy(e.rot); e.mesh.scale.setScalar(s);
      if (!e.asleep || !e.lit || (e.lit -= dt) <= 0) { e.lit = 0.5; const l = g.world.lightAt({ x: e.pos.x, y: e.pos.y + 0.25, z: e.pos.z }), u = e.mat.userData.u, bl = l[1] ** 2; e.mat.color.setScalar(0.16 + 0.84 * l[0] * l[0]); u.uLit.value.set(1.1 * bl + 0.05, 0.75 * bl + 0.055, 0.42 * bl + 0.08); }
    }
    this.list.length = n;
  }
  crumb(e, k) { const t = e.c.tile; for (let q = 0; q < 12; q++) { const i = (Math.random() * t.length) | 0; if (!t[i]) continue; this.g.fx.spawn({ x: e.pos.x + rnd(-1, 1) * e.half[0], y: e.pos.y + rnd(-0.5, 1) * e.half[1], z: e.pos.z + rnd(-1, 1) * e.half[2], vx: rnd(-0.5, 0.5), vy: rnd(0.3, 1.6), vz: rnd(-0.5, 0.5), tile: t[i] - 1, glow: e.c.def.glow[i] ? 0.5 : 0, g: 2 - k * 3, life: rnd(0.5, 1), size: e.c.S * 0.9 }); return; } }
  free(e) { this.scene.remove(e.mesh); e.mesh.geometry.dispose(); giveMaterial(e.mat); }
  dispose() { this.list.forEach((e) => this.free(e)); this.list = []; }
}
