// Matériaux partagés : Lambert de Three.js enrichi (texture array, lumière voxel, AO, vent, eau, relief, pluie, brume).
// FINE : version détaillée (qualité Équilibrée et Belle), qui s'appuie sur les images intermédiaires de Post.js.
import * as THREE from 'three';
import { buildTileArray } from './tiles.js';
import { TILE_NAMES } from '../world/blocks.js';
import { CLOUD, NOISE, SKY } from './glsl.js';

const V3 = THREE.Vector3, V4 = THREE.Vector4, val = (value) => ({ value });
export const uniforms = {
  uTiles: val(null), uProps: val(null), uTime: val(0), uWind: val(1),
  uBlockLight: val(new THREE.Color(1.9, 1.2, 0.62)), uMinLight: val(new THREE.Color(0.035, 0.04, 0.065)),
  uSkyCol: val(new THREE.Color()), uSunDir: val(new V3(0, 1, 0)), uSunCol: val(new THREE.Color()),
  uSkyTop: val(new V3()), uSkyHor: val(new V3()), uSkySun: val(new V3(0, 1, 0)), uSkyK: val(new V4()),
  uCloudMap: val(null), uCloudK: val(new V4(0, 560, 0, 126)), uFogK: val(new V4(60, 140, 0, 0)), uFogCol: val(new THREE.Color()), // K : début, fin, sous l'eau
  uWet: val(0), uGlow: val(1.25), uScene: val(null), uDepth: val(null), uRes: val(new THREE.Vector2(1, 1)), uVP: val(new THREE.Matrix4()),
  // Deux lumières ponctuelles « maison » : flash (explosions, feux d’artifice) et objet lumineux tenu en main
  uPtPos: val([new V4(0, 0, 0, 1), new V4(0, 0, 0, 1)]), uPtCol: val([new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0)]),
};
/** Matière de chaque texture : [variation de teinte, brillance, translucidité, rotation aléatoire par bloc] */
const PROPS = [
  [/^(grass_top|dry_grass_top)$/, [0.95, 0, 0, 1]], [/^(grass_side|dry_grass_side)$/, [0.8, 0, 0, 0]], [/^(grass_blade|dry_blade|stem)$/, [0.95, 0, 0.8, 0]], [/^leaves_/, [0.75, 0.05, 0.75, 1]], [/^petal_/, [0.2, 0, 0.7, 0]], [/^(crop_leaf|wheat_)/, [0.4, 0, 0.7, 0]],
  [/^(sand|dirt|clay|gravel|moss)$/, [0.4, 0, 0, 1]], [/^(stone|bedrock|obsidian)$/, [0.45, 0.06, 0, 1]], [/_ore$|^cobble/, [0.35, 0.06, 0, 0]], [/^snow$/, [0.12, 0.12, 0.1, 1]], [/^snow_side$/, [0.12, 0.05, 0, 0]], [/^(ice|crystal|glass)/, [0, 0.95, 0.2, 0]], [/^(metal|gold|mech|panel|fan|sensor|anvil|forge)/, [0, 0.7, 0, 0]], [/^(marble|tiles|lamp)/, [0.1, 0.45, 0, 0]], [/^(planks|log)/, [0.25, 0.1, 0, 0]], [/^(gel|slime|essence)/, [0, 0.7, 0.5, 0]], [/^farmland_wet/, [0.2, 0.25, 0, 0]],
];
function propsTexture() { const d = new Uint8Array(256 * 4); TILE_NAMES.forEach((n, i) => { const p = PROPS.find(([r]) => r.test(n))?.[1] || [0.12, 0.08, 0, 0]; for (let k = 0; k < 4; k++) d[i * 4 + k] = p[k] * 255; }); const t = new THREE.DataTexture(d, 256, 1); t.needsUpdate = true; return t; }

const VERT_PARS = /* glsl */`
attribute vec4 aLight; varying vec3 vUvt; varying vec4 vLit; varying float vEm; varying vec3 vWp; varying vec3 vWn; varying float vMic; varying float vSway; flat varying vec4 vProp;
uniform float uTime, uWind; uniform sampler2D uProps;
#ifdef CUBES
attribute vec4 aTiles;
#else
attribute vec4 aData;
#endif
#include <common>`;

