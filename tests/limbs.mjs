// Membres coupés dans Chrome : un ennemi tient sur ce qu'il lui reste.  Serveur requis : npm run dev  →  node tests/limbs.mjs [dossier captures]
import assert from 'node:assert/strict';
import { launch, wait, newWorld } from './lib.mjs';
const out = process.argv[2]; const { b, p, errors } = await launch(process.env.URL); let ok = 0, ko = 0;
const check = async (n, f) => { try { const r = await f(); ok++; console.log('  ✓', n, r === undefined ? '' : JSON.stringify(r)); } catch (e) { ko++; console.log('  ✗', n, '\n     ', e.message.split('\n').slice(0, 5).join(' | ')); } };
const ev = (f, a) => p.evaluate(f, a), shot = (n) => (out ? p.screenshot({ path: `${out}/${n}.png` }) : 0);
try {
  await wait(600); await newWorld(p, { seed: '777', mode: 'adventure' });
  await ev(async () => {
    const [{ B }, { FOES }] = await Promise.all([import('/src/world/blocks.js'), import('/src/combat/foes.js')]); const g = game, w = g.world; Object.assign(window, { B, FOES, g, w }); g.foes.auto = false; g.settings.animals = 0; g.animals.dispose(); g.ui.guide = null; g.ui.guideEl.hidden = true; g.hour = g.foes.prev = 10;
    window.X = Math.floor(g.player.pos.x); window.Z = Math.floor(g.player.pos.z); window.Y = 100; for (let x = -16; x <= 16; x++) for (let z = -16; z <= 16; z++) w.set(X + x, Y, Z + z, B.stone_bricks);
    g.player.teleport(X + 0.5, Y + 1.01, Z + 0.5); g.player.yaw = 0; g.player.pitch = -0.2;
    window.put = (k, x = 0, d = 4) => { const f = g.foes.spawn(k, X + 0.5 + x, Y + 1.01, Z + 0.5 - d); f.yaw = f.ty = Math.PI; return f; };
    /** Tranche une partie à mi-hauteur, comme un coup d'épée porté dessus */
    window.cut = (f, n, dmg = 1) => { f.hp = f.max = 1e4; const had = f.legs; for (let k = 0; k < 14 && f.legs === had; k++) { const q = f.body.by[n]; f.group?.updateMatrixWorld(true); q.mesh.updateWorldMatrix(true, false); const e = q.mesh.matrixWorld.elements, h = (q.def.pivot[1] - q.def.box[1]) * f.body.S * 0.3, c = [e[12] - e[4] * h, e[13] - e[5] * h, e[14] - e[6] * h]; g.foes.hit(f, { dmg, type: 'sword', point: c, dir: [0, 0, -0.3], axes: [[[1, 0, 0], 0.4], [[0, 1, 0], 0.12], [[0, 0, 1], 0.4]] }); } return f.legs < had; };
    /** Écart entre le point le plus bas du corps et le sol */
    window.gap = (f) => { let lo = 1e9; for (const q of f.body.parts) { if (!q.alive) continue; q.mesh.updateWorldMatrix(true, false); const e = q.mesh.matrixWorld.elements; for (let i = 0; i < q.tile.length; i++) if (q.tile[i]) { const v = f.body.world(q, i); lo = Math.min(lo, Array.isArray(v) ? v[1] : v.y); } } return +(lo - (Y + 1)).toFixed(2); };
    window.kinds = Object.keys(FOES).filter((k) => { const f = put(k, 0, 9), two = f.legMax === 2; g.foes.clear(); return two; });
  }); await wait(300);
  await check('une jambe coupée : le corps tombe, puis se relève et sautille', async () => {
    const r = await ev(async () => { g.combat.hp = 1e9; const s = (ms) => new Promise((q) => setTimeout(q, ms)), res = {}; const l = kinds.map((k, i) => ({ k, f: put(k, (i - kinds.length / 2) * 2.4, 8), fell: 0 })); await s(80); for (const q of l) q.c = cut(q.f, 'legR'); const t0 = performance.now(); while (performance.now() - t0 < 1000) { for (const q of l) q.fell = Math.max(q.fell, q.f.fall); await s(30); } for (const q of l) res[q.k] = { c: q.c, legs: q.f.legs, fell: +q.fell.toFixed(2) }; g.foes.clear(); return res; }); for (const [k, q] of Object.entries(r)) assert.ok(q.c && q.legs === 1 && q.fell > 1.2, k + JSON.stringify(q)); return Object.keys(r); });
  await check('deux jambes coupées : il rampe, posé au sol', async () => {
    const r = await ev(async () => { const s = (ms) => new Promise((q) => setTimeout(q, ms)), res = {}; const l = kinds.map((k, i) => ({ k, f: put(k, (i - kinds.length / 2) * 2.4, 8) })); await s(80); for (const { f } of l) { cut(f, 'legR'); cut(f, 'legL'); } const tops = l.map(() => 0); for (let n = 0; n < 60; n++) { l.forEach(({ f }, i) => { if (f.phase === 'lie') tops[i] = Math.max(tops[i], +(1 - 2 * (f.q.x ** 2 + f.q.z ** 2)).toFixed(2)); }); await s(40); } const gaps = l.map(() => []); for (let n = 0; n < 24; n++) { l.forEach(({ f }, i) => gaps[i].push(gap(f))); await s(150); } l.forEach(({ k, f }, i) => { res[k] = { crawl: f.crawl, phase: f.phase, arms: f.arms, S: f.body.S, gap: [Math.min(...gaps[i]), gaps[i].sort((a, b) => a - b)[Math.floor(gaps[i].length * 0.8)]] /* il retombe un instant quand ses bras se lèvent */, top: tops[i] }; }); g.foes.clear(); return res; }); for (const [k, q] of Object.entries(r)) { assert.ok(q.crawl && q.phase === 'lie', k + JSON.stringify(q)); assert.ok(q.gap.every((y) => Math.abs(y) < 0.1 + q.S), k + ' ne touche pas le sol ' + JSON.stringify(q)); assert.ok(q.top < 0.4, k + ' se redresse sans jambes ' + JSON.stringify(q)); } return r; });
  await ev(() => { window.demo = kinds.slice(0, 4).map((k, i) => { const f = put(k, i * 1.6 - 2.4, 4); cut(f, 'legR'); if (i & 1) cut(f, 'legL'); return f; }); }); await wait(700); await shot('jambes');
  await check('barre de vie : elle se vide puis s’efface avec l’ennemi, même mort d’un membre tranché', async () => {
    const r = await ev(async () => { const until = async (T) => { const c = g.clock; do await new Promise(requestAnimationFrame); while (g.clock - c < T); }, A = g.ui.adv, bar = () => (A.foeEl.hidden ? null : parseFloat(A.foeBar.style.width)), res = [], yaw = g.player.yaw; g.player.yaw = Math.PI;
      for (const end of [(f) => g.foes.kill(f, { type: 'sword', dir: [0, 0, -1], point: [f.pos.x, f.pos.y + 1, f.pos.z] }), (f) => { g.foes.list.splice(g.foes.list.indexOf(f), 1); g.foes.free(f); }]) { const f = put('walker', 6, 6); f.stun = 1e9; f.hp = f.max * 0.3; g.combat.feedback(f, { d: 1 }); await until(0.05); const a = bar(); end(f); await until(0.05); const b = bar(); await until(0.6); res.push([a, b, bar()]); } g.player.yaw = yaw; return res; });
    assert.deepEqual(r, [[30, 0, null], [30, null, null]]); });
  await check('les morceaux coupés finissent par terre', async () => { await wait(1500); const r = await ev(() => { const l = g.gibs.list.map((e) => +(e.pos.y - Y - 1).toFixed(2)); g.foes.clear(); return l; }); assert.ok(r.length > 0, 'aucun morceau'); assert.ok(r.every((y) => y > -0.1 && y < 0.7), JSON.stringify(r)); return r.length; });
  await check('restes dans un décor encombré : ni coincés, ni bruyants', async () => {
    const r = await ev(async () => {
      let seed = 7; const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647, res = {}, kinds5 = Object.keys(FOES).slice(0, 5); g.player.flying = true; g.player.teleport(X + 0.5, Y + 9, Z + 0.5);
      const scenes = { couloir: (x) => (x & 1 ? B.stone_bricks : 0), puits: (x, y, z) => ((x | z) & 1 ? B.stone_bricks : 0), fouillis: (x, y) => { const q = rand(); return y > 2 ? 0 : q < 0.16 ? B.stone_bricks : q < 0.24 ? B.fence : q < 0.32 ? B.slab_stone : q < 0.4 ? B.stairs_oak : 0; } };
      for (const [n, at] of Object.entries(scenes)) {
        for (let x = -12; x <= 12; x++) for (let z = -8; z <= 8; z++) for (let y = 1; y < 5; y++) w.set(X + x, Y + y, Z + z, at(x, y, z)); const o = (res[n] = { morceaux: 0, bruits: 0, tard: 0, pire: 0, eveilles: 0, plantes: 0 });
        for (let round = 0; round < 3; round++) {
          g.foes.clear(); g.gibs.dispose(); const l = kinds5.map((k, i) => { for (let y = 1; y < 3; y++) w.set(X + i * 4 - 8, Y + y, Z + round * 2 - 2, 0); return put(k, i * 4 - 8, 2 - round * 2); }); await new Promise((q) => setTimeout(q, 60));
          for (const q of l) { q.hp = 0.1; g.foes.hit(q, { dmg: 400, type: ['sword', 'hammer', 'blast'][round], point: [q.pos.x, q.pos.y + q.h * 0.6, q.pos.z], dir: [rand() - 0.5, 0.2, rand() - 0.5], axes: [[[1, 0, 0], 0.3], [[0, 1, 0], 0.3], [[0, 0, 1], 0.3]] }); }
          // Six secondes simulées d'une traite, en comptant les bruits de chaque morceau
          const mine = new Map(g.gibs.list.map((e) => [e, 0])), step = g.gibs.step; let T = 0, cur = null; for (const e of g.gibs.list) e.life = 9; o.morceaux += mine.size; g.audio.thud = () => { o.bruits++; if (T > 3) o.tard++; if (cur) mine.set(cur, mine.get(cur) + 1); }; g.gibs.step = function (e, dt) { cur = e; step.call(this, e, dt); cur = null; };
          for (; T < 6; T += 1 / 60) g.gibs.update(1 / 60); delete g.gibs.step; delete g.audio.thud; o.pire = Math.max(o.pire, ...mine.values()); for (const e of g.gibs.list) { if (!e.asleep) o.eveilles++; if (g.gibs.depth(e.pos.x, e.pos.y, e.pos.z) >= 0) o.plantes++; }
        }
      } g.gibs.dispose(); g.foes.clear(); return res; });
    for (const [n, q] of Object.entries(r)) { assert.ok(q.morceaux > 10, n + ' : pas de restes'); assert.ok(q.pire <= 3 && q.tard <= 2 /* un éclat qui glisse d'un rebord */ && !q.eveilles && !q.plantes, n + ' ' + JSON.stringify(q)); } return r; });
} finally { console.log(`${ok} réussis, ${ko} échoués`); if (errors.length) console.log('erreurs console :\n' + [...new Set(errors)].join('\n')); await b.close(); process.exitCode = ko || errors.length ? 1 : 0; }
