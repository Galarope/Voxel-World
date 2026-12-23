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
