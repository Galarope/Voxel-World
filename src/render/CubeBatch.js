// Lot de petits cubes texturés dessinés en un seul appel (particules, blocs animés, aperçus…).
import * as THREE from 'three';
import { TILE_EMISSIVE, faceTile } from '../world/blocks.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();

export class CubeBatch {
  constructor(scene, cap, material, { shadow = false, order = 0 } = {}) {
    this.cap = cap; this.n = 0;
    const g = new THREE.BoxGeometry(1, 1, 1);
    this.tiles = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.light = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    g.setAttribute('aTiles', this.tiles); g.setAttribute('aLight', this.light);
    this.mesh = new THREE.InstancedMesh(g, material, cap); this.mesh.frustumCulled = false; this.mesh.castShadow = shadow; this.mesh.receiveShadow = true; this.mesh.renderOrder = order;
    for (const a of [this.tiles, this.light, this.mesh.instanceMatrix]) a.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mesh);
  }
  begin() { this.n = 0; }
  /** (x,y,z) = centre ; s = taille ; rx,ry : rotation ; sky/blk 0-1 ; flash : surbrillance ; a : opacité */
  add(x, y, z, sx, sy, sz, rx, ry, rz, t0, t1, t2, sky, blk, flash = 0, alpha = 1) {
    if (this.n >= this.cap) return;
    const i = this.n++, o = i * 4;
    if (rx || ry || rz) Q.setFromEuler(E.set(rx, ry, rz)); else Q.identity();
    M.compose(P.set(x, y, z), Q, S.set(sx, sy, sz)); this.mesh.instanceMatrix.array.set(M.elements, i * 16);
    const t = this.tiles.array, l = this.light.array;
    t[o] = t0; t[o + 1] = t1; t[o + 2] = t2; t[o + 3] = TILE_EMISSIVE[t1] / 255;
    l[o] = sky; l[o + 1] = blk; l[o + 2] = flash; l[o + 3] = alpha;
  }
  addVoxel(v, x, y, z, s, sky, blk, flash = 0, alpha = 1, rx = 0, ry = 0, rz = 0) {
    this.add(x, y, z, s, s, s, rx, ry, rz, faceTile(v, 0), faceTile(v, 3), faceTile(v, 1), sky, blk, flash, alpha);
  }
  end() {
    this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (!this.n) return;
    for (const [a, k] of [[this.tiles, 4], [this.light, 4], [this.mesh.instanceMatrix, 16]]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * k); a.needsUpdate = true; }
  }
}
