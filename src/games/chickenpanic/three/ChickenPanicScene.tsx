import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { GameEngine } from '../game/GameEngine';
import type { InputManager } from '../input/InputManager';
import { createChickenRig } from './ChickenMesh';
import {
  buildBossMesh,
  buildCollectibleMesh,
  buildEggMesh,
  buildHumorMesh,
  buildObstacleMesh,
} from './EntityMeshes';
import { createEnvironment3D } from './Environment3D';

interface ChickenPanicSceneProps {
  engine: GameEngine;
  inputManager: InputManager;
  onTapFlap?: () => void;
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function ChickenPanicScene({ engine, inputManager, onTapFlap }: ChickenPanicSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(mount.clientWidth || window.innerWidth, mount.clientHeight || window.innerHeight);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mount.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const width = mount.clientWidth || window.innerWidth;
    const height = mount.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(48, width / Math.max(1, height), 0.1, 90);
    camera.position.set(1.2, 4.6, 13.8);
    camera.lookAt(1.8, 4.1, 0);

    // Three-point warm/cool studio outdoor rig
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x6b8e23, 0.95);
    scene.add(hemi);

    const sunLight = new THREE.DirectionalLight(0xfff4d6, 1.85);
    sunLight.position.set(8, 16, 10);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.left = -14;
    sunLight.shadow.camera.right = 14;
    sunLight.shadow.camera.top = 14;
    sunLight.shadow.camera.bottom = -4;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
    rimLight.position.set(-10, 6, -8);
    scene.add(rimLight);

    const env = createEnvironment3D(scene, renderer, engine.level);
    let currentLevelId = engine.level.id;

    const chickenRig = createChickenRig(engine.settings.selectedSkin);
    scene.add(chickenRig.root);

