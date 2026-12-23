// Géométries de blocs isolés, icônes d'inventaire et bloc tenu en main.
import * as THREE from 'three';
import { meshSingle } from '../world/mesher.js';
import { toGeometry } from './ChunkView.js';
import { mats, uniforms } from './materials.js';
import { BLOCKS, EMIT } from '../world/blocks.js';
import { V } from '../world/constants.js';
import { weaponGeometry, weaponIcons } from '../combat/weapons.js';

const geos = new Map();
export function displayVoxel(id) { // orientation la plus flatteuse pour l'affichage
  const o = BLOCKS[id].orient;
  return V(id, o === 'attach' ? 1 : o === 'stairs' ? 3 : o === 'dir6' ? 4 : o === 'h6' ? 4 : o === 'h4' || o === 'door' ? 2 : o === 'wall' ? 2 : 0);
}
export function itemGeometry(v) {
  let g = geos.get(v);
  if (!g) { g = toGeometry(meshSingle(v)); g.translate = null; geos.set(v, g); }
  return g;
}
export function itemMesh(v, mat) { const m = new THREE.Mesh(itemGeometry(v), mat), g = new THREE.Group(); m.scale.setScalar(1 / 16); m.position.set(-0.5, -0.5, -0.5); m.frustumCulled = false; g.add(m); return g; }

export function makeIcons(renderer) {
  const S = 96, scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-0.86, 0.86, 0.86, -0.86, 0.1, 10), icons = {};
  cam.position.set(2, 1.72, 2.6); cam.lookAt(0, 0, 0);
  const d = new THREE.DirectionalLight(0xfff4e0, 3.2); d.position.set(1, 2.4, 2.2); scene.add(d, new THREE.HemisphereLight(0xffffff, 0xc8b8d8, 2.3));
  const size = renderer.getSize(new THREE.Vector2()), pr = renderer.getPixelRatio(), out = document.createElement('canvas'); out.width = out.height = S; const cx = out.getContext('2d');
  renderer.setPixelRatio(1); renderer.setSize(S, S, false); renderer.setClearColor(0, 0);
  for (const b of BLOCKS) {
    if (!b || !b.id || b.key === 'micro') continue;
    let g = itemMesh(displayVoxel(b.id), mats.icon);
    if (b.plant || b.key === 'torch' || b.key === 'crystal_small') { g.scale.setScalar(1.35); g.position.y = 0.12; }
    if (b.item) { g.scale.setScalar(1.2); g.rotation.z = b.key === 'arrow' ? -0.7 : 0; }
    if (b.key === 'plate' || b.key === 'button' || b.key === 'lever') { g.scale.setScalar(1.25); g.position.y = 0.32; }
    if (b.key === 'water') { mats.icon.color.set('#3fb0d8'); } else mats.icon.color.set('#ffffff');
    scene.add(g); renderer.clear(); renderer.render(scene, cam); cx.clearRect(0, 0, S, S); cx.drawImage(renderer.domElement, 0, 0); icons[b.id] = out.toDataURL(); scene.remove(g);
  }
  Object.assign(icons, weaponIcons(renderer, scene, cam, new THREE.MeshLambertMaterial({ vertexColors: true }), () => { cx.clearRect(0, 0, S, S); cx.drawImage(renderer.domElement, 0, 0); return out.toDataURL(); }));
  mats.icon.color.set('#ffffff'); renderer.setPixelRatio(pr); renderer.setSize(size.x, size.y, false);
  return icons;
}

