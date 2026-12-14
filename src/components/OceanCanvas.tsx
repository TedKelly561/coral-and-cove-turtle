import React, { useEffect, useRef, useImperativeHandle, forwardRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CameraMode,
  CollectibleItem,
  ControllerStatus,
  GameHudState,
  GameScreenState,
  StoryLandmark,
  WeatherMood,
  WildlifeSighting,
  FollowMode,
} from '../types/game';
import { createProceduralTextures } from '../three/textures';
import {
  CollectibleObject3D,
  createCollectibleModel,
  createSeaTurtle,
  createStoryLandmarkModel,
  updateCollectibleFade,
} from '../three/models';
import {
  buildOceanWorld,
  getCurrentVectorAt,
  getZoneNameAt,
  groundHeightAt,
  resolveSolidObstacles,
  resolveSoftObstacles,
  grottoDepthFactor,
  isInsideWreck,
  sampleFootprintGround,
} from '../three/world';
import { TurtleBubbleTrailSystem } from '../three/bubbleTrail';
import { mergeStaticMeshes } from '../three/mergeStatic';
import { applyDetailCulling } from '../three/detailCulling';
import { oceanAudio } from '../audio/oceanAudio';

// Module-scope reusable math helpers for Zero GC in the animation loop
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _currentVec = new THREE.Vector3();
const _skyColor = new THREE.Color();
const _underwaterFogColor = new THREE.Color();
const _grottoFogColor = new THREE.Color(0x070b24);

// Fixed palette colours used every frame, created once instead of ~20 times per frame.
const _colorCache = new Map<number, THREE.Color>();
const cachedColor = (hex: number): THREE.Color => {
  let color = _colorCache.get(hex);
  if (!color) {
    color = new THREE.Color(hex);
    _colorCache.set(hex, color);
  }
  return color;
};
const _sunColor = new THREE.Color();
const _hemiSkyColor = new THREE.Color();
const _hemiGroundColor = new THREE.Color();
const _pointerNdc = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();

export interface OceanCanvasHandle {
  captureSnapshot: () => string;
  triggerTurtleSong: (who: 'mom' | 'baby') => void;
  triggerBarrelRoll: (who: 'mom' | 'baby' | 'both') => void;
  triggerMunchSeaweed: () => void;
  setExternalVertical: (dir: number) => void;
  teleportToZone: (x: number, y: number, z: number) => void;
  setTouchSteer: (who: 'mom' | 'baby', turn: number, forward: number) => void;
  setTouchVertical: (who: 'mom' | 'baby', dir: number) => void;
  getPositions: () => { mom: [number, number, number]; baby: [number, number, number] };
  setPositions: (mom: [number, number, number], baby: [number, number, number]) => void;
}

interface OceanCanvasProps {
  screenState: GameScreenState;
  cameraMode: CameraMode;
  dayTimeHours: number;
  autoCycleTime: boolean;
  weatherMood: WeatherMood;
  followMode: FollowMode;
  piggybackActive: boolean;
  collectibles: CollectibleItem[];
  landmarks: StoryLandmark[];
  wildlife: WildlifeSighting[];
  onDiscoverCollectible: (id: string, by: 'mom' | 'baby' | 'both') => void;
  onInspectLandmark: (id: string) => void;
  onMeetWildlife: (id: string, befriended?: boolean) => void;
  onMunchSeaweed: (zoneName: string) => void;
  onUpdateHud: (partial: Partial<GameHudState>) => void;
  onUpdateControllers: (status: ControllerStatus) => void;
  onTogglePause: () => void;
  onTogglePiggyback: () => void;
}

