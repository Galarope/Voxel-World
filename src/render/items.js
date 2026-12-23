// Géométries de blocs isolés, icônes d'inventaire (l'objet tenu en main : Hand.js).
import * as THREE from 'three';
import { meshSingle } from '../world/mesher.js';
import { toGeometry } from './ChunkView.js';
import { mats } from './materials.js';
import { BLOCKS } from '../world/blocks.js';
import { V } from '../world/constants.js';
import { weaponIcons } from '../combat/weapons.js';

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
