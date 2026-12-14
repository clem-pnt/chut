// CHUT — construction du monde 3D à partir de la carte (géométrie, matériaux, lumières, accessoires, Lecteur)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MAP, OBJECTS, DOCS } from './levelData.js';
import { TILE, W, H, tileAt, zoneAt, isFloorChar, objWorldPos, rng } from './logic.js';
import * as TX from './textures.js';

export const ZONE_H = { hall: 7, lecture: 4.6, magasins: 4.2, reserve: 3.6 };
const DOOR_H = 3.0;
const SHELF_H = { magasins: 3.0, reserve: 2.5, lecture: 2.4, hall: 2.4 };
const WALLISH = new Set(['#', 'w', 'E', '1', '2']);
const isWallish = (x, y) => WALLISH.has(tileAt(x, y));
const ROW_SIGNS = { 2: '000 – 026', 4: '150 – 199', 6: '300 – 389', 9: '027 – 099', 11: '200 – 299', 13: '809 – 899', 16: '100 – 149', 18: '390 – 599', 20: '700 – 808', 22: '600 – 699' };

function zoneOf(x, y) {
  // tuiles de mur/porte : zone du voisin praticable le plus haut
  let best = null, bh = -1;
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const c = tileAt(x + dx, y + dy);
    if (WALLISH.has(c) && (dx || dy)) continue;
    if (c === '#') continue;
    const z = zoneAt(x + dx, y + dy); if (ZONE_H[z] > bh) { bh = ZONE_H[z]; best = z; }
  }
  return best || zoneAt(x, y);
}

// Quad builder : positions + normales + UV
class Quads {
  constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; }
  add(a, b, c, d, nrm, uvs) { // a,b,c,d sens anti-horaire vu depuis la normale
    const base = this.p.length / 3;
    for (const v of [a, b, c, d]) this.p.push(...v);
    for (let k = 0; k < 4; k++) this.n.push(...nrm);
    this.uv.push(...uvs);
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.i);
    return g;
  }
}

function stdMat(set, o = {}) {
  return new THREE.MeshStandardMaterial({ map: set.map, bumpMap: set.bump, bumpScale: o.bump ?? 1.2, roughness: o.rough ?? 0.8, metalness: o.metal ?? 0, color: o.color ?? 0xffffff });
}
function box(w, h, d, x, y, z, ry = 0) { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; }

