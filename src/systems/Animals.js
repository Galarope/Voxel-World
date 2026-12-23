// Petite faune voxel : se promène, saute, nage, aime les caresses (et survit aux explosions).
import * as THREE from 'three';
import { move, rayBox } from '../player/physics.js';
import { B, BLOCKS, OPAQUE } from '../world/blocks.js';

const box = (w, h, d, x, y, z, c) => ({ w, h, d, x, y, z, c });
const KINDS = {
  sheep: { name: 'Mouton', hw: 0.42, h: 1.05, sp: 1.3, legs: [0.13, 0.42, 0.24, 0.3, '#5b4a48'], body: [box(0.78, 0.66, 1.05, 0, 0.72, 0, '#fbf5ea'), box(0.44, 0.44, 0.4, 0, 0.98, -0.66, '#6b5552'), box(0.5, 0.2, 0.32, 0, 1.24, -0.62, '#fbf5ea')], eye: [0.15, 1.02, -0.87], alt: ['#fbf5ea', '#f7c6d6', '#c9d8f5', '#7a6a66', '#ffe9b0'], biomes: ['plains', 'forest', 'cherry', 'mountain'], voice: [330, 'saw'] },
  pig: { name: 'Cochon', hw: 0.4, h: 0.85, sp: 1.5, legs: [0.15, 0.3, 0.22, 0.3, '#e58ca4'], body: [box(0.64, 0.54, 1, 0, 0.55, 0, '#f7a8bb'), box(0.5, 0.48, 0.42, 0, 0.72, -0.62, '#f9b4c5'), box(0.26, 0.18, 0.1, 0, 0.66, -0.87, '#e58ca4'), box(0.12, 0.12, 0.08, 0, 0.74, 0.53, '#e58ca4')], eye: [0.17, 0.82, -0.84], biomes: ['forest', 'autumn', 'plains', 'mushroom'], voice: [180, 'square'] },
  chicken: { name: 'Poule', hw: 0.24, h: 0.7, sp: 1.6, legs: [0.07, 0.22, 0.1, 0, '#f2a93b'], two: true, body: [box(0.4, 0.38, 0.5, 0, 0.42, 0, '#fffaf0'), box(0.26, 0.32, 0.24, 0, 0.74, -0.24, '#fffaf0'), box(0.16, 0.09, 0.14, 0, 0.74, -0.42, '#f2a93b'), box(0.08, 0.12, 0.18, 0, 0.95, -0.24, '#e8504a'), box(0.08, 0.22, 0.32, 0.23, 0.44, 0.02, '#efe4d2'), box(0.08, 0.22, 0.32, -0.23, 0.44, 0.02, '#efe4d2'), box(0.24, 0.24, 0.12, 0, 0.58, 0.28, '#efe4d2')], eye: [0.135, 0.8, -0.3], alt: ['#fffaf0', '#d99058', '#6a5a66'], biomes: ['plains', 'savanna', 'forest'], voice: [720, 'square'] },
  rabbit: { name: 'Lapin', hw: 0.22, h: 0.5, sp: 2.6, hop: true, legs: [0.1, 0.12, 0.1, 0.12, '#c9a37a'], body: [box(0.34, 0.32, 0.46, 0, 0.28, 0, '#d8b48c'), box(0.28, 0.26, 0.26, 0, 0.48, -0.28, '#e2c19a'), box(0.07, 0.28, 0.05, 0.08, 0.74, -0.24, '#e2c19a'), box(0.07, 0.28, 0.05, -0.08, 0.74, -0.24, '#e2c19a'), box(0.14, 0.14, 0.12, 0, 0.34, 0.27, '#ffffff')], eye: [0.145, 0.52, -0.33], alt: ['#d8b48c', '#f7f3ee', '#8f8790'], biomes: ['snow', 'desert', 'autumn', 'savanna', 'cherry'], voice: [980, 'sine'] },
  capy: { name: 'Capybara', hw: 0.42, h: 0.95, sp: 0.9, legs: [0.16, 0.3, 0.22, 0.32, '#8a6242'], body: [box(0.7, 0.62, 1.1, 0, 0.6, 0, '#b0835a'), box(0.42, 0.46, 0.6, 0, 0.9, -0.68, '#bd9066'), box(0.38, 0.24, 0.1, 0, 0.86, -1, '#8a6242'), box(0.1, 0.1, 0.08, 0.17, 1.17, -0.5, '#8a6242'), box(0.1, 0.1, 0.08, -0.17, 1.17, -0.5, '#8a6242'), box(0.16, 0.16, 0.16, 0, 1.22, -0.66, '#ff9d3c')], eye: [0.215, 0.98, -0.78], biomes: ['beach', 'mushroom', 'plains', 'cherry'], voice: [240, 'sine'] },
};

