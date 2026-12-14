# CHUT.

*Bibliothèque municipale Delorme, 23 h 47. Il ne voit rien. Il entend tout.*

Jeu d'horreur à la première personne, en français, qui se joue dans le navigateur. Une partie dure de 15 à 25 minutes et propose deux fins.

## Lancer le jeu
- **En ligne :** ouvrir l'artifact publié (lien dans la conversation).
- **En local :** servir le dossier avec n'importe quel serveur statique, puis ouvrir `index.html` :
  ```
  python3 -m http.server 8000
  # puis http://localhost:8000
  ```
  Les modules ES ne se chargent pas depuis `file://`. Le jeu télécharge three.js r169 depuis cdn.jsdelivr.net et les polices depuis Google Fonts : il faut une connexion la première fois.

## Configuration requise
- Navigateur récent avec WebGL 2 (Chrome, Edge, Firefox, Safari 16.4 ou plus).
- Carte graphique dédiée ou iGPU récent conseillé. Option **Qualité basse** pour les machines modestes : elle désactive les ombres.
- Clavier et souris, ou manette. Casque recommandé : le son est spatialisé et sert au gameplay.
- Pas de support tactile ni mobile.

## Commandes
| Action | Clavier / souris | Manette |
|---|---|---|
| Se déplacer | ZQSD (AZERTY) ou WASD (QWERTY), flèches | Stick gauche |
| Regarder | Souris | Stick droit |
| Courir (bruyant) | Maj | L3 ou RT |
| S'accroupir (silencieux) | Ctrl (maintenir) ou C (basculer) | B |
| Interagir, lire | E | A |
| Lampe torche | F | RB |
| Inventaire | Tab | Y |
| Pause | Échap | Start |

Les touches suivent la position physique : ZQSD et WASD marchent sans réglage.

## Conseils sans spoiler
- Le Lecteur est aveugle. Il chasse au bruit : vos pas, un livre qui tombe, une porte. Accroupi, vous êtes presque inaudible.
- La jauge en bas de l'écran montre le bruit que vous faites.
- L'affiche du hall aide à résoudre l'énigme des magasins.
- Lisez tout. Il y a une autre sortie que le portail.

## Structure du projet
```
index.html          interface (menus, HUD, documents, options) et import de three.js
js/levelData.js     carte, objets, documents, textes, fins
js/logic.js         logique pure : collisions, A*, IA du Lecteur, interactions, sauvegarde
js/sim.js           boucle de simulation pure (partagée jeu / tests / bot)
js/bot.js           bot de playthrough
js/world.js         construction 3D procédurale (géométrie, matériaux, lumières, Lecteur)
js/textures.js      textures procédurales (canvas)
js/audio.js         audio synthétisé (WebAudio)
js/main.js          rendu, post-process, entrées, UI, boucle
tests/              tests Node, harnais navigateur, bande-annonce
```

## Tests
```
npm install            # three.js en local pour les tests navigateur
node tests/run_tests.mjs           # 29 tests de logique, dont 12 playthroughs du bot
python3 tests/browser.py bot B     # playthrough complet dans le vrai jeu (Chrome headless)
python3 tests/browser.py shots     # captures de chaque zone
python3 tests/trailer.py           # bande-annonce
```
Voir TEST_REPORT.md.
