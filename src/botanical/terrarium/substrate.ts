import * as THREE from 'three';
import { TerrariumTextures } from './proceduralTextures';
import { createMulberry32 } from '../pipeline/rfc8785';

export interface TerrariumSubstrateRig {
  root: THREE.Group;
  mossColliderMesh: THREE.Mesh;
  sampleTerrainHeight: (x: number, z: number) => number;
  pulseChlorineSieve: (strength?: number) => void;
  disturbWaterAt: (x: number, z: number, strength?: number) => void;
  addMycelialRootThread: (targetX: number, targetZ: number, colorHex: number) => void;
  update: (dt: number, elapsed: number, nightGlowFactor: number) => void;
}

export function createTerrariumSubstrate(textures: TerrariumTextures): TerrariumSubstrateRig {
  const root = new THREE.Group();
  const rng = createMulberry32(18471861);

  // Spring pool center on the moss floor
  const poolCenter = new THREE.Vector2(1.05, 0.72);
  const poolRadius = 0.92;

  /**
   * Exact analytical terrain height function so plants, rocks, moss tufts, and clicks
   * sit flush on the undulating bryophyte surface!
   */
  function sampleTerrainHeight(x: number, z: number): number {
    const r = Math.hypot(x, z);
    // Gentle natural hills + central-left ridge
    const hill1 = 0.24 * Math.exp(-((x + 0.85) ** 2 + (z + 0.55) ** 2) / 2.2);
    const hill2 = 0.19 * Math.exp(-((x - 0.55) ** 2 + (z + 1.15) ** 2) / 1.6);
    const micro =
      0.035 * Math.sin(x * 2.7 + 0.4) * Math.cos(z * 2.5 - 0.3) +
      0.02 * Math.sin((x + z) * 4.8);

    // Depress spring basin smoothly around poolCenter
    const distPool = Math.hypot(x - poolCenter.x, z - poolCenter.y);
    const poolDip = -0.34 * Math.exp(-(distPool ** 2) / (poolRadius ** 2 * 0.72));

    // Taper smoothly near glass wall (r -> 2.88) so cutaway rim stays crisp at y ~ -0.02
    const edgeBlend = Math.max(0, 1 - Math.pow(r / 2.9, 5));

    return (hill1 + hill2 + micro + poolDip) * edgeBlend - 0.02;
  }

  // ============================================================================
  // 1. CUTAWAY GEOLOGICAL SKIRT & BOTTOM CAP
  // ============================================================================
  const soilSkirtMat = new THREE.MeshStandardMaterial({
    map: textures.soilCutawayMap,
    bumpMap: textures.soilBumpMap,
    bumpScale: 0.045,
    roughness: 0.88,
    metalness: 0.04,
  });

  const soilCylinder = new THREE.Mesh(
    new THREE.CylinderGeometry(2.89, 2.89, 0.98, 72, 1, true),
    soilSkirtMat
  );
  soilCylinder.position.y = -0.51;
  soilCylinder.receiveShadow = true;
  root.add(soilCylinder);

  const bottomCap = new THREE.Mesh(
    new THREE.CircleGeometry(2.89, 64),
    new THREE.MeshStandardMaterial({ color: 0x13181a, roughness: 0.9 })
  );
  bottomCap.rotation.x = -Math.PI / 2;
  bottomCap.position.y = -1.0;
  root.add(bottomCap);

  // Illuminated Chlorinated-Lime / Activated Carbon Sieve Ring (pulses during verify.ts!)
  const sieveRingMat = new THREE.MeshStandardMaterial({
    color: 0x2c4a42,
    emissive: new THREE.Color(0x4fd1c5),
    emissiveIntensity: 0.14,
    roughness: 0.7,
    transparent: true,
    opacity: 0.85,
  });
  const sieveRing = new THREE.Mesh(
    new THREE.CylinderGeometry(2.902, 2.902, 0.075, 72, 1, true),
    sieveRingMat
  );
  sieveRing.position.y = -0.56;
  root.add(sieveRing);

  // ============================================================================
  // 2. UNDULATING PILLOW-MOSS TOPOGRAPHY MESH
  // ============================================================================
  const radialSegs = 72;
  const ringSegs = 36;
  const maxR = 2.89;

  const mossPositions: number[] = [];
  const mossColors: number[] = [];
  const mossIndices: number[] = [];

  // Center vertex
  const h0 = sampleTerrainHeight(0, 0);
  mossPositions.push(0, h0, 0);
  mossColors.push(0.18, 0.39, 0.20);

  const deepMoss = new THREE.Color(0x1e3f22);
  const lushMoss = new THREE.Color(0x3c6e37);
  const goldenTipMoss = new THREE.Color(0x6c8f3f);
  const wetPoolBed = new THREE.Color(0x1a2624);
  const tmpCol = new THREE.Color();

  for (let ir = 1; ir <= ringSegs; ir++) {
    const r = (ir / ringSegs) * maxR;
    for (let ia = 0; ia < radialSegs; ia++) {
      const theta = (ia / radialSegs) * Math.PI * 2;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      const y = sampleTerrainHeight(x, z);
      mossPositions.push(x, y, z);

      // Vertex color shading: wet slate/sand inside spring basin, rich emerald/chartreuse on hilltops
      const distPool = Math.hypot(x - poolCenter.x, z - poolCenter.y);
      if (y < -0.11 && distPool < poolRadius * 1.05) {
        tmpCol.copy(wetPoolBed).lerp(deepMoss, Math.max(0, (y + 0.32) / 0.22));
      } else {
        const elevNorm = Math.max(0, Math.min(1, (y + 0.05) / 0.28));
        tmpCol.copy(deepMoss).lerp(lushMoss, elevNorm);
        if (elevNorm > 0.55) {
          tmpCol.lerp(goldenTipMoss, (elevNorm - 0.55) * 1.2);
        }
      }
      mossColors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }
  }

  // First ring triangles around center vertex 0
  for (let ia = 0; ia < radialSegs; ia++) {
    const nextIa = (ia + 1) % radialSegs;
    mossIndices.push(0, 1 + nextIa, 1 + ia);
  }

  // Outer rings
  for (let ir = 1; ir < ringSegs; ir++) {
    const ringStart = 1 + (ir - 1) * radialSegs;
    const nextRingStart = 1 + ir * radialSegs;
    for (let ia = 0; ia < radialSegs; ia++) {
      const nextIa = (ia + 1) % radialSegs;
      const a = ringStart + ia;
      const b = ringStart + nextIa;
      const c = nextRingStart + ia;
      const d = nextRingStart + nextIa;
      mossIndices.push(a, b, d);
      mossIndices.push(a, d, c);
    }
  }

  const mossGeo = new THREE.BufferGeometry();
  mossGeo.setAttribute('position', new THREE.Float32BufferAttribute(mossPositions, 3));
  mossGeo.setAttribute('color', new THREE.Float32BufferAttribute(mossColors, 3));
  mossGeo.setIndex(mossIndices);
  mossGeo.computeVertexNormals();

  const mossMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
    bumpMap: textures.soilBumpMap,
    bumpScale: 0.02,
  });

  const mossColliderMesh = new THREE.Mesh(mossGeo, mossMat);
  mossColliderMesh.receiveShadow = true;
  root.add(mossColliderMesh);

  // ============================================================================
  // 3. 2,200 INSTANCED VELVET MOSS GAMETOPHYTE MICRO-TUFTS (True 3D Texture!)
  // ============================================================================
  const tuftCount = 2200;
  const tuftGeo = new THREE.ConeGeometry(0.017, 0.056, 5);
  tuftGeo.translate(0, 0.025, 0);
  const tuftMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.0,
  });

  const instancedTufts = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
  instancedTufts.receiveShadow = true;

  const dummy = new THREE.Object3D();
  let placed = 0;
  let attempts = 0;
  while (placed < tuftCount && attempts < tuftCount * 3) {
    attempts++;
    const rad = Math.sqrt(rng()) * 2.76;
    const ang = rng() * Math.PI * 2;
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    const y = sampleTerrainHeight(x, z);

    // Skip deep spring pool interior
    if (y < -0.105) continue;

    dummy.position.set(x, y - 0.008, z);
    dummy.rotation.set((rng() - 0.5) * 0.45, rng() * Math.PI * 2, (rng() - 0.5) * 0.45);
    const s = 0.65 + rng() * 0.95;
    dummy.scale.set(s, s * (0.75 + rng() * 0.6), s);
    dummy.updateMatrix();
    instancedTufts.setMatrixAt(placed, dummy.matrix);

    const c = tmpCol
      .setHSL(0.30 + (rng() - 0.5) * 0.06, 0.52 + rng() * 0.20, 0.14 + rng() * 0.12);
    instancedTufts.setColorAt(placed, c);
    placed++;
  }
  instancedTufts.count = placed;
  instancedTufts.instanceMatrix.needsUpdate = true;
  if (instancedTufts.instanceColor) instancedTufts.instanceColor.needsUpdate = true;
  root.add(instancedTufts);

  // ============================================================================
  // 4. FRACTURED WET SLATE OUTCROPS & GENESIS MERKLE ANCHOR STONE
  // ============================================================================
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x263135,
    roughness: 0.54, // Slightly wet conservatory sheen
    metalness: 0.14,
    flatShading: true,
  });

  function createSculptedSlateRock(radius: number, squashY: number, seedVal: number): THREE.Mesh {
    const rRng = createMulberry32(seedVal);
    const geo = new THREE.DodecahedronGeometry(radius, 1);
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      // Deterministic spatial hash so shared vertices stay watertight!
      const n =
        0.82 +
        0.26 * Math.sin(vx * 5.1 + seedVal) * Math.cos(vz * 4.7 - seedVal) +
        (rRng() - 0.5) * 0.04;
      p.setXYZ(i, vx * n, vy * squashY * n, vz * n);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, rockMat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  // Central Genesis Merkle Monolith Outcrop
  const genesisRock = createSculptedSlateRock(0.46, 0.72, 101);
  genesisRock.position.set(-0.22, sampleTerrainHeight(-0.22, -0.15) + 0.08, -0.15);
  root.add(genesisRock);

  // Poolside river stones & stepped ledges
  const rockSpecs = [
    { x: 0.34, z: 0.92, r: 0.24, sy: 0.52, s: 202 },
    { x: 1.68, z: 0.32, r: 0.28, sy: 0.48, s: 303 },
    { x: 1.45, z: 1.32, r: 0.21, sy: 0.55, s: 404 },
    { x: -1.45, z: 0.85, r: 0.34, sy: 0.58, s: 505 },
    { x: -1.12, z: -1.35, r: 0.31, sy: 0.62, s: 606 },
    { x: 0.92, z: -1.28, r: 0.27, sy: 0.50, s: 707 },
  ];
  rockSpecs.forEach((rs) => {
    const rock = createSculptedSlateRock(rs.r, rs.sy, rs.s);
    rock.position.set(rs.x, sampleTerrainHeight(rs.x, rs.z) + rs.r * 0.12, rs.z);
    rock.rotation.y = rs.s;
    root.add(rock);
  });

  // ============================================================================
  // 5. ANIMATED GLSL CAUSTIC SPRING POOL
  // ============================================================================
  const waterUniforms = {
    uTime: { value: 0 },
    uRippleCenter: { value: new THREE.Vector2(poolCenter.x, poolCenter.y) },
    uRippleStrength: { value: 0.0 },
    uNightGlow: { value: 0.0 },
  };

  const waterShaderMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: waterUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec2 uRippleCenter;
      uniform float uRippleStrength;
      varying vec2 vWorldXZ;
      varying float vWave;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldXZ = worldPos.xz;
        float d = distance(worldPos.xz, uRippleCenter);
        float ring = sin(d * 24.0 - uTime * 7.5) * exp(-d * 2.8) * uRippleStrength * 0.026;
        float gentle = sin(worldPos.x * 6.0 + uTime * 1.8) * cos(worldPos.z * 5.5 - uTime * 1.4) * 0.006;
        vWave = ring + gentle;
        worldPos.y += vWave;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uNightGlow;
      varying vec2 vWorldXZ;
      varying float vWave;

      void main() {
        // Voronoi-like dual harmonic caustic interference
        vec2 p = vWorldXZ * 5.2;
        float c1 = sin(p.x + sin(p.y + uTime * 1.1)) * cos(p.y + cos(p.x - uTime * 0.9));
        float c2 = sin(p.x * 1.7 - uTime * 1.4) * sin(p.y * 1.6 + uTime * 1.2);
        float caustic = smoothstep(0.35, 0.95, abs(c1 + c2 * 0.6));

        vec3 dayShallow = vec3(0.16, 0.44, 0.43);
        vec3 nightBio = vec3(0.14, 0.62, 0.58);
        vec3 baseCol = mix(dayShallow, nightBio, uNightGlow);
        vec3 causticCol = mix(vec3(0.76, 0.95, 0.88), vec3(0.45, 0.98, 0.86), uNightGlow);

        vec3 col = baseCol + caustic * causticCol * (0.28 + uNightGlow * 0.25) + vWave * 4.5;
        gl_FragColor = vec4(col, 0.78);
      }
    `,
  });

  const poolGeo = new THREE.CircleGeometry(poolRadius * 0.88, 48);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMesh = new THREE.Mesh(poolGeo, waterShaderMat);
  poolMesh.position.set(poolCenter.x, -0.125, poolCenter.y);
  poolMesh.renderOrder = 2;
  root.add(poolMesh);

  // ============================================================================
  // 6. SUBTERRANEAN MYCELIAL MERKLE ROOT FILAMENTS
  // ============================================================================
  const myceliaGroup = new THREE.Group();
  root.add(myceliaGroup);

  const myceliaMaterials: THREE.MeshStandardMaterial[] = [];

  function addMycelialRootThread(targetX: number, targetZ: number, colorHex: number): void {
    const start = new THREE.Vector3(-0.22, -0.32, -0.15);
    const mid1 = new THREE.Vector3(
      targetX * 0.45 + (rng() - 0.5) * 0.35,
      -0.46 - rng() * 0.18,
      targetZ * 0.45 + (rng() - 0.5) * 0.35
    );
    const mid2 = new THREE.Vector3(targetX * 0.85, -0.28, targetZ * 0.85);
    const end = new THREE.Vector3(targetX, sampleTerrainHeight(targetX, targetZ) - 0.03, targetZ);

    const curve = new THREE.CatmullRomCurve3([start, mid1, mid2, end]);
    const tubeGeo = new THREE.TubeGeometry(curve, 20, 0.012, 6, false);
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: new THREE.Color(colorHex),
      emissiveIntensity: 0.45,
      roughness: 0.4,
      transparent: true,
      opacity: 0.72,
    });
    myceliaMaterials.push(mat);
    const mesh = new THREE.Mesh(tubeGeo, mat);
    myceliaGroup.add(mesh);
  }

  let sievePulseEnergy = 0;

  function pulseChlorineSieve(strength = 1.0): void {
    sievePulseEnergy = Math.min(2.0, sievePulseEnergy + strength);
  }

  function disturbWaterAt(x: number, z: number, strength = 1.0): void {
    waterUniforms.uRippleCenter.value.set(x, z);
    waterUniforms.uRippleStrength.value = Math.min(2.5, waterUniforms.uRippleStrength.value + strength);
  }

  function update(dt: number, elapsed: number, nightGlowFactor: number): void {
    waterUniforms.uTime.value = elapsed;
    waterUniforms.uNightGlow.value = nightGlowFactor;
    waterUniforms.uRippleStrength.value *= Math.exp(-dt * 1.8);

    // Occasional natural condensation drop ripple in the spring pool
    if (Math.sin(elapsed * 2.3) > 0.996 && waterUniforms.uRippleStrength.value < 0.3) {
      waterUniforms.uRippleCenter.value.set(
        poolCenter.x + Math.sin(elapsed * 7.1) * 0.35,
        poolCenter.y + Math.cos(elapsed * 5.3) * 0.35
      );
      waterUniforms.uRippleStrength.value = 0.85;
    }

    if (sievePulseEnergy > 0.01) {
      sievePulseEnergy *= Math.exp(-dt * 2.2);
    }
    sieveRingMat.emissiveIntensity = 0.12 + nightGlowFactor * 0.25 + sievePulseEnergy * 0.95;

    for (let i = 0; i < myceliaMaterials.length; i++) {
      myceliaMaterials[i].emissiveIntensity =
        0.28 + nightGlowFactor * 0.95 + Math.sin(elapsed * 2.4 + i) * 0.1;
    }
  }

  return {
    root,
    mossColliderMesh,
    sampleTerrainHeight,
    pulseChlorineSieve,
    disturbWaterAt,
    addMycelialRootThread,
    update,
  };
}
