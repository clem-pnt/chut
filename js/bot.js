// CHUT — bot de playthrough : joue le jeu à partir de la simulation, objectif par objectif.
// Utilisé par les tests Node (logique seule) et dans le navigateur (jeu complet, via window.__chut).
import { OBJECTS } from './levelData.js';
import { walkable, findPath, toTile, toWorld, objWorldPos, pickTarget, REACH, zoneAt, objVisible } from './logic.js';

export const PLAN_B = ['note_reveil', 'lampe', 'journal', 'dewey', 'cle_magasins', 'porte_magasins', 'note_enigme', 'page2',
  'b1331', 'b0270', 'page1', 'b8083', 'lutrin', 'fiche', 'lettre', 'page3', 'cle_portail', 'registre', 'portail'];
export const PLAN_A = ['note_reveil', 'lampe', 'journal', 'cle_magasins', 'porte_magasins', 'note_enigme',
  'b1331', 'b0270', 'b8083', 'lutrin', 'fiche', 'cle_portail', 'portail'];

const byId = Object.fromEntries(OBJECTS.map(o => [o.id, o]));

// Tuile d'approche : praticable, d'où l'objet est à portée, la plus proche du joueur.
export function approachTile(st, o, from) {
  const w = objWorldPos(o);
  let best = null, bd = 1e9;
  for (let y = o.at[1] - 2; y <= o.at[1] + 2; y++) for (let x = o.at[0] - 2; x <= o.at[0] + 2; x++) {
    if (!walkable(st, x, y)) continue;
    const c = toWorld(x, y);
    const d = Math.hypot(c.x - w.x, c.z - w.z);
    if (d > REACH - 0.25) continue;
    const cost = d * 3 + Math.hypot(x - from.x, y - from.y) * 0.1;
    if (cost < bd) { bd = cost; best = [x, y]; }
  }
  return best;
}

function isDone(st, o) {
  if (o.type === 'doc') return st.docsRead.includes(o.doc);
  if (o.type === 'door') return o.door === '1' ? !!st.flags.door1 : !!st.flags.door2;
  if (o.type === 'lectern') return !!st.flags.door2;
  if (o.type === 'registre') return !!st.flags.desherbe;
  if (o.type === 'exit') return !!st.ending;
  return st.taken.includes(o.id);
}

export function makeBot(plan) { return { plan, deaths: 0, i: 0, path: null, repath: 0, done: false, stuck: 0, last: null, log: [] }; }

export function botInput(bot, g, dt) {
  const st = g.st, p = st.player;
  const inp = { mx: 0, mz: 0, dyaw: 0, dpitch: 0, use: false, run: false, crouch: false };
  if (bot.done || st.ending) { bot.done = true; return inp; }
  if (st.deaths !== bot.deaths) { // retour au checkpoint : reprendre au premier objectif non accompli
    bot.deaths = st.deaths; bot.path = null;
    bot.i = bot.plan.findIndex(id => !isDone(st, byId[id]));
  }
  const o = byId[bot.plan[bot.i]];
  if (!o || !objVisible(st, o) && o.type !== 'lectern') { bot.i++; bot.path = null; return inp; }
  const here = toTile(p.x, p.z);
  bot.repath -= dt;
  if (!bot.path || bot.repath <= 0) {
    const at = approachTile(st, o, here);
    if (!at) throw new Error('aucune tuile d\'approche pour ' + o.id);
    bot.path = findPath((x, y) => walkable(st, x, y), here.x, here.y, at[0], at[1]);
    if (!bot.path) throw new Error('aucun chemin vers ' + o.id);
    if (bot.path.length > 1) bot.path.shift(); // la tuile courante n'est pas une étape
    bot.repath = 3.0;
  }
  // mode : accroupi dans le territoire du Lecteur, course pendant la poursuite finale
  const z = zoneAt(here.x, here.y);
  if (st.flags.finale) inp.run = true; else if (z === 'magasins' || z === 'reserve') inp.crouch = true;

  let target = null;
  while (bot.path.length) {
    const [tx, ty] = bot.path[0]; const w = toWorld(tx, ty);
    if (Math.hypot(w.x - p.x, w.z - p.z) < 0.3 && bot.path.length > 1) { bot.path.shift(); continue; }
    target = w; break;
  }
  const ow = objWorldPos(o);
  const atEnd = bot.path.length <= 1 && target && Math.hypot(target.x - p.x, target.z - p.z) < 0.35;
  const aim = atEnd ? ow : target;
  if (aim) {
    const want = Math.atan2(-(aim.x - p.x), -(aim.z - p.z));
    let d = want - p.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    inp.dyaw = Math.max(-8 * dt, Math.min(8 * dt, d));
    inp.dpitch = (-0.2 - p.pitch) * Math.min(1, dt * 3);
    if (!atEnd) {
      inp.mx = Math.abs(d) < 0.35 ? 1 : 0;
    } else if (Math.abs(d) < 0.08 && pickTarget(st, p) === o) {
      inp.use = true;
      bot.log.push({ id: o.id, t: +st.time.toFixed(1) });
      bot.i++; bot.path = null;
      if (bot.i >= bot.plan.length) bot.done = true;
    }
  }
  // anti-blocage
  const pos = p.x.toFixed(2) + ',' + p.z.toFixed(2);
  bot.stuck = pos === bot.last ? bot.stuck + dt : 0; bot.last = pos;
  if (bot.stuck > 4) { bot.path = null; bot.stuck = 0; inp.mz = 1; }
  return inp;
}
