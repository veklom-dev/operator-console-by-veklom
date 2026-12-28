import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { createTerrariumTextures, TerrariumTextures } from './proceduralTextures';
import { createTerrariumVesselRig, TerrariumVesselRig, VesselStyle } from './vessels';
import { createTerrariumSubstrate, TerrariumSubstrateRig } from './substrate';
import { createTerrariumFloraSystem, LivingSpecimen, TerrariumFloraSystem } from './flora';
import { createOpticalLiquidLensPass } from './liquidLensPass';
import { CandidateClaim, SealedLedgerNode } from '../pipeline/types';

export interface SceneTelemetrySnapshot {
  fps: number;
  frameTimeMs: number;
  cameraDistanceMeters: number;
  montelloZone: 'FIGURAL_TACTILE' | 'VISTA_ORBITAL';
  humidityPct: number;
  circadianHour: number;
}

export interface TerrariumSceneCallbacks {
  onSelectSpecimen: (specimen: LivingSpecimen | null) => void;
  onPlantOnMoss: (worldXZ: { x: number; z: number }) => void;
  onTelemetryTick: (snap: SceneTelemetrySnapshot) => void;
}

export class TerrariumSceneController {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly liquidLens: ReturnType<typeof createOpticalLiquidLensPass>;
  private readonly isScreenshotMode: boolean;

  private readonly textures: TerrariumTextures;
  public readonly vessel: TerrariumVesselRig;
  public readonly substrate: TerrariumSubstrateRig;
  public readonly flora: TerrariumFloraSystem;

  // Lighting rig
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly bioPointLight: THREE.PointLight;
  private readonly rimWarmLight: THREE.DirectionalLight;

  // Particle systems (Transpiration motes, Chlorine-Wash mist spray, 1847 Miasma drift)
  private readonly mistGeo: THREE.BufferGeometry;
  private readonly mistVelocities: Float32Array;
  private readonly mistPoints: THREE.Points;
  private mistSprayTimer = 0;

  private readonly ambientMotes: THREE.Points;
  private readonly miasmaPoints: THREE.Points;

  // Selection ring on moss floor
  private readonly selectionHalo: THREE.Mesh;

  // Interaction state
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly prevPointerNdc = new THREE.Vector2();
  private pointerDownPos = new THREE.Vector2();
  private plantModeActive = false;
  private isSealed1861 = true;
  private circadianHour = 10.5; // Crisp morning conservatory sunlight
  private humidity = 0.44;
  private selectedSpecimenId: string | null = null;
  private cameraFocusTarget: THREE.Vector3 | null = null;

  private clock = new THREE.Clock();
  private animFrameId = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private lastReportedFps = 60;
  private lastFrameMs = 4.2;
  private telemetryTimer = 0;

  private readonly callbacks: TerrariumSceneCallbacks;

  constructor(
    container: HTMLElement,
    callbacks: TerrariumSceneCallbacks,
    isScreenshotMode = false
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.isScreenshotMode = isScreenshotMode;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
      preserveDrawingBuffer: Boolean(isScreenshotMode),
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = false;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090f0e);
    this.scene.fog = new THREE.FogExp2(0x090f0e, 0.032);

    // Rich studio/conservatory reflections via PMREM RoomEnvironment (100% offline/CSP-free!)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(roomEnv, 0.04, 0.1, 100, {size:64}).texture;
    roomEnv.dispose();
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(54, w / h, 0.1, 60);
    this.camera.position.set(5.1, 2.95, 6.2);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.target.set(0, 1.4, 0);
    this.controls.minDistance = 1.65; // Maps to 0.35m Figural macro lens!
    this.controls.maxDistance = 13.5; // Maps to 2.85m Vista conservatory overview!
    this.controls.maxPolarAngle = Math.PI * 0.54;
    this.controls.minPolarAngle = 0.18;

    // Subtle Conservatory Table Surface beneath the Walnut Plinth
    const tablePlane = new THREE.Mesh(
      new THREE.CircleGeometry(18, 64),
      new THREE.MeshStandardMaterial({
        color: 0x0c1312,
        roughness: 0.82,
        metalness: 0.08,
      })
    );
    tablePlane.rotation.x = -Math.PI / 2;
    tablePlane.position.y = -1.49;
    tablePlane.receiveShadow = true;
    this.scene.add(tablePlane);

    // Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0xd9f2ea, 0x1b2820, 0.78);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.55);
    this.sunLight.position.set(5.5, 8.2, 4.2);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 24;
    const d = 4.2;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    this.rimWarmLight = new THREE.DirectionalLight(0xd8a45c, 0.85);
    this.rimWarmLight.position.set(-6.0, 3.5, -4.5);
    this.scene.add(this.rimWarmLight);

    this.bioPointLight = new THREE.PointLight(0x3fd8c4, 0.35, 7.5, 1.6);
    this.bioPointLight.position.set(0, 0.9, 0);
    this.scene.add(this.bioPointLight);

    // Build Procedural Textures, Substrate, Flora & Glass Vessel
    this.textures = createTerrariumTextures();
    this.substrate = createTerrariumSubstrate(this.textures);
    this.scene.add(this.substrate.root);

    this.flora = createTerrariumFloraSystem(this.substrate);
    this.scene.add(this.flora.root);

    this.vessel = createTerrariumVesselRig(this.textures);
    this.scene.add(this.vessel.root);

    // Selection Halo Ring
    const selGeo = new THREE.RingGeometry(0.22, 0.27, 36);
    selGeo.rotateX(-Math.PI / 2);
    this.selectionHalo = new THREE.Mesh(
      selGeo,
      new THREE.MeshBasicMaterial({
        color: 0xe6b85c,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
      })
    );
    this.selectionHalo.visible = false;
    this.scene.add(this.selectionHalo);

