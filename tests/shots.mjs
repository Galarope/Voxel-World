// Captures de référence : la même promenade à plusieurs heures et dans plusieurs biomes.  node tests/shots.mjs <dossier> [scène…]
import { launch, wait, newWorld } from './lib.mjs';
const [, , out, ...only] = process.argv; const { b, p, errors } = await launch(process.env.URL, { w: 1440, h: 810 }); const ev = (f, a) => p.evaluate(f, a);
/** Cherche une colonne du biome voulu, au plus près du départ */
const find = (biome) => ev((biome) => { const g = game.world.gen; for (let r = 20; r < 3000; r += 24) for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283, x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r); if (g.column(x, z).biome === biome && g.column(x + 14, z).biome === biome && g.column(x - 14, z + 9).biome === biome) return [x, z]; } return null; }, biome);
const SCENES = [
  ['depart', null, 9.5, 'clear'], ['midi', 'forest', 12.5, 'clear'], ['cerisiers', 'cherry', 16.2, 'clear'], ['couchant', 'plains', 17.7, 'clear'], ['nuit', 'plains', 23.5, 'clear'],
  ['lac', 'beach', 10, 'clear'], ['desert', 'desert', 14, 'clear'], ['neige', 'snow', 11, 'rain'], ['montagne', 'mountain', 8, 'cloudy'], ['pluie', 'forest', 13, 'storm'], ['automne', 'autumn', 7.3, 'clear'],
];
try {
  await wait(900); await newWorld(p, { seed: '4242' }); await wait(1500);
  for (const [name, biome, hour, wx] of SCENES) {
    if (only.length && !only.includes(name)) continue; const at = biome ? await find(biome) : null; if (biome && !at) { console.log('biome absent', biome); continue; }
    await ev(([at, hour, wx]) => { const g = game; g.settings.freeze = true; g.hour = hour; g.weather.auto = false; g.weather.kind = wx; const q = { clear: [0, 0], cloudy: [0.55, 0], rain: [0.85, 1], storm: [1, 1] }[wx]; g.weather.cloud = q[0]; g.weather.wet = q[1]; g.ui.guideEl.hidden = true; g.ui.guide = null; if (at) { g.player.flying = true; const h = g.world.gen.column(...at).h; g.player.teleport(at[0] + 0.5, Math.max(h, 42) + 6, at[1] + 0.5); } g.player.pitch = -0.16; }, [at, hour, wx]);
    await p.waitForFunction(() => game.world.missing === 0, null, { timeout: 40000 }).catch(() => {}); await wait(1800);
    await ev(() => { game.discovery.t = 99; game.ui.discEl.replaceChildren(); game.ui.queue = []; }); await wait(200); await p.screenshot({ path: `${out}/${name}.png` }); console.log(name, at, await ev(() => `${Math.round(game.fps)} i/s, ${game.renderer.info.render.calls} appels, ${(game.renderer.info.render.triangles / 1000).toFixed(0)}k tri`));
  }
} finally { const e = [...new Set(errors)]; if (e.length) console.log('erreurs console :', e.slice(0, 5)); await b.close(); }
