// Interaction avec le monde : casser, poser, interagir, outils de construction rapide et aperçus.
import * as THREE from 'three';
import { B, BLOCKS, GRAVITY, OPAQUE, REPLACE, SOLID, faceTile, matId, matOf } from '../world/blocks.js';
import { collision, hitBox, rotateVoxel } from '../world/models.js';
import { DIR6, OPP, V, CH, SHIFT, offset, withShift } from '../world/constants.js';
import { anchor, pose } from '../world/pose.js';
import { overlapsBlock } from '../player/physics.js';
import { dropOf } from '../player/Inventory.js';
import { CubeBatch } from '../render/CubeBatch.js';
import { mats } from '../render/materials.js';
import { TOOLS, toolByKey, MAX_CELLS } from './shapes.js';
import { capture, rotate, SKIP } from './Blueprints.js';
import { FULL_OF, contents, isMicro, microable, toPattern } from '../world/micro.js';
import { SCALES, SIZES, SIZE_NAME, editable, flood, miniature, patch, segment, unitsAt } from './fine.js';
import { storeSettings } from '../core/settings.js';

const GHOSTS = 10000, NEXT = { 4: 2, 2: 1, 1: 4 }, WHOLE = 'Bloc entier';

/**
 * Ce qu'on tient en main décide de ce qu'on fait :
 *   'weapon' (aventure) frappe · 'pick', la pioche, casse · 'block' pose.
 * La barre met bout à bout l'équipement puis les neuf cases de blocs.
 */
