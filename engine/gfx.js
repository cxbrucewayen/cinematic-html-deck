// engine/gfx.js: the graphics layer on top of three.js.
// Render targets with automatic resize and ownership, one-call full-screen
// shader passes, bloom + tone mapping ("post"), blur, copy, and the final
// output to the screen with dithering.
//
// Colour convention: 3-D worlds render in LINEAR light into half-float targets.
// A scene's render(target) must leave a DISPLAY-READY (sRGB) image in its
// target. post() does that conversion (tone map + sRGB); for pure 2-D scenes
// drawn with sRGB colours, nothing needs converting.
import * as THREE from 'three';
import { GLSL } from './glsl.js';

const VERT = /* glsl */ `
in vec3 position; out vec2 vUv;
void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;

export const FRAG_HEAD = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;
in vec2 vUv; out vec4 fragColor; uniform vec2 uRes; uniform float uTime;
`;

export function createGfx(canvas, { preserve = false } = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: preserve,
  });
  if (!renderer.capabilities.isWebGL2) throw new Error('WebGL2 is required');
  renderer.autoClear = false;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setPixelRatio(1);
  // A shader that fails to compile throws, so the deck can blame the scene that
  // owns it and show the compiler's message (with line numbers) on screen.
  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    const log = (sh, kind) => {
      const info = gl.getShaderInfoLog(sh) || '';
      if (!info.trim()) return '';
      const src = gl.getShaderSource(sh).split('\n');
      const lines = [...info.matchAll(/ERROR: \d+:(\d+)/g)].map((m) => +m[1]);
      const ctx = [...new Set(lines)].slice(0, 3).map((n) => `  ${n}: ${(src[n - 1] || '').trim().slice(0, 160)}`).join('\n');
      return `${kind} shader: ${info.trim()}\n${ctx}`;
    };
    throw new Error(`Shader compile error\n${log(fs, 'fragment')}${log(vs, 'vertex')}`.trim());
  };

  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  tri.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  const passCam = new THREE.Camera();

  const targets = new Set();
  const gfx = {
    THREE,
    renderer,
    gl: renderer.getContext(),
    canvas,
    /** drawing-buffer size in pixels */
    width: 2,
    height: 2,
    aspect: 16 / 9,
    /** adaptive quality factor (1, .84, .7, .58) applied to the buffer size */
    quality: 1,
    /** time in seconds, updated by the deck */
    time: 0,
    /** set by the deck while a scene is being created, so targets know their owner */
    owner: null,

    /**
     * Make a render target. Sizes follow the canvas unless w/h are given.
     * opts: scale (relative to the canvas, default 1), w, h (fixed size),
     *       type ('half' default | 'float' | 'byte'), depth (default true),
     *       samples (MSAA, e.g. 4), filter ('linear' | 'nearest'),
     *       wrap ('clamp' | 'repeat' | 'mirror'), mips (default false).
     */
    target(opts = {}) {
      const o = { scale: 1, type: 'half', depth: true, samples: 0, filter: 'linear', wrap: 'clamp', mips: false, ...opts };
      const fixed = o.w != null && o.h != null;
      const [w, h] = fixed ? [o.w, o.h] : size(o.scale);
      const filter = o.filter === 'nearest' ? THREE.NearestFilter : THREE.LinearFilter;
      const wrap = { clamp: THREE.ClampToEdgeWrapping, repeat: THREE.RepeatWrapping, mirror: THREE.MirroredRepeatWrapping }[o.wrap];
      const t = new THREE.WebGLRenderTarget(w, h, {
        type: { half: THREE.HalfFloatType, float: THREE.FloatType, byte: THREE.UnsignedByteType }[o.type],
        format: THREE.RGBAFormat,
        depthBuffer: o.depth,
        stencilBuffer: false,
        samples: o.samples,
        minFilter: o.mips ? THREE.LinearMipmapLinearFilter : filter,
        magFilter: filter,
        wrapS: wrap,
        wrapT: wrap,
        generateMipmaps: o.mips,
      });
      t._o = o;
      t._fixed = fixed;
      t._owner = gfx.owner;
      t._parked = false;
      targets.add(t);
      return t;
    },

    /** Free a target you no longer need. */
    release(t) {
      targets.delete(t);
      t.dispose();
    },

    /** Shrink (park) or restore every target owned by `owner`. Called by the deck. */
    park(owner, parked) {
      for (const t of targets) {
        if (t._owner !== owner || t._parked === parked) continue;
        t._parked = parked;
        if (parked) t.setSize(2, 2);
        else if (t._fixed) t.setSize(t._o.w, t._o.h);
        else t.setSize(...size(t._o.scale));
      }
    },

    /** Resize the drawing buffer and every non-fixed target. Called by the deck. */
    resize(bufW, bufH) {
      gfx.width = Math.max(2, Math.round(bufW));
      gfx.height = Math.max(2, Math.round(bufH));
      gfx.aspect = gfx.width / gfx.height;
      renderer.setSize(gfx.width, gfx.height, false);
      for (const t of targets) if (!t._fixed && !t._parked) t.setSize(...size(t._o.scale));
    },

    /**
     * A full-screen shader pass.
     * frag: GLSL ES 3.00 body. Available: vUv (0..1), uRes (target size in px),
     *       uTime, output `fragColor`. Prepend GLSL.noise etc. as needed.
     * uniforms: plain values ({ uK: 0, tA: null, uC: new THREE.Vector2() }) are
     *       wrapped automatically. Render targets are turned into their textures.
     * Returns { u (uniforms), set(obj), render(target = screen, clear = true), material, dispose }.
     */
    pass(frag, uniforms = {}, { blending = 'none', defines = {}, transparent = false } = {}) {
      const u = { uRes: { value: new THREE.Vector2() }, uTime: { value: 0 } };
      for (const [k, v] of Object.entries(uniforms)) u[k] = wrapUniform(v);
      const defs = Object.entries(defines).map(([k, v]) => `#define ${k} ${v}\n`).join('');
      const material = new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: VERT,
        fragmentShader: FRAG_HEAD + defs + frag,
        uniforms: u,
        depthTest: false,
        depthWrite: false,
        transparent: transparent || blending !== 'none',
        blending: blendMode(blending),
        premultipliedAlpha: true,
      });
      const mesh = new THREE.Mesh(tri, material);
      mesh.frustumCulled = false;
      const scene = new THREE.Scene();
      scene.add(mesh);
      const p = {
        u,
        material,
        set(obj) {
          for (const [k, v] of Object.entries(obj)) {
            if (!u[k]) u[k] = { value: null };
            u[k].value = v && v.isWebGLRenderTarget ? v.texture : v;
          }
          return p;
        },
        render(target = null, clear = true) {
          for (const k in u) if (u[k].value && u[k].value.isWebGLRenderTarget) u[k].value = u[k].value.texture;
          u.uTime.value = gfx.time;
          if (target) u.uRes.value.set(target.width, target.height);
          else u.uRes.value.set(gfx.width, gfx.height);
          renderer.setRenderTarget(target);
          if (clear && blending === 'none') renderer.clear(true, false, false);
          renderer.render(scene, passCam);
          return p;
        },
        dispose() {
          material.dispose();
        },
      };
      return p;
    },

    /** Render a three.js scene with a camera into a target (null = screen). */
    draw(scene, camera, target = null, { clear = true, color = 0x000000, alpha = 1 } = {}) {
      renderer.setRenderTarget(target);
      if (clear) {
        renderer.setClearColor(color, alpha);
        renderer.clear(true, true, false);
      }
      renderer.render(scene, camera);
    },

    /** Clear a target to a colour. */
    clear(target, color = 0x000000, alpha = 1) {
      renderer.setRenderTarget(target);
      renderer.setClearColor(color, alpha);
      renderer.clear(true, true, false);
    },

    copy(src, dst) {
      copyPass.set({ tA: src }).render(dst);
    },

    /** Separable Gaussian blur; radius in pixels of dst. */
    blur(src, dst, radius = 8) {
      let tmp = blurTemps.get(dst);
      if (!tmp || tmp.width !== dst.width || tmp.height !== dst.height) {
        tmp?.dispose();
        tmp = new THREE.WebGLRenderTarget(dst.width, dst.height, { type: THREE.HalfFloatType, depthBuffer: false });
        blurTemps.set(dst, tmp);
      }
      blurPass.set({ tA: src, uDir: new THREE.Vector2(radius / 6 / src.width, 0) }).render(tmp);
      blurPass.set({ tA: tmp, uDir: new THREE.Vector2(0, radius / 6 / dst.height) }).render(dst);
    },

    post: null, // assigned below
    present: null, // assigned below
  };

  function size(scale) {
    return [Math.max(2, Math.round(gfx.width * scale)), Math.max(2, Math.round(gfx.height * scale))];
  }

  const copyPass = gfx.pass('uniform sampler2D tA; void main(){ fragColor = texture(tA, vUv); }', { tA: null });
  const blurPass = gfx.pass(
    `uniform sampler2D tA; uniform vec2 uDir;
     void main(){ vec4 s = vec4(0.); float w = 0.;
       for(int i = -6; i <= 6; i++){ float k = exp(-float(i*i) / 18.); s += texture(tA, vUv + uDir * float(i)) * k; w += k; }
       fragColor = s / w; }`,
    { tA: null, uDir: new THREE.Vector2() },
  );
  const blurTemps = new WeakMap();

  createPost(gfx);
  return gfx;
}

