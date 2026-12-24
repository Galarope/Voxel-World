// Interface : menus, HUD, inventaire, atelier, plans, carnet, ambiance.
import { h, svg } from './dom.js';
import { storeSettings } from '../core/settings.js';
import { BLOCKS, CATEGORIES, B } from '../world/blocks.js';
import { BIOMES } from '../world/generator.js';
import { RECIPES } from '../player/Inventory.js';
import { TOOLS, toolByKey } from '../build/shapes.js';
import { BUILTIN, encode, decode, validBlueprint, SKIP } from '../build/Blueprints.js';
import { entriesFor } from '../systems/Discovery.js';
import { AdventureUI } from './Adventure.js';
import { Minimap } from './Minimap.js';
import { MapPanel } from './MapPanel.js';
import { VillageUI } from './VillageUI.js';
import { ACTIONS } from '../core/Input.js';
import { POWERS } from '../systems/Powers.js';
import { WEATHERS } from '../render/Weather.js';
import { BAR_KEYS, MODES, seedOf } from '../core/Game.js';
import { PICK, WEAPONS } from '../combat/weapons.js';

const NAMES = [['Vallée', 'Île', 'Plaine', 'Colline', 'Forêt', 'Baie', 'Clairière'], ['des lucioles', 'aux cerisiers', 'des nuages', 'du capybara', 'dorée', 'des cristaux', 'tranquille', 'du renard', 'des pétales']];
const pick = (a) => a[(Math.random() * a.length) | 0];
const embedded = (() => { try { return self !== top; } catch { return true; } })();
const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'à l’instant' : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }); };
const dur = (s) => (s < 3600 ? `${Math.max(1, Math.round(s / 60))} min` : `${Math.floor(s / 3600)} h ${String(Math.round((s % 3600) / 60)).padStart(2, '0')}`);

export class UI {
  constructor(game) {
    this.g = game; this.root = document.getElementById('ui'); this.debug = false; this.hidden = false; this.tab = 'main'; this.cat = 'all'; this.q = ''; this.toasts = new Map(); this.back = null; this.adv = new AdventureUI(this); this.map = new Minimap(game); this.chart = new MapPanel(this); this.village = new VillageUI(this); this.goalEl = this.adv.marker('goal', '');
    this.hud = h('div.hud', { hidden: true },
      h('div.cross', (this.crossEl = h('i'))), (this.ringEl = h('div.ring')),
      h('div.top', (this.clockEl = h('span.chip.time')), (this.placeEl = h('span.chip')), this.adv.dayEl, this.goalEl, this.adv.homeEl, this.adv.graveEl, (this.saveEl = h('span.chip.save', 'Sauvegarde…'))),
      this.map.el, (this.infoEl = h('div.info')), (this.guideEl = h('div.guide', { hidden: true })), (this.dbgEl = h('pre.debug')), (this.buffEl = h('div.buffs')), this.adv.foeEl, this.adv.hearthEl, this.adv.feedEl,
      h('div.bottom', (this.nameEl = h('div.name')), (this.helpEl = h('div.help')), this.adv.lifeEl, h('div.row', (this.toolEl = h('div.tool')), (this.barEl = h('div.bar')), (this.modeEl = h('div.tool.gm')))));
    this.toastEl = h('div.toasts', { role: 'status' }); this.discEl = h('div.discover'); this.wheelEl = h('div.wheel', { hidden: true }); this.screen = h('div.screen', { hidden: true }); this.vig = h('div.under');
    this.root.append(this.vig, this.adv.hurtEl, this.hud, this.wheelEl, this.discEl, this.adv.fadeEl, this.screen, this.toastEl); this.buildWheel();
  }

  // — Écrans
  show(cls, ...kids) { this.root.classList.add('over'); this.screen.className = 'screen ' + cls; this.screen.replaceChildren(...kids.filter(Boolean)); this.screen.hidden = false; this.screen.scrollTop = 0; }
  hide() { this.root.classList.remove('over'); this.screen.hidden = true; this.screen.replaceChildren(); this.back = null; }
  escape() { if (this.back) { const b = this.back; this.back = null; b(); } else if (this.g.state === 'pause') this.g.resume(); }
  btn(label, fn, cls = '') { return h('button.btn' + (cls ? '.' + cls : ''), { type: 'button', onclick: () => { this.g.audio.start(); this.g.audio.ui('ok'); fn(); } }, label); }
  panel(title, body, back, cls = '') { this.back = back; return h('section.card' + (cls ? '.' + cls : ''), h('header', h('button.icon', { type: 'button', title: 'Retour', 'aria-label': 'Retour', onclick: () => { this.back = null; this.g.audio.ui('back'); back(); } }, svg('M15 5l-7 7 7 7')), h('h2', title)), h('div.body', body)); }

