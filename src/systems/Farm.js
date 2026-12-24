// La ferme : labourer, semer, arroser, récolter ; seaux, compost, repas. L'élevage est dans Animals.js.
// Une culture = une plante dont le stade (0 à 3, mûre) est rangé dans le voxel : rien d'autre à sauvegarder que l'heure du dernier passage.
import { B, BLOCKS, REPLACE, SHAPE, T } from '../world/blocks.js';
import { CH, ON, V, chunkKey, pkey, unkey } from '../world/constants.js';

const TILL = ['grass', 'dirt', 'dry_grass', 'snow_grass'].map((k) => B[k]), STAGE = 62, REACH = 4; // secondes par stade en terre humide ; portée de l'eau
const some = (a, b) => a + (Math.random() * (b - a + 1) | 0);
export const CROPS = {
  [B.wheat_crop]: { seed: B.wheat_seeds, key: 'crop_wheat', name: 'Premier blé', give: () => [[B.wheat, some(2, 3)], [B.wheat_seeds, some(1, 2)]] },
  [B.carrot_crop]: { seed: B.carrot, key: 'crop_carrot', name: 'Premières carottes', give: () => [[B.carrot, some(2, 4)]] },
  [B.tomato_crop]: { seed: B.tomato, key: 'crop_tomato', name: 'Premières tomates', give: () => [[B.tomato, some(2, 4)]] },
  [B.pumpkin_crop]: { seed: B.pumpkin_seeds, key: 'crop_pumpkin', name: 'Première citrouille', give: () => [[B.pumpkin, 1], [B.pumpkin_seeds, some(1, 2)]] },
};
/** Ce que la mangeoire accepte */
export const FEED = [B.wheat, B.carrot, B.tomato, B.wheat_seeds, B.pumpkin_seeds];

export class Farm {
  constructor(game) { this.g = game; this.clock = 0; this.crops = new Set(); this.soil = new Set(); this.troughs = new Set(); this.sprinklers = new Set(); this.crows = new Set(); this.soaked = new Map(); this.seen = new Map(); this.t = 0; this.cool = 0; this.fed = 0; this.kinds = { [B.farmland]: this.soil, [B.trough]: this.troughs, [B.sprinkler]: this.sprinklers, [B.scarecrow]: this.crows }; for (const id in CROPS) this.kinds[id] = this.crops; }
  onChunk(c) {
    const { blocks } = c, k = chunkKey(c.cx, c.cz), away = Math.min(3600, this.clock - (this.seen.get(k) ?? this.clock));
    for (let i = 0; i < blocks.length; i++) { const set = this.kinds[blocks[i] & 255]; if (!set) continue; const x = c.cx * 16 + (i & 15), y = i >> 8, z = c.cz * 16 + (i >> 4 & 15), p = pkey(x, y, z); set.add(p); if (set === this.crops && away > 20 && (blocks[i] >> 8 & 3) < 3) this.late(p, away); }
  }
  /** Rattrape la pousse pendant que la zone était déchargée */
  late(p, away) { const n = Math.floor(away / (STAGE * 1.6) * (0.6 + Math.random() * 0.8)); if (n > 0) (this.todo ??= []).push([p, n]); }
  onBlock(x, y, z, a, b) {
    const p = pkey(x, y, z), ia = a & 255, ib = b & 255; if (ia !== ib) { this.kinds[ia]?.delete(p); this.kinds[ib]?.add(p); }
    if (SHAPE[ib] === 1 && this.g.world.id(x, y - 1, z) === B.farmland) this.g.world.set(x, y - 1, z, B.dirt); // un bloc posé dessus tasse la terre
  }
  /** Coller un plan hors du mode créatif : on plante de jeunes pousses, on paie en graines et en terre */
  plain(v) { const id = v & 255; return BLOCKS[id].crop ? id : id === B.trough ? v & 0xffff0fff : v; }
  cost(id) { return CROPS[id]?.seed || (id === B.farmland ? B.dirt : id); }
  ripe(v) { return BLOCKS[v & 255].crop && (v >> 8 & 3) === 3; }
  /** Butin d'une culture ou d'une herbe cassée ; null : règle habituelle */
  yields(v) { const id = v & 255, C = CROPS[id]; if (C) return this.ripe(v) ? C.give() : [[C.seed, 1]]; if (id === B.farmland) return [[B.dirt, 1]]; if (id === B.tallgrass || id === B.dry_tall) return Math.random() < 0.22 ? [[Math.random() < 0.85 ? B.wheat_seeds : B.pumpkin_seeds, 1]] : []; return null; }

