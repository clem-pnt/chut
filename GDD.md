# CHUT — Game Design Document

## Pitch
*Bibliothèque municipale Delorme, 23 h 47.* Claire Vasseur, archiviste remplaçante, se réveille la joue sur un livre ouvert, dans une salle de lecture éteinte. Les portes sont verrouillées. Dans les magasins, quelque chose tourne les pages. Il ne voit rien, mais il entend tout.

Jeu d'horreur à la première personne, 15 à 25 minutes, en français.

## Piliers
1. **Le silence est ta seule arme.** Le Lecteur est aveugle et chasse au son. Courir, faire tomber un livre ou ouvrir une porte lourde, ça s'entend.
2. **La bibliothèque est la logique du monde.** La classification Dewey, le désherbage, les fiches de prêt, les retours en retard : ce vocabulaire sert aux énigmes et au récit.
3. **L'angoisse plutôt que le sursaut.** Peu de jump scares. La menace est audible avant d'être visible, et l'anticipation fait le travail.
4. **L'équité.** Chaque mort se lit et s'explique (« j'ai couru »). Les checkpoints sont fréquents et les énigmes ont une solution logique.

## Scénario (bible courte, spoilers)
- En 1891, **Augustin Delorme** fonde la bibliothèque avec un « fonds silencieux » : des registres où il consigne la vie de chaque lecteur. Il voulait *lire toutes les vies*. À sa mort, il devient le registre lui-même : **le Lecteur**, une silhouette de pages reliées dont la tête est un livre ouvert.
- La bibliothèque *emprunte* ceux qui restent après la fermeture. Leur fiche de prêt apparaît dans le fichier de la Réserve. Tant que l'emprunt court, la nuit recommence.
- **Élie Marchand**, l'archiviste précédent, a disparu en mars. Ses notes guident Claire.
- **Retournement :** dans le fichier, Claire trouve sa propre fiche, tamponnée de **sept dates de retour** antérieures. Les notes « d'Élie » signées *C.* sont de sa main : elle a déjà vécu cette nuit sept fois. Chaque fois, elle a rendu la clé et oublié.
- **Fin A, « Prolongation »** (sortir avec la clé du portail) : Claire franchit la porte… et se réveille à 23 h 47 dans la salle de lecture. Le tampon ajoute une huitième date.
- **Fin B, « Désherbage »** (vraie fin) : avec les trois pages arrachées du registre, Claire inscrit le fonds Delorme au registre de désherbage, la procédure qui retire un ouvrage des collections. Le Lecteur se réveille pour de bon et la poursuit jusqu'au portail. Dehors, c'est l'aube. Le fichier ne contient plus qu'une fiche vierge.

## Zones et rythme
| Zone | Rôle | Tension |
|---|---|---|
| Salle de lecture (moquette, lampes de banquier) | Réveil, tutoriel, lampe torche, première note | Calme, inquiétant |
| Hall (marbre, clair de lune par les verrières) | Portes verrouillées, journal du gardien, affiche Dewey, clé des magasins | Monte (bruits lointains) |
| Magasins (labyrinthe de rayonnages) | Le Lecteur patrouille. Trouver 3 ouvrages, 2 pages du registre | Pic soutenu |
| Réserve (pierre, fichier, registre) | Révélation, clé du portail, 3e page, choix de fin | Révélation puis poursuite finale |

## Mécaniques
- **Déplacement :** marche (bruit moyen), course (fort), accroupi (silencieux et lent). Lampe torche à piles infinies, mais le cliquetis de l'interrupteur s'entend un peu.
- **Bruit :** chaque action émet un rayon de bruit. Le Lecteur l'entend s'il est dans ce rayon. Une jauge discrète (une onde au bas de l'écran) montre au joueur le bruit qu'il fait.
- **Le Lecteur (IA) :** il patrouille, enquête sur le dernier bruit, poursuit, fouille puis abandonne. Il se déplace par A* sur une grille. Il attrape le joueur au contact, ce qui ramène au checkpoint. On l'entend (froissement de pages, chuchotements) bien avant de le voir.
- **Énigme des trois ouvrages :** une note donne trois indices (*Celui qui hante les demeures, celui qui garde la mémoire, celui qui apprend à raconter*) et l'affiche Dewey du hall aide à décoder les cotes. Neuf livres dépassent des rayonnages, dont six leurres. Prendre un leurre le fait tomber dans un bruit fort, ce qui alerte le Lecteur. Poser les trois bons livres sur le lutrin ouvre la Réserve, avec un vacarme mécanique : nouvelle alerte.
- **Pages du registre (3) :** facultatives pour la fin A, obligatoires pour la fin B.
- **Sauvegarde :** checkpoints automatiques (réveil, entrée dans les magasins, chaque livre trouvé, Réserve). L'état est enregistré dans le stockage local du navigateur.

## Direction artistique
- Palette : noir d'encre, ambre des lampes, vert sourd des abat-jour et des panneaux SORTIE, bleu lunaire du hall. Bois sombre ciré, marbre veiné, pierre humide.
- Densité : des milliers de reliures procédurales (formats, teintes, nervures dorées, étiquettes de cote).
- Post-process : grain argentique, vignette, aberration chromatique légère qui augmente avec la peur, étalonnage chaud-froid.
- Le Lecteur : 2,6 m de lanières de papier suspendues, tête en livre ouvert, longs bras de papier roulé. Il glisse sans marcher : aucune animation de marche à rater.

## Direction sonore
Tout est synthétisé en WebAudio : drone grave modulé, tonalité de pièce, craquements de boiseries, pas différents selon la surface (bois, marbre, moquette, pierre), réverbération par convolution, froissements et chuchotements spatialisés (HRTF) pour le Lecteur, battements de cœur selon la proximité, couche musicale de tension pilotée par l'état de l'IA, et un carillon de minuit.

## Plan de production (jalons)
1. Logique pure (carte, A*, IA, bruit, état, sauvegarde) et tests Node.
2. Vertical slice : salle de lecture et hall au niveau final (rendu, audio, interactions, UI).
3. Magasins, Lecteur, énigme, Réserve, fins.
4. Habillage : titre, calibrage, options, pause, crédits.
5. QA : bot de playthrough pour les deux fins, captures, revue visuelle, perfs.
6. Bande-annonce, documentation, publication.
