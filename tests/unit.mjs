// Tests hors navigateur : génération, meshing, lumière, rotation.  (npm test)
import assert from 'node:assert/strict';
import { Generator, initialLight, BIOMES } from '../src/world/generator.js';
import { meshChunk, meshSingle } from '../src/world/mesher.js';
import { BLOCKS, B, TILE_NAMES } from '../src/world/blocks.js';
import { rotateVoxel, boxes, hitBox, collision } from '../src/world/models.js';
import { CS, CH, idx, SHIFT, offset, withShift } from '../src/world/constants.js';
import * as M from '../src/world/micro.js';
import { LightEngine } from '../src/world/LightEngine.js';

const g = new Generator(1234), t0 = performance.now(), biomes = {};
const chunks = new Map(); let n = 0;
for (let z = -3; z <= 3; z++) for (let x = -3; x <= 3; x++) { const r = g.generate(x, z); let i = r.blocks.length - 1; while (!r.blocks[i]) i--; chunks.set(x + ',' + z, { cx: x, cz: z, ...r, maxY: i >> 8 }); n++; }
console.log(`génération : ${((performance.now() - t0) / n).toFixed(1)} ms/chunk`);
const again = new Generator(1234).generate(1, 1); assert.deepEqual(again.blocks, chunks.get('1,1').blocks, 'déterministe');
for (let i = 0; i < 40000; i++) { const b = g.column((Math.random() - 0.5) * 8000 | 0, (Math.random() - 0.5) * 8000 | 0).biome; biomes[b] = (biomes[b] || 0) + 1; }
console.log('biomes', biomes); for (const b in BIOMES) assert.ok(biomes[b] > 40, 'biome rare : ' + b);

const world = { chunk: (x, z) => chunks.get(x + ',' + z), chunkAt: (x, z) => chunks.get((x >> 4) + ',' + (z >> 4)), lightDirty() {} };
const L = new LightEngine(world); for (const c of chunks.values()) L.stitch(c);
const snap = () => [...chunks.values()].map((c) => c.light.slice()), before = snap();
// Poser puis retirer une lampe, un toit et creuser doit rendre exactement la lumière initiale
const set = (x, y, z, v) => { const c = world.chunkAt(x, z), i = idx(x & 15, y, z & 15), o = c.blocks[i]; c.blocks[i] = v; L.mark(x, y, z); return o; };
const undo = []; const doSet = (x, y, z, v) => undo.push([x, y, z, set(x, y, z, v)]);
for (let i = 0; i < 300; i++) { doSet((Math.random() * 30 - 15) | 0, 1 + (Math.random() * 80 | 0), (Math.random() * 30 - 15) | 0, [0, B.lamp, B.stone, B.glass, B.leaves_oak, B.water][i % 6]); if (i % 7 === 0) L.flush(); }
for (let x = -8; x < 8; x++) for (let z = -8; z < 8; z++) doSet(x, 100, z, B.stone);
L.flush(); for (const u of undo.reverse()) set(...u); L.flush();
const after = snap(); let bad = 0; before.forEach((a, k) => a.forEach((v, i) => { if (v !== after[k][i]) bad++; })); assert.equal(bad, 0, 'lumière réversible');

