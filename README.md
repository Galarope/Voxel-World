# VoxelWorld

Jeu de construction 3D en voxels, jouable dans le navigateur (Three.js, WebGL 2).

## Jouer

- **Sans rien installer** : ouvrir `dist/index.html` (un seul fichier autonome) dans Chrome, Edge ou Firefox.
- **En développement** : `npm install`, puis `npm run dev`. `npm run build` régénère `dist/index.html`.

Les mondes sont enregistrés dans le navigateur (IndexedDB). Chaque adresse a ses propres sauvegardes : un monde créé avec `npm run dev` n'apparaît pas dans `dist/index.html`. Utiliser *Mes mondes › Exporter / Importer* pour passer de l'un à l'autre ou pour garder une copie ; la pause permet aussi d'exporter la partie en cours. Le jeu demande au navigateur de ne pas effacer ses données, et rappelle de faire une copie au bout de deux heures de jeu.

## Modes

- **Créatif** : blocs illimités, vol.
- **Exploration** : on récolte et on fabrique, sans danger. La pioche s'améliore dans l'onglet *Outils* (E).
- **Aventure** : des ennemis, trois armes, une base à bâtir et à défendre.

Dans tous les modes, le *foyer* se pose où l'on veut et marque la base. Il est dans la barre au départ ; en poser un autre, ou cliquer droit sur un ancien, déplace la base. La minimap, en haut à droite, tourne avec le regard et montre toujours sa direction et sa distance.

On change de mode depuis la pause ; le niveau de danger se règle dans *Réglages › Ennemis*.

## Le voyage

Quatre sanctuaires entourent le point de départ ; la carte (`G`) les signale. Chacun donne un pouvoir, et leurs quatre sceaux ouvrent la citadelle, où attend le combat final. En Aventure, toucher l'autel réveille un gardien ; en Exploration, il demande une offrande ; en Créatif, il s'éveille tout de suite.

| Sanctuaire | Gardien | Pouvoir |
|---|---|---|
| Vieux Chêne | Sylvain : racines, renforts | Double saut |
| Sables | Khepra : charge, éboulis. Un pilier l'assomme | Ruée (`T`) |
| Spores | Mucia : bonds, essaim | Planeur (Espace maintenu en tombant) |
| Givre | Isvar : éventail, onde au ras du sol, téléportation | Grappin (`V`) |
| Citadelle | Le Roi d'obsidienne | Ailes (Espace × 2 ; le souffle se recharge au sol) |

Un cercle de lumière au sol annonce chaque attaque. À mi-vie, le gardien se reforme et accélère.

**Après la fin**, en Aventure : toucher l'autel d'un gardien vaincu propose de l'éveiller, contre de l'essence. Il revient plus fort, un peu plus à chaque fois, et laisse une *rune* et de l'éther. Une rune se sertit à la Forge, une par arme, jusqu'au niveau III :

| Rune | Gardien | Effet |
|---|---|---|
| Vie | Sylvain | Rend une part des dégâts infligés |
| Feu | Khepra | Enflamme pendant 3 s |
| Venin | Mucia | Empoisonne 6 s et affaiblit les coups |
| Givre | Isvar | Ralentit |
| Foudre | Le Roi d'obsidienne | Saute sur les ennemis proches |

- **Donjons** : quatre piliers lumineux en surface marquent un escalier. Deux étages de salles gardées, dalles à fléchettes, planchers fantômes ; tout en bas, une grille que seul un levier ouvre, au bout de son câble.
- **Carte** : relief exploré, lieux connus, repères à poser, nommer et suivre. Le voyage rapide relie foyers et autels éveillés, hors combat et hors nuit rouge. Une *carte au trésor* révèle un lieu inconnu.
- **Voyager** : la *barque* se met à flot d'un clic droit ; un cheval apprivoisé (blé, carottes) se monte d'un clic droit. `C` pour descendre.
- **Pêche** : clic droit pour lancer la *canne*, puis pour ferrer quand le bouchon plonge. Mieux sous la pluie et en eau profonde.

