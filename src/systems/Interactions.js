// Clic droit sur les objets interactifs + fusées, notes, coffres.
import { B, BLOCKS, T, matOf } from '../world/blocks.js';
import { ON, V, pkey } from '../world/constants.js';

const NOTE_COL = ['c_red', 'c_orange', 'c_yellow', 'c_lime', 'c_cyan', 'c_blue', 'c_purple', 'c_pink'].map(T);
const LOOT = [['planks_oak', 24], ['glass', 12], ['metal', 5], ['gold', 3], ['tnt', 4], ['firework', 6], ['crystal', 6], ['trampoline', 2], ['platform', 6], ['cable', 16], ['lever', 2], ['bricks', 24], ['marble', 20], ['c_pink', 16], ['c_cyan', 16], ['lamp', 5], ['stairs_brick', 12], ['fan', 2], ['note', 4], ['carrot', 5], ['tomato', 5], ['pumpkin_seeds', 4], ['bucket', 1], ['compost', 8]];

export class Interactions {
  constructor(game) { this.g = game; this.rockets = []; }
  use({ x, y, z, v }) {
    const { g } = this, w = g.world, k = BLOCKS[v & 255].key, m = v >> 8, on = !!(m & ON);
    if (k === 'door') { this.setDoor(x, m & 4 ? y - 1 : y, z, !on); } else if (k === 'lever') { w.set(x, y, z, V(v & 255, m ^ ON)); g.audio.click(!on, x, y, z); g.fx.sparks(x + 0.5, y + 0.5, z + 0.5, g.fx.fireTile, 3, 0.8, 0.3); } else if (k === 'button') { w.set(x, y, z, V(v & 255, m | ON)); g.signals.timers.set(pkey(x, y, z), 1); g.audio.click(true, x, y, z); } else if (k === 'clock') { const s = ((m & 3) + 1) & 3; w.set(x, y, z, V(v & 255, (m & ~3) | s)); g.ui.toast('Horloge : une impulsion toutes les ' + ['4 s', '2 s', '1 s', '0,5 s'][s]); g.audio.ui('tick'); } else if (k === 'tnt' || k === 'mega_tnt') g.explosions.ignite(x, y, z); else if (k === 'platform') g.platforms.launch(x, y, z); else if (k === 'stop') g.platforms.call(x, y, z); else if (k === 'note') { w.set(x, y, z, V(v & 255, (m & ~15) | ((m & 7) + 1) & 7)); this.note(x, y, z); } else if (k === 'firework') this.firework(x, y, z); else if (k === 'fan') { w.set(x, y, z, V(v & 255, m ^ ON)); g.audio.click(!on, x, y, z); } else if (k === 'chest') this.chest(x, y, z, v, on); else if (k === 'crate') g.storage.open(x, y, z); else if (k === 'hearth') g.base.use(x, y, z); else if (k === 'gate') { w.set(x, y, z, V(v & 255, m ^ ON)); g.audio.door(!on, x, y, z); } else if (k === 'trough') g.farm.fill(x, y, z, v); else if (BLOCKS[v & 255].crop) g.farm.harvest(x, y, z);
  }
  setDoor(x, y, z, on) { const { g } = this, w = g.world; for (const Y of [y, y + 1]) { const v = w.get(x, Y, z), m = v >> 8; if (BLOCKS[v & 255].orient === 'door' && !!(m & ON) !== on) w.set(x, Y, z, V(v & 255, m ^ ON)); } g.audio.door(on, x, y, z); }
  note(x, y, z) { const { g } = this, i = (g.world.get(x, y, z) >> 8) & 7; g.audio.note(i, matOf(g.world.get(x, y - 1, z)).snd, x, y, z); g.fx.spawn({ x: x + 0.5, y: y + 1.1, z: z + 0.5, vy: 2.2, vx: (Math.random() - 0.5), tile: NOTE_COL[i], glow: 0.6, g: 0, drag: 1.5, life: 1, size: 0.2, hit: false }); }
  firework(x, y, z) { const { g } = this; if (this.rockets.length > 40) return; this.rockets.push({ x: x + 0.5, y: y + 1.1, z: z + 0.5, vx: (Math.random() - 0.5) * 2.5, vz: (Math.random() - 0.5) * 2.5, vy: 17 + Math.random() * 5, t: 1.25 + Math.random() * 0.4 }); g.audio.rocket(x, y, z); g.stats.fw++; }
  chest(x, y, z, v, on) {
    const { g } = this; if (on) { if (g.mode === 'creative') g.ui.toast('Ce coffre est déjà vide'); else g.storage.open(x, y, z); return; } const adv = g.mode === 'adventure'; if (adv && g.foes.guarded(x, z)) { g.ui.toast('Ce coffre est gardé : battez d’abord ses gardiens', 'warn'); return; }
    g.world.set(x, y, z, V(v & 255, (v >> 8) | ON)); g.fx.confetti(x + 0.5, y + 0.9, z + 0.5, 70); g.audio.discover(); g.discovery.find('chest', 'Premier trésor', 'Il y en a d’autres, cachés dans le monde');
    if (g.mode !== 'creative') { const got = []; if (adv) for (const [k, n] of [['essence', 3 + (Math.random() * 4 | 0)], ['arrow', 8 + (Math.random() * 9 | 0)], ['potion', 1]]) if (g.inv.add(B[k], n) < n) got.push(`${n} × ${BLOCKS[B[k]].name}`); for (let i = 0; i < 3; i++) { const [k, n] = LOOT[(Math.random() * LOOT.length) | 0], q = Math.ceil(n * (0.5 + Math.random() * 0.5)); if (g.inv.add(B[k], q) < q) got.push(`${q} × ${BLOCKS[B[k]].name}`); } g.ui.toast(got.length ? 'Trouvé : ' + got.join(', ') : 'Inventaire plein', got.length ? '' : 'warn'); }
  }
  update(dt) {
    const { g } = this; this.rockets = this.rockets.filter((r) => { r.t -= dt; r.vy -= 5 * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt; const hit = g.world.opaque(Math.floor(r.x), Math.floor(r.y), Math.floor(r.z)); if (r.t <= 0 || hit) { g.fx.firework(r.x, r.y, r.z); g.audio.bang(r.x, r.y, r.z); return false; } g.fx.sparks(r.x, r.y - 0.3, r.z, g.fx.fireTile, 2, 0.7, 0.5); g.fx.big.addVoxel(B.firework, r.x, r.y, r.z, 0.22, 1, 1, 0.2); return true; });
  }
}
