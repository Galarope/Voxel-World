// Génération procédurale déterministe : relief, biomes, grottes, minerais, végétation, structures.
import { CS, CH, VOL, SEA, OPP, idx, V } from './constants.js';
import { B, attOf, OPAQUE, emission } from './blocks.js';
import { Noise, rng, hash2, rand2, clamp, lerp, smooth } from '../core/noise.js';
import { blocked } from './micro.js';
import { STRUCTURES } from './structures.js';
import { buildDungeon, buildShrine, dungeonRegion, planDungeon } from './sites.js';

export const BIOMES = {
  plains: { name: 'Prairie fleurie', top: 'grass', trees: 0.05, kinds: [['oak', 3], ['birch', 1]], grass: 0.16, flowers: 0.035 },
  forest: { name: 'Forêt verdoyante', top: 'grass', trees: 0.62, kinds: [['oak', 4], ['birch', 2]], grass: 0.14, flowers: 0.015 },
  cherry: { name: 'Bosquet de cerisiers', top: 'grass', trees: 0.42, kinds: [['cherry', 1]], grass: 0.12, flowers: 0.06 },
  autumn: { name: 'Bois d’automne', top: 'dry_grass', trees: 0.5, kinds: [['autumn', 4], ['birch', 2]], grass: 0.14, flowers: 0.006 },
  savanna: { name: 'Savane dorée', top: 'dry_grass', trees: 0.06, kinds: [['acacia', 1]], grass: 0.3, flowers: 0 },
  desert: { name: 'Désert', top: 'sand', trees: 0.07, kinds: [['cactus', 5], ['palm', 1]], grass: 0.01, flowers: 0 },
  snow: { name: 'Taïga enneigée', top: 'snow_grass', trees: 0.36, kinds: [['pine', 1]], grass: 0, flowers: 0 },
  mushroom: { name: 'Vallée des champignons', top: 'grass', trees: 0.22, kinds: [['giant', 1]], grass: 0.05, flowers: 0.02 },
  mountain: { name: 'Hautes montagnes', top: 'stone', trees: 0.05, kinds: [['pine', 1]], grass: 0, flowers: 0 },
  lake: { name: 'Grand lac', top: 'sand', trees: 0, kinds: [], grass: 0, flowers: 0 },
  beach: { name: 'Plage', top: 'sand', trees: 0.035, kinds: [['palm', 1]], grass: 0, flowers: 0 },
};
for (const k in BIOMES) BIOMES[k].key = k;

const TREE_CELL = 5, REGION = 104, CAVERN = 58; // CAVERN : côté d'une case à grande grotte

export class Generator {
  /** sites : sanctuaires (voir planSites) ; dungeons : creuser aussi des donjons ; avoid : chunks où ne rien ajouter */
  constructor(seed, { sites = [], dungeons = false, avoid = [], caverns = false } = {}) { // caverns : étages souterrains (mondes créés depuis leur arrivée)
    this.seed = seed >>> 0; this.caverns = caverns; this.cavs = new Map(); this.sites = sites; this.deep = dungeons; this.avoid = new Set(avoid); this.dens = new Map();
    const n = (i) => new Noise((this.seed + i * 7919) >>> 0);
    this.nc = n(1); this.nh = n(2); this.nm = n(3); this.nt = n(4); this.nw = n(5); this.c1 = n(6); this.c2 = n(7); this.c3 = n(8);
    this.cols = new Map(); this.regions = new Map();
  }

