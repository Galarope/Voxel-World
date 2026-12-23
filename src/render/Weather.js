// Météo : temps clair, nuageux, pluie, orage — la neige remplace la pluie dans les biomes froids.
import * as THREE from 'three';

const N = 1300, RAD = 20, HT = 22;
export const WEATHERS = { clear: ['Ciel dégagé', 0, 0], cloudy: ['Nuageux', 0.55, 0], rain: ['Pluie', 0.85, 1], storm: ['Orage', 1, 1] };

export class Weather {
  constructor(scene, world, fx, audio, sky) {
    Object.assign(this, { world, fx, audio, sky }); this.scene = scene;
    this.kind = 'clear'; this.left = 150; this.auto = true; this.cloud = 0; this.wet = 0; this.fog = 0;
    this.drops = Array.from({ length: N }, () => ({ x: 0, y: -99, z: 0, s: Math.random() }));
    this.pos = new Float32Array(N * 6);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.45, fog: false, depthWrite: false }));
    this.spos = new Float32Array(N * 3); const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.BufferAttribute(this.spos, 3).setUsage(THREE.DynamicDrawUsage));
    this.snow = new THREE.Points(g2, new THREE.PointsMaterial({ color: 0xffffff, size: 0.13, transparent: true, opacity: 0.92, depthWrite: false }));
    for (const m of [this.rain, this.snow]) { m.frustumCulled = false; m.renderOrder = 4; scene.add(m); }
    this.bolt = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xf4f6ff, fog: false, transparent: true })); this.bolt.visible = false; this.bolt.frustumCulled = false; scene.add(this.bolt);
  }
  dispose() { for (const m of [this.rain, this.snow, this.bolt]) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); } }
  set(kind, time = 120 + Math.random() * 160) {
    if (this.wet > 0.4 && (kind === 'clear' || kind === 'cloudy')) this.sky.rainbow = 1; // arc-en-ciel après la pluie
    this.kind = kind; this.left = time;
  }
  update(dt, eye, biome, under) {
    this.left -= dt;
    if (this.auto && this.left <= 0) { const r = Math.random(); this.set(this.kind === 'clear' ? (r < 0.6 ? 'cloudy' : r < 0.9 ? 'rain' : 'storm') : r < 0.72 ? 'clear' : r < 0.86 ? 'cloudy' : 'rain'); }
    const [, c, w] = WEATHERS[this.kind], k = Math.min(1, dt * 0.35), dry = biome === 'desert' || biome === 'savanna';
    this.cloud += (c - this.cloud) * k; this.wet += (w - this.wet) * k; this.fog += ((w && !dry ? 0.75 : c * 0.25) - this.fog) * k;
    const cold = biome === 'snow' || (biome === 'mountain' && eye.y > 78), n = under || dry || this.wet < 0.05 ? 0 : Math.floor(N * this.wet * (this.kind === 'storm' ? 1 : 0.8));
    this.rain.visible = n > 0 && !cold; this.snow.visible = n > 0 && cold;
    const v = cold ? 3 : 27;
    for (let i = 0; i < n; i++) {
      const d = this.drops[i];
      d.y -= v * (0.8 + d.s * 0.4) * dt; if (cold) { d.x += Math.sin(d.y + d.s * 9) * dt * 0.8; d.z += Math.cos(d.y * 0.8 + d.s * 7) * dt * 0.6; } else d.x += 2.4 * dt;
      const far = Math.abs(d.x - eye.x) > RAD || Math.abs(d.z - eye.z) > RAD || d.y < eye.y - HT || d.y > eye.y + HT, top = far ? 0 : this.world.topY(Math.floor(d.x), Math.floor(d.z)) + 1;
      if (far || d.y < top) {
        if (!far && !cold && Math.random() < 0.16 && Math.abs(top - eye.y) < 9) this.fx.spawn({ x: d.x, y: top + 0.05, z: d.z, vy: 1.6, vx: Math.random() - 0.5, vz: Math.random() - 0.5, tile: this.fx.rainTile, life: 0.22, size: 0.05, g: 12, hit: false });
        d.x = eye.x + (Math.random() * 2 - 1) * RAD; d.z = eye.z + (Math.random() * 2 - 1) * RAD; d.y = eye.y + (far && Math.random() < 0.7 ? Math.random() * 2 - 1 : 0.6 + Math.random() * 0.4) * HT;
        if (d.y < this.world.topY(Math.floor(d.x), Math.floor(d.z)) + 1) d.y = eye.y + HT * (0.7 + Math.random() * 0.3);
      }
      if (cold) { const o = i * 3; this.spos[o] = d.x; this.spos[o + 1] = d.y; this.spos[o + 2] = d.z; } else { const o = i * 6; this.pos[o] = d.x; this.pos[o + 1] = d.y; this.pos[o + 2] = d.z; this.pos[o + 3] = d.x - 0.07; this.pos[o + 4] = d.y + 0.75; this.pos[o + 5] = d.z; }
    }
    const m = cold ? this.snow : this.rain; if (n) { m.geometry.setDrawRange(0, cold ? n : n * 2); m.geometry.attributes.position.needsUpdate = true; }
    if (this.kind === 'storm' && this.wet > 0.6 && Math.random() < dt / 11) this.strike(eye);
    if (this.bolt.visible) { this.boltT -= dt; this.bolt.material.opacity = Math.max(0, this.boltT * 4); if (this.boltT <= 0) this.bolt.visible = false; }
  }
  strike(eye) {
    const a = Math.random() * 6.28, d = 45 + Math.random() * 90; let x = eye.x + Math.cos(a) * d, z = eye.z + Math.sin(a) * d, y = 126; const end = Math.max(40, this.world.topY(Math.floor(x), Math.floor(z))), p = [];
    while (y > end) { const nx = x + (Math.random() - 0.5) * 9, nz = z + (Math.random() - 0.5) * 9, ny = y - 5 - Math.random() * 7, w = 0.35; for (const [ax, az] of [[w, 0], [0, w]]) p.push(x - ax, y, z - az, x + ax, y, z + az, nx + ax, ny, nz + az, x - ax, y, z - az, nx + ax, ny, nz + az, nx - ax, ny, nz - az); x = nx; y = ny; z = nz; }
    this.bolt.geometry.dispose(); this.bolt.geometry = new THREE.BufferGeometry(); this.bolt.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); this.bolt.material.side = THREE.DoubleSide;
    this.bolt.visible = true; this.boltT = 0.35; this.sky.flash = 1; this.audio.thunder(d / 90);
  }
  serialize() { return { kind: this.kind, left: this.left, auto: this.auto, cloud: this.cloud, wet: this.wet }; }
  deserialize(d) { if (d && WEATHERS[d.kind]) Object.assign(this, d); }
}
