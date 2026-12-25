// Inventaire : barre rapide créative (illimitée) + sac d'exploration (36 cases, piles de 99).
import { B, BLOCKS } from '../world/blocks.js';

export const STACK = 99;
const DEFAULT_BAR = ['planks_oak', 'stone_bricks', 'glass', 'bricks', 'stairs_oak', 'lamp', 'door', 'tnt', 'hearth'];

export class Inventory {
  constructor(game) { this.g = game; this.creative = DEFAULT_BAR.map((k) => B[k]); this.slots = Array(36).fill(null); this.sel = 0; this.used = new Map(); this.onChange = () => {}; } // used : mini-voxels (1/64) déjà pris sur le bloc entamé
  get infinite() { return this.g.mode === 'creative'; }
  bar(i) { if (this.infinite) return this.creative[i] ? { id: this.creative[i], n: Infinity } : null; return this.slots[i]; }
  get heldId() { return this.bar(this.sel)?.id || 0; }
  get placeId() { const id = this.heldId; return BLOCKS[id]?.item ? 0 : id; } // ce qui peut se poser dans le monde
  select(i) { this.sel = (i + 9) % 9; this.onChange(); }
  subs(id) { // mini-voxels disponibles
    if (this.infinite) return Infinity; let n = 0; for (const s of this.slots) if (s?.id === id) n += s.n; if (!n) this.used.delete(id); return n * 64 - (this.used.get(id) || 0);
  }
  count(id) { return this.infinite ? Infinity : this.subs(id) >> 6; } // blocs entiers
  takeSub(id, n) { if (this.infinite) return true; if (this.subs(id) < n) return false; const u = (this.used.get(id) || 0) + n; if (u >> 6) this.drain(id, u >> 6); this.mark(id, u & 63); return true; }
  addSub(id, n) { // retourne le nombre de blocs qui n'ont pas pu entrer
    if (this.infinite || !id) return 0; this.subs(id); const u = (this.used.get(id) || 0) - n; if (u >= 0) { this.mark(id, u); return 0; }
    const k = Math.ceil(-u / 64), rest = this.add(id, k); this.mark(id, rest ? 0 : u + k * 64); return rest;
  }
  mark(id, u) { if (u) this.used.set(id, u); else this.used.delete(id); this.onChange(); }
  add(id, n = 1) { // retourne la quantité qui n'a pas pu entrer
    if (this.infinite || !id) return 0;
    for (const s of this.slots) if (s?.id === id && s.n < STACK) { const k = Math.min(n, STACK - s.n); s.n += k; n -= k; if (!n) break; }
    for (let i = 0; i < 36 && n > 0; i++) if (!this.slots[i]) { const k = Math.min(n, STACK); this.slots[i] = { id, n: k }; n -= k; }
    this.onChange(); return n;
  }
  take(id, n = 1) {
    if (this.infinite) return true; if (this.count(id) < n) return false; this.drain(id, n); return true;
  }
  drain(id, n) {
    const h = this.slots[this.sel], order = h?.id === id ? [this.sel] : []; for (let i = 35; i >= 0; i--) order.push(i);
    for (const i of order) { const s = this.slots[i]; if (s?.id !== id) continue; const k = Math.min(n, s.n); s.n -= k; n -= k; if (!s.n) this.slots[i] = null; if (!n) break; }
    this.onChange();
  }
  /** Remplace un objet tenu par un autre (seau vide ↔ plein) */
  swap(from, to) { if (this.infinite) { this.creative[this.sel] = to; this.onChange(); return; } const s = this.slots[this.sel]; if (s?.id === from && s.n === 1) { this.slots[this.sel] = { id: to, n: 1 }; this.onChange(); return; } this.take(from, 1); this.give(to, 1); }
  /** Ajoute au sac, ou dépose au sol si tout est plein */
  give(id, n = 1) { const rest = this.add(id, n), p = this.g.player; if (rest) this.g.pickups.drop(id, rest, p.pos.x, p.pos.y + 1, p.pos.z); return n - rest; }
  pick(id) { // clic molette
    if (this.infinite) { const i = this.creative.indexOf(id); if (i >= 0) this.select(i); else { this.creative[this.sel] = id; this.onChange(); } return; }
    const i = this.slots.findIndex((s) => s?.id === id); if (i < 0) return; if (i < 9) this.select(i); else { [this.slots[i], this.slots[this.sel]] = [this.slots[this.sel], this.slots[i]]; this.onChange(); }
  }
  serialize() { return { creative: this.creative, slots: this.slots, sel: this.sel, used: [...this.used] }; }
  deserialize(d) { if (!d) return; const ok = (id) => !!BLOCKS[id]; this.creative = d.creative.map((i) => (ok(i) ? i : 0)); this.slots = Array.from({ length: 36 }, (_, i) => (d.slots[i] && ok(d.slots[i].id) ? d.slots[i] : null)); this.sel = d.sel | 0; this.used = new Map((d.used || []).filter(([i, n]) => ok(i) && n > 0 && n < 64)); }
}

