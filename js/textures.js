// CHUT — textures procédurales (canvas). Aucun fichier externe.
import * as THREE from 'three';

const cache = {};
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// Bruit de valeur périodique + fbm
function makeNoise(seed) {
  const N = 256, perm = new Uint8Array(512), vals = new Float32Array(N);
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < N; i++) { vals[i] = r(); perm[i] = i; }
  for (let i = N - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 256; i++) perm[256 + i] = perm[i];
  const sm = t => t * t * (3 - 2 * t);
  function n2(x, y, p) { // périodique de période p
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const X0 = ((xi % p) + p) % p, Y0 = ((yi % p) + p) % p, X1 = (X0 + 1) % p, Y1 = (Y0 + 1) % p;
    const v = (a, b) => vals[perm[perm[a & 255] + (b & 255)]];
    const u = sm(xf), w = sm(yf);
    return (v(X0, Y0) * (1 - u) + v(X1, Y0) * u) * (1 - w) + (v(X0, Y1) * (1 - u) + v(X1, Y1) * u) * w;
  }
  return function fbm(x, y, oct = 4, period = 8) {
    let a = 0.5, f = 1, sum = 0, norm = 0;
    for (let o = 0; o < oct; o++) { sum += a * n2(x * f, y * f, period * f); norm += a; a *= 0.5; f *= 2; }
    return sum / norm;
  };
}

function pixels(w, h, fn) {
  const c = canvas(w, h), ctx = c.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, g, b] = fn(x / w, y / h, x, y); const i = (y * w + x) * 4;
    d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
const clamp = v => Math.max(0, Math.min(255, v));
const mix = (a, b, t) => a + (b - a) * t;

