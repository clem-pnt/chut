// Tests automatisés de la logique (Node, sans navigateur) : node tests/run_tests.mjs
import { MAP, OBJECTS, PATROL_STACKS, PATROL_RESERVE, DOCS, START } from '../js/levelData.js';
import * as L from '../js/logic.js';
import { createGame, step, loadCheckpoint } from '../js/sim.js';
import { makeBot, botInput, PLAN_A, PLAN_B, approachTile } from '../js/bot.js';

let pass = 0, fail = 0;
const results = [];
function test(name, fn) {
  try { fn(); pass++; results.push(['OK', name]); }
  catch (e) { fail++; results.push(['ÉCHEC', name + ' — ' + e.message]); }
}
const assert = (c, m) => { if (!c) throw new Error(m || 'assertion'); };

test('carte rectangulaire et fermée', () => {
  for (const r of MAP) assert(r.length === MAP[0].length, 'ligne de longueur ' + r.length);
  for (let x = 0; x < L.W; x++) { assert(!L.isFloorChar(MAP[0][x]) && !L.isFloorChar(MAP[L.H - 1][x]), 'bord ouvert x=' + x); }
  for (let y = 0; y < L.H; y++) { assert(!L.isFloorChar(MAP[y][0]) && !L.isFloorChar(MAP[y][L.W - 1]), 'bord ouvert y=' + y); }
});

test('départ du joueur sur une tuile praticable', () => {
  assert(L.walkable(L.newState(), START.x, START.y));
});

test('chaque document référencé existe', () => {
  for (const o of OBJECTS) if (o.doc) assert(DOCS[o.doc], 'doc manquant ' + o.doc);
});

test('livres : sur un rayonnage, face à une allée', () => {
  const st = L.newState(); st.flags.door1 = st.flags.door2 = 1;
  for (const o of OBJECTS.filter(o => o.type === 'book')) {
    assert(L.tileAt(...o.at) === 'S', o.id + ' pas sur un rayonnage');
    const fy = o.at[1] + (o.face === 'n' ? -1 : 1);
    assert(L.walkable(st, o.at[0], fy), o.id + ' face à un mur');
  }
  assert(OBJECTS.filter(o => o.type === 'book' && o.correct).length === 3, 'il faut 3 bons livres');
});

test('chaque objet est accessible et sélectionnable', () => {
  const st = L.newState(); st.flags.door1 = st.flags.door2 = 1;
  for (const o of OBJECTS) {
    if (!L.objVisible(st, o)) continue;
    const a = approachTile(st, o, { x: o.at[0], y: o.at[1] });
    assert(a, 'aucune tuile d\'approche : ' + o.id);
    const w = L.toWorld(...a), ow = L.objWorldPos(o);
    const p = { x: w.x, z: w.z, yaw: Math.atan2(-(ow.x - w.x), -(ow.z - w.z)) };
    const t = L.pickTarget(st, p);
    assert(t && t.id === o.id, `objet ${o.id} masqué par ${t && t.id}`);
  }
});

test('connexité : tout le niveau est joignable depuis le départ', () => {
  const st = L.newState(); st.flags.door1 = st.flags.door2 = 1;
  const seen = new Set([START.y * L.W + START.x]); const q = [[START.x, START.y]];
  while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, k = ny * L.W + nx; if (!seen.has(k) && L.walkable(st, nx, ny)) { seen.add(k); q.push([nx, ny]); } } }
  for (let y = 0; y < L.H; y++) for (let x = 0; x < L.W; x++) if (L.walkable(st, x, y)) assert(seen.has(y * L.W + x), `îlot isolé ${x},${y}`);
});

test('portes verrouillées : magasins inaccessibles au départ', () => {
  const st = L.newState();
  assert(!L.findPath((x, y) => L.walkable(st, x, y), START.x, START.y, 28, 12), 'chemin trouvé sans clé');
});

test('A* : chemin valide entre deux coins des magasins', () => {
  const st = L.newState();
  const p = L.findPath((x, y) => L.aiWalkable(st, x, y), 14, 1, 42, 23);
  assert(p && p.length > 20, 'pas de chemin');
  for (const [x, y] of p) assert(L.aiWalkable(st, x, y));
});

test('waypoints du Lecteur praticables et reliés', () => {
  const st = L.newState(); st.flags.door2 = 1;
  for (const [x, y] of PATROL_STACKS.concat(PATROL_RESERVE)) {
    assert(L.aiWalkable(st, x, y), `waypoint ${x},${y}`);
    assert(L.findPath((a, b) => L.aiWalkable(st, a, b), 35, 12, x, y), `waypoint ${x},${y} inaccessible`);
  }
});

test('le Lecteur reste dans son territoire hors finale', () => {
  const st = L.newState();
  assert(!L.aiWalkable(st, 28, 28), 'hall autorisé');
  st.flags.door1 = 1; assert(!L.aiWalkable(st, 28, 24), 'porte des magasins franchissable');
  st.flags.finale = 1; assert(L.aiWalkable(st, 28, 28), 'finale : hall interdit');
});