const VERT = /* glsl */`
vec3 transformed = vec3(position);
vec3 nn = normal;
vSway = 0.;
#ifdef CUBES
  vec3 tp = position + 0.5;
  vUvt.z = nn.y > .5 ? aTiles.x : nn.y < -.5 ? aTiles.z : aTiles.y;
  vMic = 0.; vEm = aTiles.w; vLit = aLight; vWp = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz; vWn = normalize(mat3(instanceMatrix) * nn);
#else
  vec3 tp = position / 16.0;
  vUvt.z = aData.x; vEm = aData.y / 255.0; vLit = aLight;
  vWp = (modelMatrix * vec4(position, 1.0)).xyz; vWn = nn;
  float sw = aData.z / 255.0; vMic = aData.w; vSway = sw;
  if (sw > 0.0) {
    #ifdef WATER
      transformed.y += (sin(uTime * 1.3 + vWp.x * .9 + vWp.z * .4) + sin(uTime * .9 - vWp.z * .8 + vWp.x * .3)) * .55 - .4; vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;
    #else
      float gust = .55 + .75 * sin(uTime * .5 + vWp.x * .045 + vWp.z * .03) * sin(uTime * .31 - vWp.z * .05);
      float w = (sin(uTime * 1.7 + vWp.x * .55 + vWp.z * .4) + .5 * sin(uTime * 3.1 + vWp.z * .9 + vWp.y * .5) + .9 * gust) * (.65 + .5 * gust);
      transformed.x += w * sw * 1.7 * uWind; transformed.z += w * sw * 1.05 * uWind;
    #endif
  }
#endif
vProp = texelFetch(uProps, ivec2(int(vUvt.z + .5), 0), 0);
vUvt.xy = abs(nn.y) > .5 ? vec2(tp.x, -tp.z) : abs(nn.x) > .5 ? vec2(-tp.z * sign(nn.x), tp.y) : vec2(tp.x * sign(nn.z), tp.y);
`;

const FRAG_PARS = /* glsl */`
uniform sampler2DArray uTiles; uniform vec3 uBlockLight, uMinLight, uSkyCol, uSunDir, uSunCol, uFogCol; uniform float uTime, uWet, uGlow; uniform vec4 uPtPos[2], uFogK; uniform vec3 uPtCol[2];
varying vec3 vUvt; varying vec4 vLit; varying float vEm; varying vec3 vWp; varying vec3 vWn; varying float vMic; varying float vSway; flat varying vec4 vProp;
${NOISE}${SKY}${CLOUD}
float caustic(vec2 p) { float a = 0.; vec2 q = p * .85; for (int i = 0; i < 3; i++) { q += vec2(sin(q.y * 1.7 + uTime * .9), cos(q.x * 1.5 - uTime * .75)) * .55; a += abs(sin(q.x + q.y * .6 + float(i))); } return pow(clamp(1.35 - a * .55, 0., 1.), 3.); }
#ifdef WATER
uniform sampler2D uScene, uDepth; uniform vec2 uRes; uniform mat4 uVP;
float wave(vec2 p) { float t = uTime; return .5 * sin(dot(p, vec2(.9, .5)) + t * 1.15) + .38 * sin(dot(p, vec2(-.6, 1.25)) + t * 1.35) + .24 * sin(dot(p, vec2(2.1, -1.4)) - t * 1.9) + .8 * n2(p * 1.35 + vec2(t * .42, -t * .3)) + .42 * n2(p * 3.4 - vec2(t * .55, t * .38)); }
#endif
vec3 fogged(vec3 c) {
  float d = length(vWp.xz - cameraPosition.xz); if (uFogK.z > .5) { d = length(vWp - cameraPosition); return mix(c, uFogCol, 1. - exp(-d * d * .0024 - d * .03)); }
  vec3 v = normalize(vWp - cameraPosition); return mix(c, skyColor(normalize(vec3(v.x, max(v.y, 0.) * .6, v.z))), smoothstep(uFogK.x, uFogK.y, d));
}
#include <common>`;

