import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Bakes the parts of a model that never move on their own into as few meshes as possible:
 * one mesh per material. A treasure chest built from 100 little boxes, rivets and coins
 * becomes about 8 meshes, so the GPU gets 8 draw calls for it instead of 100. That
 * per-draw cost is what holds tablets and phones back, far more than the triangle count.
 *
 * The model looks exactly the same. The root can still move, turn, scale, fade and hide
 * as a whole. Anything listed in `keep` (a chest lid that opens, a pearl that spins) is
 * left alone, with everything inside it.
 */
export function mergeStaticMeshes(root: THREE.Object3D, keep: THREE.Object3D[] = []): void {
  const keepSet = new Set(keep);
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();

  const buckets = new Map<string, { material: THREE.Material; meshes: THREE.Mesh[] }>();
  const visit = (obj: THREE.Object3D) => {
    if (keepSet.has(obj) || !obj.visible) return;
    const mesh = obj as THREE.Mesh;
    if (
      mesh.isMesh &&
      !(mesh as THREE.InstancedMesh).isInstancedMesh &&
      !(mesh as THREE.SkinnedMesh).isSkinnedMesh &&
      !Array.isArray(mesh.material) &&
      Object.keys(mesh.geometry.morphAttributes).length === 0 &&
      mesh.matrixWorld.determinant() > 0
    ) {
      const geo = mesh.geometry;
      const attrs = Object.keys(geo.attributes)
        .sort()
        .map((name) => `${name}${geo.attributes[name].itemSize}`)
        .join(',');
      const key = [
        mesh.material.uuid,
        attrs,
        geo.index ? 'i' : 'n',
        mesh.castShadow,
        mesh.receiveShadow,
        mesh.renderOrder,
        mesh.frustumCulled,
      ].join('|');
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { material: mesh.material, meshes: [] };
        buckets.set(key, bucket);
      }
      bucket.meshes.push(mesh);
    }
    obj.children.forEach(visit);
  };
  root.children.forEach(visit);

  const _m = new THREE.Matrix4();
  buckets.forEach(({ material, meshes }) => {
    if (meshes.length < 2) return;
    const parts = meshes.map((mesh) =>
      mesh.geometry.clone().applyMatrix4(_m.multiplyMatrices(toRoot, mesh.matrixWorld)),
    );
    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    if (!merged) return;
    merged.computeBoundingSphere();

    const first = meshes[0];
    const bakedMesh = new THREE.Mesh(merged, material);
    bakedMesh.castShadow = first.castShadow;
    bakedMesh.receiveShadow = first.receiveShadow;
    bakedMesh.renderOrder = first.renderOrder;
    bakedMesh.frustumCulled = first.frustumCulled;
    bakedMesh.userData = { ...first.userData };
    bakedMesh.name = 'baked';
    meshes.forEach((mesh) => mesh.removeFromParent());
    root.add(bakedMesh);
  });

  // Empty groups left behind cost a matrix update every frame for nothing.
  const prune = (obj: THREE.Object3D) => {
    [...obj.children].forEach(prune);
    if (obj !== root && !keepSet.has(obj) && obj.type === 'Group' && obj.children.length === 0) {
      obj.removeFromParent();
    }
  };
  prune(root);
}
