import * as THREE from 'three';
import { mergeStaticMeshes } from './mergeStatic';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { OceanTextureLibrary } from './textures';
import { CollectibleItem, StoryLandmark } from '../types/game';

export interface ArticulatedTurtle {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  beakMesh: THREE.Mesh;
  frontLeftFlipper: THREE.Group;
  frontRightFlipper: THREE.Group;
  backLeftFlipper: THREE.Group;
  backRightFlipper: THREE.Group;
  tailMesh: THREE.Mesh;
  callRippleMesh: THREE.Mesh;
  callRippleMat: THREE.MeshBasicMaterial;
}

/**
 * High-Realism 14-Part Composite Procedural Sea Turtle (Mother "Kaimana" or Baby "Lani")
 */
export function createSeaTurtle(
  isMother: boolean,
  textures: OceanTextureLibrary
): ArticulatedTurtle {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const scale = isMother ? 1.35 : 0.68;
  bodyGroup.scale.setScalar(scale);

  const carapaceMat = new THREE.MeshPhysicalMaterial({
    map: isMother ? textures.momShellAlbedo : textures.babyShellAlbedo,
    bumpMap: textures.shellBump,
    bumpScale: 0.055,
    roughness: 0.22,
    metalness: 0.08,
    clearcoat: 0.92,
    clearcoatRoughness: 0.14,
  });

  const plastronMat = new THREE.MeshStandardMaterial({
    color: isMother ? 0xe8cf9c : 0xf4e2b8,
    bumpMap: textures.shellBump,
    bumpScale: 0.015,
    roughness: 0.64,
    metalness: 0.02,
  });

  const rimMat = new THREE.MeshPhysicalMaterial({
    color: isMother ? 0x2b5943 : 0x3b7d6b,
    roughness: 0.36,
    metalness: 0.05,
    clearcoat: 0.5,
  });

  const skinMat = new THREE.MeshStandardMaterial({
    map: textures.skinAlbedo,
    bumpMap: textures.skinAlbedo,
    bumpScale: 0.025,
    color: isMother ? 0x6f9e85 : 0x89bd9e,
    roughness: 0.52,
    metalness: 0.04,
  });

  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: 0x091318,
    roughness: 0.04,
    metalness: 0.1,
    clearcoat: 1.0,
  });

  const irisMat = new THREE.MeshStandardMaterial({
    color: isMother ? 0xd97706 : 0x38bdf8,
    roughness: 0.3,
  });

  // 1. Primary Silhouette: Sculpted Tear-Drop Domed Carapace
  const shellGeo = new THREE.SphereGeometry(1.0, 36, 28, 0, Math.PI * 2, 0, Math.PI * 0.54);
  const sPos = shellGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const vx = sPos.getX(i);
    const vy = sPos.getY(i);
    const vz = sPos.getZ(i);
    // Taper gently toward the posterior pygal tip for anatomical sea turtle realism
    const rearTaper = vz < 0 ? 1.0 + vz * 0.16 : 1.0 - vz * 0.04;
    const dorsalKeel = Math.max(0, 1.0 - Math.abs(vx) * 2.5) * 0.05 * vy;
    sPos.setXYZ(i, vx * 0.88 * rearTaper, vy * 0.46 + dorsalKeel, vz * 1.2);
  }
  shellGeo.computeVertexNormals();

  const carapace = new THREE.Mesh(shellGeo, carapaceMat);
  carapace.position.y = 0.02;
  carapace.castShadow = true;
  carapace.receiveShadow = true;
  bodyGroup.add(carapace);

  // 2. Sculpted Marginal Scute Rim Ridge
  const rimGeo = new THREE.TorusGeometry(0.95, 0.065, 14, 40);
  rimGeo.rotateX(Math.PI / 2);
  rimGeo.scale(0.9, 1.0, 1.21);
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  rimMesh.position.y = 0.03;
  rimMesh.castShadow = true;
  bodyGroup.add(rimMesh);

  // Low keel along the spine: a row of raised knobs, one per central scute.
  [0.62, 0.3, -0.04, -0.38, -0.68].forEach((z) => {
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), rimMat);
    knob.scale.set(0.75, 0.42, 1.5);
    // Sits on the dome, which is highest in the middle and falls away to each end.
    knob.position.set(0, 0.51 * Math.sqrt(1 - Math.pow(z / 1.2, 2)) - 0.005, z);
    bodyGroup.add(knob);
  });

  // 3. Plastron (Underbelly plate)
  const plastronGeo = new THREE.SphereGeometry(
    0.94,
    28,
    18,
    0,
    Math.PI * 2,
    Math.PI * 0.5,
    Math.PI * 0.5
  );
  plastronGeo.scale(0.84, 0.25, 1.12);
  const plastron = new THREE.Mesh(plastronGeo, plastronMat);
  plastron.position.y = 0.02;
  plastron.receiveShadow = true;
  bodyGroup.add(plastron);

  // 4, 5, 6. Head, Articulated Grazing Beak, Brow Ridges & Glossy Eyes
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.12, 1.22);
  bodyGroup.add(headGroup);

  const neckGeo = new THREE.CapsuleGeometry(0.18, 0.22, 8, 14);
  neckGeo.rotateX(Math.PI / 2);
  const neckMesh = new THREE.Mesh(neckGeo, skinMat);
  neckMesh.position.set(0, -0.02, -0.08);
  headGroup.add(neckMesh);

  const craniumGeo = new THREE.SphereGeometry(0.24, 22, 20);
  craniumGeo.scale(0.88, 0.82, 1.25);
  const cranium = new THREE.Mesh(craniumGeo, skinMat);
  cranium.position.set(0, 0.03, 0.16);
  cranium.castShadow = true;
  headGroup.add(cranium);

  const beakGeo = new THREE.ConeGeometry(0.14, 0.22, 14);
  beakGeo.rotateX(Math.PI * 0.55);
  const beakMesh = new THREE.Mesh(beakGeo, plastronMat);
  beakMesh.position.set(0, -0.01, 0.36);
  headGroup.add(beakMesh);

  // Nostrils, and loose folds of skin where the neck meets the shell.
  [-1, 1].forEach((side) => {
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 5), eyeMat);
    nostril.position.set(side * 0.035, 0.05, 0.415);
    headGroup.add(nostril);
  });
  [0.0, -0.1].forEach((z, k) => {
    const fold = new THREE.Mesh(new THREE.TorusGeometry(0.185 + k * 0.012, 0.022, 6, 16), skinMat);
    fold.position.set(0, -0.02, z - 0.06);
    headGroup.add(fold);
  });

  const eyeRadius = isMother ? 0.054 : 0.068;
  const eyeGeo = new THREE.SphereGeometry(eyeRadius, 14, 14);
  const irisGeo = new THREE.RingGeometry(eyeRadius * 0.55, eyeRadius * 0.92, 16);

  [-1, 1].forEach((side) => {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(side * 0.16, 0.08, 0.24);
    headGroup.add(eye);

    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.position.set(side * 0.19, 0.08, 0.26);
    iris.rotation.y = side * 1.1;
    headGroup.add(iris);

    // Expressive upper eyelid scute
    const lid = new THREE.Mesh(
      new THREE.SphereGeometry(eyeRadius * 1.18, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45),
      rimMat
    );
    lid.position.set(side * 0.16, 0.09, 0.24);
    lid.rotation.z = -side * 0.25;
    headGroup.add(lid);
  });

  // 7 & 8. Hydrofoil Front Flippers with Phalangeal Scale Plates
  const buildFrontFlipper = (isLeft: boolean): THREE.Group => {
    const pivot = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(0.45, 0.22, 1.15, 0.08);
    shape.quadraticCurveTo(1.42, 0.0, 1.48, -0.12);
    shape.quadraticCurveTo(1.1, -0.28, 0.45, -0.22);
    shape.quadraticCurveTo(0.15, -0.18, 0, 0);

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      steps: 1,
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 3,
    });
    extrudeGeo.rotateX(Math.PI / 2);
    if (isLeft) {
      extrudeGeo.scale(-1, 1, 1);
      extrudeGeo.computeVertexNormals();
    }

    const flipperMesh = new THREE.Mesh(extrudeGeo, skinMat);
    flipperMesh.castShadow = true;
    flipperMesh.receiveShadow = true;
    pivot.add(flipperMesh);

    // Individual large leading-edge scute scales
    const dir = isLeft ? -1 : 1;
    for (let s = 0; s < 5; s++) {
      const scute = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.09), rimMat);
      scute.position.set(dir * (0.28 + s * 0.22), 0.015, 0.11 - s * 0.02);
      scute.rotation.y = dir * -0.15;
      pivot.add(scute);
    }

    pivot.position.set(isLeft ? -0.72 : 0.72, 0.02, 0.68);
    return pivot;
  };

  const frontLeftFlipper = buildFrontFlipper(true);
  const frontRightFlipper = buildFrontFlipper(false);
  bodyGroup.add(frontLeftFlipper, frontRightFlipper);

  // 9 & 10. Rudder Hind Flippers
  const buildBackFlipper = (isLeft: boolean): THREE.Group => {
    const pivot = new THREE.Group();
    const paddleGeo = new THREE.SphereGeometry(0.32, 14, 12);
    paddleGeo.scale(1.15, 0.16, 0.65);
    const mesh = new THREE.Mesh(paddleGeo, skinMat);
    mesh.position.set(isLeft ? -0.24 : 0.24, 0, -0.14);
    mesh.rotation.y = isLeft ? 0.45 : -0.45;
    mesh.castShadow = true;
    pivot.add(mesh);
    pivot.position.set(isLeft ? -0.52 : 0.52, -0.02, -0.88);
    return pivot;
  };

  const backLeftFlipper = buildBackFlipper(true);
  const backRightFlipper = buildBackFlipper(false);
  bodyGroup.add(backLeftFlipper, backRightFlipper);

  // 11. Tail Accent
  const tailGeo = new THREE.ConeGeometry(0.09, 0.28, 10);
  tailGeo.rotateX(-Math.PI / 2);
  const tailMesh = new THREE.Mesh(tailGeo, skinMat);
  tailMesh.position.set(0, -0.02, -1.16);
  bodyGroup.add(tailMesh);

  // 12. Harmonic Call Ripple Ring
  const rippleGeo = new THREE.RingGeometry(0.9, 1.15, 36);
  rippleGeo.rotateX(-Math.PI / 2);
  const callRippleMat = new THREE.MeshBasicMaterial({
    color: isMother ? 0x5eead4 : 0xfde047,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const callRippleMesh = new THREE.Mesh(rippleGeo, callRippleMat);
  callRippleMesh.position.y = 0.08;
  root.add(callRippleMesh);

  return {
    group: root,
    bodyGroup,
    headGroup,
    beakMesh,
    frontLeftFlipper,
    frontRightFlipper,
    backLeftFlipper,
    backRightFlipper,
    tailMesh,
    callRippleMesh,
    callRippleMat,
  };
}

export interface EdibleSeaweedPatch {
  id: string;
  position: THREE.Vector3;
  group: THREE.Group;
  bladesGroup: THREE.Group;
  tenderBuds: THREE.Mesh;
  amountRemaining: number;
  munchAnimTimer: number;
}

/**
 * Multi-Part Textured Edible Sea-Lettuce & Ribbon Kelp Patch for Turtles to Munch
 */
// ---------------------------------------------------------------------------
// Coral and seabed detail. A handful of shapes shared by every coral in the world, each
// drawn as one instanced mesh, so the reef can be dense and varied without many draw
// calls. Shapes are shaded in greys (darker bases and hollows, bright tips and ridges)
// and each instance's own colour tints them.
// ---------------------------------------------------------------------------
const coralShapes: Record<string, THREE.BufferGeometry> = {};
let coralSurfaceTexture: THREE.CanvasTexture | null = null;

/** Repeatable pseudo-random number in 0..1, so corals look the same on every visit. */
const coralRand = (n: number) => {
  const v = Math.sin(n * 91.7 + 4.1) * 43758.5453;
  return v - Math.floor(v);
};

/** Paints a grey level per vertex (1 = full instance colour, lower = shaded). */
function shadeCoral(
  geo: THREE.BufferGeometry,
  levelAt: (v: THREE.Vector3) => number
): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const level = THREE.MathUtils.clamp(levelAt(v.fromBufferAttribute(pos, i)), 0, 1);
    colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = level;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/** Merges parts, keeping only the attributes every coral shape shares. */
function joinCoral(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const plain = parts.map((part) => {
    const g = part.index ? part.toNonIndexed() : part;
    Object.keys(g.attributes).forEach((name) => {
      if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
    });
    return g;
  });
  const merged = mergeGeometries(plain);
  parts.forEach((part) => part.dispose());
  return merged;
}

/**
 * Brain coral: a rounded mound covered in winding ridges and valleys, sitting on the
 * seabed (base at y = 0, about 0.9 tall).
 */
export function getBrainCoralGeometry(): THREE.BufferGeometry {
  if (coralShapes.brain) return coralShapes.brain;
  const geo = new THREE.SphereGeometry(0.8, 44, 22, 0, Math.PI * 2, 0, Math.PI / 2);
  const pos = geo.attributes.position;
  const dir = new THREE.Vector3();
  const ridge: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    dir.fromBufferAttribute(pos, i);
    const length = dir.length() || 1;
    dir.divideScalar(length);
    // Big lumps, then a maze of narrow ridges that wander as they cross the mound.
    const lumps =
      Math.sin(dir.x * 6.0 + 1.3) * Math.cos(dir.z * 5.3) * 0.09 +
      Math.sin(dir.y * 7.0 + dir.x * 3.0) * 0.05;
    const wander = Math.sin(dir.z * 9.0 + dir.y * 4.0) * 1.6 + Math.cos(dir.x * 7.0) * 1.2;
    const maze = Math.sin(dir.x * 23.0 + wander) * Math.cos(dir.z * 21.0 - wander * 0.7);
    ridge.push(maze);
    const r = length * (1 + lumps + maze * 0.028);
    pos.setXYZ(i, dir.x * r, dir.y * r * 1.12, dir.z * r);
  }
  geo.computeVertexNormals();
  let n = 0;
  shadeCoral(geo, (v) => 0.62 + ridge[n++] * 0.2 + (v.y / 0.9) * 0.2);
  coralShapes.brain = geo;
  return geo;
}

