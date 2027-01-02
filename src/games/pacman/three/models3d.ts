import * as THREE from 'three';
import type { BonusFoodKind, GhostId } from '../types';

export interface MouseRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  earLeft: THREE.Group;
  earRight: THREE.Group;
  tailPivot: THREE.Group;
  tailTip: THREE.Group;
  paws: THREE.Mesh[];
  whiskersLeft: THREE.Group;
  whiskersRight: THREE.Group;
  auraRing: THREE.Mesh;
  starsGroup: THREE.Group;
  furMat: THREE.MeshStandardMaterial;
  shadowMesh: THREE.Mesh;
}

export interface CatRig {
  id: GhostId;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  earLeft: THREE.Group;
  earRight: THREE.Group;
  tailPivot: THREE.Group;
  paws: THREE.Mesh[];
  eyeLeftMat: THREE.MeshStandardMaterial;
  eyeRightMat: THREE.MeshStandardMaterial;
  furMats: THREE.MeshStandardMaterial[];
  originalColors: number[];
  originalEmissives: number[];
  originalEyeColor: number;
  pupilLeft: THREE.Mesh;
  pupilRight: THREE.Mesh;
  shadowMesh: THREE.Mesh;
}

export function createMouseRig(shadowTex: THREE.Texture): MouseRig {
  const root = new THREE.Group();

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  const shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.015;
  root.add(shadowMesh);

  const furMat = new THREE.MeshStandardMaterial({
    color: '#9A928B',
    roughness: 0.78,
    metalness: 0.02,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: '#E7DDD3',
    roughness: 0.82,
    metalness: 0.02,
  });
  const pinkMat = new THREE.MeshStandardMaterial({
    color: '#F497B6',
    roughness: 0.55,
    metalness: 0.04,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: '#12151C',
    roughness: 0.14,
    metalness: 0.15,
  });
  const glintMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
  const whiskerMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.4 });

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Plump rounded cartoon torso (bottom grounded comfortably above paws)
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 14), furMat);
  torso.scale.set(0.95, 0.88, 1.2);
  torso.position.set(0, 0.24, -0.02);
  torso.castShadow = true;
  bodyPivot.add(torso);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), bellyMat);
  belly.scale.set(0.86, 0.8, 1.05);
  belly.position.set(0, 0.2, 0.04);
  bodyPivot.add(belly);

  // Four tiny animated paws
  const pawGeo = new THREE.SphereGeometry(0.068, 10, 8);
  const pawOffsets: Array<[number, number, number]> = [
    [-0.12, 0.06, 0.14],
    [0.12, 0.06, 0.14],
    [-0.13, 0.06, -0.16],
    [0.13, 0.06, -0.16],
  ];
  const paws = pawOffsets.map(([px, py, pz]) => {
    const p = new THREE.Mesh(pawGeo, pinkMat);
    p.scale.set(0.9, 0.65, 1.25);
    p.position.set(px, py, pz);
    p.castShadow = true;
    bodyPivot.add(p);
    return p;
  });

  // Expressive Head rig
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.36, 0.22);
  bodyPivot.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.185, 18, 14), furMat);
  head.scale.set(1.04, 0.94, 1.06);
  head.castShadow = true;
  headPivot.add(head);

  const muzzle = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.19, 14), bellyMat);
  muzzle.rotation.x = Math.PI / 2;
  muzzle.position.set(0, -0.02, 0.18);
  headPivot.add(muzzle);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), pinkMat);
  nose.position.set(0, -0.015, 0.27);
  headPivot.add(nose);

  // Bright curious eyes with catchlight glints
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), eyeMat);
    eye.position.set(side * 0.088, 0.055, 0.135);
    headPivot.add(eye);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), glintMat);
    glint.position.set(side * 0.075, 0.073, 0.172);
    headPivot.add(glint);
  }

  // Big iconic rounded ears
  const makeEar = (side: number) => {
    const ear = new THREE.Group();
    ear.position.set(side * 0.145, 0.135, -0.02);
    ear.rotation.z = side * -0.25;
    ear.rotation.y = side * 0.22;

    const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.036, 18), furMat);
    outer.rotation.x = Math.PI / 2;
    outer.castShadow = true;
    ear.add(outer);

    const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.042, 16), pinkMat);
    inner.rotation.x = Math.PI / 2;
    inner.position.z = 0.008;
    ear.add(inner);

    headPivot.add(ear);
    return ear;
  };
  const earLeft = makeEar(-1);
  const earRight = makeEar(1);

  // Whiskers
  const makeWhiskers = (side: number) => {
    const group = new THREE.Group();
    group.position.set(side * 0.055, -0.02, 0.2);
    const angles = [-0.22, 0, 0.22];
    for (const a of angles) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.003, 0.15, 5), whiskerMat);
      w.rotation.z = Math.PI / 2 + side * a;
      w.position.set(side * 0.075, a * 0.04, 0);
      group.add(w);
    }
    headPivot.add(group);
    return group;
  };
  const whiskersLeft = makeWhiskers(-1);
  const whiskersRight = makeWhiskers(1);

  // Multi-segment flexible swaying tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.18, -0.28);
  bodyPivot.add(tailPivot);

  const tailSeg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.036, 0.26, 8), pinkMat);
  tailSeg1.rotation.x = -Math.PI * 0.42;
  tailSeg1.position.set(0, 0.04, -0.12);
  tailPivot.add(tailSeg1);

  const tailTip = new THREE.Group();
  tailTip.position.set(0, 0.08, -0.24);
  tailPivot.add(tailTip);

  const tailSeg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.025, 0.28, 8), pinkMat);
  tailSeg2.rotation.x = -Math.PI * 0.34;
  tailSeg2.position.set(0, 0.07, -0.11);
  tailTip.add(tailSeg2);

  // Glowing power-mode aura ring
  const auraMat = new THREE.MeshBasicMaterial({
    color: '#A3E635',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const auraRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.48, 28), auraMat);
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.03;
  root.add(auraRing);

  // Cartoon spinning stars shown when caught by a cat
  const starsGroup = new THREE.Group();
  starsGroup.position.y = 0.78;
  starsGroup.visible = false;
  const starGeo = new THREE.OctahedronGeometry(0.065, 0);
  const starMat = new THREE.MeshStandardMaterial({
    color: '#FDE047',
    emissive: '#FACC15',
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const star = new THREE.Mesh(starGeo, starMat);
    star.position.set(Math.cos(a) * 0.28, (i % 2) * 0.06, Math.sin(a) * 0.28);
    starsGroup.add(star);
  }
  root.add(starsGroup);

  return {
    root,
    bodyPivot,
    headPivot,
    earLeft,
    earRight,
    tailPivot,
    tailTip,
    paws,
    whiskersLeft,
    whiskersRight,
    auraRing,
    starsGroup,
    furMat,
    shadowMesh,
  };
}

