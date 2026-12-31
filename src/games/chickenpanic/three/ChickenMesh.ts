import * as THREE from 'three';
import { getChickenSkin } from '../data/chickens';
import type { ChickenSkinId, ChickenState } from '../types';

export interface ChickenRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  upperBeak: THREE.Mesh;
  lowerBeak: THREE.Mesh;
  leftPupil: THREE.Mesh;
  rightPupil: THREE.Mesh;
  leftEye: THREE.Mesh;
  rightEye: THREE.Mesh;
  leftFoot: THREE.Group;
  rightFoot: THREE.Group;
  tailGroup: THREE.Group;
  sunglasses: THREE.Group;
  skinAccessories: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  wingMat: THREE.MeshStandardMaterial;
  combMat: THREE.MeshStandardMaterial;
  beakMat: THREE.MeshStandardMaterial;
  feetMat: THREE.MeshStandardMaterial;
  currentSkin: ChickenSkinId;
  applySkin: (skinId: ChickenSkinId) => void;
  updateFromState: (state: ChickenState, time: number) => void;
  dispose: () => void;
}

export function createChickenRig(initialSkin: ChickenSkinId = 'classic'): ChickenRig {
  const skinCfg = getChickenSkin(initialSkin);
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: skinCfg.bodyColor,
    roughness: 0.72,
    metalness: 0.04,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: skinCfg.wingColor,
    roughness: 0.78,
    metalness: 0.05,
  });
  const combMat = new THREE.MeshStandardMaterial({
    color: skinCfg.combColor,
    roughness: 0.45,
    metalness: 0.05,
  });
  const beakMat = new THREE.MeshStandardMaterial({
    color: skinCfg.beakColor,
    roughness: 0.35,
    metalness: 0.08,
  });
  const feetMat = new THREE.MeshStandardMaterial({
    color: skinCfg.feetColor,
    roughness: 0.48,
    metalness: 0.05,
  });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.2,
    metalness: 0.02,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.15,
    metalness: 0.1,
  });

  // 1. Plump oval body
  const bodyGeo = new THREE.SphereGeometry(0.54, 20, 16);
  bodyGeo.scale(1.12, 0.96, 0.92);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = true;
  bodyGroup.add(bodyMesh);

  // 2. Chest puff
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 12), bodyMat);
  chest.position.set(0.32, -0.06, 0);
  bodyGroup.add(chest);

  // 3. Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 14), bodyMat);
  head.position.set(0.36, 0.44, 0);
  head.castShadow = true;
  bodyGroup.add(head);

  // 4. Three-lobe red comb
  for (let i = 0; i < 3; i++) {
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.11 - i * 0.015, 10, 10), combMat);
    lobe.scale.set(0.95, 1.3, 0.72);
    lobe.position.set(0.38 - i * 0.11, 0.78 - i * 0.03, 0);
    bodyGroup.add(lobe);
  }

  // 5. Wattle under beak
  const wattle = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), combMat);
  wattle.scale.set(0.75, 1.25, 0.75);
  wattle.position.set(0.68, 0.25, 0);
  bodyGroup.add(wattle);

  // 6. Articulated hinged beak (upper + lower)
  const beakGeo = new THREE.ConeGeometry(0.14, 0.34, 8);
  beakGeo.rotateZ(-Math.PI / 2);
  const upperBeak = new THREE.Mesh(beakGeo, beakMat);
  upperBeak.position.set(0.74, 0.45, 0);
  bodyGroup.add(upperBeak);

  const lowerBeakGeo = new THREE.ConeGeometry(0.11, 0.28, 8);
  lowerBeakGeo.rotateZ(-Math.PI / 2);
  const lowerBeak = new THREE.Mesh(lowerBeakGeo, beakMat);
  lowerBeak.position.set(0.72, 0.36, 0);
  bodyGroup.add(lowerBeak);

  // 7. Huge expressive cartoon eyes & shrinking pupils
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 12), eyeWhiteMat);
  leftEye.position.set(0.57, 0.56, 0.21);
  bodyGroup.add(leftEye);

  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 12), eyeWhiteMat);
  rightEye.position.set(0.57, 0.56, -0.21);
  bodyGroup.add(rightEye);

  const leftPupil = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), pupilMat);
  leftPupil.position.set(0.7, 0.56, 0.24);
  bodyGroup.add(leftPupil);

  const rightPupil = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), pupilMat);
  rightPupil.position.set(0.7, 0.56, -0.24);
  bodyGroup.add(rightPupil);

  // 8. Flapping articulated wings (side Z pivot)
  const createWing = (side: number) => {
    const wg = new THREE.Group();
    wg.position.set(-0.02, 0.08, side * 0.45);
    const main = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.11, 0.42), wingMat);
    main.position.set(-0.1, 0, side * 0.22);
    main.castShadow = true;
    wg.add(main);
    // Wing feather tips
    for (let i = 0; i < 3; i++) {
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), wingMat);
      tip.scale.set(1.2, 0.45, 0.85);
      tip.position.set(-0.34 + i * 0.13, -0.02, side * 0.44);
      wg.add(tip);
    }
    return wg;
  };
  const leftWing = createWing(1);
  const rightWing = createWing(-1);
  bodyGroup.add(leftWing, rightWing);

  // 9. Fluffy tail feathers
  const tailGroup = new THREE.Group();
  tailGroup.position.set(-0.56, 0.24, 0);
  for (let i = 0; i < 4; i++) {
    const tf = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), wingMat);
    tf.scale.set(1.5, 0.7, 0.55);
    tf.rotation.z = 0.5 + i * 0.25;
    tf.position.set(-0.14, i * 0.1, (i - 1.5) * 0.08);
    tailGroup.add(tf);
  }
  bodyGroup.add(tailGroup);

  // 10. Dangling cartoon orange feet
  const createFoot = (zOffset: number) => {
    const fg = new THREE.Group();
    fg.position.set(0.05, -0.45, zOffset);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.34, 8), feetMat);
    leg.position.y = -0.15;
    fg.add(leg);
    const toe1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.07), feetMat);
    toe1.position.set(0.08, -0.32, 0);
    fg.add(toe1);
    const toe2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.06), feetMat);
    toe2.position.set(0.07, -0.32, 0.07);
    toe2.rotation.y = -0.4;
    fg.add(toe2);
    const toe3 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.06), feetMat);
    toe3.position.set(0.07, -0.32, -0.07);
    toe3.rotation.y = 0.4;
    fg.add(toe3);
    return fg;
  };
  const leftFoot = createFoot(0.19);
  const rightFoot = createFoot(-0.19);
  bodyGroup.add(leftFoot, rightFoot);

  // 11. Turbo sunglasses
  const sunglasses = new THREE.Group();
  const lensMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.85 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.65 });
  const lensL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.24), lensMat);
  lensL.position.set(0.7, 0.56, 0.2);
  const lensR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.24), lensMat);
  lensR.position.set(0.7, 0.56, -0.2);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.16), frameMat);
  bridge.position.set(0.7, 0.58, 0);
  sunglasses.add(lensL, lensR, bridge);
  sunglasses.visible = false;
  bodyGroup.add(sunglasses);

  // 12. Skin accessory slot
  const skinAccessories = new THREE.Group();
  bodyGroup.add(skinAccessories);

  const rebuildAccessories = (skinId: ChickenSkinId) => {
    while (skinAccessories.children.length > 0) {
      const child = skinAccessories.children[0];
      skinAccessories.remove(child);
    }
    const cfg = getChickenSkin(skinId);
    bodyMat.color.setHex(cfg.bodyColor);
    wingMat.color.setHex(cfg.wingColor);
    combMat.color.setHex(cfg.combColor);
    beakMat.color.setHex(cfg.beakColor);
    feetMat.color.setHex(cfg.feetColor);
    bodyMat.metalness = skinId === 'robot' ? 0.72 : 0.04;
    bodyMat.roughness = skinId === 'robot' ? 0.28 : 0.72;

    if (skinId === 'ninja') {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.35, 0.045, 8, 20),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 }),
      );
      band.rotation.x = Math.PI / 2;
      band.position.set(0.36, 0.63, 0);
      skinAccessories.add(band);
      const ribbon = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.06, 0.12),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 }),
      );
      ribbon.position.set(-0.08, 0.66, 0);
      ribbon.rotation.z = 0.25;
      skinAccessories.add(ribbon);
    } else if (skinId === 'pirate') {
      const hat = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.44, 0.22, 6),
        new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.75 }),
      );
      hat.position.set(0.34, 0.82, 0);
      skinAccessories.add(hat);
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.14, 0.06),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7, roughness: 0.2 }),
      );
      trim.position.set(0.6, 0.84, 0.22);
      skinAccessories.add(trim);
    } else if (skinId === 'disco') {
      const afro = new THREE.Mesh(
        new THREE.SphereGeometry(0.3, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.9 }),
      );
      afro.position.set(0.3, 0.82, 0);
      skinAccessories.add(afro);
    } else if (skinId === 'robot') {
      const ant = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 0.36, 8),
        new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.25 }),
      );
      ant.position.set(0.32, 0.94, 0);
      skinAccessories.add(ant);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.4 }),
      );
      bulb.position.set(0.32, 1.14, 0);
      skinAccessories.add(bulb);
    } else if (skinId === 'super') {
      const cape = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.06, 0.68),
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 }),
      );
      cape.position.set(-0.55, 0.22, 0);
      cape.rotation.z = 0.22;
      skinAccessories.add(cape);
    } else if (skinId === 'grandpa') {
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.34, 0.16, 12),
        new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.88 }),
      );
      cap.position.set(0.34, 0.78, 0);
      skinAccessories.add(cap);
    }
  };

  rebuildAccessories(initialSkin);

  const rig: ChickenRig = {
    root,
    bodyGroup,
    leftWing,
    rightWing,
    upperBeak,
    lowerBeak,
    leftPupil,
    rightPupil,
    leftEye,
    rightEye,
    leftFoot,
    rightFoot,
    tailGroup,
    sunglasses,
    skinAccessories,
    bodyMat,
    wingMat,
    combMat,
    beakMat,
    feetMat,
    currentSkin: initialSkin,
    applySkin(skinId: ChickenSkinId) {
      if (this.currentSkin === skinId) return;
      this.currentSkin = skinId;
      rebuildAccessories(skinId);
    },
    updateFromState(state: ChickenState, time: number) {
      root.position.set(state.x, state.y, 0);
      const hurtSpin = state.hurtSpinTimer > 0 ? state.hurtSpinTimer * Math.PI * 5.2 : 0;
      bodyGroup.rotation.z = state.tilt + state.wobble + hurtSpin;
      bodyGroup.rotation.x = state.panicModeTimer > 0 ? Math.sin(time * 28) * 0.16 : 0;

      // Happy bounce on corn
      const happyScale = state.happyTimer > 0 ? 1 + Math.sin(state.happyTimer * 24) * 0.12 : 1;
      const panicScale = state.panicModeTimer > 0 ? 1.18 + Math.sin(time * 24) * 0.08 : 1;
      bodyGroup.scale.set(
        state.squashX * happyScale * panicScale,
        state.squashY * happyScale * panicScale,
        happyScale * panicScale,
      );

      // Wing articulation
      const wingMult = state.panicModeTimer > 0 ? 1.38 : 1;
      leftWing.rotation.x = state.wingAngle * wingMult;
      rightWing.rotation.x = -state.wingAngle * wingMult;

      // Expressive bulging eyes & tiny terrified pupils
      const eyeScale = 1 + state.scaredLevel * 0.35 + (state.panicModeTimer > 0 ? 0.3 : 0);
      leftEye.scale.setScalar(eyeScale);
      rightEye.scale.setScalar(eyeScale);
      const pupilScale = Math.max(0.45, 1 - state.scaredLevel * 0.45);
      leftPupil.scale.setScalar(pupilScale);
      rightPupil.scale.setScalar(pupilScale);

      // Beak screaming wide open
      upperBeak.rotation.z = state.beakOpen * 0.35;
      lowerBeak.rotation.z = -state.beakOpen * 0.45;

      // Dangling kicking feet
      leftFoot.rotation.z = Math.sin(time * 14) * 0.35 - 0.15;
      rightFoot.rotation.z = -Math.sin(time * 14) * 0.35 - 0.15;
      tailGroup.rotation.z = Math.sin(time * 9) * 0.14;

      // Turbo sunglasses
      sunglasses.visible = state.turboActive || state.goldenFeatherTimer > 0;

      // Invincibility blink
      if (state.invincibleTimer > 0 && state.goldenFeatherTimer <= 0 && state.panicModeTimer <= 0) {
        root.visible = Math.floor(time * 18) % 2 === 0;
      } else {
        root.visible = true;
      }

      // Golden glow during Golden Feather or Super Panic
      if (state.goldenFeatherTimer > 0 || state.panicModeTimer > 0) {
        bodyMat.emissive.setHex(state.panicModeTimer > 0 ? 0xf43f5e : 0xfbbf24);
        bodyMat.emissiveIntensity = 0.25 + Math.sin(time * 16) * 0.15;
      } else {
        bodyMat.emissive.setHex(0x000000);
        bodyMat.emissiveIntensity = 0;
      }
    },
    dispose() {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    },
  };

  return rig;
}
