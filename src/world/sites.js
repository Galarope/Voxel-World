// Les lieux du voyage : quatre sanctuaires (un gardien, un pouvoir), la citadelle finale, et les donjons enfouis.
// Leur place est calculée une fois par monde puis gardée dans sa sauvegarde : un monde commencé avant leur arrivée ne voit jamais un donjon traverser ce qui y est bâti.
import { B } from './blocks.js';
import { CH, SEA, V, chunkKey } from './constants.js';
import { hash2, rng } from '../core/noise.js';

const DREG = 184, CELL = 15, TAU = Math.PI * 2; // côté d'une région à donjon ; pas de la grille des salles
/** biomes : où chercher ; boss : ennemi (combat/foes.js) ; power : pouvoir donné (systems/Powers.js) ; offer : offrande hors de l'Aventure */
export const SHRINES = {
  oak: { name: 'Sanctuaire du Vieux Chêne', short: 'Vieux Chêne', biomes: ['forest', 'cherry', 'autumn'], boss: 'treant', power: 'jump', r: 13, offer: [['planks_oak', 32], ['flower_red', 4], ['bread', 2]], floor: ['moss', 'grass', 'dirt'], post: 'log_oak', top: 'leaves_oak', wall: 'moss', far: 230 },
  sand: { name: 'Arène des Sables', short: 'Sables', biomes: ['desert', 'savanna'], boss: 'scarab', power: 'dash', r: 14, offer: [['sandstone', 32], ['gold', 4], ['cactus', 6]], floor: ['sandstone', 'sand', 'sandstone'], post: 'sandstone', top: 'gold', wall: 'sandstone', far: 260 },
  spore: { name: 'Nid des Spores', short: 'Spores', biomes: ['mushroom', 'plains'], boss: 'queen', power: 'glide', r: 13, offer: [['mushroom', 8], ['wheat', 12], ['egg', 4]], floor: ['moss', 'grass', 'clay'], post: 'mush_stem', top: 'leaves_mush', wall: 'mush_stem', far: 300 },
  frost: { name: 'Trône de Givre', short: 'Givre', biomes: ['snow', 'mountain'], boss: 'wraith', power: 'grapple', r: 13, offer: [['ice', 12], ['metal', 8], ['crystal', 6]], floor: ['snow', 'ice', 'snow'], post: 'ice', top: 'crystal', wall: 'marble', far: 320 },
  dark: { name: 'Citadelle d’Obsidienne', short: 'Citadelle', biomes: null, boss: 'king', power: 'wings', r: 18, offer: [['obsidian', 8], ['gold', 16], ['crystal', 16]], floor: ['obsidian', 'slate', 'obsidian'], post: 'obsidian', top: 'rune', wall: 'dungeon_brick', far: 420 },
};
export const SEALS = Object.keys(SHRINES).filter((k) => k !== 'dark');

/** Choisit l'emplacement des sanctuaires. avoid : chunks déjà touchés par le joueur */
export function planSites(gen, avoid = new Set()) {
  const out = [], s0 = gen.findSpawn(), dry = (x, z, r) => { let lo = 999, hi = 0; for (let i = 0; i < 13; i++) { const a = i * 2.4, d = i ? r * Math.sqrt(i / 12) : 0, c = gen.column(Math.round(x + Math.cos(a) * d), Math.round(z + Math.sin(a) * d)); if (c.h < SEA + 2 || c.ent) return null; lo = Math.min(lo, c.h); hi = Math.max(hi, c.h); } return [lo, hi]; };
  const clear = (x, z, r) => { for (let a = (x - r - 4) >> 4; a <= (x + r + 4) >> 4; a++) for (let b = (z - r - 4) >> 4; b <= (z + r + 4) >> 4; b++) if (avoid.has(chunkKey(a, b))) return false; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const q = gen.region(Math.floor(x / 104) + dx, Math.floor(z / 104) + dz); if (q && Math.hypot(q.x - x, q.z - z) < r + q.kind.r + 6) return false; } return true; };
  Object.entries(SHRINES).forEach(([key, S], n) => {
    const a0 = (hash2(gen.seed ^ 0x3c1e, n, 7) % 628) / 100; let back = null;
    for (const [bio, slope] of [[S.biomes, 7], [null, 9], [null, 99]]) for (let d = S.far; d < (bio ? 1700 : 1200); d += 36) for (let i = 0, m = Math.max(8, Math.round(TAU * d / 80)); i < m; i++) {
      const a = a0 + i / m * TAU, x = Math.round(s0.x + Math.cos(a) * d), z = Math.round(s0.z + Math.sin(a) * d); if (bio && !bio.includes(gen.column(x, z).biome)) continue; if (out.some((q) => Math.hypot(q.x - x, q.z - z) < 190)) continue; const h = dry(x, z, S.r); if (!h || h[1] - h[0] > slope || h[1] > CH - 34 || !clear(x, z, S.r)) continue; back = { key, x, z, y: Math.round((h[0] + h[1]) / 2) }; out.push(back); return;
    }
  });
  return out;
}