// Ce que rapporte un bloc cassé en exploration
const DROPS = { grass: 'dirt', snow_grass: 'dirt', dry_grass: 'dirt', stone: 'cobble', tallgrass: null, dry_tall: null, dead_bush: null, chest: 'crate' };
export const dropOf = (id) => { const k = BLOCKS[id].key; return k in DROPS ? (DROPS[k] ? B[DROPS[k]] : 0) : id === B.water ? 0 : id; };

// Atelier : [résultat, quantité, { ingrédient: n }]
export const RECIPES = [
  ['hoe', 1, { planks_oak: 2, cobble: 2 }], ['bucket', 1, { metal: 2 }], ['shears', 1, { metal: 1 }], ['bread', 1, { wheat: 3 }], ['pie', 1, { pumpkin: 1, wheat: 2, egg: 1 }], ['pumpkin_seeds', 3, { pumpkin: 1 }], ['hay', 2, { wheat: 6 }], ['wheat', 3, { hay: 1 }], ...['leaves_oak', 'leaves_birch', 'leaves_pine', 'leaves_autumn', 'leaves_cherry'].map((k) => ['compost', 1, { [k]: 4 }]),
  ['fish_grilled', 1, { fish: 1, coal_ore: 1 }], ['soup', 1, { mushroom: 2, carrot: 1 }], ['salad', 1, { tomato: 2, carrot: 1 }], ['omelette', 1, { egg: 2, mushroom: 1 }], ['stew', 1, { fish_grilled: 1, tomato: 1, carrot: 1, bread: 1 }],
  ...['planks_oak', 'planks_birch', 'planks_dark'].flatMap((k) => [['bed', 1, { [k]: 3, c_white: 3 }], ['boat', 1, { [k]: 8 }]]), ['rod', 1, { planks_oak: 3, metal: 1 }], ['rune', 2, { crystal: 1, slate: 2 }], ['ether', 1, { ether_ore: 2 }],
  ['trough', 1, { planks_oak: 5 }], ['gate', 1, { planks_oak: 3 }], ['sprinkler', 1, { metal: 2, crystal_small: 1 }], ['scarecrow', 1, { pumpkin: 1, hay: 1, planks_oak: 2 }],
  ['planks_oak', 4, { log_oak: 1 }], ['planks_birch', 4, { log_birch: 1 }], ['planks_dark', 4, { log_pine: 1 }], ['torch', 4, { coal_ore: 1, planks_oak: 1 }],
  ['glass', 2, { sand: 2 }], ['stone_bricks', 4, { cobble: 4 }], ['stone', 1, { cobble: 1 }], ['bricks', 4, { dirt: 2, cobble: 2 }], ['metal', 1, { iron_ore: 1 }], ['gold', 1, { gold_ore: 1 }], ['sandstone', 2, { sand: 4 }],
  ['marble', 2, { stone: 1, sand: 1 }], ['slate', 2, { cobble: 2, coal_ore: 1 }], ['lamp', 1, { crystal: 1, planks_oak: 1 }], ['slab_oak', 2, { planks_oak: 1 }], ['slab_stone', 2, { stone_bricks: 1 }], ['slab_brick', 2, { bricks: 1 }], ['slab_marble', 2, { marble: 1 }],
  ['stairs_oak', 2, { planks_oak: 2 }], ['stairs_stone', 2, { stone_bricks: 2 }], ['stairs_brick', 2, { bricks: 2 }], ['fence', 3, { planks_oak: 2 }], ['fence_metal', 3, { metal: 1 }], ['ladder', 3, { planks_oak: 2 }], ['door', 1, { planks_oak: 3 }], ['door_metal', 1, { metal: 2 }],
  ['c_white', 4, { sand: 2, dirt: 2 }], ['c_red', 2, { c_white: 2, flower_red: 1 }], ['c_yellow', 2, { c_white: 2, flower_yellow: 1 }], ['c_blue', 2, { c_white: 2, flower_blue: 1 }], ['c_purple', 2, { c_white: 2, lavender: 1 }], ['c_black', 2, { c_white: 2, coal_ore: 1 }], ['c_gray', 2, { c_white: 2, cobble: 1 }], ['c_orange', 2, { c_red: 1, c_yellow: 1 }], ['c_pink', 2, { c_red: 1, c_white: 1 }], ['c_green', 2, { c_white: 2, cactus: 1 }], ['c_lime', 2, { c_yellow: 1, leaves_oak: 1 }], ['c_cyan', 2, { c_blue: 1, c_white: 1 }],
  ...['planks_oak', 'planks_birch', 'planks_dark'].map((k) => ['crate', 1, { [k]: 6 }]), ['hearth', 1, { cobble: 8, torch: 2 }], ['arrow', 8, { planks_oak: 1, cobble: 1 }], ['potion', 1, { gel: 2, flower_red: 1 }], ['potion', 1, { gel: 2, mushroom: 1 }], ['spikes', 3, { metal: 1, cobble: 1 }], ['turret', 1, { metal: 2, planks_oak: 4, essence: 5 }],
  ['lever', 1, { planks_oak: 1, cobble: 1 }], ['button', 1, { cobble: 1 }], ['plate', 1, { iron_ore: 1 }], ['cable', 6, { iron_ore: 1 }], ['inverter', 1, { cable: 1, cobble: 2 }], ['clock', 1, { cable: 2, gold_ore: 1 }], ['slamp', 1, { glass: 1, crystal_small: 1 }], ['sensor', 1, { glass: 1, crystal_small: 1, cable: 1 }],
  ['dart', 1, { metal: 2, cobble: 3, cable: 1 }], ['tnt', 2, { sand: 2, coal_ore: 2 }], ['mega_tnt', 1, { tnt: 5 }], ['firework', 2, { coal_ore: 1, flower_red: 1 }], ['platform', 2, { metal: 1, planks_oak: 1 }], ['stop', 1, { metal: 1 }], ['note', 1, { planks_dark: 3 }], ['phantom', 2, { crystal: 1, glass: 1 }], ['trampoline', 1, { leaves_mush: 2, planks_oak: 2 }], ['trampoline', 1, { c_pink: 1, c_blue: 1, planks_oak: 1 }], ['fan', 1, { metal: 1, cable: 1 }],
].map(([k, n, req]) => ({ id: B[k], n, req: Object.entries(req).map(([a, q]) => [B[a], q]) }));

