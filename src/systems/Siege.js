// Le siège des nuits rouges : les assaillants visent le foyer, contournent les murs quand un passage existe, abattent ce qui bloque sinon.
// Chemins : un champ de distances (Dijkstra) part du but et recouvre les alentours ; chaque assaillant suit la pente. Traverser un mur coûte ce qu'il faut de temps pour l'abattre,
// un long détour peut donc valoir mieux : labyrinthes, piques et tourelles prennent tout leur sens. Seul ce qui a été bâti se casse, et l'aube relève les murs si le foyer a tenu.
import { B, BLOCKS, matOf } from '../world/blocks.js';
import { CH, ON, chunkKey, idx, pkey, unkey } from '../world/constants.js';
import { overlapsBlock } from '../player/physics.js';

const R = 44, W = R * 2 + 1, H = 44, LOW = 22, N = W * W * H, NO = 255, SIDE = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const KEEP = new Set(['crate', 'chest', 'hearth', 'bed', 'altar', 'bedrock'].map((k) => B[k])); // jamais cassés
const DIG = { walker: 1, archer: 0.5, gel: 0.4, gelbaby: 0.2, boomer: 0.6, golem: 3.5, titan: 8, mole: 1.3, wolf: 0.6, bat: 0.3 };
/** Secondes de coups pour un rôdeur */
const effort = (v) => { const b = matOf(v), h = Math.min(1.6, b.hard); return b.key === 'door_metal' ? 26 : Math.max(0.5, h * h * 14); };

class Field { constructor() { this.next = new Int32Array(N); this.dist = new Uint16Array(N); this.pay = new Uint8Array(N); this.o = null; } }

export class Siege {
  constructor(game) { this.g = game; this.now = null; this.work = null; this.spare = new Field(); this.bk = Array.from({ length: 128 }, () => []); this.cracks = new Map(); this.broken = new Map(); this.mending = false; this.t = 0; this.mt = 0; this.raiders = 0; }

  // — But
  /** Le foyer tant qu'il brûle, sinon le joueur */
  get hearth() { const b = this.g.base; return b.at && !b.out && this.g.world.isLoaded(b.at[0], b.at[2]) ? b.at : null; }
  /** Cible d'un assaillant : null = le joueur (il est tout près, ou il vient de frapper) */
  prey(f) {
    const a = this.hearth; if (!a) return null; const me = this.g.player.pos, d = Math.hypot(me.x - f.pos.x, me.y - f.pos.y, me.z - f.pos.z), big = f.K.mass > 2; if (this.g.combat.alive && ((f.grudge > 0 && d < 16) || (f.sees && d < (big ? 4 : 7)))) return null;
    const t = (f.goal ??= { x: 0, y: 0, z: 0 }); t.x = a[0] + 0.5; t.y = a[1]; t.z = a[2] + 0.5; return t;
  }

  // — Terrain
  built(x, y, z) { return !!this.g.world.edits.get(chunkKey(x >> 4, z >> 4))?.has(idx(x & 15, y, z & 15)); }
  /** 0 : on passe ; sinon ce que coûte le passage (NO : impossible). low : une marche basse ne gêne pas les pieds */
  wall(x, y, z, low) {
    const w = this.g.world, v = w.get(x, y, z), id = v & 255; if (!id || id === B.water) return 0; const b = BLOCKS[id], door = b.orient === 'door'; if (door && (v >> 8) & ON) return 0; const bx = w.collisionBoxes(x, y, z); if (!bx.length) return 0;
    if (low && (b.orient === 'stairs' || bx.every((q) => q[4] <= 0.62))) return 0; if (KEEP.has(id) || (!door && !this.built(x, y, z)) || b.hard === Infinity) return NO; return Math.min(60, 3 + Math.round(effort(v) * 2.2));
  }
  stand(x, y, z) { const w = this.g.world; if (w.collisionBoxes(x, y - 1, z).length) return true; return w.id(x, y - 1, z) === B.water || w.id(x, y, z) === B.water || w.collisionBoxes(x, y, z).some((b) => b[4] <= 0.62); }

