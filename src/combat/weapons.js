// Armes : chiffres, forme des entailles dans les corps en voxels, et modèles tenus en main.
import * as THREE from 'three';
import { makePart, gridGeometry } from './VoxelBody.js';

export const TIER_DMG = [1, 1.45, 2, 2.75];
/**
 * wind : délai avant l'impact ; cd : temps entre deux coups ; arc : demi-angle balayé (radians)
 * bite(dir, side, up) : axes de l'entaille [direction, demi-longueur en m] — les voxels les plus proches partent en premier
 */
export const WEAPONS = [
  { key: 'sword', names: ['Épée de pierre', 'Épée de fer', 'Épée d’or', 'Épée de cristal'], dmg: 5.5, cd: 0.4, wind: 0.07, reach: 2.4, arc: 0.85, max: 4, knock: 4, tip: 'Rapide, tranche et sectionne', special: 'Triple estoc', scd: 6,
    bite: (d, s, u) => [[d, 0.5], [s, 0.62], [u, 0.085]], stab: (d, s, u) => [[d, 0.95], [s, 0.1], [u, 0.17]] },
  { key: 'hammer', names: ['Marteau de pierre', 'Marteau de fer', 'Marteau d’or', 'Marteau de cristal'], dmg: 11, cd: 1.4, wind: 0.34, reach: 3.4, arc: 0.4, max: 1, knock: 11, stun: 0.7, splash: 1.7, tip: 'Très lent, broie et repousse', special: 'Colonnes d’éclair', scd: 9,
    bite: (d, s, u) => [[d, 0.34], [s, 0.36], [u, 0.36]] },
  { key: 'bow', names: ['Arc simple', 'Arc renforcé', 'Arc doré', 'Arc de cristal'], dmg: 10, cd: 0.25, draw: 0.8, knock: 3.5, tip: 'À distance, perce jusqu’au cœur', special: 'Flèche explosive', scd: 8,
    bite: (d, s, u) => [[d, 1.1], [s, 0.1], [u, 0.1]] },
];
/** La pioche : seul outil qui casse les blocs */
export const PICK = { key: 'pick', names: ['Pioche de pierre', 'Pioche de fer', 'Pioche d’or', 'Pioche de cristal'] };
/** Prix d'une arme : la première nuit paie à peine le premier palier, le dernier demande une bonne semaine */
export const COSTS = [null, [['metal', 8], ['essence', 22]], [['metal', 10], ['gold', 8], ['essence', 60]], [['gold', 12], ['crystal', 20], ['essence', 140]]];
/** La pioche ne sert pas à se battre : moitié moins d'essence */
export const DIG_COSTS = [null, [['metal', 6], ['essence', 11]], [['gold', 8], ['essence', 30]], [['crystal', 16], ['essence', 70]]];
/** En Exploration, pas d'essence : la pioche s'améliore avec ce que l'on trouve */
export const PICK_COSTS = [null, [['metal', 4], ['planks_oak', 8]], [['gold', 4], ['metal', 6]], [['crystal', 12], ['gold', 6]]];
export const ARMOR = { names: ['Sans armure', 'Armure de fer', 'Armure d’or', 'Armure de cristal'], cut: [1, 0.8, 0.64, 0.5], costs: [null, [['metal', 14], ['essence', 18]], [['metal', 10], ['gold', 10], ['essence', 50]], [['gold', 12], ['crystal', 22], ['essence', 120]]] };
export const HEAL = 8;

