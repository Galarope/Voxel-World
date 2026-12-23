// Pont entre les données de mesh (tableaux typés) et Three.js
import * as THREE from 'three';
import { mats } from './materials.js';

const MAXQ = 1 << 18;
const quadIndex = (() => {
  const a = new Uint32Array(MAXQ * 6);
  for (let i = 0, v = 0; i < a.length; i += 6, v += 4) { a[i] = v; a[i + 1] = v + 1; a[i + 2] = v + 2; a[i + 3] = v; a[i + 4] = v + 2; a[i + 5] = v + 3; }
  return new THREE.BufferAttribute(a, 1);
})();

export function toGeometry(m) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.pos, 4));
  g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 4, true));
  g.setAttribute('aData', new THREE.BufferAttribute(m.dat, 4));
  g.setAttribute('aLight', new THREE.BufferAttribute(m.lit, 4, true));
  g.setIndex(quadIndex); g.setDrawRange(0, Math.min(MAXQ, m.n / 4) * 6);
  return g;
}
export function freeGeometry(g) { g.setIndex(null); g.dispose(); } // l'index est partagé : ne pas le libérer

export class ChunkView {
  constructor(scene) { this.group = new THREE.Group(); scene.add(this.group); this.count = 0; }
  apply(c, data) {
    if (!c.view) { c.view = {}; this.count++; }
    for (const k of ['opaque', 'glass', 'water']) {
      const m = data[k]; let mesh = c.view[k];
      if (mesh) { freeGeometry(mesh.geometry); if (!m) { this.group.remove(mesh); c.view[k] = null; continue; } }
      if (!m) continue;
      const g = toGeometry(m), h = (c.maxY + 2) * 8;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(128, h, 128), Math.hypot(128, h, 128) + 16);
      if (mesh) { mesh.geometry = g; continue; }
      mesh = c.view[k] = new THREE.Mesh(g, mats[k]);
      mesh.position.set(c.cx * 16, 0, c.cz * 16); mesh.scale.setScalar(1 / 16); mesh.updateMatrix(); mesh.updateMatrixWorld(true); mesh.matrixAutoUpdate = false;
      mesh.castShadow = k === 'opaque'; mesh.receiveShadow = true; mesh.renderOrder = k === 'water' ? 1 : k === 'glass' ? 2 : 0;
      mesh.layers.set(k === 'opaque' ? 0 : 1); this.group.add(mesh);
    }
  }
  remove(c) {
    if (!c.view) return; this.count--;
    for (const k in c.view) if (c.view[k]) { freeGeometry(c.view[k].geometry); this.group.remove(c.view[k]); }
    c.view = null;
  }
}
