import * as THREE from 'three';
import { CHICKEN_SKINS } from '../data/chickens';
import type { ChickenSkinId } from '../types';
import { createChickenRig } from './ChickenMesh';

const cachedPreviews = new Map<ChickenSkinId, string>();
let attempted = false;

/**
 * Renders crisp 3/4 portrait PNG snapshots for every chicken skin using the
 * real in-game 3D rig in a single short-lived WebGL context, then disposes it.
 */
export function getChickenSkinPreviews(): Map<ChickenSkinId, string> {
  if (attempted) return cachedPreviews;
  attempted = true;

  if (typeof document === 'undefined') return cachedPreviews;

  let renderer: THREE.WebGLRenderer | null = null;
  try {
    const size = 224;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;

    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'default',
    });
    renderer.setSize(size, size, false);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 20);
    camera.position.set(1.25, 0.92, 2.75);
    camera.lookAt(0.02, 0.24, 0);

    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x94a3b8, 1.35);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff7ed, 2.1);
    key.position.set(2.8, 4.2, 3.6);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x7dd3fc, 0.95);
    rim.position.set(-3.0, 2.2, -2.5);
    scene.add(rim);

    const rig = createChickenRig('classic');
    scene.add(rig.root);

    for (const skin of CHICKEN_SKINS) {
      rig.applySkin(skin.id);
      rig.bodyGroup.rotation.set(0.05, 0.18, 0.04);
      rig.leftWing.rotation.x = 0.42;
      rig.rightWing.rotation.x = -0.42;
      rig.upperBeak.rotation.z = 0.14;
      rig.lowerBeak.rotation.z = -0.18;
      rig.leftEye.scale.setScalar(1.08);
      rig.rightEye.scale.setScalar(1.08);
      rig.leftPupil.scale.setScalar(0.86);
      rig.rightPupil.scale.setScalar(0.86);
      rig.sunglasses.visible = false;
      rig.root.visible = true;

      // Slightly frame wider for Super Chicken cape & Ninja ribbon
      if (skin.id === 'super' || skin.id === 'ninja') {
        camera.position.set(1.05, 1.0, 3.15);
        camera.lookAt(-0.1, 0.24, 0);
      } else {
        camera.position.set(1.3, 0.9, 2.65);
        camera.lookAt(0.04, 0.24, 0);
      }

      renderer.render(scene, camera);
      cachedPreviews.set(skin.id, canvas.toDataURL('image/png'));
    }

    rig.dispose();
  } catch {
    // WebGL unavailable — callers gracefully render an inline SVG fallback.
  } finally {
    if (renderer) {
      const gl = renderer.getContext();
      renderer.dispose();
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    }
  }

  return cachedPreviews;
}
