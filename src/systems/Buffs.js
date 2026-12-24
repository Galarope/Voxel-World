// Effets passagers des bons plats : vitesse, force, saut… Un effet = une entrée ici, et une lecture de g.buffs.k(clé) là où il agit.
import { B } from '../world/blocks.js';
import { uniforms } from '../render/materials.js';

/** k : ce que multiplie l'effet ; icon : le plat qui le donne */
export const BUFFS = {
  speed: { name: 'Vitesse', icon: 'salad', k: 1.3 }, force: { name: 'Force', icon: 'pie', k: 1.35 }, dig: { name: 'Ardeur', icon: 'bread', k: 1.4 }, jump: { name: 'Bond', icon: 'omelette', k: 1.24 },
  swim: { name: 'Nageoires', icon: 'fish_grilled', k: 1.8 }, night: { name: 'Vision nocturne', icon: 'soup', k: 1 }, regen: { name: 'Vigueur', icon: 'bucket_milk', k: 1 },
};
const DARK = [0.035, 0.04, 0.065], SEE = [0.34, 0.37, 0.42];

export class Buffs {
  constructor(game) { this.g = game; this.left = {}; this.glow = 0; }
  has(b) { return this.left[b] > 0; }
  /** Multiplicateur en vigueur (1 : aucun effet) */
  k(b) { return this.left[b] > 0 ? BUFFS[b].k : 1; }
  add(b, s) { this.left[b] = Math.max(this.left[b] || 0, s); }
  /** Un plat ferait-il encore quelque chose ? */
  wants(list) { for (let i = 0; i < list.length; i += 2) if ((this.left[list[i]] || 0) < list[i + 1] * 0.5) return true; return false; }
  eat(list) { for (let i = 0; i < list.length; i += 2) this.add(list[i], list[i + 1]); this.g.ui.toast(list.filter((_, i) => !(i & 1)).map((b) => BUFFS[b].name).join(', ') + ' : ' + this.time(list[1])); }
  time(s) { return s < 60 ? Math.ceil(s) + ' s' : Math.floor(s / 60) + ' min' + (s % 60 >= 1 ? ' ' + String(Math.floor(s % 60)).padStart(2, '0') : ''); }
  get list() { return Object.keys(BUFFS).filter((b) => this.left[b] > 0).map((b) => ({ key: b, name: BUFFS[b].name, icon: B[BUFFS[b].icon], left: this.left[b] })); }
  update(dt) {
    const { g } = this, c = g.combat; for (const b in this.left) if (this.left[b] > 0 && (this.left[b] -= dt) <= 0) { delete this.left[b]; g.ui.toast(BUFFS[b].name + ' : c’est fini'); g.audio.ui('back'); }
    if (this.has('regen') && c.alive) c.hp = Math.min(c.max, c.hp + dt * 0.35); this.glow += ((this.has('night') ? Math.min(1, this.left.night / 4) : 0) - this.glow) * Math.min(1, dt * 2); this.light(this.glow);
  }
  light(q) { uniforms.uMinLight.value.setRGB(...DARK.map((d, i) => d + (SEE[i] - d) * q)); }
  dispose() { this.light(0); }
  serialize() { return this.left; }
  deserialize(d) { this.left = { ...d }; }
}
