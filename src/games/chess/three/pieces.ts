import * as THREE from 'three';
import type { Color, PieceSymbol } from 'chess.js';

export interface PieceMaterialLibrary {
  gold: THREE.MeshPhysicalMaterial;
  silver: THREE.MeshStandardMaterial;
  darkIron: THREE.MeshStandardMaterial;
  ivory: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  foam: THREE.MeshStandardMaterial;
  dutchBlue: THREE.MeshStandardMaterial;
  dutchOrange: THREE.MeshStandardMaterial;
  dutchCoat: THREE.MeshStandardMaterial;
  dutchSail: THREE.MeshStandardMaterial;
  dutchFlag: THREE.MeshStandardMaterial;
  dutchShield: THREE.MeshStandardMaterial;
  dutchHorse: THREE.MeshStandardMaterial;
  spanishRed: THREE.MeshStandardMaterial;
  spanishBrown: THREE.MeshStandardMaterial;
  spanishSail: THREE.MeshStandardMaterial;
  spanishFlag: THREE.MeshStandardMaterial;
  spanishShield: THREE.MeshStandardMaterial;
  spanishHorse: THREE.MeshStandardMaterial;
  pedestalDutch: THREE.MeshStandardMaterial;
  pedestalSpanish: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createPieceMaterials(textures: {
  dutchSail: THREE.Texture;
  spanishSail: THREE.Texture;
  dutchFlag: THREE.Texture;
  spanishFlag: THREE.Texture;
  dutchShield: THREE.Texture;
  spanishShield: THREE.Texture;
}): PieceMaterialLibrary {
  const gold = new THREE.MeshPhysicalMaterial({
    color: '#D9AE43',
    metalness: 0.88,
    roughness: 0.24,
    clearcoat: 0.35,
  });
  const silver = new THREE.MeshStandardMaterial({ color: '#C8CFD8', metalness: 0.82, roughness: 0.28 });
  const darkIron = new THREE.MeshStandardMaterial({ color: '#2E343B', metalness: 0.72, roughness: 0.42 });
  const ivory = new THREE.MeshStandardMaterial({ color: '#F5EFE0', metalness: 0.04, roughness: 0.62 });
  const skin = new THREE.MeshStandardMaterial({ color: '#E8BE9E', metalness: 0.02, roughness: 0.58 });
  const stone = new THREE.MeshStandardMaterial({ color: '#8E887E', metalness: 0.05, roughness: 0.86 });
  const wood = new THREE.MeshStandardMaterial({ color: '#6E4423', metalness: 0.04, roughness: 0.76 });
  const foam = new THREE.MeshStandardMaterial({ color: '#D7EDF5', metalness: 0.08, roughness: 0.34 });

  const dutchBlue = new THREE.MeshStandardMaterial({ color: '#1B3F8B', metalness: 0.08, roughness: 0.52 });
  const dutchOrange = new THREE.MeshStandardMaterial({ color: '#E86A17', metalness: 0.06, roughness: 0.48 });
  const dutchCoat = new THREE.MeshStandardMaterial({ color: '#171E2E', metalness: 0.1, roughness: 0.64 });
  const dutchSail = new THREE.MeshStandardMaterial({
    map: textures.dutchSail,
    side: THREE.DoubleSide,
    roughness: 0.78,
  });
  const dutchFlag = new THREE.MeshStandardMaterial({
    map: textures.dutchFlag,
    side: THREE.DoubleSide,
    roughness: 0.7,
  });
  const dutchShield = new THREE.MeshStandardMaterial({ map: textures.dutchShield, roughness: 0.38, metalness: 0.28 });
  const dutchHorse = new THREE.MeshStandardMaterial({ color: '#DCDAD4', metalness: 0.04, roughness: 0.65 });

  const spanishRed = new THREE.MeshStandardMaterial({ color: '#9E181E', metalness: 0.08, roughness: 0.48 });
  const spanishBrown = new THREE.MeshStandardMaterial({ color: '#4A2C1C', metalness: 0.04, roughness: 0.82 });
  const spanishSail = new THREE.MeshStandardMaterial({
    map: textures.spanishSail,
    side: THREE.DoubleSide,
    roughness: 0.78,
  });
  const spanishFlag = new THREE.MeshStandardMaterial({
    map: textures.spanishFlag,
    side: THREE.DoubleSide,
    roughness: 0.7,
  });
  const spanishShield = new THREE.MeshStandardMaterial({ map: textures.spanishShield, roughness: 0.38, metalness: 0.28 });
  const spanishHorse = new THREE.MeshStandardMaterial({ color: '#5A321B', metalness: 0.04, roughness: 0.68 });

  const pedestalDutch = new THREE.MeshStandardMaterial({ color: '#24344D', metalness: 0.22, roughness: 0.56 });
  const pedestalSpanish = new THREE.MeshStandardMaterial({ color: '#4E1C1E', metalness: 0.22, roughness: 0.56 });

  const all = [
    gold,
    silver,
    darkIron,
    ivory,
    skin,
    stone,
    wood,
    foam,
    dutchBlue,
    dutchOrange,
    dutchCoat,
    dutchSail,
    dutchFlag,
    dutchShield,
    dutchHorse,
    spanishRed,
    spanishBrown,
    spanishSail,
    spanishFlag,
    spanishShield,
    spanishHorse,
    pedestalDutch,
    pedestalSpanish,
  ];

  return {
    gold,
    silver,
    darkIron,
    ivory,
    skin,
    stone,
    wood,
    foam,
    dutchBlue,
    dutchOrange,
    dutchCoat,
    dutchSail,
    dutchFlag,
    dutchShield,
    dutchHorse,
    spanishRed,
    spanishBrown,
    spanishSail,
    spanishFlag,
    spanishShield,
    spanishHorse,
    pedestalDutch,
    pedestalSpanish,
    dispose: () => all.forEach((m) => m.dispose()),
  };
}

function addShadow(group: THREE.Object3D) {
  group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

function addPedestal(group: THREE.Group, mat: PieceMaterialLibrary, isDutch: boolean, radius = 0.36): number {
  const baseGeo = new THREE.CylinderGeometry(radius * 0.88, radius, 0.1, 20);
  const base = new THREE.Mesh(baseGeo, isDutch ? mat.pedestalDutch : mat.pedestalSpanish);
  base.position.y = 0.05;
  group.add(base);

  const ringGeo = new THREE.TorusGeometry(radius * 0.86, 0.022, 10, 24);
  const ring = new THREE.Mesh(ringGeo, mat.gold);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.1;
  group.add(ring);
  return 0.1;
}

/** Curved billowing sail geometry */
function createSailGeo(w: number, h: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(w, h, 8, 8);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / (w * 0.5);
    const ny = y / (h * 0.5);
    const billow = (1 - ny * ny * 0.65) * (1 - nx * nx * 0.25) * 0.12;
    pos.setZ(i, billow);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Pawn: Miniature Dutch Fluitschip / Spanish Galleon on sculpted sea waves! */
function buildShipPawn(isDutch: boolean, mat: PieceMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const topY = addPedestal(g, mat, isDutch, 0.35);

  // Foam wave collar
  const waveGeo = new THREE.TorusGeometry(0.24, 0.055, 8, 18);
  const wave = new THREE.Mesh(waveGeo, mat.foam);
  wave.rotation.x = Math.PI / 2;
  wave.scale.set(1.0, 1.32, 0.62);
  wave.position.y = topY + 0.02;
  g.add(wave);

  // Wooden ship hull
  const hullGeo = new THREE.CylinderGeometry(0.16, 0.1, 0.44, 10);
  hullGeo.rotateX(Math.PI / 2);
  hullGeo.scale(0.95, 0.65, 1.1);
  const hull = new THREE.Mesh(hullGeo, mat.wood);
  hull.position.y = topY + 0.11;
  g.add(hull);

  // Raised stern castle
  const stern = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.18), mat.wood);
  stern.position.set(0, topY + 0.19, -0.14);
  g.add(stern);

  // Bowsprit
  const sprit = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.26, 6), mat.wood);
  sprit.rotation.x = Math.PI * 0.36;
  sprit.position.set(0, topY + 0.19, 0.26);
  g.add(sprit);

  // Main mast
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.64, 8), mat.wood);
  mast.position.set(0, topY + 0.44, 0.02);
  g.add(mast);

  // Upper & lower yardarms
  const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.46, 6), mat.wood);
  yard.rotation.z = Math.PI / 2;
  yard.position.set(0, topY + 0.62, 0.02);
  g.add(yard);

  // Billowing painted sail (Orange Lion / Red Cross)
  const sail = new THREE.Mesh(createSailGeo(0.42, 0.42), isDutch ? mat.dutchSail : mat.spanishSail);
  sail.position.set(0, topY + 0.43, 0.04);
  g.add(sail);

  // Top pennant flag
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.13), isDutch ? mat.dutchFlag : mat.spanishFlag);
  flag.position.set(0.12, topY + 0.74, 0.02);
  g.add(flag);

  return g;
}

