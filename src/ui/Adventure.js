// Interface du mode Aventure : vie, armes, repères, forge, coffres de rangement, mort et repos.
import { h } from './dom.js';
import { B, BLOCKS } from '../world/blocks.js';
import { ARMOR, PICK, TIER_DMG, WEAPONS } from '../combat/weapons.js';
import { Storage } from '../systems/Storage.js';
import { HEARTH } from '../systems/Base.js';

const NS = 'http://www.w3.org/2000/svg', HEART = 'M2 3h3v1h2V3h3v1h1v3h-1v1H9v1H8v1H7v1H5v-1H4V9H3V8H2V7H1V4h1z';
const heart = () => { const e = document.createElementNS(NS, 'svg'); e.setAttribute('viewBox', '0 0 12 12'); for (const c of ['bg', 'fg']) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', HEART); p.setAttribute('class', c); e.append(p); } return e; };

export class AdventureUI {
  constructor(ui) {
    this.ui = ui; this.g = ui.g; this.hearts = Array.from({ length: 10 }, heart); this.lifeEl = h('div.life', { hidden: true }, this.hearts, (this.armorEl = h('span.armor')));
    this.foeEl = h('div.foe', { hidden: true }, (this.foeName = h('b')), h('div.meter', (this.foeBar = h('i')))); this.dayEl = h('span.chip'); this.graveEl = this.marker('grave', 'Vos affaires'); this.hearthEl = h('div.foe.hearth', { hidden: true }, (this.hearthName = h('b', 'Foyer')), h('div.meter', (this.hearthBar = h('i')))); this.homeEl = this.marker('home', 'Foyer'); this.feedEl = h('div.feed'); this.hurtEl = h('div.hurt'); this.fadeEl = h('div.fade'); this.feed = new Map(); this.markT = 0;
  }
  marker(cls, name) { const arrow = h('i', '➤'), dist = h('span'); const e = h('span.chip.mark.' + cls, { hidden: true }, arrow, name + ' ', dist); e.arrow = arrow; e.dist = dist; return e; }

  /** Les trois armes, en tête de barre ; puis la potion, en bout de barre */
  cells(at) { const { combat: c, inv, icons } = this.g; this.cool = WEAPONS.map(() => h('em')); return WEAPONS.map((w, i) => h('div.slot.arm' + (i === at ? '.on' : ''), h('img', { src: icons[w.key + c.lv[w.key]], alt: w.names[c.lv[w.key]] }), w.key === 'bow' && h('b', inv.count(B.arrow)), this.cool[i], h('i', this.ui.barKey(i)))); }
  potion() { const n = this.g.inv.count(B.potion); return h('div.slot.arm.potion' + (n ? '' : '.none'), h('img', { src: this.g.icons[B.potion], alt: 'Potion' }), h('b', n), h('i', this.g.input.label('KeyF'))); }
  got(id, n) { const o = this.feed.get(id); if (o) { clearTimeout(o.t); o.n += n; } const e = o || { n, el: h('div', h('img', { src: this.g.icons[id], alt: '' }), h('span')) }; e.el.lastChild.textContent = `+${e.n} ${BLOCKS[id].name}`; if (!o) this.feedEl.append(e.el); e.t = setTimeout(() => { e.el.remove(); this.feed.delete(id); }, 2600); this.feed.set(id, e); }
  hurt(n) { this.hurtEl.style.opacity = Math.min(1, 0.45 + n * 0.07); this.hurtT = 0.12; this.lifeEl.classList.remove('hit'); void this.lifeEl.offsetWidth; this.lifeEl.classList.add('hit'); }
  siege() { this.hearthEl.classList.remove('hit'); void this.hearthEl.offsetWidth; this.hearthEl.classList.add('hit'); }
  mark({ dead, crit }) { const e = this.ui.crossEl.parentNode; e.className = 'cross hit' + (dead ? ' kill' : crit ? ' crit' : ''); this.markT = 0.16; }

  tick(dt) {
    const { g } = this, c = g.combat, on = c.on; if (on !== this.was) { this.was = on; this.lifeEl.hidden = !on; this.dayEl.hidden = !on; if (!on) { this.foeEl.hidden = this.graveEl.hidden = this.hearthEl.hidden = this.homeEl.hidden = true; } } if ((this.markT -= dt) <= 0 && this.markT > -1) { this.markT = -2; this.ui.crossEl.parentNode.className = 'cross'; }
    if (this.hurtT !== undefined && (this.hurtT -= dt) <= 0) { this.hurtT = undefined; this.hurtEl.style.opacity = ''; } if (!on) return;
    const hp = Math.ceil(c.hp * 2) / 2; if (hp !== this.hp) { this.hp = hp; this.hearts.forEach((e, i) => { const q = Math.max(0, Math.min(1, (hp - i * 2) / 2)); e.lastChild.style.clipPath = `inset(0 ${100 - q * 100}% 0 0)`; }); this.lifeEl.classList.toggle('low', hp <= 6); this.hurtEl.classList.toggle('low', hp <= 6 && hp > 0); } if (c.armor !== this.armor) { this.armor = c.armor; this.armorEl.textContent = c.armor ? `Armure ${c.armor}` : ''; }
    if (this.cool) this.cool.forEach((e, i) => { const q = Math.round(c.spec[i] / WEAPONS[i].scd * 50) / 50; if (e.q !== q) { e.q = q; e.style.height = q * 100 + '%'; } });
    const f = c.target; this.foeEl.hidden = !f; if (f) { if (this.foeOf !== f) { this.foeOf = f; this.foeName.textContent = f.title; this.foeEl.classList.toggle('boss', !!f.K.boss); } const q = Math.max(0, f.hp / f.max); if (q !== this.foeQ) { this.foeQ = q; this.foeBar.style.width = q * 100 + '%'; } }
    if ((this.t = (this.t || 0) - dt) > 0) return; this.t = 0.1; const red = g.foes.redDay && (g.foes.night || g.hour > 12); this.dayEl.textContent = `Jour ${g.foes.day}` + (g.foes.red ? ' · nuit rouge' : red ? ' · nuit rouge ce soir' : ''); this.dayEl.classList.toggle('red', red);
    const p = g.player, point = (e, at) => { const d = at && Math.hypot(at[0] - p.pos.x, at[2] - p.pos.z); e.hidden = !at || d < 12; if (e.hidden) return; e.dist.textContent = `${Math.round(d)} m`; e.arrow.style.transform = `rotate(${-90 + (p.yaw - Math.atan2(p.pos.x - at[0], p.pos.z - at[2])) * 57.3}deg)`; }; const v = c.grave; point(this.graveEl, v && [v.x, v.y, v.z]);
    const b = g.base, siege = !!b.at && (g.foes.red || b.hp < b.max); this.hearthEl.hidden = !siege; if (siege) { this.hearthName.textContent = b.out ? 'Foyer éteint' : g.siege.raiders ? `${HEARTH.names[b.tier]} · ${g.siege.raiders} assaillant${g.siege.raiders > 1 ? 's' : ''}` : HEARTH.names[b.tier]; this.hearthBar.style.width = b.hp / b.max * 100 + '%'; this.hearthEl.classList.toggle('low', b.hp < b.max * 0.35); } point(this.homeEl, g.foes.red && b.at);
  }

  // — Écrans
  death(label, lost) { const { ui, g } = this; ui.hud.hidden = true; ui.clearToasts(); this.hurtEl.style.opacity = ''; ui.show('dead', h('div.pause', h('h2', 'Vous êtes tombé'), h('p', label + '.'), lost > 0 && h('p.soft', 'Vos affaires vous attendent sur place. Vos armes, votre armure et vos coffres sont intacts.'), h('nav', ui.btn(g.base.at ? 'Revenir à la base' : 'Revenir au départ', () => g.respawn(), 'main')))); ui.back = null; }
  sleep(fn) { this.fadeEl.classList.add('on'); setTimeout(() => { fn(); setTimeout(() => this.fadeEl.classList.remove('on'), 350); }, 850); }

  forge() {
    const { g, ui } = this, c = g.combat, box = h('div.forge'), I = (id) => g.icons[id], speed = (t) => (TIER_DMG[t] ** 0.7).toFixed(1).replace('.', ',').replace(',0', ''), dmg = (i, t) => (WEAPONS[i].dmg * TIER_DMG[t]).toFixed(1).replace('.', ',').replace(',0', '');
    const adv = g.mode === 'adventure', card = (k, name, img, line, next, sub, up = c) => { const cost = up.cost(k), ok = cost?.every(([id, n]) => g.inv.count(id) >= n); return h('article.arm', h('img', { src: img, alt: '' }), h('div', h('b', name), h('small', line), sub && h('small', sub)), cost ? h('div.up', h('small', 'Prochain niveau : ' + next), h('div.cost', cost.map(([id, n]) => { const q = g.inv.count(id); return h('span' + (q >= n ? '.ok' : ''), { title: BLOCKS[id].name }, h('img', { src: I(id), alt: BLOCKS[id].name }), `${Math.min(q, n)}/${n}`); })), h('button.btn' + (ok ? '.main' : ''), { type: 'button', disabled: !ok, onclick: () => { if (up.upgrade(k)) draw(); } }, 'Améliorer')) : h('div.up', h('small', 'Niveau maximal'))); };
    const pct = (t) => HEARTH.max[t] + ' points de vie', b = g.base, draw = () => box.replaceChildren(...(adv ? WEAPONS : []).map((w, i) => { const t = c.lv[w.key]; return card(w.key, w.names[t], I(w.key + t), `${w.tip} · ${dmg(i, t)} dégâts`, t < 3 ? `${w.names[t + 1]}, ${dmg(i, t + 1)} dégâts` : '', `Clic droit : ${w.special.toLowerCase()} (toutes les ${w.scd} s)`); }), card('pick', PICK.names[c.lv.pick], I('pick' + c.lv.pick), `Casse les blocs · vitesse × ${speed(c.lv.pick)}`, c.lv.pick < 3 ? `${PICK.names[c.lv.pick + 1]}, vitesse × ${speed(c.lv.pick + 1)}` : ''), ...(!adv ? [] : [card('armor', ARMOR.names[c.armor], I([B.c_gray, B.metal, B.gold, B.crystal][c.armor]), c.armor ? `Dégâts reçus réduits de ${Math.round((1 - ARMOR.cut[c.armor]) * 100)} %` : 'Aucune protection', c.armor < 3 ? `${ARMOR.names[c.armor + 1]}, −${Math.round((1 - ARMOR.cut[c.armor + 1]) * 100)} %` : ''), b.at && card('hearth', HEARTH.names[b.tier], I(B.hearth), `Assiégé les nuits rouges · ${pct(b.tier)}`, b.tier < 3 ? `${HEARTH.names[b.tier + 1]}, ${pct(b.tier + 1)}` : '', '', b)].filter(Boolean))); draw(); ui.syncPanel = draw;
    return h('div.body', h('p.desc', (adv ? 'L’essence vient des ennemis. ' : '') + 'Fer et or se fabriquent à l’atelier avec du minerai, le cristal se trouve dans les grottes.'), box);
  }
  /** found : coffre au trésor ; on y prend ce qu'on veut, le reste y demeure */
  crate(slots, found) {
    const { ui, g } = this, { inv, audio } = g; g.state = 'panel'; g.tools.cancel(); g.input.unlock(); g.input.clear(); ui.panelOpen = true; ui.hud.hidden = true; ui.clearToasts(); const box = h('div.grid'), bag = h('div.grid'), bar = h('div.grid.mybar'); ui.descEl = h('p.desc', found ? 'Un clic prend la pile, Maj + clic la moitié. Le reste vous attendra.' : 'Un clic déplace la pile. Maj + clic : la moitié.');
    const done = () => { inv.onChange(); draw(); }, slot = (from, i, to) => ui.cell(from[i]?.id || 0, from[i]?.n || 0, { click: (e) => { const s = from[i]; if (!s) return; if (Storage.move(from, i, to, e.shiftKey ? Math.ceil(s.n / 2) : Infinity) > 0) ui.toast('Plus de place', 'warn'); audio.ui('tick'); done(); } });
    const draw = () => { box.replaceChildren(...slots.map((_, i) => slot(slots, i, inv.slots))); bag.replaceChildren(...Array.from({ length: 27 }, (_, i) => slot(inv.slots, i + 9, slots))); bar.replaceChildren(...Array.from({ length: 9 }, (_, i) => slot(inv.slots, i, slots))); };
    const all = (from, to, ok = () => true, a = 0) => () => { for (let i = a; i < from.length; i++) if (from[i] && ok(from[i])) Storage.move(from, i, to); done(); }; draw(); ui.syncPanel = null;
    ui.show('dim', h('section.card.inv.crate', h('header', h('h2', found ? 'Coffre au trésor' : 'Coffre'), h('button.icon.x', { type: 'button', 'aria-label': 'Fermer', onclick: () => ui.closePanel() }, ui.cross())), h('div.body', box, h('div.actions', !found && ui.btn('Compléter les piles', all(inv.slots, slots, (s) => slots.some((t) => t?.id === s.id))), !found && ui.btn('Tout ranger', all(inv.slots, slots, undefined, 9)), ui.btn('Tout prendre', () => { all(slots, inv.slots)(); if (slots.some(Boolean)) ui.toast('Sac plein : le reste attend dans le coffre', 'warn'); }, found && 'main')), h('h3', 'Votre sac'), bag, bar, ui.descEl)));
  }
  guide(L, s0) { const { g } = this, k0 = g.stats.kills || 0; return [
    ['Changez d’arme : 1 épée, 2 marteau, 3 arc', () => g.combat.sel !== 0], ['Prenez la pioche (4) et cassez un bloc : clic gauche maintenu', () => g.stats.broken > s0.broken], ['Prenez votre foyer dans la barre (molette) et posez-le : clic droit', () => !!g.base.at], ['Posez un coffre à côté, puis clic droit dessus pour y ranger vos affaires', () => !!g.storage.cur], ['Reprenez une arme et abattez un ennemi. Les gelées sortent le jour, les autres la nuit et dans les grottes', () => (g.stats.kills || 0) > k0], [`Avec leur essence, améliorez une arme : ${L('KeyE')}, onglet Forge`, () => ui0(g)]]; }
}
const ui0 = (g) => g.ui.panelOpen && g.ui.tab === 'forge';