/**
 * Branching (staghorn) coral: several trunks rising from one base, each forking twice
 * into thinner branches with bright rounded tips (about 1.6 tall).
 */
export function getBranchCoralGeometry(): THREE.BufferGeometry {
  if (coralShapes.branch) return coralShapes.branch;
  const parts: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion();
  let seed = 1;

  const grow = (from: THREE.Vector3, dir: THREE.Vector3, length: number, radius: number, depth: number) => {
    const limb = new THREE.CylinderGeometry(radius * 0.72, radius, length, 6, 1, true);
    limb.translate(0, length / 2, 0);
    limb.applyQuaternion(q.setFromUnitVectors(up, dir));
    limb.translate(from.x, from.y, from.z);
    parts.push(limb);
    const end = from.clone().addScaledVector(dir, length);
    if (depth === 0) {
      const tip = new THREE.SphereGeometry(radius * 0.78, 6, 4);
      tip.translate(end.x, end.y, end.z);
      parts.push(tip);
      return;
    }
    const forks = depth === 2 ? 3 : 2;
    for (let f = 0; f < forks; f++) {
      seed += 1;
      const around = (f / forks) * Math.PI * 2 + coralRand(seed) * 1.4;
      const spread = 0.45 + coralRand(seed + 100) * 0.35;
      // Lean away from the parent, but always keep growing upward.
      const side = new THREE.Vector3(Math.cos(around), 0, Math.sin(around));
      const next = dir.clone().multiplyScalar(Math.cos(spread)).addScaledVector(side, Math.sin(spread));
      next.y = Math.max(next.y, 0.35);
      next.normalize();
      grow(end, next, length * (0.62 + coralRand(seed + 200) * 0.2), radius * 0.7, depth - 1);
    }
  };

  const base = new THREE.SphereGeometry(0.36, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  base.scale(1.3, 0.5, 1.3);
  parts.push(base);
  const trunks = 5;
  for (let t = 0; t < trunks; t++) {
    const around = (t / trunks) * Math.PI * 2 + coralRand(t + 7) * 0.6;
    const lean = t === 0 ? 0.05 : 0.3 + coralRand(t + 30) * 0.3;
    const dir = new THREE.Vector3(Math.cos(around) * Math.sin(lean), Math.cos(lean), Math.sin(around) * Math.sin(lean));
    const from = new THREE.Vector3(Math.cos(around) * 0.14, 0.08, Math.sin(around) * 0.14);
    grow(from, dir, 0.5 + coralRand(t + 50) * 0.2, 0.1, 2);
  }
  const merged = joinCoral(parts);
  merged.computeVertexNormals();
  // Shaded base, colour strengthening up the branches, brightest at the tips.
  shadeCoral(merged, (v) => 0.5 + Math.pow(Math.min(1, v.y / 1.5), 0.8) * 0.5);
  coralShapes.branch = merged;
  return merged;
}

/**
 * Table coral: a short stalk carrying wide, slightly cupped plates with a scalloped rim
 * and a nubbly top (about 1.0 tall, 2.2 across).
 */
export function getTableCoralGeometry(): THREE.BufferGeometry {
  if (coralShapes.table) return coralShapes.table;
  const plate = (radius: number, y: number, tilt: number, turn: number) => {
    const rings = 7;
    const spokes = 36;
    const build = (top: boolean) => {
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      for (let i = 0; i <= rings; i++) {
        const t = i / rings;
        for (let j = 0; j <= spokes; j++) {
          const a = (j / spokes) * Math.PI * 2;
          const scallop = 1 + Math.sin(a * 9 + turn * 3) * 0.05 * t + Math.sin(a * 4 + turn) * 0.06 * t;
          const r = radius * t * scallop;
          // Cupped upward toward the rim; the top carries small nubs, the underside is smooth.
          const cup = t * t * 0.16;
          const nubs = top ? Math.max(0, Math.sin(r * 17 + a * 3) * Math.sin(a * 13 + r * 5)) * 0.045 * (0.3 + t) : 0;
          const thickness = 0.085 * (1 - t * 0.75);
          positions.push(Math.cos(a) * r, cup + (top ? thickness + nubs : -thickness), Math.sin(a) * r);
          uvs.push(0.5 + Math.cos(a) * t * 0.5, 0.5 + Math.sin(a) * t * 0.5);
        }
      }
      const ring = spokes + 1;
      for (let i = 0; i < rings; i++) {
        for (let j = 0; j < spokes; j++) {
          const p0 = i * ring + j;
          const p1 = p0 + ring;
          if (top) indices.push(p0, p0 + 1, p1, p0 + 1, p1 + 1, p1);
          else indices.push(p0, p1, p0 + 1, p0 + 1, p1, p1 + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      // Bright top that lightens toward the growing rim; shadowed underside.
      shadeCoral(geo, (v) => (top ? 0.72 + (Math.hypot(v.x, v.z) / radius) * 0.28 : 0.42));
      geo.rotateY(turn);
      geo.rotateZ(tilt);
      geo.translate(0, y, 0);
      return geo;
    };
    return [build(true), build(false)];
  };
  const stalk = new THREE.CylinderGeometry(0.16, 0.3, 0.62, 9, 1, false);
  stalk.translate(0, 0.31, 0);
  shadeCoral(stalk, () => 0.5);
  const merged = joinCoral([
    stalk,
    ...plate(1.1, 0.62, 0.06, 0.4),
    ...plate(0.62, 0.86, -0.1, 2.1).map((g) => g.translate(0.22, 0, 0.12)),
  ]);
  coralShapes.table = merged;
  return merged;
}

/**
 * Tube sponges: a cluster of open, slightly flared tubes of different heights, dark
 * inside (tallest about 1.4).
 */
export function getTubeSpongeGeometry(): THREE.BufferGeometry {
  if (coralShapes.sponge) return coralShapes.sponge;
  const parts: THREE.BufferGeometry[] = [];
  const tubes = 6;
  for (let t = 0; t < tubes; t++) {
    const height = t === 0 ? 1.4 : 0.6 + coralRand(t + 3) * 0.7;
    const radius = 0.15 + coralRand(t + 13) * 0.07;
    const around = (t / (tubes - 1)) * Math.PI * 2;
    const offset = t === 0 ? 0 : 0.3 + coralRand(t + 23) * 0.1;
    // Lumpy wall, narrow at the foot and flaring at the lip.
    const wall = new THREE.CylinderGeometry(radius * 1.12, radius * 0.7, height, 12, 5, true);
    const wp = wall.attributes.position;
    for (let i = 0; i < wp.count; i++) {
      const y = wp.getY(i);
      const bulge = 1 + Math.sin((y / height) * 9 + t) * 0.06;
      wp.setX(i, wp.getX(i) * bulge);
      wp.setZ(i, wp.getZ(i) * bulge);
    }
    wall.translate(0, height / 2, 0);
    shadeCoral(wall, (v) => 0.58 + (v.y / height) * 0.42);
    // Rounded lip and the dark hollow just inside it.
    const lip = new THREE.TorusGeometry(radius * 1.12, radius * 0.16, 5, 12);
    lip.rotateX(Math.PI / 2);
    lip.translate(0, height, 0);
    shadeCoral(lip, () => 1);
    const hollow = new THREE.CircleGeometry(radius * 1.05, 12);
    hollow.rotateX(-Math.PI / 2);
    hollow.translate(0, height - radius * 0.35, 0);
    shadeCoral(hollow, () => 0.12);
    [wall, lip, hollow].forEach((g) => {
      if (t > 0) g.rotateZ(-0.16 - coralRand(t + 33) * 0.14);
      g.rotateY(around);
      g.translate(Math.cos(around) * offset, 0, -Math.sin(around) * offset);
      parts.push(g);
    });
  }
  const merged = joinCoral(parts);
  merged.computeVertexNormals();
  coralShapes.sponge = merged;
  return merged;
}

/** A rounded, slightly flattened pebble (about 0.3 across), for scattering on the sand. */
export function getPebbleGeometry(): THREE.BufferGeometry {
  if (coralShapes.pebble) return coralShapes.pebble;
  const geo = new THREE.IcosahedronGeometry(0.16, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const k = 1 + (coralRand(Math.round(pos.getX(i) * 31 + pos.getY(i) * 57 + pos.getZ(i) * 91)) - 0.5) * 0.22;
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k * 0.55, pos.getZ(i) * k);
  }
  geo.computeVertexNormals();
  coralShapes.pebble = geo;
  return geo;
}

/** A tuft of seagrass: a few thin curved blades from one root (about 0.9 tall). */
export function getSeagrassGeometry(): THREE.BufferGeometry {
  if (coralShapes.seagrass) return coralShapes.seagrass;
  const parts: THREE.BufferGeometry[] = [];
  const blades = 6;
  for (let b = 0; b < blades; b++) {
    const height = 0.55 + coralRand(b + 70) * 0.4;
    const blade = new THREE.PlaneGeometry(0.07, height, 1, 4);
    const bp = blade.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const t = (bp.getY(i) + height / 2) / height;
      bp.setX(i, bp.getX(i) * (1 - t * 0.8)); // taper to a point
      bp.setZ(i, t * t * 0.22); // curve over
      bp.setY(i, t * height);
    }
    blade.rotateY((b / blades) * Math.PI * 2 + coralRand(b + 80));
    blade.translate((coralRand(b + 90) - 0.5) * 0.16, 0, (coralRand(b + 95) - 0.5) * 0.16);
    shadeCoral(blade, (v) => 0.45 + (v.y / 0.95) * 0.55);
    parts.push(blade);
  }
  const merged = joinCoral(parts);
  merged.computeVertexNormals();
  coralShapes.seagrass = merged;
  return merged;
}

/** A five-petalled flower on a short stem (about 0.35 tall), petals bright, centre pale. */
export function getFlowerGeometry(): THREE.BufferGeometry {
  if (coralShapes.flower) return coralShapes.flower;
  const parts: THREE.BufferGeometry[] = [];
  const stem = new THREE.CylinderGeometry(0.012, 0.016, 0.3, 5);
  stem.translate(0, 0.15, 0);
  parts.push(shadeCoral(stem, () => 0.22));
  for (let k = 0; k < 5; k++) {
    const petal = new THREE.SphereGeometry(0.075, 7, 5);
    petal.scale(0.75, 0.16, 1.35);
    petal.translate(0, 0, 0.095);
    petal.rotateX(-0.35); // petals lift away from the centre
    petal.rotateY((k / 5) * Math.PI * 2);
    petal.translate(0, 0.31, 0);
    parts.push(shadeCoral(petal, (v) => 0.72 + Math.hypot(v.x, v.z) * 2.2));
  }
  const centre = new THREE.SphereGeometry(0.035, 7, 5);
  centre.translate(0, 0.325, 0);
  parts.push(shadeCoral(centre, () => 0.3));
  const merged = joinCoral(parts);
  merged.computeVertexNormals();
  coralShapes.flower = merged;
  return merged;
}

/** A ribbed scallop shell lying on the sand (about 0.25 across). */
export function getBeachShellGeometry(): THREE.BufferGeometry {
  if (coralShapes.shell) return coralShapes.shell;
  const ribs = 14;
  const rings = 5;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    for (let j = 0; j <= ribs; j++) {
      // A fan opening from the hinge, domed in the middle, with raised ribs.
      const a = -0.95 + (j / ribs) * 1.9;
      const rib = j % 2 === 0 ? 0.012 : 0;
      positions.push(Math.sin(a) * t * 0.13, Math.sin(t * Math.PI) * 0.045 + rib * t, Math.cos(a) * t * 0.13);
    }
  }
  const row = ribs + 1;
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < ribs; j++) {
      const a = i * row + j;
      const b = a + row;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  shadeCoral(geo, (v) => 0.7 + Math.hypot(v.x, v.z) * 2.2);
  coralShapes.shell = geo;
  return geo;
}

/** A weathered boulder (about 1.0 across), darker in its hollows. */
export function getRockGeometry(): THREE.BufferGeometry {
  if (coralShapes.rock) return coralShapes.rock;
  const geo = new THREE.IcosahedronGeometry(0.5, 2);
  const pos = geo.attributes.position;
  const lump: number[] = [];
  const d = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    d.fromBufferAttribute(pos, i).normalize();
    const k =
      1 +
      Math.sin(d.x * 4.1 + 1.7) * Math.cos(d.z * 3.7) * 0.16 +
      Math.sin(d.y * 6.3 + d.x * 2.9) * 0.08 +
      Math.sin(d.z * 11.0 + d.y * 7.0) * 0.035;
    lump.push(k);
    pos.setXYZ(i, d.x * 0.5 * k, d.y * 0.5 * k * 0.72, d.z * 0.5 * k);
  }
  geo.computeVertexNormals();
  let n = 0;
  shadeCoral(geo, () => 0.45 + (lump[n++] - 0.8) * 1.1);
  coralShapes.rock = geo;
  return geo;
}