function tex(c, repeat = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function grayFrom(c) { // carte de relief en niveaux de gris à partir d'une texture couleur
  const g = canvas(c.width, c.height), ctx = g.getContext('2d');
  ctx.filter = 'grayscale(1) contrast(1.4)'; ctx.drawImage(c, 0, 0);
  return g;
}

// ---- Parquet ciré (magasins) ----
export function wood(q = 512) {
  if (cache.wood) return cache.wood;
  const n = makeNoise(11), plankW = 1 / 6;
  const c = pixels(q, q, (u, v) => {
    const pi = Math.floor(u / plankW), off = (pi * 0.37) % 1;
    const vv = (v + off) % 1, pj = Math.floor(vv * 2);
    const tint = 0.75 + ((pi * 7 + pj * 3) % 5) * 0.06;
    const grain = n(u * 3 + pi * 5.1, vv * 40, 3, 64);
    const ring = 0.5 + 0.5 * Math.sin((grain * 9 + u * 30) * 3.0);
    const edge = Math.min((u % plankW) / plankW, 1 - (u % plankW) / plankW, (vv * 2 % 1), 1 - (vv * 2 % 1));
    const gap = edge < 0.02 ? 0.35 : 1;
    const wear = 0.85 + 0.3 * n(u * 2, v * 2, 3, 2);
    const k = tint * gap * wear * (0.8 + 0.25 * ring);
    return [clamp(88 * k), clamp(55 * k), clamp(32 * k)];
  });
  cache.wood = { map: tex(c, 1), bump: tex(grayFrom(c), 1, false) };
  return cache.wood;
}

// ---- Marbre en damier (hall) ----
export function marble(q = 512) {
  if (cache.marble) return cache.marble;
  const n = makeNoise(23);
  const c = pixels(q, q, (u, v) => {
    const cell = (Math.floor(u * 2) + Math.floor(v * 2)) % 2;
    const t = n(u * 4, v * 4, 5, 4);
    const vein = Math.pow(1 - Math.abs(Math.sin((u * 3 + v * 2 + t * 4) * Math.PI)), 12);
    const joint = (Math.abs((u * 2) % 1 - 0.5) > 0.495 || Math.abs((v * 2) % 1 - 0.5) > 0.495) ? 0.55 : 1;
    if (cell) { const b = 222 - vein * 70 - t * 20; return [clamp(b * joint), clamp((b - 4) * joint), clamp((b - 10) * joint)]; }
    const b = 28 + vein * 90 + t * 18; return [clamp(b * joint), clamp(b * 0.95 * joint), clamp(b * 0.92 * joint)];
  });
  cache.marble = { map: tex(c, 1), bump: tex(grayFrom(c), 1, false) };
  return cache.marble;
}

// ---- Moquette usée (salle de lecture) ----
export function carpet(q = 256) {
  if (cache.carpet) return cache.carpet;
  const n = makeNoise(5);
  const c = pixels(q, q, (u, v, x, y) => {
    const motif = (Math.abs(((u * 4) % 1) - 0.5) + Math.abs(((v * 4) % 1) - 0.5)) < 0.18 ? 1 : 0;
    const fib = ((x * 7 + y * 13) % 5) / 5 * 0.15;
    const wear = n(u * 3, v * 3, 3, 3);
    const k = 0.7 + fib + wear * 0.35;
    return motif ? [clamp(120 * k), clamp(84 * k), clamp(40 * k)] : [clamp(30 * k), clamp(52 * k), clamp(40 * k)];
  });
  cache.carpet = { map: tex(c, 1), bump: tex(grayFrom(c), 1, false) };
  return cache.carpet;
}

// ---- Dalles de pierre (Réserve) ----
export function stone(q = 512) {
  if (cache.stone) return cache.stone;
  const n = makeNoise(41);
  const c = pixels(q, q, (u, v) => {
    const row = Math.floor(v * 3), uu = (u + (row % 2) * 0.25) % 1;
    const ex = Math.min((uu * 2) % 1, 1 - (uu * 2) % 1), ey = Math.min((v * 3) % 1, 1 - (v * 3) % 1);
    const joint = Math.min(ex, ey) < 0.025 ? 0.4 : 1;
    const t = n(u * 6, v * 6, 5, 6), damp = n(u * 2 + 9, v * 2, 3, 2);
    const b = (78 + t * 60) * joint * (0.75 + damp * 0.4);
    return [clamp(b * 0.95), clamp(b * 0.93), clamp(b * 0.88)];
  });
  cache.stone = { map: tex(c, 1), bump: tex(grayFrom(c), 1, false) };
  return cache.stone;
}

// ---- Mur : lambris sombre en bas, plâtre taché en haut. v=0 en bas. ----
export function wall(heightM, q = 512) {
  const key = 'wall' + heightM;
  if (cache[key]) return cache[key];
  const n = makeNoise(77), panelTop = 1.25 / heightM;
  const c = pixels(q, q, (u, vy) => {
    const v = 1 - vy; // canvas : y vers le bas
    if (v < panelTop) {
      const pu = (u * 4) % 1, pv = v / panelTop;
      const frame = pu < 0.06 || pu > 0.94 || pv < 0.12 || pv > 0.86 ? 1.15 : 1;
      const rail = pv > 0.92 ? 0.7 : 1;
      const g = n(u * 8, v * 30, 3, 8);
      const k = (0.55 + g * 0.4) * frame * rail;
      return [clamp(70 * k), clamp(44 * k), clamp(28 * k)];
    }
    const t = n(u * 3, v * 3, 5, 3), damp = Math.max(0, n(u * 2 + 5, v * 1.5, 4, 2) - 0.45) * 2.2;
    const drip = Math.max(0, Math.sin(u * 90 + t * 8)) ** 30 * Math.max(0, 1 - v) * 0.5;
    const b = 150 + t * 50 - damp * 70 - drip * 60;
    return [clamp(b * 0.98), clamp(b * 0.93), clamp(b * 0.8)];
  });
  cache[key] = { map: tex(c, 1), bump: tex(grayFrom(c), 1, false) };
  return cache[key];
}

export function plainWood(q = 256, dark = 1) {
  const key = 'pw' + dark; if (cache[key]) return cache[key];
  const n = makeNoise(91);
  const c = pixels(q, q, (u, v) => {
    const g = n(u * 2, v * 30, 4, 2); const ring = 0.5 + 0.5 * Math.sin(g * 20);
    const k = (0.6 + 0.25 * ring + g * 0.2) * dark;
    return [clamp(96 * k), clamp(60 * k), clamp(34 * k)];
  });
  cache[key] = { map: tex(c, 1), bump: tex(grayFrom(c), 1, false) };
  return cache[key];
}

// ---- Dos de livres : atlas de 16 reliures (tintées par instance) ----
export const SPINES = 16;
export function spineAtlas() {
  if (cache.spines) return cache.spines;
  const W = 64, Hh = 256, c = canvas(W * SPINES, Hh), ctx = c.getContext('2d');
  const n = makeNoise(3);
  for (let i = 0; i < SPINES; i++) {
    const x0 = i * W;
    // cuir de base (clair : la couleur vient de la teinte d'instance)
    const img = ctx.createImageData(W, Hh);
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      const t = n((x0 + x) / 64, y / 64, 4, 16 * SPINES);
      const round = 0.75 + 0.25 * Math.sin((x / W) * Math.PI);
      const k = (175 + t * 70) * round, j = (y * W + x) * 4;
      img.data[j] = k; img.data[j + 1] = k; img.data[j + 2] = k; img.data[j + 3] = 255;
    }
    ctx.putImageData(img, x0, 0);
    // nervures et filets dorés
    const style = i % 4;
    ctx.fillStyle = 'rgba(255,214,120,0.95)'; ctx.strokeStyle = 'rgba(255,214,120,0.9)';
    const bands = style === 0 ? [0.12, 0.3, 0.7, 0.88] : style === 1 ? [0.08, 0.92] : style === 2 ? [0.2, 0.24, 0.76, 0.8] : [];
    for (const b of bands) ctx.fillRect(x0 + 2, b * Hh, W - 4, 4);
    if (style === 3) { ctx.fillStyle = 'rgba(20,14,10,0.6)'; ctx.fillRect(x0 + 6, Hh * 0.18, W - 12, Hh * 0.2); }
    // pièce de titre + lignes « illisibles »
    ctx.fillStyle = i % 3 === 0 ? 'rgba(25,18,12,0.85)' : 'rgba(120,20,15,0.75)';
    ctx.fillRect(x0 + 8, Hh * 0.38, W - 16, Hh * 0.16);
    ctx.fillStyle = 'rgba(255,220,140,0.9)';
    for (let k = 0; k < 3; k++) ctx.fillRect(x0 + 14 + (k % 2) * 4, Hh * 0.41 + k * 9, W - 30 - (k % 2) * 8, 3);
    // étiquette de cote, en bas
    ctx.fillStyle = 'rgba(236,228,206,0.95)'; ctx.fillRect(x0 + 10, Hh * 0.82, W - 20, 22);
    ctx.fillStyle = 'rgba(30,30,30,0.9)'; ctx.fillRect(x0 + 16, Hh * 0.82 + 7, W - 32, 3); ctx.fillRect(x0 + 18, Hh * 0.82 + 13, W - 38, 3);
    // usure
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x0, 0, 3, Hh); ctx.fillRect(x0 + W - 3, 0, 3, Hh);
  }
  const t = tex(c, 1); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.repeat.set(1, 1);
  cache.spines = t;
  return t;
}

