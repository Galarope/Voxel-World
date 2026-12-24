// Corps des animaux : boîtes finement teintées, montées sur un squelette (tête, oreilles, queue, ailes, pattes à genou).
// Une seule géométrie par variante et un seul appel de rendu par bête. L'avant regarde -z ; les pieds sont à y = 0.
import * as THREE from 'three';

const BONES = ['root', 'body', 'head', 'eye', 'earL', 'earR', 'tail', 'wingL', 'wingR'], UP = { body: 'root', head: 'body', eye: 'head', earL: 'head', earR: 'head', tail: 'body', wingL: 'body', wingR: 'body' };
const p = (bone, w, h, d, x, y, z, c, o) => ({ bone, w, h, d, x, y, z, c, ...o });
/** Paire symétrique ; oreilles et ailes ont chacune leur os */
const two = (bone, w, h, d, x, y, z, c, o) => [1, -1].map((s) => p(bone === 'ear' || bone === 'wing' ? bone + (s > 0 ? 'L' : 'R') : bone, w, h, d, x * s, y, z, c, o));
const eyes = (x, y, z, s = 1) => [...two('eye', 0.03, 0.1 * s, 0.085 * s, x, y, z, '#221a28', { flat: true }), ...two('eye', 0.034, 0.04 * s, 0.034 * s, x, y + 0.022 * s, z - 0.016 * s, '#ffffff', { flat: true })];
const spots = (light, dark, k, seed) => (x, y, z) => (Math.sin(x * 5.1 + seed) + Math.sin(y * 6.3 + seed * 2.1 + x * 2) + Math.sin(z * 4.7 + seed * 3.7 + y * 1.6) > k ? dark : light);
const collar = (w, h, y, z, bell) => [p('head', w, 0.07, h, 0, y, z, '#e0523f', { tag: 'tame' }), p('head', 0.09, 0.1, 0.09, 0, y - 0.07, z - h / 2, bell ? '#ffd257' : '#ffe9a8', { tag: 'tame', flat: true })];

