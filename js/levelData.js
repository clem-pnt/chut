// CHUT — données du niveau (pur, sans dépendance au rendu)
// Légende : # mur, w mur avec verrière, . parquet (magasins), m marbre (hall), c moquette (salle de lecture),
// a pierre (Réserve), S rayonnage, T table, K comptoir/bureau, F fichier, 1 porte des magasins,
// 2 porte de la Réserve, E portail de sortie.
export const MAP = [
"############################################",
"#aaaaaaaaaaaa#.............................#",
"#aFFaaFFaaFFa#.SSSSSS.SSSSSS...SSSS.SSSS.S.#",
"#aaaaaaaaaaaa#.............................#",
"#aFFaaFFaaFFa#..SSSSS.SSSS.S.SSSSS.SSSSS.S.#",
"#aaaaaaaaaaaa#.............................#",
"#aaaaaaaaaaaa2...SS.SSSS..SS.SSSS.SSSSS.SS.#",
"#aSSaaaaaaSSa#.............................#",
"#aaaaaaaaaaaa#.............................#",
"#aaaaKKaaaaaa#..SSSSSSS.SSSS..SSSSSS..SSSS.#",
"#aaaaaaaaaaaa#.............................#",
"#aSSaaaaaaSSa#.SSSSS.SSSS..S.SS..SSSS..SSS.#",
"#aaaaaaaaaaaa#.............................#",
"##############..SSSSSSS.SSSS.SS..SSSSSSS.S.#",
"#cccccccccccc#.............................#",
"#cTTcccccTTcc#.............................#",
"#cccccccccccc#.SSSSS..SSSSS..SSSSS..SSSSSS.#",
"#cTTcccccTTcc#.............................#",
"#cccccccccccc#..SSSSSSS.SSSS.SSSSSSS.SSSSS.#",
"#cTTcccccTTcc#.............................#",
"#cccccccccccc#.SSSSSSS.SSSS..SSSS..SSSSSS..#",
"#SccccccccccS#.............................#",
"#cTTcccccTTcc#..SSSSSS..SSSS.SS..SSSSSSS.S.#",
"#cccccccccccc#.............................#",
"#cTTcccccTTcc###############1###############",
"#cccccccccccc#mmmmmmmmmmmmmmmmmmmmmmmmmmmmm#",
"#SSSccccccSSS#mmmmmmmmmmmmmmmmmmmmmmmmmmmmm#",
"#cccccccccccc#mmmm#mmmm#mmmmmmmmm#mmmm#mmmm#",
"#cccccccccccccmmmmmmmmmmmmmmmmmmmmKKKmmmmmm#",
"#cccccccccccccmmmmmmmmmmmmmmmmmmmmmmmmmmmmm#",
"#cccccccccccc#mmmm#mmmm#mmmmmmmmm#mmmm#mmmm#",
"#cTTcccccTTcc#mmmmmmmmmmmmmmmmmmmmmmmmmmmmm#",
"#cccccccccccc#mmmmmmmmmmmmmmmmmmmmmmmmmmmmm#",
"################w###w###w###E###w###w###w###",
];

export const START = { x: 11, y: 31, yaw: Math.PI / 2 }; // face à l'ouest, vers la table

// Zones nommées (rectangles en tuiles) pour les pas, la réverbération et le récit
export const ZONES = [
  { id: 'reserve', name: 'La Réserve', x0: 1, y0: 1, x1: 12, y1: 12 },
  { id: 'lecture', name: 'Salle de lecture', x0: 1, y0: 14, x1: 13, y1: 32 },
  { id: 'magasins', name: 'Les Magasins', x0: 14, y0: 1, x1: 42, y1: 23 },
  { id: 'hall', name: 'Hall', x0: 14, y0: 25, x1: 42, y1: 32 },
];

