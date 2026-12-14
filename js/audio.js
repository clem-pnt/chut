// CHUT — audio entièrement synthétisé (WebAudio) : ambiances, pas, Lecteur spatialisé, musique adaptative, réverbération.
export class Audio {
  constructor() { this.ok = false; this.vol = { master: 0.9, music: 0.8, sfx: 0.9 }; }

  start() {
    if (this.ok) { this.ctx.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this._build(this.ctx);
    this.ok = true;
  }

  // Construit le graphe dans un contexte (temps réel ou hors ligne, pour la bande-annonce)
  _build(ctx) {
    const c = ctx;
    this.master = c.createGain(); this.master.gain.value = this.vol.master;
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -16; this.comp.knee.value = 6; this.comp.ratio.value = 12; this.comp.attack.value = 0.003; this.comp.release.value = 0.25;
    this.master.connect(this.comp); this.comp.connect(c.destination);
    this.musicBus = c.createGain(); this.musicBus.gain.value = this.vol.music; this.musicBus.connect(this.master);
    this.sfxBus = c.createGain(); this.sfxBus.gain.value = this.vol.sfx; this.sfxBus.connect(this.master);
    this.verb = c.createConvolver(); this.verb.buffer = this._ir(3.2, 2.2);
    this.verbSend = c.createGain(); this.verbSend.gain.value = 0.35; this.verbSend.connect(this.verb); this.verb.connect(this.sfxBus);
    this.noiseBuf = this._noise(2);
    // drone grave
    this.drone = c.createGain(); this.drone.gain.value = 0.0; this.drone.connect(this.musicBus);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160; lp.Q.value = 3; lp.connect(this.drone);
    for (const [f, t] of [[43.65, 'sawtooth'], [43.9, 'sawtooth'], [65.4, 'triangle'], [87.6, 'sine']]) { const o = c.createOscillator(); o.type = t; o.frequency.value = f; const g = c.createGain(); g.gain.value = 0.18; o.connect(g); g.connect(lp); o.start(); }
    const lfo = c.createOscillator(); lfo.frequency.value = 0.05; const lg = c.createGain(); lg.gain.value = 70; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
    // tonalité de pièce
    const rt = c.createBufferSource(); rt.buffer = this.noiseBuf; rt.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 260; bp.Q.value = 0.7;
    this.room = c.createGain(); this.room.gain.value = 0.022; rt.connect(bp); bp.connect(this.room); this.room.connect(this.sfxBus); rt.start();
    // couche de tension (cluster aigu tremblé)
    this.tension = c.createGain(); this.tension.gain.value = 0; this.tension.connect(this.musicBus); this.tension.connect(this.verbSend);
    const trem = c.createOscillator(); trem.frequency.value = 7; const tg = c.createGain(); tg.gain.value = 0.35; trem.connect(tg); trem.start();
    for (const f of [622, 659, 698, 740]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = c.createGain(); g.gain.value = 0.05; tg.connect(g.gain); o.connect(g); g.connect(this.tension); o.start(); }
    // couche de poursuite (pulsation grave + cuivres sales)
    this.chaseG = c.createGain(); this.chaseG.gain.value = 0; this.chaseG.connect(this.musicBus);
    const cl = c.createBiquadFilter(); cl.type = 'lowpass'; cl.frequency.value = 600; cl.connect(this.chaseG);
    for (const f of [55, 58.3, 82.4]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const g = c.createGain(); g.gain.value = 0.2; o.connect(g); g.connect(cl); o.start(); }
    const pulse = c.createOscillator(); pulse.type = 'square'; pulse.frequency.value = 2.2; const pg = c.createGain(); pg.gain.value = 0.5; pulse.connect(pg); pg.connect(this.chaseG.gain); pulse.start();
    // Lecteur : froissement en boucle, spatialisé
    this.panner = c.createPanner(); Object.assign(this.panner, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1.5, maxDistance: 60, rolloffFactor: 1.4 });
    this.lecteurG = c.createGain(); this.lecteurG.gain.value = 0; this.lecteurG.connect(this.panner); this.panner.connect(this.sfxBus); this.panner.connect(this.verbSend);
    const rs = c.createBufferSource(); rs.buffer = this._rustle(6); rs.loop = true;
    const rf = c.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 1200; rs.connect(rf); rf.connect(this.lecteurG); rs.start();
    this.lastWhisper = 0; this.nextCreak = 4; this.heartT = 0;
  }

  _noise(sec) { const c = this.ctx, b = c.createBuffer(1, c.sampleRate * sec, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
  _ir(sec, decay) { const c = this.ctx, n = c.sampleRate * sec, b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay) * (i < 400 ? i / 400 : 1); } return b; }
  _rustle(sec) { // craquements de papier : micro-impulsions groupées
    const c = this.ctx, n = c.sampleRate * sec, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    let env = 0;
    for (let i = 0; i < n; i++) {
      if (Math.random() < 0.00025) env = 0.4 + Math.random() * 0.6;
      env *= 0.9993;
      const crackle = Math.random() < 0.02 + env * 0.15 ? (Math.random() * 2 - 1) : 0;
      d[i] = crackle * (0.15 + env) * 0.8 + (Math.random() * 2 - 1) * env * 0.12;
    }
    return b;
  }