export const OceanCanvas = forwardRef<OceanCanvasHandle, OceanCanvasProps>((props, ref) => {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  const propsRef = useRef(props);
  propsRef.current = props;

  const simRef = useRef<{
    renderer: THREE.WebGLRenderer | null;
    scene: THREE.Scene | null;
    mainCamera: THREE.PerspectiveCamera | null;
    momPos: THREE.Vector3;
    babyPos: THREE.Vector3;
    momCallTimer: number;
    babyCallTimer: number;
    momBarrelRoll: number;
    babyBarrelRoll: number;
    momMunchTimer: number;
    babyMunchTimer: number;
    externalVerticalDir: number;
    touch: Record<'mom' | 'baby', { turn: number; forward: number; vertical: number }>;
    collectibleObjs: CollectibleObject3D[];
    requestMunch: boolean;
    pendingPositions: { mom: THREE.Vector3; baby: THREE.Vector3 } | null;
  }>({
    renderer: null,
    scene: null,
    mainCamera: null,
    momPos: new THREE.Vector3(-2.5, -2.8, 4),
    babyPos: new THREE.Vector3(1.8, -2.5, 5.2),
    momCallTimer: 0,
    babyCallTimer: 0,
    momBarrelRoll: 0,
    babyBarrelRoll: 0,
    momMunchTimer: 0,
    babyMunchTimer: 0,
    externalVerticalDir: 0,
    touch: {
      mom: { turn: 0, forward: 0, vertical: 0 },
      baby: { turn: 0, forward: 0, vertical: 0 },
    },
    collectibleObjs: [],
    requestMunch: false,
    pendingPositions: null,
  });

  useImperativeHandle(ref, () => ({
    captureSnapshot: () => {
      const { renderer, scene, mainCamera } = simRef.current;
      if (!renderer || !scene || !mainCamera) return '';
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, renderer.domElement.width, renderer.domElement.height);
      renderer.render(scene, mainCamera);
      return renderer.domElement.toDataURL('image/png');
    },
    triggerTurtleSong: (who: 'mom' | 'baby') => {
      if (who === 'mom') {
        simRef.current.momCallTimer = 1.6;
        oceanAudio.playTurtleCall(true);
      } else {
        simRef.current.babyCallTimer = 1.6;
        oceanAudio.playTurtleCall(false);
      }
    },
    triggerBarrelRoll: (who: 'mom' | 'baby' | 'both') => {
      if (who === 'mom' || who === 'both') {
        simRef.current.momBarrelRoll = 1.0;
        oceanAudio.playBarrelRollBubbles(true);
      }
      if (who === 'baby' || who === 'both') {
        simRef.current.babyBarrelRoll = 1.0;
        oceanAudio.playBarrelRollBubbles(false);
      }
    },
    triggerMunchSeaweed: () => {
      simRef.current.requestMunch = true;
    },
    setTouchSteer: (who: 'mom' | 'baby', turn: number, forward: number) => {
      simRef.current.touch[who].turn = turn;
      simRef.current.touch[who].forward = forward;
    },
    setTouchVertical: (who: 'mom' | 'baby', dir: number) => {
      simRef.current.touch[who].vertical = dir;
    },
    setExternalVertical: (dir: number) => {
      simRef.current.externalVerticalDir = dir;
    },
    teleportToZone: (x: number, y: number, z: number) => {
      const safeY = Math.max(groundHeightAt(x, z) + 0.85, y);
      simRef.current.momPos.set(x, safeY, z);
      simRef.current.babyPos.set(
        x + 2.4,
        Math.max(groundHeightAt(x + 2.4, z + 1.2) + 0.65, safeY + 0.3),
        z + 1.2
      );
    },
    getPositions: () => ({
      mom: [
        Number(simRef.current.momPos.x.toFixed(2)),
        Number(simRef.current.momPos.y.toFixed(2)),
        Number(simRef.current.momPos.z.toFixed(2)),
      ],
      baby: [
        Number(simRef.current.babyPos.x.toFixed(2)),
        Number(simRef.current.babyPos.y.toFixed(2)),
        Number(simRef.current.babyPos.z.toFixed(2)),
      ],
    }),
    setPositions: (mom, baby) => {
      const valid = (p: unknown): p is [number, number, number] =>
        Array.isArray(p) && p.length === 3 && p.every((v) => typeof v === 'number' && Number.isFinite(v));
      if (!valid(mom) || !valid(baby)) return;
      const place = (p: [number, number, number], clearance: number) => {
        const x = THREE.MathUtils.clamp(p[0], -85, 85);
        const z = THREE.MathUtils.clamp(p[2], -85, 85);
        return new THREE.Vector3(x, Math.max(groundHeightAt(x, z) + clearance, p[1]), z);
      };
      const next = { mom: place(mom, 0.48), baby: place(baby, 0.36) };
      simRef.current.momPos.copy(next.mom);
      simRef.current.babyPos.copy(next.baby);
      // Applied again on the first frame of play: the title screen moves the turtles about.
      simRef.current.pendingPositions = next;
    },
  }));

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    // 1. Software-WebGL Guard & Renderer Initialization (Three.js r160+)
    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    // Light graphics mode for phones, tablets and software rendering: no real-time
    // shadows, no see-through "glass" materials (each costs an extra pass over the whole
    // scene), fewer lights and a lower starting resolution.
    const isTouchDevice = window.matchMedia('(pointer: coarse)').matches;
    const lightGraphics = isSoftwareGl || isTouchDevice;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    // Resolution adapts while playing (see the frame-rate check in the loop).
    const minPixelRatio = isTouchDevice ? 0.7 : 1;
    const maxPixelRatio = isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio, isTouchDevice ? 1.25 : 2);
    let pixelRatio = maxPixelRatio;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = !lightGraphics;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c4a6e);
    const sceneFog = new THREE.FogExp2(0x0c4a6e, 0.015);
    scene.fog = sceneFog;

    // 2. Mandatory Studio Environment Reflection
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const mainCamera = new THREE.PerspectiveCamera(
      58,
      window.innerWidth / window.innerHeight,
      0.2,
      240
    );
    mainCamera.position.set(0, 2.5, 16);

    const splitCamMom = new THREE.PerspectiveCamera(
      58,
      (window.innerWidth * 0.5) / window.innerHeight,
      0.2,
      240
    );
    const splitCamBaby = new THREE.PerspectiveCamera(
      58,
      (window.innerWidth * 0.5) / window.innerHeight,
      0.2,
      240
    );

    // 3. Balanced Studio & Solar Lighting Rig
    const sunKeyLight = new THREE.DirectionalLight(0xfff4d6, 2.4);
    sunKeyLight.position.set(35, 65, 25);
    sunKeyLight.castShadow = !lightGraphics;
    const d = 55;
    sunKeyLight.shadow.camera.left = -d;
    sunKeyLight.shadow.camera.right = d;
    sunKeyLight.shadow.camera.top = d;
    sunKeyLight.shadow.camera.bottom = -d;
    sunKeyLight.shadow.camera.near = 1;
    sunKeyLight.shadow.camera.far = 160;
    sunKeyLight.shadow.mapSize.set(1024, 1024);
    sunKeyLight.shadow.bias = -0.0005;
    sunKeyLight.shadow.normalBias = 0.02;
    scene.add(sunKeyLight);

    const hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x0f766e, 1.35);
    hemiLight.position.set(0, 60, 0);
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.75);
    rimLight.position.set(-40, 25, -45);
    scene.add(rimLight);

    const celestialSphere = new THREE.Mesh(
      new THREE.SphereGeometry(4.5, 20, 20),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, fog: false })
    );
    scene.add(celestialSphere);

    // 4. Procedural Textures, Ocean World, Turtles, Collectibles & Hydrodynamic Bubble Trail System
    const textures = createProceduralTextures(renderer);
    const worldRig = buildOceanWorld(scene, textures, lightGraphics);

    const momTurtle = createSeaTurtle(true, textures);
    const babyTurtle = createSeaTurtle(false, textures);
    scene.add(momTurtle.group, babyTurtle.group);

    // Dedicated Hydrodynamic Flipper-Tip Bubble Trail & Vortex Particle System
    const bubbleTrailSystem = new TurtleBubbleTrailSystem(scene, lightGraphics);

    // When each treasure or landmark was last reported as found. React state is the record
    // of what has been found; this only stops the same find being announced on every frame
    // while that state catches up. The catalog objects themselves are never changed here.
    const reportedAt = new Map<string, number>();
    const justReported = (id: string) => {
      const at = reportedAt.get(id);
      return at !== undefined && performance.now() - at < 1500;
    };
    const isCollected = (id: string) =>
      propsRef.current.collectibles.find((c) => c.id === id)?.discovered ?? false;

    // Collectible 3D Models
    const collectibleObjs: CollectibleObject3D[] = propsRef.current.collectibles.map((item) => {
      const gy = groundHeightAt(item.position[0], item.position[2]);
      const obj = createCollectibleModel(item, textures, gy);
      // Only the lid and the glowing core move on their own; bake the rest.
      const moving: THREE.Object3D[] = [obj.glowCore];
      if (obj.lidPivot) moving.push(obj.lidPivot);
      mergeStaticMeshes(obj.group, moving);
      scene.add(obj.group);
      return obj;
    });

    // Environmental Storytelling Landmark Monuments (including Coconut Cove Lighthouse & Hatchery!)
    const landmarkGroups = propsRef.current.landmarks.map((lm) => {
      const gy = groundHeightAt(lm.position[0], lm.position[2]);
      const grp = createStoryLandmarkModel(lm, gy, textures);
      mergeStaticMeshes(grp);
      scene.add(grp);
      return { landmark: lm, group: grp };
    });

    simRef.current.renderer = renderer;
    simRef.current.scene = scene;
    simRef.current.mainCamera = mainCamera;
    simRef.current.collectibleObjs = collectibleObjs;

    if (lightGraphics) {
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        materials.forEach((mat) => {
          const physical = mat as THREE.MeshPhysicalMaterial;
          if (physical.isMeshPhysicalMaterial) {
            // Clear-coat, rainbow sheen and fabric sheen each add a second lighting
            // pass to every pixel. On a tablet screen they are barely visible.
            physical.clearcoat = 0;
            physical.iridescence = 0;
            physical.sheen = 0;
          }
          if (physical.isMeshPhysicalMaterial && physical.transmission > 0) {
            physical.transmission = 0;
            physical.transparent = true;
            physical.opacity = Math.min(physical.opacity, 0.7);
          }
        });
      });
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, mainCamera);
    }

    // 5. Direct Click/Tap Raycasting on Collectibles ("Select a treasure, and that object should fade away")
    const onPointerDown = (e: PointerEvent) => {
      if (propsRef.current.screenState !== 'playing') return;
      const rect = renderer.domElement.getBoundingClientRect();
      const fracX = (e.clientX - rect.left) / rect.width;
      _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      if (propsRef.current.cameraMode === 'split_screen') {
        // Each half of the screen has its own camera: Mom's on the left, Baby's on the right.
        const leftHalf = fracX < 0.5;
        _pointerNdc.x = (leftHalf ? fracX : fracX - 0.5) * 4 - 1;
        _raycaster.setFromCamera(_pointerNdc, leftHalf ? splitCamMom : splitCamBaby);
      } else {
        _pointerNdc.x = fracX * 2 - 1;
        _raycaster.setFromCamera(_pointerNdc, mainCamera);
      }
      const activeCollectibleGroups = collectibleObjs
        .filter((c) => !isCollected(c.item.id) && !justReported(c.item.id) && c.group.visible)
        .map((c) => c.group);

      const hits = _raycaster.intersectObjects(activeCollectibleGroups, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && !obj.userData?.collectibleId) {
          obj = obj.parent;
        }
        const clickedId = obj?.userData?.collectibleId as string | undefined;
        if (clickedId) {
          const targetObj = collectibleObjs.find((c) => c.item.id === clickedId);
          if (targetObj) {
            reportedAt.set(clickedId, performance.now());
            oceanAudio.playTreasureChime();
            // Emit celebratory rising bubble burst around the selected treasure
            for (let b = 0; b < 24; b++) {
              bubbleTrailSystem.spawnParticle(
                targetObj.group.position
                  .clone()
                  .add(
                    new THREE.Vector3(
                      (Math.random() - 0.5) * 1.4,
                      0.5 + Math.random() * 0.8,
                      (Math.random() - 0.5) * 1.4
                    )
                  ),
                new THREE.Vector3(
                  (Math.random() - 0.5) * 1.8,
                  1.8 + Math.random() * 1.6,
                  (Math.random() - 0.5) * 1.8
                ),
                0.85 + Math.random() * 0.65,
                1.6 + Math.random() * 0.8,
                true,
                0xfde047
              );
            }
            propsRef.current.onDiscoverCollectible(clickedId, 'both');
          }
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    // 6. Responsive Keyboard & Dual Gamepad Input State
    const heldKeys = new Set<string>();
    const justPressedKeys = new Set<string>();
    const prevPadButtons: boolean[][] = [[], []];

    // Keys the game uses that would otherwise also press a focused button or scroll.
    const GAME_KEYS_WITH_BROWSER_ACTIONS = new Set([
      'Space', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
      'PageUp', 'PageDown', 'Slash', 'Period', 'Comma',
    ]);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const code = e.code;
      if (propsRef.current.screenState === 'playing' && GAME_KEYS_WITH_BROWSER_ACTIONS.has(code)) {
        e.preventDefault();
        // Swimming up with Space must not re-press the last button that was clicked.
        if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
      }
      if (!heldKeys.has(code)) {
        justPressedKeys.add(code);
      }
      heldKeys.add(code);
      oceanAudio.init();

      if (code === 'Escape') {
        propsRef.current.onTogglePause();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      heldKeys.delete(e.code);
    };

    const onWindowBlur = () => {
      heldKeys.clear();
      justPressedKeys.clear();
      simRef.current.externalVerticalDir = 0;
      (['mom', 'baby'] as const).forEach((who) => {
        simRef.current.touch[who].turn = 0;
        simRef.current.touch[who].forward = 0;
        simRef.current.touch[who].vertical = 0;
      });
    };

    const onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      renderer.setSize(w, h);
      mainCamera.aspect = w / h;
      mainCamera.updateProjectionMatrix();

      splitCamMom.aspect = (w * 0.5) / h;
      splitCamMom.updateProjectionMatrix();
      splitCamBaby.aspect = (w * 0.5) / h;
      splitCamBaby.updateProjectionMatrix();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    const onVisibilityChange = () => {
      if (document.hidden) onWindowBlur();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('resize', onResize);

    // Kinematics State for Mother ("Kaimana") and Baby ("Lani")
    let momHeading = Math.PI;
    let momPitch = 0;
    let momRoll = 0;
    let momSpeed = 0;
    let prevMomSpeed = 0;
    let momSwimPhase = 0;

    let babyHeading = Math.PI;
    let babyPitch = 0;
    let babyRoll = 0;
    let babySpeed = 0;
    let prevBabySpeed = 0;
    let babySwimPhase = 1.2;

    const camLookTarget = new THREE.Vector3(0, -2.5, 0);
    const splitLookMom = new THREE.Vector3();
    const splitLookBaby = new THREE.Vector3();

    let hudSyncTimer = 0;
    let localSolarHours = propsRef.current.dayTimeHours;
    let lastPropsSolarHours = propsRef.current.dayTimeHours;

    // 7. Software-WebGL Safe Pacing Loop
    let frameId = 0;
    let isDisposed = false;
    let camHeldUnderwater = false;
    let leader: 'mom' | 'baby' | 'none' = 'mom';
    // Seconds since each player last steered. A turtle only starts following after a short
    // pause, so a thumb crossing the middle of a stick does not hand over the lead.
    let p1IdleTime = 10;
    let p2IdleTime = 10;
    const STEER_GRACE = 0.6;
    let lastSteered: 'mom' | 'baby' = 'mom';
    // Last frame's answers, for input handled before this frame's are worked out.
    let babyFollowsPrev = true;
    let momFollowsPrev = false;
    // Moves a follower toward its spot: eases in when close, and when far swims there at
    // a steady pace instead of covering the gap in one jump.
    const FOLLOW_MAX_SPEED = 10;
    const glideToward = (pos: THREE.Vector3, target: THREE.Vector3, dist: number, dt: number) => {
      if (dist < 0.0001) return;
      const step = Math.min(dist * Math.min(1, dt * 3), FOLLOW_MAX_SPEED * dt);
      pos.addScaledVector(_vec3C.copy(target).sub(pos), step / dist);
    };
    // Smoothly turns an angle toward a target the short way round.
    const dampAngle = (current: number, target: number, lambda: number, dt: number) => {
      const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
      return current + diff * (1 - Math.exp(-lambda * dt));
    };
    let wreckCamBlend = 0;
    let momWreckBlend = 0;
    let babyWreckBlend = 0;
    let perfSeconds = 0;
    let perfFrames = 0;
    let perfWarmedUp = false;
    let perfFpsBeforeDrop = 0;
    let perfUselessDrops = 0;
    let perfSettled = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (isDisposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    // Frame-rate readout for testing on a device: add ?fps to the address to show it.
    const fpsReadout = new URLSearchParams(window.location.search).has('fps')
      ? document.createElement('div')
      : null;
    let fpsFrames = 0;
    let fpsSeconds = 0;
    const cullStats = { checked: 0, hidden: 0 };
    if (fpsReadout) {
      fpsReadout.style.cssText =
        'position:fixed;top:4px;left:50%;transform:translateX(-50%);z-index:9999;' +
        'padding:2px 8px;border-radius:6px;background:rgba(0,0,0,0.6);color:#fff;' +
        'font:12px ui-monospace,monospace;pointer-events:none';
      document.body.appendChild(fpsReadout);
    }

    function tick() {
      if (isDisposed) return;
      const rawDt = clock.getDelta();
      const dt = Math.min(rawDt, 0.05);

      if (fpsReadout) {
        fpsFrames += 1;
        fpsSeconds += rawDt;
        if (fpsSeconds >= 0.5) {
          fpsReadout.textContent =
            `${Math.round(fpsFrames / fpsSeconds)} fps · ` +
            `${renderer.info.render.calls} draws · ${cullStats.hidden} skipped · ` +
            `res ${pixelRatio.toFixed(2)}`;
          fpsFrames = 0;
          fpsSeconds = 0;
        }
      }

      // Adaptive resolution: if the device cannot hold about 42 frames a second,
      // render fewer pixels. Checked every 2 seconds, after a short warm-up, and never
      // while the tab was in the background (a long gap is not a slow frame).
      if (!isSoftwareGl && rawDt < 0.25) {
        perfSeconds += rawDt;
        perfFrames += 1;
        if (perfSeconds >= 2) {
          const fps = perfFrames / perfSeconds;
          if (perfWarmedUp && !perfSettled) {
            if (perfFpsBeforeDrop > 0) {
              // Did the last step down actually help? If two in a row did not, the device
              // is limited by something else (a 30 fps cap, say), so give the pixels back.
              perfUselessDrops = fps < perfFpsBeforeDrop * 1.08 ? perfUselessDrops + 1 : 0;
              perfFpsBeforeDrop = 0;
              if (perfUselessDrops >= 2) {
                pixelRatio = Math.min(maxPixelRatio, pixelRatio + 0.3);
                renderer.setPixelRatio(pixelRatio);
                perfSettled = true;
              }
            }
            if (!perfSettled && fps < 42 && pixelRatio > minPixelRatio) {
              perfFpsBeforeDrop = fps;
              pixelRatio = Math.max(minPixelRatio, pixelRatio - 0.15);
              renderer.setPixelRatio(pixelRatio);
            }
          }
          perfWarmedUp = true;
          perfSeconds = 0;
          perfFrames = 0;
        }
      }
      const elapsed = clock.getElapsedTime();
      const currentProps = propsRef.current;

      if (Math.abs(currentProps.dayTimeHours - lastPropsSolarHours) > 0.05) {
        localSolarHours = currentProps.dayTimeHours;
        lastPropsSolarHours = currentProps.dayTimeHours;
      } else if (currentProps.autoCycleTime && currentProps.screenState === 'playing') {
        localSolarHours = (localSolarHours + dt * 0.066) % 24;
      }

      // Compute Dynamic Day/Night Solar & Lunar Lighting
      const sunAngle = ((localSolarHours - 6) / 24) * Math.PI * 2;
      const sunElev = Math.sin(sunAngle);
      const sunHoriz = Math.cos(sunAngle);

      const dayFactor = THREE.MathUtils.smoothstep(sunElev, -0.22, 0.35);
      const nightFactor = 1.0 - dayFactor;
      const goldenHourFactor = Math.max(0, 1.0 - Math.abs(sunElev - 0.08) * 3.2);

      sunKeyLight.position.set(sunHoriz * 75, Math.max(12, Math.abs(sunElev) * 78), 28);
      celestialSphere.position.set(
        sunHoriz * 115,
        Math.max(8, sunElev >= 0 ? sunElev * 85 : -sunElev * 65),
        -75
      );
      (celestialSphere.material as THREE.MeshBasicMaterial).color.setHex(
        sunElev >= -0.05 ? 0xfef08a : 0xe0f2fe
      );

      const isRainWeather = currentProps.weatherMood === 'gentle_rain';
      const isMistWeather = currentProps.weatherMood === 'misty_morning';

      _sunColor.setHex(0xfffbeb).lerp(cachedColor(0xfb923c), goldenHourFactor * 0.75);
      if (isRainWeather) {
        _sunColor.lerp(cachedColor(0xbae6fd), 0.55);
      } else if (isMistWeather) {
        _sunColor.lerp(cachedColor(0xfde68a), 0.42);
      }
      if (nightFactor > 0.5) {
        _sunColor.lerp(cachedColor(0x38bdf8), (nightFactor - 0.5) * 2);
      }
      sunKeyLight.color.copy(_sunColor);
      const baseSunIntensity = THREE.MathUtils.lerp(0.85, 2.55, dayFactor);
      // Twilight inside the Bioluminescent Grotto: daylight falls away so the glow can read.
      const grottoFactor = grottoDepthFactor(
        simRef.current.momPos.x,
        simRef.current.momPos.y,
        simRef.current.momPos.z
      );
      sunKeyLight.intensity =
        (isRainWeather
          ? baseSunIntensity * 0.62
          : isMistWeather
            ? baseSunIntensity * 0.78
            : baseSunIntensity) *
        (1 - grottoFactor * 0.94);
      hemiLight.intensity = 1.35 * (1 - grottoFactor * 0.86);
      rimLight.intensity = 0.75 * (1 - grottoFactor * 0.8);
      // The studio reflection map is a constant fill light. Left alone it keeps the
      // whole world daylight-bright at night and inside the grotto.
      scene.environmentIntensity =
        THREE.MathUtils.lerp(0.35, 1.0, dayFactor) * (1 - grottoFactor * 0.85);

      _hemiSkyColor
        .setHex(0x0f172a)
        .lerp(cachedColor(0x7dd3fc), dayFactor)
        .lerp(cachedColor(0xfda4af), goldenHourFactor * 0.45);
      if (isRainWeather) {
        _hemiSkyColor.lerp(cachedColor(0x64748b), 0.55 * dayFactor);
      } else if (isMistWeather) {
        _hemiSkyColor.lerp(cachedColor(0xe2e8f0), 0.6 * dayFactor);
      }
      _hemiGroundColor.setHex(0x042f2e).lerp(cachedColor(0x0d9488), dayFactor);
      hemiLight.color.copy(_hemiSkyColor);
      hemiLight.groundColor.copy(_hemiGroundColor);

      // Poll PC Gamepads
      const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
      // The first connected controller is Mom's and the second is Baby's, whichever
      // slots the browser put them in.
      let pad1: Gamepad | null = null;
      let pad2: Gamepad | null = null;
      for (let g = 0; g < gamepads.length; g++) {
        const pad = gamepads[g];
        if (!pad || !pad.connected) continue;
        if (!pad1) pad1 = pad;
        else if (!pad2) {
          pad2 = pad;
          break;
        }
      }

      const applyDeadzone = (val: number, dz = 0.16) =>
        Math.abs(val) < dz ? 0 : (val - Math.sign(val) * dz) / (1 - dz);

      const isPadJustPressed = (pad: Gamepad | null, padIdx: number, btnIdx: number): boolean => {
        if (!pad || !pad.buttons[btnIdx]) return false;
        const pressed = pad.buttons[btnIdx].pressed;
        const wasPressed = prevPadButtons[padIdx][btnIdx] || false;
        prevPadButtons[padIdx][btnIdx] = pressed;
        return pressed && !wasPressed;
      };

      if (isPadJustPressed(pad1, 0, 9) || isPadJustPressed(pad2, 1, 9)) {
        currentProps.onTogglePause();
      }

      const momPos = simRef.current.momPos;
      const babyPos = simRef.current.babyPos;
      let p1Boost = false;
      let p2Boost = false;
      let isSinglePlayerBaby = false;
      let isSinglePlayerMom = false;

      if (currentProps.screenState !== 'playing') {
        // The on-screen sticks are hidden outside play, so a finger that was down when
        // the game paused can never report lifting. Clear it here.
        simRef.current.externalVerticalDir = 0;
        simRef.current.touch.mom.turn = 0;
        simRef.current.touch.mom.forward = 0;
        simRef.current.touch.mom.vertical = 0;
        simRef.current.touch.baby.turn = 0;
        simRef.current.touch.baby.forward = 0;
        simRef.current.touch.baby.vertical = 0;
      } else if (simRef.current.pendingPositions) {
        // Saved positions are applied as play begins (the title screen animates the turtles).
        const pending = simRef.current.pendingPositions;
        simRef.current.pendingPositions = null;
        momPos.copy(pending.mom);
        babyPos.copy(pending.baby);
        p1IdleTime = 10;
        p2IdleTime = 10;
      }

      if (currentProps.screenState === 'playing') {
        // --- PLAYER 1: MOTHER TURTLE ("KAIMANA") INPUT ---
        let p1Turn = 0;
        let p1Forward = 0;
        let p1Vertical = simRef.current.externalVerticalDir;
        let p1Sing = false;
        let p1BarrelRoll = false;
        let p1Munch = simRef.current.requestMunch;
        simRef.current.requestMunch = false;

        // On-screen joystick (touch devices)
        p1Turn -= simRef.current.touch.mom.turn;
        p1Forward += simRef.current.touch.mom.forward;
        p1Vertical += simRef.current.touch.mom.vertical;

        if (heldKeys.has('KeyA')) p1Turn += 1;
        if (heldKeys.has('KeyD')) p1Turn -= 1;
        if (heldKeys.has('KeyW')) p1Forward += 1;
        if (heldKeys.has('KeyS')) p1Forward -= 0.6;
        // Multiple intuitive Up / Down keys for Player 1
        if (heldKeys.has('Space') || heldKeys.has('KeyR')) p1Vertical += 1;
        if (heldKeys.has('KeyC') || heldKeys.has('ShiftLeft') || heldKeys.has('KeyF'))
          p1Vertical -= 1;
        if (heldKeys.has('KeyQ')) p1Boost = true;
        if (justPressedKeys.has('KeyE')) p1Sing = true;
        if (justPressedKeys.has('KeyB') || justPressedKeys.has('KeyV')) p1BarrelRoll = true;
        if (justPressedKeys.has('KeyG')) p1Munch = true;

        if (pad1) {
          const lx = applyDeadzone(pad1.axes[0] || 0);
          const ly = applyDeadzone(pad1.axes[1] || 0);
          const ry = applyDeadzone(pad1.axes[3] || 0);
          p1Turn -= lx;
          p1Forward += -ly;
          p1Vertical += -ry;
          // Gamepad Up: A (0), RT (7), or D-Pad Up (12)
          if (
            pad1.buttons[0]?.pressed ||
            pad1.buttons[7]?.pressed ||
            pad1.buttons[12]?.pressed
          ) {
            p1Vertical += 1;
          }
          // Gamepad Down: B (1), LT (6), or D-Pad Down (13)
          if (
            pad1.buttons[1]?.pressed ||
            pad1.buttons[6]?.pressed ||
            pad1.buttons[13]?.pressed
          ) {
            p1Vertical -= 1;
          }
          // Boost: X (2) or RB (5)
          if (pad1.buttons[2]?.pressed || pad1.buttons[5]?.pressed) p1Boost = true;
          // Sing & Befriend: Y (3)
          if (isPadJustPressed(pad1, 0, 3)) p1Sing = true;
          // Barrel Roll: LB (4) or Right Stick Click (11)
          if (isPadJustPressed(pad1, 0, 4) || isPadJustPressed(pad1, 0, 11)) {
            p1BarrelRoll = true;
          }
        }

        if (p1Sing) {
          simRef.current.momCallTimer = 1.6;
          oceanAudio.playTurtleCall(true);
        }
        if (p1BarrelRoll && simRef.current.momBarrelRoll <= 0.05) {
          simRef.current.momBarrelRoll = 1.0;
          oceanAudio.playBarrelRollBubbles(true);
          // A follower copies the leader's roll.
          if (babyFollowsPrev) {
            simRef.current.babyBarrelRoll = 1.0;
          }
        }
        if (justPressedKeys.has('KeyQ') || isPadJustPressed(pad1, 0, 2)) {
          oceanAudio.playSwimWhoosh();
        }

        // Advance Mother Turtle Physics (with Barrel Roll forward surge)
        const isMomRolling = simRef.current.momBarrelRoll > 0;
        const maxMomSpeed = p1Boost || isMomRolling ? 8.6 : 5.2;
        const targetMomSpeed =
          Math.max(-2.2, Math.min(1, p1Forward + (isMomRolling ? 0.65 : 0))) * maxMomSpeed;
        prevMomSpeed = momSpeed;
        momSpeed = THREE.MathUtils.damp(momSpeed, targetMomSpeed, 4.5, dt);
        momHeading += p1Turn * 1.95 * dt;
        momRoll = THREE.MathUtils.damp(momRoll, -p1Turn * 0.34, 5.0, dt);
        momPitch = THREE.MathUtils.damp(
          momPitch,
          THREE.MathUtils.clamp(-p1Vertical, -1, 1) * 0.42,
          5.0,
          dt
        );

        // While she is tagging along behind Baby, the follow step below moves her.
        if (!momFollowsPrev) {
          momPos.x += Math.sin(momHeading) * momSpeed * dt;
          momPos.z += Math.cos(momHeading) * momSpeed * dt;
        }
        momPos.y += p1Vertical * 3.6 * dt;

        if (getCurrentVectorAt(momPos.x, momPos.y, momPos.z, _currentVec)) {
          const mult = currentProps.weatherMood === 'gentle_currents' ? 1.45 : 0.75;
          momPos.addScaledVector(_currentVec, dt * mult);
        }

        // Strict 5-Point Sand Collision for Mother Turtle
        const momFootprint = sampleFootprintGround(momPos.x, momPos.z, momHeading, 1.5, 1.3);
        // On the beach she rests her belly on the sand and tilts with the slope,
        // instead of hovering above the highest point under her.
        const momLandT = THREE.MathUtils.smoothstep(momFootprint.maxGroundY, -0.2, 0.4);
        const momMinY = THREE.MathUtils.lerp(
          momFootprint.maxGroundY + 0.48,
          momFootprint.restGroundY + 0.36,
          momLandT
        );
        const momMaxY = momFootprint.maxGroundY > 0 ? momMinY : 0.25;
        momPos.y = THREE.MathUtils.clamp(momPos.y, momMinY, Math.max(momMinY, momMaxY));
        if (momLandT > 0) {
          const slopePitch = -Math.atan2(
            momFootprint.noseGroundY - momFootprint.tailGroundY,
            3.0
          );
          momPitch = THREE.MathUtils.lerp(momPitch, slopePitch, momLandT * (1 - Math.exp(-8 * dt)));
        }
        momPos.x = THREE.MathUtils.clamp(momPos.x, -85, 85);
        momPos.z = THREE.MathUtils.clamp(momPos.z, -85, 85);

        // Impassable Solid Obstacles (Shipwrecks & Coconut Cove Lighthouse)
        resolveSolidObstacles(momPos, 1.25);
        resolveSoftObstacles(momPos, 0.8, dt);

        // --- PLAYER 2: BABY TURTLE ("LANI") INPUT & COMPANION FOLLOW ---
        let p2Turn = 0;
        let p2Forward = 0;
        let p2Vertical = simRef.current.externalVerticalDir;
        let p2Sing = false;
        let p2BarrelRoll = false;

        p2Turn -= simRef.current.touch.baby.turn;
        p2Forward += simRef.current.touch.baby.forward;
        p2Vertical += simRef.current.touch.baby.vertical;

        if (heldKeys.has('ArrowLeft')) p2Turn += 1;
        if (heldKeys.has('ArrowRight')) p2Turn -= 1;
        if (heldKeys.has('ArrowUp')) p2Forward += 1;
        if (heldKeys.has('ArrowDown')) p2Forward -= 0.6;
        if (
          heldKeys.has('Enter') ||
          heldKeys.has('Period') ||
          heldKeys.has('PageUp') ||
          heldKeys.has('KeyU')
        ) {
          p2Vertical += 1;
        }
        if (
          heldKeys.has('ShiftRight') ||
          heldKeys.has('Slash') ||
          heldKeys.has('PageDown') ||
          heldKeys.has('KeyK')
        ) {
          p2Vertical -= 1;
        }
        if (heldKeys.has('KeyN')) p2Boost = true;
        if (justPressedKeys.has('KeyM')) p2Sing = true;
        if (justPressedKeys.has('Comma') || justPressedKeys.has('ControlRight')) {
          p2BarrelRoll = true;
        }
        if (justPressedKeys.has('KeyP')) currentProps.onTogglePiggyback();

        if (pad2) {
          const lx = applyDeadzone(pad2.axes[0] || 0);
          const ly = applyDeadzone(pad2.axes[1] || 0);
          const ry = applyDeadzone(pad2.axes[3] || 0);
          p2Turn -= lx;
          p2Forward += -ly;
          p2Vertical += -ry;
          if (
            pad2.buttons[0]?.pressed ||
            pad2.buttons[7]?.pressed ||
            pad2.buttons[12]?.pressed
          ) {
            p2Vertical += 1;
          }
          if (
            pad2.buttons[1]?.pressed ||
            pad2.buttons[6]?.pressed ||
            pad2.buttons[13]?.pressed
          ) {
            p2Vertical -= 1;
          }
          if (pad2.buttons[2]?.pressed || pad2.buttons[5]?.pressed) p2Boost = true;
          if (isPadJustPressed(pad2, 1, 3)) p2Sing = true;
          if (isPadJustPressed(pad2, 1, 4) || isPadJustPressed(pad2, 1, 11)) {
            p2BarrelRoll = true;
          }
        }

        if (p2Sing) {
          simRef.current.babyCallTimer = 1.6;
          oceanAudio.playTurtleCall(false);
        }
        if (p2BarrelRoll && simRef.current.babyBarrelRoll <= 0.05) {
          simRef.current.babyBarrelRoll = 1.0;
          oceanAudio.playBarrelRollBubbles(false);
          if (momFollowsPrev) simRef.current.momBarrelRoll = 1.0;
        }

        const p1HasManualInput =
          Math.abs(p1Turn) > 0.05 ||
          Math.abs(p1Forward) > 0.05 ||
          Math.abs(p1Vertical - simRef.current.externalVerticalDir) > 0.05 ||
          p1Boost ||
          p1BarrelRoll;

        const p2HasManualInput =
          Math.abs(p2Turn) > 0.05 ||
          Math.abs(p2Forward) > 0.05 ||
          Math.abs(p2Vertical - simRef.current.externalVerticalDir) > 0.05 ||
          p2Boost ||
          p2BarrelRoll;

        p1IdleTime = p1HasManualInput ? 0 : p1IdleTime + dt;
        p2IdleTime = p2HasManualInput ? 0 : p2IdleTime + dt;
        const p1Active = p1IdleTime < STEER_GRACE;
        const p2Active = p2IdleTime < STEER_GRACE;
        if (p1Active && !p2Active) lastSteered = 'mom';
        else if (p2Active && !p1Active) lastSteered = 'baby';

        // Riding on Mom's shell: only while Baby's player is not steering her away.
        const isRiding = currentProps.piggybackActive && !p2Active;

        // Who leads. In "auto" it is whoever was steered most recently, so a player who
        // swims only Baby is never pulled back to Mom: Mom comes along behind her instead.
        if (currentProps.followMode === 'mom_leads') leader = 'mom';
        else if (currentProps.followMode === 'baby_leads') leader = 'baby';
        else if (currentProps.followMode === 'free') leader = 'none';
        else {
          if (leader === 'none') leader = lastSteered;
          if (p2Active && !p1Active) leader = 'baby';
          else if (p1Active && !p2Active) leader = 'mom';
          if (isRiding) leader = 'mom';
        }
        // A turtle follows only while its own player is not steering it.
        const babyFollows = leader === 'mom' && !p2Active;
        const momFollows = leader === 'baby' && !p1Active && !isRiding;
        babyFollowsPrev = babyFollows || isRiding;
        momFollowsPrev = momFollows;

        // Camera focus: the fixed Mom and Baby views; the leader while the other tags along;
        // and when the two are far apart with only one being steered, that one.
        const farApart = momPos.distanceTo(babyPos) > 16 && p1Active !== p2Active;
        isSinglePlayerBaby =
          currentProps.cameraMode === 'follow_baby' ||
          momFollows ||
          (farApart && !babyFollows && !isRiding && lastSteered === 'baby');
        isSinglePlayerMom =
          currentProps.cameraMode === 'follow_mom' ||
          babyFollows ||
          isRiding ||
          (farApart && !momFollows && lastSteered === 'mom');

        prevBabySpeed = babySpeed;

        if (isRiding) {
          _vec3A
            .set(0, 0.72, -0.15)
            .applyAxisAngle(_vec3B.set(0, 1, 0), momHeading)
            .add(momPos);
          // Snug on the shell when close; swims over at a steady pace when far away.
          const distToShell = babyPos.distanceTo(_vec3A);
          if (distToShell > 0.0001) {
            const step = Math.min(distToShell * Math.min(1, dt * 10), 12 * dt);
            babyPos.addScaledVector(_vec3C.copy(_vec3A).sub(babyPos), step / distToShell);
          }
          babyHeading = THREE.MathUtils.damp(babyHeading, momHeading, 8, dt);
          babyPitch = THREE.MathUtils.damp(babyPitch, momPitch, 8, dt);
          babyRoll = THREE.MathUtils.damp(babyRoll, momRoll, 8, dt);
          babySpeed = momSpeed;
        } else if (babyFollows) {
          // In Mom-lead mode, Baby glides gently toward Mom without creating any pull or drag on Mom
          _vec3A
            .set(3.1, 0.25, -1.4)
            .applyAxisAngle(_vec3B.set(0, 1, 0), momHeading)
            .add(momPos);
          const distToSlot = babyPos.distanceTo(_vec3A);
          // If Mom is far away (e.g. single-player Mom swimming across the map), Baby swims toward Mom smoothly at its own pace
          // instead of snapping or rubberbanding
          // When she has a long way to go she faces where she is swimming.
          const babyFaceTarget =
            distToSlot > 5 ? Math.atan2(_vec3A.x - babyPos.x, _vec3A.z - babyPos.z) : momHeading;
          glideToward(babyPos, _vec3A, distToSlot, dt);
          babyHeading = dampAngle(babyHeading, babyFaceTarget, 4.5, dt);
          babyPitch = THREE.MathUtils.damp(babyPitch, momPitch, 4.5, dt);
          babyRoll = THREE.MathUtils.damp(
            babyRoll,
            Math.sin(elapsed * 2.2) * 0.12,
            4.0,
            dt
          );
          babySpeed = Math.min(FOLLOW_MAX_SPEED, Math.max(momSpeed, distToSlot * 0.95));
        } else {
          // Independent baby control: Player 2 swims freely with zero tether or pull toward Mom!
          const isBabyRolling = simRef.current.babyBarrelRoll > 0;
          const maxBabySpeed = p2Boost || isBabyRolling ? 8.8 : 5.5;
          const targetBabySpeed =
            Math.max(-2.2, Math.min(1, p2Forward + (isBabyRolling ? 0.65 : 0))) *
            maxBabySpeed;
          babySpeed = THREE.MathUtils.damp(babySpeed, targetBabySpeed, 5.0, dt);
          babyHeading += p2Turn * 2.25 * dt;
          babyRoll = THREE.MathUtils.damp(babyRoll, -p2Turn * 0.38, 5.5, dt);
          babyPitch = THREE.MathUtils.damp(
            babyPitch,
            THREE.MathUtils.clamp(-p2Vertical, -1, 1) * 0.46,
            5.5,
            dt
          );

          babyPos.x += Math.sin(babyHeading) * babySpeed * dt;
          babyPos.z += Math.cos(babyHeading) * babySpeed * dt;
          babyPos.y += p2Vertical * 3.6 * dt;

          if (getCurrentVectorAt(babyPos.x, babyPos.y, babyPos.z, _currentVec)) {
            const mult = currentProps.weatherMood === 'gentle_currents' ? 1.45 : 0.75;
            babyPos.addScaledVector(_currentVec, dt * mult);
          }
        }

        // Strict 5-Point Sand Collision for Baby Turtle
        const babyFootprint = sampleFootprintGround(babyPos.x, babyPos.z, babyHeading, 0.9, 0.8);
        const babyLandT = THREE.MathUtils.smoothstep(babyFootprint.maxGroundY, -0.2, 0.4);
        const babyMinY = THREE.MathUtils.lerp(
          babyFootprint.maxGroundY + 0.36,
          babyFootprint.restGroundY + 0.2,
          babyLandT
        );
        const babyMaxY = babyFootprint.maxGroundY > 0 ? babyMinY : 0.22;
        if (!isRiding) {
          babyPos.y = THREE.MathUtils.clamp(babyPos.y, babyMinY, Math.max(babyMinY, babyMaxY));
          if (babyLandT > 0) {
            const slopePitch = -Math.atan2(
              babyFootprint.noseGroundY - babyFootprint.tailGroundY,
              1.8
            );
            babyPitch = THREE.MathUtils.lerp(
              babyPitch,
              slopePitch,
              babyLandT * (1 - Math.exp(-8 * dt))
            );
          }
        } else {
          babyPos.y = Math.max(babyPos.y, babyMinY);
        }
        babyPos.x = THREE.MathUtils.clamp(babyPos.x, -85, 85);
        babyPos.z = THREE.MathUtils.clamp(babyPos.z, -85, 85);

        // Impassable Solid Obstacles (Shipwrecks & Coconut Cove Lighthouse)
        resolveSolidObstacles(babyPos, 0.65);
        if (!isRiding) resolveSoftObstacles(babyPos, 0.45, dt);

        // Mom tags along when Baby leads: she glides to a spot just behind and beside Baby,
        // at her own pace, and is never dragged while her player is steering.
        if (momFollows) {
          _vec3A
            .set(-3.2, -0.15, -2.0)
            .applyAxisAngle(_vec3B.set(0, 1, 0), babyHeading)
            .add(babyPos);
          const distToSlot = momPos.distanceTo(_vec3A);
          const momFaceTarget =
            distToSlot > 5 ? Math.atan2(_vec3A.x - momPos.x, _vec3A.z - momPos.z) : babyHeading;
          glideToward(momPos, _vec3A, distToSlot, dt);
          momHeading = dampAngle(momHeading, momFaceTarget, 4.5, dt);
          momPitch = THREE.MathUtils.damp(momPitch, babyPitch, 4.5, dt);
          momRoll = THREE.MathUtils.damp(momRoll, Math.sin(elapsed * 1.8) * 0.08, 4.0, dt);
          momSpeed = Math.min(FOLLOW_MAX_SPEED, Math.max(babySpeed, distToSlot * 0.95));
          // Same seabed, surface and obstacle limits as when she is steered.
          const followFootprint = sampleFootprintGround(momPos.x, momPos.z, momHeading, 1.5, 1.3);
          momPos.y = THREE.MathUtils.clamp(
            momPos.y,
            followFootprint.maxGroundY + 0.48,
            Math.max(followFootprint.maxGroundY + 0.48, 0.25)
          );
          resolveSolidObstacles(momPos, 1.25);
          resolveSoftObstacles(momPos, 0.8, dt);
        }

        // Keep the two shells from passing through each other. The follower gives way
        // (Baby, unless Mom is the one following), except while riding on Mom's back.
        if (!isRiding) {
          const sepX = babyPos.x - momPos.x;
          const sepZ = babyPos.z - momPos.z;
          const sepY = babyPos.y - momPos.y;
          const flatDist = Math.hypot(sepX, sepZ);
          const minFlatDist = 2.5;
          if (flatDist < minFlatDist && Math.abs(sepY) < 1.1) {
            // Directly on top of each other: slide out to Mom's side.
            const nx = flatDist > 0.001 ? sepX / flatDist : Math.cos(momHeading);
            const nz = flatDist > 0.001 ? sepZ / flatDist : -Math.sin(momHeading);
            const push = (minFlatDist - flatDist) * Math.min(1, dt * 9);
            if (momFollows) {
              momPos.x -= nx * push;
              momPos.z -= nz * push;
            } else {
              babyPos.x += nx * push;
              babyPos.z += nz * push;
            }
          }
        }

        // --- SEAWEED GRAZING / MUNCHING INTERACTION ---
        worldRig.edibleSeaweedPatches.forEach((patch) => {
          if (patch.amountRemaining <= 0.45) return;
          const dMom = patch.position.distanceTo(momPos);
          const dBaby = patch.position.distanceTo(babyPos);
          const minDist = Math.min(dMom, dBaby);

          // Automatically munch when stopping beside a lush seaweed patch OR pressing Munch button
          const stoppedBesidePatch =
            minDist < 2.85 && Math.abs(momSpeed) < 1.2 && patch.munchAnimTimer <= 0;
          const manualMunchNearPatch = p1Munch && minDist < 6.5;

          if (stoppedBesidePatch || manualMunchNearPatch) {
            p1Munch = false;
            patch.amountRemaining = 0.25;
            patch.munchAnimTimer = 1.2;
            simRef.current.momMunchTimer = 1.1;
            simRef.current.babyMunchTimer = 1.1;
            oceanAudio.playSeaweedMunch();

            // Emit joyful green leaf & bubble particles from the nibbled seaweed
            for (let b = 0; b < 14; b++) {
              bubbleTrailSystem.spawnParticle(
                patch.position
                  .clone()
                  .add(
                    new THREE.Vector3(
                      (Math.random() - 0.5) * 0.8,
                      1.1 + Math.random() * 0.8,
                      (Math.random() - 0.5) * 0.8
                    )
                  ),
                new THREE.Vector3(
                  (Math.random() - 0.5) * 1.4,
                  1.5 + Math.random() * 1.2,
                  (Math.random() - 0.5) * 1.4
                ),
                0.75 + Math.random() * 0.5,
                1.3 + Math.random() * 0.6,
                false,
                b % 2 === 0 ? 0xa3e635 : 0x5eead4
              );
            }
            currentProps.onMunchSeaweed(getZoneNameAt(patch.position.x, patch.position.y, patch.position.z));
          }
        });

        // If user clicked "Munch Seaweed" in the HUD while not right on top of a patch, swim & nibble right where they are!
        if (p1Munch) {
          simRef.current.momMunchTimer = 1.1;
          simRef.current.babyMunchTimer = 1.1;
          oceanAudio.playSeaweedMunch();
          currentProps.onMunchSeaweed(getZoneNameAt(momPos.x, momPos.y, momPos.z));
        }
      } else if (currentProps.screenState === 'title') {
        const tAngle = elapsed * 0.28;
        momPos.set(
          Math.sin(tAngle) * 9,
          -2.6 + Math.sin(elapsed * 0.8) * 0.4,
          Math.cos(tAngle) * 7 - 4
        );
        momHeading = tAngle + Math.PI * 0.5;
        momSpeed = 2.8;

        babyPos.set(
          momPos.x + Math.cos(tAngle) * 2.2,
          momPos.y + 0.35 + Math.sin(elapsed * 1.3) * 0.2,
          momPos.z + Math.sin(tAngle) * 2.2
        );
        babyHeading = momHeading;
        babySpeed = 2.8;
      }

      // 8. Advance Barrel Roll & Munch Timers and Animate Articulated Turtles
      if (simRef.current.momBarrelRoll > 0) {
        simRef.current.momBarrelRoll = Math.max(0, simRef.current.momBarrelRoll - dt * 1.15);
      }
      if (simRef.current.babyBarrelRoll > 0) {
        simRef.current.babyBarrelRoll = Math.max(0, simRef.current.babyBarrelRoll - dt * 1.25);
      }
      if (simRef.current.momMunchTimer > 0) {
        simRef.current.momMunchTimer = Math.max(0, simRef.current.momMunchTimer - dt);
      }
      if (simRef.current.babyMunchTimer > 0) {
        simRef.current.babyMunchTimer = Math.max(0, simRef.current.babyMunchTimer - dt);
      }

      momSwimPhase += dt * (2.2 + Math.abs(momSpeed) * 0.85);
      babySwimPhase += dt * (3.1 + Math.abs(babySpeed) * 1.05);

      const animateTurtleRig = (
        rig: ReturnType<typeof createSeaTurtle>,
        pos: THREE.Vector3,
        heading: number,
        pitch: number,
        roll: number,
        phase: number,
        callTimer: number,
        barrelRollVal: number,
        munchTimer: number
      ) => {
        rig.group.position.copy(pos);
        rig.group.rotation.order = 'YXZ';
        rig.group.rotation.y = heading;
        rig.group.rotation.x = pitch;

        // Smooth 360-degree cosine-eased barrel roll angle
        const barrelAngle =
          barrelRollVal > 0
            ? (1.0 - Math.cos((1.0 - barrelRollVal) * Math.PI)) * Math.PI
            : 0;
        rig.group.rotation.z = roll + barrelAngle;

        const flap = Math.sin(phase) * 0.52;
        const twist = Math.cos(phase) * 0.28;
        rig.frontLeftFlipper.rotation.z = flap;
        rig.frontLeftFlipper.rotation.x = twist;
        rig.frontRightFlipper.rotation.z = -flap;
        rig.frontRightFlipper.rotation.x = twist;

        rig.backLeftFlipper.rotation.x = Math.sin(phase - 1.2) * 0.25;
        rig.backRightFlipper.rotation.x = -Math.sin(phase - 1.2) * 0.25;

        // Adorable 3-bite head nod & beak nibble when munching seaweed!
        if (munchTimer > 0) {
          const nibble = Math.sin(munchTimer * 26);
          rig.headGroup.rotation.x = 0.28 + nibble * 0.22;
          rig.headGroup.position.z = 1.28 + Math.abs(nibble) * 0.1;
          rig.beakMesh.scale.y = 1.0 + nibble * 0.25;
        } else {
          rig.headGroup.rotation.x = 0;
          rig.headGroup.position.z = 1.22;
          rig.beakMesh.scale.y = 1.0;
        }

        rig.headGroup.rotation.y = Math.sin(phase * 0.5) * 0.08;
        rig.tailMesh.rotation.y = Math.cos(phase) * 0.18;

        if (callTimer > 0) {
          const progress = 1.0 - callTimer / 1.6;
          const s = 1.0 + progress * 6.5;
          rig.callRippleMesh.scale.setScalar(s);
          rig.callRippleMat.opacity = (1.0 - progress) * 0.75;
        } else {
          rig.callRippleMat.opacity = 0;
        }
      };

      if (simRef.current.momCallTimer > 0)
        simRef.current.momCallTimer = Math.max(0, simRef.current.momCallTimer - dt);
      if (simRef.current.babyCallTimer > 0)
        simRef.current.babyCallTimer = Math.max(0, simRef.current.babyCallTimer - dt);

      animateTurtleRig(
        momTurtle,
        momPos,
        momHeading,
        momPitch,
        momRoll,
        momSwimPhase,
        simRef.current.momCallTimer,
        simRef.current.momBarrelRoll,
        simRef.current.momMunchTimer
      );
      animateTurtleRig(
        babyTurtle,
        babyPos,
        babyHeading,
        babyPitch,
        babyRoll,
        babySwimPhase,
        simRef.current.babyCallTimer,
        simRef.current.babyBarrelRoll,
        simRef.current.babyMunchTimer
      );

      // Update world matrices of turtles so flipper-tip bubble emitters have exact world coordinates
      momTurtle.group.updateMatrixWorld(true);
      babyTurtle.group.updateMatrixWorld(true);

      // 9. Emit & Update Hydrodynamic Turtle-Trail Bubble Particle System
      const momAccel = Math.max(0, ( Math.abs(momSpeed) - Math.abs(prevMomSpeed) ) / Math.max(0.001, dt));
      const babyAccel = Math.max(0, ( Math.abs(babySpeed) - Math.abs(prevBabySpeed) ) / Math.max(0.001, dt));

      bubbleTrailSystem.emitForTurtle(dt, {
        pos: momPos,
        heading: momHeading,
        pitch: momPitch,
        roll: momRoll,
        speed: momSpeed,
        acceleration: momAccel,
        isBoosting: p1Boost,
        barrelRollProgress: simRef.current.momBarrelRoll,
        isMother: true,
        leftFlipperGroup: momTurtle.frontLeftFlipper,
        rightFlipperGroup: momTurtle.frontRightFlipper,
      });

      bubbleTrailSystem.emitForTurtle(dt, {
        pos: babyPos,
        heading: babyHeading,
        pitch: babyPitch,
        roll: babyRoll,
        speed: babySpeed,
        acceleration: babyAccel,
        isBoosting: p2Boost,
        barrelRollProgress: simRef.current.babyBarrelRoll,
        isMother: false,
        leftFlipperGroup: babyTurtle.frontLeftFlipper,
        rightFlipperGroup: babyTurtle.frontRightFlipper,
      });

      bubbleTrailSystem.update(dt, elapsed);

      // 10. Update Collectibles & Smooth Fade-Away after Selection/Discovery
      let nearbyPrompt: string | null = null;
      const activeCallTimer = Math.max(simRef.current.momCallTimer, simRef.current.babyCallTimer);

      // Check if near an edible seaweed patch
      worldRig.edibleSeaweedPatches.forEach((patch) => {
        if (patch.amountRemaining > 0.55) {
          const dMin = Math.min(
            patch.position.distanceTo(momPos),
            patch.position.distanceTo(babyPos)
          );
          if (dMin < 5.5) {
            nearbyPrompt = 'Pause here or press G / Munch Seaweed to nibble tender kelp!';
          }
        }
      });

      collectibleObjs.forEach((cObj, idx) => {
        const syncedItem = currentProps.collectibles[idx];
        const isDiscovered = syncedItem ? syncedItem.discovered : cObj.item.discovered;
        const alreadyReported = justReported(cObj.item.id);

        if (!cObj.group.visible && isDiscovered && cObj.fadeProgress >= 0.99) {
          return;
        }

        cObj.glowCore.rotation.y += dt * 1.6;
        cObj.glowCore.position.y =
          (cObj.item.category === 'treasure_chest' ? 0.96 : 0.68) +
          Math.sin(elapsed * 2.4 + idx) * 0.08 +
          cObj.fadeProgress * 1.15;

        const dMom = cObj.group.position.distanceTo(momPos);
        const dBaby = cObj.group.position.distanceTo(babyPos);
        const minDist = Math.min(dMom, dBaby);

        if (!isDiscovered && !alreadyReported && minDist < 4.2 && currentProps.screenState === 'playing') {
          const who = dMom < 4.2 && dBaby < 4.2 ? 'both' : dMom < dBaby ? 'mom' : 'baby';
          reportedAt.set(cObj.item.id, performance.now());
          oceanAudio.playTreasureChime();
          for (let k = 0; k < 20; k++) {
            bubbleTrailSystem.spawnParticle(
              cObj.group.position
                .clone()
                .add(
                  new THREE.Vector3(
                    (Math.random() - 0.5) * 1.2,
                    0.5 + Math.random() * 0.6,
                    (Math.random() - 0.5) * 1.2
                  )
                ),
              new THREE.Vector3(
                (Math.random() - 0.5) * 1.5,
                1.6 + Math.random() * 1.4,
                (Math.random() - 0.5) * 1.5
              ),
              0.8 + Math.random() * 0.6,
              1.5 + Math.random() * 0.7,
              true,
              0xfde047
            );
          }
          currentProps.onDiscoverCollectible(cObj.item.id, who);
        } else if (!isDiscovered && !alreadyReported && minDist < 8.5) {
          nearbyPrompt = `Swim close or ${isTouchDevice ? "tap" : "click"} ${cObj.item.name} to collect it`;
        }

        // Smoothly open chest lid AND fade the entire treasure object away once discovered!
        if (isDiscovered) {
          cObj.openProgress = THREE.MathUtils.damp(cObj.openProgress, 1, 5.5, dt);
          if (cObj.lidPivot) {
            cObj.lidPivot.rotation.x = -cObj.openProgress * Math.PI * 0.65;
          }
          // Start fading away right as the lid opens so players see the sparkle and watch it dissolve
          if (cObj.openProgress > 0.35) {
            cObj.fadeProgress = Math.min(1, cObj.fadeProgress + dt * 0.68);
            const opacity = Math.max(0, 1.0 - cObj.fadeProgress);
            cObj.group.position.y = cObj.baseY + cObj.fadeProgress * 0.65;
            cObj.group.scale.setScalar(Math.max(0.01, 1.0 - cObj.fadeProgress * 0.25));
            updateCollectibleFade(cObj, opacity);
          }
        } else {
          cObj.openProgress = 0;
          cObj.fadeProgress = 0;
          cObj.group.position.y = cObj.baseY;
          cObj.group.scale.setScalar(1);
          updateCollectibleFade(cObj, 1);
        }
      });

      // 11. Check Environmental Storytelling Landmarks
      landmarkGroups.forEach(({ landmark, group }) => {
        const syncedLm = currentProps.landmarks.find((l) => l.id === landmark.id);
        const isInspected = syncedLm ? syncedLm.inspected : landmark.inspected;
        const dMin = Math.min(
          group.position.distanceTo(momPos),
          group.position.distanceTo(babyPos)
        );
        if (!isInspected && !justReported(landmark.id) && dMin < 6.2 && currentProps.screenState === 'playing') {
          reportedAt.set(landmark.id, performance.now());
          oceanAudio.playTreasureChime();
          currentProps.onInspectLandmark(landmark.id);
        }
      });

      // 12. Update Interactive Marine Wildlife & Friendship States
      worldRig.syncFriends(currentProps.wildlife);
      const { activeReaction, newlyBefriendedId, seenId, alsoBefriended } =
        worldRig.updateEnvironment(
        dt,
        elapsed,
        momPos,
        babyPos,
        momSpeed,
        babySpeed,
        activeCallTimer,
        nightFactor,
        currentProps.weatherMood
      );

      if (currentProps.screenState === 'playing') {
        if (seenId) currentProps.onMeetWildlife(seenId, false);
        alsoBefriended.forEach((id) => currentProps.onMeetWildlife(id, true));
      }
      if (newlyBefriendedId && currentProps.screenState === 'playing') {
        currentProps.onMeetWildlife(newlyBefriendedId, true);
      }

      if (currentProps.screenState === 'playing') {
        worldRig.mantaRays.forEach((m) => {
          if (
            Math.min(
              m.group.position.distanceTo(momPos),
              m.group.position.distanceTo(babyPos)
            ) < 9.5
          ) {
            currentProps.onMeetWildlife('wildlife-manta', m.befriended);
          }
        });
        worldRig.eagleRays.forEach((r) => {
          if (
            Math.min(
              r.group.position.distanceTo(momPos),
              r.group.position.distanceTo(babyPos)
            ) < 9.5
          ) {
            currentProps.onMeetWildlife('wildlife-manta', r.befriended);
          }
        });
        worldRig.coralCrabs.forEach((c) => {
          if (
            Math.min(
              c.group.position.distanceTo(momPos),
              c.group.position.distanceTo(babyPos)
            ) < 5.5
          ) {
            currentProps.onMeetWildlife('wildlife-crabs', activeCallTimer > 0);
          }
        });
        worldRig.starfishList.forEach((s) => {
          if (
            Math.min(
              s.group.position.distanceTo(momPos),
              s.group.position.distanceTo(babyPos)
            ) < 4.5
          ) {
            currentProps.onMeetWildlife('wildlife-crabs', true);
          }
        });
        worldRig.dolphins.forEach((d) => {
          if (
            Math.min(
              d.group.position.distanceTo(momPos),
              d.group.position.distanceTo(babyPos)
            ) < 11.0
          ) {
            currentProps.onMeetWildlife('wildlife-dolphin', d.befriended);
          }
        });
        if (
          Math.min(
            worldRig.whaleShark.group.position.distanceTo(momPos),
            worldRig.whaleShark.group.position.distanceTo(babyPos)
          ) < 14.0
        ) {
          currentProps.onMeetWildlife('wildlife-whaleshark', worldRig.whaleShark.befriended);
        }
        worldRig.jellyfishList.forEach((j) => {
          if (
            Math.min(
              j.group.position.distanceTo(momPos),
              j.group.position.distanceTo(babyPos)
            ) < 9.5
          ) {
            currentProps.onMeetWildlife('wildlife-jellyfish', activeCallTimer > 0);
          }
        });
        _vec3A.set(12, -3.5, -14);
        if (Math.min(momPos.distanceTo(_vec3A), babyPos.distanceTo(_vec3A)) < 9.5) {
          currentProps.onMeetWildlife('wildlife-reef-school', activeCallTimer > 0);
        }
      }

      // 13. Camera Choreography
      const distBetweenTurtles = momPos.distanceTo(babyPos);

      // How far each turtle's own camera should tuck in: 0 in open water, 1 inside a wreck.
      momWreckBlend = THREE.MathUtils.damp(momWreckBlend, isInsideWreck(momPos) ? 1 : 0, 3.5, dt);
      babyWreckBlend = THREE.MathUtils.damp(
        babyWreckBlend,
        isInsideWreck(babyPos) ? 1 : 0,
        3.5,
        dt
      );
      const lerp = THREE.MathUtils.lerp;

      if (currentProps.screenState === 'title') {
        const camAngle = elapsed * 0.14;
        _vec3A.set(
          Math.sin(camAngle) * 16,
          1.8 + Math.sin(elapsed * 0.4) * 1.2,
          Math.cos(camAngle) * 16
        );
        mainCamera.position.lerp(_vec3A, Math.min(1, dt * 2.5));
        camLookTarget.lerp(momPos, Math.min(1, dt * 3.5));
        mainCamera.lookAt(camLookTarget);
      } else if (currentProps.cameraMode === 'follow_mom') {
        _vec3A
          .set(0, lerp(2.2, 0.75, momWreckBlend), -lerp(7.8, 3.4, momWreckBlend))
          .applyAxisAngle(_vec3B.set(0, 1, 0), momHeading)
          .add(momPos);
        const minCamY = groundHeightAt(_vec3A.x, _vec3A.z) + 0.85;
        _vec3A.y = Math.max(_vec3A.y, minCamY);
        mainCamera.position.lerp(_vec3A, 1 - Math.exp(-4.5 * dt));
        camLookTarget.lerp(momPos, 1 - Math.exp(-6.5 * dt));
        mainCamera.lookAt(camLookTarget);
      } else if (currentProps.cameraMode === 'follow_baby') {
        _vec3A
          .set(0, lerp(1.8, 0.55, babyWreckBlend), -lerp(6.2, 2.6, babyWreckBlend))
          .applyAxisAngle(_vec3B.set(0, 1, 0), babyHeading)
          .add(babyPos);
        const minCamY = groundHeightAt(_vec3A.x, _vec3A.z) + 0.75;
        _vec3A.y = Math.max(_vec3A.y, minCamY);
        mainCamera.position.lerp(_vec3A, 1 - Math.exp(-4.5 * dt));
        camLookTarget.lerp(babyPos, 1 - Math.exp(-6.5 * dt));
        mainCamera.lookAt(camLookTarget);
      } else {
        // If single player is actively swimming one turtle and the other is idle, focus primarily on the active player
        let centerPoint = _vec3C.addVectors(momPos, babyPos).multiplyScalar(0.5);
        let camHeading = momHeading;
        let pullDist = distBetweenTurtles;

        if (isSinglePlayerBaby) {
          centerPoint = babyPos;
          camHeading = babyHeading;
          pullDist = 0;
        } else if (isSinglePlayerMom) {
          centerPoint = momPos;
          camHeading = momHeading;
          pullDist = 0;
        }

        // Inside a shipwreck the camera tucks in close behind the turtle, so it is inside
        // the hull too and the planking is not between the lens and the turtle.
        wreckCamBlend = THREE.MathUtils.damp(
          wreckCamBlend,
          isInsideWreck(centerPoint) ? 1 : 0,
          3.5,
          dt
        );
        const pullBack = THREE.MathUtils.lerp(
          THREE.MathUtils.clamp(8.5 + pullDist * 0.58, 8.5, 26),
          3.4,
          wreckCamBlend
        );
        const liftY = THREE.MathUtils.lerp(
          THREE.MathUtils.clamp(2.6 + pullDist * 0.22, 2.6, 9.5),
          0.75,
          wreckCamBlend
        );

        _vec3A
          .set(0, liftY, -pullBack)
          .applyAxisAngle(_vec3B.set(0, 1, 0), camHeading)
          .add(centerPoint);
        const minCamY = groundHeightAt(_vec3A.x, _vec3A.z) + 0.9;
        _vec3A.y = Math.max(_vec3A.y, minCamY);

        mainCamera.position.lerp(_vec3A, 1 - Math.exp(-3.8 * dt));
        camLookTarget.lerp(centerPoint, 1 - Math.exp(-5.5 * dt));
        mainCamera.lookAt(camLookTarget);
      }

      // While the turtle in focus is properly submerged, hold the camera under the surface
      // too, so the view does not flip between the sky look and the underwater look.
      const camFocusY =
        currentProps.cameraMode === 'follow_baby' || isSinglePlayerBaby ? babyPos.y : momPos.y;
      if (camFocusY < -1.2) camHeldUnderwater = true;
      else if (camFocusY > -0.6) camHeldUnderwater = false;
      if (camHeldUnderwater && mainCamera.position.y > -0.55) {
        const camFloorY = groundHeightAt(mainCamera.position.x, mainCamera.position.z) + 0.5;
        if (camFloorY < -0.55) {
          mainCamera.position.y = -0.55;
          mainCamera.lookAt(camLookTarget);
        }
      }

      const isCamUnderwater = mainCamera.position.y < 0.05;
      oceanAudio.setCameraUnderwater(isCamUnderwater);

      if (isCamUnderwater) {
        _underwaterFogColor
          .setHex(0x041e2e)
          .lerp(cachedColor(0x0d7490), dayFactor)
          .lerp(cachedColor(0x0e7490), goldenHourFactor * 0.35);
        if (isRainWeather) {
          _underwaterFogColor.lerp(cachedColor(0x0b4f63), 0.45);
        } else if (isMistWeather) {
          _underwaterFogColor.lerp(cachedColor(0x158096), 0.35);
        }
        _underwaterFogColor.lerp(_grottoFogColor, grottoFactor * 0.88);
        (scene.background as THREE.Color).copy(_underwaterFogColor);
        sceneFog.color.copy(_underwaterFogColor);
        sceneFog.density =
          (isRainWeather ? 0.019 : isMistWeather ? 0.021 : 0.016) + grottoFactor * 0.012;
      } else {
        _skyColor
          .setHex(0x091526)
          .lerp(cachedColor(0x7dd3fc), dayFactor)
          .lerp(cachedColor(0xfdba74), goldenHourFactor * 0.65);
        if (isRainWeather) {
          _skyColor.lerp(cachedColor(0x475569), 0.65 * dayFactor);
        } else if (isMistWeather) {
          _skyColor.lerp(cachedColor(0xcbd5e1), 0.72 * dayFactor);
        }
        (scene.background as THREE.Color).copy(_skyColor);
        sceneFog.color.copy(_skyColor);
        sceneFog.density = isMistWeather ? 0.0185 : isRainWeather ? 0.011 : 0.0052;
      }

      // 14. Render Scene
      const w = renderer.domElement.clientWidth;
      const h = renderer.domElement.clientHeight;

      if (currentProps.cameraMode === 'split_screen' && currentProps.screenState === 'playing') {
        renderer.setScissorTest(true);

        _vec3A
          .set(0, lerp(2.1, 0.75, momWreckBlend), -lerp(7.2, 3.4, momWreckBlend))
          .applyAxisAngle(_vec3B.set(0, 1, 0), momHeading)
          .add(momPos);
        _vec3A.y = Math.max(_vec3A.y, groundHeightAt(_vec3A.x, _vec3A.z) + 0.85);
        splitCamMom.position.lerp(_vec3A, 1 - Math.exp(-5 * dt));
        splitLookMom.lerp(momPos, 1 - Math.exp(-7 * dt));
        splitCamMom.lookAt(splitLookMom);

        renderer.setViewport(0, 0, Math.floor(w * 0.5), h);
        renderer.setScissor(0, 0, Math.floor(w * 0.5), h);
        applyDetailCulling(scene, splitCamMom, h);
        renderer.render(scene, splitCamMom);

        _vec3A
          .set(0, lerp(1.7, 0.55, babyWreckBlend), -lerp(5.8, 2.6, babyWreckBlend))
          .applyAxisAngle(_vec3B.set(0, 1, 0), babyHeading)
          .add(babyPos);
        _vec3A.y = Math.max(_vec3A.y, groundHeightAt(_vec3A.x, _vec3A.z) + 0.75);
        splitCamBaby.position.lerp(_vec3A, 1 - Math.exp(-5 * dt));
        splitLookBaby.lerp(babyPos, 1 - Math.exp(-7 * dt));
        splitCamBaby.lookAt(splitLookBaby);

        renderer.setViewport(Math.floor(w * 0.5), 0, Math.ceil(w * 0.5), h);
        renderer.setScissor(Math.floor(w * 0.5), 0, Math.ceil(w * 0.5), h);
        applyDetailCulling(scene, splitCamBaby, h);
        renderer.render(scene, splitCamBaby);

        renderer.setScissorTest(false);
      } else {
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, w, h);
        applyDetailCulling(scene, mainCamera, h, cullStats);
        renderer.render(scene, mainCamera);
      }

      justPressedKeys.clear();

      hudSyncTimer += dt;
      if (hudSyncTimer >= 0.22) {
        hudSyncTimer = 0;
        const zoneName = getZoneNameAt(momPos.x, momPos.y, momPos.z);
        const inGentleCurrent = getCurrentVectorAt(momPos.x, momPos.y, momPos.z, _currentVec);
        currentProps.onUpdateHud({
          currentZone: zoneName,
          momDepth: Math.max(0, Number((-momPos.y).toFixed(1))),
          babyDepth: Math.max(0, Number((-babyPos.y).toFixed(1))),
          distanceBetween: Number(distBetweenTurtles.toFixed(1)),
          dayTimeHours: Number(localSolarHours.toFixed(2)),
          inGentleCurrent,
          activeWildlifeReaction: activeReaction,
          nearbyPrompt,
        });

        currentProps.onUpdateControllers({
          p1Connected: Boolean(pad1),
          p1Name: pad1 ? pad1.id.split('(')[0].trim().slice(0, 22) : 'Keyboard (WASD)',
          p2Connected: Boolean(pad2),
          p2Name: pad2 ? pad2.id.split('(')[0].trim().slice(0, 22) : 'Keyboard (Arrows)',
        });
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    frameId = requestAnimationFrame(tick);

    return () => {
      isDisposed = true;
      fpsReadout?.remove();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('resize', onResize);
      bubbleTrailSystem.dispose();
      textures.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={canvasMountRef}
      className="fixed inset-0 w-screen h-screen overflow-hidden pointer-events-auto z-0"
      aria-label="3D Ocean Sanctuary Viewport"
    />
  );
});
