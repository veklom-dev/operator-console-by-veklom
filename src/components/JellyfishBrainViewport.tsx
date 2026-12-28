import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Pause, Play, RotateCcw, Sprout } from 'lucide-react';
import {
  ClusterId,
  GrownNeuralNode,
  MAX_GROWN_NODES,
  PipelineMode,
  ReceiptStatus,
  SPECIMEN_CLUSTERS,
} from '../engine/veklomEngine';

interface JellyfishBrainViewportProps {
  liveActive?: boolean;
  mode: PipelineMode;
  selectedCluster: ClusterId;
  activeStageLabel: string;
  clusterEnergies: Record<ClusterId, number>;
  faultFlashCluster: ClusterId | null;
  lastFaultStatus: ReceiptStatus | null;
  pulseNonce: number;
  ringHead: number;
  generation: number;
  grownNodes: GrownNeuralNode[];
  autoGrowEnabled: boolean;
  recoverable: boolean;
  onSelectCluster: (cluster: ClusterId) => void;
  onToggleAutoGrow: () => void;
}

interface NodeMeta {
  basePos: THREE.Vector3;
  clusterId: ClusterId;
  phase: number;
  baseScale: number;
  accentColor: THREE.Color;
}

interface PulsePath {
  from: THREE.Vector3;
  to: THREE.Vector3;
  progress: number;
  speed: number;
  fromCluster: ClusterId;
  toCluster: ClusterId;
}

