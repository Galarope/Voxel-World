// Ciel, soleil/lune, étoiles, nuages voxel, brouillard et lumières. heure : 0-24.
import * as THREE from 'three';
import { uniforms } from './materials.js';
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

const CELL = 14, N = 40, PERIOD = CELL * N;

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1.5);
    this.sun.castShadow = true; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05;
    scene.add(this.sun, this.sun.target, this.hemi);
    scene.fog = new THREE.Fog(0xffffff, 60, 140);
    this.u = { top: { value: new THREE.Vector3() }, hor: { value: new THREE.Vector3() }, sun: { value: new THREE.Vector3() }, night: { value: 0 }, glow: { value: 0 }, grey: { value: 0 }, rainbow: { value: 0 }, blood: { value: 0 }, uTime: uniforms.uTime };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: this.u,
      vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position * 10., 1.); gl_Position = p.xyww; }',
      fragmentShader: /* glsl */`
        varying vec3 d; uniform vec3 top, hor, sun; uniform float night, glow, grey, rainbow, blood, uTime;
        float h(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        void main(){
          vec3 v = normalize(d); float y = max(v.y, 0.);
          vec3 c = mix(hor, top, 1. - pow(1. - y, 2.4));
          float s = dot(v, sun);
          c += vec3(1., .45, .2) * glow * pow(max(s, 0.), 5.) * (1. - y) * .55 * (1. - grey);
          c += vec3(1., .9, .7) * pow(max(s, 0.), 60.) * .28 * (1. - night) * (1. - grey);
          // Astres carrés, dans l'esprit voxel
          vec3 r = normalize(cross(sun, vec3(.0, .3, 1.))), q = cross(r, sun);
          vec2 p = vec2(dot(v, r), dot(v, q));
          if (s > 0.) { float m = max(abs(p.x), abs(p.y)); c = mix(c, vec3(1., .97, .82), (smoothstep(.058, .052, m) + .35 * smoothstep(.085, .075, m)) * (1. - grey * .85) * smoothstep(-.09, .0, v.y)); }
          else { float m = max(abs(p.x), abs(p.y)); float cr = step(.5, h(vec3(floor(p * 90.), 1.))) * .1; c = mix(c, mix(vec3(.93, .95, 1.), vec3(1., .2, .16), blood) - cr, (smoothstep(.042, .037, m) + .16 * smoothstep(.075, .06, m)) * night * (1. - grey * .8)); }
          vec3 g = floor(v * 95.); float st = h(g);
          vec3 fc = abs(fract(v * 95.) - .5);
          c += step(.9935, st) * night * (1. - grey) * smoothstep(.02, .25, v.y) * (.55 + .45 * sin(uTime * (1. + st * 3.) + st * 900.)) * step(max(fc.x, max(fc.y, fc.z)), .42) * vec3(.9, .93, 1.);
          if (rainbow > .01) { float a = acos(clamp(-s, -1., 1.)) * 57.3; float t = (a - 39.) / 5.; if (t > 0. && t < 1.) { vec3 rb = clamp(abs(mod((1. - t) * .78 * 6. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.); c = mix(c, rb, .38 * rainbow * sin(t * 3.1416) * smoothstep(-.05, .1, v.y)); } }
          gl_FragColor = vec4(c, 1.);
        }`,
    }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    this.buildClouds();
    this.dir = new THREE.Vector3(0, 1, 0); this.flash = 0; this.rainbow = 0; this.blood = 0; this.setShadow(2);
  }

  buildClouds() {
    const nz = new Noise(4242), f = (i, j) => { // bruit périodique (tore 4D approché par fondu)
      const s = (x, y) => nz.fbm(x / 9, y / 9, 2), a = i / N, b = j / N;
      return (s(i, j) * (1 - a) + s(i - N, j) * a) * (1 - b) + (s(i, j - N) * (1 - a) + s(i - N, j - N) * a) * b;
    };
    const on = Array.from({ length: N * N }, (_, k) => f(k % N, (k / N) | 0) > 0.12), at = (i, j) => on[((i + N) % N) + ((j + N) % N) * N];
    const pos = [], nor = [], H = 5;
    const quad = (n, ...p) => { for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...p[k]); nor.push(...n); } };
    const ht = (i, j) => (!at(i, j) ? 0 : at(i - 1, j) && at(i + 1, j) && at(i, j - 1) && at(i, j + 1) ? H * 1.8 : H);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      if (!at(i, j)) continue;
      const x = i * CELL, z = j * CELL, X = x + CELL, Z = z + CELL, h = ht(i, j);
      quad([0, 1, 0], [x, h, z], [x, h, Z], [X, h, Z], [X, h, z]); quad([0, -1, 0], [x, 0, z], [X, 0, z], [X, 0, Z], [x, 0, Z]);
      const b = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([p, q]) => ht(i + p, j + q)); // bas des flancs = sommet du nuage voisin
      if (b[0] < h) quad([1, 0, 0], [X, b[0], z], [X, h, z], [X, h, Z], [X, b[0], Z]); if (b[1] < h) quad([-1, 0, 0], [x, b[1], z], [x, b[1], Z], [x, h, Z], [x, h, z]);
      if (b[2] < h) quad([0, 0, 1], [x, b[2], Z], [X, b[2], Z], [X, h, Z], [x, h, Z]); if (b[3] < h) quad([0, 0, -1], [x, b[3], z], [x, h, z], [X, h, z], [X, b[3], z]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.computeBoundingSphere();
    this.cu = { col: { value: new THREE.Vector3(1, 1, 1) }, shade: { value: new THREE.Vector3() }, far: { value: 260 }, op: { value: 0.9 } };
    const mat = new THREE.ShaderMaterial({
      transparent: true, uniforms: this.cu, fog: false,
      vertexShader: 'varying float k; varying float ds; void main(){ k = normal.y > .5 ? 1. : normal.y < -.5 ? 0. : .45 + abs(normal.x) * .15; vec4 w = modelMatrix * vec4(position, 1.); ds = distance(w.xz, cameraPosition.xz); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'varying float k; varying float ds; uniform vec3 col, shade; uniform float far, op; void main(){ float a = op * (1. - smoothstep(far * .55, far, ds)); if (a < .01) discard; gl_FragColor = vec4(mix(shade, col, k), a); }',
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
    if (this.blood > 0.01) { const b = this.blood; top = mix(top, [0.2, 0.02, 0.07], b * 0.8); hor = mix(hor, [0.62, 0.12, 0.12], b * 0.8); dcol = mix(dcol, [1, 0.36, 0.32], b * 0.8); hs = mix(hs, [0.85, 0.4, 0.45], b * 0.6); hi *= 1 + b * 0.35; di *= 1 + b * 0.5; } this.u.blood.value = this.blood; // nuit rouge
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

    this.u.top.value.set(...top); this.u.hor.value.set(...hor); this.u.sun.value.copy(d);
    this.u.night.value = 1 - smooth(-0.25, 0.05, e); this.u.glow.value = Math.max(0, 1 - Math.abs(e) * 3.2); this.u.grey.value = grey;
    this.rainbow = clamp(this.rainbow - dt / 70, 0, 1); this.u.rainbow.value = Math.min(1, this.rainbow * 3) * day * (1 - grey);
    this.dome.position.copy(eye);
    uniforms.uSkyCol.value.setRGB(...mix(hor, top, 0.4), THREE.SRGBColorSpace); uniforms.uSunDir.value.copy(L);
    uniforms.uSunCol.value.copy(this.sun.color).multiplyScalar(di * 0.32);
    this.night = this.u.night.value; this.day = day;

    const fog = this.scene.fog;
    if (under) { fog.color.setRGB(0.08 * (0.3 + day), 0.36 * (0.3 + day * 0.8), 0.5 * (0.35 + day * 0.7), THREE.SRGBColorSpace); fog.near = 2; fog.far = 34; } else {
      const m = 1 - w.fog * 0.45; fog.color.setRGB(...hor, THREE.SRGBColorSpace); fog.near = viewDist * 0.5 * m; fog.far = viewDist * m;
    }
    const lit = mix(mix([1, 1, 1], hor, 0.35), gc, grey * 0.6).map((v) => v * (0.25 + 0.75 * day));
    this.cu.col.value.set(...lit); this.cu.shade.value.set(...mix(lit, top, 0.45)); this.cu.far.value = Math.max(220, viewDist * 1.7); this.cu.op.value = 1;
    this.drift = ((this.drift || 0) + dt * 1.1) % PERIOD;
    const ox = Math.floor((eye.x - this.drift) / PERIOD + 0.5) - 1, oz = Math.floor(eye.z / PERIOD + 0.5) - 1;
    this.clouds.forEach((m, q) => { m.position.set((ox + (q & 1)) * PERIOD + this.drift, 126, (oz + (q >> 1)) * PERIOD); m.visible = !under; });
  }
}