  // Hauteur + biome d'une colonne
  column(x, z) {
    const key = (x + 2097152) * 4194304 + (z + 2097152);
    let c = this.cols.get(key);
    if (c) return c;
    const cont = this.nc.fbm(x / 430, z / 430, 3);
    const hills = this.nh.fbm(x / 120, z / 120, 3);
    const det = this.nh.n2(x / 26 + 100, z / 26);
    const mm = smooth(0.12, 0.6, this.nm.fbm(x / 480 + 40, z / 480, 2));
    const r = 1 - Math.abs(this.nm.fbm(x / 150, z / 150 + 77, 3));
    let h = SEA + 7 + cont * 17 + hills * 8 * (0.6 + 0.4 * cont) + det * 1.4;
    // Terrasses douces : silhouettes plus lisibles, plus agréables à construire
    const st = 4, q = Math.floor(h / st), f = h / st - q;
    h = lerp(h, (q + smooth(0.25, 0.75, f)) * st, 0.55);
    h += mm * (r * r * 52 + 4 + det * 2);
    const river = Math.abs(this.nc.fbm(x / 330 + 300, z / 330, 2));
    const rv = (1 - smooth(0.02, 0.085, river)) * (1 - smooth(0.05, 0.5, mm));
    if (h > SEA - 4) h = lerp(h, SEA - 4, rv);
    h = clamp(Math.round(h), 6, CH - 12);

    const jit = this.nt.n2(x / 18, z / 18) * 0.035;
    const temp = this.nt.fbm(x / 520, z / 520, 2) + jit - Math.max(0, h - 70) * 0.012;
    const hum = this.nw.fbm(x / 420 + 50, z / 420, 2) + jit;
    let biome;
    if (h < SEA - 1) biome = 'lake';
    else if (h <= SEA + 1) biome = 'beach';
    else if (mm > 0.35 && h > SEA + 30) biome = 'mountain';
    else if (temp > 0.27) biome = hum < 0.02 ? 'desert' : 'savanna';
    else if (temp < -0.3) biome = 'snow';
    else if (hum > 0.36) biome = 'cherry';
    else if (hum > 0.05) biome = 'forest';
    else if (hum < -0.42) biome = 'mushroom';
    else if (hum < -0.2) biome = 'autumn';
    else biome = 'plains';
    c = { h, biome, temp, ent: this.c3.n2(x / 60 + 9, z / 60) > 0.52 };
    if (this.cols.size > 60000) this.cols.clear();
    this.cols.set(key, c);
    return c;
  }

  region(rx, rz) {
    const key = rx + ',' + rz;
    let s = this.regions.get(key);
    if (s !== undefined) return s;
    s = null;
    const r = rng(hash2(this.seed ^ 0x51ab, rx, rz));
    if (r() < 0.72) {
      const x = rx * REGION + 14 + Math.floor(r() * (REGION - 28)), z = rz * REGION + 14 + Math.floor(r() * (REGION - 28));
      const c = this.column(x, z);
      const pool = STRUCTURES.filter((q) => q.biomes ? q.biomes.includes(c.biome) : !['lake', 'beach', 'mountain'].includes(c.biome));
      if (pool.length) {
        const kind = pool[Math.floor(r() * pool.length)];
        let lo = 999, hi = 0;
        for (const [dx, dz] of [[0, 0], [-4, -4], [4, -4], [-4, 4], [4, 4]]) { const h = this.column(x + dx, z + dz).h; lo = Math.min(lo, h); hi = Math.max(hi, h); }
        if (kind.floating || hi - lo <= 5) s = { x, z, y: kind.floating ? Math.min(CH - 26, hi + 26) : Math.round((lo + hi) / 2), kind, seed: (r() * 1e9) | 0, biome: c.biome };
      }
    }
    this.regions.set(key, s);
    return s;
  }
  /** Point de départ, mis en cache */
  get start() { return this.findSpawn(); }
  /** Salle de donjon en ce point → { d, room } ou null */
  roomAt(x, y, z) { for (const d of this.dungeonsNear(x, z, 0)) for (const q of d.rooms) if (Math.abs(x - q.x) <= q.rx + 1 && Math.abs(z - q.z) <= q.rz + 1 && y >= q.y - 5 && y <= q.y + q.h + 1) return { d, room: q }; return null; }
  /** Cette case appartient-elle à la grille d'un trésor ? */
  gateAt(x, y, z) { return this.dungeonsNear(x, z, 0).some((d) => d.links.some((l) => { if (!l.gate || y < l.a.y || y > l.a.y + 4) return false; const dx = Math.sign(l.b.x - l.a.x), dz = Math.sign(l.b.z - l.a.z); return Math.abs(x - l.a.x - dx * 7) <= (dz ? 2 : 0) && Math.abs(z - l.a.z - dz * 7) <= (dx ? 2 : 0); })); }
  /** Donjon de la région (rx, rz), ou null */
  dungeon(rx, rz) { if (!this.deep) return null; const k = rx + ',' + rz; let d = this.dens.get(k); if (d === undefined) this.dens.set(k, (d = planDungeon(this, rx, rz))); return d; }
  dungeonsNear(x, z, m) { if (!this.deep) return []; const [a, b] = dungeonRegion(x - m, z - m), [c, e] = dungeonRegion(x + m, z + m), out = []; for (let j = b; j <= e; j++) for (let i = a; i <= c; i++) { const d = this.dungeon(i, j); if (d) out.push(d); } return out; }
  nearSite(x, z, m) { return !this.finding && this.sites.some((s) => Math.hypot(s.x - x, s.z - z) < 20 + m) || !this.finding && this.dungeonsNear(x, z, 6).some((d) => Math.abs(d.x - x) < 6 + m && Math.abs(d.z - z) < 6 + m); }
  nearStructure(x, z, m) {
    const s = this.region(Math.floor(x / REGION), Math.floor(z / REGION));
    return s && !s.kind.floating && Math.abs(x - s.x) < s.kind.r + m && Math.abs(z - s.z) < s.kind.r + m;
  }