// ---- Papier (documents, créature) ----
export function paper(ink = 0.5, q = 256) {
  const key = 'paper' + ink; if (cache[key]) return cache[key];
  const n = makeNoise(17);
  const c = pixels(q, q, (u, v) => {
    const t = n(u * 5, v * 5, 4, 5), fox = Math.max(0, n(u * 3 + 3, v * 3, 3, 3) - 0.55) * 3;
    const b = 222 + t * 25 - fox * 50;
    return [clamp(b), clamp(b * 0.94), clamp(b * 0.8)];
  });
  const ctx = c.getContext('2d');
  // lignes manuscrites
  ctx.strokeStyle = `rgba(30,25,40,${ink})`; ctx.lineWidth = 1.2;
  let s = 9; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let y = 18; y < q - 10; y += 11) {
    ctx.beginPath(); let x = 12 + r() * 6; ctx.moveTo(x, y);
    const end = q - 14 - r() * 40;
    while (x < end) { x += 2 + r() * 3; ctx.lineTo(x, y + Math.sin(x * 0.9) * 2 + (r() - 0.5) * 2); }
    ctx.stroke();
  }
  cache[key] = tex(c, 1);
  return cache[key];
}

// ---- Panneaux et étiquettes texte ----
export function label(text, opts = {}) {
  const { w = 512, h = 128, bg = '#1b1a17', fg = '#e8dcc0', font = '600 56px "EB Garamond", Georgia, serif', border = '#a88a4a' } = opts;
  const c = canvas(w, h), ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  if (border) { ctx.strokeStyle = border; ctx.lineWidth = 6; ctx.strokeRect(8, 8, w - 16, h - 16); }
  ctx.fillStyle = fg; ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const lines = text.split('\n');
  lines.forEach((l, i) => ctx.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * (h / (lines.length + 0.6))));
  return tex(c, 1);
}

