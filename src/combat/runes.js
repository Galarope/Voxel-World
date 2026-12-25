// Runes des gardiens éveillés : on en sertit une par arme à la forge. La même rune, sertie de nouveau avec de l'éther, gagne un niveau.
// Ajouter une rune = une entrée ici, un objet rune_<clé> (world/blocks.js) et son effet dans apply().
import { T } from '../world/blocks.js';

export const MAX_RUNE = 3, ROMAN = ['', 'I', 'II', 'III'];
const pc = (v) => Math.round(v * 100) + ' %';
/** from : sanctuaire dont le gardien éveillé la laisse ; k : force par niveau */
export const RUNES = {
  life: { name: 'Rune de vie', from: 'oak', tile: 'rune_life', k: [0, 0.035, 0.055, 0.08], text: (n) => `Rend en vie ${pc(RUNES.life.k[n])} des dégâts` },
  fire: { name: 'Rune de feu', from: 'sand', tile: 'rune_fire', k: [0, 0.35, 0.55, 0.8], text: (n) => `Enflamme : ${pc(RUNES.fire.k[n])} du coup en plus, sur 3 s` },
  venom: { name: 'Rune de venin', from: 'spore', tile: 'rune_venom', k: [0, 0.3, 0.45, 0.65], text: (n) => `Empoisonne : ${pc(RUNES.venom.k[n])} du coup sur 6 s, et l’ennemi frappe moins fort` },
  frost: { name: 'Rune de givre', from: 'frost', tile: 'rune_frost', k: [0, 0.35, 0.5, 0.62], text: (n) => `Ralentit de ${pc(RUNES.frost.k[n])} pendant 3 s` },
  storm: { name: 'Rune de foudre', from: 'dark', tile: 'rune_storm', k: [0, 0.25, 0.35, 0.45], text: (n) => `La foudre saute sur ${n + 1} ennemis proches : ${pc(RUNES.storm.k[n])} du coup` },
};
export const runeOf = (site) => Object.keys(RUNES).find((k) => RUNES[k].from === site);
/** Ce qu'il faut pour sertir la rune r sur une arme qui porte déjà cur ({ k, n } ou null) ; null si elle est au plus haut */
export const runeCost = (cur, r) => (cur?.k === r ? (cur.n >= MAX_RUNE ? null : [['rune_' + r, 1], ['ether_ore', cur.n * 2]]) : [['rune_' + r, 1]]);

/** Le coup d'une arme sertie vient de porter : d, dégâts infligés à f */
export function apply(g, f, d, { k, n }) {
  const v = RUNES[k].k[n], p = f.pos, tile = T(RUNES[k].tile), puff = (m) => g.fx.sparks(p.x, p.y + f.h * 0.6, p.z, tile, m, 1.8, 0.45);
  if (k === 'life') { if (g.combat.alive && g.combat.heal(Math.min(2, d * v))) puff(3); return; }
  if (k === 'storm') { let left = n + 1, from = f; for (const o of g.foes.near(p.x, p.y + 1, p.z, 5.5)) { if (o === f || !left) continue; left--; g.combat.arc([from.pos.x, from.pos.y + from.h * 0.6, from.pos.z], [o.pos.x, o.pos.y + o.h * 0.6, o.pos.z]); g.foes.hit(o, { dmg: d * v, type: 'spike', point: [o.pos.x, o.pos.y + o.h * 0.6, o.pos.z], dir: [0, 0.3, 0], axes: [[[1, 0, 0], 0.25], [[0, 1, 0], 0.25], [[0, 0, 1], 0.25]] }); from = o; } if (left < n + 1) g.audio.zap(p.x, p.y + 1, p.z, 2); return; }
  if (f.dead) return; puff(6); const long = f.K.boss ? 0.6 : 1; // un gardien résiste en partie
  if (k === 'fire') { f.burn = 3; f.burnD = Math.max(f.burnD || 0, d * v / 3 * long); } else if (k === 'venom') { f.venom = 6; f.venomD = Math.min((f.venomD || 0) * 0.5 + d * v / 6 * long, f.max * 0.03); if (!f.weak) { f.weak = true; f.pow *= 0.8; } } else { f.chill = 3; f.slow = 1 - v * long; }
}