    // Soft contact shadow directly under chicken
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.68, 20),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.32, depthWrite: false }),
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.04;
    scene.add(shadowDisc);

    // Dynamic entity mesh maps
    const obstacleMeshes = new Map<number, THREE.Group>();
    const collectibleMeshes = new Map<number, THREE.Group>();
    const eggMeshes = new Map<number, THREE.Mesh>();
    const projectileMeshes = new Map<number, THREE.Mesh>();
    const humorMeshes = new Map<number, THREE.Group>();
    let bossMesh: THREE.Group | null = null;
    let currentBossKind: string | null = null;

    // Pooled particle meshes (feather/yolk/confetti)
    const particleGeo = new THREE.PlaneGeometry(1, 0.55);
    const particleMeshes: THREE.Mesh[] = engine.particles.map(() => {
      const m = new THREE.Mesh(
        particleGeo,
        new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
      );
      m.visible = false;
      scene.add(m);
      return m;
    });

    const handleResize = () => {
      const w = mount.clientWidth || window.innerWidth;
      const h = mount.clientHeight || window.innerHeight;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let disposed = false;
    let frameId = 0;
    let lastMs = performance.now();

    const syncEntities = (time: number) => {
      if (engine.level.id !== currentLevelId) {
        currentLevelId = engine.level.id;
        env.applyLevel(engine.level);
      }
      chickenRig.applySkin(engine.settings.selectedSkin);

      chickenRig.updateFromState(engine.chicken, time);
      const heightFactor = Math.max(0.25, 1 - engine.chicken.y / 11);
      shadowDisc.position.set(engine.chicken.x, 0.04, 0);
      shadowDisc.scale.setScalar(0.6 + heightFactor * 0.7);
      (shadowDisc.material as THREE.MeshBasicMaterial).opacity = 0.14 + heightFactor * 0.25;

      // Obstacles
      const activeObsIds = new Set<number>();
      for (const obs of engine.obstacles) {
        activeObsIds.add(obs.id);
        let mesh = obstacleMeshes.get(obs.id);
        if (!mesh) {
          mesh = buildObstacleMesh(obs.kind);
          scene.add(mesh);
          obstacleMeshes.set(obs.id, mesh);
        }
        mesh.position.set(obs.x, obs.y, 0);
        if (obs.splitHalf) {
          mesh.scale.setScalar(0.62);
          mesh.rotation.z = obs.phase;
        } else if (obs.spinSpeed > 0) {
          mesh.rotation.z += 0.04 * obs.spinSpeed;
        } else if (obs.kind === 'scarecrow') {
          mesh.rotation.z = Math.sin(time * 16) * obs.wobbleAmp;
        }
        if (obs.kind === 'stormcloud') {
          const warn = mesh.userData.zapWarning as THREE.Object3D | undefined;
          const beam = mesh.userData.zapBeam as THREE.Object3D | undefined;
          if (warn) warn.visible = obs.zapWarning;
          if (beam) beam.visible = obs.zapActive;
        }
        mesh.visible = !obs.broken;
      }
      for (const [id, mesh] of obstacleMeshes.entries()) {
        if (!activeObsIds.has(id)) {
          scene.remove(mesh);
          obstacleMeshes.delete(id);
        }
      }

      // Collectibles
      const activeColIds = new Set<number>();
      for (const item of engine.collectibles) {
        activeColIds.add(item.id);
        let mesh = collectibleMeshes.get(item.id);
        if (!mesh) {
          mesh = buildCollectibleMesh(item.kind);
          scene.add(mesh);
          collectibleMeshes.set(item.id, mesh);
        }
        mesh.position.set(item.x, item.y + Math.sin(item.phase) * 0.18, 0);
        mesh.rotation.y = item.phase * 1.3;
      }
      for (const [id, mesh] of collectibleMeshes.entries()) {
        if (!activeColIds.has(id)) {
          scene.remove(mesh);
          collectibleMeshes.delete(id);
        }
      }

      // Eggs
      const activeEggIds = new Set<number>();
      for (const egg of engine.eggs) {
        activeEggIds.add(egg.id);
        let mesh = eggMeshes.get(egg.id);
        if (!mesh) {
          mesh = buildEggMesh(egg.kind);
          scene.add(mesh);
          eggMeshes.set(egg.id, mesh);
        }
        mesh.position.set(egg.x, egg.y, 0);
        mesh.rotation.z = egg.rot;
      }
      for (const [id, mesh] of eggMeshes.entries()) {
        if (!activeEggIds.has(id)) {
          scene.remove(mesh);
          eggMeshes.delete(id);
        }
      }

      // Boss
      if (engine.boss) {
        if (!bossMesh || currentBossKind !== engine.boss.kind) {
          if (bossMesh) scene.remove(bossMesh);
          bossMesh = buildBossMesh(engine.boss.kind);
          currentBossKind = engine.boss.kind;
          scene.add(bossMesh);
        }
        bossMesh.position.set(engine.boss.x, engine.boss.y, 0);
        bossMesh.rotation.z = engine.boss.defeated ? time * 4 : Math.sin(time * 5) * 0.08;
        bossMesh.scale.setScalar(engine.boss.hitFlash > 0 ? 1.09 : 1);
      } else if (bossMesh) {
        scene.remove(bossMesh);
        bossMesh = null;
        currentBossKind = null;
      }

      // Projectiles
      const activeProjIds = new Set<number>();
      for (const p of engine.projectiles) {
        activeProjIds.add(p.id);
        let mesh = projectileMeshes.get(p.id);
        if (!mesh) {
          const geo =
            p.kind === 'laser'
              ? new THREE.BoxGeometry(1.1, 0.22, 0.22)
              : p.kind === 'gear'
                ? new THREE.TorusGeometry(0.4, 0.14, 6, 10)
                : new THREE.ConeGeometry(0.18, 0.72, 6);
          if (p.kind === 'feather_dart') geo.rotateZ(Math.PI / 2);
          const color = p.kind === 'laser' ? 0x22d3ee : p.kind === 'gear' ? 0x94a3b8 : 0xef4444;
          mesh = new THREE.Mesh(
            geo,
            new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.65 }),
          );
          scene.add(mesh);
          projectileMeshes.set(p.id, mesh);
        }
        mesh.position.set(p.x, p.y, 0);
        if (p.kind === 'gear') mesh.rotation.z = time * 8;
      }
      for (const [id, mesh] of projectileMeshes.entries()) {
        if (!activeProjIds.has(id)) {
          scene.remove(mesh);
          projectileMeshes.delete(id);
        }
      }

      // Humor background props
      const activeHumorIds = new Set<number>();
      for (const h of engine.humorEntities) {
        activeHumorIds.add(h.id);
        let mesh = humorMeshes.get(h.id);
        if (!mesh) {
          mesh = buildHumorMesh(h.kind, h.bannerText);
          scene.add(mesh);
          humorMeshes.set(h.id, mesh);
        }
        mesh.position.set(h.x, h.y + Math.sin(h.phase) * (h.kind === 'banner' ? 0.14 : 0.25), h.kind === 'banner' ? -6.2 : -4.5);
        if (h.kind === 'farmer') {
          const arm = mesh.userData.fistArm as THREE.Object3D | undefined;
          if (arm) arm.rotation.z = h.angryTimer && h.angryTimer > 0 ? Math.sin(time * 28) * 0.9 : Math.sin(time * 8) * 0.3;
        } else if (h.kind !== 'banner') {
          mesh.rotation.y = Math.sin(h.phase * 0.7) * 0.35;
        }
      }
      for (const [id, mesh] of humorMeshes.entries()) {
        if (!activeHumorIds.has(id)) {
          scene.remove(mesh);
          humorMeshes.delete(id);
        }
      }

      // Pooled feather/yolk/confetti particles
      for (let i = 0; i < engine.particles.length; i++) {
        const p = engine.particles[i];
        const m = particleMeshes[i];
        if (!p.active) {
          m.visible = false;
          continue;
        }
        m.visible = true;
        m.position.set(p.x, p.y, p.z);
        m.rotation.set(p.rotX, p.rotY, p.rotZ);
        m.scale.setScalar(p.size);
        const mat = m.material as THREE.MeshBasicMaterial;
        mat.color.setHex(p.color);
        mat.opacity = Math.max(0, Math.min(1, p.life / p.maxLife));
      }
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastMs) / 1000));
      lastMs = now;

      const input = inputManager.poll(now);
      engine.tick(dt, input);

      const scrollSpeed =
        engine.phase === 'playing'
          ? engine.level.baseSpeed * (engine.chicken.turboActive ? 1.45 : 1)
          : engine.phase === 'menu'
            ? 3.2
            : 0.4;
      env.update(dt, scrollSpeed, engine.elapsedTime);
      syncEntities(engine.elapsedTime);

      // Camera choreography: smooth follow + Super Panic FOV + impact shake
      const targetFov =
        engine.chicken.panicModeTimer > 0
          ? 57 + Math.sin(engine.elapsedTime * 16) * 1.5
          : engine.chicken.turboActive
            ? 53
            : 48;
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
      camera.updateProjectionMatrix();

      const shakeAmt = engine.cameraShake * 0.45;
      const sx = shakeAmt > 0 ? (Math.random() - 0.5) * shakeAmt : 0;
      const sy = shakeAmt > 0 ? (Math.random() - 0.5) * shakeAmt : 0;

      if (engine.phase === 'menu') {
        camera.position.set(1.2, 4.4, 10.6);
        camera.lookAt(-0.4, 4.1, 0);
      } else {
        const targetCamY = 4.2 + (engine.chicken.y - 4.2) * 0.24 + engine.cameraBumpY;
        camera.position.x = 1.4 + sx;
        camera.position.y += (targetCamY - camera.position.y) * Math.min(1, dt * 5) + sy;
        camera.position.z += (13.8 - camera.position.z) * Math.min(1, dt * 5);
        camera.lookAt(1.8 + sx * 0.3, 4.0 + (engine.chicken.y - 4.2) * 0.14, 0);
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      chickenRig.dispose();
      env.dispose();
      particleGeo.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [engine, inputManager]);

  return (
    <div
      ref={mountRef}
      onPointerDown={() => {
        onTapFlap?.();
      }}
      className="relative w-full h-full select-none overflow-hidden bg-sky-400"
    >
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-900/90 text-white p-6 text-center z-50">
          <div>
            <p className="text-xl font-bold mb-2">3D Display Paused</p>
            <p className="text-sm text-slate-300">Restoring graphics context...</p>
          </div>
        </div>
      )}
    </div>
  );
}
