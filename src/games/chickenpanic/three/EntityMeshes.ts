import * as THREE from 'three';
import type { BossKind, CollectibleKind, EggKind, HumorEventKind, ObstacleKind } from '../types';

export function buildObstacleMesh(kind: ObstacleKind): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
  const hay = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.92 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.72, roughness: 0.32 });
  const red = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });

  switch (kind) {
    case 'fence': {
      for (const ox of [-0.28, 0.28]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.35, 0.22), wood);
        post.position.x = ox;
        post.castShadow = true;
        g.add(post);
      }
      for (const oy of [-0.7, 0, 0.7]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.2, 0.14), wood);
        rail.position.y = oy;
        g.add(rail);
      }
      break;
    }
    case 'haybale': {
      const bale = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.35, 1.15), hay);
      bale.castShadow = true;
      g.add(bale);
      for (const oy of [-0.3, 0.3]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.08, 1.18), wood);
        strap.position.y = oy;
        g.add(strap);
      }
      break;
    }
    case 'scarecrow': {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 8), wood);
      const arms = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 0.14), wood);
      arms.position.y = 0.4;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), hay);
      head.position.y = 0.9;
      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.5, 8), dark);
      hat.position.y = 1.32;
      const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.85, 0.35), red);
      shirt.position.y = 0.2;
      g.add(pole, arms, head, hat, shirt);
      break;
    }
    case 'windmill': {
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.36, 12), metal);
      hub.rotation.x = Math.PI / 2;
      g.add(hub);
      for (let i = 0; i < 4; i++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.4, 0.12), wood);
        blade.position.y = 0.7;
        const p = new THREE.Group();
        p.rotation.z = (i * Math.PI) / 2;
        p.add(blade);
        g.add(p);
      }
      break;
    }
    case 'bucket': {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.34, 0.85, 12), metal);
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.04, 6, 14, Math.PI), dark);
      handle.position.y = 0.38;
      g.add(body, handle);
      break;
    }
    case 'crow': {
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 10), dark);
      body.scale.set(1.3, 0.85, 0.85);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.32, 6), hay);
      beak.rotation.z = Math.PI / 2;
      beak.position.set(-0.56, 0.04, 0);
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.8), dark);
      wingL.position.set(0, 0.12, 0.48);
      const wingR = wingL.clone();
      wingR.position.z = -0.48;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      eye.position.set(-0.34, 0.14, 0.18);
      g.add(body, beak, wingL, wingR, eye);
      break;
    }
    case 'tractor': {
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.9, 1.25), red);
      body.position.y = -0.1;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.8, 1.15), red);
      cab.position.set(0.35, 0.65, 0);
      const wBig = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.36, 14), dark);
      wBig.rotation.x = Math.PI / 2;
      wBig.position.set(0.55, -0.42, 0.62);
      const wBig2 = wBig.clone();
      wBig2.position.z = -0.62;
      const wSmall = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.3, 12), dark);
      wSmall.rotation.x = Math.PI / 2;
      wSmall.position.set(-0.65, -0.58, 0.58);
      const wSmall2 = wSmall.clone();
      wSmall2.position.z = -0.58;
      g.add(body, cab, wBig, wBig2, wSmall, wSmall2);
      break;
    }
    case 'barndoor': {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.95, 3.1, 0.24), red);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.18, 0.28), new THREE.MeshStandardMaterial({ color: 0xffffff }));
      const f2 = frame.clone();
      frame.position.y = 1.4;
      f2.position.y = -1.4;
      const x1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.0, 0.3), new THREE.MeshStandardMaterial({ color: 0xffffff }));
      x1.rotation.z = 0.26;
      const x2 = x1.clone();
      x2.rotation.z = -0.26;
      g.add(panel, frame, f2, x1, x2);
      break;
    }
    case 'pitchfork': {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 8), wood);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 0.12), metal);
      head.position.y = 0.85;
      g.add(shaft, head);
      for (const ox of [-0.28, 0, 0.28]) {
        const tine = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.55, 6), metal);
        tine.position.set(ox, 1.16, 0);
        g.add(tine);
      }
      break;
    }
    case 'stormcloud': {
      const cMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 });
      for (const [ox, oy, r] of [[-0.65, 0, 0.6], [0, 0.22, 0.72], [0.65, 0, 0.58]]) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cMat);
        puff.position.set(ox, oy, 0);
        g.add(puff);
      }
      // Telegraph warning column
      const warn = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 7.2, 0.14),
        new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.28 }),
      );
      warn.position.set(0, -3.9, 0);
      warn.visible = false;
      g.add(warn);
      g.userData.zapWarning = warn;

      // Active lightning beam
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 7.5, 0.28),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92 }),
      );
      beam.position.set(0, -4.0, 0);
      beam.visible = false;
      g.add(beam);
      g.userData.zapBeam = beam;
      break;
    }
    case 'umbrella': {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.78, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.45, side: THREE.DoubleSide }),
      );
      dome.position.y = 0.1;
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.05, 8), wood);
      handle.position.y = -0.3;
      g.add(dome, handle);
      break;
    }
    case 'flyingpig': {
      const pink = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.6 });
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 12), pink);
      body.scale.set(1.22, 0.95, 0.95);
      const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.22, 10), new THREE.MeshStandardMaterial({ color: 0xf472b6 }));
      snout.rotation.z = Math.PI / 2;
      snout.position.set(-0.68, -0.04, 0);
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.09, 0.65), new THREE.MeshStandardMaterial({ color: 0xffffff }));
      wingL.position.set(0, 0.3, 0.52);
      const wingR = wingL.clone();
      wingR.position.z = -0.52;
      g.add(body, snout, wingL, wingR);
      break;
    }
    case 'balloon': {
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.72, 14, 12),
        new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.35 }),
      );
      orb.position.y = 0.22;
      const basket = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.44, 0.5), wood);
      basket.position.y = -0.78;
      g.add(orb, basket);
      break;
    }
    case 'conveyor': {
      const belt = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.46, 1.0), dark);
      const side = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.22, 1.1), hay);
      g.add(belt, side);
      for (const ox of [-0.9, 0, 0.9]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 1.14, 10), metal);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(ox, -0.05, 0);
        g.add(wheel);
      }
      break;
    }
    case 'satellite': {
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.72, 0.72), metal);
      const panelMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, metalness: 0.65, roughness: 0.2 });
      const panelL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.48, 0.08), panelMat);
      panelL.position.x = -0.95;
      const panelR = panelL.clone();
      panelR.position.x = 0.95;
      const dish = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.24, 10), new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
      dish.position.y = 0.5;
      g.add(core, panelL, panelR, dish);
      break;
    }
    case 'asteroid': {
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.76, 1),
        new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.95 }),
      );
      g.add(rock);
      break;
    }
  }

  return g;
}