// Affiche Dewey (lisible de loin)
export function poster(lines) {
  const c = canvas(512, 720), ctx = c.getContext('2d');
  ctx.fillStyle = '#d8ccae'; ctx.fillRect(0, 0, 512, 720);
  const n = makeNoise(8); const img = ctx.getImageData(0, 0, 512, 720);
  for (let i = 0; i < img.data.length; i += 4) { const p = i / 4, x = p % 512, y = (p / 512) | 0; const k = n(x / 80, y / 80, 3, 16) * 40 - 20; img.data[i] += k; img.data[i + 1] += k; img.data[i + 2] += k * 0.8; }
  ctx.putImageData(img, 0, 0);
  ctx.fillStyle = '#5a1c14'; ctx.font = '700 40px "EB Garamond", Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('CLASSIFICATION', 256, 70); ctx.fillText('DÉCIMALE DE DEWEY', 256, 115);
  ctx.fillStyle = '#2a2018'; ctx.textAlign = 'left';
  lines.forEach((l, i) => { const sub = l.startsWith(' '); ctx.font = sub ? '22px "EB Garamond", Georgia, serif' : '600 27px "EB Garamond", Georgia, serif'; ctx.fillText(l.trim(), sub ? 92 : 48, 175 + i * 34); });
  return tex(c, 1);
}

// Façade de fichier (tiroirs à poignées de laiton)
export function catalogFace() {
  if (cache.cat) return cache.cat;
  const c = canvas(256, 256), ctx = c.getContext('2d');
  const base = plainWood(256, 0.9).map.image; ctx.drawImage(base, 0, 0);
  for (let y = 0; y < 6; y++) for (let x = 0; x < 4; x++) {
    const X = 8 + x * 61, Y = 8 + y * 41;
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(X, Y, 56, 36);
    ctx.drawImage(base, X + 2, Y + 2, 52, 32, X + 2, Y + 2, 52, 32);
    ctx.fillStyle = '#e4d8b8'; ctx.fillRect(X + 18, Y + 6, 20, 9);
    ctx.fillStyle = '#b8923e'; ctx.fillRect(X + 22, Y + 22, 12, 6);
  }
  cache.cat = tex(c, 1);
  return cache.cat;
}

// Verrière éclairée par la lune
export function windowTex() {
  const c = canvas(256, 512), ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#6f86b8'); g.addColorStop(1, '#22304e');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = 'rgba(230,240,255,0.9)'; ctx.beginPath(); ctx.arc(180, 120, 26, 0, 7); ctx.fill();
  ctx.strokeStyle = '#0c0d10'; ctx.lineWidth = 10;
  for (let x = 0; x <= 256; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke(); }
  for (let y = 0; y <= 512; y += 85) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke(); }
  ctx.lineWidth = 22; ctx.strokeRect(0, 0, 256, 512);
  return tex(c, 1);
}

// Gradient doux pour les puits de lumière et halos
export function softGradient() {
  if (cache.grad) return cache.grad;
  const c = canvas(64, 256), ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 256);
  const h = ctx.createLinearGradient(0, 0, 64, 0); h.addColorStop(0, 'rgba(0,0,0,1)'); h.addColorStop(0.3, 'rgba(0,0,0,0)'); h.addColorStop(0.7, 'rgba(0,0,0,0)'); h.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = h; ctx.fillRect(0, 0, 64, 256);
  cache.grad = tex(c, 1); cache.grad.wrapS = cache.grad.wrapT = THREE.ClampToEdgeWrapping;
  return cache.grad;
}
export function dot() {
  if (cache.dot) return cache.dot;
  const c = canvas(64, 64), ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  cache.dot = tex(c, 1); return cache.dot;
}
