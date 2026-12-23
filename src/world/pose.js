// Pose des objets (portes, torches, coffres, mécanismes…) au ras de la surface visée.
// L'objet reste enregistré dans une case entière et libre ; son décalage (⅛ de bloc) est rangé dans le voxel.
import { BLOCKS, PLANT, REPLACE, SOLID } from './blocks.js';
import { CH, DIR6, SHIFT, offset, withShift } from './constants.js';
import { hitBox } from './models.js';
import { FULL_OF, isMicro, microable } from './micro.js';

const AX = [1, 1, 2, 0, 2, 0], SG = [1, -1, -1, 1, 1, -1], KEY = ['x', 'y', 'z'];
/** Bloc retaillable : sa vraie surface compte, pas le bord de sa case */
export const sculptable = (v) => isMicro(v) || microable(v & 255) || !!FULL_OF[BLOCKS[v & 255]?.key];
/** Face par laquelle l'objet tient, ou -1 s'il n'a besoin de rien */
const holdFace = (v) => { const b = BLOCKS[v & 255]; return b.plant || b.key === 'plate' || b.key === 'spikes' || b.orient === 'door' ? 1 : b.orient === 'attach' || b.orient === 'wall' ? (v >> 8) & 7 : -1; };
const solidSub = (w, x, y, z) => { const m = w.getSub(x, y, z); if (m >= 0) return m > 0; const v = w.get(x >> 2, y >> 2, z >> 2); return SOLID[v & 255] === 1 && !SHIFT(v); };

function span(v, p, i) { const h = hitBox(v & 0xffff); return [Math.floor((p[i] + h[i]) * 4 + 0.1), Math.floor((p[i] + h[i + 3]) * 4 - 0.1)]; }
/** Part (0-1) de la face f de l'objet qui touche de la matière */
export function contact(w, v, p, f) {
  const a = AX[f], s = [0, 1, 2].map((i) => span(v, p, i)), k = Math.floor((p[a] + (SG[f] > 0 ? 1 : 0) + SG[f] * 0.05) * 4); s[a] = [k, k];
  let n = 0, t = 0; for (let y = s[1][0]; y <= s[1][1]; y++) for (let z = s[2][0]; z <= s[2][1]; z++) for (let x = s[0][0]; x <= s[0][1]; x++) { t++; if (solidSub(w, x, y, z)) n++; } return n / t;
}
function free(w, v, p) {
  const s = [0, 1, 2].map((i) => span(v, p, i)); if (BLOCKS[v & 255].orient === 'door') s[1][1] += 4;
  for (let y = s[1][0]; y <= s[1][1]; y++) for (let z = s[2][0]; z <= s[2][1]; z++) for (let x = s[0][0]; x <= s[0][1]; x++) if (w.getSub(x, y, z) !== 0) return false; return true;
}
/** Case libre qui hébergera l'objet : de préférence celle qui touche le support */
function host(w, v, p, up) {
  const door = BLOCKS[v & 255].orient === 'door', c = p.map((q, i) => { const a = Math.floor(q); return q === a ? [a] : up[i] > 0 || (!up[i] && q - a >= 0.5) ? [a + 1, a] : [a, a + 1]; }); let best = null, br = 9;
  c[0].forEach((x, i) => c[1].forEach((y, j) => c[2].forEach((z, k) => { const r = i + j + k; if (r < br && y >= 1 && y < CH - (door ? 1 : 0) && w.replaceable(x, y, z) && (!door || w.replaceable(x, y + 1, z))) { br = r; best = [x, y, z]; } })));
  return best && { x: best[0], y: best[1], z: best[2], v: withShift(v, p.map((q, i) => Math.round((q - best[i]) * 8))) };
}
const STEPS = [0, 1, 2, 3, -1, -2, -3].map((n) => n / 4), WIDE = STEPS.flatMap((a) => STEPS.map((b) => [a, b])).sort((p, q) => Math.abs(p[0]) + Math.abs(p[1]) - Math.abs(q[0]) - Math.abs(q[1]));

/** Coin de l'objet posé contre la face visée, avant tout ajustement */
export function anchor(hit, id) {
  const p = [hit.x, hit.y, hit.z], a = hit.n.findIndex((q) => q); if (REPLACE[hit.v & 255] && (hit.v & 255) !== id) return { p, a: -1 };
  if (sculptable(hit.v)) { const s = Math.round(hit.point[KEY[a]] * 8) / 8; p[a] = hit.n[a] > 0 ? s : s - 1; } else { const o = offset(hit.v); for (let i = 0; i < 3; i++) p[i] += o[i] + hit.n[i]; }
  return { p, a };
}
/** → { x, y, z, v } prêt à écrire, ou { error } */
export function pose(w, v, hit) {
  const { p, a } = anchor(hit, v & 255), b = BLOCKS[v & 255], hold = holdFace(v), f = hold < 0 ? 1 : hold, sa = AX[f], small = b.orient === 'attach' || PLANT[v & 255];
  const up = [0, 1, 2].map((i) => (i === sa ? -SG[f] : i === a ? hit.n[i] : 0)), slides = sa === a ? [0] : STEPS, T = [0, 1, 2].filter((i) => i !== sa); let room = false;
  const jamb = b.orient === 'door' ? ((v >> 8) & 1 ? [2, 4] : [3, 5]) : null; // faces des montants
  const test = (lat, slide, need, sides = 0) => { const q = p.slice(); q[sa] += SG[f] * slide; T.forEach((i, k) => { q[i] += lat[k]; }); if (!free(w, v, q)) return null; room = true; if (sides && jamb.filter((k) => contact(w, v, q, k) > 0).length < sides) return null; return contact(w, v, q, f) >= need ? host(w, v, q, up) : null; };
  const aimed = T.map((i) => (i === a ? 0 : (Math.floor(hit.point[KEY[i]] * 4) + 0.5) / 4 - 0.5 - p[i])); // recentré sur le mini-voxel visé
  const tries = small ? [[[0, 0], 1], [aimed, 0.01], [[0, 0], 0.01]] : hold < 0 ? [[[0, 0], 0.01]] : WIDE.map((l) => [l, 0.01]);
  if (jamb) for (const n of [2, 1]) for (const lat of WIDE) { const r = test(lat, 0, 0.01, n); if (r) return r; } // une porte se cale dans son ouverture
  for (const [lat, need] of tries) for (const s of slides) { const r = test(lat, s, need); if (r) return r; }
  if (hold < 0) for (const lat of WIDE) { const r = test(lat, 0, 0); if (r) return r; }
  return { error: room && hold >= 0 ? 'Il faut un support solide ici' : 'Pas assez de place ici' };
}
/** L'objet en (x,y,z) tient-il encore ? */
export function supported(w, v, x, y, z) {
  const f = holdFace(v), b = BLOCKS[v & 255]; if (f < 0) return true;
  if (b.orient === 'door') { if ((v >> 8) & 4) return w.id(x, y - 1, z) === b.id; if (w.id(x, y + 1, z) !== b.id) return false; }
  const n = w.get(x + DIR6[f][0], y + DIR6[f][1], z + DIR6[f][2]); if (!SHIFT(v) && !isMicro(n)) return SOLID[n & 255] === 1;
  const o = offset(v); return contact(w, v, [x + o[0], y + o[1], z + o[2]], f) > 0;
}
