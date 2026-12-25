// Bestiaire. Ajouter un ennemi = une entrée dans FOES : un corps en voxels + des chiffres.
import { CORE, makePart } from './VoxelBody.js';

const eq = (v, ...l) => l.includes(v);
const INNER = ['essence', 120]; // la matière cachée luit : on la découvre en creusant
const limb = (name, dim, at, tile, tip, parent, inner = INNER) => makePart(name, dim, [dim[0] / 2, dim[1] - 0.5, dim[2] / 2], at, (x, y) => (y < 2 ? tip : tile), { parent, inner });
const core = (c, s = 1) => (x, y, z) => Math.abs(x + 0.5 - c[0]) <= s && Math.abs(y + 0.5 - c[1]) <= s && Math.abs(z + 0.5 - c[2]) <= s;

function walker() { // Rôdeur : 7 + 7 + 6 voxels de haut
  const hot = core([3.5, 4, 2], 1), torso = makePart('torso', [7, 7, 4], [3.5, 0, 2], [0, 7, 0], (x, y, z) => (hot(x, y, z) ? ['foe_core', CORE] : y < 1 ? 'planks_dark' : (x * 3 + y * 5 + z) % 11 === 0 ? 'leaves_pine' : y > 5 && eq(x, 3) ? 'leaves_pine' : 'slate'), { inner: INNER });
  const head = makePart('head', [6, 6, 6], [3, 0, 3], [3.5, 7, 2], (x, y, z) => (z === 0 && y === 3 && eq(x, 1, 4) ? ['petal_yellow', 230] : z === 0 && y === 1 && x > 0 && x < 5 ? 'c_black' : y === 5 && (x + z) % 3 ? 'leaves_autumn' : 'leaves_pine'), { parent: 'torso', inner: INNER });
  return { S: 0.092, parts: [torso, head, limb('armR', [3, 7, 3], [8.5, 6.5, 2], 'slate', 'leaves_pine', 'torso'), limb('armL', [3, 7, 3], [-1.5, 6.5, 2], 'slate', 'leaves_pine', 'torso'), limb('legR', [3, 7, 3], [1.75, 6.5, 0], 'planks_dark', 'c_black'), limb('legL', [3, 7, 3], [-1.75, 6.5, 0], 'planks_dark', 'c_black')] };
}
function archer() { // Archer d'os : côtes ajourées, le cœur se voit dès le départ
  const hot = core([3.5, 4.5, 1.5], 1), torso = makePart('torso', [7, 8, 3], [3.5, 0, 1.5], [0, 8, 0], (x, y, z) => (hot(x, y, z) && z > 0 ? ['foe_core', CORE] : x === 3 ? 'marble' : y < 2 ? 'marble' : y % 2 || y === 7 ? (z === 1 && x > 0 && x < 6 ? 0 : 'marble') : 0));
  const head = makePart('head', [6, 6, 6], [3, 0, 3], [3.5, 8, 1.5], (x, y, z) => (z === 0 && eq(y, 2, 3) && eq(x, 1, 4) ? ['crystal', 230] : z === 0 && y === 0 ? (x % 2 ? 'c_black' : 'marble') : 'marble'), { parent: 'torso', inner: INNER });
  const bone = (n, d, at, par) => limb(n, d, at, 'marble', 'marble', par);
  const bow = makePart('bow', [1, 13, 4], [0.5, 6.5, 3], [1, 0.5, 0], (x, y, z) => { const a = Math.abs(y - 6); return z === Math.round(a * a * 0.08) ? 'planks_dark' : z === 3 && a < 6 ? 'c_white' : 0; }, { parent: 'armR', need: false });
  return { S: 0.088, parts: [torso, head, bone('armR', [2, 8, 2], [8, 7.3, 1.5], 'torso'), bone('armL', [2, 8, 2], [-1, 7.3, 1.5], 'torso'), bow, bone('legR', [2, 8, 2], [2, 7.5, 0]), bone('legL', [2, 8, 2], [-2, 7.5, 0])] };
}
function gel(S) {
  const c = [4.5, 3.5, 4.5], hot = core(c, 1.5), round = (x, y, z) => eq(x, 0, 8) + eq(z, 0, 8) + eq(y, 0, 6) < 2;
  return { S, parts: [makePart('body', [9, 7, 9], [4.5, 0, 4.5], [0, 0, 0], (x, y, z) => (hot(x, y, z) ? ['foe_core', CORE] : !round(x, y, z) ? 0 : z === 0 && eq(y, 3, 4) && eq(x, 2, 6) ? 'c_black' : z === 0 && y === 1 && x > 2 && x < 6 ? 'c_black' : 'gel'), { inner: ['c_lime', 60] })] };
}
function boomer() {
  const hot = core([4, 4, 4], 1), torso = makePart('torso', [8, 8, 8], [4, 0, 4], [0, 3, 0], (x, y, z) => (hot(x, y, z) ? ['foe_core', CORE] : eq(x, 0, 7) && eq(z, 0, 7) ? 0 : z === 0 && y === 5 && eq(x, 2, 5) ? ['petal_yellow', 230] : z === 0 && y === 2 && x > 1 && x < 6 ? 'c_black' : eq(y, 3, 4) && z > 0 ? 'c_white' : 'c_red'), { inner: ['c_orange', 150] });
  const fuse = makePart('fuse', [2, 4, 2], [1, 0, 1], [4, 8, 4], (x, y) => (y > 2 ? ['torch_fire', 240] : 'planks_oak'), { parent: 'torso' });
  return { S: 0.1, parts: [torso, fuse, ...[['legR', 2, -2], ['legL', -2, -2], ['legR2', 2, 2], ['legL2', -2, 2]].map(([n, x, z]) => limb(n, [3, 3, 3], [x, 2.5, z], 'c_black', 'c_black'))] };
}
function golem(S, titan) {
  const rock = (x, y, z) => ((x * 7 + y * 13 + z * 5) % 17 < 3 ? (titan ? 'c_red' : 'moss') : (x + y * 2 + z * 3) % 5 === 0 ? (titan ? 'c_black' : 'cobble') : titan ? 'slate' : 'stone'), hot = core([5, 4.5, 3], 1);
  const torso = makePart('torso', [10, 8, 6], [5, 0, 3], [0, 6, 0], (x, y, z) => (hot(x, y, z) ? ['foe_core', CORE] : y < 2 && eq(x, 0, 9) ? 0 : rock(x, y, z)), { inner: INNER });
  const head = makePart('head', [6, 5, 5], [3, 0, 2.5], [5, 8, 2.5], (x, y, z) => (titan && y === 4 && !(eq(x, 0, 3, 5) && z < 2) ? 0 : z === 0 && y === 2 && x > 0 && x < 5 ? [titan ? 'petal_red' : 'torch_fire', 240] : titan && y > 2 && eq(x, 0, 5) ? 'gold' : rock(x, y, z)), { parent: 'torso', inner: INNER });
  const arm = (n, x) => makePart(n, [4, 11, 4], [2, 10, 2], [x, 7, 3], (a, y, z) => (y < 4 ? rock(a, y, z) : eq(a, 0, 3) && eq(z, 0, 3) ? 0 : titan && y > 8 ? 'gold' : rock(a, y, z)), { parent: 'torso', inner: INNER });
  const leg = (n, x) => makePart(n, [4, 6, 4], [2, 5.5, 2], [x, 5.5, 0], rock, { inner: INNER });
  return { S, parts: [torso, head, arm('armR', 12), arm('armL', -2), leg('legR', 2.7), leg('legL', -2.7)] };
}