const P = 18, PP = P * P, c = chunks.get('0,0'), ny = c.maxY + 1, bl = new Uint32Array(PP * (ny + 2)), li = new Uint8Array(bl.length);
for (let y = -1; y <= ny; y++) for (let z = -1; z <= CS; z++) for (let x = -1; x <= CS; x++) { const i = (y + 1) * PP + (z + 1) * P + x + 1, q = world.chunkAt(x, z); bl[i] = y < 0 ? B.bedrock : q.blocks[idx(x & 15, y, z & 15)]; li[i] = y < 0 ? 0 : q.light[idx(x & 15, y, z & 15)]; }
let m; const t1 = performance.now(); for (let i = 0; i < 20; i++) m = meshChunk(bl, li, ny);
console.log(`mesh : ${((performance.now() - t1) / 20).toFixed(1)} ms, ${m.opaque.n / 4} quads`); assert.ok(m.opaque.n > 100);
for (const b of BLOCKS) if (b && b.id && b.key !== 'micro') { assert.ok(meshSingle(b.id | (b.orient === 'attach' ? 256 : 0)), b.key); let v = b.id | (3 << 8); for (let i = 0; i < 4; i++) v = rotateVoxel(v); assert.equal(v, b.id | (3 << 8)); boxes(b.id | (8 << 8)); }
// Objets décalés au ras des surfaces
{
  const w = withShift(B.torch | 1 << 8, [-7, -4, 3]); assert.deepEqual(offset(w), [-7 / 8, -0.5, 3 / 8]); assert.ok(w > 0); assert.equal(SHIFT(B.stone), 0); assert.equal(SHIFT(M.MICRO | 300 << 8), 0);
  let r = w; for (let i = 0; i < 4; i++) { r = rotateVoxel(r); assert.equal(r === w, i === 3, 'rotation du décalage'); }
  assert.deepEqual(hitBox(withShift(B.chest, [0, -4, 0])).slice(1, 2), [-0.5]); assert.deepEqual(collision(withShift(B.tnt, [0, -4, 0])), [[0, -0.5, 0, 1, 0.5, 1]]);
  const i = PP * (ny - 1) + P + 1, keep = [bl[i], bl[i - PP]]; bl[i] = withShift(B.tnt, [-4, -4, 0]); bl[i - PP] = B.stone; const v = bl[i], q = meshChunk(bl, li, ny).opaque; assert.equal(bl[i], v, 'grille rendue intacte'); let neg = false; for (let k = 0; k < q.pos.length; k += 4) if (q.pos[k] === -8) neg = true; assert.ok(neg, 'dépasse du chunk'); [bl[i], bl[i - PP]] = keep;
}
// Mini-voxels
{
  const p = new Uint8Array(64); assert.equal(M.intern(p), 0); assert.equal(M.intern(p.slice().fill(B.stone)), B.stone);
  for (let y = 0; y < 4; y++) for (let z = 0; z < 4; z++) p[M.sidx(1, y, z)] = B.bricks; // cloison fine
  const v = M.intern(p); assert.equal(M.intern(p.slice()), v, 'motif unique'); assert.equal(M.blocked(v), 1 << 5, 'la cloison arrête la lumière'); assert.deepEqual(M.microCollision(v), [[0.25, 0, 0, 0.5, 1, 1]]);
  let r = v; for (let i = 0; i < 4; i++) { r = rotateVoxel(r); if (i < 3) assert.notEqual(r, v); } assert.equal(r, v, 'rotation');
  const st = M.toPattern(B.stairs_oak | (2 << 8)); assert.equal(st.reduce((a, m) => a + (m ? 1 : 0), 0), 48, 'escalier'); assert.equal(M.toPattern(B.lever), null);
  const k = M.pack([B.stone, v]); assert.deepEqual([B.stone, v], k.values.map(M.unpacker(k.m)), 'sauvegarde');
  // Pièce fermée par des parois d'un quart de bloc : aucune lumière du ciel à l'intérieur
  const wall = (f) => { const q = new Uint8Array(64); for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) q[f < 2 ? M.sidx(a, f ? 0 : 3, b) : f === 2 ? M.sidx(a, b, 0) : f === 4 ? M.sidx(a, b, 3) : M.sidx(f === 3 ? 3 : 0, a, b)] = B.bricks; return q; }, or = (...q) => M.intern(q.reduce((a, b) => a.map((m, i) => m || b[i])));
  const s0 = snap(), un = [], S = (x, y, z, w) => un.push([x, y, z, set(x, y, z, w)]);
  for (let y = 0; y < 3; y++) for (let z = 0; z < 3; z++) for (let x = 0; x < 3; x++) { const fs = [y === 2 && 0, y === 0 && 1, z === 0 && 2, x === 2 && 3, z === 2 && 4, x === 0 && 5].filter((q) => q !== false); S(x + 4, y + 110, z + 4, fs.length ? or(...fs.map(wall)) : 0); }
  L.flush(); const at = (x, y, z) => world.chunkAt(x, z).light[idx(x & 15, y, z & 15)]; assert.equal(at(5, 111, 5), 0, 'intérieur noir'); assert.equal(at(4, 111, 4), 0); assert.equal(at(3, 111, 4) >> 4, 15);
  for (const u of un.reverse()) set(...u); L.flush(); let bad = 0; snap().forEach((a, c) => a.forEach((q, i) => { if (q !== s0[c][i]) bad++; })); assert.equal(bad, 0, 'lumière rétablie');
  for (let i = 0; i < 2000; i++) { const q = new Uint8Array(64).map(() => (Math.random() < 0.5 ? 0 : [B.stone, B.glass, B.c_red][Math.random() * 3 | 0])); bl[PP * (60 + (i >> 8)) + ((i >> 4 & 15) + 1) * P + (i & 15) + 1] = M.intern(q); }
  const t = performance.now(), mm = meshChunk(bl, li, ny); console.log('mini-voxels : 2000 blocs aléatoires (pire cas) maillés en ' + (performance.now() - t).toFixed(0) + ' ms, ' + mm.opaque.n / 4 + ' quads');
}
assert.ok(TILE_NAMES.length < 256); console.log(`ok — ${BLOCKS.filter(Boolean).length} blocs, ${TILE_NAMES.length} textures`);
