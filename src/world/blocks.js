// Registre des blocs. Pour ajouter un bloc : une ligne ici + (si besoin) une texture dans tiles.js
// et/ou un modèle dans models.js. Les id sont sauvegardés : ne jamais les réutiliser.
import { ON, META } from './constants.js';

export const BLOCKS = [];       // par id
export const B = {};            // B.stone -> id
export const TILE_NAMES = [];   // index de couche de texture -> nom
const tileIndex = new Map();
const tile = (n) => {
  if (!tileIndex.has(n)) { tileIndex.set(n, TILE_NAMES.length); TILE_NAMES.push(n); }
  return tileIndex.get(n);
};
export const T = (n) => tile(n);

/**
 * tiles : 'x' | [haut, côté, bas]   on : idem, état activé   front : texture de la face orientée
 * shape : 'cube' | 'model' | 'water' | 'none'
 * cat   : catégorie d'inventaire (null = non listé)
 * snd   : famille sonore ; hard : secondes pour casser en exploration
 */
function def(id, key, name, tiles, o = {}) {
  const arr = (t) => (Array.isArray(t) ? t : [t, t, t]).map(tile);
  const b = {
    id, key, name, tiles: arr(tiles), cat: 'nature', shape: 'cube', snd: 'stone', hard: 0.6,
    light: 0, lightOn: null, opaque: true, solid: true, ...o,
  };
  if (b.shape !== 'cube' || b.translucent) b.opaque = false;
  b.onTiles = o.on ? arr(o.on) : b.tiles;
  b.frontTile = o.front ? tile(o.front) : -1;
  b.frontOn = o.frontOn ? tile(o.frontOn) : b.frontTile;
  if (b.lightOn === null) b.lightOn = b.light;
  BLOCKS[id] = b; B[key] = id;
}