/** legs : [demi-écart x, z avant, z arrière, hauteur, épaisseur, couleur haute, couleur basse, couleur du pied, longueur du pied] ; piv : articulations ; reach : [recul, descente, angle] de la tête pour brouter */
export const KINDS = {
  sheep: {
    name: 'Mouton', hw: 0.42, h: 1.15, sp: 1.3, turn: 4, food: ['wheat'], herd: 1, graze: 1, reach: [0.06, 0.3, -0.95], biomes: ['plains', 'forest', 'cherry', 'mountain'], voice: [330, 'saw'], alt: ['#fdf8ee', '#f7c6d6', '#c9d8f5', '#7a6a66', '#ffe9b0'], wool: ['c_white', 'c_pink', 'c_cyan', 'c_gray', 'c_yellow'],
    legs: [0.2, -0.29, 0.31, 0.44, 0.14, null, '#6b5552', '#3a2f36', 0], piv: { body: [0, 0.74, 0.1], head: [0, 0.94, -0.46], eye: [0, 1.04, -0.78], ear: [0.19, 1.1, -0.6], tail: [0, 0.92, 0.54] },
    parts: (c) => [p('body', 0.56, 0.48, 0.88, 0, 0.7, 0.02, '#ecd9c6'), p('body', 0.78, 0.6, 1.02, 0, 0.74, 0.03, c, { tag: 'wool' }), p('body', 0.62, 0.12, 0.86, 0, 1.08, 0.04, c, { tag: 'wool' }), ...two('body', 0.08, 0.42, 0.8, 0.42, 0.76, 0.04, c, { tag: 'wool' }), p('body', 0.54, 0.42, 0.08, 0, 0.78, 0.57, c, { tag: 'wool' }), p('head', 0.3, 0.28, 0.2, 0, 0.94, -0.5, '#75605a'), p('head', 0.36, 0.38, 0.34, 0, 1, -0.7, '#75605a'), p('head', 0.27, 0.2, 0.13, 0, 0.92, -0.91, '#86706a'), ...two('head', 0.045, 0.04, 0.02, 0.06, 0.96, -0.98, '#4a3a3c', { flat: true }), p('head', 0.44, 0.17, 0.32, 0, 1.24, -0.65, c, { tag: 'wool' }), p('head', 0.28, 0.08, 0.2, 0, 1.36, -0.65, c, { tag: 'wool' }), ...two('ear', 0.2, 0.07, 0.13, 0.28, 1.08, -0.6, '#75605a'), ...eyes(0.18, 1.05, -0.77), p('tail', 0.15, 0.24, 0.1, 0, 0.82, 0.62, c), ...collar(0.42, 0.36, 0.85, -0.52)],
  },
  cow: {
    name: 'Vache', hw: 0.48, h: 1.4, sp: 1.15, turn: 3, food: ['wheat'], herd: 1, graze: 1, reach: [0.1, 0.52, -1.05], biomes: ['plains', 'forest', 'savanna', 'autumn', 'mountain'], voice: [118, 'saw'], alt: [['#fbf6ee', '#3d3540'], ['#fbf3e4', '#a8603a'], ['#c98a56', '#e6c49a']],
    legs: [0.25, -0.46, 0.5, 0.58, 0.19, 0, '#efe6da', '#453a40', 0], piv: { body: [0, 0.95, 0.1], head: [0, 1.16, -0.62], eye: [0, 1.32, -0.96], ear: [0.21, 1.38, -0.8], tail: [0, 1.22, 0.7] },
    parts: ([a, b]) => { const c = spots(a, b, 0.5, 1.3), f = spots(b, a, 1.1, 4); return [p('body', 0.76, 0.66, 1.36, 0, 0.92, 0.03, c), p('body', 0.6, 0.08, 1.2, 0, 1.28, 0.03, c), ...two('body', 0.07, 0.48, 1.06, 0.4, 0.92, 0.04, c), p('body', 0.34, 0.12, 0.34, 0, 0.55, 0.34, '#f5b5b0'), ...two('body', 0.06, 0.08, 0.06, 0.09, 0.46, 0.3, '#ea9a9c', { flat: true }), p('head', 0.36, 0.38, 0.3, 0, 1.14, -0.66, c), p('head', 0.44, 0.46, 0.38, 0, 1.24, -0.88, f), p('head', 0.13, 0.46, 0.02, 0, 1.25, -1.08, a), p('head', 0.38, 0.22, 0.16, 0, 1.09, -1.12, '#f3bcae'), ...two('head', 0.06, 0.05, 0.02, 0.1, 1.12, -1.21, '#a8706c', { flat: true }), ...two('head', 0.09, 0.09, 0.09, 0.24, 1.48, -0.82, '#f2e8d2'), ...two('head', 0.07, 0.13, 0.07, 0.28, 1.57, -0.83, '#d9c7a6'), ...two('ear', 0.22, 0.1, 0.14, 0.32, 1.37, -0.8, b), ...eyes(0.225, 1.31, -0.96, 1.1), p('tail', 0.07, 0.56, 0.07, 0, 0.98, 0.75, a), p('tail', 0.13, 0.18, 0.13, 0, 0.64, 0.75, b), ...collar(0.42, 0.42, 1.02, -0.68, true)]; },
  },
  pig: {
    name: 'Cochon', hw: 0.4, h: 0.9, sp: 1.5, turn: 5, food: ['carrot', 'tomato'], herd: 0.5, graze: 0.6, reach: [0.02, 0.2, -0.7], biomes: ['forest', 'autumn', 'plains', 'mushroom'], voice: [180, 'square'], alt: [['#f9b0c2', '#f9b0c2'], ['#fac3ce', '#8c5a62'], ['#a86f58', '#8a5444']],
    legs: [0.2, -0.3, 0.32, 0.32, 0.17, 0, '#ec96ac', '#8a5560', 0], piv: { body: [0, 0.56, 0.08], head: [0, 0.66, -0.42], eye: [0, 0.82, -0.8], ear: [0.17, 0.95, -0.6], tail: [0, 0.7, 0.52] },
    parts: ([a, b]) => { const c = spots(a, b, 0.7, 2.2); return [p('body', 0.66, 0.54, 1, 0, 0.56, 0.02, c), p('body', 0.5, 0.06, 0.8, 0, 0.85, 0.02, c), p('body', 0.52, 0.07, 0.72, 0, 0.27, 0, a), p('head', 0.5, 0.46, 0.42, 0, 0.74, -0.62, c), p('head', 0.27, 0.19, 0.13, 0, 0.66, -0.88, '#f08fa8'), ...two('head', 0.055, 0.075, 0.02, 0.065, 0.66, -0.95, '#9a4a62', { flat: true }), p('head', 0.2, 0.04, 0.04, 0, 0.54, -0.84, '#d97a94', { flat: true }), ...two('ear', 0.16, 0.06, 0.2, 0.2, 0.96, -0.68, b), ...two('ear', 0.14, 0.1, 0.05, 0.2, 0.9, -0.78, b), ...eyes(0.255, 0.81, -0.74, 0.9), p('tail', 0.06, 0.06, 0.12, 0, 0.72, 0.57, '#ef9ab0'), p('tail', 0.06, 0.14, 0.06, 0.05, 0.76, 0.63, '#ef9ab0'), p('tail', 0.12, 0.05, 0.05, 0.01, 0.83, 0.63, '#ef9ab0'), ...collar(0.54, 0.34, 0.53, -0.56)]; },
  },
  chicken: {
    name: 'Poule', hw: 0.24, h: 0.8, sp: 1.6, turn: 8, two: true, food: ['wheat_seeds', 'pumpkin_seeds'], herd: 0.6, graze: 0.8, peck: true, lays: true, reach: [-0.02, 0.2, -1.25], biomes: ['plains', 'savanna', 'forest'], voice: [720, 'square'], alt: ['#fffaf0', '#cf8450', '#5f5360'], chick: '#ffe07a',
    legs: [0.09, 0.02, 0, 0.24, 0.05, '#f2a93b', '#f2a93b', '#e8962c', 0.13], piv: { body: [0, 0.44, 0], head: [0, 0.54, -0.16], eye: [0, 0.82, -0.28], wing: [0.18, 0.56, -0.02], tail: [0, 0.54, 0.2] },
    parts: (c, chick) => [p('body', 0.36, 0.32, 0.44, 0, 0.42, 0.01, c), p('body', 0.28, 0.26, 0.08, 0, 0.46, -0.24, c), p('body', 0.28, 0.06, 0.34, 0, 0.6, 0.02, c), p('head', 0.2, 0.24, 0.18, 0, 0.64, -0.19, c), p('head', 0.24, 0.22, 0.22, 0, 0.81, -0.23, c), p('head', 0.11, 0.08, 0.13, 0, 0.79, -0.4, '#f5ac3a'), ...(chick ? [] : [p('head', 0.05, 0.09, 0.2, 0, 0.96, -0.23, '#e8483f'), p('head', 0.05, 0.05, 0.08, 0, 1.02, -0.2, '#e8483f'), p('head', 0.08, 0.1, 0.05, 0, 0.68, -0.36, '#e8483f')]), ...two('wing', 0.06, 0.24, 0.32, 0.21, 0.45, 0.02, c), ...two('wing', 0.05, 0.1, 0.12, 0.21, 0.42, 0.22, c), ...eyes(0.12, 0.83, -0.28, 0.65), p('tail', 0.2, 0.2, 0.08, 0, 0.62, 0.25, c), p('tail', 0.14, 0.14, 0.07, 0, 0.74, 0.3, c), p('head', 0.23, 0.05, 0.21, 0, 0.6, -0.19, '#4f8fe0', { tag: 'tame' })],
  },
  duck: {
    name: 'Canard', hw: 0.24, h: 0.7, sp: 1.3, turn: 6, two: true, swims: true, food: ['wheat_seeds', 'pumpkin_seeds', 'bread'], herd: 1, graze: 0.4, peck: true, lays: true, reach: [-0.02, 0.18, -1.2], biomes: [], voice: [410, 'square'], alt: ['#f6f1e6', '#a58a72', '#c9b79a'], chick: '#ffe07a',
    legs: [0.09, 0.04, 0, 0.15, 0.06, '#f28a3b', '#f28a3b', '#e8742c', 0.16], piv: { body: [0, 0.32, 0], head: [0, 0.42, -0.2], eye: [0, 0.75, -0.33], wing: [0.19, 0.44, -0.04], tail: [0, 0.42, 0.26] },
    parts: (c, chick) => { const n = chick ? c : c === '#a58a72' ? '#2f8a5c' : c; return [p('body', 0.38, 0.26, 0.54, 0, 0.3, 0.02, c), p('body', 0.3, 0.24, 0.1, 0, 0.33, -0.28, c), p('body', 0.28, 0.06, 0.4, 0, 0.46, 0.04, c), p('head', 0.17, 0.26, 0.16, 0, 0.54, -0.23, n), p('head', 0.23, 0.2, 0.24, 0, 0.74, -0.27, n), p('head', 0.17, 0.05, 0.17, 0, 0.7, -0.46, '#f5a03a'), p('head', 0.13, 0.05, 0.1, 0, 0.74, -0.42, '#f5a03a'), ...two('wing', 0.06, 0.2, 0.4, 0.21, 0.36, 0.04, c), ...two('wing', 0.05, 0.07, 0.14, 0.21, 0.36, 0.28, '#4a78c0'), ...eyes(0.115, 0.77, -0.32, 0.6), p('tail', 0.22, 0.08, 0.16, 0, 0.44, 0.34, c), p('tail', 0.12, 0.08, 0.1, 0, 0.5, 0.4, n), p('head', 0.19, 0.04, 0.18, 0, 0.6, -0.23, chick || c !== '#a58a72' ? '#e0523f' : '#ffffff', { tag: c === '#a58a72' && !chick ? undefined : 'tame' })]; },
  },
  rabbit: {
    name: 'Lapin', hw: 0.22, h: 0.55, sp: 2.6, turn: 9, hop: true, food: ['carrot'], herd: 0.2, graze: 0.8, reach: [0, 0.1, -0.7], biomes: ['snow', 'desert', 'autumn', 'savanna', 'cherry'], voice: [980, 'sine'], alt: ['#d8b48c', '#fbf7f2', '#8f8790'],
    legs: [0.1, -0.14, 0.12, 0.14, 0.085, 0, 0, '#f4e6d4', 0.1], piv: { body: [0, 0.26, 0.08], head: [0, 0.38, -0.16], eye: [0, 0.52, -0.33], ear: [0.075, 0.6, -0.22], tail: [0, 0.32, 0.24] },
    parts: (c) => [p('body', 0.32, 0.28, 0.42, 0, 0.27, 0.01, c), p('body', 0.36, 0.24, 0.22, 0, 0.25, 0.12, c), p('body', 0.2, 0.16, 0.06, 0, 0.26, -0.22, '#fbf4ea'), p('head', 0.27, 0.25, 0.26, 0, 0.48, -0.27, c), p('head', 0.17, 0.12, 0.05, 0, 0.42, -0.41, '#fbf4ea'), p('head', 0.055, 0.04, 0.02, 0, 0.47, -0.44, '#f08a9c', { flat: true }), ...two('ear', 0.085, 0.3, 0.05, 0.08, 0.75, -0.22, c), ...two('ear', 0.045, 0.22, 0.012, 0.08, 0.75, -0.25, '#f6b8c0'), ...eyes(0.137, 0.52, -0.33, 0.75), p('tail', 0.14, 0.14, 0.1, 0, 0.34, 0.27, '#ffffff'), p('head', 0.24, 0.05, 0.16, 0, 0.36, -0.22, '#e0523f', { tag: 'tame' })],
  },
  horse: {
    name: 'Cheval', hw: 0.46, h: 1.62, sp: 1.7, turn: 3.5, food: ['wheat', 'carrot'], ride: true, herd: 0.9, graze: 0.9, reach: [0.02, 0.95, -0.95], biomes: ['plains', 'savanna', 'autumn'], voice: [260, 'saw'], alt: [['#a8683c', '#3b2a24'], ['#f3ece0', '#cfc4b4'], ['#5a4038', '#241c1c'], ['#d9a066', '#fbf3e2']],
    legs: [0.2, -0.5, 0.52, 0.86, 0.17, 0, 0, '#3a2f36', 0], piv: { body: [0, 1.15, 0.1], head: [0, 1.4, -0.56], eye: [0, 1.92, -0.98], ear: [0.09, 2.08, -0.8], tail: [0, 1.38, 0.68] },
    parts: ([a, b]) => { const c = spots(a, a, 9, 1); return [p('body', 0.58, 0.58, 1.36, 0, 1.12, 0.02, c), p('body', 0.44, 0.08, 1.16, 0, 1.43, 0.04, c), ...two('body', 0.06, 0.4, 0.4, 0.31, 1.14, 0.46, c), p('head', 0.32, 0.52, 0.4, 0, 1.45, -0.64, c), p('head', 0.28, 0.46, 0.34, 0, 1.75, -0.76, c), p('head', 0.3, 0.32, 0.5, 0, 1.93, -0.98, c), p('head', 0.24, 0.24, 0.2, 0, 1.87, -1.3, b === '#fbf3e2' ? b : '#8f7264'), p('head', 0.1, 0.24, 0.02, 0, 2, -1.235, '#fbf6ee', { flat: true }), ...two('head', 0.05, 0.05, 0.02, 0.07, 1.89, -1.405, '#33262a', { flat: true }), p('head', 0.09, 0.86, 0.17, 0, 1.76, -0.52, b), p('head', 0.12, 0.12, 0.26, 0, 2.12, -0.88, b), ...two('ear', 0.08, 0.17, 0.06, 0.09, 2.16, -0.8, c), ...eyes(0.155, 1.98, -1, 0.95), p('tail', 0.13, 0.34, 0.13, 0, 1.25, 0.76, b), p('tail', 0.17, 0.42, 0.16, 0, 0.94, 0.8, b), p('body', 0.62, 0.06, 0.62, 0, 1.47, 0.06, '#e0523f', { tag: 'tame' }), ...two('body', 0.05, 0.36, 0.56, 0.34, 1.26, 0.06, '#e0523f', { tag: 'tame' }), p('body', 0.36, 0.1, 0.42, 0, 1.54, 0.06, '#6b4630', { tag: 'tame' }), p('body', 0.36, 0.1, 0.08, 0, 1.62, 0.26, '#6b4630', { tag: 'tame' })]; },
  },
  capy: {
    name: 'Capybara', hw: 0.42, h: 1.05, sp: 0.9, turn: 2.5, food: ['carrot', 'tomato', 'wheat'], herd: 0.5, graze: 0.7, sits: true, reach: [0.05, 0.28, -0.75], biomes: ['beach', 'mushroom', 'plains', 'cherry'], voice: [240, 'sine'],
    legs: [0.22, -0.32, 0.36, 0.34, 0.17, 0, '#8a6242', '#5c4030', 0.05], piv: { body: [0, 0.62, 0.08], head: [0, 0.82, -0.44], eye: [0, 1.02, -0.72], ear: [0.17, 1.14, -0.5], tail: [0, 0.6, 0.55] },
    parts: () => { const c = spots('#b0835a', '#a4784f', 0.4, 5); return [p('body', 0.7, 0.58, 1.06, 0, 0.62, 0.03, c), p('body', 0.56, 0.08, 0.86, 0, 0.94, 0.05, c), p('body', 0.56, 0.42, 0.08, 0, 0.62, 0.59, c), p('head', 0.36, 0.38, 0.28, 0, 0.84, -0.48, c), p('head', 0.42, 0.42, 0.52, 0, 0.94, -0.72, '#bd9066'), p('head', 0.37, 0.3, 0.12, 0, 0.88, -1.02, '#8f6848'), ...two('head', 0.06, 0.04, 0.02, 0.09, 0.97, -1.085, '#4a332a', { flat: true }), ...two('ear', 0.1, 0.11, 0.07, 0.17, 1.18, -0.52, '#8a6242'), ...eyes(0.215, 1.04, -0.74, 0.85), p('head', 0.17, 0.15, 0.17, 0, 1.22, -0.68, '#ff9d3c'), p('head', 0.09, 0.03, 0.05, 0.03, 1.31, -0.68, '#5cae4a', { flat: true }), p('tail', 0.08, 0.08, 0.05, 0, 0.62, 0.64, '#8a6242'), ...collar(0.42, 0.3, 0.7, -0.52)]; },
  },
};