  generate(cx, cz) {
    const blocks = new Uint32Array(VOL), X = cx * CS, Z = cz * CS;
    const cols = [];
    let top = SEA + 1;
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) { const c = this.column(X + x, Z + z); cols.push(c); if (c.h > top) top = c.h; }

    // Champ de grottes échantillonné sur une grille 4×4×4 puis interpolé
    const LX = 5, LY = (CH >> 2) + 1, L1 = new Float32Array(LX * LX * LY), L2 = L1.slice(), L3 = L1.slice();
    const ly = Math.min(LY, (top >> 2) + 2);
    for (let j = 0; j < ly; j++) for (let k = 0; k < LX; k++) for (let i = 0; i < LX; i++) {
      const wx = X + i * 4, wy = j * 4, wz = Z + k * 4, o = i + k * LX + j * 25;
      L1[o] = this.c1.n3(wx / 62, wy / 40, wz / 62); L2[o] = this.c2.n3(wx / 62, wy / 40, wz / 62); L3[o] = this.c3.n3(wx / 80, wy / 38, wz / 80);
    }
    const samp = (L, x, y, z) => {
      const i = x >> 2, j = y >> 2, k = z >> 2, fx = (x & 3) / 4, fy = (y & 3) / 4, fz = (z & 3) / 4, o = i + k * 5 + j * 25;
      const a = L[o] + (L[o + 1] - L[o]) * fx, b = L[o + 5] + (L[o + 6] - L[o + 5]) * fx;
      const c = L[o + 25] + (L[o + 26] - L[o + 25]) * fx, d = L[o + 30] + (L[o + 31] - L[o + 30]) * fx;
      const e = a + (b - a) * fz, f = c + (d - c) * fz;
      return e + (f - e) * fy;
    };

    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const c = cols[x + z * CS], bio = BIOMES[c.biome], h = c.h, r = rand2(this.seed, X + x, Z + z);
      let surf = B[bio.top], sub = B.dirt;
      if (c.biome === 'desert' || c.biome === 'beach') sub = B.sand;
      if (c.biome === 'lake') { const q = this.nw.n2((X + x) / 13, (Z + z) / 13); surf = h < SEA - 6 && q > 0.45 ? B.clay : q < -0.6 ? B.gravel : B.sand; sub = B.sand; }
      if (c.biome === 'mountain') {
        const snowy = h > 88 + r * 6 - c.temp * 10;
        surf = snowy ? B.snow : h < SEA + 40 && r > 0.35 ? (c.temp < -0.2 ? B.snow_grass : B.grass) : r < 0.12 ? B.gravel : B.stone; sub = snowy ? B.snow : B.stone;
      }
      const depth = 3 + (r * 2 | 0);
      const lake = h < SEA + 2;
      for (let y = 0; y <= h; y++) {
        let b;
        if (y === 0 || (y === 1 && r < 0.5)) b = B.bedrock;
        else if (y === h) b = surf;
        else if (y > h - depth) b = sub;
        else if (y > h - depth - 4 && sub === B.sand && !lake) b = B.sandstone;
        else b = B.stone;
        // Grottes
        if (y > 1 && (y < h - 6 || (c.ent && !lake)) && !(lake && y > h - 8)) {
          const a1 = samp(L1, x, y, z), a2 = samp(L2, x, y, z), w = y < 24 ? 0.022 : 0.014;
          if (a1 * a1 + a2 * a2 < w || (y < h - 9 && samp(L3, x, y, z) > 0.58)) b = 0;
        }
        blocks[idx(x, y, z)] = b;
      }
      for (let y = h + 1; y <= SEA; y++) blocks[idx(x, y, z)] = y === SEA && c.temp < -0.36 ? B.ice : B.water;
    }

    const rr = rng(hash2(this.seed ^ 0x9e37, cx, cz));
    this.ores(blocks, rr);
    this.caveDecor(blocks, cols, rr);
    if (this.caverns) this.layers(blocks, cx, cz);
    this.plants(blocks, cols, X, Z);

    // Tout ce qui peut déborder d'un chunk : arbres et structures des alentours
    const put = (x, y, z, v, soft) => {
      x -= X; z -= Z;
      if (x < 0 || z < 0 || x > 15 || z > 15 || y < 1 || y >= CH) return;
      const i = idx(x, y, z), cur = blocks[i] & 255;
      if (soft && OPAQUE[cur] && cur !== B.leaves_oak) return;
      blocks[i] = v;
    };
    for (let gz = Math.floor((Z - 5) / TREE_CELL); gz <= Math.floor((Z + 20) / TREE_CELL); gz++)
      for (let gx = Math.floor((X - 5) / TREE_CELL); gx <= Math.floor((X + 20) / TREE_CELL); gx++) this.tree(gx, gz, put);
    for (let rz = Math.floor((Z - 16) / REGION); rz <= Math.floor((Z + 32) / REGION); rz++)
      for (let rx = Math.floor((X - 16) / REGION); rx <= Math.floor((X + 32) / REGION); rx++) {
        const s = this.region(rx, rz);
        if (s && s.x + 16 >= X && s.x - 16 < X + 16 && s.z + 16 >= Z && s.z - 16 < Z + 16) s.kind.build({ ...s, put, r: rng(s.seed), ground: (dx, dz) => this.column(s.x + dx, s.z + dz).h, V, tree: (x, y, z, t, k) => TREES[t](put, x, y, z, rng(k)) });
      }
    const hit = (x0, z0, x1, z1) => x1 >= X && x0 < X + 16 && z1 >= Z && z0 < Z + 16; for (const s of this.sites) if (hit(s.x - 21, s.z - 21, s.x + 21, s.z + 21)) buildShrine(s, put, this.seed); for (const d of this.dungeonsNear(X + 8, Z + 8, 34)) if (hit(d.x - d.r, d.z - d.r, d.x + d.r, d.z + d.r)) buildDungeon(d, put, hit);
    const light = initialLight(blocks);
    return { blocks, light };
  }

  ores(blocks, r) {
    const vein = (id, n, size, ymax) => {
      for (let i = 0; i < n; i++) {
        let x = r() * 16 | 0, y = 3 + (r() * (ymax - 3) | 0), z = r() * 16 | 0;
        for (let k = 0; k < size; k++) {
          if (x >= 0 && x < 16 && z >= 0 && z < 16 && y > 1 && y < CH && blocks[idx(x, y, z)] === B.stone) blocks[idx(x, y, z)] = id;
          const d = r() * 6 | 0; if (d < 2) x += d * 2 - 1; else if (d < 4) y += (d - 2) * 2 - 1; else z += (d - 4) * 2 - 1;
        }
      }
    };
    vein(B.coal_ore, 9, 9, 90); vein(B.iron_ore, 7, 6, 64); vein(B.gold_ore, 3, 5, 34); vein(B.moss, 3, 14, 46); vein(B.gravel, 2, 16, 50);
  }

  caveDecor(blocks, cols, r) {
    for (let n = 0; n < 420; n++) {
      const x = r() * 16 | 0, z = r() * 16 | 0, h = cols[x + z * 16].h, y = 2 + (r() * Math.max(1, h - 9) | 0), i = idx(x, y, z);
      if (blocks[i] !== 0) continue;
      const below = blocks[i - 256], above = blocks[i + 256], q = r();
      if (OPAQUE[below & 255]) {
        if (q < 0.12) blocks[i] = B.glowshroom;
        else if (q < 0.2) { blocks[i] = V(B.crystal_small, 1); if (r() < 0.5) blocks[i - 256] = B.crystal; }
        else if (q < 0.3 && below === B.stone) blocks[i - 256] = B.moss;
      } else if (OPAQUE[above & 255] && q < 0.25) { blocks[i] = V(B.crystal_small, 0); if (r() < 0.35) blocks[i + 256] = B.crystal; }
    }
  }

  // — Étages souterrains
  /** Grande grotte à thème de la case (i, j), ou null : lac, forêt luisante, ou fournaise tout en bas */
  cavern(i, j) {
    const k = i + ',' + j; let c = this.cavs.get(k); if (c !== undefined) return c; c = null; const r = rng(hash2(this.seed ^ 0xca7e, i, j)), q = r();
    if (q < 0.78) {
      const kind = q < 0.27 ? 'lake' : q < 0.53 ? 'wood' : 'fire', x = i * CAVERN + 17 + (r() * (CAVERN - 34) | 0), z = j * CAVERN + 17 + (r() * (CAVERN - 34) | 0), rx = 10 + r() * 5, rz = 10 + r() * 5, ry = kind === 'fire' ? 6 : 6.5 + r() * 2.5, y = kind === 'fire' ? 10 : 17 + (r() * 7 | 0);
      const low = Math.min(...[[0, 0], [-12, 0], [12, 0], [0, -12], [0, 12]].map(([a, b]) => this.column(x + a, z + b).h)), den = this.dungeonsNear(x, z, 60).some((d) => Math.abs(d.x - x) < d.r + 17 && Math.abs(d.z - z) < d.r + 17);
      if (low > y + ry + 9 && !(den && kind !== 'fire')) { c = { kind, x, y, z, rx, ry, rz, floor: Math.round(y - ry * (kind === 'lake' ? 0.85 : 0.5)), level: Math.round(y - ry * 0.15), trees: [] }; if (kind === 'wood') for (let n = 0; n < 9; n++) { const a = r() * 6.283, d = Math.sqrt(r()) * 0.78; c.trees.push([Math.round(x + Math.cos(a) * d * rx), Math.round(z + Math.sin(a) * d * rz), 3 + (r() * 4 | 0), 1 + (r() * 2 | 0)]); } }
    }
    this.cavs.set(k, c); return c;
  }
  cavernsNear(x0, z0, x1, z1) { const out = []; for (let j = Math.floor((z0 - 16) / CAVERN); j <= Math.floor((z1 + 16) / CAVERN); j++) for (let i = Math.floor((x0 - 16) / CAVERN); i <= Math.floor((x1 + 16) / CAVERN); i++) { const c = this.cavern(i, j); if (c && c.x + 17 >= x0 && c.x - 17 <= x1 && c.z + 17 >= z0 && c.z - 17 <= z1) out.push(c); } return out; }
  /** Grotte à thème qui contient ce point, ou null */
  cavernAt(x, y, z) { return this.caverns ? this.cavernsNear(x, z, x, z).find((c) => ((x - c.x) / c.rx) ** 2 + ((y - c.y) / c.ry) ** 2 + ((z - c.z) / c.rz) ** 2 < 1.1 && y >= c.floor - 1) || null : null; }
  layers(blocks, cx, cz) {
    const X = cx * CS, Z = cz * CS, r = rng(hash2(this.seed ^ 0x1a7e, cx, cz)), cave = (v) => { const id = v & 255; return !id || id === B.glowshroom || id === B.crystal_small; };
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) for (let y = 2; y < 5; y++) { const i = idx(x, y, z); if (cave(blocks[i])) blocks[i] = B.magma; } // le fond des grottes affleure la fournaise
    for (let n = 0; n < 5; n++) { let x = r() * 16 | 0, y = 3 + (r() * 11 | 0), z = r() * 16 | 0; for (let k = 0; k < 4; k++) { if (x >= 0 && x < 16 && z >= 0 && z < 16 && y > 1 && blocks[idx(x, y, z)] === B.stone) blocks[idx(x, y, z)] = B.ether_ore; const d = r() * 6 | 0; if (d < 2) x += d * 2 - 1; else if (d < 4) y += (d - 2) * 2 - 1; else z += (d - 4) * 2 - 1; } }
    for (const c of this.cavernsNear(X, Z, X + 15, Z + 15)) {
      const x0 = Math.max(0, Math.floor(c.x - c.rx * 1.25) - X), x1 = Math.min(15, Math.ceil(c.x + c.rx * 1.25) - X), z0 = Math.max(0, Math.floor(c.z - c.rz * 1.25) - Z), z1 = Math.min(15, Math.ceil(c.z + c.rz * 1.25) - Z);
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const wx = X + x, wz = Z + z, h2 = ((wx - c.x) / c.rx) ** 2 + ((wz - c.z) / c.rz) ** 2, wob = this.c1.n2(wx / 7 + 31, wz / 7) * 0.16, rough = this.c2.n2(wx / 6, wz / 6 + 90);
        for (let y = Math.max(2, c.floor - 2); y <= Math.ceil(c.y + c.ry * 1.2); y++) {
          const i = idx(x, y, z), e = h2 + ((y - c.y) / c.ry) ** 2 + wob; if (blocks[i] === B.bedrock) continue;
          if (e >= 1) { if (e < 1.5 && cave(blocks[i]) && c.kind === 'lake' && y <= c.level) blocks[i] = B.stone; else if (e < 1.35 && c.kind === 'fire' && blocks[i] === B.stone && rand2(this.seed ^ y, wx, wz) < 0.3) blocks[i] = y < 9 && rand2(this.seed ^ 5, wx, wz + y * 31) < 0.12 ? B.ether_ore : B.obsidian; continue; }
          if (c.kind === 'lake') blocks[i] = y < c.floor ? B.clay : y <= c.level ? B.water : 0;
          else if (c.kind === 'wood') blocks[i] = y > c.floor ? 0 : y < c.floor ? B.dirt : rough > -0.25 ? B.glow_moss : B.moss;
          else blocks[i] = y > c.floor + (rough > 0.42 ? 1 : 0) ? 0 : rough > 0.12 || y < c.floor - 1 ? B.obsidian : B.magma;
        }
        if (h2 < 0.8 && c.kind === 'wood') { const i = idx(x, c.floor + 1, z), q = rand2(this.seed ^ 0x60, wx, wz); if (!blocks[i] && q < 0.16) blocks[i] = q < 0.1 ? B.glowshroom : V(B.crystal_small, 1); }
      }
      const put = (x, y, z, v) => { x -= X; z -= Z; if (x < 0 || z < 0 || x > 15 || z > 15 || y > c.y + c.ry) return; const i = idx(x, y, z); if (v === B.mush_stem ? !OPAQUE[blocks[i] & 255] : !blocks[i]) blocks[i] = v; };
      for (const [x, z, h, w] of c.trees) { for (let k = 1; k <= h; k++) put(x, c.floor + k, z, B.mush_stem); for (let dz = -w; dz <= w; dz++) for (let dx = -w; dx <= w; dx++) { const d = Math.abs(dx) + Math.abs(dz); if (d <= w + 0.5 || w === 1) put(x + dx, c.floor + h + 1, z + dz, B.glow_shroom); if (d === w + (w > 1 ? 0 : 1)) put(x + dx, c.floor + h, z + dz, B.glow_shroom); } }
    }
  }

  plants(blocks, cols, X, Z) {
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const c = cols[x + z * 16], bio = BIOMES[c.biome], y = c.h + 1, i = idx(x, y, z);
      if (c.h <= SEA || blocks[i] !== 0) continue;
      const g = blocks[i - 256]; if (!OPAQUE[g]) continue;
      const wx = X + x, wz = Z + z, r = rand2(this.seed ^ 77, wx, wz), k = rand2(this.seed ^ 99, wx, wz);
      if (c.biome === 'desert') { if (r < 0.012) blocks[i] = B.dead_bush; continue; }
      if (g !== B.grass && g !== B.dry_grass) continue;
      const patch = this.nw.n2(wx / 14, wz / 14);
      const fl = bio.flowers * (patch > 0.35 ? 5 : 0.6);
      if (r < fl) {
        const t = this.nh.n2(wx / 30 + 500, wz / 30);
        blocks[i] = c.biome === 'mushroom' ? (k < 0.4 ? B.glowshroom : B.mushroom) : k < 0.15 ? B.flower_yellow : t > 0.3 ? B.lavender : t > 0 ? B.flower_blue : t > -0.35 ? B.flower_red : B.flower_yellow;
      } else if (r < fl + bio.grass) { const k = g === B.dry_grass ? 1 : rand2(this.seed ^ 0x5eed, wx, wz); blocks[i] = g === B.dry_grass ? B.dry_tall : k < 0.012 ? [B.wheat_crop, B.carrot_crop, B.tomato_crop][k * 250 | 0] | 3 << 8 : B.tallgrass; } // légumes sauvages, mûrs
      else if (r > 0.9988 && c.biome !== 'savanna') blocks[i] = V(B.pumpkin, 2 + (k * 4 | 0));
    }
  }

  tree(gx, gz, put) {
    const s = hash2(this.seed ^ 0x77e1, gx, gz), r = rng(s);
    const x = gx * TREE_CELL + (r() * 4 | 0), z = gz * TREE_CELL + (r() * 4 | 0), c = this.column(x, z), bio = BIOMES[c.biome];
    const dens = c.biome === 'plains' || c.biome === 'savanna' ? bio.trees : bio.trees * (0.75 + 0.5 * this.nw.n2(x / 40, z / 40));
    if (r() > dens || c.h <= SEA || c.ent || (c.biome === 'mountain' && c.h > 86)) return;
    if (this.nearStructure(x, z, 3) || this.nearSite(x, z, 1)) return;
    let tot = 0; for (const k of bio.kinds) tot += k[1];
    let q = r() * tot, kind = null;
    for (const k of bio.kinds) { q -= k[1]; if (q <= 0) { kind = k[0]; break; } }
    if (kind) TREES[kind](put, x, c.h + 1, z, r);
  }

  treeNear(x, z, d) { let near = false; const put = (a, y, b) => { if (Math.hypot(a - x, b - z) < d) near = true; }; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) this.tree(Math.floor(x / TREE_CELL) + i, Math.floor(z / TREE_CELL) + j, put); return near; }

  biomeAt(x, z) { return this.column(Math.floor(x), Math.floor(z)).biome; }

  /** Ne dépend ni des sanctuaires ni des donjons, qui se placent d'après lui */
  findSpawn() { if (!this.s0) { this.finding = true; this.s0 = this.seekSpawn(); this.finding = false; } return this.s0; }
  seekSpawn() {
    for (let i = 0; i < 900; i++) {
      const a = i * 2.4, d = 6 * Math.sqrt(i) * 1.6, x = Math.round(Math.cos(a) * d), z = Math.round(Math.sin(a) * d), c = this.column(x, z);
      if ((c.biome === 'plains' || c.biome === 'forest' || c.biome === 'cherry') && c.h > SEA + 2 && c.h < SEA + 16 && !c.ent && !this.nearStructure(x, z, 4)) {
        // un peu de relief ou d'eau à proximité = plus beau premier regard
        let water = 0; for (let k = 0; k < 12; k++) if (this.column(x + Math.round(Math.cos(k / 2) * 38), z + Math.round(Math.sin(k / 2) * 38)).h < SEA) water++;
        if ((water > 1 || i > 500) && !this.treeNear(x, z, 5)) return { x: x + 0.5, y: c.h + 1, z: z + 0.5 };
      }
    }
    return { x: 0.5, y: this.column(0, 0).h + 2, z: 0.5 };
  }
}

