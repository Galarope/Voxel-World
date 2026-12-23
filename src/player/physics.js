// Collisions AABB contre voxels (+ boîtes dynamiques : plateformes mobiles)
import { SHAPE, REPLACE } from '../world/blocks.js';
import { microCollision } from '../world/micro.js';
import { hitBox } from '../world/models.js';
import { SHIFT } from '../world/constants.js';

const EPS = 1e-4;
export const dynamicBoxes = []; // [x0,y0,z0,x1,y1,z1] remplies chaque frame par les plateformes

export function gather(world, x0, y0, z0, x1, y1, z1) {
  const out = [];
  const X0 = Math.floor(x0), X1 = Math.floor(x1), Y0 = Math.floor(y0) - 1, Y1 = Math.floor(y1), Z0 = Math.floor(z0), Z1 = Math.floor(z1);
  for (let y = Y0 - 1; y <= Y1 + 1; y++) for (let z = Z0 - 1; z <= Z1 + 1; z++) for (let x = X0 - 1; x <= X1 + 1; x++) {
    if ((y < Y0 || y > Y1 || z < Z0 || z > Z1 || x < X0 || x > X1) && !SHIFT(world.get(x, y, z))) continue; // autour : seuls les objets décalés peuvent dépasser
    for (const b of world.collisionBoxes(x, y, z)) out.push([x + b[0], y + b[1], z + b[2], x + b[3], y + b[4], z + b[5]]);
  }
  for (const b of dynamicBoxes) if (b[0] < x1 && b[3] > x0 && b[1] < y1 && b[4] > y0 && b[2] < z1 && b[5] > z0) out.push(b);
  return out;
}
function clip(a, boxes, ax, d) { // déplacement possible de la boîte a le long de l'axe ax
  const u = (ax + 1) % 3, v = (ax + 2) % 3;
  for (const b of boxes) {
    if (a[u + 3] <= b[u] + EPS || a[u] >= b[u + 3] - EPS || a[v + 3] <= b[v] + EPS || a[v] >= b[v + 3] - EPS) continue;
    if (d > 0 && a[ax + 3] <= b[ax] + EPS) d = Math.min(d, b[ax] - a[ax + 3] - EPS / 2); else if (d < 0 && a[ax] >= b[ax + 3] - EPS) d = Math.max(d, b[ax + 3] - a[ax] + EPS / 2);
  }
  return d;
}
const shift = (a, ax, d) => { a[ax] += d; a[ax + 3] += d; };
export const aabb = (e) => [e.pos.x - e.hw, e.pos.y, e.pos.z - e.hw, e.pos.x + e.hw, e.pos.y + e.h, e.pos.z + e.hw];

/** Déplace l'entité { pos, vel, hw, h, step, onGround }. Retourne { x, y, z } : axes bloqués */
export function move(world, e, dx, dy, dz) {
  const a = aabb(e), st = e.step || 0;
  const boxes = gather(world, a[0] + Math.min(dx, 0) - 0.01, a[1] + Math.min(dy, 0) - 0.01, a[2] + Math.min(dz, 0) - 0.01, a[3] + Math.max(dx, 0) + 0.01, a[4] + Math.max(dy, st) + 0.01, a[5] + Math.max(dz, 0) + 0.01);
  const start = a.slice();
  const my = clip(a, boxes, 1, dy); shift(a, 1, my);
  const mx = clip(a, boxes, 0, dx); shift(a, 0, mx);
  const mz = clip(a, boxes, 2, dz); shift(a, 2, mz);
  let res = a, hx = mx !== dx, hz = mz !== dz; const ground = my !== dy && dy < 0;
  if (st && (hx || hz) && (ground || e.onGround)) { // montée automatique des petites marches
    const s = start.slice(), up = clip(s, boxes, 1, st); shift(s, 1, up);
    const sx = clip(s, boxes, 0, dx); shift(s, 0, sx); const sz = clip(s, boxes, 2, dz); shift(s, 2, sz);
    const dn = clip(s, boxes, 1, -up + Math.min(0, dy)); shift(s, 1, dn);
    if (sx * sx + sz * sz > mx * mx + mz * mz + 1e-6) { res = s; hx = sx !== dx; hz = sz !== dz; e.stepped = (e.stepped || 0) + s[1] - e.pos.y; }
  }
  e.pos.x = (res[0] + res[3]) / 2; e.pos.y = res[1]; e.pos.z = (res[2] + res[5]) / 2;
  return { x: hx, y: my !== dy, z: hz, ground: ground || (res !== a && dy <= 0) };
}
export function overlapsBlock(e, x, y, z, boxes) {
  const a = aabb(e);
  return boxes.some((b) => a[0] < x + b[3] - EPS && a[3] > x + b[0] + EPS && a[1] < y + b[4] - EPS && a[4] > y + b[1] + EPS && a[2] < z + b[5] - EPS && a[5] > z + b[2] + EPS);
}

