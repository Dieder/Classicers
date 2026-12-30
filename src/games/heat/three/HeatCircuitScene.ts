import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildPolePositionCar, type PolePositionCarHandle } from './PolePositionCar';
import { HEAT_TRACKS } from '../tracks';
import type { HeatState, TrackDef, TrackId } from '../types';

export type HeatCameraMode = 'chase' | 'overview' | 'free';

const isSoftwareGl = (() => {
  if (typeof document === 'undefined') return false;
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
})();

// Module-scope reusable math helpers (zero GC inside animation loop)
const _pt = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _camGoal = new THREE.Vector3();
const _lookGoal = new THREE.Vector3();
const _dummy = new THREE.Object3D();

function createAsphaltTexture(baseColor: string, maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, w, h);

  // Subtle gravel/asphalt grain
  for (let i = 0; i < 6000; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const shade = Math.random() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${shade},${shade},${shade},${0.03 + Math.random() * 0.05})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp outer white boundary lines
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(6, 0, 18, h);
  ctx.fillRect(w - 24, 0, 18, h);

  // Inner red/white edge shoulder stripes for instant road readability from far away
  const stripeH = 64;
  for (let y = 0; y < h; y += stripeH) {
    ctx.fillStyle = (y / stripeH) % 2 === 0 ? 'rgba(239,68,68,0.85)' : 'rgba(255,255,255,0.88)';
    ctx.fillRect(0, y, 6, stripeH);
    ctx.fillRect(w - 6, y, 6, stripeH);
  }

  // Bold dashed center lane divider
  ctx.fillStyle = 'rgba(254,240,138,0.88)';
  for (let y = 0; y < h; y += 64) {
    ctx.fillRect(w / 2 - 5, y + 8, 10, 34);
  }

  // Subtle dark rubber tire grooves in both lanes
  ctx.fillStyle = 'rgba(10,12,16,0.34)';
  ctx.fillRect(w * 0.18, 0, w * 0.14, h);
  ctx.fillRect(w * 0.68, 0, w * 0.14, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 28);
  tex.anisotropy = maxAniso;
  return tex;
}

function createCheckeredTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const sq = 16;
  for (let y = 0; y < 64; y += sq) {
    for (let x = 0; x < 256; x += sq) {
      ctx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#f8fafc' : '#0f172a';
      ctx.fillRect(x, y, sq, sq);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createCornerSignTexture(limit: number, name: string, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  // Dark metal sign plate
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 192);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 244, 180);

  // Speed limit circle
  ctx.beginPath();
  ctx.arc(128, 78, 52, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 11;
  ctx.strokeStyle = '#dc2626';
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 68px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(limit), 128, 82);

  // Corner name
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 20px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText(name.toUpperCase().slice(0, 16), 128, 160);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function buildRoadRibbonGeometry(
  curve: THREE.CatmullRomCurve3,
  halfWidth: number,
  segments = 240,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, _pt);
    curve.getTangentAt(t, _tan);
    _right.crossVectors(_tan, _up).normalize();

    const lx = _pt.x - _right.x * halfWidth;
    const ly = _pt.y + 0.04;
    const lz = _pt.z - _right.z * halfWidth;

    const rx = _pt.x + _right.x * halfWidth;
    const ry = _pt.y + 0.04;
    const rz = _pt.z + _right.z * halfWidth;

    positions.push(lx, ly, lz, rx, ry, rz);
    uvs.push(0, t, 1, t);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      // CCW winding when viewed from above (+Y normal) so the road ribbon faces upward!
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createGreenFlagTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 84;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#16a34a';
  ctx.fillRect(0, 0, 128, 84);
  ctx.strokeStyle = '#dcfce7';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 120, 76);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 28px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GO!', 64, 44);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCarBadgeTexture(number: number, bodyHex: string, isHuman: boolean): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Crisp pointer triangle at bottom
  ctx.beginPath();
  ctx.moveTo(size / 2, size - 10);
  ctx.lineTo(size / 2 - 16, size - 36);
  ctx.lineTo(size / 2 + 16, size - 36);
  ctx.closePath();
  ctx.fillStyle = isHuman ? '#facc15' : '#ffffff';
  ctx.fill();

  // Circle badge
  ctx.beginPath();
  ctx.arc(size / 2, 52, 40, 0, Math.PI * 2);
  ctx.fillStyle = bodyHex;
  ctx.fill();
  ctx.lineWidth = isHuman ? 8 : 5;
  ctx.strokeStyle = isHuman ? '#facc15' : '#f8fafc';
  ctx.stroke();

  ctx.fillStyle = bodyHex === '#D97706' ? '#111827' : '#ffffff';
  ctx.font = 'bold 46px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(number), size / 2, 55);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface HeatSceneController {
  updateState: (state: HeatState) => void;
  setCameraMode: (mode: HeatCameraMode) => void;
  dispose: () => void;
}

interface CarRuntime {
  handle: PolePositionCarHandle;
  badgeSprite: THREE.Sprite;
  badgeTex: THREE.CanvasTexture;
  badgeMat: THREE.SpriteMaterial;
  haloMesh: THREE.Mesh;
  haloGeo: THREE.RingGeometry;
  haloMat: THREE.MeshBasicMaterial;
  liveryId: string;
  isHuman: boolean;
  visualPos: number;
  targetPos: number;
  visualLane: number;
  targetLane: number;
  spinAngle: number;
  spinTimer: number;
  wheelRot: number;
}

