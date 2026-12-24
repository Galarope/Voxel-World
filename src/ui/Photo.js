// Mode photo : le monde s'arrête, l'appareil vole librement. Heure, angle, inclinaison, ambiance, puis l'image s'enregistre.
import * as THREE from 'three';
import { h } from './dom.js';
import { clamp } from '../core/noise.js';

export const FILTERS = [['Naturel', 'none'], ['Vif', 'saturate(1.45) contrast(1.08)'], ['Doux', 'saturate(.78) brightness(1.08) contrast(.94)'], ['Chaud', 'sepia(.32) saturate(1.35) hue-rotate(-8deg)'], ['Froid', 'saturate(.9) hue-rotate(14deg) brightness(1.02)'], ['Ancien', 'sepia(.75) contrast(1.05)'], ['Noir et blanc', 'grayscale(1) contrast(1.15)']];
const REACH = 60; // distance maximale au joueur

export class Photo {
  constructor(game) { this.g = game; this.pos = new THREE.Vector3(); this.on = false; }
  open() {
    const { g } = this, c = g.camera; if (g.state !== 'play') return; g.tools.cancel(); g.tools.preview(false); g.ui.closeWheel(true); g.combat.draw = 0; g.state = 'photo'; g.input.unlock(); g.input.clear(); this.pos.copy(c.position); this.yaw = g.player.yaw; this.pitch = g.player.pitch; this.fov = g.settings.fov; this.roll = 0; this.hour = g.hour; this.filter = 'none'; this.vel = new THREE.Vector3(); g.ui.hud.hidden = true; g.ui.clearToasts(); this.draw(); this.apply();
  }
  close() { const { g } = this; if (g.state !== 'photo') return; g.renderer.domElement.style.filter = ''; g.camera.fov = g.settings.fov; g.camera.updateProjectionMatrix(); g.audio.ui('back'); g.resume(); }
  look(x, y) { const s = 0.0022 * this.g.settings.sens * this.fov / 75; this.yaw -= x * s; this.pitch = clamp(this.pitch - y * s, -1.555, 1.555); }
  apply() { this.g.renderer.domElement.style.filter = this.filter === 'none' ? '' : this.filter; }
  draw() {
    const { g } = this, { ui } = g, fmt = (v) => `${Math.floor(v)} h ${String(Math.floor((v % 1) * 60)).padStart(2, '0')}`, range = (k, label, a, b, st, f) => { const o = h('output', f(this[k])); return h('label.set', h('span', label), h('input', { type: 'range', id: 'ph-' + k, min: a, max: b, step: st, value: this[k], oninput: (e) => { this[k] = +e.target.value; o.textContent = f(this[k]); }, onchange: (e) => e.target.blur() }), o); };
    const chips = h('div.chips'), tint = () => chips.replaceChildren(...FILTERS.map(([n, f]) => h('button.chipb' + (f === this.filter ? '.on' : ''), { type: 'button', onclick: (e) => { this.filter = f; this.apply(); tint(); g.audio.ui('tick'); e.target.blur(); } }, n))); tint(); const L = (c) => h('kbd', g.input.label(c));
    ui.show('photo', (this.bar = h('section.card.photobar', h('div.body', h('div.cols', h('div', range('fov', 'Zoom', 12, 110, 1, (v) => Math.round(v) + '°'), range('roll', 'Inclinaison', -45, 45, 1, (v) => v + '°')), h('div', range('hour', 'Heure', 0, 23.9, 0.1, fmt))), chips, h('div.actions', ui.btn('Prendre la photo', () => this.shoot(), 'main'), ui.btn('Cacher ce panneau', () => this.hide()), ui.btn('Quitter', () => this.close()), h('small', 'Glisser pour viser · ', L('KeyW'), L('KeyA'), L('KeyS'), L('KeyD'), ' se déplacer · ', L('Space'), L('KeyC'), ' monter, descendre'))))));
    ui.back = null; let on = false; const s = ui.screen; s.onpointerdown = (e) => { if (e.target !== s) return; on = true; s.setPointerCapture(e.pointerId); if (this.bar.hidden) this.hide(false); }; s.onpointermove = (e) => { if (on && g.state === 'photo') this.look(-e.movementX * 1.3, -e.movementY * 1.3); }; s.onpointerup = () => { on = false; }; s.onwheel = (e) => { if (g.state !== 'photo') return; this.fov = clamp(this.fov * (e.deltaY < 0 ? 0.93 : 1.07), 12, 110); };
  }
  hide(v = true) { this.bar.hidden = v; if (v) this.g.ui.toast('Cliquez pour retrouver les réglages'); }
  tick(dt) {
    const { g } = this, k = g.input, c = g.camera, f = k.axis('fwd'), s = k.axis('side'), u = k.down('jump') - k.down('crouch'), sp = k.down('sprint') ? 22 : 7, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), e = 1 - Math.exp(-dt * 7);
    this.vel.x += ((-sy * cp * f + cy * s) * sp - this.vel.x) * e; this.vel.y += ((Math.sin(this.pitch) * f + u) * sp - this.vel.y) * e; this.vel.z += ((-cy * cp * f - sy * s) * sp - this.vel.z) * e; this.pos.addScaledVector(this.vel, dt); const p = g.player.pos, d = this.pos.distanceTo(p); if (d > REACH) this.pos.sub(p).multiplyScalar(REACH / d).add(p); this.pos.y = Math.max(2, this.pos.y);
    c.position.copy(this.pos); c.rotation.set(this.pitch, this.yaw, this.roll * Math.PI / 180); if (Math.abs(c.fov - this.fov) > 0.01) { c.fov = this.fov; c.updateProjectionMatrix(); } c.updateMatrixWorld();
  }
  /** Rend une image et la propose en PNG */
  async shoot() {
    const { g } = this; g.render(); const s = g.renderer.domElement, c = document.createElement('canvas'); c.width = s.width; c.height = s.height; const x = c.getContext('2d'); x.filter = this.filter; x.drawImage(s, 0, 0); this.last = c; const f = h('div.shutter'); g.ui.root.append(f); setTimeout(() => f.remove(), 450); g.audio.click(true); const b = await new Promise((r) => c.toBlob(r, 'image/png')); if (!b) return g.ui.toast('La photo a échoué', 'warn');
    g.stats.photos = (g.stats.photos || 0) + 1; const d = new Date(), a = h('a', { href: URL.createObjectURL(b), download: `VoxelWorld ${d.toLocaleDateString('fr-CA')} ${d.toLocaleTimeString('fr-FR').replaceAll(':', 'h').slice(0, 5)}.png` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); g.ui.toast('Photo enregistrée dans vos téléchargements');
  }
}