def(0, 'air', 'Air', 'stone', { shape: 'none', solid: false, cat: null });
// — Nature
def(1, 'grass', 'Herbe', ['grass_top', 'grass_side', 'dirt'], { snd: 'grass', hard: 0.35 });
def(2, 'dirt', 'Terre', 'dirt', { snd: 'dirt', hard: 0.3 });
def(3, 'stone', 'Pierre', 'stone', { hard: 0.9 });
def(4, 'sand', 'Sable', 'sand', { snd: 'sand', hard: 0.3, gravity: true });
def(5, 'water', 'Eau', 'water', { shape: 'water', solid: false, snd: 'water', replace: true });
def(6, 'log_oak', 'Bûche de chêne', ['log_oak_top', 'log_oak', 'log_oak_top'], { snd: 'wood', cat: 'nature' });
def(7, 'leaves_oak', 'Feuillage de chêne', 'leaves_oak', { snd: 'leaves', hard: 0.15, leaves: true });
def(8, 'planks_oak', 'Planches de chêne', 'planks_oak', { snd: 'wood', cat: 'build' });
def(9, 'glass', 'Verre', 'glass', { snd: 'glass', hard: 0.2, translucent: true, cat: 'build' });
def(10, 'cobble', 'Pavés', 'cobble', { hard: 0.9, cat: 'build' });
def(11, 'gravel', 'Gravier', 'gravel', { snd: 'sand', hard: 0.35, gravity: true });
def(12, 'snow_grass', 'Herbe enneigée', ['snow', 'snow_side', 'dirt'], { snd: 'snow', hard: 0.35 });
def(13, 'snow', 'Neige', 'snow', { snd: 'snow', hard: 0.2 });
def(14, 'ice', 'Glace', 'ice', { snd: 'glass', hard: 0.3, translucent: true, slippery: true });
def(15, 'log_birch', 'Bûche de bouleau', ['log_birch_top', 'log_birch', 'log_birch_top'], { snd: 'wood' });
def(16, 'leaves_birch', 'Feuillage de bouleau', 'leaves_birch', { snd: 'leaves', hard: 0.15, leaves: true });
def(17, 'log_pine', 'Bûche de sapin', ['log_pine_top', 'log_pine', 'log_pine_top'], { snd: 'wood' });
def(18, 'leaves_pine', 'Aiguilles de sapin', 'leaves_pine', { snd: 'leaves', hard: 0.15, leaves: true });
def(19, 'leaves_cherry', 'Fleurs de cerisier', 'leaves_cherry', { snd: 'leaves', hard: 0.15, leaves: true });
def(20, 'leaves_autumn', 'Feuillage d’automne', 'leaves_autumn', { snd: 'leaves', hard: 0.15, leaves: true });
def(21, 'cactus', 'Cactus', ['cactus_top', 'cactus', 'cactus_top'], { snd: 'leaves', hard: 0.3 });
def(22, 'sandstone', 'Grès', ['sandstone_top', 'sandstone', 'sandstone_top'], { hard: 0.7 });
def(23, 'coal_ore', 'Minerai de charbon', 'coal_ore', { hard: 1 });
def(24, 'iron_ore', 'Minerai de fer', 'iron_ore', { hard: 1.2 });
def(25, 'gold_ore', 'Minerai d’or', 'gold_ore', { hard: 1.3 });
def(26, 'crystal', 'Cristal lumineux', 'crystal', { snd: 'glass', hard: 0.6, light: 11 });
def(27, 'bedrock', 'Roche-mère', 'bedrock', { hard: Infinity, cat: null });
def(28, 'dry_grass', 'Herbe dorée', ['dry_grass_top', 'dry_grass_side', 'dirt'], { snd: 'grass', hard: 0.35 });
def(29, 'clay', 'Argile', 'clay', { snd: 'dirt', hard: 0.4 });
def(30, 'moss', 'Pierre moussue', 'moss', { hard: 0.9 });
def(36, 'leaves_mush', 'Chapeau de champignon', 'mush_cap', { snd: 'leaves', hard: 0.2 });
def(37, 'mush_stem', 'Pied de champignon', 'mush_stem', { snd: 'wood', hard: 0.3 });
def(38, 'pumpkin', 'Citrouille', ['pumpkin_top', 'pumpkin', 'pumpkin_top'], { snd: 'wood', hard: 0.4, front: 'pumpkin_face', orient: 'h6' });
// — Construction
def(31, 'planks_birch', 'Planches claires', 'planks_birch', { snd: 'wood', cat: 'build' });
def(32, 'planks_dark', 'Planches sombres', 'planks_dark', { snd: 'wood', cat: 'build' });
def(33, 'stone_bricks', 'Pierre taillée', 'stone_bricks', { hard: 0.9, cat: 'build' });
def(34, 'bricks', 'Briques', 'bricks', { hard: 0.9, cat: 'build' });
def(35, 'metal', 'Métal', 'metal', { snd: 'metal', hard: 1.1, cat: 'build' });
def(39, 'gold', 'Bloc d’or', 'gold', { snd: 'metal', hard: 1.1, cat: 'build' });
def(40, 'lamp', 'Lanterne', 'lamp', { snd: 'glass', hard: 0.3, light: 15, cat: 'build' });
def(41, 'torch', 'Torche', ['torch_fire', 'planks_oak', 'planks_oak'], { shape: 'model', solid: false, snd: 'wood', hard: 0.05, light: 13, orient: 'attach', cat: 'build' });
def(58, 'marble', 'Marbre', 'marble', { hard: 0.9, cat: 'build' });
def(59, 'slate', 'Ardoise', 'slate', { hard: 0.9, cat: 'build' });
def(60, 'slab_oak', 'Dalle de chêne', 'planks_oak', { shape: 'model', model: 'slab', orient: 'slab', snd: 'wood', cat: 'build' });
def(61, 'slab_stone', 'Dalle de pierre', 'stone_bricks', { shape: 'model', model: 'slab', orient: 'slab', cat: 'build' });
def(62, 'slab_brick', 'Dalle de brique', 'bricks', { shape: 'model', model: 'slab', orient: 'slab', cat: 'build' });
def(63, 'stairs_oak', 'Escalier de chêne', 'planks_oak', { shape: 'model', model: 'stairs', orient: 'stairs', snd: 'wood', cat: 'build' });
def(64, 'stairs_stone', 'Escalier de pierre', 'stone_bricks', { shape: 'model', model: 'stairs', orient: 'stairs', cat: 'build' });
def(65, 'stairs_brick', 'Escalier de brique', 'bricks', { shape: 'model', model: 'stairs', orient: 'stairs', cat: 'build' });
def(66, 'fence', 'Barrière en bois', 'planks_oak', { shape: 'model', connect: 'fence', snd: 'wood', cat: 'build' });
def(67, 'fence_metal', 'Grille en métal', 'metal', { shape: 'model', connect: 'fence', snd: 'metal', cat: 'build' });
def(68, 'ladder', 'Échelle', 'planks_oak', { shape: 'model', orient: 'wall', solid: false, climb: true, snd: 'wood', hard: 0.2, cat: 'build' });
def(69, 'slab_marble', 'Dalle de marbre', 'marble', { shape: 'model', model: 'slab', orient: 'slab', cat: 'build' });
// — Couleurs
export const COLORS = [
  ['white', 'blanc', '#f4f1ea'], ['gray', 'gris', '#8d96a3'], ['black', 'noir', '#343842'], ['red', 'rouge', '#e2504a'],
  ['orange', 'orange', '#f2913d'], ['yellow', 'jaune', '#f8cf4b'], ['lime', 'vert clair', '#9bd04f'], ['green', 'vert', '#4a9d58'],
  ['cyan', 'turquoise', '#3fbfb8'], ['blue', 'bleu', '#4a7fe0'], ['purple', 'violet', '#9561d4'], ['pink', 'rose', '#f28cb4'],
];
COLORS.forEach(([k, n], i) => def(42 + i, 'c_' + k, 'Bloc ' + n, 'c_' + k, { snd: 'wool', hard: 0.4, cat: 'color' }));
export const GLASS_COLORS = [['red', 'rouge', '#ff6f66'], ['yellow', 'jaune', '#ffd75a'], ['green', 'vert', '#6fdc7c'], ['blue', 'bleu', '#62a4ff']];
GLASS_COLORS.forEach(([k, n], i) => def(54 + i, 'glass_' + k, 'Verre ' + n, 'glass_' + k, { snd: 'glass', hard: 0.2, translucent: true, cat: 'color' }));
// — Mécanismes
def(70, 'door', 'Porte en bois', 'door_wood', { shape: 'model', orient: 'door', snd: 'wood', cat: 'mech', use: true, sink: true, tip: 'Clic droit ou signal pour ouvrir' });
def(71, 'door_metal', 'Porte blindée', 'door_metal', { shape: 'model', orient: 'door', snd: 'metal', cat: 'mech', sink: true, tip: 'S’ouvre uniquement avec un signal' });
def(72, 'lever', 'Levier', 'cobble', { shape: 'model', solid: false, orient: 'attach', snd: 'wood', hard: 0.1, cat: 'mech', use: true, source: true, tip: 'Interrupteur : alimente les blocs voisins' });
def(73, 'button', 'Bouton', 'c_red', { shape: 'model', solid: false, orient: 'attach', snd: 'stone', hard: 0.1, cat: 'mech', use: true, source: true, tip: 'Impulsion d’une seconde' });
def(74, 'plate', 'Plaque de pression', 'metal', { shape: 'model', solid: false, snd: 'metal', hard: 0.1, cat: 'mech', source: true, tip: 'Activée quand on marche dessus' });
def(75, 'cable', 'Câble', 'cable', { on: 'cable_on', shape: 'model', solid: false, connect: 'cable', snd: 'wool', hard: 0.05, cat: 'mech', tip: 'Transporte le signal, dans toutes les directions' });
def(76, 'inverter', 'Inverseur', 'mech', { front: 'inv_front', frontOn: 'inv_front_on', orient: 'dir6', snd: 'metal', cat: 'mech', tip: 'Émet par la face avant tant que l’arrière n’est pas alimenté' });
def(77, 'clock', 'Horloge', 'clock', { on: 'clock_on', snd: 'metal', cat: 'mech', source: true, use: true, tip: 'Émet un signal périodique — clic droit : vitesse' });
def(78, 'slamp', 'Lampe à signal', 'slamp', { on: 'slamp_on', lightOn: 15, snd: 'glass', hard: 0.3, cat: 'mech', sink: true, tip: 'S’allume quand elle est alimentée' });
def(79, 'tnt', 'TNT', ['tnt_top', 'tnt', 'tnt_top'], { snd: 'grass', hard: 0.1, cat: 'mech', use: true, sink: true, tip: 'Clic droit ou signal : boum !' });
def(80, 'mega_tnt', 'Méga TNT', ['tnt_top', 'mega_tnt', 'tnt_top'], { snd: 'grass', hard: 0.1, cat: 'mech', use: true, sink: true, tip: 'Très, très gros boum' });
def(81, 'platform', 'Plateforme mobile', 'platform', { front: 'platform_front', orient: 'dir6', snd: 'metal', cat: 'mech', use: true, sink: true, tip: 'Avance dans le sens de la flèche jusqu’à un obstacle ou une borne' });
def(82, 'stop', 'Borne d’arrêt', 'stop', { on: 'stop_on', snd: 'metal', cat: 'mech', use: true, sink: true, tip: 'Arrête les plateformes à son niveau ; activée, elle les appelle' });
def(83, 'note', 'Bloc musical', 'note', { snd: 'wood', cat: 'mech', use: true, sink: true, tip: 'Joue une note — clic droit : note suivante' });
def(84, 'firework', 'Feu d’artifice', ['fw_top', 'fw', 'fw_top'], { snd: 'grass', hard: 0.1, cat: 'mech', use: true, sink: true, tip: 'Clic droit ou signal : lance une fusée' });
def(85, 'phantom', 'Bloc fantôme', 'phantom', { on: 'phantom_on', shape: 'model', snd: 'glass', cat: 'mech', sink: true, tip: 'Devient traversable quand il est alimenté' });
def(86, 'trampoline', 'Trampoline', ['tramp_top', 'tramp', 'tramp'], { snd: 'bounce', hard: 0.4, cat: 'mech', bouncy: true, tip: 'Boing !' });
def(87, 'fan', 'Souffleur', 'mech', { front: 'fan', frontOn: 'fan_on', orient: 'dir6', snd: 'metal', cat: 'mech', use: true, sink: true, tip: 'Propulse tout ce qui passe devant lui' });
def(88, 'sensor', 'Capteur solaire', ['sensor', 'mech', 'mech'], { on: ['sensor_on', 'mech', 'mech'], snd: 'glass', cat: 'mech', source: true, tip: 'Émet un signal la nuit' });
def(89, 'crate', 'Coffre de rangement', 'planks_birch', { shape: 'model', orient: 'h4', snd: 'wood', cat: 'build', use: true, tip: 'Clic droit : ranger ses affaires (exploration et aventure)' });
def(90, 'chest', 'Coffre au trésor', 'planks_dark', { shape: 'model', orient: 'h4', snd: 'wood', cat: 'mech', use: true, tip: 'Contient une surprise' });
// — Aventure : base et défenses
def(91, 'hearth', 'Foyer', 'cobble', { shape: 'model', snd: 'stone', light: 14, cat: 'build', use: true, tip: 'Posez-le où vous voulez : votre base est là, et la minimap en montre toujours la direction' });
def(92, 'spikes', 'Piques', 'metal', { shape: 'model', solid: false, snd: 'metal', hard: 0.4, cat: 'mech', tip: 'Blessent tout ce qui marche dessus' });
def(93, 'turret', 'Tourelle', 'planks_dark', { shape: 'model', snd: 'wood', cat: 'mech', tip: 'Tire toute seule sur les ennemis à portée' });
// — Plantes
const plant = (id, key, name, tiles, o = {}) => def(id, key, name, tiles, { shape: 'model', solid: false, snd: 'leaves', hard: 0.02, plant: true, sway: true, ...o });
plant(100, 'tallgrass', 'Hautes herbes', 'grass_blade', { replace: true });
plant(101, 'flower_red', 'Coquelicot', ['petal_red', 'stem', 'stem']);
plant(102, 'flower_yellow', 'Tournesol', ['petal_yellow', 'stem', 'stem']);
plant(103, 'flower_blue', 'Bleuet', ['petal_blue', 'stem', 'stem']);
plant(104, 'mushroom', 'Champignon', ['petal_red', 'mush_stem', 'mush_stem'], { sway: false });
plant(105, 'glowshroom', 'Champignon luisant', ['glow_cap', 'mush_stem', 'mush_stem'], { light: 9, sway: false });
plant(106, 'dead_bush', 'Buisson sec', 'log_oak', { replace: true });
plant(107, 'dry_tall', 'Herbes dorées', 'dry_blade', { replace: true });
plant(108, 'lavender', 'Lavande', ['petal_purple', 'stem', 'stem']);
plant(109, 'crystal_small', 'Éclat de cristal', 'crystal', { light: 7, snd: 'glass', sway: false, orient: 'attach', plant: false });