const FACE = [[0, 1, 2], [0, -1, 2], [1, 1, 0], [1, -1, 0], [2, 1, 0], [2, -1, 0]], CELL = 0.09;
function build(kind, alt, { shorn, tame, baby }) {
  const K = KINDS[kind], pos = [], nor = [], col = [], glow = [], si = [], names = [...BONES, ...legNames(K)], C = new THREE.Color(), alts = K.alt || [null], skin = baby && K.chick ? K.chick : alts[alt % alts.length]; let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const list = K.parts(skin, baby && !!K.chick).filter((q) => (q.tag !== 'wool' || !shorn) && (q.tag !== 'tame' || tame)), [lx, zf, zb, lh, lw, c1, c2, c3, foot] = K.legs, coat = Array.isArray(skin) ? skin[0] : skin || '#a4784f';
  for (let i = 0; i < (K.two ? 2 : 4); i++) { const x = (i & 1 ? -1 : 1) * lx, z = K.two ? zf : i < 2 ? zf : zb; list.push(p('hip' + i, lw * 1.15, lh * 0.62, lw * 1.2, x, lh * 0.74, z, c1 || coat), p('knee' + i, lw, lh * 0.5, lw, x, lh * 0.3, z, c2 || coat), p('knee' + i, lw * 1.1 + foot * 0.4, lh * 0.18, lw * 1.12 + foot, x, lh * 0.09, z - foot * 0.45, c3)); }
  for (const b of list) {
    const c = [b.x, b.y, b.z], s = [b.w, b.h, b.d], bone = names.indexOf(b.bone);
    for (const [a, sg, u] of FACE) {
      const v = 3 - a - u, nu = b.flat ? 1 : Math.max(1, Math.round(s[u] / CELL)), nv = b.flat ? 1 : Math.max(1, Math.round(s[v] / CELL)), flip = ((a + 1) % 3 === u ? 1 : -1) * sg < 0;
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const P = (di, dj) => { const q = [0, 0, 0]; q[a] = c[a] + sg * s[a] / 2; q[u] = c[u] + ((i + di) / nu - 0.5) * s[u]; q[v] = c[v] + ((j + dj) / nv - 0.5) * s[v]; return q; }, m = P(0.5, 0.5); C.set(typeof b.c === 'function' ? b.c(...m) : b.c);
        if (!b.flat) C.multiplyScalar((0.94 + rnd() * 0.12) * (0.84 + 0.2 * Math.min(1, m[1] / K.h))); // grain du pelage, ventre plus sombre
        for (const [di, dj] of flip ? [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]] : [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { pos.push(...P(di, dj)); nor.push(a === 0 ? sg : 0, a === 1 ? sg : 0, a === 2 ? sg : 0); col.push(C.r, C.g, C.b); glow.push(0); si.push(bone, 0, 0, 0); }
      }
    }
  }
  const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', F(pos, 3)); g.setAttribute('normal', F(nor, 3)); g.setAttribute('color', F(col, 3)); g.setAttribute('aGlow', F(glow, 1)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); const w = new Float32Array(si.length); for (let i = 0; i < w.length; i += 4) w[i] = 1; g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); return g;
}
const legNames = (K) => Array.from({ length: K.two ? 2 : 4 }, (_, i) => ['hip' + i, 'knee' + i]).flat();
const cache = new Map();
/** Géométrie partagée ; look : { shorn, tame, baby } */
export function beastGeometry(kind, alt, look) { const k = [kind, alt, +!!look.shorn, +!!look.tame, +!!(look.baby && KINDS[kind].chick)].join(); if (!cache.has(k)) cache.set(k, build(kind, alt, look)); return cache.get(k); }