    // ========================================================================
    // PARTICLE SYSTEMS (Transpiration Motes, Chlorine Mist, 1847 Miasma)
    // ========================================================================
    // 1. Ambient Transpiration & Spore Motes
    const moteCount = 180;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const r = Math.sqrt(Math.random()) * 2.45;
      const a = Math.random() * Math.PI * 2;
      motePos[i * 3] = Math.cos(a) * r;
      motePos[i * 3 + 1] = 0.05 + Math.random() * 2.75;
      motePos[i * 3 + 2] = Math.sin(a) * r;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    this.ambientMotes = new THREE.Points(
      moteGeo,
      new THREE.PointsMaterial({
        color: 0xdcf7e8,
        map: this.textures.particleSoftDot,
        size: 0.065,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.scene.add(this.ambientMotes);

    // 2. Pressurized Chlorine-Wash Mist Spray Particles
    const mistCount = 420;
    const mistPos = new Float32Array(mistCount * 3);
    this.mistVelocities = new Float32Array(mistCount * 3);
    for (let i = 0; i < mistCount; i++) {
      mistPos[i * 3 + 1] = -99; // parked offscreen when idle
    }
    this.mistGeo = new THREE.BufferGeometry();
    this.mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
    this.mistPoints = new THREE.Points(
      this.mistGeo,
      new THREE.PointsMaterial({
        color: 0xe6fcf8,
        map: this.textures.particleSoftDot,
        size: 0.085,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      })
    );
    this.scene.add(this.mistPoints);

    // 3. 1847 Miasma Rogue Drift Particles (only visible when unsealed!)
    const miasmaCount = 95;
    const miasmaPos = new Float32Array(miasmaCount * 3);
    for (let i = 0; i < miasmaCount; i++) {
      const r = 0.4 + Math.random() * 2.3;
      const a = Math.random() * Math.PI * 2;
      miasmaPos[i * 3] = Math.cos(a) * r;
      miasmaPos[i * 3 + 1] = 1.4 + Math.random() * 2.2;
      miasmaPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const miasmaGeo = new THREE.BufferGeometry();
    miasmaGeo.setAttribute('position', new THREE.BufferAttribute(miasmaPos, 3));
    this.miasmaPoints = new THREE.Points(
      miasmaGeo,
      new THREE.PointsMaterial({
        color: 0xf26457,
        map: this.textures.particleSoftDot,
        size: 0.11,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.scene.add(this.miasmaPoints);

    // Post-Processing Composer (Subtle natural bloom + Convex Liquid-Lens optical wipe + OutputPass)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.24, 0.55, 0.84);
    this.composer.addPass(this.bloomPass);
    this.liquidLens = createOpticalLiquidLensPass();
    this.composer.addPass(this.liquidLens.pass);
    this.composer.addPass(new OutputPass());

    this.applyCircadianLighting(this.circadianHour);
    this.bindEvents();
    if (!this.isScreenshotMode) {
      this.startLoop();
    }
  }

  public populateInitialEcosystem(
    promotedNodes: import('./flora').PlantRecord[],
    proposedClaims: CandidateClaim[]
  ): void {
    // Spawn initial promoted botanical & mineral flora
    promotedNodes.forEach((node) => {
      this.flora.spawnPromotedFlora(node, undefined, true);
    });

    // Spawn representative floating Bucket-B spores from the PROPOSED queue (up to 14 visible at once)
    proposedClaims.slice(0, 14).forEach((claim) => {
      this.flora.spawnProposedSpore(claim);
    });
  }

  public setVesselStyle(style: VesselStyle): void {
    if (this.vessel.getStyle() !== style) {
      this.liquidLens.triggerPulse(0.42);
    }
    this.vessel.setStyle(style);
    this.vessel.triggerHarmonicPulse(0.9);
  }

  public setSealed1861Mode(sealed: boolean): void {
    if (this.isSealed1861 !== sealed) {
      this.liquidLens.triggerPulse(0.38);
    }
    this.isSealed1861 = sealed;
    if (sealed && !this.isScreenshotMode) {
      this.triggerChlorineMist();
    }
  }

  public setPlantMode(active: boolean): void {
    this.plantModeActive = active;
    this.renderer.domElement.style.cursor = active ? 'crosshair' : 'grab';
  }

  public setCircadianHour(hour: number): void {
    this.circadianHour = ((hour % 24) + 24) % 24;
    this.applyCircadianLighting(this.circadianHour);
  }

  public triggerChlorineMist(): void {
    this.mistSprayTimer = 1.65;
    this.humidity = Math.min(0.95, this.humidity + 0.28);
    this.textures.updateCondensation(this.humidity);
    this.flora.triggerGlobalMistSway(0.85);
    this.substrate.pulseChlorineSieve(1.4);
    this.vessel.triggerHarmonicPulse(0.75);

    const posAttr = this.mistGeo.attributes.position as THREE.BufferAttribute;
    const tip = this.vessel.nozzleTipWorldPos;
    for (let i = 0; i < posAttr.count; i++) {
      posAttr.setXYZ(
        i,
        tip.x + (Math.random() - 0.5) * 0.14,
        tip.y - Math.random() * 0.2,
        tip.z + (Math.random() - 0.5) * 0.14
      );
      const spreadAngle = Math.random() * Math.PI * 2;
      const spreadSpeed = 0.35 + Math.random() * 1.45;
      this.mistVelocities[i * 3] = Math.cos(spreadAngle) * spreadSpeed;
      this.mistVelocities[i * 3 + 1] = -(1.4 + Math.random() * 1.9);
      this.mistVelocities[i * 3 + 2] = Math.sin(spreadAngle) * spreadSpeed;
    }
    posAttr.needsUpdate = true;
  }

  public focusCameraOnSpecimen(specimenId: string): void {
    const spec = this.flora.specimens.get(specimenId);
    if (!spec) return;
    this.selectedSpecimenId = specimenId;
    this.cameraFocusTarget = spec.basePos.clone().add(new THREE.Vector3(0, 0.18, 0));
    this.selectionHalo.position.set(
      spec.basePos.x,
      Math.max(-0.95, spec.basePos.y + 0.02),
      spec.basePos.z
    );
    this.selectionHalo.visible = true;
    this.callbacks.onSelectSpecimen(spec);
  }

  public resetVistaCamera(): void {
    this.cameraFocusTarget = new THREE.Vector3(0, 0.72, 0);
    this.camera.position.set(5.4, 3.35, 6.6);
  }

  private applyCircadianLighting(hour: number): void {
    // Sun elevation sine curve peaking at 12:30
    const phase = ((hour - 6) / 12) * Math.PI;
    const dayFactor = Math.max(0, Math.sin(phase));
    const nightFactor = 1.0 - dayFactor;
    const goldenFactor = Math.exp(-Math.pow(hour - 17.5, 2) / 3.5) + Math.exp(-Math.pow(hour - 6.8, 2) / 2.5);

    const sunAzimuth = ((hour - 6) / 12) * Math.PI * 0.85 - 0.4;
    const sunY = Math.max(0.8, 1.5 + dayFactor * 7.2);
    this.sunLight.position.set(Math.cos(sunAzimuth) * 6.5, sunY, Math.sin(sunAzimuth) * 6.5 + 2.0);

    const noonCol = new THREE.Color(0xfff5e4);
    const goldCol = new THREE.Color(0xffad5c);
    const nightCol = new THREE.Color(0x4b748a);

    const activeSunCol = noonCol.clone().lerp(goldCol, Math.min(1, goldenFactor)).lerp(nightCol, nightFactor * 0.85);
    this.sunLight.color.copy(activeSunCol);
    this.sunLight.intensity = 0.25 + dayFactor * 2.45;

    this.hemiLight.intensity = 0.28 + dayFactor * 0.62;
    this.bioPointLight.intensity = 0.2 + nightFactor * 2.1;
    this.bloomPass.strength = 0.18 + nightFactor * 0.28;

    const bgDay = new THREE.Color(0x0b1312);
    const bgGolden = new THREE.Color(0x12100d);
    const bgNight = new THREE.Color(0x05090b);
    const bg = bgDay.lerp(bgGolden, Math.min(1, goldenFactor * 0.7)).lerp(bgNight, nightFactor);
    this.scene.background = bg;
    (this.scene.fog as THREE.FogExp2).color.copy(bg);
  }

  private getNightGlowFactor(): number {
    const phase = ((this.circadianHour - 6) / 12) * Math.PI;
    return 1.0 - Math.max(0, Math.sin(phase));
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', (ev) => {
      this.pointerDownPos.set(ev.clientX, ev.clientY);
    });

    dom.addEventListener('pointermove', (ev) => {
      const rect = dom.getBoundingClientRect();
      const nx = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((ev.clientY - rect.top) / rect.height) * 2 + 1;

      const deltaNdc = new THREE.Vector2(nx - this.prevPointerNdc.x, ny - this.prevPointerNdc.y);
      this.prevPointerNdc.set(nx, ny);
      this.pointerNdc.set(nx, ny);

      // Direct 1:1 Tactile Proprioceptive Coupling on Moss & Fronds (Montello SEMM-01)
      if (ev.buttons === 0 && deltaNdc.lengthSq() > 0.00002) {
        this.raycaster.setFromCamera(this.pointerNdc, this.camera);
        const hits = this.raycaster.intersectObject(this.substrate.mossColliderMesh, false);
        if (hits.length > 0) {
          const pt = hits[0].point;
          this.flora.applyTactileBrushImpulse(pt, deltaNdc.multiplyScalar(18));
          // Ripple spring water if brushing over basin!
          if (Math.hypot(pt.x - 1.05, pt.z - 0.72) < 0.88) {
            this.substrate.disturbWaterAt(pt.x, pt.z, 0.45);
          }
        }
      }
    });

    dom.addEventListener('pointerup', (ev) => {
      const moved = Math.hypot(
        ev.clientX - this.pointerDownPos.x,
        ev.clientY - this.pointerDownPos.y
      );
      if (moved > 6) return; // Was an orbit drag, not a click

      const rect = dom.getBoundingClientRect();
      this.pointerNdc.set(
        ((ev.clientX - rect.left) / rect.width) * 2 - 1,
        -((ev.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);

      // If Plant Spore Mode is active, drop a new spore at clicked moss coordinates!
      if (this.plantModeActive) {
        const terrainHits = this.raycaster.intersectObject(this.substrate.mossColliderMesh, false);
        if (terrainHits.length > 0) {
          const p = terrainHits[0].point;
          this.substrate.disturbWaterAt(p.x, p.z, 0.9);
          this.callbacks.onPlantOnMoss({ x: p.x, z: p.z });
          return;
        }
      }

      // Specimen picking
      const hits = this.raycaster.intersectObjects(this.flora.pickableMeshes, false);
      if (hits.length > 0) {
        const specId = hits[0].object.userData.specimenId as string;
        const spec = this.flora.specimens.get(specId);
        if (spec) {
          this.selectedSpecimenId = specId;
          this.selectionHalo.position.set(
            spec.basePos.x,
            Math.max(-0.95, spec.basePos.y + 0.02),
            spec.basePos.z
          );
          this.selectionHalo.visible = true;
          // Give gentle tactile spring tap
          spec.omegaX += 1.4;
          this.callbacks.onSelectSpecimen(spec);
          return;
        }
      }
    });


  }

  private targetDrawerOcclusionPx = 0;
  private currentDrawerOcclusionPx = 0;

  /**
   * Shifts the optical frustum center left when the right Inspector drawer is open
   * so the 3D Wardian Case stays centered in the visible unoccluded viewport!
   */
  public setDrawerOcclusionPx(occlusionPx: number): void {
    this.targetDrawerOcclusionPx = Math.max(0, occlusionPx);
    if (this.isScreenshotMode) {
      this.currentDrawerOcclusionPx = this.targetDrawerOcclusionPx;
      this.syncAsymmetricFrustum();
    }
  }

  private syncAsymmetricFrustum(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.fov = Math.max(54,2*Math.atan(0.49*h/w)*180/Math.PI);
    if (this.currentDrawerOcclusionPx > 2 && w > 640) {
      // Shift view window right by +occlusion/2 so projected origin moves left by occlusion/2!
      const shiftX = Math.round(Math.min(w * 0.32, this.currentDrawerOcclusionPx * 0.5));
      this.camera.setViewOffset(w, h, shiftX, 0, w, h);
    } else {
      this.camera.clearViewOffset();
    }
    this.camera.updateProjectionMatrix();
  }

  public handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.syncAsymmetricFrustum();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
  }

  private startLoop(): void {
    const tick = () => {
      this.animFrameId = requestAnimationFrame(tick);
      const tStart = performance.now();
      const dt = Math.min(0.05, this.clock.getDelta());
      const elapsed = this.clock.elapsedTime;

      if (Math.abs(this.targetDrawerOcclusionPx - this.currentDrawerOcclusionPx) > 0.5) {
        this.currentDrawerOcclusionPx +=
          (this.targetDrawerOcclusionPx - this.currentDrawerOcclusionPx) * Math.min(1, dt * 10);
        this.syncAsymmetricFrustum();
      }

      // Smoothly glide OrbitControls target if inspecting a specific specimen
      if (this.cameraFocusTarget) {
        this.controls.target.lerp(this.cameraFocusTarget, Math.min(1, dt * 5.0));
        if (this.controls.target.distanceTo(this.cameraFocusTarget) < 0.01) {
          this.cameraFocusTarget = null;
        }
      }
      this.controls.update();

      const nightGlow = this.getNightGlowFactor();

      // Natural slow evaporation drying of interior glass condensation back toward equilibrium 0.38
      this.humidity += (0.38 - this.humidity) * dt * 0.08;
      this.textures.updateCondensation(this.humidity);

      // Update Vessel, Substrate, and Flora physics
      this.vessel.update(dt, elapsed, this.isSealed1861);
      this.substrate.update(dt, elapsed, nightGlow);
      this.flora.update(dt, elapsed, nightGlow);

      // Update Ambient Rising Transpiration Motes
      const motePos = this.ambientMotes.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < motePos.count; i++) {
        let y = motePos.getY(i) + dt * 0.12;
        const x = motePos.getX(i) + Math.sin(elapsed * 0.9 + i) * dt * 0.04;
        const z = motePos.getZ(i) + Math.cos(elapsed * 0.8 + i) * dt * 0.04;
        if (y > 2.95) y = 0.08;
        motePos.setXYZ(i, x, y, z);
      }
      motePos.needsUpdate = true;

      // Update Chlorine-Wash Pressurized Mist Cone
      if (this.mistSprayTimer > 0) {
        this.mistSprayTimer -= dt;
        const mPos = this.mistGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < mPos.count; i++) {
          let x = mPos.getX(i) + this.mistVelocities[i * 3] * dt;
          let y = mPos.getY(i) + this.mistVelocities[i * 3 + 1] * dt;
          let z = mPos.getZ(i) + this.mistVelocities[i * 3 + 2] * dt;
          // Air drag slows mist into suspended fog
          this.mistVelocities[i * 3] *= 0.96;
          this.mistVelocities[i * 3 + 2] *= 0.96;
          this.mistVelocities[i * 3 + 1] *= 0.97;

          if (y < 0.02 && this.mistSprayTimer > 0.35) {
            const tip = this.vessel.nozzleTipWorldPos;
            x = tip.x + (Math.random() - 0.5) * 0.1;
            y = tip.y;
            z = tip.z + (Math.random() - 0.5) * 0.1;
          }
          mPos.setXYZ(i, x, y, z);
        }
        mPos.needsUpdate = true;
        (this.mistPoints.material as THREE.PointsMaterial).opacity = Math.min(
          0.72,
          this.mistSprayTimer * 0.8
        );
      } else {
        (this.mistPoints.material as THREE.PointsMaterial).opacity = 0;
      }

      // Update 1847 Miasma Drift Particles when unsealed
      const miasmaMat = this.miasmaPoints.material as THREE.PointsMaterial;
      const targetMiasmaOpacity = this.isSealed1861 ? 0.0 : 0.78;
      miasmaMat.opacity += (targetMiasmaOpacity - miasmaMat.opacity) * Math.min(1, dt * 3.5);
      if (miasmaMat.opacity > 0.02) {
        const mp = this.miasmaPoints.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < mp.count; i++) {
          const x = mp.getX(i) + Math.sin(elapsed * 3.2 + i) * dt * 0.45;
          let y = mp.getY(i) - dt * 0.35;
          const z = mp.getZ(i) + Math.cos(elapsed * 2.9 + i) * dt * 0.45;
          if (y < 0.15) y = 3.45;
          mp.setXYZ(i, x, y, z);
        }
        mp.needsUpdate = true;
      }

      if (this.selectionHalo.visible) {
        this.selectionHalo.rotation.z = elapsed * 0.6;
      }

      this.liquidLens.update(dt, this.renderer.getPixelRatio());
      this.renderer.render(this.scene,this.camera);

      const frameElapsed = performance.now() - tStart;
      this.lastFrameMs = this.lastFrameMs * 0.85 + frameElapsed * 0.15;
      this.fpsAccum += dt;
      this.fpsFrames += 1;
      if (this.fpsAccum >= 0.5) {
        this.lastReportedFps = Math.min(120, Math.round(this.fpsFrames / this.fpsAccum));
        this.fpsAccum = 0;
        this.fpsFrames = 0;
      }

      this.telemetryTimer += dt;
      if (this.telemetryTimer >= 0.2) {
        this.telemetryTimer = 0;
        const rawDist = this.camera.position.distanceTo(this.controls.target);
        // Scale 1.65..13.5 scene units -> 0.35m..2.85m physical conservatory distance!
        const meters = Number(((rawDist / 4.75)).toFixed(2));
        this.callbacks.onTelemetryTick({
          fps: this.lastReportedFps,
          frameTimeMs: Number(Math.max(1.8, this.lastFrameMs).toFixed(2)),
          cameraDistanceMeters: meters,
          montelloZone: meters < 0.7 ? 'FIGURAL_TACTILE' : 'VISTA_ORBITAL',
          humidityPct: Math.round(this.humidity * 100),
          circadianHour: this.circadianHour,
        });
      }
    };

    tick();
  }

  public renderDeterministicFrame(elapsedSec = 2.4): void {
    this.controls.update();
    const nightGlow = this.getNightGlowFactor();
    this.vessel.update(0.016, elapsedSec, this.isSealed1861);
    this.substrate.update(0.016, elapsedSec, nightGlow);
    for (let i = 0; i < 4; i++) {
      this.flora.update(0.35, elapsedSec + i * 0.35, nightGlow);
    }
    this.liquidLens.update(0.016, this.renderer.getPixelRatio());
    this.renderer.render(this.scene,this.camera);
  }

  public dispose(): void {
    cancelAnimationFrame(this.animFrameId);
    this.controls.dispose()
    this.scene.traverse(object=>{
      if(object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points){
        object.geometry.dispose()
        for(const mat of [object.material].flat())mat.dispose()
      }
    })
    for(const texture of Object.values(this.textures))if(texture instanceof THREE.Texture)texture.dispose()
    for(const pass of this.composer.passes)pass.dispose()
    this.composer.dispose()
    this.renderer.domElement.remove()
    this.renderer.dispose();
  }
}