  setVolumes(v) { Object.assign(this.vol, v); if (!this.ok) return; const t = this.ctx.currentTime; this.master.gain.setTargetAtTime(this.vol.master, t, 0.05); this.musicBus.gain.setTargetAtTime(this.vol.music, t, 0.05); this.sfxBus.gain.setTargetAtTime(this.vol.sfx, t, 0.05); }

  // Mise à jour continue : position de l'auditeur, du Lecteur, niveaux de tension
  update(dt, s) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime, L = c.listener;
    const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
    if (L.positionX) { L.positionX.value = s.px; L.positionY.value = 1.6; L.positionZ.value = s.pz; L.forwardX.value = fx; L.forwardY.value = 0; L.forwardZ.value = fz; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
    else { L.setPosition(s.px, 1.6, s.pz); L.setOrientation(fx, 0, fz, 0, 1, 0); }
    if (this.panner.positionX) { this.panner.positionX.value = s.lx; this.panner.positionY.value = 2.2; this.panner.positionZ.value = s.lz; } else this.panner.setPosition(s.lx, 2.2, s.lz);
    const audible = s.lecteurAudible ? 1 : 0;
    this.lecteurG.gain.setTargetAtTime(audible * (0.5 + s.agit * 0.9), t, 0.3);
    this.drone.gain.setTargetAtTime(s.inMenu ? 0.35 : 0.5 + s.danger * 0.3, t, 1.5);
    this.tension.gain.setTargetAtTime(Math.min(1, s.danger) * 0.5, t, 0.8);
    this.chaseG.gain.setTargetAtTime(s.chase ? 0.32 : 0, t, s.chase ? 0.3 : 2.5);
    this.verbSend.gain.setTargetAtTime(s.zone === 'hall' ? 0.55 : s.zone === 'magasins' ? 0.3 : s.zone === 'reserve' ? 0.4 : 0.15, t, 0.5);
    // battements de cœur selon la proximité
    if (s.danger > 0.35 && !s.inMenu) { this.heartT -= dt; if (this.heartT <= 0) { this.heartT = 1.1 - s.danger * 0.6; this.heart(0.3 + s.danger * 0.5); } }
    // craquements de boiseries aléatoires
    this.nextCreak -= dt;
    if (this.nextCreak <= 0 && !s.inMenu) { this.nextCreak = 6 + Math.random() * 12; this.creak(s.px + (Math.random() - 0.5) * 30, s.pz + (Math.random() - 0.5) * 30); }
    // chuchotements près du Lecteur
    if (audible && s.ldist < 14 && t - this.lastWhisper > 5 + Math.random() * 6) { this.lastWhisper = t; this.whisper(); }
  }

