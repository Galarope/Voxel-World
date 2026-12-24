// Worker : génération de chunks et meshing hors du thread principal
import { Generator, initialLight } from './generator.js';
import { appendPatterns } from './micro.js';
import { meshChunk, transfers } from './mesher.js';

let gen = null;
onmessage = ({ data: m }) => {
  if (m.type === 'init') { gen = new Generator(m.seed, m.opts); return; }
  if (m.type === 'patterns') { appendPatterns(m.bytes); return; }
  if (m.type === 'gen') {
    const r = gen.generate(m.cx, m.cz);
    if (m.edits) { // modifications du joueur : paires [index, voxel]
      const e = m.edits;
      for (let i = 0; i < e.length; i += 2) r.blocks[e[i]] = e[i + 1];
      r.light = initialLight(r.blocks);
    }
    postMessage({ type: 'gen', id: m.id, blocks: r.blocks, light: r.light }, [r.blocks.buffer, r.light.buffer]);
  } else if (m.type === 'mesh') {
    const r = meshChunk(m.blocks, m.light, m.ny);
    postMessage({ type: 'mesh', id: m.id, ...r }, transfers(r));
  }
};
