// Clavier (positions physiques : ZQSD et WASD fonctionnent sans réglage), souris et manette.
// Une touche porte toujours le nom de sa position d'origine (KeyE : inventaire…) ; settings.bind dit quelle touche réelle la remplace.
const MAP = { KeyW: 'fwd', ArrowUp: 'fwd', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'jump', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyC: 'crouch' };
const NICE = { Space: 'Espace', ShiftLeft: 'Maj', ShiftRight: 'Maj droite', ControlLeft: 'Ctrl', ControlRight: 'Ctrl droite', AltLeft: 'Alt', AltRight: 'Alt Gr', Enter: 'Entrée', Backspace: 'Retour', CapsLock: 'Verr. Maj', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
const LETTERS = [...'QWERTYUIOPASDFGHJKLZXCVBNM'].map((c) => 'Key' + c), SIGNS = ['Minus', 'Equal', 'BracketLeft', 'BracketRight', 'Semicolon', 'Quote', 'Backquote', 'Backslash', 'Comma', 'Period', 'Slash', 'IntlBackslash'];
/** Commandes que le joueur peut déplacer */
export const ACTIONS = [
  ['KeyW', 'Avancer'], ['KeyS', 'Reculer'], ['KeyA', 'Aller à gauche'], ['KeyD', 'Aller à droite'], ['Space', 'Sauter'], ['ShiftLeft', 'Sprinter'], ['KeyC', 'S’accroupir, descendre'], ['KeyE', 'Inventaire'], ['KeyG', 'Carte'], ['KeyF', 'Potion (aventure), vol (créatif)'],
  ['KeyB', 'Blocs ↔ outil'], ['KeyX', 'Taille des cubes'], ['KeyR', 'Tourner'], ['KeyQ', 'Dernière forme'], ['Tab', 'Roue des formes'], ['KeyT', 'Ruée'], ['KeyV', 'Grappin'], ['KeyP', 'Mode photo'], ['KeyH', 'Masquer l’interface'],
];
const FIXED = ['Escape', 'F3', 'F5', 'F11', 'F12', 'MetaLeft', 'MetaRight', 'ControlLeft', 'ControlRight'], DEAD = 0.18;

export class Input {
  constructor(game, el) {
    this.g = game; this.el = el; this.keys = new Set(); this.edge = new Set(); this.btn = new Set(); this.bedge = new Set(); this.locked = false; this.free = false; this.fails = 0; this.labels = {}; this.taps = 0; this.stick = [0, 0]; this.pad = false; this.was = [];
    const fr = (navigator.language || 'fr').toLowerCase().startsWith('fr'); Object.assign(this.labels, { Minus: '-', Equal: '=' }, fr && { KeyW: 'Z', KeyA: 'Q', KeyQ: 'A', KeyZ: 'W', Minus: ')' });
    navigator.keyboard?.getLayoutMap?.().then((m) => { for (const k of [...LETTERS, ...SIGNS]) if (m.get(k)) this.labels[k] = m.get(k).toUpperCase(); game.ui?.refreshKeys(); }, () => {});
    const typing = (e) => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
    addEventListener('keydown', (e) => {
      if (this.capture) { e.preventDefault(); const f = this.capture; this.capture = null; f(e.code); return; }
      if (typing(e)) { if (e.code === 'Escape') e.target.blur(); return; } this.padOff();
      const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (mod) { if (game.state === 'play' && (k === 'z' || k === 'y')) { e.preventDefault(); if (k === 'y' || e.shiftKey) game.history.redo(); else game.history.undo(); } if (k === 's') { e.preventDefault(); if (game.meta) game.save.save(false); } return; }
      if (['Tab', 'Space', 'F3', 'ArrowUp', 'ArrowDown', 'Quote', 'Slash', 'AltLeft'].includes(e.code) && (game.state === 'play' || game.state === 'photo')) e.preventDefault();
      const c = this.origin(e.code), a = MAP[c]; if (a) { if (!e.repeat) this.press(a, e.timeStamp); this.keys.add(a); }
      if (!e.repeat) game.onKey(c, c === e.code ? k : '');
    });
    addEventListener('keyup', (e) => { const c = this.origin(e.code), a = MAP[c]; if (a) this.keys.delete(a); game.onKeyUp(c); });
    addEventListener('blur', () => this.clear());
    el.addEventListener('mousedown', (e) => { if (game.state !== 'play') return; e.preventDefault(); this.padOff(); if (!this.locked && !this.free) { this.lock(); return; } this.btn.add(e.button); this.bedge.add(e.button); });
    addEventListener('mouseup', (e) => this.btn.delete(e.button));
    addEventListener('contextmenu', (e) => { if (!typing(e)) e.preventDefault(); });
    el.addEventListener('auxclick', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { if (game.state !== 'play' || !(this.locked || this.free)) return; let { movementX: x, movementY: y } = e; if (Math.abs(x) > 400 || Math.abs(y) > 400) return; if (game.ui.wheelOpen) game.ui.wheelMove(x, y); else game.player.look(x, y); });
    addEventListener('wheel', (e) => { if (game.state !== 'play' || !e.deltaY) return; game.scroll(Math.sign(e.deltaY)); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; if (this.locked) { this.fails = 0; this.ever = true; } else { this.clear(); if (game.state === 'play' && !this.free && !this.pad) game.pause(); } });
  }
  /** Touche réelle → nom d'origine ('' si son rôle a été donné à une autre) */
  origin(code) { const b = this.g.settings.bind; for (const k in b) if (b[k] === code) return k; return b[code] ? '' : code; }
  real(code) { return this.g.settings.bind[code] || code; }
  /** Donne une touche à une commande ; si elle servait déjà, les deux s'échangent. Retourne false si elle est réservée */
  bind(code, key) { if (FIXED.includes(key) || key.startsWith('Digit') || key.startsWith('Numpad')) return false; const b = this.g.settings.bind, old = this.real(code), other = ACTIONS.find(([k]) => k !== code && this.real(k) === key)?.[0]; b[code] = key; if (other) b[other] = old; for (const k in b) if (b[k] === k) delete b[k]; this.clear(); return true; }
  press(a, t) { this.edge.add(a); if (a === 'jump') { this.taps++; if (this.g.state === 'play') this.dbl(t); } }
  dbl(t) { if (t - (this.lastJump || -999) < 280) { this.g.player?.toggleFly(); this.lastJump = -999; } else this.lastJump = t; }
  lock() {
    if (this.free || this.locked || this.pad) return; const fail = () => {
      if (!this.ever && (++this.fails >= 2 || !this.el.requestPointerLock)) { this.free = true; this.g.ui.toast('Souris libre : le navigateur refuse la capture du pointeur'); return; }
      if (this.g.state !== 'play') return; this.g.ui.toast('Cliquez dans le jeu pour reprendre'); // Chrome impose ~1,3 s d'attente après Échap
      clearTimeout(this.retry); this.retry = setTimeout(() => { if (this.g.state === 'play' && navigator.userActivation?.isActive) this.lock(); }, 1350);
    };
    try { const p = this.el.requestPointerLock?.(); if (p?.catch) p.catch(fail); else if (!this.el.requestPointerLock) fail(); } catch { fail(); }
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  clear() { this.keys.clear(); this.btn.clear(); this.edge.clear(); this.bedge.clear(); }
  live() { return this.g.state === 'play' || this.g.state === 'photo'; }
  down(a) { return this.live() && this.keys.has(a); }
  pressed(a) { return this.live() && this.edge.has(a); }
  axis(k) { const d = k === 'fwd' ? this.down('fwd') - this.down('back') : this.down('right') - this.down('left'); return d || (this.live() ? this.stick[k === 'fwd' ? 1 : 0] : 0); }
  mouse(b) { return this.live() && !this.g.ui.wheelOpen && this.btn.has(b); }
  mousePressed(b) { return this.live() && !this.g.ui.wheelOpen && this.bedge.has(b); }
  end() { this.edge.clear(); this.bedge.clear(); }
  label(code) { const c = this.real(code); return this.labels[c] || NICE[c] || c.replace('Key', ''); }

  // — Manette (disposition standard)
  padOff() { if (!this.pad) return; this.pad = false; this.stick = [0, 0]; this.g.ui.root.classList.remove('pad'); if (this.g.state === 'play' && !this.locked) this.lock(); }
  poll(dt) {
    const p = navigator.getGamepads && [...navigator.getGamepads()].find((q) => q?.connected && q.axes.length > 3 && q.buttons.length > 11); if (!p) { if (this.pad) { this.pad = false; this.stick = [0, 0]; this.clear(); this.g.ui.root.classList.remove('pad'); if (this.g.state === 'play') this.g.pause(); } return; }
    const { g } = this, b = p.buttons.map((q) => q.pressed || q.value > 0.4), was = this.was, hit = (i) => b[i] && !was[i], off = (i) => !b[i] && was[i], ax = (i) => (Math.abs(p.axes[i]) < DEAD ? 0 : Math.sign(p.axes[i]) * (Math.abs(p.axes[i]) - DEAD) / (1 - DEAD)); this.was = b; const lx = ax(0), ly = ax(1), rx = ax(2), ry = ax(3); if (!this.pad) { if (!b.some(Boolean) && !lx && !ly && !rx && !ry) return; this.pad = true; g.ui.root.classList.add('pad'); g.audio.start(); }
    if (g.state !== 'play') { this.stick = g.state === 'photo' ? [lx, -ly] : [0, 0]; if (g.state === 'photo') { g.photo.look(rx * Math.abs(rx) * dt * 900, ry * Math.abs(ry) * dt * 700); for (const [i, a] of [[0, 'jump'], [1, 'crouch']]) if (b[i]) this.keys.add(a); else this.keys.delete(a); if (hit(9) || hit(8)) g.photo.close(); return; } const x = (hit(15) - hit(14)) || this.nudge(0, lx, dt), y = (hit(13) - hit(12)) || this.nudge(1, ly, dt); if (x || y) this.nav(x, y); if (ry) g.ui.scroll(ry * dt * 900); if (hit(0)) { const e = document.activeElement; if (e && e !== document.body) e.click(); else this.nav(0, 1); } if (hit(1) || (hit(9) && g.state === 'pause')) g.onKey('Escape', ''); if (hit(4) || hit(5)) g.ui.tabs(hit(5) - hit(4)); return; }
    this.stick = [lx, -ly]; if (g.ui.wheelOpen) g.ui.wheelMove(rx * dt * 700 + lx * dt * 700, ry * dt * 700 + ly * dt * 700); else if (rx || ry) g.player.look(rx * (0.35 + Math.abs(rx) * 0.65) * dt * 1350, ry * (0.35 + Math.abs(ry) * 0.65) * dt * 950);
    if (hit(0)) { this.press('jump', performance.now()); this.keys.add('jump'); } if (off(0)) this.keys.delete('jump'); if (hit(1)) { this.press('crouch', 0); this.keys.add('crouch'); } if (off(1)) this.keys.delete('crouch'); if (hit(10)) this.keys.add('sprint'); if (Math.hypot(lx, ly) < 0.3) this.keys.delete('sprint');
    for (const [i, m] of [[7, 0], [6, 2]]) { if (hit(i)) { this.btn.add(m); this.bedge.add(m); } if (off(i)) this.btn.delete(m); } if (hit(4)) g.scroll(-1); if (hit(5)) g.scroll(1); for (const [i, k] of [[2, 'KeyB'], [3, 'KeyE'], [8, 'KeyG'], [11, 'KeyF'], [12, 'Tab'], [13, 'KeyX'], [14, 'KeyV'], [15, 'KeyT']]) if (hit(i)) g.onKey(k, ''); if (off(12)) g.onKeyUp('Tab'); if (hit(9)) g.pause();
  }
  /** Stick poussé dans un menu : un pas, puis répétition */
  nudge(i, v, dt) { const n = (this.rep ??= [0, 0]); if (Math.abs(v) < 0.5) { n[i] = 0; return 0; } if ((n[i] -= dt) > 0) return 0; n[i] = 0.22; return Math.sign(v); }
  /** Déplace le choix vers l'élément le plus proche dans une direction */
  nav(x, y) {
    const l = [...this.g.ui.screen.querySelectorAll('button:not(:disabled), input:not([type=file])')].filter((e) => e.offsetParent), a = document.activeElement; if (!l.length) return; if (!l.includes(a)) { l[0].focus(); return; }
    if (a.type === 'range' && x) { a.value = +a.value + x * (+a.step || 1); a.dispatchEvent(new Event('input', { bubbles: true })); return; } const r = a.getBoundingClientRect(), cx = r.x + r.width / 2, cy = r.y + r.height / 2; let best = null, bs = Infinity; for (const e of l) { if (e === a) continue; const q = e.getBoundingClientRect(), dx = q.x + q.width / 2 - cx, dy = q.y + q.height / 2 - cy, f = x ? dx * x : dy * y, s = x ? Math.abs(dy) : Math.abs(dx); if (f < 4) continue; const d = f + s * 2.2; if (d < bs) { bs = d; best = e; } } if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); this.g.audio.ui('tick'); }
  }
}
