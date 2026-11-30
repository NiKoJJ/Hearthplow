import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CameraZoomPreset,
  FloatingCallout,
  GamePhase,
  HudSnapshot,
  INITIAL_UPGRADES,
  ShiftSummary,
  UPGRADE_CATALOG,
  UpgradeId,
  UpgradeLevels,
  getUpgradeCost,
} from './types';
import { CozySynthAudio } from './sound';
import { ProceduralTextures, createProceduralTextures } from './textures';
import {
  DrivewayMarkerRefs,
  TruckVisualRefs,
  createCocoaPickup,
  createCozyCabin,
  createDrivewayMarker,
  createSnowplowTruck,
  createSnowyPine,
  createStreetLamp,
  createVillageMonument,
  createWoodenFence,
} from './models';
import {
  CellKind,
  DistrictLevelData,
  buildDistrictLevel,
} from './levels';

// Reusable module-scoped math objects (zero per-frame GC)
const _dummy = new THREE.Object3D();
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _colorTmp = new THREE.Color();

interface SnowCellRuntime {
  index: number;
  x: number;
  z: number;
  kind: CellKind;
  drivewayId: number;
  amount: number; // 1 = full snow, 0 = cleared
  visualScale: number;
  baseHeight: number;
  cleared: boolean;
  jitterX: number;
  jitterZ: number;
  rotY: number;
}

interface SnowParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  rotX: number;
  rotY: number;
  colorHex: number;
}

interface SmokeParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
}

interface SaltParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface ActiveCocoa {
  mesh: THREE.Group;
  x: number;
  z: number;
  bobPhase: number;
}

interface ActiveSquall {
  x: number;
  z: number;
  timer: number;
  duration: number;
  ringMesh: THREE.Mesh;
}

interface DrivewayState {
  id: number;
  neighborName: string;
  marker: DrivewayMarkerRefs;
  cellIndices: number[];
  completed: boolean;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onCallout: (callout: FloatingCallout) => void;
  onContextLost: (lost: boolean) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class SnowPlowEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private textures: ProceduralTextures;
  private audio: CozySynthAudio;

  // Lights
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private truckHeadlightLight: THREE.PointLight;

  // Scene groups
  private levelGroup: THREE.Group;
  private outerForestGroup: THREE.Group;
  private truck: TruckVisualRefs;

  // Snow InstancedMesh
  private snowInstanced: THREE.InstancedMesh | null = null;
  private snowCells: SnowCellRuntime[] = [];
  private snowCellLookup: Map<string, number> = new Map();
  private totalSnowCells = 0;
  private clearedSnowCells = 0;

  // Pooled particles
  private snowParticles: SnowParticle[] = [];
  private snowParticleMesh: THREE.InstancedMesh;
  private snowParticleCursor = 0;

  private smokeParticles: SmokeParticle[] = [];
  private smokeParticleMesh: THREE.InstancedMesh;
  private smokeParticleCursor = 0;
  private chimneyPositions: THREE.Vector3[] = [];
  private chimneyEmitAccum = 0;
  private exhaustEmitAccum = 0;

  private saltParticles: SaltParticle[] = [];
  private saltParticleMesh: THREE.InstancedMesh;
  private saltParticleCursor = 0;
  private saltEmitAccum = 0;

  // Ambient falling snow
  private snowfallPoints: THREE.Points;
  private snowfallPositions: Float32Array;
  private snowfallSpeeds: Float32Array;

  // Level dynamic objects
  private levelData!: DistrictLevelData;
  private drivewayStates: DrivewayState[] = [];
  private activeCocoas: ActiveCocoa[] = [];
  private cocoaSpawnTimer = 14;
  private activeSquall: ActiveSquall | null = null;
  private squallCooldown = 18;

  // Game state
  private phase: GamePhase = 'title';
  private shiftNumber = 1;
  private coins = 0;
  private shiftCoinsEarned = 0;
  private totalScore = 0;
  private upgrades: UpgradeLevels = { ...INITIAL_UPGRADES };
  private timeRemaining = 90;
  private timeTotal = 90;
  private lastShiftSummary: ShiftSummary | null = null;

  // Combo state
  private comboMultiplier = 1;
  private comboStreakCount = 0;
  private comboDecayTimer = 0;
  private comboBestThisShift = 1;
  private lastComboAnnounced = 1;

  // Truck physics state
  private truckX = 0;
  private truckZ = 13.6;
  private truckVx = 0;
  private truckVz = 0;
  private truckYaw = -Math.PI / 2;
  private truckSpeed = 0;
  private truckSteerVisual = 0;
  private truckRoll = 0;
  private truckPitch = 0;
  private truckSquash = 0;
  private onIce = false;

  // Boost state
  private boostCharge = 1;
  private isBoosting = false;
  private wasBoosting = false;

  // Juice & camera
  private hitstopTimer = 0;
  private shakeTrauma = 0;
  private camFocus = new THREE.Vector3(0, 0, 0);
  private camFrustumCurrent = 28;
  private cameraZoom: CameraZoomPreset = 'cozy';
  private titleOrbitAngle = Math.PI * 0.25;
  private elapsedTime = 0;

  // Input state
  private heldKeys = new Set<string>();
  private pointerSteerActive = false;
  private pointerDirX = 0;
  private pointerDirY = 0;
  private calloutIdCounter = 1;

  // Loop & lifecycle
  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private hudEmitAccum = 0;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.audio = new CozySynthAudio();

