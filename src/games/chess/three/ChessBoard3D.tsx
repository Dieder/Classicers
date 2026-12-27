import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { Camera, ChevronDown, ChevronUp, Compass, Eye } from 'lucide-react';
import { buildHistoricalPiece, createPieceMaterials, type PieceMaterialLibrary } from './pieces';
import {
  createCoastalSkyTexture,
  createDarkSquareTexture,
  createFlagTexture,
  createLightSquareTexture,
  createPlaqueTexture,
  createQuayStoneTexture,
  createSailTexture,
  createShieldTexture,
} from './textures';

type CameraPreset = 'dutch' | 'spanish' | 'diorama' | 'top';

interface ChessBoard3DProps {
  fen: string;
  selectedSquare: Square | null;
  legalTargets: Square[];
  lastFrom: string;
  lastTo: string;
  kingInCheckSq: Square | null;
  isCheckmate?: boolean;
  checkAttackers?: Square[];
  hintMove?: { from: Square; to: Square } | null;
  flipped?: boolean;
  onSquareClick: (sq: Square) => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const BOARD_Y = 0.02;
const SQ_SIZE = 1.0;

function sqToWorld(sq: Square): [number, number] {
  const fileIdx = FILES.indexOf(sq[0]);
  const rank = parseInt(sq[1], 10); // 1..8
  const x = (fileIdx - 3.5) * SQ_SIZE;
  const z = (4.5 - rank) * SQ_SIZE; // rank 1 -> +3.5 (Hollanders/front), rank 8 -> -3.5 (Spanjaarden/back)
  return [x, z];
}

function getCameraTargetForPreset(preset: CameraPreset): { pos: [number, number, number]; target: [number, number, number] } {
  switch (preset) {
    case 'spanish':
      return { pos: [0, 7.2, -9.8], target: [0, 0.35, 0] };
    case 'top':
      return { pos: [0, 12.6, 1.4], target: [0, 0.1, 0] };
    case 'diorama':
      return { pos: [0, 4.9, 10.6], target: [0, 0.85, -0.35] };
    case 'dutch':
    default:
      return { pos: [0, 6.8, 9.6], target: [0, 0.45, -0.1] };
  }
}

const _vec3 = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

interface ActivePieceEntry {
  key: string;
  sq: Square;
  type: PieceSymbol;
  color: Color;
  group: THREE.Group;
  baseRotY: number;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  animT: number; // 0..1
  animSpeed: number;
  animating: boolean;
  isCaptureMove: boolean;
  impactFired: boolean;
  wakeTimer: number;
  phase: number;
}

interface DyingPieceEntry {
  group: THREE.Group;
  type: PieceSymbol;
  velocity: THREE.Vector3;
  spin: THREE.Vector3;
  age: number;
  maxAge: number;
}

interface FxParticle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  spin: THREE.Vector3;
  age: number;
  maxAge: number;
  gravity: number;
  startScale: number;
  endScale: number;
  baseOpacity: number;
  bounceY: number | null;
  kind: 'debris' | 'puff' | 'spark' | 'ring' | 'beam';
}

