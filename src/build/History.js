// Annuler / refaire. Toute écriture dans le monde effectuée pendant record() est capturée,
// y compris les conséquences différées (sable qui tombe, explosions en chaîne) via la même action.
import { sameBlock } from '../world/blocks.js';

const MAX = 120;
export class History {
  constructor(game) { this.g = game; this.done = []; this.undone = []; this.cur = null; }
  attach(world) { world.listeners.push((x, y, z, a, b) => { if (this.cur) this.cur.ch.push(x, y, z, a, b); }); }
  record(label, fn, action) {
    const prev = this.cur, a = action || { label, ch: [], items: new Map(), live: true };
    this.cur = a; try { fn(a); } finally { this.cur = prev; }
    if (a.ch.length && a.live && !a.pushed) { a.pushed = true; this.done.push(a); if (this.done.length > MAX) this.done.shift(); this.undone.length = 0; }
    return a;
  }
  item(id, n) { this.itemSub(id, n * 64); }
  itemSub(id, n) { if (this.cur && id) this.cur.items.set(id, (this.cur.items.get(id) || 0) + n); } // + gagné, − dépensé
  apply(a, dir) {
    const { world: w, inv } = this.g;
    if (!inv.infinite) {
      const delta = [...a.items].map(([id, n]) => [id, n * dir]);
      if (delta.some(([id, d]) => d < 0 && inv.subs(id) < -d)) { this.g.ui.toast('Ressources insuffisantes pour cette action', 'warn'); return false; }
      for (const [id, d] of delta) if (d < 0) inv.takeSub(id, -d); else inv.addSub(id, d);
    }
    const c = a.ch, n = c.length / 5, small = n < 200;
    for (let k = 0; k < n; k++) {
      const i = (dir < 0 ? n - 1 - k : k) * 5, x = c[i], y = c[i + 1], z = c[i + 2], from = c[i + (dir < 0 ? 4 : 3)], to = c[i + (dir < 0 ? 3 : 4)];
      if (w.isLoaded(x, z) && !sameBlock(w.get(x, y, z), from)) continue;
      w.set(x, y, z, to);
      if (small) { if (to & 255) this.g.fx.place(x, y, z, to, k * 0.004); else this.g.fx.vanish(x, y, z, from, k * 0.004); }
    }
    this.g.audio.undo(dir > 0); return true;
  }
  undo() { const a = this.done.pop(); if (!a) return this.g.ui.toast('Rien à annuler'); a.live = false; if (this.apply(a, -1)) { this.undone.push(a); this.g.ui.toast('Annulé : ' + a.label); } else this.done.push(a); }
  redo() { const a = this.undone.pop(); if (!a) return this.g.ui.toast('Rien à refaire'); a.live = true; if (this.apply(a, 1)) { this.done.push(a); this.g.ui.toast('Refait : ' + a.label); } else this.undone.push(a); }
}
