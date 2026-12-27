import * as THREE from 'three';

function finishColorTex(canvas: HTMLCanvasElement, maxAniso: number, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAniso));
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  return tex;
}

/** Weathered stone/sandstone texture for light chess squares */
export function createLightSquareTexture(maxAniso: number): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, s, s);
  g.addColorStop(0, '#E2C99E');
  g.addColorStop(0.5, '#D3B686');
  g.addColorStop(1, '#C3A270');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * s;
    const y = Math.random() * s;
    const r = 0.6 + Math.random() * 2.4;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,244,218,0.14)' : 'rgba(110,78,42,0.1)';
    ctx.fillRect(x, y, r, r);
  }
  // Subtle stone veins & edge wear
  ctx.strokeStyle = 'rgba(120,86,50,0.14)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(Math.random() * s, Math.random() * s);
    ctx.bezierCurveTo(Math.random() * s, Math.random() * s, Math.random() * s, Math.random() * s, Math.random() * s, Math.random() * s);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(70,48,24,0.28)';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, s - 6, s - 6);
  return finishColorTex(c, maxAniso);
}

/** Aged walnut/dark coastal stone texture for dark chess squares */
export function createDarkSquareTexture(maxAniso: number): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, s, s);
  g.addColorStop(0, '#6B513B');
  g.addColorStop(0.5, '#58412E');
  g.addColorStop(1, '#463324');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * s;
    const y = Math.random() * s;
    ctx.fillStyle = Math.random() > 0.45 ? 'rgba(30,18,10,0.16)' : 'rgba(170,136,96,0.1)';
    ctx.fillRect(x, y, 1 + Math.random() * 2.5, 1 + Math.random() * 2);
  }
  ctx.strokeStyle = 'rgba(22,14,8,0.38)';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, s - 6, s - 6);
  return finishColorTex(c, maxAniso);
}

/** Weathered coastal harbor quay masonry texture */
export function createQuayStoneTexture(maxAniso: number, repeatX = 3, repeatY = 1): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#3C3934';
  ctx.fillRect(0, 0, w, h);

  const rows = 4;
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const cw = w / cols;
    const offset = r % 2 === 1 ? cw / 2 : 0;
    for (let col = -1; col <= cols; col++) {
      const bx = col * cw + offset;
      const by = r * rh;
      const shade = 78 + Math.floor(Math.random() * 34);
      const warm = Math.floor(Math.random() * 14);
      ctx.fillStyle = `rgb(${shade + warm}, ${shade + 4}, ${shade - 4})`;
      ctx.fillRect(bx + 4, by + 4, cw - 8, rh - 8);
      // Slight mossy dampness along lower stones
      if (r >= 2) {
        ctx.fillStyle = `rgba(38, 66, 52, ${0.14 + Math.random() * 0.16})`;
        ctx.fillRect(bx + 4, by + rh * 0.55, cw - 8, rh * 0.42);
      }
      // Grain speckles
      for (let i = 0; i < 60; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,245,220,0.08)' : 'rgba(15,12,8,0.16)';
        ctx.fillRect(bx + 5 + Math.random() * (cw - 10), by + 5 + Math.random() * (rh - 10), 2, 2);
      }
    }
  }
  return finishColorTex(c, maxAniso, repeatX, repeatY);
}

/** Engraved brass nameplate plaque: "Hollanders vs Spanjaarden" */
export function createPlaqueTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 220;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#D7B264');
  g.addColorStop(0.28, '#B88D3E');
  g.addColorStop(0.6, '#8B6524');
  g.addColorStop(1, '#5D4014');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Subtle brushed metal horizontal streaks
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,240,190,0.06)' : 'rgba(30,18,5,0.08)';
    ctx.fillRect(0, Math.random() * h, w, 1.5);
  }

  // Ornate inner frame
  ctx.strokeStyle = '#3B250A';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.strokeStyle = '#F2D68A';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, w - 56, h - 56);

  // Corner rivets
  for (const [rx, ry] of [[44, 44], [w - 44, 44], [44, h - 44], [w - 44, h - 44]]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#3C270B';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(rx - 1.5, ry - 1.5, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#F3D890';
    ctx.fill();
  }

  // Engraved serif title
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic bold 72px Georgia, "Times New Roman", serif';
  ctx.fillStyle = 'rgba(255,236,180,0.42)';
  ctx.fillText('Hollanders vs Spanjaarden', w / 2, h / 2 + 4);
  ctx.fillStyle = '#241504';
  ctx.fillText('Hollanders vs Spanjaarden', w / 2, h / 2);

  return finishColorTex(c, maxAniso);
}

