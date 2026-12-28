import * as THREE from 'three';
import { TerrariumTextures } from './proceduralTextures';

export type VesselStyle = 'wardian' | 'geodesic' | 'cloche';

export interface TerrariumVesselRig {
  root: THREE.Group;
  glassMaterial: THREE.MeshPhysicalMaterial;
  brassMaterial: THREE.MeshStandardMaterial;
  nozzleTipWorldPos: THREE.Vector3;
  setStyle: (style: VesselStyle) => void;
  getStyle: () => VesselStyle;
  triggerHarmonicPulse: (intensity?: number) => void;
  update: (dt: number, elapsed: number, isSealed1861: boolean) => void;
}

export function createTerrariumVesselRig(textures: TerrariumTextures): TerrariumVesselRig {
  const root = new THREE.Group();

  // Shared Optical Crown Glass Material (high transmission + iron-green attenuation + condensation normal/roughness)
  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xf8fefa),
    transmission: 0.96,
    opacity: 1.0,
    transparent: true,
    ior: 1.515,
    thickness: 0.18,
    attenuationColor: new THREE.Color(0xd2efe5),
    attenuationDistance: 6.5,
    roughness: 0.045,
    roughnessMap: textures.condensationRoughness,
    normalMap: textures.condensationNormal,
    normalScale: new THREE.Vector2(0.11, 0.11),
    metalness: 0.0,
    envMapIntensity: 1.25,
    clearcoat: 0.9,
    clearcoatRoughness: 0.04,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Aged Conservatory Brass Material
  const brassMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xc59f59),
    map: textures.brassBrushMap,
    metalness: 0.86,
    roughness: 0.28,
    envMapIntensity: 1.35,
  });

  // Dark Oxidized Bronze Accent Material
  const bronzeMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x3a3226),
    metalness: 0.78,
    roughness: 0.42,
  });

  // Oiled Conservatory Walnut Wood Plinth Material
  const walnutMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x3d271b),
    map: textures.walnutWoodMap,
    roughness: 0.48,
    metalness: 0.06,
  });

  // Honed Basalt Slate Plinth Top
  const slateMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x192022),
    roughness: 0.62,
    metalness: 0.12,
  });

  // ============================================================================
  // SHARED SCULPTED PLINTH & GEOLOGICAL GLASS SKIRT BASE
  // ============================================================================
  const baseGroup = new THREE.Group();
  root.add(baseGroup);

  // Stepped Walnut Plinth (Octagonal / Circular compatible octagonal drum)
  const plinthOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(3.18, 3.34, 0.34, 64),
    walnutMaterial
  );
  plinthOuter.position.y = -1.32;
  plinthOuter.receiveShadow = true;
  baseGroup.add(plinthOuter);

  const plinthSlateStep = new THREE.Mesh(
    new THREE.CylinderGeometry(3.04, 3.12, 0.14, 64),
    slateMaterial
  );
  plinthSlateStep.position.y = -1.09;
  plinthSlateStep.receiveShadow = true;
  baseGroup.add(plinthSlateStep);

  // Brass Containment Collar Ring with 16 Micro-Rivets
  const lowerBrassRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.96, 0.052, 16, 64),
    brassMaterial
  );
  lowerBrassRing.rotation.x = Math.PI / 2;
  lowerBrassRing.position.y = -1.01;
  baseGroup.add(lowerBrassRing);

  const upperSoilRimRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.96, 0.036, 14, 64),
    brassMaterial
  );
  upperSoilRimRing.rotation.x = Math.PI / 2;
  upperSoilRimRing.position.y = -0.02;
  baseGroup.add(upperSoilRimRing);

  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), brassMaterial);
    rivet.position.set(Math.cos(angle) * 2.99, -1.01, Math.sin(angle) * 2.99);
    baseGroup.add(rivet);
  }

  // Brass Conservatory Nameplate on Front of Plinth
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.18, 0.06), brassMaterial);
  plaque.position.set(0, -1.31, 3.24);
  plaque.rotation.x = -0.14;
  baseGroup.add(plaque);

  // Lower Cylindrical Glass Skirt enclosing the Soil Cutaway (-1.01 to -0.02)
  const skirtGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(2.94, 2.94, 0.99, 64, 1, true),
    glassMaterial
  );
  skirtGlass.position.y = -0.51;
  skirtGlass.renderOrder = 4;
  baseGroup.add(skirtGlass);

  // ============================================================================
  // INTERNAL CHLORINE-WASH BRASS MISTING NOZZLE ASSEMBLY
  // ============================================================================
  const mistAssembly = new THREE.Group();
  root.add(mistAssembly);

  const mistStem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.42, 12), brassMaterial);
  mistStem.position.y = 3.35;
  mistAssembly.add(mistStem);

  const mistNozzleHead = new THREE.Mesh(
    new THREE.ConeGeometry(0.085, 0.14, 16),
    brassMaterial
  );
  mistNozzleHead.position.y = 3.12;
  mistNozzleHead.rotation.x = Math.PI;
  mistAssembly.add(mistNozzleHead);

  // Dual Seed Optical Emitter Prisms flanking the mist nozzle (Seed 1 & Seed 2)
  const emitterGeo = new THREE.OctahedronGeometry(0.065, 0);
  const seed1Lens = new THREE.Mesh(
    emitterGeo,
    new THREE.MeshBasicMaterial({ color: 0xf2ba52 })
  );
  seed1Lens.position.set(-0.28, 3.18, 0);
  mistAssembly.add(seed1Lens);

  const seed2Lens = new THREE.Mesh(
    emitterGeo,
    new THREE.MeshBasicMaterial({ color: 0x58d5c9 })
  );
  seed2Lens.position.set(0.28, 3.18, 0);
  mistAssembly.add(seed2Lens);

  const nozzleTipWorldPos = new THREE.Vector3(0, 3.06, 0);

  // ============================================================================
  // VESSEL 1: 1847 WARDIAN OCTAGONAL CONSERVATORY CASE
  // ============================================================================
  const wardianGroup = new THREE.Group();
  root.add(wardianGroup);

  const octSides = 8;
  const wallRadius = 2.94;
  const wallBottomY = -0.02;
  const eaveY = 2.18;
  const apexY = 3.68;
  const crownRadius = 0.42;

  const hingedVentPivots: THREE.Group[] = [];

  for (let i = 0; i < octSides; i++) {
    const a0 = (i / octSides) * Math.PI * 2 + Math.PI / 8;
    const a1 = ((i + 1) / octSides) * Math.PI * 2 + Math.PI / 8;
    const aMid = (a0 + a1) * 0.5;

    const x0 = Math.cos(a0) * wallRadius;
    const z0 = Math.sin(a0) * wallRadius;
    const x1 = Math.cos(a1) * wallRadius;
    const z1 = Math.sin(a1) * wallRadius;

    const paneWidth = Math.hypot(x1 - x0, z1 - z0);
    const wallHeight = eaveY - wallBottomY;

    // Vertical brass mullion post at corner a0
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.038, wallHeight + 0.06, 12),
      brassMaterial
    );
    post.position.set(x0, wallBottomY + wallHeight * 0.5, z0);
    post.castShadow = true;
    wardianGroup.add(post);

    // Eave corner boss sphere
    const boss = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 12), brassMaterial);
    boss.position.set(x0, eaveY, z0);
    wardianGroup.add(boss);

    // Eave horizontal transom bar between a0 and a1
    const transom = new THREE.Mesh(
      new THREE.BoxGeometry(paneWidth, 0.055, 0.055),
      brassMaterial
    );
    transom.position.set((x0 + x1) * 0.5, eaveY, (z0 + z1) * 0.5);
    transom.rotation.y = -aMid + Math.PI * 0.5;
    wardianGroup.add(transom);

    // Side Beveled Glass Pane (inset slightly for realistic mullion reveal)
    const sidePane = new THREE.Mesh(
      new THREE.PlaneGeometry(paneWidth - 0.06, wallHeight - 0.05),
      glassMaterial
    );
    sidePane.position.set(
      Math.cos(aMid) * (wallRadius * Math.cos(Math.PI / octSides) - 0.005),
      wallBottomY + wallHeight * 0.5,
      Math.sin(aMid) * (wallRadius * Math.cos(Math.PI / octSides) - 0.005)
    );
    sidePane.rotation.y = -aMid + Math.PI * 0.5;
    sidePane.renderOrder = 5;
    wardianGroup.add(sidePane);

    // Roof Rafter Strut from Eave Corner (x0, eaveY, z0) to Crown Corner
    const cx0 = Math.cos(a0) * crownRadius;
    const cz0 = Math.sin(a0) * crownRadius;
    const cx1 = Math.cos(a1) * crownRadius;
    const cz1 = Math.sin(a1) * crownRadius;

    const rafterStart = new THREE.Vector3(x0, eaveY, z0);
    const rafterEnd = new THREE.Vector3(cx0, apexY, cz0);
    const rafterLen = rafterStart.distanceTo(rafterEnd);
    const rafterMid = rafterStart.clone().add(rafterEnd).multiplyScalar(0.5);

    const rafter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.034, rafterLen, 10),
      brassMaterial
    );
    rafter.position.copy(rafterMid);
    rafter.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      rafterEnd.clone().sub(rafterStart).normalize()
    );
    rafter.castShadow = true;
    wardianGroup.add(rafter);

    // Trapezoidal Roof Glass Facet (Hinged at top on alternating 4 faces for 1847 Miasma vent!)
    const roofVerts = new Float32Array([
      x0, eaveY, z0,
      x1, eaveY, z1,
      cx1, apexY, cz1,
      x0, eaveY, z0,
      cx1, apexY, cz1,
      cx0, apexY, cz0,
    ]);
    const roofUvs = new Float32Array([
      0, 1,
      1, 1,
      0.85, 0,
      0, 1,
      0.85, 0,
      0.15, 0,
    ]);
    const roofGeo = new THREE.BufferGeometry();
    roofGeo.setAttribute('position', new THREE.BufferAttribute(roofVerts, 3));
    roofGeo.setAttribute('uv', new THREE.BufferAttribute(roofUvs, 2));
    roofGeo.computeVertexNormals();

    if (i % 2 === 0) {
      // Hinged casement sash around top crown edge so 1847 mode physically opens vents!
      const pivot = new THREE.Group();
      const hingePos = new THREE.Vector3((cx0 + cx1) * 0.5, apexY, (cz0 + cz1) * 0.5);
      pivot.position.copy(hingePos);

      // Translate geometry into pivot local space
      roofGeo.translate(-hingePos.x, -hingePos.y, -hingePos.z);
      const ventMesh = new THREE.Mesh(roofGeo, glassMaterial);
      ventMesh.renderOrder = 6;
      pivot.add(ventMesh);

      // Thin bronze sash trim along bottom edge of hinged vent
      const sashTrim = new THREE.Mesh(
        new THREE.BoxGeometry(paneWidth * 0.94, 0.035, 0.035),
        bronzeMaterial
      );
      sashTrim.position.set(
        (x0 + x1) * 0.5 - hingePos.x,
        eaveY - hingePos.y + 0.02,
        (z0 + z1) * 0.5 - hingePos.z
      );
      sashTrim.rotation.y = -aMid + Math.PI * 0.5;
      pivot.add(sashTrim);

      pivot.userData = { radialAngle: aMid };
      hingedVentPivots.push(pivot);
      wardianGroup.add(pivot);
    } else {
      const fixedRoofMesh = new THREE.Mesh(roofGeo, glassMaterial);
      fixedRoofMesh.renderOrder = 6;
      wardianGroup.add(fixedRoofMesh);
    }
  }

  // Octagonal Apex Lantern Collar & Finial Spire
  const crownCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(crownRadius + 0.04, crownRadius + 0.05, 0.14, 8),
    brassMaterial
  );
  crownCollar.position.y = apexY + 0.05;
  crownCollar.rotation.y = Math.PI / 8;
  wardianGroup.add(crownCollar);

  const finialSphere = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 20), brassMaterial);
  finialSphere.position.y = apexY + 0.24;
  wardianGroup.add(finialSphere);

  const finialSpire = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.34, 16), brassMaterial);
  finialSpire.position.y = apexY + 0.46;
  wardianGroup.add(finialSpire);

  // ============================================================================
  // VESSEL 2: KELVIN-VOIGT GEODESIC CONSERVATORY DOME (120-Node Viscoelastic)
  // ============================================================================
  const geodesicGroup = new THREE.Group();
  geodesicGroup.visible = false;
  root.add(geodesicGroup);

  const icoSource = new THREE.IcosahedronGeometry(2.96, 2);
  const posAttr = icoSource.attributes.position;
  const domeTris: number[] = [];
  const baseVertices: THREE.Vector3[] = [];

  for (let i = 0; i < posAttr.count; i += 3) {
    const vA = new THREE.Vector3().fromBufferAttribute(posAttr, i);
    const vB = new THREE.Vector3().fromBufferAttribute(posAttr, i + 1);
    const vC = new THREE.Vector3().fromBufferAttribute(posAttr, i + 2);

    // Keep upper hemisphere & slightly stretch vertically into an architectural conservatory dome
    if (vA.y >= -0.25 && vB.y >= -0.25 && vC.y >= -0.25) {
      [vA, vB, vC].forEach((v) => {
        v.y = Math.max(0, v.y * 1.24);
        const rHoriz = Math.hypot(v.x, v.z);
        if (v.y < 0.08 && rHoriz > 0.01) {
          const scale = 2.94 / rHoriz;
          v.x *= scale;
          v.z *= scale;
          v.y = -0.02;
        }
        domeTris.push(v.x, v.y, v.z);
        baseVertices.push(v.clone());
      });
    }
  }

  const geoGlassGeo = new THREE.BufferGeometry();
  geoGlassGeo.setAttribute('position', new THREE.Float32BufferAttribute(domeTris, 3));
  geoGlassGeo.computeVertexNormals();

  const geoGlassMesh = new THREE.Mesh(geoGlassGeo, glassMaterial);
  geoGlassMesh.renderOrder = 5;
  geodesicGroup.add(geoGlassMesh);

  const geoWireGeo = new THREE.EdgesGeometry(geoGlassGeo, 8);
  const geoStruts = new THREE.LineSegments(
    geoWireGeo,
    new THREE.LineBasicMaterial({ color: 0xc9a35e, transparent: true, opacity: 0.85 })
  );
  geodesicGroup.add(geoStruts);

  // ============================================================================
  // VESSEL 3: VICTORIAN APOTHECARY BELL CLOCHE
  // ============================================================================
  const clocheGroup = new THREE.Group();
  clocheGroup.visible = false;
  root.add(clocheGroup);

  const lathePts: THREE.Vector2[] = [];
  // Thick flared lip at bottom -> straight cylindrical wall -> hemisphere dome -> finial neck
  lathePts.push(new THREE.Vector2(2.98, -0.02));
  lathePts.push(new THREE.Vector2(2.93, 0.06));
  lathePts.push(new THREE.Vector2(2.91, 1.85));
  const arcSteps = 22;
  for (let s = 1; s <= arcSteps; s++) {
    const theta = (s / arcSteps) * (Math.PI * 0.5);
    const rx = Math.cos(theta) * 2.91;
    const ry = 1.85 + Math.sin(theta) * 1.78;
    lathePts.push(new THREE.Vector2(Math.max(0.08, rx), ry));
  }

  const clocheGeo = new THREE.LatheGeometry(lathePts, 64);
  const clocheMesh = new THREE.Mesh(clocheGeo, glassMaterial);
  clocheMesh.renderOrder = 5;
  clocheGroup.add(clocheMesh);

  // Blown-glass optical finial handle on top of cloche
  const clocheKnobNeck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.19, 0.22, 24),
    glassMaterial
  );
  clocheKnobNeck.position.y = 3.72;
  clocheKnobNeck.renderOrder = 6;
  clocheGroup.add(clocheKnobNeck);

  const clocheKnobSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 32, 32),
    glassMaterial
  );
  clocheKnobSphere.position.y = 3.96;
  clocheKnobSphere.renderOrder = 6;
  clocheGroup.add(clocheKnobSphere);

  // ============================================================================
  // STATE & ANIMATION (Casement Vents + Geodesic Kelvin-Voigt Ripple)
  // ============================================================================
  let activeStyle: VesselStyle = 'wardian';
  let currentVentOpenRad = 0;
  let harmonicEnergy = 0;

  function setStyle(style: VesselStyle): void {
    activeStyle = style;
    wardianGroup.visible = style === 'wardian';
    geodesicGroup.visible = style === 'geodesic';
    clocheGroup.visible = style === 'cloche';
  }

  function triggerHarmonicPulse(intensity = 1.0): void {
    harmonicEnergy = Math.min(2.2, harmonicEnergy + intensity);
  }

  function update(dt: number, elapsed: number, isSealed1861: boolean): void {
    // Smoothly open Wardian roof vents in 1847 Miasma mode (0.48 rad) and seal shut in 1861 mode (0 rad)
    const targetVent = isSealed1861 ? 0.0 : 0.48;
    currentVentOpenRad += (targetVent - currentVentOpenRad) * Math.min(1, dt * 5.5);

    for (const pivot of hingedVentPivots) {
      const a = pivot.userData.radialAngle as number;
      // Rotate outward around tangent axis (-sin(a), 0, cos(a))
      const axis = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).normalize();
      pivot.quaternion.setFromAxisAngle(axis, -currentVentOpenRad);
    }

    // Step Kelvin-Voigt harmonic wave on Geodesic dome when active or pulsed
    if (harmonicEnergy > 0.002) {
      harmonicEnergy *= Math.exp(-dt * 2.6);
      if (activeStyle === 'geodesic') {
        const pos = geoGlassGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < baseVertices.length; i++) {
          const bv = baseVertices[i];
          if (bv.y > 0.05) {
            const wave =
              Math.sin(bv.y * 3.8 - elapsed * 14.0) * 0.045 * harmonicEnergy;
            const norm = bv.clone().normalize();
            pos.setXYZ(
              i,
              bv.x + norm.x * wave,
              bv.y + norm.y * wave,
              bv.z + norm.z * wave
            );
          }
        }
        pos.needsUpdate = true;
      }
    }
  }

  return {
    root,
    glassMaterial,
    brassMaterial,
    nozzleTipWorldPos,
    setStyle,
    getStyle: () => activeStyle,
    triggerHarmonicPulse,
    update,
  };
}