// — Objets d'inventaire : jamais posés dans le monde
const item = (id, key, name, tiles, tip) => def(id, key, name, tiles, { shape: 'model', solid: false, item: true, cat: null, snd: 'glass', tip });
item(111, 'essence', 'Essence', 'essence', 'Laissée par les ennemis — améliore les armes');
item(112, 'arrow', 'Flèche', 'planks_oak', 'Munition de l’arc — se ramasse là où elle est tombée');
item(113, 'potion', 'Potion de soin', 'c_red', 'Rend 8 points de vie');
item(114, 'gel', 'Gelée', 'gel', 'Sert à préparer des potions');

// — Ferme : cultures (stade 0-3 dans les bits 0-1), équipement, récoltes. Règles : systems/Farm.js
def(94, 'farmland', 'Terre labourée', ['farmland', 'dirt', 'dirt'], { on: ['farmland_wet', 'dirt', 'dirt'], shape: 'model', snd: 'dirt', hard: 0.3, cat: 'farm', tip: 'Plantez-y des graines ; elle reste humide près de l’eau, sous la pluie ou près d’un arroseur' });
const crop = (id, key, name, tiles) => plant(id, key, name, tiles, { cat: null, crop: true });
crop(95, 'wheat_crop', 'Blé', 'wheat_green'); crop(96, 'carrot_crop', 'Carottes', 'crop_leaf'); crop(97, 'tomato_crop', 'Tomates', 'crop_leaf'); crop(98, 'pumpkin_crop', 'Plant de citrouille', 'crop_leaf');
def(99, 'sprinkler', 'Arroseur', 'metal', { shape: 'model', solid: false, snd: 'metal', hard: 0.2, cat: 'farm', tip: 'Garde la terre humide sur 9 × 9 cases' });
def(129, 'hay', 'Botte de paille', ['hay_top', 'hay', 'hay_top'], { snd: 'grass', hard: 0.3, cat: 'farm' });
def(130, 'trough', 'Mangeoire', 'planks_oak', { shape: 'model', orient: 'h4', snd: 'wood', hard: 0.4, cat: 'farm', use: true, tip: 'Remplissez-la de blé, de légumes ou de graines : vos animaux viennent s’y nourrir et font des petits' });
def(131, 'scarecrow', 'Épouvantail', 'planks_oak', { shape: 'model', orient: 'h4', snd: 'wood', hard: 0.3, cat: 'farm', tip: 'Les cultures poussent plus vite sous sa garde' });
def(132, 'gate', 'Portillon', 'planks_oak', { shape: 'model', orient: 'h4', snd: 'wood', hard: 0.4, cat: 'farm', use: true, tip: 'Clic droit pour ouvrir — se raccorde aux barrières' });
const farmItem = (id, key, name, tiles, tip, o = {}) => def(id, key, name, tiles, { shape: 'model', solid: false, item: true, cat: 'farm', snd: 'leaves', tip, ...o });
farmItem(125, 'hoe', 'Houe', 'metal', 'Clic droit sur l’herbe ou la terre : labourer'); farmItem(122, 'bucket', 'Seau', 'metal', 'Clic droit sur l’eau : la puiser — sur une vache : la traire'); farmItem(123, 'bucket_water', 'Seau d’eau', 'metal', 'Clic droit : verser — sur la terre labourée, arrose 5 × 5 cases'); farmItem(124, 'bucket_milk', 'Seau de lait', 'metal', 'Se boit : rend 5 points de vie, puis un peu encore', { eat: 5, back: 'bucket', buff: ['regen', 45] }); farmItem(126, 'shears', 'Cisailles', 'metal', 'Clic droit sur un mouton : prendre sa laine');
farmItem(115, 'wheat_seeds', 'Graines de blé', 'wheat_green', 'Se plantent dans la terre labourée — les poules en raffolent', { sows: 'wheat_crop' }); farmItem(118, 'pumpkin_seeds', 'Graines de citrouille', 'bread', 'Se plantent dans la terre labourée', { sows: 'pumpkin_crop' });
farmItem(116, 'carrot', 'Carotte', 'carrot', 'Se plante, se croque, et attire cochons, lapins et capybaras', { sows: 'carrot_crop', eat: 2 }); farmItem(117, 'tomato', 'Tomate', 'tomato', 'Se plante ou se croque', { sows: 'tomato_crop', eat: 2 });
farmItem(119, 'wheat', 'Blé', 'wheat_gold', 'Pour le pain et la paille — attire moutons et vaches'); farmItem(120, 'bread', 'Pain', 'bread', 'Rend 6 points de vie, et la pioche va plus vite un moment', { eat: 6, buff: ['dig', 180] }); farmItem(121, 'pie', 'Tarte à la citrouille', 'pumpkin_top', 'Rend 12 points de vie et donne de la force', { eat: 12, buff: ['force', 240] });
farmItem(127, 'egg', 'Œuf', 'egg', 'Pour les tartes — lancé au sol, il peut en sortir un poussin'); farmItem(128, 'compost', 'Compost', 'compost', 'Fait gagner un stade à une culture, et fleurir l’herbe');