const FRAG_MAP = /* glsl */`
vec3 V = normalize(cameraPosition - vWp), gN = vWn;
#ifdef WATER
  vec4 tx = vec4(1.);
  #ifdef FINE
    diffuseColor = vec4(1.);
  #else
    vec2 q = vWp.xz;
    vec3 wn = normalize(vec3(cos(uTime * 1.1 + q.x * 1.7 + q.y * .8) * .07 + cos(uTime * .7 - q.y * 2.3 + q.x) * .05, 1.0, cos(uTime * .9 + q.y * 1.9 - q.x * .6) * .07));
    if (abs(vWn.y) < .5) wn = vWn;
    float fr = pow(clamp(1.0 - abs(dot(V, wn)), 0., 1.), 3.0);
    diffuseColor.rgb = mix(vec3(.05, .36, .54), vec3(.10, .54, .66), .5 + .5 * sin(q.x * .35 + uTime * .4) * sin(q.y * .3 - uTime * .3));
    diffuseColor.a = mix(.66, .93, fr);
  #endif
#else
  #if defined(FINE) && !defined(CUBES)
    vec2 uv = vUvt.xy, gx = dFdx(uv), gy = dFdy(uv); vec2 rc = vec2(1., 0.); // rc : cosinus, sinus du quart de tour propre à la case
    if (vProp.a > .5 && vMic < .5) { float r = floor(h13(floor(vWp - vWn * .5) + .5) * 4.); rc = r < 1. ? vec2(1., 0.) : r < 2. ? vec2(0., 1.) : r < 3. ? vec2(-1., 0.) : vec2(0., -1.); uv = fract(uv) - .5; uv = vec2(uv.x * rc.x - uv.y * rc.y, uv.x * rc.y + uv.y * rc.x) + .5; }
    float ly = floor(vUvt.z + .5); vec4 tx = textureGrad(uTiles, vec3(uv, ly), gx, gy);
    float near = 1. - smoothstep(14., 34., length(cameraPosition - vWp));
    if (near > 0. && vSway < .3) { // relief : la clarté de la texture sert de hauteur
      const vec3 LU = vec3(.35, .5, .15); float e = 1.4 / 64., h0 = dot(tx.rgb, LU); vec2 g = vec2(dot(textureGrad(uTiles, vec3(uv + vec2(e, 0.), ly), gx, gy).rgb, LU) - h0, dot(textureGrad(uTiles, vec3(uv + vec2(0., e), ly), gx, gy).rgb, LU) - h0);
      g = clamp(vec2(g.x * rc.x + g.y * rc.y, -g.x * rc.y + g.y * rc.x) * 2.6, -.55, .55) * near;
      vec3 T = abs(vWn.y) > .5 ? vec3(1., 0., 0.) : abs(vWn.x) > .5 ? vec3(0., 0., -sign(vWn.x)) : vec3(sign(vWn.z), 0., 0.), Bt = abs(vWn.y) > .5 ? vec3(0., 0., -1.) : vec3(0., 1., 0.);
      gN = normalize(vWn - T * g.x - Bt * g.y);
    }
  #else
    vec4 tx = texture(uTiles, vec3(vUvt.xy, floor(vUvt.z + .5)));
  #endif
  diffuseColor *= tx;
  #ifndef CUBES
    diffuseColor.rgb *= .95 + .1 * h13(floor(vWp - vWn * .5) + .5);
    if (vMic > .5) diffuseColor.rgb *= .955 + .09 * h13(floor((vWp - vWn * .125) * 4.) + .5); // grain propre à chaque mini-voxel
    if (vSway > .0 && vProp.b > .5 && vProp.a < .5) diffuseColor.rgb *= mix(.68, 1.16, clamp(vSway * 1.35, 0., 1.)); // pied des herbes dans l'ombre
    if (vProp.r > .02) { // teintes qui changent doucement d'une clairière à l'autre
      vec2 q = vWp.xz + vWp.y * .35; float a = n2(q * .045) * .65 + n2(q * .17 + 40.) * .35, b = n2(q * .021 + 90.);
      diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.80, .93, .86), vec3(1.14, 1.06, .84), smoothstep(.25, .75, a)) * mix(.93, 1.06, b), vProp.r);
    }
  #endif
#endif
#ifdef CUBES
  diffuseColor.a *= vLit.w;
#endif
`;