/** Rook: Stone Fortress Watchtower with battlements & heraldic shield */
function buildTowerRook(isDutch: boolean, mat: PieceMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const topY = addPedestal(g, mat, isDutch, 0.38);

  // Main tapered masonry tower
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.72, 16), mat.stone);
  body.position.y = topY + 0.36;
  g.add(body);

  // Upper rim collar
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.25, 0.12, 16), mat.stone);
  crown.position.y = topY + 0.76;
  g.add(crown);

  // 8 crenellations
  const crenelGeo = new THREE.BoxGeometry(0.1, 0.12, 0.08);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const merlon = new THREE.Mesh(crenelGeo, mat.stone);
    merlon.position.set(Math.sin(a) * 0.255, topY + 0.87, Math.cos(a) * 0.255);
    merlon.rotation.y = a;
    g.add(merlon);
  }

  // Dark arched doorway
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.04), mat.darkIron);
  door.position.set(0, topY + 0.11, 0.28);
  g.add(door);

  // Front heraldic shield
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.04), mat.gold);
  frame.position.set(0, topY + 0.45, 0.265);
  g.add(frame);
  const shield = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.24), isDutch ? mat.dutchShield : mat.spanishShield);
  shield.position.set(0, topY + 0.45, 0.288);
  g.add(shield);

  return g;
}