export function buildCollectibleMesh(kind: CollectibleKind): THREE.Group {
  const g = new THREE.Group();
  switch (kind) {
    case 'corn': {
      const cob = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.18, 0.72, 10),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.3, roughness: 0.3 }),
      );
      cob.rotation.z = 0.35;
      const husk = new THREE.Mesh(
        new THREE.ConeGeometry(0.24, 0.36, 6),
        new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.7 }),
      );
      husk.position.y = -0.34;
      husk.rotation.x = Math.PI;
      g.add(cob, husk);
      break;
    }
    case 'rainbow_corn': {
      const cob = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.22, 0.85, 10),
        new THREE.MeshStandardMaterial({ color: 0xec4899, emissive: 0xa855f7, emissiveIntensity: 0.6, roughness: 0.2 }),
      );
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.05, 8, 16),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
      );
      g.add(cob, ring);
      break;
    }
    case 'golden_feather': {
      const f = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 0.65, metalness: 0.7, roughness: 0.2 }),
      );
      f.scale.set(0.6, 1.5, 0.25);
      f.rotation.z = 0.3;
      g.add(f);
      break;
    }
    case 'super_seed': {
      const s = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.36, 0),
        new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x16a34a, emissiveIntensity: 0.55, roughness: 0.25 }),
      );
      g.add(s);
      break;
    }
    case 'egg_basket': {
      const basket = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.28, 0.36, 10),
        new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85 }),
      );
      const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), new THREE.MeshStandardMaterial({ color: 0xfff8eb }));
      e1.scale.set(0.85, 1.15, 0.85);
      e1.position.set(-0.12, 0.22, 0);
      const e2 = e1.clone();
      e2.position.set(0.12, 0.24, 0.06);
      g.add(basket, e1, e2);
      break;
    }
    case 'egg_upgrade': {
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.68, 0.68),
        new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.45, roughness: 0.28 }),
      );
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.55, 0.06, 8, 18),
        new THREE.MeshBasicMaterial({ color: 0xfef08a }),
      );
      g.add(crate, halo);
      break;
    }
    case 'turbo_pepper': {
      const pep = new THREE.Mesh(
        new THREE.ConeGeometry(0.24, 0.76, 10),
        new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.55, roughness: 0.28 }),
      );
      pep.rotation.z = -0.5;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 6), new THREE.MeshStandardMaterial({ color: 0x16a34a }));
      stem.position.set(0.22, 0.32, 0);
      g.add(pep, stem);
      break;
    }
  }
  return g;
}

export function buildEggMesh(kind: EggKind): THREE.Mesh {
  const color =
    kind === 'explosive'
      ? 0xf97316
      : kind === 'golden'
        ? 0xfacc15
        : kind === 'bouncy'
          ? 0x4ade80
          : kind === 'drill'
            ? 0x38bdf8
            : 0xfff8eb;
  const emissive =
    kind === 'explosive'
      ? 0xdc2626
      : kind === 'golden'
        ? 0xca8a04
        : kind === 'bouncy'
          ? 0x16a34a
          : kind === 'drill'
            ? 0x0284c7
            : 0x000000;
  const geo = kind === 'drill' ? new THREE.ConeGeometry(0.32, 0.78, 8) : new THREE.SphereGeometry(0.32, 12, 10);
  if (kind === 'drill') geo.rotateZ(-Math.PI / 2);
  else geo.scale(0.82, 1.15, 0.82);

  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity: kind === 'normal' ? 0 : 0.55,
    roughness: 0.24,
    metalness: kind === 'golden' || kind === 'drill' ? 0.72 : 0.05,
  });
  return new THREE.Mesh(geo, mat);
}