// — Arbres : (put, x, y, z, rand) ; put(..., soft) n'écrase pas le terrain
const blob = (put, x, y, z, rx, ry, leaf, r) => {
  for (let dy = -Math.ceil(ry); dy <= ry; dy++) for (let dz = -Math.ceil(rx); dz <= rx; dz++) for (let dx = -Math.ceil(rx); dx <= rx; dx++) {
    const d = (dx * dx + dz * dz) / (rx * rx) + (dy * dy) / (ry * ry);
    if (d < 0.8 || (d < 1.08 && r() < 0.6)) put(x + dx, y + dy, z + dz, leaf, true);
  }
};
const trunk = (put, x, y, z, h, log) => { for (let i = 0; i < h; i++) put(x, y + i, z, log); };
export const TREES = {
  oak(put, x, y, z, r) {
    const big = r() < 0.18, h = (big ? 6 : 4) + (r() * 2 | 0);
    blob(put, x, y + h, z, big ? 3.4 : 2.5, big ? 2.6 : 2.1, B.leaves_oak, r);
    if (big) blob(put, x + 2, y + h - 2, z - 1, 2, 1.4, B.leaves_oak, r);
    trunk(put, x, y, z, h, B.log_oak);
  },
  birch(put, x, y, z, r) { const h = 6 + (r() * 3 | 0); blob(put, x, y + h - 1, z, 1.9, 2.8, B.leaves_birch, r); trunk(put, x, y, z, h, B.log_birch); },
  autumn(put, x, y, z, r) { const h = 5 + (r() * 3 | 0); blob(put, x, y + h, z, 2.6, 2.3, B.leaves_autumn, r); trunk(put, x, y, z, h, B.log_oak); },
  cherry(put, x, y, z, r) {
    const h = 4 + (r() * 3 | 0), dx = r() < 0.5 ? 1 : -1;
    blob(put, x + dx, y + h + 1, z, 3.4, 1.8, B.leaves_cherry, r); blob(put, x - dx * 2, y + h - 1, z + 1, 2.2, 1.3, B.leaves_cherry, r);
    trunk(put, x, y, z, h, B.log_pine); put(x + dx, y + h, z, B.log_pine); put(x - dx, y + h - 2, z, B.log_pine);
  },
  pine(put, x, y, z, r) {
    const h = 7 + (r() * 5 | 0);
    let rad = 1;
    for (let i = h; i > 1; i--) {
      const w = i === h ? 0.5 : rad;
      for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) if (dx * dx + dz * dz <= w * w + 0.3) put(x + dx, y + i, z + dz, B.leaves_pine, true);
      rad = rad >= 1 + (h - i) * 0.42 ? Math.max(1, rad - 1.2) : rad + 0.9; if (rad > 3) rad = 1.6;
    }
    put(x, y + h + 1, z, B.leaves_pine, true); trunk(put, x, y, z, h, B.log_pine);
  },
  acacia(put, x, y, z, r) {
    const h = 5 + (r() * 2 | 0), dx = r() < 0.5 ? 1 : -1;
    for (let dz = -3; dz <= 3; dz++) for (let q = -3; q <= 3; q++) { const d = q * q + dz * dz; if (d <= 10) put(x + dx * 2 + q, y + h, z + dz, B.leaves_oak, true); if (d <= 4) put(x + dx * 2 + q, y + h + 1, z + dz, B.leaves_oak, true); }
    trunk(put, x, y, z, h - 2, B.log_oak); put(x + dx, y + h - 2, z, B.log_oak); put(x + dx * 2, y + h - 1, z, B.log_oak);
  },
  palm(put, x, y, z, r) {
    const h = 6 + (r() * 3 | 0), dx = r() < 0.5 ? 1 : -1; let px = x;
    for (let i = 0; i < h; i++) { if (i === (h >> 1) || i === h - 2) px += dx; put(px, y + i, z, B.log_oak); }
    put(px, y + h, z, B.leaves_oak, true);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { for (let i = 1; i < 4; i++) put(px + a * i, y + h - (i > 2 ? 1 : 0), z + b * i, B.leaves_oak, true); }
    for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) put(px + a, y + h - 0, z + b, B.leaves_oak, true);
  },
  cactus(put, x, y, z, r) {
    const h = 2 + (r() * 3 | 0); trunk(put, x, y, z, h, B.cactus);
    if (h > 3) { put(x + 1, y + 2, z, B.cactus); put(x + 1, y + 3, z, B.cactus); }
  },
  giant(put, x, y, z, r) {
    const h = 5 + (r() * 5 | 0), rad = 2 + (r() * 2 | 0);
    for (let dy = 0; dy < 3; dy++) { const w = rad + (dy === 0 ? 0.5 : dy === 1 ? 0.2 : -1); for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) { const d = Math.sqrt(dx * dx + dz * dz); if (d <= w && (dy > 1 || d > w - 1.3 || dy === 1 && d > w - 1.5)) put(x + dx, y + h + dy, z + dz, r() < 0.1 ? B.lamp : B.leaves_mush, true); } }
    trunk(put, x, y, z, h + 2, B.mush_stem);
  },
};

