// Monde : chargement/déchargement des chunks autour du joueur, lecture/écriture de blocs,
// planification des meshes (workers pour le streaming, synchrone pour les éditions du joueur).
import { CS, CH, VOL, idx, chunkKey, SHIFT, offset } from './constants.js';
import { PLANT, B, OPAQUE, SHAPE, REPLACE, CONNECT } from './blocks.js';
import { MICRO, isMicro, microCollision, toPattern, subOf, sidx, bytesFrom, patternCount } from './micro.js';
import { collision, fenceCollision, connectMask } from './models.js';
import { Generator, initialLight } from './generator.js';
import { meshChunk } from './mesher.js';
import { LightEngine } from './LightEngine.js';
import GenWorker from './worker.js?worker&inline';

const P = CS + 2, PP = P * P, TOP = [0, 1, 0, 1, 1]; // formes comptant comme sommet d'une colonne : cube, eau, mini-voxels

export class World {
  constructor(seed, view, opts = {}) {
    this.seed = seed; this.view = view;
    this.gen = new Generator(seed, opts);
    this.chunks = new Map();
    this.edits = new Map();        // clé chunk -> Map(index -> voxel)
    this.dirtyEdits = new Set();   // chunks modifiés depuis la dernière sauvegarde
    this.light = new LightEngine(this);
    this.listeners = [];
    this.radius = 8;
    this.jobs = new Map(); this.nextJob = 1; this.pendingGen = new Set();
    this.last = null; this.lastKey = NaN;
    this.center = [0, 0]; this.order = []; this.orderR = 0;
    const n = Math.max(2, Math.min(5, (navigator.hardwareConcurrency || 4) - 2));
    this.workers = Array.from({ length: n }, () => {
      const w = new GenWorker(); w.load = 0; w.patterns = 1;
      w.onmessage = (e) => { w.load--; this.onJob(e.data); };
      w.onerror = (e) => console.error('worker', e.message);
      w.postMessage({ type: 'init', seed, opts }); return w;
    });
  }
  dispose() { this.workers.forEach((w) => w.terminate()); for (const c of this.chunks.values()) this.view.remove(c); this.chunks.clear(); this.jobs.clear(); this.dead = true; }

