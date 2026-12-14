# Limites connues et compromis

Ce fichier liste honnêtement ce qui n'est pas au niveau d'un vrai triple A, ou ce que je n'ai pas pu vérifier.

## Compromis assumés (et pourquoi)
- **Three.js au lieu de Godot 4.** L'environnement n'avait pas de GPU : avec Godot, je n'aurais pu vérifier ni le rendu ni le son. Voir TECH.md.
- **Aucun asset externe.** Le réseau était limité aux registres de paquets (Poly Haven, ambientCG et Freesound inaccessibles). Textures, modèles, créature, musique et bruitages sont procéduraux. Le rendu est cohérent, mais il n'a pas la richesse de la photogrammétrie ou d'un vrai sound design enregistré.
- **Pas de voix.** Aucun outil de synthèse vocale disponible : la narration passe par les documents écrits et des sous-titres de monologue intérieur.
- **Français uniquement** (choix par défaut de la phase 0).
- **Pas de réaffectation des touches.** À la place, les touches suivent la position physique (ZQSD et WASD marchent toutes les deux), la manette est gérée, et une option choisit la disposition affichée dans les aides.

## Non vérifié faute de matériel
- **Performances réelles sur GPU.** Je n'ai mesuré qu'en rendu logiciel SwiftShader : environ 1,6 à 1,8 s par image en 960×540, sur CPU, ce qui ne dit rien d'un GPU. Charge estimée : environ 40 000 livres instanciés (≈ 0,5 M triangles), une lampe avec ombres, une quinzaine de lumières ponctuelles. Une carte graphique récente devrait tenir 60 FPS en 1080p, mais **ce n'est pas mesuré**. En cas de lenteur, l'option « Qualité basse » coupe les ombres.
- **Écoute.** Je ne peux pas écouter : l'audio a été vérifié par la mesure (rendu hors ligne de la bande-son : crête 0,65, aucun écrêtage) et par la relecture du graphe, pas à l'oreille. Le mixage reste probablement à affiner.
- **Plaisir de jeu.** Le bot prouve que le jeu se termine, sans blocage, par les deux fins. Il ne dit rien du rythme ni de la peur ressentie. Aucun humain n'a joué.
- **Verrouillage du pointeur** dans le cadre de claude.ai : s'il est refusé, le jeu bascule automatiquement sur « regarder en maintenant le clic ». Cette bascule a été testée dans le code, pas dans le cadre réel.

## Défauts visuels connus
- De très près, le Lecteur se lit comme une colonne de papier plutôt que comme une silhouette nette. Il fonctionne mieux à distance, dans le faisceau, ce qui est le cas en jeu.
- Le portail de sortie ne s'anime pas : la fin passe par un fondu.
- Les rayonnages contigus montrent des montants doublés à chaque tuile de 2 m.
- Sans connexion à Google Fonts, les documents s'affichent dans une police serif de repli : ils restent lisibles, mais perdent leur caractère manuscrit ou dactylographié.

## Non supporté
- Mobile et tactile (un message l'indique si WebGL 2 manque).
