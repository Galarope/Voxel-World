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

/** armor : multiplicateur des dégâts selon l'arme ; act : comportement ; brain : perdre la tête est mortel */
export const FOES = {
  walker: { name: 'Rôdeur', model: walker, hw: 0.32, h: 1.8, hp: 24, sp: 2.7, dmg: 3, reach: 1.5, wind: 0.38, cd: 1.1, act: 'melee', brain: true, mass: 1, armor: { sword: 1.15 }, drops: [['essence', 1, 1, 0.8], ['iron_ore', 1, 2, 0.25], ['torch', 1, 2, 0.2]], voice: [95, 'saw'] },
  archer: { name: 'Archer d’os', model: archer, hw: 0.3, h: 1.85, hp: 19.2, sp: 2.4, dmg: 3, reach: 1.4, wind: 0.75, cd: 2.1, act: 'bow', brain: true, mass: 0.8, armor: { hammer: 1.35, bow: 0.7 }, drops: [['essence', 1, 1, 0.8], ['arrow', 2, 6, 1]], voice: [210, 'square'] },
  gel: { name: 'Gelée', model: () => gel(0.1), hw: 0.45, h: 0.72, hp: 14.4, sp: 3, dmg: 2, reach: 0.95, wind: 0.1, cd: 1, act: 'hop', mass: 0.8, armor: { sword: 1.25, hammer: 0.7 }, drops: [['gel', 1, 2, 1], ['essence', 1, 1, 0.3]], voice: [160, 'sine'], split: 'gelbaby' },
  gelbaby: { name: 'Petite gelée', model: () => gel(0.058), hw: 0.26, h: 0.42, hp: 4.8, sp: 3.3, dmg: 1, reach: 0.7, wind: 0.1, cd: 1, act: 'hop', mass: 0.5, armor: {}, drops: [['gel', 1, 1, 0.5]], voice: [320, 'sine'] },
  boomer: { name: 'Boumeur', model: boomer, hw: 0.4, h: 1.15, hp: 15.6, sp: 3.1, dmg: 10, reach: 2.3, wind: 1.05, cd: 9, act: 'fuse', mass: 0.8, armor: {}, drops: [['tnt', 1, 1, 0.35], ['coal_ore', 1, 2, 0.6], ['essence', 1, 1, 0.8]], voice: [140, 'square'] },
  golem: { name: 'Golem gardien', model: () => golem(0.125), hw: 0.62, h: 2.3, hp: 69.6, sp: 1.8, dmg: 6, reach: 2.2, wind: 0.75, cd: 1.9, act: 'slam', mass: 3.2, step: 0.75, armor: { hammer: 1.3, sword: 0.65, bow: 0.5 }, drops: [['essence', 4, 7, 1], ['iron_ore', 2, 5, 1], ['gold_ore', 1, 2, 0.6]], voice: [55, 'saw'] },
  titan: { name: 'Titan', model: () => golem(0.24, true), hw: 1.15, h: 4.4, hp: 204, sp: 2, dmg: 9, reach: 3.6, wind: 0.9, cd: 2.1, act: 'slam', rock: true, boss: true, mass: 9, step: 1.1, armor: { hammer: 1.3, sword: 0.75, bow: 0.65 }, drops: [['essence', 14, 20, 1], ['gold', 3, 6, 1], ['crystal', 4, 8, 1], ['potion', 2, 3, 1]], voice: [38, 'saw'] },
};
export const modelOf = (k) => { const K = FOES[k]; return typeof K.model === 'function' ? (K.model = K.model()) : K.model; };
