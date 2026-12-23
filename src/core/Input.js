// Clavier (positions physiques : ZQSD et WASD fonctionnent sans réglage) et souris.
const MAP = { KeyW: 'fwd', ArrowUp: 'fwd', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'jump', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyC: 'crouch' };
export class Input {
  constructor(game, el) {
    this.g = game; this.el = el; this.keys = new Set(); this.edge = new Set(); this.btn = new Set(); this.bedge = new Set(); this.locked = false; this.free = false; this.fails = 0; this.labels = {};
    const fr = (navigator.language || 'fr').toLowerCase().startsWith('fr'); Object.assign(this.labels, { Minus: '-', Equal: '=' }, fr && { KeyW: 'Z', KeyA: 'Q', KeyQ: 'A', Minus: ')' });
    navigator.keyboard?.getLayoutMap?.().then((m) => { for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyC', 'KeyE', 'KeyF', 'KeyR', 'KeyT', 'KeyH', 'KeyX', 'KeyB', 'Minus', 'Equal']) if (m.get(k)) this.labels[k] = m.get(k).toUpperCase(); game.ui?.refreshKeys(); }, () => {});
    const typing = (e) => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
    addEventListener('keydown', (e) => {
      if (typing(e)) { if (e.code === 'Escape') e.target.blur(); return; }
      const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (mod) { if (game.state === 'play' && (k === 'z' || k === 'y')) { e.preventDefault(); if (k === 'y' || e.shiftKey) game.history.redo(); else game.history.undo(); } if (k === 's') { e.preventDefault(); if (game.meta) game.save.save(false); } return; }
      if (['Tab', 'Space', 'F3', 'ArrowUp', 'ArrowDown'].includes(e.code) && game.state === 'play') e.preventDefault();
      const a = MAP[e.code]; if (a) { if (!e.repeat) { this.edge.add(a); if (a === 'jump') this.dbl(e.timeStamp); } this.keys.add(a); }
      if (!e.repeat) game.onKey(e.code, k);
    });
    addEventListener('keyup', (e) => { const a = MAP[e.code]; if (a) this.keys.delete(a); game.onKeyUp(e.code); });
    addEventListener('blur', () => this.clear());
    el.addEventListener('mousedown', (e) => { if (game.state !== 'play') return; e.preventDefault(); if (!this.locked && !this.free) { this.lock(); return; } this.btn.add(e.button); this.bedge.add(e.button); });
    addEventListener('mouseup', (e) => this.btn.delete(e.button));
    addEventListener('contextmenu', (e) => { if (!typing(e)) e.preventDefault(); });
    el.addEventListener('auxclick', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { if (game.state !== 'play' || !(this.locked || this.free)) return; let { movementX: x, movementY: y } = e; if (Math.abs(x) > 400 || Math.abs(y) > 400) return; if (game.ui.wheelOpen) game.ui.wheelMove(x, y); else game.player.look(x, y); });
    addEventListener('wheel', (e) => { if (game.state !== 'play' || !e.deltaY) return; game.scroll(Math.sign(e.deltaY)); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; if (this.locked) { this.fails = 0; this.ever = true; } else { this.clear(); if (game.state === 'play' && !this.free) game.pause(); } });
  }
  dbl(t) { if (t - (this.lastJump || -999) < 280) { this.g.player?.toggleFly(); this.lastJump = -999; } else this.lastJump = t; }
  lock() {
    if (this.free || this.locked) return; const fail = () => {
      if (!this.ever && (++this.fails >= 2 || !this.el.requestPointerLock)) { this.free = true; this.g.ui.toast('Souris libre : le navigateur refuse la capture du pointeur'); return; }
      if (this.g.state !== 'play') return; this.g.ui.toast('Cliquez dans le jeu pour reprendre'); // Chrome impose ~1,3 s d'attente après Échap
      clearTimeout(this.retry); this.retry = setTimeout(() => { if (this.g.state === 'play' && navigator.userActivation?.isActive) this.lock(); }, 1350);
    };
    try { const p = this.el.requestPointerLock?.(); if (p?.catch) p.catch(fail); else if (!this.el.requestPointerLock) fail(); } catch { fail(); }
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  clear() { this.keys.clear(); this.btn.clear(); this.edge.clear(); this.bedge.clear(); }
  live() { return this.g.state === 'play'; }
  down(a) { return this.live() && this.keys.has(a); }
  pressed(a) { return this.live() && this.edge.has(a); }
  axis(k) { return k === 'fwd' ? this.down('fwd') - this.down('back') : this.down('right') - this.down('left'); }
  mouse(b) { return this.live() && !this.g.ui.wheelOpen && this.btn.has(b); }
  mousePressed(b) { return this.live() && !this.g.ui.wheelOpen && this.bedge.has(b); }
  end() { this.edge.clear(); this.bedge.clear(); }
  label(code) { return this.labels[code] || code.replace('Key', ''); }
}
