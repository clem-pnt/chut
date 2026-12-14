// CHUT — logique de jeu pure : carte, collisions, A*, IA du Lecteur, bruit, état, interactions, sauvegarde.
// Aucun appel au rendu ni à l'audio : ce module est exécuté tel quel par les tests Node et par le bot.
import { MAP, OBJECTS, START, ZONES, PATROL_STACKS, PATROL_RESERVE, LECTEUR_START, FINALE_SPAWN, LINES } from './levelData.js';

export const TILE = 2;
export const PLAYER_R = 0.32;
export const SPEED = { walk: 2.4, run: 4.6, crouch: 1.25 };
export const NOISE = { walk: 6, run: 16, crouch: 1.2, click: 3, door: 18, book: 24, mechanism: 60 };
export const AI_SPEED = { patrol: 1.1, investigate: 2.1, chase: 3.9, search: 1.5, finale: 3.7 };
export const CATCH_DIST = 0.85;
export const SAVE_KEY = 'chut.save.v1';

// ---------- Carte ----------
export function tileAt(x, y) { return (MAP[y] && MAP[y][x]) || '#'; }
export const W = MAP[0].length, H = MAP.length;
export const toWorld = (tx, ty) => ({ x: tx * TILE + TILE / 2, z: ty * TILE + TILE / 2 });
export const toTile = (x, z) => ({ x: Math.floor(x / TILE), y: Math.floor(z / TILE) });
export function zoneAt(tx, ty) {
  for (const z of ZONES) if (tx >= z.x0 && tx <= z.x1 && ty >= z.y0 && ty <= z.y1) return z.id;
  return 'hall';
}
const FLOOR = new Set(['.', 'm', 'c', 'a']);
export function isFloorChar(c) { return FLOOR.has(c); }
export function surfaceAt(tx, ty) {
  const c = tileAt(tx, ty);
  return c === 'm' ? 'marbre' : c === 'c' ? 'moquette' : c === 'a' ? 'pierre' : 'bois';
}
// Une tuile est franchissable pour le joueur selon l'état des portes.
export function walkable(st, tx, ty) {
  const c = tileAt(tx, ty);
  if (FLOOR.has(c)) return true;
  if (c === '1') return !!st.flags.door1;
  if (c === '2') return !!st.flags.door2;
  return false;
}
// Pour le Lecteur : magasins + Réserve, jamais hall ni salle de lecture sauf pendant la poursuite finale.
export function aiWalkable(st, tx, ty) {
  if (!walkable(st, tx, ty)) return false;
  if (st.flags.finale) return true;
  const z = zoneAt(tx, ty);
  if (tileAt(tx, ty) === '2') return true;
  return z === 'magasins' || (z === 'reserve' && st.flags.door2);
}

// ---------- Collisions (cercle contre tuiles pleines, glissement) ----------
export function moveWithCollision(st, pos, dx, dz, r = PLAYER_R) {
  const tryAxis = (nx, nz) => {
    const minX = Math.floor((nx - r) / TILE), maxX = Math.floor((nx + r) / TILE);
    const minY = Math.floor((nz - r) / TILE), maxY = Math.floor((nz + r) / TILE);
    for (let ty = minY; ty <= maxY; ty++) for (let tx = minX; tx <= maxX; tx++) {
      if (walkable(st, tx, ty)) continue;
      const cx = Math.max(tx * TILE, Math.min(nx, tx * TILE + TILE));
      const cz = Math.max(ty * TILE, Math.min(nz, ty * TILE + TILE));
      if ((nx - cx) ** 2 + (nz - cz) ** 2 < r * r) return false;
    }
    return true;
  };
  if (tryAxis(pos.x + dx, pos.z)) pos.x += dx;
  if (tryAxis(pos.x, pos.z + dz)) pos.z += dz;
  return pos;
}

