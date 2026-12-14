import * as THREE from 'three';

/**
 * Skips drawing things too small or too deep in the haze to see.
 *
 * three.js only skips what is outside the camera's view. From the middle of the reef
 * that is enough, but from the edge of the world, looking back in, the whole reef is in
 * view: thousands of small meshes (tentacles, shells, crab legs, coral branches) that the
 * fog has already faded to nothing still cost a draw call each, and the glass pass draws
 * them all a second time. That is the frame-rate drop at the world edge.
 *
 * Each mesh gets a score: how tall it would be on screen, in pixels, times how much of it
 * shows through the fog. Below a couple of pixels it is taken off the camera's layer for
 * that frame. This uses layers rather than `visible`, so game code that shows and hides
 * things keeps working, and a hidden parent still hides its children as before.
 */

/** Below this many "visible pixels" a mesh is not drawn. */
const MIN_VISIBLE_PX = 1.5;
/** Things bigger than this (terrain, water, sky) are always drawn. */
const ALWAYS_DRAW_RADIUS = 30;

const _sphere = new THREE.Sphere();

/** The bit of the camera's layer mask that hidden meshes lose. */
const DRAW_LAYER = 0;

export interface DetailCullStats {
  checked: number;
  hidden: number;
}

/**
 * Sets each mesh in `scene` on or off the default layer for `camera`. Call it just before
 * `renderer.render(scene, camera)`, after the camera has moved.
 *
 * @param viewHeightPx Height of the picture in CSS pixels (not device pixels, so the
 *   result does not change when the game lowers its resolution).
 */
export function applyDetailCulling(
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  viewHeightPx: number,
  stats?: DetailCullStats
): void {
  const fog = scene.fog as THREE.FogExp2 | null;
  const density = fog && (fog as THREE.FogExp2).isFogExp2 ? fog.density : 0;
  // Pixels per metre of size at 1 m away.
  const pxPerUnit = viewHeightPx / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  const camPos = camera.position;
  let checked = 0;
  let hidden = 0;

  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!(mesh.isMesh || (obj as THREE.Points).isPoints)) return;
    // Things the game draws whatever the view (instanced fields, sky) are left alone.
    if (!obj.frustumCulled) return;
    const geo = mesh.geometry;
    if (!geo) return;
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const bs = geo.boundingSphere;
    if (!bs) return;

    // The renderer updates world matrices during render, so these are from last frame:
    // a frame behind at most, which is fine for something this far away.
    _sphere.copy(bs).applyMatrix4(obj.matrixWorld);
    checked += 1;

    let draw = true;
    if (_sphere.radius < ALWAYS_DRAW_RADIUS) {
      const dist = Math.max(0.001, _sphere.center.distanceTo(camPos) - _sphere.radius);
      // FogExp2 shows exp(-(density * d)^2) of an object's own colour.
      const showThrough = Math.exp(-(density * dist) * (density * dist));
      const visiblePx = ((2 * _sphere.radius) / dist) * pxPerUnit * showThrough;
      draw = visiblePx >= MIN_VISIBLE_PX;
    }

    if (draw) {
      obj.layers.enable(DRAW_LAYER);
    } else {
      obj.layers.disable(DRAW_LAYER);
      hidden += 1;
    }
  });

  if (stats) {
    stats.checked = checked;
    stats.hidden = hidden;
  }
}
