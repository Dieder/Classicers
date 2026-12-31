import * as THREE from 'three';
import type { LevelConfig } from '../types';
import { createGrassTexture, createSkyGradientTexture } from './materials';

export interface EnvironmentController {
  group: THREE.Group;
  applyLevel: (level: LevelConfig) => void;
  update: (dt: number, scrollSpeed: number, elapsedTime: number) => void;
  dispose: () => void;
}

export function createEnvironment3D(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  initialLevel: LevelConfig,
): EnvironmentController {
  const group = new THREE.Group();
  scene.add(group);

  const grassTex = createGrassTexture(renderer);
  const groundMat = new THREE.MeshStandardMaterial({
    color: initialLevel.palette.ground,
    map: grassTex,
    roughness: 0.92,
    metalness: 0.02,
  });

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 26), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(4, 0, -2);
  ground.receiveShadow = true;
  group.add(ground);

  const hillNearMat = new THREE.MeshStandardMaterial({ color: initialLevel.palette.hillNear, roughness: 0.95 });
  const hillFarMat = new THREE.MeshStandardMaterial({ color: initialLevel.palette.hillFar, roughness: 0.96 });

  const nearHills: THREE.Mesh[] = [];
  const farHills: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const hFar = new THREE.Mesh(new THREE.SphereGeometry(7.5 + (i % 3) * 1.6, 16, 12), hillFarMat);
    hFar.scale.set(1.5, 0.72, 0.6);
    hFar.position.set(-22 + i * 11, -1.6, -18);
    group.add(hFar);
    farHills.push(hFar);

    const hNear = new THREE.Mesh(new THREE.SphereGeometry(5.2 + (i % 2) * 1.3, 16, 12), hillNearMat);
    hNear.scale.set(1.4, 0.6, 0.55);
    hNear.position.set(-20 + i * 9.5, -1.2, -10.5);
    group.add(hNear);
    nearHills.push(hNear);
  }

  // Sun / Moon orb
  const sunMat = new THREE.MeshBasicMaterial({ color: initialLevel.palette.sun });
  const sun = new THREE.Mesh(new THREE.SphereGeometry(2.4, 20, 16), sunMat);
  sun.position.set(13, 10.5, -24);
  group.add(sun);

  // Parallax clouds
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
  const clouds: THREE.Group[] = [];
  for (let i = 0; i < 9; i++) {
    const cg = new THREE.Group();
    const s = 0.8 + (i % 3) * 0.35;
    for (let p = 0; p < 3; p++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.95 + (p === 1 ? 0.35 : 0), 10, 10), cloudMat);
      puff.position.set((p - 1) * 0.95, p === 1 ? 0.25 : 0, 0);
      cg.add(puff);
    }
    cg.scale.setScalar(s);
    cg.position.set(-20 + i * 6.5, 7.6 + (i % 3) * 1.4, -12 - (i % 2) * 5);
    group.add(cg);
    clouds.push(cg);
  }

  // Background decorative barn
  const barnGroup = new THREE.Group();
  const barnWall = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 2.8, 2.4),
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.82 }),
  );
  barnWall.position.y = 1.4;
  const barnRoof = new THREE.Mesh(
    new THREE.ConeGeometry(2.9, 1.5, 4),
    new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.88 }),
  );
  barnRoof.rotation.y = Math.PI / 4;
  barnRoof.position.y = 3.5;
  const barnDoor = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 1.45, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }),
  );
  barnDoor.position.set(0, 0.72, 1.21);
  barnGroup.add(barnWall, barnRoof, barnDoor);
  barnGroup.position.set(8, 0, -6.4);
  group.add(barnGroup);

  // Background spinning windmill
  const windmillGroup = new THREE.Group();
  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.72, 4.2, 8),
    new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.85 }),
  );
  tower.position.y = 2.1;
  const rotor = new THREE.Group();
  rotor.position.set(0, 3.8, 0.45);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.75 });
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.0, 0.08), bladeMat);
    b.position.y = 1.0;
    const pivot = new THREE.Group();
    pivot.rotation.z = (i * Math.PI) / 2;
    pivot.add(b);
    rotor.add(pivot);
  }
  windmillGroup.add(tower, rotor);
  windmillGroup.position.set(-4, 0, -6.8);
  group.add(windmillGroup);

  // Instanced background trees for low draw calls
  const treeCount = 24;
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.24, 1.4, 8);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
  const canopyGeo = new THREE.DodecahedronGeometry(0.95, 0);
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.85 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
  const treePositions: Array<{ x: number; z: number; s: number }> = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < treeCount; i++) {
    const tp = {
      x: -22 + i * 2.4 + (i % 3) * 0.4,
      z: -4.2 - (i % 3) * 1.4,
      s: 0.82 + (i % 4) * 0.14,
    };
    treePositions.push(tp);
    dummy.position.set(tp.x, 0.7 * tp.s, tp.z);
    dummy.scale.setScalar(tp.s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(tp.x, 1.85 * tp.s, tp.z);
    dummy.updateMatrix();
    canopies.setMatrixAt(i, dummy.matrix);
  }
  trunks.frustumCulled = false;
  canopies.frustumCulled = false;
  group.add(trunks, canopies);

  // Starfield for space / night levels
  const starGeo = new THREE.BufferGeometry();
  const starVerts = new Float32Array(180 * 3);
  for (let i = 0; i < 180; i++) {
    starVerts[i * 3] = (Math.random() - 0.5) * 60;
    starVerts[i * 3 + 1] = 2 + Math.random() * 16;
    starVerts[i * 3 + 2] = -20 - Math.random() * 10;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starVerts, 3));
  const starPoints = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: 0xffffff, size: 0.22, transparent: true, opacity: 0.9 }),
  );
  starPoints.visible = Boolean(initialLevel.isSpace || initialLevel.isNight);
  group.add(starPoints);

  // Storm rain lines
  const rainGeo = new THREE.BufferGeometry();
  const rainCount = 90;
  const rainVerts = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainVerts[i * 3] = (Math.random() - 0.5) * 28;
    rainVerts[i * 3 + 1] = Math.random() * 11;
    rainVerts[i * 3 + 2] = (Math.random() - 0.5) * 6;
  }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainVerts, 3));
  const rainPoints = new THREE.Points(
    rainGeo,
    new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.14, transparent: true, opacity: 0.72 }),
  );
  rainPoints.visible = Boolean(initialLevel.hasRain);
  group.add(rainPoints);

  let currentSkyTex: THREE.CanvasTexture | null = null;

  const applyLevel = (level: LevelConfig) => {
    if (currentSkyTex) currentSkyTex.dispose();
    currentSkyTex = createSkyGradientTexture(level.palette.skyTop, level.palette.skyBottom);
    scene.background = currentSkyTex;
    scene.fog = new THREE.Fog(level.palette.fog, 16, 42);

    groundMat.color.setHex(level.palette.ground);
    hillNearMat.color.setHex(level.palette.hillNear);
    hillFarMat.color.setHex(level.palette.hillFar);
    sunMat.color.setHex(level.palette.sun);
    cloudMat.color.setHex(level.hasRain ? 0x64748b : level.isNight ? 0x4338ca : 0xffffff);
    starPoints.visible = Boolean(level.isSpace || level.isNight);
    rainPoints.visible = Boolean(level.hasRain);
    trunks.visible = !level.isSpace;
    canopies.visible = !level.isSpace;
    barnGroup.visible = !level.isSpace;
    windmillGroup.visible = !level.isSpace;
  };

  applyLevel(initialLevel);

  return {
    group,
    applyLevel,
    update(dt: number, scrollSpeed: number, elapsedTime: number) {
      grassTex.offset.x += (scrollSpeed * dt) / 5.5;
      rotor.rotation.z -= dt * 1.4;

      // Scroll hills parallax
      for (const h of nearHills) {
        h.position.x -= scrollSpeed * 0.22 * dt;
        if (h.position.x < -28) h.position.x += 76;
      }
      for (const h of farHills) {
        h.position.x -= scrollSpeed * 0.08 * dt;
        if (h.position.x < -30) h.position.x += 88;
      }
      for (const c of clouds) {
        c.position.x -= scrollSpeed * 0.14 * dt;
        c.position.y += Math.sin(elapsedTime * 0.8 + c.position.x * 0.2) * 0.002;
        if (c.position.x < -26) c.position.x += 58;
      }

      barnGroup.position.x -= scrollSpeed * 0.35 * dt;
      if (barnGroup.position.x < -22) barnGroup.position.x = 26;

      windmillGroup.position.x -= scrollSpeed * 0.35 * dt;
      if (windmillGroup.position.x < -22) windmillGroup.position.x = 26;

      // Scroll instanced trees
      for (let i = 0; i < treePositions.length; i++) {
        const tp = treePositions[i];
        tp.x -= scrollSpeed * 0.55 * dt;
        if (tp.x < -24) tp.x += treePositions.length * 2.4;
        dummy.position.set(tp.x, 0.7 * tp.s, tp.z);
        dummy.scale.setScalar(tp.s);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
        dummy.position.set(tp.x, 1.85 * tp.s, tp.z);
        dummy.updateMatrix();
        canopies.setMatrixAt(i, dummy.matrix);
      }
      trunks.instanceMatrix.needsUpdate = true;
      canopies.instanceMatrix.needsUpdate = true;

      if (rainPoints.visible) {
        const attr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < rainCount; i++) {
          let y = attr.getY(i) - dt * 16;
          let x = attr.getX(i) - dt * 5;
          if (y < 0) {
            y = 11;
            x = (Math.random() - 0.5) * 28;
          }
          attr.setXY(i, x, y);
        }
        attr.needsUpdate = true;
      }
    },
    dispose() {
      if (currentSkyTex) currentSkyTex.dispose();
      grassTex.dispose();
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      scene.remove(group);
    },
  };
}