// ---------- A* (4 voisins + diagonales sans couper les coins) ----------
export function findPath(passable, sx, sy, tx, ty, maxIter = 6000) {
  if (!passable(tx, ty)) return null;
  const key = (x, y) => y * W + x;
  const open = [[sx, sy]], g = new Map([[key(sx, sy), 0]]), came = new Map(), f = new Map();
  const h = (x, y) => Math.hypot(x - tx, y - ty);
  f.set(key(sx, sy), h(sx, sy));
  const closed = new Set();
  let it = 0;
  while (open.length && it++ < maxIter) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (f.get(key(...open[i])) < f.get(key(...open[bi]))) bi = i;
    const [cx, cy] = open.splice(bi, 1)[0];
    const ck = key(cx, cy);
    if (cx === tx && cy === ty) {
      const path = [[cx, cy]];
      let k = ck;
      while (came.has(k)) { k = came.get(k); path.unshift([k % W, Math.floor(k / W)]); }
      return path;
    }
    closed.add(ck);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (!passable(nx, ny)) continue;
      if (dx && dy && (!passable(cx + dx, cy) || !passable(cx, cy + dy))) continue;
      const nk = key(nx, ny);
      if (closed.has(nk)) continue;
      const ng = g.get(ck) + (dx && dy ? 1.4142 : 1);
      if (ng < (g.has(nk) ? g.get(nk) : Infinity)) {
        g.set(nk, ng); came.set(nk, ck); f.set(nk, ng + h(nx, ny));
        if (!open.some(o => o[0] === nx && o[1] === ny)) open.push([nx, ny]);
      }
    }
  }
  return null;
}

// ---------- Générateur pseudo-aléatoire reproductible ----------
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// ---------- Le Lecteur ----------
export function newLecteur() {
  const p = toWorld(...LECTEUR_START);
  return { x: p.x, z: p.z, state: 'patrol', wp: 0, path: [], pathT: 0, goal: null, heard: null, lastHeardT: -99, searchLeft: 0, t: 0, yaw: 0, alert: 0 };
}

function setGoal(ai, st, tx, ty) {
  const s = toTile(ai.x, ai.z);
  const pass = (x, y) => aiWalkable(st, x, y);
  let gx = tx, gy = ty;
  if (!pass(gx, gy)) { // cible hors territoire : tuile praticable la plus proche
    let best = null, bd = 1e9;
    for (let y = ty - 4; y <= ty + 4; y++) for (let x = tx - 4; x <= tx + 4; x++)
      if (pass(x, y)) { const d = (x - tx) ** 2 + (y - ty) ** 2; if (d < bd) { bd = d; best = [x, y]; } }
    if (!best) return false;
    [gx, gy] = best;
  }
  const p = findPath(pass, s.x, s.y, gx, gy);
  if (!p) return false;
  ai.path = p.slice(1); ai.goal = [gx, gy];
  return true;
}

// Le Lecteur perçoit un bruit (x, z, rayon). Retourne true s'il l'a entendu.
export function hear(ai, st, x, z, radius) {
  if (ai.state === 'dormant') return false;
  const d = Math.hypot(ai.x - x, ai.z - z);
  if (d > radius) return false;
  const t = toTile(x, z);
  ai.heard = { x, z, tx: t.x, ty: t.y };
  ai.lastHeardT = ai.t;
  if (ai.state === 'finale') return true;
  const close = d < 5 || (radius >= 12 && d < 11);
  if (ai.state === 'chase' || close) {
    if (ai.state !== 'chase') ai.alert = 1;
    ai.state = 'chase';
  } else {
    ai.state = 'investigate';
  }
  ai.pathT = 0; // replanifier
  return true;
}