export function buildWorld(quality = 'high') {
  const scene = new THREE.Scene();
  const R = rng(1234);
  scene.background = new THREE.Color(0x020203);
  scene.fog = new THREE.FogExp2(0x050608, 0.072);
  const hiQ = quality === 'high';

  // ---------- Matériaux ----------
  const M = {
    wood: stdMat(TX.wood(), { rough: 0.55, bump: 0.8 }),
    marble: stdMat(TX.marble(), { rough: 0.22, bump: 0.3 }),
    carpet: stdMat(TX.carpet(), { rough: 1, bump: 2 }),
    stone: stdMat(TX.stone(), { rough: 0.9, bump: 2.5 }),
    shelf: stdMat(TX.plainWood(256, 0.75), { rough: 0.6 }),
    furniture: stdMat(TX.plainWood(256, 1), { rough: 0.5 }),
    ceiling: new THREE.MeshStandardMaterial({ color: 0x2a2621, roughness: 1 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.45, metalness: 0.8 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xb08a3e, roughness: 0.35, metalness: 0.9 }),
  };
  const floorMat = { magasins: M.wood, hall: M.marble, lecture: M.carpet, reserve: M.stone };
  const wallMats = {};
  for (const z of Object.keys(ZONE_H)) wallMats[z] = stdMat(TX.wall(ZONE_H[z]), { rough: 0.9, bump: 1.5 });

  // ---------- Sols, plafonds, murs ----------
  const floors = {}, ceils = new Quads(), walls = {};
  for (const z of Object.keys(ZONE_H)) { floors[z] = new Quads(); walls[z] = new Quads(); }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = tileAt(x, y);
    const x0 = x * TILE, x1 = x0 + TILE, z0 = y * TILE, z1 = z0 + TILE;
    if (!WALLISH.has(c) || c === '1' || c === '2') {
      const zn = WALLISH.has(c) ? zoneOf(x, y) : zoneAt(x, y);
      const s = zn === 'hall' ? 1 / 4 : zn === 'lecture' ? 1 / 3 : zn === 'reserve' ? 1 / 4 : 1 / 4;
      floors[zn].add([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], [0, 1, 0], [x0 * s, z1 * s, x1 * s, z1 * s, x1 * s, z0 * s, x0 * s, z0 * s]);
      const h = c === '1' || c === '2' ? ZONE_H[zn] : ZONE_H[zn];
      ceils.add([x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1], [0, -1, 0], [0, 0, 1, 0, 1, 1, 0, 1]);
      continue;
    }
    if (c === 'E') { // portail : pas de face, seulement un linteau au-dessus de l'embrasure
      const h = ZONE_H.hall;
      walls.hall.add([x1, 3.7, z0], [x0, 3.7, z0], [x0, h, z0], [x1, h, z0], [0, 0, -1], [0, 3.7 / h, 0.5, 3.7 / h, 0.5, 1, 0, 1]);
      walls.hall.add([x0, 0, z0], [x0, 0, z0 + 0.3], [x0, h, z0 + 0.3], [x0, h, z0], [1, 0, 0], [0, 0, 0.1, 0, 0.1, 1, 0, 1]);
      continue;
    }
    // faces de mur vers les voisins ouverts
    for (const [dx, dy, nrm] of [[1, 0, [1, 0, 0]], [-1, 0, [-1, 0, 0]], [0, 1, [0, 0, 1]], [0, -1, [0, 0, -1]]]) {
      const nc = tileAt(x + dx, y + dy);
      if (nc === '#' || nc === 'w' || nc === 'E' || (x + dx < 0) || (y + dy < 0) || x + dx >= W || y + dy >= H) continue;
      const zn = WALLISH.has(nc) ? zoneOf(x + dx, y + dy) : zoneAt(x + dx, y + dy);
      const h = ZONE_H[zn], q = walls[zn];
      let a, b;
      if (dx === 1) { a = [x1, z1]; b = [x1, z0]; } else if (dx === -1) { a = [x0, z0]; b = [x0, z1]; }
      else if (dy === 1) { a = [x0, z1]; b = [x1, z1]; } else { a = [x1, z0]; b = [x0, z0]; }
      const u0 = (a[0] + a[1]) / 4, u1 = u0 + TILE / 4;
      q.add([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], h, b[1]], [a[0], h, a[1]], nrm, [u0, 0, u1, 0, u1, 1, u0, 1]);
    }
  }
  const world = new THREE.Group(); scene.add(world);
  const collidables = [];
  for (const z of Object.keys(ZONE_H)) {
    const fm = new THREE.Mesh(floors[z].geo(), floorMat[z]); fm.receiveShadow = true; world.add(fm);
    const wm = new THREE.Mesh(walls[z].geo(), wallMats[z]); wm.receiveShadow = true; world.add(wm); collidables.push(wm);
  }
  world.add(new THREE.Mesh(ceils.geo(), M.ceiling));

  // poutres du plafond (hall et magasins)
  const beams = [];
  for (let x = 15; x < 43; x += 4) beams.push(box(0.5, 0.6, 16, x * TILE, ZONE_H.hall - 0.3, 25 * TILE + 8));
  for (let y = 2; y < 24; y += 3) beams.push(box(58, 0.35, 0.35, 14 * TILE + 29, ZONE_H.magasins - 0.18, y * TILE));
  world.add(new THREE.Mesh(mergeGeometries(beams), M.furniture));

  // ---------- Portes ----------
  const doors = {};
  function makeDoor(id, tx, ty, axis, mat, signText) {
    const zn = zoneOf(tx, ty), h = ZONE_H[zn];
    const cx = tx * TILE + 1, cz = ty * TILE + 1;
    // linteau
    const lint = axis === 'x' ? box(TILE, h - DOOR_H, TILE, cx, DOOR_H + (h - DOOR_H) / 2, cz) : box(TILE, h - DOOR_H, TILE, cx, DOOR_H + (h - DOOR_H) / 2, cz);
    const lm = new THREE.Mesh(lint, wallMats[zn]); world.add(lm);
    const leaves = [];
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.98, DOOR_H - 0.04, 0.1), mat);
      leaf.position.set(-side * 0.49, DOOR_H / 2, 0);
      // panneaux moulurés
      const pan = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.0, 0.13), mat); pan.position.set(-side * 0.49, 0.9, 0); pivot.add(pan);
      const pan2 = pan.clone(); pan2.position.y = 2.1; pivot.add(pan2);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), M.brass); knob.position.set(-side * 0.88, 1.05, 0.09); pivot.add(knob);
      leaf.castShadow = true; pivot.add(leaf);
      if (axis === 'x') { pivot.position.set(cx + side * 1, 0, cz); }
      else { pivot.position.set(cx, 0, cz + side * 1); pivot.rotation.y = Math.PI / 2; }
      pivot.userData.base = pivot.rotation.y; pivot.userData.side = side;
      world.add(pivot); leaves.push(pivot);
    }
    if (signText) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.4), new THREE.MeshBasicMaterial({ map: TX.label(signText, { w: 512, h: 128 }), fog: true }));
      sign.position.set(cx, DOOR_H + 0.35, cz);
      doors[id + '_sign'] = sign; world.add(sign);
      return { leaves, sign, cx, cz, axis };
    }
    return { leaves, cx, cz, axis };
  }
  const woodDoor = new THREE.MeshStandardMaterial({ map: TX.plainWood(256, 0.6).map, roughness: 0.5, color: 0xa08070 });
  const ironDoor = new THREE.MeshStandardMaterial({ color: 0x3a3832, roughness: 0.5, metalness: 0.7 });
  doors['1'] = makeDoor('1', 28, 24, 'x', woodDoor, 'MAGASINS\nAccès réservé au personnel');
  doors['1'].sign.position.z += 1.02; // côté hall
  const s1b = doors['1'].sign.clone(); s1b.rotation.y = Math.PI; s1b.position.z -= 2.04; world.add(s1b);
  doors['2'] = makeDoor('2', 13, 6, 'z', ironDoor, 'RÉSERVE');
  doors['2'].sign.rotation.y = Math.PI / 2; doors['2'].sign.position.x += 1.02;
  // portail de sortie (dans le mur sud du hall)
  const exitG = new THREE.Group();
  for (const side of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.98, 3.6, 0.12), woodDoor); leaf.position.set(57 + side * 0.5, 1.8, 66.05); exitG.add(leaf);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 0.06), M.brass); bar.position.set(57 + side * 0.5, 1.1, 65.95); exitG.add(bar);
  }
  const chain = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 6, 12), M.iron); chain.position.set(57, 1.1, 65.85); exitG.add(chain);
  world.add(exitG);
  const sortie = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.36), new THREE.MeshBasicMaterial({ map: TX.label('SORTIE', { w: 512, h: 150, bg: '#0d3b22', fg: '#9dffb8', border: '#1f6a40', font: '700 84px Arial, sans-serif' }), fog: false }));
  sortie.position.set(57, 4.2, 65.9); sortie.rotation.y = Math.PI; world.add(sortie);
  const lect = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.4), new THREE.MeshBasicMaterial({ map: TX.label('SALLE DE LECTURE', { w: 640, h: 128 }), fog: true }));
  lect.position.set(28.02, 3.4, 58); lect.rotation.y = Math.PI / 2; world.add(lect);
  // linteau au-dessus de l'ouverture vers la salle de lecture
  world.add(new THREE.Mesh(box(TILE, ZONE_H.hall - 3.2, 4, 27, 3.2 + (ZONE_H.hall - 3.2) / 2, 58), wallMats.hall));

  // ---------- Verrières et puits de lumière lunaire ----------
  const winMat = new THREE.MeshBasicMaterial({ map: TX.windowTex(), color: 0x8090b0, fog: false });
  const moonPatchMat = new THREE.MeshBasicMaterial({ map: TX.windowTex(), color: 0x2c3a5c, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: true });
  for (let x = 0; x < W; x++) if (tileAt(x, 33) === 'w') {
    const wx = x * TILE + 1;
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 4.2), winMat); win.position.set(wx, 3.9, 65.98); win.rotation.y = Math.PI; world.add(win);
    // tache de lune projetée au sol (verrière étirée)
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 5.2).rotateX(-Math.PI / 2), moonPatchMat);
    patch.position.set(wx + 0.4, 0.012, 61.4); patch.rotation.y = 0.12; world.add(patch);
  }

  // ---------- Rayonnages et livres ----------
  const special = {}; // emplacements laissés libres pour les livres d'énigme
  for (const o of OBJECTS) if (o.type === 'book') special[o.at.join(',') + o.face] = 1;
  const shelfTiles = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (tileAt(x, y) === 'S') shelfTiles.push([x, y]);
  // géométrie d'une bibliothèque double face (2 m), centrée
  function caseGeo(h) {
    const parts = [box(0.06, h, 0.62, -0.97, h / 2, 0), box(0.06, h, 0.62, 0.97, h / 2, 0), box(2, 0.02, 0.58, 0, h / 2, 0).rotateX(Math.PI / 2).translate(0, 0, 0)];
    parts.length = 2;
    parts.push(box(1.94, h, 0.02, 0, h / 2, 0)); // dos central
    parts.push(box(2, 0.12, 0.66, 0, 0.06, 0)); // socle
    parts.push(box(2.04, 0.06, 0.7, 0, h, 0)); // dessus
    const levels = Math.round((h - 0.25) / 0.62);
    for (let i = 1; i <= levels; i++) parts.push(box(1.94, 0.03, 0.6, 0, 0.12 + i * (h - 0.2) / (levels + 0.35), 0));
    return { g: mergeGeometries(parts), levels, step: (h - 0.2) / (levels + 0.35) };
  }
  const caseByH = {};
  const bookList = [];
  for (const [x, y] of shelfTiles) {
    const zn = zoneAt(x, y), h = SHELF_H[zn];
    caseByH[h] = caseByH[h] || { def: caseGeo(h), at: [] };
    caseByH[h].at.push([x, y]);
    const def = caseByH[h].def;
    for (const side of [-1, 1]) for (let lv = 0; lv < def.levels + 1; lv++) {
      const base = 0.135 + lv * def.step;
      if (base + 0.36 > h) continue;
      const isSpecial = lv === 2 && special[`${x},${y}${side < 0 ? 'n' : 's'}`];
      let bx = -0.92;
      const fullness = 0.75 + R() * 0.25;
      while (bx < 0.92) {
        const bw = 0.035 + R() * 0.05;
        if (isSpecial && bx > -0.1 && bx < 0.08) { bx += bw; continue; }
        if (R() > fullness) { bx += bw * 1.5; continue; }
        if (bx + bw > 0.93) break;
        const bh = Math.min(def.step - 0.06, 0.22 + R() * 0.16), bd = 0.17 + R() * 0.08;
        const lean = R() < 0.04 ? (R() - 0.5) * 0.5 : 0;
        bookList.push({ x: x * TILE + 1 + bx + bw / 2, y: base + bh / 2, z: y * TILE + 1 + side * (0.02 + bd / 2), w: bw, h: bh, d: bd, lean, side });
        bx += bw + (R() < 0.05 ? 0.02 : 0.002);
      }
    }
  }
  const caseMeshes = [];
  for (const k of Object.keys(caseByH)) {
    const { def, at } = caseByH[k];
    const im = new THREE.InstancedMesh(def.g, M.shelf, at.length);
    const m4 = new THREE.Matrix4();
    at.forEach(([x, y], i) => { m4.makeTranslation(x * TILE + 1, 0, y * TILE + 1); im.setMatrixAt(i, m4); });
    im.castShadow = im.receiveShadow = true; world.add(im); caseMeshes.push(im);
  }
  // livres : un seul InstancedMesh, atlas de reliures + teinte par instance
  const atlas = TX.spineAtlas();
  const bookMat = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.75 });
  bookMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSpine;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\n  vMapUv.x = (vMapUv.x + aSpine) / ${TX.SPINES}.0;`);
  };
  const bookGeo = new THREE.BoxGeometry(1, 1, 1);
  const books = new THREE.InstancedMesh(bookGeo, bookMat, bookList.length);
  const spineAttr = new Float32Array(bookList.length);
  const palette = [0x5a1a14, 0x1d3a2a, 0x1c2742, 0x4a3420, 0x151413, 0x6b5536, 0x3d1e2e, 0x2f3b3a, 0x7a2e1e, 0x8a7a5a, 0x223322, 0x40281a];
  const dm = new THREE.Object3D(), col = new THREE.Color();
  bookList.forEach((b, i) => {
    dm.position.set(b.x, b.y, b.z); dm.rotation.set(0, b.side < 0 ? Math.PI : 0, b.lean); dm.scale.set(b.w, b.h, b.d); dm.updateMatrix();
    books.setMatrixAt(i, dm.matrix);
    col.setHex(palette[Math.floor(R() * palette.length)]).multiplyScalar(0.8 + R() * 0.5);
    books.setColorAt(i, col);
    spineAttr[i] = Math.floor(R() * TX.SPINES);
  });
  bookGeo.setAttribute('aSpine', new THREE.InstancedBufferAttribute(spineAttr, 1));
  books.castShadow = hiQ; books.receiveShadow = true;
  world.add(books);

  // plaques de cote en bout de rangée (magasins)
  const signMats = {};
  for (const [x, y] of shelfTiles) {
    if (zoneAt(x, y) !== 'magasins' || !ROW_SIGNS[y]) continue;
    for (const dx of [-1, 1]) {
      if (tileAt(x + dx, y) === 'S') continue;
      const t = ROW_SIGNS[y]; signMats[t] = signMats[t] || new THREE.MeshStandardMaterial({ map: TX.label(t, { w: 256, h: 96, bg: '#e9e1c9', fg: '#1d1a16', border: '#4a3a24', font: '700 44px "EB Garamond", Georgia, serif' }), roughness: 0.4 });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.19), signMats[t]);
      p.position.set(x * TILE + 1 + dx * 1.005, 1.75, y * TILE + 1); p.rotation.y = dx * Math.PI / 2; world.add(p);
    }
  }

  // ---------- Mobilier ----------
  const furn = [], ironParts = [], greenGlass = new THREE.MeshStandardMaterial({ color: 0x1d6b3a, emissive: 0x2e8a4a, emissiveIntensity: 0.6, roughness: 0.2, metalness: 0.1 });
  const lamps = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = tileAt(x, y), cx = x * TILE + 1, cz = y * TILE + 1;
    if (c === 'T') {
      furn.push(box(2.02, 0.07, 1.4, cx, 0.78, cz));
      const left = tileAt(x - 1, y) !== 'T';
      for (const sz of [-0.6, 0.6]) furn.push(box(0.08, 0.75, 0.08, cx + (left ? -0.9 : 0.9), 0.375, cz + sz));
      furn.push(box(2.0, 0.12, 0.04, cx, 0.68, cz + 0.66), box(2.0, 0.12, 0.04, cx, 0.68, cz - 0.66));
      // chaises
      if (R() < 0.8) {
        const sz = R() < 0.5 ? -1.1 : 1.1, fallen = R() < 0.15;
        const ch = [box(0.45, 0.05, 0.45, 0, 0.46, 0), box(0.45, 0.5, 0.05, 0, 0.72, sz > 0 ? 0.22 : -0.22)];
        for (const lx of [-0.2, 0.2]) for (const lz of [-0.2, 0.2]) ch.push(box(0.04, 0.46, 0.04, lx, 0.23, lz));
        const g = mergeGeometries(ch);
        if (fallen) { g.rotateX(Math.PI / 2 * 0.95); g.translate(0, 0.22, 0); }
        g.rotateY((R() - 0.5) * 0.5); g.translate(cx + (R() - 0.5) * 0.6, 0, cz + sz * (fallen ? 1.3 : 1));
        furn.push(g);
      }
    }
    if (c === 'K') {
      const zn = zoneAt(x, y);
      if (zn === 'hall') { furn.push(box(2.02, 1.1, 1.0, cx, 0.55, cz)); }
      else { furn.push(box(2.0, 0.06, 1.1, cx, 0.82, cz)); for (const sx of [-0.9, 0.9]) furn.push(box(0.1, 0.8, 1.0, cx + sx, 0.4, cz)); }
    }
    if (c === 'F') {
      const cat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.45, 0.9), [M.furniture, M.furniture, M.furniture, M.furniture,
        new THREE.MeshStandardMaterial({ map: TX.catalogFace(), roughness: 0.6 }), new THREE.MeshStandardMaterial({ map: TX.catalogFace(), roughness: 0.6 })]);
      cat.position.set(cx, 0.73, cz); cat.castShadow = true; world.add(cat);
    }
  }
  // lampes de banquier
  const lampSpots = [[3, 15], [9, 17], [2, 24], [10, 31], [9, 22]];
  lampSpots.forEach(([x, y], i) => {
    const cx = x * TILE + 1 + (i === 3 ? -0.5 : 0), cz = y * TILE + 1;
    ironParts.push(box(0.18, 0.03, 0.12, cx, 0.83, cz), box(0.02, 0.3, 0.02, cx, 0.97, cz));
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.13, 0.14, 16, 1, true, 0, Math.PI), greenGlass);
    shade.rotation.z = Math.PI / 2; shade.rotation.y = Math.PI / 2; shade.position.set(cx, 1.12, cz); world.add(shade);
    const on = i !== 4;
    if (on) {
      const L = new THREE.PointLight(0xffb45a, i === 3 ? 5.5 : 3.5, 9, 2); L.position.set(cx, 1.0, cz);
      world.add(L); lamps.push({ light: L, base: L.intensity, flicker: i === 1 });
    }
  });
  // comptoir du hall : plateau de marbre
  world.add(new THREE.Mesh(box(6.1, 0.06, 1.15, 71, 1.13, 57), M.marble));
  // chariots de retours
  for (const [x, y, ox] of [[26, 23, 0.3], [40, 7, -0.2], [15, 14, 0.2]]) {
    const cx = x * TILE + 1 + ox, cz = y * TILE + 1 - 0.55;
    furn.push(box(1.0, 0.04, 0.45, cx, 0.35, cz), box(1.0, 0.04, 0.45, cx, 0.85, cz));
    for (const lx of [-0.47, 0.47]) furn.push(box(0.04, 0.9, 0.04, cx + lx, 0.45, cz - 0.2), box(0.04, 0.9, 0.04, cx + lx, 0.45, cz + 0.2));
    for (let k = 0; k < 9; k++) bookStack(cx - 0.42 + k * 0.1, 0.37, cz, 0.08, 0.26);
  }
  function bookStack(x, y, z, w, h) {
    const g = box(w * 0.9, h, 0.2, x, y + h / 2, z, (R() - 0.5) * 0.2);
    furn.push(g);
  }
  // échelles de bibliothèque appuyées
  for (const [x, y, side] of [[18, 9, -1], [33, 16, 1], [22, 20, -1], [37, 11, 1], [30, 4, -1]]) {
    const cx = x * TILE + 1, cz = y * TILE + 1 + side * 0.65, parts = [];
    for (const lx of [-0.22, 0.22]) parts.push(box(0.05, 3.1, 0.06, lx, 1.55, 0));
    for (let k = 0; k < 9; k++) parts.push(box(0.44, 0.035, 0.05, 0, 0.3 + k * 0.32, 0));
    const g = mergeGeometries(parts); g.rotateX(side * -0.2); g.translate(cx, 0, cz + side * 0.25); furn.push(g);
  }
  // piles de livres et papiers au sol dans les magasins
  const floorPapers = [];
  for (let k = 0; k < 70; k++) {
    const x = 14 + Math.floor(R() * 29), y = 1 + Math.floor(R() * 23);
    if (!isFloorChar(tileAt(x, y))) continue;
    const cx = x * TILE + 1 + (R() - 0.5) * 1.4, cz = y * TILE + 1 + (R() - 0.5) * 1.4;
    if (R() < 0.45) { let hh = 0; const n = 2 + Math.floor(R() * 5); for (let i = 0; i < n; i++) { const th = 0.04 + R() * 0.04; furn.push(box(0.22 + R() * 0.1, th, 0.3 + R() * 0.1, cx + (R() - 0.5) * 0.05, hh + th / 2, cz, R() * 0.6)); hh += th; } }
    else floorPapers.push([cx, cz, R() * 6]);
  }
  for (let k = 0; k < 30; k++) { const x = 1 + Math.floor(R() * 12), y = 1 + Math.floor(R() * 12); if (isFloorChar(tileAt(x, y))) floorPapers.push([x * TILE + 1 + (R() - 0.5), y * TILE + 1 + (R() - 0.5), R() * 6]); }
  const paperMat = new THREE.MeshStandardMaterial({ map: TX.paper(0.45), roughness: 0.95, side: THREE.DoubleSide });
  const papers = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.21, 0.29).rotateX(-Math.PI / 2), paperMat, floorPapers.length);
  floorPapers.forEach(([x, z, r], i) => { dm.position.set(x, 0.006 + i * 0.0003, z); dm.rotation.set(0, r, 0); dm.scale.set(1, 1, 1); dm.updateMatrix(); papers.setMatrixAt(i, dm.matrix); });
  papers.receiveShadow = true; world.add(papers);

  const fm = new THREE.Mesh(mergeGeometries(furn), M.furniture); fm.castShadow = fm.receiveShadow = true; world.add(fm);
  if (ironParts.length) world.add(new THREE.Mesh(mergeGeometries(ironParts), M.brass));

  // ---------- Lumières ----------
  const hemi = new THREE.HemisphereLight(0x2a3a58, 0x0e0a07, 0.6); scene.add(hemi);
  const moon = new THREE.DirectionalLight(0x7f98d8, 0.3); moon.position.set(60, 30, 90); moon.target.position.set(50, 0, 50); scene.add(moon, moon.target);
  const flicker = [];
  function bulb(x, y, z, color, intensity, dist, fl = 0) {
    const L = new THREE.PointLight(color, intensity, dist, 2); L.position.set(x, y, z); world.add(L);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color })); b.position.copy(L.position); world.add(b);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.9), M.iron); cord.position.set(x, y + 0.5, z); world.add(cord);
    if (fl) flicker.push({ light: L, bulb: b, base: intensity, mode: fl });
    return L;
  }
  bulb(29, 3.3, 29, 0xffc78a, 5, 10, 1);  // magasins
  bulb(71, 3.3, 37, 0xffc78a, 4, 10, 2);
  bulb(57, 3.3, 21, 0xffaa66, 3, 9, 2);
  bulb(81, 3.3, 9, 0xffc78a, 4, 10, 0);
  bulb(12, 2.7, 17, 0xffb070, 6, 9, 1);  // Réserve, au-dessus du registre
  bulb(4.5, 2.7, 4, 0xffb070, 2.5, 7, 2);
  const exitLight = new THREE.PointLight(0x40ff90, 3, 7, 2); exitLight.position.set(57, 4, 64.8); world.add(exitLight);
  const hallLamp = new THREE.PointLight(0xffd8a0, 3.5, 10, 2); hallLamp.position.set(70, 2.2, 56.5); world.add(hallLamp);
  lamps.push({ light: hallLamp, base: 3.5 });
  const deskLampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.13, 0.14, 16, 1, true, 0, Math.PI), greenGlass);
  deskLampShade.rotation.z = Math.PI / 2; deskLampShade.rotation.y = Math.PI / 2; deskLampShade.position.set(70, 1.5, 56.6); world.add(deskLampShade);

  // ---------- Objets interactifs ----------
  const objMeshes = {};
  const papMat = (ink) => new THREE.MeshStandardMaterial({ map: TX.paper(ink), roughness: 0.9, side: THREE.DoubleSide, emissive: 0x000000 });
  for (const o of OBJECTS) {
    const w = objWorldPos(o); let m = null;
    const onTable = tileAt(...o.at) === 'T' ? 0.82 : tileAt(...o.at) === 'K' ? (zoneAt(...o.at) === 'hall' ? 1.16 : 0.86) : 0;
    switch (o.type) {
      case 'doc': {
        if (o.id === 'note_reveil') { m = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.08).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe8d44a, roughness: 0.9 })); m.position.set(w.x, onTable + 0.035, w.z);
          // livre ouvert sur lequel Claire s'est endormie
          const ob = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.32), papMat(0.5)); ob.position.set(w.x + 0.05, onTable + 0.015, w.z); world.add(ob); break; }
        if (o.id === 'journal') { m = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.22), papMat(0.6)); m.position.set(w.x, onTable + 0.015, w.z); m.rotation.y = 0.3; break; }
        if (o.id === 'dewey') { m = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.4), new THREE.MeshStandardMaterial({ map: TX.poster(DOCS.dewey.text.split('\n')), roughness: 0.85 })); m.position.set(w.x, 1.8, 50.02); break; }
        if (o.id === 'note_enigme') { m = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.2).rotateX(-Math.PI / 2), papMat(0.7)); m.position.set(w.x + 0.3, 0.9, w.z - 0.55); m.rotation.y = 0.4; break; }
        if (o.id === 'fiche') { m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.35), M.furniture); m.position.set(w.x - 0.2, 1.0, w.z + 0.05); break; }
        if (o.id === 'lettre') { m = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.22), papMat(0.7)); m.position.set(w.x, 1.3, w.z + 0.05); m.rotation.z = 0.25; break; }
        break;
      }
      case 'item': {
        if (o.item === 'lampe') { m = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.22, 12).rotateZ(Math.PI / 2), M.iron); m.position.set(w.x, onTable + 0.035, w.z); m.rotation.y = 0.7; }
        else { m = new THREE.Group(); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 12), M.brass); ring.rotation.x = Math.PI / 2; const shaft = new THREE.Mesh(new THREE.BoxGeometry(o.item === 'cle_portail' ? 0.16 : 0.08, 0.008, 0.012), M.brass); shaft.position.x = o.item === 'cle_portail' ? 0.1 : 0.06; m.add(ring, shaft); m.position.set(w.x, onTable + 0.01, w.z); }
        break;
      }
      case 'book': {
        const sideZ = o.face === 'n' ? -1 : 1, def = caseByH[SHELF_H.magasins].def;
        const bh = 0.3, base = 0.135 + 2 * def.step;
        m = new THREE.Mesh(new THREE.BoxGeometry(0.07, bh, 0.22), new THREE.MeshStandardMaterial({ map: atlas, color: o.correct ? 0x6a3a26 : 0x4a4436, roughness: 0.7 }));
        m.material.map = atlas.clone(); m.material.map.needsUpdate = true; m.material.map.repeat.set(1 / TX.SPINES, 1); m.material.map.offset.set((o.cote.charCodeAt(0) % 16) / TX.SPINES, 0);
        m.position.set(o.at[0] * TILE + 1 + 0.0, base + bh / 2, o.at[1] * TILE + 1 + sideZ * (0.02 + 0.11 + 0.1));
        if (sideZ < 0) m.rotation.y = Math.PI;
        const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.035), new THREE.MeshBasicMaterial({ map: TX.label(o.cote, { w: 128, h: 72, bg: '#efe6cc', fg: '#111', border: '', font: '700 40px Georgia, serif' }) }));
        tag.position.set(0, -0.1, 0.111); m.add(tag);
        break;
      }
      case 'page': { m = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: TX.paper(0.8), roughness: 0.9, side: THREE.DoubleSide, color: 0xfff2d0, emissive: 0x2a2010 })); m.position.set(w.x, 0.012, w.z); m.rotation.y = 0.6; break; }
      case 'lectern': {
        m = new THREE.Group();
        const col2 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 1.0, 10), M.iron); col2.position.y = 0.5;
        const top = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 0.5), M.iron); top.position.y = 1.08; top.rotation.x = -0.35;
        const baseP = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 0.06, 12), M.iron); baseP.position.y = 0.03;
        m.add(col2, top, baseP);
        m.userData.slots = [];
        for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.28), new THREE.MeshStandardMaterial({ color: [0x6a2a1a, 0x1f3a2a, 0x2a2a48][k], roughness: 0.7 })); b.position.set(-0.24 + k * 0.24, 1.13, 0.02); b.rotation.x = -0.35; b.visible = false; m.add(b); m.userData.slots.push(b); }
        m.position.set(w.x, 0, w.z); m.rotation.y = Math.PI / 2;
        break;
      }
      case 'registre': { m = new THREE.Group(); const L = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.5), papMat(0.55)); const cov = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.03, 0.54), new THREE.MeshStandardMaterial({ color: 0x3a1410, roughness: 0.6 })); cov.position.y = -0.03; m.add(L, cov); m.position.set(w.x, onTable + 0.05, w.z); m.rotation.y = 0.1; break; }
      case 'door': case 'exit': break;
    }
    if (m) { m.traverse(c => { if (c.isMesh) c.castShadow = true; }); world.add(m); objMeshes[o.id] = m; }
  }

  // ---------- Poussière en suspension (éclairée par le faisceau) ----------
  const DN = hiQ ? 2600 : 1200, dpos = new Float32Array(DN * 3), dseed = new Float32Array(DN);
  for (let i = 0; i < DN; i++) { dpos[i * 3] = R() * W * TILE; dpos[i * 3 + 1] = R() * 4; dpos[i * 3 + 2] = R() * H * TILE; dseed[i] = R() * 100; }
  const dgeo = new THREE.BufferGeometry(); dgeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3)); dgeo.setAttribute('seed', new THREE.BufferAttribute(dseed, 1));
  const dustMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(0, 0, -1) }, uOn: { value: 1 }, uMap: { value: TX.dot() } },
    vertexShader: `attribute float seed; uniform float uTime; uniform vec3 uCam, uDir; uniform float uOn; varying float vA;
      void main(){ vec3 p = position; p.x += sin(uTime*0.13+seed)*0.4; p.y += sin(uTime*0.07+seed*1.7)*0.3; p.z += cos(uTime*0.11+seed)*0.4;
        vec3 d = p - uCam; float dist = length(d); float cone = smoothstep(0.86, 0.97, dot(d/dist, uDir));
        vA = cone * uOn * smoothstep(9.0, 1.0, dist) + 0.04 * smoothstep(6.0,0.0,dist);
        vec4 mv = modelViewMatrix * vec4(p,1.0); gl_PointSize = min(5.0, 26.0 / -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D uMap; varying float vA; void main(){ float a = texture2D(uMap, gl_PointCoord).a; gl_FragColor = vec4(vec3(1.0,0.92,0.8)*a*vA*0.55, 1.0); }`,
  });
  const dust = new THREE.Points(dgeo, dustMat); dust.frustumCulled = false; scene.add(dust);

  // ---------- Le Lecteur ----------
  const lecteur = buildLecteur();
  scene.add(lecteur.group);

  return { scene, doors, objMeshes, lamps, flicker, dustMat, lecteur, exitLight, collidables };
}

// Le Lecteur : lanières de papier suspendues, tête en livre ouvert, longs bras roulés. Il glisse : aucune marche à animer.
export function buildLecteur() {
  const group = new THREE.Group();
  const R = rng(99);
  const strips = [];
  for (let i = 0; i < 170; i++) {
    const a = R() * Math.PI * 2, r = 0.08 + R() * 0.3, top = 2.05 + R() * 0.4, len = 0.9 + R() * 1.25, w = 0.05 + R() * 0.11;
    const g = new THREE.PlaneGeometry(w, len, 1, 10);
    g.translate(0, -len / 2, 0); g.rotateY(a + Math.PI / 2 + (R() - 0.5) * 1.2);
    const pos = g.attributes.position, flare = 0.12 + R() * 0.35, curl = (R() - 0.5) * 0.6;
    for (let k = 0; k < pos.count; k++) {
      const d = Math.max(0, -pos.getY(k)); // 0 en haut, len en bas
      const out = flare * Math.pow(d / 2, 1.4);
      pos.setX(k, pos.getX(k) + Math.cos(a) * (r + out) + Math.sin(d * 3) * curl * 0.1);
      pos.setZ(k, pos.getZ(k) + Math.sin(a) * (r + out));
      pos.setY(k, pos.getY(k) + top);
    }
    g.computeVertexNormals();
    strips.push(g);
  }
  const body = mergeGeometries(strips);
  { const pos = body.attributes.position, colr = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); const ink = THREE.MathUtils.smoothstep(y, 0.2, 1.8); const k = 0.18 + 0.82 * ink * (0.75 + 0.25 * Math.sin(i * 0.37)); colr[i * 3] = k; colr[i * 3 + 1] = k * 0.95; colr[i * 3 + 2] = k * 0.85; }
    body.setAttribute('color', new THREE.BufferAttribute(colr, 3)); }
  const uni = { uTime: { value: 0 }, uAgit: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ map: TX.paper(0.65), color: 0x726a5a, roughness: 1, side: THREE.DoubleSide, vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uni.uTime; sh.uniforms.uAgit = uni.uAgit;
    sh.vertexShader = 'uniform float uTime; uniform float uAgit;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float hang = clamp((2.4 - position.y) / 2.2, 0.0, 1.0);
      float f = (0.04 + uAgit*0.12) * hang * hang;
      transformed.x += sin(uTime*3.1 + position.y*4.0 + position.z*9.0) * f;
      transformed.z += cos(uTime*2.7 + position.y*3.0 + position.x*8.0) * f;`);
  };
  const bodyMesh = new THREE.Mesh(body, mat); bodyMesh.castShadow = true; group.add(bodyMesh);
  // noyau d'encre (silhouette sombre au centre)
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 1.6, 8), new THREE.MeshStandardMaterial({ color: 0x0a0908, roughness: 0.9 }));
  core.position.y = 1.65; group.add(core);
  // tête : un livre ouvert à la place du visage, pages en éventail qui frémissent
  const head = new THREE.Group();
  const pageMat = new THREE.MeshStandardMaterial({ map: TX.paper(0.9), roughness: 0.9, side: THREE.DoubleSide, color: 0xcfc2a4 });
  const coverMat = new THREE.MeshStandardMaterial({ color: 0x140a07, roughness: 0.45 });
  const fan = [];
  // livre posé à cheval sur la « tête », dos à l'horizontale : couvertures noires devant et derrière, pages qui pendent
  for (const s of [-1, 1]) {
    const piv = new THREE.Group(); piv.rotation.x = s * 0.62;
    const cv = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.4, 0.014).translate(0, -0.2, 0), coverMat); piv.add(cv);
    head.add(piv);
    for (let k = 0; k < 9; k++) {
      const pp = new THREE.Group(); const base = s * (0.55 - k * 0.055);
      const pg = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.37 + (k % 3) * 0.03).translate(0, -0.2, 0), pageMat);
      pp.add(pg); pp.rotation.x = base; pp.userData = { base, s, k }; head.add(pp); fan.push(pp);
    }
  }
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.53, 8).rotateZ(Math.PI / 2), coverMat); head.add(spine);
  // le « visage » : un creux d'encre sous le livre
  const hollow = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), new THREE.MeshBasicMaterial({ color: 0x000000 })); hollow.scale.set(1, 1.3, 0.8); hollow.position.y = -0.2; head.add(hollow);
  head.position.set(0, 2.62, 0.05); group.add(head);
  // bras de papier roulé
  const arms = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 1.6, 6), pageMat); upper.position.y = -0.8;
    const fingers = new THREE.Group();
    for (let k = 0; k < 4; k++) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.003, 0.42, 4), coverMat); f.position.set((k - 1.5) * 0.025, -1.8, 0); f.rotation.z = (k - 1.5) * 0.12; fingers.add(f); }
    arm.add(upper, fingers);
    arm.position.set(s * 0.46, 2.3, 0.12); arm.rotation.z = s * 0.18;
    group.add(arm); arms.push(arm);
  }
  // halo d'ombre au sol
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.7, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false }));
  shadow.position.y = 0.01; group.add(shadow);
  return {
    group, head, arms, uni, fan,
    update(t, agit) {
      uni.uTime.value = t; uni.uAgit.value = agit;
      group.position.y = 0.06 + Math.sin(t * 1.3) * 0.04;
      head.rotation.z = Math.sin(t * 0.7) * 0.12 + (agit > 0.5 ? Math.sin(t * 9) * 0.05 : 0);
      head.rotation.x = 0.15 + Math.sin(t * 0.5) * 0.08;
      for (const pg of fan) pg.rotation.x = pg.userData.base + Math.sin(t * (2 + agit * 10) + pg.userData.k) * (0.04 + agit * 0.18) * pg.userData.s;
      arms.forEach((a, i) => { a.rotation.x = Math.sin(t * 0.9 + i * 2) * 0.12 + agit * 0.6 * -1; a.rotation.z = (i ? 1 : -1) * (0.18 + agit * 0.3); });
    },
  };
}
