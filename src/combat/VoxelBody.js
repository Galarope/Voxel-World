// Corps en voxels articulés : chaque partie (tête, bras…) est une petite grille que les coups creusent vraiment.
// Un modèle : { S, parts: [{ name, dim, pivot, at, parent, tile, glow, anchor, … }] } — voir foes.js.
// Repères : la grille est en voxels, l'avant est vers -z ; pivot = articulation, at = sa place dans le parent (en voxels du parent).
import * as THREE from 'three';
import { T } from '../world/blocks.js';
import { tileColors } from '../render/tiles.js';

export const CORE = 255; // lueur réservée au cœur : indestructible, il encaisse les coups critiques
const N6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const QUAD = [ // sommets de chaque face, dans l'ordre de N6
  [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
  [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
];
const cols = new Map();
export function tileColor(t) { let c = cols.get(t); if (!c) { c = new THREE.Color().setRGB(...(tileColors[t] || [1, 0, 1]), THREE.SRGBColorSpace); cols.set(t, c); } return c; }

/** paint(x,y,z) → 0, 'texture' ou ['texture', lueur 0-255] ; inner : [texture, lueur] de la matière cachée */
export function makePart(name, dim, pivot, at, paint, o = {}) {
  const [nx, ny, nz] = dim, n = nx * ny * nz, tile = new Uint8Array(n), glow = new Uint8Array(n);
  for (let y = 0, i = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++, i++) { const p = paint(x, y, z); if (!p) continue; if (typeof p === 'string') tile[i] = T(p) + 1; else { tile[i] = T(p[0]) + 1; glow[i] = p[1]; } }
  const part = { name, dim, pivot, at, parent: o.parent || null, tile, glow, need: o.need !== false, free: !!o.free };
  if (o.inner) { const t = T(o.inner[0]) + 1, hide = []; for (let i = 0; i < n; i++) if (tile[i] && glow[i] !== CORE && N6.every((d) => near(part, i, d) >= 0 && tile[near(part, i, d)])) hide.push(i); for (const i of hide) { tile[i] = t; glow[i] = o.inner[1]; } }
  // Voxels qui tiennent la partie à son articulation : le cœur s'il y en a un, sinon les plus proches du pivot
  let anchor = []; for (let i = 0; i < n; i++) if (glow[i] === CORE) anchor.push(i);
  part.trunk = anchor.length > 0; if (!anchor.length) { const d = []; for (let i = 0; i < n; i++) if (tile[i]) { const [x, y, z] = xyz(part, i); d.push([Math.hypot(x + 0.5 - pivot[0], y + 0.5 - pivot[1], z + 0.5 - pivot[2]), i]); } d.sort((a, b) => a[0] - b[0]); const lim = Math.max(1.9, d[0][0] + 0.8); anchor = d.filter((q) => q[0] <= lim).map((q) => q[1]); }
  part.anchor = anchor; part.count = tile.reduce((s, t) => s + (t ? 1 : 0), 0); part.box = boundsOf(part, tile); return part;
}
/** Boîte [x0,y0,z0,x1,y1,z1] des voxels présents, en voxels */
export function boundsOf(part, tile) { const b = [99, 99, 99, -99, -99, -99]; for (let i = 0; i < tile.length; i++) if (tile[i]) { const c = xyz(part, i); for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], c[k]); b[k + 3] = Math.max(b[k + 3], c[k] + 1); } } return b; }
/** Coins extrêmes d'une partie dans 26 directions, relatifs au pivot : de quoi poser au sol ce qu'il en reste sans relire tous ses voxels */
const DIRS = []; for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) if (x || y || z) DIRS.push([x, y, z]);
function corners(def, tile) {
  const [nx, , nz] = def.dim, q = def.pivot, best = new Float32Array(26).fill(-1e9), at = new Int32Array(26); for (let i = 0; i < tile.length; i++) if (tile[i]) { const x = i % nx, y = Math.floor(i / (nx * nz)), z = Math.floor(i / nx) % nz; for (let k = 0; k < 26; k++) { const d = DIRS[k], v = d[0] * x + d[1] * y + d[2] * z + (d[0] > 0) + (d[1] > 0) + (d[2] > 0); if (v > best[k]) { best[k] = v; at[k] = i; } } }
  return DIRS.flatMap((d, k) => xyz(def, at[k]).map((v, a) => v + (d[a] > 0 ? 1 : d[a] < 0 ? 0 : 0.5) - q[a]));
}
const xyz = ({ dim: [nx, , nz] }, i) => [i % nx, Math.floor(i / (nx * nz)), Math.floor(i / nx) % nz];
function near(p, i, d) { const [x, y, z] = xyz(p, i), X = x + d[0], Y = y + d[1], Z = z + d[2], [nx, ny, nz] = p.dim; return X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz ? -1 : X + Z * nx + Y * nx * nz; }