const FRAG_LIGHT = /* glsl */`
{
  float sky = clamp(vLit.x, 0., 1.), blk = clamp(vLit.y, 0., 1.); // borné : l’extrapolation MSAA peut déborder
  #ifdef CUBES
    float ao = 1.0;
  #else
    float ao = clamp(vLit.z, 0., 1.);
  #endif
  float NL = max(dot(gN, uSunDir), 0.), open = smoothstep(.04, .5, sky);
  float shade = 1. - uCloudK.z * smoothstep(.1, .75, cloudAt(vWp.xz + uSunDir.xz / max(uSunDir.y, .18) * (uCloudK.w - vWp.y))); // ombre des nuages
  float lit = clamp(dot(reflectedLight.directDiffuse, vec3(1.)) / max(dot(diffuseColor.rgb * uSunCol, vec3(1.)) * NL, 1e-4), 0., 1.) * open * shade; // part de soleil reçue
  reflectedLight.directDiffuse *= open * mix(.72, 1., ao) * shade;
  reflectedLight.indirectDiffuse *= sky * mix(.35, 1., sky) * ao;
  reflectedLight.indirectDiffuse += diffuseColor.rgb * (uBlockLight * pow(blk, 1.9) + uMinLight) * ao;
  for (int i = 0; i < 2; i++) {
    vec3 dl = uPtPos[i].xyz - vWp; float ln = length(dl), at = max(0., 1. - ln / uPtPos[i].w);
    reflectedLight.indirectDiffuse += diffuseColor.rgb * uPtCol[i] * at * at * (.4 + .6 * max(0., dot(normalize(vWn), dl / max(ln, .001)))) * ao;
  }
  totalEmissiveRadiance += diffuseColor.rgb * vEm * uGlow;
  #ifdef CUBES
    totalEmissiveRadiance += vec3(1., .95, .85) * vLit.z;
  #endif
  #if defined(WATER) && defined(FINE)
    totalEmissiveRadiance = vec3(0.);
    vec2 suv = gl_FragCoord.xy / uRes; float zw = vViewPosition.z, under = uFogK.z; bool flat_ = abs(vWn.y) > .5;
    vec2 p = vWp.xz, g = vec2(wave(p + vec2(.12, 0.)) - wave(p - vec2(.12, 0.)), wave(p + vec2(0., .12)) - wave(p - vec2(0., .12))) * .16 / (1. + zw * .025);
    vec3 N = flat_ ? normalize(vec3(-g.x, 1., -g.y)) : normalize(vWn + vec3(g.x, 0., g.y) * .8); if (dot(N, V) < 0.) N = -N;
    // Réfraction : le fond, décalé par les vagues, puis teinté selon l'épaisseur d'eau traversée
    float z0 = textureLod(uDepth, suv, 0.).r; vec2 off = (flat_ ? vec2(-g.x, g.y) : g) * clamp(z0 - zw, 0., 1.6) * .55 / (1. + zw * .12); float z1 = textureLod(uDepth, suv + off, 0.).r; if (z1 < zw) { off = vec2(0.); z1 = z0; }
    vec3 bed = textureLod(uScene, suv + off, 0.).rgb, ray = (vWp - cameraPosition) / zw, bp = cameraPosition + ray * min(z1, 400.); float col = min(length(bp - vWp), 60.), down = max(vWp.y - bp.y, 0.);
    vec3 sunlight = uSunCol * open * shade, amb = skyColor(vec3(0., 1., 0.)) * .42 * sky * sky + uMinLight + uBlockLight * pow(blk, 1.9) * .12;
    if (under < .5) bed *= 1. + caustic(bp.xz + uSunDir.xz * down) * 2.2 * lit * exp(-down * .3) * smoothstep(.05, .5, down);
    float thin = 1.8 * smoothstep(.1, .8, down); vec3 murk = vec3(.02, .19, .25) * (sunlight * .85 + amb * 1.4) * (1. - uSkyK.z * .62), body = bed * exp(-(col + thin) * vec3(.34, .085, .07)) + murk * (1. - exp(-(col + thin) * .22)); // thin : même une mare d'un bloc doit se lire comme de l'eau
    // Reflets : le ciel et ses nuages, puis le décor retrouvé à l'écran
    vec3 R = reflect(-V, N); R.y = abs(R.y); vec3 refl = skyColor(R); if (R.y > .03) { float cl = smoothstep(.2, .7, cloudAt(vWp.xz + R.xz / R.y * (uCloudK.w - vWp.y))) * smoothstep(.03, .2, R.y); refl = mix(refl, (uSunCol * .75 + skyColor(vec3(0., 1., 0.)) * .5), cl * .75); } refl *= mix(.12, 1., sky * sky);
    #ifdef SSR
      if (under < .5 && flat_) { float st = .35 + zw * .03, t = st * (.5 + h12(gl_FragCoord.xy)); vec3 hit = vec3(0.); float hk = 0.; for (int i = 0; i < 22; i++) { vec4 c = uVP * vec4(vWp + R * t, 1.); if (c.w <= 0.) break; vec2 u = c.xy / c.w * .5 + .5; if (u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1.) break; float z = textureLod(uDepth, u, 0.).r, dz = c.w - z; if (dz > 0. && dz < st * 2.2 + .6) { vec2 e = smoothstep(0., .12, u) * smoothstep(0., .12, 1. - u); hk = e.x * e.y; hit = textureLod(uScene, u, 0.).rgb; break; } st *= 1.17; t += st; } refl = mix(refl, hit, hk); }
    #endif
    float nv = max(dot(N, V), 0.), fr = .025 + .975 * pow(1. - nv, 5.); if (under > .5) fr = smoothstep(.72, .5, nv);
    vec3 outc = mix(body, under > .5 ? murk * 2. : refl, clamp(fr, 0., 1.) * (flat_ ? 1. : .5));
    float sp = pow(max(dot(normalize(uSunDir + V), N), 0.), 420.) * 26. + pow(max(dot(normalize(uSunDir + V), N), 0.), 60.) * .35; outc += uSunCol * sp * lit * (1. - under);
    // Écume : liseré animé au ras des rives, stries dans les chutes
    float fo; if (flat_) { float e = 1. - smoothstep(0., .55, down + (col - down) * .1), b = n2(p * 3.2 + uTime * .25) * .6 + n2(p * 7.5 - uTime * .4) * .4; fo = smoothstep(.62, .86, e * .8 + b * .62 - .12 + .1 * sin(uTime * 1.4 + p.x + p.y)) * step(z0, 390.); } else fo = smoothstep(.55, .85, n2(vec2(dot(p, vWn.zx) * 5., vWp.y * 1.3 + uTime * 5.)) * .7 + n2(vec2(dot(p, vWn.zx) * 11., vWp.y * 3. + uTime * 8.)) * .45);
    outc = mix(outc, (sunlight * 1.15 + vec3(dot(amb, vec3(.4))) + amb * .4), fo * .8 * (1. - under));
    reflectedLight.directDiffuse = outc; reflectedLight.indirectDiffuse = vec3(0.); diffuseColor.a = smoothstep(0., .035, z0 - zw + .012);
  #elif defined(WATER)
    reflectedLight.indirectDiffuse += uSkyCol * fr * .75 * sky;
    float sp = pow(max(dot(normalize(uSunDir + V), wn), 0.), 220.) * 3.;
    totalEmissiveRadiance += uSunCol * sp * sky;
    diffuseColor.a = min(1., diffuseColor.a + sp);
  #elif defined(FINE)
    if (uFogK.z > .5) reflectedLight.directDiffuse *= .8 + caustic(vWp.xz + uSunDir.xz * (42. - vWp.y)) * 2.6 * step(vWp.y, 42.); // reflets dansants, vus de sous l'eau
    // Feuilles et pétales traversés par le soleil
    if (vProp.b > .02) { float back = max(dot(-vWn, uSunDir), 0.) * .5 + .22, halo = pow(max(dot(-V, uSunDir), 0.), 5.); reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.12, 1.16, .62) * uSunCol * vProp.b * (back * .42 + halo * 1.5) * sky * sky * shade * mix(.6, 1., ao); }
    // Brillance, et sol mouillé par la pluie : plus sombre, luisant, flaques qui reflètent le ciel
    float rain = uWet * smoothstep(.86, .98, sky) * step(.5, vWn.y), pud = rain * smoothstep(.5, .62, n2(vWp.xz * .42) * .75 + n2(vWp.xz * 1.6 + 7.) * .25), gl = max(vProp.g, rain * .55);
    reflectedLight.directDiffuse *= 1. - rain * .3; reflectedLight.indirectDiffuse *= 1. - rain * .28;
    if (gl > .1) {
      vec3 nw = pud > .01 ? normalize(mix(gN, vec3((n2(vWp.xz * 9. + uTime * 3.) - .5) * .06, 1., (n2(vWp.zx * 9. - uTime * 3.) - .5) * .06), pud)) : gN; float nv = max(dot(nw, V), 0.), fr = (.03 + .97 * pow(1. - nv, 5.)) * mix(gl * .5, 1., pud);
      vec3 R = reflect(-V, nw); reflectedLight.indirectDiffuse += skyColor(vec3(R.x, abs(R.y), R.z)) * fr * sky * sky * ao;
      reflectedLight.directDiffuse += uSunCol * pow(max(dot(nw, normalize(uSunDir + V)), 0.), mix(24., 240., max(vProp.g, pud))) * gl * 2.6 * lit;
    }
  #endif
}
#include <aomap_fragment>`;
const FOG = `#include <opaque_fragment>
#ifdef USE_FOG
gl_FragColor.rgb = fogged(gl_FragColor.rgb);
#endif`;

