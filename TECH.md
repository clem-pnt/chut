# CHUT — Architecture technique

## Choix du moteur
Le prompt demandait Godot 4 « sauf raison vérifiée du contraire ». J'ai vérifié l'environnement de développement : Linux, 2 cœurs, **aucun GPU**, Chrome et Playwright disponibles, réseau limité aux registres de paquets. Avec Godot, je n'aurais pu vérifier visuellement ni le rendu ni le son. Three.js tourne dans Chrome avec SwiftShader (WebGL logiciel), donc chaque image peut être capturée et revue. Bonus : le jeu se lance sans installation.

## Séparation logique / rendu
```
levelData.js ─┐
logic.js ─────┼─> sim.js ──> main.js (navigateur : rendu, audio, UI)
              │         └──> tests/run_tests.mjs (Node)
bot.js ───────┘         └──> tests/browser.py (bot dans le vrai jeu)
```
- `logic.js` et `sim.js` n'importent ni three.js ni le DOM. Le même code fait tourner le jeu, les tests Node et le bot.
- `step(game, input, dt)` fait tout avancer : déplacement avec collisions, bruit, IA, interactions, checkpoints. Elle renvoie des **événements** (`step`, `sfx`, `noise`, `doc`, `chase`, `caught`, `ending`…) que `main.js` traduit en son, en texte et en effets.

## Monde
- Carte en tuiles de 2 m (44 × 34) dans `levelData.js`. Légende : murs, sols par zone, rayonnages, tables, comptoirs, fichiers, portes.
- `world.js` génère la géométrie : quads de sol, plafond et murs fusionnés par matériau, rayonnages double face instanciés, environ 40 000 livres dans un seul `InstancedMesh`. Chaque instance a sa teinte et un index dans un atlas de 16 reliures, appliqué par `onBeforeCompile`.
- Les textures sont toutes générées sur canvas avec du bruit fbm périodique : parquet, marbre en damier, moquette, dalles, murs à lambris, reliures, papier, verrières, affiche Dewey, façades de fichiers. Une carte de relief en niveaux de gris est dérivée de chaque texture.
- Le Lecteur compte 170 lanières de papier évasées. Une ondulation est calculée dans le vertex shader, l'encre vient des couleurs de sommet. La tête est un livre posé à cheval, avec des pages en éventail animées, et les bras sont en papier roulé. Il glisse sans marcher : aucune animation de squelette.

## Rendu
- Rendu dans une cible HalfFloat multi-échantillonnée (MSAA ×4), puis passe plein écran maison : tone mapping ACES, étalonnage froid/chaud, désaturation et ondulation liées à la peur, aberration chromatique, vignette, grain, gamma de calibrage et voiles rouge/noir pour la mort.
- Lampe torche : un SpotLight avec ombres (PCF soft, 1024²) et une légère inertie, plus un second spot large sans ombre pour le halo, et une petite lumière d'appoint pour que le noir ne soit jamais illisible.
- Les lumières clignotent selon la proximité du Lecteur et pendant la finale. Brouillard exponentiel. Des particules de poussière ne s'éclairent que dans le cône de la lampe.

## IA du Lecteur
- États : `patrol` → `investigate` → `chase` → `search` → `patrol`, plus `finale` (poursuite sans fin) et `dormant` (tests et cinématiques).
- Perception : uniquement auditive. Chaque bruit a un rayon (accroupi 1,2 m, marche 6 m, course 16 m, livre qui tombe 24 m, mécanisme 60 m). Un bruit proche ou fort déclenche la poursuite, un bruit lointain l'investigation. La poursuite s'arrête après 5 s sans bruit.
- Déplacement par A* sur la grille, à 8 directions sans couper les coins. Hors finale, son territoire se limite aux magasins et à la Réserve : le hall et la salle de lecture sont des refuges.
- La capture se fait au contact (0,85 m) et ramène au checkpoint, avec le Lecteur replacé au point de patrouille le plus éloigné.

## Audio
Tout est synthétisé avec WebAudio : drone à oscillateurs filtrés et LFO, tonalité de pièce, couche de tension trémolo, couche de poursuite pulsée, réverbération par convolution (réponse impulsionnelle générée) dont l'envoi varie selon la zone, pas différents selon la surface, craquements spatialisés, froissement HRTF en boucle et chuchotements formantiques pour le Lecteur, cœur, stingers, carillon de minuit. La même classe tourne dans un `OfflineAudioContext` pour produire la bande-son de la bande-annonce.

## Sauvegarde
Les checkpoints sont des instantanés JSON (`{st, ai}`), versionnés (`v: 1`) et stockés dans `localStorage` avec un try/catch : le jeu reste jouable sans stockage. Les réglages sont stockés à part.

## Fichiers et licences
Aucun asset binaire. Les seules dépendances sont three.js r169 (MIT), chargé depuis jsDelivr, et les polices Google Fonts (OFL).
