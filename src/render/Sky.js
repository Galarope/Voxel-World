// Ciel, soleil/lune, étoiles, nuages voxel, brouillard et lumières. heure : 0-24.
import * as THREE from 'three';
import { uniforms } from './materials.js';
import { CLOUD, NOISE, SKY } from './glsl.js';
import { Noise, clamp, lerp, smooth } from '../core/noise.js';

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
// [élévation du soleil, zénith, horizon, lumière directe, intensité, ambiance ciel, ambiance sol, intensité]
const KEYS = [
  [-0.35, '#0a1033', '#1d2a5c', '#8fa8ff', 0.55, '#5a6fc0', '#2a2d55', 0.62],
  [-0.12, '#1b2558', '#5a4a86', '#8fa8ff', 0.25, '#6f7ac8', '#3a3560', 0.75],
  [0.02, '#4a62b0', '#ff9d6c', '#ff9a5a', 0.7, '#c9a0c8', '#6a4c58', 1.15],
  [0.16, '#4f92dc', '#ffd3a1', '#ffc78a', 2.3, '#c4d6f6', '#9a8068', 1.6],
  [0.42, '#3f97ee', '#c3e8fb', '#fff0d2', 3.1, '#cfe6ff', '#a8977c', 1.95],
  [1, '#338bea', '#b9e4fb', '#fff6e2', 3.3, '#d6eaff', '#b3a285', 2.05],
].map(([e, ...r]) => [e, ...r.map((v) => (typeof v === 'string' ? hex(v) : v))]);
const mix = (a, b, t) => (typeof a === 'number' ? lerp(a, b, t) : a.map((v, i) => lerp(v, b[i], t)));
const MIST = new THREE.Color().setRGB(0.34, 0.16, 0.19, THREE.SRGBColorSpace);