export function updateLecteur(ai, st, player, dt, rand) {
  ai.t += dt;
  if (ai.state === 'dormant') return null;
  ai.alert = Math.max(0, ai.alert - dt * 0.5);
  const pass = (x, y) => aiWalkable(st, x, y);
  ai.pathT -= dt;

  if (ai.state === 'finale') {
    if (ai.pathT <= 0) { const t = toTile(player.x, player.z); setGoal(ai, st, t.x, t.y); ai.pathT = 0.4; }
  } else if (ai.state === 'chase' || ai.state === 'investigate') {
    if (ai.state === 'chase' && ai.t - ai.lastHeardT > 5) { ai.state = 'search'; ai.searchLeft = 4; ai.pathT = 0; }
    else if (ai.pathT <= 0 && ai.heard) {
      if (!setGoal(ai, st, ai.heard.tx, ai.heard.ty)) { ai.state = 'search'; ai.searchLeft = 3; }
      ai.pathT = ai.state === 'chase' ? 0.5 : 2.5;
    }
    if (ai.state === 'investigate' && ai.path.length === 0 && ai.pathT < 2) { ai.state = 'search'; ai.searchLeft = 3; ai.pathT = 0; }
  } else if (ai.state === 'search') {
    if (ai.path.length === 0) {
      if (ai.searchLeft-- <= 0) { ai.state = 'patrol'; ai.pathT = 0; }
      else {
        const c = ai.heard ? [ai.heard.tx, ai.heard.ty] : [toTile(ai.x, ai.z).x, toTile(ai.x, ai.z).y];
        for (let k = 0; k < 12; k++) {
          const x = c[0] + Math.round((rand() - 0.5) * 7), y = c[1] + Math.round((rand() - 0.5) * 7);
          if (pass(x, y) && setGoal(ai, st, x, y)) break;
        }
      }
    }
  }
  if (ai.state === 'patrol' && (ai.path.length === 0 || ai.pathT <= -20)) {
    const route = st.flags.door2 ? PATROL_STACKS.concat(PATROL_RESERVE) : PATROL_STACKS;
    // choix d'un waypoint : souvent le suivant, parfois un saut au hasard (imprévisible mais lisible)
    ai.wp = rand() < 0.7 ? (ai.wp + 1) % route.length : Math.floor(rand() * route.length);
    const [wx, wy] = route[ai.wp % route.length];
    setGoal(ai, st, wx, wy);
    ai.pathT = 0;
  }

  // Déplacement le long du chemin
  const speed = AI_SPEED[ai.state] || 1;
  let step = speed * dt;
  while (step > 0 && ai.path.length) {
    const [px, py] = ai.path[0];
    const w = toWorld(px, py);
    const dx = w.x - ai.x, dz = w.z - ai.z, d = Math.hypot(dx, dz);
    if (d < 0.05) { ai.path.shift(); continue; }
    const m = Math.min(step, d);
    ai.x += dx / d * m; ai.z += dz / d * m; step -= m;
    const targetYaw = Math.atan2(-dx, -dz);
    let dy = targetYaw - ai.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
    ai.yaw += dy * Math.min(1, dt * 4);
  }
  // En poursuite rapprochée, il fonce droit sur la source si la tuile est praticable
  if ((ai.state === 'chase' || ai.state === 'finale') && ai.heard) {
    const tp = ai.state === 'finale' ? player : ai.heard;
    const d = Math.hypot(tp.x - ai.x, tp.z - ai.z);
    if (d < 2.2 && d > 0.01) {
      const nx = ai.x + (tp.x - ai.x) / d * speed * dt * 0.5, nz = ai.z + (tp.z - ai.z) / d * speed * dt * 0.5;
      const t = toTile(nx, nz); if (pass(t.x, t.y)) { ai.x = nx; ai.z = nz; }
    }
  }
  const d = Math.hypot(player.x - ai.x, player.z - ai.z);
  return d < CATCH_DIST ? 'caught' : null;
}

