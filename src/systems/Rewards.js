// Récompenses du carnet : des paliers (part du carnet remplie) et une page complète par rubrique.
// Un palier donne un titre, et un plan ou un bloc introuvable ailleurs. Rien ne se perd : ce qui est gagné se réclame quand on veut.
import { B } from '../world/blocks.js';

/** at : part du carnet ; gift : [bloc, nombre]… ; plan : nom d'un plan de SPECIAL (build/Blueprints.js) */
export const RANKS = [
  { key: 'r0', at: 0.08, title: 'Curieux', gift: [['scroll', 1], ['coin', 10]] },
  { key: 'r1', at: 0.18, title: 'Promeneur', plan: 'Moulin' },
  { key: 'r2', at: 0.3, title: 'Éclaireur', gift: [['mosaic', 48], ['coin', 20]] },
  { key: 'r3', at: 0.45, title: 'Cartographe', plan: 'Phare', gift: [['scroll', 2]] },
  { key: 'r4', at: 0.6, title: 'Naturaliste', gift: [['gilded', 48], ['coin', 40]] },
  { key: 'r5', at: 0.8, title: 'Grand voyageur', plan: 'Colosse', gift: [['starlamp', 12]] },
  { key: 'r6', at: 1, title: 'Légende vivante', gift: [['starlamp', 32], ['ether', 16], ['coin', 100]] },
];
/** Rubrique du carnet complète */
export const PAGES = { Biomes: [['starlamp', 6], ['scroll', 2]], Lieux: [['gilded', 24], ['coin', 25]], Voyage: [['mosaic', 32], ['coin', 40]], Amis: [['hay', 24], ['starlamp', 4]], Ferme: [['sprinkler', 3], ['compost', 32]], Ennemis: [['essence', 40], ['ether_ore', 6]], 'Nuits rouges': [['turret', 2], ['essence', 30]] };

export class Rewards {
  constructor(game) { this.g = game; this.got = new Set(); this.title = null; }
  /** État de chaque récompense → [{ key, name, need, have, ready, got, title, gift, plan }] */
  list() {
    const { g } = this, l = g.discovery.entries, f = g.discovery.found, has = (q) => q.filter((e) => f[e[0]]).length, n = has(l), one = (o) => ({ ...o, got: this.got.has(o.key), ready: o.have >= o.need && !this.got.has(o.key) });
    const ranks = RANKS.map((r) => one({ ...r, name: r.title, need: Math.ceil(l.length * r.at), have: n })), pages = [...new Set(l.map((e) => e[2]))].filter((k) => PAGES[k]).map((k) => { const q = l.filter((e) => e[2] === k); return one({ key: 'p_' + k, name: 'Page ' + k, gift: PAGES[k], need: q.length, have: has(q) }); }); return [...ranks, ...pages];
  }
  get ready() { return this.list().filter((r) => r.ready).length; }
  claim(key) {
    const { g } = this, r = this.list().find((q) => q.key === key); if (!r?.ready) return false; this.got.add(key); if (r.title) this.title = r.title;
    if (g.mode !== 'creative') for (const [k, n] of r.gift || []) g.inv.give(B[k], n); g.audio.discover(); const p = g.player.pos; g.fx.confetti(p.x, p.y + 2, p.z, 60); g.inv.onChange(); return true;
  }
  /** Titres gagnés, dans l'ordre */
  get titles() { return RANKS.filter((r) => this.got.has(r.key)).map((r) => r.title); }
  plans(all) { return all.filter((p) => RANKS.some((r) => r.plan === p.name && this.got.has(r.key))); }
  serialize() { return { got: [...this.got], title: this.title }; }
  deserialize(d) { this.got = new Set(Array.isArray(d?.got) ? d.got : []); this.title = this.titles.includes(d?.title) ? d.title : null; }
}