// — Voyage, cuisine, donjons et village
def(133, 'bed', 'Lit', 'c_red', { shape: 'model', orient: 'h4', snd: 'wool', hard: 0.4, cat: 'build', use: true, tip: 'Dans une pièce fermée, avec une porte et une lumière : quelqu’un viendra y habiter' });
def(134, 'dungeon_brick', 'Brique ancienne', 'dungeon_brick', { hard: 8, cat: 'build' });
def(135, 'altar', 'Autel', 'dungeon_brick', { on: 'rune', shape: 'model', hard: Infinity, light: 10, cat: null, use: true });
def(136, 'dart', 'Lance-fléchettes', 'mech', { front: 'dart', orient: 'dir6', snd: 'metal', cat: 'mech', sink: true, tip: 'Tire une fléchette droit devant à chaque signal' });
def(137, 'rune', 'Pierre runique', 'rune', { hard: 1, light: 9, cat: 'build' });
def(138, 'obsidian', 'Obsidienne', 'obsidian', { snd: 'glass', hard: 3.4, cat: 'build' });
item(139, 'coin', 'Écu', 'gold', 'La monnaie des villageois');
const trip = (id, key, name, tiles, tip, o = {}) => def(id, key, name, tiles, { shape: 'model', solid: false, item: true, cat: 'travel', snd: 'wood', tip, ...o });
trip(140, 'boat', 'Barque', 'planks_oak', 'Clic droit sur l’eau pour la mettre à flot, puis dessus pour embarquer'); trip(141, 'rod', 'Canne à pêche', 'planks_oak', 'Clic droit sur l’eau : lancer — quand le bouchon plonge, clic droit pour ferrer');
trip(142, 'fish', 'Poisson', 'fish', 'Se mange cru, mais bien meilleur grillé', { eat: 2 }); trip(143, 'fish_gold', 'Carpe dorée', 'fish_gold', 'Rare : les villageois en raffolent', { eat: 4 });
trip(144, 'fish_grilled', 'Poisson grillé', 'fish', 'Rend 7 points de vie et fait nager plus vite', { eat: 7, buff: ['swim', 300] }); trip(145, 'soup', 'Soupe de champignons', 'planks_dark', 'Rend 6 points de vie et fait voir dans le noir', { eat: 6, buff: ['night', 300] });
trip(146, 'salad', 'Salade du jardin', 'planks_birch', 'Rend 5 points de vie et fait courir plus vite', { eat: 5, buff: ['speed', 240] }); trip(147, 'omelette', 'Omelette', 'egg', 'Rend 7 points de vie et fait sauter plus haut', { eat: 7, buff: ['jump', 240] });
trip(148, 'stew', 'Ragoût du voyageur', 'cobble', 'Rend 14 points de vie ; course, force et pioche, longtemps', { eat: 14, buff: ['speed', 420, 'force', 420, 'dig', 420] }); trip(149, 'scroll', 'Carte au trésor', 'c_white', 'Clic droit : révèle un lieu encore inconnu sur la carte');