/** A sun-bleached driftwood log with a broken branch stub, lying on the beach. */
export function createDriftwood(textures: OceanTextureLibrary, length: number): THREE.Group {
  const group = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({
    map: textures.barkAlbedo,
    color: 0xd9cdb8,
    roughness: 0.92,
  });
  const spine = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-length / 2, 0.02, 0),
    new THREE.Vector3(-length / 6, 0.1, 0.12),
    new THREE.Vector3(length / 5, 0.07, -0.1),
    new THREE.Vector3(length / 2, 0.16, 0.05),
  ]);
  const log = new THREE.Mesh(new THREE.TubeGeometry(spine, 14, 0.13, 7), wood);
  log.castShadow = true;
  group.add(log);
  const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.07, 0.5, 6), wood);
  stub.position.set(length * 0.12, 0.3, -0.05);
  stub.rotation.set(0.5, 0, -0.7);
  group.add(stub);
  return group;
}

/**
 * Coral skin: fine winding grooves, pores and scattered polyp dots on a pale ground.
 * Used as both colour and bump map, and tinted by each coral's own colour.
 */
export function getCoralSurfaceTexture(): THREE.CanvasTexture {
  if (coralSurfaceTexture) return coralSurfaceTexture;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f4f4f4';
  ctx.fillRect(0, 0, size, size);
  ctx.lineCap = 'round';
  // Winding grooves in two weights. Each is drawn at three offsets so the texture tiles.
  for (const [rows, width, shade, wobble] of [
    [14, 6, '#b3b3b3', 13],
    [28, 2.2, '#cfcfcf', 6],
  ] as [number, number, string, number][]) {
    ctx.strokeStyle = shade;
    ctx.lineWidth = width;
    for (let row = 0; row < rows; row++) {
      for (const shift of [-size, 0, size]) {
        ctx.beginPath();
        for (let x = 0; x <= size; x += 4) {
          const y =
            row * (size / rows) +
            12 +
            Math.sin((x / size) * Math.PI * 2 * 3 + row * 1.9) * wobble +
            Math.sin((x / size) * Math.PI * 2 * 8 + row * 0.7) * wobble * 0.45;
          if (x === 0) ctx.moveTo(x + shift, y);
          else ctx.lineTo(x + shift, y);
        }
        ctx.stroke();
      }
    }
  }
  // Pores, then polyps: a dark ring with a pale centre.
  ctx.fillStyle = '#bdbdbd';
  for (let d = 0; d < 900; d++) {
    ctx.beginPath();
    ctx.arc(coralRand(d) * size, coralRand(d + 500) * size, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let d = 0; d < 260; d++) {
    const x = coralRand(d + 1300) * size;
    const y = coralRand(d + 1900) * size;
    ctx.fillStyle = '#9c9c9c';
    ctx.beginPath();
    ctx.arc(x, y, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  coralSurfaceTexture = texture;
  return texture;
}

const NEAR_CAMERA_FADE_GLSL = `
  {
    // Dissolve the parts of a leaf that sit right against the camera lens,
    // so a blade drifting through the view never fills the whole screen.
    float nearFade = smoothstep(1.6, 4.5, length(vViewPosition));
    float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (nearFade < ign) discard;
  }
`;

/** Adds the near-camera dissolve to a standard material's fragment shader source. */
export function withNearCameraFade(fragmentShader: string): string {
  return fragmentShader.replace(
    '#include <dithering_fragment>',
    NEAR_CAMERA_FADE_GLSL + '#include <dithering_fragment>'
  );
}

export function createEdibleSeaweedPatch(
  id: string,
  x: number,
  y: number,
  z: number,
  textures: OceanTextureLibrary
): EdibleSeaweedPatch {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.85,
    metalness: 0.05,
  });
  const holdfast = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 1), rockMat);
  holdfast.scale.set(1.3, 0.45, 1.2);
  holdfast.position.y = 0.15;
  group.add(holdfast);

  const bladesGroup = new THREE.Group();
  bladesGroup.position.y = 0.2;
  group.add(bladesGroup);

  const leafMat = new THREE.MeshStandardMaterial({
    map: textures.kelpAlbedo,
    bumpMap: textures.kelpBump,
    bumpScale: 0.04,
    color: 0x34d399,
    roughness: 0.42,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  leafMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = withNearCameraFade(shader.fragmentShader);
  };

  const frondShape = new THREE.Shape();
  frondShape.moveTo(0, 0);
  frondShape.quadraticCurveTo(0.32, 0.7, 0.24, 1.5);
  frondShape.quadraticCurveTo(0.15, 2.2, 0.0, 2.65);
  frondShape.quadraticCurveTo(-0.15, 2.2, -0.24, 1.5);
  frondShape.quadraticCurveTo(-0.32, 0.7, 0, 0);

  const frondGeo = new THREE.ShapeGeometry(frondShape, 12);
  const posAttr = frondGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const waveZ = Math.sin(vy * 3.8 + vx * 4.0) * 0.14;
    posAttr.setZ(i, waveZ);
  }
  frondGeo.computeVertexNormals();

  for (let f = 0; f < 7; f++) {
    const angle = (f / 7) * Math.PI * 2;
    const radius = f === 0 ? 0 : 0.28;
    const frond = new THREE.Mesh(frondGeo, leafMat);
    frond.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    frond.rotation.y = angle + 0.4;
    frond.rotation.x = f === 0 ? 0 : 0.18;
    const s = 0.75 + (f % 3) * 0.2;
    frond.scale.setScalar(s);
    frond.castShadow = true;
    bladesGroup.add(frond);
  }

  const budMat = new THREE.MeshPhysicalMaterial({
    color: 0xa3e635,
    emissive: 0x4d7c0f,
    emissiveIntensity: 0.55,
    roughness: 0.2,
    clearcoat: 0.9,
  });
  const tenderBuds = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), budMat);
  tenderBuds.position.y = 2.15;
  bladesGroup.add(tenderBuds);

  return {
    id,
    position: new THREE.Vector3(x, y, z),
    group,
    bladesGroup,
    tenderBuds,
    amountRemaining: 1.0,
    munchAnimTimer: 0,
  };
}

export interface CollectibleObject3D {
  item: CollectibleItem;
  group: THREE.Group;
  lidPivot?: THREE.Group;
  glowCore: THREE.Mesh;
  openProgress: number;
  fadeProgress: number; // 0 = fully visible, 1 = completely faded away after discovery
  baseY: number;
  materials: THREE.Material[];
}

/**
 * High-Realism Collectible Builder (Ornate Brass-Riveted Treasure Chests, Ribbed Nautilus/Conch Shells,
 * Fluted Tridacna Giant Clams with Levitating Pearls, & Ancient Relics) with Smooth Fade-Out Support!
 */
export function createCollectibleModel(
  item: CollectibleItem,
  textures: OceanTextureLibrary,
  groundY: number
): CollectibleObject3D {
  const group = new THREE.Group();
  group.position.set(item.position[0], groundY, item.position[2]);
  group.userData = { collectibleId: item.id };

  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.radialShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.52,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 3.0), shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  group.add(shadowPlane);

  const glowMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(item.accentColor),
    emissive: new THREE.Color(item.accentColor),
    emissiveIntensity: 0.8,
    roughness: 0.1,
    metalness: 0.12,
    clearcoat: 1.0,
    iridescence: 0.75,
  });

  let lidPivot: THREE.Group | undefined;
  let glowCore: THREE.Mesh;

  if (item.category === 'treasure_chest') {
    const woodMat = new THREE.MeshStandardMaterial({
      map: textures.woodAlbedo,
      bumpMap: textures.woodAlbedo,
      bumpScale: 0.03,
      roughness: 0.72,
      metalness: 0.08,
    });
    const brassMat = new THREE.MeshPhysicalMaterial({
      color: 0xd9a441,
      roughness: 0.22,
      metalness: 0.9,
      clearcoat: 0.6,
    });
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.45,
      metalness: 0.78,
    });

    // 1. Bevelled Oak Chest Base Box with plank groove details
    const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.78, 1.08), woodMat);
    baseMesh.position.y = 0.39;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    group.add(baseMesh);

    // Dark velvet coffer lining inside
    const velvetLiningMat = new THREE.MeshStandardMaterial({
      color: 0x831843,
      roughness: 0.92,
    });
    const lining = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.68, 0.92), velvetLiningMat);
    lining.position.y = 0.42;
    group.add(lining);

    // 2. Heavy Forged Iron Corner Brackets & Center Straps with 3D Bolt Heads
    [-0.72, 0, 0.72].forEach((xOff) => {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.82, 1.12), brassMat);
      strap.position.set(xOff, 0.39, 0);
      group.add(strap);

      // Rivet studs along front and back of each strap
      [0.18, 0.42, 0.68].forEach((yRivet) => {
        [-0.56, 0.56].forEach((zRivet) => {
          const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), ironMat);
          rivet.position.set(xOff, yRivet, zRivet);
          group.add(rivet);
        });
      });
    });

    // 3. Side Forged Iron Carrying Ring Handles
    [-0.85, 0.85].forEach((xSide) => {
      const handlePlate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.22), ironMat);
      handlePlate.position.set(xSide, 0.48, 0);
      const handleRing = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 8, 16), ironMat);
      handleRing.rotation.y = Math.PI / 2;
      handleRing.position.set(xSide, 0.44, 0);
      group.add(handlePlate, handleRing);
    });

    // 4. Ornate Front Escutcheon Lockplate, Hasp & Skull Keyhole
    const lockplate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.08), brassMat);
    lockplate.position.set(0, 0.58, 0.56);
    const keyhole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.1, 8), ironMat);
    keyhole.rotation.x = Math.PI / 2;
    keyhole.position.set(0, 0.54, 0.58);
    group.add(lockplate, keyhole);

    // 5. Overflowing Hoard of Gold Doubloons, Faceted Gemstones & Pearl Necklaces
    const coinMat = new THREE.MeshPhysicalMaterial({
      color: 0xfacc15,
      emissive: 0xb45309,
      emissiveIntensity: 0.38,
      roughness: 0.16,
      metalness: 0.95,
      clearcoat: 0.85,
    });
    const coinBed = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.26, 20), coinMat);
    coinBed.scale.set(1.15, 1, 0.72);
    coinBed.position.set(0, 0.7, 0);
    group.add(coinBed);

    // Multi-colored precious cut gemstones
    const gemColors = [0xef4444, 0x3b82f6, 0x10b981, 0xa855f7];
    for (let g = 0; g < 8; g++) {
      const gemMat = new THREE.MeshPhysicalMaterial({
        color: gemColors[g % gemColors.length],
        emissive: gemColors[g % gemColors.length],
        emissiveIntensity: 0.3,
        roughness: 0.05,
        metalness: 0.1,
        transmission: 0.7,
        clearcoat: 1.0,
      });
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 1), gemMat);
      const ga = (g / 8) * Math.PI * 2;
      gem.position.set(Math.cos(ga) * 0.42, 0.84, Math.sin(ga) * 0.26);
      gem.rotation.set(g, ga, g * 0.5);
      group.add(gem);
    }

    // Spilling string of ivory pearl beads draped over the coffer rim
    const pearlMat = new THREE.MeshPhysicalMaterial({
      color: 0xfffbeb,
      roughness: 0.15,
      metalness: 0.1,
      clearcoat: 1.0,
      iridescence: 0.85,
    });
    for (let p = 0; p < 14; p++) {
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 10), pearlMat);
      const curveT = p / 13;
      const bx = 0.35 + curveT * 0.25;
      const by = 0.82 - Math.sin(curveT * Math.PI) * 0.18 - curveT * 0.22;
      const bz = 0.48 + curveT * 0.14;
      bead.position.set(bx, by, bz);
      group.add(bead);
    }

    // 6. Central Glowing Treasure Gem
    glowCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 2), glowMat);
    glowCore.position.set(0, 0.98, 0);
    group.add(glowCore);

    // 7. Hinged Domed Coffer Lid with Brass Ribs & Rivets
    lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.78, -0.54);
    group.add(lidPivot);

    const lidCylinder = new THREE.Mesh(
      new THREE.CylinderGeometry(0.54, 0.54, 1.64, 20, 1, false, 0, Math.PI),
      woodMat
    );
    lidCylinder.rotation.z = Math.PI / 2;
    lidCylinder.position.set(0, 0, 0.54);
    lidCylinder.castShadow = true;
    lidPivot.add(lidCylinder);

    [-0.72, 0, 0.72].forEach((xOff) => {
      const lidBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.565, 0.565, 0.12, 20, 1, false, 0, Math.PI),
        brassMat
      );
      lidBand.rotation.z = Math.PI / 2;
      lidBand.position.set(xOff, 0, 0.54);
      lidPivot!.add(lidBand);
    });
  } else if (item.category === 'seashell') {
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.85,
      metalness: 0.05,
    });
    const baseRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 1), rockMat);
    baseRock.scale.set(1.3, 0.44, 1.2);
    baseRock.position.y = 0.18;
    group.add(baseRock);

    const shellGroup = new THREE.Group();
    shellGroup.position.y = 0.72;
    group.add(shellGroup);

    // Sculpted Ribbed Queen Conch with Stepped Spire & Iridescent Porcelain Flared Lip
    const conchMat = new THREE.MeshPhysicalMaterial({
      color: 0xfff1f2,
      roughness: 0.22,
      metalness: 0.05,
      clearcoat: 0.95,
      iridescence: 0.85,
    });
    const points: THREE.Vector2[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const rib = Math.sin(t * Math.PI * 14) * 0.032;
      const r = Math.sin(t * Math.PI) * 0.44 * (1 - t * 0.32) + 0.05 + rib;
      points.push(new THREE.Vector2(r, (t - 0.5) * 1.08));
    }
    const latheShell = new THREE.Mesh(new THREE.LatheGeometry(points, 32), conchMat);
    latheShell.rotation.z = Math.PI * 0.35;
    latheShell.castShadow = true;
    shellGroup.add(latheShell);

    // Whorl crown spires along apex
    for (let w = 0; w < 6; w++) {
      const wa = (w / 6) * Math.PI * 2;
      const spine = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.28, 8), conchMat);
      spine.position.set(Math.cos(wa) * 0.26, 0.12, Math.sin(wa) * 0.26);
      spine.rotation.z = Math.cos(wa) * 0.85;
      spine.rotation.x = Math.sin(wa) * 0.85;
      shellGroup.add(spine);
    }

    // Flared rosy-pink aperture mouth lip
    const apertureLip = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.08, 14, 32),
      new THREE.MeshPhysicalMaterial({
        color: 0xfecdd3,
        emissive: 0xf43f5e,
        emissiveIntensity: 0.22,
        roughness: 0.1,
        clearcoat: 1.0,
        iridescence: 0.95,
      })
    );
    apertureLip.scale.set(1.4, 0.8, 1.0);
    apertureLip.rotation.x = Math.PI * 0.25;
    apertureLip.position.set(0.12, -0.06, 0.18);
    shellGroup.add(apertureLip);

    glowCore = latheShell;
  } else if (item.category === 'glowing_pearl') {
    // Realistic Fluted Giant Tridacna Gigas Clam with Radiating Corrugations & Iridescent Mantle
    const clamMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.54,
      metalness: 0.08,
    });
    const mantleMat = new THREE.MeshPhysicalMaterial({
      color: item.accentColor,
      emissive: item.accentColor,
      emissiveIntensity: 0.35,
      roughness: 0.22,
      clearcoat: 0.95,
      iridescence: 0.9,
    });

    const buildFlutedValve = (isTop: boolean): THREE.Mesh => {
      const geo = new THREE.SphereGeometry(
        0.85,
        32,
        22,
        0,
        Math.PI * 2,
        isTop ? 0 : Math.PI * 0.5,
        Math.PI * 0.5
      );
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const angle = Math.atan2(vz, vx);
        const flute = Math.sin(angle * 10) * 0.07;
        pos.setXYZ(i, vx * (1.32 + flute), vy * 0.54, vz * (0.98 + flute));
      }
      geo.computeVertexNormals();
      return new THREE.Mesh(geo, clamMat);
    };

    const bottomValve = buildFlutedValve(false);
    bottomValve.position.y = 0.42;
    group.add(bottomValve);

    const topValve = buildFlutedValve(true);
    topValve.position.set(0, 0.62, -0.38);
    topValve.rotation.x = -0.82;
    group.add(topValve);

    // Deep turquoise velvet mantle with papillae dots
    const velvetMantle = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.14, 14, 32), mantleMat);
    velvetMantle.rotation.x = Math.PI / 2;
    velvetMantle.scale.set(1.24, 0.88, 1);
    velvetMantle.position.y = 0.48;
    group.add(velvetMantle);

    // Massive lustrous orient pearl resting on an oyster cushion
    glowCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 32, 32),
      new THREE.MeshPhysicalMaterial({
        color: 0xfffbeb,
        emissive: new THREE.Color(item.accentColor),
        emissiveIntensity: 0.6,
        roughness: 0.06,
        metalness: 0.08,
        clearcoat: 1.0,
        iridescence: 1.0,
      })
    );
    glowCore.position.set(0, 0.72, 0.08);
    group.add(glowCore);
  } else {
    // Ancient Greco-Roman Terracotta Amphora Vase with Verdigris Bronze Fittings
    const potteryMat = new THREE.MeshStandardMaterial({
      color: 0xb45309,
      roughness: 0.76,
      metalness: 0.04,
    });
    const bronzeMat = new THREE.MeshPhysicalMaterial({
      color: 0x0d9488,
      roughness: 0.38,
      metalness: 0.82,
      clearcoat: 0.45,
    });

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.72, 0.45, 16), potteryMat);
    pedestal.position.y = 0.22;
    group.add(pedestal);

    const amphoraGroup = new THREE.Group();
    amphoraGroup.position.y = 0.95;
    group.add(amphoraGroup);

    // Sculpted Ovoid Terracotta Body with Tapered Neck & Lip
    const amphoraPoints: THREE.Vector2[] = [];
    amphoraPoints.push(new THREE.Vector2(0.12, -0.5));
    amphoraPoints.push(new THREE.Vector2(0.28, -0.4));
    amphoraPoints.push(new THREE.Vector2(0.46, -0.1));
    amphoraPoints.push(new THREE.Vector2(0.48, 0.15));
    amphoraPoints.push(new THREE.Vector2(0.32, 0.4));
    amphoraPoints.push(new THREE.Vector2(0.18, 0.55));
    amphoraPoints.push(new THREE.Vector2(0.24, 0.62));
    amphoraPoints.push(new THREE.Vector2(0.16, 0.62));
    const amphoraMesh = new THREE.Mesh(new THREE.LatheGeometry(amphoraPoints, 24), potteryMat);
    amphoraMesh.castShadow = true;
    amphoraGroup.add(amphoraMesh);

    // Twin Arched Clay Handles
    [-1, 1].forEach((side) => {
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 8, 16, Math.PI), potteryMat);
      handle.position.set(side * 0.38, 0.26, 0);
      handle.rotation.z = side === 1 ? -Math.PI / 2 : Math.PI / 2;
      amphoraGroup.add(handle);
    });

    // Verdigris bronze ornamental shoulder band
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.04, 10, 24), bronzeMat);
    collar.position.y = 0.38;
    collar.rotation.x = Math.PI / 2;
    amphoraGroup.add(collar);

    // Glowing ancient relic crystal hovering inside the amphora neck
    glowCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 2), glowMat);
    glowCore.position.set(0, 0.72, 0);
    amphoraGroup.add(glowCore);
  }

  // Collect all unique materials on this collectible so we can smoothly fade its opacity to 0 on discovery!
  const materialsSet = new Set<THREE.Material>();
  group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.userData = { collectibleId: item.id };
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => materialsSet.add(m));
      } else if (mesh.material) {
        materialsSet.add(mesh.material);
      }
    }
  });
  const materials = Array.from(materialsSet);

  return {
    item,
    group,
    lidPivot,
    glowCore,
    openProgress: item.discovered ? 1 : 0,
    fadeProgress: item.discovered ? 1 : 0,
    baseY: groundY,
    materials,
  };
}