// ---------- État de jeu ----------
export function newState() {
  const p = toWorld(START.x, START.y);
  return {
    v: 1,
    player: { x: p.x, z: p.z, yaw: START.yaw, pitch: -0.25 },
    inv: [], pages: 0, books: [], placed: 0, docsRead: [], taken: [],
    flags: {}, deaths: 0, time: 0, ending: null,
  };
}
export function objWorldPos(o) {
  const w = toWorld(o.at[0], o.at[1]);
  if (o.face === 'n') w.z -= TILE / 2 - 0.12;
  if (o.face === 's') w.z += TILE / 2 - 0.12;
  if (o.from && !o.face) { w.x += (o.from[0] - o.at[0]) * (TILE / 2 - 0.1); w.z += (o.from[1] - o.at[1]) * (TILE / 2 - 0.1); }
  if (o.off) { w.x += o.off[0]; w.z += o.off[1]; }
  return w;
}
export function objVisible(st, o) {
  if (st.taken.includes(o.id)) return false;
  if (o.type === 'door' && o.door === '1' && st.flags.door1) return false;
  if (o.type === 'door' && o.door === '2' && st.flags.door2) return false;
  if (o.type === 'registre' && st.flags.desherbe) return false;
  return true;
}
export const REACH = 2.35;
// Objet visé : le plus proche dans le cône de vue et à portée.
export function pickTarget(st, player) {
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  let best = null, bs = -1;
  for (const o of OBJECTS) {
    if (!objVisible(st, o)) continue;
    const w = objWorldPos(o);
    const dx = w.x - player.x, dz = w.z - player.z, d = Math.hypot(dx, dz);
    if (d > REACH) continue;
    const dot = d < 0.01 ? 1 : (dx * fx + dz * fz) / d;
    if (dot < 0.72) continue;
    const s = dot * 2 - d * 0.35;
    if (s > bs) { bs = s; best = o; }
  }
  return best;
}
export function promptFor(st, o) {
  if (o.type === 'book') return `Prendre « ${o.title} » (${o.cote})`;
  if (o.type === 'lectern') return st.books.length > st.placed ? 'Poser les livres sur le lutrin' : o.label;
  if (o.type === 'door' && o.door === '1' && !st.inv.includes('cle_magasins')) return 'Porte des magasins';
  return o.label;
}