export function ChessBoard3D({
  fen,
  selectedSquare,
  legalTargets,
  lastFrom,
  lastTo,
  kingInCheckSq,
  isCheckmate = false,
  checkAttackers = [],
  hintMove,
  flipped = false,
  onSquareClick,
}: ChessBoard3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [preset, setPreset] = useState<CameraPreset>(flipped ? 'spanish' : 'diorama');
  const [dockOpen, setDockOpen] = useState(true);
  const [webglError, setWebglError] = useState(false);

  const propsRef = useRef({
    fen,
    selectedSquare,
    legalTargets,
    lastFrom,
    lastTo,
    kingInCheckSq,
    isCheckmate,
    checkAttackers,
    hintMove,
    onSquareClick,
  });
  propsRef.current = {
    fen,
    selectedSquare,
    legalTargets,
    lastFrom,
    lastTo,
    kingInCheckSq,
    isCheckmate,
    checkAttackers,
    hintMove,
    onSquareClick,
  };

  const syncRef = useRef<() => void>(() => {});
  const cameraPresetRef = useRef<{ active: boolean; pos: THREE.Vector3; target: THREE.Vector3 }>({
    active: false,
    pos: new THREE.Vector3(0, 4.9, 10.6),
    target: new THREE.Vector3(0, 0.85, -0.35),
  });

  useEffect(() => {
    const nextP: CameraPreset = flipped ? 'spanish' : 'diorama';
    setPreset(nextP);
    const cfg = getCameraTargetForPreset(nextP);
    cameraPresetRef.current.pos.set(...cfg.pos);
    cameraPresetRef.current.target.set(...cfg.target);
    cameraPresetRef.current.active = true;
  }, [flipped]);

  const applyPreset = (p: CameraPreset) => {
    setPreset(p);
    const cfg = getCameraTargetForPreset(p);
    cameraPresetRef.current.pos.set(...cfg.pos);
    cameraPresetRef.current.target.set(...cfg.target);
    cameraPresetRef.current.active = true;
  };

  useEffect(() => {
    syncRef.current();
  }, [fen, selectedSquare, legalTargets, lastFrom, lastTo, kingInCheckSq, isCheckmate, checkAttackers, hintMove]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoft = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: !isSoft, powerPreference: 'high-performance' });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoft ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoft;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w0 = Math.max(300, container.clientWidth);
    const h0 = Math.max(320, container.clientHeight);
    renderer.setSize(w0, h0);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#304E68');
    scene.fog = new THREE.Fog('#B9926E', 24, 62);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const camera = new THREE.PerspectiveCamera(38, w0 / h0, 0.2, 120);
    const startCam = getCameraTargetForPreset(flipped ? 'spanish' : 'diorama');
    camera.position.set(...startCam.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...startCam.target);
    controls.enableDamping = !isSoft;
    controls.dampingFactor = 0.06;
    controls.minDistance = 5.5;
    controls.maxDistance = 22;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.minPolarAngle = 0.12;
    controls.addEventListener('start', () => {
      cameraPresetRef.current.active = false;
    });
    controls.update();

    // Warm golden-hour coastal 3-point lighting rig
    const hemi = new THREE.HemisphereLight('#D4E6FA', '#5A4A38', 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFE5B8', 2.25);
    keyLight.position.set(11, 16, 10);
    keyLight.castShadow = !isSoft;
    if (!isSoft) {
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.left = -8.5;
      keyLight.shadow.camera.right = 8.5;
      keyLight.shadow.camera.top = 8.5;
      keyLight.shadow.camera.bottom = -8.5;
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 38;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#8CC0EE', 0.85);
    rimLight.position.set(-10, 7, -11);
    scene.add(rimLight);

    // Textures
    const lightSqTex = createLightSquareTexture(maxAniso);
    const darkSqTex = createDarkSquareTexture(maxAniso);
    const quayTex = createQuayStoneTexture(maxAniso, 3, 1);
    const plaqueTex = createPlaqueTexture(maxAniso);
    const dutchShieldTex = createShieldTexture('dutch', maxAniso);
    const spanishShieldTex = createShieldTexture('spanish', maxAniso);
    const dutchSailTex = createSailTexture('dutch', maxAniso);
    const spanishSailTex = createSailTexture('spanish', maxAniso);
    const dutchFlagTex = createFlagTexture('dutch', maxAniso);
    const spanishFlagTex = createFlagTexture('spanish', maxAniso);
    const skyTex = createCoastalSkyTexture();

    const matLib: PieceMaterialLibrary = createPieceMaterials({
      dutchSail: dutchSailTex,
      spanishSail: spanishSailTex,
      dutchFlag: dutchFlagTex,
      spanishFlag: spanishFlagTex,
      dutchShield: dutchShieldTex,
      spanishShield: spanishShieldTex,
    });

    // Sky Dome
    const skyGeo = new THREE.SphereGeometry(56, 32, 20);
    const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    scene.add(sky);

    // Animated Ocean Sea surrounding the stone pier
    const oceanGeo = new THREE.PlaneGeometry(90, 90, 48, 48);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanBaseY = new Float32Array(oceanGeo.attributes.position.count);
    for (let i = 0; i < oceanBaseY.length; i++) oceanBaseY[i] = oceanGeo.attributes.position.getY(i);
    const oceanMat = new THREE.MeshPhysicalMaterial({
      color: '#19455B',
      roughness: 0.22,
      metalness: 0.18,
      clearcoat: 0.8,
      clearcoatRoughness: 0.18,
    });
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.position.y = -1.25;
    ocean.receiveShadow = true;
    scene.add(ocean);

    // Raised Weathered Stone Harbor Quay / Plinth
    const quayMat = new THREE.MeshStandardMaterial({ map: quayTex, roughness: 0.88, metalness: 0.04 });
    const quayGeo = new THREE.BoxGeometry(9.6, 1.45, 9.6);
    const quay = new THREE.Mesh(quayGeo, quayMat);
    quay.position.y = -0.74;
    quay.receiveShadow = true;
    quay.castShadow = true;
    scene.add(quay);

    // Stone beveled upper frame ledge
    const ledgeMat = new THREE.MeshStandardMaterial({ color: '#786D5F', roughness: 0.8, metalness: 0.06 });
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(9.85, 0.22, 9.85), ledgeMat);
    ledge.position.y = -0.1;
    ledge.receiveShadow = true;
    ledge.castShadow = true;
    scene.add(ledge);

    // Front Engraved Brass Nameplate: "Hollanders vs Spanjaarden"
    const brassMat = new THREE.MeshPhysicalMaterial({ color: '#C69A40', metalness: 0.86, roughness: 0.28 });
    const plaqueBacking = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.82, 0.14), brassMat);
    plaqueBacking.position.set(0, -0.76, 4.82);
    scene.add(plaqueBacking);
    const plaqueFaceMat = new THREE.MeshStandardMaterial({ map: plaqueTex, metalness: 0.45, roughness: 0.32 });
    const plaqueFace = new THREE.Mesh(new THREE.PlaneGeometry(3.96, 0.72), plaqueFaceMat);
    plaqueFace.position.set(0, -0.76, 4.9);
    scene.add(plaqueFace);

    // Front flanking Heraldic Shields (Dutch left, Spanish right)
    const addQuayShield = (x: number, side: 'dutch' | 'spanish', zSign = 1) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.08, 0.12), brassMat);
      frame.position.set(x, -0.74, zSign * 4.82);
      scene.add(frame);
      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(0.84, 0.96),
        new THREE.MeshStandardMaterial({ map: side === 'dutch' ? dutchShieldTex : spanishShieldTex, roughness: 0.38, metalness: 0.25 }),
      );
      face.position.set(x, -0.74, zSign * 4.89);
      if (zSign < 0) face.rotation.y = Math.PI;
      scene.add(face);
    };
    addQuayShield(-3.8, 'dutch', 1);
    addQuayShield(3.8, 'spanish', 1);
    addQuayShield(-3.8, 'spanish', -1);
    addQuayShield(3.8, 'dutch', -1);

    // 8×8 Checkerboard Squares + Interactive Highlight Overlays
    const sqLightMat = new THREE.MeshStandardMaterial({ map: lightSqTex, roughness: 0.62, metalness: 0.04 });
    const sqDarkMat = new THREE.MeshStandardMaterial({ map: darkSqTex, roughness: 0.66, metalness: 0.06 });
    const sqGeo = new THREE.BoxGeometry(SQ_SIZE, 0.04, SQ_SIZE);

    const pickableSquares: THREE.Object3D[] = [];
    const squareOverlays = new Map<Square, THREE.Mesh>();
    const overlayGeo = new THREE.RingGeometry(0.24, 0.36, 24);
    const fillOverlayGeo = new THREE.PlaneGeometry(0.96, 0.96);

    const highlightMeshes = new Map<Square, THREE.Mesh>();

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const sq = `${FILES[c]}${8 - r}` as Square;
        const [wx, wz] = sqToWorld(sq);
        const isLight = (r + c) % 2 === 0;
        const tile = new THREE.Mesh(sqGeo, isLight ? sqLightMat : sqDarkMat);
        tile.position.set(wx, 0, wz);
        tile.receiveShadow = true;
        tile.userData.square = sq;
        scene.add(tile);
        pickableSquares.push(tile);

        const hMat = new THREE.MeshBasicMaterial({
          color: '#F59E0B',
          transparent: true,
          opacity: 0,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
        const hMesh = new THREE.Mesh(fillOverlayGeo, hMat);
        hMesh.rotation.x = -Math.PI / 2;
        hMesh.position.set(wx, BOARD_Y + 0.008, wz);
        scene.add(hMesh);
        highlightMeshes.set(sq, hMesh);

        const ringMat = new THREE.MeshBasicMaterial({
          color: '#22C55E',
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(overlayGeo, ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(wx, BOARD_Y + 0.018, wz);
        scene.add(ring);
        squareOverlays.set(sq, ring);
      }
    }

    // Hint arrow mesh (Stockfish best move indicator)
    const hintGroup = new THREE.Group();
    const hintShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 1, 8),
      new THREE.MeshBasicMaterial({ color: '#38BDF8', transparent: true, opacity: 0.85 }),
    );
    const hintHead = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.34, 10),
      new THREE.MeshBasicMaterial({ color: '#38BDF8', transparent: true, opacity: 0.92 }),
    );
    hintGroup.add(hintShaft, hintHead);
    hintGroup.visible = false;
    scene.add(hintGroup);

    // Check / Checkmate attack arrows group (crimson arrows from attacker -> king)
    const checkArrowsGroup = new THREE.Group();
    scene.add(checkArrowsGroup);
    const checkArrowMat = new THREE.MeshBasicMaterial({ color: '#EF4444', transparent: true, opacity: 0.9 });
    const checkShaftGeo = new THREE.CylinderGeometry(0.065, 0.065, 1, 8);
    const checkHeadGeo = new THREE.ConeGeometry(0.18, 0.36, 10);

    // Double halo ring around a checkmated king
    const mateHaloMat = new THREE.MeshBasicMaterial({
      color: '#EF4444',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    const mateHalo = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 32), mateHaloMat);
    mateHalo.rotation.x = -Math.PI / 2;
    mateHalo.visible = false;
    scene.add(mateHalo);

    // Checkmate white surrender flag that rises next to the defeated king
    const surrenderGroup = new THREE.Group();
    const surrenderPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.026, 1.45, 8),
      matLib.wood,
    );
    surrenderPole.position.y = 0.72;
    const surrenderKnob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), matLib.gold);
    surrenderKnob.position.y = 1.46;
    const surrenderClothGeo = new THREE.PlaneGeometry(0.68, 0.42, 8, 4);
    const surrenderBaseX = new Float32Array(surrenderClothGeo.attributes.position.count);
    for (let i = 0; i < surrenderBaseX.length; i++) {
      surrenderBaseX[i] = surrenderClothGeo.attributes.position.getX(i);
    }
    const surrenderClothMat = new THREE.MeshStandardMaterial({
      color: '#F8FAFC',
      roughness: 0.72,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const surrenderCloth = new THREE.Mesh(surrenderClothGeo, surrenderClothMat);
    surrenderCloth.position.set(0.35, 1.2, 0);
    surrenderGroup.add(surrenderPole, surrenderKnob, surrenderCloth);
    surrenderGroup.visible = false;
    surrenderGroup.scale.setScalar(0.01);
    scene.add(surrenderGroup);
    let surrenderScale = 0.01;
    let checkmateAge = 0;

    // Transient FX pools & shared geometries for piece animations & captures
    const fxGroup = new THREE.Group();
    scene.add(fxGroup);
    const fxParticles: FxParticle[] = [];
    const dyingPieces: DyingPieceEntry[] = [];

    const chunkGeo = new THREE.DodecahedronGeometry(0.095, 0);
    const puffGeo = new THREE.SphereGeometry(0.11, 8, 6);
    const sparkGeo = new THREE.OctahedronGeometry(0.045, 0);
    const ringFxGeo = new THREE.RingGeometry(0.16, 0.28, 24);
    const beamFxGeo = new THREE.CylinderGeometry(0.28, 0.36, 1.55, 18, 1, true);

    const spawnParticle = (opts: {
      geo: THREE.BufferGeometry;
      color: string;
      pos: THREE.Vector3;
      velocity: THREE.Vector3;
      spin?: THREE.Vector3;
      maxAge: number;
      gravity: number;
      startScale: number;
      endScale: number;
      opacity?: number;
      bounceY?: number | null;
      kind: FxParticle['kind'];
      rotX?: number;
      additive?: boolean;
      doubleSide?: boolean;
    }) => {
      if (fxParticles.length > 140) {
        const oldest = fxParticles.shift()!;
        fxGroup.remove(oldest.mesh);
        (oldest.mesh.material as THREE.Material).dispose();
      }
      const mat = new THREE.MeshBasicMaterial({
        color: opts.color,
        transparent: true,
        opacity: opts.opacity ?? 0.9,
        depthWrite: opts.kind === 'debris',
        side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
        blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      });
      const mesh = new THREE.Mesh(opts.geo, mat);
      mesh.position.copy(opts.pos);
      if (opts.rotX !== undefined) mesh.rotation.x = opts.rotX;
      mesh.scale.setScalar(opts.startScale);
      fxGroup.add(mesh);
      fxParticles.push({
        mesh,
        velocity: opts.velocity.clone(),
        spin: opts.spin ? opts.spin.clone() : new THREE.Vector3(),
        age: 0,
        maxAge: opts.maxAge,
        gravity: opts.gravity,
        startScale: opts.startScale,
        endScale: opts.endScale,
        baseOpacity: opts.opacity ?? 0.9,
        bounceY: opts.bounceY ?? null,
        kind: opts.kind,
      });
    };

    const spawnRookCrumble = (pos: THREE.Vector3) => {
      const stoneShades = ['#8E887E', '#756F65', '#A59E92', '#5C574F'];
      for (let i = 0; i < 20; i++) {
        const angle = (i / 20) * Math.PI * 2 + Math.random() * 0.4;
        const speed = 1.0 + Math.random() * 2.1;
        spawnParticle({
          geo: chunkGeo,
          color: stoneShades[i % stoneShades.length],
          pos: new THREE.Vector3(
            pos.x + (Math.random() - 0.5) * 0.34,
            pos.y + 0.16 + Math.random() * 0.72,
            pos.z + (Math.random() - 0.5) * 0.34,
          ),
          velocity: new THREE.Vector3(
            Math.cos(angle) * speed,
            1.6 + Math.random() * 2.4,
            Math.sin(angle) * speed,
          ),
          spin: new THREE.Vector3(
            (Math.random() - 0.5) * 10,
            (Math.random() - 0.5) * 10,
            (Math.random() - 0.5) * 10,
          ),
          maxAge: 0.95 + Math.random() * 0.45,
          gravity: -9.8,
          startScale: 0.65 + Math.random() * 0.9,
          endScale: 0.18,
          opacity: 0.96,
          bounceY: BOARD_Y + 0.05,
          kind: 'debris',
        });
      }
      // Rising masonry dust cloud
      for (let i = 0; i < 8; i++) {
        const a = Math.random() * Math.PI * 2;
        spawnParticle({
          geo: puffGeo,
          color: '#CFC8BC',
          pos: new THREE.Vector3(pos.x + Math.cos(a) * 0.18, pos.y + 0.25 + Math.random() * 0.3, pos.z + Math.sin(a) * 0.18),
          velocity: new THREE.Vector3(Math.cos(a) * 0.55, 0.7 + Math.random() * 0.7, Math.sin(a) * 0.55),
          maxAge: 0.75 + Math.random() * 0.35,
          gravity: 0.15,
          startScale: 0.8,
          endScale: 2.35,
          opacity: 0.58,
          kind: 'puff',
        });
      }
    };

    const spawnCaptureClash = (pos: THREE.Vector3, attackerType: PieceSymbol, isDutchAttacker: boolean) => {
      // Expanding golden shockwave ring
      spawnParticle({
        geo: ringFxGeo,
        color: isDutchAttacker ? '#F59E0B' : '#EF4444',
        pos: new THREE.Vector3(pos.x, BOARD_Y + 0.06, pos.z),
        velocity: new THREE.Vector3(),
        maxAge: 0.48,
        gravity: 0,
        startScale: 0.7,
        endScale: 3.1,
        opacity: 0.9,
        rotX: -Math.PI / 2,
        additive: true,
        doubleSide: true,
        kind: 'ring',
      });
      // Metallic sparks / clash burst
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 1.6 + Math.random() * 2.2;
        spawnParticle({
          geo: sparkGeo,
          color: i % 2 === 0 ? '#FDE047' : '#FB923C',
          pos: new THREE.Vector3(pos.x, BOARD_Y + 0.52, pos.z),
          velocity: new THREE.Vector3(Math.cos(a) * spd, 1.8 + Math.random() * 2.2, Math.sin(a) * spd),
          spin: new THREE.Vector3(8, 12, 6),
          maxAge: 0.42 + Math.random() * 0.2,
          gravity: -9.5,
          startScale: 0.95,
          endScale: 0.12,
          opacity: 0.98,
          additive: true,
          kind: 'spark',
        });
      }
      // Cannon smoke puff if a sailing ship captures!
      if (attackerType === 'p') {
        for (let i = 0; i < 7; i++) {
          const a = Math.random() * Math.PI * 2;
          spawnParticle({
            geo: puffGeo,
            color: i < 2 ? '#FDE68A' : '#E2E8F0',
            pos: new THREE.Vector3(pos.x, BOARD_Y + 0.34, pos.z),
            velocity: new THREE.Vector3(Math.cos(a) * 0.85, 0.9 + Math.random() * 0.8, Math.sin(a) * 0.85),
            maxAge: 0.65 + Math.random() * 0.25,
            gravity: 0.2,
            startScale: 0.65,
            endScale: 2.1,
            opacity: 0.65,
            kind: 'puff',
          });
        }
      }
    };

    const spawnShipWake = (pos: THREE.Vector3) => {
      for (let i = 0; i < 2; i++) {
        spawnParticle({
          geo: puffGeo,
          color: '#E0F2FE',
          pos: new THREE.Vector3(
            pos.x + (Math.random() - 0.5) * 0.28,
            BOARD_Y + 0.08,
            pos.z + (Math.random() - 0.5) * 0.28,
          ),
          velocity: new THREE.Vector3((Math.random() - 0.5) * 0.22, 0.18, (Math.random() - 0.5) * 0.22),
          maxAge: 0.52,
          gravity: -0.1,
          startScale: 0.55,
          endScale: 1.35,
          opacity: 0.52,
          kind: 'puff',
        });
      }
    };

    const spawnBishopLight = (pos: THREE.Vector3, isDutch: boolean) => {
      spawnParticle({
        geo: ringFxGeo,
        color: isDutch ? '#FDE68A' : '#FED7AA',
        pos: new THREE.Vector3(pos.x, BOARD_Y + 0.04, pos.z),
        velocity: new THREE.Vector3(0, 0.12, 0),
        maxAge: 0.62,
        gravity: 0,
        startScale: 0.85,
        endScale: 1.85,
        opacity: 0.55,
        rotX: -Math.PI / 2,
        additive: true,
        doubleSide: true,
        kind: 'ring',
      });
      spawnParticle({
        geo: beamFxGeo,
        color: '#FEF3C7',
        pos: new THREE.Vector3(pos.x, BOARD_Y + 0.78, pos.z),
        velocity: new THREE.Vector3(0, 0.1, 0),
        maxAge: 0.55,
        gravity: 0,
        startScale: 0.9,
        endScale: 1.15,
        opacity: 0.2,
        additive: true,
        doubleSide: true,
        kind: 'beam',
      });
    };

    // Coastal Backdrop: Dutch Windmill & Flag (left), Spanish Castle & Flag (right), Quay Barrels
    const windmillGroup = new THREE.Group();
    const wmTower = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.35, 4.4, 8), new THREE.MeshStandardMaterial({ color: '#5A4131', roughness: 0.9 }));
    wmTower.position.y = 2.2;
    windmillGroup.add(wmTower);
    const wmCap = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.9, 8), new THREE.MeshStandardMaterial({ color: '#362A22', roughness: 0.85 }));
    wmCap.position.y = 4.7;
    windmillGroup.add(wmCap);
    const wmSails = new THREE.Group();
    wmSails.position.set(0, 3.85, 0.85);
    const sailBarGeo = new THREE.BoxGeometry(0.16, 5.2, 0.08);
    const sailClothGeo = new THREE.PlaneGeometry(0.55, 2.2);
    const sailClothMat = new THREE.MeshStandardMaterial({ color: '#E2D0B0', side: THREE.DoubleSide, roughness: 0.85 });
    for (let i = 0; i < 2; i++) {
      const arm = new THREE.Mesh(sailBarGeo, matLib.wood);
      arm.rotation.z = (i * Math.PI) / 2;
      wmSails.add(arm);
    }
    for (let i = 0; i < 4; i++) {
      const pivot = new THREE.Group();
      pivot.rotation.z = (i * Math.PI) / 2;
      const cloth = new THREE.Mesh(sailClothGeo, sailClothMat);
      cloth.position.set(0.32, 1.45, 0.04);
      pivot.add(cloth);
      wmSails.add(pivot);
    }
    windmillGroup.add(wmSails);
    windmillGroup.position.set(-10.5, -1.2, -10.5);
    windmillGroup.rotation.y = 0.48;
    scene.add(windmillGroup);

    // Spanish Cliffside Castle Silhouette (right)
    const castleGroup = new THREE.Group();
    const cliff = new THREE.Mesh(new THREE.ConeGeometry(4.2, 3.8, 9), new THREE.MeshStandardMaterial({ color: '#5A5046', roughness: 0.96 }));
    cliff.scale.set(1.2, 0.9, 1.0);
    cliff.position.y = 0.5;
    castleGroup.add(cliff);
    const keepMat = new THREE.MeshStandardMaterial({ color: '#9E8566', roughness: 0.88 });
    const keep = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.4, 2.2), keepMat);
    keep.position.set(0, 2.6, 0);
    castleGroup.add(keep);
    for (const [tx, tz, th] of [[-1.3, 0.9, 3.2], [1.3, 0.8, 3.8], [0, -0.8, 4.4]]) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, th, 10), keepMat);
      t.position.set(tx, 1.4 + th / 2, tz);
      castleGroup.add(t);
    }
    castleGroup.position.set(11.2, -1.2, -11.4);
    castleGroup.rotation.y = -0.36;
    scene.add(castleGroup);

    // Waving Flags flanking the board
    const flagMeshes: { mesh: THREE.Mesh; baseX: Float32Array; phase: number }[] = [];
    const addFlagPole = (x: number, z: number, side: 'dutch' | 'spanish', phase: number) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 5.2, 8), matLib.wood);
      pole.position.set(x, 1.35, z);
      scene.add(pole);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), brassMat);
      knob.position.set(x, 4.0, z);
      scene.add(knob);
      const fGeo = new THREE.PlaneGeometry(1.75, 1.05, 10, 4);
      const fMesh = new THREE.Mesh(fGeo, side === 'dutch' ? matLib.dutchFlag : matLib.spanishFlag);
      fMesh.position.set(x + 0.88, 3.4, z);
      scene.add(fMesh);
      const baseX = new Float32Array(fGeo.attributes.position.count);
      for (let i = 0; i < baseX.length; i++) baseX[i] = fGeo.attributes.position.getX(i);
      flagMeshes.push({ mesh: fMesh, baseX, phase });
    };
    addFlagPole(-5.75, -4.4, 'dutch', 0);
    addFlagPole(5.75, -4.4, 'spanish', 1.7);

    // Wooden barrels on left front corner
    for (const [bx, bz, bh] of [[-4.3, 4.35, 0.48], [-4.5, 3.7, 0.42]]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, bh, 12), matLib.wood);
      barrel.position.set(bx, 0.02 + bh / 2, bz);
      barrel.castShadow = true;
      scene.add(barrel);
    }

    // Piece Management
    const piecesRoot = new THREE.Group();
    scene.add(piecesRoot);
    let activeEntries: ActivePieceEntry[] = [];

    const syncPiecesAndHighlights = () => {
      const p = propsRef.current;
      const chess = new Chess(p.fen);
      const board = chess.board();

      // Build map of existing entries by square & type/color so moves animate smoothly!
      const usedPrev = new Set<ActivePieceEntry>();
      const nextEntries: ActivePieceEntry[] = [];
      const wanted: { sq: Square; type: PieceSymbol; color: Color }[] = [];

      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const cell = board[r][c];
          if (!cell) continue;
          const sq = `${FILES[c]}${8 - r}` as Square;
          wanted.push({ sq, type: cell.type, color: cell.color });
        }
      }

      // First pass: keep stationary pieces on same square
      const remaining: { sq: Square; type: PieceSymbol; color: Color }[] = [];
      for (const w of wanted) {
        const same = activeEntries.find((e) => !usedPrev.has(e) && e.sq === w.sq && e.type === w.type && e.color === w.color);
        if (same) {
          usedPrev.add(same);
          nextEntries.push(same);
        } else {
          remaining.push(w);
        }
      }

      // Second pass: match moved pieces (detect captures and apply piece-specific animation timing!)
      const capturedEntriesBySq = new Map<Square, ActivePieceEntry>();
      for (const old of activeEntries) {
        if (!usedPrev.has(old)) {
          capturedEntriesBySq.set(old.sq, old);
        }
      }

      for (const w of remaining) {
        const moved = activeEntries.find((e) => !usedPrev.has(e) && e.type === w.type && e.color === w.color);
        const [wx, wz] = sqToWorld(w.sq);
        const capturedHere = capturedEntriesBySq.get(w.sq);
        if (moved) {
          usedPrev.add(moved);
          moved.startPos.copy(moved.group.position);
          moved.endPos.set(wx, BOARD_Y, wz);
          moved.sq = w.sq;
          moved.animT = 0;
          moved.isCaptureMove = Boolean(capturedHere);
          moved.impactFired = false;
          moved.wakeTimer = 0;
          // Ships sail smoothly, knights leap/rear dramatically, bishops glide serenely
          moved.animSpeed =
            moved.type === 'p' ? 1.85 : moved.type === 'n' ? 1.95 : moved.type === 'b' ? 2.15 : 2.6;
          moved.animating = true;
          nextEntries.push(moved);

          if (moved.type === 'b') {
            spawnBishopLight(moved.startPos, moved.color === 'w');
          }
          if (capturedHere) {
            const cPos = new THREE.Vector3(wx, BOARD_Y, wz);
            if (capturedHere.type === 'r') {
              // Rook crumbles immediately into falling stone blocks!
              spawnRookCrumble(cPos);
              piecesRoot.remove(capturedHere.group);
            } else {
              // Non-rook captured pieces recoil & topple off briefly
              const dir = new THREE.Vector3().subVectors(cPos, moved.startPos);
              dir.y = 0;
              if (dir.lengthSq() < 0.01) dir.set(0, 0, moved.color === 'w' ? -1 : 1);
              dir.normalize();
              dyingPieces.push({
                group: capturedHere.group,
                type: capturedHere.type,
                velocity: new THREE.Vector3(dir.x * 2.2, 2.5, dir.z * 2.2),
                spin: new THREE.Vector3(
                  (Math.random() - 0.5) * 6,
                  (Math.random() - 0.5) * 5,
                  (Math.random() - 0.5) * 6,
                ),
                age: 0,
                maxAge: 0.48,
              });
            }
          }
        } else {
          const group = buildHistoricalPiece(w.type, w.color, matLib);
          group.rotation.order = 'YXZ';
          group.position.set(wx, BOARD_Y, wz);
          group.traverse((child) => {
            child.userData.square = w.sq;
          });
          piecesRoot.add(group);
          nextEntries.push({
            key: `${w.color}-${w.type}-${Math.random()}`,
            sq: w.sq,
            type: w.type,
            color: w.color,
            group,
            baseRotY: group.rotation.y,
            startPos: group.position.clone(),
            endPos: group.position.clone(),
            animT: 1,
            animSpeed: 2.6,
            animating: false,
            isCaptureMove: false,
            impactFired: false,
            wakeTimer: 0,
            phase: Math.random() * Math.PI * 2,
          });
        }
      }

      // Remove any remaining un-matched captured pieces (e.g. en passant or reset)
      for (const old of activeEntries) {
        if (!usedPrev.has(old) && !dyingPieces.some((d) => d.group === old.group)) {
          if (old.type === 'r' && p.lastFrom && p.lastTo) {
            spawnRookCrumble(old.group.position.clone());
          }
          piecesRoot.remove(old.group);
        }
      }
      // Update userData.square for raycasting on moved pieces
      nextEntries.forEach((e) => {
        e.group.traverse((child) => {
          child.userData.square = e.sq;
        });
      });
      activeEntries = nextEntries;

      // Update square highlight fills & legal-move rings
      highlightMeshes.forEach((mesh, sq) => {
        const m = mesh.material as THREE.MeshBasicMaterial;
        if (p.kingInCheckSq === sq) {
          m.color.set('#DC2626');
          m.opacity = p.isCheckmate ? 0.78 : 0.62;
        } else if (p.isCheckmate && p.checkAttackers.includes(sq)) {
          m.color.set('#F97316');
          m.opacity = 0.58;
        } else if (p.selectedSquare === sq) {
          m.color.set('#F59E0B');
          m.opacity = 0.56;
        } else if (p.lastFrom === sq || p.lastTo === sq) {
          m.color.set('#EAB308');
          m.opacity = 0.34;
        } else {
          m.opacity = 0;
        }
      });

      squareOverlays.forEach((ring, sq) => {
        const m = ring.material as THREE.MeshBasicMaterial;
        if (p.isCheckmate && p.checkAttackers.includes(sq)) {
          m.color.set('#F97316');
          m.opacity = 0.95;
          ring.scale.setScalar(1.22);
        } else if (p.legalTargets.includes(sq)) {
          const hasPiece = activeEntries.some((e) => e.sq === sq);
          m.color.set(hasPiece ? '#EF4444' : '#34D399');
          m.opacity = hasPiece ? 0.9 : 0.78;
          ring.scale.setScalar(hasPiece ? 1.25 : 0.85);
        } else {
          m.opacity = 0;
        }
      });

      // Checkmate halo + white surrender flag positioned beside the defeated king
      if (p.isCheckmate && p.kingInCheckSq) {
        const [kx, kz] = sqToWorld(p.kingInCheckSq);
        mateHalo.position.set(kx, BOARD_Y + 0.025, kz);
        mateHalo.visible = true;
        surrenderGroup.position.set(kx + 0.42, BOARD_Y, kz - 0.16);
        surrenderGroup.visible = true;
      } else {
        mateHalo.visible = false;
        surrenderGroup.visible = false;
        surrenderScale = 0.01;
        checkmateAge = 0;
      }

      // Rebuild crimson check/checkmate attack arrows from every checking piece to the king
      while (checkArrowsGroup.children.length > 0) {
        checkArrowsGroup.remove(checkArrowsGroup.children[0]);
      }
      if (p.kingInCheckSq && (p.isCheckmate || p.checkAttackers.length > 0)) {
        const [kx, kz] = sqToWorld(p.kingInCheckSq);
        for (const attSq of p.checkAttackers) {
          const [ax, az] = sqToWorld(attSq);
          const dx = kx - ax;
          const dz = kz - az;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.2) continue;
          const shaftLen = Math.max(0.2, dist - 0.55);
          const arrow = new THREE.Group();
          arrow.position.set(ax + dx * 0.5, 0.34, az + dz * 0.5);
          arrow.rotation.set(0, Math.atan2(dx, dz), 0);

          const shaft = new THREE.Mesh(checkShaftGeo, checkArrowMat);
          shaft.scale.set(1, shaftLen, 1);
          shaft.rotation.x = Math.PI / 2;
          shaft.position.set(0, 0, -0.14);

          const head = new THREE.Mesh(checkHeadGeo, checkArrowMat);
          head.rotation.x = Math.PI / 2;
          head.position.set(0, 0, shaftLen * 0.5 - 0.02);

          arrow.add(shaft, head);
          checkArrowsGroup.add(arrow);
        }
      }

      // Update optional Stockfish hint arrow
      if (p.hintMove && !p.isCheckmate) {
        const [fx, fz] = sqToWorld(p.hintMove.from);
        const [tx, tz] = sqToWorld(p.hintMove.to);
        const dx = tx - fx;
        const dz = tz - fz;
        const len = Math.max(0.2, Math.hypot(dx, dz) - 0.35);
        const angle = Math.atan2(dx, dz);
        hintGroup.visible = true;
        hintGroup.position.set(fx + dx * 0.5, 0.24, fz + dz * 0.5);
        hintGroup.rotation.set(0, angle, 0);
        hintShaft.scale.set(1, len, 1);
        hintShaft.rotation.x = Math.PI / 2;
        hintShaft.position.set(0, 0, -0.1);
        hintHead.rotation.x = Math.PI / 2;
        hintHead.position.set(0, 0, len * 0.5);
      } else {
        hintGroup.visible = false;
      }
    };

    syncRef.current = syncPiecesAndHighlights;
    syncPiecesAndHighlights();

    if (!isSoft) renderer.compile(scene, camera);

    // Raycasting pointer click vs orbit drag
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const handleDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const handleUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 7) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const pieceHits = raycaster.intersectObjects(piecesRoot.children, true);
      if (pieceHits.length > 0) {
        const sq = pieceHits[0].object.userData.square as Square | undefined;
        if (sq) {
          propsRef.current.onSquareClick(sq);
          return;
        }
      }
      const sqHits = raycaster.intersectObjects(pickableSquares, false);
      if (sqHits.length > 0) {
        const sq = sqHits[0].object.userData.square as Square | undefined;
        if (sq) propsRef.current.onSquareClick(sq);
      }
    };

    renderer.domElement.addEventListener('pointerdown', handleDown);
    renderer.domElement.addEventListener('pointerup', handleUp);

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const nw = Math.max(280, container.clientWidth);
      const nh = Math.max(300, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed) return;
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      const t = clock.getElapsedTime();

      // Smooth damped camera preset transitions
      const cp = cameraPresetRef.current;
      if (cp.active) {
        _targetPos.copy(cp.pos);
        _targetLook.copy(cp.target);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, 5.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, 5.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, 5.5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, 5.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, 5.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, 5.5, dt);
        if (camera.position.distanceTo(_targetPos) < 0.05) cp.active = false;
      }

      controls.update();

      // Piece-specific animations: sailing ships, rearing knights, glowing bishops, capture clashes & king surrender
      const liveProps = propsRef.current;
      if (liveProps.isCheckmate && liveProps.kingInCheckSq) {
        checkmateAge += dt;
        surrenderScale = THREE.MathUtils.damp(surrenderScale, 1, 4.2, dt);
        surrenderGroup.scale.setScalar(surrenderScale);
        // Gentle flutter on the white surrender flag
        const sp = surrenderCloth.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < sp.count; i++) {
          const u = (surrenderBaseX[i] + 0.34) / 0.68;
          sp.setZ(i, Math.sin(u * 4.8 - t * 4.2) * 0.055 * u);
        }
        sp.needsUpdate = true;
      }

      for (const e of activeEntries) {
        let desiredRotX = 0;
        let desiredRotZ = 0;
        let desiredRotY = e.baseRotY;
        let desiredY = BOARD_Y;

        if (e.animating) {
          e.animT = Math.min(1, e.animT + dt * e.animSpeed);
          const u = e.animT;
          const s = u * u * (3 - 2 * u);
          _vec3.lerpVectors(e.startPos, e.endPos, s);
          const dist = e.startPos.distanceTo(e.endPos);

          // Trigger historical capture clash flash & sparks just as attacker lands!
          if (e.isCaptureMove && !e.impactFired && u >= 0.62) {
            e.impactFired = true;
            spawnCaptureClash(e.endPos, e.type, e.color === 'w');
          }

          if (e.type === 'p') {
            // Sailing Ship: glides along the quay with ocean pitch/roll & foaming wake puffs!
            const bob = Math.abs(Math.sin(u * Math.PI * 2)) * 0.06;
            _vec3.y = BOARD_Y + bob;
            desiredRotX = Math.sin(u * Math.PI * 2) * 0.09;
            desiredRotZ = Math.sin(u * Math.PI * 3) * 0.11;
            e.wakeTimer += dt;
            if (e.wakeTimer >= 0.075 && u < 0.92) {
              e.wakeTimer = 0;
              spawnShipWake(_vec3);
            }
          } else if (e.type === 'n') {
            // Cavalry Knight: dramatically rears up on hind legs and leaps onto the square!
            const leapArc = Math.sin(u * Math.PI) * Math.min(1.6, 0.72 + dist * 0.18);
            _vec3.y = BOARD_Y + leapArc;
            if (u < 0.45) {
              // Rear up high!
              desiredRotX = -Math.sin((u / 0.45) * (Math.PI / 2)) * 0.56;
            } else if (u < 0.85) {
              // Dive forward into the landing / charge
              const k = (u - 0.45) / 0.4;
              desiredRotX = -0.56 + k * 0.78;
            } else {
              // Settle upright with slight bounce
              const k = (u - 0.85) / 0.15;
              desiredRotX = 0.22 * (1 - k);
            }
          } else if (e.type === 'b') {
            // Clergy Bishop: serene diagonal glide with shimmering golden light trail!
            const glide = Math.sin(u * Math.PI) * 0.26;
            _vec3.y = BOARD_Y + glide;
            e.wakeTimer += dt;
            if (e.wakeTimer >= 0.14 && u < 0.9) {
              e.wakeTimer = 0;
              spawnBishopLight(_vec3, e.color === 'w');
            }
          } else {
            // Standard weighted arc (stronger lunge on capture!)
            const arcHeight = e.isCaptureMove ? Math.min(1.35, 0.42 + dist * 0.15) : Math.min(1.05, 0.25 + dist * 0.12);
            _vec3.y = BOARD_Y + Math.sin(u * Math.PI) * arcHeight;
            if (e.isCaptureMove) {
              desiredRotX = Math.sin(u * Math.PI) * 0.18;
            }
          }

          e.group.position.copy(_vec3);
          e.group.rotation.x = THREE.MathUtils.damp(e.group.rotation.x, desiredRotX, 12, dt);
          e.group.rotation.z = THREE.MathUtils.damp(e.group.rotation.z, desiredRotZ, 12, dt);
          e.group.rotation.y = desiredRotY;

          if (e.animT >= 1) {
            e.group.position.copy(e.endPos);
            e.animating = false;
            if (e.type === 'b') {
              spawnBishopLight(e.endPos, e.color === 'w');
            }
          }
        } else {
          // Subtle living idle sway for ships
          if (e.type === 'p') {
            desiredRotX = Math.sin(t * 1.9 + e.phase) * 0.025;
            desiredRotZ = Math.cos(t * 1.5 + e.phase) * 0.03;
          }

          // Checkmate surrender sequence: bow forward in defeat, then tip onto its side beneath the white flag!
          const isMatedKing =
            liveProps.isCheckmate && e.type === 'k' && liveProps.kingInCheckSq === e.sq;
          if (isMatedKing) {
            if (checkmateAge < 0.45) {
              desiredRotX = 0.46;
              desiredRotZ = 0;
              desiredY = BOARD_Y;
            } else {
              desiredRotX = 0.2;
              desiredRotZ = Math.PI * 0.44;
              desiredY = BOARD_Y + 0.16;
            }
          }

          e.group.rotation.x = THREE.MathUtils.damp(e.group.rotation.x, desiredRotX, 5.5, dt);
          e.group.rotation.z = THREE.MathUtils.damp(e.group.rotation.z, desiredRotZ, 5.5, dt);
          e.group.rotation.y = desiredRotY;
          e.group.position.y = THREE.MathUtils.damp(e.group.position.y, desiredY, 5.5, dt);
        }
      }

      // Update dying captured pieces (recoil, tumble, shrink away)
      for (let i = dyingPieces.length - 1; i >= 0; i--) {
        const dp = dyingPieces[i];
        dp.age += dt;
        const life = dp.age / dp.maxAge;
        if (life >= 1) {
          piecesRoot.remove(dp.group);
          dyingPieces.splice(i, 1);
          continue;
        }
        dp.velocity.y -= 9.5 * dt;
        dp.group.position.addScaledVector(dp.velocity, dt);
        dp.group.rotation.x += dp.spin.x * dt;
        dp.group.rotation.y += dp.spin.y * dt;
        dp.group.rotation.z += dp.spin.z * dt;
        const sc = Math.max(0.01, 1 - life * life);
        dp.group.scale.setScalar(sc);
      }

      // Update transient FX particles (stone debris, dust, wakes, sparks, light beams, shockwaves)
      for (let i = fxParticles.length - 1; i >= 0; i--) {
        const fp = fxParticles[i];
        fp.age += dt;
        const life = fp.age / fp.maxAge;
        if (life >= 1) {
          fxGroup.remove(fp.mesh);
          (fp.mesh.material as THREE.Material).dispose();
          fxParticles.splice(i, 1);
          continue;
        }
        fp.velocity.y += fp.gravity * dt;
        fp.mesh.position.addScaledVector(fp.velocity, dt);
        if (fp.bounceY !== null && fp.mesh.position.y < fp.bounceY) {
          fp.mesh.position.y = fp.bounceY;
          fp.velocity.y = Math.abs(fp.velocity.y) * 0.36;
          fp.velocity.x *= 0.68;
          fp.velocity.z *= 0.68;
        }
        fp.mesh.rotation.x += fp.spin.x * dt;
        fp.mesh.rotation.y += fp.spin.y * dt;
        fp.mesh.rotation.z += fp.spin.z * dt;
        const sc = THREE.MathUtils.lerp(fp.startScale, fp.endScale, life);
        fp.mesh.scale.setScalar(sc);
        (fp.mesh.material as THREE.MeshBasicMaterial).opacity = fp.baseOpacity * (1 - life);
      }

      // Gentle windmill rotation
      wmSails.rotation.z = -t * 0.28;

      // Gentle sea ripples
      const posAttr = oceanGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        const ox = posAttr.getX(i);
        const oz = posAttr.getZ(i);
        posAttr.setY(i, oceanBaseY[i] + Math.sin(ox * 0.38 + t * 1.1) * 0.12 + Math.cos(oz * 0.32 + t * 0.85) * 0.1);
      }
      posAttr.needsUpdate = true;

      // Gentle flag wave
      for (const fm of flagMeshes) {
        const fp = fm.mesh.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < fp.count; i++) {
          const u = (fm.baseX[i] + 0.875) / 1.75;
          fp.setZ(i, Math.sin(u * 4.5 - t * 3.2 + fm.phase) * 0.12 * u);
        }
        fp.needsUpdate = true;
      }

      renderer.render(scene, camera);

      if (isSoft) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handleDown);
      renderer.domElement.removeEventListener('pointerup', handleUp);
      controls.dispose();
      envTex.dispose();
      pmrem.dispose();
      checkArrowMat.dispose();
      checkShaftGeo.dispose();
      checkHeadGeo.dispose();
      mateHaloMat.dispose();
      mateHalo.geometry.dispose();
      surrenderClothMat.dispose();
      surrenderClothGeo.dispose();
      surrenderPole.geometry.dispose();
      surrenderKnob.geometry.dispose();
      chunkGeo.dispose();
      puffGeo.dispose();
      sparkGeo.dispose();
      ringFxGeo.dispose();
      beamFxGeo.dispose();
      fxParticles.forEach((fp) => (fp.mesh.material as THREE.Material).dispose());
      matLib.dispose();
      [lightSqTex, darkSqTex, quayTex, plaqueTex, dutchShieldTex, spanishShieldTex, dutchSailTex, spanishSailTex, dutchFlagTex, spanishFlagTex, skyTex].forEach((tx) => tx.dispose());
      renderer.dispose();
    };
  }, []);

  if (webglError) {
    return (
      <div className="rounded-2xl bg-[#1A1C1E] border border-[#3C4146] p-8 text-center text-slate-200">
        3D-weergave niet beschikbaar op dit apparaat. Schakel over naar 2D-bord.
      </div>
    );
  }

  return (
    <div className="relative rounded-2xl overflow-hidden border border-[#5B4834] shadow-2xl bg-[#1F3549] w-full aspect-[4/3] sm:aspect-[16/11] min-h-[380px] sm:min-h-[470px]">
      <div ref={mountRef} className="w-full h-full" />

      {/* Collapsible Bottom Camera Dock (no backdrop-filter over WebGL!) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 max-w-[94%]">
        <button
          type="button"
          onClick={() => setDockOpen((o) => !o)}
          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-t-lg bg-[#1A1C1E]/95 border border-b-0 border-amber-400/50 text-[10px] font-semibold text-amber-200 cursor-pointer"
        >
          {dockOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
          Camera
        </button>
        {dockOpen && (
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#1A1C1E]/95 border border-amber-400/50 shadow-xl">
            {(
              [
                ['diorama', 'Diorama', Camera],
                ['dutch', 'Hollanders', Compass],
                ['spanish', 'Spanjaarden', Compass],
                ['top', 'Overzicht', Eye],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => applyPreset(id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  preset === id
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
