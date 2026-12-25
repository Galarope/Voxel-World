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
// Voyage : tout objet cité existe ; sites et donjons d'un monde
{
  const { SHRINES, planSites } = await import('../src/world/sites.js'), { chunkKey } = await import('../src/world/constants.js'), read = async (f) => (await import('node:fs')).readFileSync(new URL(f, import.meta.url), 'utf8');
  const names = new Set(BLOCKS.filter(Boolean).map((b) => b.key)); for (const S of Object.values(SHRINES)) for (const k of [...S.offer.map((o) => o[0]), ...S.floor, S.post, S.top, S.wall]) assert.ok(names.has(k), 'sanctuaire : ' + k);
  for (const f of ['Village', 'Travel', 'Loot']) { const src = await read(`../src/systems/${f}.js`); for (const [, k] of src.matchAll(/\['([a-z_]+)', \d/g)) assert.ok(names.has(k), f + ' : ' + k); }
  for (const seed of [777, 31337]) {
    const g0 = new Generator(seed), sites = planSites(g0), s0 = g0.findSpawn(); assert.equal(sites.length, 5, 'sites'); for (const s of sites) assert.ok(Math.hypot(s.x - s0.x, s.z - s0.z) > 150 && s.y > 42, s.key);
    const g = new Generator(seed, { sites, dungeons: true }), d = g.dungeonsNear(s0.x, s0.z, 500)[0]; assert.ok(d, 'donjon'); const ch = new Map(), get = (x, y, z) => { const k = (x >> 4) + ',' + (z >> 4); if (!ch.has(k)) ch.set(k, g.generate(x >> 4, z >> 4).blocks); return ch.get(k)[idx(x & 15, y, z & 15)]; };
    const wide = (id) => id === B.phantom || collision(id).some((b) => b[4] > 0.6), reach = (open) => { const solid = (x, y, z) => { const v = get(x, y, z); return (v & 255) === B.phantom ? !open : wide(v); }, floor = (x, y, z) => (get(x, y - 1, z) & 255) === B.phantom || collision(get(x, y - 1, z)).length || collision(get(x, y, z)).length, q = [[d.x + 3, d.y + 1, d.z]], seen = new Set([q[0].join()]); for (let i = 0; i < q.length && i < 60000; i++) { const [x, y, z] = q[i]; if (Math.abs(x - d.x) > 24 || Math.abs(z - d.z) > 24) continue; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const k of [1, 0, -1, -2, -3]) { const X = x + a, Y = y + k, Z = z + b, id = [X, Y, Z].join(); if (seen.has(id) || solid(X, Y, Z) || solid(X, Y + 1, Z) || !floor(X, Y, Z) || (k > 0 && solid(x, y + 2, z)) || (k < 0 && solid(X, y + 1, Z))) continue; seen.add(id); q.push([X, Y, Z]); } } return (x, y, z) => [0, 1, 2].some((i) => seen.has([x, y + i, z].join())); };
    const shut = reach(false), open = reach(true), v = d.rooms.find((q) => q.type === 'vault'), F = v.y + 1; assert.ok(shut(d.lever[0], F, d.lever[1]), 'levier accessible'); assert.ok(!shut(v.x - 4, F, v.z), 'trésor fermé'); assert.ok(open(v.x - 4, F, v.z), 'trésor accessible une fois la grille ouverte');
    const avoid = new Set(); for (let a = -40; a <= 40; a++) for (let b = -40; b <= 40; b++) avoid.add(chunkKey((s0.x >> 4) + a, (s0.z >> 4) + b)); const old = planSites(new Generator(seed), avoid); for (const s of old) assert.ok(Math.max(Math.abs(s.x - s0.x), Math.abs(s.z - s0.z)) > 640, 'chunks touchés évités'); assert.equal(new Generator(seed, { sites: old, dungeons: true, avoid: [...avoid] }).dungeonsNear(s0.x, s0.z, 300).length, 0, 'aucun donjon sous ce qui est bâti');
  }
}
{ // économie : les coffres du début ne paient pas une amélioration à eux seuls
  const { LOOT, roll } = await import('../src/systems/Loot.js'), { COSTS, ARMOR, DIG_COSTS } = await import('../src/combat/weapons.js'), ess = (l) => l.find(([k]) => k === 'essence')?.[1] ?? 0, top = (k) => LOOT[k].adv.find(([q]) => q === 'essence')[2];
  assert.ok(top('cottage') + top('tower') + top('camp') < ess(COSTS[1]), 'trois coffres du début'); for (const T of [COSTS, ARMOR.costs, DIG_COSTS]) for (const t of [2, 3]) assert.ok(ess(T[t]) >= ess(T[t - 1]) * 2, 'chaque palier coûte au moins le double');
  for (const k in LOOT) for (let i = 0; i < 40; i++) { const r = roll(k, i & 1); assert.ok(r.length <= 27 && r.every(([id, n]) => id > 0 && n > 0), k); if (!(i & 1)) assert.ok(!r.some(([id]) => id === B.essence), 'pas d’essence hors Aventure'); }
}
// Profondeurs, runes, nuits, carnet : mêmes mondes pour une même graine, et tout objet cité existe
{
  const { RECIPES, RECIPE_GROUPS } = await import('../src/player/Inventory.js'), { RUNES } = await import('../src/combat/runes.js'), { RANKS, PAGES } = await import('../src/systems/Rewards.js'), { SPECIAL } = await import('../src/build/Blueprints.js'), { ENTRIES, entriesFor } = await import('../src/systems/Discovery.js'), { SHOPS, JOBS } = await import('../src/systems/Village.js'), { NIGHTS } = await import('../src/systems/Foes.js'), { FOES } = await import('../src/combat/foes.js');
  for (const seed of [777, 31337]) { const old = new Generator(seed), a = new Generator(seed, { caverns: true }), b = new Generator(seed, { caverns: true }), kinds = new Set(); let diff = 0; for (let i = -10; i < 10; i++) for (let j = -10; j < 10; j++) { const c = a.cavern(i, j); if (c) kinds.add(c.kind); } assert.equal(kinds.size, 3, 'trois sortes de grottes');
    for (let x = -3; x < 3; x++) for (let z = -3; z < 3; z++) { const o = old.generate(x, z).blocks, p = a.generate(x, z).blocks, q = b.generate(x, z).blocks; assert.deepEqual(p, q); for (let k = 0; k < o.length; k++) { if (o[k] !== p[k]) diff++; assert.ok((o[k] & 255) < 150 || (o[k] & 255) > 162, 'un ancien monde ne change pas'); } } assert.ok(diff > 0); }
  const groups = new Set(RECIPE_GROUPS.map((q) => q.key)); for (const r of RECIPES) assert.ok(groups.has(r.group), 'rayon : ' + BLOCKS[r.id].key);
  for (const k in RUNES) assert.ok(B['rune_' + k], k); for (const n of Object.values(NIGHTS)) assert.ok(n.name); for (const k in JOBS) assert.ok(k === 'guard' || SHOPS[k], 'atelier : ' + k);
  for (const r of RANKS) { for (const [k] of r.gift || []) assert.ok(B[k], k); if (r.plan) assert.ok(SPECIAL.some((p) => p.name === r.plan), r.plan); } for (const k in PAGES) { assert.ok(ENTRIES.some((e) => e[2] === k), k); for (const [q] of PAGES[k]) assert.ok(B[q], q); }
  assert.equal(new Set(ENTRIES.map((e) => e[0])).size, ENTRIES.length, 'carnet sans doublon'); assert.ok(!entriesFor('explore', false).some((e) => e[0].startsWith('deep_') || e[0].startsWith('red_'))); for (const k of ['bat', 'lurker', 'mole', 'wolf']) assert.ok(FOES[k].model, k);
}
assert.ok(TILE_NAMES.length < 256); console.log(`ok — ${BLOCKS.filter(Boolean).length} blocs, ${TILE_NAMES.length} textures`);
