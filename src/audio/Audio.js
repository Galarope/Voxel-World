// Sons et musique entièrement synthétisés (WebAudio) : aucun fichier à charger.
const MAT = { // [filtre Hz, Q, durée, hauteur du corps, gain bruit, gain corps]
  stone: [1500, 1.2, 0.09, 190, 0.55, 0.35], wood: [900, 2.2, 0.1, 150, 0.4, 0.55], grass: [2600, 0.7, 0.12, 0, 0.42, 0], dirt: [700, 0.8, 0.11, 90, 0.55, 0.3], sand: [3200, 0.5, 0.15, 0, 0.4, 0], snow: [4200, 0.8, 0.14, 0, 0.36, 0], glass: [5200, 5, 0.1, 1250, 0.25, 0.28], metal: [2800, 7, 0.16, 420, 0.3, 0.4], leaves: [3600, 0.6, 0.12, 0, 0.36, 0], wool: [520, 0.7, 0.11, 110, 0.5, 0.25], water: [900, 1, 0.2, 0, 0.4, 0], bounce: [600, 2, 0.12, 220, 0.2, 0.6],
};
const SCALE = [0, 2, 4, 7, 9], hz = (n) => 440 * 2 ** ((n - 69) / 12);

export class Audio {
  constructor(settings) { this.s = settings; this.ctx = null; this.ear = null; }
  start() { // à appeler depuis un geste utilisateur
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = (this.ctx = new C());
    this.master = c.createGain(); this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -16; this.comp.ratio.value = 5; this.master.connect(this.comp).connect(c.destination);
    this.sfx = c.createGain(); this.mus = c.createGain(); this.amb = c.createGain(); for (const g of [this.sfx, this.mus, this.amb]) g.connect(this.master);
    const n = c.sampleRate * 2, b = (this.noise = c.createBuffer(1, n, c.sampleRate)), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // Réverbération douce pour la musique et les grands espaces
    const ir = c.createBuffer(2, c.sampleRate * 2.6, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * (1 - i / q.length) ** 3; }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.5; this.rev.connect(rg).connect(this.mus);
    const loop = (type, f, q) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(this.amb); s.start(); return { g, fl }; };
    this.wind = loop('bandpass', 420, 0.6); this.water = loop('lowpass', 260, 0.8); this.apply(); this.next = c.currentTime + 3; this.chirp = 2;
  }
  apply() { if (!this.ctx) return; const s = this.s, t = this.ctx.currentTime; this.master.gain.setTargetAtTime(s.mute ? 0 : s.volume, t, 0.05); this.mus.gain.setTargetAtTime(s.music * 0.55, t, 0.05); this.sfx.gain.setTargetAtTime(s.sfx, t, 0.05); this.amb.gain.setTargetAtTime(s.sfx * 0.8, t, 0.05); }
  out(x, y, z, vol) { // atténuation + panoramique selon la position
    const c = this.ctx, g = c.createGain(), e = this.ear; let v = vol, pan = 0;
    if (x !== undefined && e) { const dx = x - e.camera.position.x, dy = y - e.camera.position.y, dz = z - e.camera.position.z, d = Math.hypot(dx, dy, dz); v *= 1 / (1 + (d / 7) ** 2); pan = d > 0.5 ? (dx * Math.cos(e.yaw) - dz * Math.sin(e.yaw)) / d * 0.7 : 0; }
    g.gain.value = v; if (v < 0.003) return null; const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p).connect(this.sfx); return g;
  }
  ns(o, f, q, dur, vol, { type = 'bandpass', to, at = 0, a = 0.002 } = {}) { const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(fl).connect(g).connect(o); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.02); }
  tone(o, f, dur, vol, { type = 'sine', to, at = 0, a = 0.004 } = {}) { const c = this.ctx, t = c.currentTime + at, s = c.createOscillator(), g = c.createGain(); s.type = type; s.frequency.setValueAtTime(f, t); if (to) s.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(g).connect(o); s.start(t); s.stop(t + dur + 0.02); }
  mat(k, x, y, z, vol, pitch, len = 1) { if (!this.ctx) return; const o = this.out(x, y, z, vol); if (!o) return; const [f, q, d, b, gn, gb] = MAT[k] || MAT.stone, r = pitch * (0.92 + Math.random() * 0.16); this.ns(o, f * r, q, d * len, gn); if (b) this.tone(o, b * r * 1.35, d * len * 1.1, gb, { to: b * r * 0.75, type: k === 'glass' || k === 'metal' ? 'triangle' : 'sine' }); }

  place(k, x, y, z, v = 1) { this.mat(k, x, y, z, 0.8 * v, 1.12); if (this.ctx) { const o = this.out(x, y, z, 0.16 * v); if (o) this.tone(o, 420, 0.07, 0.6, { to: 640 }); } }
  break(k, x, y, z, v = 1) { this.mat(k, x, y, z, 0.95 * v, 0.82, 1.7); if (!this.ctx) return; const o = this.out(x, y, z, 0.6 * v); if (!o) return; const f = (MAT[k] || MAT.stone)[0]; for (let i = 1; i < 4; i++) this.ns(o, f * (0.6 + Math.random() * 0.7), 1.5, 0.06, 0.3, { at: i * 0.035 }); if (k === 'glass') for (let i = 0; i < 4; i++) this.tone(o, 1800 + Math.random() * 2600, 0.16, 0.16, { at: i * 0.03, type: 'triangle' }); }
  hit(k) { this.mat(k, undefined, 0, 0, 0.3, 0.95, 0.8); }
  step(k, v) { this.mat(k, undefined, 0, 0, 0.2 * v, 0.75, 0.9); }
  build(k, n) { if (!this.ctx) return; for (let i = 0; i < n; i++) setTimeout(() => { this.mat(k, undefined, 0, 0, 0.42, 1 + i * 0.05); const o = this.out(undefined, 0, 0, 0.12); this.tone(o, hz(67 + SCALE[i % 5] + 12 * ((i / 5) | 0)), 0.16, 0.6, { type: 'triangle' }); }, i * 42); }
  pickup() { if (!this.ctx) return; const o = this.out(undefined, 0, 0, 0.16), f = 620 + Math.random() * 160; this.tone(o, f, 0.09, 0.7, { to: f * 1.6, at: 0.3 }); }
  ui(k) { if (!this.ctx) return; const o = this.out(undefined, 0, 0, 0.16); if (k === 'tick') this.tone(o, 760, 0.05, 0.6, { type: 'triangle' }); else if (k === 'back') this.tone(o, 460, 0.09, 0.6, { to: 300, type: 'triangle' }); else { this.tone(o, 520, 0.09, 0.6, { type: 'triangle' }); this.tone(o, 780, 0.14, 0.6, { type: 'triangle', at: 0.07 }); } }
  undo(re) { if (!this.ctx) return; const o = this.out(undefined, 0, 0, 0.2); this.tone(o, re ? 380 : 620, 0.16, 0.7, { to: re ? 620 : 340, type: 'triangle' }); this.ns(o, 900, 1, 0.14, 0.5, { to: re ? 2400 : 400 }); }
  click(on, x, y, z) { if (!this.ctx) return; const o = this.out(x, y, z, 0.5); if (!o) return; this.ns(o, 2400, 3, 0.03, 0.7); this.tone(o, on ? 540 : 380, 0.06, 0.5, { type: 'square' }); }
  door(open, x, y, z) { if (!this.ctx) return; const o = this.out(x, y, z, 0.6); if (!o) return; this.tone(o, open ? 160 : 210, 0.18, 0.25, { to: open ? 250 : 130, type: 'sawtooth' }); this.ns(o, 700, 2, 0.1, 0.8, { at: open ? 0.02 : 0.14 }); }
  bounce() { if (!this.ctx) return; const o = this.out(undefined, 0, 0, 0.4); this.tone(o, 150, 0.32, 0.9, { to: 520 }); this.tone(o, 300, 0.26, 0.3, { to: 900, type: 'triangle' }); }
  splash() { if (!this.ctx) return; const o = this.out(undefined, 0, 0, 0.7); this.ns(o, 1400, 0.6, 0.5, 0.8, { to: 380 }); this.ns(o, 4200, 0.7, 0.3, 0.3); }
  swim() { if (!this.ctx) return; const o = this.out(undefined, 0, 0, 0.22); this.ns(o, 700, 0.8, 0.3, 0.7, { to: 1300, a: 0.08 }); }
  fuse(x, y, z, t) { if (!this.ctx) return; const o = this.out(x, y, z, 0.4); if (o) this.ns(o, 5200, 1.4, t, 0.45, { to: 7600, a: 0.05 }); }
  explosion(x, y, z, r) { if (!this.ctx) return; const o = this.out(x, y, z, 5 + r); if (!o) return; o.gain.value = Math.min(1.5, o.gain.value); const d = 0.7 + r * 0.12; this.ns(o, 900, 0.4, d, 1, { type: 'lowpass', to: 60 }); this.tone(o, 110, d * 0.8, 1, { to: 26 }); this.ns(o, 2600, 0.5, 0.18, 0.6); }
  thunder(d) { if (!this.ctx) return; const o = this.out(undefined, 0, 0, 0.8 / (0.7 + d)), t = d * 1.4; this.ns(o, 420, 0.4, 2.8, 1, { type: 'lowpass', to: 50, at: t, a: 0.03 }); this.ns(o, 240, 0.5, 2, 0.8, { type: 'lowpass', to: 40, at: t + 0.5, a: 0.2 }); if (d < 0.9) this.ns(o, 1800, 0.4, 0.25, 0.6, { at: t }); }
  /** Éclair tout proche : claquement sec, grésillement, coup sourd */
  zap(x, y, z, k = 0) { if (!this.ctx) return; const o = this.out(x, y, z, 1.7); if (!o) return; o.gain.value = Math.min(1.1, o.gain.value); this.ns(o, 5400, 0.6, 0.1, 0.9, { to: 1500 }); this.ns(o, 3000 - k * 300, 3, 0.26, 0.45, { to: 800, at: 0.03 }); this.ns(o, 480, 0.4, 0.8, 0.7, { type: 'lowpass', to: 55, at: 0.02 }); this.tone(o, 150 - k * 14, 0.42, 0.9, { to: 32 }); }
  motor(x, y, z, go) { if (!this.ctx) return; const o = this.out(x, y, z, 0.5); if (!o) return; if (go) { this.tone(o, 70, 0.5, 0.6, { to: 140, type: 'sawtooth' }); this.ns(o, 500, 1, 0.3, 0.6); } else { this.mat('metal', x, y, z, 0.8, 0.7); this.tone(o, 130, 0.25, 0.5, { to: 60, type: 'sawtooth' }); } }
  animal([f, t], x, y, z, p = 1) { if (!this.ctx) return; const o = this.out(x, y, z, 0.3); if (!o) return; const r = f * p * (0.9 + Math.random() * 0.2), ty = t === 'saw' ? 'sawtooth' : t; for (let i = 0; i < (f > 600 ? 3 : 2); i++) this.tone(o, r, 0.13, 0.4, { to: r * (i ? 0.75 : 1.2), type: ty, at: i * 0.12, a: 0.02 }); }
  note(i, inst, x, y, z) {
    if (!this.ctx) return; const o = this.out(x, y, z, 0.7); if (!o) return; const f = hz(60 + [0, 2, 4, 5, 7, 9, 11, 12][i & 7]); o.connect(this.rev);
    if (inst === 'sand') { this.ns(o, i & 1 ? 5000 : 1800, 0.8, 0.16, 0.7); this.tone(o, 190, 0.12, 0.6, { to: 90 }); } else if (inst === 'glass') { this.tone(o, f * 2, 1.4, 0.4); this.tone(o, f * 5.4, 0.7, 0.12); } else if (inst === 'metal') { this.tone(o, f, 1.2, 0.3, { type: 'triangle' }); this.tone(o, f * 2.76, 0.6, 0.15); } else if (inst === 'wood') { this.tone(o, f / 2, 0.55, 0.7, { type: 'triangle' }); this.tone(o, f, 0.2, 0.2); } else { this.tone(o, f, 0.7, 0.6); this.tone(o, f * 4, 0.12, 0.2); }
  }
  rocket(x, y, z) { if (!this.ctx) return; const o = this.out(x, y, z, 0.8); if (!o) return; this.ns(o, 900, 1.6, 1, 0.7, { to: 5200, a: 0.05 }); this.tone(o, 500, 0.9, 0.1, { to: 1900 }); }
  bang(x, y, z) { if (!this.ctx) return; const o = this.out(x, y, z, 7); if (!o) return; o.gain.value = Math.min(0.9, o.gain.value); this.ns(o, 1400, 0.4, 0.5, 0.9, { type: 'lowpass', to: 120 }); for (let i = 0; i < 9; i++) this.ns(o, 3800 + Math.random() * 3000, 3, 0.05, 0.35, { at: 0.25 + Math.random() * 0.7 }); }
  discover() { if (!this.ctx) return; const o = this.out(undefined, 0, 0, 0.3); o.connect(this.rev); [0, 4, 7, 12].forEach((n, i) => this.tone(o, hz(72 + n), 0.8, 0.4, { at: i * 0.09, type: 'triangle' })); }

  // Combat
  whoosh(p = 1, x, y, z) { if (!this.ctx) return; const o = this.out(x, y, z, 0.42); if (o) this.ns(o, 700 * p, 1.1, 0.2 / Math.max(0.7, p), 0.8, { to: 2300 * p, a: 0.05 }); }
  impact(k, crit) { if (!this.ctx) return; const o = this.out(undefined, 0, 0, 0.75), h = k === 'hammer'; if (k === 'sword') { this.ns(o, 3600, 1.2, 0.09, 0.7, { to: 1100 }); this.tone(o, 1250, 0.12, 0.16, { type: 'triangle', to: 700 }); } this.ns(o, h ? 420 : 1100, 0.8, h ? 0.22 : 0.09, 0.9, { type: 'lowpass', to: h ? 90 : 300 }); this.tone(o, h ? 120 : 210, h ? 0.24 : 0.1, 0.8, { to: h ? 42 : 90 }); for (let i = 0; i < (h ? 6 : 3); i++) this.ns(o, 1500 + Math.random() * 2600, 3, 0.05, 0.28, { at: 0.04 + Math.random() * 0.16 }); if (crit) { this.tone(o, 1560, 0.3, 0.28, { type: 'triangle' }); this.tone(o, 2340, 0.36, 0.2, { at: 0.03 }); } }
  snap(x, y, z) { if (!this.ctx) return; const o = this.out(x, y, z, 0.9); if (!o) return; this.ns(o, 1900, 2.5, 0.06, 1); this.ns(o, 900, 1.5, 0.12, 0.8, { at: 0.03 }); }
  crumble(x, y, z, m) { if (!this.ctx) return; const o = this.out(x, y, z, 1.1); if (!o) return; for (let i = 0; i < 9; i++) this.ns(o, (1700 - i * 110) / Math.sqrt(m), 1.4, 0.09, 0.6, { at: i * 0.035 + Math.random() * 0.03 }); this.tone(o, 190 / Math.sqrt(m), 0.45, 0.5, { to: 45, type: 'triangle' }); }
  foe([f, t], x, y, z, p = 1) { if (!this.ctx) return; const o = this.out(x, y, z, 0.42); if (!o) return; const r = f * p * (0.9 + Math.random() * 0.2), ty = t === 'saw' ? 'sawtooth' : t; this.tone(o, r, 0.34, 0.4, { to: r * 0.62, type: ty, a: 0.03 }); this.tone(o, r * 1.51, 0.26, 0.16, { to: r * 0.8, type: ty, a: 0.04 }); this.ns(o, r * 6, 2, 0.24, 0.22, { a: 0.04 }); }
  squish(x, y, z, s) { if (!this.ctx) return; const o = this.out(x, y, z, 0.3); if (o) { this.ns(o, 620 / s, 2.4, 0.14, 0.8, { to: 220 / s }); this.tone(o, 190 / s, 0.12, 0.4, { to: 90 / s }); } }
  stomp(x, y, z) { if (!this.ctx) return; const o = this.out(x, y, z, 1.6); if (!o) return; o.gain.value = Math.min(1.1, o.gain.value); this.tone(o, 78, 0.4, 1, { to: 28 }); this.ns(o, 340, 0.6, 0.3, 0.9, { type: 'lowpass', to: 70 }); }
  thud(x, y, z, v = 1) { if (!this.ctx) return; const o = this.out(x, y, z, 0.7 * v); if (!o) return; this.tone(o, 130, 0.13, 0.9, { to: 48 }); this.ns(o, 520, 0.8, 0.1, 0.8, { type: 'lowpass', to: 140 }); }
  stretch() { if (!this.ctx) return; const o = this.out(undefined, 0, 0, 0.12); this.tone(o, 130, 0.6, 0.5, { to: 240, type: 'sawtooth', a: 0.1 }); this.ns(o, 1700, 5, 0.6, 0.6, { to: 2600, a: 0.1 }); }
  bow(v, x, y, z) { if (!this.ctx) return; const o = this.out(x, y, z, 0.6 * v); if (!o) return; this.tone(o, 330, 0.16, 0.8, { to: 120, type: 'triangle' }); this.ns(o, 2200, 1, 0.16, 0.6, { to: 5200 }); }
  thunk(x, y, z) { if (!this.ctx) return; const o = this.out(x, y, z, 0.7); if (!o) return; this.tone(o, 260, 0.09, 0.9, { to: 110 }); this.ns(o, 1300, 2, 0.05, 0.8); }
  hurt() { if (!this.ctx) return; const o = this.out(undefined, 0, 0, 0.6); this.tone(o, 260, 0.2, 0.55, { to: 120, type: 'square' }); this.ns(o, 640, 0.8, 0.16, 0.9, { type: 'lowpass', to: 180 }); }
  pour(fill, x, y, z) { if (!this.ctx) return; const o = this.out(x, y, z, 0.8); if (!o) return; for (let i = 0; i < 6; i++) { const f = (fill ? 420 + i * 95 : 980 - i * 90) * (0.95 + Math.random() * 0.1); this.tone(o, f, 0.09, 0.35, { to: f * 1.5, at: i * 0.055 }); } this.ns(o, fill ? 900 : 1600, 0.8, 0.42, 0.7, { to: fill ? 2200 : 500, a: 0.03 }); }
  crunch(x, y, z) { if (!this.ctx) return; const o = this.out(x, y, z, 0.4); if (!o) return; for (let i = 0; i < 3; i++) this.ns(o, 1500 + Math.random() * 1400, 1.6, 0.045, 0.9, { at: i * 0.035 }); }
  snip(x, y, z) { if (!this.ctx) return; const o = this.out(x, y, z, 0.7); if (!o) return; for (const at of [0, 0.13, 0.26]) { this.ns(o, 5200, 3, 0.04, 0.8, { at }); this.tone(o, 2600, 0.04, 0.25, { to: 1900, type: 'triangle', at: at + 0.02 }); } }
  heal() { if (!this.ctx) return; const o = this.out(undefined, 0, 0, 0.3); o.connect(this.rev); [0, 5, 9, 12].forEach((n, i) => this.tone(o, hz(67 + n), 0.4, 0.45, { at: i * 0.07 })); }
  forge() { if (!this.ctx) return; for (let i = 0; i < 3; i++) setTimeout(() => this.mat('metal', undefined, 0, 0, 0.9, 1.1 + i * 0.12, 1.6), i * 190); setTimeout(() => this.discover(), 560); }
  horn() { if (!this.ctx) return; const o = this.out(undefined, 0, 0, 0.42); o.connect(this.rev); for (const [f, at] of [[73.4, 0], [73.4, 0.02], [110, 0.03], [69.3, 1.1], [103.8, 1.12]]) this.tone(o, f, 1.6, 0.4, { type: 'sawtooth', at, a: 0.22, to: f * 0.97 }); }
  death() { if (!this.ctx) return; const o = this.out(undefined, 0, 0, 0.5); o.connect(this.rev); [12, 8, 5, 0].forEach((n, i) => this.tone(o, hz(50 + n), 0.9, 0.5, { at: i * 0.2, type: 'triangle' })); }

  // Ambiance (vent, oiseaux, grillons ; la pluie est volontairement muette) + musique générative
  update(dt, g) {
    if (!this.ctx || this.ctx.state !== 'running') return; const t = this.ctx.currentTime, play = g.state === 'play' || g.state === 'panel', p = g.player, sky = play ? g.world.lightAt(p.eye)[0] : 0.7, alt = Math.max(0, Math.min(1, (p.pos.y - 50) / 60));
    const set = (n, v) => n.gain.setTargetAtTime(v, t, 0.6); set(this.wind.g, (0.02 + alt * 0.09 + (p.flying ? Math.min(0.12, p.vel.length() * 0.004) : 0)) * (0.3 + sky * 0.7) * (0.8 + Math.sin(t * 0.4) * 0.3)); set(this.water.g, p.under ? 0.5 : 0);
    if (play && (this.chirp -= dt) <= 0) {
      this.chirp = 1.5 + Math.random() * 5; const quiet = (g.weather?.wet || 0) > 0.4 || sky < 0.6 || g.sky.blood > 0.3;
      if (!quiet && g.sky.night > 0.6) { this.chirp = 0.6 + Math.random(); const o = this.out(undefined, 0, 0, 0.022 + Math.random() * 0.02), f = 4100 + Math.random() * 500; for (let i = 0; i < 4; i++) this.tone(o, f, 0.035, 0.6, { at: i * 0.055 }); } else if (!quiet && g.sky.day > 0.4 && g.biome !== 'desert') { const o = this.out(undefined, 0, 0, 0.035 + Math.random() * 0.04), f = 2100 + Math.random() * 1500, n = 2 + (Math.random() * 4 | 0); for (let i = 0; i < n; i++) this.tone(o, f * (1 + Math.random() * 0.25), 0.09, 0.6, { to: f * (0.8 + Math.random() * 0.6), at: i * 0.12, a: 0.02 }); } else if (sky < 0.2 && p.pos.y < 40 && Math.random() < 0.5) { const o = this.out(undefined, 0, 0, 0.1); o.connect(this.rev); this.tone(o, 900 + Math.random() * 500, 0.12, 0.5, { to: 1500 }); }
    }
    if ((this.moodT = (this.moodT || 0) - dt) <= 0) { this.moodT = 0.4; const m = this.moodOf(g), hot = (k) => k === 'boss' || k === 'red'; if (m !== this.mood) { if (this.mood && (hot(m) || hot(this.mood))) { this.cur?.gain.setTargetAtTime(0, t, 0.35); this.next = t + (hot(m) ? 0.2 : 2.5); this.bar = 0; } this.mood = m; } } // un combat n'attend pas la fin de la phrase
    if (t > this.next - 0.3 && this.s.music > 0) { if (this.mood === 'boss' || this.mood === 'red') this.battle(this.mood === 'boss', g.bosses?.rage); else if (this.mood === 'den' || this.mood === 'deep') this.dread(this.mood === 'den'); else this.phrase(this.mood === 'night'); }
  }
  /** Le thème qui convient au moment : gardien, nuit rouge, donjon, profondeurs, nuit ou jour */
  moodOf(g) {
    if (g.state === 'menu' || !g.world || !g.player) return 'day'; if (g.bosses?.on) return 'boss'; if (g.mode === 'adventure' && g.foes?.red) return 'red'; const p = g.player.pos;
    if (g.world.gen.roomAt(p.x, p.y, p.z)) return 'den'; if (p.y < 40 && g.world.lightAt(g.player.eye)[0] < 0.15) return 'deep'; return g.sky?.night > 0.5 ? 'night' : 'day';
  }
  bus(v, wet = true) { const o = this.ctx.createGain(); o.gain.value = v; if (wet) o.connect(this.rev); o.connect(this.mus); return (this.cur = o); }
  /** Nappe tenue : t0 (absolu), durée, note MIDI, volume, coupure du filtre */
  pad(o, t0, dur, n, vol, cut, type = 'triangle') { const c = this.ctx, s = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(); s.type = type; s.frequency.value = hz(n) * (1 + (Math.random() - 0.5) * 0.004); f.type = 'lowpass'; f.frequency.value = cut; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + dur * 0.3); g.gain.linearRampToValueAtTime(0, t0 + dur * 1.2); s.connect(f).connect(g).connect(o); s.start(t0); s.stop(t0 + dur * 1.2 + 0.1); }
  /** Tambours et basse obstinée. Gardien : pressé, en ré mineur ; nuit rouge : une marche lente et lourde */
  battle(boss, rage) {
    const c = this.ctx, t0 = Math.max(c.currentTime + 0.05, this.next), s = boss ? (rage ? 0.17 : 0.2) : 0.32, n = 16, at0 = t0 - c.currentTime, o = this.bus(0.5), i4 = (this.bar = (this.bar || 0) + 1) % 4, root = (boss ? [38, 38, 34, 36] : [36, 36, 37, 34])[i4], seq = boss ? [0, 0, 12, 0, 7, 0, 10, 12, 0, 0, 12, 0, 8, 7, 3, 5] : [0, -1, -1, 0, -1, -1, 1, -1, 0, -1, -1, 0, -1, 3, 1, -1];
    for (let i = 0; i < n; i++) { const at = at0 + i * s, big = boss ? i % 8 === 0 || i % 8 === 3 || i === 14 : i % 8 === 0 || i % 8 === 1; if (big) { this.tone(o, 105, 0.32, 0.75, { to: 36, at }); this.ns(o, 260, 0.7, 0.12, 0.4, { type: 'lowpass', at }); } if (boss && i % 4 === 2) this.ns(o, 1700, 0.8, 0.11, 0.24, { at }); if (boss || i % 4 === 2) this.ns(o, 6800, 1.4, 0.035, i % 2 ? 0.05 : 0.09, { at }); if (seq[i] >= 0) { this.tone(o, hz(root + seq[i]), s * 1.5, 0.17, { type: 'sawtooth', at, a: 0.008 }); this.tone(o, hz(root + seq[i] - 12), s * 1.7, 0.3, { type: 'triangle', at }); } }
    for (const k of boss ? [12, 15, 19] : [12, 13, 19]) this.pad(o, t0, n * s, root + k, 0.05, boss ? 1300 : 620, 'sawtooth');
    if (this.bar > 2) { const tune = boss ? [24, 27, 26, 22, 24, 19] : [24, 25, 24, 20]; tune.forEach((k, i) => Math.random() < 0.8 && this.tone(o, hz(root + k + (boss && i4 === 3 ? 3 : 0)), s * 3, 0.1, { type: 'triangle', at: at0 + i * s * (n / tune.length), a: 0.02 })); }
    this.next = t0 + n * s;
  }
  /** Sous terre : un bourdon, quelques notes froides. Donjon : des coups sourds derrière les murs */
  dread(den) {
    const c = this.ctx, t0 = Math.max(c.currentTime + 0.05, this.next), dur = 9, at0 = t0 - c.currentTime, o = this.bus(0.5), root = [38, 37, 41, 36][(this.ph = ((this.ph || 0) + 1) % 4)], sc = den ? [0, 1, 5, 7, 8] : [0, 3, 5, 7, 10];
    for (const [n, v] of [[0, 0.09], [7, 0.05], [den ? 13 : 12, 0.03]]) this.pad(o, t0, dur, root + n, v, den ? 330 : 420, den ? 'sawtooth' : 'triangle');
    for (let i = 0, n = 2 + (Math.random() * 3 | 0); i < n; i++) { const at = at0 + 0.6 + Math.random() * (dur - 2), f = hz(root + 36 + sc[(Math.random() * 5) | 0]); this.tone(o, f, 2.6, 0.1, { at, a: 0.01 }); this.tone(o, f * 2.76, 0.8, 0.02, { at }); this.tone(o, f, 1.6, 0.035, { at: at + 0.42 }); }
    if (den) for (const at of [0.2, 0.62, dur / 2, dur / 2 + 0.42]) this.tone(o, 72, 0.4, 0.4, { to: 34, at: at0 + at }); this.next = t0 + dur + (Math.random() < 0.3 ? 5 : 0);
  }
  phrase(night) { // nappes lentes + notes pentatoniques clairsemées
    const c = this.ctx, t0 = Math.max(c.currentTime + 0.05, this.next), root = [48, 45, 53, 43, 50, 41][(this.ph = ((this.ph || 0) + 1 + (Math.random() < 0.3 ? 1 : 0)) % 6)], minor = root === 45 || root === 50, ch = [0, 7, 12, minor ? 15 : 16, 19], dur = 7.5;
    const o = this.bus(0.5); ch.forEach((n) => this.pad(o, t0, dur, root + n, 0.055, night ? 500 : 850));
    const n = 3 + (Math.random() * 5 | 0); let k = 2 + (Math.random() * 5 | 0);
    for (let i = 0; i < n; i++) { const at = t0 - c.currentTime + 0.4 + Math.floor(Math.random() * 14) * 0.47; k = Math.max(0, Math.min(11, k + (Math.random() * 5 | 0) - 2)); const f = hz(60 + SCALE[k % 5] + 12 * ((k / 5) | 0)); this.tone(o, f, 2.2, 0.15, { at, a: 0.012 }); this.tone(o, f * 2, 1, 0.035, { at }); this.tone(o, f * 3.98, 0.25, 0.02, { at }); }
    this.next = t0 + dur + (Math.random() < 0.18 ? 9 : 0);
  }
}
