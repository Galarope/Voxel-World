// Coffres : 27 cases, repérées par la position du bloc. Ceux qu'on pose sont vides, ceux qu'on trouve se remplissent à la première ouverture.
// Un coffre détruit laisse tomber son contenu.
import { B, BLOCKS } from '../world/blocks.js';
import { ON, SHIFT, V, offset, pkey } from '../world/constants.js';
import { STACK } from '../player/Inventory.js';

export const ROOM = 27;
const isBox = (v) => (v & 255) === B.crate || (v & 255) === B.chest;
export class Storage {
  constructor(game) { this.g = game; this.boxes = new Map(); this.cur = null; }
  slots(k) { let s = this.boxes.get(k); if (!s) this.boxes.set(k, (s = Array(ROOM).fill(null))); return s; }
  /** Dépose un butin [[id, n]…] dans un coffre trouvé */
  fill(x, y, z, items) { const s = this.slots(pkey(x, y, z)); for (let [id, n] of items) while (n > 0) { const i = s.indexOf(null); if (i < 0) return; const k = Math.min(n, STACK); s[i] = { id, n: k }; n -= k; } }
  open(x, y, z) { const { g } = this; if (g.mode === 'creative') return g.ui.toast('Les coffres servent en exploration et en aventure : en créatif, tout est illimité'); this.lid(x, y, z, true); this.cur = [x, y, z]; g.audio.door(true, x, y, z); g.ui.openCrate(this.slots(pkey(x, y, z)), g.world.id(x, y, z) === B.chest); }
  close() { if (!this.cur) return; const [x, y, z] = this.cur; this.cur = null; this.lid(x, y, z, false); this.g.audio.door(false, x, y, z); const f = this.after; this.after = null; f?.(); }
  lid(x, y, z, on) { const w = this.g.world, v = w.get(x, y, z); if ((v & 255) !== B.crate) return; const m = (v >> 8) & 255, n = on ? m | ON : m & ~ON; if (n !== m) w.set(x, y, z, V(B.crate, n) | SHIFT(v) << 16); }
  /** Déplace une pile (ou n objets) d'une liste de cases vers une autre ; retourne ce qui n'est pas entré */
  static move(from, i, to, n = Infinity) { const s = from[i]; if (!s) return 0; let q = Math.min(n, s.n); s.n -= q; for (const t of to) if (t?.id === s.id && t.n < STACK) { const k = Math.min(q, STACK - t.n); t.n += k; q -= k; if (!q) break; } for (let j = 0; j < to.length && q > 0; j++) if (!to[j]) { const k = Math.min(q, STACK); to[j] = { id: s.id, n: k }; q -= k; } s.n += q; if (!s.n) from[i] = null; return q; }
  onBlock(x, y, z, a, b) { if (!isBox(a) || isBox(b)) return; const k = pkey(x, y, z), s = this.boxes.get(k); if (!s) return; this.boxes.delete(k); const o = offset(a); for (const i of s) if (i) this.g.pickups.drop(i.id, i.n, x + o[0] + 0.5 + (Math.random() - 0.5) * 0.6, y + o[1] + 0.5, z + o[2] + 0.5 + (Math.random() - 0.5) * 0.6); }
  serialize() { return [...this.boxes].filter(([, s]) => s.some(Boolean)).map(([k, s]) => [k, s.map((i) => (i ? [i.id, i.n] : 0))]); }
  deserialize(d) { this.boxes = new Map((d || []).map(([k, s]) => [k, Array.from({ length: ROOM }, (_, i) => (s[i] && BLOCKS[s[i][0]] ? { id: s[i][0], n: s[i][1] } : null))])); }
}