// — Ennemis de biome
function bat() { // Noctule : un corps rond, deux ailes larges. Une aile en moins et elle ne vole plus
  const hot = core([2, 2, 3], 0.6), torso = makePart('torso', [4, 4, 6], [2, 0, 3], [0, 1, 0], (x, y, z) => (hot(x, y, z) ? ['foe_core', CORE] : z === 5 && y === 3 ? 0 : y === 0 ? 'c_pink' : (x + y * 2 + z) % 4 ? 'c_purple' : 'c_black'), { inner: INNER });
  const head = makePart('head', [4, 5, 3], [2, 1, 3], [2, 2, 0], (x, y, z) => (y > 2 ? (eq(x, 0, 3) && z === 1 ? 'c_black' : 0) : z === 0 && y === 1 && eq(x, 0, 3) ? ['petal_red', 240] : z === 0 && y === 0 && eq(x, 1, 2) ? 'marble' : 'c_purple'), { parent: 'torso', inner: INNER });
  const wing = (n, s) => makePart(n, [9, 1, 6], [s > 0 ? 0 : 9, 0.5, 3], [s > 0 ? 4 : 0, 3, 3], (x, y, z) => { const a = s > 0 ? x : 8 - x; return z > 5 - (a % 3 === 1 ? 1 : 0) - (a > 6 ? 2 : 0) || (a > 7 && z < 1) ? 0 : z === (a > 5 ? 1 : 0) || a % 3 === 2 ? 'c_black' : 'c_purple'; }, { parent: 'torso', inner: INNER });
  return { S: 0.11, parts: [torso, head, wing('wingR', 1), wing('wingL', -1)] };
}
function lurker() { // Gobeur : tout en mâchoire, un leurre lumineux au bout du front
  const hot = core([2.5, 3, 5], 1), torso = makePart('torso', [5, 7, 10], [2.5, 0, 5], [0, 0, 0], (x, y, z) => { if (hot(x, y, z)) return ['foe_core', CORE]; const e = eq(x, 0, 4) + eq(y, 0, 6) + (z > 7); return e > 1 ? 0 : y > 5 ? 'c_cyan' : y < 2 ? 'c_white' : (x + y + z) % 5 ? 'c_blue' : 'c_cyan'; }, { inner: INNER });
  const head = makePart('head', [5, 6, 4], [2.5, 3, 4], [2.5, 3, 0], (x, y, z) => (y === 2 && z < 3 ? (z === 0 && x % 2 === 0 ? 'marble' : 0) : y === 3 && z === 0 ? (x % 2 ? 'marble' : 0) : y === 4 && z === 1 && eq(x, 0, 4) ? ['petal_yellow', 240] : y === 5 && z === 0 ? 0 : y < 2 ? 'c_white' : 'c_blue'), { parent: 'torso', inner: INNER });
  const lure = makePart('lure', [1, 4, 4], [0.5, 0, 3], [2.5, 6, 1], (x, y, z) => (z === 0 && y === 2 ? ['crystal', 250] : (y === 3 && z > 0 && z < 3) || (z === 3 && y < 3) ? 'c_black' : 0), { parent: 'head', need: false });
  const tail = makePart('tail', [1, 8, 5], [0.5, 4, 0], [2.5, 3.5, 9], (x, y, z) => (Math.abs(y - 3.5) < 1 + z * 0.75 && !(z === 4 && eq(y, 3, 4)) ? (z % 2 ? 'c_cyan' : 'c_blue') : 0), { parent: 'torso', inner: INNER }), fin = (n, x, s) => makePart(n, [3, 1, 3], [s > 0 ? 0 : 3, 0.5, 1.5], [x, 2, 3], () => 'c_cyan', { parent: 'torso', need: false });
  return { S: 0.1, parts: [torso, head, lure, tail, fin('finR', 5, 1), fin('finL', 0, -1)] };
}
function mole() { // Fouisseur : un scorpion trapu, pinces devant, dard par-dessus
  const hot = core([3.5, 2, 5], 0.6), torso = makePart('torso', [7, 4, 10], [3.5, 0, 5], [0, 2, 0], (x, y, z) => (hot(x, y, z) ? ['foe_core', CORE] : eq(x, 0, 6) + eq(y, 0, 3) + eq(z, 0, 9) > 1 ? 0 : y === 3 && z % 3 === 0 ? 'c_orange' : y < 1 ? 'c_black' : 'sandstone'), { inner: INNER });
  const head = makePart('head', [5, 3, 3], [2.5, 1.5, 3], [3.5, 1.5, 0], (x, y, z) => (z === 0 && y === 2 && eq(x, 1, 3) ? ['petal_red', 240] : z === 0 && y === 0 && x > 0 && x < 4 ? 'c_black' : 'sandstone'), { parent: 'torso', inner: INNER });
  const tail = makePart('tail', [3, 11, 9], [1.5, 0, 6], [3.5, 3, 9], (x, y, z) => { const c = Math.round(6 + Math.sin(y / 10 * Math.PI) * 2.2 - (y > 6 ? (y - 6) * 1.5 : 0)); return y > 9 ? (x === 1 && z > c - 4 && z <= c ? ['petal_red', 200] : 0) : Math.abs(z - c) < (y > 6 ? 2 : 1.2) && (x === 1 || y % 3) ? (y % 3 ? 'sandstone' : 'c_orange') : 0; }, { parent: 'torso', inner: INNER });
  const claw = (n, x) => makePart(n, [3, 3, 7], [1.5, 1.5, 7], [x, 1, 1], (a, y, z) => (z < 3 ? (a === 1 || (z === 0 && y !== 1) ? 0 : 'c_orange') : z > 4 && (y !== 1 || a !== 1) ? 0 : 'sandstone'), { parent: 'torso', inner: INNER });
  return { S: 0.105, parts: [torso, head, tail, claw('clawR', 7.5), claw('clawL', -0.5), ...[['legR', 4, -2.5], ['legL', -4, -2.5], ['legR2', 4, 2.5], ['legL2', -4, 2.5]].map(([n, x, z]) => limb(n, [2, 4, 2], [x, 3, z], 'c_orange', 'c_black'))] };
}
function wolf() { // Loup de givre : échine de glace, il chasse en meute
  const hot = core([2.5, 3, 5.5], 1), torso = makePart('torso', [5, 8, 11], [2.5, 0, 5.5], [0, 5, 0], (x, y, z) => (hot(x, y, z) ? ['foe_core', CORE] : y > 5 ? (x === 2 && z % 2 === 0 && (y === 6 || z < 7) ? ['crystal', 130] : 0) : eq(x, 0, 4) + eq(y, 0, 5) > 1 ? 0 : y > 3 ? 'c_gray' : z < 4 ? 'snow' : (x + y + z) % 4 ? 'c_white' : 'snow'), { inner: ['crystal', 120] });
  const head = makePart('head', [5, 7, 7], [2.5, 2, 6], [2.5, 5, 1], (x, y, z) => (y > 4 ? (z === 5 && eq(x, 0, 4) && (y === 5 || y === 6) ? 'c_gray' : 0) : z < 3 ? (x < 1 || x > 3 || y > 2 ? 0 : z === 0 && y === 2 ? 'c_black' : y === 0 && x % 2 ? 'marble' : 'c_white') : y === 3 && z === 3 && eq(x, 1, 3) ? ['crystal', 250] : y > 3 ? 'c_gray' : 'snow'), { parent: 'torso', inner: ['crystal', 120] });
  const tail = makePart('tail', [2, 2, 6], [1, 1, 0], [2.5, 4, 10.5], (x, y, z) => (z > 4 ? 'snow' : 'c_gray'), { parent: 'torso', need: false });
  return { S: 0.092, parts: [torso, head, tail, ...[['legR', 1.7, -3.8], ['legL', -1.7, -3.8], ['legR2', 1.7, 3.8], ['legL2', -1.7, 3.8]].map(([n, x, z]) => limb(n, [2, 6, 2], [x, 5.5, z], 'c_white', 'c_gray', undefined, ['crystal', 120]))] };
}