// — Profondeurs, runes des gardiens éveillés, récompenses du carnet
def(150, 'magma', 'Roche en fusion', 'magma', { hard: 1.6, light: 13, cat: 'nature', tip: 'Brûle qui marche dessus' });
def(151, 'ether_ore', 'Minerai d’éther', 'ether_ore', { hard: 2.2, light: 4, tip: 'Tout au fond du monde — renforce les runes à la forge' });
def(152, 'ether', 'Bloc d’éther', 'ether', { snd: 'glass', hard: 1.2, light: 14, cat: 'build' });
def(153, 'glow_moss', 'Mousse luisante', 'glow_moss', { snd: 'grass', hard: 0.4, light: 5 });
def(154, 'glow_shroom', 'Chapeau luisant', 'glow_shroom', { snd: 'leaves', hard: 0.2, light: 11 });
def(155, 'mosaic', 'Mosaïque', 'mosaic', { hard: 0.9, cat: 'build' });
def(156, 'gilded', 'Marbre doré', 'gilded', { hard: 0.9, cat: 'build' });
def(157, 'starlamp', 'Lampe étoilée', 'starlamp', { snd: 'glass', hard: 0.3, light: 15, cat: 'build' });
for (const [i, k, n] of [[158, 'life', 'vie'], [159, 'fire', 'feu'], [160, 'venom', 'venin'], [161, 'frost', 'givre'], [162, 'storm', 'foudre']]) item(i, 'rune_' + k, 'Rune de ' + n, 'rune_' + k, 'Se sertit sur une arme, à la forge');

