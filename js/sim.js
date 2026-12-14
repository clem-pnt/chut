// CHUT — boucle de simulation pure, partagée par le jeu, les tests Node et le bot.
import {
  newState, newLecteur, rng, moveWithCollision, toTile, surfaceAt, zoneAt, SPEED, NOISE, hear, updateLecteur,
  pickTarget, interact, snapshot, restore, finaleSpawn, toWorld, aiWalkable,
} from './logic.js';
import { PATROL_STACKS } from './levelData.js';

export const MIDNIGHT_T = 13 * 60; // 23 h 47 + 13 min
const STRIDE = { walk: 0.95, run: 1.45, crouch: 0.7 };

export function createGame(seed = 7) {
  const g = { st: newState(), ai: newLecteur(), rand: rng(seed), stride: 0, noise: 0, mode: 'walk', checkpoint: null, moving: 0 };
  g.checkpoint = snapshot(g.st, g.ai);
  return g;
}

export function resetAIFar(g) {
  const p = g.st.player; let best = null, bd = -1;
  for (const [x, y] of PATROL_STACKS) {
    if (!aiWalkable(g.st, x, y)) continue;
    const w = toWorld(x, y), d = Math.hypot(w.x - p.x, w.z - p.z);
    if (d > bd) { bd = d; best = w; }
  }
  Object.assign(g.ai, { x: best.x, z: best.z, state: 'patrol', path: [], pathT: 0, heard: null, alert: 0 });
}

export function loadCheckpoint(g) {
  const o = restore(g.checkpoint);
  const deaths = g.st.deaths, time = g.st.time;
  g.st = o.st; g.st.deaths = deaths; g.st.time = time;
  g.ai = o.ai;
  if (g.st.flags.finale) finaleSpawn(g.ai); else resetAIFar(g);
}

// Applique les événements d'interaction qui touchent la simulation
function applyEvents(g, ev) {
  for (const e of ev) {
    if (e.t === 'noise') { if (hear(g.ai, g.st, e.x, e.z, e.r)) e.heard = 1; }
    if (e.t === 'finale') finaleSpawn(g.ai);
    if (e.t === 'checkpoint') g.checkpoint = snapshot(g.st, g.ai);
  }
}

// inp : { mx, mz (-1..1, avant/droite), run, crouch, dyaw, dpitch, use }
export function step(g, inp, dt) {
  const st = g.st, p = st.player, ev = [];
  if (st.ending) return ev;
  st.time += dt;
  if (!st.flags.midnight && st.time >= MIDNIGHT_T) { st.flags.midnight = 1; ev.push({ t: 'midnight' }); }

  p.yaw += inp.dyaw || 0;
  p.pitch = Math.max(-1.35, Math.min(1.3, p.pitch + (inp.dpitch || 0)));
  let mx = inp.mx || 0, mz = inp.mz || 0;
  const len = Math.hypot(mx, mz); if (len > 1) { mx /= len; mz /= len; }
  const moving = len > 0.1;
  const mode = inp.crouch ? 'crouch' : (inp.run && moving && mx > 0.2 ? 'run' : 'walk');
  g.mode = mode; g.moving = moving;
  const sp = SPEED[mode] * dt;
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
  const ox = p.x, oz = p.z;
  moveWithCollision(st, p, (fx * mx + rx * mz) * sp, (fz * mx + rz * mz) * sp);
  const moved = Math.hypot(p.x - ox, p.z - oz);
  g.stride += moved;
  g.noise = Math.max(0, g.noise - dt * 1.5);
  if (g.stride >= STRIDE[mode]) {
    g.stride = 0;
    const t = toTile(p.x, p.z);
    const r = NOISE[mode];
    ev.push({ t: 'step', surface: surfaceAt(t.x, t.y), mode, zone: zoneAt(t.x, t.y) });
    g.noise = Math.max(g.noise, r / NOISE.run);
    if (hear(g.ai, st, p.x, p.z, r)) ev.push({ t: 'heard' });
  }

  if (inp.use) {
    const o = pickTarget(st, p);
    if (o) { const iev = interact(st, o); applyEvents(g, iev); ev.push(...iev); }
  }
  if (inp.torchClick) { if (hear(g.ai, st, p.x, p.z, NOISE.click)) ev.push({ t: 'heard' }); }

  const prev = g.ai.state;
  const r = updateLecteur(g.ai, st, p, dt, g.rand);
  if (prev !== 'chase' && g.ai.state === 'chase') ev.push({ t: 'chase' });
  if (r === 'caught') {
    st.deaths++;
    ev.push({ t: 'caught' });
    loadCheckpoint(g);
  }
  return ev;
}