export function createCatRig(id: GhostId, shadowTex: THREE.Texture): CatRig {
  const root = new THREE.Group();

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.58,
  });
  const shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.05), shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.015;
  root.add(shadowMesh);

  const configs: Record<
    GhostId,
    { base: string; accent: string; innerEar: string; eye: string; scale: number; bodyW: number; sleek: number }
  > = {
    blinky: {
      // Ginger — larger, confident orange tabby hunter
      base: '#EA7A26',
      accent: '#9A3F0D',
      innerEar: '#F4A287',
      eye: '#4ADE80',
      scale: 1.08,
      bodyW: 1.04,
      sleek: 1.08,
    },
    pinky: {
      // Shadow — sleek black stalker with glowing yellow eyes
      base: '#1D2230',
      accent: '#374151',
      innerEar: '#7C6C7D',
      eye: '#FDE047',
      scale: 0.98,
      bodyW: 0.88,
      sleek: 1.18,
    },
    inky: {
      // Snowball — fluffy white rounded trickster with blue eyes
      base: '#F1F5F9',
      accent: '#CBD5E1',
      innerEar: '#F9A8D4',
      eye: '#38BDF8',
      scale: 0.99,
      bodyW: 1.18,
      sleek: 0.96,
    },
    clyde: {
      // Patches — calico ambusher with brown/black/cream patches
      base: '#F5EBDC',
      accent: '#292524',
      innerEar: '#F4A8A8',
      eye: '#A3E635',
      scale: 1.01,
      bodyW: 1.02,
      sleek: 1.02,
    },
  };

  const cfg = configs[id];
  const baseColor = new THREE.Color(cfg.base);
  const accentColor = new THREE.Color(cfg.accent);
  const eyeColor = new THREE.Color(cfg.eye);

  const furMat = new THREE.MeshStandardMaterial({
    color: baseColor.clone(),
    roughness: id === 'pinky' ? 0.45 : 0.78,
    metalness: id === 'pinky' ? 0.1 : 0.02,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor.clone(),
    roughness: 0.72,
    metalness: 0.03,
  });
  const calicoMat =
    id === 'clyde'
      ? new THREE.MeshStandardMaterial({ color: '#B45309', roughness: 0.75 })
      : accentMat;

  const innerEarMat = new THREE.MeshStandardMaterial({
    color: cfg.innerEar,
    roughness: 0.65,
  });
  const eyeLeftMat = new THREE.MeshStandardMaterial({
    color: eyeColor.clone(),
    emissive: eyeColor.clone(),
    emissiveIntensity: 0.65,
    roughness: 0.15,
  });
  const eyeRightMat = eyeLeftMat.clone();
  const pupilMat = new THREE.MeshBasicMaterial({ color: '#0B0F19' });
  const noseMat = new THREE.MeshStandardMaterial({ color: '#F472B6', roughness: 0.4 });

  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(cfg.scale);
  root.add(bodyPivot);

  const furMats: THREE.MeshStandardMaterial[] = [furMat, accentMat];
  if (id === 'clyde') furMats.push(calicoMat);

  // Body
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), furMat);
  torso.scale.set(cfg.bodyW * 0.92, 0.88, cfg.sleek * 1.18);
  torso.position.set(0, 0.28, -0.02);
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Distinct fur markings per cat
  if (id === 'blinky') {
    for (const tz of [-0.12, 0.0, 0.11]) {
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.022, 6, 14, Math.PI * 1.15), accentMat);
      stripe.rotation.z = Math.PI * -0.07;
      stripe.position.set(0, 0.29, tz);
      bodyPivot.add(stripe);
    }
  } else if (id === 'clyde') {
    const patch1 = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), accentMat);
    patch1.scale.set(0.9, 0.65, 1.1);
    patch1.position.set(-0.14, 0.34, 0.02);
    bodyPivot.add(patch1);

    const patch2 = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), calicoMat);
    patch2.scale.set(0.95, 0.6, 1.15);
    patch2.position.set(0.12, 0.32, -0.14);
    bodyPivot.add(patch2);
  } else if (id === 'inky') {
    // Fluffy chest ruff
    const ruff = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), furMat);
    ruff.position.set(0, 0.28, 0.18);
    bodyPivot.add(ruff);
  }

  // Paws
  const pawGeo = new THREE.SphereGeometry(0.068, 10, 8);
  const pawOffsets: Array<[number, number, number]> = [
    [-0.12, 0.065, 0.16],
    [0.12, 0.065, 0.16],
    [-0.13, 0.065, -0.18],
    [0.13, 0.065, -0.18],
  ];
  const paws = pawOffsets.map(([px, py, pz]) => {
    const p = new THREE.Mesh(pawGeo, id === 'clyde' ? calicoMat : furMat);
    p.scale.set(0.92, 0.72, 1.2);
    p.position.set(px, py, pz);
    p.castShadow = true;
    bodyPivot.add(p);
    return p;
  });

  // Head
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.44, 0.2);
  bodyPivot.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 14), furMat);
  head.scale.set(1.06, 0.94, 0.96);
  head.castShadow = true;
  headPivot.add(head);

  if (id === 'clyde') {
    const hPatch = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), accentMat);
    hPatch.position.set(0.1, 0.08, 0.04);
    headPivot.add(hPatch);
  }

  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), id === 'pinky' ? accentMat : furMat);
  snout.scale.set(1.18, 0.72, 0.85);
  snout.position.set(0, -0.055, 0.16);
  headPivot.add(snout);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), noseMat);
  nose.position.set(0, -0.028, 0.22);
  headPivot.add(nose);

  // Expressive glowing eyes (clearly readable in Level 9 & 10 darkness!)
  const eyeGeo = new THREE.SphereGeometry(0.055, 12, 10);
  const eyeL = new THREE.Mesh(eyeGeo, eyeLeftMat);
  eyeL.position.set(-0.085, 0.035, 0.155);
  headPivot.add(eyeL);

  const eyeR = new THREE.Mesh(eyeGeo, eyeRightMat);
  eyeR.position.set(0.085, 0.035, 0.155);
  headPivot.add(eyeR);

  const pupilGeo = new THREE.SphereGeometry(0.026, 8, 8);
  const pupilLeft = new THREE.Mesh(pupilGeo, pupilMat);
  pupilLeft.scale.set(0.62, 1.05, 0.5);
  pupilLeft.position.set(-0.085, 0.038, 0.205);
  headPivot.add(pupilLeft);

  const pupilRight = new THREE.Mesh(pupilGeo, pupilMat);
  pupilRight.scale.set(0.62, 1.05, 0.5);
  pupilRight.position.set(0.085, 0.038, 0.205);
  headPivot.add(pupilRight);

  // Pointed triangular cat ears
  const makeEar = (side: number) => {
    const ear = new THREE.Group();
    ear.position.set(side * 0.135, 0.155, 0.0);
    ear.rotation.z = side * -0.22;

    const outer = new THREE.Mesh(
      new THREE.ConeGeometry(0.085, 0.19, 4),
      id === 'clyde' && side === -1 ? calicoMat : furMat,
    );
    outer.rotation.y = Math.PI / 4;
    outer.castShadow = true;
    ear.add(outer);

    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.125, 4), innerEarMat);
    inner.rotation.y = Math.PI / 4;
    inner.position.set(0, -0.012, 0.026);
    ear.add(inner);

    headPivot.add(ear);
    return ear;
  };
  const earLeft = makeEar(-1);
  const earRight = makeEar(1);

  // Expressive curved tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.25, -0.26);
  bodyPivot.add(tailPivot);

  const tailLen = id === 'pinky' ? 0.52 : 0.42;
  const tailCurve = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.042, tailLen, 8), id === 'clyde' ? accentMat : furMat);
  tailCurve.position.set(0, tailLen * 0.42, -0.1);
  tailCurve.rotation.x = -0.35;
  tailPivot.add(tailCurve);

  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), id === 'clyde' ? calicoMat : accentMat);
  tailTip.position.set(0, tailLen * 0.84, -0.18);
  tailPivot.add(tailTip);

  return {
    id,
    root,
    bodyPivot,
    headPivot,
    earLeft,
    earRight,
    tailPivot,
    paws,
    eyeLeftMat,
    eyeRightMat,
    furMats,
    originalColors: furMats.map((m) => m.color.getHex()),
    originalEmissives: furMats.map((m) => m.emissive.getHex()),
    originalEyeColor: eyeColor.getHex(),
    pupilLeft,
    pupilRight,
    shadowMesh,
  };
}

