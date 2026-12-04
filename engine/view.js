// engine/view.js: the 1920x1080 design space.
// A 1920x1080 box is always fully visible and centred. Other screen shapes show
// extra design space around it instead of black bars: on 4:3 you see above and
// below (y0 < 0, y1 > 1080), on 21:9 you see left and right. y points down.
import * as THREE from 'three';

export const DESIGN_W = 1920;
export const DESIGN_H = 1080;

export function createView() {
  const cam = new THREE.OrthographicCamera(0, DESIGN_W, 0, DESIGN_H, -1000, 1000);
  cam.position.z = 10;
  const view = {
    W: DESIGN_W,
    H: DESIGN_H,
    /** design units -> CSS pixels */
    scale: 1,
    /** visible design-space rectangle */
    x0: 0, y0: 0, x1: DESIGN_W, y1: DESIGN_H, w: DESIGN_W, h: DESIGN_H,
    /** centre of the design box */
    cx: DESIGN_W / 2, cy: DESIGN_H / 2,
    /** canvas aspect ratio (w/h) */
    aspect: DESIGN_W / DESIGN_H,
    /** orthographic camera for 2-D layers: draw meshes in design pixels */
    cam,
    resize(cssW, cssH) {
      const s = Math.min(cssW / DESIGN_W, cssH / DESIGN_H);
      view.scale = s;
      view.w = cssW / s;
      view.h = cssH / s;
      view.x0 = (DESIGN_W - view.w) / 2;
      view.y0 = (DESIGN_H - view.h) / 2;
      view.x1 = view.x0 + view.w;
      view.y1 = view.y0 + view.h;
      view.aspect = cssW / cssH;
      cam.left = view.x0;
      cam.right = view.x1;
      cam.top = view.y0;
      cam.bottom = view.y1;
      cam.updateProjectionMatrix();
    },
    /** design (x, y) -> clip space [-1..1, -1..1] (y up) */
    toClip(x, y) {
      return [((x - view.x0) / view.w) * 2 - 1, 1 - ((y - view.y0) / view.h) * 2];
    },
    /** clip space -> design (x, y) */
    fromClip(cx, cy) {
      return [view.x0 + (cx * 0.5 + 0.5) * view.w, view.y0 + (0.5 - cy * 0.5) * view.h];
    },
    /** design (x, y) -> uv 0..1 of the canvas (y up, like texture coords) */
    toUv(x, y) {
      return [(x - view.x0) / view.w, 1 - (y - view.y0) / view.h];
    },
    /**
     * Project 3-D points with a camera and return their bounding box in design
     * space: { x, y, w, h }. Use it to put 2-D elements around 3-D objects.
     */
    rectOf(points, camera) {
      let xa = Infinity, ya = Infinity, xb = -Infinity, yb = -Infinity;
      const v = new THREE.Vector3();
      for (const p of points) {
        v.copy(p).project(camera);
        const [x, y] = view.fromClip(v.x, v.y);
        xa = Math.min(xa, x); ya = Math.min(ya, y); xb = Math.max(xb, x); yb = Math.max(yb, y);
      }
      return { x: xa, y: ya, w: xb - xa, h: yb - ya };
    },
    /** Project one 3-D point to design space: [x, y, depthClip]. */
    project(p, camera) {
      const v = new THREE.Vector3().copy(p).project(camera);
      const [x, y] = view.fromClip(v.x, v.y);
      return [x, y, v.z];
    },
  };
  return view;
}
