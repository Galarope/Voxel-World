# VoxelWorld

Jeu de construction 3D en voxels, jouable dans le navigateur (Three.js, WebGL 2).

## Jouer

- **Sans rien installer** : ouvrir `dist/index.html` (un seul fichier autonome) dans Chrome, Edge ou Firefox.
- **En développement** : `npm install`, puis `npm run dev`. `npm run build` régénère `dist/index.html`.

Les mondes sont enregistrés dans le navigateur (IndexedDB). Chaque adresse a ses propres sauvegardes : un monde créé avec `npm run dev` n'apparaît pas dans `dist/index.html`. Utiliser *Mes mondes › Exporter / Importer* pour passer de l'un à l'autre ou pour garder une copie.

## Modes

- **Créatif** : blocs illimités, vol.
- **Exploration** : on récolte et on fabrique, sans danger.
- **Aventure** : des ennemis, trois armes, une base à bâtir et à défendre.

Dans tous les modes, le *foyer* se pose où l'on veut et marque la base. Il est dans la barre au départ ; en poser un autre, ou cliquer droit sur un ancien, déplace la base. La minimap, en haut à droite, tourne avec le regard et montre toujours sa direction et sa distance.

On change de mode depuis la pause ; le niveau de danger se règle dans *Réglages › Ennemis*.

## Ferme et élevage

Dans tous les modes. Les graines viennent des hautes herbes ; quelques légumes mûrs poussent aussi à l'état sauvage.

- **Cultiver** : la *houe* laboure l'herbe et la terre, le clic droit sème (blé, carottes, tomates, citrouilles) puis récolte. Une récolte sur terre labourée se replante seule. Maintenir le clic droit pour labourer, semer ou récolter une rangée.
- **Arroser** : la terre reste humide à 4 blocs de l'eau, sous la pluie, ou près d'un *arroseur*. Humide, une culture mûrit en 3 à 4 minutes ; sèche, trois fois plus lentement. Un *épouvantail* accélère la pousse, le *compost* fait gagner un stade. Ça pousse aussi pendant qu'on est ailleurs dans le même monde.
- **Seau** : clic droit sur l'eau pour la puiser à la source, clic droit pour la verser n'importe où. Sur la terre labourée, il arrose 5 × 5 cases. Sur une vache, il se remplit de lait.
- **Élever** : chaque espèce suit celui qui tient sa nourriture (moutons et vaches : blé ; cochons et capybaras : carottes, tomates ; lapins : carottes ; poules et canards : graines). Deux adultes nourris font un petit, qui grandit en 8 minutes. Une *mangeoire* garnie s'en charge toute seule. Barrières et *portillon* retiennent les bêtes.
- **Produits** : laine (cisailles), lait (seau), œufs. Aucun animal ne meurt. Nourrie ou caressée, une bête est apprivoisée : elle porte un collier, ne disparaît plus et est sauvegardée.
- **Manger** : pain, tarte, légumes et lait rendent de la vie en Aventure.

Le plan « Ferme » (E › Plans) montre l'ensemble.

## Aventure

Même barre que dans les autres modes, avec trois armes devant la pioche.

| Touche | Action |
|---|---|
| 1, 2, 3 | Épée, marteau, arc |
| 4 | Pioche |
| 5 et suivantes, molette | Blocs |
| Clic gauche | Frapper ; à l'arc, maintenir pour bander et relâcher pour tirer |
| Clic droit | Utiliser l'objet visé, sinon attaque spéciale : tourbillon, onde de choc, flèche explosive |
| F | Boire une potion |

Un clic sur un ennemi proche ressort l'arme, quoi qu'on tienne. Les armes ne cassent pas les blocs.

- **Ennemis en voxels** : chaque coup arrache les voxels touchés, en proportion des dégâts. L'épée entaille et sectionne, le marteau broie une zone, l'arc perce un tunnel. Un bras perdu affaiblit ; une jambe perdue fait tomber : l'ennemi rampe ou sautille, et les morceaux arrachés roulent, flottent et s'entassent. Le cœur lumineux mis à nu prend des dégâts critiques.
- **Où les trouver** : la nuit dehors, à toute heure dans les grottes sombres, et autour des lieux à trésor, dont le coffre reste verrouillé tant que les gardiens sont debout. La lumière et le foyer les tiennent à distance ; le soleil désagrège les créatures de la nuit.
- **Base** : le *foyer*, en Aventure, sert de point de retour, soigne plus vite, permet de dormir et protège 24 blocs alentour. Les *coffres de rangement* ont 27 cases. *Piques* et *tourelles* défendent. Les ennemis ne cassent pas les blocs.
- **Nuit rouge** : tous les trois jours, trois assauts, avec un titan au dernier. Tenir jusqu'à l'aube rapporte une récompense.
- **Forge** (E) : quatre niveaux par arme et pour la pioche, trois armures, contre du métal et l'essence des ennemis.
- **Mort** : ce qu'on porte tombe sur place et se récupère ; armes, armure et coffres sont conservés.