// Objets interactifs. at = tuile où se trouve l'objet ; from = tuile d'où l'on interagit (optionnel)
export const OBJECTS = [
  { id: 'note_reveil', type: 'doc', doc: 'note_reveil', at: [10, 31], off: [0.25, -0.3], label: 'Lire le post-it' },
  { id: 'lampe', type: 'item', item: 'lampe', at: [10, 31], off: [0.1, 0.35], label: 'Prendre la lampe torche' },
  { id: 'journal', type: 'doc', doc: 'journal', at: [35, 28], label: 'Lire le journal du gardien' },
  { id: 'cle_magasins', type: 'item', item: 'cle_magasins', at: [36, 28], label: 'Fouiller le tiroir du comptoir' },
  { id: 'dewey', type: 'doc', doc: 'dewey', at: [20, 24], from: [20, 25], label: "Lire l'affiche" },
  { id: 'porte_magasins', type: 'door', door: '1', needs: 'cle_magasins', at: [28, 24], label: 'Ouvrir la porte des magasins' },
  { id: 'portail', type: 'exit', at: [28, 33], from: [28, 32], label: 'Ouvrir le portail' },
  { id: 'note_enigme', type: 'doc', doc: 'note_enigme', at: [26, 23], label: 'Lire la note sur le chariot' },
  { id: 'lutrin', type: 'lectern', at: [15, 6], label: 'Examiner le lutrin' },
  { id: 'porte_reserve', type: 'door', door: '2', needs: 'mecanisme', at: [13, 6], label: 'Porte de la Réserve' },
  // Livres qui dépassent : 3 bons, 6 leurres. face = côté de l'allée (n : y-1, s : y+1)
  { id: 'b1331', type: 'book', at: [17, 16], face: 's', cote: '133.1', title: 'Demeures hantées', correct: true },
  { id: 'b0270', type: 'book', at: [39, 9], face: 'n', cote: '027.0', title: 'Histoire des bibliothèques', correct: true },
  { id: 'b8083', type: 'book', at: [31, 20], face: 's', cote: '808.3', title: "L'Art du récit", correct: true },
  { id: 'b1546', type: 'book', at: [18, 4], face: 's', cote: '154.6', title: 'Les Rêves et le sommeil' },
  { id: 'b8093', type: 'book', at: [24, 13], face: 'n', cote: '809.3', title: 'Le Fantôme dans le roman' },
  { id: 'b3871', type: 'book', at: [35, 6], face: 's', cote: '387.1', title: 'Phares et gardiens' },
  { id: 'b3982', type: 'book', at: [25, 18], face: 'n', cote: '398.2', title: 'Contes à raconter le soir' },
  { id: 'b0253', type: 'book', at: [23, 2], face: 's', cote: '025.3', title: 'Manuel de catalogage' },
  { id: 'b6367', type: 'book', at: [37, 22], face: 'n', cote: '636.7', title: 'Chiens de garde' },
  { id: 'page1', type: 'page', doc: 'page1', at: [42, 2], label: 'Ramasser la page arrachée' },
  { id: 'page2', type: 'page', doc: 'page2', at: [14, 18], label: 'Ramasser la page arrachée' },
  { id: 'page3', type: 'page', doc: 'page3', at: [8, 10], label: 'Ramasser la page arrachée' },
  { id: 'fiche', type: 'doc', doc: 'fiche', at: [6, 4], face: 's', label: 'Chercher dans le fichier' },
  { id: 'lettre', type: 'doc', doc: 'lettre', at: [2, 7], face: 's', label: 'Lire la lettre glissée entre deux registres' },
  { id: 'cle_portail', type: 'item', item: 'cle_portail', at: [5, 9], label: 'Prendre la clé du portail' },
  { id: 'registre', type: 'registre', at: [6, 9], label: 'Ouvrir le registre des éliminations' },
];

export const ITEMS = {
  lampe: 'Lampe torche',
  cle_magasins: 'Clé des magasins',
  cle_portail: 'Clé du portail',
  page: 'Page du registre',
};

// Waypoints de patrouille du Lecteur (tuiles)
export const PATROL_STACKS = [[35, 12], [42, 12], [42, 1], [28, 1], [14, 1], [14, 12], [28, 12], [28, 23], [42, 23], [42, 17], [28, 15], [14, 23], [14, 8], [35, 8]];
export const PATROL_RESERVE = [[12, 6], [7, 8], [3, 10], [10, 12], [7, 1], [1, 5]];
export const LECTEUR_START = [35, 12];
export const FINALE_SPAWN = [7, 1];