const box = (put, x0, y0, z0, x1, y1, z1, v) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof v === 'function' ? v(x, y, z) : v); };
/** Arène ronde : dalle, piliers, autel au centre */
export function buildShrine(s, put, seed) {
  const S = SHRINES[s.key], { x, y, z } = s, R = S.r, dark = s.key === 'dark', r = rng(hash2(seed ^ 0x71, s.x, s.z)), F = S.floor.map((k) => B[k]);
  for (let dz = -R - 2; dz <= R + 2; dz++) for (let dx = -R - 2; dx <= R + 2; dx++) {
    const d = Math.hypot(dx, dz), q = r(); if (d > R + 1.6) continue; for (let k = 1; k <= 14; k++) put(x + dx, y + k, z + dz, 0); if (d > R + 0.6) { if (q < 0.6) put(x + dx, y, z + dz, F[0]); continue; }
    for (let k = 1; k < 9; k++) put(x + dx, y - k, z + dz, dark ? B.dungeon_brick : F[2] === B.dirt || F[2] === B.clay ? B.dirt : F[2]); const ring = Math.abs(d - R * 0.62) < 0.6 || d < 2.3; put(x + dx, y, z + dz, ring ? B[S.wall] : q < 0.5 ? F[0] : q < 0.8 ? F[1] : F[2]);
  }
  const n = dark ? 12 : 8; for (let i = 0; i < n; i++) {
    const a = (i + 0.5) / n * TAU, px = Math.round(x + Math.cos(a) * (R - 1)), pz = Math.round(z + Math.sin(a) * (R - 1)), h = (dark ? 7 : 4) + (r() * 3 | 0); for (let k = 1; k <= h; k++) { put(px, y + k, pz, B[S.post]); if (dark) for (const [a, b] of [[1, 0], [0, 1], [1, 1]]) put(px + a, y + k, pz + b, B[S.post]); }
    put(px, y + h + 1, pz, B[S.top]); if (!dark) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (r() < 0.7) put(px + a, y + h + (s.key === 'oak' || s.key === 'spore' ? 1 : 0), pz + b, B[S.top]); put(px, y + 2, pz, i & 1 ? B.rune : B[S.post]);
  }
  if (dark) { // remparts éventrés et socles des quatre sceaux
    for (let i = 0; i < 150; i++) { const a = i / 150 * TAU, px = Math.round(x + Math.cos(a) * R), pz = Math.round(z + Math.sin(a) * R), gate = Math.abs(Math.sin(a * 2)) < 0.2; if (gate) continue; const h = 4 + Math.round(Math.sin(a * 9) + r()); for (let k = 1; k <= h; k++) put(px, y + k, pz, k === h && r() < 0.3 ? 0 : r() < 0.2 ? B.obsidian : B.dungeon_brick); }
    for (const [a, b] of [[4, 4], [-4, 4], [4, -4], [-4, -4]]) { put(x + a, y + 1, z + b, B.obsidian); put(x + a, y + 2, z + b, B.rune); }
  }
  put(x, y + 1, z, B.altar); put(x, y, z, B.rune);
}

