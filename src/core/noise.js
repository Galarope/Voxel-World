// Aléatoire déterministe + bruit simplex 2D/3D (seedé)
export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash2(seed, x, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return (h ^ (h >>> 13)) >>> 0;
}
export const rand2 = (seed, x, z) => hash2(seed, x, z) / 4294967296;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const G3 = [1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1];
const F2 = 0.5 * (Math.sqrt(3) - 1), H2 = (3 - Math.sqrt(3)) / 6;

export class Noise {
  constructor(seed) {
    const r = rng(seed), p = new Uint8Array(256).map((_, i) => i);
    for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; }
    this.p = new Uint8Array(512); this.g = new Uint8Array(512);
    for (let i = 0; i < 512; i++) { this.p[i] = p[i & 255]; this.g[i] = (this.p[i] % 12) * 3; }
  }
  n2(x, y) {
    const { p, g } = this, s = (x + y) * F2, i = Math.floor(x + s), j = Math.floor(y + s), t = (i + j) * H2;
    const x0 = x - i + t, y0 = y - j + t, i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
    const x1 = x0 - i1 + H2, y1 = y0 - j1 + H2, x2 = x0 - 1 + 2 * H2, y2 = y0 - 1 + 2 * H2;
    const ii = i & 255, jj = j & 255;
    let n = 0, a = 0.5 - x0 * x0 - y0 * y0, k;
    if (a > 0) { k = g[ii + p[jj]]; a *= a; n += a * a * (G3[k] * x0 + G3[k + 1] * y0); }
    a = 0.5 - x1 * x1 - y1 * y1;
    if (a > 0) { k = g[ii + i1 + p[jj + j1]]; a *= a; n += a * a * (G3[k] * x1 + G3[k + 1] * y1); }
    a = 0.5 - x2 * x2 - y2 * y2;
    if (a > 0) { k = g[ii + 1 + p[jj + 1]]; a *= a; n += a * a * (G3[k] * x2 + G3[k + 1] * y2); }
    return 70 * n;
  }
  n3(x, y, z) {
    const { p, g } = this, s = (x + y + z) / 3, i = Math.floor(x + s), j = Math.floor(y + s), k = Math.floor(z + s), t = (i + j + k) / 6;
    const x0 = x - i + t, y0 = y - j + t, z0 = z - k + t;
    let i1, j1, k1, i2, j2, k2;
    if (x0 >= y0) {
      if (y0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0; } else if (x0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1; } else { i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1; }
    } else if (y0 < z0) { i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1; } else if (x0 < z0) { i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1; } else { i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
    const ii = i & 255, jj = j & 255, kk = k & 255;
    let n = 0;
    const c = (dx, dy, dz, gi) => { let a = 0.6 - dx * dx - dy * dy - dz * dz; if (a > 0) { a *= a; n += a * a * (G3[gi] * dx + G3[gi + 1] * dy + G3[gi + 2] * dz); } };
    c(x0, y0, z0, g[ii + p[jj + p[kk]]]);
    c(x0 - i1 + 1 / 6, y0 - j1 + 1 / 6, z0 - k1 + 1 / 6, g[ii + i1 + p[jj + j1 + p[kk + k1]]]);
    c(x0 - i2 + 1 / 3, y0 - j2 + 1 / 3, z0 - k2 + 1 / 3, g[ii + i2 + p[jj + j2 + p[kk + k2]]]);
    c(x0 - 0.5, y0 - 0.5, z0 - 0.5, g[ii + 1 + p[jj + 1 + p[kk + 1]]]);
    return 32 * n;
  }
  fbm(x, y, oct = 3) {
    let s = 0, a = 1, n = 0;
    for (let i = 0; i < oct; i++) { s += a * this.n2(x, y); n += a; a *= 0.5; x = x * 2 + 17.3; y = y * 2 - 9.1; }
    return s / n;
  }
}