test('collisions : impossible de traverser un mur ou un rayonnage', () => {
  const st = L.newState(); st.flags.door1 = 1;
  const p = { ...L.toWorld(14, 2) };
  for (let i = 0; i < 200; i++) L.moveWithCollision(st, p, 0.05, 0);
  const t = L.toTile(p.x, p.z); assert(L.walkable(st, t.x, t.y), 'dans un mur');
  assert(t.x === 14, 'a traversé le rayonnage (x=' + t.x + ')');
});

test('bruit : la course alerte, l\'accroupissement non', () => {
  const st = L.newState();
  const ai = L.newLecteur();
  assert(!L.hear(ai, st, ai.x + 6, ai.z, L.NOISE.crouch), 'entendu accroupi à 6 m');
  assert(L.hear(ai, st, ai.x + 6, ai.z, L.NOISE.run) && ai.state === 'chase', 'course non entendue');
  const ai2 = L.newLecteur();
  L.hear(ai2, st, ai2.x + 14, ai2.z, L.NOISE.run); assert(ai2.state === 'investigate', 'bruit lointain : ' + ai2.state);
});

test('poursuite : le Lecteur rattrape un joueur immobile puis abandonne s\'il n\'entend plus rien', () => {
  const st = L.newState(); st.flags.door1 = 1;
  const ai = L.newLecteur(); const r = L.rng(3);
  const pl = { ...L.toWorld(30, 12) };
  L.hear(ai, st, pl.x, pl.z, L.NOISE.run);
  let caught = false;
  for (let i = 0; i < 600 && !caught; i++) caught = L.updateLecteur(ai, st, pl, 1 / 30, r) === 'caught';
  assert(caught, 'jamais rattrapé');
  const ai2 = L.newLecteur(); const far = { ...L.toWorld(14, 23) };
  L.hear(ai2, st, ai2.x + 4, ai2.z, L.NOISE.run);
  for (let i = 0; i < 30 * 30; i++) L.updateLecteur(ai2, st, far, 1 / 30, r);
  assert(ai2.state !== 'chase', 'poursuite sans fin : ' + ai2.state);
});

test('énigme : un leurre fait tomber le livre (bruit fort), les bons ouvrent la Réserve', () => {
  const st = L.newState(); st.flags.door1 = 1;
  const book = id => OBJECTS.find(o => o.id === id);
  const ev = L.interact(st, book('b3982'));
  assert(ev.some(e => e.t === 'noise' && e.r === L.NOISE.book) && st.books.length === 0, 'leurre mal géré');
  for (const id of ['b1331', 'b0270', 'b8083']) L.interact(st, book(id));
  assert(st.books.length === 3);
  L.interact(st, book('lutrin'));
  assert(st.flags.door2, 'Réserve non ouverte');
});

test('registre : refusé sans les 3 pages, déclenche la finale avec', () => {
  const st = L.newState(); st.flags.door2 = 1;
  const reg = OBJECTS.find(o => o.id === 'registre');
  L.interact(st, reg); assert(!st.flags.finale);
  st.pages = 3; const ev = L.interact(st, reg);
  assert(st.flags.finale && st.inv.includes('cle_portail') && ev.some(e => e.t === 'finale'));
});

test('sauvegarde : aller-retour JSON et rejet d\'une version inconnue', () => {
  const g = createGame(1); g.st.inv.push('lampe'); g.st.flags.door1 = 1;
  const o = L.restore(L.snapshot(g.st, g.ai));
  assert(o.st.inv[0] === 'lampe' && o.st.flags.door1 === 1);
  let threw = false; try { L.restore('{"st":{"v":99}}'); } catch { threw = true; }
  assert(threw, 'version inconnue acceptée');
});

test('checkpoint : être attrapé ramène au dernier checkpoint, Lecteur éloigné', () => {
  const g = createGame(2);
  g.st.flags.door1 = 1; g.st.inv.push('cle_magasins');
  g.checkpoint = L.snapshot(g.st, g.ai);
  g.st.player.x = 100; loadCheckpoint(g);
  const d = Math.hypot(g.ai.x - g.st.player.x, g.ai.z - g.st.player.z);
  assert(g.st.player.x !== 100 && d > 10, 'distance ' + d);
});

// Playthroughs complets (logique) : plusieurs graines, deux fins.
function playthrough(plan, seed, maxT = 3600) {
  const g = createGame(seed); const bot = makeBot(plan); const dt = 1 / 30;
  let t = 0;
  while (!g.st.ending && t < maxT) { step(g, botInput(bot, g, dt), dt); t += dt; }
  return { g, bot, t };
}
const stats = [];
for (const [name, plan, want] of [['A', PLAN_A, 'A'], ['B', PLAN_B, 'B']]) {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    test(`playthrough bot fin ${name}, graine ${seed}`, () => {
      const { g, t } = playthrough(plan, seed);
      assert(g.st.ending === want, `fin ${g.st.ending} au lieu de ${want} (t=${t.toFixed(0)}s)`);
      stats.push({ fin: name, seed, duree_s: Math.round(t), morts: g.st.deaths });
    });
  }
}

for (const [s, n] of results) console.log(`${s.padEnd(6)} ${n}`);
console.log('\nDurées et morts du bot :', JSON.stringify(stats));
console.log(`\n${pass} réussis, ${fail} échoués`);
process.exit(fail ? 1 : 0);