/**
 * Helper to smoothly fade a discovered treasure out and hide it once completely faded
 */
export function updateCollectibleFade(cObj: CollectibleObject3D, opacity: number) {
  if (opacity <= 0.01) {
    cObj.group.visible = false;
    return;
  }
  cObj.group.visible = true;
  cObj.materials.forEach((mat) => {
    mat.transparent = true;
    mat.opacity = opacity;
  });
}

/**
 * Next-Level Realistic 18-Part Sunken Galleon Shipwreck:
 * - Curved hull strakes & keel spine
 * - Planked main deck with cargo hatch coaming & iron grating
 * - Elevated stern castle with bevelled gallery windows & warm interior lantern glow
 * - Quarterdeck carved wooden balustrade railings
 * - 4 Naval Bronze Cannons on wooden gun carriages
 * - 8-Spoke Brass & Teak Ship's Helm Wheel + Binnacle Compass
 * - Foremast & Mainmast with Crow's Nest Lookout, Rope Shroud Rigging, & Tattered Sails
 * - Multi-fluke Admiralty Iron Anchor + Anchor Chain & Living Coral Encrustations
 */
/**
 * Shape of a shipwreck hull in the wreck's own coordinates (before it is placed, turned
 * and tilted on the seabed). u runs 0 at the stern to 1 at the bow; g runs 0 at the keel
 * to 1 at the gunwale. The drawing code and the collision code both read from here, so
 * the walls a turtle bumps into are the walls it sees.
 */
export const SHIP_HULL = {
  sternZ: -7.95,
  length: 16.6,
  deckY: 2.65,
  deckFrom: 0.24,
  deckTo: 0.93,
  /** The fallen-in part of the deck: x from, x to, z from, z to. */
  deckCollapse: [0.4, 2.3, -1.2, 1.6] as [number, number, number, number],
  /** Stern cabin block: half width, bottom, top, z from, z to. */
  cabin: [1.95, 1.2, 4.2, -8.0, -3.8] as [number, number, number, number, number],
  halfBreadth(u: number): number {
    return u < 0.4
      ? 2.5 * (0.78 + 0.22 * Math.sin((u / 0.4) * (Math.PI / 2)))
      : 2.5 * Math.pow(Math.max(0, Math.cos(((u - 0.4) / 0.6) * (Math.PI / 2))), 0.75);
  },
  sheerHeight(u: number): number {
    const d = (u - 0.45) / 0.55;
    return 2.95 + d * d * (u < 0.45 ? 1.5 : 1.0);
  },
  keelRise(u: number): number {
    return u > 0.78 ? Math.pow((u - 0.78) / 0.22, 2) * 1.9 : 0;
  },
  /** How far up the side (0 keel, 1 gunwale) a given height is at station u. */
  girthAtHeight(u: number, y: number): number {
    const y0 = SHIP_HULL.keelRise(u);
    const t = THREE.MathUtils.clamp((y - y0) / (SHIP_HULL.sheerHeight(u) - y0), 0, 1);
    return Math.acos(1 - t) / (Math.PI / 2);
  },
  /** Half width of the hull at station u and girth g. */
  widthAt(u: number, g: number): number {
    return SHIP_HULL.halfBreadth(u) * Math.pow(Math.sin(g * (Math.PI / 2)), 0.72);
  },
  isBreached(u: number, g: number, side: number): boolean {
    if (side === 1 && u > 0.37 && u < 0.57 && g > 0.3) return true; // swim-through
    if (side === -1 && u > 0.6 && u < 0.7 && g > 0.5) return true; // torn bow quarter
    if (side === -1 && u > 0.2 && u < 0.27 && g > 0.25 && g < 0.6) return true; // shot hole
    return g > 0.86 && Math.sin(u * 41 + side * 1.7) > 0.25; // ragged, rotted gunwale
  },
};