/** Heraldic shield texture (Dutch golden lion on royal blue OR Spanish crest on crimson) */
export function createShieldTexture(side: 'dutch' | 'spanish', maxAniso: number): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  if (side === 'dutch') {
    const g = ctx.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, '#1C3E82');
    g.addColorStop(1, '#0F2352');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    // Gold border
    ctx.strokeStyle = '#E5B94C';
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, s - 22, s - 22);
    // Stylized golden rampant lion
    ctx.fillStyle = '#F4C542';
    ctx.strokeStyle = '#6B460B';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(128, 134, 28, 52, -0.18, 0, Math.PI * 2); // body
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(136, 78, 22, 0, Math.PI * 2); // head + mane
    ctx.fill();
    ctx.stroke();
    // Crown
    ctx.beginPath();
    ctx.moveTo(118, 60);
    ctx.lineTo(124, 42);
    ctx.lineTo(136, 54);
    ctx.lineTo(148, 42);
    ctx.lineTo(154, 60);
    ctx.closePath();
    ctx.fill();
    // Forepaw + sword + hind legs + tail
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#F4C542';
    ctx.beginPath();
    ctx.moveTo(120, 106);
    ctx.lineTo(80, 92);
    ctx.moveTo(118, 128);
    ctx.lineTo(78, 138);
    ctx.moveTo(122, 178);
    ctx.lineTo(94, 212);
    ctx.moveTo(142, 178);
    ctx.lineTo(154, 216);
    ctx.moveTo(152, 148);
    ctx.quadraticCurveTo(192, 132, 178, 86);
    ctx.stroke();
    // Tiny sword glint
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(80, 92);
    ctx.lineTo(62, 52);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#8F161D';
    ctx.fillRect(0, 0, s, s);
    // Gold quartering (Castile/Leon)
    ctx.fillStyle = '#D99B26';
    ctx.fillRect(22, 22, s / 2 - 22, s / 2 - 22);
    ctx.fillRect(s / 2, s / 2, s / 2 - 22, s / 2 - 22);
    ctx.strokeStyle = '#E8BE54';
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, s - 22, s - 22);
    // Castle silhouettes
    const drawCastle = (cx: number, cy: number, col: string) => {
      ctx.fillStyle = col;
      ctx.fillRect(cx - 24, cy - 8, 48, 36);
      ctx.fillRect(cx - 24, cy - 24, 14, 16);
      ctx.fillRect(cx - 7, cy - 28, 14, 20);
      ctx.fillRect(cx + 10, cy - 24, 14, 16);
    };
    drawCastle(80, 82, '#8F161D');
    drawCastle(176, 174, '#8F161D');
    drawCastle(176, 82, '#F4C542');
    drawCastle(80, 174, '#F4C542');
    // Center royal escutcheon
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, 24, 0, Math.PI * 2);
    ctx.fillStyle = '#1C3E82';
    ctx.fill();
    ctx.strokeStyle = '#F4C542';
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  return finishColorTex(c, maxAniso);
}

