// engine/glsl.js: GLSL snippets to paste in front of shader code.
// Usage: gfx.pass(GLSL.noise + GLSL.color + `void main(){ ... }`, {...})
// All snippets are GLSL ES 3.00 and have no uniforms of their own.

const hash = /* glsl */ `
float hash11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash13(vec3 p3){ p3 = fract(p3 * .1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
vec2 hash21(float p){ vec3 p3 = fract(vec3(p) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
vec3 hash33(vec3 p3){ p3 = fract(p3 * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yxx) * p3.zyx); }
`;

const noise = hash + /* glsl */ `
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y); }
float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p); vec3 u = f * f * (3. - 2. * f);
  float a = mix(mix(hash13(i), hash13(i + vec3(1,0,0)), u.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), u.x), u.y);
  float b = mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), u.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), u.x), u.y);
  return mix(a, b, u.z); }
float fbm(vec2 p){ float s = 0., a = .5; mat2 r = mat2(.8, .6, -.6, .8); for(int i = 0; i < 5; i++){ s += a * vnoise(p); p = r * p * 2.02 + 17.1; a *= .5; } return s / .96875; }
float fbm(vec3 p){ float s = 0., a = .5; for(int i = 0; i < 5; i++){ s += a * vnoise(p); p = p * 2.02 + 17.1; a *= .5; } return s / .96875; }
// gradient-free domain warp: returns a smoothly wobbling offset
vec2 warp2(vec2 p, float t){ return vec2(fbm(p + vec2(0., t)), fbm(p + vec2(5.2, 1.3 - t))) - .5; }
// cellular noise: x = distance to nearest point, y = second nearest
vec2 worley(vec2 p){ vec2 n = floor(p), f = fract(p); float d1 = 9., d2 = 9.;
  for(int j = -1; j <= 1; j++) for(int i = -1; i <= 1; i++){ vec2 g = vec2(i, j); vec2 o = hash22(n + g); float d = length(g + o - f);
    if(d < d1){ d2 = d1; d1 = d; } else if(d < d2) d2 = d; }
  return vec2(d1, d2); }
`;

const sdf = /* glsl */ `
float sdCircle(vec2 p, float r){ return length(p) - r; }
float sdBox(vec2 p, vec2 b){ vec2 d = abs(p) - b; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
float sdRoundBox(vec2 p, vec2 b, float r){ return sdBox(p, b - r) - r; }
float sdSegment(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h); }
float sdSphere(vec3 p, float r){ return length(p) - r; }
float sdBox(vec3 p, vec3 b){ vec3 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.); }
float sdRoundBox(vec3 p, vec3 b, float r){ return sdBox(p, b - r) - r; }
float sdTorus(vec3 p, vec2 t){ vec2 q = vec2(length(p.xz) - t.x, p.y); return length(q) - t.y; }
float sdCapsule(vec3 p, vec3 a, vec3 b, float r){ vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h) - r; }
float smin(float a, float b, float k){ float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }
mat2 rot2(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
`;

const color = /* glsl */ `
vec3 toLin(vec3 c){ return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
vec3 toSrgb(vec3 c){ c = max(c, 0.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
float luma(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
vec3 hue2rgb(float h){ return clamp(abs(mod(h * 6. + vec3(0, 4, 2), 6.) - 3.) - 1., 0., 1.); }
// approximate black-body color for a temperature in kelvin (1000..12000), linear
vec3 blackbody(float k){ k = clamp(k, 1000., 12000.) / 100.;
  float r = k <= 66. ? 1. : clamp(1.2929 * pow(k - 60., -.1332), 0., 1.);
  float g = k <= 66. ? clamp(.3901 * log(k) - .6318, 0., 1.) : clamp(1.1298 * pow(k - 60., -.0755), 0., 1.);
  float b = k >= 66. ? 1. : k <= 19. ? 0. : clamp(.5432 * log(k - 10.) - 1.1963, 0., 1.);
  return toLin(vec3(r, g, b)); }
// cosine palette (Inigo Quilez): a + b*cos(2pi(c*t + d))
vec3 palette(float t, vec3 a, vec3 b, vec3 c, vec3 d){ return a + b * cos(6.28318 * (c * t + d)); }
`;

export const GLSL = { hash, noise, sdf, color, all: noise + sdf + color };