    // Renderer configured per Three.js skill studio standards
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      Math.max(1, container.clientWidth),
      Math.max(1, container.clientHeight),
    );
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // Scene & Studio IBL Environment
    this.scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // True Isometric Orthographic Camera
    const aspect =
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
    const f = this.camFrustumCurrent;
    this.camera = new THREE.OrthographicCamera(
      (-f * aspect) / 2,
      (f * aspect) / 2,
      f / 2,
      -f / 2,
      -40,
      180,
    );
    this.camera.position.set(28, 27, 28);
    this.camera.lookAt(0, 0, 0);

    // Textures
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);

    // 3-Point Warm/Cool Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0x8eb8e8, 0x3b4866, 1.05);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffcc8f, 2.35);
    this.keyLight.position.set(26, 30, 18);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 4;
    this.keyLight.shadow.camera.far = 95;
    const d = 26;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x99c2ff, 0.75);
    this.rimLight.position.set(-24, 18, -22);
    this.scene.add(this.rimLight);

    // Warm forward headlight wash attached to truck
    this.truckHeadlightLight = new THREE.PointLight(0xffd78c, 3.2, 11, 1.6);
    this.truckHeadlightLight.position.set(0, 1.35, 3.1);

    // Static scenic outer terrain + dense pine ring (never empty void)
    this.outerForestGroup = new THREE.Group();
    this.scene.add(this.outerForestGroup);
    this.buildOuterAlpineCountryside();

    // Dynamic district level container
    this.levelGroup = new THREE.Group();
    this.scene.add(this.levelGroup);

    // Hero Snowplow Truck
    this.truck = createSnowplowTruck(this.textures);
    this.truck.root.add(this.truckHeadlightLight);
    this.scene.add(this.truck.root);

    // Pooled particle InstancedMeshes
    const chunkGeo = new THREE.DodecahedronGeometry(0.24, 0);
    const chunkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.6,
      metalness: 0.05,
    });
    const maxSnowParticles = 240;
    this.snowParticleMesh = new THREE.InstancedMesh(
      chunkGeo,
      chunkMat,
      maxSnowParticles,
    );
    this.snowParticleMesh.frustumCulled = false;
    for (let i = 0; i < maxSnowParticles; i++) {
      this.snowParticles.push({
        active: false,
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.6,
        scale: 0,
        rotX: 0,
        rotY: 0,
        colorHex: 0xffffff,
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.snowParticleMesh.setMatrixAt(i, _dummy.matrix);
      this.snowParticleMesh.setColorAt(i, _colorTmp.setHex(0xffffff));
    }
    this.snowParticleMesh.instanceMatrix.needsUpdate = true;
    if (this.snowParticleMesh.instanceColor) {
      this.snowParticleMesh.instanceColor.needsUpdate = true;
    }
    this.scene.add(this.snowParticleMesh);

    const smokeGeo = new THREE.IcosahedronGeometry(0.28, 1);
    const smokeMat = new THREE.MeshStandardMaterial({
      color: 0xe6edf8,
      roughness: 0.95,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    const maxSmoke = 90;
    this.smokeParticleMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, maxSmoke);
    this.smokeParticleMesh.frustumCulled = false;
    for (let i = 0; i < maxSmoke; i++) {
      this.smokeParticles.push({
        active: false,
        x: 0,
        y: -20,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 2,
        scale: 0,
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.smokeParticleMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.smokeParticleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.smokeParticleMesh);

    const saltGeo = new THREE.OctahedronGeometry(0.11, 0);
    const saltMat = new THREE.MeshStandardMaterial({
      color: 0xffd275,
      emissive: 0xffa030,
      emissiveIntensity: 0.9,
      roughness: 0.35,
    });
    const maxSalt = 70;
    this.saltParticleMesh = new THREE.InstancedMesh(saltGeo, saltMat, maxSalt);
    this.saltParticleMesh.frustumCulled = false;
    for (let i = 0; i < maxSalt; i++) {
      this.saltParticles.push({
        active: false,
        x: 0,
        y: -20,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.8,
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.saltParticleMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.saltParticleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.saltParticleMesh);

    // Ambient gentle falling snow (Points)
    const flakeCount = 340;
    this.snowfallPositions = new Float32Array(flakeCount * 3);
    this.snowfallSpeeds = new Float32Array(flakeCount);
    for (let i = 0; i < flakeCount; i++) {
      this.snowfallPositions[i * 3] = (Math.random() - 0.5) * 62;
      this.snowfallPositions[i * 3 + 1] = Math.random() * 24;
      this.snowfallPositions[i * 3 + 2] = (Math.random() - 0.5) * 62;
      this.snowfallSpeeds[i] = 1.6 + Math.random() * 1.9;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.snowfallPositions, 3),
    );
    const snowMat = new THREE.PointsMaterial({
      color: 0xf4f8ff,
      size: 0.22,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.snowfallPoints = new THREE.Points(snowGeo, snowMat);
    this.snowfallPoints.frustumCulled = false;
    this.scene.add(this.snowfallPoints);

    // Load initial village diorama for live Title Screen
    this.loadShift(1, false);
    this.applyUpgradesToTruckVisuals();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.handleContextRestored,
    );

    this.emitHud();
    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private buildOuterAlpineCountryside(): void {
    // Broad undulating snow blanket extending well into horizon fog
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(150, 150),
      new THREE.MeshStandardMaterial({
        map: this.textures.outerSnowMap,
        color: 0xe6effa,
        roughness: 0.85,
        metalness: 0.02,
      }),
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.04;
    outerGround.receiveShadow = true;
    this.outerForestGroup.add(outerGround);

    // Village cobblestone plaza base (37.2 x 37.2 at y = 0)
    const plazaFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(37.4, 37.4),
      new THREE.MeshStandardMaterial({
        map: this.textures.cobbleMap,
        bumpMap: this.textures.cobbleBump,
        bumpScale: 0.045,
        roughness: 0.82,
        metalness: 0.06,
      }),
    );
    plazaFloor.rotation.x = -Math.PI / 2;
    plazaFloor.position.y = 0.0;
    plazaFloor.receiveShadow = true;
    this.outerForestGroup.add(plazaFloor);

    // Snow banks bordering the cobblestone district edges
    const bankMat = new THREE.MeshStandardMaterial({
      color: 0xecf3fc,
      roughness: 0.78,
    });
    const bankConfigs: Array<[number, number, number, number]> = [
      [0, -20.2, 42, 3.0],
      [0, 20.2, 42, 3.0],
      [-20.2, 0, 3.0, 38],
      [20.2, 0, 3.0, 38],
    ];
    for (const [bx, bz, bw, bd] of bankConfigs) {
      const bank = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.24, bd), bankMat);
      bank.position.set(bx, 0.08, bz);
      bank.receiveShadow = true;
      this.outerForestGroup.add(bank);
    }

    // Dense instanced outer pine forest ring (natural outdoor boundary)
    const treeCount = 115;
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1.0, 7);
    trunkGeo.translate(0, 0.5, 0);
    const canopyLowerGeo = new THREE.ConeGeometry(1.3, 2.2, 7);
    canopyLowerGeo.translate(0, 1.9, 0);
    const canopyCapGeo = new THREE.ConeGeometry(0.95, 1.55, 7);
    canopyCapGeo.translate(0, 2.95, 0);

    const trunkMesh = new THREE.InstancedMesh(
      trunkGeo,
      new THREE.MeshStandardMaterial({ color: 0x5c3c28, roughness: 0.92 }),
      treeCount,
    );
    const foliageMesh = new THREE.InstancedMesh(
      canopyLowerGeo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 }),
      treeCount,
    );
    const snowCapMesh = new THREE.InstancedMesh(
      canopyCapGeo,
      new THREE.MeshStandardMaterial({ color: 0xf2f7ff, roughness: 0.68 }),
      treeCount,
    );
    foliageMesh.castShadow = true;
    foliageMesh.receiveShadow = true;
    snowCapMesh.receiveShadow = true;

    let s = 9021;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };

    const pineTints = [0x234c3a, 0x2b5944, 0x1e4033, 0x315f4a];
    let placed = 0;
    let attempts = 0;
    while (placed < treeCount && attempts < 600) {
      attempts++;
      const angle = rand() * Math.PI * 2;
      const dist = 22.8 + rand() * 24;
      const tx = Math.cos(angle) * dist;
      const tz = Math.sin(angle) * dist;
      // Leave breathing space near outer scenic cabins
      if (Math.abs(tx) < 20.5 && Math.abs(tz) < 20.5) continue;
      if (Math.hypot(tx + 23.5, tz + 14.5) < 4.5) continue;
      if (Math.hypot(tx - 23.5, tz + 12.5) < 4.5) continue;
      if (Math.hypot(tx + 22.5, tz - 14.0) < 4.5) continue;
      if (Math.hypot(tx - 24.0, tz - 13.5) < 4.5) continue;
      if (Math.hypot(tx + 3.5, tz + 24.0) < 4.5) continue;
      if (Math.hypot(tx - 6.5, tz - 24.0) < 4.5) continue;

      const scale = 0.85 + rand() * 0.55;
      _dummy.position.set(tx, -0.02, tz);
      _dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      _dummy.scale.set(scale * (0.9 + rand() * 0.2), scale, scale * (0.9 + rand() * 0.2));
      _dummy.updateMatrix();

      trunkMesh.setMatrixAt(placed, _dummy.matrix);
      foliageMesh.setMatrixAt(placed, _dummy.matrix);
      snowCapMesh.setMatrixAt(placed, _dummy.matrix);
      foliageMesh.setColorAt(
        placed,
        _colorTmp.setHex(pineTints[placed % pineTints.length]),
      );
      placed++;
    }

    trunkMesh.count = placed;
    foliageMesh.count = placed;
    snowCapMesh.count = placed;
    trunkMesh.instanceMatrix.needsUpdate = true;
    foliageMesh.instanceMatrix.needsUpdate = true;
    snowCapMesh.instanceMatrix.needsUpdate = true;
    if (foliageMesh.instanceColor) foliageMesh.instanceColor.needsUpdate = true;
    trunkMesh.computeBoundingSphere();
    foliageMesh.computeBoundingSphere();
    snowCapMesh.computeBoundingSphere();

    this.outerForestGroup.add(trunkMesh, foliageMesh, snowCapMesh);

    // Soft snow-capped boulders dotted outside the fence perimeter
    const rockGeo = new THREE.DodecahedronGeometry(1.1, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x6c7788,
      roughness: 0.9,
    });
    const rockCount = 26;
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    rocks.receiveShadow = true;
    for (let i = 0; i < rockCount; i++) {
      const angle = (i / rockCount) * Math.PI * 2 + rand() * 0.2;
      const dist = 20.8 + rand() * 14;
      _dummy.position.set(Math.cos(angle) * dist, 0.25, Math.sin(angle) * dist);
      _dummy.rotation.set(rand(), rand() * Math.PI, rand());
      _dummy.scale.set(0.8 + rand() * 0.9, 0.55 + rand() * 0.45, 0.8 + rand() * 0.8);
      _dummy.updateMatrix();
      rocks.setMatrixAt(i, _dummy.matrix);
    }
    rocks.instanceMatrix.needsUpdate = true;
    rocks.computeBoundingSphere();
    this.outerForestGroup.add(rocks);
  }

  private clearLevelGroup(): void {
    // Cleanly dispose geometries/materials of previous dynamic district
    this.levelGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else if (obj.material) {
          obj.material.dispose();
        }
      }
    });
    while (this.levelGroup.children.length > 0) {
      this.levelGroup.remove(this.levelGroup.children[0]);
    }
    this.snowInstanced = null;
    this.snowCells = [];
    this.snowCellLookup.clear();
    this.chimneyPositions = [];
    this.drivewayStates = [];
    this.activeCocoas = [];
    if (this.activeSquall) {
      this.activeSquall = null;
    }
  }

  private loadShift(shiftNum: number, startImmediately: boolean): void {
    this.clearLevelGroup();
    this.shiftNumber = shiftNum;
    const data = buildDistrictLevel(shiftNum);
    this.levelData = data;

    // Apply time-of-day atmospheric theme
    const t = data.theme;
    this.scene.background = new THREE.Color(t.skyHex);
    this.scene.fog = new THREE.Fog(t.fogHex, t.fogNear, t.fogFar);
    this.keyLight.color.setHex(t.sunHex);
    this.keyLight.intensity = t.sunIntensity;
    this.keyLight.position.set(t.sunPos[0], t.sunPos[1], t.sunPos[2]);
    this.hemiLight.color.setHex(t.hemiSkyHex);
    this.hemiLight.groundColor.setHex(t.hemiGroundHex);
    this.hemiLight.intensity = t.hemiIntensity;
    this.rimLight.color.setHex(t.rimHex);
    this.rimLight.intensity = t.rimIntensity;

    // Reset truck position & physics
    this.truckX = data.spawnX;
    this.truckZ = data.spawnZ;
    this.truckYaw = data.spawnYaw;
    this.truckVx = 0;
    this.truckVz = 0;
    this.truckSpeed = 0;
    this.truckSteerVisual = 0;
    this.truckRoll = 0;
    this.truckPitch = 0;
    this.truckSquash = 0;
    this.truck.root.position.set(this.truckX, 0, this.truckZ);
    this.truck.root.rotation.y = this.truckYaw;

    // Reset shift stats
    this.timeRemaining = data.timeLimit;
    this.timeTotal = data.timeLimit;
    this.shiftCoinsEarned = 0;
    this.comboMultiplier = 1;
    this.comboStreakCount = 0;
    this.comboDecayTimer = 0;
    this.comboBestThisShift = 1;
    this.lastComboAnnounced = 1;
    this.boostCharge = 1;
    this.isBoosting = false;
    this.wasBoosting = false;
    this.cocoaSpawnTimer = 11;
    this.squallCooldown = Math.max(12, 22 - shiftNum * 2);

    // Build village cabins
    for (const c of data.cabins) {
      const { group, chimneyWorldOffset } = createCozyCabin(
        this.textures,
        c.variant,
        c.scale,
      );
      group.position.set(c.x, 0, c.z);
      group.rotation.y = c.rotY;
      this.levelGroup.add(group);

      // Compute world position of chimney top for smoke puffs
      const worldChimney = chimneyWorldOffset
        .clone()
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), c.rotY)
        .add(new THREE.Vector3(c.x, 0, c.z));
      this.chimneyPositions.push(worldChimney);
    }

    // Build interior snowy pines
    const pineTints = [0x244e3c, 0x2b5c46, 0x1f4335];
    data.pines.forEach((p, idx) => {
      const pine = createSnowyPine(p.scale, pineTints[idx % pineTints.length]);
      pine.position.set(p.x, 0, p.z);
      pine.rotation.y = idx * 1.1;
      this.levelGroup.add(pine);
    });

    // Build street lamps
    for (const l of data.lamps) {
      const lamp = createStreetLamp(this.textures);
      lamp.position.set(l.x, 0, l.z);
      lamp.rotation.y = l.rotY;
      this.levelGroup.add(lamp);
    }

    // Build stone village monuments / fountains
    for (const m of data.monuments) {
      const mon = createVillageMonument();
      mon.position.set(m.x, 0, m.z);
      this.levelGroup.add(mon);
    }

    // Build wooden fences framing village perimeter
    for (const f of data.fences) {
      const fence = createWoodenFence(f.length);
      fence.position.set(f.x, 0, f.z);
      fence.rotation.y = f.rotY;
      this.levelGroup.add(fence);
    }

    // Build glistening slippery ice patches (with polygonOffset to avoid z-fighting)
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0x99dcff,
      emissive: 0x3b8cc4,
      emissiveIntensity: 0.22,
      roughness: 0.12,
      metalness: 0.25,
      transparent: true,
      opacity: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    for (const ice of data.icePatches) {
      const patch = new THREE.Mesh(
        new THREE.CircleGeometry(ice.radius, 22),
        iceMat.clone(),
      );
      patch.rotation.x = -Math.PI / 2;
      patch.position.set(ice.x, 0.025, ice.z);
      patch.receiveShadow = true;
      this.levelGroup.add(patch);
    }

    // Build Neighbor Driveway markers
    for (const dw of data.driveways) {
      const marker = createDrivewayMarker();
      marker.group.position.set(dw.markerX, 0, dw.markerZ);
      marker.group.rotation.y = dw.markerRotY;
      this.levelGroup.add(marker.group);
      this.drivewayStates.push({
        id: dw.id,
        neighborName: dw.neighborName,
        marker,
        cellIndices: [],
        completed: false,
      });
    }

    // Build sculpted snowfield InstancedMesh (smooth beveled snow pillows)
    const snowPillowGeo = new THREE.CylinderGeometry(0.62, 0.74, 1.0, 6);
    snowPillowGeo.translate(0, 0.5, 0);
    const snowMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.62,
      metalness: 0.04,
    });

    const count = data.cells.length;
    const inst = new THREE.InstancedMesh(snowPillowGeo, snowMat, count);
    inst.receiveShadow = true;
    inst.castShadow = !this.isSoftwareGl;
    inst.frustumCulled = false;

    this.totalSnowCells = count;
    this.clearedSnowCells = 0;

    for (let i = 0; i < count; i++) {
      const spec = data.cells[i];
      const baseHeight =
        spec.kind === 'deep'
          ? 0.88 + ((i * 19) % 10) * 0.025
          : spec.kind === 'golden'
            ? 0.72
            : 0.36 + ((i * 13) % 10) * 0.015;
      const jitterX = (((i * 37) % 100) / 100 - 0.5) * 0.16;
      const jitterZ = (((i * 73) % 100) / 100 - 0.5) * 0.16;
      const rotY = ((i * 53) % 100) * 0.0628;

      const cell: SnowCellRuntime = {
        index: i,
        x: spec.x,
        z: spec.z,
        kind: spec.kind,
        drivewayId: spec.drivewayId,
        amount: 1,
        visualScale: 1,
        baseHeight,
        cleared: false,
        jitterX,
        jitterZ,
        rotY,
      };
      this.snowCells.push(cell);
      this.snowCellLookup.set(`${spec.gx},${spec.gz}`, i);

      if (spec.drivewayId >= 0) {
        const dwState = this.drivewayStates.find((d) => d.id === spec.drivewayId);
        if (dwState) dwState.cellIndices.push(i);
      }

      this.writeSnowCellTransform(inst, cell);
      this.writeSnowCellColor(inst, cell);
    }

    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    this.snowInstanced = inst;
    this.levelGroup.add(inst);

    // Center camera focus nicely
    if (startImmediately) {
      this.camFocus.set(this.truckX, 0, this.truckZ);
      this.phase = 'playing';
    } else {
      this.camFocus.set(0, 0, 0);
    }
    this.emitHud();
  }

  private writeSnowCellTransform(
    inst: THREE.InstancedMesh,
    cell: SnowCellRuntime,
  ): void {
    const s = cell.visualScale;
    if (s <= 0.01) {
      _dummy.position.set(cell.x, -4, cell.z);
      _dummy.scale.setScalar(0.001);
    } else {
      const xz = 0.88 + s * 0.16;
      _dummy.position.set(cell.x + cell.jitterX, 0.005, cell.z + cell.jitterZ);
      _dummy.rotation.set(0, cell.rotY, 0);
      _dummy.scale.set(xz, cell.baseHeight * s, xz);
    }
    _dummy.updateMatrix();
    inst.setMatrixAt(cell.index, _dummy.matrix);
  }

  private writeSnowCellColor(
    inst: THREE.InstancedMesh,
    cell: SnowCellRuntime,
  ): void {
    const t = this.levelData.theme;
    if (cell.kind === 'golden') {
      _colorTmp.setHex(0xffe194);
    } else if (cell.kind === 'deep') {
      _colorTmp.setHex(t.snowDeepHex);
    } else {
      _colorTmp.setHex(t.snowBaseHex);
      // Subtle organic brightness variance across snowfield
      const shade = 0.96 + ((cell.index * 29) % 8) * 0.006;
      _colorTmp.multiplyScalar(shade);
    }
    inst.setColorAt(cell.index, _colorTmp);
  }

  // Public API invoked by React shell
  public startNewGame(): void {
    this.audio.unlock();
    this.coins = 0;
    this.totalScore = 0;
    this.upgrades = { ...INITIAL_UPGRADES };
    this.lastShiftSummary = null;
    this.applyUpgradesToTruckVisuals();
    this.loadShift(1, true);
    this.audio.playBoostIgnite();
    this.emitHud();
  }

  public startNextShift(): void {
    this.audio.unlock();
    this.lastShiftSummary = null;
    this.loadShift(this.shiftNumber + 1, true);
    this.audio.playBoostIgnite();
    this.emitHud();
  }

  public retryCurrentShift(): void {
    this.audio.unlock();
    this.lastShiftSummary = null;
    this.loadShift(this.shiftNumber, true);
    this.audio.playBoostIgnite();
    this.emitHud();
  }

  public setPaused(paused: boolean): void {
    if (this.phase !== 'playing' && this.phase !== 'paused') return;
    this.phase = paused ? 'paused' : 'playing';
    if (paused) this.heldKeys.clear();
    this.emitHud();
  }

  public openGarageShop(): void {
    if (this.phase === 'playing' || this.phase === 'paused') {
      this.audio.unlock();
      this.heldKeys.clear();
      this.phase = 'shop';
      this.emitHud();
    }
  }

  public closeGarageShop(): void {
    if (this.phase === 'shop') {
      this.phase = 'playing';
      this.emitHud();
    }
  }

  public buyUpgrade(id: UpgradeId): boolean {
    const def = UPGRADE_CATALOG.find((u) => u.id === id);
    if (!def) return false;
    const current = this.upgrades[id];
    if (current >= def.maxLevel) return false;
    const cost = getUpgradeCost(def, current);
    if (this.coins < cost) return false;

    this.audio.unlock();
    this.coins -= cost;
    this.upgrades = { ...this.upgrades, [id]: current + 1 };
    this.applyUpgradesToTruckVisuals();
    this.audio.playUpgradePurchase();
    this.truckSquash = 0.22;
    this.emitHud();
    return true;
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.emitHud();
  }

  public setCameraZoom(preset: CameraZoomPreset): void {
    this.cameraZoom = preset;
    this.emitHud();
  }

  private applyUpgradesToTruckVisuals(): void {
    // Blade visibly widens with Blade Width upgrade
    const bladeScaleX = 1 + this.upgrades.bladeWidth * 0.175;
    this.truck.bladeMeshGroup.scale.set(bladeScaleX, 1, 1);

    // Rear salt hopper unlocks visibly at level 1+
    this.truck.saltHopper.visible = this.upgrades.saltSpreader > 0;
    const hopperScale = 0.9 + this.upgrades.saltSpreader * 0.08;
    this.truck.saltHopper.scale.setScalar(hopperScale);

    // Heated blade glow increases with Turbo / Salt upgrades
    const heaterMat = this.truck.bladeHeaterBar
      .material as THREE.MeshStandardMaterial;
    heaterMat.emissiveIntensity =
      0.25 + this.upgrades.turboBoiler * 0.28 + this.upgrades.saltSpreader * 0.22;
  }

  // Stat getters derived from upgrades
  private getBladeHalfWidth(): number {
    return 1.2 + this.upgrades.bladeWidth * 0.21;
  }

  private getMaxSpeed(): number {
    return 9.8 + this.upgrades.engineTorque * 1.35;
  }

  private getMaxComboCap(): number {
    return 5 + this.upgrades.comboFurnace;
  }

  private getComboWindowSeconds(): number {
    return 2.35 + this.upgrades.comboFurnace * 0.35;
  }

  private getCanAffordAnyUpgrade(): boolean {
    for (const def of UPGRADE_CATALOG) {
      const lvl = this.upgrades[def.id];
      if (lvl < def.maxLevel && this.coins >= getUpgradeCost(def, lvl)) {
        return true;
      }
    }
    return false;
  }

  // Input handlers
  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startNewGame();
      }
      return;
    }

    if (code === 'KeyM' && !e.repeat) {
      this.toggleMute();
      return;
    }

    if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
      if (this.phase === 'playing') this.setPaused(true);
      else if (this.phase === 'paused') this.setPaused(false);
      else if (this.phase === 'shop') this.closeGarageShop();
      return;
    }

    if ((code === 'KeyU' || code === 'Tab') && !e.repeat) {
      if (this.phase === 'playing') {
        e.preventDefault();
        this.openGarageShop();
      } else if (this.phase === 'shop') {
        e.preventDefault();
        this.closeGarageShop();
      }
      return;
    }

    if (this.phase === 'playing') {
      this.audio.unlock();
      this.heldKeys.add(code);
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private handleWindowBlur = (): void => {
    this.heldKeys.clear();
    this.pointerSteerActive = false;
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.heldKeys.clear();
      this.pointerSteerActive = false;
    }
  };

  private updatePointerSteer(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    // Project truck position to screen space so dragging guides the truck naturally
    _vecA.set(this.truckX, 0.8, this.truckZ).project(this.camera);
    const truckScreenX = rect.left + (_vecA.x * 0.5 + 0.5) * rect.width;
    const truckScreenY = rect.top + (-_vecA.y * 0.5 + 0.5) * rect.height;

    const dx = clientX - truckScreenX;
    const dy = clientY - truckScreenY;
    const len = Math.hypot(dx, dy);
    if (len > 18) {
      this.pointerDirX = dx / len;
      this.pointerDirY = -dy / len; // screen-up is positive
    } else {
      this.pointerDirX = 0;
      this.pointerDirY = 0;
    }
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'playing') return;
    if (e.button !== 0) return;
    this.audio.unlock();
    this.pointerSteerActive = true;
    this.updatePointerSteer(e.clientX, e.clientY);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.pointerSteerActive || this.phase !== 'playing') return;
    this.updatePointerSteer(e.clientX, e.clientY);
  };

  private handlePointerUp = (): void => {
    this.pointerSteerActive = false;
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h);
    this.updateCameraProjection(w, h);
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private handleContextRestored = (): void => {
    this.callbacks.onContextLost(false);
  };

  private updateCameraProjection(w: number, h: number): void {
    const aspect = w / h;
    const f = this.camFrustumCurrent;
    this.camera.left = (-f * aspect) / 2;
    this.camera.right = (f * aspect) / 2;
    this.camera.top = f / 2;
    this.camera.bottom = -f / 2;
    this.camera.updateProjectionMatrix();
  }

  // World-to-screen callout projector
  private spawnWorldCallout(
    wx: number,
    wy: number,
    wz: number,
    text: string,
    tone: FloatingCallout['tone'],
    subtext?: string,
  ): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _vecA.set(wx, wy, wz).project(this.camera);
    const sx = (_vecA.x * 0.5 + 0.5) * rect.width;
    const sy = (-_vecA.y * 0.5 + 0.5) * rect.height;
    this.callbacks.onCallout({
      id: this.calloutIdCounter++,
      text,
      subtext,
      x: Math.max(70, Math.min(rect.width - 70, sx)),
      y: Math.max(70, Math.min(rect.height - 90, sy)),
      tone,
      createdAt: performance.now(),
    });
  }

  // Particle spawners
  private spawnSnowChunk(
    x: number,
    z: number,
    dirX: number,
    dirZ: number,
    power: number,
    colorHex: number,
  ): void {
    const p = this.snowParticles[this.snowParticleCursor];
    this.snowParticleCursor =
      (this.snowParticleCursor + 1) % this.snowParticles.length;
    p.active = true;
    p.x = x + (Math.random() - 0.5) * 0.5;
    p.y = 0.28 + Math.random() * 0.25;
    p.z = z + (Math.random() - 0.5) * 0.5;
    p.vx = dirX * power + (Math.random() - 0.5) * 2.8;
    p.vy = 2.8 + Math.random() * (2.6 + power * 0.45);
    p.vz = dirZ * power + (Math.random() - 0.5) * 2.8;
    p.life = 0;
    p.maxLife = 0.48 + Math.random() * 0.34;
    p.scale = 0.65 + Math.random() * 0.75;
    p.rotX = Math.random() * 6;
    p.rotY = Math.random() * 6;
    p.colorHex = colorHex;
  }

  private spawnSmokePuff(x: number, y: number, z: number, scale = 0.6): void {
    const p = this.smokeParticles[this.smokeParticleCursor];
    this.smokeParticleCursor =
      (this.smokeParticleCursor + 1) % this.smokeParticles.length;
    p.active = true;
    p.x = x + (Math.random() - 0.5) * 0.14;
    p.y = y;
    p.z = z + (Math.random() - 0.5) * 0.14;
    p.vx = 0.35 + (Math.random() - 0.5) * 0.22;
    p.vy = 1.15 + Math.random() * 0.55;
    p.vz = -0.18 + (Math.random() - 0.5) * 0.22;
    p.life = 0;
    p.maxLife = 1.9 + Math.random() * 1.1;
    p.scale = scale;
  }

  private spawnSaltGranule(x: number, z: number): void {
    const p = this.saltParticles[this.saltParticleCursor];
    this.saltParticleCursor =
      (this.saltParticleCursor + 1) % this.saltParticles.length;
    p.active = true;
    p.x = x;
    p.y = 0.52;
    p.z = z;
    const angle = Math.random() * Math.PI * 2;
    const spd = 1.5 + Math.random() * 2.4;
    p.vx = Math.cos(angle) * spd;
    p.vy = 1.4 + Math.random() * 1.2;
    p.vz = Math.sin(angle) * spd;
    p.life = 0;
    p.maxLife = 0.55 + Math.random() * 0.25;
  }

  // Main simulation tick
  private tick = (now: number): void => {
    if (this.disposed) return;

    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.elapsedTime += dt;

    // Hitstop briefly freezes gameplay motion on heavy deep-drift smashes
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateCamera(dt);
      this.renderer.render(this.scene, this.camera);
      this.scheduleNextFrame();
      return;
    }

    if (this.phase === 'playing') {
      this.stepGameplay(dt);
    } else {
      // Cozy ambient idle animation on title/pause/shop
      this.truck.beaconGroup.rotation.y += dt * 4.5;
      this.audio.updateContinuous(0, 0, false, false);
    }

    this.updateAmbientAtmosphere(dt);
    this.updateParticles(dt);
    this.updateSnowCellAnimations(dt);
    this.updateCamera(dt);

    this.renderer.render(this.scene, this.camera);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.08) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  };

  private stepGameplay(dt: number): void {
    // 1. Shift countdown timer
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);

    // 2. Read screen-space directional input (WASD / Arrows / Pointer drag)
    let screenX = 0;
    let screenY = 0;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) screenY += 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) screenY -= 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) screenX += 1;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) screenX -= 1;

    if (screenX === 0 && screenY === 0 && this.pointerSteerActive) {
      screenX = this.pointerDirX;
      screenY = this.pointerDirY;
    }

    const inputMag = Math.min(1, Math.hypot(screenX, screenY));

    // Convert screen-space input into isometric world XZ direction
    // Isometric camera is at (+1, +1, +1), so:
    // screen-up    -> (-0.707, -0.707) in (X, Z)
    // screen-right -> (+0.707, -0.707) in (X, Z)
    let wishX = 0;
    let wishZ = 0;
    if (inputMag > 0.05) {
      const nx = screenX / Math.max(1, Math.hypot(screenX, screenY));
      const ny = screenY / Math.max(1, Math.hypot(screenX, screenY));
      wishX = (nx - ny) * Math.SQRT1_2;
      wishZ = (-nx - ny) * Math.SQRT1_2;
    }

    // 3. Turbo Boost handling
    const boostKeyHeld =
      this.heldKeys.has('Space') ||
      this.heldKeys.has('ShiftLeft') ||
      this.heldKeys.has('ShiftRight');

    const boostDrainRate = 0.44 - this.upgrades.turboBoiler * 0.04;
    const boostRegenRate = 0.22 + this.upgrades.turboBoiler * 0.055;

    if (boostKeyHeld && this.boostCharge > (this.isBoosting ? 0.02 : 0.14) && inputMag > 0.1) {
      this.isBoosting = true;
      this.boostCharge = Math.max(0, this.boostCharge - boostDrainRate * dt);
      if (!this.wasBoosting) {
        this.audio.playBoostIgnite();
        this.truckPitch = -0.11;
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.18);
      }
    } else {
      this.isBoosting = false;
      this.boostCharge = Math.min(1, this.boostCharge + boostRegenRate * dt);
    }
    this.wasBoosting = this.isBoosting;

    // 4. Ice patch traction check
    this.onIce = false;
    for (const patch of this.levelData.icePatches) {
      if (Math.hypot(this.truckX - patch.x, this.truckZ - patch.z) < patch.radius) {
        this.onIce = true;
        break;
      }
    }

    // 5. Truck acceleration, turning & snow-chains grip
    const maxSpeed =
      this.getMaxSpeed() *
      (this.isBoosting ? 1.48 + this.upgrades.turboBoiler * 0.05 : 1.0);
    const iceGripFactor = this.onIce
      ? 0.24 + this.upgrades.snowChains * 0.14
      : 1.0;
    const accelLambda = (6.8 + this.upgrades.snowChains * 1.1) * iceGripFactor;
    const dragLambda = (this.onIce ? 1.4 + this.upgrades.snowChains * 0.65 : 5.4);

    if (inputMag > 0.05) {
      const targetYaw = Math.atan2(wishX, wishZ);
      let diff = targetYaw - this.truckYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      const turnRate = (6.8 + this.upgrades.snowChains * 0.95) * (this.onIce ? 0.68 : 1.0);
      this.truckYaw += diff * Math.min(1, turnRate * dt);
      this.truckSteerVisual = THREE.MathUtils.damp(
        this.truckSteerVisual,
        THREE.MathUtils.clamp(diff * 1.1, -0.5, 0.5),
        12,
        dt,
      );
      this.truckRoll = THREE.MathUtils.damp(
        this.truckRoll,
        THREE.MathUtils.clamp(-diff * 0.14, -0.12, 0.12),
        8,
        dt,
      );

      const fwdX = Math.sin(this.truckYaw);
      const fwdZ = Math.cos(this.truckYaw);
      // Blend facing velocity with slight cozy drift
      const targetVx = fwdX * maxSpeed * inputMag;
      const targetVz = fwdZ * maxSpeed * inputMag;
      this.truckVx = THREE.MathUtils.damp(this.truckVx, targetVx, accelLambda, dt);
      this.truckVz = THREE.MathUtils.damp(this.truckVz, targetVz, accelLambda, dt);
    } else {
      this.truckVx = THREE.MathUtils.damp(this.truckVx, 0, dragLambda, dt);
      this.truckVz = THREE.MathUtils.damp(this.truckVz, 0, dragLambda, dt);
      this.truckSteerVisual = THREE.MathUtils.damp(this.truckSteerVisual, 0, 10, dt);
      this.truckRoll = THREE.MathUtils.damp(this.truckRoll, 0, 8, dt);
    }

    this.truckX += this.truckVx * dt;
    this.truckZ += this.truckVz * dt;

    // 6. Boundary & Obstacle Collision Resolution
    const bound = this.levelData.halfExtent - 0.85;
    let bumped = false;
    if (this.truckX < -bound) {
      this.truckX = -bound;
      if (this.truckVx < -2.5) bumped = true;
      this.truckVx = Math.max(0, this.truckVx * -0.25);
    } else if (this.truckX > bound) {
      this.truckX = bound;
      if (this.truckVx > 2.5) bumped = true;
      this.truckVx = Math.min(0, this.truckVx * -0.25);
    }
    if (this.truckZ < -bound) {
      this.truckZ = -bound;
      if (this.truckVz < -2.5) bumped = true;
      this.truckVz = Math.max(0, this.truckVz * -0.25);
    } else if (this.truckZ > bound) {
      this.truckZ = bound;
      if (this.truckVz > 2.5) bumped = true;
      this.truckVz = Math.min(0, this.truckVz * -0.25);
    }

    const truckRadius = 1.15;
    for (const obs of this.levelData.obstacles) {
      const dx = this.truckX - obs.x;
      const dz = this.truckZ - obs.z;
      const dist = Math.hypot(dx, dz);
      const minDist = truckRadius + obs.radius;
      if (dist < minDist && dist > 0.001) {
        const nx = dx / dist;
        const nz = dz / dist;
        this.truckX = obs.x + nx * minDist;
        this.truckZ = obs.z + nz * minDist;
        const intoDot = this.truckVx * nx + this.truckVz * nz;
        if (intoDot < 0) {
          if (intoDot < -3.2) bumped = true;
          this.truckVx -= nx * intoDot * 1.28;
          this.truckVz -= nz * intoDot * 1.28;
        }
      }
    }

    if (bumped) {
      this.audio.playBump();
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.28);
      this.truckSquash = 0.2;
    }

    this.truckSpeed = Math.hypot(this.truckVx, this.truckVz);

    // 7. Snow Plowing & Heated Salt Spreader Clearing
    const fwdX = Math.sin(this.truckYaw);
    const fwdZ = Math.cos(this.truckYaw);
    const rightX = Math.cos(this.truckYaw);
    const rightZ = -Math.sin(this.truckYaw);

    const bladeCenterX = this.truckX + fwdX * 2.05;
    const bladeCenterZ = this.truckZ + fwdZ * 2.05;
    const bladeHalfW =
      this.getBladeHalfWidth() *
      (this.isBoosting ? 1.24 + this.upgrades.turboBoiler * 0.04 : 1.0);
    const bladeDepth = this.isBoosting ? 1.45 : 1.15;

    let cellsClearedThisFrame = 0;
    let deepSmashedThisFrame = false;

    if (this.truckSpeed > 0.45) {
      const searchR = Math.ceil(bladeHalfW + 1.5);
      const halfExt = this.levelData.halfExtent;
      const centerGx = Math.floor(bladeCenterX + halfExt);
      const centerGz = Math.floor(bladeCenterZ + halfExt);

      for (let gz = centerGz - searchR; gz <= centerGz + searchR; gz++) {
        for (let gx = centerGx - searchR; gx <= centerGx + searchR; gx++) {
          const idx = this.snowCellLookup.get(`${gx},${gz}`);
          if (idx === undefined) continue;
          const cell = this.snowCells[idx];
          if (cell.cleared) continue;

          // Local coordinates relative to plow blade
          const rx = cell.x - bladeCenterX;
          const rz = cell.z - bladeCenterZ;
          const localSide = rx * rightX + rz * rightZ;
          const localFwd = rx * fwdX + rz * fwdZ;

          if (Math.abs(localSide) <= bladeHalfW && Math.abs(localFwd) <= bladeDepth) {
            const wasDeep = cell.kind === 'deep';
            const wasGolden = cell.kind === 'golden';

            // Deep drifts slow non-boosted low-torque trucks slightly for tactile weight
            if (wasDeep && !this.isBoosting) {
              const slowFactor = Math.max(
                0.86,
                0.88 + this.upgrades.engineTorque * 0.022,
              );
              this.truckVx *= slowFactor;
              this.truckVz *= slowFactor;
            }

            this.clearSnowCell(cell, rightX, rightZ, fwdX, fwdZ, false);
            cellsClearedThisFrame++;
            if (wasDeep || wasGolden) {
              deepSmashedThisFrame = true;
            }
          }
        }
      }
    }

    // Rear Heated Salt Spreader auto-melts nearby stray snow behind the truck
    if (this.upgrades.saltSpreader > 0 && this.truckSpeed > 1.2) {
      const rearX = this.truckX - fwdX * 1.55;
      const rearZ = this.truckZ - fwdZ * 1.55;
      this.saltEmitAccum += dt * (6 + this.upgrades.saltSpreader * 4);
      while (this.saltEmitAccum >= 1) {
        this.saltEmitAccum -= 1;
        this.spawnSaltGranule(rearX, rearZ);
      }

      const saltRadius = 1.45 + this.upgrades.saltSpreader * 0.34;
      const halfExt = this.levelData.halfExtent;
      const cGx = Math.floor(rearX + halfExt);
      const cGz = Math.floor(rearZ + halfExt);
      const sr = Math.ceil(saltRadius + 0.6);

      for (let gz = cGz - sr; gz <= cGz + sr; gz++) {
        for (let gx = cGx - sr; gx <= cGx + sr; gx++) {
          const idx = this.snowCellLookup.get(`${gx},${gz}`);
          if (idx === undefined) continue;
          const cell = this.snowCells[idx];
          if (cell.cleared) continue;
          if (Math.hypot(cell.x - rearX, cell.z - rearZ) <= saltRadius) {
            this.clearSnowCell(cell, rightX, rightZ, fwdX, fwdZ, true);
            cellsClearedThisFrame++;
          }
        }
      }
    }

    if (deepSmashedThisFrame) {
      this.audio.playDeepDriftSmash(this.comboMultiplier);
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.25);
      this.truckSquash = 0.16;
      this.hitstopTimer = 0.036; // Crisp 36ms impact hitstop
    } else if (cellsClearedThisFrame > 0) {
      this.audio.playSnowClearChime(this.comboMultiplier, false);
    }

    // 8. Combo decay
    if (this.comboDecayTimer > 0) {
      this.comboDecayTimer = Math.max(0, this.comboDecayTimer - dt);
      if (this.comboDecayTimer === 0 && this.comboMultiplier > 1) {
        this.comboMultiplier = 1;
        this.comboStreakCount = 0;
        this.lastComboAnnounced = 1;
      }
    }

    // 9. Hot Cocoa Pickup spawning & collection
    this.cocoaSpawnTimer -= dt;
    if (this.cocoaSpawnTimer <= 0 && this.activeCocoas.length < 2) {
      this.spawnCocoaThermos();
      this.cocoaSpawnTimer = 16 + Math.random() * 8;
    }

    for (let i = this.activeCocoas.length - 1; i >= 0; i--) {
      const c = this.activeCocoas[i];
      c.bobPhase += dt * 3.2;
      c.mesh.position.y = Math.sin(c.bobPhase) * 0.16;
      c.mesh.rotation.y += dt * 1.8;

      if (Math.hypot(this.truckX - c.x, this.truckZ - c.z) < 2.15) {
        this.levelGroup.remove(c.mesh);
        this.activeCocoas.splice(i, 1);
        this.boostCharge = 1;
        this.timeRemaining = Math.min(this.timeTotal + 15, this.timeRemaining + 8);
        const bonusCoins = 35 * this.comboMultiplier;
        this.coins += bonusCoins;
        this.shiftCoinsEarned += bonusCoins;
        this.totalScore += bonusCoins * 10;
        this.audio.playBonusArpeggio('cocoa');
        this.spawnWorldCallout(
          c.x,
          2.0,
          c.z,
          `+8s Hot Cocoa`,
          'amber',
          `+${bonusCoins} coins · Full Turbo`,
        );
      }
    }

    // 10. Blizzard Flurry Squall Hazard (Shift 2+, clear telegraph ring before dropping bonus drifts)
    if (this.shiftNumber >= 2) {
      if (this.activeSquall) {
        this.activeSquall.timer += dt;
        const ratio = Math.min(1, this.activeSquall.timer / this.activeSquall.duration);
        this.activeSquall.ringMesh.rotation.z += dt * (2.5 + ratio * 5);
        const s = 0.55 + ratio * 0.55;
        this.activeSquall.ringMesh.scale.set(s, s, 1);

        if (this.activeSquall.timer >= this.activeSquall.duration) {
          this.resolveBlizzardSquall(this.activeSquall);
          this.levelGroup.remove(this.activeSquall.ringMesh);
          this.activeSquall.ringMesh.geometry.dispose();
          (this.activeSquall.ringMesh.material as THREE.Material).dispose();
          this.activeSquall = null;
          this.squallCooldown = Math.max(11, 20 - this.shiftNumber * 1.5);
        }
      } else {
        this.squallCooldown -= dt;
        const pct = this.getClearedPercent();
        if (this.squallCooldown <= 0 && pct > 20 && pct < 82) {
          this.spawnBlizzardSquallTelegraph();
        }
      }
    }

    // 11. Update truck 3D transform, wheels, beacon, exhaust, squash-and-stretch
    this.truckSquash = THREE.MathUtils.damp(this.truckSquash, 0, 12, dt);
    this.truckPitch = THREE.MathUtils.damp(
      this.truckPitch,
      this.isBoosting ? -0.065 : inputMag > 0.1 ? -0.025 : 0.015,
      8,
      dt,
    );

    this.truck.root.position.set(this.truckX, 0, this.truckZ);
    this.truck.root.rotation.y = this.truckYaw;

    const sqY = 1 - this.truckSquash * 0.45;
    const sqXZ = 1 + this.truckSquash * 0.25;
    this.truck.bodyGroup.scale.set(sqXZ, sqY, sqXZ);
    this.truck.bodyGroup.rotation.z = this.truckRoll;
    this.truck.bodyGroup.rotation.x = this.truckPitch;

    // Spin wheels & steer front axle
    const wheelSpin = this.truckSpeed * dt * 2.35;
    for (const w of this.truck.wheels) {
      w.rotation.x += wheelSpin;
    }
    for (const pivot of this.truck.frontSteerPivots) {
      pivot.rotation.y = this.truckSteerVisual;
    }

    // Rotate roof beacon & rear salt spinner
    this.truck.beaconGroup.rotation.y += dt * (this.isBoosting ? 12 : 6);
    if (this.truck.saltHopper.visible) {
      this.truck.saltSpinner.rotation.y += dt * 11;
    }

    // Turbo flames
    this.truck.boostFlameLeft.visible = this.isBoosting;
    this.truck.boostFlameRight.visible = this.isBoosting;
    if (this.isBoosting) {
      const flicker = 0.8 + Math.sin(this.elapsedTime * 48) * 0.28;
      this.truck.boostFlameLeft.scale.set(1, 1, flicker);
      this.truck.boostFlameRight.scale.set(1, 1, flicker);
    }

    // Exhaust smoke puffs
    this.exhaustEmitAccum += dt * (2.5 + (this.truckSpeed / maxSpeed) * 7);
    if (this.exhaustEmitAccum >= 1) {
      this.exhaustEmitAccum -= 1;
      this.truck.exhaustTip.getWorldPosition(_vecB);
      this.spawnSmokePuff(_vecB.x, _vecB.y, _vecB.z, 0.36);
    }

    // Continuous audio modulation
    this.audio.updateContinuous(
      Math.min(1, this.truckSpeed / this.getMaxSpeed()),
      Math.min(1, cellsClearedThisFrame * 0.38),
      this.isBoosting,
      true,
    );

    // 12. Check Shift Completion (100% spotless early finish OR timer hits 0)
    const clearedPct = this.getClearedPercent();
    if (clearedPct >= 99.6 || this.timeRemaining <= 0) {
      this.finishShift(clearedPct >= this.levelData.targetPercent);
    }
  }

  private clearSnowCell(
    cell: SnowCellRuntime,
    rightX: number,
    rightZ: number,
    fwdX: number,
    fwdZ: number,
    fromSalt: boolean,
  ): void {
    cell.cleared = true;
    cell.amount = 0;
    this.clearedSnowCells++;

    // Advance combo chain
    const maxCap = this.getMaxComboCap();
    const prevMult = this.comboMultiplier;
    this.comboStreakCount += cell.kind === 'deep' ? 3 : cell.kind === 'golden' ? 5 : 1;
    this.comboDecayTimer = this.getComboWindowSeconds();
    const nextMult = Math.min(maxCap, 1 + Math.floor(this.comboStreakCount / 14));
    this.comboMultiplier = nextMult;
    if (nextMult > this.comboBestThisShift) {
      this.comboBestThisShift = nextMult;
    }

    if (nextMult > prevMult && nextMult > this.lastComboAnnounced) {
      this.lastComboAnnounced = nextMult;
      this.audio.playComboLevelUp(nextMult);
      this.spawnWorldCallout(
        this.truckX,
        2.6,
        this.truckZ,
        `x${nextMult} Flow Combo!`,
        'ice',
      );
    }

    // Award Snow Coins scaled by Combo Multiplier + Salt Spreader coin boost
    const baseCoin =
      cell.kind === 'golden' ? 14 : cell.kind === 'deep' ? 4 : 1.5;
    const saltBonus = 1 + this.upgrades.saltSpreader * 0.15;
    const earned = Math.max(
      1,
      Math.round(baseCoin * (1 + (this.comboMultiplier - 1) * 0.35) * saltBonus),
    );
    this.coins += earned;
    this.shiftCoinsEarned += earned;
    this.totalScore += earned * 10;

    if (cell.kind === 'golden') {
      this.spawnWorldCallout(
        cell.x,
        1.6,
        cell.z,
        `+${earned} Frost Crystal`,
        'gold',
      );
    }

    if (fromSalt) {
      this.audio.playSaltMeltPop();
    }

    // Spawn flying 3D snow chunks kicking off the angled plow blade
    const chunkCount = cell.kind === 'deep' ? 4 : cell.kind === 'golden' ? 5 : 2;
    const chunkColor =
      cell.kind === 'golden'
        ? 0xffe494
        : cell.kind === 'deep'
          ? 0xd6e8ff
          : 0xf7faff;
    for (let k = 0; k < chunkCount; k++) {
      this.spawnSnowChunk(
        cell.x,
        cell.z,
        rightX * 0.85 + fwdX * 0.35,
        rightZ * 0.85 + fwdZ * 0.35,
        fromSalt ? 1.5 : 3.2 + (this.isBoosting ? 2.4 : 0),
        chunkColor,
      );
    }

    // Check Neighbor Driveway completion bonus
    if (cell.drivewayId >= 0) {
      const dw = this.drivewayStates.find((d) => d.id === cell.drivewayId);
      if (dw && !dw.completed) {
        let clearedInDw = 0;
        for (const ci of dw.cellIndices) {
          if (this.snowCells[ci].cleared) clearedInDw++;
        }
        if (clearedInDw >= Math.ceil(dw.cellIndices.length * 0.82)) {
          dw.completed = true;
          dw.marker.lanternMat.color.setHex(0xffe8a3);
          dw.marker.lanternMat.emissive.setHex(0xffa726);
          dw.marker.lanternMat.emissiveIntensity = 2.6;
          dw.marker.flagMesh.rotation.x = 0;
          (dw.marker.ringMesh.material as THREE.MeshBasicMaterial).color.setHex(
            0x4ade80,
          );
          (dw.marker.ringMesh.material as THREE.MeshBasicMaterial).opacity = 0.25;

          const tip = (45 + this.shiftNumber * 12) * this.comboMultiplier;
          this.coins += tip;
          this.shiftCoinsEarned += tip;
          this.totalScore += tip * 15;
          this.audio.playBonusArpeggio('driveway');
          this.spawnWorldCallout(
            dw.marker.group.position.x,
            2.4,
            dw.marker.group.position.z,
            `${dw.neighborName} Clear!`,
            'sage',
            `+${tip} Neighbor Tip`,
          );
        }
      }
    }
  }

  private spawnCocoaThermos(): void {
    // Pick a reachable road cell away from the truck
    for (let attempt = 0; attempt < 25; attempt++) {
      const cell =
        this.snowCells[Math.floor(Math.random() * this.snowCells.length)];
      if (!cell) continue;
      if (Math.hypot(cell.x - this.truckX, cell.z - this.truckZ) < 9) continue;
      const mesh = createCocoaPickup(this.textures);
      mesh.position.set(cell.x, 0, cell.z);
      this.levelGroup.add(mesh);
      this.activeCocoas.push({
        mesh,
        x: cell.x,
        z: cell.z,
        bobPhase: Math.random() * Math.PI * 2,
      });
      return;
    }
  }

  private spawnBlizzardSquallTelegraph(): void {
    // Pick a cleared road cell away from truck to telegraph a fresh drift squall
    const clearedCandidates = this.snowCells.filter(
      (c) => c.cleared && Math.hypot(c.x - this.truckX, c.z - this.truckZ) > 7,
    );
    if (clearedCandidates.length === 0) return;
    const target =
      clearedCandidates[Math.floor(Math.random() * clearedCandidates.length)];

    const ringGeo = new THREE.RingGeometry(1.9, 2.55, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(target.x, 0.06, target.z);
    this.levelGroup.add(ringMesh);

    this.activeSquall = {
      x: target.x,
      z: target.z,
      timer: 0,
      duration: 2.1,
      ringMesh,
    };
  }

  private resolveBlizzardSquall(squall: ActiveSquall): void {
    let refilled = 0;
    for (const cell of this.snowCells) {
      if (
        cell.cleared &&
        Math.hypot(cell.x - squall.x, cell.z - squall.z) <= 2.4
      ) {
        cell.cleared = false;
        cell.amount = 1;
        cell.kind = refilled === 0 ? 'golden' : 'deep';
        cell.baseHeight = cell.kind === 'golden' ? 0.78 : 0.88;
        this.clearedSnowCells = Math.max(0, this.clearedSnowCells - 1);
        if (this.snowInstanced) {
          this.writeSnowCellColor(this.snowInstanced, cell);
        }
        refilled++;
      }
    }
    if (refilled > 0 && this.snowInstanced?.instanceColor) {
      this.snowInstanced.instanceColor.needsUpdate = true;
      for (let i = 0; i < 14; i++) {
        this.spawnSnowChunk(
          squall.x,
          squall.z,
          (Math.random() - 0.5) * 2,
          (Math.random() - 0.5) * 2,
          2.6,
          0xdbeafe,
        );
      }
      this.spawnWorldCallout(
        squall.x,
        2.2,
        squall.z,
        'Flurry Drift!',
        'ice',
        'Smash for bonus coins',
      );
    }
  }

  private finishShift(passed: boolean): void {
    this.heldKeys.clear();
    this.pointerSteerActive = false;
    this.audio.updateContinuous(0, 0, false, false);
    this.audio.playShiftComplete(passed);

    const clearedPercent = this.getClearedPercent();
    const timeBonus = passed ? Math.round(this.timeRemaining * 4) : 0;
    const spotlessBonus = passed && clearedPercent >= 96 ? 120 + this.shiftNumber * 35 : 0;
    const drivewaysCleared = this.drivewayStates.filter((d) => d.completed).length;

    if (passed) {
      this.coins += timeBonus + spotlessBonus;
      this.totalScore += (timeBonus + spotlessBonus) * 10;
    }

    this.lastShiftSummary = {
      shiftNumber: this.shiftNumber,
      districtName: this.levelData.districtName,
      clearedPercent,
      targetPercent: this.levelData.targetPercent,
      timeRemaining: this.timeRemaining,
      snowCoinsEarned: this.shiftCoinsEarned,
      timeBonus,
      spotlessBonus,
      drivewaysCleared,
      totalDriveways: this.drivewayStates.length,
      bestCombo: this.comboBestThisShift,
      passed,
    };

    this.phase = passed ? 'shift_complete' : 'game_over';
    this.emitHud();
  }

  private getClearedPercent(): number {
    if (this.totalSnowCells <= 0) return 100;
    return Math.min(100, (this.clearedSnowCells / this.totalSnowCells) * 100);
  }

  private updateSnowCellAnimations(dt: number): void {
    if (!this.snowInstanced) return;
    let dirty = false;
    for (let i = 0; i < this.snowCells.length; i++) {
      const c = this.snowCells[i];
      const target = c.cleared ? 0 : 1;
      if (Math.abs(c.visualScale - target) > 0.005) {
        c.visualScale = THREE.MathUtils.damp(
          c.visualScale,
          target,
          c.cleared ? 18 : 9,
          dt,
        );
        if (Math.abs(c.visualScale - target) <= 0.005) {
          c.visualScale = target;
        }
        this.writeSnowCellTransform(this.snowInstanced, c);
        dirty = true;
      }
    }
    if (dirty) {
      this.snowInstanced.instanceMatrix.needsUpdate = true;
    }
  }

  private updateAmbientAtmosphere(dt: number): void {
    // Gently falling snowflakes looping over village
    const pos = this.snowfallPositions;
    const spd = this.snowfallSpeeds;
    const count = spd.length;
    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      pos[idx] += Math.sin(this.elapsedTime * 0.7 + i) * 0.55 * dt + 0.35 * dt;
      pos[idx + 1] -= spd[i] * dt;
      pos[idx + 2] += Math.cos(this.elapsedTime * 0.5 + i) * 0.35 * dt;
      if (pos[idx + 1] < 0) {
        pos[idx + 1] = 24;
        pos[idx] = this.camFocus.x + (Math.random() - 0.5) * 58;
        pos[idx + 2] = this.camFocus.z + (Math.random() - 0.5) * 58;
      }
    }
    (this.snowfallPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate =
      true;

    // Cozy cabin chimney smoke puffs
    this.chimneyEmitAccum += dt * 4.5;
    if (this.chimneyEmitAccum >= 1 && this.chimneyPositions.length > 0) {
      this.chimneyEmitAccum -= 1;
      const ch =
        this.chimneyPositions[
          Math.floor(Math.random() * this.chimneyPositions.length)
        ];
      this.spawnSmokePuff(ch.x, ch.y, ch.z, 0.75);
    }
  }

  private updateParticles(dt: number): void {
    // Snow chunks
    let snowDirty = false;
    let snowColorDirty = false;
    for (let i = 0; i < this.snowParticles.length; i++) {
      const p = this.snowParticles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.snowParticleMesh.setMatrixAt(i, _dummy.matrix);
        snowDirty = true;
        continue;
      }
      p.vy -= 13.5 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.08, p.y + p.vy * dt);
      p.z += p.vz * dt;
      p.rotX += dt * 5;
      p.rotY += dt * 4;
      const t = p.life / p.maxLife;
      const s = p.scale * (1 - t * t);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.rotX, p.rotY, 0);
      _dummy.scale.setScalar(Math.max(0.01, s));
      _dummy.updateMatrix();
      this.snowParticleMesh.setMatrixAt(i, _dummy.matrix);
      this.snowParticleMesh.setColorAt(i, _colorTmp.setHex(p.colorHex));
      snowDirty = true;
      snowColorDirty = true;
    }
    if (snowDirty) this.snowParticleMesh.instanceMatrix.needsUpdate = true;
    if (snowColorDirty && this.snowParticleMesh.instanceColor) {
      this.snowParticleMesh.instanceColor.needsUpdate = true;
    }

    // Smoke puffs
    let smokeDirty = false;
    for (let i = 0; i < this.smokeParticles.length; i++) {
      const p = this.smokeParticles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.smokeParticleMesh.setMatrixAt(i, _dummy.matrix);
        smokeDirty = true;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = p.life / p.maxLife;
      const s = p.scale * (0.55 + t * 1.4) * (1 - t * 0.85);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(t * 1.5, t * 2, 0);
      _dummy.scale.setScalar(Math.max(0.01, s));
      _dummy.updateMatrix();
      this.smokeParticleMesh.setMatrixAt(i, _dummy.matrix);
      smokeDirty = true;
    }
    if (smokeDirty) this.smokeParticleMesh.instanceMatrix.needsUpdate = true;

    // Warm salt granules
    let saltDirty = false;
    for (let i = 0; i < this.saltParticles.length; i++) {
      const p = this.saltParticles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.saltParticleMesh.setMatrixAt(i, _dummy.matrix);
        saltDirty = true;
        continue;
      }
      p.vy -= 9.8 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const s = 1 - p.life / p.maxLife;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.life * 8, p.life * 6, 0);
      _dummy.scale.setScalar(Math.max(0.01, s));
      _dummy.updateMatrix();
      this.saltParticleMesh.setMatrixAt(i, _dummy.matrix);
      saltDirty = true;
    }
    if (saltDirty) this.saltParticleMesh.instanceMatrix.needsUpdate = true;
  }

  private updateCamera(dt: number): void {
    const targetFrustum =
      this.phase === 'title'
        ? 29
        : this.cameraZoom === 'close'
          ? 18.5
          : this.cameraZoom === 'wide'
            ? 31.5
            : 23.5;

    const prevF = this.camFrustumCurrent;
    this.camFrustumCurrent = THREE.MathUtils.damp(
      this.camFrustumCurrent,
      targetFrustum + (this.isBoosting && this.phase === 'playing' ? 1.6 : 0),
      5.5,
      dt,
    );
    if (Math.abs(this.camFrustumCurrent - prevF) > 0.005) {
      this.updateCameraProjection(
        Math.max(1, this.container.clientWidth),
        Math.max(1, this.container.clientHeight),
      );
    }

    // Decaying camera shake
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.9);
    const shakeAmt = this.shakeTrauma * this.shakeTrauma * 0.45;
    const sx = (Math.random() - 0.5) * shakeAmt;
    const sy = (Math.random() - 0.5) * shakeAmt;

    if (this.phase === 'title') {
      // Cozy slow atmospheric camera orbit over live snow-covered village
      this.titleOrbitAngle += dt * 0.085;
      const radius = 38;
      this.camFocus.set(
        THREE.MathUtils.damp(this.camFocus.x, 0, 3, dt),
        0,
        THREE.MathUtils.damp(this.camFocus.z, 1.5, 3, dt),
      );
      this.camera.position.set(
        this.camFocus.x + Math.cos(this.titleOrbitAngle) * radius,
        28,
        this.camFocus.z + Math.sin(this.titleOrbitAngle) * radius,
      );
      this.camera.lookAt(this.camFocus);
    } else {
      // Smooth exponential-damped isometric follow with subtle forward lookahead
      const lookAheadX = this.truckVx * 0.22;
      const lookAheadZ = this.truckVz * 0.22;
      this.camFocus.x = THREE.MathUtils.damp(
        this.camFocus.x,
        THREE.MathUtils.clamp(this.truckX + lookAheadX, -13, 13),
        5.8,
        dt,
      );
      this.camFocus.z = THREE.MathUtils.damp(
        this.camFocus.z,
        THREE.MathUtils.clamp(this.truckZ + lookAheadZ, -13, 13),
        5.8,
        dt,
      );

      this.camera.position.set(
        this.camFocus.x + 28 + sx,
        27 + sy,
        this.camFocus.z + 28 - sx,
      );
      this.camera.lookAt(this.camFocus.x + sx * 0.5, 0, this.camFocus.z - sx * 0.5);
    }
  }

  // Software-WebGL-safe frame scheduler (Three.js skill standard)
  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync =
        typeof gl.fenceSync === 'function'
          ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
          : null;
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(() => {
            this.tick(performance.now());
          }, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private emitHud(): void {
    const comboMax = this.getMaxComboCap();
    const comboWindow = this.getComboWindowSeconds();
    const comboProgress =
      this.comboMultiplier >= comboMax
        ? 1
        : (this.comboStreakCount % 14) / 14;

    this.callbacks.onHudUpdate({
      phase: this.phase,
      shiftNumber: this.shiftNumber,
      districtName: this.levelData.districtName,
      timeOfDayLabel: this.levelData.theme.label,
      coins: this.coins,
      totalScore: this.totalScore,
      clearedPercent: this.getClearedPercent(),
      targetPercent: this.levelData.targetPercent,
      timeRemaining: this.timeRemaining,
      timeTotal: this.timeTotal,
      comboMultiplier: this.comboMultiplier,
      comboMax,
      comboProgress,
      comboTimerRatio:
        this.comboMultiplier > 1 ? this.comboDecayTimer / comboWindow : 0,
      comboStreakCount: this.comboStreakCount,
      boostCharge: this.boostCharge,
      isBoosting: this.isBoosting,
      onIce: this.onIce,
      drivewaysCleared: this.drivewayStates.filter((d) => d.completed).length,
      totalDriveways: this.drivewayStates.length,
      upgrades: this.upgrades,
      muted: this.audio.isMuted(),
      cameraZoom: this.cameraZoom,
      canAffordAnyUpgrade: this.getCanAffordAnyUpgrade(),
      lastShiftSummary: this.lastShiftSummary,
      activeSquallWarning: this.activeSquall !== null,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.domElement.removeEventListener(
      'pointerdown',
      this.handlePointerDown,
    );
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener(
      'webglcontextlost',
      this.handleContextLost,
    );
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.handleContextRestored,
    );

    this.clearLevelGroup();
    this.textures.dispose();
    this.audio.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else if (obj.material) {
          obj.material.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
