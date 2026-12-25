// Le fil du voyage : quatre sanctuaires à éveiller, chacun donne un pouvoir ; leurs sceaux ouvrent la citadelle.
// Aventure : vaincre le gardien. Exploration : une offrande. Créatif : l'autel suffit.
import { B } from '../world/blocks.js';
import { ON, V } from '../world/constants.js';
import { SHRINES } from '../world/sites.js';
import { RUNES, runeOf } from '../combat/runes.js';
import { POWERS } from './Powers.js';

export class Quest {
  constructor(game) { this.g = game; this.seals = {}; this.awake = {}; this.told = false; this.t = 1; this.ending = 0; }
  get sites() { return this.g.meta?.sites || []; }
  has(k) { return !!this.seals[k]; }
  get need() { return this.sites.filter((s) => s.key !== 'dark').length; }
  get count() { return this.sites.filter((s) => s.key !== 'dark' && this.has(s.key)).length; }
  /** La citadelle ne s'ouvre qu'avec tous les sceaux */
  open(k) { return k !== 'dark' || this.count >= this.need; }
  power(p) { return Object.entries(SHRINES).some(([k, S]) => S.power === p && this.has(k)); }
  offer(k) { return SHRINES[k].offer.map(([b, n]) => [B[b], n]); }

  /** Clic droit sur un autel */
  use(x, y, z) {
    const { g } = this, s = this.sites.find((q) => q.x === x && q.z === z && q.y + 1 === y); if (!s) return g.ui.toast('Cet autel est muet'); const S = SHRINES[s.key];
    if (g.bosses.on) return; if (this.has(s.key)) return this.has('end') && g.mode === 'adventure' ? g.ui.village.awaken(s) : g.ui.openMap();
    if (!this.open(s.key)) return g.ui.toast(`L’autel réclame les quatre sceaux : il en manque ${this.need - this.count}`, 'warn');
    if (g.mode === 'creative') return this.win(s.key); if (g.mode === 'adventure') { g.ui.toast(`${S.name} s’éveille`); g.bosses.start(s); return; } g.ui.village.offering(s.key);
  }
  /** Après la fin : les gardiens reviennent, plus forts à chaque victoire, et laissent une rune */
  toll(k) { return [[B.essence, 12 + 4 * (this.awake[k] || 0)]]; }
  defy(s) { const { g } = this; if (g.bosses.on || !this.has('end') || !g.storage.spend(this.toll(s.key))) return false; g.inv.onChange(); g.ui.toast(`${SHRINES[s.key].name} : l’autel s’embrase`); g.bosses.start(s, (this.awake[s.key] || 0) + 1); return true; }
  rewin(k, f) { const { g } = this, n = (this.awake[k] = (this.awake[k] || 0) + 1), p = f.pos, R = runeOf(k), drop = (id, q) => g.pickups.drop(B[id], q, p.x, p.y + 1.2, p.z); drop('rune_' + R, 1); drop('ether_ore', 2 + Math.min(4, n)); drop('coin', 10 + n * 4); g.fx.confetti(p.x, p.y + 2, p.z, 90); g.audio.discover(); g.discovery.find('awake', 'Gardien éveillé', 'Vaincu une seconde fois'); g.ui.discover(RUNES[R].name, 'À sertir à la forge', 0, 0); g.save.save(); }
  /** Exploration : l'offrande remplace le combat */
  give(k) { const { inv } = this.g, l = this.offer(k); if (l.some(([id, n]) => inv.count(id) < n)) return false; for (const [id, n] of l) inv.take(id, n); this.win(k); return true; }
  win(k) {
    const { g } = this, s = this.sites.find((q) => q.key === k), S = SHRINES[k], P = POWERS[S.power]; if (!s || this.has(k)) return; this.seals[k] = Date.now(); if (g.world.isLoaded(s.x, s.z)) g.world.set(s.x, s.y + 1, s.z, V(B.altar, ON)); g.fx.confetti(s.x + 0.5, s.y + 2.5, s.z + 0.5, 110); g.fx.setFlash(s.x + 0.5, s.y + 3, s.z + 0.5, 40, [2.4, 2, 1.2], 1.2); g.audio.discover(); g.powers.gain(S.power);
    g.discovery.find('seal_' + k, 'Sceau : ' + S.short, S.name); g.ui.discover(P.name, 'Nouveau pouvoir', 0, 0); g.ui.toast(P.how(g)); const n = this.count; if (k === 'dark') this.ending = 4.5; else if (n === this.need && this.sites.some((q) => q.key === 'dark')) { g.atlas.know('dark'); g.atlas.follow('dark'); g.ui.discover('La citadelle s’ouvre', 'Les sceaux sont réunis', n, 0); g.ui.toast('Son emplacement est sur votre carte'); } else g.ui.toast(`Sceaux : ${n} sur ${this.need}`); g.save.save();
  }
  update(dt) {
    const { g } = this, p = g.player.pos; if (this.ending > 0 && (this.ending -= dt) <= 0 && g.state === 'play') g.ui.village.finale(); else if (this.ending <= 0 && this.ending > -1 && this.has('dark') && !this.seals.end && g.state === 'play') g.ui.village.finale();
    if ((this.t -= dt) > 0) return; this.t = 0.6; if (!this.told && g.meta.played > 150 && !g.ui.guide && g.state === 'play' && this.sites.length) { this.told = true; g.ui.discover('Des autels vous appellent', `Ouvrez la carte : ${g.input.label('KeyG')}`, 0, 0); }
    for (const s of this.sites) if (Math.hypot(s.x - p.x, s.z - p.z) < SHRINES[s.key].r + 9 && Math.abs(p.y - s.y) < 24) { if (g.world.isLoaded(s.x, s.z) && g.world.id(s.x, s.y + 1, s.z) !== B.altar) g.world.set(s.x, s.y + 1, s.z, V(B.altar, this.has(s.key) ? ON : 0)); /* un autel ne se perd jamais */ g.atlas.know(s.key); g.discovery.find('shrine_' + s.key, SHRINES[s.key].name, 'Sanctuaire découvert'); }
    const q = g.world.gen.roomAt(p.x, p.y, p.z); if (q) { g.atlas.know(q.d.key); g.discovery.find('den', 'Donjon', 'Des couloirs piégés sous vos pieds'); if (q.room.type === 'vault') g.discovery.find('vault', 'Chambre forte', 'Le cœur du donjon'); }
  }
  serialize() { return { seals: this.seals, awake: this.awake, told: this.told }; }
  deserialize(d) { this.seals = { ...d?.seals }; this.awake = { ...d?.awake }; this.told = !!d?.told; }
}
