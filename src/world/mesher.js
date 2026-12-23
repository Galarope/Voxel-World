// Construit les meshes d'un chunk : faces cachées éliminées, fusion gloutonne, occlusion ambiante et
// lumière lissée par sommet. Fonction pure, utilisée aussi bien en worker que dans le thread principal.
import { CS, DIR6, OPP, SHIFT } from './constants.js';
import { OPAQUE, TRANSLUCENT, SHAPE, CONNECT, TILE_EMISSIVE, TILE_SWAY, B, faceTile } from './blocks.js';
import { boxes, connectMask } from './models.js';
import { MICRO, subOf, blocked } from './micro.js';

const P = CS + 2, PP = P * P;               // volume bordé d'une cellule
const STR = [1, PP, P];                     // pas en x, y, z
const FACE = [[1, 1], [1, -1], [2, -1], [0, 1], [2, 1], [0, -1]]; // axe, signe — ordre DIR6

class Buf {
  constructor(n = 4096) { this.cap = n; this.n = 0; this.alloc(n); }
  alloc(n) {
    const g = (T, k, old) => { const a = new T(n * k); if (old) a.set(old); return a; };
    this.pos = g(Int16Array, 4, this.pos); this.nor = g(Int8Array, 4, this.nor);
    this.dat = g(Uint8Array, 4, this.dat); this.lit = g(Uint8Array, 4, this.lit); this.cap = n;
  }
  reset() { this.n = 0; }
  vert(x, y, z, face, tile, sway, sky, blk, ao, micro = 0) {
    if (this.n >= this.cap) this.alloc(this.cap * 2);
    const i = this.n++ * 4, d = DIR6[face];
    this.pos[i] = x; this.pos[i + 1] = y; this.pos[i + 2] = z; this.pos[i + 3] = 0;
    this.nor[i] = d[0] * 127; this.nor[i + 1] = d[1] * 127; this.nor[i + 2] = d[2] * 127;
    this.dat[i] = tile; this.dat[i + 1] = TILE_EMISSIVE[tile]; this.dat[i + 2] = sway; this.dat[i + 3] = micro;
    this.lit[i] = sky; this.lit[i + 1] = blk; this.lit[i + 2] = ao; this.lit[i + 3] = 255;
  }
  out() {
    if (!this.n) return null;
    const k = this.n * 4;
    return { n: this.n, pos: this.pos.slice(0, k), nor: this.nor.slice(0, k), dat: this.dat.slice(0, k), lit: this.lit.slice(0, k) };
  }
}
const bufs = [new Buf(16384), new Buf(1024), new Buf(4096)];
const AO = [110, 165, 212, 255];

// Émet les faces d'un modèle « boîtes » à la position (ox,oy,oz) en 1/16 ; hidden(face) élimine les faces plaquées à un voisin opaque
export function emitBoxes(buf, list, ox, oy, oz, sky, blk, hidden) {
  for (const { b, t, sway, oy: lift = 0, faces } of list) {
    for (let f = 0; f < 6; f++) {
      const [ax, sg] = FACE[f], edge = sg > 0 ? b[ax + 3] : b[ax];
      if (hidden && edge === (sg > 0 ? 16 : 0) && hidden(f)) continue;
      const u = (ax + 1) % 3, v = (ax + 2) % 3, tile = faces ? faces[f] : t[f === 0 ? 0 : f === 1 ? 2 : 1];
      const c = [0, 0, 0]; c[ax] = edge;
      const q = [[b[u], b[v]], [b[u + 3], b[v]], [b[u + 3], b[v + 3]], [b[u], b[v + 3]]];
      if (sg < 0) q.reverse();
      for (const [a, w] of q) { c[u] = a; c[v] = w; buf.vert(ox + c[0], oy + c[1], oz + c[2], f, tile, sway ? Math.min(255, Math.max(0, c[1] - lift) * 14 * sway) : 0, sky, blk, 255); }
    }
  }
}