/** Un corps prêt à animer : .mesh, .b (os par nom), .rest (positions de repos) */
export class Beast {
  constructor(kind, alt, look, mat) {
    const K = KINDS[kind], P = K.piv, names = [...BONES, ...legNames(K)], [lx, zf, zb, lh] = K.legs, at = { root: [0, 0, 0], body: P.body, head: P.head, eye: P.eye, earL: P.ear, earR: P.ear && [-P.ear[0], P.ear[1], P.ear[2]], tail: P.tail, wingL: P.wing, wingR: P.wing && [-P.wing[0], P.wing[1], P.wing[2]] };
    for (let i = 0; i < (K.two ? 2 : 4); i++) { const x = (i & 1 ? -1 : 1) * lx, z = K.two ? zf : i < 2 ? zf : zb; at['hip' + i] = [x, lh, z]; at['knee' + i] = [x, lh * 0.52, z]; }
    this.b = {}; this.rest = {}; const inv = [], bones = names.map((n) => { const o = (this.b[n] = new THREE.Bone()), q = at[n] || P.body, up = n === 'root' ? null : UP[n] || (n.startsWith('hip') ? 'root' : 'hip' + n.at(-1)), r = up ? at[up] : [0, 0, 0]; if (up) this.b[up].add(o); o.position.set(q[0] - r[0], q[1] - r[1], q[2] - r[2]); this.rest[n] = o.position.clone(); inv.push(new THREE.Matrix4().makeTranslation(-q[0], -q[1], -q[2])); return o; });
    this.mesh = new THREE.SkinnedMesh(beastGeometry(kind, alt, look), mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.add(this.b.root); this.skel = new THREE.Skeleton(bones, inv); this.mesh.bind(this.skel, new THREE.Matrix4()); this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, K.h / 2, 0), K.h + 0.7); this.mesh.boundingBox = new THREE.Box3(new THREE.Vector3(-1, -0.2, -1.5), new THREE.Vector3(1, K.h + 0.6, 1.2));
  }
  dress(kind, alt, look) { this.mesh.geometry = beastGeometry(kind, alt, look); }
  dispose() { this.skel.dispose(); }
}