  // — Gestes
  /** Clic droit avec un objet de ferme. Retourne true si l'objet a servi (ou n'a rien d'autre à faire) */
  hold(id, r1, dt) {
    const { g } = this, b = BLOCKS[id], k = b.key; if (!r1 && (this.cool > 0 || !(k === 'hoe' || b.sows))) return k === 'hoe' || !!b.sows || (b.cat === 'travel' && !b.eat); const h = g.player.target(5, true), at = h && BLOCKS[h.v & 255];
    if (r1) this.cool = 0.22; else this.cool = 0.1;
    if (b.cat === 'travel' && !b.eat) { if (r1) g.travel.use(id); return true; }
    if (k === 'hoe') { if (h && at.crop && this.ripe(h.v)) this.harvest(h.x, h.y, h.z); else this.till(h, r1); return true; }
    if (k === 'bucket') { this.draw(); return true; }
    if (k === 'bucket_water') { this.pour(h); return true; }
    if (k === 'compost') { this.enrich(h); return true; }
    if (k === 'egg') { if (h) this.hatch(h); return true; }
    if (b.sows) { const y = h && (h.v & 255) === B.farmland ? h.y : h && at.crop ? -1 : null; if (y > 0) { this.sow(id, h.x, y, h.z); return true; } if (r1 && h && TILL.includes(h.v & 255) && !(b.eat && this.hungry())) { g.tools.hint('Labourez d’abord la terre avec la houe'); return true; } }
    if (b.eat && r1) { this.eat(id); return true; } return !!b.sows;
  }
  till(h, say) {
    const { g } = this, w = g.world; if (!h) return; if (!TILL.includes(h.v & 255)) { if (say && (h.v & 255) !== B.farmland) g.tools.hint('La houe laboure l’herbe et la terre'); return; } const up = w.get(h.x, h.y + 1, h.z); if ((up & 255) === B.water || (!REPLACE[up & 255] && !BLOCKS[up & 255].plant)) return;
    g.history.record('Labour', () => { if (up & 255) { w.set(h.x, h.y + 1, h.z, 0); g.fx.burst(h.x, h.y + 1, h.z, up, 6); const l = this.yields(up); if (l && g.mode !== 'creative') for (const [id, n] of l) g.pickups.drop(id, n, h.x + 0.5, h.y + 1.3, h.z + 0.5); } w.set(h.x, h.y, h.z, V(B.farmland, this.humid(h.x, h.y, h.z) ? ON : 0)); });
    g.fx.burst(h.x, h.y + 0.75, h.z, B.dirt, 12, 0.9); g.audio.break('dirt', h.x + 0.5, h.y + 1, h.z + 0.5, 0.6); g.hand.hit(); this.cool = 0.2;
  }
  sow(id, x, y, z) {
    const { g } = this, w = g.world, up = w.get(x, y + 1, z) & 255; if (y + 1 >= CH || (up && !REPLACE[up]) || up === B.water) return; if (!g.inv.take(id, 1)) return;
    g.history.record('Semis', () => { g.history.item(id, -1); w.set(x, y + 1, z, B[BLOCKS[id].sows]); }); g.fx.dust(x + 0.5, y + 1, z + 0.5, B.dirt, 4, 0.8); g.audio.place('grass', x + 0.5, y + 1, z + 0.5, 0.7); g.hand.hit(); g.stats.sown = (g.stats.sown || 0) + 1; if (!((w.get(x, y, z) >> 8) & ON)) g.tools.hint('Terre sèche : approchez de l’eau, ou versez un seau pour que ça pousse vite');
  }
  /** Récolte ; sur la terre labourée, replante aussitôt avec une graine du butin */
  harvest(x, y, z) {
    const { g } = this, w = g.world, v = w.get(x, y, z), id = v & 255, C = CROPS[id]; if (!C || !this.ripe(v)) return; const got = C.give(), farm = w.id(x, y - 1, z) === B.farmland, again = farm && got.find((q) => q[0] === C.seed); if (again) again[1]--;
    w.set(x, y, z, again ? id : 0); for (const [i, n] of got) if (n > 0) { if (g.mode === 'creative') continue; g.pickups.drop(i, n, x + 0.5, y + 0.5, z + 0.5); } g.fx.burst(x, y, z, v, 14); for (const [i, n] of got) if (n > 0) g.fx.fly(x, y, z, i);
    g.audio.break('leaves', x + 0.5, y + 0.5, z + 0.5, 0.8); g.audio.pickup(); g.discovery.find(C.key, C.name, 'Tout droit du potager'); g.stats.crops = (g.stats.crops || 0) + 1;
  }
  /** Première case d'eau sur le regard, avant tout obstacle */
  waterAhead(max = 5) { const { g } = this, w = g.world, e = g.player.eye, d = g.player.forward, wall = g.player.target(max, true)?.t ?? max; for (let t = 0.1; t < Math.min(max, wall + 0.02); t += 0.05) { const x = Math.floor(e.x + d[0] * t), y = Math.floor(e.y + d[1] * t), z = Math.floor(e.z + d[2] * t), v = w.get(x, y, z); if ((v & 255) === B.water) return { x, y, z, v, t }; } return null; }
  draw() {
    const { g } = this, h = this.waterAhead(); if (!h) return g.tools.hint('Visez de l’eau pour remplir le seau'); let { x, y, z, v } = h;
    if (v >> 8) { let best = null; for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) if (g.world.get(x + a, y, z + c) === B.water) best = [x + a, z + c]; if (!best) return g.tools.hint('Ici l’eau ne fait que couler : puisez à la source'); [x, z] = best; }
    g.history.record('Seau', () => { g.world.set(x, y, z, 0); }); g.inv.swap(B.bucket, B.bucket_water); g.fx.splash(x + 0.5, y + 0.9, z + 0.5, 12); g.audio.pour(true, x, y, z); g.hand.hit(); g.stats.buckets = (g.stats.buckets || 0) + 1;
  }
  pour(h) {
    const { g } = this, w = g.world; if (!h) return; const id = h.v & 255, soil = id === B.farmland ? h.y : BLOCKS[id].crop && w.id(h.x, h.y - 1, h.z) === B.farmland ? h.y - 1 : -1;
    if (soil > 0) { for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) if (w.id(h.x + a, soil, h.z + c) === B.farmland) { this.soaked.set(pkey(h.x + a, soil, h.z + c), this.clock + 420); w.set(h.x + a, soil, h.z + c, V(B.farmland, ON)); g.fx.splash(h.x + a + 0.5, soil + 1, h.z + c + 0.5, 4); } } else {
      const on = REPLACE[id] || BLOCKS[id].plant, [x, y, z] = on ? [h.x, h.y, h.z] : [h.x + h.n[0], h.y + h.n[1], h.z + h.n[2]], c = w.get(x, y, z); if (y < 1 || y >= CH || (!REPLACE[c & 255] && !BLOCKS[c & 255].plant)) return g.ui.toast('Pas de place pour l’eau ici', 'warn'); if (c === B.water) return;
      g.history.record('Eau', () => { w.set(x, y, z, B.water); }); g.fx.splash(x + 0.5, y + 0.8, z + 0.5, 16);
    }
    g.inv.swap(B.bucket_water, B.bucket); g.audio.pour(false, h.x, h.y, h.z); g.hand.hit();
  }
  enrich(h) {
    const { g } = this, w = g.world; if (!h) return; const id = h.v & 255, puff = (x, y, z) => { for (let i = 0; i < 9; i++) g.fx.spawn({ x: x + Math.random(), y: y + Math.random() * 0.7, z: z + Math.random(), vy: 0.7 + Math.random(), tile: T(i & 1 ? 'c_lime' : 'petal_yellow'), glow: 0.5, g: -0.3, drag: 1.5, life: 0.9, size: 0.07, hit: false }); };
    if (BLOCKS[id].crop) { const s = h.v >> 8 & 3; if (s === 3) return g.tools.hint('Cette culture est mûre : clic droit pour récolter'); if (!g.inv.take(B.compost, 1)) return; w.set(h.x, h.y, h.z, V(id, s + 1)); puff(h.x, h.y, h.z); } else if (id === B.grass || id === B.dry_grass) {
      if (!g.inv.take(B.compost, 1)) return; g.history.record('Fleurs', () => { for (let i = 0; i < 18; i++) { const x = h.x + some(-3, 3), z = h.z + some(-3, 3); for (let y = h.y + 2; y >= h.y - 2; y--) if ([B.grass, B.dry_grass].includes(w.id(x, y, z)) && !w.id(x, y + 1, z)) { w.set(x, y + 1, z, Math.random() < 0.5 ? (w.id(x, y, z) === B.grass ? B.tallgrass : B.dry_tall) : B[['flower_red', 'flower_yellow', 'flower_blue', 'lavender'][some(0, 3)]]); puff(x, y + 1, z); break; } } });
    } else return; g.audio.place('leaves', h.x, h.y, h.z); g.audio.ui('ok'); g.hand.hit();
  }
  hatch(h) { const { g } = this; if (!g.inv.take(B.egg, 1)) return; const p = h.point; for (let i = 0; i < 12; i++) g.fx.spawn({ x: p.x, y: p.y + 0.1, z: p.z, vx: Math.random() * 4 - 2, vy: 1 + Math.random() * 2.5, vz: Math.random() * 4 - 2, tile: T(i % 4 ? 'egg' : 'petal_yellow'), life: 0.6, size: 0.07 }); g.audio.break('glass', p.x, p.y, p.z, 0.4); g.hand.hit(); if (Math.random() < 0.34 && h.n[1] > 0) { const a = g.animals.spawn('chicken', p.x, p.y + 0.02, p.z, { age: 0.05, tame: true }); g.fx.hearts(a.pos.x, a.pos.y + 0.4, a.pos.z, 4); } }
  hungry(id) { const c = this.g.combat, buff = BLOCKS[id]?.buff; return (c.on ? c.hp < c.max : this.fed < 20) || (!!buff && this.g.buffs.wants(buff)); }
  eat(id) {
    const { g } = this, b = BLOCKS[id], c = g.combat, p = g.player; if (this.chew > 0) return; if (b.buff ? !this.hungry(id) : c.on && c.hp >= c.max && this.fed > 60) return g.tools.hint('Vous n’avez plus faim'); this.chew = 0.75; g.hand.eat(b.key.startsWith('bucket') ? 0.9 : 0.75);
    const done = () => { if (b.back) g.inv.swap(id, B[b.back]); else if (!g.inv.take(id, 1)) return; if (c.on) c.heal(b.eat); if (b.buff) g.buffs.eat(b.buff); this.fed = Math.min(240, this.fed + b.eat * 15); g.audio.heal(); if (b.key === 'bread') g.discovery.find('bread', 'Pain maison', 'Rien de tel après une nuit dehors'); if (b.key === 'bucket_milk') g.discovery.find('milk', 'Lait frais', 'Il faut remercier la vache'); const f = p.forward; g.fx.hearts(p.pos.x + f[0], p.pos.y + 1.1, p.pos.z + f[2], 3); }; this.meal = { t: 0.7, id, done };
  }
  fill(x, y, z, v) {
    const { g } = this, id = g.tools.build ? g.inv.heldId : 0, m = v >> 8, n = m >> 4 & 3; if (!FEED.includes(id)) return g.ui.toast(n ? 'Mangeoire garnie : vos animaux viendront se servir' : 'Mangeoire vide : revenez avec du blé, des graines ou des légumes'); if (n === 3) return g.ui.toast('La mangeoire est pleine'); if (!g.inv.take(id, 1)) return;
    g.world.set(x, y, z, V(v & 255, (m & 15) | (n + 1) << 4)); g.audio.place('grass', x, y, z); g.fx.burst(x, y + 0.4, z, B.hay, 5);
  }

  /** Ce que ferait un clic droit, pour l'aide à l'écran */
  label(id, h, beast) {
    const b = BLOCKS[id], k = b?.key, at = h && BLOCKS[h.v & 255]; if (beast) { const K = beast.K; return k === 'shears' && beast.kind === 'sheep' && !(beast.shorn > 0) ? 'Tondre' : k === 'bucket' && beast.kind === 'cow' ? 'Traire' : K.eats.includes(id) ? 'Nourrir' : K.ride && beast.tame && beast.age >= 1 ? 'Monter' : 'Caresser'; }
    if (h && this.ripe(h.v)) return 'Récolter'; if (at?.key === 'trough' && FEED.includes(id)) return 'Remplir la mangeoire'; if (!b?.item) return ''; if (b.cat === 'travel' && !b.eat) return this.g.travel.label(k); if (k === 'hoe') return 'Labourer'; if (k === 'bucket') return this.waterAhead() ? 'Puiser' : 'Visez de l’eau'; if (k === 'bucket_water') return at && (at.key === 'farmland' || at.crop) ? 'Arroser' : 'Verser'; if (k === 'compost') return 'Enrichir'; if (k === 'egg') return 'Lancer'; if (k === 'shears') return ''; if (b.sows && at && (at.key === 'farmland' || at.crop)) return 'Semer'; return k === 'bucket_milk' ? 'Boire' : b.eat ? 'Manger' : b.sows ? 'À semer en terre labourée' : '';
  }

  // — Croissance
  humid(x, y, z) {
    const w = this.g.world, wx = this.g.weather; if (this.soaked.get(pkey(x, y, z)) > this.clock) return true; if (wx.wet > 0.4 && wx.kind !== 'snow' && w.getLight(x, y + 1, z) >> 4 > 13) return true;
    for (let r = 1; r <= REACH; r++) for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) if (Math.max(Math.abs(a), Math.abs(c)) === r) for (let q = 0; q < 2; q++) if (w.id(x + a, y + q, z + c) === B.water) return true;
    for (const p of this.sprinklers) { const [a, b, c] = unkey(p); if (Math.abs(a - x) <= 4 && Math.abs(c - z) <= 4 && Math.abs(b - 1 - y) <= 1) return true; } return false;
  }
  grow(p) { const w = this.g.world, [x, y, z] = unkey(p), v = w.get(x, y, z), s = v >> 8 & 3; if (!BLOCKS[v & 255]?.crop || s > 2) return false; w.set(x, y, z, V(v & 255, s + 1)); return true; }
  update(dt) {
    const { g } = this, w = g.world; this.clock += dt; this.cool -= dt; this.fed = Math.max(0, this.fed - dt); this.chew = Math.max(0, (this.chew || 0) - dt); if (this.fed > 0 && g.combat.alive && g.combat.hp < g.combat.max) g.combat.hp = Math.min(g.combat.max, g.combat.hp + dt * 0.3);
    if (this.meal) { const m = this.meal, p = g.player, f = p.forward; m.t -= dt; if ((m.c = (m.c || 0) - dt) <= 0) { m.c = 0.16; g.audio.crunch(); const b = p.eye; for (let i = 0; i < 3; i++) g.fx.spawn({ x: b.x + f[0] * 0.5, y: b.y - 0.25, z: b.z + f[2] * 0.5, vx: Math.random() * 2 - 1, vy: 0.8, vz: Math.random() * 2 - 1, tile: BLOCKS[m.id].tiles[0], life: 0.4, size: 0.05 }); } if (m.t <= 0) { this.meal = null; m.done(); } }
    if (this.todo) { const l = this.todo; this.todo = null; for (const [p, n] of l) for (let i = 0; i < n; i++) this.grow(p); }
    for (const p of this.sprinklers) { const [x, y, z] = unkey(p); if (Math.abs(x - g.player.pos.x) + Math.abs(z - g.player.pos.z) > 40 || Math.random() > dt * 44 * g.fx.quality) continue; const a = this.clock * 2.4 + (Math.random() < 0.5 ? 0 : Math.PI), q = 1.5 + Math.random() * 3; g.fx.spawn({ x: x + 0.5 + Math.cos(a) * 0.3, y: y + 0.85, z: z + 0.5 + Math.sin(a) * 0.3, vx: Math.cos(a) * q, vy: 2.6, vz: Math.sin(a) * q, tile: T('liquid_water'), glow: 0.15, g: 9, drag: 0.3, life: 0.9, size: 0.055 }); }
    if ((this.t -= dt) > 0) return; this.t = 1;
    for (const p of this.soil) { const [x, y, z] = unkey(p); if (!w.isLoaded(x, z)) { this.soil.delete(p); continue; } if (Math.random() > 0.25) continue; const v = w.get(x, y, z), wet = this.humid(x, y, z); if (wet !== !!((v >> 8) & ON)) w.set(x, y, z, V(B.farmland, wet ? ON : 0)); }
    for (const p of this.crops) {
      const [x, y, z] = unkey(p); if (!w.isLoaded(x, z)) { this.crops.delete(p); continue; } this.seen.set(chunkKey(x >> 4, z >> 4), this.clock); const v = w.get(x, y, z); if ((v >> 8 & 3) > 2) continue; const u = w.get(x, y - 1, z), wet = (u & 255) === B.farmland && (u >> 8) & ON, l = w.getLight(x, y, z), lit = Math.max((l >> 4) / 15 * Math.max(0.25, g.sky.day), (l & 15) / 15) > 0.45;
      let k = (wet ? 1 : 0.3) * (lit ? 1 : 0.35); for (const q of this.crows) { const [a, , c] = unkey(q); if (Math.abs(a - x) < 8 && Math.abs(c - z) < 8) { k *= 1.35; break; } } if (Math.random() < k / STAGE && this.grow(p) && g.fx.quality > 0.5) g.fx.sparks(x + 0.5, y + 0.4, z + 0.5, T('c_lime'), 3, 0.5, 0.6);
    }
    for (const s of [this.troughs, this.sprinklers, this.crows]) for (const p of s) { const [x, , z] = unkey(p); if (!w.isLoaded(x, z)) s.delete(p); } for (const [p, t] of this.soaked) if (t < this.clock) this.soaked.delete(p);
  }
  serialize() { return { clock: this.clock, seen: [...this.seen], soaked: [...this.soaked], fed: this.fed }; }
  deserialize(d) { if (!d) return; this.clock = d.clock || 0; this.seen = new Map(d.seen || []); this.soaked = new Map(d.soaked || []); this.fed = d.fed || 0; }
}