export function createShipwreck(
  position: [number, number, number],
  rotY: number,
  scale: number,
  textures: OceanTextureLibrary
): THREE.Group {
  const wreck = new THREE.Group();
  wreck.position.set(position[0], position[1], position[2]);
  wreck.rotation.y = rotY;
  wreck.rotation.z = 0.14; // Realistic resting list on the seabed
  wreck.scale.setScalar(scale);

  const hullMat = new THREE.MeshStandardMaterial({
    map: textures.woodAlbedo,
    bumpMap: textures.woodAlbedo,
    bumpScale: 0.045,
    roughness: 0.78,
    metalness: 0.06,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x264638,
    roughness: 0.62,
    metalness: 0.15,
  });
  const brassMat = new THREE.MeshPhysicalMaterial({
    color: 0xc8963e,
    roughness: 0.28,
    metalness: 0.86,
    clearcoat: 0.5,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.5,
    metalness: 0.8,
  });
  const sailMat = new THREE.MeshStandardMaterial({
    color: 0xd6cfc2,
    roughness: 0.88,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.74,
  });

  // 1. Planked hull. A real ship's side curves up and out from the keel to the gunwale,
  // widest amidships and drawn in to a point at the bow. The shell is built station by
  // station along the length, then broken open in places so it reads as a wreck: a large
  // breach to swim through on one side, a smaller one on the other, and a ragged top edge.
  const HULL_STERN_Z = SHIP_HULL.sternZ;
  const HULL_LENGTH = SHIP_HULL.length;
  const STATIONS = 28;
  const GIRTH_STEPS = 9;
  const { halfBreadth, sheerHeight, keelRise, isBreached } = SHIP_HULL;
  /** Point on the hull skin: u runs stern to bow, g runs keel to gunwale, side is -1 or 1. */
  const hullPoint = (u: number, g: number, side: number, out = new THREE.Vector3()) => {
    const y0 = keelRise(u);
    return out.set(
      side * SHIP_HULL.widthAt(u, g),
      y0 + (sheerHeight(u) - y0) * (1 - Math.cos(g * (Math.PI / 2))),
      HULL_STERN_Z + u * HULL_LENGTH
    );
  };

  const hullPositions: number[] = [];
  const hullUvs: number[] = [];
  const corner = new THREE.Vector3();
  const pushCorner = (u: number, g: number, side: number) => {
    hullPoint(u, g, side, corner);
    hullPositions.push(corner.x, corner.y, corner.z);
    hullUvs.push(u * 5, g * 1.6);
  };
  [-1, 1].forEach((side) => {
    for (let i = 0; i < STATIONS; i++) {
      for (let j = 0; j < GIRTH_STEPS; j++) {
        const u0 = i / STATIONS;
        const u1 = (i + 1) / STATIONS;
        const g0 = j / GIRTH_STEPS;
        const g1 = (j + 1) / GIRTH_STEPS;
        if (isBreached((u0 + u1) / 2, (g0 + g1) / 2, side)) continue;
        pushCorner(u0, g0, side);
        pushCorner(u1, g0, side);
        pushCorner(u1, g1, side);
        pushCorner(u0, g0, side);
        pushCorner(u1, g1, side);
        pushCorner(u0, g1, side);
      }
    }
  });
  const hullGeo = new THREE.BufferGeometry();
  hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(hullPositions, 3));
  hullGeo.setAttribute('uv', new THREE.Float32BufferAttribute(hullUvs, 2));
  hullGeo.computeVertexNormals();
  const hullSkinMat = hullMat.clone();
  hullSkinMat.side = THREE.DoubleSide;
  // Timbers dissolve right in front of the lens, so swimming inside the hull stays visible.
  [hullMat, hullSkinMat, trimMat, sailMat].forEach((mat) => {
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = withNearCameraFade(shader.fragmentShader);
    };
  });
  const hullSkin = new THREE.Mesh(hullGeo, hullSkinMat);
  hullSkin.castShadow = true;
  hullSkin.receiveShadow = true;
  wreck.add(hullSkin);

  // Frames (ribs) inside the planking, following the same curve. They show through the
  // breaches, and a few stand proud of the rotted gunwale.
  [0.08, 0.2, 0.32, 0.42, 0.47, 0.52, 0.57, 0.66, 0.76, 0.86].forEach((u, idx) => {
    [-1, 1].forEach((side) => {
      const reach = idx % 3 === 0 ? 1.12 : 1.0;
      const curvePoints = Array.from({ length: 9 }, (_, k) => {
        const point = hullPoint(u, Math.min(1, (k / 8) * reach), side);
        point.x *= 0.95;
        if ((k / 8) * reach > 1) point.y += ((k / 8) * reach - 1) * 3.2;
        return point;
      });
      const rib = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curvePoints), 16, 0.11, 6),
        hullMat
      );
      rib.castShadow = true;
      wreck.add(rib);
    });
  });

  // Keel timber along the bottom, raked stem post at the bow, and the rudder.
  const keel = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.5, 13.4), hullMat);
  keel.position.set(0, -0.12, HULL_STERN_Z + 6.6);
  keel.castShadow = true;
  wreck.add(keel);

  const stemFoot = hullPoint(0.8, 0, 1);
  const stemHead = hullPoint(1, 1, 1);
  stemHead.y += 0.7;
  const stem = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, stemFoot.y - 0.1, stemFoot.z),
        new THREE.Vector3(0, hullPoint(0.93, 0, 1).y, hullPoint(0.93, 0, 1).z + 0.15),
        new THREE.Vector3(0, hullPoint(1, 0.6, 1).y, stemHead.z + 0.12),
        new THREE.Vector3(0, stemHead.y, stemHead.z + 0.05),
      ]),
      14,
      0.2,
      6
    ),
    hullMat
  );
  stem.castShadow = true;
  wreck.add(stem);

  const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.0, 1.3), trimMat);
  rudder.position.set(0, 1.5, HULL_STERN_Z - 0.7);
  rudder.rotation.y = 0.28; // Turned rudder blade
  wreck.add(rudder);

  // 2. Main deck, cut to the hull's outline so it never sticks out through the sides.
  const DECK_Y = SHIP_HULL.deckY;
  const deckFrom = SHIP_HULL.deckFrom;
  const deckTo = SHIP_HULL.deckTo;
  const deckOutline = new THREE.Shape();
  const deckSteps = 18;
  // Width of the hull at deck height, a touch inside the planking.
  const deckHalfWidth = (u: number) =>
    SHIP_HULL.widthAt(u, SHIP_HULL.girthAtHeight(u, DECK_Y)) * 0.96;
  for (let k = 0; k <= deckSteps; k++) {
    const u = deckFrom + ((deckTo - deckFrom) * k) / deckSteps;
    const z = HULL_STERN_Z + u * HULL_LENGTH;
    if (k === 0) deckOutline.moveTo(deckHalfWidth(u), z);
    else deckOutline.lineTo(deckHalfWidth(u), z);
  }
  for (let k = deckSteps; k >= 0; k--) {
    const u = deckFrom + ((deckTo - deckFrom) * k) / deckSteps;
    deckOutline.lineTo(-deckHalfWidth(u), HULL_STERN_Z + u * HULL_LENGTH);
  }
  deckOutline.closePath();
  // A jagged gap where the deck has fallen in above the big breach.
  const collapse = new THREE.Path();
  const [holeX0, holeX1, holeZ0, holeZ1] = SHIP_HULL.deckCollapse;
  collapse.moveTo(holeX0, holeZ0 + 0.5);
  collapse.lineTo(holeX0 + 0.9, holeZ0);
  collapse.lineTo(holeX1, holeZ0 + 0.3);
  collapse.lineTo(holeX1 - 0.2, holeZ1 - 0.4);
  collapse.lineTo(holeX0 + 0.8, holeZ1);
  collapse.lineTo(holeX0 + 0.2, holeZ1 - 0.9);
  collapse.closePath();
  deckOutline.holes.push(collapse);
  const deckGeo = new THREE.ExtrudeGeometry(deckOutline, { depth: 0.16, bevelEnabled: false });
  // Shape is drawn in (x, z); lay it flat so its thickness runs down from deck height.
  deckGeo.rotateX(Math.PI / 2);
  const deck = new THREE.Mesh(deckGeo, hullMat);
  deck.position.y = DECK_Y;
  deck.receiveShadow = true;
  wreck.add(deck);

  // Midship Cargo Hatch Frame
  const hatchFrame = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.38, 2.4), trimMat);
  hatchFrame.position.set(0, 2.75, 1.1);
  wreck.add(hatchFrame);

  // 4. Four Bronze Naval Cannons on Wooden Gun Carriages (2 Port, 2 Starboard)
  [
    [-1.85, 3.6, -1],
    [1.85, 3.6, 1],
    [-1.95, -1.8, -1],
    [1.95, -1.8, 1],
  ].forEach(([cx, cz, sideDir]) => {
    const cannonGroup = new THREE.Group();
    cannonGroup.position.set(cx, 2.78, cz);
    cannonGroup.rotation.y = sideDir === 1 ? Math.PI / 2 : -Math.PI / 2;

    const carriage = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.32, 0.95), trimMat);
    carriage.position.y = 0.16;
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.18, 1.35, 12),
      ironMat
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.36, 0.2);
    cannonGroup.add(carriage, barrel);
    wreck.add(cannonGroup);
  });

  // 5. Elevated Stern Captain's Cabin, Quarterdeck Balustrade & Bevelled Gallery Windows
  const sternCabin = new THREE.Mesh(new THREE.BoxGeometry(3.9, 3.0, 4.2), hullMat);
  sternCabin.position.set(0, 2.7, -5.9);
  sternCabin.castShadow = true;
  wreck.add(sternCabin);

  // Quarterdeck carved wooden balustrade railings
  for (let b = -4; b <= 4; b++) {
    const baluster = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.75, 8), trimMat);
    baluster.position.set(b * 0.48, 4.55, -3.85);
    wreck.add(baluster);
  }
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.12, 0.16), brassMat);
  topRail.position.set(0, 4.92, -3.85);
  wreck.add(topRail);

  // Stern Gallery Multi-Paned Windows with Brass Mullions
  for (let w = -1; w <= 1; w++) {
    const windowGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.82, 1.18, 0.16),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.75,
        roughness: 0.18,
      })
    );
    windowGlow.position.set(w * 1.18, 2.85, -8.02);
    wreck.add(windowGlow);

    const brassFrame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.28, 0.12), brassMat);
    brassFrame.position.set(w * 1.18, 2.85, -8.0);
    wreck.add(brassFrame);
  }

  // 6. Bowsprit Spar & Carved Sea-Nymph / Scroll Figurehead at Bow
  const bowsprit = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.3, 6.8, 12), trimMat);
  bowsprit.rotation.x = Math.PI * 0.34;
  bowsprit.position.set(0, 3.25, 9.4);
  wreck.add(bowsprit);

  const figurehead = new THREE.Mesh(new THREE.TorusKnotGeometry(0.32, 0.09, 32, 8), brassMat);
  figurehead.position.set(0, 2.55, 8.2);
  wreck.add(figurehead);

  // 7. Masts, Crow's Nest Lookout Basket, Rope Shroud Rigging, & Billowed Tattered Sails
  [
    { z: 2.4, h: 10.8, hasCrowsNest: true },
    { z: -2.4, h: 12.2, hasCrowsNest: false },
  ].forEach((mastCfg, idx) => {
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.36, mastCfg.h, 14),
      hullMat
    );
    mast.position.set(0, mastCfg.h * 0.5 + 0.5, mastCfg.z);
    mast.castShadow = true;
    wreck.add(mast);

    if (mastCfg.hasCrowsNest) {
      const basket = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.48, 0.75, 14),
        trimMat
      );
      basket.position.set(0, mastCfg.h * 0.82, mastCfg.z);
      wreck.add(basket);
    }

    // Rope shroud stays down to port and starboard gunwales
    [-1, 1].forEach((side) => {
      const shroud = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, mastCfg.h * 0.78, 6),
        trimMat
      );
      shroud.position.set(side * 1.15, mastCfg.h * 0.42, mastCfg.z);
      shroud.rotation.z = side * 0.24;
      wreck.add(shroud);
    });

    const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 7.2, 12), trimMat);
    yard.rotation.z = Math.PI / 2;
    yard.rotation.y = idx === 0 ? 0.22 : -0.18;
    yard.position.set(0, mastCfg.h * 0.7, mastCfg.z);
    wreck.add(yard);

    // Curved billowed sail geometry
    const sailGeo = new THREE.PlaneGeometry(5.8, 3.4, 12, 8);
    const sAttr = sailGeo.attributes.position;
    for (let s = 0; s < sAttr.count; s++) {
      const sx = sAttr.getX(s);
      const sy = sAttr.getY(s);
      const billow = Math.cos((sx / 5.8) * Math.PI) * Math.cos((sy / 3.4) * Math.PI) * 0.55;
      sAttr.setZ(s, billow);
    }
    sailGeo.computeVertexNormals();

    const sail = new THREE.Mesh(sailGeo, sailMat);
    sail.position.set(0, mastCfg.h * 0.7 - 1.75, mastCfg.z + 0.18);
    sail.rotation.y = idx === 0 ? 0.22 : -0.18;
    wreck.add(sail);
  });

  // 8. Detailed 8-Spoke Ship's Helm Wheel & Brass Binnacle Compass on Quarterdeck
  const helmGroup = new THREE.Group();
  helmGroup.position.set(0, 4.65, -4.35);
  wreck.add(helmGroup);

  const helmStand = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.9, 0.28), hullMat);
  helmStand.position.y = -0.35;
  const helmRim = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.065, 10, 24), brassMat);
  helmGroup.add(helmStand, helmRim);

  for (let sp = 0; sp < 8; sp++) {
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 1.55, 8), hullMat);
    spoke.rotation.z = (sp * Math.PI) / 4;
    helmGroup.add(spoke);
  }

  // 9. Multi-Fluke Admiralty Iron Anchor & Chain Links at Bow
  const anchorGroup = new THREE.Group();
  anchorGroup.position.set(2.45, 0.85, 6.9);
  anchorGroup.rotation.z = 0.45;
  const anchorShank = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.9, 10), ironMat);
  const anchorCrown = new THREE.Mesh(
    new THREE.TorusGeometry(0.72, 0.13, 10, 18, Math.PI),
    ironMat
  );
  anchorCrown.rotation.z = Math.PI;
  anchorCrown.position.y = -0.25;
  anchorGroup.add(anchorShank, anchorCrown);
  wreck.add(anchorGroup);

  // 9B. Barnacles crusting the planking, in clusters, thickest low on the hull.
  const barnacleParts: THREE.BufferGeometry[] = [];
  const outward = new THREE.Vector3();
  const upAxis = new THREE.Vector3(0, 1, 0);
  const barnacleTurn = new THREE.Quaternion();
  const seeded = (n: number) => {
    const v = Math.sin(n * 53.13 + 2.7) * 43758.5453;
    return v - Math.floor(v);
  };
  for (let k = 0; k < 190; k++) {
    const cluster = Math.floor(k / 9);
    const u = 0.06 + seeded(cluster) * 0.84 + (seeded(k + 300) - 0.5) * 0.035;
    const g = 0.15 + seeded(cluster + 60) * 0.55 + (seeded(k + 400) - 0.5) * 0.07;
    const side = cluster % 2 === 0 ? 1 : -1;
    if (u < 0 || u > 1 || g < 0.05 || g > 0.82 || isBreached(u, g, side)) continue;
    const at = hullPoint(u, g, side);
    // Point each one straight out from the planking.
    const above = hullPoint(u, Math.min(1, g + 0.04), side);
    outward.set(side * (above.y - at.y), -side * (above.x - at.x), 0).normalize();
    const size = 0.035 + seeded(k + 500) * 0.045;
    const barnacle = new THREE.CylinderGeometry(size * 0.45, size, size * 1.1, 6, 1, true);
    barnacle.translate(0, size * 0.5, 0);
    barnacle.applyQuaternion(barnacleTurn.setFromUnitVectors(upAxis, outward));
    barnacle.translate(at.x, at.y, at.z);
    barnacleParts.push(barnacle);
  }
  if (barnacleParts.length) {
    const barnacles = new THREE.Mesh(
      mergeGeometries(barnacleParts),
      new THREE.MeshStandardMaterial({ color: 0xd8d2c0, roughness: 0.85, side: THREE.DoubleSide })
    );
    wreck.add(barnacles);
    barnacleParts.forEach((part) => part.dispose());
  }

  // 9C. Cargo spilled on the seabed beside the hull: barrels, crates, cannonballs, planks.
  const hoopMat = ironMat;
  [
    [3.6, 1.8, 0.4, 1.2],
    [4.3, 2.9, 1.3, 0.2],
    [-3.9, -1.4, 0.9, 1.45],
    [-4.6, 4.2, 0.2, 0.3],
  ].forEach(([bx, bz, turn, tip]) => {
    const barrel = new THREE.Group();
    const staves = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.8, 12), hullMat);
    barrel.add(staves);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 8), hullMat);
    belly.scale.set(1, 1.05, 1);
    barrel.add(belly);
    [-0.28, 0, 0.28].forEach((hy) => {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(hy === 0 ? 0.345 : 0.31, 0.022, 5, 16), hoopMat);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = hy;
      barrel.add(hoop);
    });
    // Some stand upright, some have rolled onto their sides.
    barrel.rotation.set(0, turn, tip);
    barrel.position.set(bx, tip > 1 ? 0.32 : 0.4, bz);
    wreck.add(barrel);
  });
  [
    [4.9, -0.6, 0.5, 0.75],
    [-3.7, 2.4, 1.1, 0.62],
    [3.4, -3.0, 0.2, 0.55],
  ].forEach(([cx, cz, turn, size]) => {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), hullMat);
    crate.position.set(cx, size / 2 - 0.05, cz);
    crate.rotation.set(0.08, turn, -0.1);
    crate.castShadow = true;
    wreck.add(crate);
    // Iron corner straps
    [-1, 1].forEach((edge) => {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(size * 1.03, 0.05, size * 1.03), trimMat);
      strap.position.set(cx, size / 2 - 0.05 + edge * size * 0.36, cz);
      strap.rotation.copy(crate.rotation);
      wreck.add(strap);
    });
  });
  const ballGeo = new THREE.SphereGeometry(0.13, 10, 8);
  for (let c = 0; c < 9; c++) {
    const ball = new THREE.Mesh(ballGeo, ironMat);
    ball.position.set(
      (c % 2 === 0 ? 1 : -1) * (3.1 + seeded(c + 800) * 2.2),
      0.1,
      -2.5 + seeded(c + 820) * 7
    );
    wreck.add(ball);
  }
  for (let pl = 0; pl < 7; pl++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 1.3 + seeded(pl + 850) * 1.2), hullMat);
    plank.position.set(
      (pl % 2 === 0 ? -1 : 1) * (3.2 + seeded(pl + 860) * 2.8),
      0.05 + seeded(pl + 870) * 0.12,
      -4 + seeded(pl + 880) * 10
    );
    plank.rotation.set(seeded(pl + 890) * 0.3, seeded(pl + 900) * Math.PI, seeded(pl + 910) * 0.25);
    wreck.add(plank);
  }

  // 9D. Weed trailing from the yards and rails, hanging straight down in the still water.
  const weedMat = new THREE.MeshStandardMaterial({
    color: 0x3f8f5a,
    roughness: 0.7,
    side: THREE.DoubleSide,
  });
  weedMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = withNearCameraFade(shader.fragmentShader);
  };
  [
    [-2.6, 7.55, 2.4, 2.2],
    [-1.2, 7.55, 2.4, 1.5],
    [1.4, 7.55, 2.4, 2.6],
    [2.9, 7.55, 2.4, 1.3],
    [-2.3, 8.5, -2.4, 2.4],
    [0.6, 8.5, -2.4, 1.7],
    [2.5, 8.5, -2.4, 2.9],
    [-1.6, 4.9, -3.85, 1.1],
    [1.3, 4.9, -3.85, 0.9],
  ].forEach(([wx, wy, wz, drop], k) => {
    const strand = new THREE.PlaneGeometry(0.16, drop, 1, 6);
    const sp = strand.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const t = 0.5 - sp.getY(i) / drop; // 0 at the top, 1 at the ragged end
      sp.setX(i, sp.getX(i) * (1 - t * 0.6) + Math.sin(t * 5 + k) * 0.07);
      sp.setZ(i, Math.sin(t * 3.5 + k * 1.3) * 0.09);
    }
    strand.computeVertexNormals();
    const weed = new THREE.Mesh(strand, weedMat);
    weed.position.set(wx, wy - drop / 2, wz);
    weed.rotation.y = k * 0.9;
    wreck.add(weed);
  });

  // 10. Living Coral & Sea Fan Encrustations growing on the sunken hull
  const coralColors = [0xf43f5e, 0xfb923c, 0x2dd4bf, 0xc084fc];
  for (let c = 0; c < 8; c++) {
    const coralCluster = new THREE.Mesh(
      [getBrainCoralGeometry(), getTableCoralGeometry(), getBranchCoralGeometry(), getTubeSpongeGeometry()][
        c % 4
      ],
      new THREE.MeshStandardMaterial({
        color: coralColors[c % coralColors.length],
        vertexColors: true,
        map: getCoralSurfaceTexture(),
        bumpMap: getCoralSurfaceTexture(),
        bumpScale: 0.05,
        roughness: 0.6,
      })
    );
    coralCluster.scale.setScalar(0.6 + (c % 3) * 0.22);
    // Growing out from the planking rather than sitting upright in mid-water.
    coralCluster.rotation.z = (c % 2 === 0 ? -1 : 1) * 0.9;
    coralCluster.position.set(
      (c % 2 === 0 ? 1 : -1) * (1.8 + (c % 3) * 0.3),
      1.2 + (c % 4) * 0.55,
      -5.0 + c * 1.45
    );
    wreck.add(coralCluster);
  }

  return wreck;
}

