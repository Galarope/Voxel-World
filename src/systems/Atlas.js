// L'atlas : ce qu'on a vu du monde, les lieux connus, les repères posés, et celui que l'on suit.
import { B, BLOCKS } from '../world/blocks.js';
import { BIOMES } from '../world/generator.js';
import { SEA, chunkKey } from '../world/constants.js';
import { SHRINES } from '../world/sites.js';

const NEAR = []; for (let z = -4; z <= 4; z++) for (let x = -4; x <= 4; x++) NEAR.push([x, z]);
const DEEP = [0.17, 0.4, 0.68], SHORE = [0.27, 0.58, 0.86], REGION = 104, PAGE = 256;

export class Atlas {
  constructor(game) { this.g = game; this.seen = new Set(); this.known = new Set(); this.marks = []; this.goal = null; this.t = 0; this.pages = new Map(); this.done = new Map(); }

  // — Lieux
  know(k) { if (this.known.has(k)) return false; this.known.add(k); return true; }
  /** Un lieu d'après sa clé : foyer, sanctuaire, donjon (d), structure (s) ou repère (m) */
  place(k) {
    const { g } = this, gen = g.world.gen; if (k === 'home') { const a = g.base.at; return a && { id: k, kind: 'home', name: 'Votre foyer', x: a[0], y: a[1], z: a[2] }; }
    if (SHRINES[k]) { const s = g.quest.sites.find((q) => q.key === k), known = this.known.has(k); return s && (known || k !== 'dark') ? { id: k, kind: known ? 'shrine' : 'hint', name: known ? SHRINES[k].name : 'Un autel vous appelle', x: s.x, y: s.y + 1, z: s.z, done: g.quest.has(k) } : null; }
    if (k[0] === 'm') return this.marks.find((m) => m.id === k) || null; const [a, b] = k.slice(1).split(',').map(Number);
    if (k[0] === 'd') { const d = gen.dungeon(a, b), v = d?.rooms.find((q) => q.type === 'vault'); return d && { id: k, kind: 'den', name: 'Donjon', x: d.x, y: d.y + 1, z: d.z, done: g.foes.cleared.has(g.foes.den(d, v)) }; }
    const s = gen.region(a, b); return s && { id: k, kind: 'place', name: s.kind.name, x: s.x, y: s.y + 1, z: s.z, done: g.foes.cleared.has(s.x + ',' + s.z) };
  }
  places() { return ['home', ...Object.keys(SHRINES), ...[...this.known].filter((k) => !SHRINES[k]), ...this.marks.map((m) => m.id)].map((k) => this.place(k)).filter(Boolean); }
  follow(id) { this.goal = this.goal === id ? null : id; return this.goal; }
  get target() { return this.goal ? this.place(this.goal) : null; }
  mark(x, z, name) { const m = { id: 'm' + Date.now().toString(36) + (this.marks.length % 36).toString(36), kind: 'mark', name: name || `Repère ${this.marks.length + 1}`, x: Math.floor(x), z: Math.floor(z) }; this.marks.push(m); return m; }
  unmark(id) { this.marks = this.marks.filter((m) => m.id !== id); if (this.goal === id) this.goal = null; }
  /** Clés des lieux encore inconnus, du plus proche au plus lointain */
  unknown() {
    const { g } = this, p = g.player.pos, l = [], gen = g.world.gen; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const a = Math.floor(p.x / 184) + i, b = Math.floor(p.z / 184) + j, d = gen.dungeon(a, b); if (d && !this.known.has(d.key)) l.push([d.key, Math.hypot(d.x - p.x, d.z - p.z) * 0.8]); const c = Math.floor(p.x / REGION) + i, e = Math.floor(p.z / REGION) + j, s = gen.region(c, e), k = `s${c},${e}`; if (s && !this.known.has(k)) l.push([k, Math.hypot(s.x - p.x, s.z - p.z)]); }
    return l.sort((a, b) => a[1] - b[1]).map((q) => q[0]);
  }
  /** Carte au trésor : révèle un lieu proche encore inconnu, et le suit */
  reveal() { const l = this.unknown(), k = l[(Math.random() * Math.min(3, l.length)) | 0]; if (!k) return null; this.know(k); this.goal = k; return this.place(k); }

  // — Voyage rapide : de foyer en foyer, d'autel en autel
  gate(p) { const { g } = this; if ([g.base.at, ...g.base.old].some((a) => a && Math.hypot(a[0] - p.x, a[1] - p.y, a[2] - p.z) < 10)) return true; return g.quest.sites.some((s) => g.quest.has(s.key) && Math.hypot(s.x - p.x, s.z - p.z) < 14); }
  /** Pourquoi on ne peut pas partir ; vide : la voie est libre */
  bar(q) {
    const { g } = this; if (g.mode === 'creative') return ''; if (q.kind !== 'home' && !(q.kind === 'shrine' && q.done)) return 'On ne voyage que vers un foyer ou un autel éveillé'; if (g.foes.red) return 'Impossible pendant une nuit rouge'; if (g.bosses.on || (g.combat.on && g.foes.list.some((f) => !f.dead && f.aggro > 0 && f.pos.distanceTo(g.player.pos) < 26))) return 'Des ennemis vous ont repéré'; return this.gate(g.player.pos) ? '' : 'Partez d’un foyer ou d’un autel éveillé';
  }

  update(dt) {
    if ((this.t -= dt) > 0) return; this.t = 0.5; const { g } = this, p = g.player.pos, w = g.world, cx = Math.floor(p.x) >> 4, cz = Math.floor(p.z) >> 4; for (const [x, z] of NEAR) if (w.chunk(cx + x, cz + z)) this.seen.add(chunkKey(cx + x, cz + z));
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const a = Math.floor(p.x / REGION) + i, b = Math.floor(p.z / REGION) + j, s = w.gen.region(a, b); if (s && Math.hypot(s.x - p.x, s.z - p.z) < s.kind.r + 14 && Math.abs(p.y - s.y) < 26) this.know(`s${a},${b}`); }
    for (const d of w.gen.dungeonsNear(p.x, p.z, 12)) if (Math.hypot(d.x - p.x, d.z - p.z) < 16 && Math.abs(p.y - d.y) < 14) this.know(d.key);
    const q = this.target; if (q && q.kind !== 'home' && Math.hypot(q.x - p.x, q.z - p.z) < 9) { this.goal = null; g.ui.toast('Vous y êtes : ' + q.name); g.audio.ui('ok'); }
  }

  // — Dessin : une page de 256 × 256 blocs par canevas, un pixel par bloc
  page(cx, cz) { const k = (cx >> 4) + ',' + (cz >> 4); let q = this.pages.get(k); if (!q) { const cv = document.createElement('canvas'); cv.width = cv.height = PAGE; q = { cv, c: cv.getContext('2d'), x: (cx >> 4) * PAGE, z: (cz >> 4) * PAGE }; this.pages.set(k, q); } return q; }
  /** Vrai relief si le chunk est chargé, sinon d'après la génération. Retourne true s'il a fallu peindre */
  paint(k) {
    const cz = (k % 65536) - 32768, cx = Math.floor(k / 65536) - 32768, { g } = this, m = g.world.chunk(cx, cz)?.map, was = this.done.get(k); if (m ? was === m : was) return false; let img = m?.img;
    if (!img) { img = new ImageData(16, 16); const gen = g.world.gen; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const x = cx * 16 + i * 2, z = cz * 16 + j * 2, c = gen.column(x, z), up = gen.column(x, z - 2).h, wet = c.h < SEA, q = wet ? Math.min(1, (SEA - c.h) / 7) : 0, col = wet ? SHORE.map((v, n) => v + (DEEP[n] - v) * q) : g.tileCol(BLOCKS[B[BIOMES[c.biome].top]].tiles[0]), s = wet ? 1 : 0.94 + Math.max(-0.26, Math.min(0.2, (c.h - up) * 0.07)); for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) { const o = ((j * 2 + b) * 16 + i * 2 + a) * 4; for (let n = 0; n < 3; n++) img.data[o + n] = col[n] * s * 255; img.data[o + 3] = 255; } } }
    this.page(cx, cz).c.putImageData(img, (cx & 15) * 16, (cz & 15) * 16); this.done.set(k, m || 1); return true;
  }
  serialize() { return { seen: [...this.seen], known: [...this.known], marks: this.marks, goal: this.goal }; }
  deserialize(d) { if (!d) return; this.seen = new Set((d.seen || []).filter(Number.isFinite)); this.known = new Set((d.known || []).map(String)); this.marks = (d.marks || []).filter((m) => m?.id && Number.isFinite(m.x) && Number.isFinite(m.z)); this.goal = d.goal || null; }
}
