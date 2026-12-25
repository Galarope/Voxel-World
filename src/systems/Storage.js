// Coffres : 27 cases, repérées par la position du bloc. Ceux qu'on pose sont vides, ceux qu'on trouve se remplissent à la première ouverture.
// Un coffre détruit laisse tomber son contenu.
import { B, BLOCKS, CATEGORIES } from '../world/blocks.js';
import { ON, SHIFT, V, offset, pkey, unkey } from '../world/constants.js';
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
  /** Range une liste de cases à partir de la case a : piles complétées, puis triées par catégorie */
  static sort(slots, a = 0) { const n = new Map(), rank = (id) => { const i = CATEGORIES.findIndex(([k]) => k === BLOCKS[id].cat); return (i < 0 ? 99 : i) * 1000 + id; }; for (let i = a; i < slots.length; i++) if (slots[i]) { n.set(slots[i].id, (n.get(slots[i].id) || 0) + slots[i].n); slots[i] = null; } let i = a; for (const id of [...n.keys()].sort((p, q) => rank(p) - rank(q))) for (let q = n.get(id); q > 0; q -= STACK) slots[i++] = { id, n: Math.min(q, STACK) }; }

  // — L'atelier et la forge puisent aussi dans les coffres à portée de main
  near(r = 8) { const { world: w, player: { pos: p } } = this.g, l = []; for (const [k, s] of this.boxes) { const [x, y, z] = unkey(k); if (Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y, z + 0.5 - p.z) < r && isBox(w.get(x, y, z)) && s.some(Boolean)) l.push(s); } return l; }
  /** → fonction id → quantité disponible, sac et coffres proches compris */
  tally() { const { inv } = this.g, m = new Map(); if (!inv.infinite) for (const l of this.near()) for (const s of l) if (s) m.set(s.id, (m.get(s.id) || 0) + s.n); return (id) => inv.count(id) + (m.get(id) || 0); }
  /** Dépense une liste [[id, n]…], le sac d'abord ; false si le compte n'y est pas */
  spend(list) { const { inv } = this.g; if (inv.infinite) return true; const have = this.tally(); if (list.some(([id, n]) => have(id) < n)) return false; for (let [id, n] of list) { const own = Math.min(n, inv.count(id)); if (own) inv.take(id, own); n -= own; for (const l of this.near()) for (let i = 0; i < l.length && n > 0; i++) if (l[i]?.id === id) { const k = Math.min(n, l[i].n); l[i].n -= k; n -= k; if (!l[i].n) l[i] = null; } } return true; }
  onBlock(x, y, z, a, b) { if (!isBox(a) || isBox(b)) return; const k = pkey(x, y, z), s = this.boxes.get(k); if (!s) return; this.boxes.delete(k); const o = offset(a); for (const i of s) if (i) this.g.pickups.drop(i.id, i.n, x + o[0] + 0.5 + (Math.random() - 0.5) * 0.6, y + o[1] + 0.5, z + o[2] + 0.5 + (Math.random() - 0.5) * 0.6); }
  serialize() { return [...this.boxes].filter(([, s]) => s.some(Boolean)).map(([k, s]) => [k, s.map((i) => (i ? [i.id, i.n] : 0))]); }
  deserialize(d) { this.boxes = new Map((d || []).map(([k, s]) => [k, Array.from({ length: ROOM }, (_, i) => (s[i] && BLOCKS[s[i][0]] ? { id: s[i][0], n: s[i][1] } : null))])); }
}
