import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { FastForward } from 'lucide-react';
import { type AnimationSpeed } from './types';

export type CupDieColor =
  | 'silver'
  | 'yellow'
  | 'blue'
  | 'green'
  | 'pink'
  | 'white'
  | 'turquoise'
  | 'brown'
  | 'grey'
  | 'orange'
  | 'purple';

export interface CupDieItem {
  id: number;
  color: CupDieColor;
  value: number;
  location: 'cup' | 'active' | 'used' | 'tray';
}

const CUP_COLOR_LABELS: Record<CupDieColor, string> = {
  silver: 'Zilver',
  yellow: 'Geel',
  blue: 'Blauw',
  green: 'Groen',
  pink: 'Roze',
  white: 'Wit',
  turquoise: 'Turquoise',
  brown: 'Bruin',
  grey: 'Grijs',
  orange: 'Oranje',
  purple: 'Paars',
};

interface DiceCup3DProps {
  dice: CupDieItem[];
  diceKey?: string;
  rollTrigger: number;
  selectedDieId: number | null;
  hintedDieId: number | null;
  canSelectDice: boolean;
  canRoll?: boolean;
  animationSpeed: AnimationSpeed;
  reducedMotion: boolean;
  onSelectDie: (dieId: number) => void;
  onRoll?: () => void;
  onRollAnimationComplete: () => void;
}

const DIE_HEX: Record<CupDieColor, { body: string; face: string; pip: string; metal: number; rough: number }> = {
  silver: { body: '#64748B', face: '#CBD5E1', pip: '#0F172A', metal: 0.65, rough: 0.25 },
  yellow: { body: '#CA8A04', face: '#FACC15', pip: '#1E1603', metal: 0.08, rough: 0.22 },
  blue: { body: '#1D4ED8', face: '#3B82F6', pip: '#FFFFFF', metal: 0.08, rough: 0.22 },
  green: { body: '#15803D', face: '#22C55E', pip: '#FFFFFF', metal: 0.08, rough: 0.22 },
  pink: { body: '#BE185D', face: '#F472B6', pip: '#FFFFFF', metal: 0.08, rough: 0.22 },
  white: { body: '#CBD5E1', face: '#FAF8F4', pip: '#111827', metal: 0.05, rough: 0.2 },
  turquoise: { body: '#0E7490', face: '#22D3EE', pip: '#083344', metal: 0.1, rough: 0.2 },
  brown: { body: '#78350F', face: '#B45309', pip: '#FEF3C7', metal: 0.06, rough: 0.28 },
  grey: { body: '#3F3F46', face: '#A1A1AA', pip: '#09090B', metal: 0.25, rough: 0.3 },
  orange: { body: '#C2410C', face: '#FB923C', pip: '#FFFFFF', metal: 0.08, rough: 0.22 },
  purple: { body: '#6D28D9', face: '#A855F7', pip: '#FFFFFF', metal: 0.08, rough: 0.22 },
};

const PIP_COORDS: Record<number, [number, number][]> = {
  1: [[0.5, 0.5]],
  2: [
    [0.27, 0.27],
    [0.73, 0.73],
  ],
  3: [
    [0.27, 0.27],
    [0.5, 0.5],
    [0.73, 0.73],
  ],
  4: [
    [0.27, 0.27],
    [0.73, 0.27],
    [0.27, 0.73],
    [0.73, 0.73],
  ],
  5: [
    [0.27, 0.27],
    [0.73, 0.27],
    [0.5, 0.5],
    [0.27, 0.73],
    [0.73, 0.73],
  ],
  6: [
    [0.27, 0.24],
    [0.73, 0.24],
    [0.27, 0.5],
    [0.73, 0.5],
    [0.27, 0.76],
    [0.73, 0.76],
  ],
};

function getTargetQuaternionForValue(value: number, yaw = 0): THREE.Quaternion {
  const base = new THREE.Euler(0, 0, 0, 'XYZ');
  switch (value) {
    case 1:
      base.set(0, 0, 0);
      break;
    case 6:
      base.set(Math.PI, 0, 0);
      break;
    case 2:
      base.set(0, 0, Math.PI / 2);
      break;
    case 5:
      base.set(0, 0, -Math.PI / 2);
      break;
    case 3:
      base.set(-Math.PI / 2, 0, 0);
      break;
    case 4:
    default:
      base.set(Math.PI / 2, 0, 0);
      break;
  }
  const qBase = new THREE.Quaternion().setFromEuler(base);
  const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  return qYaw.multiply(qBase);
}

