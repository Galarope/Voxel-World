// Stockage local : IndexedDB, avec repli en mémoire si indisponible (navigation privée stricte…)
const mem = { worlds: new Map(), chunks: new Map(), plans: new Map() };
let dbp = null, persistent = true;
function open() {
  return (dbp ??= new Promise((ok) => {
    try {
      const r = indexedDB.open('voxelworld', 1);
      r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('worlds', { keyPath: 'id' }); d.createObjectStore('chunks', { keyPath: ['w', 'k'] }).createIndex('w', 'w'); d.createObjectStore('plans', { keyPath: 'id' }); };
      r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => { persistent = false; ok(null); };
    } catch { persistent = false; ok(null); }
  }));
}
const done = (q) => new Promise((ok, ko) => { q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error); });
export const isPersistent = async () => { await open(); return persistent; };
export async function all(store) { const d = await open(); return d ? done(d.transaction(store).objectStore(store).getAll()) : [...mem[store].values()]; }
export async function get(store, key) { const d = await open(); return d ? done(d.transaction(store).objectStore(store).get(key)) : mem[store].get(key); }
export async function put(store, v) { const d = await open(); if (!d) { mem[store].set(v.id, v); return; } return done(d.transaction(store, 'readwrite').objectStore(store).put(v)); }
export async function del(store, key) { const d = await open(); if (!d) { mem[store].delete(key); return; } return done(d.transaction(store, 'readwrite').objectStore(store).delete(key)); }
export async function chunksOf(w) { const d = await open(); return d ? done(d.transaction('chunks').objectStore('chunks').index('w').getAll(w)) : [...mem.chunks.values()].filter((c) => c.w === w); }
/** Écrit le monde et ses chunks modifiés dans une seule transaction (tout ou rien). */
export async function saveWorld(meta, chunks) {
  const d = await open(); if (!d) { mem.worlds.set(meta.id, meta); for (const c of chunks) mem.chunks.set(c.w + '/' + c.k, c); return; }
  return new Promise((ok, ko) => { const t = d.transaction(['worlds', 'chunks'], 'readwrite'); t.objectStore('worlds').put(meta); const s = t.objectStore('chunks'); for (const c of chunks) s.put(c); t.oncomplete = ok; t.onerror = t.onabort = () => ko(t.error); });
}
export async function deleteWorld(id) {
  const d = await open(); if (!d) { mem.worlds.delete(id); for (const [k, c] of mem.chunks) if (c.w === id) mem.chunks.delete(k); return; }
  return new Promise((ok, ko) => { const t = d.transaction(['worlds', 'chunks'], 'readwrite'); t.objectStore('worlds').delete(id); const r = t.objectStore('chunks').index('w').openKeyCursor(IDBKeyRange.only(id)); r.onsuccess = () => { const c = r.result; if (c) { t.objectStore('chunks').delete(c.primaryKey); c.continue(); } }; t.oncomplete = ok; t.onerror = () => ko(t.error); });
}