/**
 * 8-Part Tropical Coconut Palm Tree
 */
export function createCoconutPalm(
  x: number,
  y: number,
  z: number,
  height: number,
  leanAngle: number,
  leanDir: number,
  textures: OceanTextureLibrary
): THREE.Group {
  const palm = new THREE.Group();
  palm.position.set(x, y, z);
  palm.rotation.y = leanDir;

  const trunkMat = new THREE.MeshStandardMaterial({
    map: textures.barkAlbedo,
    bumpMap: textures.barkAlbedo,
    bumpScale: 0.04,
    roughness: 0.84,
    metalness: 0.04,
  });
  const frondMat = new THREE.MeshStandardMaterial({
    color: 0x2e7d32,
    roughness: 0.48,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });
  const coconutMat = new THREE.MeshStandardMaterial({
    color: 0x4e342e,
    roughness: 0.45,
    metalness: 0.08,
  });

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(Math.sin(leanAngle) * height * 0.35, height * 0.45, 0),
    new THREE.Vector3(Math.sin(leanAngle) * height * 0.82, height * 0.85, 0),
    new THREE.Vector3(Math.sin(leanAngle) * height, height, 0),
  ]);
  const trunkGeo = new THREE.TubeGeometry(curve, 18, 0.24, 12, false);
  const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  palm.add(trunkMesh);

  const crown = new THREE.Group();
  crown.position.set(Math.sin(leanAngle) * height, height, 0);
  palm.add(crown);

  for (let c = 0; c < 4; c++) {
    const a = (c * Math.PI) / 2;
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), coconutMat);
    nut.scale.set(0.9, 1.15, 0.9);
    nut.position.set(Math.cos(a) * 0.28, -0.18, Math.sin(a) * 0.28);
    crown.add(nut);
  }

  const frondShape = new THREE.Shape();
  frondShape.moveTo(0, 0);
  frondShape.quadraticCurveTo(1.2, 0.45, 2.8, 0.12);
  frondShape.lineTo(3.2, 0);
  frondShape.lineTo(2.8, -0.12);
  frondShape.quadraticCurveTo(1.2, -0.45, 0, 0);

  const frondGeo = new THREE.ShapeGeometry(frondShape, 12);
  const posAttr = frondGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const drop =
      Math.sin((vx / 3.2) * Math.PI * 0.65) * 0.55 - (vx / 3.2) * (vx / 3.2) * 0.85;
    posAttr.setXYZ(i, vx, drop, vy);
  }
  frondGeo.computeVertexNormals();

  for (let f = 0; f < 9; f++) {
    const frondMesh = new THREE.Mesh(frondGeo, frondMat);
    frondMesh.rotation.y = (f / 9) * Math.PI * 2;
    frondMesh.rotation.z = f % 2 === 0 ? 0.18 : -0.08;
    frondMesh.castShadow = true;
    crown.add(frondMesh);
  }

  return palm;
}

/**
 * Environmental Storytelling Landmark Monument Builder
 */
export function createStoryLandmarkModel(
  landmark: StoryLandmark,
  groundY: number,
  textures: OceanTextureLibrary
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(landmark.position[0], groundY, landmark.position[2]);

  if (landmark.id === 'landmark-coconut-nursery') {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0xd6d3d1,
      roughness: 0.85,
      metalness: 0.05,
    });
    const towerMat = new THREE.MeshStandardMaterial({
      map: textures.lighthouseAlbedo,
      roughness: 0.55,
      metalness: 0.05,
    });
    const copperRoofMat = new THREE.MeshPhysicalMaterial({
      color: 0x0d9488,
      roughness: 0.35,
      metalness: 0.55,
      clearcoat: 0.4,
    });
    const lanternGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.95,
      roughness: 0.1,
      clearcoat: 1.0,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      map: textures.woodAlbedo,
      roughness: 0.78,
    });
    const thatchMat = new THREE.MeshStandardMaterial({
      color: 0xc29b61,
      roughness: 0.9,
    });
    const eggMat = new THREE.MeshPhysicalMaterial({
      color: 0xfffbeb,
      roughness: 0.25,
      clearcoat: 0.6,
    });

    const lhGroup = new THREE.Group();
    lhGroup.position.set(-3.2, 0.2, 3.8);
    group.add(lhGroup);

    const foundation = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 2.1, 0.9, 8),
      stoneMat
    );
    foundation.position.y = 0.45;
    foundation.castShadow = true;
    foundation.receiveShadow = true;
    lhGroup.add(foundation);

    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.55, 6.2, 20),
      towerMat
    );
    tower.position.y = 3.9;
    tower.castShadow = true;
    tower.receiveShadow = true;
    lhGroup.add(tower);

    const galleryDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(1.35, 1.25, 0.24, 20),
      stoneMat
    );
    galleryDeck.position.y = 7.05;
    lhGroup.add(galleryDeck);

    const railing = new THREE.Mesh(
      new THREE.TorusGeometry(1.28, 0.05, 8, 24),
      copperRoofMat
    );
    railing.rotation.x = Math.PI / 2;
    railing.position.y = 7.42;
    lhGroup.add(railing);

    const lanternRoom = new THREE.Mesh(
      new THREE.CylinderGeometry(0.78, 0.78, 1.25, 16),
      lanternGlassMat
    );
    lanternRoom.position.y = 7.75;
    lhGroup.add(lanternRoom);

    const cupola = new THREE.Mesh(new THREE.ConeGeometry(1.12, 1.15, 16), copperRoofMat);
    cupola.position.y = 8.9;
    cupola.castShadow = true;
    lhGroup.add(cupola);

    const spire = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), lanternGlassMat);
    spire.position.y = 9.55;
    lhGroup.add(spire);

    const door = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.15, 0.2), woodMat);
    door.position.set(0, 1.4, -1.48);
    lhGroup.add(door);

    const pergolaGroup = new THREE.Group();
    pergolaGroup.position.set(1.8, 0, -0.4);
    group.add(pergolaGroup);

    [
      [-1.3, -1.1],
      [1.3, -1.1],
      [-1.3, 1.1],
      [1.3, 1.1],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.2, 10), woodMat);
      post.position.set(px, 1.1, pz);
      post.castShadow = true;
      pergolaGroup.add(post);
    });

    const thatchRoof = new THREE.Mesh(new THREE.ConeGeometry(2.25, 1.1, 4), thatchMat);
    thatchRoof.rotation.y = Math.PI / 4;
    thatchRoof.scale.set(1.15, 1, 0.95);
    thatchRoof.position.y = 2.65;
    thatchRoof.castShadow = true;
    pergolaGroup.add(thatchRoof);

    const nestRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.75, 0.18, 12, 24),
      new THREE.MeshStandardMaterial({ color: 0xe7c896, roughness: 0.88 })
    );
    nestRing.rotation.x = Math.PI / 2;
    nestRing.position.y = 0.14;
    pergolaGroup.add(nestRing);

    const eggOffsets = [
      [0, 0],
      [0.24, 0.12],
      [-0.24, 0.14],
      [0.18, -0.22],
      [-0.2, -0.2],
      [0.34, -0.08],
      [-0.04, 0.28],
    ];
    eggOffsets.forEach(([ex, ez], idx) => {
      const egg = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), eggMat);
      egg.scale.set(0.95, 1.12, 0.95);
      egg.position.set(ex, 0.22 + (idx === 0 ? 0.08 : 0), ez);
      egg.castShadow = true;
      pergolaGroup.add(egg);
    });

    const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.3, 8), woodMat);
    signPost.position.set(-2.1, 0.65, -1.2);
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.55, 0.1), woodMat);
    signBoard.position.set(-2.1, 1.15, -1.2);
    pergolaGroup.add(signPost, signBoard);

    return group;
  }

  const basaltMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.78,
    metalness: 0.12,
  });
  const jadeRuneMat = new THREE.MeshPhysicalMaterial({
    color: 0x2dd4bf,
    emissive: 0x0d9488,
    emissiveIntensity: 0.65,
    roughness: 0.22,
    clearcoat: 0.85,
  });
  const bronzeMat = new THREE.MeshPhysicalMaterial({
    color: 0xd97706,
    roughness: 0.3,
    metalness: 0.82,
  });

  const baseStep1 = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.2, 0.45, 8), basaltMat);
  baseStep1.position.y = 0.22;
  const baseStep2 = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.65, 0.45, 8), basaltMat);
  baseStep2.position.y = 0.65;
  group.add(baseStep1, baseStep2);

  if (landmark.id === 'landmark-sanctuary-bell') {
    const leftCol = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 3.0, 10), basaltMat);
    leftCol.position.set(-1.1, 2.1, 0);
    const rightCol = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 3.0, 10), basaltMat);
    rightCol.position.set(1.1, 2.1, 0);
    const topArch = new THREE.Mesh(
      new THREE.TorusGeometry(1.1, 0.24, 10, 20, Math.PI),
      basaltMat
    );
    topArch.position.set(0, 3.5, 0);

    const bellCone = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.58, 0.85, 16), bronzeMat);
    bellCone.position.set(0, 2.75, 0);
    const bellClapper = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), jadeRuneMat);
    bellClapper.position.set(0, 2.28, 0);
    group.add(leftCol, rightCol, topArch, bellCone, bellClapper);
  } else {
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 1.1, 8), basaltMat);
    pedestal.position.y = 1.4;
    group.add(pedestal);

    const statueGroup = new THREE.Group();
    statueGroup.position.y = 2.25;
    statueGroup.rotation.x = -0.25;
    group.add(statueGroup);

    const stoneShell = new THREE.Mesh(new THREE.SphereGeometry(0.95, 20, 16), jadeRuneMat);
    stoneShell.scale.set(0.88, 0.42, 1.15);
    const stoneHead = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 14), basaltMat);
    stoneHead.position.set(0, 0.08, 1.18);
    const leftFlip = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.1, 0.38), basaltMat);
    leftFlip.position.set(-0.95, 0, 0.45);
    leftFlip.rotation.y = -0.35;
    const rightFlip = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.1, 0.38), basaltMat);
    rightFlip.position.set(0.95, 0, 0.45);
    rightFlip.rotation.y = 0.35;
    statueGroup.add(stoneShell, stoneHead, leftFlip, rightFlip);
  }

  return group;
}