## Commandes

**Ce qu'on tient en main décide de ce qu'on fait.** Une seule barre, toujours visible : l'équipement d'abord, les neuf cases de blocs ensuite.

- **Pioche** : le clic gauche casse. C'est le seul outil qui casse les blocs.
- **Bloc** : le clic droit pose, à l'endroit exact que montre l'aperçu (contour rouge : pas la place).
- Dans tous les cas, le clic droit sur une porte, un coffre ou un levier l'utilise.

| Touche | Action |
|---|---|
| ZQSD / WASD, Espace, Maj, C | Marcher, sauter, sprinter, s'accroupir ou descendre |
| Espace × 2 | Voler (créatif) |
| Molette, rangée des chiffres | Choisir une case de la barre |
| B | Passer des blocs à l'outil, et retour |
| Clic molette | Prendre en main le bloc visé |
| X | Taille : cubes de ½ ou ¼ avec un bloc ; bloc entier, ½ ou ¼ avec la pioche |
| Tab (maintenu), A | Formes (mur, sol, sphère…), dernière forme ↔ bloc |
| R | Tourner le plan ou le bloc visé |
| Ctrl+Z / Ctrl+Y | Annuler / refaire |
| E | Inventaire, plans, carnet, ambiance |
| H, M, F3, Échap | Interface, son, infos techniques, pause |

Une ligne au-dessus de la barre rappelle ce que font les clics ; elle se masque dans les réglages.

## Construire

On pose des cubes de ½ ou ¼ de bloc (`X`).

- Bouton maintenu : le tracé reste dans la couche de départ, et un seul Ctrl+Z annule tout le trait.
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

## Architecture

```
src/
  core/     Game (boucle, cycle de vie), Input, réglages, bruit et aléatoire
  world/    blocs, mini-voxels, modèles, génération, structures, lumière, mesher, World (chunks), worker
  render/   matériaux, textures procédurales, ciel, météo, effets, main et icônes ; image finale (Post), herbe (Grass), corps des animaux (beasts)
  player/   déplacements, collisions, inventaire et recettes
  build/    outils, édition fine (½, ¼), formes, historique, plans
  combat/   corps en voxels destructibles, équilibre et gestes (stance), débris (Gibs), bestiaire, armes
  systems/  signaux, physique, explosifs, plateformes, ferme, animaux, ambiance, découvertes, ennemis, combat, base, coffres, butin
  audio/    sons et musique synthétisés
  save/     IndexedDB, import / export
  ui/       menus et HUD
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

### Ajouter…

- **un bloc** : une ligne `def(...)` dans `world/blocks.js` (ne jamais réutiliser un id), une texture du même nom dans `render/tiles.js`, et un cas dans `world/models.js` s'il n'est pas cubique ;
- **une recette** : une ligne dans `RECIPES` (`player/Inventory.js`) ;
- **un outil** : une entrée dans `TOOLS` (`build/shapes.js`) avec sa fonction `cells` ;
- **un lieu ou un biome** : `world/structures.js`, ou `BIOMES` dans `world/generator.js` ;
- **un ennemi** : un modèle et une ligne dans `FOES` (`combat/foes.js`), puis sa place dans les apparitions (`systems/Foes.js`) ;
- **une arme** : une entrée dans `WEAPONS` (`combat/weapons.js`) ; sa fonction `bite` donne la forme du trou ;
- **une culture** : un bloc `crop(...)` dans `world/blocks.js`, son dessin par stade dans `CROP` (`world/models.js`) et une ligne dans `CROPS` (`systems/Farm.js`) ;
- **un animal** : une entrée dans `KINDS` (`render/beasts.js`) : boîtes, articulations, nourriture, biomes ;
- **un système** : une classe avec `update(dt)` et, au besoin, `onBlock`, `onChunk`, `serialize`, `deserialize`, déclarée dans `Game.boot`.

Modifier la génération change le terrain des mondes existants : les constructions restent, mais pas forcément au bon niveau.

## Tests

- `npm test` : génération, lumière, maillage, rotations (sans navigateur).
- Avec `npm run dev` lancé et Chrome installé : `node tests/gameplay.mjs`, `node tests/fine.mjs`, `node tests/flush.mjs`, `node tests/explore.mjs`, `node tests/ui.mjs`, `node tests/hands.mjs`, `node tests/home.mjs`, `node tests/farm.mjs`, `node tests/limbs.mjs`, `node tests/adventure.mjs` (`PART=A`, `B` ou `C` pour les lancer en parallèle ; `farm.mjs` aussi).
- Planches d'images, à regarder : `node tests/shots.mjs <dossier>` (paysages) et `node tests/poses.mjs <dossier>` (armes et outils en main).