// — Donjons
const DOOR = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** Un arbre de salles sur une grille 3 × 3, depuis une salle de départ → { doors: [[a, b]…], far: feuilles de la plus lointaine à la plus proche } */
function maze(r, start) {
  const seen = new Set([start]), depth = { [start]: 0 }, doors = [], stack = [start], kids = {};
  while (stack.length) { const c = stack[stack.length - 1], x = c % 3, z = c / 3 | 0, l = DOOR.map(([a, b]) => [x + a, z + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < 3 && b < 3).map(([a, b]) => a + b * 3).filter((q) => !seen.has(q)); if (!l.length) { stack.pop(); continue; } const q = l[(r() * l.length) | 0]; seen.add(q); depth[q] = depth[c] + 1; doors.push([c, q]); (kids[c] ??= []).push(q); stack.push(q); }
  const leaves = [...seen].filter((c) => c !== start && !kids[c]).sort((a, b) => depth[b] - depth[a]); return { doors, leaves, depth };
}
/** Plan complet d'un donjon, mis en cache par le générateur */
export function planDungeon(gen, rx, rz) {
  const r = rng(hash2(gen.seed ^ 0x6d07, rx, rz)); if (r() > 0.8) return null; const x = rx * DREG + 34 + Math.floor(r() * (DREG - 68)), z = rz * DREG + 34 + Math.floor(r() * (DREG - 68)), h = gen.column(x, z).h, s0 = gen.start;
  if (h < SEA + 4 || h > 86 || Math.hypot(x - s0.x, z - s0.z) < 85) return null; for (const [a, b] of [[4, 4], [-4, 4], [4, -4], [-4, -4]]) if (Math.abs(gen.column(x + a, z + b).h - h) > 4 || gen.column(x + a, z + b).ent) return null;
  if (gen.sites.some((s) => Math.hypot(s.x - x, s.z - z) < 60)) return null; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const q = gen.region(Math.floor(x / 104) + dx, Math.floor(z / 104) + dz); if (q && Math.abs(q.x - x) < q.kind.r + 8 && Math.abs(q.z - z) < q.kind.r + 8) return null; }
  for (let a = (x - 25) >> 4; a <= (x + 25) >> 4; a++) for (let b = (z - 25) >> 4; b <= (z + 25) >> 4; b++) if (gen.avoid.has(chunkKey(a, b))) return null;
  const Y = [30, 17], rooms = [], links = [], at = (c) => [x + (c % 3 - 1) * CELL, z + ((c / 3 | 0) - 1) * CELL]; let start = 4, down = 0, cabled = null;
  for (let f = 0; f < 2; f++) {
    const m = maze(r, start), end = m.leaves[0]; for (let c = 0; c < 9; c++) {
      const [cx, cz] = at(c), type = c === start ? (f ? 'landing' : 'hall') : c === end ? (f ? 'vault' : 'stairs') : null, big = type === 'vault'; rooms.push({ c, f, x: cx, z: cz, y: Y[f], rx: big ? 6 : 3 + (r() * 3 | 0), rz: big ? 6 : 3 + (r() * 3 | 0), h: big ? 8 : 4 + (r() * 2 | 0), type, depth: m.depth[c], seed: (r() * 1e9) | 0 });
    }
    const of = (c) => rooms.find((q) => q.f === f && q.c === c), rest = m.leaves.slice(1); for (const c of rest) of(c).type = 'treasure'; const free = rooms.filter((q) => q.f === f && !q.type), pick = () => free.splice((r() * free.length) | 0, 1)[0];
    for (const [a, b] of m.doors) links.push({ a: of(a), b: of(b), f, gate: f === 1 && b === end });
    if (f) { const key = rest.length ? of(rest[0]) : pick(); if (key) { cabled = wire(rooms.filter((q) => q.f), links.filter((l) => l.f), key); for (const q of cabled.rooms) if (!q.type) { q.type = 'guard'; free.splice(free.indexOf(q), 1); } } }
    for (const t of ['guard', 'darts', 'guard', 'pit', 'guard', 'darts', 'guard', 'guard']) { const q = pick(); if (q) q.type = t; } if (!f) { down = end; start = end; }
  }
  const foes = [['walker', 'archer', 'gel'], ['walker', 'archer', 'boomer', 'golem']]; for (const q of rooms) { const n = q.type === 'guard' ? 2 + (r() * 2 | 0) + q.f : q.type === 'treasure' ? 1 + q.f : q.type === 'stairs' ? 2 : 0; q.foes = Array.from({ length: n }, () => foes[q.f][(r() * foes[q.f].length) | 0]); if (q.type === 'vault') q.foes = ['golem', 'archer', 'archer']; }
  return { key: `d${rx},${rz}`, rx, rz, x, z, y: h, rooms, links, down, r: 25, cable: cabled?.path || [], lever: cabled?.lever || null };
}
export const dungeonRegion = (x, z) => [Math.floor(x / DREG), Math.floor(z / DREG)];