export function mountHeatCircuitScene(
  container: HTMLDivElement,
  initialState: HeatState,
  initialCameraMode: HeatCameraMode,
  onCameraModeChange?: (mode: HeatCameraMode) => void,
): HeatSceneController {
  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(container.clientWidth || 800, container.clientHeight || 500);
  container.appendChild(renderer.domElement);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(
    48,
    (container.clientWidth || 800) / Math.max(1, container.clientHeight || 500),
    0.5,
    450,
  );
  camera.position.set(0, 48, 62);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.06;
  controls.maxPolarAngle = Math.PI * 0.46;
  controls.minDistance = 8;
  controls.maxDistance = 155;

  let cameraMode: HeatCameraMode = initialCameraMode;
  let userDragging = false;
  controls.addEventListener('start', () => {
    userDragging = true;
    if (cameraMode !== 'free') {
      cameraMode = 'free';
      onCameraModeChange?.('free');
    }
  });
  controls.addEventListener('end', () => {
    userDragging = false;
  });

  // Lights (warm sunlight key + cool hemisphere fill)
  const hemi = new THREE.HemisphereLight(0xdbeafe, 0x5c4033, 0.78);
  hemi.position.set(0, 80, 0);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff4d6, 2.05);
  sun.position.set(55, 85, 45);
  sun.castShadow = !isSoftwareGl;
  sun.shadow.mapSize.width = 2048;
  sun.shadow.mapSize.height = 2048;
  sun.shadow.camera.left = -75;
  sun.shadow.camera.right = 75;
  sun.shadow.camera.top = 75;
  sun.shadow.camera.bottom = -75;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 210;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);

  const rimLight = new THREE.DirectionalLight(0xbfdbfe, 0.55);
  rimLight.position.set(-55, 35, -45);
  scene.add(rimLight);

  let trackGroup: THREE.Group | null = null;
  let trackCurve: THREE.CatmullRomCurve3 | null = null;
  let trackDisposables: Array<{ dispose: () => void }> = [];
  let loadedTrackId: TrackId | null = null;
  let activeTrack: TrackDef = HEAT_TRACKS[initialState.trackId];

  const cars = new Map<number, CarRuntime>();
  let lastFxSeq = 0;
  let raceFinished = initialState.phase === 'finished';
  let finishFlashTimer = 0;
  let startWaveBoost = 4.0;

  // Animated trackside props rebuilt per track
  let marshalArmPivot: THREE.Group | null = null;
  let marshalFlagMat: THREE.MeshStandardMaterial | null = null;
  let marshalGreenTex: THREE.CanvasTexture | null = null;
  let marshalCheckTex: THREE.CanvasTexture | null = null;
  let marshalFlagMesh: THREE.Mesh | null = null;
  let gantryFlashMats: THREE.MeshStandardMaterial[] = [];
  let flashLight: THREE.PointLight | null = null;
  let spectatorArms: THREE.InstancedMesh | null = null;
  let spectatorBaseData: Array<{ x: number; y: number; z: number; phase: number; rotY: number }> = [];

  function clearTrack() {
    if (trackGroup) {
      scene.remove(trackGroup);
      trackGroup = null;
    }
    marshalArmPivot = null;
    marshalFlagMat = null;
    marshalGreenTex = null;
    marshalCheckTex = null;
    marshalFlagMesh = null;
    gantryFlashMats = [];
    flashLight = null;
    spectatorArms = null;
    spectatorBaseData = [];
    trackDisposables.forEach((d) => d.dispose());
    trackDisposables = [];
  }

  function clearCars() {
    cars.forEach((c) => {
      scene.remove(c.handle.group);
      c.handle.dispose();
      c.badgeTex.dispose();
      c.badgeMat.dispose();
      c.haloGeo.dispose();
      c.haloMat.dispose();
    });
    cars.clear();
  }

  function buildTrack(track: TrackDef) {
    clearTrack();
    activeTrack = track;
    loadedTrackId = track.id;

    scene.background = new THREE.Color(track.theme.skyColor);
    scene.fog = new THREE.FogExp2(track.theme.fogColor, track.theme.fogDensity);

    const group = new THREE.Group();
    const keep = <T extends { dispose: () => void }>(d: T): T => {
      trackDisposables.push(d);
      return d;
    };

    const pts = track.controlPoints.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.45);
    trackCurve = curve;

    // 1. Vast natural ground plane fading into fog
    const groundGeo = keep(new THREE.CircleGeometry(280, 48));
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = keep(
      new THREE.MeshStandardMaterial({
        color: track.theme.groundColor,
        roughness: 0.94,
        metalness: 0.0,
      }),
    );
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.receiveShadow = true;
    ground.position.y = -0.22;
    group.add(ground);

    // 2. Outer rolling hills / mesas around perimeter (natural horizon framing)
    const hillGeo = keep(new THREE.ConeGeometry(28, 16, 12));
    const hillMat = keep(
      new THREE.MeshStandardMaterial({
        color: track.theme.hillColor,
        roughness: 0.92,
      }),
    );
    const hillMesh = new THREE.InstancedMesh(hillGeo, hillMat, 14);
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2 + 0.15;
      const dist = 105 + (i % 3) * 24;
      _dummy.position.set(Math.cos(ang) * dist, 5.5, Math.sin(ang) * dist);
      _dummy.rotation.y = ang;
      _dummy.scale.set(1.2 + (i % 3) * 0.4, 0.7 + (i % 4) * 0.35, 1.0 + (i % 2) * 0.5);
      _dummy.updateMatrix();
      hillMesh.setMatrixAt(i, _dummy.matrix);
    }
    hillMesh.instanceMatrix.needsUpdate = true;
    hillMesh.computeBoundingSphere();
    group.add(hillMesh);

    // 3. Gravel run-off apron beneath asphalt (now facing upward!)
    const gravelGeo = keep(buildRoadRibbonGeometry(curve, 6.45, 240));
    const gravelMat = keep(
      new THREE.MeshStandardMaterial({
        color: track.theme.groundAccent,
        roughness: 0.96,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: 2,
      }),
    );
    const gravel = new THREE.Mesh(gravelGeo, gravelMat);
    gravel.position.y = -0.05;
    gravel.receiveShadow = true;
    group.add(gravel);

    // 4. High-contrast Asphalt track ribbon (fixed upward winding!)
    const asphaltTex = keep(createAsphaltTexture('#252a32', maxAniso));
    const roadGeo = keep(buildRoadRibbonGeometry(curve, 4.3, 280));
    const roadMat = keep(
      new THREE.MeshStandardMaterial({
        map: asphaltTex,
        roughness: 0.78,
        metalness: 0.08,
        side: THREE.DoubleSide,
      }),
    );
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.position.y = 0.03;
    road.receiveShadow = true;
    group.add(road);

    // 4b. Crisp low safety barriers along both track edges so the circuit outline pops everywhere
    const barrierGeo = keep(new THREE.BoxGeometry(0.28, 0.32, 2.35));
    const barrierRedMat = keep(new THREE.MeshStandardMaterial({ color: track.theme.curbA, roughness: 0.55 }));
    const barrierWhiteMat = keep(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 }));
    const barrierCount = Math.floor(track.spaces * 2);
    const redBarriers = new THREE.InstancedMesh(barrierGeo, barrierRedMat, barrierCount);
    const whiteBarriers = new THREE.InstancedMesh(barrierGeo, barrierWhiteMat, barrierCount);
    let rIdx = 0;
    let wIdx = 0;
    for (let s = 0; s < track.spaces; s++) {
      const t = (s + 0.5) / track.spaces;
      curve.getPointAt(t, _pt);
      curve.getTangentAt(t, _tan);
      _right.crossVectors(_tan, _up).normalize();
      const ang = Math.atan2(_tan.x, _tan.z);
      for (const side of [-1, 1]) {
        _dummy.position.set(_pt.x + _right.x * side * 4.78, _pt.y + 0.16, _pt.z + _right.z * side * 4.78);
        _dummy.rotation.set(0, ang, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        if (s % 2 === 0) redBarriers.setMatrixAt(rIdx++, _dummy.matrix);
        else whiteBarriers.setMatrixAt(wIdx++, _dummy.matrix);
      }
    }
    redBarriers.count = rIdx;
    whiteBarriers.count = wIdx;
    redBarriers.instanceMatrix.needsUpdate = true;
    whiteBarriers.instanceMatrix.needsUpdate = true;
    redBarriers.computeBoundingSphere();
    whiteBarriers.computeBoundingSphere();
    group.add(redBarriers, whiteBarriers);

    // 5. Space divider lines along track
    const tickGeo = keep(new THREE.BoxGeometry(8.2, 0.035, 0.16));
    const tickMat = keep(new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.52 }));
    const ticks = new THREE.InstancedMesh(tickGeo, tickMat, track.spaces);
    for (let s = 0; s < track.spaces; s++) {
      const t = s / track.spaces;
      curve.getPointAt(t, _pt);
      curve.getTangentAt(t, _tan);
      _dummy.position.set(_pt.x, _pt.y + 0.06, _pt.z);
      _dummy.rotation.set(0, Math.atan2(_tan.x, _tan.z), 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      ticks.setMatrixAt(s, _dummy.matrix);
    }
    ticks.instanceMatrix.needsUpdate = true;
    ticks.computeBoundingSphere();
    group.add(ticks);

    // 6. Start / Finish checkered stripe, gantry arch & flashing beacon lamps
    curve.getPointAt(0, _pt);
    curve.getTangentAt(0, _tan);
    _right.crossVectors(_tan, _up).normalize();
    const startAngle = Math.atan2(_tan.x, _tan.z);

    const checkTex = keep(createCheckeredTexture(maxAniso));
    const checkGeo = keep(new THREE.PlaneGeometry(8.5, 2.2));
    checkGeo.rotateX(-Math.PI / 2);
    const checkMat = keep(new THREE.MeshStandardMaterial({ map: checkTex, roughness: 0.55 }));
    const finishLine = new THREE.Mesh(checkGeo, checkMat);
    finishLine.position.set(_pt.x, _pt.y + 0.095, _pt.z);
    finishLine.rotation.y = startAngle;
    group.add(finishLine);

    const gantry = new THREE.Group();
    gantry.position.copy(_pt);
    gantry.rotation.y = startAngle;
    const postGeo = keep(new THREE.CylinderGeometry(0.24, 0.28, 7.2, 10));
    const postMat = keep(new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.35, roughness: 0.38 }));
    for (const sx of [-5.1, 5.1]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(sx, 3.6, 0);
      post.castShadow = !isSoftwareGl;
      gantry.add(post);
    }
    const beamGeo = keep(new THREE.BoxGeometry(11.0, 1.35, 0.68));
    const beamMat = keep(new THREE.MeshStandardMaterial({ map: checkTex, roughness: 0.42 }));
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(0, 6.8, 0);
    beam.castShadow = !isSoftwareGl;
    gantry.add(beam);

    // Finish strobe beacon lamps across gantry top
    const beaconGeo = keep(new THREE.SphereGeometry(0.32, 12, 10));
    gantryFlashMats = [];
    for (const bx of [-4.2, -2.1, 0, 2.1, 4.2]) {
      const bMat = keep(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0xfacc15,
          emissiveIntensity: 0.25,
          roughness: 0.2,
          metalness: 0.1,
        }),
      );
      gantryFlashMats.push(bMat);
      const bulb = new THREE.Mesh(beaconGeo, bMat);
      bulb.position.set(bx, 7.65, 0.35);
      gantry.add(bulb);
    }
    flashLight = new THREE.PointLight(0xfff4c2, 0, 32, 1.6);
    flashLight.position.set(0, 6.2, 1.2);
    gantry.add(flashLight);

    // 6b. Race Marshal on starter platform waving Green flag (Start) -> Checkered flag (Finish)!
    const greenFlagTex = keep(createGreenFlagTexture());
    marshalGreenTex = greenFlagTex;
    marshalCheckTex = checkTex;

    const platform = new THREE.Mesh(
      keep(new THREE.BoxGeometry(1.9, 1.6, 1.9)),
      keep(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 })),
    );
    platform.position.set(-5.7, 0.8, 1.6);
    platform.castShadow = !isSoftwareGl;
    platform.receiveShadow = true;
    gantry.add(platform);

    const rail = new THREE.Mesh(
      keep(new THREE.BoxGeometry(1.9, 0.12, 0.12)),
      postMat,
    );
    rail.position.set(-5.7, 2.35, 0.72);
    gantry.add(rail);

    const marshal = new THREE.Group();
    marshal.position.set(-5.7, 1.6, 1.6);
    const suitMat = keep(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 }));
    const skinMat = keep(new THREE.MeshStandardMaterial({ color: 0xf2c6a0, roughness: 0.75 }));
    const capMat = keep(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 }));
    const pantsMat = keep(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 }));

    // Legs
    const mLegGeo = keep(new THREE.BoxGeometry(0.24, 0.78, 0.24));
    for (const lx of [-0.15, 0.15]) {
      const leg = new THREE.Mesh(mLegGeo, pantsMat);
      leg.position.set(lx, 0.39, 0);
      leg.castShadow = !isSoftwareGl;
      marshal.add(leg);
    }
    // Torso (white racing marshal jumpsuit with orange sash)
    const mTorso = new THREE.Mesh(keep(new THREE.BoxGeometry(0.62, 0.82, 0.34)), suitMat);
    mTorso.position.set(0, 1.18, 0);
    mTorso.castShadow = !isSoftwareGl;
    marshal.add(mTorso);
    const sash = new THREE.Mesh(
      keep(new THREE.BoxGeometry(0.64, 0.18, 0.36)),
      keep(new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.55 })),
    );
    sash.position.set(0, 1.16, 0);
    marshal.add(sash);
    // Head + red cap
    const mHead = new THREE.Mesh(keep(new THREE.SphereGeometry(0.24, 14, 12)), skinMat);
    mHead.position.set(0, 1.82, 0);
    mHead.castShadow = !isSoftwareGl;
    marshal.add(mHead);
    const mCap = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.25, 0.26, 0.14, 12)), capMat);
    mCap.position.set(0, 1.98, 0);
    marshal.add(mCap);
    // Static left arm
    const lArm = new THREE.Mesh(keep(new THREE.BoxGeometry(0.18, 0.65, 0.18)), suitMat);
    lArm.position.set(-0.42, 1.24, 0);
    lArm.rotation.z = 0.22;
    marshal.add(lArm);

    // Articulated right arm holding the animated waving flag!
    const armPivot = new THREE.Group();
    armPivot.position.set(0.38, 1.5, 0);
    const rArm = new THREE.Mesh(keep(new THREE.BoxGeometry(0.18, 0.68, 0.18)), suitMat);
    rArm.position.set(0, 0.32, 0);
    armPivot.add(rArm);

    const pole = new THREE.Mesh(
      keep(new THREE.CylinderGeometry(0.035, 0.04, 1.95, 8)),
      keep(new THREE.MeshStandardMaterial({ color: 0xfde68a, metalness: 0.3, roughness: 0.4 })),
    );
    pole.position.set(0, 1.22, 0.12);
    pole.rotation.x = 0.18;
    armPivot.add(pole);

    const flagGeo = keep(new THREE.PlaneGeometry(1.5, 0.96, 8, 2));
    flagGeo.translate(0.75, 0, 0);
    const fMat = keep(
      new THREE.MeshStandardMaterial({
        map: raceFinished ? checkTex : greenFlagTex,
        side: THREE.DoubleSide,
        roughness: 0.55,
      }),
    );
    marshalFlagMat = fMat;
    const flagMesh = new THREE.Mesh(flagGeo, fMat);
    flagMesh.position.set(0, 1.72, 0.28);
    flagMesh.castShadow = !isSoftwareGl;
    marshalFlagMesh = flagMesh;
    armPivot.add(flagMesh);

    marshalArmPivot = armPivot;
    marshal.add(armPivot);
    gantry.add(marshal);

    group.add(gantry);

    // 7. Tiered Spectator Grandstand (Tribune) filled with sitting, cheering people!
    const stand = new THREE.Group();
    stand.position.set(_pt.x + _right.x * 11.8, _pt.y, _pt.z + _right.z * 11.8);
    stand.rotation.y = startAngle - Math.PI / 2;

    const baseMat = keep(new THREE.MeshStandardMaterial({ color: track.theme.grandstandColor, roughness: 0.72 }));
    const stepMat = keep(new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.82 }));
    const roofMat = keep(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42, metalness: 0.2 }));

    // Concrete backing wall & side walls
    const backWall = new THREE.Mesh(keep(new THREE.BoxGeometry(20.6, 5.8, 0.6)), baseMat);
    backWall.position.set(0, 2.9, -3.5);
    backWall.castShadow = !isSoftwareGl;
    backWall.receiveShadow = true;
    stand.add(backWall);

    for (const sx of [-10.1, 10.1]) {
      const sWall = new THREE.Mesh(keep(new THREE.BoxGeometry(0.45, 5.4, 6.8)), baseMat);
      sWall.position.set(sx, 2.7, -0.2);
      sWall.castShadow = !isSoftwareGl;
      stand.add(sWall);
    }

    // 5 stepped seating tiers facing toward the track (+Z in stand local space)
    const tierCount = 5;
    for (let ti = 0; ti < tierCount; ti++) {
      const tier = new THREE.Mesh(keep(new THREE.BoxGeometry(19.8, 0.72, 1.25)), ti % 2 === 0 ? stepMat : baseMat);
      tier.position.set(0, 0.36 + ti * 0.72, 2.4 - ti * 1.15);
      tier.receiveShadow = true;
      stand.add(tier);
    }

    // Angled roof overhang + slim support pillars
    const roof = new THREE.Mesh(keep(new THREE.BoxGeometry(21.4, 0.42, 7.6)), roofMat);
    roof.position.set(0, 6.55, -0.35);
    roof.rotation.x = 0.08;
    roof.castShadow = !isSoftwareGl;
    stand.add(roof);
    for (const px of [-9.4, -3.1, 3.1, 9.4]) {
      const p = new THREE.Mesh(keep(new THREE.BoxGeometry(0.28, 3.6, 0.28)), postMat);
      p.position.set(px, 4.7, 2.9);
      stand.add(p);
    }

    // Seated cheering spectators on every tier (InstancedMesh for smooth 60fps!)
    const seatsPerTier = 17;
    const totalFans = tierCount * seatsPerTier;
    const fanBodyGeo = keep(new THREE.BoxGeometry(0.46, 0.62, 0.32));
    const fanHeadGeo = keep(new THREE.SphereGeometry(0.18, 8, 7));
    const fanArmGeo = keep(new THREE.BoxGeometry(0.14, 0.48, 0.14));

    const fanShirtMat = keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 }));
    const fanSkinMat = keep(new THREE.MeshStandardMaterial({ color: 0xefc39b, roughness: 0.8 }));
    const fanArmMat = keep(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.75 }));

    const bodies = new THREE.InstancedMesh(fanBodyGeo, fanShirtMat, totalFans);
    const heads = new THREE.InstancedMesh(fanHeadGeo, fanSkinMat, totalFans);
    const arms = new THREE.InstancedMesh(fanArmGeo, fanArmMat, totalFans * 2);

    const shirtPalette = [
      new THREE.Color('#dc2626'),
      new THREE.Color('#2563eb'),
      new THREE.Color('#16a34a'),
      new THREE.Color('#f59e0b'),
      new THREE.Color('#9333ea'),
      new THREE.Color('#ec4899'),
      new THREE.Color('#f8fafc'),
      new THREE.Color('#0f766e'),
    ];
    spectatorBaseData = [];
    let fIdx = 0;
    let fanSeed = 404;
    const frand = () => {
      fanSeed = (fanSeed * 16807) % 2147483647;
      return (fanSeed - 1) / 2147483646;
    };

    for (let ti = 0; ti < tierCount; ti++) {
      const sy = 0.72 + ti * 0.72;
      const sz = 2.4 - ti * 1.15;
      for (let si = 0; si < seatsPerTier; si++) {
        if (frand() < 0.08) continue; // natural occasional empty seat
        const sx = -8.8 + si * 1.1 + (frand() - 0.5) * 0.18;
        const shirt = shirtPalette[Math.floor(frand() * shirtPalette.length)];
        const phase = frand() * Math.PI * 2;

        _dummy.position.set(sx, sy + 0.31, sz);
        _dummy.rotation.set(0, (frand() - 0.5) * 0.25, 0);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        bodies.setMatrixAt(fIdx, _dummy.matrix);
        bodies.setColorAt(fIdx, shirt);

        _dummy.position.set(sx, sy + 0.8, sz);
        _dummy.updateMatrix();
        heads.setMatrixAt(fIdx, _dummy.matrix);

        spectatorBaseData.push({ x: sx, y: sy, z: sz, phase, rotY: 0 });
        fIdx++;
      }
    }
    bodies.count = fIdx;
    heads.count = fIdx;
    arms.count = fIdx * 2;
    bodies.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
    bodies.computeBoundingSphere();
    heads.computeBoundingSphere();
    spectatorArms = arms;

    stand.add(bodies, heads, arms);
    group.add(stand);

    // 8. Corner speed-limit lines, painted apex curbs & 3D speed-limit signboards!
    const curbAGeo = keep(new THREE.BoxGeometry(0.85, 0.14, 1.8));
    const curbAMat = keep(new THREE.MeshStandardMaterial({ color: track.theme.curbA, roughness: 0.7 }));
    const curbBMat = keep(new THREE.MeshStandardMaterial({ color: track.theme.curbB, roughness: 0.7 }));

    for (const c of track.corners) {
      const ct = (c.spaceIndex + 0.5) / track.spaces;
      curve.getPointAt(ct, _pt);
      curve.getTangentAt(ct, _tan);
      _right.crossVectors(_tan, _up).normalize();
      const ang = Math.atan2(_tan.x, _tan.z);

      // Bold red corner boundary stripe across asphalt
      const lineGeo = keep(new THREE.BoxGeometry(8.5, 0.06, 0.36));
      const lineMat = keep(new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
      const cLine = new THREE.Mesh(lineGeo, lineMat);
      cLine.position.set(_pt.x, _pt.y + 0.075, _pt.z);
      cLine.rotation.y = ang;
      group.add(cLine);

      // Corner speed-limit signboard beside the road
      const signTex = keep(createCornerSignTexture(c.speedLimit, c.name, maxAniso));
      const signBoard = new THREE.Mesh(
        keep(new THREE.BoxGeometry(4.2, 3.1, 0.25)),
        keep(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.35 })),
      );
      const sx = _pt.x + _right.x * 7.2;
      const sz = _pt.z + _right.z * 7.2;
      signBoard.position.set(sx, _pt.y + 4.4, sz);
      signBoard.rotation.y = ang + Math.PI * 0.12;
      signBoard.castShadow = !isSoftwareGl;
      group.add(signBoard);

      const signPost = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.16, 0.2, 4.4, 8)), postMat);
      signPost.position.set(sx, _pt.y + 2.2, sz);
      group.add(signPost);

      // Alternating painted curbs flanking the corner
      for (let k = -2; k <= 2; k++) {
        const kt = ((c.spaceIndex + 0.5 + k * 0.45) / track.spaces + 1) % 1;
        curve.getPointAt(kt, _pt);
        curve.getTangentAt(kt, _tan);
        _right.crossVectors(_tan, _up).normalize();
        const kAng = Math.atan2(_tan.x, _tan.z);
        for (const side of [-1, 1]) {
          const curb = new THREE.Mesh(curbAGeo, Math.abs(k) % 2 === 0 ? curbAMat : curbBMat);
          curb.position.set(_pt.x + _right.x * side * 4.48, _pt.y + 0.06, _pt.z + _right.z * side * 4.48);
          curb.rotation.y = kAng;
          group.add(curb);
        }
      }
    }

    // 9. Instanced scenic trees/cacti surrounding the circuit (far from asphalt)
    const treeCount = 68;
    const treeGeo =
      track.theme.treeType === 'cactus'
        ? keep(new THREE.CylinderGeometry(0.45, 0.55, 4.2, 8))
        : track.theme.treeType === 'cypress'
          ? keep(new THREE.ConeGeometry(1.1, 7.6, 8))
          : keep(new THREE.ConeGeometry(2.2, 5.4, 8));
    const treeMat = keep(new THREE.MeshStandardMaterial({ color: track.theme.treeColor, roughness: 0.88 }));
    const trees = new THREE.InstancedMesh(treeGeo, treeMat, treeCount);
    const trunkGeo = keep(new THREE.CylinderGeometry(0.28, 0.36, 2.2, 6));
    const trunkMat = keep(new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.92 }));
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);

    let placed = 0;
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let attempt = 0; attempt < 300 && placed < treeCount; attempt++) {
      const rx = (rand() - 0.5) * 145;
      const rz = (rand() - 0.5) * 105;
      // Check minimum distance to track spline
      let tooClose = false;
      for (let k = 0; k < 48; k++) {
        curve.getPointAt(k / 48, _pt);
        const dx = rx - _pt.x;
        const dz = rz - _pt.z;
        if (dx * dx + dz * dz < 14 * 14) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const s = 0.85 + rand() * 0.45;
      const crownY = track.theme.treeType === 'cactus' ? 2.1 * s : 3.4 * s;
      _dummy.position.set(rx, crownY, rz);
      _dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      trees.setMatrixAt(placed, _dummy.matrix);

      _dummy.position.set(rx, 1.0 * s, rz);
      _dummy.scale.setScalar(track.theme.treeType === 'cactus' ? 0.01 : s);
      _dummy.updateMatrix();
      trunks.setMatrixAt(placed, _dummy.matrix);
      placed++;
    }
    trees.count = placed;
    trunks.count = placed;
    trees.instanceMatrix.needsUpdate = true;
    trunks.instanceMatrix.needsUpdate = true;
    trees.computeBoundingSphere();
    trunks.computeBoundingSphere();
    group.add(trees, trunks);

    scene.add(group);
    trackGroup = group;
  }

  function syncState(state: HeatState) {
    const track = HEAT_TRACKS[state.trackId];
    if (loadedTrackId !== state.trackId) {
      buildTrack(track);
      clearCars();
    }

    // Remove cars that are no longer in the race (e.g. player count changed in setup)
    const activeIds = new Set(state.players.map((p) => p.index));
    cars.forEach((rt, idx) => {
      if (!activeIds.has(idx)) {
        scene.remove(rt.handle.group);
        rt.handle.dispose();
        rt.badgeTex.dispose();
        rt.badgeMat.dispose();
        rt.haloGeo.dispose();
        rt.haloMat.dispose();
        cars.delete(idx);
      }
    });

    // Track finish / wave state
    const wasFinished = raceFinished;
    raceFinished = state.phase === 'finished' || state.players.some((p) => p.finished);
    if (raceFinished && !wasFinished) {
      finishFlashTimer = 10.0;
    }
    if (state.round === 1 && state.phase === 'gear' && startWaveBoost < 2.0) {
      startWaveBoost = 4.0;
    }

    // Swap marshal flag texture between Green (Start) and Checkered (Finish!)
    if (marshalFlagMat && marshalCheckTex && marshalGreenTex) {
      const wantTex = raceFinished ? marshalCheckTex : marshalGreenTex;
      if (marshalFlagMat.map !== wantTex) {
        marshalFlagMat.map = wantTex;
        marshalFlagMat.needsUpdate = true;
      }
    }

    // Ensure cars exist and liveries stay synced during live setup preview
    for (const p of state.players) {
      let rt = cars.get(p.index);
      if (rt && rt.liveryId !== p.livery.id) {
        scene.remove(rt.handle.group);
        rt.handle.dispose();
        rt.badgeTex.dispose();
        rt.badgeMat.dispose();
        rt.haloGeo.dispose();
        rt.haloMat.dispose();
        cars.delete(p.index);
        rt = undefined;
      }
      if (!rt) {
        const handle = buildPolePositionCar(p.livery, !isSoftwareGl, maxAniso);

        // Floating numbered position marker badge above every car
        const badgeTex = createCarBadgeTexture(p.livery.number, p.livery.bodyHex, p.isHuman);
        const badgeMat = new THREE.SpriteMaterial({
          map: badgeTex,
          transparent: true,
          depthTest: false,
        });
        const badgeSprite = new THREE.Sprite(badgeMat);
        badgeSprite.position.set(0, 2.75, 0);
        badgeSprite.scale.set(p.isHuman ? 2.5 : 1.95, p.isHuman ? 2.5 : 1.95, 1);
        badgeSprite.renderOrder = 20;
        handle.group.add(badgeSprite);

        // Subtle glowing ring on the asphalt directly beneath the car (bright gold for human!)
        const haloGeo = new THREE.RingGeometry(1.5, p.isHuman ? 1.92 : 1.78, 28);
        haloGeo.rotateX(-Math.PI / 2);
        const haloMat = new THREE.MeshBasicMaterial({
          color: p.isHuman ? 0xfacc15 : new THREE.Color(p.livery.bodyHex),
          transparent: true,
          opacity: p.isHuman ? 0.92 : 0.65,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const haloMesh = new THREE.Mesh(haloGeo, haloMat);
        haloMesh.position.y = 0.08;
        handle.group.add(haloMesh);

        scene.add(handle.group);
        rt = {
          handle,
          badgeSprite,
          badgeTex,
          badgeMat,
          haloMesh,
          haloGeo,
          haloMat,
          liveryId: p.livery.id,
          isHuman: p.isHuman,
          visualPos: p.position,
          targetPos: p.position,
          visualLane: p.lane,
          targetLane: p.lane,
          spinAngle: 0,
          spinTimer: 0,
          wheelRot: 0,
        };
        cars.set(p.index, rt);
      }
      rt.targetPos = p.position;
      rt.targetLane = p.lane;

      // Update exhaust ember glow based on remaining Heat in engine
      const heatRatio = 1 - Math.min(1, p.engine.length / 6);
      const emissiveIntensity = 0.15 + heatRatio * 1.9;
      for (const gm of rt.handle.exhaustGlows) {
        gm.emissiveIntensity = emissiveIntensity;
      }
    }

    if (state.fxEvent && state.fxEvent.seq !== lastFxSeq) {
      lastFxSeq = state.fxEvent.seq;
      if (state.fxEvent.kind === 'spinout') {
        const rt = cars.get(state.fxEvent.playerIndex);
        if (rt) rt.spinTimer = 1.1;
      } else if (state.fxEvent.kind === 'finish') {
        finishFlashTimer = 8.0;
        raceFinished = true;
      }
    }
  }

  syncState(initialState);

  const onResize = () => {
    const w = container.clientWidth || 800;
    const h = Math.max(1, container.clientHeight || 500);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  const ro = new ResizeObserver(onResize);
  ro.observe(container);

  let frameId = 0;
  let lastTime = performance.now();
  let disposed = false;

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) return;
      const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (st === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  function tick() {
    if (disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    if (trackCurve) {
      cars.forEach((rt) => {
        const prevPos = rt.visualPos;
        rt.visualPos = THREE.MathUtils.damp(rt.visualPos, rt.targetPos, 4.2, dt);
        rt.visualLane = THREE.MathUtils.damp(rt.visualLane, rt.targetLane, 6.0, dt);

        const speed = Math.abs(rt.visualPos - prevPos) / dt;
        rt.wheelRot += speed * dt * 2.2;
        for (const w of rt.handle.wheels) {
          w.rotation.x = rt.wheelRot;
        }

        if (rt.spinTimer > 0) {
          rt.spinTimer = Math.max(0, rt.spinTimer - dt);
          rt.spinAngle += dt * 11.5;
        } else {
          rt.spinAngle = THREE.MathUtils.damp(rt.spinAngle, 0, 5.0, dt);
        }

        const tRaw = rt.visualPos / activeTrack.spaces;
        const t = ((tRaw % 1) + 1) % 1;
        trackCurve!.getPointAt(t, _pt);
        trackCurve!.getTangentAt(t, _tan);
        _right.crossVectors(_tan, _up).normalize();

        const laneOffset = rt.visualLane === 0 ? -1.4 : 1.4;
        const xOffset = (rt.visualLane - 0.5) * 3.1;
        rt.handle.group.position.set(
          _pt.x + _right.x * (xOffset === 0 ? laneOffset : xOffset),
          _pt.y + 0.04,
          _pt.z + _right.z * (xOffset === 0 ? laneOffset : xOffset),
        );

        const heading = Math.atan2(_tan.x, _tan.z);
        rt.handle.group.rotation.set(0, heading + rt.spinAngle, 0);

        // Subtle suspension bounce at speed
        rt.handle.bodyGroup.position.y = Math.sin(now * 0.015 + rt.visualPos) * Math.min(0.03, speed * 0.008);
      });

      // Animate Race Marshal waving flag (Green at start, flashing Checkered at finish!)
      const tSec = now * 0.001;
      if (startWaveBoost > 0) startWaveBoost = Math.max(0, startWaveBoost - dt);
      if (finishFlashTimer > 0) finishFlashTimer = Math.max(0, finishFlashTimer - dt);

      if (marshalArmPivot) {
        const waveSpeed = raceFinished ? 9.5 : startWaveBoost > 0 ? 7.2 : 3.0;
        const waveAmp = raceFinished ? 0.68 : 0.42;
        marshalArmPivot.rotation.z = -0.35 + Math.sin(tSec * waveSpeed) * waveAmp;
      }
      if (marshalFlagMesh) {
        marshalFlagMesh.rotation.y = Math.sin(tSec * (raceFinished ? 12 : 6.5)) * 0.28;
      }

      // Animate seated spectators waving arms in the tribune!
      if (spectatorArms && spectatorBaseData.length > 0) {
        const cheerSpeed = raceFinished || finishFlashTimer > 0 ? 9.0 : 3.8;
        const armAmp = raceFinished || finishFlashTimer > 0 ? 0.95 : 0.35;
        let aIdx = 0;
        for (let i = 0; i < spectatorBaseData.length; i++) {
          const fan = spectatorBaseData[i];
          const wave = Math.sin(tSec * cheerSpeed + fan.phase);
          for (const side of [-1, 1]) {
            _dummy.position.set(fan.x + side * 0.32, fan.y + 0.54 + Math.max(0, wave) * (raceFinished ? 0.14 : 0.05), fan.z);
            _dummy.rotation.set(0, 0, side * (0.25 + (wave * 0.5 + 0.5) * armAmp));
            _dummy.scale.setScalar(1);
            _dummy.updateMatrix();
            spectatorArms.setMatrixAt(aIdx++, _dummy.matrix);
          }
        }
        spectatorArms.instanceMatrix.needsUpdate = true;
      }

      // Flash finish gantry lights & camera-flash strobe when race finishes!
      const isFlashing = raceFinished || finishFlashTimer > 0;
      if (gantryFlashMats.length > 0) {
        for (let i = 0; i < gantryFlashMats.length; i++) {
          if (isFlashing) {
            const pulse = Math.sin(tSec * 14 + i * 1.15) > 0 ? 2.8 : 0.15;
            gantryFlashMats[i].emissive.setHex(i % 2 === 0 ? 0xffffff : 0xfacc15);
            gantryFlashMats[i].emissiveIntensity = pulse;
          } else {
            gantryFlashMats[i].emissive.setHex(0xfacc15);
            gantryFlashMats[i].emissiveIntensity = 0.25 + Math.sin(tSec * 2 + i) * 0.12;
          }
        }
      }
      if (flashLight) {
        if (isFlashing) {
          flashLight.intensity = Math.sin(tSec * 18) > 0.3 ? 16 : 2.5;
        } else {
          flashLight.intensity = 0;
        }
      }

      // Smooth camera preset damping
      const human = cars.get(0);
      if (!userDragging && human) {
        if (cameraMode === 'chase') {
          const tRaw = human.visualPos / activeTrack.spaces;
          const t = ((tRaw % 1) + 1) % 1;
          trackCurve.getPointAt(t, _pt);
          trackCurve.getTangentAt(t, _tan);
          _camGoal.set(_pt.x - _tan.x * 13.5, _pt.y + 7.2, _pt.z - _tan.z * 13.5);
          _lookGoal.set(_pt.x + _tan.x * 9.0, _pt.y + 1.2, _pt.z + _tan.z * 9.0);
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoal.x, 3.2, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoal.y, 3.2, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoal.z, 3.2, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _lookGoal.x, 4.0, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _lookGoal.y, 4.0, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _lookGoal.z, 4.0, dt);
        } else if (cameraMode === 'overview') {
          _camGoal.set(0, 62, 68);
          _lookGoal.set(0, 0, -2);
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoal.x, 2.6, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoal.y, 2.6, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoal.z, 2.6, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _lookGoal.x, 3.0, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _lookGoal.y, 3.0, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _lookGoal.z, 3.0, dt);
        }
      }
    }

    controls.update();
    renderer.render(scene, camera);

    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);
  }

  tick();

  return {
    updateState: syncState,
    setCameraMode: (mode: HeatCameraMode) => {
      cameraMode = mode;
      userDragging = false;
    },
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.dispose();
      clearTrack();
      clearCars();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
