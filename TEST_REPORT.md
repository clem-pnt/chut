# Rapport de tests — CHUT

Environnement : Linux, 2 cœurs CPU, pas de GPU. Node 22, Chrome headless avec WebGL logiciel (SwiftShader), Playwright.

## 1. Tests de logique (Node) — 29/29 réussis
`node tests/run_tests.mjs`

| Domaine | Tests |
|---|---|
| Carte | rectangulaire et fermée ; départ praticable ; connexité totale, sans îlot isolé |
| Contenu | chaque document existe ; les 9 livres sont sur un rayonnage, face à une allée ; exactement 3 bons livres ; **chaque objet a une tuile d'approche d'où il est sélectionnable sans être masqué par un voisin** |
| Portes | magasins inaccessibles sans la clé |
| A* et IA | chemin valide entre deux coins ; 20 waypoints praticables et reliés ; territoire du Lecteur respecté hors finale ; il rattrape un joueur immobile ; il abandonne la poursuite quand le joueur se tait |
| Bruit | accroupi inaudible à 6 m ; course entendue (poursuite) ; bruit lointain → investigation |
| Énigme | un leurre tombe (bruit 24 m) ; les 3 bons livres ouvrent la Réserve |
| Registre | refusé sans les 3 pages ; finale déclenchée avec |
| Sauvegarde | aller-retour JSON ; version inconnue rejetée ; checkpoint après capture avec le Lecteur éloigné de plus de 10 m |
| **Playthroughs** | **12 parties complètes du bot (2 fins × 6 graines), toutes terminées sur la bonne fin** |

Bot (accroupi dans les magasins, sans hésitation) : 289 à 378 s par partie, 0 à 4 retours au checkpoint, 1,2 en moyenne. Un joueur humain qui lit et explore mettra 15 à 25 minutes.

## 2. Playthrough dans le vrai jeu (Chrome) — 2/2
`python3 tests/browser.py bot A|B` : le bot pilote `main.js` (UI, événements, séquence de mort, fins) et pas seulement la simulation.
- Fin B « Désherbage » : 317 s, 0 mort, 19 objectifs, écran de fin atteint.
- Fin A « Prolongation » : 289 s, 1 mort (séquence de mort et retour au checkpoint validés), écran de fin atteint.
- Console : 0 erreur JavaScript. Une erreur `NaN` dans la géométrie du Lecteur a été trouvée par ce test, puis corrigée.

## 3. Revue visuelle (captures)
`python3 tests/browser.py shots` et `ui` : 12 vues de jeu et 8 écrans d'interface, revus image par image. Problèmes trouvés et corrigés :
1. Captures noires : tampon WebGL lu après la composition. Corrigé en capturant dans la même tâche que le rendu.
2. Puits de lune mal orientés, qui ressemblaient à des fuites de lumière. Remplacés par des taches de lune projetées au sol.
3. Particules de poussière géantes près de la caméra. Taille plafonnée.
4. Image trop sombre et faisceau trop dur. Exposition relevée, halo secondaire ajouté, lumière d'appoint.
5. Le Lecteur ressemblait à un rideau régulier. Silhouette refaite : lanières évasées et irrégulières, encre par sommet, tête en livre posé à cheval, bras écartés.
6. Le HUD passait au-dessus des menus. Ordre d'empilement corrigé.
7. Le titre cadrait un mur vide. Nouveau cadrage sur le portail et les verrières.

## 4. Audio
Bande-son de la bande-annonce rendue hors ligne par le moteur audio du jeu : crête 0,65 (aucun écrêtage), RMS ≈ 0,12. **Non vérifié à l'oreille** (voir KNOWN_ISSUES.md).

## 5. Performances
Rendu logiciel uniquement : 1,6 à 1,8 s par image en 960×540, ce qui n'est pas représentatif d'un GPU. **La cible de 60 FPS n'a pas pu être mesurée.** Charge et mesures de repli : voir KNOWN_ISSUES.md.
