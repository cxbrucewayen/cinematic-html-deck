// Scene 4: the closing question. A sea at first light, drawn entirely in one
// shader: the sun lifts over the horizon as the beats advance and its glow
// blooms. The question types itself out; the last beat leaves a thank-you.
// Pattern shown here: a full-screen HDR shader + post(), caret drawn as a quad.
export default {
  id: 'tomorrow',
  title: 'Tomorrow',
  transition: { type: 'ripple', dur: 1.6 },
  music: { mood: 'warm' },
  beats: [
    { dur: 2.4, notes: 'So here is my question for you.' },
    { dur: 2.0, notes: 'Pick one thing. Make it one percent better. Tomorrow.' },
    { dur: 1.5, notes: 'Thank you.' },
  ],
  create(ctx) {
    const { THREE, view, theme } = ctx;
    const sky = ctx.pass(
      ctx.GLSL.noise + ctx.GLSL.color + `
      uniform float uSun, uAspect; uniform vec3 uWarm, uCool;
      vec3 skyCol(vec2 q, vec2 sun, float disc){
        float h = q.y;
        vec3 c = mix(uWarm * .3, uCool * .05, smoothstep(-.02, .4, h));
        float d = length((q - sun) * vec2(1., 1.));
        c += uWarm * (exp(-d * 9.) * 1.2 + exp(-d * 2.6) * .25) * uSun;
        c += vec3(5.) * smoothstep(.045, .04, d) * uSun * smoothstep(-.06, .0, sun.y) * disc;
        return c;
      }
      void main(){
        vec2 q = (vUv - vec2(.5, .36)) * vec2(uAspect, 1.);
        vec2 sun = vec2(.0, mix(-.14, .1, uSun));
        vec3 c;
        if(q.y > 0.){
          c = skyCol(q, sun, 1.);
          c += uWarm * .03 * fbm(vec2(q.x * 3., q.y * 12.) + uTime * .02) * smoothstep(.3, 0., q.y);
        } else {
          // water: mirror the sky with wobbling ripples, darker with depth
          float dpt = -q.y;
          vec2 w = vec2(fbm(vec2(q.x * 6. / (dpt + .05), dpt * 30. - uTime * .5)), 0.) - .5;
          vec2 rq = vec2(q.x + w.x * .06 * (dpt + .1), -q.y + w.x * .02);
          c = skyCol(rq, sun, 0.) * .55;
          float glint = pow(max(0., 1. - abs(q.x - sun.x) / (.03 + dpt * .5)), 4.) * step(.5, vnoise(vec2(q.x * 120., dpt * 220. - uTime * 2.)));
          c += uWarm * glint * 2.2 * uSun;
          c *= exp(-dpt * 1.6);
        }
        fragColor = vec4(c, 1.);
      }`,
      { uSun: 0, uAspect: 1, uWarm: ctx.color('accent'), uCool: ctx.color('accent2') },
    );
    const hdr = ctx.target({ depth: false });

    const ui = ctx.layer();
    const q1 = ctx.text('What will you do', { font: theme.display, size: 96, x: 960, y: 300, align: 'center' });
    const q2 = ctx.text('one percent better tomorrow?', { font: theme.display, italic: true, size: 96, x: 960, y: 410, align: 'center', color: theme.ink });
    const thanks = ctx.text('THANK YOU', { font: 'mono', size: 26, x: 960, y: 530, align: 'center', color: theme.ink, letterSpacing: 0.4 });
    const caret = new THREE.Mesh(new THREE.PlaneGeometry(4, 84), new THREE.MeshBasicMaterial({ color: ctx.color('accent', 'srgb'), transparent: true }));
    ui.add(q1.mesh, q2.mesh, thanks.mesh, caret);

    return {
      update(s) {
        sky.set({ uSun: s.k(0, 0, 2.4, 'out2') * 0.55 + s.k(1, 0, 2.0, 'io2') * 0.45, uAspect: view.aspect });
        const a = s.k(0, 0.4, 2.0, 'lin'), b = s.k(1, 0, 1.6, 'lin');
        q1.show(a, { style: 'type' });
        q2.show(b, { style: 'type' });
        // caret follows the last typed glyph
        const line = b > 0 ? q2 : q1, p = b > 0 ? b : a;
        const g = line.glyphs[Math.min(line.glyphs.length - 1, Math.floor(p * line.glyphs.length))];
        if (g) caret.position.set(line.x + g.x + g.w + 6, line.y - 30, 0);
        caret.material.opacity = (Math.sin(s.t * 7) > 0 ? 0.9 : 0.15) * (1 - s.k(2, 0, 0.6)) * (a > 0 ? 1 : 0);
        thanks.show(s.k(2, 0.2, 1.5), { style: 'blur', stagger: 0.6 });
        const typed = Math.floor(a * q1.glyphs.length) + Math.floor(b * q2.glyphs.length);
        for (let i = 0; i < typed && i < 60; i++) s.cue('type', true, { id: i, seed: i % 7, gain: 0.5 });
        s.cue('bell', s.k(2, 0.2, 0.25) > 0, { degree: 0, gain: 0.6 });
        s.amb('water', 0.5);
      },
      render(target) {
        sky.render(hdr);
        ctx.post(hdr, target, { bloom: 0.9, threshold: 0.9, vignette: 0.5, grain: 0.03, tone: 'agx', exposure: 1.2 });
        ctx.draw(ui, view.cam, target, { clear: false });
      },
    };
  },
};