// — Bloc subdivisé en mini-voxels (voir micro.js)
def(110, 'micro', 'Mini-voxels', 'stone', { shape: 'micro', cat: null });
export const microMain = [], microEmit = []; // matériau dominant et lumière de chaque motif, remplis par micro.js
export const attOf = (v) => (v > 65535 && (v & 255) !== 110 ? 0 : ATT[v & 255]); // un objet décalé laisse passer la lumière
export const matId = (v) => ((v & 255) === 110 ? microMain[v >>> 8] || 3 : v & 255);
export const matOf = (v) => BLOCKS[matId(v)]; // bloc représentatif : sons, particules, dureté

export const CATEGORIES = [['nature', 'Nature'], ['build', 'Construction'], ['color', 'Couleurs'], ['farm', 'Ferme'], ['mech', 'Mécanismes'], ['travel', 'Voyage']];

// — Tables plates pour les boucles chaudes (indexées par id)
const u8 = (f) => Uint8Array.from({ length: 256 }, (_, i) => (BLOCKS[i] ? f(BLOCKS[i]) : 0));
export const OPAQUE = u8((b) => (b.opaque ? 1 : 0));
export const TRANSLUCENT = u8((b) => (b.translucent ? 1 : 0));
export const SHAPE = u8((b) => ({ none: 0, cube: 1, model: 2, water: 3, micro: 4 })[b.shape]);
export const SOLID = u8((b) => (b.solid ? 1 : 0));
export const REPLACE = u8((b) => (b.id === 0 || b.replace ? 1 : 0));
export const GRAVITY = u8((b) => (b.gravity ? 1 : 0));
export const PLANT = u8((b) => (b.plant ? 1 : 0));
export const EMIT = u8((b) => b.light);
export const EMIT_ON = u8((b) => b.lightOn);
// Atténuation : 15 = opaque, 0 = laisse passer la lumière du ciel sans perte
export const ATT = u8((b) => (b.leaves ? 1 : b.opaque ? 15 : b.id === 5 || b.id === 14 ? 2 : b.model === 'slab' || b.model === 'stairs' ? 1 : 0));
export const CONNECT = u8((b) => (b.connect === 'fence' ? 1 : b.connect === 'cable' ? 2 : 0));
export const CABLED = u8((b) => (b.source || b.sink || b.connect === 'cable' || b.key === 'inverter' ? 1 : 0));
export const emission = (v) => ((v & 255) === 110 ? microEmit[v >>> 8] || 0 : (((v >> 8) & ON) ? EMIT_ON : EMIT)[v & 255]);