export function createFriendshipHalo(): { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial } {
  const geo = new THREE.TorusGeometry(0.55, 0.06, 10, 24);
  geo.rotateX(Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 1.45;
  return { mesh, mat };
}

// Backward-compatible alias for any existing reference
/**
 * Vibrant Orange & White Banded Clownfish (Amphiprion ocellaris)
 */
export function createClownfish(): {
  group: THREE.Group;
  tailMesh: THREE.Mesh;
} {
  const group = new THREE.Group();

  const orangeMat = new THREE.MeshPhysicalMaterial({
    color: 0xf97316,
    roughness: 0.28,
    clearcoat: 0.85,
  });

  const whiteStripeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.35,
  });

  const blackTrimMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

  // Rounded ovoid clownfish body
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), orangeMat);
  body.scale.set(0.55, 1.0, 1.45);
  group.add(body);

  // 3 white bands with thin black edges, each fitted to the body's girth at that point.
  // (They used to be one fixed size, and the black ring was larger than the white one, so
  // the white was hidden and the bands stuck out like collars.)
  const bodyHalfLength = 0.16 * 1.45;
  [-0.12, 0.02, 0.15].forEach((zOff) => {
    const girth = 0.16 * Math.sqrt(1 - (zOff / bodyHalfLength) ** 2);
    const addBand = (radius: number, thickness: number, z: number, mat: THREE.Material) => {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, thickness, 14), mat);
      band.scale.set(0.57, 1, 1.0);
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 0, z);
      group.add(band);
    };
    addBand(girth + 0.008, 0.05, zOff, whiteStripeMat);
    addBand(girth + 0.006, 0.012, zOff - 0.031, blackTrimMat);
    addBand(girth + 0.006, 0.012, zOff + 0.031, blackTrimMat);
  });

  // Eyes, dorsal fin and a pair of fluttering-size pectoral fins
  [-1, 1].forEach((side) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), blackTrimMat);
    eye.position.set(side * 0.062, 0.035, 0.175);
    group.add(eye);

    const pectoral = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), orangeMat);
    pectoral.scale.set(0.12, 0.6, 0.9);
    pectoral.position.set(side * 0.09, -0.05, 0.05);
    pectoral.rotation.z = side * 0.7;
    group.add(pectoral);
  });
  const dorsalFin = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 6), orangeMat);
  dorsalFin.scale.set(0.1, 0.55, 1.5);
  dorsalFin.position.set(0, 0.15, -0.02);
  group.add(dorsalFin);

  // Soft paddle-like tail fin
  const tailMesh = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), orangeMat);
  tailMesh.scale.set(0.15, 1.1, 0.65);
  tailMesh.position.set(0, 0, -0.28);
  group.add(tailMesh);

  return { group, tailMesh };
}

/**
 * Tropical Sally Lightfoot / Coral Crab
 * Vibrant carapace shell, stalk eyes, 2 articulated front pincers, and 8 walking legs
 */
export function createCoralCrab(textures: OceanTextureLibrary): {
  group: THREE.Group;
  leftPincer: THREE.Mesh;
  rightPincer: THREE.Mesh;
  legs: THREE.Mesh[];
} {
  const group = new THREE.Group();

  const shellMat = new THREE.MeshStandardMaterial({
    map: textures.crabAlbedo,
    color: 0xffffff,
    roughness: 0.45,
    metalness: 0.1,
  });

  const pincerMat = new THREE.MeshPhysicalMaterial({
    color: 0xdc2626,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.25,
    roughness: 0.32,
    clearcoat: 0.6,
  });

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x09090b });

  // 1. Broad Flat Carapace
  const carapace = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), shellMat);
  carapace.scale.set(1.25, 0.45, 0.95);
  carapace.position.y = 0.12;
  carapace.castShadow = true;
  group.add(carapace);

  // 2. Protruding Stalk Eyes
  [-1, 1].forEach((side) => {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 6), shellMat);
    stalk.position.set(side * 0.12, 0.22, 0.18);
    stalk.rotation.z = side * -0.25;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), eyeMat);
    eye.position.set(side * 0.14, 0.28, 0.2);
    group.add(stalk, eye);
  });

  // 3. Two Articulated Front Pincers (Chelipeds)
  const pincerGeo = new THREE.ConeGeometry(0.08, 0.24, 8);
  pincerGeo.scale(0.65, 1.0, 1.25);
  const leftPincer = new THREE.Mesh(pincerGeo, pincerMat);
  leftPincer.position.set(-0.24, 0.15, 0.24);
  leftPincer.rotation.set(0.45, -0.65, 0.5);

  const rightPincer = new THREE.Mesh(pincerGeo, pincerMat);
  rightPincer.position.set(0.24, 0.15, 0.24);
  rightPincer.rotation.set(0.45, 0.65, -0.5);
  group.add(leftPincer, rightPincer);

  // 4. Eight Walking Legs (4 on each side)
  const legs: THREE.Mesh[] = [];
  [-1, 1].forEach((side) => {
    for (let l = 0; l < 4; l++) {
      const legGeo = new THREE.CylinderGeometry(0.022, 0.012, 0.32, 6);
      const leg = new THREE.Mesh(legGeo, shellMat);
      const lz = 0.12 - l * 0.09;
      leg.position.set(side * 0.28, 0.08, lz);
      leg.rotation.z = side * (0.85 + (l % 2) * 0.25);
      leg.rotation.y = side * (0.4 - l * 0.25);
      group.add(leg);
      legs.push(leg);
    }
  });

  // Pincers and legs move; the shell, eyes and the rest are baked together.
  mergeStaticMeshes(group, [leftPincer, rightPincer, ...legs]);
  return { group, leftPincer, rightPincer, legs };
}

export interface SwayingCoralCluster {
  group: THREE.Group;
  branches: { mesh: THREE.Mesh; baseRot: THREE.Euler; length: number; phase: number }[];
  basePos: THREE.Vector3;
}

export interface SwayingSeaFan {
  mesh: THREE.Mesh;
  baseRot: THREE.Euler;
  basePos: THREE.Vector3;
  phase: number;
}

export interface SwayingAnemone {
  group: THREE.Group;
  tentacles: { mesh: THREE.Mesh; baseRot: THREE.Euler; phase: number }[];
  basePos: THREE.Vector3;
}

/**
 * Branching Staghorn Coral Cluster with Swaying Prongs
 */
export function createStaghornCoral(colorHex: number): SwayingCoralCluster {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.65,
    metalness: 0.05,
  });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 0.85, 8), mat);
  trunk.position.y = 0.42;
  group.add(trunk);

  const branches: { mesh: THREE.Mesh; baseRot: THREE.Euler; length: number; phase: number }[] = [];

  // Antler-like branching prongs mounted with distinct base rotations
  for (let b = 0; b < 6; b++) {
    const branchGeo = new THREE.CylinderGeometry(0.05, 0.095, 0.72, 6);
    branchGeo.translate(0, 0.36, 0); // pivot at base of branch
    const branch = new THREE.Mesh(branchGeo, mat);
    const ba = (b / 6) * Math.PI * 2;
    branch.position.set(Math.cos(ba) * 0.16, 0.72, Math.sin(ba) * 0.16);
    branch.rotation.set(Math.cos(ba) * 0.52, ba * 0.3, Math.sin(ba) * 0.52);
    group.add(branch);
    branches.push({
      mesh: branch,
      baseRot: branch.rotation.clone(),
      length: 0.72,
      phase: b * 0.85,
    });

    // Secondary sub-branch tip for realistic staghorn antler detail
    if (b % 2 === 0) {
      const subGeo = new THREE.CylinderGeometry(0.03, 0.055, 0.42, 6);
      subGeo.translate(0, 0.21, 0);
      const subBranch = new THREE.Mesh(subGeo, mat);
      subBranch.position.set(0, 0.48, 0);
      subBranch.rotation.set(0.35, 0.6, 0.2);
      branch.add(subBranch);
    }
  }

  return { group, branches, basePos: new THREE.Vector3() };
}

/**
 * Soft Waving Sea Anemone (Clownfish home) with Articulated Tentacles
 */
export function createSeaAnemone(colorHex: number): SwayingAnemone {
  const group = new THREE.Group();
  const mat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.35,
    roughness: 0.3,
    clearcoat: 0.7,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.25, 12), mat);
  base.position.y = 0.12;
  group.add(base);

  const tentacles: { mesh: THREE.Mesh; baseRot: THREE.Euler; phase: number }[] = [];
  for (let t = 0; t < 16; t++) {
    const ta = (t / 16) * Math.PI * 2;
    const r = 0.12 + (t % 2) * 0.09;
    const tenGeo = new THREE.ConeGeometry(0.028, 0.48, 6);
    tenGeo.translate(0, 0.24, 0); // pivot at base
    const ten = new THREE.Mesh(tenGeo, mat);
    ten.position.set(Math.cos(ta) * r, 0.25, Math.sin(ta) * r);
    ten.rotation.set(Math.cos(ta) * 0.35, 0, Math.sin(ta) * 0.35);
    group.add(ten);
    tentacles.push({
      mesh: ten,
      baseRot: ten.rotation.clone(),
      phase: t * 0.45,
    });
  }

  return { group, tentacles, basePos: new THREE.Vector3() };
}

let seaFanAlphaTexture: THREE.CanvasTexture | null = null;

/** White-on-black branching pattern shared by every sea fan (deterministic, built once). */
function getSeaFanAlphaTexture(): THREE.CanvasTexture {
  if (seaFanAlphaTexture) return seaFanAlphaTexture;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#fff';
  ctx.lineCap = 'round';

  const branch = (x: number, y: number, angle: number, length: number, width: number, depth: number) => {
    const ex = x + Math.sin(angle) * length;
    const ey = y - Math.cos(angle) * length;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    if (depth === 0) return;
    const spread = 0.34 + (depth % 2) * 0.08;
    branch(ex, ey, angle - spread, length * 0.78, Math.max(2.2, width * 0.72), depth - 1);
    branch(ex, ey, angle + spread, length * 0.78, Math.max(2.2, width * 0.72), depth - 1);
    if (depth > 2) branch(ex, ey, angle, length * 0.7, Math.max(2.2, width * 0.72), depth - 2);
  };
  branch(size / 2, size, 0, 50, 11, 6);

  seaFanAlphaTexture = new THREE.CanvasTexture(canvas);
  return seaFanAlphaTexture;
}

/**
 * Delicate Gorgonian Sea Fan Coral
 */
export function createSeaFan(colorHex: number): SwayingSeaFan {
  const fanGeo = new THREE.PlaneGeometry(1.2, 1.4, 8, 10);
  fanGeo.translate(0, 0.7, 0); // pivot at seabed root
  const fanMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.6,
    side: THREE.DoubleSide,
    // Branching lattice cut-out, so the fan reads as coral rather than a flat card.
    alphaMap: getSeaFanAlphaTexture(),
    alphaTest: 0.5,
  });
  const mesh = new THREE.Mesh(fanGeo, fanMat);
  return {
    mesh,
    baseRot: mesh.rotation.clone(),
    basePos: new THREE.Vector3(),
    phase: Math.random() * Math.PI * 2,
  };
}

export function createMoonJellyfish(colorHex: number): {
  group: THREE.Group;
  bell: THREE.Mesh;
  mat: THREE.MeshPhysicalMaterial;
} {
  const group = new THREE.Group();
  const mat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.55,
    roughness: 0.15,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const bell = new THREE.Mesh(
    new THREE.SphereGeometry(0.48, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.6),
    mat
  );
  group.add(bell);

  for (let t = 0; t < 6; t++) {
    const a = (t / 6) * Math.PI * 2;
    const tentacle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.006, 1.05, 6),
      mat
    );
    tentacle.position.set(Math.cos(a) * 0.22, -0.52, Math.sin(a) * 0.22);
    group.add(tentacle);
  }

  return { group, bell, mat };
}

/**
 * Realistic Tropical Sea Star / Starfish (Linckia laevigata & Protoreaster linckii)
 * - 5 Sculpted tapered arms radiating from central disc with organic camber & curled arm tips
 * - Central raised dorsal dome with distinct madreporite plate
 * - Dual rows of carinal spines & microscopic calcium granule nodes
 * - Ventral ambulacral grooves with miniature suction tube feet
 * - Soft organic breathing respiration / gentle current flexing
 */