export function buildBossMesh(kind: BossKind): THREE.Group {
  const g = new THREE.Group();
  const isMega = kind === 'mega_rooster';
  const bodyMat = new THREE.MeshStandardMaterial({
    color: isMega ? 0x475569 : 0xb91c1c,
    roughness: isMega ? 0.25 : 0.55,
    metalness: isMega ? 0.82 : 0.1,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: isMega ? 0x22d3ee : 0xfacc15,
    emissive: isMega ? 0x06b6d4 : 0xf59e0b,
    emissiveIntensity: isMega ? 0.8 : 0.3,
    roughness: 0.3,
  });
  const weakPointMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xef4444,
    emissiveIntensity: 1.0,
    roughness: 0.2,
  });

  const torso = new THREE.Mesh(new THREE.SphereGeometry(1.55, 18, 14), bodyMat);
  torso.scale.set(1.1, 1.05, 0.95);
  torso.castShadow = true;
  g.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.92, 16, 14), bodyMat);
  head.position.set(-0.8, 1.15, 0);
  g.add(head);

  for (let i = 0; i < 3; i++) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.68, 6), new THREE.MeshStandardMaterial({ color: 0xef4444 }));
    c.position.set(-0.8 + i * 0.34, 2.05 - i * 0.12, 0);
    g.add(c);
  }

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.85, 8), accentMat);
  beak.rotation.z = Math.PI / 2;
  beak.position.set(-1.75, 1.1, 0);
  g.add(beak);

  const target = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.11, 8, 16), weakPointMat);
  target.rotation.y = Math.PI / 2;
  target.position.set(-1.52, 0.35, 0);
  g.add(target);

  const wingGeo = new THREE.BoxGeometry(1.3, 0.28, 1.6);
  const wL = new THREE.Mesh(wingGeo, accentMat);
  wL.position.set(0.2, 0.2, 1.45);
  const wR = wL.clone();
  wR.position.z = -1.45;
  g.add(wL, wR);

  if (isMega) {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.6, 1.2), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.3 }));
    pack.position.set(1.5, 0.3, 0);
    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.3, 10), accentMat);
    cannon.rotation.z = Math.PI / 2;
    cannon.position.set(-1.7, -0.35, 0.65);
    g.add(pack, cannon);
  }

  return g;
}

export function buildHumorMesh(kind: HumorEventKind, bannerText?: string): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'cow') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 0.8), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    const spot = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.84), new THREE.MeshStandardMaterial({ color: 0x18181b }));
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    head.position.set(-0.95, 0.25, 0);
    const balloon1 = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 10), new THREE.MeshStandardMaterial({ color: 0xf43f5e }));
    balloon1.position.set(-0.25, 1.35, 0);
    const balloon2 = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 10), new THREE.MeshStandardMaterial({ color: 0x38bdf8 }));
    balloon2.position.set(0.35, 1.45, 0.1);
    g.add(body, spot, head, balloon1, balloon2);
  } else if (kind === 'pilot_pig') {
    const pig = new THREE.Mesh(new THREE.SphereGeometry(0.52, 12, 10), new THREE.MeshStandardMaterial({ color: 0xf9a8d4 }));
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), new THREE.MeshStandardMaterial({ color: 0x78350f }));
    helm.position.set(-0.18, 0.36, 0);
    const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.42), new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.7, roughness: 0.15 }));
    goggles.position.set(-0.46, 0.34, 0);
    const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.18), new THREE.MeshStandardMaterial({ color: 0xef4444 }));
    scarf.position.set(0.65, 0.15, 0);
    g.add(pig, helm, goggles, scarf);
  } else if (kind === 'farmer') {
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.85, 0.35), new THREE.MeshStandardMaterial({ color: 0x2563eb }));
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), new THREE.MeshStandardMaterial({ color: 0xfdba74 }));
    head.position.y = 0.62;
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.1, 10), new THREE.MeshStandardMaterial({ color: 0xeab308 }));
    hat.position.y = 0.84;
    const fistArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.65, 0.14), new THREE.MeshStandardMaterial({ color: 0xfdba74 }));
    fistArm.position.set(0.35, 0.72, 0);
    g.add(torso, head, hat, fistArm);
    g.userData.fistArm = fistArm;
  } else if (kind === 'banner') {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(0, 0, 512, 96);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 504, 88);
    ctx.fillStyle = '#991b1b';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(bannerText || 'YOU ARE DEFINITELY A BIRD', 256, 48);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 1.35),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }),
    );
    g.add(plane);
  } else {
    const giant = new THREE.Mesh(new THREE.SphereGeometry(1.05, 14, 12), new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xca8a04, emissiveIntensity: 0.25 }));
    giant.scale.set(0.85, 1.2, 0.85);
    g.add(giant);
  }
  return g;
}
