// Minimap : le terrain vu de haut, tourné dans le sens du regard. Le foyer y figure toujours : à sa place, ou au bord dans sa direction.
import { h } from './dom.js';
import { B, PLANT, SHAPE, SOLID, faceTile } from '../world/blocks.js';

const VIEW = 52;            // rayon visible, en blocs
const SIZE = 336, R = SIZE / 2; // pixels du canevas (affiché deux fois plus petit)
const HALF = 4, SPAN = (HALF * 2 + 1) * 16; // chunks dessinés de part et d'autre du joueur
const WATER = [0.25, 0.56, 0.85]; // la texture de l'eau est presque blanche : sa teinte vient du shader
const BUDGET = 14;          // chunks recalculés au plus à chaque passage
const NEAR = []; for (let z = -HALF; z <= HALF; z++) for (let x = -HALF; x <= HALF; x++) NEAR.push([x, z]); NEAR.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));

/** Hauteur du dessus d'une colonne, toits en dalles et escaliers compris */
function surface(c, i) { const t = c.top[i]; for (let y = c.maxY; y > t; y--) { const id = c.blocks[i | y << 8] & 255; if (SHAPE[id] === 2 && SOLID[id] && !PLANT[id]) return y; } return t; }

export class Minimap {
  constructor(game) {
    this.g = game; this.cv = h('canvas', { width: SIZE, height: SIZE }); this.c = this.cv.getContext('2d'); this.distEl = h('span.chip', { hidden: true }); this.el = h('div.map', this.cv, this.distEl);
    this.land = h('canvas', { width: SPAN, height: SPAN }); this.lc = this.land.getContext('2d'); this.t = 0;
  }
  tick(dt) {
    const { g } = this, w = g.world, p = g.player.pos, cx = Math.floor(p.x) >> 4, cz = Math.floor(p.z) >> 4; if (g.ui.hidden) return;
    if (w !== this.w || cx !== this.cx || cz !== this.cz) { this.w = w; this.cx = cx; this.cz = cz; this.t = 0; this.lc.clearRect(0, 0, SPAN, SPAN); for (const [x, z] of NEAR) { const c = w.chunk(cx + x, cz + z); if (c?.map) this.put(c); } }
    if ((this.t -= dt) <= 0) { this.t = 0.1; let n = BUDGET; for (const [x, z] of NEAR) { const c = w.chunk(cx + x, cz + z); if (c && this.paint(c) && !--n) break; } }
    this.draw();
  }
  put(c) { this.lc.putImageData(c.map.img, (c.cx - this.cx + HALF) * 16, (c.cz - this.cz + HALF) * 16); }
  /** Redessine un chunk si son relief a changé (World remplace `top` à chaque modification) */
  paint(c) {
    const { w, g } = this, n = w.chunk(c.cx, c.cz - 1); w.topY(c.cx * 16, c.cz * 16); if (n) w.topY(n.cx * 16, n.cz * 16); if (c.map && c.map.top === c.top && c.map.north === n?.top) return false;
    const img = c.map?.img || new ImageData(16, 16), hs = new Uint8Array(256); for (let i = 0; i < 256; i++) hs[i] = surface(c, i);
    for (let i = 0; i < 256; i++) { // ombrage : une pente qui monte vers le sud s'éclaire
      const y = hs[i], up = i >= 16 ? hs[i - 16] : n ? surface(n, i + 240) : y, k = 0.94 + Math.max(-0.26, Math.min(0.2, (y - up) * 0.1)), v = c.blocks[i | y << 8], col = (v & 255) === B.water ? WATER : g.tileCol(faceTile(v, 0)); for (let q = 0; q < 3; q++) img.data[i * 4 + q] = col[q] * k * 255; img.data[i * 4 + 3] = 255;
    }
    c.map = { img, top: c.top, north: n?.top }; this.put(c); return true;
  }
  draw() {
    const { c, g } = this, p = g.player, yaw = p.yaw, s = Math.sin(yaw), k = Math.cos(yaw), z = R / VIEW, turn = (x, y) => [x * k - y * s, x * s + y * k];
    c.fillStyle = '#2b2136'; c.fillRect(0, 0, SIZE, SIZE); c.save(); c.translate(R, R); c.rotate(yaw); c.scale(z, z); c.imageSmoothingEnabled = false; c.drawImage(this.land, (this.cx - HALF) * 16 - p.pos.x, (this.cz - HALF) * 16 - p.pos.z); c.restore();
    c.lineJoin = 'round'; c.strokeStyle = '#2b2136';
    const [nx, ny] = turn(0, -(R - 24)); c.font = '900 26px Nunito, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 7; c.fillStyle = '#fff6e6'; c.strokeText('N', R + nx, R + ny); c.fillText('N', R + nx, R + ny);
    const at = g.base.at; if (at) this.home(...turn(at[0] + 0.5 - p.pos.x, at[2] + 0.5 - p.pos.z), z);
    c.lineWidth = 5; c.fillStyle = '#fff6e6'; c.beginPath(); c.moveTo(R, R - 15); c.lineTo(R + 11, R + 12); c.lineTo(R, R + 6); c.lineTo(R - 11, R + 12); c.closePath(); c.stroke(); c.fill();
    const d = at ? Math.round(Math.hypot(at[0] + 0.5 - p.pos.x, at[2] + 0.5 - p.pos.z)) : -1; if (d !== this.d) { this.d = d; this.distEl.hidden = d < 0; this.distEl.textContent = `Foyer · ${d} m`; }
  }
  /** Le foyer, en blocs par rapport au joueur ; hors de la carte, il reste au bord avec une flèche */
  home(x, y, z) {
    const { c } = this, l = Math.hypot(x, y) * z, max = R - 44, far = l > max, q = far ? max / l : 1, X = R + x * z * q, Y = R + y * z * q; this.mark = [X - R, Y - R, far]; c.lineWidth = 5; c.fillStyle = '#ffd15c';
    if (far) { c.save(); c.translate(X, Y); c.rotate(Math.atan2(y, x)); c.beginPath(); c.moveTo(38, 0); c.lineTo(16, -16); c.lineTo(16, 16); c.closePath(); c.stroke(); c.fill(); c.restore(); }
    c.beginPath(); c.arc(X, Y, 21, 0, 7); c.stroke(); c.fill(); c.fillStyle = '#2b2136'; c.beginPath(); for (const [a, b] of [[0, -14], [14, -1], [9, -1], [9, 11], [3, 11], [3, 3], [-3, 3], [-3, 11], [-9, 11], [-9, -1], [-14, -1]]) c.lineTo(X + a, Y + b); c.fill();
  }
}
