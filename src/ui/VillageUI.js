// Dialogues : parler à un habitant, déposer une offrande, et l'écran de fin.
import { h, svg } from './dom.js';
import { B, BLOCKS } from '../world/blocks.js';
import { SHRINES } from '../world/sites.js';
import { JOBS, SHOPS } from '../systems/Village.js';
import { POWERS } from '../systems/Powers.js';
import { RUNES, runeOf } from '../combat/runes.js';

export class VillageUI {
  constructor(ui) { this.ui = ui; this.g = ui.g; }
  open(cls, title, ...body) { const { ui, g } = this; g.state = 'panel'; g.tools.cancel(); g.input.unlock(); g.input.clear(); ui.panelOpen = true; ui.syncPanel = null; ui.hud.hidden = true; ui.clearToasts(); ui.show('dim', h('section.card.' + cls, h('header', h('h2', title), h('button.icon.x', { type: 'button', 'aria-label': 'Fermer', onclick: () => ui.closePanel() }, ui.cross())), h('div.body', body))); ui.back = null; }
  item(id, n, cls = '') { return h('span.it' + cls, { title: BLOCKS[id].name }, h('img', { src: this.g.icons[id], alt: BLOCKS[id].name }), h('b', n)); }

  talk(v) {
    const { g, ui } = this, w = v.who, V = g.village, box = h('div.talk'), say = h('p.say', V.line(v)), free = g.mode === 'creative', coins = h('span.it.purse');
    const row = (r, sell) => { const [k, n, c, love] = r, id = B[k], left = V.left(w, (sell ? 's' : 'b') + k), locked = w.love < love, ok = !free && !locked && left > 0 && (sell ? g.inv.count(B.coin) >= c : g.inv.count(id) >= n), from = sell ? this.item(B.coin, c) : this.item(id, n), to = sell ? this.item(id, n) : this.item(B.coin, c); return h('button.deal' + (ok ? '.ok' : ''), { type: 'button', disabled: !ok, title: locked ? `Il faut ${love} missions rendues` : left < 1 ? 'Revenez demain' : BLOCKS[id].name, onclick: () => { if (V.trade(w, r, sell)) draw(); } }, from, svg('M5 12h13M13 7l5 5-5 5', 20), to, h('small', locked ? `Amitié ${love}` : left < 1 ? 'Demain' : BLOCKS[id].name)); };
    const draw = () => {
      const q = w.quest, O = V.offers(w); coins.replaceChildren(h('img', { src: g.icons[B.coin], alt: 'Écus' }), h('b', free ? '∞' : g.inv.count(B.coin))); let quest = h('p.desc', 'Rien à vous demander aujourd’hui. Revenez demain !');
      if (q) { const [t, a, n] = V.progress(q), ok = a >= n; quest = h('article.quest', q.kind === 'bring' && h('img', { src: g.icons[B[q.id]], alt: '' }), h('div', h('b', t), h('small', q.kind === 'visit' ? (ok ? 'C’est fait' : 'Pas encore trouvé') : `${free ? n : Math.min(a, n)} sur ${n}`)), this.item(B.coin, '+' + q.pay), h('div.actions', q.kind === 'visit' && !ok && ui.btn(g.atlas.goal === q.id ? 'Suivi' : 'Suivre', () => { g.atlas.goal = q.id; draw(); }), h('button.btn' + (ok ? '.main' : ''), { type: 'button', disabled: !ok, onclick: () => { if (V.deliver(v)) { say.textContent = 'Merci ! Je savais que je pouvais compter sur vous.'; draw(); } } }, q.kind === 'bring' ? 'Donner' : 'Terminer'))); }
      const S = SHOPS[w.job], shop = V.shop(v.bed); box.replaceChildren(h('div.who', h('div', h('span.love', { title: `Amitié : ${w.love} sur 5` }, Array.from({ length: 5 }, (_, i) => h('i' + (i < w.love ? '.on' : ''), '♥'))), say), coins), h('h3', 'Mission'), quest, h('h3', shop.ok ? S.name : `À installer : ${S.name.toLowerCase()}`), h('div.shop' + (shop.ok ? '.on' : ''), h('div.offer', shop.list.map(([id, a, n]) => h('span.it' + (a >= n ? '.ok' : ''), { title: BLOCKS[id].name }, h('img', { src: g.icons[id], alt: '' }), h('b', `${a}/${n}`), h('small', BLOCKS[id].name)))), h('small', shop.ok ? `Chaque matin dans le coffre de la pièce : ${S.makes.map(([k, n]) => `${n} × ${BLOCKS[B[k]].name.toLowerCase()}`).join(', ')}. Son étal est deux fois mieux garni.` : 'Placez ceci dans la pièce où se trouve son lit : il y travaillera, et partagera sa production.')), h('div.cols', h('div', h('h3', 'Vend'), h('div.deals', O.sells.map((r) => row(r, true)))), h('div', h('h3', 'Achète'), h('div.deals', O.buys.map((r) => row(r, false))))), ...(free ? [h('p.desc', 'En créatif, tout est déjà à volonté : les échanges sont fermés.')] : []));
    }; draw(); this.open('people', `${w.name} · ${JOBS[w.job].name}`, box); ui.syncPanel = null;
  }

