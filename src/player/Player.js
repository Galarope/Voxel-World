// Déplacements à la première personne : marche, sprint, saut, nage, vol, échelles, trampolines…
import * as THREE from 'three';
import { move, gather, raycast } from './physics.js';
import { B, BLOCKS, matOf } from '../world/blocks.js';
import { clamp } from '../core/noise.js';

export class Player {
  constructor(game, camera) {
    this.g = game; this.camera = camera; camera.rotation.order = 'YXZ';
    this.pos = new THREE.Vector3(0, 80, 0); this.vel = new THREE.Vector3(); this.hw = 0.3; this.h = 1.8; this.step = 0.6;
    this.yaw = 0; this.pitch = 0; this.onGround = false; this.flying = false; this.eyeH = 1.62; this.stepped = 0; this.stepOff = 0;
    this.bob = 0; this.bobAmp = 0; this.dip = 0; this.fov = 75; this.coyote = 0; this.jumpBuf = 0; this.stepDist = 0; this.vyS = 0; this.air = 0; this.kick = 0;
  }
  get forward() { return [-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)]; }
  get eye() { return this.camera.position; }
  facing() { const f = this.forward; return Math.abs(f[0]) > Math.abs(f[2]) ? (f[0] > 0 ? 3 : 5) : f[2] > 0 ? 4 : 2; } // direction horizontale (indice DIR6)
  look(dx, dy) { const s = 0.0022 * this.g.settings.sens; this.yaw -= dx * s; this.pitch = clamp(this.pitch - dy * s * (this.g.settings.invertY ? -1 : 1), -1.555, 1.555); }
  teleport(x, y, z) { this.pos.set(x, y, z); this.vel.set(0, 0, 0); }
  toggleFly() { const { g } = this; if (g.rides.on || (g.mode !== 'creative' && !this.flying && !g.powers.fly())) return; this.flying = !this.flying; this.vel.y = 0; this.g.ui.toast(this.flying ? 'Vol activé' : 'Vol désactivé'); }
  target(reach, through) { const e = this.camera.position; return raycast(this.g.world, [e.x, e.y, e.z], this.forward, reach, through); }

  update(dt) {
    const w = this.g.world;
    if (!w.isLoaded(Math.floor(this.pos.x), Math.floor(this.pos.z))) { this.syncCamera(dt); return; }
    if (this.g.rides.on) { this.crouch = this.sprint = this.under = this.wasWater = false; this.coyote = 0; this.bobAmp *= Math.exp(-dt * 9); this.g.rides.drive(dt); this.syncCamera(dt); return; }
    let left = Math.min(dt, 0.1); while (left > 1e-5) { const h = Math.min(left, 1 / 90); this.sub(h); left -= h; }
    this.syncCamera(dt);
  }

  sub(dt) {
    const { g, pos, vel } = this, w = g.world, k = g.input, snd = g.audio;
    const at = (dy) => w.get(Math.floor(pos.x), Math.floor(pos.y + dy), Math.floor(pos.z));
    const feet = at(0.1), mid = at(0.9), head = at(this.eyeH);
    const inWater = (feet & 255) === B.water || (mid & 255) === B.water; this.under = (head & 255) === B.water;
    if (inWater && !this.wasWater && vel.y < -4) { g.fx.splash(pos.x, Math.floor(pos.y + 0.9) + 0.9, pos.z, 26); snd.splash(); } this.wasWater = inWater;
    const ladder = [feet, at(0.6), w.shiftedAt(pos.x, pos.y + 0.05, pos.z)?.v, w.shiftedAt(pos.x, pos.y + 0.6, pos.z)?.v].some((v) => BLOCKS[v & 255].climb);
    const f = k.axis('fwd'), s = k.axis('side'), len = Math.hypot(f, s) || 1;
    const crouch = k.down('crouch'), jump = k.down('jump'); this.sprint = k.down('sprint') && f > 0; this.crouch = crouch && !this.flying;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), wx = (-sin * f + cos * s) / len, wz = (-cos * f - sin * s) / len;
    const moving = f || s;

    if (this.flying) {
      const wing = g.mode === 'creative' ? 1 : 0.68, sp = (this.sprint ? 26 : 11.5) * wing, a = 1 - Math.exp(-dt * 9), vy = ((jump ? 1 : 0) - (crouch ? 1 : 0)) * (this.sprint ? 17 : 9.5) * wing;
      vel.x += (wx * (moving ? sp : 0) - vel.x) * a; vel.z += (wz * (moving ? sp : 0) - vel.z) * a; vel.y += (vy - vel.y) * a;
    } else if (inWater) {
      const sp = (this.sprint ? 5.4 : 3.6) * g.buffs.k('swim'), a = 1 - Math.exp(-dt * 5);
      vel.x += (wx * (moving ? sp : 0) - vel.x) * a; vel.z += (wz * (moving ? sp : 0) - vel.z) * a;
      const surf = (mid & 255) !== B.water; vel.y += ((jump ? (surf ? 5.2 : 4) : crouch ? -4 : this.sprint && f ? this.forward[1] * sp : -0.9) - vel.y) * a;
      if (jump && surf && this.hitWall) vel.y = 7.4; // sortie de l'eau
    } else {
      const below = BLOCKS[w.get(Math.floor(pos.x), Math.floor(pos.y - 0.1), Math.floor(pos.z)) & 255], ice = this.onGround && below.slippery;
      const sp = crouch ? 2.1 : g.combat.draw ? 3 : (this.sprint ? 7.4 : 4.7) * g.buffs.k('speed'), a = 1 - Math.exp(-dt * (this.onGround ? (ice ? 1.3 : 13) : 3.2));
      if (this.onGround || moving) { vel.x += (wx * (moving ? sp * (ice ? 1.35 : 1) : 0) - vel.x) * a; vel.z += (wz * (moving ? sp * (ice ? 1.35 : 1) : 0) - vel.z) * a; }
      vel.y = Math.max(vel.y - 25 * dt, -48);
      if (ladder) { vel.y = this.hitWall && f > 0 || jump ? 4 : crouch ? 0 : Math.max(vel.y, -2.4); }
      this.coyote = this.onGround ? 0.1 : this.coyote - dt; this.jumpBuf = k.pressed('jump') ? 0.12 : this.jumpBuf - dt;
      if ((this.jumpBuf > 0 || (jump && this.onGround)) && this.coyote > 0) { vel.y = 8.5 * g.buffs.k('jump'); this.coyote = 0; this.jumpBuf = 0; this.onGround = false; g.powers.hop(); snd.step((below.key === 'micro' ? BLOCKS[3] : below).snd, 0.5); }
      g.powers.air(dt, jump, ladder);
    }
    g.powers.drive(dt);

    // Accroupi au bord du vide : on ne tombe pas (pratique pour bâtir des ponts)
    let dx = vel.x * dt, dz = vel.z * dt;
    if (this.crouch && this.onGround && !inWater) {
      const free = (x, z) => gather(w, pos.x + x - 0.25, pos.y - 0.6, pos.z + z - 0.25, pos.x + x + 0.25, pos.y - 0.02, pos.z + z + 0.25).every((b) => b[4] < pos.y - 0.6 || b[0] >= pos.x + x + 0.25 || b[3] <= pos.x + x - 0.25 || b[2] >= pos.z + z + 0.25 || b[5] <= pos.z + z - 0.25);
      if (free(dx, 0)) { dx = 0; vel.x = 0; } if (free(dx, dz)) { dz = 0; vel.z = 0; }
    }
    const vy = vel.y, was = this.onGround, c = move(w, this, dx, vel.y * dt, dz);
    if (c.x) vel.x = 0; if (c.z) vel.z = 0; this.hitWall = c.x || c.z;
    if (c.y) {
      const b = BLOCKS[w.get(Math.floor(pos.x), Math.floor(pos.y - 0.2), Math.floor(pos.z)) & 255];
      if (vy < -4 && b.bouncy && !this.crouch) { vel.y = Math.min(24, Math.max(11, -vy * 0.94)); snd.bounce(); g.fx.dust(pos.x, pos.y, pos.z, b.id, 10, 3); g.fx.anims.push({ k: 'in', x: Math.floor(pos.x), y: Math.floor(pos.y - 0.2), z: Math.floor(pos.z), v: b.id, t: 0, d: 0.3 }); } else vel.y = 0;
    }
    if (c.y && vy < 0 && vel.y === 0 && !inWater && !ladder && !this.flying) g.combat.landed(vy);
    this.onGround = c.ground && vel.y <= 0;
    if (this.onGround && !was && vy < -6 && !inWater) { this.dip = Math.min(0.3, -vy * 0.013); const b = w.get(Math.floor(pos.x), Math.floor(pos.y - 0.2), Math.floor(pos.z)); snd.step(matOf(b).snd, 1); if (b & 255) g.fx.dust(pos.x, pos.y, pos.z, b, 8, 2.4); }
    if (this.flying && this.onGround && (crouch || (g.mode !== 'creative' && !jump))) this.flying = false;

    const hs = Math.hypot(vel.x, vel.z), walk = this.onGround && !this.flying && hs > 0.6;
    this.bobAmp += ((walk ? Math.min(1.2, hs / 5) : 0) - this.bobAmp) * Math.min(1, dt * 9); this.bob += dt * hs * 1.55 * (walk ? 1 : 0);
    if (walk) { this.stepDist += hs * dt; if (this.stepDist > (this.sprint ? 2.5 : 2)) { this.stepDist = 0; const b = w.get(Math.floor(pos.x), Math.floor(pos.y - 0.1), Math.floor(pos.z)); if (b & 255) { snd.step(matOf(b).snd, this.crouch ? 0.25 : 0.6); if (this.sprint) g.fx.dust(pos.x, pos.y, pos.z, b, 3); } } }
    if (inWater && hs > 1 && (this.stepDist += hs * dt) > 3) { this.stepDist = 0; snd.swim(); }
    if (pos.y < -20) this.teleport(pos.x, 126, pos.z);
  }

  syncCamera(dt) {
    const st = this.g.settings, c = this.camera, bob = st.bob ? this.bobAmp : 0;
    this.stepOff = (this.stepOff - this.stepped) * Math.exp(-dt * 14); this.stepped = 0; if (this.stepOff < -1) this.stepOff = -1;
    this.eyeH += ((this.g.rides.on ? this.g.rides.eye : this.crouch ? 1.32 : 1.62) - this.eyeH) * Math.min(1, dt * 14); this.dip *= Math.exp(-dt * 9); this.vyS += (this.vel.y - this.vyS) * Math.min(1, dt * 8);
    const sh = this.g.fx.shake * (st.shake ? 1 : 0), r = () => (Math.random() - 0.5) * sh * 0.32;
    c.position.set(this.pos.x + r(), this.pos.y + this.eyeH + this.stepOff - this.dip + Math.abs(Math.sin(this.bob)) * 0.055 * bob + r(), this.pos.z + r());
    c.rotation.set(this.pitch, this.yaw, Math.cos(this.bob) * 0.0035 * bob + r() * 0.1);
    const hs = Math.hypot(this.vel.x, this.vel.z), want = st.fov + (this.sprint && hs > 5 ? (this.flying ? 11 : 7) : 0) - this.g.combat.draw * 9;
    this.fov += (want - this.fov) * Math.min(1, dt * 8); if (Math.abs(c.fov - this.fov) > 0.01) { c.fov = this.fov; c.updateProjectionMatrix(); }
    c.updateMatrixWorld();
  }
  serialize() { return { p: this.pos.toArray(), yaw: this.yaw, pitch: this.pitch, fly: this.flying }; }
  deserialize(d) { this.pos.fromArray(d.p); this.yaw = d.yaw; this.pitch = d.pitch; this.flying = !!d.fly; }
}
