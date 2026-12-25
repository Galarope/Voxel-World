// Carnet de découvertes : biomes, lieux, créatures. Aucun objectif imposé, juste le plaisir de trouver.
import { BIOMES } from '../world/generator.js';
import { STRUCTURES } from '../world/structures.js';
import { KINDS } from './Animals.js';
import { FOES } from '../combat/foes.js';
import { SHRINES } from '../world/sites.js';
import { NIGHTS } from './Foes.js';
import { DEPTHS } from './Depths.js';

export const ENTRIES = [
  ...Object.values(BIOMES).map((b) => ['biome_' + b.key, b.name, 'Biomes']),
  ...STRUCTURES.map((s) => ['place_' + s.key, s.name, 'Lieux']), ['cave', 'Grottes profondes', 'Lieux'], ['summit', 'Toit du monde', 'Lieux'], ['chest', 'Premier trésor', 'Lieux'], ['den', 'Donjon', 'Lieux'], ['vault', 'Chambre forte', 'Lieux'], ...Object.values(DEPTHS).map(([k, n]) => [k, n, 'Lieux']),
  ...Object.entries(SHRINES).map(([k, v]) => ['shrine_' + k, v.name, 'Voyage']), ...Object.entries(SHRINES).map(([k, v]) => ['seal_' + k, 'Sceau : ' + v.short, 'Voyage']), ['ride_horse', 'En selle', 'Voyage'], ['ride_boat', 'À flot', 'Voyage'], ['fish', 'Première prise', 'Voyage'], ['fish_gold', 'Carpe dorée', 'Voyage'], ['neighbor', 'Premier voisin', 'Voyage'], ['village', 'Un village est né', 'Voyage'], ['shop', 'Premier atelier', 'Voyage'], ['quest', 'Première mission', 'Voyage'], ['ending', 'La fin du voyage', 'Voyage'],
  ...Object.entries(KINDS).map(([k, v]) => ['pet_' + k, v.name, 'Amis']),
  ['crop_wheat', 'Premier blé', 'Ferme'], ['crop_carrot', 'Premières carottes', 'Ferme'], ['crop_tomato', 'Premières tomates', 'Ferme'], ['crop_pumpkin', 'Première citrouille', 'Ferme'], ['birth', 'Première naissance', 'Ferme'], ['milk', 'Lait frais', 'Ferme'], ['wool', 'Première tonte', 'Ferme'], ['bread', 'Pain maison', 'Ferme'],
  ...Object.entries(FOES).map(([k, v]) => ['foe_' + k, v.name, 'Ennemis']), ['awake', 'Gardien éveillé', 'Ennemis'],
  ...Object.entries(NIGHTS).map(([k, v]) => ['red_' + k, v.name, 'Nuits rouges']),
];
const FIGHT = ['Ennemis', 'Nuits rouges'], DEEP = Object.values(DEPTHS).map(([k]) => k);
/** Les combats n'entrent au carnet qu'en mode Aventure ; les grandes grottes, que là où elles existent */
export const entriesFor = (mode, caverns = true) => ENTRIES.filter((e) => (mode === 'adventure' || !FIGHT.includes(e[2])) && (caverns || !DEEP.includes(e[0])));
export class Discovery {
  constructor(game) { this.g = game; this.found = {}; this.t = 3; }
  find(key, title, sub) { if (this.found[key]) return; this.found[key] = Date.now(); const was = this.wait; this.g.ui.discover(title, sub, ...this.count()); this.g.audio.discover(); this.wait = this.g.rewards.ready; if (this.wait > (was ?? 0)) this.g.ui.toast('Le carnet vous réserve une récompense'); }
  get entries() { return entriesFor(this.g.mode, !!this.g.world?.gen.caverns); }
  count() { const l = this.entries; return [l.filter((e) => this.found[e[0]]).length, l.length]; }
  update(dt) {
    this.t -= dt; if (this.t > 0) return; this.t = 0.7; const { g } = this, p = g.player.pos, w = g.world, b = w.gen.biomeAt(p.x, p.z); g.biome = b; const x = Math.floor(p.x), z = Math.floor(p.z), top = w.topY(x, z);
    if (p.y < 34 && p.y < top - 8) { this.find('cave', 'Grottes profondes', 'Les cristaux brillent dans le noir'); return; }
    if (p.y > 92 && p.y < top + 3 && b === 'mountain') this.find('summit', 'Toit du monde', 'La vue valait bien l’ascension');
    if (Math.abs(p.y - top) < 12) this.find('biome_' + b, BIOMES[b].name, 'Nouveau biome découvert');
    for (let rz = -1; rz <= 1; rz++) for (let rx = -1; rx <= 1; rx++) { const s = w.gen.region(Math.floor(p.x / 104) + rx, Math.floor(p.z / 104) + rz); if (s && Math.hypot(s.x - p.x, s.z - p.z) < s.kind.r + 7 && Math.abs(p.y - s.y) < 18) this.find('place_' + s.kind.key, s.kind.name, 'Lieu découvert'); }
  }
  serialize() { return this.found; }
  deserialize(d) { this.found = d || {}; }
}
