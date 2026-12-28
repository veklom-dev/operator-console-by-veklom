import * as THREE from 'three';
import { CandidateClaim, MicroLoraGuild, SealedLedgerNode } from '../pipeline/types';
import { createMulberry32 } from '../pipeline/rfc8785';
import { TerrariumSubstrateRig } from './substrate';

export type PlantRecord = Pick<SealedLedgerNode,"guild"|"claimId"|"title"> & Partial<SealedLedgerNode>
export interface LivingSpecimen {
  id: string;
  claimId: string;
  guild: MicroLoraGuild;
  title: string;
  latinBinomial: string;
  kind: 'promoted_flora' | 'proposed_spore' | 'amber_fossil' | 'axiom_lotus';
  verdict?: string;
  vcs?: number;
  bar?: number;
  digest?: string;
  contract?: string;
  group: THREE.Group;
  hitSphere: THREE.Mesh;
  basePos: THREE.Vector3;
  // Kelvin-Voigt spring-damper state (angle x/z & angular velocity)
  thetaX: number;
  thetaZ: number;
  omegaX: number;
  omegaZ: number;
  growthProgress: number; // 0 -> 1 organic unfurl animation
  emissiveMeshes: THREE.MeshStandardMaterial[];
}

interface OpticalVerificationBeam {
  targetPos: THREE.Vector3;
  age: number;
  duration: number;
  isPromote: boolean;
  line1: THREE.Line;
  line2: THREE.Line;
  ringMesh: THREE.Mesh;
}

export interface TerrariumFloraSystem {
  root: THREE.Group;
  pickableMeshes: THREE.Object3D[];
  specimens: Map<string, LivingSpecimen>;
  spawnPromotedFlora: (
    node: PlantRecord,
    customPos?: { x: number; z: number },
    instantGrow?: boolean
  ) => LivingSpecimen;
  spawnProposedSpore: (
    claim: CandidateClaim,
    customPos?: { x: number; z: number }
  ) => LivingSpecimen;
  spawnAxiomLotus: (node: SealedLedgerNode) => LivingSpecimen;
  spawnAmberFossilDirect: (node: SealedLedgerNode) => LivingSpecimen;
  transitionSporeOnVerdict: (
    claimId: string,
    sealedNode: SealedLedgerNode
  ) => LivingSpecimen;
  applyTactileBrushImpulse: (worldPoint: THREE.Vector3, velocityDelta: THREE.Vector2) => void;
  triggerGlobalMistSway: (intensity?: number) => void;
  update: (dt: number, elapsed: number, nightGlowFactor: number) => void;
}

const LATIN_NAMES: Record<MicroLoraGuild, string> = {
  governance: 'Polypodium deterministica (Invariant Fern)',
  fintech: 'Quartzite rfc8785 (Piezo-Ledger Spire)',
  mycelial_rd: 'Mycena bucket-b (CoW Bioluminescent Cap)',
  sentinel_stpa: 'Drosera fail-closed (63-Guard Sundew)',
};

const GUILD_ROOT_HEX: Record<MicroLoraGuild, number> = {
  governance: 0x62c370,
  fintech: 0xe6b85c,
  mycelial_rd: 0x4fd1c5,
  sentinel_stpa: 0xe07a5f,
};