export const DOCS = {
  note_reveil: {
    style: 'postit', title: 'Post-it jaune, collé sur la page',
    text: "Si tu lis ceci, ne cours pas.\n\nMême s'il fait noir. Surtout s'il fait noir.\n\n— C.",
  },
  journal: {
    style: 'typed', title: 'Journal de nuit — R. Ferrand, gardien',
    text: "12 mars. Ronde de 22 h. Rien à signaler, à part ce bruit de pages dans les magasins. Un courant d'air, d'après la directrice.\n\n19 mars. M. Marchand est resté après la fermeture pour finir son inventaire. Je ne l'ai pas vu sortir. Sa veste est toujours au vestiaire.\n\n2 avril. Je ne fais plus la ronde des magasins. Quand on court là-dedans, quelque chose se met à courir aussi.\n\nCe soir. J'ai laissé la clé des magasins dans le tiroir du comptoir. La clé du portail est restée à la Réserve, avec les registres, sur ordre de la direction. Je pars à 23 h.\n\nSi quelqu'un lit ça : marchez. Ne courez jamais.",
  },
  dewey: {
    style: 'poster', title: 'Classification décimale de Dewey',
    text: "000  Généralités\n        020  Bibliothéconomie · 025  Catalogage\n        027  Bibliothèques générales, histoire des bibliothèques\n100  Philosophie et psychologie\n        133  Parapsychologie, lieux hantés\n        154  Subconscient, rêves et sommeil\n300  Sciences sociales\n        387  Transports maritimes, phares\n        398  Folklore, contes populaires\n600  Techniques\n        636  Élevage, animaux domestiques\n800  Littérature\n        808  Rhétorique, art d'écrire et de raconter\n        809  Histoire et critique littéraires\n900  Histoire et géographie",
  },
  note_enigme: {
    style: 'note', title: 'Note pliée en quatre, sur le chariot de retours',
    text: "Pour la porte de la Réserve, le lutrin veut trois ouvrages, dans n'importe quel ordre :\n\n— celui qui hante les demeures ;\n— celui qui garde la mémoire de toutes les bibliothèques ;\n— celui qui apprend à raconter.\n\nFie-toi aux cotes, pas aux titres. L'affiche du hall dit tout.\nNe prends rien d'autre. Ce qui tombe, Il l'entend.\n\n— C.",
  },
  page1: {
    style: 'register', title: 'Page arrachée — Registre du fonds silencieux, f° 1',
    text: "3 octobre 1891.\n\nJ'ouvre ce registre pour y consigner chaque lecteur qui franchit nos portes : son nom, ses lectures, et ce qu'il tait.\n\nUn livre ne meurt pas tant qu'on le lit. Pourquoi en irait-il autrement des hommes ?\n\n— A. Delorme, fondateur",
  },
  page2: {
    style: 'register', title: 'Page arrachée — Registre du fonds silencieux, f° 212',
    text: "Hiver 1923.\n\nMes yeux s'éteignent. Peu importe : je n'ai plus besoin de voir pour lire. J'entends les pages se tourner dans la vie des autres.\n\nCeux qui restent après la fermeture, je les garde en prêt. Une nuit, puis une autre. On ne rend jamais vraiment un bon livre.\n\n— A. D.",
  },
  page3: {
    style: 'register', title: 'Page arrachée — Registre, dernier feuillet',
    text: "Note de procédure, d'une main inconnue :\n\nUn ouvrage ne peut être retiré des collections que par désherbage. Inscrire la cote du fonds au registre des éliminations, signer, dater.\n\nL'ouvrage cesse alors d'appartenir à la bibliothèque. Et la bibliothèque cesse de lui appartenir.",
  },
  fiche: {
    style: 'card', title: 'Fichier des lecteurs — tiroir « V »',
    text: "VASSEUR, Claire\nLectrice n° 1891-7\nEmprunt en cours\n\nRetours :\n14 déc. ✕   14 déc. ✕   14 déc. ✕\n14 déc. ✕   14 déc. ✕   14 déc. ✕\n14 déc. ✕\n\nProchain retour : cette nuit.",
  },
  lettre: {
    style: 'note', title: 'Lettre glissée entre deux registres',
    text: "Claire,\n\nSi tu lis ceci, c'est que tu es encore revenue.\n\nTu crois qu'Élie a écrit les notes. Regarde l'écriture. C'est la tienne. C'est la mienne. Élie n'est jamais ressorti, en mars.\n\nNous, on ressort à chaque fois : on prend la clé, on passe le portail, et on se réveille sur le même livre, à 23 h 47.\n\nLe portail ne mène nulle part. La seule sortie, c'est le registre des éliminations, sur le bureau. Il lui faut les trois pages arrachées. Je n'en ai jamais trouvé que deux.\n\n— C., septième nuit",
  },
};

export const ENDINGS = {
  A: {
    title: 'Prolongation', n: 'Fin 1 sur 2',
    text: "Le portail s'ouvre sur la nuit froide. Tu fais un pas, puis deux…\n\nLa joue contre une page. Une lampe verte. 23 h 47.\n\nQuelque part dans la Réserve, un tampon s'abat sur une fiche : une huitième date.",
    hint: 'Il existait une autre sortie.',
  },
  B: {
    title: 'Désherbage', n: 'Fin 2 sur 2',
    text: "Tu franchis le portail au moment où le jour se lève. Derrière toi, le bruit des pages s'arrête net, comme un livre qu'on referme.\n\nÀ 8 h 30, la directrice trouve le fichier de la Réserve vide, à l'exception d'une fiche vierge.\n\nLe registre des éliminations porte une seule ligne, de ton écriture :\nFonds Delorme — retiré des collections.",
    hint: '',
  },
};

// Répliques de monologue intérieur (sous-titres)
export const LINES = {
  wake: "… Je me suis endormie. Il fait nuit noire.",
  exitLocked: "Verrouillé. Le gardien est parti sans moi ?",
  stacksLocked: "La porte des magasins. Fermée à clé.",
  enterStacks: "Ça sent le papier humide. Et quelque part… on tourne des pages.",
  lecternEmpty: "Un lutrin de fonte, trois encoches. Il attend trois livres.",
  reserveLocked: "Pas de serrure. Juste un mécanisme relié au lutrin.",
  wrongBook: "Non !",
  gotBook: "Celui-là.",
  mechanism: "Le mécanisme… Tout le bâtiment a dû l'entendre.",
  fiche: "Sept fois. Sept fois la même nuit.",
  registreNoPages: "Le registre des éliminations. Il manque des feuillets : impossible d'y inscrire quoi que ce soit.",
  registreDone: "Fonds Delorme. Retiré des collections. Signé : Claire Vasseur.",
  finale: "Il arrive. Cours. Maintenant, tu peux courir.",
  midnight: "Minuit.",
  portailNoKey: "Le portail est verrouillé. La clé est à la Réserve, d'après le gardien.",
};