const MAT = [['stone', 'cobble', 0], ['metal', 'c_gray', 0], ['gold', 'c_orange', 0], ['crystal', 'c_cyan', 90]], GRIP = 'planks_dark';
const PAINT = {
  sword(t) { // lame vers le haut, tranchant selon x
    const [a, b, g] = MAT[t]; return makePart('sword', [7, 27, 3], [3.5, 3, 1.5], [0, 0, 0], (x, y, z) => {
      if (y < 5) return x > 2 && x < 5 && z === 1 && (y > 0 || x === 3) ? (y === 0 ? b : y % 2 ? GRIP : 'log_oak') : y < 1 && x > 1 && x < 5 ? b : 0; if (y < 7) return y === 5 || x === 0 || x === 6 ? (z === 1 || (x > 1 && x < 5) ? b : 0) : x > 1 && x < 5 ? b : 0;
      if (z !== 1) return 0; const w = y > 25 ? 0 : y > 23 ? 1 : 2; return Math.abs(x - 3) <= w - (y > 21 && w === 2 ? 0 : 0) && Math.abs(x - 3) < 3 ? [x === 3 ? b : a, g] : 0; });
  },
  hammer(t) {
    const [a, b, g] = MAT[t]; return makePart('hammer', [15, 25, 8], [7.5, 5, 4], [0, 0, 0], (x, y, z) => {
      if (y >= 16) { const e = (x === 0 || x === 14) + (y === 16 || y === 24) + (z === 0 || z === 7); if (e > 1) return 0; return x < 3 || x > 11 ? [b, g] : x === 7 || x === 6 || x === 8 ? (y === 16 || y === 24 || z === 0 || z === 7 ? 'gold' : a) : [a, g]; }
      return x > 5 && x < 9 && z > 2 && z < 5 ? (y < 6 && y % 2 ? GRIP : 'log_oak') : 0; });
  },
  bow(t) {
    const [a, b, g] = MAT[t]; return makePart('bow', [3, 31, 9], [1.5, 15.5, 1.5], [0, 0, 0], (x, y, z) => { const q = Math.abs(y - 15), c = Math.round(q * q * 0.03); if (q > 15 || (z !== c && z !== c + 1)) return 0; return q < 3 ? (x === 1 || z === c ? GRIP : 0) : x !== 1 ? 0 : q > 11 ? [a, g] : t ? (q % 4 === 0 ? [b, g] : 'log_oak') : 'log_oak'; });
  },
  pick(t) { // tête en arc, pointes vers le bas
    const [a, b, g] = MAT[t]; return makePart('pick', [19, 25, 4], [9.5, 5, 2], [0, 0, 0], (x, y, z) => {
      const q = Math.abs(x - 9), top = 24 - Math.round(q * q * 0.085), w = q > 6 ? 2 : 3, mid = z === 1 || z === 2; if (y <= top && y > top - w && (mid || q < 3)) return [q < 3 || q > 7 ? b : a, g];
      return x > 7 && x < 11 && mid && y < 23 && (x === 9 || z === 1) ? (y < 6 && y % 2 ? GRIP : 'log_oak') : 0; });
  },
  arrow: () => makePart('arrow', [3, 3, 26], [1.5, 1.5, 0], [0, 0, 0], (x, y, z) => { const m = x === 1 && y === 1; return z < 3 ? (z ? (x === 1 || y === 1 ? 'metal' : 0) : m ? 'metal' : 0) : z > 21 ? (x === 1 || y === 1 ? 'c_white' : 0) : m ? 'planks_oak' : 0; }),
};
const cache = new Map();
export function weaponGeometry(key, tier = 0, S = 0.034) { const k = key + tier + S; let g = cache.get(k); if (!g) { const p = PAINT[key](tier); g = gridGeometry(p, p.tile, p.glow, S); g.userData.keep = true; cache.set(k, g); } return g; }

/** Arc en trois pièces (poignée, branche haute, branche basse) : les branches plient quand on tire */
export function bowGeometry(t) { const k = 'bow3' + t; let g = cache.get(k); if (!g) { const p = PAINT.bow(t), nx = 3, nz = 9, cut = (keep) => { const c = p.tile.slice(); for (let i = 0; i < c.length; i++) { const y = Math.floor(i / (nx * nz)); if (!keep(y)) c[i] = 0; } return gridGeometry(p, c, p.glow, 0.034); }; g = [cut((y) => Math.abs(y - 15) < 4), cut((y) => y >= 18), cut((y) => y <= 12)]; g.forEach((q) => { q.userData.keep = true; }); cache.set(k, g); } return g; }

/** Icônes : même rendu que les blocs, pour les armes et la pioche */
export function weaponIcons(renderer, scene, cam, mat, shot) {
  const icons = {}; for (const w of [...WEAPONS, PICK]) for (let t = 0; t < 4; t++) { const m = new THREE.Mesh(weaponGeometry(w.key, t), mat), g = new THREE.Group(); m.frustumCulled = false; m.position.y = w.key === 'bow' ? 0 : -0.34; if (w.key === 'bow') m.rotation.y = 0.9; g.add(m); g.scale.setScalar(w.key === 'bow' ? 1.25 : 1.35); g.rotation.set(0, 0.35, -0.72); scene.add(g); renderer.clear(); renderer.render(scene, cam); icons[w.key + t] = shot(); scene.remove(g); } return icons;
}
