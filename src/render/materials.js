// Matériaux partagés : Lambert de Three.js enrichi (texture array, lumière voxel, AO, vent, eau).
import * as THREE from 'three';
import { buildTileArray } from './tiles.js';

export const uniforms = {
  uTiles: { value: null }, uTime: { value: 0 }, uWind: { value: 1 },
  uBlockLight: { value: new THREE.Color(1.9, 1.2, 0.62) }, uMinLight: { value: new THREE.Color(0.035, 0.04, 0.065) },
  uSkyCol: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() },
  // Deux lumières ponctuelles « maison » : flash (explosions, feux d’artifice) et objet lumineux tenu en main
  uPtPos: { value: [new THREE.Vector4(0, 0, 0, 1), new THREE.Vector4(0, 0, 0, 1)] }, uPtCol: { value: [new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0)] },
};

const VERT_PARS = /* glsl */`
attribute vec4 aLight; varying vec3 vUvt; varying vec4 vLit; varying float vEm; varying vec3 vWp; varying vec3 vWn; varying float vMic;
uniform float uTime, uWind;
#ifdef CUBES
attribute vec4 aTiles;
#else
attribute vec4 aData;
#endif
#include <common>`;

const VERT = /* glsl */`
vec3 transformed = vec3(position);
vec3 nn = normal;
#ifdef CUBES
  vec3 tp = position + 0.5;
  vUvt.z = nn.y > .5 ? aTiles.x : nn.y < -.5 ? aTiles.z : aTiles.y;
  vMic = 0.; vEm = aTiles.w; vLit = aLight; vWp = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz; vWn = normalize(mat3(instanceMatrix) * nn);
#else
  vec3 tp = position / 16.0;
  vUvt.z = aData.x; vEm = aData.y / 255.0; vLit = aLight;
  vWp = (modelMatrix * vec4(position, 1.0)).xyz; vWn = nn;
  float sw = aData.z / 255.0; vMic = aData.w;
  if (sw > 0.0) {
    #ifdef WATER
      transformed.y += (sin(uTime * 1.3 + vWp.x * .9 + vWp.z * .4) + sin(uTime * .9 - vWp.z * .8 + vWp.x * .3)) * .55 - .4;
    #else
      float w = sin(uTime * 1.7 + vWp.x * .55 + vWp.z * .4) + .5 * sin(uTime * 3.1 + vWp.z * .9 + vWp.y * .5);
      transformed.x += w * sw * 1.9 * uWind; transformed.z += w * sw * 1.2 * uWind;
    #endif
  }
#endif
vUvt.xy = abs(nn.y) > .5 ? vec2(tp.x, -tp.z) : abs(nn.x) > .5 ? vec2(-tp.z * sign(nn.x), tp.y) : vec2(tp.x * sign(nn.z), tp.y);
`;

const FRAG_PARS = /* glsl */`
uniform sampler2DArray uTiles; uniform vec3 uBlockLight, uMinLight, uSkyCol, uSunDir, uSunCol; uniform float uTime; uniform vec4 uPtPos[2]; uniform vec3 uPtCol[2];
varying vec3 vUvt; varying vec4 vLit; varying float vEm; varying vec3 vWp; varying vec3 vWn; varying float vMic;
float h13(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
#include <common>`;