function wrapUniform(v) {
  if (v && typeof v === 'object' && 'value' in v && !v.isVector2 && !v.isVector3 && !v.isVector4 && !v.isColor) return v;
  return { value: v && v.isWebGLRenderTarget ? v.texture : v };
}

function blendMode(b) {
  return { none: THREE.NoBlending, normal: THREE.NormalBlending, add: THREE.AdditiveBlending, multiply: THREE.MultiplyBlending }[b] ?? THREE.NoBlending;
}

// ---------------------------------------------------------------- post

function createPost(gfx) {
  const LEVELS = 6;
  let down = [], up = [], built = false;
  const ensure = () => {
    if (built) return;
    built = true;
    const prevOwner = gfx.owner;
    gfx.owner = 'post';
    for (let i = 0; i < LEVELS; i++) {
      down.push(gfx.target({ scale: 1 / 2 ** (i + 1), depth: false }));
      up.push(gfx.target({ scale: 1 / 2 ** (i + 1), depth: false }));
    }
    gfx.owner = prevOwner;
  };

  // 13-tap downsample: four overlapping 2x2 boxes plus a centre box (no shimmer).
  const downPass = gfx.pass(
    `uniform sampler2D tA; uniform vec2 uTexel; uniform float uFirst, uThr, uKnee;
    vec3 tap(vec2 d){ vec3 c = texture(tA, vUv + d * uTexel).rgb; c = min(max(c, 0.), vec3(256.));
      if(uFirst > .5){ float l = max(c.r, max(c.g, c.b));
        float soft = clamp(l - uThr + uKnee, 0., 2. * uKnee); soft = soft * soft / (4. * uKnee + 1e-5);
        float k = max(soft, l - uThr) / max(l, 1e-4); c *= k;
        c /= 1. + dot(c, vec3(.2126, .7152, .0722)) * .15; }
      return c; }
    void main(){
      vec3 a = tap(vec2(-2,-2)), b = tap(vec2(0,-2)), c = tap(vec2(2,-2));
      vec3 d = tap(vec2(-1,-1)), e = tap(vec2(1,-1));
      vec3 f = tap(vec2(-2,0)), g = tap(vec2(0,0)), h = tap(vec2(2,0));
      vec3 i = tap(vec2(-1,1)), j = tap(vec2(1,1));
      vec3 k = tap(vec2(-2,2)), l = tap(vec2(0,2)), m = tap(vec2(2,2));
      vec3 s = (d + e + i + j) * .125 + (a + b + f + g) * .03125 + (b + c + g + h) * .03125 + (f + g + k + l) * .03125 + (g + h + l + m) * .03125;
      fragColor = vec4(s, 1.); }`,
    { tA: null, uTexel: new THREE.Vector2(), uFirst: 0, uThr: 1, uKnee: 0.5 },
  );
  // tent upsample of the smaller level, added to this level
  const upPass = gfx.pass(
    `uniform sampler2D tSmall, tHere; uniform vec2 uTexel; uniform float uRadius;
    void main(){ vec3 s = vec3(0.);
      s += texture(tSmall, vUv + vec2(-1,-1) * uTexel).rgb + texture(tSmall, vUv + vec2(1,-1) * uTexel).rgb
         + texture(tSmall, vUv + vec2(-1, 1) * uTexel).rgb + texture(tSmall, vUv + vec2(1, 1) * uTexel).rgb;
      s += 2. * (texture(tSmall, vUv + vec2(0,-1) * uTexel).rgb + texture(tSmall, vUv + vec2(0, 1) * uTexel).rgb
         + texture(tSmall, vUv + vec2(-1,0) * uTexel).rgb + texture(tSmall, vUv + vec2(1, 0) * uTexel).rgb);
      s += 4. * texture(tSmall, vUv).rgb;
      fragColor = vec4(texture(tHere, vUv).rgb + s / 16. * uRadius, 1.); }`,
    { tSmall: null, tHere: null, uTexel: new THREE.Vector2(), uRadius: 0.85 },
  );

  const composite = gfx.pass(
    GLSL.hash + GLSL.color + /* glsl */ `
    uniform sampler2D tA, tBloom; uniform float uExposure, uBloom, uTone, uContrast, uSat, uVig, uGrain, uCA, uFade, uHalation, uBloomOn;
    uniform vec3 uLift, uGain, uFadeColor, uTint;
    vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
    vec3 agx(vec3 v){
      const mat3 M = mat3(.842479062253094, .0423282422610123, .0423756549057051, .0784335999999992, .878468636469772, .0784336, .0792237451477643, .0791661274605434, .879142973793104);
      const mat3 Mi = mat3(1.19687900512017, -.0528968517574562, -.0529716355144438, -.0980208811401368, 1.15190312990417, -.0980434501171241, -.0990297440797205, -.0989611768448433, 1.15107367264116);
      v = M * max(v, 1e-10); v = clamp(log2(v), -12.47393, 4.026069); v = (v + 12.47393) / 16.500999;
      vec3 v2 = v * v, v4 = v2 * v2;
      v = 15.5 * v4 * v2 - 40.14 * v4 * v + 31.96 * v4 - 6.868 * v2 * v + .4298 * v2 + .1191 * v - .00232;
      v = Mi * v; return pow(max(v, 0.), vec3(2.2)); }
    void main(){
      vec2 d = vUv - .5;
      vec3 c;
      if(uCA > 0.){ vec2 o = d * dot(d, d) * uCA; c = vec3(texture(tA, vUv - o).r, texture(tA, vUv).g, texture(tA, vUv + o).b); }
      else c = texture(tA, vUv).rgb;
      if(uBloomOn > .5){ vec3 b = texture(tBloom, vUv).rgb; c += b * uBloom * mix(vec3(1.), vec3(1.25, .9, .75), uHalation); }
      c *= uExposure * uTint;
      if(uTone > 1.5) c = agx(c); else if(uTone > .5) c = aces(c); else c = clamp(c, 0., 1.);
      c = toSrgb(c);
      c = (c - .5) * uContrast + .5;
      float l = luma(c); c = mix(vec3(l), c, uSat);
      c = c * uGain + uLift * (1. - c);
      c *= mix(1., smoothstep(1.15, .25, length(d * vec2(1.15, 1.))), uVig);
      c = mix(c, uFadeColor, uFade);
      float n = hash12(gl_FragCoord.xy + fract(uTime * 7.13) * 917.) - .5;
      c += n * uGrain * (1. - .6 * luma(c));
      fragColor = vec4(clamp(c, 0., 1.), 1.); }`,
    {
      tA: null, tBloom: null, uExposure: 1, uBloom: 0, uBloomOn: 0, uTone: 1, uContrast: 1, uSat: 1, uVig: 0, uGrain: 0, uCA: 0,
      uFade: 0, uHalation: 0, uLift: new THREE.Vector3(), uGain: new THREE.Vector3(1, 1, 1), uFadeColor: new THREE.Vector3(), uTint: new THREE.Vector3(1, 1, 1),
    },
  );

  const setV3 = (v, x, def) => {
    if (x == null) return v.set(def, def, def);
    if (Array.isArray(x)) return v.set(x[0], x[1], x[2]);
    if (typeof x === 'string') {
      const c = new THREE.Color(x);
      return v.set(c.r, c.g, c.b);
    }
    return v.set(x, x, x);
  };

  /**
   * HDR linear src -> display-ready dst.
   * opts: exposure (1), bloom (0..2), threshold (1), knee (.5), radius (.85),
   *       tone ('agx' | 'aces' | 'none'), contrast (1), saturation (1),
   *       vignette (0..1), grain (0..0.1), ca (chromatic aberration, 0..0.05),
   *       halation (0..1, warm bloom), lift / gain ([r,g,b] or number),
   *       tint ([r,g,b] multiplier in linear), fade (0..1) + fadeColor.
   */
  gfx.post = (src, dst, opts = {}) => {
    const o = { exposure: 1, bloom: 0, threshold: 1, knee: 0.5, radius: 0.85, tone: 'agx', contrast: 1, saturation: 1, vignette: 0, grain: 0, ca: 0, halation: 0, fade: 0, ...opts };
    const u = composite.u;
    if (o.bloom > 0) {
      ensure();
      let s = src;
      for (let i = 0; i < LEVELS; i++) {
        downPass.set({ tA: s, uFirst: i === 0 ? 1 : 0, uThr: o.threshold, uKnee: o.knee });
        downPass.u.uTexel.value.set(1 / s.width, 1 / s.height);
        downPass.render(down[i]);
        s = down[i];
      }
      gfx.copy(down[LEVELS - 1], up[LEVELS - 1]);
      for (let i = LEVELS - 2; i >= 0; i--) {
        upPass.set({ tSmall: up[i + 1], tHere: down[i], uRadius: o.radius });
        upPass.u.uTexel.value.set(1 / up[i + 1].width, 1 / up[i + 1].height);
        upPass.render(up[i]);
      }
      u.tBloom.value = up[0].texture;
      u.uBloomOn.value = 1;
      u.uBloom.value = o.bloom / LEVELS * 1.6;
    } else u.uBloomOn.value = 0;
    u.tA.value = src.texture;
    u.uExposure.value = o.exposure;
    u.uTone.value = o.tone === 'agx' ? 2 : o.tone === 'aces' ? 1 : 0;
    u.uContrast.value = o.contrast;
    u.uSat.value = o.saturation;
    u.uVig.value = o.vignette;
    u.uGrain.value = o.grain;
    u.uCA.value = o.ca;
    u.uHalation.value = o.halation;
    u.uFade.value = o.fade;
    setV3(u.uLift.value, o.lift, 0);
    setV3(u.uGain.value, o.gain, 1);
    setV3(u.uTint.value, o.tint, 1);
    setV3(u.uFadeColor.value, o.fadeColor, 0);
    composite.render(dst);
  };

  // final output: black-out fade and triangular dither (kills banding in dark gradients)
  const presentPass = gfx.pass(
    GLSL.hash + `uniform sampler2D tA; uniform float uBlack;
    void main(){ vec3 c = texture(tA, vUv).rgb * (1. - uBlack);
      float n = (hash12(gl_FragCoord.xy) + hash12(gl_FragCoord.xy + 71.3) - 1.) / 255.;
      c += n * step(c, vec3(.999)); fragColor = vec4(c, 1.); }`,
    { tA: null, uBlack: 0 },
  );
  gfx.present = (src, black = 0) => {
    presentPass.set({ tA: src, uBlack: black }).render(null);
  };
}
