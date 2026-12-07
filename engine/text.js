// engine/text.js: animated text drawn by the GPU.
// Each text object rasterises its glyphs once into a canvas atlas and draws one
// instanced quad per glyph, so every letter can move, turn, scale, fade and blur
// on its own. Positions are in design pixels (see view.js) and the mesh renders
// with view.cam; with { world: unitsPerPx } it becomes a flat object in a 3-D
// scene instead (x right, y up, facing +z).
//
//   const t = ctx.text('Small steps', { size: 140, font: 'serif', x: 960, y: 540, align: 'center' });
//   layer.add(t.mesh);                // a THREE.Scene drawn with view.cam
//   update(s) { t.show(s.k(0, 0, 1.2), { style: 'rise', by: 'char', stagger: .6 }); }
import * as THREE from 'three';
import { clamp, ease, rng } from './math.js';

export const FONTS = {
  sans: '"Geist"',
  mono: '"Geist Mono"',
  serif: '"Newsreader"',
};
// Script fallbacks: anything the bundled fonts lack (CJK, Arabic, emoji, ...)
const FALLBACK = '"PingFang SC","Hiragino Sans","Noto Sans CJK SC","Microsoft YaHei","Noto Sans",system-ui,sans-serif';

const CJK = /[⺀-鿿가-힯豈-﫿＀-￯　-〿]/;

export function fontString({ font = 'sans', weight = 400, italic = false }, px) {
  const fam = FONTS[font] ?? (font.includes('"') ? font : `"${font}"`);
  return `${italic ? 'italic ' : ''}${weight} ${px}px ${fam},${FALLBACK}`;
}

const VERT = /* glsl */ `
in vec4 aRect;   // cell: x, y (top-left, design px, relative to origin), w, h
in vec4 aUv;     // atlas uv: u0, v0, u1, v1
in vec4 aXf;     // dx, dy (px), scale, rotation (rad)
in vec4 aFx;     // alpha, blur (px), z (px, toward the viewer), unused
in vec3 aTint;
uniform vec2 uOrigin; uniform float uWorld, uPxScale;
out vec2 vUv; out vec4 vCell; out float vAlpha, vBlurUv; out vec3 vTint; out vec2 vBlurDir;
void main(){
  float grow = aFx.y * 1.5;                       // room for the blur halo
  vec2 corner = position.xy;                      // 0..1
  vec2 c = aRect.xy + aRect.zw * .5;              // glyph centre
  vec2 half_ = aRect.zw * .5 + grow;
  vec2 lp = (corner * 2. - 1.) * half_;
  float s = sin(aXf.w), co = cos(aXf.w);
  lp = mat2(co, s, -s, co) * lp * aXf.z;
  vec2 p = uOrigin + c + aXf.xy + lp;
  vec2 uvGrow = grow / aRect.zw * (aUv.zw - aUv.xy);
  vUv = mix(aUv.xy - uvGrow, aUv.zw + uvGrow, corner);
  vCell = vec4(min(aUv.xy, aUv.zw), max(aUv.xy, aUv.zw));
  vAlpha = aFx.x; vTint = aTint;
  vBlurUv = aFx.y / aRect.z * abs(aUv.z - aUv.x);
  vBlurDir = vec2(1., abs((aUv.w - aUv.y) / (aUv.z - aUv.x)) * aRect.z / aRect.w);
  vec3 pos = uWorld > 0. ? vec3(p.x * uWorld, -p.y * uWorld, aFx.z * uWorld) : vec3(p, aFx.z);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.);
}`;

const FRAG = /* glsl */ `
uniform sampler2D tAtlas; uniform vec3 uColor; uniform float uOpacity, uIntensity; uniform vec2 uAtlas;
in vec2 vUv; in vec4 vCell; in float vAlpha, vBlurUv; in vec3 vTint; in vec2 vBlurDir;
out vec4 fragColor;
float lod = 0.;
float tap(vec2 uv){ return all(greaterThanEqual(uv, vCell.xy)) && all(lessThanEqual(uv, vCell.zw)) ? textureLod(tAtlas, uv, lod).a : 0.; }
void main(){
  float a;
  if(vBlurUv < 1e-4) a = texture(tAtlas, vUv).a * float(all(greaterThanEqual(vUv, vCell.xy)) && all(lessThanEqual(vUv, vCell.zw)));
  else {
    // big blurs read smoother mip levels so 12 taps don't look blocky
    lod = max(0., log2(vBlurUv * uAtlas.x / 3.));
    a = tap(vUv) * .2; float w = .2;
    for(int i = 0; i < 12; i++){
      float ang = float(i) * 2.39996; float r = sqrt((float(i) + .5) / 12.);
      vec2 o = vec2(cos(ang), sin(ang)) * r * vBlurUv * vBlurDir;
      a += tap(vUv + o); w += 1.;
    }
    a /= w;
  }
  a *= vAlpha * uOpacity;
  if(a < .002) discard;
  fragColor = vec4(uColor * vTint * uIntensity * a, a);   // premultiplied
}`;