// Poses des armes : [temps 0-1, x, y, z, rx, ry, rz] — interpolées pendant l'attaque
const REST = { sword: [-0.02, 0.02, 0, -0.42, 0.25, -0.12], hammer: [-0.04, -0.06, 0, -0.35, 0.2, -0.16], bow: [-0.22, 0.12, -0.28, 0.02, 0.2, -0.24], pick: [-0.02, -0.06, 0, -0.3, 0, -0.1] };
const MOVES = {
  sword: [[0.16, 0.16, 0.16, 0, -0.1, 0, -0.85], [0.42, -0.66, 0.06, -0.3, -1.45, 0.3, 1.15], [0.55, -0.72, -0.06, -0.2, -1.5, 0.3, 1.4]],
  swordB: [[0.16, -0.75, 0.1, -0.1, -0.5, 0, 1.2], [0.42, 0.02, 0.16, -0.34, -1.4, -0.2, -0.9], [0.55, 0.12, 0.05, -0.2, -1.35, -0.2, -1.1]],
  spin: [[0.12, 0.2, 0.05, 0.1, -1.2, -0.9, -1.2], [0.6, -1.1, 0.1, -0.35, -1.5, 1.2, 1.5], [0.72, -1.2, 0, 0, -1.4, 1.6, 1.5]],
  hammer: [[0.16, -0.05, 0.42, 0.18, 0.55, 0.1, -0.1], [0.25, -0.42, -0.02, -0.42, -1.75, 0.15, 0.12], [0.42, -0.42, -0.1, -0.4, -1.85, 0.15, 0.12]],
  pick: [[0.3, -0.02, 0.2, 0.1, 0.35, 0, -0.06], [0.55, -0.2, 0, -0.28, -1.15, 0, 0.08], [0.68, -0.2, -0.02, -0.26, -1.2, 0, 0.08]],
  bow: [[0.25, -0.24, 0.15, -0.2, 0.12, 0.2, -0.2]],
};
const ease = (t) => t * t * (3 - 2 * t);
function posed(rest, keys, t) { let t0 = 0, a = rest; for (const [t1, ...b] of [...keys, [1, ...rest]]) { if (t <= t1) { const k = ease((t - t0) / (t1 - t0)); return a.map((v, i) => v + (b[i] - v) * k); } t0 = t1; a = b; } return rest; }