/** Knight: Mounted Armored Cavalryman on Warhorse with feathered plume */
function buildKnightCavalry(isDutch: boolean, mat: PieceMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const topY = addPedestal(g, mat, isDutch, 0.37);
  const horseMat = isDutch ? mat.dutchHorse : mat.spanishHorse;
  const clothMat = isDutch ? mat.dutchBlue : mat.spanishRed;
  const plumeMat = isDutch ? mat.dutchOrange : mat.spanishRed;

  // Horse torso
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.3, 6, 12), horseMat);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, topY + 0.36, -0.02);
  g.add(body);

  // Cloth barding / caparison draped over torso
  const barding = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.18, 0.38), clothMat);
  barding.position.set(0, topY + 0.33, -0.02);
  g.add(barding);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.39), mat.gold);
  trim.position.set(0, topY + 0.24, -0.02);
  g.add(trim);

  // 4 legs (front left rearing slightly!)
  const legGeo = new THREE.CylinderGeometry(0.035, 0.028, 0.32, 8);
  const legPositions: [number, number, number, number][] = [
    [-0.08, topY + 0.16, -0.17, 0.1],
    [0.08, topY + 0.16, -0.17, -0.05],
    [-0.08, topY + 0.16, 0.14, -0.08],
    [0.08, topY + 0.22, 0.18, -0.65],
  ];
  legPositions.forEach(([x, y, z, rx]) => {
    const leg = new THREE.Mesh(legGeo, horseMat);
    leg.position.set(x, y, z);
    leg.rotation.x = rx;
    g.add(leg);
  });

  // Arched neck & head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.1, 0.3, 10), horseMat);
  neck.rotation.x = 0.42;
  neck.position.set(0, topY + 0.52, 0.18);
  g.add(neck);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.24), horseMat);
  head.rotation.x = 0.38;
  head.position.set(0, topY + 0.64, 0.27);
  g.add(head);

  // Armored rider
  const riderTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.34, 10), mat.silver);
  riderTorso.position.set(0, topY + 0.6, -0.04);
  g.add(riderTorso);
  const cape = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.06), clothMat);
  cape.rotation.x = 0.28;
  cape.position.set(0, topY + 0.56, -0.18);
  g.add(cape);
  const riderHead = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), mat.silver);
  riderHead.position.set(0, topY + 0.85, -0.03);
  g.add(riderHead);

  // Sweeping feathered helmet plume (Orange for Hollanders, Crimson for Spanjaarden!)
  const plume = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.18, 5, 8), plumeMat);
  plume.rotation.x = -0.85;
  plume.position.set(0, topY + 0.96, -0.12);
  g.add(plume);

  // Raised lance/sword
  const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.014, 0.44, 6), mat.silver);
  blade.rotation.x = -0.35;
  blade.position.set(0.16, topY + 0.78, 0.05);
  g.add(blade);

  return g;
}

