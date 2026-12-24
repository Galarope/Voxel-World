// Planche des poses : armes et outils en main, image par image.  node tests/poses.mjs <dossier> [arme…]
import { launch, wait, newWorld } from './lib.mjs';
const [, , out = (await import('node:os')).tmpdir(), ...only] = process.argv; const { b, p, errors } = await launch(process.env.URL, { w: 960, h: 600 }); const ev = (f, a) => p.evaluate(f, a);
const SHEET = { sword: [['sword', 0.08], ['sword', 0.22], ['sword', 0.42], ['swordB', 0.2], ['swordB', 0.42], ['stab0', 0.2], ['stab0', 0.4], ['stab1', 0.4], ['stab2', 0.36]], hammer: [['hammer', 0.14], ['hammer', 0.25], ['hammer', 0.6]], bow: [['draw', 0.3], ['draw', 1]], pick: [['pick', 0.25], ['pick', 0.55]] };
try {
  await wait(700); await newWorld(p, { seed: '4242', mode: 'adventure' }); await wait(900);
  await ev(async () => { const g = game; g.foes.auto = false; g.hour = 10; g.settings.freeze = true; g.weather.auto = false; g.weather.cloud = g.weather.wet = 0; g.weather.kind = 'clear'; g.player.pitch = -0.1; g.ui.guide = null; g.ui.guideEl.hidden = true; g.ui.root && (g.ui.root.style.opacity = 0); });
  for (const [k, list] of Object.entries(SHEET)) { if (only.length && !only.includes(k)) continue;
    await ev((k) => { const g = game; if (k === 'pick') g.tools.setHand('pick'); else { g.tools.setHand('weapon'); g.combat.select(['sword', 'hammer', 'bow'].indexOf(k)); } g.hour = 10; }, k); await wait(700); await p.screenshot({ path: `${out}/${k}-0.png` }); let n = 0;
    for (const [m, t] of list) { await ev(([m, t]) => { const g = game, H = g.hand; if (m === 'draw') { g.combat.update2 ??= g.combat.update; g.combat.update = function () { this.draw = t; }; } else { H.attack(m, 1, m === 'sword' ? -1 : 1); H.at = t; H.dur = 1e9; } }, [m, t]); await wait(350); await p.screenshot({ path: `${out}/${k}-${++n}.png` }); }
    await ev(() => { const g = game; g.hand.at = 1; g.hand.dur = 0.4; if (g.combat.update2) { delete g.combat.update; g.combat.draw = 0; } }); }
  if (!only.length || only.includes('bloc')) { await ev(async () => { const { B } = await import('/src/world/blocks.js'); const g = game; g.tools.setHand('block'); g.inv.slots[0] = { id: B.planks_oak, n: 9 }; g.inv.select(0); g.inv.onChange(); }); await wait(700); await p.screenshot({ path: `${out}/bloc.png` }); }
} finally { const e = [...new Set(errors)]; if (e.length) console.log('erreurs console :', e.slice(0, 5)); await b.close(); }