function geometry(parts) {
  const pos = [], nor = [], col = [], c = new THREE.Color();
  for (const p of parts) { const g = new THREE.BoxGeometry(p.w, p.h, p.d).toNonIndexed(); g.translate(p.x, p.y, p.z); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); c.set(p.c); for (let i = 0; i < 36; i++) col.push(c.r, c.g, c.b); g.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
const cache = new Map();
const geo = (k, parts) => { if (!cache.has(k)) cache.set(k, geometry(parts)); return cache.get(k); };

export class Animals {
  constructor(game, scene) { this.g = game; this.scene = scene; this.list = []; this.t = 2; }
  dispose() { this.list.forEach((a) => this.free(a)); this.list = []; }
  free(a) { this.scene.remove(a.obj); a.mat.dispose(); }
  spawn(kind, x, y, z) {
    const K = KINDS[kind], alt = (Math.random() * (K.alt?.length || 1)) | 0, base = K.alt?.[0], parts = K.body.map((p) => (K.alt && p.c === base ? { ...p, c: K.alt[alt] } : p)), e = K.eye;
    for (const s of [-1, 1]) parts.push(box(0.05, 0.08, 0.05, s * e[0], e[1], e[2], '#1f1a26'));
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), obj = new THREE.Group(), body = new THREE.Mesh(geo(kind + alt, parts), mat); body.castShadow = body.receiveShadow = true; obj.add(body);
    const [lw, lh, lx, lz, lc] = K.legs, lg = geo(kind + 'leg', [box(lw, lh, lw, 0, -lh / 2, 0, lc)]), legs = (K.two ? [[1, 0], [-1, 0]] : [[1, 1], [-1, 1], [1, -1], [-1, -1]]).map(([a, b]) => { const m = new THREE.Mesh(lg, mat); m.position.set(a * lx, lh, b * lz); m.castShadow = true; obj.add(m); return m; });
    this.scene.add(obj); const a = { kind, K, obj, body, legs, mat, pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), hw: K.hw, h: K.h, step: 0.55, onGround: false, yaw: Math.random() * 6.28, ty: 0, go: 0, wait: Math.random() * 3, ph: 0, happy: 0, squash: 0, panic: 0, talk: 4 + Math.random() * 14 }; a.ty = a.yaw; this.list.push(a); return a;
  }
  populate(dt) {
    this.t -= dt; if (this.t > 0) return; this.t = 0.8; const { g } = this, p = g.player.pos, w = g.world;
    this.list = this.list.filter((a) => { const far = Math.hypot(a.pos.x - p.x, a.pos.z - p.z) > Math.min(92, w.radius * 16 - 8); if (far) this.free(a); return !far; });
    if (this.list.length >= g.settings.animals) return; const ang = Math.random() * 6.28, d = 20 + Math.random() * 42, x = Math.floor(p.x + Math.cos(ang) * d), z = Math.floor(p.z + Math.sin(ang) * d); if (!w.isLoaded(x, z)) return;
    const y = w.topY(x, z), top = w.id(x, y, z); if (![B.grass, B.dry_grass, B.snow_grass, B.sand].includes(top) || w.id(x, y + 1, z) === B.water) return;
    const bio = w.gen.biomeAt(x, z), pool = Object.keys(KINDS).filter((k) => KINDS[k].biomes.includes(bio)); if (!pool.length) return; const kind = pool[(Math.random() * pool.length) | 0], n = kind === 'capy' ? 1 : 2 + (Math.random() * 2 | 0);
    for (let i = 0; i < n; i++) { const X = x + i * 1.6, yy = w.topY(Math.floor(X), z); if (Math.abs(yy - y) < 3) this.spawn(kind, X + 0.5, yy + 1.01, z + 0.5); }
  }
  update(dt) {
    this.populate(dt); const { g } = this, w = g.world, me = g.player; dt = Math.min(dt, 0.05);
    for (const a of this.list) {
      if (!w.isLoaded(Math.floor(a.pos.x), Math.floor(a.pos.z))) continue;
      a.wait -= dt; a.panic = Math.max(0, a.panic - dt); a.happy = Math.max(0, a.happy - dt);
      const dx = me.pos.x - a.pos.x, dz = me.pos.z - a.pos.z, dist = Math.hypot(dx, dz);
      if (a.panic > 0) { a.ty = Math.atan2(dx, dz) + Math.sin(a.panic * 3) * 0.6; a.go = 1; } else if (a.happy > 0) { a.ty = Math.atan2(-dx, -dz); a.go = dist > 2.2 ? 1 : 0; } else if (a.wait <= 0) { a.go = Math.random() < 0.55 ? 1 : 0; a.wait = 1.5 + Math.random() * 4; if (a.go) a.ty = a.yaw + (Math.random() - 0.5) * 3; else if (dist < 6 && Math.random() < 0.6) a.ty = Math.atan2(-dx, -dz); }
      let dy = ((a.ty - a.yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; a.yaw += dy * Math.min(1, dt * 5);
      const fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw), sp = a.go * a.K.sp * (a.panic > 0 ? 3 : a.happy > 0 ? 1.7 : 1), k = 1 - Math.exp(-dt * (a.onGround ? 9 : 1.5));
      const water = w.id(Math.floor(a.pos.x), Math.floor(a.pos.y + 0.3), Math.floor(a.pos.z)) === B.water; a.vel.x += (fx * sp - a.vel.x) * k; a.vel.z += (fz * sp - a.vel.z) * k; a.vel.y = water ? a.vel.y + (1.8 - a.vel.y) * dt * 5 : Math.max(-30, a.vel.y - 24 * dt);
      if (a.go && a.onGround && !a.panic) { // évite les falaises et l'eau
        const X = Math.floor(a.pos.x + fx * 0.9), Z = Math.floor(a.pos.z + fz * 0.9), Y = Math.floor(a.pos.y + 0.1); let drop = 0; while (drop < 4 && !w.collisionBoxes(X, Y - 1 - drop, Z).length) drop++; if (drop > 2 || w.id(X, Y - 1, Z) === B.water) { a.ty += 1.8; a.go = 0; a.wait = 0.4; }
      }
      const vy = a.vel.y, c = move(w, a, a.vel.x * dt, a.vel.y * dt, a.vel.z * dt); a.onGround = c.ground;
      if (c.y) { if (vy < -3 && BLOCKS[w.id(Math.floor(a.pos.x), Math.floor(a.pos.y - 0.2), Math.floor(a.pos.z))].bouncy) { a.vel.y = Math.min(16, -vy * 0.95 + 1); a.squash = 0.3; } else { if (vy < -5) a.squash = 0.25; a.vel.y = 0; } }
      if ((c.x || c.z) && a.onGround && a.go) a.vel.y = 7.6; else if (a.K.hop && a.go && a.onGround) a.vel.y = 4.6; else if (a.happy > 1 && a.onGround && Math.random() < dt * 3) a.vel.y = 5.5;
      if (a.pos.y < -10) a.pos.y = 126;
      const hs = Math.hypot(a.vel.x, a.vel.z); a.ph += dt * hs * 5; a.squash *= Math.exp(-dt * 7); const sq = a.squash * Math.cos(a.ph + g.clock * 22);
      a.obj.position.copy(a.pos); a.obj.rotation.y = a.yaw; a.obj.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5); a.legs.forEach((l, i) => { l.rotation.x = Math.sin(a.ph + (i === 0 || i === 3 ? 0 : Math.PI)) * Math.min(0.8, hs * 0.35); }); a.body.position.y = Math.abs(Math.sin(a.ph)) * 0.03 * Math.min(1, hs) + Math.sin(g.clock * 2 + a.yaw) * 0.006;
      const l = w.lightAt({ x: a.pos.x, y: a.pos.y + 0.6, z: a.pos.z }), s = 0.18 + 0.82 * l[0] * l[0]; a.mat.color.setScalar(s); a.mat.emissive.setRGB(0.5 * l[1] ** 2, 0.33 * l[1] ** 2, 0.18 * l[1] ** 2);
      if ((a.talk -= dt) <= 0) { a.talk = 8 + Math.random() * 20; if (dist < 18) g.audio.animal(a.K.voice, a.pos.x, a.pos.y, a.pos.z); }
    }
  }
  target(max) { const e = this.g.player.eye, d = this.g.player.forward; let best = null, bt = Math.min(max, 4.5); for (const a of this.list) { const q = a.hw + 0.12, r = rayBox([e.x, e.y, e.z], d, [a.pos.x - q, a.pos.y, a.pos.z - q, a.pos.x + q, a.pos.y + a.h + 0.15, a.pos.z + q]); if (r && r[0] < bt) { bt = r[0]; best = a; } } return best; }
  pet(a) { const { g } = this; a.happy = 5; a.panic = 0; a.squash = 0.22; g.fx.hearts(a.pos.x, a.pos.y + a.h, a.pos.z); g.audio.animal(a.K.voice, a.pos.x, a.pos.y, a.pos.z, 1.25); g.stats.pets++; g.discovery.find('pet_' + a.kind, `${a.K.name} apprivoisé`, 'Une nouvelle amitié'); }
  poke(a) { const f = this.g.player.forward; a.vel.x += f[0] * 5; a.vel.z += f[2] * 5; a.vel.y = 5; a.panic = 2.2; a.squash = 0.3; a.happy = 0; this.g.audio.animal(a.K.voice, a.pos.x, a.pos.y, a.pos.z, 1.5); }
  blocked(x, y, z) { return this.list.some((a) => a.pos.x + a.hw > x && a.pos.x - a.hw < x + 1 && a.pos.z + a.hw > z && a.pos.z - a.hw < z + 1 && a.pos.y + a.h > y && a.pos.y < y + 1); }
}
export { OPAQUE, KINDS };