export function gridGeometry(part, tile, glow, S) {
  const pos = [], nor = [], col = [], glo = [], idx = [], [px, py, pz] = part.pivot; let n = 0;
  for (let i = 0; i < tile.length; i++) {
    if (!tile[i]) continue; const [x, y, z] = xyz(part, i), c = tileColor(tile[i] - 1), k = 0.93 + ((Math.imul(i + 7, 2654435761) >>> 24) / 255) * 0.14;
    for (let f = 0; f < 6; f++) {
      const j = near(part, i, N6[f]); if (j >= 0 && tile[j]) continue;
      for (const q of QUAD[f]) { pos.push((x + q[0] - px) * S, (y + q[1] - py) * S, (z + q[2] - pz) * S); nor.push(...N6[f]); col.push(c.r * k, c.g * k, c.b * k); glo.push(glow[i] / 255); }
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4;
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aGlow', new THREE.Float32BufferAttribute(glo, 1)); g.setIndex(idx);
  g.computeBoundingSphere(); return g;
}
/** Lambert + lueur par voxel (cœur, yeux, entrailles), lumière des blocs et éclair blanc quand on touche */
export function bodyMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true }), u = (m.userData.u = { uLit: { value: new THREE.Vector3() }, uFlash: { value: new THREE.Color(0, 0, 0) } });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'attribute float aGlow; varying float vGlow;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    s.fragmentShader = 'uniform vec3 uLit, uFlash; varying float vGlow;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * (vGlow * 1.5 + uLit) + uFlash;');
  };
  m.customProgramCacheKey = () => 'voxelbody'; return m;
}
// Les matériaux se recyclent : en détruire un ferait recompiler le shader au prochain ennemi (à-coup visible)
const pool = [];
export function takeMaterial() { const m = pool.pop() || bodyMaterial(), u = m.userData.u; m.color.setScalar(1); m.opacity = 1; u.uLit.value.set(0, 0, 0); u.uFlash.value.setRGB(0, 0, 0); return m; }
export const giveMaterial = (m) => { pool.push(m); };

const M = new THREE.Matrix4(), R0 = new THREE.Matrix4(), O = new THREE.Vector3(), D = new THREE.Vector3(), W = new THREE.Vector3();
export class VoxelBody {
  constructor(model, mat) {
    this.model = model; this.S = model.S; this.root = new THREE.Group(); this.total = this.left = 0; this.by = {};
    model.geos ??= model.parts.map((p) => gridGeometry(p, p.tile, p.glow, model.S)); // partagées tant que le corps est intact
    this.parts = model.parts.map((def, i) => {
      const mesh = new THREE.Mesh(model.geos[i], mat); mesh.castShadow = mesh.receiveShadow = true; const p = { def, mesh, tile: def.tile, box: def.box, own: false, alive: true, n: def.count, kids: [] };
      const up = def.parent && this.by[def.parent]; if (up) { up.kids.push(p); up.mesh.add(mesh); def.hold ??= 1.3 + Math.min(...Array.from(up.def.tile, (t, i) => { if (!t) return 99; const c = xyz(up.def, i); return Math.hypot(...c.map((v, k) => v + 0.5 - def.at[k])); })); const q = up.def.pivot; mesh.position.set(...def.at.map((v, k) => (v - q[k]) * model.S)); } else { this.root.add(mesh); mesh.position.set(...def.at.map((v) => v * model.S)); }
      this.by[def.name] = p; this.total += p.n; this.left += p.n; return p;
    });
  }
  dispose() { for (const p of this.parts) if (p.own) p.mesh.geometry.dispose(); }
  /** La partie sert-elle encore ? (un bras tranché au coude ne frappe plus) */
  has(name, part = 0.4) { const p = this.by[name]; return !!p?.alive && p.n >= p.def.count * part; }
  /** Point du monde → grille de la partie */
  toGrid(p, v) { M.copy(p.mesh.matrixWorld).invert(); O.set(v[0], v[1], v[2]).applyMatrix4(M).divideScalar(this.S); return [O.x + p.def.pivot[0], O.y + p.def.pivot[1], O.z + p.def.pivot[2]]; }
  world(p, i) { const [x, y, z] = xyz(p.def, i), q = p.def.pivot; W.set((x + 0.5 - q[0]) * this.S, (y + 0.5 - q[1]) * this.S, (z + 0.5 - q[2]) * this.S).applyMatrix4(p.mesh.matrixWorld); return [W.x, W.y, W.z]; }
  isCore(p, i) { return p.def.glow[i] === CORE; }