  _env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
  _burst(freq, q, type, peak, dec, dest, t0 = 0, a = 0.003) {
    const c = this.ctx, t = c.currentTime + t0, s = c.createBufferSource(); s.buffer = this.noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); this._env(g, t, a, peak, dec);
    s.connect(f); f.connect(g); g.connect(dest || this.sfxBus); g.connect(this.verbSend);
    s.start(t, Math.random() * 1.5, a + dec + 0.05);
  }
  _tone(freq, type, peak, dec, t0 = 0, sweep = 0, dest) {
    const c = this.ctx, t = c.currentTime + t0, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (sweep) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * sweep), t + dec);
    const g = c.createGain(); this._env(g, t, 0.005, peak, dec); o.connect(g); g.connect(dest || this.sfxBus); g.connect(this.verbSend);
    o.start(t); o.stop(t + dec + 0.05);
  }

  step(surface, mode) {
    if (!this.ok) return;
    const v = mode === 'run' ? 1 : mode === 'crouch' ? 0.25 : 0.55;
    if (surface === 'bois') { this._burst(700 + Math.random() * 300, 1.2, 'bandpass', 0.5 * v, 0.09); this._tone(110, 'sine', 0.25 * v, 0.08, 0, 0.6); if (Math.random() < 0.15) this.creak(null, null, 0.3 * v); }
    else if (surface === 'marbre') { this._burst(3200, 2, 'bandpass', 0.35 * v, 0.05); this._tone(180, 'sine', 0.15 * v, 0.05, 0, 0.5); }
    else if (surface === 'moquette') { this._burst(380, 0.8, 'lowpass', 0.4 * v, 0.12, null, 0, 0.01); }
    else { this._burst(1600, 1.5, 'bandpass', 0.4 * v, 0.08); this._burst(5000, 1, 'highpass', 0.08 * v, 0.05, null, 0.01); }
  }
  creak(x, z, vol = 0.12) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(); o.type = 'sawtooth';
    const f0 = 140 + Math.random() * 160; o.frequency.setValueAtTime(f0, t);
    for (let k = 1; k < 8; k++) o.frequency.linearRampToValueAtTime(f0 * (0.8 + Math.random() * 0.5), t + k * 0.08);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 6;
    const g = c.createGain(); this._env(g, t, 0.05, vol, 0.6);
    let out = g;
    if (x != null) { const p = c.createPanner(); p.panningModel = 'HRTF'; p.refDistance = 4; if (p.positionX) { p.positionX.value = x; p.positionY.value = 3; p.positionZ.value = z; } g.connect(p); out = p; }
    o.connect(bp); bp.connect(g); out.connect(this.sfxBus); out.connect(this.verbSend); o.start(t); o.stop(t + 0.8);
  }
  whisper() {
    const c = this.ctx, t = c.currentTime;
    for (const [f, q] of [[700, 8], [1150, 9], [2400, 10]]) {
      const s = c.createBufferSource(); s.buffer = this.noiseBuf; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * (0.9 + Math.random() * 0.2); bp.Q.value = q;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
      for (let k = 0; k < 6; k++) g.gain.linearRampToValueAtTime(Math.random() * 0.9, t + 0.1 + k * 0.22);
      g.gain.linearRampToValueAtTime(0.0001, t + 1.6);
      s.connect(bp); bp.connect(g); g.connect(this.lecteurG); s.start(t, Math.random(), 1.7);
    }
  }
  heart(v) { this._tone(58, 'sine', 0.5 * v, 0.14, 0, 0.6, this.musicBus); this._tone(52, 'sine', 0.35 * v, 0.16, 0.22, 0.6, this.musicBus); }
  sfx(name) {
    if (!this.ok) return;
    switch (name) {
      case 'click': this._burst(4000, 3, 'bandpass', 0.25, 0.02); this._burst(2500, 3, 'bandpass', 0.2, 0.02, null, 0.06); break;
      case 'keys': for (let k = 0; k < 5; k++) this._tone(2800 + Math.random() * 2400, 'triangle', 0.06, 0.12, k * 0.05); break;
      case 'page': this._burst(3500, 0.7, 'bandpass', 0.25, 0.25, null, 0, 0.05); this._burst(5000, 0.8, 'highpass', 0.12, 0.15, null, 0.12, 0.03); break;
      case 'locked': this._burst(900, 2, 'bandpass', 0.6, 0.08); this._tone(140, 'square', 0.12, 0.08, 0.02, 0.8); this._burst(900, 2, 'bandpass', 0.4, 0.08, null, 0.14); break;
      case 'door': this._tone(70, 'sawtooth', 0.3, 1.2, 0, 0.7); this.creak(null, null, 0.4); this._burst(250, 1, 'lowpass', 0.5, 0.3, null, 0.9); break;
      case 'bookTake': this._burst(1800, 1, 'bandpass', 0.18, 0.3, null, 0, 0.08); break;
      case 'bookPlace': this._burst(400, 1, 'lowpass', 0.5, 0.15); this._tone(160, 'sine', 0.3, 0.12); break;
      case 'bookFall': this._burst(300, 0.8, 'lowpass', 1.0, 0.35); this._tone(90, 'sine', 0.8, 0.3, 0, 0.5); this._burst(2500, 0.6, 'bandpass', 0.4, 0.3, null, 0.02, 0.02); this.stinger(0.5); break;
      case 'mechanism': for (let k = 0; k < 7; k++) { this._burst(600 + k * 80, 3, 'bandpass', 0.6, 0.12, null, k * 0.22); this._tone(55 + k * 3, 'square', 0.15, 0.18, k * 0.22, 0.9); } this._tone(40, 'sine', 0.9, 2.5, 1.6, 0.5); break;
      case 'write': for (let k = 0; k < 14; k++) this._burst(6000, 2, 'bandpass', 0.08, 0.06, null, k * 0.11 + Math.random() * 0.05); break;
      case 'bell': for (let k = 0; k < 12; k++) { const t0 = k * 2.6; for (const [m, a] of [[1, 0.35], [2.76, 0.2], [5.4, 0.12], [0.5, 0.25]]) this._tone(196 * m, 'sine', a * 0.5, 4.5, t0); } break;
    }
  }
  stinger(v = 1) {
    if (!this.ok) return;
    for (const f of [92.5, 98, 138.6, 196, 207.7]) this._tone(f, 'sawtooth', 0.12 * v, 2.2, 0, 0.97, this.musicBus);
    this._burst(120, 1, 'lowpass', 0.9 * v, 1.2, this.musicBus, 0, 0.01);
  }
  death() { if (!this.ok) return; this.stinger(1.4); for (let k = 0; k < 20; k++) this._burst(3000 + Math.random() * 3000, 1, 'bandpass', 0.5, 0.08, null, k * 0.04); }
}
