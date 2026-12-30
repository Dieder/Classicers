import * as THREE from 'three';
import type { CarLivery } from '../types';

export interface PolePositionCarHandle {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Mesh[];
  exhaustGlows: THREE.MeshStandardMaterial[];
  shadowPlane: THREE.Mesh;
  dispose: () => void;
}

function createNumberRoundelTexture(num: number, stripeHex: string, bodyHex: string, maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bodyHex;
  ctx.fillRect(0, 0, size, size);

  // Center racing stripe
  ctx.fillStyle = stripeHex;
  ctx.fillRect(size * 0.4, 0, size * 0.2, size);

  // Crisp white roundel
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.34, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#111827';
  ctx.stroke();

  // Race number
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 124px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(num), size / 2, size / 2 + 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, 'rgba(0,0,0,0.58)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let sharedShadowTex: THREE.CanvasTexture | null = null;

/**
 * Builds a bespoke 1960s Grand Prix / Pole Position open-wheel Formula car
 * assembled from 14+ distinct sculpted PBR sub-components with grounded bottom-center pivot.
 */
export function buildPolePositionCar(
  livery: CarLivery,
  castShadow: boolean,
  maxAnisotropy = 4,
): PolePositionCarHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const trackDispose = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  // Materials with strong roughness & metalness contrast
  const paintMat = trackDispose(
    new THREE.MeshPhysicalMaterial({
      color: livery.bodyHex,
      metalness: 0.42,
      roughness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    }),
  );

  const stripeMat = trackDispose(
    new THREE.MeshPhysicalMaterial({
      color: livery.stripeHex,
      metalness: 0.15,
      roughness: 0.32,
      clearcoat: 0.75,
      clearcoatRoughness: 0.15,
    }),
  );

  const chromeMat = trackDispose(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.94,
      roughness: 0.16,
    }),
  );

  const darkMetalMat = trackDispose(
    new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      metalness: 0.75,
      roughness: 0.45,
    }),
  );

  const rubberMat = trackDispose(
    new THREE.MeshStandardMaterial({
      color: 0x18181b,
      metalness: 0.05,
      roughness: 0.88,
    }),
  );

  const leatherMat = trackDispose(
    new THREE.MeshStandardMaterial({
      color: 0x451a03,
      metalness: 0.05,
      roughness: 0.78,
    }),
  );

  const roundelTex = trackDispose(
    createNumberRoundelTexture(livery.number, livery.stripeHex, livery.bodyHex, maxAnisotropy),
  );
  const roundelMat = trackDispose(
    new THREE.MeshStandardMaterial({
      map: roundelTex,
      roughness: 0.28,
      metalness: 0.2,
    }),
  );

  const helmMat = trackDispose(
    new THREE.MeshPhysicalMaterial({
      color: livery.helmetHex,
      roughness: 0.18,
      metalness: 0.1,
      clearcoat: 1.0,
    }),
  );

  const visorMat = trackDispose(
    new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.05,
      metalness: 0.9,
      clearcoat: 1.0,
    }),
  );

  // Forward axis = +Z in local space
  const chassisY = 0.38;

  // 1. Sculpted cigar-shaped fuselage (LatheGeometry rotated onto Z)
  const hullProfile = [
    new THREE.Vector2(0.02, -1.62), // tail cone tip
    new THREE.Vector2(0.28, -1.45),
    new THREE.Vector2(0.42, -0.95),
    new THREE.Vector2(0.46, -0.2), // engine bay / cockpit shoulder
    new THREE.Vector2(0.44, 0.5),
    new THREE.Vector2(0.32, 1.15),
    new THREE.Vector2(0.18, 1.62), // tapered nosecone
    new THREE.Vector2(0.06, 1.72),
  ];
  const hullGeo = trackDispose(new THREE.LatheGeometry(hullProfile, 22));
  hullGeo.rotateX(Math.PI / 2);
  hullGeo.scale(1.06, 0.68, 1.0);
  const hull = new THREE.Mesh(hullGeo, paintMat);
  hull.position.set(0, chassisY, 0);
  hull.castShadow = castShadow;
  hull.receiveShadow = true;
  bodyGroup.add(hull);

  // 2. Center racing stripe dorsal band
  const stripeGeo = trackDispose(new THREE.BoxGeometry(0.16, 0.1, 2.55));
  const stripe = new THREE.Mesh(stripeGeo, stripeMat);
  stripe.position.set(0, chassisY + 0.285, -0.05);
  stripe.scale.set(1, 0.6, 1);
  stripe.castShadow = castShadow;
  bodyGroup.add(stripe);

  // 3. Nose radiator chrome ring + dark mesh intake
  const intakeRingGeo = trackDispose(new THREE.TorusGeometry(0.15, 0.032, 10, 20));
  const intakeRing = new THREE.Mesh(intakeRingGeo, chromeMat);
  intakeRing.position.set(0, chassisY - 0.02, 1.66);
  intakeRing.scale.set(1.25, 0.78, 1);
  bodyGroup.add(intakeRing);

  const intakeCoreGeo = trackDispose(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 16));
  intakeCoreGeo.rotateX(Math.PI / 2);
  const intakeCore = new THREE.Mesh(intakeCoreGeo, darkMetalMat);
  intakeCore.position.set(0, chassisY - 0.02, 1.62);
  intakeCore.scale.set(1.2, 0.74, 1);
  bodyGroup.add(intakeCore);

  // 4. Nose number roundel plate
  const plateGeo = trackDispose(new THREE.CylinderGeometry(0.24, 0.24, 0.02, 20));
  const nosePlate = new THREE.Mesh(plateGeo, roundelMat);
  nosePlate.position.set(0, chassisY + 0.255, 0.94);
  nosePlate.rotation.x = 0.22;
  bodyGroup.add(nosePlate);

  // 5. Rear engine cover hump & twin side cooling intakes
  const humpGeo = trackDispose(new THREE.BoxGeometry(0.54, 0.24, 0.92));
  const hump = new THREE.Mesh(humpGeo, paintMat);
  hump.position.set(0, chassisY + 0.2, -0.78);
  hump.castShadow = castShadow;
  bodyGroup.add(hump);

  // 6. Recessed cockpit tub + leather headrest
  const tubGeo = trackDispose(new THREE.CylinderGeometry(0.26, 0.22, 0.22, 18));
  tubGeo.scale(1.05, 1, 1.55);
  const tub = new THREE.Mesh(tubGeo, darkMetalMat);
  tub.position.set(0, chassisY + 0.16, -0.1);
  bodyGroup.add(tub);

  const seatGeo = trackDispose(new THREE.BoxGeometry(0.32, 0.24, 0.14));
  const seat = new THREE.Mesh(seatGeo, leatherMat);
  seat.position.set(0, chassisY + 0.34, -0.36);
  seat.rotation.x = -0.25;
  bodyGroup.add(seat);

  // 7. Wrap-around vintage windshield
  const glassGeo = trackDispose(
    new THREE.CylinderGeometry(0.27, 0.3, 0.18, 16, 1, true, -Math.PI * 0.45, Math.PI * 0.9),
  );
  const glassMat = trackDispose(
    new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    }),
  );
  const windshield = new THREE.Mesh(glassGeo, glassMat);
  windshield.position.set(0, chassisY + 0.34, 0.18);
  windshield.rotation.x = -0.35;
  bodyGroup.add(windshield);

  // 8. Chrome roll hoop behind driver
  const hoopGeo = trackDispose(new THREE.TorusGeometry(0.19, 0.03, 10, 18, Math.PI));
  const hoop = new THREE.Mesh(hoopGeo, chromeMat);
  hoop.position.set(0, chassisY + 0.34, -0.44);
  hoop.castShadow = castShadow;
  bodyGroup.add(hoop);

  // 9. Driver helmet + tinted visor + goggles rim
  const helmetGeo = trackDispose(new THREE.SphereGeometry(0.16, 16, 14));
  const helmet = new THREE.Mesh(helmetGeo, helmMat);
  helmet.position.set(0, chassisY + 0.48, -0.14);
  helmet.castShadow = castShadow;
  bodyGroup.add(helmet);

  const visorGeo = trackDispose(new THREE.SphereGeometry(0.164, 14, 10, -Math.PI * 0.35, Math.PI * 0.7, 0.9, 0.48));
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.set(0, chassisY + 0.48, -0.12);
  bodyGroup.add(visor);

  // 10. Low rear stabilizer wing (Pole Position inspired classic tail blade)
  const wingMat = paintMat;
  const wingGeo = trackDispose(new THREE.BoxGeometry(1.18, 0.06, 0.28));
  const wing = new THREE.Mesh(wingGeo, wingMat);
  wing.position.set(0, chassisY + 0.48, -1.36);
  wing.rotation.x = -0.12;
  wing.castShadow = castShadow;
  bodyGroup.add(wing);

  const pylonGeo = trackDispose(new THREE.BoxGeometry(0.05, 0.32, 0.22));
  for (const sx of [-0.26, 0.26]) {
    const pylon = new THREE.Mesh(pylonGeo, darkMetalMat);
    pylon.position.set(sx, chassisY + 0.32, -1.32);
    bodyGroup.add(pylon);
  }
  const endplateGeo = trackDispose(new THREE.BoxGeometry(0.035, 0.22, 0.34));
  for (const sx of [-0.59, 0.59]) {
    const ep = new THREE.Mesh(endplateGeo, stripeMat);
    ep.position.set(sx, chassisY + 0.49, -1.36);
    bodyGroup.add(ep);
  }

  // 11. Front wing trim (Pole Position retro look)
  const fWingGeo = trackDispose(new THREE.BoxGeometry(1.16, 0.05, 0.22));
  const fWing = new THREE.Mesh(fWingGeo, stripeMat);
  fWing.position.set(0, chassisY - 0.14, 1.48);
  fWing.castShadow = castShadow;
  bodyGroup.add(fWing);

  // 12. Twin side chrome exhaust pipes + glowing Heat ember tips
  const exhaustGlows: THREE.MeshStandardMaterial[] = [];
  const pipeGeo = trackDispose(new THREE.CylinderGeometry(0.055, 0.06, 1.55, 10));
  pipeGeo.rotateX(Math.PI / 2);
  const tipGeo = trackDispose(new THREE.CylinderGeometry(0.048, 0.048, 0.06, 10));
  tipGeo.rotateX(Math.PI / 2);

  for (const side of [-1, 1]) {
    const pipe = new THREE.Mesh(pipeGeo, chromeMat);
    pipe.position.set(side * 0.44, chassisY - 0.04, -0.78);
    bodyGroup.add(pipe);

    const glowMat = trackDispose(
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        emissive: 0xff5a1f,
        emissiveIntensity: 0.2,
        roughness: 0.3,
        metalness: 0.8,
      }),
    );
    exhaustGlows.push(glowMat);
    const tip = new THREE.Mesh(tipGeo, glowMat);
    tip.position.set(side * 0.44, chassisY - 0.04, -1.56);
    bodyGroup.add(tip);
  }

  // 13. Exposed steel suspension wishbone struts
  const armGeo = trackDispose(new THREE.CylinderGeometry(0.024, 0.024, 0.72, 6));
  armGeo.rotateZ(Math.PI / 2);
  for (const [zPos, yOff] of [
    [1.06, -0.02],
    [1.06, -0.14],
    [-1.02, -0.02],
    [-1.02, -0.14],
  ]) {
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(armGeo, darkMetalMat);
      arm.position.set(side * 0.48, chassisY + yOff, zPos);
      bodyGroup.add(arm);
    }
  }

  // 14. Four open-wheel vintage grooved tires (wider rear slicks!) + alloy rims
  const wheels: THREE.Mesh[] = [];
  const fTireGeo = trackDispose(new THREE.CylinderGeometry(0.32, 0.32, 0.28, 20));
  fTireGeo.rotateZ(Math.PI / 2);
  const rTireGeo = trackDispose(new THREE.CylinderGeometry(0.37, 0.37, 0.42, 22));
  rTireGeo.rotateZ(Math.PI / 2);
  const fRimGeo = trackDispose(new THREE.CylinderGeometry(0.17, 0.17, 0.3, 14));
  fRimGeo.rotateZ(Math.PI / 2);
  const rRimGeo = trackDispose(new THREE.CylinderGeometry(0.2, 0.2, 0.44, 14));
  rRimGeo.rotateZ(Math.PI / 2);
  const nutGeo = trackDispose(new THREE.CylinderGeometry(0.045, 0.045, 0.48, 8));
  nutGeo.rotateZ(Math.PI / 2);

  const wheelDefs = [
    { x: -0.78, y: 0.32, z: 1.06, rear: false },
    { x: 0.78, y: 0.32, z: 1.06, rear: false },
    { x: -0.86, y: 0.37, z: -1.02, rear: true },
    { x: 0.86, y: 0.37, z: -1.02, rear: true },
  ];

  for (const w of wheelDefs) {
    const tire = new THREE.Mesh(w.rear ? rTireGeo : fTireGeo, rubberMat);
    tire.position.set(w.x, w.y, w.z);
    tire.castShadow = castShadow;
    tire.receiveShadow = true;

    const rim = new THREE.Mesh(w.rear ? rRimGeo : fRimGeo, chromeMat);
    tire.add(rim);

    const spinner = new THREE.Mesh(nutGeo, paintMat);
    spinner.scale.set(w.rear ? 1.0 : 0.7, 1, 1);
    tire.add(spinner);

    group.add(tire);
    wheels.push(tire);
  }

  // Contact shadow grounding plane directly under the car
  if (!sharedShadowTex) {
    sharedShadowTex = createContactShadowTexture();
  }
  const shadowGeo = trackDispose(new THREE.PlaneGeometry(2.5, 4.0));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = trackDispose(
    new THREE.MeshBasicMaterial({
      map: sharedShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    }),
  );
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.position.y = 0.03;
  group.add(shadowPlane);

  return {
    group,
    bodyGroup,
    wheels,
    exhaustGlows,
    shadowPlane,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