export function createCheeseWedgeGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.18, -0.11);
  shape.lineTo(0.18, -0.11);
  shape.lineTo(0.02, 0.17);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.022,
    bevelThickness: 0.022,
  });
  geo.center();
  geo.rotateX(-Math.PI * 0.22);
  return geo;
}

export function createSourCandyMesh(glowTex: THREE.Texture): THREE.Group {
  const group = new THREE.Group();

  const coreMat = new THREE.MeshStandardMaterial({
    color: '#A3E635',
    emissive: '#84CC16',
    emissiveIntensity: 1.4,
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.9,
  });
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 16), coreMat);
  orb.name = 'sourOrb';
  group.add(orb);

  // Inner bright swirl core
  const inner = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.13, 1),
    new THREE.MeshBasicMaterial({ color: '#38BDF8' }),
  );
  inner.name = 'sourInner';
  group.add(inner);

  // Glossy candy twist flares
  const wrapMat = new THREE.MeshStandardMaterial({
    color: '#22D3EE',
    emissive: '#06B6D4',
    emissiveIntensity: 0.9,
    roughness: 0.2,
    transparent: true,
    opacity: 0.72,
  });
  for (const side of [-1, 1]) {
    const twist = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.16, 6), wrapMat);
    twist.rotation.z = side * (Math.PI / 2);
    twist.position.x = side * 0.24;
    group.add(twist);
  }

  // Halo sprite for unmistakable visibility
  const spriteMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: '#BEF264',
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const halo = new THREE.Sprite(spriteMat);
  halo.scale.set(1.15, 1.15, 1);
  halo.name = 'sourHalo';
  group.add(halo);

  return group;
}

