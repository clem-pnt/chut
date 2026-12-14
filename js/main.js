// CHUT — point d'entrée : rendu, post-process, entrées, interface, audio, boucle.
import * as THREE from 'three';
import { buildWorld } from './world.js';
import { Audio } from './audio.js';
import { createGame, step, loadCheckpoint } from './sim.js';
import { pickTarget, promptFor, objective, toTile, zoneAt, snapshot, restore, SAVE_KEY, finaleSpawn, objWorldPos } from './logic.js';
import { DOCS, ENDINGS, LINES, ITEMS, ZONES } from './levelData.js';
import { makeBot, botInput, PLAN_A, PLAN_B } from './bot.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* stockage indisponible */ } },
  del(k) { try { localStorage.removeItem(k); } catch { } },
};

// ---------- Réglages ----------
const DEFAULTS = { master: 0.9, music: 0.8, sfx: 0.9, sens: 1, fov: 75, gamma: 1, inv: '0', keys: 'azerty', subs: '1', fx: '1', q: 'high', calibrated: 0 };
let S = { ...DEFAULTS };
try { Object.assign(S, JSON.parse(store.get('chut.settings') || '{}')); } catch { }
const saveSettings = () => store.set('chut.settings', JSON.stringify(S));

// ---------- Rendu ----------
const canvas = $('c');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); }
catch (e) { $('load').classList.remove('on'); $('nogl').classList.add('on'); throw e; }
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const camera = new THREE.PerspectiveCamera(S.fov, 1, 0.05, 120);
let rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
const post = new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: 0.06 }, uVig: { value: 0.75 }, uCA: { value: 0.0025 }, uFear: { value: 0 }, uExposure: { value: 1.5 }, uGamma: { value: 1 }, uFlash: { value: 0 }, uRed: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uGrain,uVig,uCA,uFear,uExposure,uGamma,uFlash,uRed; varying vec2 vUv;
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); }
    void main(){
      vec2 cc = vUv-0.5; float r = length(cc);
      vec2 uv = vUv + cc*sin(uTime*1.7)*0.006*uFear;
      float ca = (uCA + uFear*0.008)*r*4.0;
      vec3 col = vec3(texture2D(tDiffuse, uv+cc*ca*0.02).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv-cc*ca*0.02).b);
      col = aces(col*uExposure);
      float l = dot(col, vec3(0.299,0.587,0.114));
      col = mix(col, col*vec3(0.82,0.95,1.2), (1.0-smoothstep(0.0,0.3,l))*0.55);
      col = mix(col, col*vec3(1.08,1.0,0.86), smoothstep(0.35,1.0,l)*0.5);
      col = mix(col, vec3(l), 0.12 + uFear*0.4);
      col = pow(max(col,0.0), vec3(1.0/2.2));
      col = pow(col, vec3(1.0/uGamma));
      col *= mix(1.0, smoothstep(0.9, 0.22, r), uVig + uFear*0.25);
      float n = fract(sin(dot(vUv*vec2(1234.5,987.6)+fract(uTime*7.13)*91.7, vec2(12.9898,78.233)))*43758.5453);
      col += (n-0.5)*uGrain;
      col += uRed*vec3(0.35,0.0,0.0)*(0.4+r);
      col = mix(col, vec3(0.0), uFlash);
      gl_FragColor = vec4(col, 1.0);
    }`,
  depthTest: false, depthWrite: false,
});
const postScene = new THREE.Scene(), postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post));
let resScale = 1;
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  const pr = renderer.getPixelRatio() * resScale;
  rt.setSize(Math.floor(w * pr), Math.floor(h * pr));
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

// ---------- Monde ----------
let W = null, game = null;
const audio = new Audio();
const flash = new THREE.SpotLight(0xfff0d4, 0, 28, 0.52, 0.8, 2);
const fill = new THREE.PointLight(0xb8c4e0, 0.45, 5, 2);
const spill = new THREE.SpotLight(0xffe6c0, 0, 14, 0.95, 1, 2);
const flashTarget = new THREE.Object3D();
flash.target = flashTarget; spill.target = flashTarget;

async function loadWorld() {
  const bar = $('loadbar').firstElementChild;
  bar.style.width = '15%';
  try { await Promise.race([Promise.all(['600 56px "EB Garamond"', '27px Caveat', '16px "Special Elite"'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]); } catch { }
  bar.style.width = '35%'; await new Promise(r => setTimeout(r, 30));
  W = buildWorld(S.q);
  bar.style.width = '85%'; await new Promise(r => setTimeout(r, 30));
  flash.castShadow = S.q === 'high';
  flash.shadow.mapSize.set(1024, 1024); flash.shadow.camera.near = 0.2; flash.shadow.camera.far = 24; flash.shadow.bias = -0.0004; flash.shadow.normalBias = 0.02;
  W.scene.add(flash, spill, flashTarget, fill, camera);
  resize();
  renderer.compile(W.scene, camera);
  bar.style.width = '100%';
}

// ---------- Interface ----------
const ui = { state: 'load', subs: [], shake: 0, fear: 0, deathT: 0, invOpen: false, seenZones: {}, tutoT: 0, lockFail: false };
function show(id, on = true) { $(id).classList.toggle('on', on); }
function fadeTo(v, ms = 800) { const f = $('fade'); f.style.transition = `opacity ${ms}ms`; f.style.opacity = v; }
function sub(text, cls = '', dur = 4.5) {
  if (cls === 'cap' && S.subs !== '1') return;
  const p = document.createElement('p'); p.textContent = text; if (cls) p.className = cls;
  $('subs').appendChild(p); ui.subs.push({ p, t: dur });
  while (ui.subs.length > 3) { ui.subs.shift().p.remove(); }
}
function tuto(html, dur = 9) { $('tuto').innerHTML = html; $('tuto').style.opacity = 1; ui.tutoT = dur; }
const K = () => S.keys === 'azerty' ? { f: 'Z', l: 'Q', b: 'S', r: 'D' } : { f: 'W', l: 'A', b: 'S', r: 'D' };
function setObjective() { if (!game) return; $('obj').innerHTML = `<small>OBJECTIF</small>${objective(game.st)}`; }
function refreshInv() {
  const st = game.st; const items = st.inv.map(i => ITEMS[i]);
  if (st.pages) items.push(`Pages du registre (${st.pages}/3)`);
  if (st.books.length - st.placed > 0) items.push(`Livres pour le lutrin (${st.books.length - st.placed})`);
  $('invList').innerHTML = items.length ? items.map(t => `<div>${t}</div>`).join('') : '<div class="small">Rien</div>';
}
function openDoc(id) {
  const d = DOCS[id]; if (!d) return;
  $('paper').className = d.style; $('docTitle').textContent = d.title; $('docText').textContent = d.text;
  ui.state = 'doc'; show('doc'); audio.sfx('page');
}
function closeDoc() {
  show('doc', false); ui.state = 'playing';
  if (ui.afterDoc) { sub(ui.afterDoc); ui.afterDoc = null; }
  setObjective(); refreshInv();
}

// Réglages <-> formulaire
const bindings = [['oMaster', 'master'], ['oMusic', 'music'], ['oSfx', 'sfx'], ['oSens', 'sens'], ['oFov', 'fov'], ['oGamma', 'gamma'], ['oGamma2', 'gamma'], ['oInv', 'inv'], ['oKeys', 'keys'], ['oSubs', 'subs'], ['oFx', 'fx'], ['oQ', 'q']];
function syncForm() { for (const [id, k] of bindings) $(id).value = S[k]; }
for (const [id, k] of bindings) $(id).addEventListener('input', (e) => {
  const v = e.target.type === 'range' ? +e.target.value : e.target.value;
  const qChanged = k === 'q' && v !== S.q;
  S[k] = v; saveSettings(); applySettings();
  if (qChanged) store.set('chut.reloadToGame', game && ui.state !== 'title' ? '1' : '');
  if (qChanged) { if (game && ui.from === 'pause') saveGame(); location.reload(); }
  if (k === 'gamma') syncForm();
});
function applySettings() {
  camera.fov = S.fov; camera.updateProjectionMatrix();
  post.uniforms.uGamma.value = S.gamma;
  post.uniforms.uGrain.value = S.fx === '1' ? 0.06 : 0.015;
  post.uniforms.uCA.value = S.fx === '1' ? 0.0025 : 0;
  audio.setVolumes({ master: S.master, music: S.music, sfx: S.sfx });
  $('cA').style.color = `rgb(${Math.round(255 * Math.pow(0.035, 1 / S.gamma))},${Math.round(255 * Math.pow(0.035, 1 / S.gamma))},${Math.round(255 * Math.pow(0.035, 1 / S.gamma))})`;
  $('cB').style.color = `rgb(${Math.round(255 * Math.pow(0.1, 1 / S.gamma))},${Math.round(255 * Math.pow(0.1, 1 / S.gamma))},${Math.round(255 * Math.pow(0.1, 1 / S.gamma))})`;
}

function saveGame() { if (game && game.checkpoint) store.set(SAVE_KEY, game.checkpoint); }
function hasSave() { const s = store.get(SAVE_KEY); if (!s) return false; try { restore(s); return true; } catch { return false; } }

function toTitle() {
  ui.state = 'title'; for (const l of ['hud', 'pause', 'ending', 'doc', 'options', 'credits', 'calib']) show(l, false);
  show('title'); $('bCont').disabled = !hasSave(); document.exitPointerLock?.();
  game = createGame(Date.now() % 9999); // décor du menu
  fadeTo(0, 1500);
}
function startGame(fromSave) {
  audio.start(); applySettings();
  game = createGame((Date.now() % 9999) + 1);
  if (fromSave) {
    const raw = store.get(SAVE_KEY);
    try { game.checkpoint = raw; loadCheckpoint(game); } catch { game = createGame(); }
  } else store.del(SAVE_KEY);
  for (const l of ['title', 'ending', 'pause', 'options', 'credits']) show(l, false);
  show('hud'); ui.state = 'playing'; ui.seenZones = {}; ui.subs.forEach(s => s.p.remove()); ui.subs = [];
  syncWorldInstant();
  fadeTo(1, 0); setTimeout(() => fadeTo(0, 2500), 50);
  requestLock();
  setObjective(); refreshInv();
  if (!fromSave) {
    setTimeout(() => sub(LINES.wake), 1600);
    const k = K();
    tuto(`<b>${k.f}${k.l}${k.b}${k.r}</b> se déplacer · <b>Souris</b> regarder<br><b>E</b> interagir · <b>Tab</b> inventaire · <b>Échap</b> pause`, 14);
  } else sub('Reprise au dernier checkpoint.', 'cap');
}

// ---------- Entrées ----------
const keys = {}; let mouse = { dx: 0, dy: 0, down: false }, useQueued = false, torchQueued = false, crouchToggle = false;
function requestLock() {
  if (window.__chut?.manualMode) return;
  try { const p = canvas.requestPointerLock?.(); if (p && p.catch) p.catch(() => { ui.lockFail = true; }); } catch { ui.lockFail = true; }
}
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  $('lockhint').style.display = 'none';
  if (!locked && ui.state === 'playing' && !ui.lockFail) pauseGame();
});
document.addEventListener('pointerlockerror', () => { ui.lockFail = true; });
canvas.addEventListener('mousedown', (e) => {
  mouse.down = true;
  if (ui.state === 'playing' && document.pointerLockElement !== canvas && !ui.lockFail) requestLock();
});
window.addEventListener('mouseup', () => { mouse.down = false; });
window.addEventListener('mousemove', (e) => {
  if (ui.state !== 'playing') return;
  if (document.pointerLockElement === canvas || (ui.lockFail && mouse.down)) { mouse.dx += e.movementX; mouse.dy += e.movementY; }
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'Tab') e.preventDefault();
  if (e.repeat) return;
  keys[e.code] = true;
  if (ui.state === 'doc' && (e.code === 'KeyE' || e.code === 'Escape' || e.code === 'Space')) { closeDoc(); if (e.code !== 'Escape') requestLock(); return; }
  if (ui.state === 'playing') {
    if (e.code === 'KeyE') useQueued = true;
    if (e.code === 'KeyF') torchQueued = true;
    if (e.code === 'KeyC') crouchToggle = !crouchToggle;
    if (e.code === 'Tab') { ui.invOpen = !ui.invOpen; $('inv').classList.toggle('on', ui.invOpen); refreshInv(); }
    if (e.code === 'Escape' && ui.lockFail) pauseGame();
  } else if (ui.state === 'paused' && e.code === 'Escape') resumeGame();
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

let padPrev = {};
function readPad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const p = pads && [...pads].find(x => x && x.connected);
  if (!p) return null;
  const dz = v => Math.abs(v) < 0.15 ? 0 : v;
  const b = i => p.buttons[i] && p.buttons[i].pressed;
  const edge = i => { const now = b(i), was = padPrev[i]; padPrev[i] = now; return now && !was; };
  const r = { mx: -dz(p.axes[1]), mz: dz(p.axes[0]), lx: dz(p.axes[2]), ly: dz(p.axes[3]), run: b(10) || b(7), use: edge(0), crouch: edge(1), torch: edge(5), pause: edge(9), inv: edge(3) };
  return r;
}

function gatherInput(dt) {
  const inp = { mx: 0, mz: 0, dyaw: 0, dpitch: 0, run: false, crouch: false, use: false, torchClick: false };
  if (keys.KeyW || keys.ArrowUp) inp.mx += 1; if (keys.KeyS || keys.ArrowDown) inp.mx -= 1;
  if (keys.KeyD || keys.ArrowRight) inp.mz += 1; if (keys.KeyA || keys.ArrowLeft) inp.mz -= 1;
  inp.run = !!(keys.ShiftLeft || keys.ShiftRight);
  const sens = 0.0022 * S.sens;
  inp.dyaw = -mouse.dx * sens; inp.dpitch = -mouse.dy * sens * (S.inv === '1' ? -1 : 1); mouse.dx = mouse.dy = 0;
  const pad = readPad();
  if (pad) {
    inp.mx += pad.mx; inp.mz += pad.mz; inp.run = inp.run || pad.run;
    inp.dyaw -= pad.lx * dt * 2.6 * S.sens; inp.dpitch -= pad.ly * dt * 2.0 * S.sens * (S.inv === '1' ? -1 : 1);
    if (pad.use) useQueued = true; if (pad.torch) torchQueued = true; if (pad.crouch) crouchToggle = !crouchToggle;
    if (pad.pause) pauseGame(); if (pad.inv) { ui.invOpen = !ui.invOpen; $('inv').classList.toggle('on', ui.invOpen); refreshInv(); }
  }
  inp.crouch = crouchToggle || !!(keys.ControlLeft || keys.ControlRight);
  if (inp.run && inp.crouch) { crouchToggle = false; inp.crouch = !!(keys.ControlLeft || keys.ControlRight); }
  inp.use = useQueued; useQueued = false;
  if (torchQueued) { torchQueued = false; if (game.st.flags.torch) { game.st.flags.torchOff = !game.st.flags.torchOff; audio.sfx('click'); inp.torchClick = true; } }
  return inp;
}

function pauseGame() {
  if (ui.state !== 'playing') return;
  ui.state = 'paused'; show('pause');
  const st = game.st; const m = Math.floor(st.time / 60);
  $('pstats').textContent = `Temps : ${m} min · Retours au checkpoint : ${st.deaths} · Documents lus : ${st.docsRead.length}`;
  audio.ctx?.suspend?.();
}
function resumeGame() { show('pause', false); show('options', false); ui.state = 'playing'; audio.start(); requestLock(); }

// ---------- Événements de jeu ----------
function handleEvents(ev) {
  for (const e of ev) {
    switch (e.t) {
      case 'step': audio.step(e.surface, e.mode); break;
      case 'sfx': audio.sfx(e.s); if (e.s === 'bookFall') sub('[Un livre s\'écrase au sol]', 'cap'); if (e.s === 'mechanism') sub('[Grincement de chaînes et d\'engrenages]', 'cap'); break;
      case 'line': sub(e.text); break;
      case 'doc': if (!window.__chut.autoDocs) { openDoc(e.doc); document.exitPointerLock?.(); } break;
      case 'afterdoc': ui.afterDoc = e.line; if (window.__chut.autoDocs) sub(e.line); break;
      case 'item': sub(`${ITEMS[e.item]} récupérée.`, 'cap'); refreshInv(); break;
      case 'tutorial': tuto('<b>F</b> allumer ou éteindre la lampe', 8); break;
      case 'chase': audio.stinger(0.8); sub('[Les pages s\'affolent. Il vient vers vous.]', 'cap'); ui.shake = Math.max(ui.shake, 0.3); break;
      case 'shake': ui.shake = Math.max(ui.shake, e.a); break;
      case 'checkpoint': saveGame(); break;
      case 'finale': audio.stinger(1.2); setTimeout(() => sub(LINES.finale), 2600); ui.shake = 1; break;
      case 'midnight': audio.sfx('bell'); sub('[Une horloge sonne au loin]', 'cap'); setTimeout(() => sub(LINES.midnight), 3000); break;
      case 'caught': deathSequence(); break;
      case 'ending': endingSequence(e.e); break;
    }
    if (['item', 'doc', 'checkpoint', 'line'].includes(e.t)) { setObjective(); refreshInv(); }
  }
}

const deathPose = { x: 0, z: 0 };
function deathSequence() {
  ui.state = 'dying'; ui.deathT = 0; audio.death();
  deathPose.x = lastAI.x; deathPose.z = lastAI.z; deathPose.cx = lastPlayer.x; deathPose.cz = lastPlayer.z;
}
function endingSequence(e) {
  ui.state = 'ending'; store.del(SAVE_KEY); document.exitPointerLock?.();
  fadeTo(1, 2500);
  const E = ENDINGS[e];
  setTimeout(() => {
    show('hud', false);
    $('endN').textContent = E.n.toUpperCase(); $('endTitle').textContent = E.title; $('endText').textContent = E.text; $('endHint').textContent = E.hint;
    const st = game.st; $('endStats').textContent = `Temps : ${Math.floor(st.time / 60)} min ${Math.floor(st.time % 60)} s · Retours au checkpoint : ${st.deaths} · Documents lus : ${st.docsRead.length} sur 10 · Pages du registre : ${st.pages}/3`;
    show('ending'); fadeTo(0, 10);
    if (e === 'A') audio.sfx('bell');
  }, window.__chut.manualMode ? 0 : 2600);
}

// ---------- Synchronisation visuelle ----------
const lastAI = { x: 0, z: 0 }, lastPlayer = { x: 0, z: 0 };
const doorAnim = { '1': 0, '2': 0 };
function syncWorldInstant() { doorAnim['1'] = game.st.flags.door1 ? 1 : 0; doorAnim['2'] = game.st.flags.door2 ? 1 : 0; }
let bob = 0, eyeH = 1.62, camShakeT = 0, targetObj = null;

function updateVisuals(dt, t) {
  const st = game.st, p = st.player, ai = game.ai;
  // caméra
  const crouch = game.mode === 'crouch';
  eyeH += ((crouch ? 1.05 : 1.62) - eyeH) * Math.min(1, dt * 8);
  if (game.moving) bob += dt * (game.mode === 'run' ? 11 : game.mode === 'crouch' ? 5 : 7.5);
  const bobA = (S.fx === '1' ? 1 : 0.3) * (game.moving ? (game.mode === 'run' ? 0.055 : 0.03) : 0);
  ui.shake = Math.max(0, ui.shake - dt * 0.8);
  const sh = ui.shake * (S.fx === '1' ? 0.06 : 0.015);
  camera.position.set(p.x + (Math.random() - 0.5) * sh, eyeH + Math.sin(bob) * bobA + (Math.random() - 0.5) * sh, p.z + (Math.random() - 0.5) * sh);
  camera.rotation.set(p.pitch, p.yaw, Math.sin(bob * 0.5) * bobA * 0.3, 'YXZ');
  camera.updateMatrixWorld();
  // lampe torche : légère inertie
  const on = st.flags.torch && !st.flags.torchOff;
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  flash.position.copy(camera.position).addScaledVector(right, 0.18).add(new THREE.Vector3(0, -0.15, 0));
  const want = camera.position.clone().addScaledVector(fwd, 6);
  flashTarget.position.lerp(want, Math.min(1, dt * 10));
  const dAI = Math.hypot(ai.x - p.x, ai.z - p.z);
  const danger = Math.max(0, Math.min(1, (16 - dAI) / 14)) * (ai.state === 'chase' || ai.state === 'finale' ? 1 : 0.65);
  let flick = 1;
  if (danger > 0.45) flick = Math.random() < danger * 0.25 ? 0.15 + Math.random() * 0.4 : 1;
  flash.intensity = on ? 95 * flick : 0; spill.intensity = on ? 9 * flick : 0; spill.position.copy(flash.position);
  fill.position.copy(camera.position); fill.intensity = on ? 0.25 : 0.5;
  W.dustMat.uniforms.uTime.value = t; W.dustMat.uniforms.uCam.value.copy(flash.position); W.dustMat.uniforms.uDir.value.copy(flashTarget.position).sub(flash.position).normalize(); W.dustMat.uniforms.uOn.value = on ? 1 : 0;
  // lampes et ampoules
  for (const L of W.lamps) if (L.flicker) L.light.intensity = L.base * (Math.random() < 0.04 ? 0.2 : 1);
  for (const f of W.flicker) {
    let k = 1;
    if (f.mode === 1) k = Math.sin(t * 13) > 0.92 ? 0.1 : 1;
    if (f.mode === 2) k = (Math.sin(t * 0.7) > 0.6 && Math.random() < 0.3) ? 0.05 : 1;
    if (st.flags.finale) k *= Math.random() < 0.15 ? 0.1 : 1;
    if (danger > 0.6) k *= Math.random() < 0.3 ? 0.2 : 1;
    f.light.intensity = f.base * k; f.bulb.visible = k > 0.5;
  }
  // portes
  for (const id of ['1', '2']) {
    const target = st.flags['door' + id] ? 1 : 0;
    doorAnim[id] += (target - doorAnim[id]) * Math.min(1, dt * 1.2);
    for (const lf of W.doors[id].leaves) lf.rotation.y = lf.userData.base + lf.userData.side * doorAnim[id] * 1.55 * (id === '2' ? -1 : 1);
  }
  // objets
  for (const id in W.objMeshes) {
    const m = W.objMeshes[id];
    m.visible = !st.taken.includes(id);
    if (id === 'lutrin') m.userData.slots.forEach((s, i) => s.visible = i < st.placed);
    if (id === 'registre') m.visible = true;
  }
  // surbrillance de la cible
  const tgt = ui.state === 'playing' ? pickTarget(st, p) : null;
  if (tgt !== targetObj) {
    if (targetObj && W.objMeshes[targetObj.id]) W.objMeshes[targetObj.id].traverse(c => { if (c.material && c.material.emissive) c.material.emissive.setHex(c.userData.em ?? 0); });
    if (tgt && W.objMeshes[tgt.id]) W.objMeshes[tgt.id].traverse(c => { if (c.material && c.material.emissive) { if (c.userData.em === undefined) c.userData.em = c.material.emissive.getHex(); c.material.emissive.setHex(0x3a2c14); } });
    targetObj = tgt;
  }
  $('cross').classList.toggle('hot', !!tgt);
  $('prompt').style.opacity = tgt ? 1 : 0;
  if (tgt) $('prompt').innerHTML = `<b>E</b>${promptFor(st, tgt)}`;
  // Lecteur
  const L = W.lecteur;
  if (ui.state === 'dying') { L.group.position.x = deathPose.x; L.group.position.z = deathPose.z; }
  else { L.group.position.x = ai.x; L.group.position.z = ai.z; L.group.rotation.y = ai.yaw; }
  const agit = ai.state === 'chase' || ai.state === 'finale' ? 1 : ai.state === 'investigate' ? 0.5 : ai.state === 'search' ? 0.35 : 0.1;
  L.update(t, agit);
  // post-process
  ui.fear += ((danger + (ai.state === 'chase' ? 0.3 : 0)) * (S.fx === '1' ? 1 : 0.4) - ui.fear) * Math.min(1, dt * 2);
  post.uniforms.uFear.value = Math.min(1, ui.fear);
  post.uniforms.uTime.value = t;
  // audio
  const zone = zoneAt(toTile(p.x, p.z).x, toTile(p.x, p.z).y);
  const aiZone = zoneAt(toTile(ai.x, ai.z).x, toTile(ai.x, ai.z).y);
  audio.update(dt, { px: p.x, pz: p.z, yaw: p.yaw, lx: ai.x, lz: ai.z, ldist: dAI, agit, danger, chase: ai.state === 'chase' || ai.state === 'finale', zone, inMenu: ui.state === 'title', lecteurAudible: dAI < 34 && (st.flags.door1 || aiZone !== 'magasins' || dAI < 18) });
  // zones (titre à la première entrée)
  if (ui.state === 'playing' && !ui.seenZones[zone]) {
    ui.seenZones[zone] = 1;
    const name = ZONES.find(z => z.id === zone)?.name;
    if (name && st.time > 2) { $('zone').textContent = name; $('zone').style.opacity = 1; setTimeout(() => $('zone').style.opacity = 0, 2600); }
    if (zone === 'magasins' && !st.flags.saidStacks) { st.flags.saidStacks = 1; setTimeout(() => sub(LINES.enterStacks), 1200); const k = K(); tuto('<b>Ctrl</b> ou <b>C</b> s\'accroupir : silencieux<br><b>Maj</b> courir : il vous entendra', 12); }
  }
  if (!ui.heardFirst && dAI < 20 && st.flags.door1) { ui.heardFirst = 1; sub('[Froissement de pages, quelque part dans les rayonnages]', 'cap'); }
  lastAI.x = ai.x; lastAI.z = ai.z; lastPlayer.x = p.x; lastPlayer.z = p.z;
}

function drawNoise(t) {
  const c = $('noise'), g = c.getContext('2d'), w = c.width, h = c.height;
  g.clearRect(0, 0, w, h);
  const a = Math.max(0.04, game.noise) * h * 0.45;
  g.strokeStyle = game.noise > 0.6 ? '#d9483c' : game.noise > 0.25 ? '#d9b26a' : '#8d8474'; g.lineWidth = 2; g.beginPath();
  for (let x = 0; x <= w; x += 3) { const env = Math.sin(Math.PI * x / w); g.lineTo(x, h / 2 + Math.sin(x * 0.18 + t * 12) * a * env * (0.6 + 0.4 * Math.sin(x * 0.05 + t * 5))); }
  g.stroke();
}

// ---------- Boucle ----------
let last = performance.now(), T = 0, titleT = 0;
function frame(now) {
  if (window.__chut.manualMode) return;
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  tick(dt);
  render();
  requestAnimationFrame(frame);
}
function tick(dt, forcedInput) {
  T += dt;
  for (const s of ui.subs) { s.t -= dt; if (s.t < 0.6) s.p.style.opacity = Math.max(0, s.t / 0.6); }
  ui.subs = ui.subs.filter(s => { if (s.t <= 0) { s.p.remove(); return false; } return true; });
  if (ui.tutoT > 0) { ui.tutoT -= dt; if (ui.tutoT <= 0) $('tuto').style.opacity = 0; }
  if (!game || !W) return;
  if (ui.state === 'title') {
    titleT += dt;
    const p = game.st.player; p.x = 57 + Math.sin(titleT * 0.05) * 6; p.z = 52.5 + Math.sin(titleT * 0.08) * 1.2; p.yaw = Math.PI + Math.sin(titleT * 0.04) * 0.25; p.pitch = 0.12;
    game.st.flags.torch = 1; game.st.flags.torchOff = 1; game.moving = false;
    game.ai.x = 70; game.ai.z = 46.5; game.ai.yaw = 0; // derrière la porte des magasins
    updateVisuals(dt, T); return;
  }
  if (ui.state === 'playing') {
    const inp = forcedInput || gatherInput(dt);
    const ev = step(game, inp, dt);
    handleEvents(ev);
    drawNoise(T);
  } else if (ui.state === 'dying') {
    ui.deathT += dt;
    const k = ui.deathT;
    // la caméra se tourne vers lui, il se penche, rouge, noir
    const p = game.st.player;
    p.x = deathPose.cx; p.z = deathPose.cz;
    const want = Math.atan2(-(deathPose.x - p.x), -(deathPose.z - p.z));
    let d = want - p.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    p.yaw += d * Math.min(1, dt * 6); p.pitch += (0.35 - p.pitch) * Math.min(1, dt * 4);
    post.uniforms.uRed.value = Math.min(1, k * 1.5);
    post.uniforms.uFlash.value = Math.min(1, Math.max(0, (k - 1.2) * 1.5));
    ui.shake = 0.6;
    if (k > 1.6) $('death').querySelector('p').style.opacity = 1;
    show('death', true);
    if (k > 4.2) {
      $('death').querySelector('p').style.opacity = 0;
      post.uniforms.uRed.value = 0; post.uniforms.uFlash.value = 0;
      fadeTo(1, 0); setTimeout(() => fadeTo(0, 1500), 30);
      show('death', false); ui.state = 'playing'; syncWorldInstant(); setObjective(); refreshInv();
      sub('Retour au dernier checkpoint.', 'cap');
    }
  }
  if (ui.state !== 'ending') updateVisuals(dt, T);
}
function render() {
  if (!W) return;
  renderer.setRenderTarget(rt); renderer.render(W.scene, camera);
  post.uniforms.tDiffuse.value = rt.texture;
  renderer.setRenderTarget(null); renderer.render(postScene, postCam);
}

// ---------- Boutons ----------
$('bNew').onclick = () => { audio.start(); if (!S.calibrated) { ui.afterCalib = () => startGame(false); show('title', false); show('calib'); syncForm(); applySettings(); } else startGame(false); };
$('bCont').onclick = () => startGame(true);
$('bOpt').onclick = () => { ui.from = 'title'; syncForm(); show('options'); };
$('bOptBack').onclick = () => { show('options', false); if (ui.from === 'pause') show('pause'); };
$('bCred').onclick = () => show('credits');
$('bCredBack').onclick = () => { show('credits', false); };
$('bCalibOk').onclick = () => { S.calibrated = 1; saveSettings(); show('calib', false); ui.afterCalib?.(); };
$('bResume').onclick = resumeGame;
$('bPOpt').onclick = () => { ui.from = 'pause'; syncForm(); show('options'); };
$('bRetry').onclick = () => { loadCheckpoint(game); syncWorldInstant(); resumeGame(); sub('Retour au dernier checkpoint.', 'cap'); };
$('bQuit').onclick = () => { show('pause', false); audio.start(); toTitle(); };
$('bEndMenu').onclick = () => { show('ending', false); toTitle(); };
$('bEndCred').onclick = () => show('credits');

// ---------- API de test (bot, captures) ----------
window.__chut = {
  manualMode: false, autoDocs: false,
  get game() { return game; }, get ui() { return ui; }, get world() { return W; }, camera, post, audio,
  start(fromSave = false) { startGame(fromSave); },
  title() { toTitle(); },
  advance(dt, inp) { tick(dt, inp); },
  render() { render(); },
  setSize(w, h) { renderer.setPixelRatio(1); renderer.setSize(w, h, false); rt.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); },
  makeBot(name) { return makeBot(name === 'A' ? PLAN_A : PLAN_B); },
  botInput(bot, dt) { return botInput(bot, game, dt); },
  closeDoc() { if (ui.state === 'doc') closeDoc(); },
  openDoc,
};

// ---------- Démarrage ----------
(async () => {
  if (!renderer.capabilities.isWebGL2) { $('load').classList.remove('on'); $('nogl').classList.add('on'); return; }
  await loadWorld();
  applySettings(); syncForm();
  show('load', false);
  toTitle();
  window.__chut.ready = true;
  requestAnimationFrame((n) => { last = n; frame(n); });
})();
