# DEVLOG — CHUT

## Jalon 0 : environnement
- Linux, 2 cœurs, pas de GPU, Chrome et Playwright disponibles, ffmpeg présent. Réseau limité aux registres de paquets.
- Décision : Three.js r169 (WebGL) plutôt que Godot. Rendu testable en logiciel (SwiftShader) et jeu jouable sans installation.
- Tous les assets sont procéduraux (canvas, géométrie, WebAudio).

## Jalon 1 : conception
- GDD.md rédigé : 4 zones, le Lecteur aveugle qui chasse au son, énigme Dewey, deux fins.

## Jalon 2 : logique et tests
- logic.js (carte, collisions, A*, IA, interactions, sauvegarde), sim.js (boucle pure), bot.js (playthrough).
- 29 tests verts, dont 12 playthroughs complets du bot (2 fins × 6 graines). Bot accroupi : 5 à 6 min, 0 à 4 morts.
- Bugs trouvés par les tests et corrigés : bot qui oscillait autour de la tuile de départ, bot désynchronisé après une mort (fin A au lieu de B).

## Prochaine étape
- Rendu Three.js, audio, UI, puis vertical slice salle de lecture + hall.

## Jalon 3 : rendu, audio, interface
- world.js, textures.js, audio.js, main.js, index.html. Vertical slice (salle de lecture et hall) validée sur captures, puis magasins, Réserve et Lecteur.
- 3 passes de revue visuelle. Corrections : exposition, halo de lampe, puits de lune, poussière, silhouette du Lecteur (2 refontes), ordre d'empilement de l'UI, cadrage du titre.

## Jalon 4 : QA
- Bot dans le vrai jeu (Chrome) : fins A et B atteintes, 0 erreur JS après correction d'un NaN dans la géométrie du Lecteur.
- Audio : la bande-son hors ligne écrêtait légèrement (crête 1,008) → compresseur durci en limiteur.

## Jalon 5 : livraison
- Bande-annonce de 44 s (images du jeu, audio du moteur, cartons en EB Garamond).
- Publication de l'artifact jouable, documentation complète.