// — Gardiens des sanctuaires
function treant() { // un vieux chêne qui marche : écorce, racines, couronne de feuilles
  const bark = (x, y, z) => ((x * 5 + y * 3 + z * 7) % 13 < 3 ? 'moss' : (x + z) % 3 ? 'log_oak' : 'planks_dark'), hot = core([5, 5, 3], 1), leaf = (x, y, z) => ((x * 3 + y * 7 + z * 5) % 11 < 2 ? 'leaves_autumn' : 'leaves_oak');
  const torso = makePart('torso', [10, 9, 6], [5, 0, 3], [0, 6, 0], (x, y, z) => (hot(x, y, z) ? ['foe_core', CORE] : y > 6 && (z === 5 || eq(x, 0, 9)) ? leaf(x, y, z) : y < 2 && eq(x, 0, 9) ? 0 : bark(x, y, z)), { inner: INNER });
  const head = makePart('head', [10, 9, 9], [5, 0, 4.5], [5, 9, 3], (x, y, z) => { if (y < 5) return x > 1 && x < 8 && z > 0 && z < 8 ? (z === 1 && y === 3 && eq(x, 3, 6) ? ['petal_yellow', 240] : z === 1 && y === 1 && x > 2 && x < 7 ? 'c_black' : bark(x, y, z)) : 0; const e = eq(x, 0, 9) + eq(z, 0, 8) + eq(y, 8); return e > 1 || (x * 7 + y * 5 + z * 3) % 17 === 0 ? 0 : leaf(x, y, z); }, { parent: 'torso', inner: INNER });
  const arm = (n, x) => makePart(n, [4, 12, 4], [2, 11, 2], [x, 8, 3], (a, y, z) => (y < 3 ? (eq(a, 0, 3) !== eq(z, 0, 3) ? 'planks_dark' : 0) : y > 8 ? leaf(a, y, z) : eq(a, 0, 3) && eq(z, 0, 3) ? 0 : bark(a, y, z)), { parent: 'torso', inner: INNER }), leg = (n, x) => makePart(n, [4, 6, 5], [2, 5.5, 2.5], [x, 5.5, 0], (a, y, z) => (y < 1 || z < 4 ? bark(a, y, z) : 0), { inner: INNER });
  return { S: 0.17, parts: [torso, head, arm('armR', 12), arm('armL', -2), leg('legR', 2.7), leg('legL', -2.7)] };
}
function scarab() { // carapace dorée, corne, quatre pattes
  const hot = core([6, 3, 8], 1), torso = makePart('torso', [12, 7, 14], [6, 0, 7], [0, 3.5, 0], (x, y, z) => { if (hot(x, y, z)) return ['foe_core', CORE]; const e = eq(x, 0, 11) + eq(z, 0, 13) + eq(y, 0, 6); if (e > 1 || (y > 4 && (x < 2 || x > 9 || z > 11))) return 0; return y < 2 ? 'c_black' : z < 4 ? 'slate' : x === 5 || x === 6 ? (y > 5 ? 'c_black' : 'gold') : (x + z * 2) % 7 === 0 ? 'c_orange' : 'gold'; }, { inner: INNER });
  const head = makePart('head', [8, 5, 5], [4, 1, 5], [6, 1, 0], (x, y, z) => (eq(x, 0, 7) + eq(z, 0) + eq(y, 0, 4) > 1 ? 0 : z === 0 && y === 2 && eq(x, 1, 6) ? ['petal_red', 240] : y > 2 ? 'gold' : 'slate'), { parent: 'torso', inner: INNER });
  const horn = makePart('horn', [2, 7, 5], [1, 0, 4], [4, 4, 1.5], (x, y, z) => (z === Math.max(0, 4 - Math.round(y * 0.7)) || z === Math.max(0, 4 - Math.round(y * 0.7)) + 1 ? (y > 4 ? 'marble' : 'c_black') : 0), { parent: 'head', need: false });
  return { S: 0.17, parts: [torso, head, horn, ...[['legR', 5, -4], ['legL', -5, -4], ['legR2', 5, 4], ['legL2', -5, 4]].map(([n, x, z]) => limb(n, [3, 5, 3], [x, 4, z], 'slate', 'c_black'))] };
}
function queen() { // gelée géante, couronne d'or, spores
  const hot = core([5.5, 4, 5.5], 1.6), body = (x, y, z) => { if (y > 7) return (eq(x, 2, 8) && z > 1 && z < 9) || (eq(z, 2, 8) && x > 1 && x < 9) ? (y === 8 || (x + z) % 3 === 0 ? 'gold' : 0) : 0; if (hot(x, y, z)) return ['foe_core', CORE]; if (eq(x, 0, 10) + eq(z, 0, 10) + eq(y, 0, 7) > 1) return 0; if (z === 0 && eq(y, 3, 4) && eq(x, 2, 3, 7, 8)) return y === 4 && eq(x, 2, 7) ? 'c_white' : 'c_black'; if (z === 0 && y === 1 && x > 3 && x < 7) return 'c_red'; return (x * 5 + y * 7 + z * 3) % 19 < 2 ? 'c_white' : 'c_pink'; };
  return { S: 0.24, parts: [makePart('body', [11, 10, 11], [5.5, 0, 5.5], [0, 0, 0], body, { inner: ['c_purple', 90] })] };
}
function wraith() { // archer de glace, capuche et éclats
  const hot = core([3.5, 4.5, 1.5], 1), torso = makePart('torso', [7, 8, 4], [3.5, 0, 2], [0, 8, 0], (x, y, z) => (hot(x, y, z) && z > 0 ? ['foe_core', CORE] : z === 3 ? 'c_blue' : x === 3 || y % 2 || y === 7 ? ((x + y) % 4 ? 'ice' : 'marble') : 0), { inner: ['crystal', 120] });
  const head = makePart('head', [7, 8, 7], [3.5, 0, 3.5], [3.5, 8, 2], (x, y, z) => { if (y > 5) return (x === 1 || x === 5 || (x === 3 && z === 3)) && z > 1 && z < 5 && (y === 6 || z === 3) ? ['crystal', 150] : 0; const e = eq(x, 0, 6) || z === 6 || y === 5; return z === 0 && y === 3 && eq(x, 2, 4) ? ['crystal', 250] : e ? 'c_blue' : 'marble'; }, { parent: 'torso', inner: ['crystal', 120] });
  const bone = (n, d, at, par) => limb(n, d, at, 'ice', 'marble', par, ['crystal', 120]), bow = makePart('bow', [1, 15, 5], [0.5, 7.5, 4], [1, 0.5, 0], (x, y, z) => { const a = Math.abs(y - 7); return z === Math.round(a * a * 0.08) ? ['crystal', 120] : z === 4 && a < 7 ? 'c_white' : 0; }, { parent: 'armR', need: false });
  return { S: 0.125, parts: [torso, head, bone('armR', [2, 8, 2], [8, 7.3, 2], 'torso'), bone('armL', [2, 8, 2], [-1, 7.3, 2], 'torso'), bow, bone('legR', [3, 8, 3], [2, 7.5, 0]), bone('legL', [3, 8, 3], [-2, 7.5, 0])] };
}
function king() { // colosse d'obsidienne, veines de runes, couronne d'or
  const rock = (x, y, z) => ((x * 7 + y * 11 + z * 5) % 19 < 2 ? ['rune', 170] : (x + y * 2 + z * 3) % 5 === 0 ? 'c_black' : 'obsidian'), hot = core([5, 4.5, 3], 1);
  const torso = makePart('torso', [10, 9, 6], [5, 0, 3], [0, 6, 0], (x, y, z) => (hot(x, y, z) ? ['foe_core', CORE] : y < 2 && eq(x, 0, 9) ? 0 : z === 0 && y > 5 && x > 1 && x < 8 ? 'gold' : rock(x, y, z)), { inner: ['rune', 150] });
  const head = makePart('head', [6, 8, 6], [3, 0, 3], [5, 9, 3], (x, y, z) => (y > 4 ? (eq(x, 0, 5) || eq(z, 0, 5) ? (y === 5 || (x + z) % 2 === 0 ? 'gold' : 0) : 0) : z === 0 && y === 2 && eq(x, 1, 4) ? ['petal_purple', 255] : z === 0 && y === 0 && x > 0 && x < 5 ? ['rune', 200] : rock(x, y, z)), { parent: 'torso', inner: ['rune', 150] });
  const arm = (n, x) => makePart(n, [4, 12, 4], [2, 11, 2], [x, 8, 3], (a, y, z) => (y > 8 ? 'gold' : y > 3 && eq(a, 0, 3) && eq(z, 0, 3) ? 0 : rock(a, y, z)), { parent: 'torso', inner: ['rune', 150] }), leg = (n, x) => makePart(n, [4, 6, 4], [2, 5.5, 2], [x, 5.5, 0], rock, { inner: ['rune', 150] });
  return { S: 0.2, parts: [torso, head, arm('armR', 12), arm('armL', -2), leg('legR', 2.7), leg('legL', -2.7)] };
}