  // — Accès
  chunk(cx, cz) {
    const k = chunkKey(cx, cz);
    if (k === this.lastKey) return this.last;
    const c = this.chunks.get(k); if (c) { this.last = c; this.lastKey = k; }
    return c;
  }
  chunkAt(x, z) { return this.chunk(x >> 4, z >> 4); }
  get(x, y, z) {
    if (y < 0) return B.bedrock; if (y >= CH) return 0;
    const c = this.chunk(x >> 4, z >> 4);
    return c ? c.blocks[idx(x & 15, y, z & 15)] : 0;
  }
  id(x, y, z) { return this.get(x, y, z) & 255; }
  isLoaded(x, z) { return !!this.chunkAt(x, z); }
  opaque(x, y, z) { return OPAQUE[this.get(x, y, z) & 255] === 1; }
  getLight(x, y, z) {
    if (y >= CH) return 0xF0; if (y < 0) return 0;
    const c = this.chunk(x >> 4, z >> 4); return c ? c.light[idx(x & 15, y, z & 15)] : 0xF0;
  }
  lightAt(p) { const l = this.getLight(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)); return [(l >> 4) / 15, (l & 15) / 15]; }
  mask(x, y, z, id) { return CONNECT[id] ? connectMask(id, (d) => this.get(x + d[0], y + d[1], z + d[2])) : 0; }
  collisionBoxes(x, y, z) {
    const v = this.get(x, y, z);
    if (isMicro(v)) return microCollision(v);
    if (CONNECT[v & 255] !== 1) return collision(v); const r = fenceCollision(this.mask(x, y, z, v & 255)); if (!SHIFT(v)) return r; const o = offset(v); return r.map((b) => b.map((n, i) => n + o[i % 3]));
  }

  /** Matériau du mini-voxel (coordonnées ×4) : 0 = libre, -1 = occupé par un objet non subdivisible */
  getSub(sx, sy, sz) {
    const v = this.get(sx >> 2, sy >> 2, sz >> 2), id = v & 255; if (REPLACE[id]) return 0; if (SHAPE[id] === 1) return id; if (PLANT[id]) return -1;
    if (id === MICRO) return subOf(v, sidx(sx & 3, sy & 3, sz & 3));
    const p = toPattern(v); return p ? p[sidx(sx & 3, sy & 3, sz & 3)] : -1;
  }
  /** Objet décalé dont l'emplacement réel contient ce point → { x, y, z, v } */
  shiftedAt(px, py, pz) {
    const X = Math.floor(px), Y = Math.floor(py), Z = Math.floor(pz);
    for (let y = Y - 1; y <= Y + 1; y++) for (let z = Z - 1; z <= Z + 1; z++) for (let x = X - 1; x <= X + 1; x++) { const v = this.get(x, y, z); if (!SHIFT(v)) continue; const o = offset(v), a = px - x - o[0], b = py - y - o[1], c = pz - z - o[2]; if (a >= 0 && a < 1 && b >= 0 && b < 1 && c >= 0 && c < 1) return { x, y, z, v }; }
    return null;
  }
  /** Point occupé par de la matière ? (particules, papillons…) */
  solidAt(x, y, z) { const v = this.get(Math.floor(x), Math.floor(y), Math.floor(z)); return isMicro(v) ? this.getSub(Math.floor(x * 4), Math.floor(y * 4), Math.floor(z * 4)) > 0 : OPAQUE[v & 255] === 1; }

  /** Écrit un voxel. Retourne l'ancienne valeur (ou -1 si impossible). */
  set(x, y, z, v) {
    if (y < 1 || y >= CH) return -1;
    const cx = x >> 4, cz = z >> 4, key = chunkKey(cx, cz), i = idx(x & 15, y, z & 15), c = this.chunk(cx, cz);
    if (!c) { this.storeEdit(key, i, v); return -1; }
    const old = c.blocks[i]; if (old === v) return old;
    c.blocks[i] = v; c.top = null;
    if (v && y > c.maxY) c.maxY = y;
    this.storeEdit(key, i, v);
    this.light.mark(x, y, z);
    this.touch(x, z, true);
    for (const f of this.listeners) f(x, y, z, old, v);
    return old;
  }
  storeEdit(key, i, v) {
    let m = this.edits.get(key); if (!m) this.edits.set(key, (m = new Map()));
    m.set(i, v); this.dirtyEdits.add(key);
    if (this.pendingGen.has(key)) this.staleGen = (this.staleGen || new Set()).add(key);
  }
  touch(x, z, urgent) { // marque le chunk (et ses voisins si en bordure) à remailler
    const lx = x & 15, lz = z & 15, cx = x >> 4, cz = z >> 4;
    for (let dz = lz === 0 ? -1 : 0; dz <= (lz === 15 ? 1 : 0); dz++) for (let dx = lx === 0 ? -1 : 0; dx <= (lx === 15 ? 1 : 0); dx++) {
      const c = this.chunk(cx + dx, cz + dz); if (c) { c.version++; if (urgent) c.urgent = true; }
    }
  }
  lightDirty(x, y, z) { this.touch(x, z, false); }

  // Plus haut bloc non vide d'une colonne (pluie, neige, apparition…)
  topY(x, z) {
    const c = this.chunkAt(x, z); if (!c) return -1;
    if (!c.top) {
      c.top = new Uint8Array(256);
      for (let i = 0; i < 256; i++) { let y = c.maxY; while (y > 0 && !TOP[SHAPE[c.blocks[i | y << 8] & 255]]) y--; c.top[i] = y; }
    }
    return c.top[(x & 15) | (z & 15) << 4];
  }

  // — Streaming
  setRadius(r) { this.radius = r; }
  update(px, pz, budget = 1) {
    const cx = Math.floor(px) >> 4, cz = Math.floor(pz) >> 4, R = this.radius + 1;
    if (this.orderR !== R) {
      this.orderR = R; this.order = [];
      for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) if (x * x + z * z <= (R + 0.5) ** 2) this.order.push([x, z, x * x + z * z]);
      this.order.sort((a, b) => a[2] - b[2]);
    }
    this.center = [cx, cz];
    this.light.flush();

    const cap = this.workers.length * 3;
    let load = this.workers.reduce((s, w) => s + w.load, 0), missing = 0, sync = 6 * budget;
    for (const [dx, dz] of this.order) {
      const c = this.chunk(cx + dx, cz + dz);
      if (!c) { missing++; if (load < cap && this.requestGen(cx + dx, cz + dz)) load++; continue; }
      if (c.meshed === c.version) continue;
      if (c.urgent && c.view) { if (sync-- > 0) this.meshSync(c); continue; }
      if (c.job === c.version || load >= cap) { missing++; continue; }
      if (!this.neighborsReady(c)) { if (dx * dx + dz * dz <= this.radius ** 2) missing++; continue; }
      this.meshAsync(c); load++; missing++;
    }
    this.missing = missing;
    // Déchargement
    const lim = (R + 2.5) ** 2;
    for (const [k, c] of this.chunks) if ((c.cx - cx) ** 2 + (c.cz - cz) ** 2 > lim) { this.view.remove(c); this.chunks.delete(k); if (this.last === c) { this.last = null; this.lastKey = NaN; } }
  }
  progress(r = 3) { // fraction des chunks proches prêts à l'affichage
    let n = 0, t = 0; const [cx, cz] = this.center;
    for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) { t++; if (this.chunk(cx + x, cz + z)?.view) n++; }
    return n / t;
  }

  post(msg, tr) {
    let w = this.workers[0]; for (const q of this.workers) if (q.load < w.load) w = q;
    const n = patternCount(); if (w.patterns !== n) { w.postMessage({ type: 'patterns', bytes: bytesFrom(w.patterns) }); w.patterns = n; } // motifs encore inconnus du worker
    msg.id = this.nextJob++; w.load++; w.postMessage(msg, tr); return msg.id;
  }
  requestGen(cx, cz) {
    const key = chunkKey(cx, cz); if (this.pendingGen.has(key)) return false;
    this.pendingGen.add(key);
    const e = this.edits.get(key); let edits = null;
    if (e?.size) { edits = new Uint32Array(e.size * 2); let i = 0; for (const [k, v] of e) { edits[i++] = k; edits[i++] = v; } }
    this.jobs.set(this.post({ type: 'gen', cx, cz, edits }), { cx, cz, key });
    return true;
  }
  neighborsReady(c) {
    for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) if (!this.chunk(c.cx + x, c.cz + z)) return false;
    return true;
  }
  onJob(m) {
    if (this.dead) return;
    const j = this.jobs.get(m.id); this.jobs.delete(m.id); if (!j) return;
    if (m.type === 'gen') {
      this.pendingGen.delete(j.key);
      const c = { cx: j.cx, cz: j.cz, blocks: m.blocks, light: m.light, maxY: 0, version: 1, meshed: 0, job: 0, view: null, top: null, urgent: false };
      if (this.staleGen?.delete(j.key)) { for (const [i, v] of this.edits.get(j.key)) c.blocks[i] = v; c.light = initialLight(c.blocks); }
      let i = VOL - 1; while (i > 0 && !c.blocks[i]) i--; c.maxY = i >> 8;
      this.chunks.set(j.key, c); this.lastKey = NaN;
      this.light.stitch(c);
      this.onChunk?.(c);
    } else if (j.c && this.chunks.get(chunkKey(j.c.cx, j.c.cz)) === j.c && j.version > j.c.meshed) {
      j.c.meshed = j.version; this.view.apply(j.c, m);
    }
  }
  padded(c) {
    const ny = Math.min(CH, c.maxY + 1), n = PP * (ny + 2), blocks = new Uint32Array(n), light = new Uint8Array(n);
    blocks.fill(B.bedrock, 0, PP);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const s = this.chunk(c.cx + dx, c.cz + dz);
      const x0 = dx < 0 ? 15 : 0, x1 = dx > 0 ? 0 : 15, z0 = dz < 0 ? 15 : 0, z1 = dz > 0 ? 0 : 15;
      for (let y = 0; y <= ny; y++) {
        const o = (y + 1) * PP + (dz * 16 + 1) * P + dx * 16 + 1;
        for (let z = z0; z <= z1; z++) for (let x = x0, i = o + z * P + x0, k = idx(x0, y, z); x <= x1; x++, i++, k++) {
          if (y < CH && s) { blocks[i] = s.blocks[k]; light[i] = s.light[k]; } else light[i] = 0xF0;
        }
      }
    }
    return { blocks, light, ny };
  }
  meshAsync(c) {
    const p = this.padded(c); c.job = c.version;
    this.jobs.set(this.post({ type: 'mesh', ...p }, [p.blocks.buffer, p.light.buffer]), { c, version: c.version });
  }
  meshSync(c) {
    const p = this.padded(c); c.urgent = false; c.meshed = c.version;
    this.view.apply(c, meshChunk(p.blocks, p.light, p.ny));
  }
  replaceable(x, y, z) { return REPLACE[this.get(x, y, z) & 255] === 1; }
}
