import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  BONUS_FOOD_MAP,
  COLS,
  DIR_VECTOR,
  GHOST_ORDER,
  ROWS,
  TILE_SIZE,
  type CardinalDirection,
  type CheeseRenderSnapshot,
  type Direction,
  type GhostId,
} from '../types';
import {
  createBonusFoodMesh,
  createCatRig,
  createCheeseWedgeGeometry,
  createMouseRig,
  createPowerUpPickupMesh,
  createSourCandyMesh,
  type CatRig,
  type MouseRig,
} from './models3d';
import {
  createContactShadowTexture,
  createFloorTexture,
  createGlowSpriteTexture,
  createWallTexture,
} from './textures3d';
import { getLevelTheme3D, type DioramaWallStyle, type LevelTheme3D } from './themes3d';

export interface ProjectedPopup {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  alpha: number;
  scale: number;
  isGhostBonus?: boolean;
}

export interface CatWarningCue {
  id: GhostId;
  x: number; // viewport px
  y: number; // viewport px
  angle: number; // radians pointing toward cat
  intensity: number; // 0..1
}

export interface CheeseOverlayFrame {
  popups: ProjectedPopup[];
  catWarnings: CatWarningCue[];
  nearestCatDanger: number; // 0..1
  powerPulse: number; // 0..1 brief flash when Super Sour collected
  themeMood: 'bright' | 'twilight' | 'night';
  styleName: string;
  highContrastHud: boolean;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
  baseScale: number;
}

interface WallSegmentRecord {
  col: number;
  row: number;
  x: number;
  z: number;
  mesh: THREE.Mesh;
  faded: boolean;
}

const WALL_HEIGHT = 0.88;
const MAX_PARTICLES = 96;
const HALF_COLS = COLS / 2;
const HALF_ROWS = ROWS / 2;

function toWorldX(px: number): number {
  return px / TILE_SIZE - HALF_COLS;
}

function toWorldZ(py: number): number {
  return py / TILE_SIZE - HALF_ROWS;
}

function dirToYaw(dir: Direction): number {
  // Models face +Z by default
  if (dir === 'RIGHT') return Math.PI / 2;
  if (dir === 'LEFT') return -Math.PI / 2;
  if (dir === 'UP') return Math.PI;
  return 0; // DOWN
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

function detectSoftwareRenderer(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const info = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
      return /swiftshader|llvmpipe|software|mesa offscreen/i.test(info);
    }
  } catch {
    // ignore
  }
  return false;
}