let QUAD = null;
function quad() {
  if (QUAD) return QUAD;
  QUAD = new THREE.InstancedBufferGeometry();
  QUAD.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3));
  QUAD.setIndex([0, 1, 2, 0, 2, 3]);
  return QUAD;
}

/**
 * The text system. One per deck; scenes get `ctx.text(str, opts)`.
 * pxScale() returns device pixels per design pixel (changes on resize).
 */
export function createTextSystem(pxScale) {
  const live = new Set();
  const sys = (str, opts) => {
    const t = makeText(str, opts, pxScale, live);
    live.add(t);
    return t;
  };
  /** re-raster texts whose resolution is now too low or far too high */
  sys.resize = () => {
    for (const t of live) t._checkRes();
  };
  sys.live = live;
  return sys;
}

/**
 * opts:
 *  font: 'sans' | 'serif' | 'mono' | a CSS family     weight: 100..900   italic
 *  size: px (design)        color: css colour or [r,g,b] (0..1)     intensity: multiplier (HDR glow in 3-D)
 *  x, y: origin (design px) align: 'left' | 'center' | 'right'
 *  anchor: 'top' | 'middle' | 'baseline' | 'bottom'   (vertical meaning of y; default 'baseline' for the first line)
 *  maxWidth: wrap width (px)  lineHeight: multiple of size (1.15)   letterSpacing: em (0)
 *  world: units per px -> 3-D mode (mesh lives in a perspective scene)
 *  linear: true -> colour given in sRGB is converted to linear (for HDR/3-D scenes that get post())
 *  opacity: overall alpha (1)  depthTest: (false)  renderOrder
 */