/** Ship sail canvas texture: Dutch orange lion OR Spanish crimson cross */
export function createSailTexture(side: 'dutch' | 'spanish', maxAniso: number): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, s);
  g.addColorStop(0, '#FAF0D9');
  g.addColorStop(1, '#E6D2AB');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  // Linen seams
  ctx.strokeStyle = 'rgba(130,100,62,0.18)';
  ctx.lineWidth = 2;
  for (let x = 32; x < s; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, s);
    ctx.stroke();
  }

  if (side === 'dutch') {
    // Bold Dutch Orange Lion emblem
    ctx.fillStyle = '#E06612';
    ctx.strokeStyle = '#8A3306';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(128, 134, 30, 56, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(136, 72, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#E06612';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(118, 102);
    ctx.lineTo(74, 86);
    ctx.moveTo(118, 130);
    ctx.lineTo(76, 144);
    ctx.moveTo(120, 180);
    ctx.lineTo(90, 218);
    ctx.moveTo(142, 180);
    ctx.lineTo(156, 220);
    ctx.moveTo(154, 150);
    ctx.quadraticCurveTo(198, 128, 182, 74);
    ctx.stroke();
  } else {
    // Bold Spanish Crimson Cross Pattee
    ctx.fillStyle = '#A8121B';
    ctx.beginPath();
    // Vertical flared arms
    ctx.moveTo(106, 44);
    ctx.lineTo(150, 44);
    ctx.lineTo(138, 114);
    ctx.lineTo(208, 104);
    ctx.lineTo(208, 152);
    ctx.lineTo(138, 142);
    ctx.lineTo(150, 212);
    ctx.lineTo(106, 212);
    ctx.lineTo(118, 142);
    ctx.lineTo(48, 152);
    ctx.lineTo(48, 104);
    ctx.lineTo(118, 114);
    ctx.closePath();
    ctx.fill();
  }
  return finishColorTex(c, maxAniso);
}

/** Waving flag texture: Dutch tricolor or Spanish royal flag */
export function createFlagTexture(side: 'dutch' | 'spanish', maxAniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 160;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  if (side === 'dutch') {
    ctx.fillStyle = '#B81D24';
    ctx.fillRect(0, 0, w, h / 3);
    ctx.fillStyle = '#F7F5EE';
    ctx.fillRect(0, h / 3, w, h / 3);
    ctx.fillStyle = '#1D428A';
    ctx.fillRect(0, (h * 2) / 3, w, h / 3);
  } else {
    ctx.fillStyle = '#AA151B';
    ctx.fillRect(0, 0, w, h * 0.25);
    ctx.fillStyle = '#F1BF00';
    ctx.fillRect(0, h * 0.25, w, h * 0.5);
    ctx.fillStyle = '#AA151B';
    ctx.fillRect(0, h * 0.75, w, h * 0.25);
    // Small royal crest badge
    ctx.fillStyle = '#8F161D';
    ctx.beginPath();
    ctx.roundRect(w * 0.24, h * 0.34, 34, 48, 8);
    ctx.fill();
    ctx.strokeStyle = '#6E470A';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  return finishColorTex(c, maxAniso);
}

/** Warm Golden-Hour Coastal Sky Dome matching the user's painting */
export function createCoastalSkyTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.0, '#1D3C63');
  g.addColorStop(0.28, '#4F779B');
  g.addColorStop(0.46, '#D9A773');
  g.addColorStop(0.55, '#F5C47A');
  g.addColorStop(0.62, '#355A6B');
  g.addColorStop(1.0, '#0C1E2B');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Soft warm clouds near horizon
  for (let i = 0; i < 45; i++) {
    const cx = Math.random() * w;
    const cy = h * (0.28 + Math.random() * 0.24);
    const rx = 50 + Math.random() * 140;
    const ry = 10 + Math.random() * 24;
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    cg.addColorStop(0, 'rgba(255,228,176,0.22)');
    cg.addColorStop(1, 'rgba(255,210,145,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glowing sunset disc behind right/horizon
  const sun = ctx.createRadialGradient(w * 0.72, h * 0.5, 6, w * 0.72, h * 0.5, 160);
  sun.addColorStop(0, 'rgba(255,248,214,0.9)');
  sun.addColorStop(0.25, 'rgba(255,204,116,0.45)');
  sun.addColorStop(1, 'rgba(255,170,80,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