  async menu() {
    this.hud.hidden = true; this.guideEl.hidden = true; const worlds = await this.g.save.list().catch(() => []); if (this.g.state !== 'menu') return; const last = worlds[0];
    this.show('title', h('div.hero', h('h1.logo', h('span', 'Voxel'), h('span', 'World')), h('p', 'Construisez, explorez, faites tout sauter. Puis recommencez.'),
      h('nav', last && this.btn([h('b', 'Continuer'), h('small', last.name)], () => this.g.start(last), 'main'), this.btn('Nouveau monde', () => this.newWorld(), last ? '' : 'main'), worlds.length > 0 && this.btn('Mes mondes', () => this.worlds()), this.btn('Réglages', () => this.settings(() => this.menu())), this.btn('Commandes', () => this.controls(() => this.menu())))));
    this.back = null;
  }
  newWorld() {
    let mode = 'creative'; const name = h('input', { id: 'wname', maxLength: 40, value: `${pick(NAMES[0])} ${pick(NAMES[1])}` }), seed = h('input', { id: 'wseed', maxLength: 60, placeholder: 'Au hasard' }), cards = h('div.modes');
    const draw = () => cards.replaceChildren(...[['creative', 'Créatif', 'Tous les blocs, à volonté. Volez, bâtissez, essayez.', B.stairs_brick], ['explore', 'Exploration', 'Récoltez, fabriquez, trouvez les trésors. Aucun danger.', B.chest], ['adventure', 'Aventure', 'Affrontez des ennemis, pillez les lieux gardés, défendez votre base.', 'sword1']].map(([k, t, d, ic]) => h('button.mode' + (k === mode ? '.on' : ''), { type: 'button', 'aria-pressed': k === mode, onclick: () => { mode = k; this.g.audio.ui('tick'); draw(); } }, h('img', { src: this.g.icons[ic], alt: '' }), h('b', t), h('span', d)))); draw();
    const go = () => { const s = seed.value.trim() || String((Math.random() * 4e9) >>> 0); this.g.start(this.g.save.create(name.value.trim() || 'Monde sans nom', s, seedOf(s), mode)); };
    this.show('', this.panel('Nouveau monde', h('form', { onsubmit: (e) => { e.preventDefault(); go(); } }, h('label', 'Nom du monde', name), cards, h('label', 'Graine (facultatif)', seed, h('small', 'La même graine donne toujours le même monde.')), h('button.btn.main', { type: 'submit' }, 'Créer le monde')), () => this.menu()));
  }
  async worlds() {
    const list = await this.g.save.list(), file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => { const f = file.files[0]; if (!f) return; try { await this.g.save.import(await f.text()); this.toast('Monde importé'); } catch (e) { this.toast('Import impossible : ' + e.message, 'warn'); } this.worlds(); } });
    this.show('', this.panel('Mes mondes', [list.length ? h('div.worlds', list.map((m) => this.worldRow(m))) : h('p.empty', 'Aucun monde pour l’instant. Créez le premier !'), h('div.actions', this.btn('Nouveau monde', () => this.newWorld(), 'main'), this.btn('Importer un fichier', () => file.click()), file)], () => this.menu(), 'wide'));
  }
  worldRow(m) {
    const row = h('article.world'), draw = (ask) => row.replaceChildren(m.thumb ? h('img', { src: m.thumb, alt: '' }) : h('div.noimg'), h('div.meta', h('b', m.name), h('small', `${MODES[m.mode] || MODES.creative} · ${dur(m.played || 0)} de jeu · ${ago(m.updated)}`), h('small', 'Graine : ' + m.seedText)),
      ask ? h('div.actions', h('span', 'Supprimer pour toujours ?'), this.btn('Supprimer', async () => { await this.g.save.remove(m.id); this.worlds(); }, 'danger'), this.btn('Garder', () => draw(false))) : h('div.actions', this.btn('Jouer', () => this.g.start(m), 'main'), !embedded && this.btn('Exporter', async () => { const a = h('a', { href: URL.createObjectURL(await this.g.save.export(m.id)), download: m.name.replace(/[^\p{L}\p{N} _-]/gu, '') + '.voxelworld.json' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }), this.btn('Supprimer', () => draw(true)))); draw(false); return row;
  }
  settings(back) {
    const s = this.g.settings, up = () => this.g.applySettings(); const range = (k, label, a, b, st, f = (v) => v) => { const o = h('output', f(s[k])); return h('label.set', h('span', label), h('input', { type: 'range', id: 's-' + k, min: a, max: b, step: st, value: s[k], oninput: (e) => { s[k] = +e.target.value; o.textContent = f(s[k]); up(); } }), o); };
    const tog = (k, label) => h('label.set.tog', h('span', label), h('input', { type: 'checkbox', id: 's-' + k, checked: s[k], onchange: (e) => { s[k] = e.target.checked; up(); } })), pc = (v) => Math.round(v * 100) + ' %';
    this.show(this.g.state === 'menu' ? '' : 'dim', this.panel('Réglages', h('div.cols', h('div', h('h3', 'Image'), range('quality', 'Qualité', 0, 2, 1, (v) => ['Légère', 'Équilibrée', 'Belle'][v]), range('dist', 'Distance de vue', 4, 16, 1, (v) => v * 16 + ' blocs'), range('fov', 'Champ de vision', 55, 105, 1, (v) => v + '°'), range('animals', 'Animaux', 0, 40, 1), range('danger', 'Ennemis (aventure)', 0, 2, 1, (v) => ['Paisibles', 'Normaux', 'Féroces'][v]), tog('auto', 'Baisser la qualité si le jeu rame'), tog('bob', 'Balancement de la marche'), tog('shake', 'Secousses des explosions'), tog('help', 'Rappel des commandes')), h('div', h('h3', 'Son'), range('volume', 'Volume général', 0, 1, 0.05, pc), range('sfx', 'Effets', 0, 1, 0.05, pc), range('music', 'Musique', 0, 1, 0.05, pc), tog('mute', 'Couper le son'), h('h3', 'Souris'), range('sens', 'Sensibilité', 0.2, 3, 0.1, (v) => v.toFixed(1).replace('.', ',')), tog('invertY', 'Inverser l’axe vertical'))), back, 'wide'));
  }
  controls(back) {
    const L = (c) => this.g.input.label(c), row = (k, t) => h('div.key', h('span', k.map((q) => h('kbd', q))), h('span', t)), mv = ['KeyW', 'KeyA', 'KeyS', 'KeyD'].map(L);
    this.show(this.g.state === 'menu' ? '' : 'dim', this.panel('Commandes', h('div.cols', h('div', h('h3', 'Se déplacer'), row(mv, 'Marcher'), row([L('Space')], 'Sauter · nager vers le haut'), row([L('ShiftLeft')], 'Sprinter'), row([L('KeyC')], 'S’accroupir (ne tombe pas des bords) · descendre'), row([L('Space') + ' ×2'], 'Voler (créatif, ou avec les ailes)'), row([L('KeyT')], 'Ruée · pouvoir'), row([L('KeyV')], 'Grappin · pouvoir'), h('h3', 'Ce que vous tenez en main'), row(['Molette'], 'Parcourir la barre'), row(['1', '2', '3', '…'], 'Prendre une case de la barre'), row([L('KeyB')], 'Passer des blocs à l’outil, et retour'), row(['Clic molette'], 'Prendre en main le bloc visé'), h('h3', 'Pioche'), row(['Clic gauche'], 'Casser'), row([L('KeyX')], 'Bloc entier, ½ ou ¼'), h('h3', 'Bloc'), row(['Clic droit'], 'Poser · maintenir pour dessiner'), row([L('KeyX')], 'Bloc entier, cubes de ½ ou ¼')), h('div', h('h3', 'Combattre (aventure)'), row(['Clic gauche'], 'Frapper · bander l’arc, relâcher pour tirer'), row(['Clic droit'], 'Attaque spéciale'), row([L('KeyF')], 'Boire une potion'), h('h3', 'À la ferme'), row(['Clic droit'], 'Labourer, semer, puiser, arroser, récolter — selon l’objet tenu'), row(['Clic droit'], 'Sur une bête : nourrir, traire, tondre, caresser'), h('h3', 'Bâtir plus vite'), row([L('Tab')], 'Formes : mur, sol, sphère… (maintenir)'), row([L('KeyQ')], 'Dernière forme ↔ bloc'), row([L('KeyR')], 'Tourner un plan ou le bloc visé'), row(['Ctrl', 'Z'], 'Annuler'), row(['Ctrl', 'Y'], 'Refaire'), h('h3', 'Le reste'), row([L('KeyE')], 'Inventaire, plans, carnet, ambiance'), row([L('KeyG')], 'Carte'), row([L('KeyP')], 'Mode photo'), row([L('KeyH')], 'Masquer l’interface'), row(['M'], 'Couper le son'), row(['F3'], 'Informations techniques'), row(['Échap'], 'Pause'))), back, 'wide')); this.screen.querySelector('.body').prepend(h('div.actions', this.btn('Changer les touches', () => this.rebind(() => this.controls(back)), 'main'), this.btn('Manette', () => this.padHelp(() => this.controls(back)))));
  }
  /** Chaque commande peut changer de touche ; deux commandes ne partagent jamais la même */
  rebind(back) {
    const { input, settings } = this.g, box = h('div.binds'), draw = (wait) => box.replaceChildren(...ACTIONS.map(([k, name]) => h('button.bind' + (wait === k ? '.wait' : ''), { type: 'button', onclick: () => { draw(k); input.capture = (c) => { if (c !== 'Escape' && !input.bind(k, c)) this.toast('Cette touche est réservée', 'warn'); storeSettings(settings); this.g.audio.ui('tick'); draw(); }; } }, h('span', name), h('kbd', wait === k ? 'Appuyez sur une touche…' : input.label(k))))); draw(); const quit = () => { input.capture = null; back(); };
    this.show(this.g.state === 'menu' ? '' : 'dim', this.panel('Changer les touches', [h('p.desc', 'Choisissez une commande, puis la touche voulue. Échap annule.'), box, h('div.actions', this.btn('Tout remettre d’origine', () => { settings.bind = {}; storeSettings(settings); input.capture = null; draw(); }))], quit, 'wide'));
  }
  padHelp(back) { const row = (k, t) => h('div.key', h('span', h('kbd', k)), h('span', t)); this.show(this.g.state === 'menu' ? '' : 'dim', this.panel('Manette', [h('p.desc', 'Branchez une manette et appuyez sur un bouton : le jeu passe à la manette, et revient au clavier dès que vous y touchez.'), h('div.cols', h('div', row('Stick gauche', 'Se déplacer · clic : sprinter'), row('Stick droit', 'Regarder · clic : potion, ou vol'), row('A', 'Sauter · planer'), row('B', 'S’accroupir · descendre de selle'), row('X', 'Blocs ↔ outil'), row('Y', 'Inventaire')), h('div', row('Gâchette droite', 'Casser · frapper'), row('Gâchette gauche', 'Poser · utiliser · parler'), row('LB / RB', 'Parcourir la barre'), row('Croix haut', 'Roue des formes'), row('Croix bas', 'Taille des cubes'), row('Croix gauche / droite', 'Grappin / ruée'), row('Select / Start', 'Carte / pause')))], back, 'wide')); }
  pause() { this.closeWheel(true); this.clearToasts(); this.hud.hidden = true; const st = this.g.stats, n = (v) => v.toLocaleString('fr-FR'); this.show('dim', h('div.pause', h('h2', this.g.meta.name), h('p', `${n(st.placed)} blocs posés · ${n(st.broken)} cassés · ${n(st.boom)} explosions`), this.g.mode === 'adventure' && h('p', `Jour ${this.g.foes.day} · ${n(st.kills || 0)} ennemis vaincus · ${n(st.deaths || 0)} défaites`), h('nav', this.btn('Reprendre', () => this.g.resume(), 'main'), this.btn('Réglages', () => this.settings(() => this.pause())), this.btn('Commandes', () => this.controls(() => this.pause())), h('div.switch', Object.entries(MODES).filter(([k]) => k !== this.g.mode).map(([k, t]) => this.btn('Mode ' + t.toLowerCase(), () => { this.g.setMode(k); this.g.resume(); }))), this.btn('Sauvegarder et quitter', () => { this.show('dim', h('div.load', h('p', 'Sauvegarde…'))); this.g.quit(); })))); this.back = null; }
  loading(name) { this.show('loading', h('div.load', h('h2', name), h('p', 'Le terrain se dessine…'), h('div.meter', (this.meter = h('i'))))); }
  progress(q) { if (this.meter) this.meter.style.width = Math.round(q * 100) + '%'; }
  play() { this.hide(); this.hud.hidden = this.hidden; this.setTool(this.g.tools.tool); this.hotbar(); }
  toggleHud() { this.hidden = !this.hidden; this.hud.hidden = this.hidden; if (!this.hidden) return; this.toast(`Interface masquée — ${this.g.input.label('KeyH')} pour la retrouver`); }
  refreshKeys() { if (this.g.tools) this.setTool(this.g.tools.tool); }

  // — HUD
  hotbar() {
    const { inv, icons, tools, combat: c } = this.g; if (!inv || !tools) return; const adv = this.g.mode === 'adventure', G = tools.gear, at = tools.at, seen = new Set(), key = (i) => h('i', this.barKey(i));
    const arms = adv ? this.adv.cells(at) : [], pick = h('div.slot.arm' + (tools.hand === 'pick' ? '.on' : ''), h('img', { src: icons['pick' + tools.pickId.slice(-1)], alt: 'Pioche' }), key(G.length - 1));
    const blocks = Array.from({ length: 9 }, (_, i) => { const s = inv.bar(i), k = G.length + i; return h('div.slot' + (k === at ? '.on' : i === inv.sel ? '.next' : ''), s && h('img', { src: icons[s.id], alt: '' }), s && s.n !== Infinity && h('b', s.n), s && inv.used.has(s.id) && !seen.has(s.id) && seen.add(s.id) && h('u', { style: { width: `${(1 - inv.used.get(s.id) / 64) * 76}%` } }), key(k)); });
    this.barEl.replaceChildren(h('div.grp', ...arms, pick), h('div.grp', ...blocks), adv ? h('div.grp', this.adv.potion()) : '');
    const id = tools.build ? inv.heldId : 0, name = tools.hand === 'pick' ? PICK.names[tools.pickId.slice(-1)] : tools.hand === 'weapon' ? c.weapon.names[c.lv[c.weapon.key]] : id ? BLOCKS[id].name + (BLOCKS[id].tip ? ' — ' + BLOCKS[id].tip : '') : '';
    if (name !== this.lastName) { this.lastName = name; this.nameEl.textContent = name; this.nameEl.classList.remove('pop'); void this.nameEl.offsetWidth; this.nameEl.classList.add('pop'); }
    const m = this.g.mode; if (m !== this.lastMode) { this.lastMode = m; this.modeEl.replaceChildren(svg(m === 'creative' ? 'M12 3l2.5 6 6.5.5-5 4.3 1.6 6.4L12 16.8 6.4 20.2 8 13.8 3 9.5 9.5 9z' : m === 'adventure' ? 'M20 4l-1 5-9 9-4-4 9-9zM5 13l6 6M7 17l-4 4' : 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M15.5 8.5l-2 5-5 2 2-5z'), h('span', MODES[m])); }
    if (this.panelOpen && this.syncPanel) this.syncPanel();
  }
  /** Touche d'une case de la barre (vide au-delà de la rangée) */
  barKey(i) { const c = BAR_KEYS[i]; return !c ? '' : c.startsWith('Digit') ? c[5] : this.g.input.label(c); }
  setTool(t) {
    const T = this.g.tools, L = (c) => h('kbd', this.g.input.label(c)), size = (z) => [h('span.size', z), L('KeyX')]; this.toolEl.style.visibility = T.hand === 'weapon' ? 'hidden' : ''; this.helpKey = null; if (T.hand === 'weapon') return;
    const shape = this.g.mode === 'creative' || T.build ? [svg(t.icon), h('span', t.name), L('Tab')] : []; this.toolEl.replaceChildren(...shape, ...(T.hand === 'pick' ? size({ 4: 'Bloc entier', 2: '½', 1: '¼' }[T.dig]) : T.sizeLabel ? size(T.sizeLabel) : []));
  }
  /** Rappel de ce que font les clics avec l'objet tenu, selon ce qu'on vise */
  help() {
    const g = this.g, T = g.tools, k = T.tool.key, use = !!T.hit && T.usable(T.hit) && !T.points.length, id = g.inv.heldId; let l = '', r = '';
    if (g.settings.help) {
      if (T.hand === 'weapon') { const W = g.combat.weapon; l = W.key === 'bow' ? 'Bander, puis relâcher' : 'Frapper'; r = W.special; } else if (T.hand === 'pick') { l = k === 'single' ? 'Casser' : T.points.length ? 'Creuser' : 'Zone à creuser'; r = T.points.length ? 'Annuler' : ''; } else if (T.points.length) { l = 'Annuler'; r = T.points.length < T.tool.steps - 1 ? 'Coin suivant' : k === 'copy' ? 'Copier' : 'Construire'; } else if (k === 'paste') { l = 'Annuler'; r = 'Construire'; } else if (k === 'copy') r = 'Premier coin'; else if (k === 'paint' && id) { l = 'Peindre un cube'; r = 'Peindre tout'; } else if (id) r = BLOCKS[id].key === 'potion' ? 'Boire' : !g.inv.placeId ? '' : k === 'single' ? 'Poser' : 'Tracer : appuyer, tirer, relâcher'; const near = T.who ? 'Parler' : T.ride ? 'Embarquer' : ''; if (near) { r = near; if (T.ride && T.hand !== 'weapon') l = 'Reprendre'; } const f = near || T.points.length ? '' : g.farm.label(T.build ? id : 0, T.hit, T.beast); if (f && T.hand !== 'weapon') r = f; else if (use && !near) r = 'Utiliser';
    }
    const key = [l, r, T.hand, T.gearHand, g.settings.help].join(); if (key === this.helpKey) return; this.helpKey = key; const it = (k, t) => h('span', h('kbd', k), t);
    this.helpEl.replaceChildren(...[l && it('Clic gauche', l), r && it('Clic droit', r), g.settings.help && h('span', h('kbd', g.input.label('KeyB')), T.build ? (T.gearHand === 'pick' ? 'Pioche' : 'Armes') : 'Blocs')].filter(Boolean));
  }
  info(t) { if (t !== this.infoT) { this.infoT = t; this.infoEl.textContent = t; } }
  mining(q) { if (q === this.mq) return; this.mq = q; this.ringEl.style.setProperty('--q', q); this.ringEl.classList.toggle('on', q > 0); }
  saving(on) { this.saveEl.classList.toggle('on', on); }
  toast(t, kind = '') { const old = this.toasts.get(t); if (old) { clearTimeout(old.t); old.el.classList.remove('bump'); void old.el.offsetWidth; old.el.classList.add('bump'); } const el = old?.el || h('div.toast' + (kind ? '.' + kind : ''), t); if (!old) { this.toastEl.append(el); while (this.toastEl.children.length > 3) this.toastEl.firstChild.remove(); } this.toasts.set(t, { el, t: setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 250); this.toasts.delete(t); }, 2600) }); if (kind === 'warn') this.g.audio.ui('back'); }
  clearToasts() { for (const { t } of this.toasts.values()) clearTimeout(t); this.toasts.clear(); this.toastEl.replaceChildren(); }
  discover(title, sub, n, tot) { (this.queue ??= []).push(h('div.disc', h('small', sub), h('b', title), tot > 0 && h('span', `${n} / ${tot} au carnet`))); this.nextDisc(); }
  nextDisc() { if (this.discEl.firstChild || !this.queue?.length) return; const e = this.queue.shift(); this.discEl.append(e); setTimeout(() => e.classList.add('out'), 2900); setTimeout(() => { e.remove(); this.nextDisc(); }, 3300); }
  tick(dt) {
    const g = this.g; this.tt = (this.tt || 0) - dt; const T = g.tools, tg = (T.hit && (T.hand !== 'weapon' || T.usable(T.hit))) || T.beast || T.who || T.ride || (g.combat.alive && g.combat.aim); this.adv.tick(dt); this.map.tick(dt); if (!!tg !== this.aim) { this.aim = !!tg; this.crossEl.classList.toggle('on', this.aim); } if (g.player.under !== this.wasU) { this.wasU = g.player.under; this.vig.classList.toggle('on', !!this.wasU); }
    this.help(); if (this.guide) this.runGuide(); if (this.tt > 0) return; this.tt = 0.25; const H = Math.floor(g.hour), M = Math.floor((g.hour % 1) * 60 / 10) * 10; this.clockEl.textContent = `${H} h ${String(M).padStart(2, '0')}`; this.placeEl.textContent = BIOMES[g.biome]?.name || ''; this.buffs(); this.track(); this.dbgEl.hidden = !this.debug;
    if (this.debug) { const p = g.player.pos, r = g.renderer.info; this.dbgEl.textContent = `${Math.round(g.fps)} i/s   ${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)}\nchunks ${g.world.chunks.size} (${g.view.count} affichés, ${g.world.missing} en attente)\nappels ${r.render.calls}   triangles ${(r.render.triangles / 1000).toFixed(0)}k\nparticules ${g.fx.parts.length}   animaux ${g.animals.list.length}   graine ${g.world.seed}`; }
  }

  /** Le lieu suivi : direction et distance */
  track() { const { g } = this, q = g.atlas.target, p = g.player, e = this.goalEl; e.hidden = !q; if (!q) return; const n = q.name + ' '; if (e.childNodes[1].textContent !== n) e.childNodes[1].textContent = n; e.dist.textContent = Math.round(Math.hypot(q.x - p.pos.x, q.z - p.pos.z)) + ' m'; e.arrow.style.transform = `rotate(${-90 + (p.yaw - Math.atan2(p.pos.x - q.x - 0.5, p.pos.z - q.z - 0.5)) * 57.3}deg)`; }
  /** Pouvoirs prêts et effets en cours, sous l'heure */
  buffs() { const { powers: P } = this.g, own = Object.entries(POWERS).filter(([k, q]) => P.has(k) && (q.key || (k === 'wings' && P.wind < 1 && this.g.mode !== 'creative'))), l = this.g.buffs.list, k = own.map(([q]) => q + (q === 'wings' ? Math.round(P.wind * 20) : q === 'dash' ? P.cd > 0 : !!P.hook) + this.g.input.label(POWERS[q].key || 'Space')).join() + l.map((b) => b.key + Math.ceil(b.left)).join(); if (k === this.buffKey) return; this.buffKey = k; this.buffEl.replaceChildren(...own.map(([q, W]) => h('div.buff.power' + (q === 'dash' && P.cd > 0 ? '.wait' : ''), { title: W.text }, svg(W.icon, 20), h('span', W.name), q === 'wings' ? h('div.meter', h('i', { style: { width: Math.round(P.wind * 100) + '%' } })) : h('kbd', this.g.input.label(W.key)))), ...l.map((b) => h('div.buff' + (b.left < 15 ? '.end' : ''), { title: b.name }, h('img', { src: this.g.icons[b.icon], alt: '' }), h('span', b.name), h('b', this.g.buffs.time(b.left))))); }

  // — Premiers pas : disparaît dès que tout est essayé
  startGuide() {
    const g = this.g, L = (c) => g.input.label(c), p0 = g.player.pos.clone(), y0 = g.player.yaw, s0 = { ...g.stats }, cr = g.mode === 'creative', z0 = g.tools.size;
    const walk = [`Regardez autour de vous et marchez avec ${['KeyW', 'KeyA', 'KeyS', 'KeyD'].map(L).join(' ')}`, () => g.player.pos.distanceTo(p0) > 3 && Math.abs(g.player.yaw - y0) > 0.2], pk = g.tools.pickKey;
    if (g.mode === 'adventure') { g.combat.guided = true; this.guide = [walk, ...this.adv.guide(L, s0)]; this.gi = 0; this.drawGuide(); return; }
    const place = ['Un bloc en main, clic droit pour le poser là où l’aperçu le montre', () => g.stats.placed > s0.placed], dig = [`Prenez la pioche (${pk}) et cassez : clic gauche`, () => g.stats.broken > s0.broken], home = ['Prenez le foyer dans la barre (molette) et posez-le où vous voulez : clic droit', () => !!g.base.at];
    this.guide = [walk, ...(cr ? [place, dig, home, ['Envolez-vous : Espace deux fois', () => g.player.flying], [`Ouvrez l’inventaire : ${L('KeyE')}`, () => this.panelOpen]] : [home, dig, [`Ouvrez l’inventaire (${L('KeyE')}) et fabriquez des planches`, () => g.inv.count(B.planks_oak) + g.inv.count(B.planks_birch) + g.inv.count(B.planks_dark) > 0], [`Revenez aux blocs : molette, ou ${L('KeyB')}`, () => g.tools.build], place]), ['Maintenez Tab et choisissez une forme : un mur, par exemple', () => g.tools.tool.key !== 'single'], ['Appuyez clic droit, tirez, relâchez : le mur se construit', () => g.stats.placed > s0.placed + 3], [`Changez la taille des cubes avec ${L('KeyX')}`, () => g.tools.size !== z0], ['Posez une TNT, clic droit dessus… et reculez !', () => g.stats.boom > s0.boom]]; this.gi = 0; this.drawGuide();
  }
  drawGuide() { const s = this.guide[this.gi]; this.guideEl.hidden = !s; if (s) this.guideEl.replaceChildren(h('small', `Premiers pas ${this.gi + 1}/${this.guide.length}`), h('b', s[0]), h('button', { type: 'button', onclick: () => { this.guide = null; this.guideEl.hidden = true; } }, 'Passer')); }
  runGuide() { if (!this.guide[this.gi][1]()) return; this.g.audio.ui('ok'); this.guideEl.classList.remove('done'); void this.guideEl.offsetWidth; this.guideEl.classList.add('done'); this.gi++; if (this.gi >= this.guide.length) { this.guide = null; this.guideEl.hidden = true; this.toast('Vous savez tout. Le monde est à vous !'); } else this.drawGuide(); }

  // — Roue des outils
  buildWheel() { const n = TOOLS.length; this.wheelItems = TOOLS.map((t, i) => { const a = (i / n) * Math.PI * 2 - Math.PI / 2, e = h('div.w', svg(t.icon, 26), h('span', t.name)); e.style.left = 50 + Math.cos(a) * 41 + '%'; e.style.top = 50 + Math.sin(a) * 41 + '%'; return e; }); this.wheelMid = h('div.mid'); this.wheelEl.append(h('div.disk', this.wheelItems, this.wheelMid)); }
  openWheel() { this.wheelOpen = true; this.clearToasts(); this.wx = this.wy = 0; this.wheelEl.hidden = false; this.wheelSel(TOOLS.indexOf(this.g.tools.tool)); }
  wheelMove(x, y) { this.wx += x; this.wy += y; const d = Math.hypot(this.wx, this.wy); if (d > 90) { this.wx *= 90 / d; this.wy *= 90 / d; } if (d < 22) return; const n = TOOLS.length; this.wheelSel(((Math.round(((Math.atan2(this.wy, this.wx) + Math.PI / 2) / (Math.PI * 2)) * n) % n) + n) % n); }
  wheelSel(i) { if (i !== this.wi) this.g.audio.ui('tick'); this.wi = i; this.wheelItems.forEach((e, k) => e.classList.toggle('on', k === i)); const t = TOOLS[i]; this.wheelMid.replaceChildren(h('b', t.name), h('small', t.hint || (t.steps === 3 ? 'Coin, coin opposé, puis hauteur' : 'Premier point, puis dernier point'))); }
  closeWheel(cancel) { if (!this.wheelOpen) return; this.wheelOpen = false; this.wheelEl.hidden = true; if (!cancel) this.g.tools.setTool(TOOLS[this.wi].key); this.wi = -1; }

  // — Inventaire et onglets
  openInventory(tab) { this.g.state = 'panel'; this.g.tools.cancel(); this.g.input.unlock(); this.g.input.clear(); this.panelOpen = true; this.hud.hidden = true; this.clearToasts(); if (tab) this.tab = tab; this.g.audio.ui('ok'); this.drawPanel(); }
  closePanel(quiet) { this.panelOpen = false; this.syncPanel = null; this.g.storage.close(); if (quiet) return; this.g.audio.ui('back'); this.g.resume(); }
  openMap() { this.panelOpen = true; this.chart.open(); }
  /** Manette : onglet suivant, défilement */
  tabs(d) { const l = [...this.screen.querySelectorAll('.tabs button:not(.icon)')], i = l.findIndex((e) => e.classList.contains('on')); if (l.length) l[(i + d + l.length) % l.length].click(); }
  scroll(y) { const l = [this.screen, ...this.screen.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 4 && getComputedStyle(e).overflowY !== 'hidden' && getComputedStyle(e).overflowY !== 'visible'), a = document.activeElement; (l.filter((e) => e.contains(a)).pop() || l.pop())?.scrollBy(0, y); }
  openCrate(slots, found) { this.adv.crate(slots, found); }
  cross() { return svg('M6 6l12 12M18 6 6 18'); }
  drawPanel() {
    const g = this.g, cr = g.mode === 'creative', tabs = [['main', cr ? 'Blocs' : 'Sac et atelier'], !cr && ['forge', g.mode === 'adventure' ? 'Forge' : 'Outils'], ['plans', 'Plans'], ['map', 'Carte'], ['log', 'Carnet'], cr && ['mood', 'Ambiance']].filter(Boolean); if (!tabs.some((t) => t[0] === this.tab)) this.tab = 'main'; this.syncPanel = null;
    const body = this.tab === 'plans' ? this.plansTab() : this.tab === 'log' ? this.logTab() : this.tab === 'mood' ? this.moodTab() : this.tab === 'forge' ? this.adv.forge() : cr ? this.blocksTab() : this.bagTab();
    this.show('dim', h('section.card.inv', h('header.tabs', tabs.map(([k, n]) => h('button' + (k === this.tab ? '.on' : ''), { type: 'button', onclick: () => { if (k === 'map') return this.openMap(); this.tab = k; g.audio.ui('tick'); this.drawPanel(); } }, n)), h('button.icon.x', { type: 'button', 'aria-label': 'Fermer', onclick: () => this.closePanel() }, svg('M6 6l12 12M18 6 6 18'))), body)); this.back = null;
  }
  cell(id, n, o = {}) { const b = id ? BLOCKS[id] : null; return h('button.cell' + (o.on ? '.on' : ''), { type: 'button', title: b ? b.name + (b.tip ? '\n' + b.tip : '') : '', onclick: o.click, onmouseenter: () => { this.hover = id; if (this.descEl) this.descEl.textContent = b ? b.name + (b.tip ? ' — ' + b.tip : '') : ' '; } }, b && h('img', { src: this.g.icons[id], alt: b.name }), n > 0 && n !== Infinity && h('b', n)); }
  blocksTab() {
    const { inv, audio } = this.g, grid = h('div.grid'), bar = h('div.grid.mybar'), chips = h('div.chips'), q = h('input.search', { id: 'bsearch', type: 'search', placeholder: 'Rechercher', 'aria-label': 'Rechercher un bloc', value: this.q, oninput: () => { this.q = q.value; draw(); } }); this.descEl = h('p.desc', 'Cliquez sur un bloc pour le mettre dans la case choisie.');
    const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    const draw = () => { const f = plain(this.q); grid.replaceChildren(...CATEGORIES.filter(([k]) => this.cat === 'all' || this.cat === k).flatMap(([k]) => BLOCKS.filter((b) => b && b.cat === k && plain(b.name).includes(f)).map((b) => this.cell(b.id, 0, { on: inv.creative.includes(b.id), click: () => { inv.creative[inv.sel] = b.id; audio.ui('tick'); this.g.tools.setHand('block'); inv.onChange(); } })))); if (!grid.children.length) grid.append(h('p.empty', 'Aucun bloc de ce nom.')); chips.replaceChildren(...[['all', 'Tout'], ...CATEGORIES].map(([k, n]) => h('button.chipb' + (this.cat === k ? '.on' : ''), { type: 'button', onclick: () => { this.cat = k; draw(); } }, n)), q); };
    const sync = () => { bar.replaceChildren(...inv.creative.map((id, i) => this.cell(id, 0, { on: i === inv.sel, click: () => { inv.select(i); audio.ui('tick'); } }))); }; draw(); sync(); this.syncPanel = () => { sync(); const t = grid.scrollTop; draw(); grid.scrollTop = t; }; return h('div.body', chips, grid, this.descEl, bar);
  }
  bagTab() {
    const { inv, audio } = this.g; let held = -1; const bag = h('div.grid'), bar = h('div.grid.mybar'), rec = h('div.recipes'); this.descEl = h('p.desc', 'Cliquez sur une pile puis sur une case pour la déplacer.');
    const slot = (i) => this.cell(inv.slots[i]?.id || 0, inv.slots[i]?.n || 0, { on: held === i, click: () => { if (held < 0) { if (inv.slots[i]) held = i; } else { const a = inv.slots[held], b = inv.slots[i]; if (a && b && a.id === b.id && held !== i) { const k = Math.min(a.n, 99 - b.n); b.n += k; a.n -= k; if (!a.n) inv.slots[held] = null; } else { inv.slots[held] = b; inv.slots[i] = a; } held = -1; } audio.ui('tick'); inv.onChange(); } });
    const draw = () => { bag.replaceChildren(...Array.from({ length: 27 }, (_, i) => slot(i + 9))); bar.replaceChildren(...Array.from({ length: 9 }, (_, i) => slot(i)));
      const list = RECIPES.map((r) => ({ r, ok: r.req.every(([id, n]) => inv.count(id) >= n), some: r.req.some(([id]) => inv.count(id) > 0) })).filter((x) => x.some).sort((a, b) => b.ok - a.ok); rec.replaceChildren(...list.map(({ r, ok }) => h('button.recipe' + (ok ? '.ok' : ''), { type: 'button', disabled: !ok, title: 'Maj + clic : fabriquer en série', onclick: (e) => { let k = e.shiftKey ? 10 : 1; while (k-- && r.req.every(([id, n]) => inv.count(id) >= n)) { for (const [id, n] of r.req) inv.take(id, n); if (inv.give(r.id, r.n) < r.n) { this.toast('Sac plein : le surplus est à vos pieds', 'warn'); break; } } audio.pickup(); audio.ui('ok'); } }, h('img', { src: this.g.icons[r.id], alt: '' }), h('span', h('b', `${BLOCKS[r.id].name} × ${r.n}`), h('small', r.req.map(([id, n]) => `${n} ${BLOCKS[id].name.toLowerCase()}`).join(' + ')))))); if (!list.length) rec.append(h('p.empty', 'Récoltez du bois, de la pierre ou du sable : les recettes possibles apparaîtront ici.')); };
    draw(); this.syncPanel = draw; return h('div.body.two', h('div', h('h3', 'Sac'), bag, this.descEl, bar), h('div', h('h3', 'Atelier'), rec));
  }
  thumb(p) { // vignette isométrique d'un plan, dessinée avec les couleurs moyennes des icônes
    const c = h('canvas', { width: 132, height: 104 }), x = c.getContext('2d'), s = Math.min(60 / Math.max(p.w, p.d), 118 / (p.w + p.d), 150 / (p.h * 1.15 + (p.w + p.d) / 2)), ox = 66 + ((p.d - p.w) * s) / 2, oy = 52 + ((p.h * 1.1 - (p.w + p.d) / 2) * s) / 2; const at = (a, b, q) => (a < 0 || b < 0 || q < 0 || a >= p.w || b >= p.h || q >= p.d ? SKIP : p.data[a + q * p.w + b * p.w * p.d]);
    const pos = (a, b, q) => [ox + (a - q) * s, oy + ((a + q) / 2) * s - b * s * 1.1], face = (col, k, ...v) => { x.fillStyle = `rgb(${col.map((n) => Math.round(Math.min(1, n * k) * 255)).join()})`; x.beginPath(); v.forEach((q, i) => x[i ? 'lineTo' : 'moveTo'](...q)); x.closePath(); x.fill(); };
    for (let b = 0; b < p.h; b++) for (let q = 0; q < p.d; q++) for (let a = 0; a < p.w; a++) { const v = at(a, b, q); if (v === SKIP || !v) continue; const col = this.g.tileCol(BLOCKS[v & 255].tiles[1]), t = this.g.tileCol(BLOCKS[v & 255].tiles[0]), e = (n) => n === SKIP || !BLOCKS[n & 255].opaque; if (e(at(a, b + 1, q))) face(t, 1.05, pos(a, b + 1, q), pos(a + 1, b + 1, q), pos(a + 1, b + 1, q + 1), pos(a, b + 1, q + 1)); if (e(at(a + 1, b, q))) face(col, 0.72, pos(a + 1, b + 1, q), pos(a + 1, b + 1, q + 1), pos(a + 1, b, q + 1), pos(a + 1, b, q)); if (e(at(a, b, q + 1))) face(col, 0.88, pos(a, b + 1, q + 1), pos(a + 1, b + 1, q + 1), pos(a + 1, b, q + 1), pos(a, b, q + 1)); } return c;
  }
  plansTab() {
    const g = this.g, box = h('div.plans'), clip = g.tools.clip && !g.tools.clip.builtin && !g.tools.clip.saved ? g.tools.clip : null, name = h('input', { id: 'pname', maxLength: 40, value: 'Mon plan', 'aria-label': 'Nom du plan' });
    const use = (p) => { g.tools.clip = p; this.closePanel(); g.tools.setTool('paste'); this.toast(toolByKey.paste.hint); }, card = (p, del) => h('div.plan', h('button', { type: 'button', title: 'Construire ce plan', onclick: () => use(p) }, this.thumb(p), h('b', p.name), h('small', `${p.w} × ${p.d} × ${p.h}`)), del && h('button.icon.del', { type: 'button', 'aria-label': 'Supprimer ' + p.name, title: 'Supprimer', onclick: del }, svg('M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', 18)));
    g.save.plans().then((l) => box.replaceChildren(...l.map((q) => [q, decode(q)]).filter(([, p]) => validBlueprint(p)).map(([q, p]) => card({ ...p, saved: true }, async () => { await g.save.delPlan(q.id); this.drawPanel(); })), ...BUILTIN.map((p) => card(p))));
    return h('div.body', clip ? h('form.saveplan', { onsubmit: async (e) => { e.preventDefault(); clip.name = name.value.trim() || 'Mon plan'; await g.save.addPlan(encode(clip)); clip.saved = true; this.toast('Plan enregistré'); this.drawPanel(); } }, this.thumb(clip), h('label', 'Zone copiée, prête à enregistrer', name), h('button.btn.main', { type: 'submit' }, 'Enregistrer')) : h('p.desc', 'Choisissez un plan puis placez-le dans le monde. Pour créer le vôtre : outil Copier (Tab), puis revenez ici.'), box);
  }
  logTab() { const ENTRIES = entriesFor(this.g.mode), f = this.g.discovery.found, groups = [...new Set(ENTRIES.map((e) => e[2]))], st = this.g.stats, n = this.g.discovery.count()[0]; return h('div.body', h('p.desc', `${n} découverte${n > 1 ? 's' : ''} sur ${ENTRIES.length}. ${st.pets} caresse${st.pets > 1 ? 's' : ''}, ${st.fw} feu${st.fw > 1 ? 'x' : ''} d’artifice, ${st.boom} explosion${st.boom > 1 ? 's' : ''}.`), h('div.cols.three', groups.map((q) => h('div', h('h3', q), h('ul.log', ENTRIES.filter((e) => e[2] === q).map(([k, t]) => h('li' + (f[k] ? '.on' : ''), f[k] ? t : '? ? ?'))))))); }
  moodTab() {
    const g = this.g, fmt = (v) => `${Math.floor(v)} h ${String(Math.floor((v % 1) * 60)).padStart(2, '0')}`, o = h('output', fmt(g.hour)), r = h('input', { type: 'range', id: 'hour', min: 0, max: 23.9, step: 0.1, value: g.hour, oninput: () => { g.hour = +r.value; o.textContent = fmt(g.hour); } }), at = (v) => () => { g.hour = v; r.value = v; o.textContent = fmt(v); g.audio.ui('tick'); }, w = h('div.chips');
    const draw = () => w.replaceChildren(...Object.entries(WEATHERS).map(([k, [n]]) => h('button.chipb' + (!g.weather.auto && g.weather.kind === k ? '.on' : ''), { type: 'button', onclick: () => { g.weather.auto = false; g.weather.set(k); g.audio.ui('tick'); draw(); } }, n)), h('button.chipb' + (g.weather.auto ? '.on' : ''), { type: 'button', onclick: () => { g.weather.auto = true; g.weather.left = 60; g.audio.ui('tick'); draw(); } }, 'Changeante')); draw();
    return h('div.body.mood', h('h3', 'Heure'), h('label.set', h('span', 'Moment de la journée'), r, o), h('div.chips', [['Aube', 6.4], ['Midi', 12], ['Coucher de soleil', 17.6], ['Nuit', 23]].map(([n, v]) => h('button.chipb', { type: 'button', onclick: at(v) }, n))), h('label.set.tog', h('span', 'Arrêter le temps'), h('input', { type: 'checkbox', id: 's-freeze', checked: g.settings.freeze, onchange: (e) => { g.settings.freeze = e.target.checked; g.applySettings(); } })), h('h3', 'Météo'), w);
  }
}