  // — Champ de distances, calculé par tranches
  start(at) {
    const f = this.spare; this.spare = null; if (!f) return; f.next.fill(-1); f.dist.fill(65535); f.pay.fill(0); f.o = [at[0] - R, at[1] - LOW, at[2] - R]; f.at = at; f.c = 0; f.q = 1; f.seen = 0; for (const b of this.bk) b.length = 0;
    const i = R + R * W + LOW * W * W; f.dist[i] = 0; f.next[i] = i; this.bk[0].push(i); this.work = f;
  }
  grow(max) {
    const f = this.work, w = this.g.world, [ox, oy, oz] = f.o, { bk } = this;
    while (max-- > 0) {
      if (!f.q || f.seen > 30000) { this.work = null; this.spare = this.now || new Field(); this.now = f; return; } while (!bk[f.c & 127].length) f.c++;
      const i = bk[f.c & 127].pop(); f.q--; if (f.dist[i] !== f.c ) continue; f.seen++; const gx = i % W, gz = (i / W | 0) % W, gy = i / (W * W) | 0, x = gx + ox, y = gy + oy, z = gz + oz, base = f.c + 1 + f.pay[i];
      for (const [dx, dz] of SIDE) {
        const X = gx + dx, Z = gz + dz; if (X < 0 || Z < 0 || X >= W || Z >= W || (X - R) ** 2 + (Z - R) ** 2 > R * R || !w.isLoaded(x + dx, z + dz)) continue;
        for (let k = -1; k < 4; k++) { // d'où peut-on venir ici : une marche plus bas (saut) jusqu'à trois plus haut (chute)
          const Y = gy + k, by = y + k; if (Y < 1 || Y >= H - 2 || by < 1 || by >= CH - 2 || !this.stand(x + dx, by, z + dz)) continue; const a = this.wall(x + dx, by, z + dz, true), b = a === NO ? NO : this.wall(x + dx, by + 1, z + dz); if (b === NO) continue; let c = base;
          if (k < 0) { const up = this.wall(x + dx, by + 2, z + dz); if (up === NO) continue; c += up + 1; } let fall = true; for (let q = y + 2; q <= by + 1 && fall; q++) fall = !this.wall(x, q, z); if (!fall) continue;
          const j = X + Z * W + Y * W * W; if (c < f.dist[j]) { f.dist[j] = c; f.next[j] = i; f.pay[j] = Math.min(60, a + b); bk[c & 127].push(j); f.q++; }
        }
      }
    }
  }
  cell(f, x, y, z) { const o = f.o, a = x - o[0], b = y - o[1], c = z - o[2]; return a < 0 || b < 0 || c < 0 || a >= W || b >= H || c >= W ? -1 : a + c * W + b * W * W; }
  at(f, i) { return [i % W + f.o[0], (i / (W * W) | 0) + f.o[1], (i / W | 0) % W + f.o[2]]; }
  /** Prochaine étape d'un assaillant → { yaw, wall: [x, y, z] à abattre | null, far: aucune route } */
  lead(m) {
    const f = this.now; if (!f) return null; const x = Math.floor(m.pos.x), z = Math.floor(m.pos.z), y0 = Math.floor(m.pos.y + 0.3); let i = -1; for (let k = 0; k < 5; k++) { const j = this.cell(f, x, y0 - k + 1, z); if (j >= 0 && f.next[j] >= 0) { i = j; break; } }
    if (i < 0) return (x - f.at[0]) ** 2 + (z - f.at[2]) ** 2 < 900 ? { far: true } : null; const n = f.next[i]; if (n === i) return null; const c = this.at(f, i), t = this.at(f, n), up = t[1] > c[1]; let a = t;
    const u = f.next[n]; if (u !== n && !f.pay[n] && !f.pay[u]) { const q = this.at(f, u); if (q[1] === t[1] && t[1] === c[1]) a = [(t[0] + q[0]) / 2, t[1], (t[2] + q[2]) / 2]; }
    const dx = a[0] + 0.5 - m.pos.x, dz = a[2] + 0.5 - m.pos.z, near = Math.hypot(t[0] + 0.5 - m.pos.x, t[2] + 0.5 - m.pos.z) < 1.15 + m.hw; let wall = null;
    if (near) { const l = [[t[0], t[1] + 1, t[2]], t]; if (up) l.unshift([c[0], c[1] + 2, c[2]]); if (m.h > 2) l.unshift([t[0], t[1] + 2, t[2]]); for (const q of l) { const k = this.wall(q[0], q[1], q[2], q === t); if (k && k < NO) { wall = q; break; } } }
    return { yaw: Math.atan2(-dx, -dz), wall };
  }