function patch(mat, defines) {
  mat.defines = { ...mat.defines, ...defines };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, mat.userData.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', VERT_PARS).replace('#include <begin_vertex>', VERT);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', FRAG_PARS).replace('#include <map_fragment>', FRAG_MAP).replace('#include <normal_fragment_maps>', '#ifdef FINE\nnormal = normalize((viewMatrix * vec4(gN, 0.)).xyz);\n#endif').replace('#include <aomap_fragment>', FRAG_LIGHT).replace('#include <opaque_fragment>', FOG).replace('#include <fog_fragment>', '');
    if (mat.userData.lightOverride) { // objets tenus en main : lumière du joueur
      s.uniforms.uHandLight = mat.userData.lightOverride;
      s.vertexShader = s.vertexShader.replace('uniform float uTime', 'uniform vec2 uHandLight; uniform float uTime').replace('vEm = aData.y / 255.0; vLit = aLight;', 'vEm = aData.y / 255.0; vLit = vec4(uHandLight, 1., 1.);');
      s.fragmentShader = s.fragmentShader.replace('float shade = 1. - uCloudK.z', 'float shade = 1. - 0.');
    }
  };
  mat.customProgramCacheKey = () => JSON.stringify(mat.defines) + (mat.userData.lightOverride ? 'H' : '');
  return mat;
}