const CELL = 7, N = 80, PERIOD = CELL * N, ALT = 126;

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1.5);
    this.sun.castShadow = true; this.sun.shadow.bias = -0.0007; this.sun.shadow.normalBias = 0.09;
    scene.add(this.sun, this.sun.target, this.hemi);
    scene.fog = new THREE.Fog(0xffffff, 60, 140);
    const S = { uSkyTop: uniforms.uSkyTop, uSkyHor: uniforms.uSkyHor, uSkySun: uniforms.uSkySun, uSkyK: uniforms.uSkyK };
    this.u = { ...S, rainbow: { value: 0 }, aurora: { value: 0 }, uTime: uniforms.uTime };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: this.u,
      vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position * 10., 1.); gl_Position = p.xyww; }',
      fragmentShader: /* glsl */`
        varying vec3 d; uniform float rainbow, aurora, uTime;
        ${NOISE}${SKY}
        float fbm(vec2 p) { return n2(p) * .5 + n2(p * 2.1 + 9.) * .28 + n2(p * 4.3 + 31.) * .15 + n2(p * 8.7 + 77.) * .07; }
        void stars(inout vec3 c, vec3 r, float k, float cut, float size) { vec3 q = r * k, g = floor(q), f = abs(fract(q) - .5); float h = h13(g + 3.); if (h < cut) return; float t = .6 + .4 * sin(uTime * (1. + fract(h * 91.) * 3.) + h * 900.); c += step(max(f.x, max(f.y, f.z)), size) * t * mix(vec3(.75, .85, 1.), vec3(1., .88, .72), fract(h * 517.)) * (.6 + 2.2 * fract(h * 7919.)); }
        void main(){
          vec3 v = normalize(d), c = skyColor(v); float y = max(v.y, 0.), s = dot(v, uSkySun), night = uSkyK.z, clear = 1. - uSkyK.y;
          vec3 r = normalize(cross(uSkySun, vec3(.0, .3, 1.))), q = cross(r, uSkySun); vec2 p = vec2(dot(v, r), dot(v, q)); // repère du soleil : la voûte tourne avec lui
          if (night > .01) {
            vec3 rv = vec3(p, s); float up = smoothstep(.0, .3, v.y) * night * clear, band = exp(-pow((dot(rv, normalize(vec3(.5, .62, .6)))) * 4.2, 2.)), dust = fbm(rv.xy * 5. + rv.z * 3.);
            c += vec3(.12, .13, .26) * band * smoothstep(.2, .75, dust) * up * .7 + vec3(.2, .1, .22) * band * band * smoothstep(.5, .85, fbm(rv.yz * 7.)) * up * .22; // Voie lactée
            vec3 st = vec3(0.); stars(st, rv, 95., .9945 - band * .006, .4); stars(st, rv.yzx, 170., .9965 - band * .012, .36); c += st * up * .75;
            if (aurora > .01) { vec2 h = normalize(v.xz + 1e-4); vec3 col = vec3(0.); for (int i = 0; i < 3; i++) { float k = float(i), b = .15 + k * .13 + .2 * n2(h * 2.1 + vec2(uTime * .012 + k * 7., k * 3.)), a = v.y - b, ray = .35 + .65 * n2(h * (17. + k * 9.) + vec2(uTime * .13, k * 5.)), w = smoothstep(.3, .75, n2(h * 1.6 + vec2(k * 11., uTime * .018))); col += mix(vec3(.08, 1., .46), vec3(.52, .2, 1.), clamp(a * 3.4, 0., 1.)) * smoothstep(-.025, .03, a) * exp(-max(a, 0.) * 7.) * ray * w; } c += col * .85 * aurora * night * clear * smoothstep(.02, .14, v.y); } // aurore boréale : trois rideaux
          }
          // Voile de cirrus très haut
          if (v.y > .02) { vec2 a = v.xz / (v.y + .12) * 1.5 + vec2(uTime * .0035, 0.); float w = smoothstep(.46, .86, fbm(vec2(a.x * .7, a.y * 1.9) + n2(a * 1.3) * .8)) * smoothstep(.03, .3, v.y) * clear; vec3 k = mix(skyColor(vec3(v.x, .04, v.z)), vec3(1.15), .35 * (1. - night)) + vec3(1., .6, .35) * uSkyK.x * .4 * pow(max(s, 0.), 2.); c = mix(c, k * mix(1., .35, night), w * .34); }
          // Astres carrés, dans l'esprit voxel
          float m = max(abs(p.x), abs(p.y));
          if (s > 0.) c = mix(c, vec3(9., 7.6, 5.2) * mix(vec3(1.), vec3(1., .62, .34), uSkyK.x), smoothstep(.054, .049, m) * (1. - uSkyK.y * .9) * smoothstep(-.09, .0, v.y));
          else { vec2 g = floor(p * 110.); float cr = step(.62, h13(vec3(g, 1.))) * .2 + step(.55, h13(vec3(floor(p * 55.), 4.))) * .16; c = mix(c, mix(vec3(1.5, 1.62, 1.9), vec3(1.9, .2, .14), uSkyK.w) * (1. - cr), smoothstep(.042, .038, m) * night * (1. - uSkyK.y * .8)); c += mix(vec3(.25, .32, .55), vec3(.6, .06, .05), uSkyK.w) * exp(-length(p) * 9.) * .5 * night * clear; }
          if (rainbow > .01) { float a = acos(clamp(-s, -1., 1.)) * 57.3; float t = (a - 39.) / 5.; if (t > 0. && t < 1.) { vec3 rb = clamp(abs(mod((1. - t) * .78 * 6. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.); c = mix(c, rb, .38 * rainbow * sin(t * 3.1416) * smoothstep(-.05, .1, v.y)); } }
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    this.buildClouds();
    this.dir = new THREE.Vector3(0, 1, 0); this.flash = 0; this.rainbow = 0; this.blood = 0; this.setShadow(2);
  }

  buildClouds() {
    const nz = new Noise(4242), fade = (s) => (i, j) => { const a = i / N, b = j / N; return (s(i, j) * (1 - a) + s(i - N, j) * a) * (1 - b) + (s(i, j - N) * (1 - a) + s(i - N, j - N) * a) * b; }; // bruit périodique, par fondu
    const f = fade((x, y) => nz.fbm(x / 17, y / 17, 4)), puff = fade((x, y) => nz.fbm(x / 5 + 60, y / 5, 2)), on = Array.from({ length: N * N }, (_, k) => f(k % N, (k / N) | 0) > 0.11), at = (i, j) => on[((i + N) % N) + ((j + N) % N) * N];
    let d = on.map((v) => (v ? 1 : 0)); for (let r = 1; r < 6; r++) { const e = d.slice(); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = i + j * N, q = (a, b) => d[((i + a + N) % N) + ((j + b + N) % N) * N]; if (d[k] === r && Math.min(q(1, 0), q(-1, 0), q(0, 1), q(0, -1)) >= r) e[k] = r + 1; } d = e; } // distance au bord
    const cell = (i, j) => { i = (i + N) % N; j = (j + N) % N; const r = d[i + j * N]; if (!r) return [0, 0]; return [Math.round(2 + Math.sqrt(r) * 4.2 + puff(i, j) * 7), 0]; };
    const pos = [], nor = [], quad = (n, ...p) => { for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...p[k]); nor.push(...n); } };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      if (!at(i, j)) continue; const x = i * CELL, z = j * CELL, X = x + CELL, Z = z + CELL, [h, l] = cell(i, j);
      quad([0, 1, 0], [x, h, z], [x, h, Z], [X, h, Z], [X, h, z]); quad([0, -1, 0], [x, l, z], [X, l, z], [X, l, Z], [x, l, Z]);
      const wall = (n, a, b, [H, L]) => { for (const [y0, y1] of H === 0 && L === 0 ? [[l, h]] : [[Math.max(H, l), h], [l, Math.min(L, h)]]) if (y1 > y0) quad(n, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]); };
      wall([1, 0, 0], [X, Z], [X, z], cell(i + 1, j)); wall([-1, 0, 0], [x, z], [x, Z], cell(i - 1, j)); wall([0, 0, 1], [x, Z], [X, Z], cell(i, j + 1)); wall([0, 0, -1], [X, z], [x, z], cell(i, j - 1));
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.computeBoundingSphere();
    const map = new Uint8Array(N * N); d.forEach((r, k) => { map[k] = Math.min(255, r * 110); }); const tex = new THREE.DataTexture(map, N, N, THREE.RedFormat); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true; uniforms.uCloudMap.value?.dispose(); uniforms.uCloudMap.value = tex;
    this.cu = { uSkyTop: uniforms.uSkyTop, uSkyHor: uniforms.uSkyHor, uSkySun: uniforms.uSkySun, uSkyK: uniforms.uSkyK, uSunDir: uniforms.uSunDir, sun: { value: new THREE.Color() }, amb: { value: new THREE.Color() }, far: { value: 260 } };
    const mat = new THREE.ShaderMaterial({
      transparent: true, uniforms: this.cu, fog: false,
      vertexShader: 'varying vec3 n, w; varying float h; void main(){ n = normal; h = position.y; vec4 q = modelMatrix * vec4(position, 1.); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }',
      fragmentShader: `varying vec3 n, w; varying float h; uniform vec3 sun, amb, uSunDir; uniform float far; ${SKY}
        void main(){ vec3 v = normalize(w - cameraPosition); float ds = distance(w.xz, cameraPosition.xz), a = 1. - smoothstep(far * .5, far, ds); if (a < .01) discard;
          float lit = max(dot(n, uSunDir), 0.) * .6 + .42 * smoothstep(-1., 13., h) + .3, rim = pow(max(dot(v, uSunDir), 0.), 7.); // lumière, bourrelets, liseré à contre-jour
          vec3 c = sun * lit + amb * (.95 + .16 * n.y + .16 * smoothstep(0., 12., h)) + sun * rim * .75 * (1. - smoothstep(4., 16., h) * .6);
          c = mix(c, skyColor(vec3(v.x, max(v.y, .02), v.z)), smoothstep(far * .12, far * .9, ds) * .8);
          gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.clouds = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(g, mat); m.renderOrder = 3; this.scene.add(m); return m; });
  }

  setShadow(q) { // 0 aucune, 1 douce, 2 haute
    const s = this.sun.shadow, R = q === 2 ? 72 : 48, size = q === 2 ? 4096 : 2048;
    this.sun.castShadow = q > 0; this.R = R;
    Object.assign(s.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 320 }); s.camera.updateProjectionMatrix();
    if (s.mapSize.x !== size) { s.mapSize.set(size, size); s.map?.dispose(); s.map = null; }
    this.texel = (2 * R) / size;
  }

  update(dt, hour, w, eye, viewDist, under) {
    const a = ((hour - 6) / 24) * Math.PI * 2, d = this.dir.set(Math.cos(a), Math.sin(a), 0.38).normalize(), e = d.y;
    let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] < e) i++;
    const k = KEYS[i], n = KEYS[i + 1], t = clamp((e - k[0]) / (n[0] - k[0]), 0, 1), c = k.map((v, j) => mix(v, n[j], t));
    let [, top, hor, dcol, di, hs, hg, hi] = c;
    const grey = w.cloud, day = smooth(-0.1, 0.25, e), gc = [0.55, 0.6, 0.68].map((v) => v * (0.16 + 0.84 * day));
    top = mix(top, gc, grey * 0.8); hor = mix(hor, gc.map((v) => v * 1.12), grey * 0.8);
    di *= 1 - grey * 0.78; hi *= 1 - grey * 0.18; dcol = mix(dcol, [0.85, 0.9, 1], grey * 0.6);
    this.flash = Math.max(0, this.flash - dt * 4); if (this.flash > 0) { const f = this.flash * (0.6 + 0.4 * Math.sin(this.flash * 40)); hi += f * 3; top = mix(top, [0.8, 0.85, 1], f * 0.6); hor = mix(hor, [0.85, 0.9, 1], f * 0.6); }
    if (this.blood > 0.01) { const b = this.blood; top = mix(top, [0.2, 0.02, 0.07], b * 0.8); hor = mix(hor, [0.62, 0.12, 0.12], b * 0.8); dcol = mix(dcol, [1, 0.36, 0.32], b * 0.8); hs = mix(hs, [0.85, 0.4, 0.45], b * 0.6); hi *= 1 + b * 0.35; di *= 1 + b * 0.5; } // nuit rouge
    const day1 = e > -0.06; // le soleil cède la place à la lune
    const L = day1 ? d : d.clone().multiplyScalar(-1);
    di *= smooth(0, 0.09, Math.abs(e + 0.06));
    this.sun.color.setRGB(...dcol, THREE.SRGBColorSpace); this.sun.intensity = di;
    this.hemi.color.setRGB(...hs, THREE.SRGBColorSpace); this.hemi.groundColor.setRGB(...hg, THREE.SRGBColorSpace); this.hemi.intensity = hi;
    // Caméra d'ombre alignée sur les texels pour éviter le scintillement
    const f = L.clone().setY(Math.max(L.y, 0.12)).normalize(), r = new THREE.Vector3(0, 1, 0).cross(f).normalize(), u = f.clone().cross(r), tx = this.texel;
    const px = Math.round(eye.dot(r) / tx) * tx, py = Math.round(eye.dot(u) / tx) * tx, pz = eye.dot(f);
    this.sun.target.position.set(0, 0, 0).addScaledVector(r, px).addScaledVector(u, py).addScaledVector(f, pz);
    this.sun.position.copy(this.sun.target.position).addScaledVector(f, 160); this.sun.target.updateMatrixWorld();

    const U = uniforms, night = 1 - smooth(-0.25, 0.05, e); U.uSkyTop.value.set(...top); U.uSkyHor.value.set(...hor); U.uSkySun.value.copy(d); U.uSkyK.value.set(clamp(1 - Math.abs(e - 0.03) * 3.4, 0, 1), grey, night, this.blood);
    this.rainbow = clamp(this.rainbow - dt / 70, 0, 1); this.u.rainbow.value = Math.min(1, this.rainbow * 3) * day * (1 - grey); this.u.aurora.value += ((this.cold ? 1 : 0) - this.u.aurora.value) * Math.min(1, dt * 0.4);
    U.uWet.value += (clamp(w.kind === 'snow' ? 0 : w.wet * 1.4, 0, 1) - U.uWet.value) * Math.min(1, dt * (w.wet > U.uWet.value ? 0.25 : 0.045)); // le sol met du temps à sécher
    this.dome.position.copy(eye);
    uniforms.uSkyCol.value.setRGB(...mix(hor, top, 0.4), THREE.SRGBColorSpace); uniforms.uSunDir.value.copy(L);
    uniforms.uSunCol.value.copy(this.sun.color).multiplyScalar(di * 0.32);
    this.night = night; this.day = day;

    const fog = this.scene.fog;
    if (under) { fog.color.setRGB(0.08 * (0.3 + day), 0.36 * (0.3 + day * 0.8), 0.5 * (0.35 + day * 0.7), THREE.SRGBColorSpace); fog.near = 2; fog.far = 34; } else {
      const m = 1 - w.fog * 0.45; fog.color.setRGB(...hor, THREE.SRGBColorSpace); fog.near = viewDist * 0.5 * m; fog.far = viewDist * m;
      if (this.mist > 0.01) { const q = this.mist; fog.near = lerp(fog.near, 2, q); fog.far = lerp(fog.far, 23, q); fog.color.lerp(MIST, q * 0.75); } // nuit de brume
    }
    U.uFogK.value.set(fog.near, fog.far, under ? 1 : 0, 0); U.uFogCol.value.copy(fog.color);
    this.cu.sun.value.copy(this.sun.color).multiplyScalar(di * 0.24 * (1 - grey * 0.35)); this.cu.amb.value.setRGB(...mix(mix(top, hor, 0.55), gc, grey * 0.5), THREE.SRGBColorSpace).multiplyScalar(0.5 + 0.35 * day).addScalar(0.008); this.cu.far.value = Math.max(300, viewDist * 2.4);
    this.drift = ((this.drift || 0) + dt * 1.1) % PERIOD;
    const ox = Math.floor((eye.x - this.drift) / PERIOD + 0.5) - 1, oz = Math.floor(eye.z / PERIOD + 0.5) - 1;
    this.clouds.forEach((m, q) => { m.position.set((ox + (q & 1)) * PERIOD + this.drift, ALT, (oz + (q >> 1)) * PERIOD); m.visible = !under; });
    U.uCloudK.value.set(this.drift, PERIOD, day * 0.62 * (1 - grey * 0.75), ALT);
  }
}
