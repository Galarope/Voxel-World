// Tapis d'herbe : des milliers de brins fins autour du joueur, posés sur les blocs d'herbe, couchés par le vent et les pas.
// Le relief tient dans une petite carte 64×64 enroulée autour du joueur ; le processeur graphique place les brins lui-même.
import * as THREE from 'three';
import { uniforms } from './materials.js';
import { B, SHAPE } from '../world/blocks.js';
import { CLOUD, NOISE, SKY } from './glsl.js';

const N = 64, PER = [0, 9, 24], RADIUS = [0, 17, 27], KIND = { [B.grass]: 1, [B.dry_grass]: 2, [B.snow_grass]: 0 };
export class Grass {
  constructor(game, scene) {
    this.g = game; this.scene = scene; this.row = 0; this.data = new Float32Array(N * N * 4); this.tex = new THREE.DataTexture(this.data, N, N, THREE.RGBAFormat, THREE.FloatType); this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter; this.tex.wrapS = this.tex.wrapT = THREE.RepeatWrapping; this.tex.needsUpdate = true;
    this.u = { uMap: { value: this.tex }, uC: { value: new THREE.Vector3() }, uPush: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -99, 0, 1)) }, uR: { value: 27 } }; this.q = -1;
    this.mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); this.mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec3 aSeed; uniform sampler2D uMap; uniform vec3 uC; uniform float uR, uTime, uWind; uniform vec4 uPush[8]; varying vec3 vWp, vCol; varying vec2 vLi; varying float vTip; ${NOISE}`).replace('#include <begin_vertex>', `
        // Chaque brin garde sa place dans le monde : la grille s'enroule autour du joueur
        vec2 cell = aSeed.xy + 64. * floor((uC.xz - aSeed.xy) / 64. + .5), bl = floor(cell); vec4 m = texelFetch(uMap, ivec2(int(mod(bl.x, 64.)), int(mod(bl.y, 64.))), 0);
        float dist = distance(cell, uC.xz), a = h12(cell * 7.31), b = h12(cell * 3.17 + 5.), patch_ = n2(cell * .21) * .7 + n2(cell * .9) * .3, H = (.13 + .2 * a * a + .16 * smoothstep(.45, .8, patch_)) * smoothstep(0., .5, 1. - dist / uR) * step(.5, m.g) * step(abs(m.r - uC.y), 22.); if (m.g > 1.5) H *= .8; if (a > mix(.45, 1.1, patch_)) H *= .35;
        float ang = b * 6.2832, t = position.y; vec2 dir = vec2(cos(ang), sin(ang)); vWp = vec3(cell.x, m.r, cell.y);
        float gust = .5 + .5 * sin(uTime * .9 + cell.x * .16 + cell.y * .1 + sin(cell.y * .13 - uTime * .4) * 1.6); vec2 bend = dir * (.10 + .16 * a) + vec2(.9, .55) * uWind * (.05 + .3 * gust * gust + .07 * sin(uTime * 4.2 + a * 20. + cell.x));
        for (int i = 0; i < 8; i++) { vec2 d = cell - uPush[i].xz; float l = length(d), k = (1. - smoothstep(uPush[i].w * .35, uPush[i].w, l)) * step(abs(uPush[i].y - m.r), 1.1); bend += d / max(l, .05) * k * 1.5; H *= 1. - k * .45; }
        float w = (H > .01 ? .015 + .011 * b : 0.) * (1. + dist * .035) * (1. - t * t * .85); vec3 transformed = vWp + vec3(-dir.y, 0., dir.x) * position.x * w + vec3(bend.x, 0., bend.y) * H * t * t + vec3(0., H * t * (1. - .25 * min(1., dot(bend, bend)) * t), 0.);
        vTip = t; vLi = m.ba; float p1 = n2(cell * .045) * .65 + n2(cell * .17 + 40.) * .35, p2 = n2(cell * .021 + 90.); vWp = transformed;
        vCol = (m.g > 1.5 ? vec3(.74, .47, .085) : vec3(.235, .60, .105)) * mix(vec3(.80, .93, .86), vec3(1.14, 1.06, .84), smoothstep(.25, .75, p1)) * mix(.93, 1.06, p2) * (.9 + .3 * b) * mix(.78, 1.5, t);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec3 uSunDir, uSunCol, uBlockLight, uMinLight; uniform float uTime; uniform vec4 uPtPos[2], uFogK; uniform vec3 uPtCol[2]; varying vec3 vWp, vCol; varying vec2 vLi; varying float vTip; ${NOISE}${SKY}${CLOUD}`).replace('#include <map_fragment>', 'diffuseColor.rgb = vCol;').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); vec3 nonPerturbedNormal = normal;').replace('#include <aomap_fragment>', `{
          vec3 V = normalize(cameraPosition - vWp); float sky = vLi.x, shade = 1. - uCloudK.z * smoothstep(.1, .75, cloudAt(vWp.xz + uSunDir.xz / max(uSunDir.y, .18) * (uCloudK.w - vWp.y))), open = smoothstep(.04, .5, sky);
          vec3 sun = reflectedLight.directDiffuse * open * shade; reflectedLight.directDiffuse = sun * (1. + pow(max(dot(-V, uSunDir), 0.), 4.) * 1.6 * vTip); reflectedLight.indirectDiffuse *= sky * mix(.35, 1., sky); reflectedLight.indirectDiffuse += diffuseColor.rgb * (uBlockLight * pow(vLi.y, 1.9) + uMinLight);
          for (int i = 0; i < 2; i++) { float at = max(0., 1. - length(uPtPos[i].xyz - vWp) / uPtPos[i].w); reflectedLight.indirectDiffuse += diffuseColor.rgb * uPtCol[i] * at * at * .8; } }`).replace('#include <fog_fragment>', '');
    }; this.mat.customProgramCacheKey = () => 'herbe';
  }
  build(q) { // un brin : cinq sommets effilés
    this.q = q; if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = null; } if (!PER[q]) return; const g = new THREE.InstancedBufferGeometry(), R = RADIUS[q] + 1; g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 0.5, 0, 1, 0.5, 0, 0, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
    const s = []; for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) for (let i = 0; i < PER[q]; i++) s.push(x + 0.03 + Math.random() * 0.94, z + 0.03 + Math.random() * 0.94, 0); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(s), 3)); g.instanceCount = s.length / 3; this.u.uR.value = R - 1; this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.scene.add(this.mesh);
  }
  dispose() { this.mesh?.geometry.dispose(); this.mat.dispose(); this.tex.dispose(); }
  /** Sol herbeux le plus proche du joueur dans cette colonne */
  column(x, z) {
    const w = this.g.world, o = ((x & 63) + (z & 63) * N) * 4, d = this.data, py = Math.floor(this.g.camera.position.y); d[o + 1] = 0; if (!w.isLoaded(x, z)) return; const c = w.chunkAt(x, z), i = (x & 15) | (z & 15) << 4, top = Math.min(c.maxY, py + 14); let up = top + 1 < 128 ? c.blocks[i | (top + 1) << 8] & 255 : 0;
    for (let y = top; y > Math.max(1, py - 22); y--) { const id = c.blocks[i | y << 8] & 255, k = KIND[id]; if (k && (!up || (SHAPE[up] === 2 && (up === B.tallgrass || up === B.dry_tall || (up >= B.flower_red && up <= B.flower_yellow) || up === B.lavender)))) { const l = c.light[i | (y + 1) << 8]; d[o] = y + 1; d[o + 1] = k; d[o + 2] = (l >> 4) / 15; d[o + 3] = (l & 15) / 15; return; } up = id; }
  }
  onBlock(x, y, z) { const p = this.g.camera.position; if (this.mesh && Math.abs(x - p.x) < 31 && Math.abs(z - p.z) < 31) { this.column(x, z); this.tex.needsUpdate = true; } }
  update() {
    const { g } = this, q = g.settings.quality; if (q !== this.q) { this.build(q); this.fresh = true; } if (!this.mesh) return; const p = g.camera.position, X = Math.floor(p.x) - 32, Z = Math.floor(p.z) - 32; this.u.uC.value.copy(p); this.mesh.visible = !(uniforms.uFogK.value.z > 0.5);
    const far = !this.last || Math.hypot(p.x - this.last[0], p.z - this.last[1], p.y - this.last[2]) > 12, n = this.fresh || far ? N : 6; this.fresh = false; this.last = [p.x, p.z, p.y]; for (let k = 0; k < n; k++) { const z = Z + this.row; for (let x = X; x < X + N; x++) this.column(x, z); this.row = (this.row + 1) % N; } this.tex.needsUpdate = true;
    const near = [g.player, ...g.animals.list, ...g.foes.list].filter((e) => Math.abs(e.pos.x - p.x) + Math.abs(e.pos.z - p.z) < 26).sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p)); for (let i = 0; i < 8; i++) { const e = near[i], v = this.u.uPush.value[i]; if (e && !(e === g.player && (e.flying || g.state === 'menu'))) v.set(e.pos.x, e.pos.y, e.pos.z, e.hw + 0.42); else v.set(0, -99, 0, 1); }
  }
}