// Compression douce des hautes lumières qui préserve les couleurs vives (Khronos Neutral sans décalage des noirs)
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(/vec3 CustomToneMapping\([^)]*\)\s*\{[^}]*\}/, `vec3 CustomToneMapping( vec3 color ) {
  color *= toneMappingExposure; float pk = max(color.r, max(color.g, color.b)); if (pk < .72) return color;
  float d = .28, np = 1. - d * d / (pk + d - .72); color *= np / pk; return mix(color, vec3(np), 1. - 1. / (.18 * (pk - np) + 1.));
}`);

export const mats = {};
export function initMaterials() {
  uniforms.uTiles.value = buildTileArray(); uniforms.uProps.value = propsTexture();
  mats.opaque = patch(new THREE.MeshLambertMaterial(), {});
  mats.glass = patch(new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false }), {});
  mats.water = patch(new THREE.MeshLambertMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false }), { WATER: '' });
  mats.cubes = patch(new THREE.MeshLambertMaterial(), { CUBES: '' });
  mats.ghost = patch(new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false }), { CUBES: '' });
  mats.ghostDepth = patch(new THREE.MeshLambertMaterial({ transparent: true, colorWrite: false }), { CUBES: '' });
  mats.hand = new THREE.MeshLambertMaterial({ transparent: true }); mats.hand.userData.lightOverride = val(new THREE.Vector2(1, 0)); patch(mats.hand, {});
  mats.icon = new THREE.MeshLambertMaterial({ transparent: true }); mats.icon.userData.lightOverride = val(new THREE.Vector2(1, 0)); patch(mats.icon, {});
}
/** 0 : rendu direct ; 1 : détails et eau réfléchissante ; 2 : reflets du décor en plus */
export function setDetail(q) {
  for (const k of ['opaque', 'glass', 'water']) { const d = mats[k].defines, fine = q > 0, ssr = k === 'water' && q > 1; if (('FINE' in d) === fine && ('SSR' in d) === ssr) continue; delete d.FINE; delete d.SSR; if (fine) d.FINE = ''; if (ssr) d.SSR = ''; mats[k].needsUpdate = true; }
  uniforms.uGlow.value = q ? 2.4 : 1.25;
}