export class BuildTools {
  constructor(game, scene) {
    this.g = game; this.scene = scene; this.hand = 'block'; this.gearHand = 'pick'; this.forms = { block: TOOLS[0], pick: TOOLS[0] }; this.prevTool = TOOLS[1]; this.points = []; this.removing = false; this.clip = null; this.hit = null; this.mine = 0; this.mineKey = ''; this.cool = 0; this.cells = []; this.key = '';
    this.scale = 4; this.hints = 0; this.drag = null;
    this.ghost = new CubeBatch(scene, GHOSTS, mats.ghost, { order: 5 }); this.ghost.mesh.receiveShadow = false;
    // Pré-passe de profondeur : l'aperçu paraît d'un seul tenant, sans faces internes
    this.pre = new THREE.InstancedMesh(this.ghost.mesh.geometry, mats.ghostDepth, GHOSTS); this.pre.instanceMatrix = this.ghost.mesh.instanceMatrix; this.pre.frustumCulled = false; this.pre.renderOrder = 4.5; scene.add(this.pre);
    const mk = (c, o) => { const l = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o, fog: false })); l.visible = false; l.renderOrder = 6; scene.add(l); return l; };
    this.outline = mk(0x1c1830, 0.75); this.region = mk(0xffffff, 0.95); this.region.material.depthTest = false;
  }
  dispose() { this.scene.remove(this.ghost.mesh, this.pre, this.outline, this.region); }
  get reach() { return this.g.mode === 'creative' ? 9 : 5.6; }
  get build() { return this.hand === 'block'; }
  get gear() { return this.g.mode === 'adventure' ? ['sword', 'hammer', 'bow', 'pick'] : ['pick']; }
  get tool() { return this.hand !== 'pick' ? this.forms.block : this.g.mode === 'creative' ? this.forms.pick : TOOLS[0]; }
  set tool(t) { this.forms[this.hand === 'pick' ? 'pick' : 'block'] = t; }
  get pickId() { return 'w:pick:' + (this.g.mode === 'creative' ? 1 : this.g.combat.lv.pick); }
  get handId() { return this.hand === 'block' ? this.g.inv.heldId : this.hand === 'pick' ? this.pickId : this.g.combat.handId; }
  setHand(hand) {
    const { g } = this; if (hand === 'weapon' && g.mode !== 'adventure') hand = 'pick'; if (hand === this.hand) return; this.hand = hand; if (hand !== 'block') this.gearHand = hand;
    this.cancel(); this.trail = null; this.mine = 0; g.combat.draw = 0; g.ui.mining(0); g.ui.info(''); g.inv.onChange(); g.ui.setTool(this.tool); g.audio.ui('tick');
  }
  /** Main par défaut du mode de jeu */
  ready() { const m = this.g.mode; this.gearHand = m === 'adventure' ? 'weapon' : 'pick'; this.hand = m === 'creative' ? 'block' : this.gearHand; this.cancel(); }
  setBuild(on) { this.setHand(on ? 'block' : this.gearHand); }
  /** Cases de la barre : équipement, puis blocs */
  get at() { const n = this.gear.length; return this.hand === 'block' ? n + this.g.inv.sel : this.hand === 'pick' ? n - 1 : this.g.combat.sel; }
  take(i) { const G = this.gear, n = G.length + 9; i = (i % n + n) % n; if (i >= G.length) { this.g.inv.select(i - G.length); this.setHand('block'); } else if (G[i] === 'pick') this.setHand('pick'); else { this.g.combat.select(i); this.setHand('weapon'); } }
  hint(t) { if (this.hints++ < 5) this.g.ui.toast(t); }
  get pickKey() { return this.g.ui.barKey(this.gear.length - 1); }
  setTool(key, enter = true) {
    const t = toolByKey[key]; if (!t) return;
    if (key === 'paste' && !this.clip) { this.g.ui.toast('Aucun plan : copiez une zone ou choisissez un plan dans l’inventaire (E)', 'warn'); return; }
    if (enter && (this.hand === 'weapon' || (this.hand === 'pick' && (this.g.mode !== 'creative' || ['paint', 'copy', 'paste'].includes(key))))) this.setHand('block');
    if (t !== this.tool) this.prevTool = this.tool; this.tool = t; this.cancel(); this.g.ui.setTool(t); this.g.audio.ui('tick');
  }
  // — Taille des cubes : bloc entier (4), ½ (2) ou ¼ (1)
  get size() { const s = this.g.settings.size; return SIZES.includes(s) ? s : 2; }
  get sizeLabel() { const k = this.tool.key; return k === 'copy' ? '' : k === 'paste' ? SIZE_NAME[this.scale] : this.size === 4 ? WHOLE : SIZE_NAME[this.size]; }
  /** Ce que la pioche enlève : un bloc entier (4), ½ ou ¼ */
  get dig() { const s = this.g.settings.dig; return [4, 2, 1].includes(s) ? s : 4; }
  /** Taille du morceau visé par la pioche. Un bloc déjà sculpté se défait cube par cube. */
  cut(v) { return !editable(v) ? 4 : this.dig === 4 && isMicro(v) ? Math.min(2, this.size) : this.dig; }
  cycleSize() { const { g } = this, k = this.tool.key; if (this.hand === 'weapon') return; if (this.hand === 'pick') { g.settings.dig = NEXT[this.dig]; storeSettings(g.settings); this.cancel(); g.ui.setTool(this.tool); g.audio.ui('tick'); return; } if (k === 'copy') return;
    if (k === 'paste') this.scale = SCALES[(SCALES.indexOf(this.scale) + 1) % 3]; else { g.settings.size = NEXT[this.size]; storeSettings(g.settings); this.cancel(); } g.ui.setTool(this.tool); g.audio.ui('tick');
  }
  get placeSize() { return microable(this.g.inv.placeId) ? this.size : 4; } // portes, dalles et mécanismes se posent entiers
  get regionSize() { return this.points.length ? this.locked : this.tool.key === 'copy' ? 4 : this.removing && this.hand === 'pick' ? this.dig : this.removing || !this.g.inv.placeId ? this.size : this.placeSize; }
  /** Suit-on la grille des cubes ? Toujours avec un bloc qui se subdivise ; entier, il comble ce qui reste d'une case entamée */
  get fine() { return this.regionSize < 4 || (!this.removing && this.tool.key !== 'copy' && microable(this.g.inv.placeId)); }
  /** Un bloc entier n'emmure ni ennemi ni bête */
  crowded(x, y, z) { return this.g.foes.blocked(x, y, z) || this.g.animals.blocked(x, y, z); }
  cancel() { this.points = []; this.slip = 0; this.drag = null; this.removing = this.hand === 'pick'; this.g.ui.info(''); }

  // — Orientation à la pose
  meta(b, hit, p) {
    const look = this.g.player.facing(), fy = p.y - hit.y;
    switch (b.orient) {
      case 'attach': return OPP[hit.face];
      case 'wall': return hit.face > 1 ? OPP[hit.face] : look;
      case 'slab': return hit.face === 1 || (hit.face > 1 && fy > 0.5) ? 1 : 0;
      case 'stairs': return (look - 2) | (hit.face === 1 || (hit.face > 1 && fy > 0.5) ? 4 : 0);
      case 'h4': return OPP[look] - 2;
      case 'h6': return OPP[look];
      case 'dir6': return b.key === 'inverter' ? look : hit.face;
      case 'door': return OPP[look] - 2;
    }
    return 0;
  }
  /** Où et comment poser l'objet tenu : au ras de la surface visée. → { x, y, z, v, shape? } ou { error } */
  poseAt(hit) {
    const { g } = this, w = g.world, id = g.inv.placeId, b = BLOCKS[id], v = V(id, this.meta(b, hit, hit.point)); if (!FULL_OF[b.key]) return pose(w, v, hit);
    const { p, a } = anchor(hit, id), c = p.map((q, i) => (i === a && hit.n[i] > 0 ? Math.ceil(q) : Math.floor(q))), r = { x: c[0], y: c[1], z: c[2], v: withShift(v, p.map((q, i) => Math.round((q - c[i]) * 8))) };
    r.shape = SHIFT(r.v) > 0 || !w.replaceable(r.x, r.y, r.z); return r; // dalles et escaliers décalés deviennent des mini-voxels
  }
  shapeUnits(v, x, y, z) { const o = offset(v), p = toPattern(v), out = []; for (let i = 0; i < 64; i++) if (p[i]) out.push((x + o[0]) * 4 + (i & 3), (y + o[1]) * 4 + (i >> 4), (z + o[2]) * 4 + (i >> 2 & 3)); return out; }
  placeShape(label, id, units, n) { const m = B[FULL_OF[BLOCKS[id].key]], r = this.patch(units, 1, m, 'add'); if (!r.list.length) return false; r.used = new Map([[id, n * 64]]); if (!this.applyFine(label, r, 1, { mat: m })) return false; this.g.stats.placed += n; return true; }

  // — Édition fine
  /** Écrit le résultat de patch(). free : ne compte ni coût ni gain */
  applyFine(label, r, size, { mat = 0, action, quiet } = {}) {
    const { g } = this, u = size / 4, rm = !mat, n = r.units.length; if (!r.list.length) return false;
    for (const [id, k] of r.used) if (g.inv.subs(id) < k) { g.ui.toast(`Pas assez de « ${BLOCKS[id].name} »`, 'warn'); return false; }
    for (const [id, k] of r.used) g.inv.takeSub(id, k);
    this.stroke = g.history.record(label, () => { for (const [id, k] of r.used) g.history.itemSub(id, -k); for (const [id, k] of r.lost) this.gainSub(id, k); for (const [x, y, z, v] of r.list) g.world.set(x, y, z, v); }, action);
    const every = Math.max(1, Math.ceil(n / 300)), src = r.src, at = (i) => [src[i] * u, src[i + 1] * u, src[i + 2] * u], [ax, ay, az] = at(r.units[0]), m0 = mat || [...r.lost.keys()][0];
    r.units.forEach((i, j) => { if (j % every) return; const [x, y, z] = at(i), t = Math.min(0.5, Math.hypot(x - ax, y - ay, z - az) * 0.03); g.fx.sub(rm ? 'out' : 'in', x, y, z, u, r.mats ? r.mats[i / 3] : m0, t); if (rm && j % (every * 4) === 0) g.fx.burst(x, y, z, m0, size === 1 ? 3 : 6, u); });
    if (!quiet) { const s = BLOCKS[m0].snd; if (n > 6) g.audio.build(s, Math.min(10, n)); else if (rm) g.audio.break(s, ax, ay, az, 0.45); else g.audio.place(s, ax, ay, az); }
    g.hand.hit(); return true;
  }
  patch(units, size, mat, mode) { const r = patch(this.g.world, units, size, mat, mode, this.g.player); r.src = units; return r; }
  gainSub(id, n) { const { g } = this, d = dropOf(id); if (g.mode === 'creative' || !d) return; if (g.inv.addSub(d, n) === 0) g.history.itemSub(d, n); else g.ui.toast('Inventaire plein', 'warn'); }
  gain(v) { if (isMicro(v)) for (const [id, n] of contents(v)) this.gainSub(id, n); else this.gainSub(v & 255, 64); }
  /** Tracé à main levée : tant que le bouton reste enfoncé, on reste dans la même couche et un seul Ctrl+Z annule tout */
  trace(first, unit, h, size, mat) {
    const ax = h.n.findIndex((q) => q), k = 'xyz'[ax], s = this.trail; if (!first && (!s || s.size !== size || s.k !== k || s.c !== unit[k] || s.rm !== !mat)) return false;
    const at = unit.x + ',' + unit.y + ',' + unit.z; if (!first && s.put === at) return false; // déjà posé là : du sable qui tombe n'en rappelle pas d'autre
    const near = !first && Math.max(Math.abs(unit.x - s.last.x), Math.abs(unit.y - s.last.y), Math.abs(unit.z - s.last.z)) <= 24; let q = near ? segment(s.last, unit) : [unit.x, unit.y, unit.z]; if (mat && size === 4) q = q.filter((_, i) => { const j = i - i % 3; return !this.crowded(q[j], q[j + 1], q[j + 2]); });
    const r = this.patch(q, size, mat, mat ? 'add' : 'remove');
    if (first) this.trail = { size, k, c: unit[k], rm: !mat, last: unit, act: null }; const t = this.trail; t.last = unit; if (!r.list.length) return false;
    if (!this.applyFine(mat ? 'Pose' : 'Sculpture', r, size, { mat, action: t.act?.live ? t.act : undefined })) return false; t.act = this.stroke; t.put = at; this.g.stats[mat ? 'placed' : 'broken']++; return true;
  }

  // — Actions unitaires
  placeAt(hit, say = true) {
    const { g } = this, w = g.world, id = g.inv.placeId; if (!id) return false;
    if (g.foes.list.length && SOLID[id] && g.foes.blocked(hit.x + hit.n[0], hit.y + hit.n[1], hit.z + hit.n[2])) return false;
    const b = BLOCKS[id], c = w.get(hit.x, hit.y, hit.z);
    // Deux dalles identiques se combinent en bloc plein
    if (b.model === 'slab' && (c & 255) === id && ((c >> 8) & 1 ? hit.face === 1 : hit.face === 0)) return this.commit('Pose', [[hit.x, hit.y, hit.z, B[FULL_OF[b.key]]]], id, 1);
    const q = this.poseAt(hit); if (q.error) { if (say) g.ui.toast(q.error, 'warn'); return false; } const { x, y, z, v } = q; if (y < 1 || y >= CH || overlapsBlock(g.player, x, y, z, collision(v))) return false;
    if (q.shape) return this.placeShape('Pose', id, this.shapeUnits(v, x, y, z), 1);
    if (g.animals.blocked(x, y, z) && SOLID[id]) return false;
    if (b.orient === 'door') {
      const f = (v >> 8) & 3, left = DIR6[[5, 2, 3, 4][f]]; // battants jumeaux : charnière opposée
      const n = w.get(x + left[0], y, z + left[2]), m = BLOCKS[n & 255].orient === 'door' && ((n >> 8) & 3) === f && !((n >> 8) & 16) ? 16 : 0;
      return this.commit('Porte', [[x, y, z, v | m << 8], [x, y + 1, z, v | (m | 4) << 8]], id, 1);
    }
    return this.commit('Pose', [[x, y, z, v]], id, 1);
  }
  commit(label, list, id, cost) {
    const { g } = this; if (!g.inv.take(id, cost)) { g.ui.toast(`Pas assez de « ${BLOCKS[id].name} »`, 'warn'); return false; }
    g.history.record(label, () => { g.history.item(id, -cost); for (const [x, y, z, v] of list) { g.world.set(x, y, z, v); g.fx.place(x, y, z, v); } });
    const [x, y, z, v] = list[0]; g.audio.place(matOf(v).snd, x + 0.5, y + 0.5, z + 0.5); g.hand.hit(); g.stats.placed += list.length;
    if (GRAVITY[v & 255] === 0) g.fx.dust(x + 0.5, y, z + 0.5, v, 3); return true;
  }
  breakAt(x, y, z, quiet) {
    const { g } = this, w = g.world, v = w.get(x, y, z), id = v & 255; if (!id || matOf(v).hard === Infinity) return false; if (id === B.chest && g.mode !== 'creative' && !((v >> 8) & 8)) { g.ui.toast('Ouvrez d’abord ce coffre : clic droit'); return false; } if (id === B.phantom && g.mode !== 'creative' && w.gen.gateAt(x, y, z)) { g.ui.toast('Cette grille ne cède qu’à son levier : suivez le câble'); return false; }
    g.history.record('Destruction', () => this.remove(x, y, z, v));
    if (!quiet) { g.audio.break(matOf(v).snd, x + 0.5, y + 0.5, z + 0.5); g.fx.burst(x, y, z, v); g.fx.vanish(x, y, z, v); }
    g.stats.broken++; return true;
  }
  remove(x, y, z, v) { // retire un bloc (et l'autre moitié d'une porte) et donne le butin ; à appeler dans record()
    const { g } = this, w = g.world, b = BLOCKS[v & 255]; w.set(x, y, z, 0);
    if (b.orient === 'door') { const y2 = y + ((v >> 8) & 4 ? -1 : 1); if ((w.get(x, y2, z) & 255) === b.id) w.set(x, y2, z, 0); }
    this.loot(x, y, z, v);
  }
  loot(x, y, z, v) {
    const { g } = this, crop = g.farm.yields(v); if (crop) { if (g.mode !== 'creative') for (const [id, n] of crop) g.pickups.drop(id, n, x + 0.5, y + 0.4, z + 0.5); return; } if (g.mode === 'creative') return; if (isMicro(v)) { this.gain(v); g.fx.fly(x, y, z, matId(v)); g.audio.pickup(); return; } const id = dropOf(v & 255); if (!id) return;
    if (g.inv.add(id, 1) === 0) { g.history.item(id, 1); g.fx.fly(x, y, z, id); g.audio.pickup(); } else g.ui.toast('Inventaire plein', 'warn');
  }

  // — Régions (outils à plusieurs points)
  aimPoint() { // cellule visée pour le prochain point, selon l'outil et l'ancrage
    const { g, tool, points } = this, h = this.hit, e = g.player.eye, d = g.player.forward, s = this.regionSize, u = s / 4;
    if (!points.length) {
      const fine = this.fine, far = fine ? this.fineHit : this.farHit; this.slip = 0; if (!far) return null;
      if (fine) { const q = unitsAt(far, s); return this.removing || g.input.down('crouch') ? q.inside : q.outside; }
      if (this.removing || tool.key === 'copy' || g.input.down('crouch')) return { x: far.x, y: far.y, z: far.z };
      if (g.inv.placeId && !['door', 'attach'].includes(BLOCKS[g.inv.placeId].orient)) { const q = this.poseAt(far); if (!q.error) { this.slip = SHIFT(q.v) << 16; return { x: q.x, y: q.y, z: q.z }; } } // toute la région suit le décalage du premier point
      return REPLACE[far.v & 255] ? { x: far.x, y: far.y, z: far.z } : { x: far.x + far.n[0], y: far.y + far.n[1], z: far.z + far.n[2] };
    }
    const a = points[0], c = [a.x + 0.5, a.y + 0.5, a.z + 0.5], o = [e.x / u, e.y / u, e.z / u], MAX = s < 4 ? 128 : 64;
    const plane = (ax, val, lim = 90) => { if (Math.abs(d[ax]) < 1e-4) return null; const t = (val - o[ax]) / d[ax]; if (t < 0 || t > lim / u) return null; const p = [0, 1, 2].map((i) => o[i] + d[i] * t); return { x: Math.floor(p[0]), y: Math.floor(p[1]), z: Math.floor(p[2]), t }; };
    const lim = (p) => { for (const k of ['x', 'y', 'z']) p[k] = Math.max(a[k] - MAX, Math.min(a[k] + MAX, p[k])); p.y = Math.max(1 / u, Math.min(CH / u - 1, p.y)); return p; };
    if (points.length === 2) { // hauteur d'un volume : plan vertical face à la caméra passant par le 2e coin
      const q = points[1], ax = Math.abs(d[0]) > Math.abs(d[2]) ? 0 : 2, p = plane(ax, (ax ? q.z : q.x) + 0.5, 140); return lim({ x: q.x, y: p ? p.y : a.y + Math.round(g.player.pitch * 12 / u), z: q.z });
    }
    if (tool.plane === 'line') { // axe dont la droite passe au plus près du regard
      let best = null, bd = Infinity;
      for (let ax = 0; ax < 3; ax++) {
        const w0 = [0, 1, 2].map((i) => o[i] - c[i]), b = d[ax], dd = w0[0] * d[0] + w0[1] * d[1] + w0[2] * d[2], den = 1 - b * b; if (den < 1e-4) continue;
        const t = (b * w0[ax] - dd) / den, s = w0[ax] + t * b; if (t < 0) continue;
        const dist = Math.hypot(...[0, 1, 2].map((i) => o[i] + d[i] * t - c[i] - (i === ax ? s : 0))) / Math.max(1, t) ** 0.5; if (dist < bd) { bd = dist; best = [ax, s]; }
      }
      const p = { ...a }; if (best) p['xyz'[best[0]]] += Math.round(best[1]); return lim(p);
    }
    if (tool.plane === 'wall') { const ax = Math.abs(d[0]) > Math.abs(d[2]) ? 0 : 2, p = plane(ax, c[ax]); if (!p) return this.lastAim || { ...a }; p[ax ? 'z' : 'x'] = ax ? a.z : a.x; return lim(p); }
    const p = plane(1, h && Math.abs(d[1]) < 0.05 ? h.point.y / u : c[1]); if (!p) return this.lastAim || { ...a }; p.y = a.y; return lim(p);
  }
  corners() { // coins courants de la région
    const { points: p, tool } = this, q = this.aimPoint(); if (!q) return null; this.lastAim = q;
    if (!p.length) return [q, q]; if (p.length === 1) return [p[0], tool.steps === 3 ? { ...q, y: p[0].y } : q]; return [p[0], q];
  }
  regionClick(remove) {
    const { g, tool } = this;
    if (this.points.length && remove !== this.removing) { this.cancel(); g.audio.ui('back'); return; }
    if (!this.points.length) { if (remove && g.mode !== 'creative') return g.ui.toast('Ici, on casse les blocs un par un (ou à la TNT !)', 'warn'); this.removing = remove && tool.key !== 'copy'; }
    const c = this.corners(); if (!c) return;
    if (this.points.length < tool.steps - 1) { if (!this.points.length) { this.locked = this.regionSize; this.drag = { t: g.clock, a: c[0] }; } this.points.push(this.points.length ? c[1] : c[0]); g.audio.ui('tick'); return; }
    if (tool.key === 'copy') { const bp = capture(g.world, c[0], c[1]); this.cancel(); if (bp.data.every((v) => v === SKIP)) return g.ui.toast('La zone est vide', 'warn'); if (bp.data.length > 60000) return g.ui.toast('Zone trop grande', 'warn'); this.clip = bp; this.setTool('paste'); g.ui.toast('Zone copiée — ouvrez l’inventaire (E) › Plans pour l’enregistrer'); g.audio.ui('ok'); return; }
    this.applyCells(tool.cells(c[0], c[1]), this.removing); this.cancel();
  }
  applyCells(cells, remove) {
    const { g } = this, w = g.world, id = g.inv.placeId, n = cells.length / 3, s = this.regionSize, max = s < 4 ? MAX_CELLS : 16384; if (n > max) return g.ui.toast(`Zone trop grande (maximum ${max.toLocaleString('fr-FR')} ${s < 4 ? 'cubes' : 'blocs'})`, 'warn');
    if (!remove && !id) return g.ui.toast('Choisissez d’abord un bloc', 'warn');
    if (!remove && (BLOCKS[id].orient === 'door' || BLOCKS[id].orient === 'attach')) return g.ui.toast('Ce bloc se pose à l’unité', 'warn');
    if (this.fine) { const r = this.patch(cells, s, id, remove ? 'remove' : 'add'); if (!r.list.length) return g.ui.toast('Rien à modifier ici'); if (this.applyFine(`${this.tool.name}${s < 4 ? ' ' + SIZE_NAME[s] : ''} (${r.units.length})`, r, s, { mat: remove ? 0 : id })) g.stats[remove ? 'broken' : 'placed'] += r.units.length; return; }
    const list = [], v = remove ? 0 : V(id, this.regionMeta(id)) | this.slip;
    if (!remove && SHIFT(v) && FULL_OF[BLOCKS[id].key]) { const u = []; for (let i = 0; i < cells.length; i += 3) for (const q of this.shapeUnits(v, cells[i], cells[i + 1], cells[i + 2])) u.push(q); if (!this.placeShape(`${this.tool.name} (${n})`, id, u, n)) g.ui.toast('Rien à modifier ici'); return; }
    for (let i = 0; i < cells.length; i += 3) { const [x, y, z] = [cells[i], cells[i + 1], cells[i + 2]], c = w.get(x, y, z); if (remove ? c && (c & 255) !== B.bedrock : REPLACE[c & 255] && !overlapsBlock(g.player, x, y, z, collision(v))) list.push([x, y, z, v, c]); }
    if (!list.length) return g.ui.toast('Rien à modifier ici');
    if (!remove && !g.inv.take(id, list.length)) return g.ui.toast(`Il faut ${list.length} × « ${BLOCKS[id].name} » (vous en avez ${g.inv.count(id)})`, 'warn');
    this.bulk(`${this.tool.name} (${list.length})`, list, () => { if (!remove) g.history.item(id, -list.length); });
    if (remove) { g.audio.break(matOf(list[0][4]).snd); g.stats.broken += list.length; } else { g.audio.build(BLOCKS[id].snd, Math.min(10, list.length)); g.stats.placed += list.length; }
  }
  regionMeta(id) { const b = BLOCKS[id], f = { face: 0, y: 0, point: { y: 0 } }; return this.meta(b, f, { y: 0 }); }
  bulk(label, list, extra) { // écriture groupée avec animation en vague
    const { g } = this, n = list.length, every = Math.max(1, Math.ceil(n / 400)), [ax, ay, az] = list[0];
    g.history.record(label, () => { extra?.(); list.forEach(([x, y, z, v, old], i) => { g.world.set(x, y, z, v); if (i % every) return; const t = Math.min(0.5, Math.hypot(x - ax, y - ay, z - az) * 0.018); if (v & 255) g.fx.place(x, y, z, v, t); else if (old & 255) { g.fx.vanish(x, y, z, old, t * 0.4); if (i % (every * 4) === 0) g.fx.burst(x, y, z, old, 6); } }); });
    g.hand.hit();
  }
  paint(single) {
    const { g } = this, h = this.farHit, w = g.world, id = g.inv.placeId; if (!h || !id) return; const from = h.v & 255; if (from === id || from === B.bedrock) return;
    if (!microable(id) || !editable(h.v)) return g.ui.toast('Le pinceau ne fonctionne qu’avec des blocs pleins', 'warn');
    const s = single ? this.size : 1, q = unitsAt(h, s).inside, r = this.patch(single ? [q.x, q.y, q.z] : flood(w, q, g.mode === 'creative' ? 12000 : 3000), s, id, 'paint'); if (r.list.length) this.applyFine('Pinceau', r, s, { mat: id }); // une couche d'un quart de bloc
  }
  /** Maquette du plan à la taille choisie */
  get mini() { const { clip, scale: size } = this; if (this.miniOf !== clip || this.miniSize !== size) { this.miniOf = clip; this.miniSize = size; this.miniData = miniature(clip, size); } return this.miniData; }
  miniOrigin() { const h = this.fineHit, m = this.mini; if (!h) return null; const q = unitsAt(h, 1).outside, o = (ax, k, len) => (h.n[ax] ? q[k] - (h.n[ax] < 0 ? len - 1 : 0) : q[k] - (len >> 1)); return { x: o(0, 'x', m.w), y: h.n[1] < 0 ? q.y - m.h + 1 : q.y, z: o(2, 'z', m.d) }; }
  pasteMini() {
    const { g, mini: m } = this, o = this.miniOrigin(); if (!o) return; const units = m.units.map((n, i) => n + (i % 3 === 0 ? o.x : i % 3 === 1 ? o.y : o.z)), r = this.patch(units, 1, (i) => m.mats[i], 'add'); r.mats = m.mats;
    const miss = [...r.used].filter(([id, n]) => g.inv.subs(id) < n); if (miss.length) return g.ui.toast('Il manque : ' + miss.slice(0, 4).map(([id, n]) => `${Math.ceil((n - g.inv.subs(id)) / 64)} × ${BLOCKS[id].name}`).join(', ') + (miss.length > 4 ? '…' : ''), 'warn');
    if (!r.list.length) return g.ui.toast('Pas de place ici', 'warn'); this.applyFine(`Maquette « ${this.clip.name} »`, r, 1, { mat: m.mats[0] }); g.stats.placed += r.units.length; g.fx.confetti((o.x + m.w / 2) / 4, o.y / 4 + 0.5, (o.z + m.d / 2) / 4, 20);
  }
  pasteOrigin() { const h = this.farHit, c = this.clip; if (!h || !c) return null; const y = REPLACE[h.v & 255] ? h.y : h.y + Math.max(0, h.n[1]) - (h.n[1] < 0 ? c.h : 0), k = Math.max(c.w, c.d) / 2; return { x: h.x + Math.round(h.n[0] * k) - (c.w >> 1), y, z: h.z + Math.round(h.n[2] * k) - (c.d >> 1) }; }
  paste() {
    if (this.scale < 4) return this.pasteMini();
    const { g, clip } = this, o = this.pasteOrigin(), w = g.world; if (!o) return; const list = [], need = new Map();
    for (let i = 0; i < clip.data.length; i++) { const raw = clip.data[i]; if (raw === SKIP) continue; const v = g.inv.infinite ? raw : g.farm.plain(raw), x = o.x + (i % clip.w), z = o.z + ((i / clip.w | 0) % clip.d), y = o.y + (i / (clip.w * clip.d) | 0); if (y < 1 || y >= CH) continue; const c = w.get(x, y, z); if (c === v || (c & 255) === B.bedrock) continue; list.push([x, y, z, v, c]); const id = g.farm.cost(v & 255); if (id && id !== B.water && !(BLOCKS[id].orient === 'door' && (v >> 8) & 4)) { if (isMicro(v)) for (const [m, n] of contents(v)) need.set(m, (need.get(m) || 0) + n); else need.set(id, (need.get(id) || 0) + 64); } }
    if (!list.length) return;
    if (!g.inv.infinite) { const miss = [...need].filter(([id, n]) => g.inv.subs(id) < n); if (miss.length) return g.ui.toast('Il manque : ' + miss.slice(0, 4).map(([id, n]) => `${Math.ceil((n - g.inv.subs(id)) / 64)} × ${BLOCKS[id].name}`).join(', ') + (miss.length > 4 ? '…' : ''), 'warn'); for (const [id, n] of need) g.inv.takeSub(id, n); }
    this.bulk(`Plan « ${clip.name} »`, list, () => { for (const [id, n] of need) g.history.itemSub(id, -n); }); g.audio.build('wood', 12); g.fx.confetti(o.x + clip.w / 2, o.y + 1, o.z + clip.d / 2, 40); g.stats.placed += list.length;
    const p = g.player; if (overlapsBlock(p, 0, 0, 0, [[o.x, o.y, o.z, o.x + clip.w, o.y + clip.h, o.z + clip.d]])) { let y = Math.floor(p.pos.y); while (y < CH && (w.collisionBoxes(Math.floor(p.pos.x), y, Math.floor(p.pos.z)).length || w.collisionBoxes(Math.floor(p.pos.x), y + 1, Math.floor(p.pos.z)).length)) y++; p.teleport(p.pos.x, y + 0.01, p.pos.z); }
  }
  rotate() { // R : tourne le plan, ou le bloc visé
    const { g } = this; if (this.tool.key === 'paste' && this.clip) { this.clip = rotate(this.clip); g.audio.ui('tick'); return; }
    const h = this.hit; if (!h) return; if (isMicro(h.v)) { const v = rotateVoxel(h.v); g.history.record('Rotation', () => g.world.set(h.x, h.y, h.z, v)); g.audio.ui('tick'); return; } const b = BLOCKS[h.v & 255]; let m = h.v >> 8;
    if (b.orient === 'dir6') m = (m & ~7) | (((m & 7) + 1) % 6); else if (b.orient === 'h6') m = 2 + (((m & 7) - 1) & 3); else if (b.orient === 'stairs') m = (m & ~7) | (((m & 7) + 1) & 7); else if (b.orient === 'h4') m = (m & ~3) | ((m + 1) & 3); else if (b.orient === 'slab') m ^= 1; else return;
    g.history.record('Rotation', () => g.world.set(h.x, h.y, h.z, V(b.id, m))); g.fx.place(h.x, h.y, h.z, V(b.id, m)); g.audio.ui('tick');
  }

  // — Boucle
  update(dt) {
    const { g } = this, k = g.input, active = g.state === 'play';
    this.hit = active ? g.player.target(this.reach) : null; this.farHit = active && this.tool.key !== 'single' ? g.player.target(g.mode === 'creative' ? 48 : 16) : this.hit;
    this.fineHit = active && this.hand !== 'weapon' ? g.player.target(this.tool.key === 'single' ? this.reach : g.mode === 'creative' ? 48 : 16, true) : null; // les herbes ne gênent pas la pose fine
    const max = this.hit ? this.hit.t : 4.5, who = (this.who = active ? g.village.target(max) : null), ride = (this.ride = active && !who ? g.rides.target(max) : null), beast = active && !who && !ride ? g.animals.target(max) : null; this.beast = beast;
    this.cool -= dt; const l1 = k.mousePressed(0), r1 = k.mousePressed(2), L = k.mouse(0) || l1, R = k.mouse(2) || r1; // un clic plus court qu'une image compte aussi
    if (active) {
      if (this.hand !== 'weapon' && l1 && g.combat.on && g.combat.front(3.2, 0.3)) this.setHand('weapon'); // un ennemi en face : on dégaine
      if (this.build && r1 && BLOCKS[g.inv.heldId]?.key === 'potion') g.combat.drink();
      if (k.mousePressed(1) && this.hit) { const s = unitsAt(this.hit, 1).inside, id = isMicro(this.hit.v) ? g.world.getSub(s.x, s.y, s.z) : this.hit.v & 255; g.inv.pick(id); g.audio.ui('tick'); if (g.inv.heldId === id) this.setHand('block'); else g.ui.toast(`Pas de « ${BLOCKS[id].name} » dans votre sac`); }
      if (who && r1) { g.village.talk(who); g.hand.hit(); } else if (ride && (r1 || (l1 && !g.combat.armed))) { if (r1) g.rides.mount(ride); else g.rides.pick(ride); g.hand.hit(); this.cool = 0.25; } else if (beast && (r1 || (l1 && !(g.combat.armed && g.combat.sel === 2))) && !g.combat.draw) { if (r1) { if (!this.build || !g.animals.offer(beast, g.inv.heldId)) { if (!g.rides.mount(beast)) g.animals.pet(beast); } } else g.animals.poke(beast); g.hand.hit(); this.cool = 0.25; } else if (R && this.build && !this.points.length && BLOCKS[g.inv.heldId]?.item && !(this.hit && this.usable(this.hit)) && g.farm.hold(g.inv.heldId, r1, dt)) { this.cool = 0.2; } else if (g.combat.armed) g.combat.control(dt, L, l1, r1, this.hit); else if (this.hand === 'pick') this.pickaxe(dt, L, l1, r1); else this.place(dt, L, R, l1, r1);
    } else this.mine = 0;
    this.preview(active);
  }
  usable(h) { return (BLOCKS[h.v & 255].use || this.g.farm.ripe(h.v)) && !this.g.input.down('crouch'); }
  use(h) { this.g.interact(h); this.g.hand.hit(); this.cool = 0.25; }
  /** Pioche en main : le clic gauche casse, le clic droit utilise */
  pickaxe(dt, L, l1, r1) {
    const { hit: h, tool } = this; if (r1) { if (this.points.length) return this.drop(); if (h && this.usable(h)) return this.use(h); }
    if (tool.key === 'single') this.single(dt, L, false, l1, false); else if (l1) this.regionClick(true); else this.pulled(L);
  }
  /** Bloc en main : le clic droit pose, le clic gauche annule le tracé en cours */
  place(dt, L, R, l1, r1) {
    const { g, hit: h } = this, k = this.tool.key; if (r1 && h && this.usable(h) && !this.points.length) return this.use(h);
    if (k === 'paste') { if (r1) this.paste(); else if (l1) this.setTool('single'); return; } if (k === 'paint') { if (r1) this.paint(false); else if (l1) this.paint(true); return; }
    if (l1) { if (this.points.length) return this.drop(); if (h) { g.hand.hit(); this.hint(`Pour casser, prenez la pioche : touche ${this.pickKey}`); } }
    if (k === 'single') this.single(dt, false, R, false, r1); else if (r1) this.regionClick(false); else this.pulled(R);
  }
  drop() { this.cancel(); this.g.audio.ui('back'); }
  /** Tracé d'un seul geste : on appuie, on tire, on relâche */
  pulled(held) {
    const d = this.drag; if (!d || held) return; this.drag = null; if (this.g.clock - d.t < 0.3) return; const c = this.corners(); if (c && (c[1].x !== d.a.x || c[1].y !== d.a.y || c[1].z !== d.a.z)) this.regionClick(this.removing);
  }
  single(dt, L, R, l1, r1) {
    const { g, hit: h } = this, ps = this.placeSize, fine = microable(g.inv.placeId), bs = h ? this.cut(h.v) : 4; if (!L && !R) this.trail = null;
    if (R && fine && !(h && this.usable(h) && !this.trail)) { // sur la grille des cubes
      const f = this.fineHit; if (r1 && !f) g.hand.hit(); if (f && (r1 || this.cool <= 0)) { this.trace(r1, unitsAt(f, ps).outside, f, ps, g.inv.placeId); this.cool = r1 ? 0.22 : 0.02; }
    } else if (R && h && (r1 || this.cool <= 0)) { if (this.usable(h)) { if (r1) this.use(h); } else { this.placeAt(h, r1); this.cool = r1 ? 0.26 : 0.13; } } else if (r1 && !h) g.hand.hit();
    if (!L) { this.mine = 0; this.mineKey = ''; g.ui.mining(0); return; }
    if (l1) g.hand.hit(); if (!h) { this.mine = 0; g.ui.mining(0); return; }
    if (bs < 4 && g.mode === 'creative') { if (l1 || this.cool <= 0) { this.trace(l1, unitsAt(h, bs).inside, h, bs, 0); this.cool = l1 ? 0.22 : 0.02; } return; }
    if (g.mode === 'creative') { if (l1 || this.cool <= 0) { this.breakAt(h.x, h.y, h.z); g.hand.hit(); this.cool = l1 ? 0.28 : 0.13; } return; }
    const q0 = bs < 4 ? unitsAt(h, bs).inside : h, s1 = unitsAt(h, 1).inside, key = bs + ':' + q0.x + ',' + q0.y + ',' + q0.z, b = bs < 4 ? BLOCKS[g.world.getSub(s1.x, s1.y, s1.z)] || matOf(h.v) : matOf(h.v); if (key !== this.mineKey) { this.mineKey = key; this.mine = 0; } if (b.hard === Infinity) return;
    this.mine += dt * g.combat.mineRate(b); g.hand.hit(); const q = this.mine / (b.hard * (bs === 1 ? 0.14 : bs === 2 ? 0.35 : 1));
    if ((this.tick = (this.tick || 0) - dt) <= 0) { this.tick = 0.19; g.audio.hit(b.snd); for (let i = 0; i < 3; i++) g.fx.chip(h.point, h.n, h.v); }
    g.ui.mining(Math.min(1, q)); if (q >= 1) { if (bs < 4) this.trace(true, q0, h, bs, 0); else this.breakAt(h.x, h.y, h.z); this.mine = 0; g.ui.mining(0); }
  }

  preview(active) {
    const { g, tool, ghost, outline, region } = this, h = this.hit, id = g.inv.placeId, w = g.world; ghost.begin(); outline.visible = region.visible = false; const pulse = 0.5 + 0.12 * Math.sin(g.clock * 5);
    const setBox = (l, x0, y0, z0, x1, y1, z1, e = 0.004) => { l.visible = true; l.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); l.scale.set(x1 - x0 + e, y1 - y0 + e, z1 - z0 + e); };
    const around = (v, x, y, z, s = 0) => { const b = hitBox(v, w.mask(x, y, z, v & 255)); setBox(outline, x + b[0] - s, y + b[1] - s, z + b[2] - s, x + b[3] + s, y + b[4] + s, z + b[5] + s, 0.008); }, ink = (c, o) => { outline.material.color.set(c); outline.material.opacity = o; };
    if (active && (this.hand === 'weapon' || tool.key === 'single')) {
      const use = h && this.usable(h); ink(0x1c1830, 0.75);
      if (use) around(h.v, h.x, h.y, h.z); else if (h && this.hand === 'pick') { // ce que la pioche va enlever, exactement
        const bs = this.cut(h.v), u = bs / 4, s = this.mine > 0 && g.mode !== 'creative' ? Math.sin(this.mine * 40) * 0.012 : 0; if (bs === 4) around(h.v, h.x, h.y, h.z, s); else { const q = unitsAt(h, bs).inside; setBox(outline, q.x * u - s, q.y * u - s, q.z * u - s, (q.x + 1) * u + s, (q.y + 1) * u + s, (q.z + 1) * u + s, 0.008); }
      } else if (id && this.build) { // où le bloc va se poser, exactement — en rouge s'il n'y a pas la place
        if (microable(id)) { const f = this.fineHit, u = this.placeSize / 4; if (f) { const q = unitsAt(f, this.placeSize).outside, ok = q.y * u >= 1 && !overlapsBlock(g.player, q.x * u, q.y * u, q.z * u, [[0, 0, 0, u, u, u]]) && !(u === 1 && this.crowded(q.x, q.y, q.z)); ink(ok ? 0xffffff : 0xff4a3c, 0.95); setBox(outline, q.x * u, q.y * u, q.z * u, (q.x + 1) * u, (q.y + 1) * u, (q.z + 1) * u, 0.012); if (ok) ghost.addVoxel(id, (q.x + 0.5) * u, (q.y + 0.5) * u, (q.z + 0.5) * u, u * 0.985, 1, 0.2, 0.06, pulse); } } else if (h) {
          const q = this.poseAt(h); if (!q.error && q.y > 0 && q.y < CH) { const ok = !overlapsBlock(g.player, q.x, q.y, q.z, collision(q.v)), b = hitBox(q.v, w.mask(q.x, q.y, q.z, q.v & 255)); ink(ok ? 0xffffff : 0xff4a3c, 0.95); setBox(outline, q.x + b[0], q.y + b[1], q.z + b[2], q.x + b[3], q.y + b[4], q.z + b[5], 0.012); if (ok) this.ghostVoxel(q.v, q.x, q.y, q.z, pulse); }
        }
      }
    } else if (active && tool.key === 'paste' && this.clip && this.scale < 4) {
      const o = this.miniOrigin(), m = this.mini; if (o) { setBox(region, o.x / 4, o.y / 4, o.z / 4, (o.x + m.w) / 4, (o.y + m.h) / 4, (o.z + m.d) / 4, 0.02); region.material.color.set(0x8fe8ff); if (m.mats.length <= GHOSTS) for (let i = 0; i < m.mats.length; i++) ghost.addVoxel(m.mats[i], (o.x + m.units[i * 3] + 0.5) / 4, (o.y + m.units[i * 3 + 1] + 0.5) / 4, (o.z + m.units[i * 3 + 2] + 0.5) / 4, 0.246, 1, 0.2, 0.06, pulse); g.ui.info(`Maquette ${SIZE_NAME[this.scale]} · ${this.clip.name}`); } else g.ui.info('');
    } else if (active && tool.key === 'paste' && this.clip) {
      const o = this.pasteOrigin(), c = this.clip; if (o) { setBox(region, o.x, o.y, o.z, o.x + c.w, o.y + c.h, o.z + c.d, 0.02); region.material.color.set(0x8fe8ff); this.ghostClip(c, o, pulse); g.ui.info(`${c.name} · ${c.w} × ${c.d} × ${c.h}`); } else g.ui.info('');
    } else if (active && tool.key === 'paint') { const f = this.farHit, s = f && editable(f.v) ? this.size : 4, u = s / 4; if (f) { const q = s < 4 ? unitsAt(f, s).inside : f; setBox(region, q.x * u, q.y * u, q.z * u, (q.x + 1) * u, (q.y + 1) * u, (q.z + 1) * u, 0.02); region.material.color.set(0xffd75a); } } else if (active) {
      const c = this.corners(), s = this.regionSize, u = s / 4;
      if (c) {
        const [a, b] = c, x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), z0 = Math.min(a.z, b.z), x1 = Math.max(a.x, b.x) + 1, y1 = Math.max(a.y, b.y) + 1, z1 = Math.max(a.z, b.z) + 1;
        const [ox, oy, oz] = s === 4 && !this.removing && !this.fine && this.slip ? offset(id | this.slip) : [0, 0, 0]; setBox(region, x0 * u + ox, y0 * u + oy, z0 * u + oz, x1 * u + ox, y1 * u + oy, z1 * u + oz, 0.03); const copy = tool.key === 'copy'; region.material.color.set(this.removing ? 0xff6b5e : copy ? 0x8fe8ff : 0xffffff);
        const key = [x0, y0, z0, x1, y1, z1, tool.key, s, this.removing, g.clock * 4 | 0].join(); if (key !== this.key) { this.key = key; this.cells = copy ? [] : tool.cells(a, b); this.showAt = this.visibleCells(s); } const n = this.cells.length / 3, red = faceTile(B.c_red, 0), t0 = id ? faceTile(id, 0) : red, t1 = id ? faceTile(id, 3) : red;
        if (n <= GHOSTS && (this.points.length || id)) for (const i of this.showAt) { const x = (this.cells[i] + 0.5) * u + ox, y = (this.cells[i + 1] + 0.5) * u + oy, z = (this.cells[i + 2] + 0.5) * u + oz; if (this.removing) { if (this.points.length) ghost.add(x, y, z, u + 0.02, u + 0.02, u + 0.02, 0, 0, 0, red, red, red, 1, 0.3, 0.1, 0.4); } else ghost.add(x, y, z, u * 0.98, u * 0.98, u * 0.98, 0, 0, 0, t0, t1, t0, 1, 0.25, 0.06, pulse); }
        if (this.points.length) g.ui.info(`${x1 - x0} × ${z1 - z0} × ${y1 - y0}` + (copy ? '' : s < 4 ? ` · ${n} cubes de ${SIZE_NAME[s]}` : ` · ${n} bloc${n > 1 ? 's' : ''}`) + (tool.steps === 3 && this.points.length === 2 ? ' · réglez la hauteur' : '')); else g.ui.info(copy ? 'Premier coin de la zone à copier' : '');
      } else g.ui.info('Visez un bloc pour commencer');
    }
    ghost.end(); this.pre.count = ghost.n; this.pre.visible = ghost.n > 0;
  }
  /** Cellules de l'aperçu réellement modifiables (mises en cache un quart de seconde) */
  visibleCells(s) {
    const { cells: c, removing: rm, fine } = this, w = this.g.world, out = []; if (c.length / 3 > GHOSTS) return out;
    for (let i = 0; i < c.length; i += 3) {
      if (s === 4) { const v = w.get(c[i], c[i + 1], c[i + 2]); if (rm ? v : REPLACE[v & 255]) { out.push(i); continue; } if (rm || !fine || microable(v & 255) || !editable(v)) continue; }
      let ok = false; for (let k = 0; k < s * s * s && !ok; k++) { const m = w.getSub(c[i] * s + k % s, c[i + 1] * s + (k / s / s | 0), c[i + 2] * s + (k / s | 0) % s); ok = rm ? m > 0 : m === 0; } if (ok) out.push(i);
    }
    return out;
  }
  ghostVoxel(v, x, y, z, a) {
    const b = BLOCKS[v & 255];
    if (b.shape === 'cube') { const o = offset(v); this.ghost.addVoxel(v, x + o[0] + 0.5, y + o[1] + 0.5, z + o[2] + 0.5, 0.985, 1, 0.2, 0.06, a); return; }
    if (b.shape === 'water') { this.ghost.addVoxel(B.c_cyan, x + 0.5, y + 0.45, z + 0.5, 0.9, 1, 0.2, 0.06, a); return; }
    for (const { b: q, t } of this.g.boxesOf(v, x, y, z)) this.ghost.add(x + (q[0] + q[3]) / 32, y + (q[1] + q[4]) / 32, z + (q[2] + q[5]) / 32, (q[3] - q[0]) / 16.2, (q[4] - q[1]) / 16.2, (q[5] - q[2]) / 16.2, 0, 0, 0, t[0], t[1], t[2], 1, 0.2, 0.06, a);
  }
  ghostClip(c, o, a) { // ne montre que l'enveloppe visible du plan
    if (this.shellOf !== c) { this.shellOf = c; this.shell = []; const at = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= c.w || y >= c.h || z >= c.d ? 0 : c.data[x + z * c.w + y * c.w * c.d]); for (let y = 0; y < c.h; y++) for (let z = 0; z < c.d; z++) for (let x = 0; x < c.w; x++) { const v = at(x, y, z); if (v === SKIP || !v) continue; if (DIR6.some((d) => { const n = at(x + d[0], y + d[1], z + d[2]); return n === SKIP || !OPAQUE[n & 255]; })) this.shell.push([x, y, z, v]); } }
    for (const [x, y, z, v] of this.shell) this.ghostVoxel(v, o.x + x, o.y + y, o.z + z, a);
  }
}