// Interaction : modifie l'état et renvoie une liste d'événements (sons, bruits, textes, checkpoint…)
export function interact(st, o) {
  const ev = [];
  const p = objWorldPos(o);
  const say = (k) => ev.push({ t: 'line', text: LINES[k] || k });
  switch (o.type) {
    case 'doc':
      ev.push({ t: 'doc', doc: o.doc });
      if (!st.docsRead.includes(o.doc)) st.docsRead.push(o.doc);
      if (o.doc === 'fiche' && !st.flags.sawFiche) { st.flags.sawFiche = 1; ev.push({ t: 'afterdoc', line: LINES.fiche }); }
      break;
    case 'page':
      st.taken.push(o.id); st.pages++;
      ev.push({ t: 'sfx', s: 'page' }, { t: 'doc', doc: o.doc }, { t: 'noise', x: p.x, z: p.z, r: NOISE.crouch });
      if (!st.docsRead.includes(o.doc)) st.docsRead.push(o.doc);
      break;
    case 'item':
      st.taken.push(o.id); st.inv.push(o.item);
      ev.push({ t: 'sfx', s: o.item === 'lampe' ? 'click' : 'keys' }, { t: 'item', item: o.item });
      if (o.item === 'lampe') { st.flags.torch = 1; ev.push({ t: 'tutorial', k: 'torch' }); }
      if (o.item !== 'lampe') ev.push({ t: 'noise', x: p.x, z: p.z, r: NOISE.click }, { t: 'checkpoint' });
      break;
    case 'door':
      if (o.door === '1') {
        if (!st.inv.includes('cle_magasins')) { ev.push({ t: 'sfx', s: 'locked' }); say('stacksLocked'); break; }
        st.flags.door1 = 1; ev.push({ t: 'sfx', s: 'door' }, { t: 'noise', x: p.x, z: p.z, r: NOISE.door }, { t: 'checkpoint' });
      } else { ev.push({ t: 'sfx', s: 'locked' }); say('reserveLocked'); }
      break;
    case 'book':
      if (o.correct) {
        st.taken.push(o.id); st.books.push(o.id);
        ev.push({ t: 'sfx', s: 'bookTake' }, { t: 'noise', x: p.x, z: p.z, r: NOISE.crouch }, { t: 'line', text: LINES.gotBook }, { t: 'checkpoint' });
      } else {
        st.flags['fell_' + o.id] = (st.flags['fell_' + o.id] || 0) + 1;
        ev.push({ t: 'sfx', s: 'bookFall', x: p.x, z: p.z }, { t: 'noise', x: p.x, z: p.z, r: NOISE.book }, { t: 'line', text: LINES.wrongBook }, { t: 'shake', a: 0.4 });
      }
      break;
    case 'lectern':
      if (st.books.length > st.placed) {
        st.placed = st.books.length;
        ev.push({ t: 'sfx', s: 'bookPlace' });
        if (st.placed >= 3) {
          st.flags.door2 = 1;
          ev.push({ t: 'sfx', s: 'mechanism' }, { t: 'noise', x: p.x, z: p.z, r: NOISE.mechanism }, { t: 'line', text: LINES.mechanism }, { t: 'shake', a: 0.8 }, { t: 'checkpoint' });
        } else ev.push({ t: 'line', text: `${st.placed} livre${st.placed > 1 ? 's' : ''} sur 3.` });
      } else say(st.placed ? `${st.placed} livre${st.placed > 1 ? 's' : ''} sur 3. Il en manque.` : 'lecternEmpty');
      break;
    case 'registre':
      if (st.pages < 3) { say('registreNoPages'); ev.push({ t: 'sfx', s: 'page' }); break; }
      st.flags.desherbe = 1; st.flags.finale = 1;
      if (!st.inv.includes('cle_portail')) { st.inv.push('cle_portail'); st.taken.push('cle_portail'); }
      ev.push({ t: 'sfx', s: 'write' }, { t: 'line', text: LINES.registreDone }, { t: 'finale' }, { t: 'checkpoint' });
      break;
    case 'exit':
      if (!st.inv.includes('cle_portail')) { ev.push({ t: 'sfx', s: 'locked' }); say(st.flags.door1 ? 'portailNoKey' : 'exitLocked'); break; }
      st.ending = st.flags.desherbe ? 'B' : 'A';
      ev.push({ t: 'sfx', s: 'door' }, { t: 'ending', e: st.ending });
      break;
  }
  return ev;
}

// Objectif courant affiché au joueur
export function objective(st) {
  if (st.flags.finale) return 'Fuir jusqu\'au portail du hall.';
  if (st.flags.door2) {
    if (!st.flags.sawFiche) return 'Explorer la Réserve.';
    if (st.pages < 3) return st.inv.includes('cle_portail') ? `Trouver les pages du registre (${st.pages}/3), ou partir par le portail.` : `Trouver la clé du portail. Pages du registre : ${st.pages}/3.`;
    return 'Inscrire le fonds au registre des éliminations.';
  }
  if (st.flags.door1) return st.books.length < 3 ? `Trouver les trois ouvrages du lutrin (${st.books.length}/3).` : 'Poser les livres sur le lutrin, près de la porte de la Réserve.';
  if (st.inv.includes('cle_magasins')) return 'Ouvrir la porte des magasins, au fond du hall.';
  if (!st.flags.torch) return 'Prendre la lampe torche sur la table.';
  return 'Trouver une sortie.';
}

// ---------- Sauvegarde ----------
export function snapshot(st, ai) { return JSON.stringify({ st, ai }); }
export function restore(json) {
  const o = JSON.parse(json);
  if (!o || !o.st || o.st.v !== 1) throw new Error('sauvegarde incompatible');
  return o;
}
export function finaleSpawn(ai) {
  const p = toWorld(...FINALE_SPAWN);
  Object.assign(ai, { x: p.x, z: p.z, state: 'finale', path: [], pathT: 0, alert: 1 });
}