const FRAG_MAP = /* glsl */`
vec4 tx = texture(uTiles, vec3(vUvt.xy, floor(vUvt.z + .5)));
#ifdef WATER
  vec3 V = normalize(cameraPosition - vWp);
  vec2 q = vWp.xz;
  vec3 wn = normalize(vec3(cos(uTime * 1.1 + q.x * 1.7 + q.y * .8) * .07 + cos(uTime * .7 - q.y * 2.3 + q.x) * .05, 1.0, cos(uTime * .9 + q.y * 1.9 - q.x * .6) * .07));
  if (abs(vWn.y) < .5) wn = vWn;
  float fr = pow(clamp(1.0 - abs(dot(V, wn)), 0., 1.), 3.0);
  diffuseColor.rgb = mix(vec3(.07, .42, .60), vec3(.13, .62, .72), .5 + .5 * sin(q.x * .35 + uTime * .4) * sin(q.y * .3 - uTime * .3));
  diffuseColor.a = mix(.66, .93, fr);
#else
  diffuseColor *= tx;
  #ifndef CUBES
    diffuseColor.rgb *= .95 + .1 * h13(floor(vWp - vWn * .5) + .5);
    if (vMic > .5) diffuseColor.rgb *= .955 + .09 * h13(floor((vWp - vWn * .125) * 4.) + .5); // grain propre à chaque mini-voxel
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
  reflectedLight.directDiffuse *= smoothstep(.04, .5, sky) * mix(.72, 1., ao);
  reflectedLight.indirectDiffuse *= sky * mix(.35, 1., sky) * ao;
  reflectedLight.indirectDiffuse += diffuseColor.rgb * (uBlockLight * pow(blk, 1.9) + uMinLight) * ao;
  for (int i = 0; i < 2; i++) {
    vec3 dl = uPtPos[i].xyz - vWp; float ln = length(dl), at = max(0., 1. - ln / uPtPos[i].w);
    reflectedLight.indirectDiffuse += diffuseColor.rgb * uPtCol[i] * at * at * (.4 + .6 * max(0., dot(normalize(vWn), dl / max(ln, .001)))) * ao;
  }
  totalEmissiveRadiance += diffuseColor.rgb * vEm * 1.25;
  #ifdef CUBES
    totalEmissiveRadiance += vec3(1., .95, .85) * vLit.z;
  #endif
  #ifdef WATER
    reflectedLight.indirectDiffuse += uSkyCol * fr * .75 * sky;
    vec3 H = normalize(uSunDir + V);
    float sp = pow(max(dot(H, wn), 0.), 220.) * 3. ;
    totalEmissiveRadiance += uSunCol * sp * sky;
    diffuseColor.a = min(1., diffuseColor.a + sp);
  #endif
}
#include <aomap_fragment>`;

function patch(mat, defines) {
  mat.defines = { ...mat.defines, ...defines };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, mat.userData.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', VERT_PARS).replace('#include <begin_vertex>', VERT);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', FRAG_PARS).replace('#include <map_fragment>', FRAG_MAP).replace('#include <aomap_fragment>', FRAG_LIGHT);
    if (mat.userData.lightOverride) { // objets tenus en main : lumière du joueur
      s.uniforms.uHandLight = mat.userData.lightOverride;
      s.vertexShader = s.vertexShader.replace('uniform float uTime', 'uniform vec2 uHandLight; uniform float uTime').replace('vEm = aData.y / 255.0; vLit = aLight;', 'vEm = aData.y / 255.0; vLit = vec4(uHandLight, 1., 1.);');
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
  uniforms.uTiles.value = buildTileArray();
  mats.opaque = patch(new THREE.MeshLambertMaterial(), {});
  mats.glass = patch(new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false }), {});
  mats.water = patch(new THREE.MeshLambertMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false }), { WATER: '' });
  mats.cubes = patch(new THREE.MeshLambertMaterial(), { CUBES: '' });
  mats.ghost = patch(new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false }), { CUBES: '' });
  mats.ghostDepth = patch(new THREE.MeshLambertMaterial({ transparent: true, colorWrite: false }), { CUBES: '' });
  mats.hand = new THREE.MeshLambertMaterial({ transparent: true }); mats.hand.userData.lightOverride = { value: new THREE.Vector2(1, 0) }; patch(mats.hand, {});
  mats.icon = new THREE.MeshLambertMaterial({ transparent: true }); mats.icon.userData.lightOverride = { value: new THREE.Vector2(1, 0) }; patch(mats.icon, {});
}