const _dummy = new THREE.Object3D();
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _color = new THREE.Color();
const _white = new THREE.Color('#f4fbff');
const _cyan = new THREE.Color('#63c7d6');
const _sage = new THREE.Color('#87d69b');
const _amber = new THREE.Color('#e8b954');
const _errorColor = new THREE.Color('#f27474');

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const JellyfishBrainViewport: React.FC<JellyfishBrainViewportProps> = ({
  liveActive,
  mode,
  selectedCluster,
  activeStageLabel,
  clusterEnergies,
  faultFlashCluster,
  lastFaultStatus,
  pulseNonce,
  ringHead,
  generation,
  grownNodes,
  autoGrowEnabled,
  recoverable,
  onSelectCluster,
  onToggleAutoGrow,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [paused, setPaused] = useState(false);
  const [hoveredCluster, setHoveredCluster] = useState<ClusterId | null>(null);
  const [webglError, setWebglError] = useState(false);

  const liveStateRef = useRef({
    mode,
    selectedCluster,
    clusterEnergies,
    faultFlashCluster,
    lastFaultStatus,
    pulseNonce,
    ringHead,
    grownNodes,
    recoverable,
    paused: false,
    resetCameraRequested: false,
    burstIntensity: 0.6,
    lastSeenPulseNonce: pulseNonce,
  });

  const onSelectClusterRef = useRef(onSelectCluster);
  onSelectClusterRef.current = onSelectCluster;

  useEffect(() => {
    const prev = liveStateRef.current;
    const hasNewPulse = pulseNonce !== prev.lastSeenPulseNonce;
    liveStateRef.current = {
      ...prev,
      mode,
      selectedCluster,
      clusterEnergies,
      faultFlashCluster,
      lastFaultStatus,
      pulseNonce,
      ringHead,
      grownNodes,
      recoverable,
      paused: liveActive===undefined ? paused : !liveActive,
      burstIntensity: hasNewPulse ? 1.0 : prev.burstIntensity,
      lastSeenPulseNonce: pulseNonce,
    };
  }, [
    mode,
    selectedCluster,
    clusterEnergies,
    faultFlashCluster,
    lastFaultStatus,
    pulseNonce,
    ringHead,
    grownNodes,
    recoverable,
    liveActive, paused,
  ]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(liveActive!==undefined || isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = false;
    renderer.setClearColor(0x0c1214, 0);

    const initWidth = Math.max(container.clientWidth, 320);
    const initHeight = Math.max(container.clientHeight, 360);
    renderer.setSize(initWidth, initHeight, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0c1214, 0.062);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, initWidth / initHeight, 0.1, 60);
    const defaultCamPos = new THREE.Vector3(0, 0.35, 5.95);
    camera.position.copy(defaultCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 3.2;
    controls.maxDistance = 9.0;
    controls.target.set(0, -0.16, 0);
    controls.update();

    // Balanced warm/cool studio + bioluminescent core lighting rig
    const hemiLight = new THREE.HemisphereLight(0xbbeeff, 0x102229, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.35);
    keyLight.position.set(4.5, 6.2, 5.0);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x63c7d6, 1.05);
    rimLight.position.set(-4.8, 2.2, -4.5);
    scene.add(rimLight);

    const coreLight = new THREE.PointLight(0xf4fbff, 2.5, 8.5, 1.6);
    coreLight.position.set(0, 0.35, 0.25);
    scene.add(coreLight);

    const specimenGroup = new THREE.Group();
    scene.add(specimenGroup);

    // 1. Translucent Glowing White Medusa / Jellyfish Cranial Bell (expands as model grows)
    const bellPoints: THREE.Vector2[] = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const angle = t * Math.PI * 0.68;
      const r = Math.sin(angle) * 1.48 * (1 + 0.06 * Math.sin(t * Math.PI * 5));
      const y = Math.cos(angle) * 1.18 + 0.24;
      bellPoints.push(new THREE.Vector2(Math.max(0.01, r), y));
    }
    const bellGeo = new THREE.LatheGeometry(bellPoints, 36);
    bellGeo.scale(1.06, 0.98, 0.94);

    const outerBellMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4fbff,
      emissive: 0x76d6e6,
      emissiveIntensity: 0.28,
      roughness: 0.12,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const outerBellMesh = new THREE.Mesh(bellGeo, outerBellMat);
    outerBellMesh.renderOrder = 3;
    specimenGroup.add(outerBellMesh);

    const innerBellGeo = bellGeo.clone();
    innerBellGeo.scale(0.84, 0.82, 0.84);
    const innerBellMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      emissive: 0xdff7ff,
      emissiveIntensity: 0.35,
      roughness: 0.32,
      metalness: 0.0,
      transparent: true,
      opacity: 0.15,
      wireframe: true,
      depthWrite: false,
    });
    const innerBellMesh = new THREE.Mesh(innerBellGeo, innerBellMat);
    innerBellMesh.renderOrder = 2;
    specimenGroup.add(innerBellMesh);

    const marginRingGeo = new THREE.TorusGeometry(1.32, 0.02, 12, 64);
    marginRingGeo.rotateX(Math.PI / 2);
    const marginRingMat = new THREE.MeshStandardMaterial({
      color: 0xf4fbff,
      emissive: 0x63c7d6,
      emissiveIntensity: 0.72,
      roughness: 0.25,
      metalness: 0.2,
      transparent: true,
      opacity: 0.6,
    });
    const marginRing = new THREE.Mesh(marginRingGeo, marginRingMat);
    marginRing.position.y = -0.34;
    specimenGroup.add(marginRing);

    // 2. Baseline Neural Soma Nodes across all 6 functional clusters
    const rand = seededRandom(49000);
    const nodes: NodeMeta[] = [];

    for (const cluster of SPECIMEN_CLUSTERS) {
      const anchorVec = new THREE.Vector3(...cluster.anchor);
      const accent = new THREE.Color(cluster.accentHex);

      for (let i = 0; i < cluster.nodeCount; i++) {
        const u = rand() * Math.PI * 2;
        const v = Math.acos(2 * rand() - 1);
        const radius =
          cluster.id === 'stigmergic-stem'
            ? 0.14 + rand() * 0.5
            : 0.14 + Math.pow(rand(), 0.7) * 0.5;

        let x = anchorVec.x + radius * Math.sin(v) * Math.cos(u);
        let y = anchorVec.y + radius * Math.cos(v) * (cluster.id === 'stigmergic-stem' ? 1.2 : 0.7);
        let z = anchorVec.z + radius * Math.sin(v) * Math.sin(u);

        if (cluster.id === 'latent-core') {
          const side = i % 2 === 0 ? 1 : -1;
          x = side * (0.26 + Math.abs(x) * 0.68);
          y = 0.62 + (y - 0.92) * 0.5;
        }

        nodes.push({
          basePos: new THREE.Vector3(x, y, z),
          clusterId: cluster.id,
          phase: rand() * Math.PI * 2,
          baseScale: 0.013 + rand() * 0.015,
          accentColor: accent,
        });
      }
    }

    const nodeGeo = new THREE.SphereGeometry(1, 10, 10);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.75,
      roughness: 0.2,
      metalness: 0.08,
    });
    const nodeInstanced = new THREE.InstancedMesh(nodeGeo, nodeMat, nodes.length);
    nodeInstanced.frustumCulled = false;
    nodeInstanced.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(nodes.length * 3),
      3
    );
    specimenGroup.add(nodeInstanced);

    // 2B. DYNAMICALLY GROWING NEUROGENESIS LAYER (sprouts new verified soma buds + dendritic synapses!)
    const grownBudGeo = new THREE.OctahedronGeometry(1, 1);
    const grownBudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.95,
      roughness: 0.15,
      metalness: 0.1,
    });
    const grownInstanced = new THREE.InstancedMesh(grownBudGeo, grownBudMat, MAX_GROWN_NODES);
    grownInstanced.frustumCulled = false;
    grownInstanced.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(MAX_GROWN_NODES * 3),
      3
    );
    specimenGroup.add(grownInstanced);

    const grownLinePositions = new Float32Array(MAX_GROWN_NODES * 6);
    const grownLineColors = new Float32Array(MAX_GROWN_NODES * 6);
    const grownLineGeo = new THREE.BufferGeometry();
    grownLineGeo.setAttribute('position', new THREE.BufferAttribute(grownLinePositions, 3));
    grownLineGeo.setAttribute('color', new THREE.BufferAttribute(grownLineColors, 3));
    const grownLineMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const grownLines = new THREE.LineSegments(grownLineGeo, grownLineMat);
    grownLines.frustumCulled = false;
    specimenGroup.add(grownLines);

    // Track per-node birth animation progress so newly sprouted neurons visibly bloom outward
    const birthAgeMap = new Map<string, number>();

    // 3. Baseline Synaptic Filaments
    const filamentPairs: [number, number][] = [];
    for (let i = 0; i < nodes.length; i++) {
      let linked = 0;
      for (let j = i + 1; j < nodes.length && linked < 3; j++) {
        const d = nodes[i].basePos.distanceTo(nodes[j].basePos);
        if (d < 0.6 && (nodes[i].clusterId === nodes[j].clusterId || rand() < 0.24)) {
          filamentPairs.push([i, j]);
          linked++;
        }
      }
    }

    const filamentPositions = new Float32Array(filamentPairs.length * 6);
    const filamentColors = new Float32Array(filamentPairs.length * 6);
    const filamentGeo = new THREE.BufferGeometry();
    filamentGeo.setAttribute('position', new THREE.BufferAttribute(filamentPositions, 3));
    filamentGeo.setAttribute('color', new THREE.BufferAttribute(filamentColors, 3));
    const filamentMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const filamentLines = new THREE.LineSegments(filamentGeo, filamentMat);
    specimenGroup.add(filamentLines);

    // 4. Trailing Bioluminescent Jellyfish Axon Tentacles (12 TubeGeometries)
    const tentacleGroup = new THREE.Group();
    const tentacleMeshes: { mesh: THREE.Mesh; phase: number }[] = [];
    const tentacleMat = new THREE.MeshPhysicalMaterial({
      color: 0xeaf8ff,
      emissive: 0x63c7d6,
      emissiveIntensity: 0.42,
      roughness: 0.28,
      metalness: 0.05,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });

    for (let t = 0; t < 12; t++) {
      const angle = (t / 12) * Math.PI * 2;
      const rad = t % 3 === 0 ? 0.34 : 0.78 + (t % 2) * 0.26;
      const pts: THREE.Vector3[] = [];
      const length = 1.32 + (t % 4) * 0.24;
      for (let s = 0; s <= 7; s++) {
        const frac = s / 7;
        const sway = Math.sin(frac * Math.PI * 1.8 + t) * 0.16 * frac;
        pts.push(
          new THREE.Vector3(
            Math.cos(angle) * rad * (1 - frac * 0.45) + sway,
            -0.3 - frac * length,
            Math.sin(angle) * rad * (1 - frac * 0.45) + Math.cos(frac * 4 + t) * 0.1 * frac
          )
        );
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeo = new THREE.TubeGeometry(curve, 18, 0.01 + (t % 3) * 0.004, 6, false);
      const mesh = new THREE.Mesh(tubeGeo, tentacleMat);
      tentacleGroup.add(mesh);
      tentacleMeshes.push({ mesh, phase: t * 0.75 });
    }
    specimenGroup.add(tentacleGroup);

    // 5. Concentric Orbital Calibration Rings & 8 Ring-Buffer Carrier Packets
    const orbitalGroup = new THREE.Group();
    const ringMatPrimary = new THREE.MeshStandardMaterial({
      color: 0x63c7d6,
      emissive: 0x63c7d6,
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.78,
      transparent: true,
      opacity: 0.56,
    });
    const ringMatSecondary = new THREE.MeshStandardMaterial({
      color: 0x94a8b0,
      emissive: 0x38515c,
      emissiveIntensity: 0.3,
      roughness: 0.48,
      metalness: 0.55,
      transparent: true,
      opacity: 0.4,
    });

    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.98, 0.011, 10, 96), ringMatPrimary);
    ring1.rotation.set(Math.PI * 0.42, 0.18, 0);
    orbitalGroup.add(ring1);

    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.008, 10, 96), ringMatSecondary);
    ring2.rotation.set(Math.PI * 0.56, -0.35, 0.24);
    orbitalGroup.add(ring2);

    const ring3 = new THREE.Mesh(new THREE.TorusGeometry(1.68, 0.007, 8, 72), ringMatSecondary);
    ring3.rotation.set(Math.PI * 0.25, 0.5, -0.3);
    orbitalGroup.add(ring3);

    const carrierGeo = new THREE.SphereGeometry(0.044, 10, 10);
    const carrierMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.85,
      roughness: 0.18,
      metalness: 0.1,
    });
    const carrierInstanced = new THREE.InstancedMesh(carrierGeo, carrierMat, 8);
    carrierInstanced.frustumCulled = false;
    carrierInstanced.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(8 * 3),
      3
    );
    ring1.add(carrierInstanced);
    specimenGroup.add(orbitalGroup);

    // 6. Traveling Bioluminescent Signal Pulses
    const pulsePaths: PulsePath[] = [];
    const clusterPairs: [ClusterId, ClusterId][] = [
      ['latent-core', 'layerskip-gate'],
      ['layerskip-gate', 'ring-bridge'],
      ['ring-bridge', 'kv-prm'],
      ['kv-prm', 'merkle-vault'],
      ['merkle-vault', 'stigmergic-stem'],
      ['latent-core', 'kv-prm'],
      ['layerskip-gate', 'merkle-vault'],
      ['ring-bridge', 'merkle-vault'],
      ['latent-core', 'ring-bridge'],
      ['stigmergic-stem', 'latent-core'],
    ];

    const anchorMap = new Map<ClusterId, THREE.Vector3>(
      SPECIMEN_CLUSTERS.map((c) => [c.id, new THREE.Vector3(...c.anchor)])
    );

    const PULSE_COUNT = 42;
    for (let i = 0; i < PULSE_COUNT; i++) {
      const pair = clusterPairs[i % clusterPairs.length];
      const fromAnchor = anchorMap.get(pair[0])!;
      const toAnchor = anchorMap.get(pair[1])!;
      pulsePaths.push({
        from: fromAnchor.clone().add(
          new THREE.Vector3((rand() - 0.5) * 0.45, (rand() - 0.5) * 0.3, (rand() - 0.5) * 0.45)
        ),
        to: toAnchor.clone().add(
          new THREE.Vector3((rand() - 0.5) * 0.45, (rand() - 0.5) * 0.3, (rand() - 0.5) * 0.45)
        ),
        progress: rand(),
        speed: 0.45 + rand() * 0.55,
        fromCluster: pair[0],
        toCluster: pair[1],
      });
    }

    const pulseGeo = new THREE.SphereGeometry(0.032, 8, 8);
    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.94,
    });
    const pulseInstanced = new THREE.InstancedMesh(pulseGeo, pulseMat, PULSE_COUNT);
    pulseInstanced.frustumCulled = false;
    pulseInstanced.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(PULSE_COUNT * 3),
      3
    );
    specimenGroup.add(pulseInstanced);

    // 7. Interactive Proxy Spheres for Raycasting Cluster Clicks & Hovers
    const proxyMeshes: THREE.Mesh[] = [];
    const proxyGeo = new THREE.SphereGeometry(0.56, 12, 12);
    const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
    for (const cluster of SPECIMEN_CLUSTERS) {
      const proxy = new THREE.Mesh(proxyGeo, proxyMat);
      proxy.position.set(...cluster.anchor);
      proxy.userData.clusterId = cluster.id;
      specimenGroup.add(proxy);
      proxyMeshes.push(proxy);
    }

    const selectionHaloGeo = new THREE.TorusGeometry(0.44, 0.012, 10, 48);
    const selectionHaloMat = new THREE.MeshBasicMaterial({
      color: 0xf4fbff,
      transparent: true,
      opacity: 0.72,
    });
    const selectionHalo = new THREE.Mesh(selectionHaloGeo, selectionHaloMat);
    specimenGroup.add(selectionHalo);

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastHoverCheck = 0;

    const updatePointerNdc = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (dist > 6) return;
      updatePointerNdc(e);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(proxyMeshes, false);
      if (hits.length > 0) {
        const id = hits[0].object.userData.clusterId as ClusterId | undefined;
        if (id) {
          liveStateRef.current.burstIntensity = 1.0;
          onSelectClusterRef.current(id);
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 75) return;
      lastHoverCheck = now;
      updatePointerNdc(e);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(proxyMeshes, false);
      const nextHover =
        hits.length > 0 ? ((hits[0].object.userData.clusterId as ClusterId) ?? null) : null;
      setHoveredCluster((prev) => (prev === nextHover ? prev : nextHover));
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 200);
        const h = Math.max(Math.floor(entry.contentRect.height), 240);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        if(liveActive!==undefined) pulseInstanced.visible=false
      renderer.render(scene, camera);
      }
    });
    resizeObserver.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let disposed = false;
    let frameHandle = 0;
    let simTime = 0;
    let lastPerf = performance.now();
    let smoothCanopyGrowth = 1.0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      if (!sync) {
        frameHandle = window.setTimeout(cb, 140);
        return;
      }
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameHandle = window.setTimeout(poll, 8);
        } else {
          gl.deleteSync(sync);
          frameHandle = window.setTimeout(cb, 140);
        }
      };
      frameHandle = window.setTimeout(poll, 8);
    };

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min((now - lastPerf) / 1000, 0.12);
      lastPerf = now;

      const st = liveStateRef.current;

      if (st.resetCameraRequested) {
        camera.position.lerp(defaultCamPos, 1 - Math.exp(-8 * dt));
        controls.target.lerp(_vecA.set(0, -0.16, 0), 1 - Math.exp(-8 * dt));
        if (camera.position.distanceTo(defaultCamPos) < 0.03) {
          camera.position.copy(defaultCamPos);
          st.resetCameraRequested = false;
        }
      }

      if (!st.paused) {
        simTime += dt;
        st.burstIntensity = Math.max(0.15, st.burstIntensity - dt * 0.45);
      }

      const isHybrid = st.mode === 'hybrid-v2-v3';
      const isFaultAlert =
        !st.recoverable ||
        (st.faultFlashCluster !== null &&
          (st.lastFaultStatus === 'FAIL_CLOSED' || st.lastFaultStatus === 'KILL_REJECTED'));

      // Physical structural expansion as verified neurons grow!
      let verifiedGrownCount = 0;
      for (let i = 0; i < st.grownNodes.length; i++) {
        if (!st.grownNodes[i].quarantined) verifiedGrownCount++;
      }
      const targetCanopyGrowth = 1.0 + Math.min(0.22, verifiedGrownCount * 0.0014);
      smoothCanopyGrowth = THREE.MathUtils.damp(smoothCanopyGrowth, targetCanopyGrowth, 3.5, dt);

      const swimFreq = isHybrid ? 1.55 : 0.72;
      const breath = Math.sin(simTime * swimFreq);
      const bellExpand = smoothCanopyGrowth * (1.0 + breath * 0.045 + st.burstIntensity * 0.025);
      const bellHeight = smoothCanopyGrowth * (1.0 - breath * 0.03);
      outerBellMesh.scale.set(bellExpand, bellHeight, bellExpand);
      innerBellMesh.scale.set(bellExpand * 0.84, bellHeight * 0.82, bellExpand * 0.84);
      marginRing.scale.set(bellExpand, bellExpand, bellExpand);
      specimenGroup.position.y = Math.sin(simTime * 0.85) * 0.08;
      specimenGroup.rotation.y += st.paused ? 0 : dt * (isHybrid ? 0.14 : 0.05);

      if (isFaultAlert) {
        outerBellMat.emissive.lerp(_errorColor, 0.15);
        outerBellMat.emissiveIntensity = 0.36 + 0.12 * Math.sin(simTime * 7.5);
        coreLight.color.lerp(_errorColor, 0.18);
      } else if (isHybrid) {
        outerBellMat.emissive.lerp(_cyan, 0.12);
        outerBellMat.emissiveIntensity = 0.25 + st.burstIntensity * 0.18;
        coreLight.color.lerp(_white, 0.12);
      } else {
        outerBellMat.emissive.lerp(_amber, 0.12);
        outerBellMat.emissiveIntensity = 0.16;
        coreLight.color.lerp(_amber, 0.12);
      }

      for (let i = 0; i < tentacleMeshes.length; i++) {
        const tm = tentacleMeshes[i];
        tm.mesh.rotation.z = Math.sin(simTime * 1.3 + tm.phase) * 0.065;
        tm.mesh.rotation.x = Math.cos(simTime * 1.1 + tm.phase) * 0.045;
      }

      ring1.rotation.z += st.paused ? 0 : dt * (isHybrid ? 0.42 : 0.11);
      ring2.rotation.z -= st.paused ? 0 : dt * (isHybrid ? 0.24 : 0.08);
      ring3.rotation.y += st.paused ? 0 : dt * (isHybrid ? 0.3 : 0.09);

      for (let slot = 0; slot < 8; slot++) {
        const theta = (slot / 8) * Math.PI * 2;
        const isHead = slot === st.ringHead;
        _dummy.position.set(Math.cos(theta) * 1.98, Math.sin(theta) * 1.98, 0);
        const s = isHead ? 1.55 + Math.sin(simTime * 6) * 0.2 : 0.82;
        _dummy.scale.setScalar(s);
        _dummy.rotation.set(0, 0, 0);
        _dummy.updateMatrix();
        carrierInstanced.setMatrixAt(slot, _dummy.matrix);

        if (isHead && isFaultAlert) {
          _color.copy(_errorColor);
        } else if (isHead) {
          _color.copy(_white);
        } else if (isHybrid) {
          _color.copy(slot % 2 === 0 ? _cyan : _sage);
        } else {
          _color.copy(_amber).multiplyScalar(0.75);
        }
        carrierInstanced.setColorAt(slot, _color);
      }
      carrierInstanced.instanceMatrix.needsUpdate = true;
      if (carrierInstanced.instanceColor) carrierInstanced.instanceColor.needsUpdate = true;

      // Update baseline soma nodes
      const posArr = filamentGeo.attributes.position.array as Float32Array;
      const colArr = filamentGeo.attributes.color.array as Float32Array;

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const energy = st.clusterEnergies[n.clusterId] ?? 0.5;
        const isSelected = n.clusterId === st.selectedCluster;
        const isFaultNode = isFaultAlert && n.clusterId === st.faultFlashCluster;

        const wobble = Math.sin(simTime * (isHybrid ? 2.4 : 1.0) + n.phase);
        const radialScale = n.clusterId === 'stigmergic-stem' ? 1.0 : bellExpand;
        const px = n.basePos.x * radialScale + wobble * 0.016;
        const py = n.basePos.y * bellHeight + Math.cos(simTime * 1.8 + n.phase) * 0.014;
        const pz = n.basePos.z * radialScale;

        const scaleBoost =
          1.0 + energy * 0.42 + (isSelected ? 0.28 : 0) + (wobble > 0.65 ? 0.18 : 0);
        _dummy.position.set(px, py, pz);
        _dummy.scale.setScalar(n.baseScale * scaleBoost);
        _dummy.updateMatrix();
        nodeInstanced.setMatrixAt(i, _dummy.matrix);

        if (isFaultNode) {
          _color.copy(_errorColor).lerp(_white, 0.18 + 0.2 * Math.abs(wobble));
        } else if (!isHybrid) {
          _color.copy(_amber).lerp(_white, energy * 0.35);
        } else {
          _color
            .copy(n.accentColor)
            .lerp(_white, Math.min(0.85, energy * 0.4 + (isSelected ? 0.25 : 0)));
        }
        nodeInstanced.setColorAt(i, _color);
      }
      nodeInstanced.instanceMatrix.needsUpdate = true;
      if (nodeInstanced.instanceColor) nodeInstanced.instanceColor.needsUpdate = true;

      // Update DYNAMICALLY GROWN NEUROGENESIS BUDS & FRESH DENDRITIC SYNAPSES
      const gLinePos = grownLineGeo.attributes.position.array as Float32Array;
      const gLineCol = grownLineGeo.attributes.color.array as Float32Array;
      const activeGrownCount = Math.min(st.grownNodes.length, MAX_GROWN_NODES);
      grownInstanced.count = activeGrownCount;
      let activeLineVerts = 0;

      for (let i = 0; i < activeGrownCount; i++) {
        const gn = st.grownNodes[i];
        const prevAge = birthAgeMap.get(gn.id) ?? 0;
        const nextAge = Math.min(1.0, prevAge + (st.paused ? 0 : dt * 1.9));
        birthAgeMap.set(gn.id, nextAge);

        // Smooth ease-out sprouting interpolation from parent -> daughter position
        const sproutT = 1 - Math.pow(1 - nextAge, 3);
        const parentScale = gn.quarantined ? 1.0 : bellExpand;
        const px0 = gn.parentPosition[0] * parentScale;
        const py0 = gn.parentPosition[1] * (gn.quarantined ? 1.0 : bellHeight);
        const pz0 = gn.parentPosition[2] * parentScale;

        let tx = gn.position[0] * parentScale;
        let ty = gn.position[1] * (gn.quarantined ? 1.0 : bellHeight);
        let tz = gn.position[2] * parentScale;

        if (gn.quarantined) {
          // Quarantined RCPT-1416 candidates slowly orbit outside the bell membrane
          const orbitAng = simTime * 0.35 + i * 0.9;
          const cosA = Math.cos(orbitAng);
          const sinA = Math.sin(orbitAng);
          const rx = tx * cosA - tz * sinA;
          const rz = tx * sinA + tz * cosA;
          tx = rx;
          tz = rz;
        }

        const cx = THREE.MathUtils.lerp(px0, tx, sproutT);
        const cy = THREE.MathUtils.lerp(py0, ty, sproutT);
        const cz = THREE.MathUtils.lerp(pz0, tz, sproutT);

        // Scale reflects live stigmergic trace weight + sprouting pop-in
        const budRadius = gn.quarantined
          ? 0.03 * sproutT
          : (0.018 + gn.stigmergicWeight * 0.022) * sproutT;
        _dummy.position.set(cx, cy, cz);
        _dummy.rotation.set(simTime * 0.8 + i, simTime * 0.5, 0);
        _dummy.scale.setScalar(budRadius);
        _dummy.updateMatrix();
        grownInstanced.setMatrixAt(i, _dummy.matrix);

        if (gn.quarantined) {
          _color.copy(_amber);
        } else if (nextAge < 0.85) {
          // Newly sprouted verified neuron flashes bright specimen-white/sage bloom
          _color.copy(_white).lerp(_sage, 0.35);
        } else {
          _color.copy(_sage).lerp(_cyan, 0.45).multiplyScalar(0.55 + gn.stigmergicWeight * 0.55);
        }
        grownInstanced.setColorAt(i, _color);

        if (!gn.quarantined) {
          // Only verified nodes connect via dendritic synaptic filament into the core
          const off = activeLineVerts * 3;
          gLinePos[off] = px0;
          gLinePos[off + 1] = py0;
          gLinePos[off + 2] = pz0;
          gLinePos[off + 3] = cx;
          gLinePos[off + 4] = cy;
          gLinePos[off + 5] = cz;
          gLineCol[off] = _cyan.r * 0.7;
          gLineCol[off + 1] = _cyan.g * 0.7;
          gLineCol[off + 2] = _cyan.b * 0.7;
          gLineCol[off + 3] = _sage.r;
          gLineCol[off + 4] = _sage.g;
          gLineCol[off + 5] = _sage.b;
          activeLineVerts += 2;
        }
      }
      grownLineGeo.setDrawRange(0, activeLineVerts);
      grownInstanced.instanceMatrix.needsUpdate = true;
      if (grownInstanced.instanceColor) grownInstanced.instanceColor.needsUpdate = true;
      grownLineGeo.attributes.position.needsUpdate = true;
      grownLineGeo.attributes.color.needsUpdate = true;

      // Update baseline synaptic filaments
      for (let f = 0; f < filamentPairs.length; f++) {
        const [aIdx, bIdx] = filamentPairs[f];
        const na = nodes[aIdx];
        const nb = nodes[bIdx];
        const ea = st.clusterEnergies[na.clusterId] ?? 0.4;
        const eb = st.clusterEnergies[nb.clusterId] ?? 0.4;
        const bright = Math.min(1, (ea + eb) * 0.52 + st.burstIntensity * 0.22);

        const baseOff = f * 6;
        posArr[baseOff] = na.basePos.x * bellExpand;
        posArr[baseOff + 1] = na.basePos.y * bellHeight;
        posArr[baseOff + 2] = na.basePos.z * bellExpand;
        posArr[baseOff + 3] = nb.basePos.x * bellExpand;
        posArr[baseOff + 4] = nb.basePos.y * bellHeight;
        posArr[baseOff + 5] = nb.basePos.z * bellExpand;

        if (
          isFaultAlert &&
          (!st.recoverable ||
            na.clusterId === st.faultFlashCluster ||
            nb.clusterId === st.faultFlashCluster)
        ) {
          _color.copy(_errorColor).multiplyScalar(0.95);
        } else if (isHybrid) {
          _color.copy(_cyan).lerp(_white, bright * 0.65).multiplyScalar(0.32 + bright * 0.68);
        } else {
          _color.copy(_amber).multiplyScalar(0.18 + bright * 0.42);
        }

        colArr[baseOff] = _color.r;
        colArr[baseOff + 1] = _color.g;
        colArr[baseOff + 2] = _color.b;
        colArr[baseOff + 3] = _color.r;
        colArr[baseOff + 4] = _color.g;
        colArr[baseOff + 5] = _color.b;
      }
      filamentGeo.attributes.position.needsUpdate = true;
      filamentGeo.attributes.color.needsUpdate = true;

      // Update traveling bioluminescent impulse orbs
      const activePulseLimit = isHybrid ? PULSE_COUNT : 8;
      for (let i = 0; i < PULSE_COUNT; i++) {
        const p = pulsePaths[i];
        if (!st.paused) {
          p.progress = (p.progress + dt * p.speed * (isHybrid ? 1.15 : 0.36)) % 1.0;
        }
        if (i >= activePulseLimit) {
          _dummy.position.set(0, -99, 0);
          _dummy.scale.setScalar(0.001);
          _dummy.updateMatrix();
          pulseInstanced.setMatrixAt(i, _dummy.matrix);
          continue;
        }

        _vecA.copy(p.from).multiplyScalar(bellExpand);
        _vecB.copy(p.to).multiplyScalar(bellExpand);
        _dummy.position.lerpVectors(_vecA, _vecB, p.progress);
        _dummy.position.y += Math.sin(p.progress * Math.PI) * 0.22;
        const sizePulse = Math.sin(p.progress * Math.PI) * (isHybrid ? 1.35 : 0.9);
        _dummy.scale.setScalar(Math.max(0.25, sizePulse));
        _dummy.updateMatrix();
        pulseInstanced.setMatrixAt(i, _dummy.matrix);

        if (isFaultAlert && (!st.recoverable || p.toCluster === st.faultFlashCluster)) {
          _color.copy(_errorColor);
        } else if (isHybrid) {
          _color.copy(i % 3 === 0 ? _white : i % 3 === 1 ? _cyan : _sage);
        } else {
          _color.copy(_amber);
        }
        pulseInstanced.setColorAt(i, _color);
      }
      pulseInstanced.instanceMatrix.needsUpdate = true;
      if (pulseInstanced.instanceColor) pulseInstanced.instanceColor.needsUpdate = true;

      const targetAnchor = anchorMap.get(st.selectedCluster);
      if (targetAnchor) {
        _vecB.copy(targetAnchor).multiplyScalar(bellExpand);
        selectionHalo.position.lerp(_vecB, 1 - Math.exp(-9 * dt));
        selectionHalo.lookAt(camera.position);
        const haloScale = 0.96 + Math.sin(simTime * 3.2) * 0.06;
        selectionHalo.scale.setScalar(haloScale);
        selectionHaloMat.color.copy(
          isFaultAlert && st.selectedCluster === st.faultFlashCluster ? _errorColor : _white
        );
      }

      controls.update();
      if(liveActive!==undefined) pulseInstanced.visible=false
      renderer.render(scene, camera);
      if(liveActive!==undefined){
        frameHandle=window.setTimeout(tick,st.paused?240:60)
        return
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameHandle = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameHandle);
      clearTimeout(frameHandle);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      envTarget.dispose();
      bellGeo.dispose();
      innerBellGeo.dispose();
      marginRingGeo.dispose();
      nodeGeo.dispose();
      grownBudGeo.dispose();
      grownLineGeo.dispose();
      filamentGeo.dispose();
      carrierGeo.dispose();
      pulseGeo.dispose();
      proxyGeo.dispose();
      selectionHaloGeo.dispose();
      outerBellMat.dispose();
      innerBellMat.dispose();
      marginRingMat.dispose();
      nodeMat.dispose();
      grownBudMat.dispose();
      grownLineMat.dispose();
      filamentMat.dispose();
      tentacleMat.dispose();
      ringMatPrimary.dispose();
      ringMatSecondary.dispose();
      carrierMat.dispose();
      pulseMat.dispose();
      proxyMat.dispose();
      selectionHaloMat.dispose();
      renderer.dispose();
    };
  }, []);

  const handleResetCamera = () => {
    liveStateRef.current.resetCameraRequested = true;
  };

  const activeClusterObj =
    SPECIMEN_CLUSTERS.find((c) => c.id === (hoveredCluster ?? selectedCluster)) ??
    SPECIMEN_CLUSTERS[0];

  const verifiedGrownCount = grownNodes.filter((n) => !n.quarantined).length;
  const quarantinedGrownCount = grownNodes.length - verifiedGrownCount;

  if(liveActive!==undefined) return <div className="specimen" ref={mountRef}>{webglError && <div>3D view unavailable · WebGL required</div>}</div>
  return (
    <div
      className="brain-viewport-wrap"
      data-testid="brain-viewport"
      data-pipeline-mode={mode}
      data-selected-cluster={selectedCluster}
      data-active-stage={activeStageLabel}
      data-fault-status={lastFaultStatus ?? 'NOMINAL'}
      data-grown-nodes={verifiedGrownCount}
      data-generation={generation}
    >
      <div
        ref={mountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="Interactive 3D growing bioluminescent jellyfish brain specimen"
      />

      {webglError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#0c1214]">
          <p className="font-headline text-base font-semibold text-[#edf3f5]">
            WebGL Specimen Renderer Unavailable
          </p>
          <p className="mt-1 max-w-sm text-xs text-[#94a8b0]">
            Telemetry controls and live hardware inspectors remain fully operational below.
          </p>
        </div>
      )}

      {/* Top-Left Live Neurogenesis & Specimen Readout */}
      <div className="pointer-events-none absolute left-3.5 top-3.5 z-10 max-w-[calc(100%-224px)] sm:max-w-[420px] rounded-md border border-[#213138] bg-[#0c1214]/92 px-3 py-2">
        <div className="flex items-center gap-2 text-[11px] font-mono-label text-[#94a8b0]">
          <span className="whitespace-nowrap shrink-0 text-[#87d69b]">
            GEN {generation} · +{verifiedGrownCount} GROWN
          </span>
          <span aria-hidden="true" className="shrink-0">
            ·
          </span>
          <span className="truncate text-[#edf3f5]">{activeStageLabel}</span>
        </div>
        <div className="mt-0.5 flex items-center gap-2 truncate text-xs font-medium text-[#f4fbff]">
          <span className="truncate">{activeClusterObj.name}</span>
          {quarantinedGrownCount > 0 && (
            <span className="hidden sm:inline shrink-0 text-[10px] font-mono-label text-[#e8b954]">
              ({quarantinedGrownCount} halo quarantined)
            </span>
          )}
        </div>
      </div>

      {/* Top-Right Viewport Controls including Auto-Grow */}
      <div className="absolute right-3.5 top-3.5 z-10 flex items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleAutoGrow}
          aria-pressed={autoGrowEnabled}
          aria-label={autoGrowEnabled ? 'Pause autonomous model growth' : 'Resume autonomous model growth'}
          className={`flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            autoGrowEnabled
              ? 'border-[#87d69b]/55 bg-[#87d69b]/15 text-[#87d69b]'
              : 'border-[#213138] bg-[#0c1214]/92 text-[#94a8b0] hover:border-[#38515c] hover:text-[#edf3f5]'
          }`}
        >
          <Sprout className="h-3.5 w-3.5" />
          <span>{autoGrowEnabled ? 'Growing' : 'Grow Off'}</span>
        </button>
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-label={paused ? 'Resume specimen motion' : 'Pause specimen motion'}
          className="flex h-8 items-center gap-1 rounded-md border border-[#213138] bg-[#0c1214]/92 px-2 text-xs font-medium text-[#edf3f5] transition-colors hover:border-[#38515c] hover:text-[#63c7d6] whitespace-nowrap shrink-0"
        >
          {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{paused ? 'Play' : 'Pause'}</span>
        </button>
        <button
          type="button"
          onClick={handleResetCamera}
          aria-label="Reset specimen camera"
          className="flex h-8 w-8 items-center justify-center rounded-md border border-[#213138] bg-[#0c1214]/92 text-[#94a8b0] transition-colors hover:border-[#38515c] hover:text-[#edf3f5]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Bottom Interactive Cluster Selector Strip */}
      <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex flex-wrap items-center gap-1 rounded-md border border-[#213138] bg-[#0c1214]/92 p-1"
          role="group"
          aria-label="Specimen neural clusters"
        >
          {SPECIMEN_CLUSTERS.map((cluster) => {
            const active = selectedCluster === cluster.id;
            const isFault =
              faultFlashCluster === cluster.id &&
              (lastFaultStatus === 'FAIL_CLOSED' || lastFaultStatus === 'KILL_REJECTED');
            return (
              <button
                key={cluster.id}
                type="button"
                onClick={() => onSelectCluster(cluster.id)}
                className={`rounded px-2 py-1 text-[11px] font-mono-label transition-colors whitespace-nowrap shrink-0 ${
                  isFault
                    ? 'bg-[#f27474]/20 text-[#f27474] border border-[#f27474]/50'
                    : active
                      ? 'bg-[#163840] text-[#c7f0f7] border border-[#63c7d6]/45'
                      : 'text-[#94a8b0] border border-transparent hover:text-[#edf3f5]'
                }`}
              >
                {cluster.shortLabel}
              </button>
            );
          })}
        </div>

        <span className="hidden sm:inline-block rounded border border-[#213138] bg-[#0c1214]/92 px-2.5 py-1 text-[11px] font-mono-label text-[#94a8b0] whitespace-nowrap">
          Green buds: Verified growth · Amber halo: Quarantined
        </span>
      </div>
    </div>
  );
};