export function createTerrariumFloraSystem(
  substrate: TerrariumSubstrateRig
): TerrariumFloraSystem {
  const root = new THREE.Group();
  const pickableMeshes: THREE.Object3D[] = [];
  const specimens = new Map<string, LivingSpecimen>();
  const activeBeams: OpticalVerificationBeam[] = [];

  const rng = createMulberry32(20261230);

  // Shared Geometries & Reusable Materials for high 60fps efficiency
  const leafletGeo = new THREE.ConeGeometry(0.036, 0.14, 4);
  leafletGeo.scale(1.0, 1.0, 0.22);
  leafletGeo.translate(0, 0.07, 0);

  const quartzMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xfaf3dd),
    transmission: 0.76,
    opacity: 1.0,
    transparent: true,
    ior: 1.544,
    thickness: 0.45,
    attenuationColor: new THREE.Color(0xf0c265),
    attenuationDistance: 0.9,
    roughness: 0.08,
    metalness: 0.04,
    flatShading: true,
  });

  const dewdropMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xfff5f0),
    transmission: 0.92,
    transparent: true,
    ior: 1.333,
    thickness: 0.12,
    roughness: 0.02,
  });

  const amberMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xe59228),
    transmission: 0.68,
    transparent: true,
    ior: 1.54,
    thickness: 0.28,
    attenuationColor: new THREE.Color(0x8a3b08),
    attenuationDistance: 0.35,
    roughness: 0.16,
  });

  const invisibleHitMat = new THREE.MeshBasicMaterial({
    visible: false,
  });

  let placementSlotIdx = 0;

  /**
   * Golden-angle phyllotaxis placement across the moss floor avoiding deep spring water.
   */
  function nextGardenSpot(): { x: number; z: number } {
    for (let tries = 0; tries < 40; tries++) {
      const n = ++placementSlotIdx;
      const goldenAngle = n * 2.39996323;
      const radius = 0.48 + Math.sqrt((n % 26) / 26) * 2.02;
      const x = Math.cos(goldenAngle) * radius;
      const z = Math.sin(goldenAngle) * radius;
      const h = substrate.sampleTerrainHeight(x, z);
      // Avoid deep center of spring pool
      if (h > -0.095 && Math.hypot(x, z) < 2.52) {
        return { x, z };
      }
    }
    return { x: -0.9 + (rng() - 0.5) * 0.8, z: -0.6 + (rng() - 0.5) * 0.8 };
  }

  // ============================================================================
  // PROCEDURAL BOTANICAL & MINERAL SPECIMEN CONSTRUCTORS
  // ============================================================================

  function buildFernGroup(seedNum: number, emissives: THREE.MeshStandardMaterial[]): THREE.Group {
    const fRng = createMulberry32(seedNum);
    const g = new THREE.Group();
    const frondCount = 6 + Math.floor(fRng() * 3);

    const fernMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color().setHSL(0.31 + (fRng() - 0.5) * 0.04, 0.54, 0.29),
      emissive: new THREE.Color(0x1f4f2b),
      emissiveIntensity: 0.08,
      roughness: 0.62,
      side: THREE.DoubleSide,
    });
    emissives.push(fernMat);

    const stemMat = new THREE.MeshStandardMaterial({
      color: 0x2c4c26,
      roughness: 0.72,
    });

    for (let f = 0; f < frondCount; f++) {
      const azimuth = f * 2.39996 + fRng() * 0.25;
      const len = 0.52 + fRng() * 0.34;
      const arch = 0.32 + fRng() * 0.22;

      const frondPivot = new THREE.Group();
      frondPivot.rotation.y = azimuth;

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(len * 0.28, len * 0.48, 0),
        new THREE.Vector3(len * 0.68, len * 0.64, 0),
        new THREE.Vector3(len, len * (0.58 - arch * 0.5), 0),
      ]);

      const rachis = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 12, 0.011, 5, false),
        stemMat
      );
      rachis.castShadow = true;
      frondPivot.add(rachis);

      const pairs = 13;
      for (let p = 2; p <= pairs; p++) {
        const t = p / (pairs + 1);
        const pt = curve.getPoint(t);
        const tang = curve.getTangent(t);
        const pinnaScale = Math.sin(t * Math.PI) * (0.95 + fRng() * 0.2);

        for (const side of [-1, 1]) {
          const leaf = new THREE.Mesh(leafletGeo, fernMat);
          leaf.position.copy(pt);
          leaf.scale.setScalar(pinnaScale * (0.85 - t * 0.25));
          leaf.rotation.z = -Math.atan2(tang.x, tang.y) + side * 0.95;
          leaf.rotation.y = side * 0.42;
          leaf.castShadow = true;
          frondPivot.add(leaf);
        }
      }

      g.add(frondPivot);
    }
    return g;
  }

  function buildQuartzClusterGroup(
    seedNum: number,
    emissives: THREE.MeshStandardMaterial[]
  ): THREE.Group {
    const qRng = createMulberry32(seedNum);
    const g = new THREE.Group();
    const crystalCount = 5 + Math.floor(qRng() * 3);

    const coreGlowMat = new THREE.MeshStandardMaterial({
      color: 0xf4c96b,
      emissive: new THREE.Color(0xe6a83a),
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });
    emissives.push(coreGlowMat);

    // Small internal mineral matrix core
    const matrixBase = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), coreGlowMat);
    matrixBase.position.y = 0.04;
    g.add(matrixBase);

    for (let i = 0; i < crystalCount; i++) {
      const h = i === 0 ? 0.56 + qRng() * 0.18 : 0.24 + qRng() * 0.34;
      const r = i === 0 ? 0.078 : 0.042 + qRng() * 0.032;

      const spire = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, h, 6), quartzMaterial);
      body.position.y = h * 0.5;
      body.castShadow = true;
      spire.add(body);

      const tipH = r * 1.65;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(r * 0.92, tipH, 6), quartzMaterial);
      tip.position.y = h + tipH * 0.5;
      spire.add(tip);

      if (i > 0) {
        const ang = (i / (crystalCount - 1)) * Math.PI * 2 + qRng() * 0.4;
        const tilt = 0.26 + qRng() * 0.42;
        spire.rotation.z = Math.cos(ang) * tilt;
        spire.rotation.x = Math.sin(ang) * tilt;
        spire.position.set(Math.cos(ang) * 0.05, 0, Math.sin(ang) * 0.05);
      }
      g.add(spire);
    }

    return g;
  }

  function buildBioluminescentMycenaGroup(
    seedNum: number,
    emissives: THREE.MeshStandardMaterial[]
  ): THREE.Group {
    const mRng = createMulberry32(seedNum);
    const g = new THREE.Group();
    const count = 3 + Math.floor(mRng() * 3);

    const capMat = new THREE.MeshStandardMaterial({
      color: 0x9ef0e4,
      emissive: new THREE.Color(0x2ec4b6),
      emissiveIntensity: 0.55,
      roughness: 0.32,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    emissives.push(capMat);

    const stipeMat = new THREE.MeshStandardMaterial({
      color: 0xd8f3ee,
      emissive: new THREE.Color(0x1f7a73),
      emissiveIntensity: 0.25,
      roughness: 0.5,
    });
    emissives.push(stipeMat);

    // Parabolic bell cap profile
    const capPts = [
      new THREE.Vector2(0.001, 0.11),
      new THREE.Vector2(0.05, 0.10),
      new THREE.Vector2(0.11, 0.055),
      new THREE.Vector2(0.145, 0.0),
      new THREE.Vector2(0.13, -0.012),
    ];
    const capGeo = new THREE.LatheGeometry(capPts, 20);

    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + mRng() * 0.5;
      const dist = i === 0 ? 0.01 : 0.07 + mRng() * 0.08;
      const height = i === 0 ? 0.46 + mRng() * 0.12 : 0.24 + mRng() * 0.20;
      const capScale = i === 0 ? 1.05 : 0.62 + mRng() * 0.32;

      const xOff = Math.cos(ang) * dist;
      const zOff = Math.sin(ang) * dist;

      const stipeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(xOff * 0.4, 0, zOff * 0.4),
        new THREE.Vector3(xOff * 1.25, height * 0.52, zOff * 1.25),
        new THREE.Vector3(xOff, height, zOff),
      ]);
      const stipe = new THREE.Mesh(
        new THREE.TubeGeometry(stipeCurve, 10, 0.013 * capScale, 6, false),
        stipeMat
      );
      stipe.castShadow = true;
      g.add(stipe);

      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(xOff, height - 0.01, zOff);
      cap.scale.setScalar(capScale);
      cap.rotation.z = -xOff * 0.8;
      cap.rotation.x = zOff * 0.8;
      cap.castShadow = true;
      g.add(cap);
    }

    return g;
  }

  function buildSundewSentinelGroup(
    seedNum: number,
    emissives: THREE.MeshStandardMaterial[]
  ): THREE.Group {
    const sRng = createMulberry32(seedNum);
    const g = new THREE.Group();

    const stalkMat = new THREE.MeshStandardMaterial({
      color: 0x7c3626,
      emissive: new THREE.Color(0x5c1f14),
      emissiveIntensity: 0.18,
      roughness: 0.5,
    });
    emissives.push(stalkMat);

    const centerRosette = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x456b34, roughness: 0.7 })
    );
    centerRosette.scale.y = 0.5;
    centerRosette.position.y = 0.02;
    g.add(centerRosette);

    const arms = 11;
    for (let i = 0; i < arms; i++) {
      const ang = (i / arms) * Math.PI * 2 + sRng() * 0.2;
      const reach = 0.20 + (i % 2) * 0.09 + sRng() * 0.05;
      const lift = 0.16 + (i % 3) * 0.06;

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.02, 0),
        new THREE.Vector3(Math.cos(ang) * reach * 0.55, lift, Math.sin(ang) * reach * 0.55),
        new THREE.Vector3(Math.cos(ang) * reach, lift * 0.72, Math.sin(ang) * reach),
      ]);

      const armMesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 9, 0.01, 5, false),
        stalkMat
      );
      armMesh.castShadow = true;
      g.add(armMesh);

      const tipPos = curve.getPoint(1);
      const dew = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 12), dewdropMaterial);
      dew.position.copy(tipPos);
      g.add(dew);
    }

    return g;
  }

  function registerPickable(specimen: LivingSpecimen, radius = 0.34, yOffset = 0.25): void {
    const hit = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 10), invisibleHitMat);
    hit.position.y = yOffset;
    hit.userData = { specimenId: specimen.id };
    specimen.group.add(hit);
    specimen.hitSphere = hit;
    pickableMeshes.push(hit);
  }

  // ============================================================================
  // PUBLIC SPAWN & LIFECYCLE TRANSITION METHODS
  // ============================================================================

  function spawnPromotedFlora(
    node: PlantRecord,
    customPos?: { x: number; z: number },
    instantGrow = false
  ): LivingSpecimen {
    const spot = customPos ?? nextGardenSpot();
    const y = substrate.sampleTerrainHeight(spot.x, spot.z);
    const seedNum =
      node.claimId.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7) >>> 0;

    const emissives: THREE.MeshStandardMaterial[] = [];
    let meshGroup: THREE.Group;

    switch (node.guild) {
      case 'governance':
        meshGroup = buildFernGroup(seedNum, emissives);
        break;
      case 'fintech':
        meshGroup = buildQuartzClusterGroup(seedNum, emissives);
        break;
      case 'mycelial_rd':
        meshGroup = buildBioluminescentMycenaGroup(seedNum, emissives);
        break;
      case 'sentinel_stpa':
        meshGroup = buildSundewSentinelGroup(seedNum, emissives);
        break;
    }

    const wrapper = new THREE.Group();
    wrapper.position.set(spot.x, y, spot.z);
    wrapper.add(meshGroup);
    root.add(wrapper);

    // Connect subterranean mycelial Merkle root thread
    substrate.addMycelialRootThread(spot.x, spot.z, GUILD_ROOT_HEX[node.guild]);

    const spec: LivingSpecimen = {
      id: node.claimId,
      claimId: node.claimId,
      guild: node.guild,
      title: node.title,
      latinBinomial: LATIN_NAMES[node.guild],
      kind: 'promoted_flora',
      verdict: node.verdict,
      vcs: node.verifiedVcs,
      bar: node.rhetoricalBar,
      digest: node.rfc8785Digest,
      contract: node.executableContract,
      group: wrapper,
      hitSphere: null as unknown as THREE.Mesh,
      basePos: new THREE.Vector3(spot.x, y, spot.z),
      thetaX: (rng() - 0.5) * 0.08,
      thetaZ: (rng() - 0.5) * 0.08,
      omegaX: 0,
      omegaZ: 0,
      growthProgress: instantGrow ? 1.0 : 0.05,
      emissiveMeshes: emissives,
    };

    if (!instantGrow) {
      wrapper.scale.setScalar(0.05);
    }

    registerPickable(spec, 0.36, 0.26);
    specimens.set(spec.id, spec);
    return spec;
  }

  function spawnProposedSpore(
    claim: CandidateClaim,
    customPos?: { x: number; z: number }
  ): LivingSpecimen {
    const spot = customPos ?? {
      x: (rng() - 0.5) * 3.4,
      z: (rng() - 0.5) * 3.4,
    };
    // Clamp inside glass vessel
    const r = Math.hypot(spot.x, spot.z);
    if (r > 2.2) {
      spot.x *= 2.2 / r;
      spot.z *= 2.2 / r;
    }
    const hoverY = 1.15 + rng() * 1.15;

    const wrapper = new THREE.Group();
    wrapper.position.set(spot.x, hoverY, spot.z);

    const glowColor = GUILD_ROOT_HEX[claim.guild];
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(glowColor),
      emissiveIntensity: 1.15,
      roughness: 0.2,
    });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 1), coreMat);
    wrapper.add(core);

    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 16, 16),
      new THREE.MeshPhysicalMaterial({
        color: glowColor,
        transmission: 0.85,
        transparent: true,
        opacity: 0.7,
        roughness: 0.1,
        ior: 1.4,
      })
    );
    wrapper.add(halo);

    root.add(wrapper);

    const spec: LivingSpecimen = {
      id: claim.claimId,
      claimId: claim.claimId,
      guild: claim.guild,
      title: claim.title,
      latinBinomial: 'Spora proposita (Bucket-B Volatile Candidate)',
      kind: 'proposed_spore',
      verdict: 'PROPOSED',
      vcs: claim.initialVcs,
      bar: claim.rhetoricalBar,
      digest: 'pending:2-seed-epoch',
      contract: claim.executableContract,
      group: wrapper,
      hitSphere: null as unknown as THREE.Mesh,
      basePos: new THREE.Vector3(spot.x, hoverY, spot.z),
      thetaX: 0,
      thetaZ: 0,
      omegaX: 0,
      omegaZ: 0,
      growthProgress: 1.0,
      emissiveMeshes: [coreMat],
    };

    registerPickable(spec, 0.24, 0);
    specimens.set(spec.id, spec);
    return spec;
  }

  function spawnAmberFossil(node: SealedLedgerNode): LivingSpecimen {
    // Embed right inside the visible cutaway geological soil layer near the glass skirt!
    const angle = rng() * Math.PI * 2;
    const radius = 2.74;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = -0.26 - rng() * 0.24;

    const wrapper = new THREE.Group();
    wrapper.position.set(x, y, z);

    const noduleGeo = new THREE.DodecahedronGeometry(0.095, 1);
    noduleGeo.scale(1.25, 0.78, 1.0);
    const nodule = new THREE.Mesh(noduleGeo, amberMaterial);
    nodule.rotation.set(rng() * 2, rng() * 3, rng());
    wrapper.add(nodule);

    // Trapped dark fossilized spore inclusion inside the amber!
    const inclusionMat = new THREE.MeshStandardMaterial({
      color: 0x3b1806,
      emissive: new THREE.Color(0xd97706),
      emissiveIntensity: 0.55,
      roughness: 0.6,
    });
    const inclusion = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), inclusionMat);
    wrapper.add(inclusion);

    root.add(wrapper);

    const spec: LivingSpecimen = {
      id: node.claimId,
      claimId: node.claimId,
      guild: node.guild,
      title: node.title,
      latinBinomial: 'Succinum falsificatum (Negative-Space Amber Stratum)',
      kind: 'amber_fossil',
      verdict: node.verdict,
      vcs: node.verifiedVcs,
      bar: node.rhetoricalBar,
      digest: node.negativeSpaceExclusionHash ?? node.rfc8785Digest,
      contract: node.failureSignature ?? node.executableContract,
      group: wrapper,
      hitSphere: null as unknown as THREE.Mesh,
      basePos: new THREE.Vector3(x, y, z),
      thetaX: 0,
      thetaZ: 0,
      omegaX: 0,
      omegaZ: 0,
      growthProgress: 0.1,
      emissiveMeshes: [inclusionMat],
    };

    registerPickable(spec, 0.22, 0);
    specimens.set(spec.id, spec);
    return spec;
  }

  /**
   * Fires the 2-Seed Twin Optical Replay Beams from the brass roof emitters onto the target!
   */
  function fireTwoSeedOpticalBeams(targetWorld: THREE.Vector3, isPromote: boolean): void {
    const origin1 = new THREE.Vector3(-0.28, 3.18, 0);
    const origin2 = new THREE.Vector3(0.28, 3.18, 0);

    const geo1 = new THREE.BufferGeometry().setFromPoints([origin1, targetWorld]);
    const mat1 = new THREE.LineBasicMaterial({
      color: 0xf4be58,
      transparent: true,
      opacity: 0.95,
    });
    const line1 = new THREE.Line(geo1, mat1);
    root.add(line1);

    const geo2 = new THREE.BufferGeometry().setFromPoints([origin2, targetWorld]);
    const mat2 = new THREE.LineBasicMaterial({
      color: isPromote ? 0x58e0d0 : 0xe86f52,
      transparent: true,
      opacity: 0.95,
    });
    const line2 = new THREE.Line(geo2, mat2);
    root.add(line2);

    const ringGeo = new THREE.RingGeometry(0.06, 0.11, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: isPromote ? 0x74e39a : 0xe89b3c,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.copy(targetWorld);
    root.add(ringMesh);

    while (activeBeams.length >= 2) {
      const oldest = activeBeams.shift()!;
      root.remove(oldest.line1);
      root.remove(oldest.line2);
      root.remove(oldest.ringMesh);
      oldest.line1.geometry.dispose();
      oldest.line2.geometry.dispose();
      oldest.ringMesh.geometry.dispose();
    }

    activeBeams.push({
      targetPos: targetWorld.clone(),
      age: 0,
      duration: 0.42,
      isPromote,
      line1,
      line2,
      ringMesh,
    });
  }

  function removeSpecimenVisuals(id: string): { x: number; z: number } | undefined {
    const existing = specimens.get(id);
    if (!existing) return undefined;
    const prevXZ = { x: existing.basePos.x, z: existing.basePos.z };
    const hitIdx = pickableMeshes.indexOf(existing.hitSphere);
    if (hitIdx !== -1) pickableMeshes.splice(hitIdx, 1);
    root.remove(existing.group);
    specimens.delete(id);
    return prevXZ;
  }

  function transitionSporeOnVerdict(
    claimId: string,
    sealedNode: SealedLedgerNode
  ): LivingSpecimen {
    const prevSpot = removeSpecimenVisuals(claimId);
    substrate.pulseChlorineSieve(1.1);

    if (sealedNode.verdict === 'PROMOTED_VERIFIED') {
      // Choose valid moss ground spot near where spore hovered
      let landSpot = prevSpot;
      if (
        !landSpot ||
        substrate.sampleTerrainHeight(landSpot.x, landSpot.z) < -0.09 ||
        Math.hypot(landSpot.x, landSpot.z) > 2.45
      ) {
        landSpot = nextGardenSpot();
      }
      const grown = spawnPromotedFlora(sealedNode, landSpot, false);
      // Kick initial spring oscillation from landing
      grown.omegaX = (rng() - 0.5) * 2.4;
      grown.omegaZ = (rng() - 0.5) * 2.4;
      fireTwoSeedOpticalBeams(grown.basePos.clone().add(new THREE.Vector3(0, 0.25, 0)), true);
      return grown;
    } else {
      const amber = spawnAmberFossil(sealedNode);
      fireTwoSeedOpticalBeams(amber.basePos, false);
      return amber;
    }
  }

  /**
   * Epoch 1242 (RCPT-1242 · NODE-087): Blooms a Crystalline Golden-Cyan Paradigm Lotus
   * when a Shadow RCU candidate survives 10,000 EPOCH probes + out-of-sample reality check!
   */
  function spawnAxiomLotus(node: SealedLedgerNode): LivingSpecimen {
    const angle = rng() * Math.PI * 2;
    const radius = 0.55 + rng() * 0.65;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = Math.max(0.02, substrate.sampleTerrainHeight(x, z));

    const wrapper = new THREE.Group();
    wrapper.position.set(x, y, z);

    const emissives: THREE.MeshStandardMaterial[] = [];

    // Stem + Golden RCU Halo Torus
    const stemMat = new THREE.MeshStandardMaterial({
      color: 0x3ba87a,
      emissive: new THREE.Color(0x185c44),
      emissiveIntensity: 0.25,
      roughness: 0.4,
    });
    emissives.push(stemMat);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.42, 10), stemMat);
    stem.position.y = 0.21;
    wrapper.add(stem);

    const rcuRingMat = new THREE.MeshStandardMaterial({
      color: 0xf4be58,
      emissive: new THREE.Color(0xd99b26),
      emissiveIntensity: 0.65,
      metalness: 0.82,
      roughness: 0.18,
    });
    emissives.push(rcuRingMat);

    const rcuRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.012, 12, 36), rcuRingMat);
    rcuRing.rotation.x = Math.PI / 2;
    rcuRing.position.y = 0.44;
    wrapper.add(rcuRing);

    // 8 Crystalline Crown-Petal Blades around glowing Cyan-Gold Core
    const petalMat = new THREE.MeshPhysicalMaterial({
      color: 0x9ef5e8,
      emissive: new THREE.Color(0x28b8a4),
      emissiveIntensity: 0.42,
      transmission: 0.72,
      transparent: true,
      ior: 1.54,
      roughness: 0.08,
      clearcoat: 1.0,
    });

    for (let p = 0; p < 8; p++) {
      const a = (p / 8) * Math.PI * 2;
      const petalGeo = new THREE.ConeGeometry(0.075, 0.28, 6);
      const petal = new THREE.Mesh(petalGeo, petalMat);
      petal.position.set(Math.cos(a) * 0.12, 0.47, Math.sin(a) * 0.12);
      petal.rotation.z = -Math.cos(a) * 0.68;
      petal.rotation.x = Math.sin(a) * 0.68;
      wrapper.add(petal);
    }

    const coreOrb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.075, 1),
      rcuRingMat
    );
    coreOrb.position.y = 0.50;
    wrapper.add(coreOrb);

    wrapper.scale.setScalar(0.08);
    root.add(wrapper);
    substrate.addMycelialRootThread(x, z, 0xf4be58);
    fireTwoSeedOpticalBeams(new THREE.Vector3(x, y + 0.45, z), true);

    const spec: LivingSpecimen = {
      id: node.claimId,
      claimId: node.claimId,
      guild: node.guild,
      title: node.title,
      latinBinomial: 'Nelumbo rcu-mutabilis (Shadow RCU Paradigm Lotus)',
      kind: 'axiom_lotus',
      verdict: 'AXIOM_EVOLVED_RCU',
      vcs: node.verifiedVcs,
      bar: node.rhetoricalBar,
      digest: node.rfc8785Digest,
      contract: node.executableContract,
      group: wrapper,
      hitSphere: null as unknown as THREE.Mesh,
      basePos: new THREE.Vector3(x, y, z),
      thetaX: 0.04,
      thetaZ: -0.03,
      omegaX: 0,
      omegaZ: 0,
      growthProgress: 0.08,
      emissiveMeshes: emissives,
    };

    registerPickable(spec, 0.36, 0.36);
    specimens.set(spec.id, spec);
    return spec;
  }

  function spawnAmberFossilDirect(node: SealedLedgerNode): LivingSpecimen {
    const amber = spawnAmberFossil(node);
    fireTwoSeedOpticalBeams(amber.basePos, false);
    return amber;
  }

  // ============================================================================
  // KELVIN-VOIGT & CUBIC DUFFING VISCOELASTIC PHYSICS LOOP
  // ============================================================================
  function applyTactileBrushImpulse(
    worldPoint: THREE.Vector3,
    velocityDelta: THREE.Vector2
  ): void {
    specimens.forEach((spec) => {
      if (spec.kind !== 'promoted_flora' && spec.kind !== 'axiom_lotus') return;
      const dx = spec.basePos.x - worldPoint.x;
      const dz = spec.basePos.z - worldPoint.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.72) {
        const falloff = (1 - dist / 0.72) * 2.6;
        spec.omegaZ -= velocityDelta.x * falloff;
        spec.omegaX += velocityDelta.y * falloff;
      }
    });
  }

  function triggerGlobalMistSway(intensity = 1.0): void {
    specimens.forEach((spec) => {
      if (spec.kind === 'promoted_flora' || spec.kind === 'axiom_lotus') {
        spec.omegaX += (rng() - 0.5) * 3.2 * intensity;
        spec.omegaZ += (rng() - 0.5) * 3.2 * intensity;
      }
    });
  }

  function update(dt: number, elapsed: number, nightGlowFactor: number): void {
    const clampedDt = Math.min(0.05, dt);
    const stiffnessK = 26.0;
    const cubicK3 = 14.5;
    const dampingC = 4.2;

    let idx = 0;
    specimens.forEach((spec) => {
      idx++;
      if (spec.kind === 'promoted_flora' || spec.kind === 'axiom_lotus') {
        if (spec.growthProgress < 1.0) {
          spec.growthProgress = Math.min(1.0, spec.growthProgress + clampedDt * 1.45);
          const eased = 1 - Math.pow(1 - spec.growthProgress, 3);
          spec.group.scale.setScalar(Math.max(0.05, eased));
        }

        const breezeX = Math.sin(elapsed * 1.3 + idx * 0.9) * 0.22;
        const breezeZ = Math.cos(elapsed * 1.1 + idx * 1.3) * 0.22;

        // Evolved Axiom Lotus obeys full non-linear Duffing-Voigt hardening law!
        const nonLinX = spec.kind === 'axiom_lotus' ? -cubicK3 * Math.pow(spec.thetaX, 3) : 0;
        const nonLinZ = spec.kind === 'axiom_lotus' ? -cubicK3 * Math.pow(spec.thetaZ, 3) : 0;

        const accX = -stiffnessK * spec.thetaX + nonLinX - dampingC * spec.omegaX + breezeX;
        const accZ = -stiffnessK * spec.thetaZ + nonLinZ - dampingC * spec.omegaZ + breezeZ;

        spec.omegaX += accX * clampedDt;
        spec.omegaZ += accZ * clampedDt;
        spec.thetaX += spec.omegaX * clampedDt;
        spec.thetaZ += spec.omegaZ * clampedDt;

        spec.group.rotation.x = spec.thetaX;
        spec.group.rotation.z = spec.thetaZ;
        if (spec.kind === 'axiom_lotus') {
          spec.group.rotation.y = elapsed * 0.45;
        }

        for (const mat of spec.emissiveMeshes) {
          const baseGlow = spec.kind === 'axiom_lotus' ? 0.55 : spec.guild === 'mycelial_rd' ? 0.35 : 0.08;
          const nightBoost = spec.guild === 'mycelial_rd' ? 1.45 : 0.42;
          mat.emissiveIntensity = baseGlow + nightGlowFactor * nightBoost;
        }
      } else if (spec.kind === 'proposed_spore') {
        spec.group.position.y =
          spec.basePos.y + Math.sin(elapsed * 2.1 + idx * 1.7) * 0.085;
        spec.group.rotation.y = elapsed * 0.8 + idx;
      } else if (spec.kind === 'amber_fossil') {
        if (spec.growthProgress < 1.0) {
          spec.growthProgress = Math.min(1.0, spec.growthProgress + clampedDt * 2.2);
          spec.group.scale.setScalar(spec.growthProgress);
        }
      }
    });

    for (let i = activeBeams.length - 1; i >= 0; i--) {
      const b = activeBeams[i];
      b.age += clampedDt;
      const t = b.age / b.duration;
      if (t >= 1.0) {
        root.remove(b.line1);
        root.remove(b.line2);
        root.remove(b.ringMesh);
        b.line1.geometry.dispose();
        b.line2.geometry.dispose();
        b.ringMesh.geometry.dispose();
        activeBeams.splice(i, 1);
      } else {
        const alpha = 1.0 - t;
        (b.line1.material as THREE.LineBasicMaterial).opacity = alpha;
        (b.line2.material as THREE.LineBasicMaterial).opacity = alpha;
        const ringMat = b.ringMesh.material as THREE.MeshBasicMaterial;
        ringMat.opacity = alpha * 0.9;
        b.ringMesh.scale.setScalar(1.0 + t * 3.8);
      }
    }
  }

  return {
    root,
    pickableMeshes,
    specimens,
    spawnPromotedFlora,
    spawnProposedSpore,
    spawnAxiomLotus,
    spawnAmberFossilDirect,
    transitionSporeOnVerdict,
    applyTactileBrushImpulse,
    triggerGlobalMistSway,
    update,
  };
}
