// Vérifie une version construite :  node tests/smoke.mjs <url> [dossier captures]
import assert from 'node:assert/strict';
import { launch, wait, newWorld } from './lib.mjs';
const [, , url, out] = process.argv; const { b, p, errors } = await launch(url);
try {
  await wait(1500); await newWorld(p); await wait(2500); if (out) await p.screenshot({ path: out + '/build.png' });
  const n = await p.evaluate(async () => { const P = game.player.pos; game.world.set(Math.floor(P.x), Math.floor(P.y) + 6, Math.floor(P.z), 39); await game.quit(); return (await game.save.list()).length; }); assert.equal(n, 1);
  await p.reload(); await wait(1200); const r = await p.evaluate(async () => { const m = (await game.save.list())[0]; return [m.name, (await game.save.loadEdits(m.id)).size]; }); assert.equal(r[1], 1); console.log('  ✓ version construite : jouable et sauvegarde persistante', r[0], Math.round(await p.evaluate(() => game.fps)), 'i/s');
} finally { console.log('erreurs console :', [...new Set(errors)].slice(0, 5)); await b.close(); }