- **Profondeurs** : sous terre, de grandes grottes abritent un *lac*, une *forêt luisante* ou une *fournaise*. La roche en fusion brûle (la pioche l'enlève) ; près d'elle se trouve le *minerai d'éther*, qui renforce les runes et donne l'*éther*, une pierre lumineuse. Seuls les mondes créés depuis cette version en ont : le sous-sol des autres ne bouge pas.

Ces lieux sont placés à la création du monde. Dans un monde plus ancien, ils évitent tous les chunks déjà modifiés.

## Village

Un *lit* dans une pièce fermée, avec une porte et de la lumière : quelqu'un vient y vivre (dix habitants au plus). Un clic droit sur le lit dit ce qui manque. Chaque habitant a un métier, vend et achète contre des *écus*, et confie des missions ; les rendre augmente l'amitié, qui ouvre d'autres marchandises. L'étal se regarnit chaque jour. La nuit, chacun rentre dormir.

- **Atelier de métier** : meublée selon le métier, la pièce devient une grange, une forge, une bibliothèque… La fenêtre de dialogue dit ce qu'il faut. L'habitant y produit chaque matin, dans le coffre de la pièce, et son étal est deux fois mieux garni.
- **Garde** : il s'installe une fois le village habité, veille la nuit et se bat ; il dort en milieu de journée. Un corps de garde meublé le rend plus fort.
- **Danger** (Aventure) : les ennemis s'en prennent aussi aux habitants, qui courent se mettre à l'abri. Aucun ne meurt : terrassé, il garde le lit quatre minutes, ou se relève tout de suite avec une potion. Si tous tiennent une nuit rouge, le village verse des écus.

## Ferme et élevage

Dans tous les modes. Les graines viennent des hautes herbes ; quelques légumes mûrs poussent aussi à l'état sauvage.

- **Cultiver** : la *houe* laboure l'herbe et la terre, le clic droit sème (blé, carottes, tomates, citrouilles) puis récolte. Une récolte sur terre labourée se replante seule. Maintenir le clic droit pour labourer, semer ou récolter une rangée.
- **Arroser** : la terre reste humide à 4 blocs de l'eau, sous la pluie, ou près d'un *arroseur*. Humide, une culture mûrit en 3 à 4 minutes ; sèche, trois fois plus lentement. Un *épouvantail* accélère la pousse, le *compost* fait gagner un stade. Ça pousse aussi pendant qu'on est ailleurs dans le même monde.
- **Seau** : clic droit sur l'eau pour la puiser à la source, clic droit pour la verser n'importe où. Sur la terre labourée, il arrose 5 × 5 cases. Sur une vache, il se remplit de lait.
- **Élever** : chaque espèce suit celui qui tient sa nourriture (moutons et vaches : blé ; cochons et capybaras : carottes, tomates ; lapins : carottes ; poules et canards : graines). Deux adultes nourris font un petit, qui grandit en 8 minutes. Une *mangeoire* garnie s'en charge toute seule. Barrières et *portillon* retiennent les bêtes.
- **Produits** : laine (cisailles), lait (seau), œufs. Aucun animal ne meurt. Nourrie ou caressée, une bête est apprivoisée : elle porte un collier, ne disparaît plus et est sauvegardée.
- **Manger** : les plats rendent de la vie en Aventure, et les meilleurs donnent un effet passager dans tous les modes : vitesse, force, saut, minage, nage, vision nocturne, vigueur.

Le plan « Ferme » (E › Plans) montre l'ensemble.

## Aventure

Même barre que dans les autres modes, avec trois armes devant la pioche.

| Touche | Action |
|---|---|
| 1, 2, 3 | Épée, marteau, arc |
| 4 | Pioche |
| 5 et suivantes, molette | Blocs |
| Clic gauche | Frapper ; à l'arc, maintenir pour bander et relâcher pour tirer |
| Clic droit | Utiliser l'objet visé, sinon attaque spéciale : triple estoc, colonnes d'éclair, flèche explosive |
| F | Boire une potion |

Un clic sur un ennemi proche ressort l'arme, quoi qu'on tienne. Les armes ne cassent pas les blocs.

- **Ennemis en voxels** : chaque coup arrache les voxels touchés, en proportion des dégâts. L'épée entaille et sectionne, le marteau broie une zone, l'arc perce un tunnel. Un bras perdu affaiblit ; une jambe perdue fait tomber : l'ennemi rampe ou sautille, et les morceaux arrachés roulent, flottent et s'entassent. Le cœur lumineux mis à nu prend des dégâts critiques.
- **Attaques spéciales** : le *triple estoc* porte un peu plus loin qu'un coup normal, traverse les rangs et finit par une fente ; les *colonnes d'éclair* tombent en arc devant soi, assomment, et ne cassent aucun bloc ; la *flèche explosive* disperse un groupe.
- **Où les trouver** : la nuit dehors, à toute heure dans les grottes sombres, et autour des lieux à trésor, dont le coffre reste verrouillé tant que les gardiens sont debout. La nuit, ils flairent qui reste dehors et viennent en bande, plus nombreux chaque jour ; dans la zone du foyer, ils perdent la piste. Le soleil désagrège les créatures de la nuit.
- **Selon le lieu** : la *noctule* vole et pique sur les forêts et les plaines la nuit, le *gobeur* attend dans l'eau, le *fouisseur* avance sous le sable et jaillit, le *loup de givre* bondit dans la neige.
- **Coffres au trésor** : une fois les gardiens vaincus, ils s'ouvrent comme un coffre de rangement. On prend ce qu'on veut, le reste y demeure.
- **Base** : le *foyer*, en Aventure, sert de point de retour, soigne plus vite, permet de dormir et protège 24 blocs alentour. Les *coffres de rangement* ont 27 cases. *Piques* et *tourelles* défendent.
- **Nuit rouge** : tous les trois jours, trois assauts, avec un titan au dernier. Les assaillants visent le foyer : ils contournent les murs s'il existe un passage, abattent ce qui a été bâti sinon, et le lapident s'il est hors d'atteinte. Le terrain naturel et les coffres ne risquent rien. Si le foyer tient jusqu'à l'aube, les murs se relèvent et une récompense tombe ; il se renforce en trois paliers.
- **Cinq visages** : la première nuit rouge est ordinaire ; les suivantes changent. *Ailes* (les murs ne suffisent plus), *sapeurs* (boumeurs et fouisseurs), *brume* (on n'y voit rien), *chef* (l'abattre disperse la troupe). L'étiquette du jour annonce celle du soir, et chacune a son butin.
- **Forge** (E) : quatre niveaux par arme et pour la pioche, trois armures, contre du métal et l'essence des ennemis. Le premier palier demande une bonne partie de la première nuit, le dernier plusieurs jours.
- **Mort** : ce qu'on porte tombe sur place et se récupère ; armes, armure et coffres sont conservés.

## Carnet

Le carnet (E › Carnet) note biomes, lieux, animaux, ennemis et nuits rouges. Des paliers donnent un titre, des blocs ou un plan introuvable ailleurs (Moulin, Phare, Colosse) ; une page complète rapporte aussi.

## Atelier

E › Sac et atelier : les recettes sont rangées par rayon, avec une recherche. Celles auxquelles il ne manque qu'un ingrédient restent visibles, à part. Les *coffres de rangement* à moins de 8 blocs servent aussi à fabriquer et à forger. « Trier » range le sac ou le coffre, sans toucher à la barre.

## Commandes

**Ce qu'on tient en main décide de ce qu'on fait.** Une seule barre, toujours visible : l'équipement d'abord, les neuf cases de blocs ensuite.

- **Pioche** : le clic gauche casse. C'est le seul outil qui casse les blocs.
- **Bloc** : le clic droit pose, à l'endroit exact que montre l'aperçu (contour rouge : pas la place).
- Dans tous les cas, le clic droit sur une porte, un coffre ou un levier l'utilise.

| Touche | Action |
|---|---|
| ZQSD / WASD, Espace, Maj, C | Marcher, sauter, sprinter, s'accroupir ou descendre |
| Espace × 2 | Voler (créatif, ou avec les ailes) |
| T, V | Ruée, grappin (une fois obtenus) |
| G | Carte |
| P | Mode photo : caméra libre, heure, zoom, ambiance |
| Molette, rangée des chiffres | Choisir une case de la barre |
| B | Passer des blocs à l'outil, et retour |
| Clic molette | Prendre en main le bloc visé |
| X | Taille : bloc entier, ½ ou ¼, pour les blocs comme pour la pioche (deux réglages séparés) |
| Tab (maintenu), A | Formes (mur, sol, sphère…), dernière forme ↔ bloc |
| R | Tourner le plan ou le bloc visé |
| Ctrl+Z / Ctrl+Y | Annuler / refaire |
| E | Inventaire, plans, carnet, ambiance |
| H, M, F3, Échap | Interface, son, infos techniques, pause |

Chaque touche se change dans *Commandes › Changer les touches*. Une manette branchée prend la main dès qu'on appuie sur un bouton ; *Commandes › Manette* en donne le détail.

Une ligne au-dessus de la barre rappelle ce que font les clics ; elle se masque dans les réglages.

## Construire

On pose des blocs entiers ou des cubes de ½ ou ¼ de bloc (`X`).

- Bouton maintenu : le tracé reste dans la couche de départ, et un seul Ctrl+Z annule tout le trait.
- Un bloc entier suit la grille du monde. Dans une case déjà entamée par des cubes plus petits, il comble l'espace libre.
- Formes : appuyer, tirer, relâcher, ou bien un clic par coin. Le bouton opposé annule. En créatif, la même forme avec la pioche creuse la zone.
- La pioche enlève un bloc entier, mais un bloc déjà sculpté se défait cube par cube.
- Un plan se colle à taille réelle ; `X` le réduit en maquette au ½ ou au ¼.
- En exploration, 64 cubes au ¼ coûtent un bloc ; la barre jaune sous l'objet indique ce qu'il reste du bloc entamé.
- Seuls les blocs pleins se subdivisent. Les objets (portes, torches, coffres, mécanismes…) se posent entiers, au ras de la surface visée ; une porte se cale dans son ouverture. Posés hors de la grille, dalles et escaliers deviennent des mini-voxels. Une case d'un bloc n'accueille qu'un objet. Le sable sculpté ne tombe plus.

## Mécanismes

Une **source** (levier, bouton, plaque, horloge, capteur solaire, inverseur) alimente les blocs qui la touchent, directement ou par des **câbles**. Récepteurs : porte, lampe, TNT, plateforme, borne, bloc musical, feu d'artifice, bloc fantôme, souffleur.

- **Plateforme mobile** : les blocs contigus de même sens bougent ensemble jusqu'à un obstacle, une borne ou 32 blocs, puis repartent en sens inverse. `R` change le sens.
- **Borne d'arrêt** : arrête la plateforme à son niveau. Activée, elle l'appelle ou la lance.

Le plan « Ascenseur » (E › Plans) montre l'ensemble.

## Crédits

Voir [CREDITS.md](CREDITS.md).

## Architecture

```
src/
  core/     Game (boucle, cycle de vie), Input, réglages, bruit et aléatoire
  world/    blocs, mini-voxels, modèles, génération, structures, sanctuaires et donjons (sites), lumière, mesher, World (chunks), worker
  render/   matériaux, textures procédurales, ciel, météo, effets, main et icônes ; image finale (Post), herbe (Grass), corps des animaux (beasts)
  player/   déplacements, collisions, inventaire et recettes
  build/    outils, édition fine (½, ¼), formes, historique, plans
  combat/   corps en voxels destructibles, équilibre et gestes (stance), débris (Gibs), bestiaire, armes
  systems/  signaux, physique, explosifs, plateformes, ferme, animaux, ambiance, découvertes, ennemis, combat, base, siège, coffres, butin, effets, gardiens (Bosses), quête, pouvoirs, atlas, montures, voyage, village, profondeurs (Depths), récompenses du carnet (Rewards)
  audio/    sons et musique synthétisés
  save/     IndexedDB, import / export
  ui/       menus, HUD, carte, dialogues, photo
```

Un voxel est un entier 32 bits : id du bloc, puis méta. Un bloc subdivisé (`world/micro.js`) est un voxel `micro` dont la méta est le numéro d'un motif 4×4×4 unique et immuable ; annulation, plans, lumière et eau n'ont donc rien à savoir de son contenu. Les motifs sont enregistrés à côté des voxels, chunk par chunk.

Un objet posé hors de la grille reste enregistré dans une case libre ; son décalage, en ⅛ de bloc, occupe les bits 16 à 27 du voxel (`SHIFT`, `offset` dans `world/constants.js`). `world/pose.js` choisit la case et le décalage, et dit si l'objet tient encore.

Principes : le monde est généré à partir de la graine et seules les différences sont sauvegardées. Génération et maillage tournent dans des workers ; les chunks modifiés par le joueur sont remaillés immédiatement.

### Image

`render/Post.js` rend d'abord le décor opaque en HDR, puis l'eau et les objets transparents, qui peuvent ainsi lire ce qu'ils recouvrent. Un objet est rangé tout seul dans l'un ou l'autre tour selon `material.transparent`. `render/glsl.js` contient la fonction `skyColor` : le dôme, la brume, l'eau et les flaques l'utilisent toutes, donc les horizons se raccordent.

| Qualité | Contenu |
|---|---|
| Légère | rendu direct, sans ombres |
| Équilibrée | HDR, halos, rayons, brume, eau à réfraction, relief des textures, herbe jusqu'à 17 blocs |
| Belle | en plus : occlusion ambiante, reflets du décor dans l'eau, ombres 4096, herbe dense jusqu'à 27 blocs |

Avec *Alléger l'image tant que le jeu rame*, la qualité puis la distance baissent d'un cran quand l'image ralentit, et remontent dès que la machine suit ; le réglage choisi n'est jamais modifié (`Game.eco`).

### Ajouter…

- **un bloc** : une ligne `def(...)` dans `world/blocks.js` (ne jamais réutiliser un id), une texture du même nom dans `render/tiles.js`, et un cas dans `world/models.js` s'il n'est pas cubique ;
- **une recette** : une ligne dans `RECIPES` (`player/Inventory.js`) ; son rayon vient de `RECIPE_GROUPS` ;
- **un outil** : une entrée dans `TOOLS` (`build/shapes.js`) avec sa fonction `cells` ;
- **un lieu ou un biome** : `world/structures.js`, ou `BIOMES` dans `world/generator.js` ;
- **un ennemi** : un modèle et une ligne dans `FOES` (`combat/foes.js`), puis sa place dans `native` (`systems/Foes.js`) ;
- **une nuit rouge** : une entrée dans `NIGHTS` (`systems/Foes.js`) ;
- **une rune** : une entrée dans `RUNES` et son effet dans `apply` (`combat/runes.js`), plus son bloc `rune_…` ;
- **une récompense du carnet** : une ligne dans `RANKS` ou `PAGES` (`systems/Rewards.js`) ; ses plans sont dans `SPECIAL` (`build/Blueprints.js`) ;
- **une arme** : une entrée dans `WEAPONS` (`combat/weapons.js`) ; sa fonction `bite` donne la forme du trou ;
- **une culture** : un bloc `crop(...)` dans `world/blocks.js`, son dessin par stade dans `CROP` (`world/models.js`) et une ligne dans `CROPS` (`systems/Farm.js`) ;
- **un animal** : une entrée dans `KINDS` (`render/beasts.js`) : boîtes, articulations, nourriture, biomes ;
- **un sanctuaire** : une entrée dans `SHRINES` (`world/sites.js`), son gardien dans `FOES`, ses attaques dans `SKILLS` (`systems/Bosses.js`), son pouvoir dans `POWERS` (`systems/Powers.js`) ;
- **une salle de donjon** : un cas dans `furnish` (`world/sites.js`) ;
- **un métier** : une entrée dans `JOBS`, et son atelier dans `SHOPS` (`systems/Village.js`) ;
- **un système** : une classe avec `update(dt)` et, au besoin, `onBlock`, `onChunk`, `serialize`, `deserialize`, déclarée dans `Game.boot`.

Modifier la génération change le terrain des mondes existants : les constructions restent, mais pas forcément au bon niveau. Une nouveauté souterraine se place donc derrière une option enregistrée avec le monde, comme `caverns`.

## Tests

- `npm test` : génération, donjons, profondeurs, lumière, maillage, rotations, tables (sans navigateur).
- Avec `npm run dev` lancé et Chrome installé : `node tests/gameplay.mjs`, `node tests/fine.mjs`, `node tests/flush.mjs`, `node tests/explore.mjs`, `node tests/ui.mjs`, `node tests/hands.mjs`, `node tests/home.mjs`, `node tests/farm.mjs`, `node tests/limbs.mjs`, `node tests/adventure.mjs` (`PART=A`, `B` ou `C` pour les lancer en parallèle ; `farm.mjs` aussi).
- Siège, quête, village, voyage : `node tests/siege.mjs` (`PART=A`, `B`), `node tests/quest.mjs` (`PART=A`, `B`, `C`), `node tests/village.mjs`, `node tests/travel.mjs` (`PART=A`, `B`). Runes, nuits rouges, profondeurs, carnet, atelier, musique : `node tests/nouveau.mjs` (`PART=A`, `B`, `C`). Le jeu y est simulé en accéléré.
- Après une modification des sources, relancer `npm run dev` avant les tests : le rechargement à chaud peut charger un module deux fois.
- Planches d'images, à regarder : `node tests/shots.mjs <dossier>` (paysages) et `node tests/poses.mjs <dossier>` (armes et outils en main).