export function createStarfish(colorHex: number): {
  group: THREE.Group;
  mat: THREE.MeshPhysicalMaterial;
  armMeshes: THREE.Mesh[];
  baseRotations: THREE.Euler[];
} {
  const group = new THREE.Group();

  const mat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.28,
    roughness: 0.38,
    metalness: 0.04,
    clearcoat: 0.85,
    clearcoatRoughness: 0.18,
  });

  const detailMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.55,
  });

  const tubeFootMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    roughness: 0.7,
  });

  // 1. Central Aboral Disc with Raised Dome
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.12, 16), mat);
  disc.position.y = 0.06;
  group.add(disc);

  // Central Madreporite (filtering sieve plate on aboral surface)
  const madreporite = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.03, 8), detailMat);
  madreporite.position.set(0.06, 0.13, 0.04);
  group.add(madreporite);

  const armMeshes: THREE.Mesh[] = [];
  const baseRotations: THREE.Euler[] = [];

  // 2. Five Sculpted Ray Arms with Ambulacral Rows & Tuberculated Carinal Ridges
  for (let a = 0; a < 5; a++) {
    const angle = (a / 5) * Math.PI * 2;
    const armPivot = new THREE.Group();
    armPivot.position.set(Math.cos(angle) * 0.22, 0.045, Math.sin(angle) * 0.22);
    armPivot.rotation.y = -angle + Math.PI / 2;
    group.add(armPivot);

    // Sculpted ray arm with slight organic upward curvature at the tip
    const armGeo = new THREE.ConeGeometry(0.12, 0.64, 10);
    armGeo.scale(0.88, 1, 0.58);
    armGeo.rotateX(Math.PI / 2);
    armGeo.translate(0, 0, 0.32); // pivot from disc edge

    const arm = new THREE.Mesh(armGeo, mat);
    armPivot.add(arm);
    armMeshes.push(arm);
    baseRotations.push(arm.rotation.clone());

    // Prominent Carinal Spines along the dorsal midline of each arm
    for (let spine = 1; spine <= 4; spine++) {
      const dist = 0.12 + spine * 0.11;
      const spineMesh = new THREE.Mesh(
        new THREE.ConeGeometry(0.024, 0.045, 6),
        detailMat
      );
      spineMesh.position.set(0, 0.065 - spine * 0.008, dist);
      arm.add(spineMesh);

      // Flanking marginal granules (lateral spines)
      [-1, 1].forEach((side) => {
        const granule = new THREE.Mesh(
          new THREE.SphereGeometry(0.016, 6, 6),
          mat
        );
        granule.position.set(side * (0.05 - spine * 0.006), 0.025, dist);
        arm.add(granule);
      });

      // Ventral Ambulacral Suction Tube Feet underneath each arm
      [-1, 1].forEach((side) => {
        const foot = new THREE.Mesh(
          new THREE.CylinderGeometry(0.008, 0.012, 0.035, 6),
          tubeFootMat
        );
        foot.position.set(side * 0.025, -0.04, dist);
        arm.add(foot);
      });
    }
  }

  // Each arm curls as one piece, so its 20 spines, granules and tube feet are baked
  // into it (3 meshes per arm instead of 20).
  armMeshes.forEach((arm) => mergeStaticMeshes(arm));
  return { group, mat, armMeshes, baseRotations };
}

/** Where the Bioluminescent Grotto sits on the seabed (matches the basin in groundHeightAt). */
export const GROTTO_CENTER = { x: -42, z: 30 };

/** Shape of the rock ring, shared by the drawing code and the collision wall. */
export const GROTTO_RING = {
  radius: 17.5,
  // Three wide openings, so the ring frames the basin without ever trapping a turtle.
  gapAngles: [-0.75, 1.35, 3.45],
  gapHalfWidth: 0.4,
};

/**
 * Bioluminescent Grotto: a broken ring of dark basalt spires leaning in over the basin,
 * two entrance arches, and glowing crystals and wall-lichen inside.
 * Layout is deterministic so the collision spires always match what is drawn.
 */
export function createGrotto(
  groundAt: (x: number, z: number) => number,
  withPointLights = true
): {
  group: THREE.Group;
  glowMaterials: THREE.MeshStandardMaterial[];
  motes: THREE.Points;
} {
  const group = new THREE.Group();

  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x232b3d,
    roughness: 0.92,
    metalness: 0.04,
    flatShading: true,
  });
  const glowPalette = [0x22d3ee, 0xa78bfa, 0x34d399, 0xf0abfc];
  const glowMaterials = glowPalette.map(
    (hex) =>
      new THREE.MeshStandardMaterial({
        color: 0x000000,
        emissive: hex,
        emissiveIntensity: 0.9,
        roughness: 0.35,
        fog: false,
      })
  );

  const spireGeo = new THREE.IcosahedronGeometry(1, 1);
  const lichenGeo = new THREE.SphereGeometry(0.16, 8, 6);
  const crystalGeo = new THREE.ConeGeometry(0.22, 1, 5);

  // Cheap repeatable pseudo-random, so the grotto looks the same every visit.
  const rand = (n: number) => {
    const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
    return v - Math.floor(v);
  };

  const ringRadius = GROTTO_RING.radius;
  const spireCount = 22;
  const { gapAngles, gapHalfWidth } = GROTTO_RING;

  for (let i = 0; i < spireCount; i++) {
    const angle = (i / spireCount) * Math.PI * 2;
    const inGap = gapAngles.some((g) => {
      const d = Math.atan2(Math.sin(angle - g), Math.cos(angle - g));
      return Math.abs(d) < gapHalfWidth;
    });
    if (inGap) continue;

    const r = ringRadius + (rand(i) - 0.5) * 2.4;
    const x = GROTTO_CENTER.x + Math.cos(angle) * r;
    const z = GROTTO_CENTER.z + Math.sin(angle) * r;
    const baseY = groundAt(x, z);
    const width = 1.9 + rand(i + 40) * 1.3;
    // Tall, but always capped below the waterline.
    const height = Math.min(6.2 + rand(i + 80) * 2.6, -1.0 - baseY);
    if (height < 2) continue;

    const spire = new THREE.Mesh(spireGeo, rockMat);
    spire.scale.set(width, height * 0.62, width * (0.8 + rand(i + 120) * 0.4));
    spire.position.set(x, baseY + height * 0.42, z);
    spire.rotation.y = rand(i + 160) * Math.PI;
    // Lean the top in toward the middle of the basin.
    const lean = 0.2 + rand(i + 200) * 0.14;
    spire.rotation.z = Math.cos(angle) * lean;
    spire.rotation.x = -Math.sin(angle) * lean;
    spire.castShadow = true;
    spire.receiveShadow = true;
    group.add(spire);

    // Glowing lichen dots on the inward face.
    for (let k = 0; k < 5; k++) {
      const dot = new THREE.Mesh(lichenGeo, glowMaterials[(i + k) % glowMaterials.length]);
      const inward = width * 0.78;
      const side = (rand(i * 7 + k) - 0.5) * width * 0.9;
      dot.position.set(
        x - Math.cos(angle) * inward - Math.sin(angle) * side,
        baseY + 0.8 + rand(i * 13 + k) * height * 0.6,
        z - Math.sin(angle) * inward + Math.cos(angle) * side
      );
      dot.scale.setScalar(0.7 + rand(i * 17 + k) * 1.1);
      group.add(dot);
    }
  }

  // Rock arches framing the two entrances.
  const archGeo = new THREE.TorusGeometry(4.6, 1.0, 6, 14, Math.PI);
  gapAngles.forEach((g) => {
    const ax = GROTTO_CENTER.x + Math.cos(g) * ringRadius;
    const az = GROTTO_CENTER.z + Math.sin(g) * ringRadius;
    const arch = new THREE.Mesh(archGeo, rockMat);
    arch.position.set(ax, groundAt(ax, az) - 0.4, az);
    // The arch spans across the opening, so its plane faces along the ring radius.
    arch.rotation.y = Math.PI / 2 - g;
    arch.castShadow = true;
    group.add(arch);
  });

  // Crystal clusters on the basin floor.
  for (let c = 0; c < 26; c++) {
    const angle = rand(c + 300) * Math.PI * 2;
    const r = 2.5 + rand(c + 340) * 12;
    const cx = GROTTO_CENTER.x + Math.cos(angle) * r;
    const cz = GROTTO_CENTER.z + Math.sin(angle) * r;
    const cy = groundAt(cx, cz);
    const mat = glowMaterials[c % glowMaterials.length];
    for (let k = 0; k < 3; k++) {
      const crystal = new THREE.Mesh(crystalGeo, mat);
      const h = 0.5 + rand(c * 5 + k) * 0.9;
      crystal.scale.set(1, h, 1);
      crystal.position.set(cx + (k - 1) * 0.26, cy + h * 0.45, cz + (rand(c * 9 + k) - 0.5) * 0.4);
      crystal.rotation.z = (k - 1) * 0.32;
      crystal.rotation.x = (rand(c * 3 + k) - 0.5) * 0.4;
      group.add(crystal);
    }
  }

  // Soft coloured light pooling on the floor.
  const lightSpecs: [number, number, number][] = [
    [-8, 4, 0x22d3ee],
    [8, -6, 0xa78bfa],
    [2, 10, 0x34d399],
  ];
  // Every extra light is paid for on every lit surface in the world, so the light
  // graphics mode leaves these out and relies on the glowing crystals alone.
  (withPointLights ? lightSpecs : []).forEach(([dx, dz, hex]) => {
    const lx = GROTTO_CENTER.x + dx;
    const lz = GROTTO_CENTER.z + dz;
    const light = new THREE.PointLight(hex, 7, 16, 1.6);
    light.position.set(lx, groundAt(lx, lz) + 3.2, lz);
    group.add(light);
  });

  // Glowing mushroom-shaped anemones dotted over the floor, and tall tube worms by the rocks.
  const capGeo = new THREE.SphereGeometry(0.3, 12, 7, 0, Math.PI * 2, 0, Math.PI / 2);
  const stalkGeo = new THREE.CylinderGeometry(0.05, 0.08, 0.5, 7);
  const wormGeo = new THREE.CylinderGeometry(0.035, 0.05, 1, 6);
  const frondGeo = new THREE.ConeGeometry(0.13, 0.22, 8, 1, true);
  for (let m = 0; m < 22; m++) {
    const angle = rand(m + 700) * Math.PI * 2;
    const r = 3 + rand(m + 740) * 12.5;
    const mx = GROTTO_CENTER.x + Math.cos(angle) * r;
    const mz = GROTTO_CENTER.z + Math.sin(angle) * r;
    const my = groundAt(mx, mz);
    const mat = glowMaterials[(m + 1) % glowMaterials.length];
    if (m % 3 === 0) {
      // A small stand of tube worms, each tipped with a glowing feathery crown.
      for (let w = 0; w < 4; w++) {
        const h = 0.5 + rand(m * 11 + w) * 0.9;
        const wx = mx + (rand(m * 13 + w) - 0.5) * 0.5;
        const wz = mz + (rand(m * 17 + w) - 0.5) * 0.5;
        const tube = new THREE.Mesh(wormGeo, rockMat);
        tube.scale.y = h;
        tube.position.set(wx, my + h / 2, wz);
        const crown = new THREE.Mesh(frondGeo, mat);
        crown.position.set(wx, my + h + 0.08, wz);
        crown.rotation.x = Math.PI; // opens upward like a flower
        group.add(tube, crown);
      }
    } else {
      const size = 0.7 + rand(m + 780) * 0.9;
      const stalk = new THREE.Mesh(stalkGeo, rockMat);
      stalk.scale.setScalar(size);
      stalk.position.set(mx, my + 0.25 * size, mz);
      const cap = new THREE.Mesh(capGeo, mat);
      cap.scale.set(size, size * 0.7, size);
      cap.position.set(mx, my + 0.48 * size, mz);
      group.add(stalk, cap);
    }
  }

  // Fallen rubble around the foot of the ring.
  const rubbleGeo = getRockGeometry();
  for (let b = 0; b < 18; b++) {
    const angle = rand(b + 900) * Math.PI * 2;
    const r = ringRadius - 2.6 + rand(b + 930) * 1.6;
    const bx = GROTTO_CENTER.x + Math.cos(angle) * r;
    const bz = GROTTO_CENTER.z + Math.sin(angle) * r;
    const boulder = new THREE.Mesh(rubbleGeo, rockMat);
    boulder.scale.setScalar(0.6 + rand(b + 960) * 1.3);
    boulder.position.set(bx, groundAt(bx, bz) + 0.12, bz);
    boulder.rotation.y = rand(b + 990) * Math.PI * 2;
    group.add(boulder);
  }

  // Drifting motes of living light, filling the water inside the ring.
  const moteCount = 160;
  const motePositions = new Float32Array(moteCount * 3);
  const moteColors = new Float32Array(moteCount * 3);
  const moteColor = new THREE.Color();
  for (let i = 0; i < moteCount; i++) {
    const angle = rand(i + 1200) * Math.PI * 2;
    const r = Math.sqrt(rand(i + 1300)) * 15;
    const px = Math.cos(angle) * r;
    const pz = Math.sin(angle) * r;
    motePositions[i * 3] = px;
    motePositions[i * 3 + 1] = groundAt(GROTTO_CENTER.x + px, GROTTO_CENTER.z + pz) + 0.6 + rand(i + 1400) * 6.5;
    motePositions[i * 3 + 2] = pz;
    moteColor.setHex(glowPalette[i % glowPalette.length]);
    moteColors.set([moteColor.r, moteColor.g, moteColor.b], i * 3);
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  moteGeo.setAttribute('color', new THREE.BufferAttribute(moteColors, 3));
  const motes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      size: 0.16,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    })
  );
  motes.position.set(GROTTO_CENTER.x, 0, GROTTO_CENTER.z);
  group.add(motes);

  return { group, glowMaterials, motes };
}