/** Bishop: Golden-Halo Clergy with ornate Mitre & Golden Crozier */
function buildBishopClergy(isDutch: boolean, mat: PieceMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const topY = addPedestal(g, mat, isDutch, 0.35);
  const robeMat = isDutch ? mat.dutchBlue : mat.spanishRed;

  // Bell-shaped draped vestment
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.26, 0.0),
    new THREE.Vector2(0.22, 0.28),
    new THREE.Vector2(0.16, 0.62),
    new THREE.Vector2(0.13, 0.72),
    new THREE.Vector2(0.0, 0.72),
  ];
  const robe = new THREE.Mesh(new THREE.LatheGeometry(pts, 18), robeMat);
  robe.position.y = topY;
  g.add(robe);

  // Gold stole down center
  const stole = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.68, 0.34), mat.gold);
  stole.position.set(0, topY + 0.36, 0.0);
  g.add(stole);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), mat.skin);
  head.position.set(0, topY + 0.82, 0);
  g.add(head);

  // Golden Halo ring behind head!
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 8, 24), mat.gold);
  halo.position.set(0, topY + 0.88, -0.06);
  g.add(halo);

  // Ornate Mitre
  const mitre = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 8), mat.ivory);
  mitre.scale.set(1, 1, 0.75);
  mitre.position.set(0, topY + 1.01, 0);
  g.add(mitre);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.018, 8, 16), mat.gold);
  band.rotation.x = Math.PI / 2;
  band.position.set(0, topY + 0.9, 0);
  g.add(band);

  // Tall Golden Crozier Staff
  const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.05, 8), mat.gold);
  staff.position.set(0.22, topY + 0.54, 0.08);
  g.add(staff);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.016, 8, 16, Math.PI * 1.45), mat.gold);
  hook.position.set(0.22, topY + 1.08, 0.08);
  hook.rotation.y = Math.PI / 2;
  g.add(hook);

  return g;
}

/** Queen: Golden-Age Queen in Baroque Gown, Ruff Collar & Crown */
function buildQueenMonarch(isDutch: boolean, mat: PieceMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const topY = addPedestal(g, mat, isDutch, 0.37);
  const gownMat = isDutch ? mat.dutchBlue : mat.spanishRed;

  // Wide flared baroque gown
  const skirtPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.32, 0.0),
    new THREE.Vector2(0.28, 0.22),
    new THREE.Vector2(0.19, 0.54),
    new THREE.Vector2(0.11, 0.62),
    new THREE.Vector2(0.0, 0.62),
  ];
  const skirt = new THREE.Mesh(new THREE.LatheGeometry(skirtPts, 20), gownMat);
  skirt.position.y = topY;
  g.add(skirt);

  // Contrasting ivory/gold front panel
  const panel = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.58, 8, 1, false, -0.5, 1.0), mat.ivory);
  panel.position.set(0, topY + 0.29, 0.08);
  g.add(panel);

  // Bodice
  const bodice = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.26, 12), gownMat);
  bodice.position.y = topY + 0.72;
  g.add(bodice);

  // White lace Ruff Collar (molenkraag)
  const ruff = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.036, 10, 20), mat.ivory);
  ruff.rotation.x = Math.PI / 2;
  ruff.position.y = topY + 0.85;
  g.add(ruff);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), mat.skin);
  head.position.y = topY + 0.96;
  g.add(head);

  // Hair halo/bun
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.108, 12, 10), mat.spanishBrown);
  hair.position.set(0, topY + 0.98, -0.035);
  g.add(hair);

  // Jeweled Golden Crown
  const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.075, 0.08, 10), mat.gold);
  crownBase.position.y = topY + 1.09;
  g.add(crownBase);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.08, 6), mat.gold);
    tip.position.set(Math.sin(a) * 0.076, topY + 1.15, Math.cos(a) * 0.076);
    g.add(tip);
  }

  // Front shield accent
  const shield = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.2), isDutch ? mat.dutchShield : mat.spanishShield);
  shield.position.set(0, topY + 0.36, 0.27);
  shield.rotation.x = -0.22;
  g.add(shield);

  return g;
}

