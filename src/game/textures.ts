import * as THREE from 'three';

export interface ProceduralTextures {
  cobbleMap: THREE.CanvasTexture;
  cobbleBump: THREE.CanvasTexture;
  outerSnowMap: THREE.CanvasTexture;
  woodPlankMap: THREE.CanvasTexture;
  roofShingleMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  glowHaloMap: THREE.CanvasTexture;
  dispose: () => void;
}

function configureTexture(
  tex: THREE.CanvasTexture,
  maxAniso: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAniso: number): ProceduralTextures {
  // 1. Warm alpine cobblestone road texture + bump map
  const cobbleCanvas = document.createElement('canvas');
  cobbleCanvas.width = 512;
  cobbleCanvas.height = 512;
  const ctx = cobbleCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Mortar base (snow-dusted slate mortar)
  ctx.fillStyle = '#535d6e';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#282828';
  bCtx.fillRect(0, 0, 512, 512);

  const rows = 12;
  const cols = 8;
  const rowH = 512 / rows;
  const colW = 512 / cols;

  // Deterministic pseudo-random helper
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset + 3;
      const y = r * rowH + 3;
      const w = colW - 6;
      const h = rowH - 6;

      const shade = 74 + Math.floor(rand() * 28);
      const warmShift = Math.floor(rand() * 14) - 5;
      ctx.fillStyle = `rgb(${shade + warmShift}, ${shade + 4}, ${shade + 12})`;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 6);
      ctx.fill();

      // Subtle bevel highlight on top-left of stone
      ctx.strokeStyle = 'rgba(218, 232, 248, 0.14)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Light frost dust inside some crevices
      if (rand() > 0.65) {
        ctx.fillStyle = 'rgba(225, 238, 252, 0.14)';
        ctx.fillRect(x + 2, y + 2, w - 4, 4);
      }

      const bVal = 175 + Math.floor(rand() * 55);
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.beginPath();
      bCtx.roundRect(x + 1, y + 1, w - 2, h - 2, 5);
      bCtx.fill();
    }
  }

  const cobbleMap = configureTexture(
    new THREE.CanvasTexture(cobbleCanvas),
    maxAniso,
    true,
    9,
    9,
  );
  const cobbleBump = configureTexture(
    new THREE.CanvasTexture(bumpCanvas),
    maxAniso,
    false,
    9,
    9,
  );

  // 2. Soft windswept alpine snowfield texture (outer countryside ground)
  const snowCanvas = document.createElement('canvas');
  snowCanvas.width = 512;
  snowCanvas.height = 512;
  const sCtx = snowCanvas.getContext('2d')!;
  sCtx.fillStyle = '#dde9f7';
  sCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 160; i++) {
    const gx = rand() * 512;
    const gy = rand() * 512;
    const gr = 24 + rand() * 72;
    const grad = sCtx.createRadialGradient(gx, gy, 2, gx, gy, gr);
    const bright = rand() > 0.45;
    grad.addColorStop(
      0,
      bright ? 'rgba(255, 255, 255, 0.35)' : 'rgba(176, 198, 224, 0.25)',
    );
    grad.addColorStop(1, 'rgba(220, 232, 246, 0)');
    sCtx.fillStyle = grad;
    sCtx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
  }
  // Crisp snow sparkle specks
  for (let i = 0; i < 420; i++) {
    const sx = rand() * 512;
    const sy = rand() * 512;
    sCtx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    sCtx.fillRect(sx, sy, 2, 2);
  }

  const outerSnowMap = configureTexture(
    new THREE.CanvasTexture(snowCanvas),
    maxAniso,
    true,
    14,
    14,
  );

  // 3. Cozy cabin timber plank texture
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 256;
  woodCanvas.height = 256;
  const wCtx = woodCanvas.getContext('2d')!;
  wCtx.fillStyle = '#7c4d32';
  wCtx.fillRect(0, 0, 256, 256);
  const plankCount = 8;
  const pH = 256 / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const y = p * pH;
    const tone = Math.floor(rand() * 18) - 9;
    wCtx.fillStyle = `rgb(${124 + tone}, ${77 + Math.floor(tone * 0.7)}, ${50 + Math.floor(tone * 0.5)})`;
    wCtx.fillRect(0, y + 1, 256, pH - 2);
    wCtx.fillStyle = 'rgba(42, 22, 12, 0.38)';
    wCtx.fillRect(0, y, 256, 2);
    for (let g = 0; g < 6; g++) {
      wCtx.fillStyle = 'rgba(55, 30, 16, 0.14)';
      wCtx.fillRect(0, y + 4 + rand() * (pH - 8), 256, 1.5);
    }
  }
  const woodPlankMap = configureTexture(
    new THREE.CanvasTexture(woodCanvas),
    maxAniso,
    true,
    2,
    2,
  );

  // 4. Slate / wood roof shingle texture
  const roofCanvas = document.createElement('canvas');
  roofCanvas.width = 256;
  roofCanvas.height = 256;
  const rCtx = roofCanvas.getContext('2d')!;
  rCtx.fillStyle = '#47363a';
  rCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 10; row++) {
    const y = row * 26;
    const off = (row % 2) * 16;
    for (let col = -1; col < 9; col++) {
      const x = col * 32 + off;
      const d = Math.floor(rand() * 16) - 8;
      rCtx.fillStyle = `rgb(${82 + d}, ${58 + d}, ${62 + d})`;
      rCtx.fillRect(x + 1, y + 1, 30, 24);
    }
  }
  const roofShingleMap = configureTexture(
    new THREE.CanvasTexture(roofCanvas),
    maxAniso,
    true,
    2,
    2,
  );

  // 5. Soft radial contact shadow plane
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const shCtx = shadowCanvas.getContext('2d')!;
  const shGrad = shCtx.createRadialGradient(64, 64, 12, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(14, 22, 38, 0.62)');
  shGrad.addColorStop(0.55, 'rgba(14, 22, 38, 0.28)');
  shGrad.addColorStop(1, 'rgba(14, 22, 38, 0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(shadowCanvas);
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;
  contactShadowMap.needsUpdate = true;

  // 6. Warm radial lamp / lantern glow halo
  const haloCanvas = document.createElement('canvas');
  haloCanvas.width = 128;
  haloCanvas.height = 128;
  const hCtx = haloCanvas.getContext('2d')!;
  const hGrad = hCtx.createRadialGradient(64, 64, 2, 64, 64, 62);
  hGrad.addColorStop(0, 'rgba(255, 224, 150, 0.85)');
  hGrad.addColorStop(0.35, 'rgba(255, 184, 92, 0.35)');
  hGrad.addColorStop(1, 'rgba(255, 160, 60, 0)');
  hCtx.fillStyle = hGrad;
  hCtx.fillRect(0, 0, 128, 128);
  const glowHaloMap = new THREE.CanvasTexture(haloCanvas);
  glowHaloMap.colorSpace = THREE.SRGBColorSpace;
  glowHaloMap.needsUpdate = true;

  return {
    cobbleMap,
    cobbleBump,
    outerSnowMap,
    woodPlankMap,
    roofShingleMap,
    contactShadowMap,
    glowHaloMap,
    dispose: () => {
      cobbleMap.dispose();
      cobbleBump.dispose();
      outerSnowMap.dispose();
      woodPlankMap.dispose();
      roofShingleMap.dispose();
      contactShadowMap.dispose();
      glowHaloMap.dispose();
    },
  };
}