function createPipTexture(color: CupDieColor, value: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const palette = DIE_HEX[color];

  ctx.clearRect(0, 0, size, size);
  const pad = 18;
  const radius = 44;
  ctx.beginPath();
  ctx.roundRect(pad, pad, size - pad * 2, size - pad * 2, radius);
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, palette.face);
  grad.addColorStop(1, palette.body);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.stroke();

  ctx.beginPath();
  ctx.roundRect(pad + 12, pad + 10, size - pad * 2 - 24, size * 0.26, 26);
  const sheen = ctx.createLinearGradient(0, pad, 0, size * 0.34);
  sheen.addColorStop(0, 'rgba(255,255,255,0.32)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fill();

  const pips = PIP_COORDS[value] ?? PIP_COORDS[1];
  const r = size * 0.088;
  pips.forEach(([nx, ny]) => {
    const px = nx * size;
    const py = ny * size;
    ctx.beginPath();
    ctx.arc(px + 2, py + 3, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fillStyle = palette.pip;
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createLeatherTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#5A3420');
  grad.addColorStop(0.5, '#4A2817');
  grad.addColorStop(1, '#3A1E10');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 3000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,220,185,0.04)' : 'rgba(0,0,0,0.12)';
    ctx.beginPath();
    ctx.arc(x, y, 1 + Math.random() * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(218, 178, 120, 0.5)';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(size * 0.25, 0);
  ctx.lineTo(size * 0.25, size);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createWoodTableTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3B281B';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 2) {
    const shade = 44 + Math.floor(Math.sin(y * 0.08) * 9);
    ctx.fillStyle = `rgb(${shade + 20}, ${shade + 2}, ${Math.max(12, shade - 10)})`;
    ctx.fillRect(0, y, size, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function isSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (!dbg) return false;
    const renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|Software/i.test(renderer);
  } catch {
    return false;
  }
}

interface DieRig {
  id: number;
  group: THREE.Group;
  ring: THREE.Mesh;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startQuat: THREE.Quaternion;
  endQuat: THREE.Quaternion;
  spinAxis: THREE.Vector3;
  spinTurns: number;
}

const ACTIVE_SLOTS: [number, number][] = [
  [-0.55, 0.25],
  [0.52, 0.05],
  [1.52, 0.35],
  [-0.18, 1.32],
  [0.88, 1.2],
  [1.82, 1.42],
];

const CUP_REST_POS = new THREE.Vector3(-2.15, 0, -0.55);

export function DiceCup3D({
  dice,
  diceKey = 'default',
  rollTrigger,
  selectedDieId,
  hintedDieId,
  canSelectDice,
  canRoll = false,
  animationSpeed,
  reducedMotion,
  onSelectDie,
  onRoll,
  onRollAnimationComplete,
}: DiceCup3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);

  const propsRef = useRef({
    dice,
    selectedDieId,
    hintedDieId,
    canSelectDice,
    canRoll,
    animationSpeed,
    reducedMotion,
    onSelectDie,
    onRoll,
    onRollAnimationComplete,
  });
  propsRef.current = {
    dice,
    selectedDieId,
    hintedDieId,
    canSelectDice,
    canRoll,
    animationSpeed,
    reducedMotion,
    onSelectDie,
    onRoll,
    onRollAnimationComplete,
  };

  const animRef = useRef({
    active: false,
    elapsed: 0,
    duration: 1.7,
    lastTrigger: 0,
    completedNotified: true,
  });

  const skipRef = useRef<() => void>(() => {});
  const diceRigsRef = useRef<DieRig[]>([]);

  useEffect(() => {
    if (rollTrigger === 0 || rollTrigger === animRef.current.lastTrigger) return;
    animRef.current.lastTrigger = rollTrigger;

    const { animationSpeed: speed, reducedMotion: rm, onRollAnimationComplete: onDone } = propsRef.current;
    if (webglFailed || speed === 'instant' || rm) {
      diceRigsRef.current.forEach((rig, idx) => {
        const ds = propsRef.current.dice.find((d) => d.id === rig.id);
        if (!ds) return;
        const slot = ACTIVE_SLOTS[idx % ACTIVE_SLOTS.length];
        rig.group.position.set(slot[0], 0.41, slot[1]);
        rig.group.quaternion.copy(getTargetQuaternionForValue(ds.value, (idx - 2.5) * 0.14));
      });
      setIsAnimating(false);
      onDone();
      return;
    }

    animRef.current.active = true;
    animRef.current.elapsed = 0;
    animRef.current.duration = speed === 'fast' ? 0.85 : 1.75;
    animRef.current.completedNotified = false;
    setIsAnimating(true);

    diceRigsRef.current.forEach((rig, idx) => {
      const ds = propsRef.current.dice.find((d) => d.id === rig.id);
      if (!ds) return;
      const slot = ACTIVE_SLOTS[idx % ACTIVE_SLOTS.length];
      rig.startPos.set(-1.3 + idx * 0.08, 1.35 + (idx % 3) * 0.18, -0.35 + (idx % 2) * 0.15);
      rig.endPos.set(
        slot[0] + (Math.random() - 0.5) * 0.14,
        0.41,
        slot[1] + (Math.random() - 0.5) * 0.14,
      );
      rig.startQuat.setFromEuler(
        new THREE.Euler(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI),
      );
      rig.endQuat.copy(getTargetQuaternionForValue(ds.value, (Math.random() - 0.5) * 0.4));
      rig.spinAxis.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      rig.spinTurns = 2.4 + Math.random() * 2.1;
    });
  }, [rollTrigger, webglFailed]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      setWebglFailed(true);
      return;
    }

    const gl = renderer.getContext();
    const isSoft = isSoftwareWebGL(gl);
    renderer.setPixelRatio(isSoft ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoft;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(260, container.clientWidth);
    const height = Math.max(260, container.clientHeight);
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#211914');

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);
    camera.position.set(0.25, 6.2, 6.2);
    camera.lookAt(0.15, 0.3, 0.35);

    scene.add(new THREE.HemisphereLight('#FFF5E6', '#2A1D15', 0.9));
    const keyLight = new THREE.DirectionalLight('#FFEED4', 2.0);
    keyLight.position.set(4.5, 8.5, 4.5);
    keyLight.castShadow = !isSoft;
    if (!isSoft) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -5;
      keyLight.shadow.camera.right = 5;
      keyLight.shadow.camera.top = 5;
      keyLight.shadow.camera.bottom = -5;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#C2D6FF', 0.7);
    rimLight.position.set(-5, 4, -4);
    scene.add(rimLight);

    const textures: THREE.Texture[] = [];
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];

    // Walnut table
    const woodTex = createWoodTableTexture();
    textures.push(woodTex);
    const tableGeo = new THREE.PlaneGeometry(18, 14);
    const tableMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.74, metalness: 0.05 });
    const table = new THREE.Mesh(tableGeo, tableMat);
    table.rotation.x = -Math.PI / 2;
    table.receiveShadow = true;
    scene.add(table);
    geometries.push(tableGeo);
    materials.push(tableMat);

    // Emerald felt inlay mat with brushed brass rim
    const feltGeo = new THREE.CircleGeometry(2.75, 48);
    const feltMat = new THREE.MeshStandardMaterial({ color: '#173C2E', roughness: 0.94 });
    const felt = new THREE.Mesh(feltGeo, feltMat);
    felt.rotation.x = -Math.PI / 2;
    felt.position.set(0.65, 0.006, 0.72);
    felt.receiveShadow = true;
    scene.add(felt);
    const feltRimGeo = new THREE.RingGeometry(2.72, 2.86, 48);
    const feltRimMat = new THREE.MeshStandardMaterial({ color: '#C8A35A', roughness: 0.4, metalness: 0.65 });
    const feltRim = new THREE.Mesh(feltRimGeo, feltRimMat);
    feltRim.rotation.x = -Math.PI / 2;
    feltRim.position.set(0.65, 0.01, 0.72);
    scene.add(feltRim);
    geometries.push(feltGeo, feltRimGeo);
    materials.push(feltMat, feltRimMat);

    // Leather Dice Cup
    const cupGroup = new THREE.Group();
    cupGroup.position.copy(CUP_REST_POS);
    const leatherTex = createLeatherTexture();
    textures.push(leatherTex);
    const cupPoints = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.68, 0),
      new THREE.Vector2(0.76, 0.14),
      new THREE.Vector2(0.95, 1.95),
      new THREE.Vector2(0.99, 2.08),
      new THREE.Vector2(0.89, 2.08),
      new THREE.Vector2(0.71, 0.2),
      new THREE.Vector2(0.01, 0.2),
    ];
    const cupGeo = new THREE.LatheGeometry(cupPoints, 40);
    const cupMat = new THREE.MeshStandardMaterial({ map: leatherTex, roughness: 0.6, metalness: 0.08 });
    const cupBody = new THREE.Mesh(cupGeo, cupMat);
    cupBody.castShadow = true;
    cupBody.receiveShadow = true;
    cupGroup.add(cupBody);
    const innerGeo = new THREE.CylinderGeometry(0.88, 0.68, 1.85, 32, 1, true);
    const innerMat = new THREE.MeshStandardMaterial({ color: '#171C19', roughness: 0.96, side: THREE.BackSide });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    innerMesh.position.y = 1.12;
    cupGroup.add(innerMesh);
    const collarGeo = new THREE.TorusGeometry(0.95, 0.045, 14, 48);
    const collarMat = new THREE.MeshStandardMaterial({ color: '#C7A156', roughness: 0.35, metalness: 0.72 });
    const collar = new THREE.Mesh(collarGeo, collarMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 2.05;
    cupGroup.add(collar);
    scene.add(cupGroup);
    geometries.push(cupGeo, innerGeo, collarGeo);
    materials.push(cupMat, innerMat, collarMat);

    // 6 Rounded Colored Dice (silver, yellow, blue, green, pink, white)
    const dieBodyGeo = new RoundedBoxGeometry(0.76, 0.76, 0.76, 4, 0.12);
    const facePlaneGeo = new THREE.PlaneGeometry(0.68, 0.68);
    const ringGeo = new THREE.RingGeometry(0.5, 0.62, 32);
    geometries.push(dieBodyGeo, facePlaneGeo, ringGeo);

    const faceDefs: { value: number; pos: [number, number, number]; rot: [number, number, number] }[] = [
      { value: 1, pos: [0, 0.383, 0], rot: [-Math.PI / 2, 0, 0] },
      { value: 6, pos: [0, -0.383, 0], rot: [Math.PI / 2, 0, 0] },
      { value: 2, pos: [0.383, 0, 0], rot: [0, Math.PI / 2, 0] },
      { value: 5, pos: [-0.383, 0, 0], rot: [0, -Math.PI / 2, 0] },
      { value: 3, pos: [0, 0, 0.383], rot: [0, 0, 0] },
      { value: 4, pos: [0, 0, -0.383], rot: [0, Math.PI, 0] },
    ];

    const rigs: DieRig[] = [];
    const pickables: THREE.Object3D[] = [];

    propsRef.current.dice.slice(0, 6).forEach((d, idx) => {
      const palette = DIE_HEX[d.color];
      const group = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: palette.body,
        roughness: palette.rough,
        metalness: palette.metal,
      });
      materials.push(bodyMat);
      const bodyMesh = new THREE.Mesh(dieBodyGeo, bodyMat);
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      bodyMesh.userData.dieId = d.id;
      group.add(bodyMesh);
      pickables.push(bodyMesh);

      faceDefs.forEach((f) => {
        const tex = createPipTexture(d.color, f.value);
        textures.push(tex);
        const fMat = new THREE.MeshStandardMaterial({
          map: tex,
          transparent: true,
          roughness: palette.rough,
          metalness: palette.metal * 0.5,
        });
        materials.push(fMat);
        const fMesh = new THREE.Mesh(facePlaneGeo, fMat);
        fMesh.position.set(f.pos[0], f.pos[1], f.pos[2]);
        fMesh.rotation.set(f.rot[0], f.rot[1], f.rot[2]);
        fMesh.userData.dieId = d.id;
        group.add(fMesh);
        pickables.push(fMesh);
      });

      const ringMat = new THREE.MeshBasicMaterial({
        color: '#F59E0B',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      });
      materials.push(ringMat);
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.025;
      scene.add(ring);

      const slot = ACTIVE_SLOTS[idx % ACTIVE_SLOTS.length];
      group.position.set(slot[0], 0.41, slot[1]);
      group.quaternion.copy(getTargetQuaternionForValue(d.value, (idx - 2.5) * 0.14));
      scene.add(group);

      rigs.push({
        id: d.id,
        group,
        ring,
        startPos: group.position.clone(),
        endPos: group.position.clone(),
        startQuat: group.quaternion.clone(),
        endQuat: group.quaternion.clone(),
        spinAxis: new THREE.Vector3(1, 0.4, 0.2).normalize(),
        spinTurns: 3,
      });
    });

    diceRigsRef.current = rigs;

    const rollTargets: THREE.Object3D[] = [felt, feltRim, table, cupBody];
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const handlePointerDown = (ev: PointerEvent) => {
      if (animRef.current.active) return;
      const p = propsRef.current;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      if (p.canSelectDice) {
        const hits = raycaster.intersectObjects(pickables, false);
        if (hits.length > 0) {
          const dieId = hits[0].object.userData.dieId as number | undefined;
          if (dieId !== undefined) {
            p.onSelectDie(dieId);
            return;
          }
        }
      }
      if (p.canRoll && p.onRoll) {
        const matHits = raycaster.intersectObjects(rollTargets, false);
        if (matHits.length > 0) {
          p.onRoll();
        }
      }
    };

    const handlePointerMove = (ev: PointerEvent) => {
      if (animRef.current.active) {
        renderer.domElement.style.cursor = 'default';
        return;
      }
      const p = propsRef.current;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      if (p.canSelectDice && raycaster.intersectObjects(pickables, false).length > 0) {
        renderer.domElement.style.cursor = 'pointer';
        return;
      }
      if (p.canRoll && p.onRoll && raycaster.intersectObjects(rollTargets, false).length > 0) {
        renderer.domElement.style.cursor = 'pointer';
        return;
      }
      renderer.domElement.style.cursor = 'default';
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);

    skipRef.current = () => {
      if (!animRef.current.active) return;
      animRef.current.elapsed = animRef.current.duration;
    };

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(240, container.clientWidth);
      const h = Math.max(240, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    const clock = new THREE.Clock();
    const spinQuat = new THREE.Quaternion();
    let rafId = 0;

    const tick = () => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, clock.getDelta());
      const tNow = clock.getElapsedTime();
      const p = propsRef.current;
      const anim = animRef.current;

      if (anim.active) {
        anim.elapsed += dt;
        const u = Math.min(1, anim.elapsed / anim.duration);
        if (u < 0.14) {
          const s = u / 0.14;
          cupGroup.position.set(CUP_REST_POS.x + s * 0.25, s * 1.15, CUP_REST_POS.z);
          cupGroup.rotation.set(0, 0, -s * 0.12);
        } else if (u < 0.44) {
          const s = (u - 0.14) / 0.3;
          const shake = Math.sin(s * Math.PI * 10) * 0.26;
          cupGroup.position.set(
            CUP_REST_POS.x + 0.25 + shake * 0.4,
            1.15 + Math.abs(Math.sin(s * Math.PI * 5)) * 0.22,
            CUP_REST_POS.z,
          );
          cupGroup.rotation.set(shake * 0.4, 0, -0.15 + shake * 0.5);
        } else if (u < 0.64) {
          const s = (u - 0.44) / 0.2;
          const ease = s * s * (3 - 2 * s);
          cupGroup.position.set(
            CUP_REST_POS.x + 0.25 + ease * 0.7,
            1.15 + ease * 0.55,
            CUP_REST_POS.z + ease * 0.2,
          );
          cupGroup.rotation.set(ease * 0.18, 0, -0.15 - ease * 1.8);
        } else if (u < 0.8) {
          const s = (u - 0.64) / 0.16;
          cupGroup.position.set(CUP_REST_POS.x + 0.95 + Math.sin(s * Math.PI * 4) * 0.08, 1.7, CUP_REST_POS.z + 0.2);
          cupGroup.rotation.set(0.18, 0, -1.95);
        } else {
          const s = (u - 0.8) / 0.2;
          const ease = s * s * (3 - 2 * s);
          cupGroup.position.lerpVectors(new THREE.Vector3(CUP_REST_POS.x + 0.95, 1.7, CUP_REST_POS.z + 0.2), CUP_REST_POS, ease);
          cupGroup.rotation.set(0.18 * (1 - ease), 0, -1.95 * (1 - ease));
        }

        rigs.forEach((rig) => {
          const ds = p.dice.find((d) => d.id === rig.id);
          if (!ds || ds.location !== 'active') {
            rig.group.visible = false;
            rig.ring.visible = false;
            return;
          }
          if (u < 0.5) {
            rig.group.visible = false;
            rig.ring.visible = false;
          } else {
            rig.group.visible = true;
            const du = Math.min(1, (u - 0.5) / 0.5);
            const easeOut = 1 - Math.pow(1 - du, 3);
            rig.group.position.lerpVectors(rig.startPos, rig.endPos, easeOut);
            const bounce = Math.abs(Math.sin(du * Math.PI * 2.5)) * (1 - du) * 1.1;
            rig.group.position.y = Math.max(0.41, rig.group.position.y + bounce);
            spinQuat.setFromAxisAngle(rig.spinAxis, (1 - easeOut) * Math.PI * 2 * rig.spinTurns);
            rig.group.quaternion.slerpQuaternions(rig.startQuat, rig.endQuat, easeOut);
            if (du < 0.96) rig.group.quaternion.premultiply(spinQuat);
            else rig.group.quaternion.copy(rig.endQuat);
          }
        });

        if (u >= 1 && !anim.completedNotified) {
          anim.active = false;
          anim.completedNotified = true;
          cupGroup.position.copy(CUP_REST_POS);
          cupGroup.rotation.set(0, 0, 0);
          setIsAnimating(false);
          p.onRollAnimationComplete();
        }
      } else {
        cupGroup.position.copy(CUP_REST_POS);
        cupGroup.rotation.set(0, 0, 0);

        rigs.forEach((rig, idx) => {
          const ds = p.dice.find((d) => d.id === rig.id);
          if (!ds || ds.location !== 'active') {
            rig.group.visible = false;
            rig.ring.visible = false;
            return;
          }
          rig.group.visible = true;
          const isSelected = p.selectedDieId === ds.id;
          const isHinted = p.hintedDieId === ds.id;
          const targetY = isSelected ? 0.68 + Math.sin(tNow * 4) * 0.03 : 0.41;
          rig.group.position.y += (targetY - rig.group.position.y) * Math.min(1, dt * 10);
          const desired = getTargetQuaternionForValue(ds.value, (idx - 2.5) * 0.1);
          rig.group.quaternion.slerp(desired, Math.min(1, dt * 10));

          const slot = ACTIVE_SLOTS[idx % ACTIVE_SLOTS.length];
          if (Math.hypot(rig.group.position.x - slot[0], rig.group.position.z - slot[1]) > 1.2) {
            rig.group.position.x = slot[0];
            rig.group.position.z = slot[1];
          }
          rig.ring.position.set(rig.group.position.x, 0.025, rig.group.position.z);
          const rm = rig.ring.material as THREE.MeshBasicMaterial;
          if (isSelected) {
            rig.ring.visible = true;
            rm.color.set('#F59E0B');
            rm.opacity = 0.92;
          } else if (isHinted) {
            rig.ring.visible = true;
            rm.color.set('#34D399');
            rm.opacity = 0.55 + Math.sin(tNow * 4.5) * 0.25;
          } else {
            rig.ring.visible = false;
          }
        });
      }

      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      envTex.dispose();
      pmrem.dispose();
      textures.forEach((t) => t.dispose());
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      renderer.dispose();
    };
  }, [diceKey]);

  if (webglFailed) {
    const activeDice = dice.filter((d) => d.location === 'active');
    return (
      <div
        onClick={() => {
          if (canRoll && onRoll) onRoll();
        }}
        className={`rounded-2xl bg-[#2C1F17] border border-[#5B402D] p-5 min-h-[240px] flex flex-col items-center justify-center gap-4 ${
          canRoll && onRoll ? 'cursor-pointer hover:border-amber-400/60' : ''
        }`}
      >
        <div className="text-xs font-medium text-[#D6C3A5] uppercase tracking-wider">2D Tafelweergave</div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {activeDice.map((d) => {
            const pal = DIE_HEX[d.color];
            return (
              <button
                key={d.id}
                type="button"
                disabled={!canSelectDice}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectDie(d.id);
                }}
                aria-label={`${CUP_COLOR_LABELS[d.color]} ${d.value}`}
                className={`w-14 h-14 rounded-xl font-mono text-2xl font-bold shadow-lg border-2 cursor-pointer ${
                  selectedDieId === d.id ? '-translate-y-1 ring-2 ring-amber-400 border-amber-300' : 'border-white/25'
                }`}
                style={{ backgroundColor: pal.face, color: pal.pip }}
              >
                {d.value}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="relative rounded-2xl overflow-hidden bg-[#211914] border border-[#543D2D] shadow-lg min-h-[260px] sm:min-h-[300px]">
      <div ref={containerRef} className="w-full h-[260px] sm:h-[300px]" />
      {isAnimating && (
        <button
          type="button"
          onClick={() => skipRef.current()}
          className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/65 hover:bg-black/80 text-white text-xs font-medium backdrop-blur-sm border border-white/15 cursor-pointer"
        >
          <FastForward className="w-3.5 h-3.5" />
          Overslaan
        </button>
      )}
    </div>
  );
}