  /** Premier voxel touché → { t, part, i, core, point } */
  raycast(o, d, max) {
    let best = null;
    for (const p of this.parts) {
      if (!p.alive) continue; const a = this.toGrid(p, o); D.set(d[0], d[1], d[2]).transformDirection(M); const k = 1 / (this.S * p.mesh.matrixWorld.getMaxScaleOnAxis()), v = [D.x * k, D.y * k, D.z * k], dim = p.def.dim;
      let t0 = 0, t1 = best ? best.t : max; for (let i = 0; i < 3 && t0 <= t1; i++) { if (Math.abs(v[i]) < 1e-9) { if (a[i] < 0 || a[i] > dim[i]) t1 = -1; continue; } let q = -a[i] / v[i], r = (dim[i] - a[i]) / v[i]; if (q > r) [q, r] = [r, q]; t0 = Math.max(t0, q); t1 = Math.min(t1, r); }
      if (t0 > t1) continue; let t = t0 + 1e-5; const c = [0, 1, 2].map((i) => Math.max(0, Math.min(dim[i] - 1, Math.floor(a[i] + v[i] * t)))), st = v.map(Math.sign), dt = v.map((q) => (q ? Math.abs(1 / q) : Infinity)), tm = [0, 1, 2].map((i) => (v[i] ? (c[i] + (st[i] > 0 ? 1 : 0) - a[i]) / v[i] : Infinity));
      while (t <= t1 + 1e-6) { const i = c[0] + c[2] * dim[0] + c[1] * dim[0] * dim[2]; if (p.tile[i]) { best = { t, part: p, i, core: this.isCore(p, i), point: [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t] }; break; } const x = tm[0] < tm[1] ? (tm[0] < tm[2] ? 0 : 2) : tm[1] < tm[2] ? 1 : 2; t = tm[x]; tm[x] += dt[x]; c[x] += st[x]; if (c[x] < 0 || c[x] >= dim[x]) break; }
    }
    return best;
  }
  /** Voxel le plus proche du regard, pour les coups qui passent à côté de peu */
  closest(o, d, max, wide) {
    let best = null, bs = Infinity;
    for (const p of this.parts) if (p.alive) for (let i = 0; i < p.tile.length; i++) {
      if (!p.tile[i]) continue; const w = this.world(p, i), r = [w[0] - o[0], w[1] - o[1], w[2] - o[2]], t = r[0] * d[0] + r[1] * d[1] + r[2] * d[2]; if (t < 0 || t > max) continue;
      const e = Math.hypot(r[0] - d[0] * t, r[1] - d[1] * t, r[2] - d[2] * t), s = e + t * 0.25; if (e <= wide && s < bs) { bs = s; best = { t, part: p, i, core: false, point: w }; }
    }
    return best;
  }
  /** Creuse n voxels autour d'un point. shape : { axes: [[direction, demi-longueur en mètres] ×3] } — la forme du coup.
   *  → { voxels: [{ p: position, t: texture, g: lueur, c: true si dans un morceau }], lost: [noms des parties arrachées], chunks: [morceaux entiers qui tombent] } */
  carve(point, axes, n, tough = 1, skull = 0) { // tough > 1 : les articulations résistent (premier coup sur un ennemi en forme) ; skull : part de la tête qui tient, quoi qu'il arrive
    let list = [];
    for (const p of this.parts) {
      if (!p.alive) continue; const c = this.toGrid(p, point), ax = axes.map(([v, r]) => { D.set(v[0], v[1], v[2]).transformDirection(M); return [D.x, D.y, D.z, this.S / r]; });
      for (let i = 0; i < p.tile.length; i++) { if (!p.tile[i] || this.isCore(p, i)) continue; const [x, y, z] = xyz(p.def, i), a = x + 0.5 - c[0], b = y + 0.5 - c[1], e = z + 0.5 - c[2]; let s = 0; for (const q of ax) s += ((a * q[0] + b * q[1] + e * q[2]) * q[3]) ** 2; list.push([s, p, i]); } if (tough > 1) { const a = new Set(p.def.anchor); for (let k = list.length - 1; k >= 0 && list[k][1] === p; k--) if (a.has(list[k][2])) list[k][0] *= tough; }
    }
    list.sort((a, b) => a[0] - b[0]); const top = skull ? this.by.head : null; if (top?.alive) { const neck = new Set(top.def.anchor); let spare = Math.max(0, top.n - Math.ceil(top.def.count * skull)); list = list.filter(([, p, i]) => p !== top || (!neck.has(i) && spare-- > 0)); }
    return this.remove(list.slice(0, n).map(([, p, i]) => [p, i]), tough > 1, top);
  }
  remove(cells, firm, top) { // firm : les membres restent attachés ; top : celui-ci aussi
    const out = [], lost = [], chunks = [], touched = new Set(), pop = (p, i, c) => { out.push({ p: this.world(p, i), t: p.tile[i] - 1, g: p.def.glow[i], c }); p.tile[i] = 0; p.n--; this.left--; };
    const part = (p, cells) => { const big = cells.length > 7; if (big) chunks.push(this.chunk(p, cells)); for (const i of cells) pop(p, i, big); };
    for (const [p, i] of cells) { if (!p.own) { p.tile = p.tile.slice(); } touched.add(p); if (p.tile[i]) pop(p, i); if (!p.own) { p.own = true; p.fresh = true; } }
    const drop = (p) => { if (!p.alive) return; for (const k of p.kids) drop(k); if (!p.own) { p.own = p.fresh = true; p.tile = p.tile.slice(); } const c = []; for (let i = 0; i < p.tile.length; i++) if (p.tile[i]) c.push(i); part(p, c); p.alive = false; p.mesh.visible = false; lost.push(p.def.name); touched.delete(p); };
    for (const p of [...touched]) { // ce qui n'est plus relié à l'articulation tombe
      if (!p.alive) continue; const seen = new Uint8Array(p.tile.length), q = p.def.anchor.filter((i) => p.tile[i]); if (!q.length) { drop(p); continue; } for (const i of q) seen[i] = 1;
      for (let h = 0; h < q.length; h++) for (const d of N6) { const j = near(p.def, q[h], d); if (j >= 0 && p.tile[j] && !seen[j]) { seen[j] = 1; q.push(j); } }
      for (let i = 0; i < p.tile.length; i++) if (p.tile[i] && !seen[i]) { // un gros morceau du tronc tient encore, un éclat tombe
        const c = [i]; seen[i] = 1; for (let h = 0; h < c.length; h++) for (const d of N6) { const j = near(p.def, c[h], d); if (j >= 0 && p.tile[j] && !seen[j]) { seen[j] = 1; c.push(j); } } if ((p.def.parent && !firm && p !== top) || !p.def.trunk || c.length < p.def.count * 0.15) part(p, c);
      }
      for (const k of p.kids) if (k.alive && k.def.need && !firm && k !== top) { const [x, y, z] = k.def.at; let hold = false; for (let i = 0; i < p.tile.length && !hold; i++) if (p.tile[i]) { const c = xyz(p.def, i); hold = Math.hypot(c[0] + 0.5 - x, c[1] + 0.5 - y, c[2] + 0.5 - z) < k.def.hold; } if (!hold) drop(k); }
    }
    for (const p of touched) if (p.alive) { p.box = boundsOf(p.def, p.tile); p.tips = null; const g = gridGeometry(p.def, p.tile, p.def.glow, this.S); if (!p.fresh) p.mesh.geometry.dispose(); p.fresh = false; p.mesh.geometry = g; }
    return { voxels: out, lost, chunks };
  }
  /** Corps remis à neuf : toutes les parties, tous les voxels */
  restore() { this.parts.forEach((p, i) => { if (p.own) p.mesh.geometry.dispose(); Object.assign(p, { tile: p.def.tile, box: p.def.box, own: false, fresh: false, alive: true, n: p.def.count, tips: null }); p.mesh.geometry = this.model.geos[i]; p.mesh.visible = true; }); this.left = this.total; }
  /** Morceau détaché : ses voxels dans une grille à lui, et sa place dans le monde */
  chunk(p, cells) { const tile = new Uint8Array(p.tile.length); for (const i of cells) tile[i] = p.tile[i]; return { def: p.def, name: p.def.name, tile, n: cells.length, S: this.S, box: boundsOf(p.def, tile), matrix: p.mesh.matrixWorld.clone() }; }
  /** n voxels de surface au hasard (désagrégation au soleil) */
  crumble(n) { const c = []; for (let k = 0; k < n * 6 && c.length < n; k++) { const p = this.parts[(Math.random() * this.parts.length) | 0]; if (!p.alive) continue; const i = (Math.random() * p.tile.length) | 0; if (p.tile[i] && !this.isCore(p, i)) c.push([p, i]); } return this.remove(c); }
  /** Mort : chaque partie encore entière devient un morceau qui tombe, le reste part en éclats */
  collapse(keep = 1) { const chunks = [], voxels = []; for (const p of this.parts) { if (!p.alive) continue; const c = []; for (let i = 0; i < p.tile.length; i++) if (p.tile[i]) c.push(i); if (c.length > 7 && Math.random() < keep) chunks.push(this.chunk(p, c)); else for (const i of c) voxels.push({ p: this.world(p, i), t: p.tile[i] - 1, g: p.def.glow[i] }); } return { chunks, voxels }; }
  /** Point le plus bas et le plus haut du corps une fois tourné (pitch, roll), articulations comprises : c'est là qu'il touche le sol */
  extent(q) {
    let lo = Infinity, hi = -Infinity; R0.makeRotationFromQuaternion(q);
    for (const p of this.parts) { // les parents précèdent toujours leurs enfants
      if (!p.alive) continue; const m = p.mesh; m.updateMatrix(); const up = p.def.parent && this.by[p.def.parent]; p.rel ??= new THREE.Matrix4(); p.rel.multiplyMatrices(up ? up.rel : R0, m.matrix); if (p.def.free) continue;
      const e = p.rel.elements, S = this.S, t = p.tips ??= p.tile === p.def.tile ? (p.def.tips ??= corners(p.def, p.tile)) : corners(p.def, p.tile); for (let k = 0; k < t.length; k += 3) { const y = e[13] + (e[1] * t[k] + e[5] * t[k + 1] + e[9] * t[k + 2]) * S; if (y < lo) lo = y; if (y > hi) hi = y; }
    }
    return [lo, hi];
  }
  /** Hauteur du centre de gravité, debout */
  get center() { let y = 0, n = 0; for (const p of this.parts) if (p.alive) { const m = p.def.parent ? this.by[p.def.parent].def : null, at = m ? p.def.at[1] - m.pivot[1] + m.at[1] : p.def.at[1]; y += (at + (p.box[1] + p.box[4]) / 2 - p.def.pivot[1]) * p.n; n += p.n; } return n ? y / n * this.S : 0; }
  /** Tout ce qui reste, voxel par voxel */
  shatter() { const out = []; for (const p of this.parts) if (p.alive) for (let i = 0; i < p.tile.length; i++) if (p.tile[i]) out.push({ p: this.world(p, i), t: p.tile[i] - 1, g: p.def.glow[i] }); return out; }
}
