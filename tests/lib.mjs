// Petit harnais Playwright utilisé par les tests navigateur (Chrome installé requis)
import { chromium } from 'playwright-core';
export async function launch(url = 'http://localhost:5190/', { w = 1280, h = 720 } = {}) {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
  const p = await b.newPage({ viewport: { width: w, height: h } }); const errors = [];
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text().slice(0, 600)); }); p.on('pageerror', (e) => errors.push('PAGE ' + e.stack?.slice(0, 600)));
  await p.goto(url); return { b, p, errors };
}
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Crée un monde et attend qu'il soit jouable (souris libre : pas de capture de pointeur en headless) */
export async function newWorld(p, { seed = '4242', mode = 'creative' } = {}) {
  await p.evaluate(async ([seed, mode]) => { const g = window.game; g.input.free = true; g.settings.auto = false; g.start(g.save.create('Monde test', seed, Number(seed), mode)); }, [seed, mode]);
  await p.waitForFunction(() => window.game.state === 'play', null, { timeout: 15000 });
}
/** Outils des essais simulés : le jeu n'avance que par sim(), aussi vite que la machine le permet.
 *  → { b, p, errors, ev, shot, check, end } ; dans la page : g, w, B, V, sim, goto, face, pad, hold, click */
export async function rig(name, { mode = 'adventure', seed = '777', out = process.argv[2] } = {}) {
  const { b, p, errors } = await launch(process.env.URL), part = process.env.PART, tally = { ok: 0, ko: 0, cur: 'A' }; await wait(500); await newWorld(p, { seed, mode });
  await p.evaluate(async () => {
    const [{ B }, { V }] = await Promise.all([import('/src/world/blocks.js'), import('/src/world/constants.js')]), g = game; Object.assign(window, { B, V, g, w: g.world }); g.renderer.setAnimationLoop(null); g.ui.guide = null; g.ui.guideEl.hidden = true; g.quest.told = true; g.settings.danger = 1; g.foes.auto = false; const rest = () => new Promise((r) => setTimeout(r));
    window.sim = async (s, stop) => { for (let i = 0; i < s * 20; i++) { g.tick(0.05); g.input.end(); if (i % 20 === 0) await rest(); if (stop?.()) return true; } return false; };
    window.goto = async (x, y, z, yaw = 0, pitch = 0) => { g.player.teleport(x, y, z); g.player.yaw = yaw; g.player.pitch = pitch; for (let i = 0; i < 600; i++) { g.world.update(x, z); if (i > 3 && g.world.progress(4) >= 1) break; await new Promise((r) => setTimeout(r, 20)); } };
    window.face = (x, y, z) => { const p = g.player, dx = x - p.pos.x, dy = y - p.pos.y - p.eyeH, dz = z - p.pos.z; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); };
    /** Dalle d'essai loin au-dessus du relief */
    window.pad = async (r = 14, y = 95) => { const X = Math.floor(g.player.pos.x), Z = Math.floor(g.player.pos.z); for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) for (let k = 0; k < 14; k++) if (!k || w.get(X + x, y + k, Z + z)) w.set(X + x, y + k, Z + z, k ? 0 : B.stone_bricks); g.player.teleport(X + 0.5, y + 1.02, Z + 0.5); await sim(0.3); return [X, y, Z]; };
    window.hold = async (keys, s, stop) => { for (const k of keys) { if (k === 'jump') g.input.press('jump', performance.now()); g.input.keys.add(k); } const r = await sim(s, stop); for (const k of keys) g.input.keys.delete(k); return r; };
    window.click = async (b = 0, s = 0.1) => { g.input.btn.add(b); g.input.bedge.add(b); await sim(s); g.input.btn.delete(b); };
  });
  const ev = (f, a) => p.evaluate(f, a), shot = async (n) => { if (!out) return; await ev(() => { for (let i = 0; i < 16; i++) { game.last = performance.now(); game.tick(0.001); game.render(); } }); await wait(350); await p.screenshot({ path: `${out}/${n}.png` }); };
  const check = async (n, f) => { if (part && part !== tally.cur) return; try { const r = await f(); tally.ok++; console.log('  ✓', n, r === undefined ? '' : typeof r === 'string' ? r : JSON.stringify(r)); } catch (e) { tally.ko++; console.log('  ✗', n, '\n     ', e.message.split('\n').slice(0, 5).join(' | ')); } };
  const end = async () => { const bad = [...new Set(errors)].filter((e) => !/GPU stall|ReadPixels|willReadFrequently/.test(e)); if (bad.length) console.log('  erreurs console :\n   ', bad.slice(0, 6).join('\n    ')); await b.close(); console.log(`${name}${part ? ' ' + part : ''} : ${tally.ok} réussis, ${tally.ko} ratés`); process.exitCode = tally.ko || bad.length ? 1 : 0; };
  return { b, p, errors, ev, shot, check, end, part: (c) => { tally.cur = c; } };
}