export class CheeseOrCatScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmrem: THREE.PMREMGenerator;
  private envTarget: THREE.WebGLRenderTarget;
  private isSoftwareGl: boolean;
  private contextLost = false;

  // Lights
  private ambientLight: THREE.AmbientLight;
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private spotLight: THREE.SpotLight;
  private spotTarget: THREE.Object3D;

  // Shared textures & geometries
  private shadowTex: THREE.CanvasTexture;
  private glowTex: THREE.CanvasTexture;
  private cheeseGeo: THREE.BufferGeometry;
  private cheeseMat: THREE.MeshStandardMaterial;
  private particleGeo: THREE.BufferGeometry;
  private wallGeo: THREE.BoxGeometry;

  // World groups & cached level state
  private levelGroup = new THREE.Group();
  private dynamicGroup = new THREE.Group();
  private currentMazeKey = '';
  private currentLevel = -1;
  private currentTheme: LevelTheme3D = getLevelTheme3D(1, 1);
  private currentWallMat: THREE.MeshStandardMaterial | null = null;
  private currentWallFadedMat: THREE.MeshStandardMaterial | null = null;
  private currentFloorMat: THREE.MeshStandardMaterial | null = null;
  private currentWallTex: THREE.CanvasTexture | null = null;
  private currentFloorTex: THREE.CanvasTexture | null = null;
  private wallRecords: WallSegmentRecord[] = [];
  private movingWallMeshes: Array<{ col: number; row: number; group: number; mesh: THREE.Mesh }> = [];
  private lastMovingWallVersion = -1;
  private teleporterRings: THREE.Mesh[] = [];
  private dustPoints: THREE.Points | null = null;
  private dustBaseY: Float32Array | null = null;
  private lanternGlows: THREE.MeshBasicMaterial[] = [];

  // Instanced cheese wedges
  private cheeseMesh: THREE.InstancedMesh | null = null;
  private cheeseSlots: Array<{ col: number; row: number; x: number; z: number; phase: number; visible: boolean }> = [];

  // Sour candies (power pellets)
  private sourCandies: Array<{ col: number; row: number; x: number; z: number; mesh: THREE.Group; phase: number }> = [];

  // Entities
  private mouse: MouseRig;
  private cats: Record<GhostId, CatRig>;
  private fruitMeshes = new Map<string, { mesh: THREE.Group; kindKey: string }>();
  private powerUpMesh: THREE.Group;

  // Particles pool
  private particles: Particle[] = [];

  // Animation & camera smoothing state
  private mouseYaw = 0;
  private mouseX = 0;
  private mouseZ = 0;
  private camPos = new THREE.Vector3(0, 9, 10);
  private camLook = new THREE.Vector3(0, 0, 0);
  private camYaw = 0;
  private camInitialized = false;
  private eatAnimTimer = 0;
  private sourAnimTimer = 0;
  private powerPulse = 0;
  private spotPos = new THREE.Vector3(0, 6, 4);
  private spotTargetPos = new THREE.Vector3(0, 0, 0);
  private catYaws: Record<GhostId, number> = { blinky: 0, pinky: 0, inky: 0, clyde: 0 };
  private catColorsCache = new Map<string, THREE.Color>();
  private lastFrameMs = 0;
  private rafId: number | null = null;
  private softTimerId: number | null = null;
  private disposed = false;

  // Pre-allocated scratch objects (zero GC per frame)
  private readonly _mat4 = new THREE.Matrix4();
  private readonly _quat = new THREE.Quaternion();
  private readonly _pos = new THREE.Vector3();
  private readonly _scale = new THREE.Vector3();
  private readonly _euler = new THREE.Euler();
  private readonly _proj = new THREE.Vector3();
  private readonly _segA = new THREE.Vector3();
  private readonly _segB = new THREE.Vector3();
  private readonly _segP = new THREE.Vector3();
  private readonly _segAB = new THREE.Vector3();
  private readonly _segAP = new THREE.Vector3();
  private readonly _upVec = new THREE.Vector3(0, 1, 0);

  private readonly getSnapshot: () => CheeseRenderSnapshot;
  private readonly onOverlayFrame: (frame: CheeseOverlayFrame) => void;
  private overlayTickMs = 0;
  private width = 960;
  private height = 600;

  // Bound event listeners
  private readonly handleResizeBound: () => void;
  private readonly handleContextLostBound: (e: Event) => void;
  private readonly handleContextRestoredBound: () => void;

  constructor(
    container: HTMLElement,
    getSnapshot: () => CheeseRenderSnapshot,
    onOverlayFrame: (frame: CheeseOverlayFrame) => void,
  ) {
    this.container = container;
    this.getSnapshot = getSnapshot;
    this.onOverlayFrame = onOverlayFrame;

    this.width = Math.max(320, container.clientWidth || 960);
    this.height = Math.max(240, container.clientHeight || 600);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.isSoftwareGl = detectSoftwareRenderer(this.renderer);
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.currentTheme.skyHex);
    this.scene.fog = new THREE.Fog(this.currentTheme.fogHex, this.currentTheme.fogNear, this.currentTheme.fogFar);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTarget = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envTarget.texture;

    this.camera = new THREE.PerspectiveCamera(48, this.width / this.height, 0.2, 95);
    this.camera.position.set(0, 12, 13);

    // 3-point lighting rig + camera-mounted spotlight for Levels 9 & 10
    this.ambientLight = new THREE.AmbientLight('#FFF5E1', 0.42);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight('#FFF8EB', '#7B6753', 0.75);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#FFF3D1', 2.15);
    this.keyLight.position.set(14, 24, 16);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      this.keyLight.shadow.camera.near = 4;
      this.keyLight.shadow.camera.far = 65;
      const sc = 20;
      this.keyLight.shadow.camera.left = -sc;
      this.keyLight.shadow.camera.right = sc;
      this.keyLight.shadow.camera.top = sc;
      this.keyLight.shadow.camera.bottom = -sc;
      this.keyLight.shadow.bias = -0.0005;
    }
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight('#A5C9FF', 0.65);
    this.rimLight.position.set(-14, 12, -16);
    this.scene.add(this.rimLight);

    this.spotLight = new THREE.SpotLight('#FFF6C8', 0, 20, Math.PI / 4.4, 0.58, 1.3);
    this.spotTarget = new THREE.Object3D();
    this.scene.add(this.spotTarget);
    this.spotLight.target = this.spotTarget;
    this.scene.add(this.spotLight);

    // Shared procedural assets
    this.shadowTex = createContactShadowTexture();
    this.glowTex = createGlowSpriteTexture();
    this.cheeseGeo = createCheeseWedgeGeometry();
    this.cheeseMat = new THREE.MeshStandardMaterial({
      color: '#FCD34D',
      emissive: '#F59E0B',
      emissiveIntensity: 0.28,
      roughness: 0.36,
      metalness: 0.05,
    });
    this.particleGeo = new THREE.SphereGeometry(0.065, 6, 6);
    this.wallGeo = new THREE.BoxGeometry(0.985, WALL_HEIGHT, 0.985);

    this.scene.add(this.levelGroup);
    this.scene.add(this.dynamicGroup);

    // Character rigs
    this.mouse = createMouseRig(this.shadowTex);
    this.dynamicGroup.add(this.mouse.root);

    this.cats = {
      blinky: createCatRig('blinky', this.shadowTex),
      pinky: createCatRig('pinky', this.shadowTex),
      inky: createCatRig('inky', this.shadowTex),
      clyde: createCatRig('clyde', this.shadowTex),
    };
    for (const id of GHOST_ORDER) {
      this.dynamicGroup.add(this.cats[id].root);
    }

    this.powerUpMesh = createPowerUpPickupMesh();
    this.powerUpMesh.visible = false;
    this.dynamicGroup.add(this.powerUpMesh);

    this.handleResizeBound = () => this.resize();
    this.handleContextLostBound = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
    };
    this.handleContextRestoredBound = () => {
      this.contextLost = false;
      this.currentMazeKey = '';
    };
    window.addEventListener('resize', this.handleResizeBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestoredBound);

    this.start();
  }

  public getDomElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public resize(): void {
    if (this.disposed) return;
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight);
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  /**
   * Maps a screen-relative cardinal arrow/WASD input to the maze cardinal direction
   * based on the current camera yaw so camera turns never disorient movement!
   */
  public mapScreenDirectionToMaze(screenDir: CardinalDirection): CardinalDirection {
    // Compute which maze cardinal vector aligns best with camera forward/right on XZ plane
    const snap = this.getSnapshot();
    if (snap.camera.viewMode === 'overview' || snap.camera.rotationSpeed <= 0.02) {
      return screenDir;
    }

    // Camera forward vector on ground plane (from camera looking toward camLook)
    const fx = this.camLook.x - this.camPos.x;
    const fz = this.camLook.z - this.camPos.z;
    const fl = Math.hypot(fx, fz);
    if (fl < 0.001) return screenDir;
    const nfx = fx / fl;
    const nfz = fz / fl;
    // Camera right vector = forward x up
    const nrx = -nfz;
    const nrz = nfx;

    let wx = 0;
    let wz = 0;
    if (screenDir === 'UP') {
      wx = nfx;
      wz = nfz;
    } else if (screenDir === 'DOWN') {
      wx = -nfx;
      wz = -nfz;
    } else if (screenDir === 'RIGHT') {
      wx = nrx;
      wz = nrz;
    } else {
      wx = -nrx;
      wz = -nrz;
    }

    // Snap to closest maze cardinal axis
    if (Math.abs(wx) >= Math.abs(wz)) {
      return wx >= 0 ? 'RIGHT' : 'LEFT';
    }
    return wz >= 0 ? 'DOWN' : 'UP';
  }

  private start(): void {
    this.lastFrameMs = performance.now();
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
      this.lastFrameMs = now;

      if (!this.contextLost) {
        this.resize();
        this.updateAndRender(dt, now);
      }

      if (this.isSoftwareGl) {
        // Yield briefly on software WebGL so UI clicks/keys stay crisp
        this.softTimerId = window.setTimeout(() => {
          this.rafId = window.requestAnimationFrame(tick);
        }, 18);
      } else {
        this.rafId = window.requestAnimationFrame(tick);
      }
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private clearLevelGroup(): void {
    for (const obj of [...this.levelGroup.children]) {
      this.levelGroup.remove(obj);
    }
    this.wallRecords = [];
    this.movingWallMeshes = [];
    this.teleporterRings = [];
    this.sourCandies = [];
    this.cheeseSlots = [];
    this.lanternGlows = [];
    this.dustPoints = null;
    this.dustBaseY = null;

    if (this.cheeseMesh) {
      this.cheeseMesh.geometry.dispose();
      this.cheeseMesh = null;
    }
    this.currentWallMat?.dispose();
    this.currentWallFadedMat?.dispose();
    this.currentFloorMat?.dispose();
    this.currentWallTex?.dispose();
    this.currentFloorTex?.dispose();
    this.currentWallMat = null;
    this.currentWallFadedMat = null;
    this.currentFloorMat = null;
    this.currentWallTex = null;
    this.currentFloorTex = null;
  }

  private rebuildLevel(snap: CheeseRenderSnapshot): void {
    this.clearLevelGroup();
    const maze = snap.maze;
    const theme = getLevelTheme3D(snap.level, snap.worldId);
    this.currentTheme = theme;
    this.currentLevel = snap.level;
    this.currentMazeKey = `${snap.mode}:${snap.level}:${maze.id}`;
    this.lastMovingWallVersion = -1;
    this.camInitialized = false;

    // Atmosphere & lighting mood
    this.scene.background = new THREE.Color(theme.skyHex);
    this.scene.fog = new THREE.Fog(theme.fogHex, theme.fogNear, theme.fogFar);
    this.ambientLight.color.set(theme.ambientHex);
    this.ambientLight.intensity = theme.ambientIntensity;
    this.hemiLight.color.set(theme.hemiSkyHex);
    this.hemiLight.groundColor.set(theme.hemiGroundHex);
    this.hemiLight.intensity = theme.hemiIntensity;
    this.keyLight.color.set(theme.keyHex);
    this.keyLight.intensity = theme.keyIntensity;
    this.rimLight.color.set(theme.rimHex);
    this.rimLight.intensity = theme.rimIntensity;
    this.spotLight.color.set(theme.spotlightHex);
    this.spotLight.intensity = theme.spotlightIntensity;
    this.spotLight.distance = theme.spotlightDistance;
    this.spotLight.angle = theme.spotlightAngle;
    this.spotLight.penumbra = theme.spotlightPenumbra;
    this.cheeseMat.emissiveIntensity = theme.cheeseEmissiveIntensity;

    // Diorama surrounding table/meadow rim so the maze sits inside a crafted miniature world
    const surroundGeo = new THREE.PlaneGeometry(110, 110);
    const surroundMat = new THREE.MeshStandardMaterial({
      color: theme.surroundHex,
      roughness: 0.94,
      metalness: 0.0,
    });
    const surround = new THREE.Mesh(surroundGeo, surroundMat);
    surround.rotation.x = -Math.PI / 2;
    surround.position.y = -0.18;
    surround.receiveShadow = true;
    this.levelGroup.add(surround);

    // Diorama plinth frame
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(maze.cols + 1.4, 0.22, maze.rows + 1.4),
      new THREE.MeshStandardMaterial({
        color: theme.mood === 'night' ? '#1B2235' : theme.wallTopHex,
        roughness: 0.65,
        metalness: 0.08,
      }),
    );
    plinth.position.set(0, -0.115, 0);
    plinth.receiveShadow = true;
    this.levelGroup.add(plinth);

    // Corridor floor with procedural checkered/stone canvas texture
    this.currentFloorTex = createFloorTexture(theme.floorBaseHex, theme.floorAltHex, theme.style);
    this.currentFloorMat = new THREE.MeshStandardMaterial({
      map: this.currentFloorTex,
      roughness: 0.86,
      metalness: 0.02,
    });
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(maze.cols, maze.rows), this.currentFloorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, 0, 0);
    floorMesh.receiveShadow = true;
    this.levelGroup.add(floorMesh);

    // Shared wall materials (opaque + smart obstruction translucent copy)
    this.currentWallTex = createWallTexture(theme.style);
    this.currentWallMat = new THREE.MeshStandardMaterial({
      map: this.currentWallTex,
      color: theme.wallTintHex,
      emissive: theme.wallEmissiveHex,
      emissiveIntensity: theme.wallEmissiveIntensity,
      roughness: theme.wallRoughness,
      metalness: theme.wallMetalness,
    });
    this.currentWallFadedMat = this.currentWallMat.clone();
    this.currentWallFadedMat.transparent = true;
    this.currentWallFadedMat.opacity = 0.28;
    this.currentWallFadedMat.depthWrite = false;

    const iceMat = new THREE.MeshStandardMaterial({
      color: '#BAE6FD',
      emissive: '#38BDF8',
      emissiveIntensity: 0.18,
      roughness: 0.1,
      metalness: 0.2,
      transparent: true,
      opacity: 0.55,
    });
    const iceGeo = new THREE.PlaneGeometry(0.96, 0.96);

    const gateMat = new THREE.MeshStandardMaterial({
      color: '#FBBF24',
      emissive: '#D97706',
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.75,
    });
    const gateGeo = new THREE.BoxGeometry(0.94, 0.22, 0.14);

    const movingWallMat = new THREE.MeshStandardMaterial({
      color: '#C084FC',
      emissive: '#7E22CE',
      emissiveIntensity: 0.45,
      roughness: 0.35,
      metalness: 0.25,
    });

    // Build exact maze geometry (zero changes to layout or connectivity!)
    for (let r = 0; r < maze.rows; r++) {
      for (let c = 0; c < maze.cols; c++) {
        const tile = maze.tiles[r][c];
        const wx = c + 0.5 - HALF_COLS;
        const wz = r + 0.5 - HALF_ROWS;

        if (tile === 'wall') {
          const wall = new THREE.Mesh(this.wallGeo, this.currentWallMat);
          wall.position.set(wx, WALL_HEIGHT / 2, wz);
          wall.castShadow = !this.isSoftwareGl;
          wall.receiveShadow = true;
          this.levelGroup.add(wall);
          this.wallRecords.push({ col: c, row: r, x: wx, z: wz, mesh: wall, faded: false });
        } else if (tile === 'gate') {
          const gate = new THREE.Mesh(gateGeo, gateMat);
          gate.position.set(wx, 0.38, wz);
          this.levelGroup.add(gate);
        } else if (tile === 'ice') {
          const ice = new THREE.Mesh(iceGeo, iceMat);
          ice.rotation.x = -Math.PI / 2;
          ice.position.set(wx, 0.012, wz);
          this.levelGroup.add(ice);
        } else if (tile === 'pellet') {
          this.cheeseSlots.push({
            col: c,
            row: r,
            x: wx,
            z: wz,
            phase: (c * 0.45 + r * 0.31) % (Math.PI * 2),
            visible: true,
          });
        } else if (tile === 'power') {
          const candy = createSourCandyMesh(this.glowTex);
          candy.position.set(wx, 0.34, wz);
          this.levelGroup.add(candy);
          this.sourCandies.push({
            col: c,
            row: r,
            x: wx,
            z: wz,
            mesh: candy,
            phase: (c + r) * 0.7,
          });
        }
      }
    }

    // Moving walls (Adventure mechanics)
    for (const slot of maze.movingWalls) {
      const wx = slot.col + 0.5 - HALF_COLS;
      const wz = slot.row + 0.5 - HALF_ROWS;
      const mw = new THREE.Mesh(new THREE.BoxGeometry(0.92, WALL_HEIGHT * 0.9, 0.92), movingWallMat);
      mw.position.set(wx, WALL_HEIGHT * 0.45, wz);
      this.levelGroup.add(mw);
      this.movingWallMeshes.push({ col: slot.col, row: slot.row, group: slot.group, mesh: mw });
    }

    // Teleporter rings
    for (const tp of maze.teleporters) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: tp.color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      });
      for (const node of [tp.a, tp.b]) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.44, 24), ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(node.col + 0.5 - HALF_COLS, 0.03, node.row + 0.5 - HALF_ROWS);
        this.levelGroup.add(ring);
        this.teleporterRings.push(ring);
      }
    }

    // Decorative corner accents/lanterns outside corridors so readability stays 100% crisp
    this.addCornerDioramaProps(theme.style, theme.mood, maze.cols, maze.rows);

    // Atmospheric floating dust motes for Level 9 twilight & Level 10 dark maze
    if (theme.isDarkLevel) {
      this.addFloatingDustMotes(theme.mood === 'twilight' ? 'twilight' : 'night');
    }

    // Instanced cheese wedges for optimal draw calls
    const count = Math.max(1, this.cheeseSlots.length);
    this.cheeseMesh = new THREE.InstancedMesh(this.cheeseGeo.clone(), this.cheeseMat, count);
    this.cheeseMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.cheeseMesh.castShadow = false;
    this.cheeseMesh.receiveShadow = false;
    this.cheeseMesh.frustumCulled = false;
    this.levelGroup.add(this.cheeseMesh);
    this.cheeseMesh.computeBoundingSphere();

    // Initialize mouse position immediately so camera starts framed nicely
    this.mouseX = toWorldX(snap.pacman.x);
    this.mouseZ = toWorldZ(snap.pacman.y);
    this.mouseYaw = dirToYaw(snap.pacman.dir === 'NONE' ? 'DOWN' : snap.pacman.dir);
    this.camYaw = this.mouseYaw;
  }

  private addCornerDioramaProps(style: DioramaWallStyle, mood: 'bright' | 'twilight' | 'night', cols: number, rows: number): void {
    const corners: Array<[number, number]> = [
      [-cols / 2 - 0.9, -rows / 2 - 0.9],
      [cols / 2 + 0.9, -rows / 2 - 0.9],
      [-cols / 2 - 0.9, rows / 2 + 0.9],
      [cols / 2 + 0.9, rows / 2 + 0.9],
      [-cols / 2 - 0.9, 0],
      [cols / 2 + 0.9, 0],
    ];

    if (style === 'candy_garden') {
      const caneMat = new THREE.MeshStandardMaterial({ color: '#F472B6', roughness: 0.3 });
      const topMat = new THREE.MeshStandardMaterial({ color: '#FDE68A', roughness: 0.25 });
      for (const [x, z] of corners) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.5, 10), caneMat);
        post.position.set(x, 0.75, z);
        this.levelGroup.add(post);
        const pop = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), topMat);
        pop.position.set(x, 1.6, z);
        this.levelGroup.add(pop);
      }
      return;
    }

    // Warm miniature castle lanterns (pure emissive glow — zero extra shadow-casting lights!)
    const postMat = new THREE.MeshStandardMaterial({ color: '#3F3A36', roughness: 0.7, metalness: 0.35 });
    for (const [x, z] of corners) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 1.25, 8), postMat);
      post.position.set(x, 0.62, z);
      this.levelGroup.add(post);

      const glowColor = mood === 'night' ? '#FDE68A' : '#FBBF24';
      const glowMat = new THREE.MeshBasicMaterial({ color: glowColor });
      this.lanternGlows.push(glowMat);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), glowMat);
      lamp.position.set(x, 1.32, z);
      this.levelGroup.add(lamp);
    }
  }

  private addFloatingDustMotes(mood: 'twilight' | 'night'): void {
    const count = 90;
    const positions = new Float32Array(count * 3);
    this.dustBaseY = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 28;
      const y = 0.6 + Math.random() * 4.5;
      positions[i * 3 + 1] = y;
      this.dustBaseY[i] = y;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 30;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: this.glowTex,
      color: mood === 'night' ? '#FDE68A' : '#FDBA74',
      size: mood === 'night' ? 0.22 : 0.18,
      transparent: true,
      opacity: mood === 'night' ? 0.68 : 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.levelGroup.add(this.dustPoints);
  }

  private spawnParticles(x: number, y: number, z: number, colorHex: string, count: number, speed: number, gravity = 6.5): void {
    const color = this.getColor(colorHex);
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) {
        const oldest = this.particles.shift()!;
        this.dynamicGroup.remove(oldest.mesh);
        (oldest.mesh.material as THREE.Material).dispose();
      }
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(x, y, z);
      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.75);
      this.dynamicGroup.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: 1.6 + Math.random() * speed * 0.9,
        vz: Math.sin(angle) * spd,
        life: 0.42 + Math.random() * 0.35,
        maxLife: 0.77,
        gravity,
        baseScale: 0.65 + Math.random() * 0.95,
      });
    }
  }

  private getColor(hex: string): THREE.Color {
    let c = this.catColorsCache.get(hex);
    if (!c) {
      c = new THREE.Color(hex);
      this.catColorsCache.set(hex, c);
    }
    return c;
  }

  private processEvents(snap: CheeseRenderSnapshot): void {
    for (const ev of snap.events) {
      const wx = toWorldX(ev.x);
      const wz = toWorldZ(ev.y);
      if (ev.type === 'pellet') {
        this.eatAnimTimer = 0.24;
        this.spawnParticles(wx, 0.28, wz, '#FDE047', snap.reducedMotion ? 3 : 6, 1.9);
      } else if (ev.type === 'power') {
        this.sourAnimTimer = 0.72;
        this.powerPulse = 1.0;
        this.spawnParticles(wx, 0.42, wz, '#A3E635', snap.reducedMotion ? 6 : 14, 3.1, 3.2);
        this.spawnParticles(wx, 0.42, wz, '#38BDF8', snap.reducedMotion ? 4 : 10, 2.8, 2.8);
      } else if (ev.type === 'fruit') {
        const col =
          ev.isGolden
            ? '#FDE047'
            : ev.foodKind === 'candy'
            ? '#EC4899'
            : ev.foodKind === 'chocolate'
            ? '#8B5A2B'
            : ev.foodKind === 'cookie'
            ? '#D49A56'
            : '#F59E0B';
        this.eatAnimTimer = 0.32;
        this.spawnParticles(wx, 0.45, wz, col, snap.reducedMotion ? 6 : 14, 2.9, 5.2);
        this.spawnParticles(wx, 0.45, wz, '#FEF08A', snap.reducedMotion ? 2 : 6, 2.3, 4.0);
      } else if (ev.type === 'ghost_eaten') {
        this.spawnParticles(wx, 0.5, wz, ev.color ?? '#93C5FD', snap.reducedMotion ? 6 : 14, 3.2, 4.0);
        this.spawnParticles(wx, 0.5, wz, '#FFFFFF', 8, 2.6, 2.2);
      } else if (ev.type === 'death') {
        this.spawnParticles(wx, 0.55, wz, '#FDE047', 10, 2.4, 3.0);
      } else if (ev.type === 'level_complete') {
        this.spawnParticles(wx, 0.9, wz, '#FACC15', 16, 3.6, 4.2);
        this.spawnParticles(wx, 0.9, wz, '#EC4899', 10, 3.4, 4.2);
        this.spawnParticles(wx, 0.9, wz, '#38BDF8', 10, 3.4, 4.2);
      }
    }
  }

  private updateAndRender(dt: number, nowMs: number): void {
    const snap = this.getSnapshot();
    const mazeKey = `${snap.mode}:${snap.level}:${snap.maze.id}`;
    if (mazeKey !== this.currentMazeKey || snap.level !== this.currentLevel) {
      this.rebuildLevel(snap);
    }

    this.processEvents(snap);

    const t = snap.elapsedTime;
    const reduce = snap.reducedMotion;
    this.eatAnimTimer = Math.max(0, this.eatAnimTimer - dt);
    this.sourAnimTimer = Math.max(0, this.sourAnimTimer - dt);
    this.powerPulse = Math.max(0, this.powerPulse - dt * 2.4);

    // 1. Update Cheese wedges (InstancedMesh)
    if (this.cheeseMesh) {
      const tiles = snap.maze.tiles;
      for (let i = 0; i < this.cheeseSlots.length; i++) {
        const slot = this.cheeseSlots[i];
        const stillThere = tiles[slot.row]?.[slot.col] === 'pellet';
        slot.visible = stillThere;
        if (!stillThere) {
          this._scale.set(0, 0, 0);
          this._pos.set(slot.x, -5, slot.z);
          this._quat.identity();
        } else {
          const hover = reduce ? 0 : Math.sin(t * 2.8 + slot.phase) * 0.045;
          const rotY = reduce ? 0.4 : t * 1.45 + slot.phase;
          this._pos.set(slot.x, 0.24 + hover, slot.z);
          this._euler.set(0, rotY, 0);
          this._quat.setFromEuler(this._euler);
          const sc = this.currentTheme.isDarkLevel ? 1.08 : 0.96;
          this._scale.set(sc, sc, sc);
        }
        this._mat4.compose(this._pos, this._quat, this._scale);
        this.cheeseMesh.setMatrixAt(i, this._mat4);
      }
      this.cheeseMesh.instanceMatrix.needsUpdate = true;
    }

    // 2. Update Super Sour candies
    for (const sc of this.sourCandies) {
      const visible = snap.maze.tiles[sc.row]?.[sc.col] === 'power';
      sc.mesh.visible = visible;
      if (!visible) continue;
      const pulse = reduce ? 1 : 1 + Math.sin(t * 5.2 + sc.phase) * 0.14;
      sc.mesh.position.y = 0.36 + (reduce ? 0 : Math.sin(t * 3.4 + sc.phase) * 0.08);
      sc.mesh.rotation.y = reduce ? 0 : t * 2.1 + sc.phase;
      sc.mesh.scale.setScalar(pulse);
    }

    // 3. Moving walls sync
    if (this.movingWallMeshes.length > 0 && snap.movingWallVersion !== this.lastMovingWallVersion) {
      this.lastMovingWallVersion = snap.movingWallVersion;
      for (const mw of this.movingWallMeshes) {
        const closed = snap.maze.movingWallsClosed;
        mw.mesh.visible = closed;
      }
    }

    // Teleporter spin
    if (!reduce) {
      for (let i = 0; i < this.teleporterRings.length; i++) {
        this.teleporterRings[i].rotation.z = t * 2.6 + i;
      }
    }

    // Floating dust motes drift
    if (this.dustPoints && this.dustBaseY && !reduce) {
      const attr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < this.dustBaseY.length; i++) {
        attr.setY(i, this.dustBaseY[i] + Math.sin(t * 0.7 + i * 0.9) * 0.35);
      }
      attr.needsUpdate = true;
    }

    // 4. Update Mouse character + expressive animations
    const targetMx = toWorldX(snap.pacman.x);
    const targetMz = toWorldZ(snap.pacman.y);
    // Snap cleanly across wrap tunnels instead of streaking through the maze
    if (Math.hypot(targetMx - this.mouseX, targetMz - this.mouseZ) > 3.5) {
      this.mouseX = targetMx;
      this.mouseZ = targetMz;
    } else {
      const followA = 1 - Math.exp(-26 * dt);
      this.mouseX += (targetMx - this.mouseX) * followA;
      this.mouseZ += (targetMz - this.mouseZ) * followA;
    }

    const desiredYaw = dirToYaw(snap.pacman.dir === 'NONE' ? snap.pacman.nextDir : snap.pacman.dir);
    const prevYaw = this.mouseYaw;
    this.mouseYaw = lerpAngle(this.mouseYaw, desiredYaw, 1 - Math.exp(-16 * dt));
    const turnLean = Math.max(-0.28, Math.min(0.28, (this.mouseYaw - prevYaw) * 2.8));

    // Compute nearest dangerous cat distance for mouse alert & HUD cue
    let nearestCatDist = 999;
    for (const id of GHOST_ORDER) {
      const g = snap.ghosts[id];
      if (g.state === 'CHASE' || g.state === 'SCATTER') {
        const d = Math.hypot(toWorldX(g.x) - this.mouseX, toWorldZ(g.y) - this.mouseZ);
        if (d < nearestCatDist) nearestCatDist = d;
      }
    }
    const catAlert = Math.max(0, Math.min(1, (5.2 - nearestCatDist) / 3.4));
    const powerActive = snap.frightenedRemaining > 0;
    const isMoving = snap.state === 'PLAYING' && snap.pacman.moving;

    this.mouse.root.position.set(this.mouseX, 0, this.mouseZ);
    this.mouse.root.rotation.y = this.mouseYaw;

    // Power-mode aura ring
    const auraMat = this.mouse.auraRing.material as THREE.MeshBasicMaterial;
    if (powerActive) {
      const fading = snap.frightenedRemaining < 2.2 ? snap.frightenedRemaining / 2.2 : 1;
      auraMat.opacity = (0.48 + Math.sin(t * 10) * 0.16) * fading;
      this.mouse.auraRing.scale.setScalar(1 + Math.sin(t * 7) * 0.08);
      this.mouse.furMat.emissive.set('#4D7C0F');
      this.mouse.furMat.emissiveIntensity = 0.25 * fading;
    } else if (this.currentTheme.isDarkLevel) {
      // Subtle rim visibility in darkness so the mouse never disappears!
      auraMat.opacity = 0;
      this.mouse.furMat.emissive.set('#475569');
      this.mouse.furMat.emissiveIntensity = 0.24;
    } else {
      auraMat.opacity = 0;
      this.mouse.furMat.emissive.set('#000000');
      this.mouse.furMat.emissiveIntensity = 0;
    }

    if (snap.state === 'DYING') {
      // Funny cartoon jump + spinning stars
      const dp = Math.min(1, Math.max(0, snap.deathProgress));
      this.mouse.bodyPivot.position.y = Math.sin(dp * Math.PI) * 0.95;
      this.mouse.bodyPivot.rotation.z = Math.sin(dp * Math.PI * 3) * 0.35;
      this.mouse.bodyPivot.rotation.y = dp * Math.PI * 4;
      this.mouse.starsGroup.visible = true;
      this.mouse.starsGroup.rotation.y = t * 5.2;
      this.mouse.earLeft.rotation.x = -0.35;
      this.mouse.earRight.rotation.x = -0.35;
    } else if (snap.state === 'LEVEL_COMPLETE') {
      // Happy victory hops!
      this.mouse.starsGroup.visible = false;
      this.mouse.bodyPivot.rotation.y = 0;
      this.mouse.bodyPivot.rotation.z = 0;
      this.mouse.bodyPivot.position.y = Math.abs(Math.sin(t * 8.5)) * 0.38;
      this.mouse.headPivot.rotation.x = -0.15;
    } else {
      this.mouse.starsGroup.visible = false;
      this.mouse.bodyPivot.rotation.y = 0;
      const runFreq = powerActive ? 21 : catAlert > 0.4 ? 19 : 14;
      if (isMoving && !reduce) {
        this.mouse.bodyPivot.position.y = Math.abs(Math.sin(t * runFreq)) * 0.085;
        this.mouse.bodyPivot.rotation.z = -turnLean;
        this.mouse.paws.forEach((p, idx) => {
          const swing = Math.sin(t * runFreq + (idx === 0 || idx === 3 ? 0 : Math.PI)) * 0.095;
          p.position.z = (idx < 2 ? 0.14 : -0.16) + swing;
        });
        this.mouse.tailPivot.rotation.y = Math.sin(t * (powerActive ? 14 : 9)) * 0.48;
        this.mouse.tailTip.rotation.y = Math.sin(t * (powerActive ? 14 : 9) - 0.8) * 0.38;
      } else {
        this.mouse.bodyPivot.position.y = reduce ? 0 : Math.sin(t * 2.5) * 0.02;
        this.mouse.bodyPivot.rotation.z = 0;
        this.mouse.tailPivot.rotation.y = reduce ? 0 : Math.sin(t * 2.4) * 0.25;
        this.mouse.tailTip.rotation.y = reduce ? 0 : Math.sin(t * 2.4 - 0.7) * 0.2;
      }

      // Sour candy head-shake + upright surprised ears!
      if (this.sourAnimTimer > 0 && !reduce) {
        this.mouse.headPivot.rotation.y = Math.sin(t * 42) * 0.42;
        this.mouse.headPivot.rotation.z = Math.sin(t * 38) * 0.18;
        this.mouse.earLeft.rotation.x = 0.38;
        this.mouse.earRight.rotation.x = 0.38;
      } else if (this.eatAnimTimer > 0) {
        this.mouse.headPivot.rotation.y = 0;
        this.mouse.headPivot.rotation.z = 0;
        this.mouse.headPivot.rotation.x = Math.sin(t * 32) * 0.14;
      } else if (!isMoving && !reduce) {
        this.mouse.headPivot.rotation.y = Math.sin(t * 1.4) * 0.28;
        this.mouse.headPivot.rotation.x = Math.sin(t * 1.9) * 0.06;
        this.mouse.headPivot.rotation.z = 0;
      } else {
        this.mouse.headPivot.rotation.y = 0;
        this.mouse.headPivot.rotation.x = 0;
        this.mouse.headPivot.rotation.z = 0;
      }

      // Ears fold back when a cat gets close
      if (this.sourAnimTimer <= 0) {
        const twitch = reduce ? 0 : Math.sin(t * 5.2) * 0.06;
        this.mouse.earLeft.rotation.x = -catAlert * 0.48 + twitch;
        this.mouse.earRight.rotation.x = -catAlert * 0.48 - twitch;
      }
      // Subtle whisker wiggle
      const wWig = reduce ? 0 : Math.sin(t * (this.eatAnimTimer > 0 ? 34 : 5)) * 0.08;
      this.mouse.whiskersLeft.rotation.y = wWig;
      this.mouse.whiskersRight.rotation.y = -wWig;
    }

    // 5. Update 4 Cats (Ginger, Shadow, Snowball, Patches)
    const frozen = (snap.activePowerTimers.FREEZE ?? 0) > 0;
    const isFlashing =
      snap.frightenedRemaining > 0 &&
      snap.frightenedRemaining < 2.2 &&
      Math.floor(t * 7.5) % 2 === 0;

    for (const id of GHOST_ORDER) {
      const g = snap.ghosts[id];
      const rig = this.cats[id];
      const gx = toWorldX(g.x);
      const gz = toWorldZ(g.y);
      rig.root.position.set(gx, 0, gz);

      const targetYaw = dirToYaw(g.dir);
      this.catYaws[id] = lerpAngle(this.catYaws[id], targetYaw, 1 - Math.exp(-15 * dt));
      rig.root.rotation.y = this.catYaws[id];

      const isReturning = g.state === 'RETURNING_HOME' || g.state === 'EATEN';
      const isFright = g.state === 'FRIGHTENED';

      // Returning cats show bright floating spirit eyes back to the house
      rig.bodyPivot.children.forEach((child) => {
        if (child !== rig.headPivot) child.visible = !isReturning;
      });
      rig.shadowMesh.visible = !isReturning;
      rig.headPivot.children.forEach((child) => {
        const isEye = child === rig.pupilLeft || child === rig.pupilRight || (child instanceof THREE.Mesh && (child.material === rig.eyeLeftMat || child.material === rig.eyeRightMat));
        if (isReturning) child.visible = isEye;
        else child.visible = true;
      });

      if (isFright && !isFlashing) {
        for (const m of rig.furMats) {
          m.color.set('#4F46E5');
          m.emissive.set('#312E81');
          m.emissiveIntensity = 0.38;
        }
        rig.eyeLeftMat.color.set('#E0F2FE');
        rig.eyeLeftMat.emissive.set('#BAE6FD');
        rig.eyeLeftMat.emissiveIntensity = 1.25;
        rig.eyeRightMat.color.set('#E0F2FE');
        rig.eyeRightMat.emissive.set('#BAE6FD');
        rig.eyeRightMat.emissiveIntensity = 1.25;
        rig.tailPivot.rotation.x = 0.25; // stiff nervous tail
        rig.tailPivot.rotation.y = 0;
        rig.bodyPivot.position.y = reduce ? 0 : Math.abs(Math.sin(t * 14 + g.bobPhase)) * 0.06;
      } else if (frozen && !isReturning) {
        for (const m of rig.furMats) {
          m.color.set('#7DD3FC');
          m.emissive.set('#0284C7');
          m.emissiveIntensity = 0.32;
        }
        rig.bodyPivot.position.y = 0;
      } else {
        rig.furMats.forEach((m, idx) => {
          m.color.setHex(rig.originalColors[idx]);
          if (this.currentTheme.isDarkLevel) {
            m.emissive.setHex(rig.originalColors[idx]);
            m.emissiveIntensity = id === 'pinky' ? 0.16 : 0.22; // gentle rim readability in darkness
          } else {
            m.emissive.setHex(rig.originalEmissives[idx]);
            m.emissiveIntensity = 0;
          }
        });
        rig.eyeLeftMat.color.setHex(rig.originalEyeColor);
        rig.eyeLeftMat.emissive.setHex(rig.originalEyeColor);
        rig.eyeLeftMat.emissiveIntensity = this.currentTheme.isDarkLevel ? 2.1 : 0.72;
        rig.eyeRightMat.color.setHex(rig.originalEyeColor);
        rig.eyeRightMat.emissive.setHex(rig.originalEyeColor);
        rig.eyeRightMat.emissiveIntensity = this.currentTheme.isDarkLevel ? 2.1 : 0.72;

        // Distinct cat animations matching personalities
        if (!reduce) {
          if (id === 'blinky') {
            // Ginger: low determined stalking posture
            rig.bodyPivot.position.y = -0.02 + Math.abs(Math.sin(t * 12 + g.bobPhase)) * 0.04;
            rig.headPivot.position.y = 0.4;
            rig.tailPivot.rotation.y = Math.sin(t * 7) * 0.32;
          } else if (id === 'pinky') {
            // Shadow: smooth sleek glide
            rig.bodyPivot.position.y = Math.sin(t * 6 + g.bobPhase) * 0.025;
            rig.headPivot.rotation.y = Math.sin(t * 2.5) * 0.18;
            rig.tailPivot.rotation.y = Math.sin(t * 4.8) * 0.55;
          } else if (id === 'inky') {
            // Snowball: playful little hops
            rig.bodyPivot.position.y = Math.abs(Math.sin(t * 9.5 + g.bobPhase)) * 0.13;
            rig.tailPivot.rotation.y = Math.sin(t * 10) * 0.42;
          } else {
            // Patches: quick alert movements
            rig.bodyPivot.position.y = Math.abs(Math.sin(t * 11 + g.bobPhase)) * 0.07;
            rig.earLeft.rotation.x = Math.sin(t * 8) * 0.16;
            rig.earRight.rotation.x = -Math.sin(t * 8) * 0.16;
            rig.tailPivot.rotation.y = Math.sin(t * 8.5) * 0.36;
          }
          rig.paws.forEach((p, idx) => {
            p.position.z = (idx < 2 ? 0.16 : -0.18) + Math.sin(t * 12 + (idx % 2 === 0 ? 0 : Math.PI)) * 0.08;
          });
        }
      }

      // Haunted world subtle ghosting alpha
      const invis = g.invisibilityAlpha ?? 1;
      rig.root.visible = invis > 0.12 || isReturning;
    }

    // 6. Update Bonus Food meshes (Chocolate, Candy, Cookie, Peanuts)
    const activeIds = new Set<string>();
    for (const f of snap.fruits) {
      if (!f.active) continue;
      activeIds.add(f.id);
      const kind = BONUS_FOOD_MAP[f.type];
      const kindKey = `${kind}:${f.isGolden ? 1 : 0}`;
      let entry = this.fruitMeshes.get(f.id);
      if (!entry || entry.kindKey !== kindKey) {
        if (entry) this.dynamicGroup.remove(entry.mesh);
        const mesh = createBonusFoodMesh(kind, f.isGolden);
        this.dynamicGroup.add(mesh);
        entry = { mesh, kindKey };
        this.fruitMeshes.set(f.id, entry);
      }
      entry.mesh.position.set(
        toWorldX(f.x),
        0.42 + (reduce ? 0 : Math.sin(t * 3.8 + f.x) * 0.08),
        toWorldZ(f.y),
      );
      entry.mesh.rotation.y = reduce ? 0.5 : t * 1.9;
    }
    for (const [fid, entry] of this.fruitMeshes.entries()) {
      if (!activeIds.has(fid)) {
        this.dynamicGroup.remove(entry.mesh);
        this.fruitMeshes.delete(fid);
      }
    }

    // 7. Update Adventure Power-Up pickup
    if (snap.powerUpPickup && snap.powerUpPickup.active) {
      this.powerUpMesh.visible = true;
      this.powerUpMesh.position.set(
        toWorldX(snap.powerUpPickup.x),
        0.44 + (reduce ? 0 : Math.sin(t * 4.5) * 0.08),
        toWorldZ(snap.powerUpPickup.y),
      );
      this.powerUpMesh.rotation.y = reduce ? 0 : t * 2.5;
    } else {
      this.powerUpMesh.visible = false;
    }

    // 8. Update Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.dynamicGroup.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.05, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      const ratio = p.life / p.maxLife;
      p.mesh.scale.setScalar(p.baseScale * ratio);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = ratio;
    }

    // 9. Third-Person Follow Camera Controller
    this.updateCamera(snap, dt);

    // 10. Camera-mounted Forward SpotLight (Levels 9 & 10)
    if (this.currentTheme.isDarkLevel) {
      const dirVec = DIR_VECTOR[snap.pacman.dir === 'NONE' ? snap.pacman.nextDir : snap.pacman.dir];
      const lookAheadX = this.mouseX + dirVec.dx * 3.8;
      const lookAheadZ = this.mouseZ + dirVec.dy * 3.8;
      const damp = 1 - Math.exp(-8.5 * dt);
      this.spotTargetPos.lerp(this._pos.set(lookAheadX, 0.1, lookAheadZ), damp);
      this.spotPos.lerp(
        this._scale.set(
          this.mouseX - dirVec.dx * 1.4,
          this.currentTheme.mood === 'night' ? 6.2 : 7.0,
          this.mouseZ - dirVec.dy * 1.4,
        ),
        damp,
      );
      this.spotLight.position.copy(this.spotPos);
      this.spotTarget.position.copy(this.spotTargetPos);
      this.spotTarget.updateMatrixWorld();
    }

    // 11. Selective Wall Obstruction Fading (never fades the whole maze!)
    this.updateWallObstructions(snap);

    // 12. Render 3D scene
    this.renderer.render(this.scene, this.camera);

    // 13. Throttled DOM overlay projection (popups + dark-mode cat warnings)
    if (nowMs - this.overlayTickMs >= 32) {
      this.overlayTickMs = nowMs;
      this.pushOverlayFrame(snap, catAlert);
    }
  }

  private updateCamera(snap: CheeseRenderSnapshot, dt: number): void {
    const camCfg = snap.camera;
    const reduce = snap.reducedMotion;
    const smoothRate = reduce ? 12 : 2.8 + camCfg.smoothing * 6.5;

    if (snap.state === 'MAIN_MENU') {
      // Scenic elevated slow diorama orbit during the title screen
      const angle = reduce ? 0.35 : snap.elapsedTime * 0.14;
      const radius = 19.5;
      this._pos.set(Math.sin(angle) * radius, 17.5, Math.cos(angle) * radius);
      this._segP.set(0, 0, 1.2);
      this.camPos.lerp(this._pos, 1 - Math.exp(-2.8 * dt));
      this.camLook.lerp(this._segP, 1 - Math.exp(-3.2 * dt));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      return;
    }

    if (camCfg.viewMode === 'overview') {
      // Classic elevated whole-maze diorama view
      const dist = 25.5;
      this._pos.set(this.mouseX * 0.2, 24.5, dist * 0.62 + this.mouseZ * 0.16);
      this._segP.set(this.mouseX * 0.2, 0, this.mouseZ * 0.24);
      const a = this.camInitialized ? 1 - Math.exp(-smoothRate * dt) : 1;
      this.camPos.lerp(this._pos, a);
      this.camLook.lerp(this._segP, a);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      this.camInitialized = true;
      return;
    }

    // Third-person elevated chase camera (~45-55° downward, mouse in lower-middle viewport!)
    const dir = snap.pacman.dir === 'NONE' ? snap.pacman.nextDir : snap.pacman.dir;
    const dv = DIR_VECTOR[dir];

    // Smooth camera yaw — when rotationSpeed is 0, stays comfortably south-facing (fixed-north)
    const targetYaw =
      camCfg.rotationSpeed <= 0.02 || reduce ? Math.PI : dirToYaw(dir);
    const yawRate = 1 - Math.exp(-(0.8 + camCfg.rotationSpeed * 3.8) * dt);
    this.camYaw = this.camInitialized ? lerpAngle(this.camYaw, targetYaw, yawRate) : targetYaw;

    // Behind-camera offset using damped yaw
    const backX = -Math.sin(this.camYaw) * camCfg.distance;
    const backZ = -Math.cos(this.camYaw) * camCfg.distance;
    // Slight look-ahead so mouse sits in lower-middle and player sees intersections ahead
    const lookX = this.mouseX + dv.dx * 1.45;
    const lookZ = this.mouseZ + dv.dy * 1.45;

    this._pos.set(this.mouseX + backX, camCfg.height, this.mouseZ + backZ);
    this._segP.set(lookX, 0.25, lookZ);

    const alpha = this.camInitialized ? 1 - Math.exp(-smoothRate * dt) : 1;
    this.camPos.lerp(this._pos, alpha);
    this.camLook.lerp(this._segP, alpha);
    this.camInitialized = true;

    // Subtle tiny shake on ghost catch/impact (never excessive)
    let sx = 0;
    let sy = 0;
    if (snap.shakeTimer > 0 && !reduce) {
      const mag = Math.min(0.14, snap.shakeTimer * 0.45);
      sx = (Math.random() - 0.5) * mag;
      sy = (Math.random() - 0.5) * mag;
    }

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camLook);
  }

  private updateWallObstructions(snap: CheeseRenderSnapshot): void {
    if (!this.currentWallMat || !this.currentWallFadedMat) return;
    if (snap.state === 'MAIN_MENU' || snap.camera.viewMode === 'overview') {
      for (const wr of this.wallRecords) {
        if (wr.faded) {
          wr.mesh.material = this.currentWallMat;
          wr.faded = false;
        }
      }
      return;
    }

    // Check segment from camera to mouse (plus nearby threat cat)
    this._segA.copy(this.camPos);
    this._segB.set(this.mouseX, 0.45, this.mouseZ);
    this._segAB.subVectors(this._segB, this._segA);
    const lenSq = Math.max(0.0001, this._segAB.lengthSq());

    for (const wr of this.wallRecords) {
      // Fast XZ reject: only check walls roughly between camera and mouse
      const distMouse = Math.hypot(wr.x - this.mouseX, wr.z - this.mouseZ);
      let shouldFade = false;
      if (distMouse < 3.6) {
        this._segP.set(wr.x, 0.5, wr.z);
        this._segAP.subVectors(this._segP, this._segA);
        const tSeg = Math.max(0, Math.min(1, this._segAP.dot(this._segAB) / lenSq));
        if (tSeg > 0.25 && tSeg < 0.99) {
          const cx = this._segA.x + this._segAB.x * tSeg;
          const cz = this._segA.z + this._segAB.z * tSeg;
          const cy = this._segA.y + this._segAB.y * tSeg;
          if (Math.hypot(wr.x - cx, wr.z - cz) < 0.78 && cy < WALL_HEIGHT + 0.55) {
            shouldFade = true;
          }
        }
      }

      if (shouldFade !== wr.faded) {
        wr.faded = shouldFade;
        wr.mesh.material = shouldFade ? this.currentWallFadedMat : this.currentWallMat;
      }
    }
  }

  private pushOverlayFrame(snap: CheeseRenderSnapshot, nearestCatDanger: number): void {
    const popups: ProjectedPopup[] = [];
    for (const pop of snap.popups) {
      this._proj.set(toWorldX(pop.x), 0.95, toWorldZ(pop.y));
      this._proj.project(this.camera);
      if (this._proj.z > 1 || this._proj.z < -1) continue;
      const sx = (this._proj.x * 0.5 + 0.5) * this.width;
      const sy = (-this._proj.y * 0.5 + 0.5) * this.height;
      const progress = Math.min(1, Math.max(0, 1 - pop.life / pop.maxLife));
      const alpha = progress < 0.45 ? 1 : Math.max(0, 1 - (progress - 0.45) / 0.55);
      const scale = pop.isGhostBonus
        ? progress < 0.22
          ? 0.9 + (progress / 0.22) * 0.4
          : 1.3 - progress * 0.25
        : 1.0;
      popups.push({
        id: pop.id,
        x: sx,
        y: sy,
        text: pop.text,
        color: pop.color,
        alpha,
        scale,
        isGhostBonus: pop.isGhostBonus,
      });
    }

    // Subtle cat warning indicators in dark levels (9 & 10) when a cat approaches near/outside light cone
    const catWarnings: CatWarningCue[] = [];
    if (this.currentTheme.isDarkLevel && snap.state === 'PLAYING') {
      for (const id of GHOST_ORDER) {
        const g = snap.ghosts[id];
        if (g.state !== 'CHASE' && g.state !== 'SCATTER') continue;
        const gx = toWorldX(g.x);
        const gz = toWorldZ(g.y);
        const dist = Math.hypot(gx - this.mouseX, gz - this.mouseZ);
        if (dist > 8.5) continue;
        this._proj.set(gx, 0.5, gz).project(this.camera);
        const onScreen =
          this._proj.z >= -1 &&
          this._proj.z <= 1 &&
          this._proj.x >= -0.88 &&
          this._proj.x <= 0.88 &&
          this._proj.y >= -0.85 &&
          this._proj.y <= 0.85;
        if (onScreen && dist < 5.0) continue;
        const sx = Math.max(40, Math.min(this.width - 40, (this._proj.x * 0.5 + 0.5) * this.width));
        const sy = Math.max(76, Math.min(this.height - 64, (-this._proj.y * 0.5 + 0.5) * this.height));
        const angle = Math.atan2(sy - this.height / 2, sx - this.width / 2);
        catWarnings.push({
          id,
          x: sx,
          y: sy,
          angle,
          intensity: Math.max(0.25, Math.min(1, (8.5 - dist) / 5.5)),
        });
      }
    }

    this.onOverlayFrame({
      popups,
      catWarnings,
      nearestCatDanger,
      powerPulse: this.powerPulse,
      themeMood: this.currentTheme.mood,
      styleName: this.currentTheme.styleName,
      highContrastHud: this.currentTheme.highContrastHud,
    });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) window.cancelAnimationFrame(this.rafId);
    if (this.softTimerId !== null) window.clearTimeout(this.softTimerId);
    window.removeEventListener('resize', this.handleResizeBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestoredBound);

    this.clearLevelGroup();
    for (const p of this.particles) {
      this.dynamicGroup.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.particles = [];
    this.shadowTex.dispose();
    this.glowTex.dispose();
    this.cheeseGeo.dispose();
    this.cheeseMat.dispose();
    this.particleGeo.dispose();
    this.wallGeo.dispose();
    this.envTarget.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
