// Butin des coffres : chaque lieu a le sien, à la mesure de ce qu'il faut affronter pour l'atteindre.
import { B } from '../world/blocks.js';

const some = (a, b) => a + (Math.random() * (b - a + 1) | 0);
/** sure : toujours là ; pool : [bloc, min, max] tirés au sort (rolls fois, sans doublon) ; adv : seulement en Aventure */
export const LOOT = {
  well: { rolls: 2, adv: [['essence', 1, 2], ['gel', 2, 4], ['potion', 1, 1]], sure: [['bucket', 1, 1]], pool: [['compost', 6, 12], ['clay', 8, 16], ['fish', 2, 4], ['wheat_seeds', 4, 8], ['cobble', 16, 32], ['coin', 2, 5]] },
  cottage: { rolls: 4, adv: [['essence', 1, 3], ['arrow', 6, 12]], sure: [['bread', 2, 3]], pool: [['wheat_seeds', 5, 10], ['pumpkin_seeds', 3, 6], ['carrot', 4, 8], ['tomato', 4, 8], ['lamp', 2, 4], ['glass', 8, 16], ['stairs_brick', 8, 16], ['c_pink', 10, 20], ['c_cyan', 10, 20], ['egg', 1, 3], ['coin', 3, 6], ['scroll', 1, 1]] },
  camp: { rolls: 3, adv: [['essence', 2, 4], ['arrow', 12, 22], ['potion', 1, 2]], sure: [['torch', 8, 16]], pool: [['tnt', 2, 5], ['firework', 4, 8], ['crate', 1, 2], ['planks_dark', 16, 32], ['fish_grilled', 2, 3], ['ladder', 6, 12], ['iron_ore', 2, 4], ['coin', 4, 8], ['scroll', 1, 1]] },
  tower: { rolls: 3, adv: [['essence', 3, 5], ['arrow', 14, 26], ['spikes', 3, 6], ['potion', 1, 2]], sure: [['metal', 2, 3]], pool: [['gold', 1, 2], ['cable', 10, 20], ['lever', 1, 3], ['door_metal', 1, 2], ['dart', 1, 2], ['crystal_small', 3, 6], ['stone_bricks', 24, 48], ['coin', 6, 12]] },
  island: { rolls: 3, adv: [['essence', 4, 6], ['potion', 2, 2]], sure: [['crystal', 3, 5], ['trampoline', 2, 3]], pool: [['platform', 4, 8], ['fan', 1, 3], ['firework', 6, 10], ['phantom', 4, 8], ['leaves_cherry', 12, 24], ['gold', 1, 2], ['coin', 8, 14]] },
  circle: { rolls: 2, adv: [['essence', 5, 8], ['potion', 2, 3]], sure: [['gold', 2, 3], ['crystal', 2, 4]], pool: [['rune', 4, 8], ['phantom', 4, 8], ['sensor', 1, 2], ['clock', 1, 2], ['marble', 24, 40], ['coin', 10, 18]] },
  pyramid: { rolls: 3, adv: [['essence', 10, 14], ['potion', 3, 4]], sure: [['gold', 5, 7], ['crystal', 6, 9], ['coin', 16, 26]], pool: [['mega_tnt', 1, 2], ['metal', 4, 7], ['rune', 6, 12], ['dart', 2, 4], ['sandstone', 32, 64], ['clock', 1, 2]] },
  dungeon: { rolls: 2, adv: [['essence', 3, 5], ['arrow', 8, 16]], sure: [['coin', 5, 10]], pool: [['metal', 2, 4], ['gold', 1, 2], ['crystal', 2, 3], ['cable', 10, 20], ['dart', 1, 2], ['tnt', 2, 4], ['rune', 3, 6], ['potion', 1, 1], ['soup', 1, 2], ['scroll', 1, 1], ['dungeon_brick', 16, 32]] },
  vault: { rolls: 3, adv: [['essence', 12, 17], ['potion', 3, 4]], sure: [['gold', 6, 9], ['crystal', 6, 10], ['coin', 24, 36]], pool: [['metal', 6, 10], ['mega_tnt', 1, 2], ['obsidian', 12, 24], ['rune', 10, 18], ['turret', 1, 2], ['stew', 2, 3]] },
  any: { rolls: 3, adv: [['essence', 1, 2], ['arrow', 8, 16], ['potion', 1, 1]], sure: [], pool: [['planks_oak', 12, 24], ['glass', 6, 12], ['metal', 2, 3], ['gold', 1, 1], ['tnt', 2, 4], ['firework', 3, 6], ['crystal', 3, 6], ['platform', 3, 6], ['cable', 8, 16], ['bricks', 12, 24], ['marble', 10, 20], ['lamp', 3, 5], ['note', 2, 4], ['compost', 4, 8]] },
};
const FIGHT = ['turret', 'potion', 'spikes', 'arrow', 'essence']; // sans objet hors de l'Aventure

/** Tirage d'un coffre → [[id, quantité]…] */
export function roll(place, adventure) {
  const L = LOOT[place] || LOOT.any, pool = L.pool.filter(([k]) => adventure || !FIGHT.includes(k)), out = [...(adventure ? L.adv : []), ...L.sure];
  for (let i = 0; i < L.rolls && pool.length; i++) out.push(...pool.splice((Math.random() * pool.length) | 0, 1)); return out.map(([k, a, b]) => [B[k], some(a, b)]);
}