/** blocks/light : volumes P×P×(ny+2), y décalé de 1. Retourne { opaque, glass, water } */
export function meshChunk(blocks, light, ny) {
  const [opq, gls, wat] = bufs; bufs.forEach((b) => b.reset());
  const dims = [CS, ny, CS], mask = new Int32Array(CS * Math.max(CS, ny)), aux = new Int32Array(mask.length * 4);
  const corner = [0, 0, 0, 0];
  const x = [0, 0, 0], loose = []; // loose : cubes décalés, retirés de la grille le temps du maillage
  for (let i = 0; i < blocks.length; i++) if (blocks[i] > 65535 && SHAPE[blocks[i] & 255] === 1 && SHIFT(blocks[i])) { loose.push(i, blocks[i]); blocks[i] = 0; }

  for (let f = 0; f < 6; f++) {
    const [d, sg] = FACE[f], u = (d + 1) % 3, v = (d + 2) % 3, U = dims[u], W = dims[v], su = STR[u], sv = STR[v], so = sg * STR[d];
    for (x[d] = 0; x[d] < dims[d]; x[d]++) {
      let any = false, m = 0;
      for (x[v] = 0; x[v] < W; x[v]++) for (x[u] = 0; x[u] < U; x[u]++, m++) {
        mask[m] = 0;
        const i = (x[0] + 1) + (x[2] + 1) * P + (x[1] + 1) * PP, a = blocks[i], id = a & 255;
        if (SHAPE[id] !== 1) continue;
        const o = i + so, nid = blocks[o] & 255;
        if (OPAQUE[nid]) continue;
        const tr = TRANSLUCENT[id]; if (tr && nid === id) continue;
        const L = light[o];
        for (let c = 0; c < 4; c++) { // coins : (0,0) (1,0) (1,1) (0,1)
          const du = c === 1 || c === 2 ? su : -su, dv = c > 1 ? sv : -sv;
          const s1 = OPAQUE[blocks[o + du] & 255], s2 = OPAQUE[blocks[o + dv] & 255], s3 = OPAQUE[blocks[o + du + dv] & 255];
          let sky = L >> 4, blk = L & 15, n = 1, l;
          if (!s1) { l = light[o + du]; sky += l >> 4; blk += l & 15; n++; }
          if (!s2) { l = light[o + dv]; sky += l >> 4; blk += l & 15; n++; }
          if (!s3 && !(s1 && s2)) { l = light[o + du + dv]; sky += l >> 4; blk += l & 15; n++; }
          const ao = s1 && s2 ? 0 : 3 - s1 - s2 - s3;
          corner[c] = ao | (Math.round(sky * 4 / n) << 2) | (Math.round(blk * 4 / n) << 8);
        }
        const tile = faceTile(a, f), [c0, c1, c2, c3] = corner;
        any = true;
        if (c0 === c1 && c1 === c2 && c2 === c3) mask[m] = 1 + (c0 | (tile << 14) | (tr << 22));
        else { mask[m] = -1 - (tile | (tr << 8)); const q = m * 4; aux[q] = c0; aux[q + 1] = c1; aux[q + 2] = c2; aux[q + 3] = c3; }
      }
      if (!any) continue;
      const plane = (x[d] + (sg > 0 ? 1 : 0)) * 16;
      const quad = (i, j, w, h, buf, tile, c0, c1, c2, c3) => {
        const flip = (c0 & 3) + (c2 & 3) < (c1 & 3) + (c3 & 3), sway = TILE_SWAY[tile], p = [0, 0, 0];
        p[d] = plane;
        const cs = [[i, j, c0], [i + w, j, c1], [i + w, j + h, c2], [i, j + h, c3]];
        if (sg < 0) cs.reverse();
        const st = flip !== (sg < 0) ? 1 : 0; // choisit la diagonale qui interpole correctement l'AO
        for (let k = 0; k < 4; k++) {
          const [a, b, c] = cs[(k + st) & 3]; p[u] = a * 16; p[v] = b * 16;
          buf.vert(p[0], p[1], p[2], f, tile, sway, (c >> 2 & 63) * 4.25, (c >> 8 & 63) * 4.25, AO[c & 3]);
        }
      };
      m = 0;
      for (let j = 0; j < W; j++) for (let i = 0; i < U;) {
        const c = mask[m];
        if (c < 0) {
          const k = -1 - c, q = m * 4; quad(i, j, 1, 1, k >> 8 ? gls : opq, k & 255, aux[q], aux[q + 1], aux[q + 2], aux[q + 3]); i++; m++;
        } else if (c > 0) {
          let w = 1, h = 1;
          while (i + w < U && mask[m + w] === c) w++;
          grow: while (j + h < W) { for (let k = 0; k < w; k++) if (mask[m + k + h * U] !== c) break grow; h++; }
          const k = c - 1, l = k & 16383; quad(i, j, w, h, k >> 22 ? gls : opq, k >> 14 & 255, l, l, l, l);
          for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) mask[m + a + b * U] = 0;
          i += w; m += w;
        } else { i++; m++; }
      }
    }
  }

  // Modèles et eau
  const model = (i, a, xx, y, z) => {
    const id = a & 255;
    const get = (dd) => blocks[i + dd[0] + dd[2] * P + dd[1] * PP];
    // Lumière : celle de la cellule, ou du voisin le plus clair pour les dalles / escaliers
    let sky = light[i] >> 4, blk = light[i] & 15;
    for (let f = 0; f < 6; f++) { const l = light[i + FACE[f][1] * STR[FACE[f][0]]]; sky = Math.max(sky, (l >> 4) - 1); blk = Math.max(blk, (l & 15) - 1); }
    emitBoxes(opq, boxes(a, CONNECT[id] ? connectMask(id, get) : 0), xx * 16, y * 16, z * 16, sky * 17, blk * 17, SHIFT(a) ? null : (f) => OPAQUE[get(DIR6[f]) & 255]);
  };
  for (let k = 0; k < loose.length; k += 2) { const i = loose[k], X = i % P - 1, Z = (i / P | 0) % P - 1, Y = (i / PP | 0) - 1; if (X >= 0 && X < CS && Z >= 0 && Z < CS && Y >= 0 && Y < ny) model(i, loose[k + 1], X, Y, Z); }
  for (let y = 0; y < ny; y++) for (let z = 0; z < CS; z++) for (let xx = 0; xx < CS; xx++) {
    const i = (xx + 1) + (z + 1) * P + (y + 1) * PP, a = blocks[i], id = a & 255, sh = SHAPE[id];
    if (sh < 2) continue;
    if (sh === 4) { emitMicro(blocks, light, i, a, xx * 16, y * 16, z * 16); continue; }
    if (sh === 2) { model(i, a, xx, y, z); continue; }
    // Eau : niveau par coin, moyenne des cellules voisines pour des pentes douces
    const lvl = (j) => ((blocks[j] & 255) !== B.water ? -1 : (blocks[j + PP] & 255) === B.water ? 16 : 14 - (blocks[j] >> 8) * 1.8);
    const tile = faceTile(a, 0), sky = Math.max(light[i] >> 4, light[i + PP] >> 4) * 17, blk = (light[i] & 15) * 17;
    const hs = [];
    for (const [cx, cz] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      let s = 0, n = 0, full = false;
      for (const j of [i, i + (cx ? 1 : -1), i + (cz ? P : -P), i + (cx ? 1 : -1) + (cz ? P : -P)]) { const l = lvl(j); if (l === 16) full = true; if (l >= 0) { s += l; n++; } }
      hs.push(full ? 16 : Math.max(1, Math.round(s / n)));
    }
    const X = xx * 16, Y = y * 16, Z = z * 16;
    if ((blocks[i + PP] & 255) !== B.water) {
      const w = 60;
      wat.vert(X, Y + hs[0], Z, 0, tile, w, sky, blk, 255); wat.vert(X, Y + hs[3], Z + 16, 0, tile, w, sky, blk, 255);
      wat.vert(X + 16, Y + hs[2], Z + 16, 0, tile, w, sky, blk, 255); wat.vert(X + 16, Y + hs[1], Z, 0, tile, w, sky, blk, 255);
    }
    const side = (f, j, x0, z0, h0, x1, z1, h1) => {
      const n = blocks[j] & 255; if (n === B.water || OPAQUE[n]) return;
      const l = light[j], s = (l >> 4) * 17, b = (l & 15) * 17;
      wat.vert(x0, Y, z0, f, tile, 0, s, b, 255); wat.vert(x1, Y, z1, f, tile, 0, s, b, 255); wat.vert(x1, Y + h1, z1, f, tile, 60, s, b, 255); wat.vert(x0, Y + h0, z0, f, tile, 60, s, b, 255);
    };
    side(2, i - P, X + 16, Z, hs[1], X, Z, hs[0]); side(4, i + P, X, Z + 16, hs[3], X + 16, Z + 16, hs[2]);
    side(3, i + 1, X + 16, Z + 16, hs[2], X + 16, Z, hs[1]); side(5, i - 1, X, Z, hs[0], X, Z + 16, hs[3]);
    const n = blocks[i - PP] & 255;
    if (n !== B.water && !OPAQUE[n]) for (const [cx, cz] of [[0, 0], [16, 0], [16, 16], [0, 16]]) wat.vert(X + cx, Y, Z + cz, 1, tile, 0, sky, blk, 255);
  }
  for (let k = 0; k < loose.length; k += 2) blocks[loose[k]] = loose[k + 1];
  return { opaque: opq.out(), glass: gls.out(), water: wat.out() };
}

