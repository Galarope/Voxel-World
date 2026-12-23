// Chaîne d'image (qualité Équilibrée et Belle) : scène en HDR, occlusion ambiante, brume et rayons de soleil, eau, halos, étalonnage.
// Le décor opaque est rendu d'abord : l'eau peut alors lire ce qu'elle recouvre et ce qu'elle reflète.
import * as THREE from 'three';
import { uniforms } from './materials.js';
import { NOISE, SKY } from './glsl.js';

const VERT = 'varying vec2 uv_; void main() { uv_ = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', val = (value) => ({ value });
const IGN = 'float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }';
const LEVELS = 6;

export class Post {
  constructor(renderer) {
    this.r = renderer; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.scene.add(this.quad); this.q = -1; this.w = this.h = 0; this.kick = 0;
    const mk = (fragmentShader, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: 'varying vec2 uv_;\n' + fragmentShader, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...o }), S = { uSkyTop: uniforms.uSkyTop, uSkyHor: uniforms.uSkyHor, uSkySun: uniforms.uSkySun, uSkyK: uniforms.uSkyK };
    this.inv = val(new THREE.Matrix4()); this.eye = val(new THREE.Vector3()); this.tan = val(new THREE.Vector2()); this.nf = val(new THREE.Vector2()); this.res = val(new THREE.Vector2()); this.t = uniforms.uTime;
    // Profondeur en mètres, relue par toutes les étapes suivantes
    this.mZ = mk('uniform sampler2D d; uniform vec2 nf; void main() { float z = textureLod(d, uv_, 0.).r; gl_FragColor = vec4(z >= .99999 ? 1e4 : 2. * nf.x * nf.y / (nf.y + nf.x - (z * 2. - 1.) * (nf.y - nf.x)), 0., 0., 1.); }', { d: val(null), nf: this.nf });
    this.mCopy = mk('uniform sampler2D t; void main() { gl_FragColor = vec4(min(textureLod(t, uv_, 0.).rgb, vec3(40.)), 1.); }', { t: val(null) });
    this.mAO = mk(`uniform sampler2D z; uniform vec2 tan_, res; ${IGN}
      vec3 at(vec2 u) { float d = textureLod(z, u, 0.).r; return vec3((u * 2. - 1.) * tan_ * d, -d); }
      void main() {
        vec2 px = 1. / res; vec3 p = at(uv_); if (-p.z > 90.) { gl_FragColor = vec4(1.); return; }
        vec3 l = p - at(uv_ - vec2(px.x, 0.)), r = at(uv_ + vec2(px.x, 0.)) - p, b = p - at(uv_ - vec2(0., px.y)), u = at(uv_ + vec2(0., px.y)) - p, n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(u.z) ? b : u));
        float R = .85, a = ign(gl_FragCoord.xy) * 6.2832, o = 0.; vec2 s = min(vec2(R) / (tan_ * -p.z) * .5, vec2(.16));
        for (int i = 0; i < 11; i++) { float k = (float(i) + .5) / 11., t = a + k * 6.2832 * 3.; vec3 v = at(uv_ + vec2(cos(t), sin(t)) * k * s) - p; float d2 = dot(v, v); o += max(0., dot(v, n) - .012 - .0016 * -p.z) / (d2 + .035) * max(0., 1. - d2 / (R * R)); }
        gl_FragColor = vec4(mix(1. / (1. + o * .26), 1., smoothstep(55., 90., -p.z)));
      }`, { z: val(null), tan_: this.tan, res: val(new THREE.Vector2()) });
    this.mBlur = mk('uniform sampler2D t, z; uniform vec2 res; void main() { float d = textureLod(z, uv_, 0.).r, s = 0., w = 0.; for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) { vec2 u = uv_ + (vec2(x, y) + .5) / res; float k = max(0., 1. - abs(textureLod(z, u, 0.).r - d) / (.06 * d + .05)) + 1e-4; s += textureLod(t, u, 0.).r * k; w += k; } gl_FragColor = vec4(s / w); }', { t: val(null), z: val(null), res: val(new THREE.Vector2()) });
    // Occlusion et brume, fondues dans l'image avant l'eau et les objets transparents
    this.mAir = mk(`uniform sampler2D ao, z; uniform mat4 inv; uniform vec3 eye, sunCol; uniform vec4 air; ${SKY}
      void main() {
        float d = textureLod(z, uv_, 0.).r; if (d > 5e3) discard; vec4 q = inv * vec4(uv_ * 2. - 1., 1., 1.); vec3 v = q.xyz / q.w - eye; vec3 dir = normalize(v); float len = d / dot(dir, normalize((inv * vec4(0., 0., 1., 1.)).xyz / (inv * vec4(0., 0., 1., 1.)).w - eye));
        float kh = .06, y0 = eye.y - 44., f = dir.y * kh, m = abs(f * len) < 1e-3 ? len : (1. - exp(-f * len)) / f, low = air.y * exp(-max(y0, -20.) * kh) * m, h = 1. - exp(-(len * air.x + low)); // brume uniforme + nappe des creux
        vec3 c = skyColor(normalize(vec3(dir.x, max(dir.y, 0.) * .5 + .02, dir.z))) + sunCol * pow(max(dot(dir, uSkySun), 0.), 6.) * .3;
        gl_FragColor = vec4(c * h, (1. - h) * mix(1., textureLod(ao, uv_, 0.).r, air.z));
      }`, { ao: val(null), z: val(null), inv: this.inv, eye: this.eye, sunCol: uniforms.uSunCol, air: (this.air = val(new THREE.Vector4())), ...S }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    this.mRays = mk(`uniform sampler2D z, t; uniform vec3 sun; ${IGN} void main() { vec2 d = (sun.xy - uv_) / 30. * .92, u = uv_ + d * ign(gl_FragCoord.xy); float s = 0., w = 1.; for (int i = 0; i < 30; i++) { vec2 e = step(vec2(0.), u) * step(u, vec2(1.)); s += step(5e3, textureLod(z, clamp(u, 0., 1.), 0.).r) * mix(.4, 1., e.x * e.y) * w * (.35 + .65 * min(1., dot(textureLod(t, clamp(u, 0., 1.), 0.).rgb, vec3(.4)))); w *= .965; u += d; } float r = length((uv_ - sun.xy) * vec2(1.6, 1.)); gl_FragColor = vec4(s / 30. * exp(-r * 1.9) * sun.z); }`, { z: val(null), t: val(null), sun: (this.sun = val(new THREE.Vector3())) });
    this.mDown = mk('uniform sampler2D t; uniform vec2 px; uniform float cut; vec3 s(float x, float y) { vec3 c = min(textureLod(t, uv_ + vec2(x, y) * px, 0.).rgb, vec3(30.)); if (cut > 0.) { float m = max(c.r, max(c.g, c.b)); c *= max(0., m - cut) / max(m, 1e-4); c /= 1. + m * .12; } return c; } void main() { gl_FragColor = vec4(s(0., 0.) * .25 + (s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.)) * .125 + (s(-2., 0.) + s(2., 0.) + s(0., -2.) + s(0., 2.)) * .0625, 1.); }', { t: val(null), px: val(new THREE.Vector2()), cut: val(0) });
    this.mUp = mk('uniform sampler2D t; uniform vec2 px; uniform float k; void main() { vec3 c = textureLod(t, uv_, 0.).rgb * 4.; for (int i = 0; i < 4; i++) { vec2 e = vec2(i & 1, i >> 1) * 2. - 1.; c += textureLod(t, uv_ + e * px, 0.).rgb + 2. * textureLod(t, uv_ + vec2(e.x, 0.) * px * (i < 2 ? 1. : 0.) + vec2(0., e.y) * px * (i < 2 ? 0. : 1.), 0.).rgb; } gl_FragColor = vec4(c / 16. * k, 1.); }', { t: val(null), px: val(new THREE.Vector2()), k: val(1) }, { transparent: true, blending: THREE.AdditiveBlending });
    this.mOut = mk(`uniform sampler2D t, bloom, rays; uniform vec3 sunCol, tint; uniform vec4 fx; uniform vec2 res; uniform float uTime; ${NOISE} // fx : sous l'eau, blessure, nuit, chaleur
      void main() {
        vec2 u = uv_; if (fx.x > .5) u += vec2(sin(u.y * 22. + uTime * 1.9), cos(u.x * 18. + uTime * 1.6)) * .0028 * smoothstep(0., .06, min(min(u.x, 1. - u.x), min(u.y, 1. - u.y)));
        vec3 c = textureLod(t, u, 0.).rgb + textureLod(bloom, u, 0.).rgb * .5 + sunCol * textureLod(rays, u, 0.).r; if (fx.x > .5) c *= vec3(.72, 1.02, 1.12);
        float l = dot(c, vec3(.2126, .7152, .0722)); c = max(vec3(0.), mix(vec3(l), c, 1.07)); c *= mix(vec3(1.), tint, .5);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 o = gl_FragColor.rgb; o = mix(o, o * o * (3. - 2. * o), .16); vec2 q = uv_ - .5; o *= 1. - dot(q, q) * .30; o += (h12(gl_FragCoord.xy + fract(uTime) * 61.) - .5) / 255.; gl_FragColor.rgb = o;
      }`, { t: val(null), bloom: val(null), rays: val(null), sunCol: uniforms.uSunCol, tint: (this.tint = val(new THREE.Vector3(1, 1, 1))), fx: (this.fx = val(new THREE.Vector4())), res: this.res, uTime: this.t }, { toneMapped: true });
  }
  dispose() { for (const t of this.all || []) t.dispose(); this.all = null; this.w = 0; }
  size(q) {
    const s = this.r.getDrawingBufferSize(new THREE.Vector2()), w = s.x, h = s.y; if (w === this.w && h === this.h && q === this.q) return; this.dispose(); this.w = w; this.h = h; this.q = q; this.all = []; const H = THREE.HalfFloatType;
    const rt = (a, b, o = {}) => { const t = new THREE.WebGLRenderTarget(Math.max(1, Math.round(a)), Math.max(1, Math.round(b)), { type: H, depthBuffer: false, ...o }); this.all.push(t); return t; };
    this.A = rt(w, h, { depthBuffer: true, samples: q > 1 ? 4 : 2, depthTexture: new THREE.DepthTexture(w, h, THREE.FloatType) }); this.Z = rt(w, h, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.C = rt(q > 1 ? w : w / 2, q > 1 ? h : h / 2);
    if (q > 1) { this.O = rt(w / 2, h / 2, { type: THREE.UnsignedByteType, format: THREE.RedFormat }); this.P = rt(w / 2, h / 2, { type: THREE.UnsignedByteType, format: THREE.RedFormat }); } else this.O = this.P = null; this.R = rt(w / 3, h / 3, { format: THREE.RedFormat }); this.B = Array.from({ length: LEVELS }, (_, i) => rt(w / 2 ** (i + 1), h / 2 ** (i + 1))); this.white ??= (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })();
    this.res.value.set(w, h); uniforms.uRes.value.set(w, h); uniforms.uScene.value = this.C.texture; uniforms.uDepth.value = this.Z.texture;
  }
  pass(m, target, clear = false) { this.quad.material = m; this.r.setRenderTarget(target); this.r.autoClear = clear; this.r.render(this.scene, this.cam); }
  /** Les objets transparents passent au second tour, une fois le décor connu */
  sort(scene, chunks) { const go = (o) => { if (o === chunks) return; if (o.isLight) o.layers.enableAll(); else if (o.material) o.layers.set(o.material.transparent ? 1 : 0); if (!o.isSkinnedMesh) for (const c of o.children) go(c); }; for (const o of scene.children) go(o); }

