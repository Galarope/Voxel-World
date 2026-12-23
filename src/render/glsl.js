// Fonctions GLSL partagées : le même ciel sert au dôme, à la brume, aux reflets de l'eau et aux flaques.
export const NOISE = /* glsl */`
float h13(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h12(i), h12(i + vec2(1., 0.)), f.x), mix(h12(i + vec2(0., 1.)), h12(i + 1.), f.x), f.y); }`;

export const SKY = /* glsl */`
uniform vec3 uSkyTop, uSkyHor, uSkySun; uniform vec4 uSkyK; // K : crépuscule, grisaille, nuit, nuit rouge
vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
/** Couleur du ciel sans astres, en lumière linéaire */
vec3 skyColor(vec3 v) {
  float y = max(v.y, 0.), s = max(dot(v, uSkySun), 0.), clear = 1. - uSkyK.y;
  vec3 c = mix(uSkyHor, uSkyTop, 1. - pow(1. - y, 2.5));
  float k = uSkyK.x * clear * (1. - uSkyK.w);
  if (k > .001) { // lever et coucher : or à l'horizon, puis corail, rose et mauve ; ceinture rosée à l'opposé
    vec2 h = normalize(v.xz + 1e-4), hs = normalize(uSkySun.xz + 1e-4); float side = .5 + .5 * dot(h, hs), w = side * side;
    vec3 g = mix(vec3(1., .70, .30), vec3(1., .42, .33), smoothstep(.0, .13, y)); g = mix(g, vec3(.86, .40, .56), smoothstep(.1, .3, y)); g = mix(g, vec3(.44, .36, .70), smoothstep(.26, .62, y));
    c = mix(c, g, k * w * (1. - smoothstep(.35, .95, y)) * .92);
    c = mix(c, vec3(.88, .58, .68), k * (1. - side) * (1. - side) * smoothstep(0., .1, y) * (1. - smoothstep(.12, .38, y)) * .5);
  }
  c = lin(c);
  c += vec3(1., .55, .22) * k * pow(s, 7.) * (1. - y) * .75 + vec3(1., .85, .6) * pow(s, 90.) * .5 * (1. - uSkyK.z) * clear;
  return c;
}`;

/** Ombres des nuages et leur reflet : carte périodique dessinée par Sky */
export const CLOUD = /* glsl */`
uniform sampler2D uCloudMap; uniform vec4 uCloudK; // décalage x, période, force des ombres, altitude
float cloudAt(vec2 p) { return texture(uCloudMap, vec2(p.x - uCloudK.x, p.y) / uCloudK.y).r; }`;