// Mini-voxels : faces visibles, AO entre mini-voxels, fusion par couche, lumière interpolée entre cellules
const CL = new Float32Array(8), CB = new Float32Array(8), key = new Int32Array(16), AXF = [[5, 3], [1, 0], [2, 4]]; // axe -> faces (−, +)
const GM = new Uint8Array(216), GO = new Uint8Array(216), GS = [1, 36, 6], ao3 = (a, b, c) => (a && b ? 0 : 3 - a - b - c);
function emitMicro(blocks, light, i, v, ox, oy, oz) {
  const walls = blocked(v);
  // Matériaux de la cellule et d'un mini-voxel tout autour, dans une grille 6×6×6 (évite toute recherche ensuite)
  for (let cy = -1; cy < 2; cy++) for (let cz = -1; cz < 2; cz++) for (let cx = -1; cx < 2; cx++) {
    const n = cx | cy | cz ? blocks[i + cx + cz * P + cy * PP] : v, id = n & 255, mic = id === MICRO, fix = SHAPE[id] === 1 ? id : 0;
    const x0 = cx < 0 ? 0 : cx ? 5 : 1, x1 = cx ? x0 : 4, y0 = cy < 0 ? 0 : cy ? 5 : 1, y1 = cy ? y0 : 4, z0 = cz < 0 ? 0 : cz ? 5 : 1, z1 = cz ? z0 : 4;
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const m = mic ? subOf(n, (x - 1 & 3) | (z - 1 & 3) << 2 | (y - 1 & 3) << 4) : fix; GM[x + z * 6 + y * 36] = m; GO[x + z * 6 + y * 36] = OPAQUE[m]; }
  }
  const c = [0, 0, 0], p = [0, 0, 0];
  for (let f = 0; f < 6; f++) {
    const [d, sg] = FACE[f], u = (d + 1) % 3, w = (d + 2) % 3, so = sg * STR[d], su = STR[u], sw = STR[w], ready = [false, false], gd = sg * GS[d], gu = GS[u], gw = GS[w], ga = GS[d];
    const corners = (out) => { // lumière aux 4 coins de la cellule, côté intérieur (0) ou extérieur (1)
      const o = out ? i + so : i, q = out * 4; if (ready[out]) return q; ready[out] = true;
      const open = (a, b, fa) => { const A = blocks[a], C = blocks[b]; return !OPAQUE[C & 255] && !(blocked(A) >> fa & 1) && !(blocked(C) >> OPP[fa] & 1); };
      const fu = [AXF[u][0], AXF[u][1]], fw = [AXF[w][0], AXF[w][1]];
      for (let k = 0; k < 4; k++) {
        const U = k === 1 || k === 2 ? 1 : 0, W = k > 1 ? 1 : 0, du = U ? su : -su, dw = W ? sw : -sw, a = open(o, o + du, fu[U]), b = open(o, o + dw, fw[W]);
        let sky = light[o] >> 4, blk = light[o] & 15, m = 1; const addL = (j) => { sky += light[j] >> 4; blk += light[j] & 15; m++; };
        if (a) addL(o + du); if (b) addL(o + dw); if ((a && open(o + du, o + du + dw, fw[W])) || (b && open(o + dw, o + du + dw, fu[U]))) addL(o + du + dw);
        CL[q + k] = sky / m * 17; CB[q + k] = blk / m * 17;
      }
      return q;
    };
    for (c[d] = 0; c[d] < 4; c[d]++) {
      let any = false, q = -1; const edge = sg > 0 ? c[d] === 3 : c[d] === 0;
      for (c[w] = 0; c[w] < 4; c[w]++) for (c[u] = 0; c[u] < 4; c[u]++) {
        const k = c[u] + c[w] * 4, g = 43 + c[d] * ga + c[u] * gu + c[w] * gw; key[k] = 0; const m = GM[g]; if (!m) continue; const o = g + gd; if (GO[o] || GM[o] === m) continue;
        const l = GO[o - gu], r = GO[o + gu], t = GO[o + gw], b = GO[o - gw];
        key[k] = 1 | m << 1 | ao3(l, b, GO[o - gu - gw]) << 9 | ao3(r, b, GO[o + gu - gw]) << 11 | ao3(r, t, GO[o + gu + gw]) << 13 | ao3(l, t, GO[o - gu + gw]) << 15; any = true;
      }
      if (!any) continue; q = corners(edge || walls >> f & 1 ? 1 : 0);
      for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) {
        const k = key[a + b * 4]; if (!k) continue; let A = 1, H = 1;
        const aos = [k >> 9 & 3, k >> 11 & 3, k >> 13 & 3, k >> 15 & 3];
        if (aos[0] === aos[1] && aos[1] === aos[2] && aos[2] === aos[3]) {
          while (a + A < 4 && key[a + A + b * 4] === k) A++;
          grow: while (b + H < 4) { for (let e = 0; e < A; e++) if (key[a + e + (b + H) * 4] !== k) break grow; H++; }
        }
        for (let y = 0; y < H; y++) for (let e = 0; e < A; e++) key[a + e + (b + y) * 4] = 0;
        const m = k >> 1 & 255, tile = faceTile(m, f), buf = TRANSLUCENT[m] ? bufs[1] : bufs[0], a1 = a + A, b1 = b + H;
        const st = (aos[0] + aos[2] < aos[1] + aos[3]) !== (sg < 0) ? 1 : 0;
        for (let e = 0; e < 4; e++) {
          const n = sg < 0 ? 3 - (e + st & 3) : e + st & 3, x = n === 1 || n === 2 ? a1 : a, y = n > 1 ? b1 : b, g = aos[n], X = x / 4, Y = y / 4, bl = (L) => (L[q] * (1 - X) + L[q + 1] * X) * (1 - Y) + (L[q + 3] * (1 - X) + L[q + 2] * X) * Y;
          p[d] = (c[d] + (sg > 0 ? 1 : 0)) * 4; p[u] = x * 4; p[w] = y * 4; buf.vert(ox + p[0], oy + p[1], oz + p[2], f, tile, 0, bl(CL), bl(CB), AO[g], 1);
        }
      }
    }
  }
}

// Géométrie d'un bloc isolé (icônes, main, objets) centrée sur l'origine côté appelant
export function meshSingle(v) {
  const b = new Buf(256), id = v & 255;
  if (SHAPE[id] === 2) emitBoxes(b, boxes(v, CONNECT[id] === 1 ? (1 << 3) | (1 << 5) : CONNECT[id] === 2 ? 0b101000 : 0), 0, 0, 0, 255, 0, null);
  else for (let f = 0; f < 6; f++) { const t = faceTile(v, f); emitBoxes(b, [{ b: [0, 0, 0, 16, 16, 16], t: [t, t, t] }], 0, 0, 0, 255, 0, null); keepFace(b, f); }
  return b.out();
}
function keepFace(b, f) { // ne garde que la face f parmi les 24 derniers sommets
  const s = b.n - 24, from = (s + f * 4) * 4, to = s * 4;
  for (const a of [b.pos, b.nor, b.dat, b.lit]) a.copyWithin(to, from, from + 16);
  b.n = s + 4;
}

export const transfers = (r) => [r.opaque, r.glass, r.water].filter(Boolean).flatMap((m) => [m.pos.buffer, m.nor.buffer, m.dat.buffer, m.lit.buffer]);