// Texture d'une face de cube pour un voxel donné
const TILE_TABLE = new Uint8Array(256 * 2 * 3);
const FRONT = new Int16Array(256 * 2).fill(-1);
for (const b of BLOCKS) {
  if (!b) continue;
  for (let i = 0; i < 3; i++) { TILE_TABLE[b.id * 6 + i] = b.tiles[i]; TILE_TABLE[b.id * 6 + 3 + i] = b.onTiles[i]; }
  FRONT[b.id * 2] = b.frontTile; FRONT[b.id * 2 + 1] = b.frontOn;
}
export function faceTile(v, face) {
  if ((v & 255) === 110) v = matId(v);
  const id = v & 255, m = v >> 8, on = m & ON ? 1 : 0;
  const f = FRONT[id * 2 + on];
  if (f >= 0 && (m & 7) === face) return f;
  return TILE_TABLE[id * 6 + on * 3 + (face === 0 ? 0 : face === 1 ? 2 : 1)];
}

// Textures émissives (0-255) et ondulantes
const EM = { torch_fire: 255, lamp: 235, crystal: 120, slamp_on: 245, cable_on: 190, glow_cap: 190, clock_on: 150, stop_on: 200, inv_front_on: 200, fan_on: 90, mech_led: 255, sensor_on: 160, essence: 220, foe_core: 255, rune: 170, magma: 120, ether_ore: 60, ether: 190, glow_moss: 60, glow_shroom: 85, starlamp: 235, rune_life: 200, rune_fire: 220, rune_venom: 200, rune_frost: 200, rune_storm: 220 };
export const TILE_EMISSIVE = new Uint8Array(256);
export const TILE_SWAY = new Uint8Array(256);
export function finalizeTiles() { // appelé après que models.js a déclaré ses textures
  TILE_NAMES.forEach((n, i) => { TILE_EMISSIVE[i] = EM[n] || 0; TILE_SWAY[i] = n.startsWith('leaves_') ? 40 : 0; });
}

// Peut-on considérer que deux voxels sont « le même bloc » (en ignorant l'état activé) ?
export const sameBlock = (a, b) => ((a & 255) === 110 ? a === b : (a & 255) === (b & 255) && ((META(a) & ~ON) === (META(b) & ~ON)));