  /** Exploration : l'autel demande une offrande au lieu d'un combat */
  offering(k) {
    const { g, ui } = this, S = SHRINES[k], P = POWERS[S.power], need = g.quest.offer(k), ok = need.every(([id, n]) => g.inv.count(id) >= n);
    this.open('people', S.name, h('div.talk', h('p.say', 'L’autel attend une offrande. En échange, il vous confiera un pouvoir.'), h('article.quest', svg(P.icon, 44), h('div', h('b', P.name), h('small', P.text))), h('h3', 'Offrande'), h('div.offer', need.map(([id, n]) => { const q = Math.min(n, g.inv.count(id)); return h('span.it' + (q >= n ? '.ok' : ''), h('img', { src: g.icons[id], alt: '' }), h('b', `${q}/${n}`), h('small', BLOCKS[id].name)); })), h('div.actions', h('button.btn' + (ok ? '.main' : ''), { type: 'button', disabled: !ok, onclick: () => { ui.closePanel(); g.quest.give(k); } }, 'Déposer l’offrande'))));
  }

  /** Après la fin : défier la forme éveillée d'un gardien vaincu */
  awaken(s) {
    const { g, ui } = this, S = SHRINES[s.key], R = runeOf(s.key), wins = g.quest.awake[s.key] || 0, need = g.quest.toll(s.key), have = g.storage.tally(), ok = need.every(([id, n]) => have(id) >= n);
    this.open('people', S.name, h('div.talk', h('p.say', wins ? `L’autel a déjà été défié ${wins} fois. Ce qui dort dessous n’a pas fini de grandir.` : 'Le gardien n’est pas mort : il rêve. L’essence peut l’éveiller, plus fort qu’avant.'), h('article.quest', h('img', { src: g.icons[B['rune_' + R]], alt: '' }), h('div', h('b', RUNES[R].name), h('small', RUNES[R].text(1)))), h('h3', 'À brûler sur l’autel'), h('div.offer', need.map(([id, n]) => { const q = Math.min(n, have(id)); return h('span.it' + (q >= n ? '.ok' : ''), h('img', { src: g.icons[id], alt: '' }), h('b', `${q}/${n}`), h('small', BLOCKS[id].name)); })), h('div.actions', h('button.btn' + (ok ? '.main' : ''), { type: 'button', disabled: !ok, onclick: () => { ui.closePanel(); g.quest.defy(s); } }, `Éveiller le gardien (éveil ${wins + 1})`), ui.btn('Ouvrir la carte', () => ui.openMap()))));
  }

  finale() {
    const { g, ui } = this, st = g.stats, n = (v) => (v || 0).toLocaleString('fr-FR'), adv = g.mode === 'adventure'; g.quest.seals.end = Date.now(); const p = g.player.pos; for (let i = 0; i < 9; i++) setTimeout(() => g.world && g.fx.firework(p.x + Math.random() * 30 - 15, p.y + 16 + Math.random() * 10, p.z + Math.random() * 30 - 15), i * 420); g.discovery.find('ending', 'La fin du voyage', 'Et le début de tout le reste');
    this.open('people.finale', 'Le monde se réveille', h('div.talk', h('p.say', adv ? 'Le Roi d’obsidienne est tombé. Les autels brillent, le vent se lève, et des ailes vous poussent.' : 'Le dernier autel s’illumine. Le vent se lève, et des ailes vous poussent.'), h('dl.sum', [['Temps de jeu', `${Math.floor(g.meta.played / 3600)} h ${String(Math.round(g.meta.played % 3600 / 60)).padStart(2, '0')}`], adv && ['Jours traversés', n(g.foes.day)], ['Blocs posés', n(st.placed)], adv && ['Ennemis vaincus', n(st.kills)], adv && ['Nuits rouges repoussées', n(st.reds)], ['Habitants', n(g.village.count)], ['Missions rendues', n(st.quests)], ['Découvertes', g.discovery.count().join(' sur ')]].filter(Boolean).map(([a, b]) => [h('dt', a), h('dd', b)])), h('p.desc', adv ? 'Votre monde continue. Retournez aux autels : les gardiens peuvent s’éveiller de nouveau, plus forts, et laissent des runes à sertir sur vos armes.' : 'Votre monde continue : il reste des donjons à vider, un village à agrandir, et tout le ciel à visiter.'), h('div.actions', ui.btn('Prendre son envol', () => ui.closePanel(), 'main')))); g.save.save();
  }
}