// Rayons de l'atelier. Une recette va au premier rayon qui cite son résultat, sinon à celui de sa catégorie de bloc
export const RECIPE_GROUPS = [
  ['base', 'Essentiel', 'planks_oak planks_birch planks_dark torch crate metal gold glass stone ladder'], ['tool', 'Outils', 'hoe bucket shears rod sprinkler boat'],
  ['war', 'Aventure', 'hearth arrow potion spikes turret dart tnt mega_tnt'], ['food', 'Cuisine', 'bread pie fish_grilled soup salad omelette stew'],
  ['build', 'Construction', '', ['build', 'nature']], ['farm', 'Ferme', 'compost wheat hay', ['farm']], ['color', 'Couleurs', '', ['color']], ['mech', 'Mécanismes', '', ['mech', 'travel']],
].map(([key, name, ids, cats = []]) => ({ key, name, ids: ids.split(' ').filter(Boolean).map((k) => B[k]), cats }));
for (const r of RECIPES) { const own = RECIPE_GROUPS.findIndex((q) => q.ids.includes(r.id)), i = own < 0 ? Math.max(0, RECIPE_GROUPS.findIndex((q) => q.cats.includes(BLOCKS[r.id].cat))) : own; r.group = RECIPE_GROUPS[i].key; r.rank = i * 100 + (own < 0 ? 50 : RECIPE_GROUPS[i].ids.indexOf(r.id)); }