function makeText(str, opts = {}, pxScale, live) {
  const o = {
    font: 'sans', weight: 400, italic: false, size: 64, color: '#ffffff', intensity: 1, x: 0, y: 0,
    align: 'left', anchor: 'baseline', maxWidth: Infinity, lineHeight: 1.15, letterSpacing: 0,
    world: 0, linear: false, opacity: 1, depthTest: false, renderOrder: 0, ...opts,
  };

  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      tAtlas: { value: null },
      uColor: { value: new THREE.Color() },
      uOpacity: { value: o.opacity },
      uIntensity: { value: o.intensity },
      uOrigin: { value: new THREE.Vector2(o.x, o.y) },
      uWorld: { value: o.world },
      uPxScale: { value: 1 },
      uAtlas: { value: new THREE.Vector2(1, 1) },
    },
    transparent: true,
    depthTest: o.depthTest,
    depthWrite: false,
    premultipliedAlpha: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    side: THREE.DoubleSide,
  });
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad().index;
  geo.setAttribute('position', quad().getAttribute('position'));
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = o.renderOrder;

  let atlas = null; // { canvas, texture, res }
  const t = {
    mesh,
    material,
    opts: o,
    /** every visible glyph: { ch, i, word, line, x, y, w, h, cx, cy, dx, dy, scale, rot, alpha, blur, z, tint:[r,g,b] } */
    glyphs: [],
    lines: [],
    width: 0,
    height: 0,
    /** ink box relative to the origin; rect() gives it in scene coordinates */
    box: { x: 0, y: 0, w: 0, h: 0 },
    rect() { return { x: t.x + t.box.x, y: t.y + t.box.y, w: t.box.w, h: t.box.h }; },
    text: str,
    get x() { return material.uniforms.uOrigin.value.x; },
    set x(v) { material.uniforms.uOrigin.value.x = v; },
    get y() { return material.uniforms.uOrigin.value.y; },
    set y(v) { material.uniforms.uOrigin.value.y = v; },
    get opacity() { return material.uniforms.uOpacity.value; },
    set opacity(v) { material.uniforms.uOpacity.value = v; },
    get intensity() { return material.uniforms.uIntensity.value; },
    set intensity(v) { material.uniforms.uIntensity.value = v; },
    /** css colour (sRGB) or raw [r, g, b]. With opts.linear the css colour is converted to linear light. */
    setColor(c) {
      const col = material.uniforms.uColor.value;
      if (Array.isArray(c)) {
        col.r = c[0]; col.g = c[1]; col.b = c[2];
      } else {
        const tmp = new THREE.Color(c); // three stores linear internally
        if (o.linear) col.copy(tmp);
        else {
          const v = {};
          tmp.getRGB(v, THREE.SRGBColorSpace);
          col.r = v.r; col.g = v.g; col.b = v.b;
        }
      }
      return t;
    },
    /** Replace the string (re-layout and re-raster). Glyph animation state resets. */
    set(s) {
      t.text = s;
      build();
      return t;
    },
    /** Write glyph state to the GPU. show()/reset() call this for you. */
    commit() {
      const n = t.glyphs.length;
      const xf = geo.getAttribute('aXf'), fx = geo.getAttribute('aFx'), tint = geo.getAttribute('aTint');
      for (let i = 0; i < n; i++) {
        const g = t.glyphs[i];
        xf.array.set([g.dx, g.dy, g.scale, g.rot], i * 4);
        fx.array.set([g.alpha, g.blur, g.z, 0], i * 4);
        tint.array.set(g.tint, i * 3);
      }
      xf.needsUpdate = fx.needsUpdate = tint.needsUpdate = true;
      return t;
    },
    /** Put every glyph back to rest (fully visible). */
    reset(alpha = 1) {
      for (const g of t.glyphs) Object.assign(g, { dx: 0, dy: 0, scale: 1, rot: 0, alpha, blur: 0, z: 0 });
      return t.commit();
    },
    /**
     * Animate the text in (p 0 -> 1) or out (p 1 -> 0).
     * style: 'rise' | 'fade' | 'blur' | 'spiral' | 'type' | 'scatter' | 'pop' | 'drop' | 'wave' | 'slide' | 'flip' | 'focus'
     * by: 'char' | 'word' | 'line' | 'all'     stagger: 0..0.95 (share of the time spent staggering)
     * order: 'forward' | 'reverse' | 'center' | 'random'
     * amount: style strength (1).   seed: for 'random' order and 'scatter'
     */
    show(p, { style = 'rise', by = 'char', stagger: st = 0.5, order = 'forward', amount = 1, seed = 7, ease: ez } = {}) {
      const units = unitIndex(by);
      const n = units.count;
      const r = rng(seed);
      const perm = order === 'random' ? shuffle(n, r) : null;
      const size = o.size;
      for (const g of t.glyphs) {
        let u = units.of(g);
        if (order === 'reverse') u = n - 1 - u;
        else if (order === 'center') u = Math.round(Math.abs(u - (n - 1) / 2) * 2);
        else if (perm) u = perm[u];
        const start = n > 1 ? (u / (n - 1)) * st : 0;
        const lp = clamp((p - start) / (1 - st || 1));
        const e = (ez || ease.out3)(lp);
        const q = 1 - e;
        const h = hashGlyph(g.i, seed);
        let dx = 0, dy = 0, sc = 1, rot = 0, al = e, bl = 0, z = 0;
        switch (style) {
          case 'fade': break;
          case 'rise': dy = q * size * 0.45 * amount; bl = q * size * 0.08; break;
          case 'drop': dy = -(1 - ease.spring(lp)) * size * 0.6 * amount; al = clamp(lp * 3); break;
          case 'blur': bl = q * size * 0.35 * amount; sc = 1 + q * 0.12 * amount; break;
          case 'focus': bl = q * size * 0.5 * amount; sc = 1 + q * 0.6 * amount; al = clamp(e * 1.4); break;
          case 'spiral': {
            const a = (h - 0.5) * 2 + q * 2.4 * amount;
            const rad = q * size * 1.4 * amount;
            dx = Math.cos(a * 3) * rad; dy = Math.sin(a * 3) * rad; rot = q * (h - 0.5) * 3 * amount; bl = q * size * 0.3; sc = 1 + q * 0.5;
            break;
          }
          case 'scatter': {
            const a = h * Math.PI * 2;
            dx = Math.cos(a) * q * size * 2.2 * amount; dy = Math.sin(a) * q * size * 1.4 * amount; rot = (hashGlyph(g.i, seed + 1) - 0.5) * 2 * q * amount; bl = q * size * 0.15;
            break;
          }
          case 'pop': sc = Math.max(0, ease.outBack(lp, 2.2)); al = clamp(lp * 4); break;
          case 'type': al = lp > 0 ? 1 : 0; break;
          case 'wave': dy = Math.sin(q * Math.PI) * -size * 0.35 * amount; al = clamp(lp * 2.5); break;
          case 'slide': dx = -q * size * 0.8 * amount; bl = q * size * 0.12; break;
          case 'flip': sc = Math.max(0.001, Math.cos((q * Math.PI) / 2)); dy = q * size * 0.2; break;
          default: break;
        }
        g.dx = dx; g.dy = dy; g.scale = sc; g.rot = rot; g.alpha = al; g.blur = bl; g.z = z;
      }
      return t.commit();
    },
    /** custom per-glyph animation: t.each((g, i, n) => { g.dy = ...; g.alpha = ... }) */
    each(fn) {
      t.glyphs.forEach((g, i) => fn(g, i, t.glyphs.length));
      return t.commit();
    },
    dispose() {
      live.delete(t);
      geo.dispose();
      material.dispose();
      atlas?.texture.dispose();
    },
    _checkRes() {
      if (!atlas) return;
      const want = rasterScale();
      if (want > atlas.res * 1.2 || want < atlas.res * 0.6) build(true);
    },
  };
  t.setColor(o.color);

  function rasterScale() {
    // device px per design px, clamped so huge titles don't blow the atlas
    return clamp(pxScale(), 0.25, 3) * (o.world ? 1.5 : 1);
  }

  function unitIndex(by) {
    if (by === 'word') return { count: t._words, of: (g) => g.word };
    if (by === 'line') return { count: t.lines.length, of: (g) => g.line };
    if (by === 'all') return { count: 1, of: () => 0 };
    return { count: t.glyphs.length, of: (g) => g.i };
  }

  function build(keepState = false) {
    const prev = keepState ? t.glyphs : null;
    const res = rasterScale();
    const px = o.size * res;
    const font = fontString(o, px);
    const mc = document.createElement('canvas').getContext('2d');
    mc.font = font;
    const ls = o.letterSpacing * px;
    const measure = (s) => mc.measureText(s).width + ls * [...s].length;
    const m = mc.measureText('Hgjy国');
    const ascent = (m.fontBoundingBoxAscent ?? m.actualBoundingBoxAscent ?? px * 0.8);
    const descent = (m.fontBoundingBoxDescent ?? m.actualBoundingBoxDescent ?? px * 0.25);

    // ---- line breaking (design px) on spaces, and between CJK characters
    const maxW = o.maxWidth * res;
    const lines = [];
    for (const para of String(t.text).split('\n')) {
      const tokens = para.match(/[⺀-鿿가-힯豈-﫿＀-￯　-〿]|[^\s⺀-鿿가-힯豈-﫿＀-￯　-〿]+|\s+/g) || [''];
      let line = '';
      for (const tok of tokens) {
        const tryLine = line + tok;
        if (line.trim() && measure(tryLine.trimEnd()) > maxW && !/^\s+$/.test(tok)) {
          lines.push(line.trimEnd());
          line = tok.trimStart();
        } else line = tryLine;
      }
      lines.push(line.trimEnd());
    }

    // ---- glyph layout
    const lh = o.size * o.lineHeight;
    const glyphs = [];
    let word = 0, maxLineW = 0;
    const lineInfo = [];
    lines.forEach((ln, li) => {
      const chars = Array.from(ln);
      const lw = measure(ln) / res;
      maxLineW = Math.max(maxLineW, lw);
      const x0 = o.align === 'center' ? -lw / 2 : o.align === 'right' ? -lw : 0;
      lineInfo.push({ text: ln, width: lw, x: x0, y: li * lh });
      let prefix = '';
      let inWord = false;
      chars.forEach((ch) => {
        const xa = measure(prefix) / res;
        prefix += ch;
        const space = /\s/.test(ch);
        if (space) { if (inWord) word++; inWord = false; return; }
        if (CJK.test(ch)) { if (inWord) word++; inWord = false; }
        const adv = (mc.measureText(ch).width) / res;
        glyphs.push({ ch, i: glyphs.length, word, line: li, x: x0 + xa, y: li * lh, w: adv });
        if (CJK.test(ch)) word++;
        else inWord = true;
      });
      if (inWord) word++;
    });
    t._words = Math.max(1, word);
    t.lines = lineInfo;
    t.width = maxLineW;
    t.height = lines.length ? (lines.length - 1) * lh + o.size : 0;

    // vertical anchor: y=0 at the first baseline by default
    const asc = ascent / res, desc = descent / res;
    const lastBase = (lines.length - 1) * lh;
    const yShift = { baseline: 0, top: asc, middle: (asc - lastBase - desc) / 2, bottom: -(lastBase + desc) }[o.anchor] ?? 0;
    for (const g of glyphs) g.y += yShift;
    for (const l of lineInfo) l.y += yShift;
    const bx = o.align === 'center' ? -maxLineW / 2 : o.align === 'right' ? -maxLineW : 0;
    // relative to the origin; add t.x / t.y for scene coordinates (see t.rect())
    t.box = { x: bx, y: yShift - asc, w: maxLineW, h: lastBase + asc + desc };

    // ---- atlas: one cell per distinct character
    const pad = Math.ceil(px * 0.3);
    const cellH = Math.ceil(ascent + descent) + pad * 2;
    const uniq = [...new Set(glyphs.map((g) => g.ch))];
    const widths = uniq.map((ch) => Math.ceil(mc.measureText(ch).width) + pad * 2);
    const maxTex = 4096;
    let aw = Math.min(maxTex, Math.max(64, nextPow2(Math.sqrt(widths.reduce((a, b) => a + b, 0) * cellH) * 1.2)));
    aw = Math.max(aw, Math.min(maxTex, nextPow2(Math.max(...widths, 1))));
    const cells = new Map();
    let cx = 0, cy = 0;
    uniq.forEach((ch, k) => {
      if (cx + widths[k] > aw) { cx = 0; cy += cellH; }
      cells.set(ch, { x: cx, y: cy, w: widths[k] });
      cx += widths[k];
    });
    const ah = Math.min(maxTex, nextPow2(cy + cellH));
    const canvas = document.createElement('canvas');
    canvas.width = aw;
    canvas.height = ah;
    const c2 = canvas.getContext('2d');
    c2.font = font;
    c2.fillStyle = '#fff';
    c2.textBaseline = 'alphabetic';
    for (const [ch, c] of cells) c2.fillText(ch, c.x + pad, c.y + pad + ascent);

    if (atlas) atlas.texture.dispose();
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.NoColorSpace;
    texture.premultiplyAlpha = false;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = 4;
    texture.flipY = false;
    texture.needsUpdate = true;
    atlas = { canvas, texture, res };
    material.uniforms.tAtlas.value = texture;
    material.uniforms.uAtlas.value.set(aw, ah);

    // ---- instance attributes
    const n = glyphs.length;
    const rect = new Float32Array(n * 4), uv = new Float32Array(n * 4);
    const padD = pad / res, cellHD = cellH / res;
    glyphs.forEach((g, i) => {
      const c = cells.get(g.ch);
      const wD = c.w / res;
      rect.set([g.x - padD, g.y - ascent / res - padD, wD, cellHD], i * 4);
      uv.set([c.x / aw, c.y / ah, (c.x + c.w) / aw, (c.y + cellH) / ah], i * 4);
      g.cx = g.x + g.w / 2;
      g.cy = g.y - o.size * 0.35;
      g.h = o.size;
      const old = prev && prev[i] && prev[i].ch === g.ch ? prev[i] : null;
      Object.assign(g, { dx: 0, dy: 0, scale: 1, rot: 0, alpha: 1, blur: 0, z: 0, tint: [1, 1, 1] }, old ? pick(old) : {});
    });
    for (const name of ['aRect', 'aUv', 'aXf', 'aFx', 'aTint']) geo.deleteAttribute(name);
    geo.setAttribute('aRect', new THREE.InstancedBufferAttribute(rect, 4));
    geo.setAttribute('aUv', new THREE.InstancedBufferAttribute(uv, 4));
    geo.setAttribute('aXf', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aFx', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.instanceCount = n;
    // three.js caches the drawable instance count from the first attributes it
    // bound; without this a longer string after set() loses its last glyphs.
    geo._maxInstanceCount = undefined;
    t.glyphs = glyphs;
    t.commit();
  }

  build();
  return t;
}

const pick = (g) => ({ dx: g.dx, dy: g.dy, scale: g.scale, rot: g.rot, alpha: g.alpha, blur: g.blur, z: g.z, tint: g.tint });
const nextPow2 = (x) => 2 ** Math.ceil(Math.log2(Math.max(1, x)));
const hashGlyph = (i, seed) => {
  const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
function shuffle(n, r) {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = r.int(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
