// Sauvegarde automatique des mondes (différences par rapport à la génération), import / export.
import * as db from './db.js';
import { BLOCKS } from '../world/blocks.js';
import { pack, unpacker } from '../world/micro.js';
import { VOL } from '../world/constants.js';

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export class SaveManager {
  constructor(game) { this.g = game; this.busy = null; }
  list() { return db.all('worlds').then((l) => l.sort((a, b) => b.updated - a.updated)); }
  create(name, seedText, seed, mode) { return { id: uid(), v: 1, name, seedText, seed, mode, hour: 8.6, created: Date.now(), updated: Date.now(), played: 0, caverns: true }; } // caverns : étages souterrains ; absent des mondes plus anciens, dont le sous-sol ne doit pas changer sous leurs constructions
  async loadEdits(id) {
    const m = new Map(); for (const c of await db.chunksOf(id)) { const q = new Map(), d = c.d, un = unpacker(c.m); for (let i = 0; i + 1 < d.length; i += 2) if (d[i] < VOL && BLOCKS[d[i + 1] & 255]) q.set(d[i], un(d[i + 1])); m.set(c.k, q); } return m;
  }
  async save(silent = true) {
    const { g } = this; if (!g.meta || this.busy) return this.busy;
    const w = g.world, meta = g.meta; for (const [k, s] of Object.entries(g.systems)) if (s.serialize) (meta.sys ??= {})[k] = s.serialize(); // peut modifier le monde (plateformes) → avant les chunks
    Object.assign(meta, { mode: g.mode, hour: g.hour, updated: Date.now(), player: g.player.serialize(), inv: g.inv.serialize(), stats: { ...g.stats } }); if (g.thumb) meta.thumb = g.thumb;
    const keys = [...w.dirtyEdits]; w.dirtyEdits.clear();
    const chunks = keys.map((k) => { const e = w.edits.get(k), d = new Uint32Array(e.size * 2), { values, m } = pack([...e.values()]); let i = 0; for (const a of e.keys()) { d[i * 2] = a; d[i * 2 + 1] = values[i++]; } return m.length ? { w: meta.id, k, d, m } : { w: meta.id, k, d }; });
    g.ui.saving(true);
    this.busy = db.saveWorld(structuredClone(meta), chunks).then(() => { if (!silent) g.ui.toast('Monde sauvegardé'); return true; }, (e) => { console.error(e); for (const k of keys) w.dirtyEdits.add(k); g.ui.toast('La sauvegarde a échoué (stockage plein ?)', 'warn'); return false; }).finally(() => { this.busy = null; g.ui.saving(false); });
    return this.busy;
  }
  remove(id) { return db.deleteWorld(id); }
  /** Demande au navigateur de ne pas effacer les mondes quand la place vient à manquer */
  protect() { if (this.asked) return; this.asked = true; navigator.storage?.persist?.().catch(() => { /* refusé : l'export reste possible */ }); }
  /** Heures jouées depuis la dernière copie exportée, à partir de deux ; 0 sinon */
  stale(m) { const h = ((m?.played || 0) - (m?.backup?.played || 0)) / 3600; return h >= 2 ? h : 0; }
  /** Une copie vient d'être faite */
  async backed(id) { const live = this.g.meta?.id === id, m = live ? this.g.meta : await db.get('worlds', id); if (!m) return; m.backup = { at: Date.now(), played: m.played || 0 }; if (live) { await this.busy; await this.save(); } else await db.put('worlds', m); }
  async export(id) { const meta = await db.get('worlds', id), chunks = await db.chunksOf(id); return new Blob([JSON.stringify({ format: 'voxelworld', v: 1, meta, chunks: chunks.map((c) => [c.k, Array.from(c.d), ...(c.m ? [Array.from(c.m)] : [])]) })], { type: 'application/json' }); }
  async import(text) {
    const j = JSON.parse(text); if (j.format !== 'voxelworld' || !j.meta || !Array.isArray(j.chunks) || !Number.isFinite(j.meta.seed)) throw new Error('Fichier non reconnu');
    const id = uid(), m = j.meta, meta = { ...m, id, seed: m.seed >>> 0, name: String(m.name || 'Monde importé').slice(0, 40), seedText: String(m.seedText ?? m.seed).slice(0, 60), mode: ['explore', 'adventure'].includes(m.mode) ? m.mode : 'creative', updated: Date.now(), created: Number(m.created) || Date.now(), hour: Number(m.hour) || 9, backup: { at: Date.now(), played: Number(m.played) || 0 } };
    if (typeof meta.thumb !== 'string' || !/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(meta.thumb)) delete meta.thumb;
    await db.saveWorld(meta, j.chunks.filter((c) => Number.isFinite(c[0]) && Array.isArray(c[1])).map(([k, d, m]) => ({ w: id, k, d: Uint32Array.from(d), ...(Array.isArray(m) ? { m: Uint8Array.from(m) } : {}) }))); return meta;
  }
  plans() { return db.all('plans'); }
  addPlan(p) { return db.put('plans', { ...p, id: uid(), at: Date.now() }); }
  delPlan(id) { return db.del('plans', id); }
}
