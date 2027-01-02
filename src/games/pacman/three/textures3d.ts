import * as THREE from 'three';
import type { DioramaWallStyle } from './themes3d';

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(size = 256): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

function finalizeTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createWallTexture(style: DioramaWallStyle): THREE.CanvasTexture {
  const size = 256;
  const { canvas, ctx } = makeCanvas(size);
  const rand = seededRand(style.length * 1337 + 42);

  if (style === 'cheese_castle') {
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#FFE47A');
    grad.addColorStop(0.55, '#F6C445');
    grad.addColorStop(1, '#DC9A21');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle rind texture speckles
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,250,210,0.16)' : 'rgba(180,110,15,0.12)';
      ctx.beginPath();
      ctx.arc(rand() * size, rand() * size, 1 + rand() * 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Carved Swiss cheese holes with inner highlight + shadow
    const holes = [
      [58, 72, 26],
      [182, 64, 18],
      [124, 146, 30],
      [52, 198, 20],
      [208, 192, 24],
      [112, 42, 14],
    ];
    for (const [x, y, r] of holes) {
      const hg = ctx.createRadialGradient(x - r * 0.25, y - r * 0.25, r * 0.1, x, y, r);
      hg.addColorStop(0, '#C77A12');
      hg.addColorStop(0.7, '#E0931B');
      hg.addColorStop(1, '#B3670A');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 243, 175, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, r + 1.5, Math.PI * 0.1, Math.PI * 0.9);
      ctx.stroke();
    }

    // Bevel border
    ctx.strokeStyle = 'rgba(255, 247, 196, 0.45)';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, size - 8, size - 8);
  } else if (style === 'cookie_labyrinth') {
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#E3AE6B');
    grad.addColorStop(0.42, '#CE904C');
    grad.addColorStop(0.46, '#4B2814');
    grad.addColorStop(0.6, '#3B1E0D');
    grad.addColorStop(0.64, '#CE904C');
    grad.addColorStop(1, '#AF7235');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Baked biscuit crumb grain
    for (let i = 0; i < 650; i++) {
      const y = rand() * size;
      if (y > size * 0.45 && y < size * 0.62) continue;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,226,176,0.22)' : 'rgba(120,68,28,0.22)';
      ctx.fillRect(rand() * size, y, 2 + rand() * 3, 2 + rand() * 3);
    }

    // Chocolate chips on biscuit layers
    const chips = [
      [44, 42, 13],
      [112, 62, 15],
      [196, 48, 12],
      [74, 92, 10],
      [216, 94, 14],
      [54, 198, 14],
      [126, 214, 16],
      [204, 198, 13],
      [158, 178, 11],
    ];
    for (const [x, y, r] of chips) {
      ctx.fillStyle = '#3E2111';
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.8, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 224, 185, 0.28)';
      ctx.beginPath();
      ctx.ellipse(x - r * 0.28, y - r * 0.25, r * 0.35, r * 0.22, -0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === 'chocolate_fortress') {
    ctx.fillStyle = '#5B341C';
    ctx.fillRect(0, 0, size, size);

    // Embossed 2×2 chocolate bar tiles with caramel seam
    const pad = 12;
    const half = size / 2;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        const x = c * half + pad;
        const y = r * half + pad;
        const w = half - pad * 2;
        const h = half - pad * 2;
        ctx.fillStyle = '#6D3F22';
        ctx.fillRect(x, y, w, h);

        // Inner raised bevel
        ctx.fillStyle = '#87512E';
        ctx.fillRect(x + 8, y + 8, w - 16, h - 16);
        ctx.strokeStyle = 'rgba(255, 215, 170, 0.28)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x + 4, y + h - 4);
        ctx.lineTo(x + 4, y + 4);
        ctx.lineTo(x + w - 4, y + 4);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(30, 12, 4, 0.55)';
        ctx.beginPath();
        ctx.moveTo(x + w - 4, y + 4);
        ctx.lineTo(x + w - 4, y + h - 4);
        ctx.lineTo(x + 4, y + h - 4);
        ctx.stroke();
      }
    }

    // Caramel ribbon accent along bottom
    const cg = ctx.createLinearGradient(0, size * 0.72, 0, size);
    cg.addColorStop(0, 'rgba(217, 138, 43, 0)');
    cg.addColorStop(0.5, 'rgba(217, 138, 43, 0.55)');
    cg.addColorStop(1, 'rgba(180, 102, 22, 0.72)');
    ctx.fillStyle = cg;
    ctx.fillRect(0, size * 0.72, size, size * 0.28);
  } else if (style === 'candy_garden') {
    const pastel = ['#F9A8D4', '#A7F3D0', '#FDE68A', '#BFDBFE', '#DDD6FE', '#FECACA'];
    ctx.fillStyle = '#FFF7FB';
    ctx.fillRect(0, 0, size, size);

    const rows = 4;
    const rh = size / rows;
    for (let r = 0; r < rows; r++) {
      const cols = 3;
      const cw = size / cols;
      const offset = r % 2 === 0 ? 0 : cw * 0.5;
      for (let c = -1; c <= cols; c++) {
        const bx = c * cw + offset + 4;
        const by = r * rh + 4;
        ctx.fillStyle = pastel[(r * 3 + c + 6) % pastel.length];
        ctx.beginPath();
        ctx.roundRect(bx, by, cw - 8, rh - 8, 12);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.beginPath();
        ctx.roundRect(bx + 8, by + 6, cw - 24, (rh - 16) * 0.28, 6);
        ctx.fill();
      }
    }

    // Sugar sprinkles
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = pastel[Math.floor(rand() * pastel.length)];
      ctx.save();
      ctx.translate(rand() * size, rand() * size);
      ctx.rotate(rand() * Math.PI);
      ctx.fillRect(-4, -1.5, 8, 3);
      ctx.restore();
    }
  } else if (style === 'old_mouse_castle') {
    ctx.fillStyle = '#59615B';
    ctx.fillRect(0, 0, size, size);

    // Ancient stone blocks with moss seams
    const rows = 4;
    const rh = size / rows;
    for (let r = 0; r < rows; r++) {
      const cols = 3;
      const cw = size / cols;
      const offset = r % 2 === 0 ? 0 : cw * 0.45;
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + offset + 3;
        const y = r * rh + 3;
        const tone = 115 + Math.floor(rand() * 38);
        ctx.fillStyle = `rgb(${tone}, ${tone + 4}, ${tone - 3})`;
        ctx.beginPath();
        ctx.roundRect(x, y, cw - 6, rh - 6, 7);
        ctx.fill();

        // Subtle stone speckling
        for (let k = 0; k < 12; k++) {
          ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.1)' : 'rgba(20,25,20,0.18)';
          ctx.fillRect(x + rand() * (cw - 12), y + rand() * (rh - 12), 4, 4);
        }
      }
    }

    // Moss tufts near bottom & crevices
    for (let i = 0; i < 38; i++) {
      const mx = rand() * size;
      const my = size - rand() * 78;
      ctx.fillStyle = rand() > 0.4 ? 'rgba(74, 128, 69, 0.58)' : 'rgba(104, 158, 86, 0.46)';
      ctx.beginPath();
      ctx.arc(mx, my, 6 + rand() * 14, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // moonlit_pantry: warm wooden wainscot panels + flour dust + aged brick strip
    ctx.fillStyle = '#6D4F38';
    ctx.fillRect(0, 0, size, size);

    // Vertical wood planks
    const planks = 6;
    const pw = size / planks;
    for (let i = 0; i < planks; i++) {
      const tone = 110 + Math.floor(rand() * 24);
      ctx.fillStyle = `rgb(${tone}, ${Math.round(tone * 0.72)}, ${Math.round(tone * 0.48)})`;
      ctx.fillRect(i * pw + 2, 0, pw - 4, size);
      // Wood grain lines
      for (let g = 0; g < 6; g++) {
        ctx.strokeStyle = 'rgba(55, 32, 16, 0.16)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(i * pw + 6 + rand() * (pw - 12), 0);
        ctx.lineTo(i * pw + 6 + rand() * (pw - 12), size);
        ctx.stroke();
      }
    }

    // Horizontal trim molding
    ctx.fillStyle = '#4B3222';
    ctx.fillRect(0, 0, size, 18);
    ctx.fillRect(0, size - 22, size, 22);
    ctx.fillStyle = '#8F6A4A';
    ctx.fillRect(0, 18, size, 6);

    // Soft flour dust near bottom
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = 'rgba(248, 244, 232, 0.12)';
      ctx.beginPath();
      ctx.arc(rand() * size, size - rand() * 90, 2 + rand() * 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return finalizeTexture(canvas);
}

export function createFloorTexture(baseHex: string, altHex: string, style: DioramaWallStyle): THREE.CanvasTexture {
  const size = 256;
  const { canvas, ctx } = makeCanvas(size);
  const rand = seededRand(9001 + style.length * 17);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const cells = 4;
  const cs = size / cells;
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? baseHex : altHex;
      ctx.fillRect(c * cs, r * cs, cs, cs);
      ctx.strokeStyle = 'rgba(0,0,0,0.14)';
      ctx.lineWidth = 2;
      ctx.strokeRect(c * cs + 1, r * cs + 1, cs - 2, cs - 2);
    }
  }

  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.055)';
    ctx.fillRect(rand() * size, rand() * size, 3, 3);
  }

  return finalizeTexture(canvas, 7, 7.75);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const { canvas, ctx } = makeCanvas(size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.52)');
  grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.18)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const { canvas, ctx } = makeCanvas(size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.32, 'rgba(255, 255, 255, 0.65)');
  grad.addColorStop(0.7, 'rgba(255, 255, 255, 0.12)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