/** armor : multiplicateur des dégâts selon l'arme ; act : comportement ; brain : perdre la tête est mortel ; fem : nom féminin
 *  fly : vole et pique ; swim : ne quitte pas l'eau ; burrow : avance sous le sable et la terre ; pounce : bondit sur sa proie */
export const FOES = {
  walker: { name: 'Rôdeur', model: walker, hw: 0.32, h: 1.8, hp: 50, sp: 2.9, dmg: 3.5, reach: 1.5, wind: 0.38, cd: 1.1, act: 'melee', brain: true, mass: 1, armor: { sword: 1.15 }, drops: [['essence', 1, 1, 0.65], ['iron_ore', 1, 1, 0.2], ['torch', 1, 2, 0.2]], voice: [95, 'saw'] },
  archer: { name: 'Archer d’os', model: archer, hw: 0.3, h: 1.85, hp: 38, sp: 2.4, dmg: 3, reach: 1.4, wind: 0.75, cd: 2.1, act: 'bow', brain: true, mass: 0.8, armor: { hammer: 1.35, bow: 0.7 }, drops: [['essence', 1, 1, 0.65], ['arrow', 2, 5, 1]], voice: [210, 'square'] },
  gel: { name: 'Gelée', fem: true, model: () => gel(0.1), hw: 0.45, h: 0.72, hp: 26, sp: 3.2, dmg: 2.5, reach: 0.95, wind: 0.1, cd: 1, act: 'hop', mass: 0.8, armor: { sword: 1.25, hammer: 0.7 }, drops: [['gel', 1, 2, 1], ['essence', 1, 1, 0.2]], voice: [160, 'sine'], split: 'gelbaby' },
  gelbaby: { name: 'Petite gelée', fem: true, model: () => gel(0.058), hw: 0.26, h: 0.42, hp: 7, sp: 3.5, dmg: 1, reach: 0.7, wind: 0.1, cd: 1, act: 'hop', mass: 0.5, armor: {}, drops: [['gel', 1, 1, 0.5]], voice: [320, 'sine'] },
  boomer: { name: 'Boumeur', model: boomer, hw: 0.4, h: 1.15, hp: 28, sp: 3.2, dmg: 11, reach: 2.3, wind: 1.05, cd: 9, act: 'fuse', mass: 0.8, armor: {}, drops: [['tnt', 1, 1, 0.35], ['coal_ore', 1, 2, 0.6], ['essence', 1, 1, 0.65]], voice: [140, 'square'] },
  golem: { name: 'Golem gardien', model: () => golem(0.125), hw: 0.62, h: 2.3, hp: 115, sp: 1.9, dmg: 7, reach: 2.2, wind: 0.75, cd: 1.9, act: 'slam', mass: 3.2, step: 0.75, armor: { hammer: 1.3, sword: 0.65, bow: 0.5 }, drops: [['essence', 3, 5, 1], ['iron_ore', 2, 4, 1], ['gold_ore', 1, 1, 0.5]], voice: [55, 'saw'] },
  bat: { name: 'Noctule', fem: true, model: bat, fly: true, hw: 0.36, h: 0.68, hp: 20, sp: 4.6, dmg: 2.6, reach: 0.95, wind: 0.45, cd: 2.6, act: 'melee', mass: 0.5, armor: { sword: 1.15, bow: 1.3, hammer: 0.8 }, drops: [['essence', 1, 1, 0.5]], voice: [880, 'square'] },
  lurker: { name: 'Gobeur', model: lurker, swim: true, hw: 0.42, h: 0.75, hp: 34, sp: 3.6, dmg: 3.6, reach: 1.15, wind: 0.4, cd: 2.4, act: 'melee', mass: 1, armor: { sword: 1.1, bow: 0.85 }, drops: [['fish', 1, 2, 1], ['essence', 1, 1, 0.65], ['crystal_small', 1, 1, 0.4]], voice: [120, 'sine'] },
  mole: { name: 'Fouisseur', model: mole, burrow: true, hw: 0.45, h: 0.95, hp: 46, sp: 3.1, dmg: 4, reach: 1.45, wind: 0.42, cd: 1.5, act: 'melee', mass: 1.4, armor: { hammer: 1.35, sword: 0.85, bow: 0.75 }, drops: [['essence', 1, 1, 0.65], ['gold_ore', 1, 1, 0.3], ['iron_ore', 1, 1, 0.25]], voice: [150, 'saw'] },
  wolf: { name: 'Loup de givre', model: wolf, pounce: true, hw: 0.36, h: 1.15, hp: 34, sp: 4.1, dmg: 3, reach: 1.25, wind: 0.26, cd: 1.3, act: 'melee', brain: true, mass: 0.9, armor: { sword: 1.15 }, drops: [['essence', 1, 1, 0.55], ['c_white', 1, 2, 0.6], ['crystal_small', 1, 1, 0.25]], voice: [230, 'saw'] },
  treant: { name: 'Sylvain, le Vieux Chêne', model: treant, hw: 0.85, h: 3.9, hp: 520, sp: 2.3, dmg: 6, reach: 3, wind: 0.8, cd: 1.9, act: 'slam', boss: true, mass: 7, step: 1.1, armor: { sword: 1.1, hammer: 0.85, bow: 0.8, blast: 1.2 }, drops: [['essence', 12, 16, 1], ['coin', 10, 16, 1], ['potion', 2, 3, 1]], voice: [48, 'saw'] },
  scarab: { name: 'Khepra, le Scarabée-roi', model: scarab, hw: 1, h: 1.9, hp: 640, sp: 3.1, dmg: 6, reach: 2.4, wind: 0.5, cd: 1.6, act: 'melee', boss: true, mass: 8, step: 1.1, armor: { hammer: 1.35, sword: 0.75, bow: 0.65 }, drops: [['essence', 14, 18, 1], ['gold', 4, 7, 1], ['coin', 12, 20, 1]], voice: [75, 'square'] },
  queen: { name: 'Mucia, la Reine des spores', model: queen, hw: 1.15, h: 1.95, hp: 560, sp: 3.4, dmg: 5, reach: 1.8, wind: 0.15, cd: 1.2, act: 'hop', boss: true, mass: 6, step: 1.1, armor: { sword: 1.2, hammer: 0.75 }, drops: [['essence', 12, 18, 1], ['gel', 8, 14, 1], ['coin', 12, 18, 1]], voice: [90, 'sine'], split: 'gel' },
  wraith: { name: 'Isvar, le Spectre de givre', model: wraith, hw: 0.42, h: 2.8, hp: 580, sp: 2.8, dmg: 5, reach: 1.8, wind: 0.6, cd: 1.7, act: 'bow', boss: true, mass: 4, step: 1.1, armor: { hammer: 1.3, bow: 0.75 }, drops: [['essence', 16, 20, 1], ['crystal', 6, 10, 1], ['coin', 14, 22, 1]], voice: [130, 'square'] },
  king: { name: 'Le Roi d’obsidienne', model: king, hw: 1, h: 4.4, hp: 1150, sp: 2.4, dmg: 8, reach: 3.4, wind: 0.8, cd: 1.8, act: 'slam', rock: true, boss: true, mass: 10, step: 1.1, armor: { hammer: 1.15, sword: 0.9, bow: 0.75 }, drops: [['essence', 30, 40, 1], ['gold', 10, 16, 1], ['crystal', 10, 16, 1], ['coin', 40, 60, 1]], voice: [32, 'saw'] },
  titan: { name: 'Titan', model: () => golem(0.24, true), hw: 1.15, h: 4.4, hp: 340, sp: 2, dmg: 10, reach: 3.6, wind: 0.9, cd: 2.1, act: 'slam', rock: true, boss: true, mass: 9, step: 1.1, armor: { hammer: 1.3, sword: 0.75, bow: 0.65 }, drops: [['essence', 14, 20, 1], ['gold', 3, 6, 1], ['crystal', 4, 8, 1], ['potion', 2, 3, 1]], voice: [38, 'saw'] },
};
export const modelOf = (k) => { const K = FOES[k]; return typeof K.model === 'function' ? (K.model = K.model()) : K.model; };