// — Lumière initiale d'un chunk isolé (ciel + blocs). Les bords sont raccordés ensuite par LightEngine.
const Q = new Int32Array(VOL * 4);
export function initialLight(blocks) {
  const light = new Uint8Array(VOL);
  let n = 0;
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    for (let y = CH - 1; y >= 0; y--) { const i = idx(x, y, z), k = blocked(blocks[i]); if (attOf(blocks[i]) || k & 1) break; light[i] = 0xF0; if (k & 2) break; }
  }
  for (let i = 0; i < VOL; i++) {
    if (light[i] >= 0xF0) { // ne met en file que les cellules au contact d'une zone non éclairée
      const x = i & 15, z = i >> 4 & 15;
      if ((x > 0 && !light[i - 1]) || (x < 15 && !light[i + 1]) || (z > 0 && !light[i - 16]) || (z < 15 && !light[i + 16]) || (i >= 256 && !light[i - 256])) Q[n++] = i;
    }
  }
  spread(blocks, light, n, 4);
  n = 0;
  for (let i = 0; i < VOL; i++) if (blocks[i]) { const e = emission(blocks[i]); if (e) { light[i] = (light[i] & 0xF0) | e; Q[n++] = i; } }
  spread(blocks, light, n, 0);
  return light;
}
function spread(blocks, light, n, sh) {
  const mask = 15 << sh;
  for (let h = 0; h < n; h++) {
    const i = Q[h], l = (light[i] >> sh) & 15; if (l < 2) continue;
    const x = i & 15, z = i >> 4 & 15, wall = blocked(blocks[i]);
    for (let f = 0; f < 6; f++) {
      if (wall >> f & 1) continue; let j;
      if (f === 0) { if (i >= VOL - 256) continue; j = i + 256; } else if (f === 1) { if (i < 256) continue; j = i - 256; } else if (f === 2) { if (!z) continue; j = i - 16; } else if (f === 3) { if (x === 15) continue; j = i + 1; } else if (f === 4) { if (z === 15) continue; j = i + 16; } else { if (!x) continue; j = i - 1; }
      const a = attOf(blocks[j]); if (a === 15 || blocked(blocks[j]) >> OPP[f] & 1) continue;
      const nl = l - (a < 1 ? 1 : a);
      if (nl > ((light[j] >> sh) & 15)) { light[j] = (light[j] & ~mask) | (nl << sh); if (n < Q.length) Q[n++] = j; }
    }
  }
}