export function createBonusFoodMesh(kind: BonusFoodKind, isGolden: boolean): THREE.Group {
  const group = new THREE.Group();

  const glowRing = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.36, 20),
    new THREE.MeshBasicMaterial({
      color: isGolden ? '#FDE047' : '#FBBF24',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: isGolden ? 0.85 : 0.45,
      depthWrite: false,
    }),
  );
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = -0.18;
  group.add(glowRing);

  if (kind === 'chocolate') {
    const chocMat = new THREE.MeshStandardMaterial({
      color: isGolden ? '#F59E0B' : '#5C341E',
      emissive: isGolden ? '#B45309' : '#2E1608',
      emissiveIntensity: 0.25,
      roughness: 0.26,
      metalness: 0.22,
    });
    const foilMat = new THREE.MeshStandardMaterial({
      color: '#FBBF24',
      metalness: 0.85,
      roughness: 0.22,
    });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.28), chocMat);
    bar.rotation.x = 0.28;
    bar.castShadow = true;
    group.add(bar);

    for (const sx of [-0.12, 0, 0.12]) {
      for (const sz of [-0.06, 0.06]) {
        const pip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.09), chocMat);
        pip.position.set(sx, 0.07, sz);
        bar.add(pip);
      }
    }

    const wrapper = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.155, 0.295), foilMat);
    wrapper.position.x = -0.12;
    bar.add(wrapper);
  } else if (kind === 'candy') {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: isGolden ? '#FACC15' : '#EC4899',
      emissive: isGolden ? '#CA8A04' : '#9D174D',
      emissiveIntensity: 0.45,
      roughness: 0.2,
      metalness: 0.15,
    });
    const endMat = new THREE.MeshStandardMaterial({
      color: '#C084FC',
      emissive: '#7E22CE',
      emissiveIntensity: 0.35,
      roughness: 0.35,
    });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), bodyMat);
    body.scale.set(1.25, 0.88, 0.92);
    body.castShadow = true;
    group.add(body);
    for (const s of [-1, 1]) {
      const twist = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.16, 6), endMat);
      twist.rotation.z = s * (Math.PI / 2);
      twist.position.x = s * 0.25;
      group.add(twist);
    }
  } else if (kind === 'cookie') {
    const doughMat = new THREE.MeshStandardMaterial({
      color: isGolden ? '#FDE047' : '#D49A56',
      emissive: isGolden ? '#A16207' : '#3E230B',
      emissiveIntensity: isGolden ? 0.4 : 0.12,
      roughness: 0.78,
    });
    const chipMat = new THREE.MeshStandardMaterial({ color: '#3E2111', roughness: 0.32 });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 18), doughMat);
    disc.rotation.x = 0.55;
    disc.castShadow = true;
    group.add(disc);
    const chipCoords = [
      [-0.08, 0.055, -0.06],
      [0.09, 0.055, -0.04],
      [-0.03, 0.055, 0.09],
      [0.1, 0.055, 0.08],
      [-0.12, 0.055, 0.04],
    ];
    for (const [cx, cy, cz] of chipCoords) {
      const chip = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), chipMat);
      chip.position.set(cx, cy, cz);
      disc.add(chip);
    }
  } else {
    // Pair of sculpted peanuts
    const shellMat = new THREE.MeshStandardMaterial({
      color: isGolden ? '#FACC15' : '#C89B5B',
      emissive: isGolden ? '#CA8A04' : '#422B0B',
      emissiveIntensity: isGolden ? 0.55 : 0.14,
      roughness: 0.74,
    });
    const makePeanut = (ox: number, rotZ: number) => {
      const p = new THREE.Group();
      p.position.set(ox, 0, ox * 0.4);
      p.rotation.z = rotZ;
      const a = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), shellMat);
      a.position.y = -0.075;
      p.add(a);
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.098, 12, 10), shellMat);
      b.position.y = 0.075;
      p.add(b);
      return p;
    };
    group.add(makePeanut(-0.1, 0.25));
    group.add(makePeanut(0.1, -0.35));
  }

  return group;
}

export function createPowerUpPickupMesh(): THREE.Group {
  const group = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.24, 0),
    new THREE.MeshStandardMaterial({
      color: '#38BDF8',
      emissive: '#0EA5E9',
      emissiveIntensity: 0.85,
      roughness: 0.18,
      metalness: 0.35,
    }),
  );
  box.name = 'powerGem';
  group.add(box);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.025, 8, 22),
    new THREE.MeshBasicMaterial({ color: '#FDE047' }),
  );
  ring.rotation.x = Math.PI / 2;
  group.add(ring);
  return group;
}