  render(scene, camera, chunks, g) {
    const { r } = this, q = g.settings.quality, sky = g.sky, under = uniforms.uFogK.value.z > 0.5; this.size(q); this.sort(scene, chunks); const { A, Z, C, O, P, R, B } = this;
    camera.updateMatrixWorld(); this.inv.value.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse); this.eye.value.setFromMatrixPosition(camera.matrixWorld); const ty = Math.tan(camera.fov * Math.PI / 360) / camera.zoom; this.tan.value.set(ty * camera.aspect, ty); this.nf.value.set(camera.near, camera.far); uniforms.uVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    // 1. Décor opaque et ombres
    r.shadowMap.autoUpdate = true; camera.layers.set(0); r.setRenderTarget(A); r.autoClear = true; r.render(scene, camera); r.shadowMap.autoUpdate = false;
    // 2. Profondeur, occlusion, brume
    this.mZ.uniforms.d.value = A.depthTexture; this.pass(this.mZ, Z);
    if (O) { this.mAO.uniforms.z.value = Z.texture; this.mAO.uniforms.res.value.set(O.width, O.height); this.pass(this.mAO, O); Object.assign(this.mBlur.uniforms.t, { value: O.texture }); this.mBlur.uniforms.z.value = Z.texture; this.mBlur.uniforms.res.value.set(O.width, O.height); this.pass(this.mBlur, P); }
    const e = sky.dir.y, wet = g.weather.fog, dawn = Math.max(0, 1 - Math.abs(g.hour - 6.9) / 1.9), dusk = Math.max(0, 1 - Math.abs(e) * 4); this.air.value.set(under ? 0 : 0.0008 + dusk * 0.0014 + wet * 0.004, under ? 0 : 0.0006 + dawn * 0.011 + dusk * 0.002 + wet * 0.003 + sky.night * 0.0022, O ? 0.85 : 0, 0);
    this.mAir.uniforms.ao.value = P ? P.texture : this.white; this.mAir.uniforms.z.value = Z.texture; this.pass(this.mAir, A);
    this.mCopy.uniforms.t.value = A.texture; this.pass(this.mCopy, C);
    // 3. Eau, verre, nuages, pluie, aperçus
    camera.layers.set(1); r.setRenderTarget(A); r.autoClear = false; const au = scene.matrixWorldAutoUpdate; scene.matrixWorldAutoUpdate = false; r.render(scene, camera); scene.matrixWorldAutoUpdate = au; camera.layers.enableAll();
    // 4. Rayons, halos
    const s = new THREE.Vector4(...sky.dir.toArray(), 0).applyMatrix4(uniforms.uVP.value), front = s.w > 0 && !under ? Math.min(1, s.w * 2.2) : 0; this.sun.value.set(s.x / Math.max(s.w, 1e-3) * 0.5 + 0.5, s.y / Math.max(s.w, 1e-3) * 0.5 + 0.5, front * Math.max(0, Math.min(1, e * 9 + 0.9)) * (1 - g.weather.cloud * 0.85) * (0.55 + dusk * 0.75 + dawn * 0.4));
    this.mRays.uniforms.z.value = Z.texture; this.mRays.uniforms.t.value = A.texture; if (this.sun.value.z > 0.01) this.pass(this.mRays, R); else { r.setRenderTarget(R); r.clearColor(); }
    const D = this.mDown.uniforms, U = this.mUp.uniforms; let src = A; for (let i = 0; i < LEVELS; i++) { D.t.value = src.texture; D.px.value.set(1 / src.width, 1 / src.height); D.cut.value = i ? 0 : 1.12; this.pass(this.mDown, B[i]); src = B[i]; }
    for (let i = LEVELS - 1; i > 0; i--) { U.t.value = B[i].texture; U.px.value.set(1 / B[i].width, 1 / B[i].height); U.k.value = 0.85; this.pass(this.mUp, B[i - 1]); }
    // 5. Étalonnage vers l'écran
    const o = this.mOut.uniforms; o.t.value = A.texture; o.bloom.value = B[0].texture; o.rays.value = R.texture; this.fx.value.set(under ? 1 : 0, 0, sky.night, 0); this.tint.value.set(1 + dusk * 0.09 - sky.night * 0.1, 1 - sky.night * 0.02, 1 - dusk * 0.08 + sky.night * 0.12); this.pass(this.mOut, null); r.shadowMap.autoUpdate = true;
  }
}
