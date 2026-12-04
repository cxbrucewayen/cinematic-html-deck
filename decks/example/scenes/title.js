// Scene 1: the title. A slow beam of warm light sweeps through drifting haze;
// the title gathers out of a blur, then a thin line draws under it.
export default {
  id: 'title',
  title: 'One Percent',
  transition: 'black',
  music: { mood: 'warm' },
  beats: [
    { dur: 2.6, notes: 'This talk is about the smallest unit of progress there is.' },
    { dur: 1.6, notes: 'One percent better, every day. That is the whole idea.' },
  ],
  create(ctx) {
    const { THREE, view, theme } = ctx;

    // haze + light beam, drawn in sRGB directly (no post needed)
    const bg = ctx.pass(
      ctx.GLSL.noise + ctx.GLSL.color + `
      uniform vec3 uBg, uLight; uniform float uBeam, uOpen;
      void main(){
        vec2 q = (vUv - .5) * vec2(uRes.x / uRes.y, 1.);
        float haze = fbm(vec3(q * 2.4 + warp2(q, uTime * .04), uTime * .03));
        // a soft diagonal beam whose angle drifts slowly
        float a = -.55 + sin(uTime * .07) * .08;
        vec2 d = vec2(cos(a), sin(a));
        float beam = exp(-pow(dot(q - vec2(-.1, .05), vec2(-d.y, d.x)) / (.10 + .05 * haze), 2.));
        beam *= smoothstep(-.9, .4, dot(q, d)) * uBeam;
        vec3 c = toLin(uBg) + toLin(uLight) * (beam * (.35 + haze * .5) + haze * .05 * uOpen);
        c *= 1. - .55 * dot(q, q);
        fragColor = vec4(toSrgb(c), 1.);
      }`,
      { uBg: ctx.color('bg', 'srgb'), uLight: ctx.color('accent', 'srgb'), uBeam: 0, uOpen: 0 },
    );

    const layer = ctx.layer();
    const title = ctx.text('One percent', { font: theme.display, size: 210, x: 960, y: 500, align: 'center', anchor: 'middle', letterSpacing: -0.02 });
    const kicker = ctx.text('A TALK ABOUT SMALL THINGS', { font: 'mono', size: 24, x: 960, y: 330, align: 'center', color: theme.muted, letterSpacing: 0.3 });
    const sub = ctx.text('better, every single day', { font: theme.display, italic: true, size: 64, x: 960, y: 680, align: 'center', color: theme.accent });

    // the line under the title: a plain quad scaled from its centre
    const line = new THREE.Mesh(new THREE.PlaneGeometry(1, 2), new THREE.MeshBasicMaterial({ color: ctx.color('ink', 'srgb'), transparent: true }));
    line.position.set(960, 590, 0);
    layer.add(title.mesh, kicker.mesh, sub.mesh, line);

    return {
      update(s) {
        const open = s.k(0, 0, 2.2, 'out3');
        bg.set({ uBeam: open * (1 - s.exit * 0.5), uOpen: open });
        kicker.show(s.k(0, 0.2, 1.4), { style: 'fade', stagger: 0.7 });
        title.show(s.k(0, 0.5, 2.6), { style: 'focus', stagger: 0.45, ease: M_out });
        line.scale.x = 520 * s.k(1, 0, 0.9, 'io4');
        line.material.opacity = 0.6;
        sub.show(s.k(1, 0.3, 1.6), { style: 'rise', by: 'word', stagger: 0.4 });
        s.cue('chime', s.k(1, 0, 0.05) > 0, { gain: 0.5 });
        s.amb('drone', 0.35 * open);
      },
      render(target) {
        bg.render(target);
        ctx.draw(layer, view.cam, target, { clear: false });
      },
    };
  },
};

const M_out = (x) => 1 - (1 - x) ** 4;