export class Hand {
  constructor() {
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(55, 1, 0.05, 10);
    this.sun = new THREE.DirectionalLight(); this.hemi = new THREE.HemisphereLight(); this.scene.add(this.sun, this.sun.target, this.hemi);
    this.root = new THREE.Group(); this.scene.add(this.root); this.item = null; this.id = -1; this.swing = 1; this.equip = 1; this.t = 0;
    const skin = new THREE.MeshLambertMaterial({ color: '#f2c29b' }), sleeve = new THREE.MeshLambertMaterial({ color: '#e8604c' });
    this.arm = new THREE.Group(); const h = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.24), skin), s = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 0.5), sleeve); s.position.z = 0.36; this.arm.add(h, s); this.root.add(this.arm); this.armMats = [skin, sleeve];
    this.steel = new THREE.MeshLambertMaterial({ vertexColors: true }); this.act = null; this.at = 1;
    // Corde de l'arc et flèche encochée
    const line = new THREE.MeshLambertMaterial({ color: '#f4efe2' }); this.string = [0, 1].map(() => new THREE.Mesh(new THREE.BoxGeometry(0.012, 1, 0.012), line)); this.nocked = new THREE.Mesh(weaponGeometry('arrow'), this.steel); this.armMats.push(line);
  }
  get armed() { return typeof this.id === 'string'; }
  attack(key, dur, flip) { this.act = MOVES[key === 'sword' && flip < 0 ? 'swordB' : key]; this.at = 0; this.dur = Math.max(0.3, dur * (key === 'hammer' ? 1 : 1.05)); this.swing = 1; }
  makeWeapon() { const [, key, t] = this.id.split(':'), g = new THREE.Group(), m = new THREE.Mesh(weaponGeometry(key, +t), this.steel); m.frustumCulled = false; if (key === 'pick') m.rotation.y = 0.55; g.add(m); if (key === 'bow') g.add(...this.string, this.nocked); g.userData.weapon = key; return g; }
  poseWeapon(dt, draw, light) {
    const key = this.item.userData.weapon, rest = REST[key]; this.at = Math.min(1, this.at + dt / (this.dur || 0.4)); let p = this.at < 1 && this.act ? posed(rest, this.act, this.at) : rest; if (key === 'bow' && draw > 0) p = p.map((v, i) => v + ([-0.36, 0.2, -0.22, 0.02, 0.12, -0.2][i] - v) * Math.min(1, draw * 2.5));
    this.item.scale.setScalar(key === 'bow' ? 0.78 : key === 'hammer' || key === 'pick' ? 0.88 : 0.95); this.item.position.set(p[0], p[1], p[2]); this.item.rotation.set(p[3], p[4], p[5]); this.arm.scale.setScalar(0.82); this.arm.position.set(p[0] + 0.03, p[1] - (key === 'bow' ? 0.02 : 0.05), p[2] + 0.1); this.arm.rotation.set(0.35 + p[3] * 0.25, 0.25, 0);
    if (key === 'bow') { const S = 0.034, top = 15 * S, z0 = 8 * S, z1 = z0 + 0.3 * draw; this.string.forEach((s, i) => { const y = i ? -top : top, L = Math.hypot(top, z1 - z0); s.scale.y = L; s.position.set(0, y / 2, (z0 + z1) / 2); s.rotation.x = Math.atan2(z1 - z0, -y) + (y > 0 ? Math.PI : 0); }); this.nocked.visible = draw > 0; this.nocked.position.set(0, 0, z1 - 26 * S * 0.98); }
    const bl = light[1] ** 1.9, k = 0.06 + bl * 0.55; this.steel.emissive.setRGB(k, k * 0.75, k * 0.5).multiplyScalar(0.5);
  }
  setItem(id) { if (id === this.id) return; this.id = id; this.equip = 0; this.pending = true; }
  hit() { if (typeof this.id === 'string' && this.id.startsWith('w:pick')) { if (this.at >= 1) this.attack('pick', 0.36); } else if (this.swing > 0.55) this.swing = 0; }
  update(dt, player, light, sky, aspect, draw = 0) {
    this.t += dt; this.swing = Math.min(1, this.swing + dt * 4.2); this.equip = Math.min(1, this.equip + dt * 5);
    if (this.pending && this.equip > 0.4 || this.pending && !this.item) { this.pending = false; if (this.item) this.root.remove(this.item); this.item = this.armed ? this.makeWeapon() : this.id ? itemMesh(displayVoxel(this.id), mats.hand) : null; if (this.item) this.root.add(this.item); }
    const eq = 1 - Math.sin(this.equip * Math.PI), dip = this.equip < 1 ? 1 - eq : 0, sw = Math.sin(Math.min(1, this.swing) * Math.PI), sw2 = Math.sin(Math.sqrt(this.swing) * Math.PI), b = player.bob, amp = player.bobAmp;
    const x = 0.72 + Math.cos(b) * 0.022 * amp, y = -0.52 - Math.abs(Math.sin(b)) * 0.035 * amp - dip * 0.45 + Math.sin(this.t * 1.6) * 0.005 - player.vyS * 0.008, z = -1.15;
    this.root.position.set(x - sw2 * 0.28, y + sw * 0.16, z - sw * 0.22); this.root.rotation.set(-sw * 0.75, sw2 * 0.35, 0);
    const armed = this.item?.userData.weapon; if (armed && this.act && this.at < 1) { this.root.position.set(x, y, z); this.root.rotation.set(0, 0, 0); }
    if (this.item && !armed && this.id > 0) { const p = BLOCKS[this.id].plant || this.id === 41; this.item.scale.setScalar(p ? 0.5 : 0.31); this.item.rotation.set(0.06, -0.72, 0); this.item.position.set(0, p ? 0.1 : 0.04, 0); }
    this.arm.position.set(0.1, this.item ? -0.24 : -0.08, this.item ? 0.12 : 0); this.arm.rotation.set(0.35, 0.25, 0); this.arm.scale.setScalar(1); if (armed) this.poseWeapon(dt, draw, light);
    const lum = Math.max(light[0] * light[0], 0.03), bl = light[1] ** 1.9; mats.hand.userData.lightOverride.value.set(light[0], Math.max(light[1], EMIT[this.id] ? 0.7 : 0));
    this.armMats.forEach((m) => { m.emissive.copy(m.color).multiplyScalar(bl * 0.8); });
    this.sun.color.copy(sky.sun.color); this.sun.intensity = sky.sun.intensity * light[0] * 0.85; this.hemi.color.copy(sky.hemi.color); this.hemi.groundColor.copy(sky.hemi.groundColor); this.hemi.intensity = sky.hemi.intensity * (0.12 + lum * 0.88);
    // Le soleil est exprimé dans le repère de la caméra
    this.sun.position.copy(sky.dir).multiplyScalar(sky.dir.y > -0.06 ? 1 : -1).applyQuaternion(player.camera.quaternion.clone().invert()); 
    if (this.cam.aspect !== aspect) { this.cam.aspect = aspect; this.cam.updateProjectionMatrix(); }
    // Bloc lumineux en main : vraie lumière qui suit le joueur
    const e = this.id > 0 ? EMIT[this.id] : 0, C = uniforms.uPtCol.value[1]; if (e) { const f = 0.055 * e * (1 + Math.sin(this.t * 9) * 0.03); C.setRGB(1.5 * f, 1.0 * f, 0.55 * f); if (this.id === 26 || this.id === 109 || this.id === 105) C.setRGB(0.5 * f, 1.2 * f, 1.4 * f); } else C.setRGB(0, 0, 0);
    const p = player.camera.position; uniforms.uPtPos.value[1].set(p.x, p.y - 0.2, p.z, 13);
  }
}