  // — Démolition
  /** Les masses n'entrent pas par les portes : elles défoncent ce qui les arrête */
  ram(m, dt) {
    const p = m.pos, X = p.x - Math.sin(m.yaw) * (m.hw + 0.45), Z = p.z - Math.cos(m.yaw) * (m.hw + 0.45), q = m.hw * 0.8, c = Math.cos(m.yaw), s = Math.sin(m.yaw);
    for (let y = Math.floor(p.y + 0.7); y < p.y + m.h; y++) for (const o of [0, -q, q]) { const x = Math.floor(X + c * o), z = Math.floor(Z - s * o), k = this.wall(x, y, z); if (k && k < NO) { this.gnaw(m, [x, y, z], dt); return true; } } return false;
  }
  gnaw(m, [x, y, z], dt) {
    const { g } = this, k = pkey(x, y, z), v = g.world.get(x, y, z), n = (this.cracks.get(k) || 0) + dt * (DIG[m.kind] ?? 1); this.cracks.set(k, n); if ((m.bite = (m.bite || 0) - dt) <= 0) { m.bite = 0.55; m.hitT = 0.28; m.armSide = Math.random() < 0.5 ? 1 : -1; g.audio.mat(matOf(v).snd, x + 0.5, y + 0.5, z + 0.5, 0.8, 0.7); g.fx.burst(x, y, z, v, 5); }
    if (n >= effort(v)) this.breach(x, y, z);
  }
  /** Un coup isolé (rocher, pierre lancée) entame un bloc */
  chip(x, y, z, n) { const w = this.wall(x, y, z); if (!w || w === NO) return; const k = pkey(x, y, z), c = (this.cracks.get(k) || 0) + n; this.cracks.set(k, c); if (c >= effort(this.g.world.get(x, y, z))) this.breach(x, y, z); }
  breach(x, y, z) {
    const { g } = this, w = g.world, v = w.get(x, y, z), door = BLOCKS[v & 255].orient === 'door'; if (door && (v >> 8) & 4) y--; g.audio.break(matOf(v).snd, x + 0.5, y + 0.5, z + 0.5, 1.2);
    for (const Y of door ? [y + 1, y] : [y]) { const q = w.get(x, Y, z); if (!(q & 255)) continue; const k = pkey(x, Y, z); if (!this.broken.has(k)) this.broken.set(k, q); this.cracks.delete(k); g.fx.burst(x, Y, z, q, 20, 1.2); w.set(x, Y, z, 0); } this.stale = true;
  }
  /** Explosion d'un boumeur contre un mur : ouvre une brèche dans ce qui n'est pas trop dur */
  blow(x, y, z, r, max = 14) { for (let a = Math.floor(x - r); a <= x + r; a++) for (let b = Math.floor(y - r); b <= y + r; b++) for (let c = Math.floor(z - r); c <= z + r; c++) { if (b < 2 || Math.hypot(a + 0.5 - x, b + 0.5 - y, c + 0.5 - z) > r) continue; const k = this.wall(a, b, c); if (k && k < NO && effort(this.g.world.get(a, b, c)) <= max) this.breach(a, b, c); } }

  /** Aube : ce qui a été abattu se relève si le foyer a tenu */
  dawn(held) { this.cracks.clear(); if (held) this.mending = this.broken.size > 0; else { this.broken.clear(); this.mending = false; } }
  mend(dt) {
    if ((this.mt -= dt) > 0) return; this.mt = 0.07; const { g } = this, w = g.world, bodies = g.walkers();
    for (const [k, v] of this.broken) {
      const [x, y, z] = unkey(k); if (!w.isLoaded(x, z)) continue; if (!w.replaceable(x, y, z)) { this.broken.delete(k); continue; } const door = BLOCKS[v & 255].orient === 'door'; if (door && (v >> 8) & 4 && this.broken.has(pkey(x, y - 1, z))) continue; if (bodies.some((e) => overlapsBlock(e, x, y, z, [[0, 0, 0, 1, 1, 1]]))) continue;
      this.broken.delete(k); w.set(x, y, z, v); if (door && !((v >> 8) & 4)) { const u = pkey(x, y + 1, z); if (this.broken.has(u) && w.replaceable(x, y + 1, z)) w.set(x, y + 1, z, this.broken.get(u)); this.broken.delete(u); } g.fx.sparks(x + 0.5, y + 0.5, z + 0.5, g.fx.fireTile, 5, 0.7, 0.5); if (Math.random() < 0.4) g.audio.place(matOf(v).snd, x + 0.5, y + 0.5, z + 0.5, 0.6); break;
    }
    if (!this.broken.size) this.mending = false;
  }

  update(dt) {
    const { g } = this; if (this.mending) this.mend(dt); this.raiders = 0; for (const f of g.foes.list) if (f.raid && !f.dead) this.raiders++; if (!this.raiders) { if (!g.foes.red && this.now) { this.spare = this.now; this.now = null; } if (!this.work) return; }
    if (this.work) { this.grow(500); return; } if ((this.t -= dt) > 0 && !this.stale) return; if (this.stale && this.t > 1.6) return; this.stale = false; this.t = 2;
    const h = this.hearth; if (h) return this.start(h); const p = g.player.pos; if (!g.combat.alive) return; const x = Math.floor(p.x), z = Math.floor(p.z); let y = Math.floor(p.y + 0.1); while (y > 2 && !this.stand(x, y, z)) y--; this.start([x, y, z]);
  }
  serialize() { return { broken: [...this.broken], mending: this.mending }; }
  deserialize(d) { if (!d) return; this.broken = new Map(d.broken || []); this.mending = !!d.mending; }
}