/** Escalier en colimaçon 3 × 3, de la surface du haut (top) au sol du bas (floor) ; marches d'un demi-bloc */
const RING = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
function spiral(put, x, z, top, floor) {
  for (let y = floor; y <= top; y++) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) put(x + a, y, z + b, Math.max(Math.abs(a), Math.abs(b)) === 2 ? B.dungeon_brick : a || b ? 0 : (y - floor) % 5 === 3 ? B.rune : B.dungeon_brick);
  for (let i = 0, n = (top - floor) * 2; i <= n; i++) { const s = top - i / 2, [a, b] = RING[i % 8]; if (Number.isInteger(s)) put(x + a, s - 1, z + b, B.stone_bricks); else put(x + a, Math.floor(s), z + b, B.slab_stone); }
}
/** Écrit un donjon ; hit(x0, z0, x1, z1) dit si une zone touche le chunk en cours */
export function buildDungeon(d, put, hit) {
  const wall = B.dungeon_brick, old = (x, y, z) => ((x * 7 + y * 13 + z * 5) % 23 < 2 ? B.moss : (x * 3 + y * 5 + z * 11) % 29 === 0 ? B.cobble : wall), rooms = d.rooms.filter((q) => hit(q.x - q.rx - 1, q.z - q.rz - 1, q.x + q.rx + 1, q.z + q.rz + 1)), span = (l) => [Math.min(l.a.x, l.b.x) - 2, Math.min(l.a.z, l.b.z) - 2, Math.max(l.a.x, l.b.x) + 2, Math.max(l.a.z, l.b.z) + 2], links = d.links.filter((l) => hit(...span(l)));
  for (const q of rooms) box(put, q.x - q.rx - 1, q.y, q.z - q.rz - 1, q.x + q.rx + 1, q.y + q.h + 1, q.z + q.rz + 1, old);
  for (const l of links) { const [x0, z0, x1, z1] = span(l); box(put, x0, l.a.y, z0, x1, l.a.y + 4, z1, (x, y, z) => { const v = old(x, y, z); return v; }); }
  for (const q of rooms) box(put, q.x - q.rx, q.y + 1, q.z - q.rz, q.x + q.rx, q.y + q.h, q.z + q.rz, 0); for (const l of links) { const [x0, z0, x1, z1] = span(l); box(put, x0 + 1, l.a.y + 1, z0 + 1, x1 - 1, l.a.y + 3, z1 - 1, 0); }
  // Le couloir du coffre : une grille fantôme, ouverte par un levier au bout du câble
  for (const l of links) if (l.gate) { const alongX = l.a.z === l.b.z, mid = alongX ? [l.a.x + Math.sign(l.b.x - l.a.x) * 7, l.a.z] : [l.a.x, l.a.z + Math.sign(l.b.z - l.a.z) * 7], y = l.a.y, at = (k, h, v) => put(mid[0] + (alongX ? 0 : k), y + h, mid[1] + (alongX ? k : 0), v); for (let k = -2; k <= 2; k++) for (let h = 0; h <= 4; h++) at(k, h, Math.abs(k) === 2 ? (h && h < 4 ? B.cable : wall) : h === 3 ? B.cable : h === 0 || h === 4 ? wall : B.phantom); }
  for (const l of links) if (!l.gate) put((l.a.x + l.b.x) >> 1, l.a.y + 4, (l.a.z + l.b.z) >> 1, B.rune); // une lueur au milieu de chaque couloir
  for (const q of rooms) furnish(q, put, d);
  if (hit(d.x - 5, d.z - 5, d.x + 5, d.z + 5)) entrance(d, put); const s = d.rooms.find((q) => q.type === 'stairs'); if (s && hit(s.x - 3, s.z - 3, s.x + 3, s.z + 3)) { const low = s.y - 13 + 1; spiral(put, s.x, s.z, s.y + 1, low); mouth(put, s.x, s.z, low); for (let y = s.y + 1; y <= s.y + 3; y++) for (const [a, b] of RING) put(s.x + a, y, s.z + b, 0); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (Math.max(Math.abs(a), Math.abs(b)) === 2) for (let y = s.y + 1; y <= s.y + 3; y++) put(s.x + a, y, s.z + b, 0); }
  if (d.lever) { const y = d.rooms.find((q) => q.f).y, [lx, lz] = d.lever; for (const [a, b] of d.cable) put(a, y + 1, b, B.cable); put(lx, y + 1, lz, V(B.lever, 2)); put(lx, y + 1, lz - 1, wall); put(lx, y + 2, lz - 1, B.rune); }
}
/** Ouvre le pied d'un escalier dans la salle où il arrive */
function mouth(put, x, z, y) { for (let k = 0; k < 3; k++) for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [-1, 2], [1, -2], [-1, -2]]) put(x + a, y + k, z + b, 0); }
/** Câble posé au sol entre la grille et le levier, au plus court et sans gêner l'escalier → { path, rooms, lever } */
function wire(rooms, links, key) {
  const gate = links.find((l) => l.gate), dx = Math.sign(gate.b.x - gate.a.x), dz = Math.sign(gate.b.z - gate.a.z), gx = gate.a.x + dx * 6, gz = gate.a.z + dz * 6, px = dz ? 1 : 0, pz = dx ? 1 : 0, lever = [key.x, key.z - key.rz], land = rooms.find((q) => q.type === 'landing');
  const id = (x, z) => x * 65536 + z, open = new Map(), add = (x0, z0, x1, z1, q) => { for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (!(Math.abs(x - land.x) < 3 && Math.abs(z - land.z) < 3) && !(open.has(id(x, z)) && !q)) open.set(id(x, z), q); };
  for (const q of rooms) if (q.type !== 'vault') add(q.x - q.rx, q.z - q.rz, q.x + q.rx, q.z + q.rz, q); for (const l of links) if (!l.gate) add(Math.min(l.a.x, l.b.x) - 1, Math.min(l.a.z, l.b.z) - 1, Math.max(l.a.x, l.b.x) + 1, Math.max(l.a.z, l.b.z) + 1, null); add(Math.min(gate.a.x, gx) - pz * 0 - px, Math.min(gate.a.z, gz) - pz, Math.max(gate.a.x, gx) + px, Math.max(gate.a.z, gz) + pz, null);
  const from = new Map([[id(gx, gz), null]]), todo = [[gx, gz]]; for (let i = 0; i < todo.length; i++) { const [x, z] = todo[i]; if (x === lever[0] && z === lever[1]) break; for (const [a, b] of DOOR) { const k = id(x + a, z + b); if (open.has(k) && !from.has(k)) { from.set(k, [x, z]); todo.push([x + a, z + b]); } } }
  const path = [], on = new Set(); for (let c = from.get(id(...lever)); c; c = from.get(id(...c))) { path.push(c); const q = open.get(id(...c)); if (q) on.add(q); } return { path: [...path, [gx, gz], [gx + px, gz + pz], [gx + px * 2, gz + pz * 2]], rooms: on, lever };
}
function furnish(q, put, d) {
  const r = rng(q.seed), { x, y, z, rx, rz } = q, F = y + 1, corner = (i, b = 1) => [x + (i & 1 ? 1 : -1) * (rx - b), z + (i & 2 ? 1 : -1) * (rz - b)], lamp = (i) => { const [a, b] = corner(i, 0); put(a, F, b, B.dungeon_brick); put(a, F + 1, b, B.rune); };
  if (q.type !== 'pit') lamp((r() * 4) | 0); if (q.type === 'hall') { for (let i = 0; i < 4; i++) lamp(i); return mouth(put, x, z, F); } if (q.type === 'landing') { for (let i = 0; i < 4; i++) lamp(i); return; }
  if (q.type === 'guard') { for (let i = 0; i < 4; i++) if (r() < 0.6 && rx > 3 && rz > 3) { const [a, b] = corner(i, 2); for (let k = 0; k < q.h; k++) put(a, F + k, b, k === 2 ? B.obsidian : B.dungeon_brick); } if (r() < 0.35) { const [a, b] = corner(3, 0); put(a, F, b, V(B.chest, 2)); } }
  if (q.type === 'treasure') { put(x, F, z, V(B.chest, 2)); put(x, y, z, B.obsidian); if (r() < 0.5) put(x + 1, F, z + 1, B.crystal); }
  if (q.type === 'darts') { // dalles contre les murs : chacune déclenche le lance-fléchettes voisin
    for (let k = -rz + 1; k < rz; k += 2) for (const s of [-1, 1]) if (r() < 0.75) { put(x + s * rx, F, z + k, B.plate); put(x + s * (rx + 1), F, z + k, V(B.dart, s > 0 ? 5 : 3)); }
    for (let k = -rx + 1; k < rx; k += 2) for (const s of [-1, 1]) if (r() < 0.55) { put(x + k, F, z + s * rz, B.plate); put(x + k, F, z + s * (rz + 1), V(B.dart, s > 0 ? 2 : 4)); } for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (r() < 0.8) { put(x + a, F, z + b, B.plate); put(x + a, y, z + b, V(B.dart, 0)); }
  }
  if (q.type === 'pit') { // un damier de dalles : sous certaines, le sol se dérobe
    const w = Math.min(rx, 3), l = Math.min(rz, 3); box(put, x - w - 1, y - 5, z - l - 1, x + w + 1, y - 1, z + l + 1, B.dungeon_brick); box(put, x - w, y - 4, z - l, x + w, y - 1, z + l, 0); for (let a = -w; a <= w; a++) for (let b = -l; b <= l; b++) { const bad = r() < 0.42; put(x + a, y, z + b, bad ? B.phantom : B.dungeon_brick); if (bad || r() < 0.12) put(x + a, F, z + b, B.plate); if (r() < 0.5) put(x + a, y - 4, z + b, B.spikes); }
    for (let k = -4; k <= 0; k++) { put(x - w, y + k, z - l, V(B.ladder, 5)); put(x - w - 1, y + k, z - l, B.dungeon_brick); } put(x - w, F, z - l, 0); const [a, b] = corner(3, 0); put(a, F, b, 0); put(a, F + q.h - 1, b, B.rune);
  }
  if (q.type === 'vault') { for (let i = 0; i < 4; i++) { const [a, b] = corner(i, 2); for (let k = 0; k < q.h; k++) put(a, F + k, b, k === 3 ? B.rune : B.obsidian); } box(put, x - 2, F, z - 2, x + 2, F, z + 2, (a, k, b) => (Math.abs(a - x) === 2 || Math.abs(b - z) === 2 ? B.slab_stone : B.obsidian)); put(x - 1, F + 1, z, V(B.chest, 2)); put(x + 1, F + 1, z, V(B.chest, 2)); put(x, F + 1, z, B.rune); }
}
/** L'entrée : une ruine en surface, visible de loin, autour du puits de l'escalier */
function entrance(d, put) {
  const { x, y, z } = d, floor = d.rooms.find((q) => q.type === 'hall').y + 1, r = rng(hash2(d.x, d.z, 5)); for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { for (let k = 1; k < 9; k++) put(x + a, y + k, z + b, 0); for (let k = 0; k < 6; k++) put(x + a, y - k, z + b, k ? B.dungeon_brick : r() < 0.3 ? B.moss : B.dungeon_brick); }
  spiral(put, x, z, y + 1, floor); mouth(put, x, z, floor); for (let k = y + 1; k < y + 4; k++) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (a || b) put(x + a, k, z + b, 0);
  for (const [a, b] of [[4, 4], [-4, 4], [4, -4], [-4, -4]]) { const h = 4 + (r() * 3 | 0); for (let k = 1; k <= h; k++) put(x + a, y + k, z + b, B.dungeon_brick); put(x + a, y + h + 1, z + b, B.rune); } for (let i = 0; i < 22; i++) { const t = r() * 4 | 0, k = (r() * 7 | 0) - 3, [a, b] = [[k, 4], [k, -4], [4, k], [-4, k]][t]; if (Math.abs(k) > 1) put(x + a, y + 1 + (r() * 2 | 0), z + b, r() < 0.4 ? B.moss : B.dungeon_brick); } put(x, y + 1, z, B.dungeon_brick); put(x, y + 2, z, B.rune);
}