export function rayBox(o, d, b) { // [t, axe, signe] ou null
  let t0 = 0, t1 = Infinity, ax = -1, sg = 0;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < b[i] || o[i] > b[i + 3]) return null; continue; }
    let a = (b[i] - o[i]) / d[i], c = (b[i + 3] - o[i]) / d[i], s = -1; if (a > c) { [a, c] = [c, a]; s = 1; }
    if (a > t0) { t0 = a; ax = i; sg = s; } t1 = Math.min(t1, c); if (t0 > t1) return null;
  }
  return [t0, ax, sg];
}
const FACES = { '1,1': 0, '1,-1': 1, '2,-1': 2, '0,1': 3, '2,1': 4, '0,-1': 5 };

/** Lancer de rayon voxel (DDA). Ignore l'air et l'eau. */
export function raycast(world, o, d, max, through = false) { // through : traverse aussi les herbes
  let x = Math.floor(o[0]), y = Math.floor(o[1]), z = Math.floor(o[2]);
  const s = d.map(Math.sign), td = d.map((v) => (v ? Math.abs(1 / v) : Infinity));
  const tm = [0, 1, 2].map((i) => (d[i] ? ((s[i] > 0 ? Math.floor(o[i]) + 1 : Math.floor(o[i])) - o[i]) / d[i] : Infinity));
  let t = 0, ax = -1, best = null; const seen = new Set();
  const near = () => { // objets décalés dont la case est voisine
    for (let b = y - 1; b <= y + 1; b++) for (let c = z - 1; c <= z + 1; c++) for (let a = x - 1; a <= x + 1; a++) {
      const v = world.get(a, b, c); if (!SHIFT(v) || (through && REPLACE[v & 255])) continue; const k = a + ',' + b + ',' + c; if (seen.has(k)) continue; seen.add(k);
      const h = hitBox(v, world.mask(a, b, c, v & 255)), r = rayBox(o, d, [a + h[0], b + h[1], c + h[2], a + h[3], b + h[4], c + h[5]]); if (r && r[1] >= 0 && r[0] <= max && (!best || r[0] < best.t)) { const n = [0, 0, 0]; n[r[1]] = r[2]; best = { x: a, y: b, z: c, v, n, face: FACES[r[1] + ',' + r[2]], t: r[0], point: { x: o[0] + d[0] * r[0], y: o[1] + d[1] * r[0], z: o[2] + d[2] * r[0] } }; }
    }
  };
  const pick = (r) => (best && best.t < r.t ? best : r);
  while (t <= max) {
    const v = world.get(x, y, z), sh = SHIFT(v) || (through && REPLACE[v & 255]) ? 0 : SHAPE[v & 255]; near();
    if (sh === 1 || sh === 2) {
      const h = hitBox(v, world.mask(x, y, z, v & 255)), r = rayBox(o, d, [x + h[0], y + h[1], z + h[2], x + h[3], y + h[4], z + h[5]]);
      if (r && r[0] <= max) {
        const a = r[1] < 0 ? Math.max(ax, 0) : r[1], sg = r[1] < 0 ? -s[a] || 1 : r[2], n = [0, 0, 0]; n[a] = sg;
        return pick({ x, y, z, v, n, face: FACES[a + ',' + sg], t: r[0], point: { x: o[0] + d[0] * r[0], y: o[1] + d[1] * r[0], z: o[2] + d[2] * r[0] } });
      }
    }
    if (sh === 4) { // la plus proche des boîtes du motif
      let r = null; for (const h of microCollision(v)) { const q = rayBox(o, d, [x + h[0], y + h[1], z + h[2], x + h[3], y + h[4], z + h[5]]); if (q && q[1] >= 0 && (!r || q[0] < r[0])) r = q; }
      if (r && r[0] <= max) { const n = [0, 0, 0]; n[r[1]] = r[2]; return pick({ x, y, z, v, n, face: FACES[r[1] + ',' + r[2]], t: r[0], point: { x: o[0] + d[0] * r[0], y: o[1] + d[1] * r[0], z: o[2] + d[2] * r[0] } }); }
    }
    ax = tm[0] < tm[1] ? (tm[0] < tm[2] ? 0 : 2) : tm[1] < tm[2] ? 1 : 2;
    t = tm[ax]; tm[ax] += td[ax]; if (ax === 0) x += s[0]; else if (ax === 1) y += s[1]; else z += s[2];
  }
  return best;
}
