import * as THREE from 'three';
import { createMulberry32 } from '../pipeline/rfc8785';

export interface TerrariumTextures {
  condensationRoughness: THREE.CanvasTexture;
  condensationNormal: THREE.CanvasTexture;
  soilCutawayMap: THREE.CanvasTexture;
  soilBumpMap: THREE.CanvasTexture;
  walnutWoodMap: THREE.CanvasTexture;
  brassBrushMap: THREE.CanvasTexture;
  particleSoftDot: THREE.CanvasTexture;
  updateCondensation: (humidityLevel: number) => void;
}

export function createTerrariumTextures(): TerrariumTextures {
  // 1. Dynamic Glass Condensation Roughness & Normal Maps (512x512)
  const condRoughCanvas = document.createElement('canvas');
  condRoughCanvas.width = 512;
  condRoughCanvas.height = 512;
  const roughCtx = condRoughCanvas.getContext('2d')!;

  const condNormCanvas = document.createElement('canvas');
  condNormCanvas.width = 512;
  condNormCanvas.height = 512;
  const normCtx = condNormCanvas.getContext('2d')!;

  const condensationRoughness = new THREE.CanvasTexture(condRoughCanvas);
  condensationRoughness.wrapS = THREE.RepeatWrapping;
  condensationRoughness.wrapT = THREE.ClampToEdgeWrapping;

  const condensationNormal = new THREE.CanvasTexture(condNormCanvas);
  condensationNormal.wrapS = THREE.RepeatWrapping;
  condensationNormal.wrapT = THREE.ClampToEdgeWrapping;

  let lastHumidityRendered = -1;

  function updateCondensation(humidityLevel: number): void {
    const clamped = Math.max(0.05, Math.min(1.0, humidityLevel));
    if (Math.abs(clamped - lastHumidityRendered) < 0.04) return;
    lastHumidityRendered = clamped;

    const rng = createMulberry32(8471861);

    // Base glass roughness (crystal-clear viewing window in middle, delicate mist near eaves & rim)
    const grad = roughCtx.createLinearGradient(0, 0, 0, 512);
    const topFog = Math.round(18 + clamped * 68);
    const midFog = Math.round(2 + clamped * 14);
    const botFog = Math.round(22 + clamped * 76);
    grad.addColorStop(0.0, `rgb(${topFog},${topFog},${topFog})`);
    grad.addColorStop(0.28, `rgb(${midFog},${midFog},${midFog})`);
    grad.addColorStop(0.75, `rgb(${midFog},${midFog},${midFog})`);
    grad.addColorStop(1.0, `rgb(${botFog},${botFog},${botFog})`);
    roughCtx.fillStyle = grad;
    roughCtx.fillRect(0, 0, 512, 512);

    // Neutral flat normal base (128, 128, 255)
    normCtx.fillStyle = 'rgb(128, 128, 255)';
    normCtx.fillRect(0, 0, 512, 512);

    // Draw vertical gravity rivulet tracks (clear wiped streaks where heavy drops slid down)
    const rivuletCount = Math.floor(6 + clamped * 14);
    for (let r = 0; r < rivuletCount; r++) {
      let rx = rng() * 512;
      const startY = rng() * 180;
      const endY = startY + 120 + rng() * 260;
      roughCtx.strokeStyle = 'rgba(6, 6, 6, 0.72)';
      roughCtx.lineWidth = 2.2 + rng() * 3.0;
      roughCtx.beginPath();
      roughCtx.moveTo(rx, startY);
      for (let y = startY; y < endY; y += 18) {
        rx += (rng() - 0.5) * 5.5;
        roughCtx.lineTo(rx, y);
      }
      roughCtx.stroke();
    }

    // Draw refractive micro-beads & water droplets on normal + roughness maps
    const dropCount = Math.floor(140 + clamped * 520);
    for (let i = 0; i < dropCount; i++) {
      const x = rng() * 512;
      // Bias droplets toward upper condensation zone and lower moss humidity zone
      const rawY = rng();
      const y = rawY < 0.5 ? Math.pow(rawY * 2, 1.5) * 230 : 512 - Math.pow((1 - rawY) * 2, 1.4) * 210;
      const radius = 1.1 + Math.pow(rng(), 3.2) * (5.5 * clamped + 2.0);

      // Droplet is optically smooth inside, slight meniscus ring
      roughCtx.fillStyle = 'rgba(8, 8, 8, 0.85)';
      roughCtx.beginPath();
      roughCtx.arc(x, y, radius, 0, Math.PI * 2);
      roughCtx.fill();

      // Normal map hemisphere perturbation
      const nGrad = normCtx.createRadialGradient(
        x - radius * 0.3,
        y - radius * 0.3,
        radius * 0.1,
        x,
        y,
        radius
      );
      nGrad.addColorStop(0, 'rgba(95, 168, 255, 0.92)');
      nGrad.addColorStop(0.7, 'rgba(165, 92, 245, 0.85)');
      nGrad.addColorStop(1, 'rgba(128, 128, 255, 0)');
      normCtx.fillStyle = nGrad;
      normCtx.beginPath();
      normCtx.arc(x, y, radius, 0, Math.PI * 2);
      normCtx.fill();
    }

    condensationRoughness.needsUpdate = true;
    condensationNormal.needsUpdate = true;
  }

  updateCondensation(0.42);

  // 2. Geological Soil Cutaway Texture + Bump Map (512x512)
  const soilCanvas = document.createElement('canvas');
  soilCanvas.width = 512;
  soilCanvas.height = 512;
  const sCtx = soilCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bCtx = bumpCanvas.getContext('2d')!;

  const sRng = createMulberry32(991234);

  // Stratified background gradient (top=moss rim, upper-mid=rich peat humus, lower-mid=activated carbon & lime sieve, bottom=wet basalt gravel)
  const sGrad = sCtx.createLinearGradient(0, 0, 0, 512);
  sGrad.addColorStop(0.0, '#2a4a2b');
  sGrad.addColorStop(0.11, '#261b14');
  sGrad.addColorStop(0.48, '#1e1510');
  sGrad.addColorStop(0.55, '#121516'); // Activated carbon & chlorinated-lime filtration seam
  sGrad.addColorStop(0.68, '#181c1e');
  sGrad.addColorStop(0.74, '#24292c'); // Basalt river gravel + water table
  sGrad.addColorStop(1.0, '#141a1d');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 512, 512);

  bCtx.fillStyle = '#606060';
  bCtx.fillRect(0, 0, 512, 512);

  // Granular soil, peat fibers, white lime/perlite specks, and bottom basalt pebbles
  for (let i = 0; i < 4200; i++) {
    const x = sRng() * 512;
    const y = sRng() * 512;

    if (y > 370) {
      // Basalt river pebbles in drainage layer
      const rx = 4 + sRng() * 11;
      const ry = 3 + sRng() * 7;
      const shade = Math.floor(32 + sRng() * 44);
      sCtx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 7})`;
      sCtx.beginPath();
      sCtx.ellipse(x, y, rx, ry, sRng() * Math.PI, 0, Math.PI * 2);
      sCtx.fill();

      const bShade = Math.floor(110 + sRng() * 120);
      bCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
      bCtx.beginPath();
      bCtx.ellipse(x, y, rx * 0.9, ry * 0.9, 0, 0, Math.PI * 2);
      bCtx.fill();
    } else if (y > 275 && y <= 370) {
      // Activated carbon chunks + pale chlorinated-lime mineral granules
      const isLime = sRng() < 0.22;
      const r = isLime ? 1.3 + sRng() * 2.4 : 2.0 + sRng() * 4.5;
      sCtx.fillStyle = isLime
        ? `rgba(214, 226, 216, ${0.45 + sRng() * 0.45})`
        : `rgba(12, 15, 17, 0.85)`;
      sCtx.beginPath();
      sCtx.arc(x, y, r, 0, Math.PI * 2);
      sCtx.fill();

      bCtx.fillStyle = isLime ? '#d8d8d8' : '#343434';
      bCtx.fillRect(x, y, r * 1.4, r * 1.4);
    } else if (y > 46) {
      // Loamy humus & golden sphagnum root fibers
      const isRootlet = sRng() < 0.14;
      if (isRootlet) {
        sCtx.strokeStyle = `rgba(138, 104, 64, ${0.28 + sRng() * 0.3})`;
        sCtx.lineWidth = 0.9 + sRng() * 1.1;
        sCtx.beginPath();
        sCtx.moveTo(x, y);
        sCtx.quadraticCurveTo(x + (sRng() - 0.5) * 18, y + 10, x + (sRng() - 0.5) * 24, y + 22);
        sCtx.stroke();
      } else {
        const tone = Math.floor(20 + sRng() * 26);
        sCtx.fillStyle = `rgba(${tone + 14}, ${tone + 5}, ${tone}, 0.7)`;
        sCtx.fillRect(x, y, 2 + sRng() * 3, 2 + sRng() * 3);
        const bVal = Math.floor(70 + sRng() * 90);
        bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
        bCtx.fillRect(x, y, 2.5, 2.5);
      }
    } else {
      // Upper moss fringe
      const g = Math.floor(68 + sRng() * 58);
      sCtx.fillStyle = `rgba(${Math.floor(g * 0.55)}, ${g}, ${Math.floor(g * 0.48)}, 0.8)`;
      sCtx.beginPath();
      sCtx.arc(x, y, 1.8 + sRng() * 3.2, 0, Math.PI * 2);
      sCtx.fill();
    }
  }

  const soilCutawayMap = new THREE.CanvasTexture(soilCanvas);
  soilCutawayMap.wrapS = THREE.RepeatWrapping;
  soilCutawayMap.wrapT = THREE.ClampToEdgeWrapping;
  soilCutawayMap.colorSpace = THREE.SRGBColorSpace;
  soilCutawayMap.repeat.set(3, 1);

  const soilBumpMap = new THREE.CanvasTexture(bumpCanvas);
  soilBumpMap.wrapS = THREE.RepeatWrapping;
  soilBumpMap.wrapT = THREE.ClampToEdgeWrapping;
  soilBumpMap.repeat.set(3, 1);

  // 3. Oiled Conservatory Walnut Wood Plinth Texture
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 512;
  woodCanvas.height = 256;
  const wCtx = woodCanvas.getContext('2d')!;
  wCtx.fillStyle = '#241710';
  wCtx.fillRect(0, 0, 512, 256);
  const wRng = createMulberry32(44112);
  for (let y = 0; y < 256; y += 2) {
    const wave = Math.sin(y * 0.09) * 8 + (wRng() - 0.5) * 6;
    const lum = Math.max(14, Math.min(54, Math.round(30 + wave)));
    wCtx.fillStyle = `rgb(${lum + 12}, ${lum}, ${Math.max(8, lum - 8)})`;
    wCtx.fillRect(0, y, 512, 2);
  }
  const walnutWoodMap = new THREE.CanvasTexture(woodCanvas);
  walnutWoodMap.wrapS = THREE.RepeatWrapping;
  walnutWoodMap.wrapT = THREE.RepeatWrapping;
  walnutWoodMap.colorSpace = THREE.SRGBColorSpace;

  // 4. Aged Conservatory Brass Micro-Patina Texture
  const brassCanvas = document.createElement('canvas');
  brassCanvas.width = 256;
  brassCanvas.height = 256;
  const brCtx = brassCanvas.getContext('2d')!;
  brCtx.fillStyle = '#9f7e43';
  brCtx.fillRect(0, 0, 256, 256);
  const brRng = createMulberry32(77531);
  for (let i = 0; i < 900; i++) {
    const x = brRng() * 256;
    const y = brRng() * 256;
    const verdigris = brRng() < 0.08;
    brCtx.fillStyle = verdigris
      ? 'rgba(72, 118, 102, 0.22)'
      : brRng() < 0.5
      ? 'rgba(228, 194, 125, 0.16)'
      : 'rgba(54, 40, 18, 0.20)';
    brCtx.fillRect(x, y, 8 + brRng() * 28, 1.5);
  }
  const brassBrushMap = new THREE.CanvasTexture(brassCanvas);
  brassBrushMap.wrapS = THREE.RepeatWrapping;
  brassBrushMap.wrapT = THREE.RepeatWrapping;
  brassBrushMap.colorSpace = THREE.SRGBColorSpace;

  // 5. Soft Radial Glow Sprite for Mist, Spores & Pollen
  const dotCanvas = document.createElement('canvas');
  dotCanvas.width = 64;
  dotCanvas.height = 64;
  const dCtx = dotCanvas.getContext('2d')!;
  const dGrad = dCtx.createRadialGradient(32, 32, 1, 32, 32, 30);
  dGrad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  dGrad.addColorStop(0.35, 'rgba(245, 252, 250, 0.65)');
  dGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  dCtx.fillStyle = dGrad;
  dCtx.fillRect(0, 0, 64, 64);
  const particleSoftDot = new THREE.CanvasTexture(dotCanvas);

  return {
    condensationRoughness,
    condensationNormal,
    soilCutawayMap,
    soilBumpMap,
    walnutWoodMap,
    brassBrushMap,
    particleSoftDot,
    updateCondensation,
  };
}