/** King: Dutch Stadtholder (plumed hat + orange sash) vs Spanish Monarch (velvet cape + imperial crown) */
function buildKingMonarch(isDutch: boolean, mat: PieceMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const topY = addPedestal(g, mat, isDutch, 0.39);
  const cloakMat = isDutch ? mat.dutchCoat : mat.spanishRed;

  // Tall regal silhouette (cloak body)
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.32, 0.0),
    new THREE.Vector2(0.28, 0.35),
    new THREE.Vector2(0.22, 0.78),
    new THREE.Vector2(0.14, 0.9),
    new THREE.Vector2(0.0, 0.9),
  ];
  const cloak = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), cloakMat);
  cloak.position.y = topY;
  g.add(cloak);

  // Diagonal sash / gold chain
  const sash = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.76, 0.36), isDutch ? mat.dutchOrange : mat.gold);
  sash.rotation.z = 0.36;
  sash.position.set(0, topY + 0.56, 0.04);
  g.add(sash);

  // Prominent pleated white ruff collar (molenkraag)
  const ruff = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.042, 10, 22), mat.ivory);
  ruff.rotation.x = Math.PI / 2;
  ruff.position.y = topY + 0.94;
  g.add(ruff);

  // Head + regal beard
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.118, 14, 12), mat.skin);
  head.position.y = topY + 1.07;
  g.add(head);
  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.14, 10), mat.spanishBrown);
  beard.rotation.x = Math.PI;
  beard.position.set(0, topY + 0.98, 0.06);
  g.add(beard);

  if (isDutch) {
    // Iconic Dutch Stadtholder broad-brimmed Cavalier hat + white ostrich plume!
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.03, 20), mat.darkIron);
    brim.rotation.z = -0.14;
    brim.position.set(0, topY + 1.18, 0);
    g.add(brim);
    const crownHat = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.14, 16), mat.darkIron);
    crownHat.rotation.z = -0.14;
    crownHat.position.set(0.01, topY + 1.26, 0);
    g.add(crownHat);
    const feather1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.28, 6, 8), mat.ivory);
    feather1.rotation.z = -1.1;
    feather1.position.set(-0.1, topY + 1.32, 0.04);
    g.add(feather1);
  } else {
    // Imperial Spanish Gold Crown + Cross Finial!
    const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.11, 12), mat.gold);
    crownBase.position.y = topY + 1.2;
    g.add(crownBase);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), mat.spanishRed);
    dome.scale.y = 0.8;
    dome.position.y = topY + 1.24;
    g.add(dome);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), mat.gold);
    orb.position.y = topY + 1.36;
    g.add(orb);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.09, 0.018), mat.gold);
    crossV.position.y = topY + 1.43;
    g.add(crossV);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, 0.018), mat.gold);
    crossH.position.y = topY + 1.44;
    g.add(crossH);
  }

  // Golden Scepter
  const scepter = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.62, 8), mat.gold);
  scepter.rotation.z = -0.22;
  scepter.position.set(-0.24, topY + 0.66, 0.16);
  g.add(scepter);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), mat.gold);
  finial.position.set(-0.31, topY + 0.96, 0.16);
  g.add(finial);

  return g;
}

export function buildHistoricalPiece(type: PieceSymbol, color: Color, mat: PieceMaterialLibrary): THREE.Group {
  const isDutch = color === 'w';
  let g: THREE.Group;
  switch (type) {
    case 'p':
      g = buildShipPawn(isDutch, mat);
      break;
    case 'r':
      g = buildTowerRook(isDutch, mat);
      break;
    case 'n':
      g = buildKnightCavalry(isDutch, mat);
      break;
    case 'b':
      g = buildBishopClergy(isDutch, mat);
      break;
    case 'q':
      g = buildQueenMonarch(isDutch, mat);
      break;
    case 'k':
    default:
      g = buildKingMonarch(isDutch, mat);
      break;
  }
  // White (Hollanders) face -Z (toward Black), Black (Spanjaarden) face +Z (toward White)
  g.rotation.y = isDutch ? Math.PI : 0;
  addShadow(g);
  return g;
}
