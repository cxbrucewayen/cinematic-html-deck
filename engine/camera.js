// engine/camera.js: a camera kit for 3-D scenes.
//
//   const cam = ctx.camera({ fov: 40 });            // a THREE.PerspectiveCamera kept in sync with the canvas
//   const rig = ctx.rig(cam)                         // chainable helpers
//     .orbit({ target: [0, 0, 0], radius: 12, yaw: .3, pitch: .2 })
//     .sway(.4);
//   update(s) { rig.orbit({ yaw: .3 + s.k(1, 0, 3) * 1.2 }).apply(s.t); }
//
// Field-of-view rule: fov is the VERTICAL fov for 16:9. On narrower screens the
// horizontal fov of 16:9 is kept (so nothing is cut at the sides), on wider
// screens the vertical one is kept.
import * as THREE from 'three';
import { DEG, logLerp, noise1, track } from './math.js';

const V = () => new THREE.Vector3();
const toV = (a, out = V()) => (Array.isArray(a) ? out.set(a[0], a[1], a[2]) : out.copy(a));

export function createCameraKit(view) {
  const cams = new Set();

  function camera({ fov = 40, near = 0.1, far = 1000, position = [0, 0, 10], target = [0, 0, 0] } = {}) {
    const cam = new THREE.PerspectiveCamera(fov, view.aspect, near, far);
    cam.userData.fov169 = fov;
    toV(position, cam.position);
    cam.lookAt(toV(target));
    cams.add(cam);
    fit169(cam);
    return cam;
  }

  /** set .fov from the 16:9 design fov for the current aspect */
  function fit169(cam) {
    const f = cam.userData.fov169 ?? cam.fov;
    cam.aspect = view.aspect;
    const design = 16 / 9;
    if (cam.aspect < design) {
      const h = 2 * Math.atan(Math.tan((f * DEG) / 2) * design); // horizontal fov at 16:9
      cam.fov = (2 * Math.atan(Math.tan(h / 2) / cam.aspect)) / DEG;
    } else cam.fov = f;
    cam.updateProjectionMatrix();
  }

  /** Change a camera's design fov (the 16:9 value). */
  function setFov(cam, fov) {
    cam.userData.fov169 = fov;
    fit169(cam);
  }

  /**
   * Distance at which an object of size (w, h) fills the view.
   * mode 'contain' = all of it visible, 'cover' = it covers the screen.
   * Uses the 16:9 design fov so layouts stay stable across screens.
   */
  function fitDistance(cam, w, h, mode = 'contain', margin = 1) {
    const vf = (cam.userData.fov169 ?? cam.fov) * DEG;
    const aspect = 16 / 9;
    const dh = (h * margin) / 2 / Math.tan(vf / 2);
    const dw = (w * margin) / 2 / Math.tan(vf / 2) / aspect;
    return mode === 'cover' ? Math.min(dh, dw) : Math.max(dh, dw);
  }

  /** Height of the visible area at distance d (in world units). */
  const viewHeight = (cam, d) => 2 * d * Math.tan((cam.fov * DEG) / 2);

  /** World point -> design px [x, y, depth]. */
  const toScreen = (cam, p) => view.project(toV(p), cam);

  /** A ray through design px (x, y): { origin, dir } in world space. */
  function ray(cam, x, y) {
    const [cx, cy] = view.toClip(x, y);
    const origin = cam.position.clone();
    const dir = new THREE.Vector3(cx, cy, 0.5).unproject(cam).sub(origin).normalize();
    return { origin, dir };
  }

  /**
   * Off-axis projection: make the camera see a world-space rectangle (centre c,
   * right vector, up vector, half sizes) exactly, like a window. Good for
   * "looking through a frame" and portal effects.
   */
  function frame(cam, { center, right = [1, 0, 0], up = [0, 1, 0], halfW, halfH }) {
    const c = toV(center), r = toV(right).normalize(), u = toV(up).normalize();
    const n = new THREE.Vector3().crossVectors(r, u).normalize();
    const eye = cam.position;
    const toC = new THREE.Vector3().subVectors(c, eye);
    const d = Math.max(1e-4, -toC.dot(n)); // window distance along the view axis
    const ox = toC.dot(r), oy = toC.dot(u);
    const near = cam.near;
    const k = near / d;
    cam.projectionMatrix.makePerspective((ox - halfW) * k, (ox + halfW) * k, (oy + halfH) * k, (oy - halfH) * k, near, cam.far);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const m = new THREE.Matrix4().makeBasis(r, u, n).setPosition(eye);
    cam.matrixWorld.copy(m);
    cam.matrixWorldInverse.copy(m).invert();
    cam.matrixAutoUpdate = false;
  }

  /** A chainable rig that writes position + orientation to a camera. */
  function rig(cam) {
    const st = {
      pos: cam.position.clone(),
      target: new THREE.Vector3(),
      yaw: 0, pitch: 0, roll: 0,
      mode: 'look', // 'look' (at target) | 'aim' (yaw/pitch)
      swayAmt: 0, swaySpeed: 0.25, shakeAmt: 0,
      seed: Math.random() * 100,
      dolly: 0,
    };
    const r = {
      cam,
      state: st,
      /** place the camera */
      at(p) { toV(p, st.pos); return r; },
      /** look at a point */
      look(p) { toV(p, st.target); st.mode = 'look'; return r; },
      /** aim by angles (radians): yaw left/right, pitch up/down, order YXZ */
      aim(yaw, pitch = 0, roll = 0) { st.yaw = yaw; st.pitch = pitch; st.roll = roll; st.mode = 'aim'; return r; },
      roll(a) { st.roll = a; return r; },
      /** orbit around a target. yaw 0 = looking down -z from +z; pitch > 0 = from above */
      orbit({ target, radius, yaw, pitch } = {}) {
        if (target) toV(target, st.target);
        st.radius = radius ?? st.radius ?? st.pos.distanceTo(st.target);
        st.oyaw = yaw ?? st.oyaw ?? 0;
        st.opitch = pitch ?? st.opitch ?? 0;
        const cp = Math.cos(st.opitch);
        st.pos.set(Math.sin(st.oyaw) * cp, Math.sin(st.opitch), Math.cos(st.oyaw) * cp).multiplyScalar(st.radius).add(st.target);
        st.mode = 'look';
        return r;
      },
      /** move toward / away from the target along the view line (log-spaced feels natural: use logLerp for the distance) */
      distance(d) {
        const dir = new THREE.Vector3().subVectors(st.pos, st.target).normalize();
        st.pos.copy(st.target).addScaledVector(dir, d);
        return r;
      },
      /** handheld drift: amount in world units / radians-ish */
      sway(amount = 0.3, speed = 0.25) { st.swayAmt = amount; st.swaySpeed = speed; return r; },
      /** short shake, set every frame (decays when you lower it) */
      shake(amount) { st.shakeAmt = amount; return r; },
      fov(f) { setFov(cam, f); return r; },
      /** write to the camera; t = time in seconds (for sway) */
      apply(t = 0) {
        cam.matrixAutoUpdate = true;
        cam.position.copy(st.pos);
        const sw = st.swayAmt, k = t * st.swaySpeed, sd = st.seed;
        if (sw) cam.position.add(new THREE.Vector3(noise1(k + sd) - 0.5, noise1(k * 0.9 + sd + 11) - 0.5, (noise1(k * 0.7 + sd + 23) - 0.5) * 0.5).multiplyScalar(sw));
        if (st.shakeAmt) cam.position.add(new THREE.Vector3(noise1(t * 23 + sd) - 0.5, noise1(t * 21 + sd + 5) - 0.5, 0).multiplyScalar(st.shakeAmt));
        if (st.mode === 'look') {
          cam.up.set(0, 1, 0);
          cam.lookAt(st.target);
          if (st.roll) cam.rotateZ(st.roll);
        } else {
          cam.rotation.order = 'YXZ';
          cam.rotation.set(st.pitch, st.yaw, st.roll);
        }
        if (sw) {
          cam.rotateX((noise1(k * 1.3 + sd + 31) - 0.5) * sw * 0.04);
          cam.rotateY((noise1(k * 1.1 + sd + 41) - 0.5) * sw * 0.04);
        }
        cam.updateMatrixWorld();
        return r;
      },
    };
    return r;
  }

  /**
   * A camera path from keyframes. Channels: pos [x,y,z], target [x,y,z],
   * fov, roll, and any number channel; a channel named like 'distLog' is
   * interpolated in log space. { t, stop: true } makes the camera come to rest.
   *   const path = ctx.cameraPath([{ t: 0, pos: [0,2,20], target: [0,0,0], stop: true }, { t: 3, pos: [4,1,6], target: [0,1,0], stop: true }]);
   *   path.apply(cam, time)
   */
  function cameraPath(keys) {
    const tr = track(keys);
    const out = {};
    return {
      duration: tr.duration,
      at: (time) => tr(time, out),
      apply(cam, time) {
        tr(time, out);
        cam.matrixAutoUpdate = true;
        if (out.pos) cam.position.set(out.pos[0], out.pos[1], out.pos[2]);
        if (out.target) cam.lookAt(out.target[0], out.target[1], out.target[2]);
        if (out.roll) cam.rotateZ(out.roll);
        if (out.fov) setFov(cam, out.fov);
        cam.updateMatrixWorld();
        return out;
      },
    };
  }

  return {
    camera,
    rig,
    cameraPath,
    setFov,
    fitDistance,
    viewHeight,
    toScreen,
    ray,
    frame,
    logLerp,
    /** called by the deck on resize */
    resize() {
      for (const c of cams) if (c.matrixAutoUpdate !== false) fit169(c);
    },
    release(cam) {
      cams.delete(cam);
    },
  };
}

/** distance from a ray to a sphere surface along the ray (or Infinity) */
export function raySphere(origin, dir, center, radius) {
  const oc = new THREE.Vector3().subVectors(origin, center);
  const b = oc.dot(dir), c = oc.lengthSq() - radius * radius;
  const h = b * b - c;
  if (h < 0) return Infinity;
  const t = -b - Math.sqrt(h);
  return t >= 0 ? t : Infinity;
}

