import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { applyDetailCulling } from '../three/detailCulling';

function setup(fogDensity: number) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0c4a6e, fogDensity);
  const camera = new THREE.PerspectiveCamera(58, 1.6, 0.2, 240);
  const add = (radius: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 4, 4));
    mesh.position.set(0, 0, -z);
    scene.add(mesh);
    return mesh;
  };
  return { scene, camera, add };
}

const drawn = (o: THREE.Object3D, camera: THREE.Camera) => o.layers.test(camera.layers);

describe('applyDetailCulling', () => {
  it('skips small things deep in underwater haze and keeps near and large ones', () => {
    const { scene, camera, add } = setup(0.016);
    const nearShell = add(0.2, 10);
    const farShell = add(0.2, 100);
    const farRock = add(3, 100);
    const terrain = add(150, 100);
    scene.updateMatrixWorld();
    const stats = { checked: 0, hidden: 0 };
    applyDetailCulling(scene, camera, 800, stats);
    expect(drawn(nearShell, camera)).toBe(true);
    expect(drawn(farShell, camera)).toBe(false);
    expect(drawn(farRock, camera)).toBe(true);
    expect(drawn(terrain, camera)).toBe(true);
    expect(stats).toEqual({ checked: 4, hidden: 1 });
  });

  it('draws a skipped thing again once the camera comes close', () => {
    const { scene, camera, add } = setup(0.016);
    const shell = add(0.2, 100);
    scene.updateMatrixWorld();
    applyDetailCulling(scene, camera, 800);
    expect(drawn(shell, camera)).toBe(false);
    camera.position.z = -95;
    applyDetailCulling(scene, camera, 800);
    expect(drawn(shell, camera)).toBe(true);
  });

  it('leaves alone meshes that opt out of culling', () => {
    const { scene, camera, add } = setup(0.016);
    const field = add(0.2, 200);
    field.frustumCulled = false;
    scene.updateMatrixWorld();
    applyDetailCulling(scene, camera, 800);
    expect(drawn(field, camera)).toBe(true);
  });
});
