import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  HeaderLayerId,
  LayerFilter,
  NETWORK_LINKS,
  NETWORK_STAGES,
  RoleId,
} from '../data/networkStages';
import {
  ConnectionPhaseId,
  getNextPhase,
  MissionEventId,
  PHASE_MAP,
  PhaseDirection,
} from '../data/connectionPhases';
import { audioEngine } from './audio';
import {
  buildBackupRelayPylon,
  buildHeroPacket,
  buildStageNode,
  createMaterialLibrary,
  MaterialLibrary,
  NodeRig,
  PacketRig,
} from './geometry';
import {
  createNodeLabelTexture,
  createTexturePack,
  ProceduralTexturePack,
} from './textures';

export interface SimulationSnapshot {
  role: RoleId;
  activeStage: number;
  progress: number; // 0..1 across full route
  playing: boolean;
  packetCamera: 'chase' | 'firstperson';
  packetIntegrity: number;
  packetTtl: number;
  packetEnergy: number;
  packetBoosting: boolean;
  packetLane: number; // -1, 0, +1
  packetLayersActive: Record<HeaderLayerId, boolean>;
  routeChoice: 'primary' | 'backup';
  shardsCollected: number;
  hazardsHit: number;
  journeyComplete: boolean;
  connectionPhase: ConnectionPhaseId;
  phaseDirection: PhaseDirection;
  roundTripComplete: boolean;
  severedLinks: Record<string, boolean>;
  layerFilter: LayerFilter;
  timeSlow: boolean;
  timeFrozen: boolean;
  scannerActive: boolean;
  scannedInfo: {
    title: string;
    subtitle: string;
    detail: string;
  } | null;
  toast: string | null;
}

interface HazardItem {
  mesh: THREE.Mesh;
  segment: number; // 0..5
  t: number; // 0..1 within segment
  lane: number; // -1 | 0 | 1
  kind: 'noise' | 'shard';
  collected: boolean;
}

interface TrafficPulse {
  mesh: THREE.Mesh;
  curveIndex: number; // link index
  t: number;
  speed: number;
  kind: 'https' | 'dns' | 'malicious' | 'jumbo';
}

interface BeamEffect {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface PingWave {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  origin: THREE.Vector3;
}

// Module-level pre-allocated scratch objects (zero GC inside animation loop)
const _v3a = new THREE.Vector3();
const _v3b = new THREE.Vector3();
const _v3c = new THREE.Vector3();
const _v3d = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class NetworkSceneEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;
  private textures: ProceduralTexturePack;
  private mats: MaterialLibrary;

  private nodeRigs: NodeRig[] = [];
  private labelSprites: THREE.Sprite[] = [];
  private linkMeshes: Map<string, { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; curve: THREE.CatmullRomCurve3 }> = new Map();
  private linkHitBoxes: THREE.Mesh[] = [];
  private mainCurves: THREE.CatmullRomCurve3[] = [];
  private backupCurve!: THREE.CatmullRomCurve3;
  private heroPacket: PacketRig;

  // Device operator bay preview packet
  private deviceBayPacket: THREE.Group;
  private deviceBayHitBox!: THREE.Mesh;
  private heroPacketHitBox!: THREE.Mesh;
  private deviceBayTargetY = 1.6;
  private deviceBayPhase = 0;

  // Instanced ambient pulses across fiber backbone
  private ambientInstanced!: THREE.InstancedMesh;
  private ambientCount = 48;
  private ambientData: { curveIdx: number; t: number; speed: number }[] = [];

  // Interactive packet role hazards & shards
  private hazards: HazardItem[] = [];
  private hazardGeoNoise: THREE.OctahedronGeometry;
  private hazardGeoShard: THREE.DodecahedronGeometry;

  // Spawned burst traffic packets (Top-Down Architect / live traffic)
  private trafficPulses: TrafficPulse[] = [];
  private trafficGroup = new THREE.Group();

  // Dynamic visual feedback beams & ping waves
  private beams: BeamEffect[] = [];
  private pings: PingWave[] = [];
  private scannerLine: THREE.Line;

  // Raycasting
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private lastHoverRaycast = 0;
  private hoveredStage: number | null = null;
  private pointerDownPos = { x: 0, y: 0 };

  // Simulation state
  private role: RoleId = 'topdown';
  private landingMode = true;
  private activeStage = 0;
  private journeyProgress = 0; // 0..6 (float stage index)
  private playing = true;
  private packetCamera: 'chase' | 'firstperson' = 'chase';
  private packetLane = 0;
  private packetLaneSmooth = 0;
  private packetIntegrity = 100;
  private packetTtl = 64;
  private lastTtlHop = 0;
  private packetEnergy = 100;
  private packetBoosting = false;
  private packetBoostTimer = 0;
  private routeChoice: 'primary' | 'backup' = 'primary';
  private shardsCollected = 0;
  private hazardsHit = 0;
  private journeyComplete = false;
  private connectionPhase: ConnectionPhaseId = 'syn';
  private roundTripComplete = false;
  private phaseHopsSeen = new Set<number>();
  private packetLayersActive: Record<HeaderLayerId, boolean> = {
    http: true,
    tls: true,
    tcp: true,
    ip: true,
    eth: true,
  };
  private severedLinks: Record<string, boolean> = {};
  private layerFilter: LayerFilter = 'all';
  private timeSlow = false;
  private timeFrozen = false;
  private scannerActive = false;
  private scannedInfo: { title: string; subtitle: string; detail: string } | null = null;
  private toast: string | null = null;
  private toastTimer = 0;

  // Camera transition targets (cleared on user drag!)
  private camGoalPos: THREE.Vector3 | null = null;
  private camGoalTarget: THREE.Vector3 | null = null;

  // First-person free movement state
  private fpKeys: Record<string, boolean> = {};
  private fpYaw = -1.2;
  private fpPitch = -0.05;
  private fpDragging = false;
  private fpLastPointer = { x: 0, y: 0 };

  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private lastEmit = 0;
  private onSnapshot: (snap: SimulationSnapshot) => void;
  private onStageClick: (stageIdx: number) => void;
  private onPacketClick: () => void;
  private onDomainEvent: (event: MissionEventId) => void;

  private boundResize: () => void;
  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundPointerUp: (e: PointerEvent) => void;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundContextLost: (e: Event) => void;

  constructor(
    container: HTMLElement,
    onSnapshot: (snap: SimulationSnapshot) => void,
    onStageClick: (stageIdx: number) => void,
    onPacketClick: () => void,
    onDomainEvent: (event: MissionEventId) => void
  ) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.onStageClick = onStageClick;
    this.onPacketClick = onPacketClick;
    this.onDomainEvent = onDomainEvent;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0d1420);
    this.scene.fog = new THREE.FogExp2(0x0d1420, 0.0115);

    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.15, 220);
    this.camera.position.set(0, 29, 36);

    // Studio PBR environment reflection map on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 88;
    this.controls.target.set(0, 1.5, 0.5);
    this.controls.addEventListener('start', () => {
      this.camGoalPos = null;
      this.camGoalTarget = null;
      this.landingMode = false;
    });

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createTexturePack(maxAniso);
    this.mats = createMaterialLibrary(this.textures, this.isSoftwareGl);

    this.hazardGeoNoise = new THREE.OctahedronGeometry(0.42, 0);
    this.hazardGeoShard = new THREE.DodecahedronGeometry(0.32, 0);

    this.setupLighting();
    this.setupStudioFloorAndBackdrop();
    this.setupNodesAndLinks();

    this.heroPacket = buildHeroPacket(this.mats);
    this.heroPacket.group.position.set(-30, 1.85, 5.5);
    this.packetLayersActive = { ...PHASE_MAP[this.connectionPhase].visibleLayers };
    this.heroPacket.setLayersVisible(this.packetLayersActive);
    (this.heroPacket.boostRing.material as THREE.MeshBasicMaterial).color.set(
      PHASE_MAP[this.connectionPhase].accentHex
    );
    this.heroPacketHitBox = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 10, 8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.heroPacketHitBox.userData.isPacket = true;
    this.heroPacketHitBox.layers.set(1);
    this.heroPacket.group.add(this.heroPacketHitBox);
    this.scene.add(this.heroPacket.group);

    this.deviceBayPacket = this.buildDeviceBayPacket();
    this.deviceBayHitBox = new THREE.Mesh(
      new THREE.SphereGeometry(1.05, 10, 8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.deviceBayHitBox.userData.isPacket = true;
    this.deviceBayHitBox.layers.set(1);
    this.deviceBayPacket.add(this.deviceBayHitBox);
    this.deviceBayPacket.visible = false;
    this.scene.add(this.deviceBayPacket);

    this.scene.add(this.trafficGroup);

    // Scanner beam line for First-Person Observer
    const scanGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(0, 0, -1),
    ]);
    const scanMat = new THREE.LineBasicMaterial({
      color: 0x818cf8,
      transparent: true,
      opacity: 0.9,
    });
    this.scannerLine = new THREE.Line(scanGeo, scanMat);
    this.scannerLine.visible = false;
    this.scene.add(this.scannerLine);

    this.setupAmbientPulses();
    this.setupPacketHazards();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Raycaster checks layer 1 (invisible node/link hitboxes)
    this.raycaster.layers.set(1);

    // Event bindings
    this.boundResize = () => this.handleResize();
    this.boundPointerDown = (e) => this.handlePointerDown(e);
    this.boundPointerMove = (e) => this.handlePointerMove(e);
    this.boundPointerUp = (e) => this.handlePointerUp(e);
    this.boundKeyDown = (e) => this.handleKeyDown(e);
    this.boundKeyUp = (e) => {
      this.fpKeys[e.code] = false;
    };
    this.boundContextLost = (e) => {
      e.preventDefault();
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
    };

    window.addEventListener('resize', this.boundResize);
    this.renderer.domElement.addEventListener('pointerdown', this.boundPointerDown);
    window.addEventListener('pointermove', this.boundPointerMove);
    window.addEventListener('pointerup', this.boundPointerUp);
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.boundContextLost);

    this.emitSnapshot(true);
    this.loop();
  }

  private setupLighting(): void {
    // Cool sky / deep slate ground hemisphere fill
    const hemi = new THREE.HemisphereLight(0x9ec5f0, 0x162030, 0.88);
    hemi.position.set(0, 40, 0);
    this.scene.add(hemi);

    // Warm tungsten studio key light with tight shadow frustum
    const key = new THREE.DirectionalLight(0xfff0d4, 2.1);
    key.position.set(22, 34, 26);
    key.castShadow = !this.isSoftwareGl;
    key.shadow.mapSize.width = 2048;
    key.shadow.mapSize.height = 2048;
    const d = 40;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = 24;
    key.shadow.camera.bottom = -24;
    key.shadow.camera.near = 6;
    key.shadow.camera.far = 90;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.03;
    this.scene.add(key);

    // Cool rim backlight separating dark chassis silhouettes from background
    const rim = new THREE.DirectionalLight(0x60a5fa, 0.85);
    rim.position.set(-28, 16, -24);
    this.scene.add(rim);
  }

  private setupStudioFloorAndBackdrop(): void {
    // Large architectural slate lab floor fading smoothly into fog
    const floorGeo = new THREE.PlaneGeometry(240, 240);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      map: this.textures.floorAlbedo,
      roughnessMap: this.textures.floorRoughness,
      roughness: 0.86,
      metalness: 0.14,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Subtle elevated architectural walkway ribbon under the S-curve
    const backbonePts = NETWORK_STAGES.map((s) => new THREE.Vector3(s.position[0], 0.06, s.position[2]));
    const runnerCurve = new THREE.CatmullRomCurve3(backbonePts);
    const runnerGeo = new THREE.TubeGeometry(runnerCurve, 96, 1.35, 8, false);
    runnerGeo.scale(1, 0.06, 1);
    const runnerMat = new THREE.MeshStandardMaterial({
      color: 0x1d293d,
      roughness: 0.72,
      metalness: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const runner = new THREE.Mesh(runnerGeo, runnerMat);
    runner.position.y = 0.04;
    this.scene.add(runner);

    // Distant low-profile server monolith silhouettes (InstancedMesh > 20 items) blended into horizon fog
    const pillarGeo = new THREE.BoxGeometry(2.6, 1, 1.8);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x141d2e,
      roughness: 0.85,
      metalness: 0.18,
    });
    const count = 36;
    const towers = new THREE.InstancedMesh(pillarGeo, pillarMat, count);
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = -56 + (Math.floor(i / 2) * 6.6);
      const z = side * (22 + ((i * 7) % 16));
      const h = 4 + ((i * 13) % 10) * 0.9;
      _v3a.set(x, h / 2, z);
      _scale.set(0.85 + ((i * 3) % 4) * 0.12, h, 0.9 + ((i * 5) % 3) * 0.14);
      _mat4.compose(_v3a, _quat.identity(), _scale);
      towers.setMatrixAt(i, _mat4);
      _color.setHSL(0.6, 0.22, 0.11 + ((i * 7) % 5) * 0.015);
      towers.setColorAt(i, _color);
    }
    towers.instanceMatrix.needsUpdate = true;
    if (towers.instanceColor) towers.instanceColor.needsUpdate = true;
    towers.computeBoundingSphere();
    this.scene.add(towers);

    // Soft studio bollards framing the arena floor
    const bollardGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.72, 10);
    const bollardMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.55,
      metalness: 0.55,
    });
    const bollardInst = new THREE.InstancedMesh(bollardGeo, bollardMat, 24);
    for (let i = 0; i < 24; i++) {
      const side = i < 12 ? -1 : 1;
      const idx = i % 12;
      _v3a.set(-34 + idx * 6.2, 0.36, side * 12.5);
      _mat4.compose(_v3a, _quat.identity(), _scale.set(1, 1, 1));
      bollardInst.setMatrixAt(i, _mat4);
    }
    bollardInst.instanceMatrix.needsUpdate = true;
    bollardInst.computeBoundingSphere();
    this.scene.add(bollardInst);
  }

  private setupNodesAndLinks(): void {
    // Build all 7 composite hardware stage nodes + floating label plates
    NETWORK_STAGES.forEach((stage) => {
      const rig = buildStageNode(stage.index, this.mats, this.textures);
      rig.group.position.set(stage.position[0], stage.position[1], stage.position[2]);
      this.scene.add(rig.group);
      this.nodeRigs.push(rig);

      const labelTex = createNodeLabelTexture(
        stage.index,
        stage.shortName,
        stage.ipLabel.split('·')[0].trim(),
        stage.accentHex
      );
      const spriteMat = new THREE.SpriteMaterial({
        map: labelTex,
        transparent: true,
        depthTest: false,
      });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.position.set(stage.position[0], stage.index === 4 || stage.index === 6 ? 5.15 : 4.35, stage.position[2]);
      sprite.scale.set(4.8, 1.2, 1);
      sprite.renderOrder = 6;
      this.scene.add(sprite);
      this.labelSprites.push(sprite);
    });

    // Build Backup Relay Pylon for alternate terrestrial fiber link
    const relay = buildBackupRelayPylon(this.mats);
    relay.position.set(25, 0, -9.5);
    this.scene.add(relay);

    // Build 3D curved fiber conduits between stages
    NETWORK_LINKS.forEach((link) => {
      const from = NETWORK_STAGES[link.fromStage].position;
      const to = NETWORK_STAGES[link.toStage].position;
      let pts: THREE.Vector3[];

      if (link.isAlternate) {
        pts = [
          new THREE.Vector3(from[0], 1.35, from[2]),
          new THREE.Vector3(25, 1.75, -9.5),
          new THREE.Vector3(31.5, 1.45, -3.5),
          new THREE.Vector3(to[0], 1.35, to[2]),
        ];
      } else {
        const midX = (from[0] + to[0]) / 2;
        const midZ = (from[2] + to[2]) / 2;
        const bend = link.fromStage % 2 === 0 ? 1.5 : -1.5;
        pts = [
          new THREE.Vector3(from[0], 1.35, from[2]),
          new THREE.Vector3(midX, 1.42, midZ + bend),
          new THREE.Vector3(to[0], 1.35, to[2]),
        ];
      }

      const curve = new THREE.CatmullRomCurve3(pts);
      if (link.isAlternate) {
        this.backupCurve = curve;
      } else {
        this.mainCurves[link.fromStage] = curve;
      }

      const baseColor = link.isAlternate
        ? 0xf59e0b
        : link.layerCategory === 'l2'
        ? 0x94a3b8
        : link.layerCategory === 'l7'
        ? 0x38bdf8
        : 0x10b981;

      const mat = new THREE.MeshStandardMaterial({
        color: baseColor,
        emissive: baseColor,
        emissiveIntensity: 0.42,
        roughness: 0.3,
        metalness: 0.45,
        transparent: true,
        opacity: 0.88,
      });

      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.14, 10, false), mat);
      this.scene.add(tube);
      this.linkMeshes.set(link.id, { mesh: tube, mat, curve });

      // Parallel subtle glass jacket sheath
      const sheath = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 24, 0.24, 8, false),
        new THREE.MeshStandardMaterial({
          color: 0x94a3b8,
          roughness: 0.12,
          metalness: 0.05,
          transparent: true,
          opacity: 0.14,
          depthWrite: false,
        })
      );
      this.scene.add(sheath);

      // Clickable hitbox for severing/restoring links in Top-Down mode
      const hitMesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 16, 0.58, 6, false),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.userData.linkId = link.id;
      hitMesh.layers.set(1);
      this.scene.add(hitMesh);
      this.linkHitBoxes.push(hitMesh);
    });
  }

  private buildDeviceBayPacket(): THREE.Group {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), this.mats.emissiveBlue);
    g.add(core);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 10, 24), this.mats.emissiveAmber);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    const outer = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.04, 4, 4), this.mats.brushedAluminum);
    g.add(outer);
    return g;
  }

  private setupAmbientPulses(): void {
    const geo = new THREE.SphereGeometry(0.16, 10, 8);
    const mat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    this.ambientInstanced = new THREE.InstancedMesh(geo, mat, this.ambientCount);
    this.ambientInstanced.frustumCulled = false;

    for (let i = 0; i < this.ambientCount; i++) {
      const curveIdx = i % NETWORK_LINKS.length;
      const t = (i / this.ambientCount + Math.random() * 0.1) % 1;
      const speed = 0.14 + Math.random() * 0.14;
      this.ambientData.push({ curveIdx, t, speed });
      const link = NETWORK_LINKS[curveIdx];
      _color.set(link.isAlternate ? 0xfbbf24 : link.layerCategory === 'l7' ? 0x38bdf8 : 0x34d399);
      this.ambientInstanced.setColorAt(i, _color);
    }
    if (this.ambientInstanced.instanceColor) {
      this.ambientInstanced.instanceColor.needsUpdate = true;
    }
    this.ambientInstanced.computeBoundingSphere();
    this.scene.add(this.ambientInstanced);
  }

  private setupPacketHazards(): void {
    this.clearHazards();
    const noiseMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 1.0,
      roughness: 0.35,
      metalness: 0.25,
    });
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 1.2,
      roughness: 0.2,
      metalness: 0.4,
    });

    // Place balanced interference noise & checksum shards along links 0..5
    for (let seg = 0; seg < 6; seg++) {
      const configs: { t: number; lane: number; kind: 'noise' | 'shard' }[] = [
        { t: 0.32, lane: seg % 2 === 0 ? 0 : -1, kind: 'noise' },
        { t: 0.54, lane: seg % 2 === 0 ? 1 : 0, kind: 'shard' },
        { t: 0.74, lane: seg % 2 === 0 ? -1 : 1, kind: 'noise' },
      ];
      configs.forEach((cfg) => {
        const mesh = new THREE.Mesh(
          cfg.kind === 'noise' ? this.hazardGeoNoise : this.hazardGeoShard,
          cfg.kind === 'noise' ? noiseMat : shardMat
        );
        mesh.visible = this.role === 'packet';
        this.scene.add(mesh);
        this.hazards.push({
          mesh,
          segment: seg,
          t: cfg.t,
          lane: cfg.lane,
          kind: cfg.kind,
          collected: false,
        });
      });
    }
    this.updateHazardPositions(0);
  }

  private clearHazards(): void {
    this.hazards.forEach((h) => this.scene.remove(h.mesh));
    this.hazards = [];
  }

  private updateHazardPositions(elapsed: number): void {
    for (let i = 0; i < this.hazards.length; i++) {
      const h = this.hazards[i];
      h.mesh.visible = this.role === 'packet' && !h.collected;
      if (!h.mesh.visible) continue;
      const curve = this.getCurveForSegment(h.segment);
      curve.getPointAt(h.t, _v3a);
      curve.getTangentAt(h.t, _v3b);
      _right.crossVectors(_v3b, _up).normalize();
      _v3a.addScaledVector(_right, h.lane * 1.15);
      _v3a.y += 0.55 + Math.sin(elapsed * 3.0 + i) * 0.14;
      h.mesh.position.copy(_v3a);
      h.mesh.rotation.y = elapsed * (h.kind === 'noise' ? 2.4 : 1.5) + i;
      h.mesh.rotation.x = Math.sin(elapsed * 1.6 + i) * 0.4;
    }
  }

  private getCurveForSegment(seg: number): THREE.CatmullRomCurve3 {
    const clamped = Math.max(0, Math.min(5, seg));
    if (clamped === 5 && (this.routeChoice === 'backup' || this.severedLinks['link-5-6'])) {
      return this.backupCurve;
    }
    return this.mainCurves[clamped];
  }

  // ---- Public API called by React UI ----

  public setRole(role: RoleId): void {
    this.role = role;
    this.landingMode = false;
    this.scannerActive = role === 'firstperson' && this.scannerActive;
    this.scannerLine.visible = false;
    this.deviceBayPacket.visible = role === 'device';
    this.heroPacket.group.visible = role !== 'device';

    if (role === 'topdown') {
      this.controls.enabled = true;
      this.camGoalPos = new THREE.Vector3(0, 31, 32);
      this.camGoalTarget = new THREE.Vector3(0, 1.0, 0.2);
    } else if (role === 'device') {
      this.controls.enabled = true;
      this.focusNodeCamera(this.activeStage);
      this.deviceBayPhase = 0;
    } else if (role === 'packet') {
      this.controls.enabled = false;
      this.playing = true;
      if (this.journeyComplete) this.resetJourney();
    } else if (role === 'firstperson') {
      this.controls.enabled = false;
      const st = NETWORK_STAGES[this.activeStage].position;
      this.camera.position.set(st[0] - 4.5, 3.0, st[2] + 5.5);
      this.fpYaw = Math.atan2(st[0] - this.camera.position.x, st[2] - this.camera.position.z);
      this.fpPitch = -0.08;
    }
    this.updateHazardPositions(this.clock.elapsedTime);
    this.emitSnapshot(true);
  }

  public selectStage(stageIndex: number): void {
    const idx = Math.max(0, Math.min(NETWORK_STAGES.length - 1, stageIndex));
    this.activeStage = idx;
    this.journeyProgress = idx;
    this.journeyComplete = false;
    const isReturn = PHASE_MAP[this.connectionPhase].direction === 'return';
    const hops = isReturn
      ? (idx <= 5 ? 1 : 0) + (idx <= 2 ? 1 : 0)
      : (idx >= 2 ? 1 : 0) + (idx >= 5 ? 1 : 0);
    this.packetTtl = Math.max(1, 64 - hops);
    this.lastTtlHop = hops;
    audioEngine.playHop();

    if (this.role === 'device' || this.role === 'topdown') {
      this.focusNodeCamera(idx, this.role === 'topdown');
    } else if (this.role === 'firstperson') {
      const st = NETWORK_STAGES[idx].position;
      this.camera.position.set(st[0] - 5.2, 3.0, st[2] + 5.4);
      this.fpYaw = Math.atan2(st[0] - this.camera.position.x, st[2] - this.camera.position.z);
      this.fpPitch = -0.06;
    }
    this.emitSnapshot(true);
  }

  public setConnectionPhase(phaseId: ConnectionPhaseId, autoPlay = true): void {
    const spec = PHASE_MAP[phaseId];
    this.connectionPhase = phaseId;
    this.phaseHopsSeen.clear();
    this.packetTtl = 64;
    this.lastTtlHop = 0;
    this.journeyComplete = false;
    this.roundTripComplete = false;
    this.packetLayersActive = { ...spec.visibleLayers };
    this.heroPacket.setLayersVisible(this.packetLayersActive);
    (this.heroPacket.boostRing.material as THREE.MeshBasicMaterial).color.set(spec.accentHex);

    if (spec.direction === 'outbound') {
      this.journeyProgress = 0;
      this.activeStage = 0;
    } else {
      this.journeyProgress = 6;
      this.activeStage = 6;
    }

    if (spec.hasAppPayload) {
      this.hazards.forEach((h) => {
        h.collected = false;
      });
    }

    this.playing = autoPlay;
    audioEngine.playPhaseChange(spec.direction === 'return');
    this.showToast(`${spec.label} (${spec.directionLabel}) — ${spec.flags}`);
    this.emitSnapshot(true);
  }

  private focusNodeCamera(stageIdx: number, wide = false): void {
    const st = NETWORK_STAGES[stageIdx].position;
    if (wide) {
      this.camGoalPos = new THREE.Vector3(st[0], 17, st[2] + 19);
      this.camGoalTarget = new THREE.Vector3(st[0], 1.4, st[2]);
    } else {
      this.camGoalPos = new THREE.Vector3(st[0] + 0.6, 4.1, st[2] + 8.6);
      this.camGoalTarget = new THREE.Vector3(st[0], 1.75, st[2]);
    }
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing;
    this.emitSnapshot(true);
  }

  public setPacketCamera(mode: 'chase' | 'firstperson'): void {
    this.packetCamera = mode;
    this.emitSnapshot(true);
  }

  public setPacketLane(lane: number): void {
    this.packetLane = Math.max(-1, Math.min(1, lane));
    // Also steer route choice cleanly when near the Core Router
    if (this.journeyProgress >= 4.2 && this.journeyProgress <= 5.2) {
      if (this.packetLane > 0) {
        this.routeChoice = 'backup';
        this.showToast('Steered onto Backup Terrestrial Link (42ms)');
        audioEngine.playRouteSwitch();
      } else if (this.packetLane < 0) {
        this.routeChoice = 'primary';
        this.showToast('Steered onto Primary Subsea Fiber (18ms)');
        audioEngine.playRouteSwitch();
      }
    }
    this.emitSnapshot(true);
  }

  public togglePacketLayer(layer: HeaderLayerId): void {
    this.packetLayersActive[layer] = !this.packetLayersActive[layer];
    this.heroPacket.setLayersVisible(this.packetLayersActive);
    audioEngine.playShield();

    const stage = NETWORK_STAGES[this.activeStage];
    if (layer === stage.packetRequiredHeader && this.packetLayersActive[layer]) {
      this.packetIntegrity = Math.min(100, this.packetIntegrity + 6);
      this.showToast(`${layer.toUpperCase()} shield aligned for ${stage.shortName}`);
    }
    if (layer === 'tls' || this.connectionPhase === 'http_get') {
      this.onDomainEvent('packet_tls_shield');
    }
    this.emitSnapshot(true);
  }

  public triggerBoost(): void {
    if (this.packetEnergy < 18) {
      this.showToast('Recharging QoS Bandwidth...');
      return;
    }
    this.packetEnergy = Math.max(0, this.packetEnergy - 24);
    this.packetBoosting = true;
    this.packetBoostTimer = 1.6;
    audioEngine.playBoost();
    this.showToast('QoS Priority Boost engaged');
    this.emitSnapshot(true);
  }

  public triggerPing(): void {
    audioEngine.playPing();
    const origin = this.heroPacket.group.position.clone();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 0.62, 32),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(origin);
    this.scene.add(ring);
    this.pings.push({ mesh: ring, life: 0, maxLife: 1.1, origin });

    // Clear nearest upcoming noise hazard within 0.6 progress units
    let cleared = false;
    for (const h of this.hazards) {
      if (h.kind === 'noise' && !h.collected) {
        const hp = h.segment + h.t;
        if (hp >= this.journeyProgress - 0.1 && hp <= this.journeyProgress + 0.85) {
          h.collected = true;
          h.mesh.visible = false;
          cleared = true;
          break;
        }
      }
    }
    this.showToast(
      cleared
        ? 'ICMP Echo cleared an interference hazard ahead!'
        : `ICMP Echo sent — Next: ${NETWORK_STAGES[Math.min(6, Math.ceil(this.journeyProgress + 0.1))].shortName}`
    );
    this.onDomainEvent('packet_shard_or_ping');
    this.emitSnapshot(true);
  }

  public setRouteChoice(choice: 'primary' | 'backup'): void {
    if (choice === 'primary' && this.severedLinks['link-5-6']) {
      this.showToast('Primary link is severed — using Backup ring');
      return;
    }
    this.routeChoice = choice;
    audioEngine.playRouteSwitch();
    this.showToast(
      choice === 'primary'
        ? 'BGP selected Primary Subsea Fiber (18ms)'
        : 'BGP selected Backup Terrestrial Link (42ms)'
    );
    this.emitSnapshot(true);
  }

  public resetJourney(): void {
    this.packetIntegrity = 100;
    this.packetEnergy = 100;
    this.shardsCollected = 0;
    this.hazardsHit = 0;
    this.packetLane = 0;
    this.roundTripComplete = false;
    this.hazards.forEach((h) => {
      h.collected = false;
    });
    this.setConnectionPhase('syn', true);
  }

  public triggerDeviceVisualEffect(kind: 'allow' | 'drop' | 'dns' | 'pulse'): void {
    const st = NETWORK_STAGES[this.activeStage];
    const origin = new THREE.Vector3(st.position[0], 2.0, st.position[2]);

    if (kind === 'allow') {
      audioEngine.playAllow();
      this.spawnPing(origin, 0x10b981);
      this.deviceBayPhase = 1; // animate packet shooting onward
    } else if (kind === 'drop') {
      audioEngine.playDrop();
      this.spawnPing(origin, 0xef4444);
      this.deviceBayPhase = 2; // animate drop vanish
    } else if (kind === 'dns') {
      audioEngine.playDnsLookup();
      const target = new THREE.Vector3(st.position[0], 2.05, st.position[2] - 3.4);
      this.spawnBeam(origin.clone().setY(2.8), target, 0xfbbf24, 0.9);
      this.spawnPing(target, 0x38bdf8);
    } else if (kind === 'pulse') {
      audioEngine.playShield();
      this.spawnPing(origin, 0x38bdf8);
      this.spawnPing(origin.clone().setY(2.4), 0xfbbf24);
    }
  }

  public spawnTrafficBurst(kind: 'https' | 'dns' | 'malicious' | 'jumbo'): void {
    const colorMap = {
      https: 0x38bdf8,
      dns: 0xfbbf24,
      malicious: 0xef4444,
      jumbo: 0x34d399,
    };
    const size = kind === 'jumbo' ? 0.34 : 0.22;
    const geo = kind === 'malicious'
      ? new THREE.OctahedronGeometry(size, 0)
      : new THREE.BoxGeometry(size * 1.4, size, size);
    const mat = new THREE.MeshStandardMaterial({
      color: colorMap[kind],
      emissive: colorMap[kind],
      emissiveIntensity: 1.3,
      roughness: 0.25,
    });

    const count = kind === 'dns' ? 3 : 5;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      this.trafficGroup.add(mesh);
      const startSeg = kind === 'dns' ? 2 : 0;
      this.trafficPulses.push({
        mesh,
        curveIndex: startSeg,
        t: -(i * 0.22),
        speed: kind === 'malicious' ? 0.95 : kind === 'jumbo' ? 0.55 : 0.8,
        kind,
      });
    }
    if (kind === 'malicious') audioEngine.playDrop();
    else if (kind === 'dns') audioEngine.playDnsLookup();
    else audioEngine.playHop();
    if (kind === 'https') this.onDomainEvent('https_burst_spawned');
    this.showToast(`Injected ${count} ${kind.toUpperCase()} packets into topology`);
    this.emitSnapshot(true);
  }

  public toggleSeverLink(linkId: string): void {
    const next = !this.severedLinks[linkId];
    this.severedLinks[linkId] = next;
    audioEngine.playLinkToggle(!next);

    if (linkId === 'link-5-6' && next) {
      this.routeChoice = 'backup';
      this.onDomainEvent('primary_link_cut');
      this.showToast('Primary Subsea Fiber cut — BGP auto-failed over to Backup!');
    } else if (linkId === 'link-5-6' && !next) {
      this.routeChoice = 'primary';
      this.showToast('Primary Subsea Fiber restored (18ms optimal route)');
    } else {
      const meta = NETWORK_LINKS.find((l) => l.id === linkId);
      this.showToast(`${meta?.label || 'Link'} ${next ? 'severed' : 'restored'}`);
    }
    this.updateLinkAppearance();
    this.emitSnapshot(true);
  }

  public setLayerFilter(filter: LayerFilter): void {
    this.layerFilter = filter;
    this.updateLinkAppearance();
    this.emitSnapshot(true);
  }

  public toggleTimeSlow(): void {
    this.timeSlow = !this.timeSlow;
    if (this.timeSlow) this.timeFrozen = false;
    this.showToast(this.timeSlow ? 'Time-Freeze slow motion active (0.2x)' : 'Real-time playback restored');
    this.emitSnapshot(true);
  }

  public setTimeFrozen(frozen: boolean): void {
    this.timeFrozen = frozen;
    if (frozen) {
      this.showToast('Time paused — click the 3D packet to inspect headers');
      audioEngine.playPing();
    } else {
      this.showToast('Simulation resumed');
    }
    this.emitSnapshot(true);
  }

  public toggleTimeFreeze(): void {
    this.setTimeFrozen(!this.timeFrozen);
  }

  public toggleScanner(): void {
    this.scannerActive = !this.scannerActive;
    if (!this.scannerActive) {
      this.scannerLine.visible = false;
      this.scannedInfo = null;
    } else {
      audioEngine.playPing();
      this.showToast('Signal Scanner locked — move near nodes to decode headers');
    }
    this.emitSnapshot(true);
  }

  public showToast(msg: string): void {
    this.toast = msg;
    this.toastTimer = 2.6;
  }

  private updateLinkAppearance(): void {
    NETWORK_LINKS.forEach((link) => {
      const entry = this.linkMeshes.get(link.id);
      if (!entry) return;
      const severed = Boolean(this.severedLinks[link.id]);
      const match = this.layerFilter === 'all' || this.layerFilter === link.layerCategory;
      if (severed) {
        entry.mat.color.setHex(0xef4444);
        entry.mat.emissive.setHex(0x991b1b);
        entry.mat.emissiveIntensity = 0.25;
        entry.mat.opacity = 0.28;
      } else if (match) {
        const base = link.isAlternate
          ? 0xf59e0b
          : link.layerCategory === 'l2'
          ? 0x94a3b8
          : link.layerCategory === 'l7'
          ? 0x38bdf8
          : 0x10b981;
        entry.mat.color.setHex(base);
        entry.mat.emissive.setHex(base);
        entry.mat.emissiveIntensity = this.layerFilter === 'all' ? 0.42 : 1.05;
        entry.mat.opacity = 0.92;
      } else {
        entry.mat.color.setHex(0x334155);
        entry.mat.emissive.setHex(0x0f172a);
        entry.mat.emissiveIntensity = 0.08;
        entry.mat.opacity = 0.25;
      }
    });
  }

  private spawnPing(origin: THREE.Vector3, hex: number): void {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 0.85, 32),
      new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(origin.x, origin.y, origin.z);
    this.scene.add(ring);
    this.pings.push({ mesh: ring, life: 0, maxLife: 0.9, origin: origin.clone() });
  }

  private spawnBeam(from: THREE.Vector3, to: THREE.Vector3, hex: number, duration: number): void {
    const curve = new THREE.CatmullRomCurve3([
      from,
      new THREE.Vector3((from.x + to.x) / 2, Math.max(from.y, to.y) + 1.8, (from.z + to.z) / 2),
      to,
    ]);
    const mesh = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 18, 0.08, 6, false),
      new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.95 })
    );
    this.scene.add(mesh);
    this.beams.push({ mesh, life: 0, maxLife: duration });
  }

  // ---- Input Handlers ----

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private handlePointerDown(e: PointerEvent): void {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    if (this.role === 'firstperson') {
      this.fpDragging = true;
      this.fpLastPointer = { x: e.clientX, y: e.clientY };
    }
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.role === 'firstperson' && this.fpDragging) {
      const dx = e.clientX - this.fpLastPointer.x;
      const dy = e.clientY - this.fpLastPointer.y;
      this.fpLastPointer = { x: e.clientX, y: e.clientY };
      this.fpYaw -= dx * 0.0045;
      this.fpPitch = Math.max(-0.6, Math.min(0.6, this.fpPitch - dy * 0.0035));
      return;
    }

    // Throttled hover raycast on layer 1
    const now = performance.now();
    if (now - this.lastHoverRaycast < 65) return;
    this.lastHoverRaycast = now;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const targets = this.nodeRigs.map((r) => r.hitBox);
    const packetTargets =
      this.role === 'device' ? [this.deviceBayHitBox] : [this.heroPacketHitBox];
    const pktHover = this.raycaster.intersectObjects(packetTargets, false);
    if (pktHover.length > 0) {
      this.hoveredStage = null;
      this.renderer.domElement.style.cursor = 'zoom-in';
      return;
    }
    const hits = this.raycaster.intersectObjects(targets, false);
    this.hoveredStage = hits.length > 0 ? hits[0].object.userData.stageIndex : null;
    this.renderer.domElement.style.cursor = this.hoveredStage !== null ? 'pointer' : 'grab';
  }

  private handlePointerUp(e: PointerEvent): void {
    this.fpDragging = false;
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist > 6) return; // ignore orbit drags

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    // Check traveling 3D data packet first so players can click it anytime!
    const packetTargets =
      this.role === 'device' ? [this.deviceBayHitBox] : [this.heroPacketHitBox];
    const pktHits = this.raycaster.intersectObjects(packetTargets, false);
    if (pktHits.length > 0) {
      this.timeFrozen = true;
      audioEngine.playPing();
      this.onPacketClick();
      this.emitSnapshot(true);
      return;
    }

    // Check nodes next
    const nodeHits = this.raycaster.intersectObjects(this.nodeRigs.map((r) => r.hitBox), false);
    if (nodeHits.length > 0) {
      const idx = nodeHits[0].object.userData.stageIndex as number;
      this.selectStage(idx);
      this.onStageClick(idx);
      return;
    }

    // In top-down mode allow clicking fiber links to sever/restore!
    if (this.role === 'topdown') {
      const linkHits = this.raycaster.intersectObjects(this.linkHitBoxes, false);
      if (linkHits.length > 0) {
        const id = linkHits[0].object.userData.linkId as string;
        this.toggleSeverLink(id);
      }
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.fpKeys[e.code] = true;

    if (this.role === 'packet') {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.setPacketLane(this.packetLane - 1);
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.setPacketLane(this.packetLane + 1);
      if (e.code === 'Space') {
        e.preventDefault();
        this.triggerBoost();
      }
      if (e.code === 'KeyP') this.triggerPing();
      if (e.code === 'KeyE') {
        const stage = NETWORK_STAGES[this.activeStage];
        this.togglePacketLayer(stage.packetRequiredHeader);
      }
    } else if (this.role === 'firstperson') {
      if (e.code === 'KeyT') this.toggleTimeSlow();
      if (e.code === 'KeyF') this.toggleScanner();
    }
  }

  // ---- Main Render Loop (Zero-GC, Software-WebGL paced) ----

  private loop = (): void => {
    if (this.disposed) return;

    const rawDt = Math.min(this.clock.getDelta(), 0.05);
    const dt = this.timeFrozen ? 0 : this.timeSlow ? rawDt * 0.2 : rawDt;
    const elapsed = this.clock.elapsedTime;

    this.stepSimulation(rawDt, dt, elapsed);
    this.renderer.render(this.scene, this.camera);

    const now = performance.now();
    if (now - this.lastEmit > 110) {
      this.emitSnapshot(false);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.loop);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private stepSimulation(rawDt: number, dt: number, elapsed: number): void {
    if (this.toastTimer > 0) {
      this.toastTimer -= rawDt;
      if (this.toastTimer <= 0) {
        this.toast = null;
        this.emitSnapshot(true);
      }
    }

    // Subtle idle animations on hardware beacons
    this.nodeRigs.forEach((rig) => {
      const active = rig.stageIndex === this.activeStage || rig.stageIndex === this.hoveredStage;
      const targetScale = active ? 1.07 : 1.0;
      const cur = rig.accentRing.scale.x;
      const next = THREE.MathUtils.damp(cur, targetScale, 8, rawDt);
      rig.accentRing.scale.set(next, next, 1);

      if (rig.beacon) {
        if (rig.stageIndex === 3 || rig.stageIndex === 5) {
          rig.beacon.rotation.y += dt * (rig.stageIndex === 5 ? 0.65 : 0.9);
        }
      }
      if (rig.scanBeam) {
        rig.scanBeam.position.y = 1.9 + Math.sin(elapsed * 2.2) * 0.25;
      }
    });

    // Ambient instanced fiber pulses
    for (let i = 0; i < this.ambientCount; i++) {
      const item = this.ambientData[i];
      const link = NETWORK_LINKS[item.curveIdx];
      const severed = Boolean(this.severedLinks[link.id]);
      if (!severed) {
        item.t = (item.t + item.speed * dt) % 1;
      }
      const curve = this.linkMeshes.get(link.id)?.curve;
      if (!curve) continue;
      curve.getPointAt(item.t, _v3a);
      _scale.setScalar(severed ? 0.01 : 1.0);
      _mat4.compose(_v3a, _quat.identity(), _scale);
      this.ambientInstanced.setMatrixAt(i, _mat4);
    }
    this.ambientInstanced.instanceMatrix.needsUpdate = true;

    // Advance hero packet journey bidirectionally across the 5 connection phases
    const phaseSpec = PHASE_MAP[this.connectionPhase];
    const isReturn = phaseSpec.direction === 'return';

    if (this.role !== 'device' && this.playing && !this.journeyComplete) {
      const isHandshake = !phaseSpec.hasAppPayload;
      const baseSpeed = isHandshake
        ? this.role === 'packet' ? 0.56 : 0.48
        : this.role === 'packet' ? 0.36 : 0.30;
      const boostMul = this.packetBoosting ? 2.1 : 1.0;
      const deltaStep = baseSpeed * boostMul * dt;
      const prevStageInt = Math.round(this.journeyProgress);

      if (!isReturn) {
        this.journeyProgress = Math.min(6, this.journeyProgress + deltaStep);
      } else {
        this.journeyProgress = Math.max(0, this.journeyProgress - deltaStep);
      }

      const currStageInt = isReturn
        ? Math.ceil(this.journeyProgress)
        : Math.floor(this.journeyProgress);

      if (currStageInt !== prevStageInt && !this.phaseHopsSeen.has(currStageInt)) {
        this.phaseHopsSeen.add(currStageInt);
        this.activeStage = Math.max(0, Math.min(6, currStageInt));
        if (this.activeStage === 2 || this.activeStage === 5) {
          this.packetTtl = Math.max(1, this.packetTtl - 1);
          this.lastTtlHop += 1;
        }
        audioEngine.playHop();
        this.emitSnapshot(true);
      }

      const reachedEnd = (!isReturn && this.journeyProgress >= 6) || (isReturn && this.journeyProgress <= 0);
      if (reachedEnd) {
        const currentPhase = this.connectionPhase;
        if (currentPhase === 'syn') this.onDomainEvent('phase_syn_done');
        if (currentPhase === 'syn_ack') this.onDomainEvent('phase_syn_ack_done');
        if (currentPhase === 'http_200') this.onDomainEvent('phase_200_done');

        const nextPhase = getNextPhase(currentPhase);
        if (nextPhase) {
          if (currentPhase === 'ack') {
            this.spawnPing(new THREE.Vector3(NETWORK_STAGES[6].position[0], 1.8, NETWORK_STAGES[6].position[2]), 0x10b981);
            this.showToast('TCP handshake established — sending encrypted HTTP GET');
          }
          this.setConnectionPhase(nextPhase, true);
        } else {
          this.activeStage = 0;
          this.journeyComplete = true;
          this.roundTripComplete = true;
          this.playing = false;
          audioEngine.playReturnArrival();
          this.spawnPing(new THREE.Vector3(NETWORK_STAGES[0].position[0], 1.8, NETWORK_STAGES[0].position[2]), 0x10b981);
          this.showToast('Round trip complete — HTTP 200 OK rendered on Client Laptop!');
          this.emitSnapshot(true);
        }
      }
    }

    // Boost timer & recharge
    if (this.packetBoosting) {
      this.packetBoostTimer -= rawDt;
      if (this.packetBoostTimer <= 0) this.packetBoosting = false;
    } else {
      this.packetEnergy = Math.min(100, this.packetEnergy + rawDt * 12);
    }

    // Place hero packet along active curve with direction-aligned tangent
    const seg = Math.min(5, Math.max(0, Math.floor(this.journeyProgress >= 6 ? 5 : this.journeyProgress)));
    const segT = this.journeyProgress >= 6 ? 1 : Math.max(0, Math.min(1, this.journeyProgress - seg));
    const activeCurve = this.getCurveForSegment(seg);
    activeCurve.getPointAt(segT, _v3a);
    activeCurve.getTangentAt(segT, _v3b);
    if (PHASE_MAP[this.connectionPhase].direction === 'return') {
      _v3b.negate();
    }
    _right.crossVectors(_v3b, _up).normalize();

    this.packetLaneSmooth = THREE.MathUtils.damp(this.packetLaneSmooth, this.packetLane, 9, rawDt);
    _v3c.copy(_v3a).addScaledVector(_right, this.role === 'packet' ? this.packetLaneSmooth * 1.15 : 0);
    _v3c.y += 0.55 + Math.sin(elapsed * 3.5) * 0.08;
    this.heroPacket.group.position.copy(_v3c);
    _v3d.copy(_v3c).add(_v3b);
    this.heroPacket.group.lookAt(_v3d);
    this.heroPacket.ringTcp.rotation.z = elapsed * 2.1;
    this.heroPacket.ringIp.rotation.x = -elapsed * 1.7;
    this.heroPacket.frameEth.rotation.z = Math.PI / 4 + Math.sin(elapsed * 1.2) * 0.25;
    (this.heroPacket.boostRing.material as THREE.MeshBasicMaterial).opacity = this.packetBoosting
      ? 0.82
      : this.roundTripComplete
      ? 0.45
      : 0.16;

    // Collisions with interference hazards & checksum shards in Packet role
    if (this.role === 'packet' && PHASE_MAP[this.connectionPhase].hasAppPayload) {
      for (const h of this.hazards) {
        if (h.collected) continue;
        const hp = h.segment + h.t;
        if (Math.abs(hp - this.journeyProgress) < 0.095 && Math.abs(h.lane - this.packetLaneSmooth) < 0.46) {
          h.collected = true;
          h.mesh.visible = false;
          if (h.kind === 'shard') {
            this.shardsCollected += 1;
            this.packetIntegrity = Math.min(100, this.packetIntegrity + 12);
            this.packetEnergy = Math.min(100, this.packetEnergy + 20);
            audioEngine.playShard();
            this.onDomainEvent('packet_shard_or_ping');
            this.showToast('+12% Integrity · Checksum shard collected!');
          } else {
            this.hazardsHit += 1;
            this.packetIntegrity = Math.max(20, this.packetIntegrity - 14);
            audioEngine.playHit();
            this.showToast('Bit-flip interference! Steer with A / D to dodge.');
          }
          this.emitSnapshot(true);
        }
      }
    }
    this.updateHazardPositions(elapsed);

    // Update Device Operator bay packet animation
    if (this.role === 'device') {
      const st = NETWORK_STAGES[this.activeStage].position;
      if (this.deviceBayPhase === 0) {
        this.deviceBayPacket.position.set(
          st[0],
          this.deviceBayTargetY + Math.sin(elapsed * 2.6) * 0.14,
          st[2] + 3.0
        );
        this.deviceBayPacket.scale.setScalar(1);
      } else if (this.deviceBayPhase === 1) {
        this.deviceBayPacket.position.x = THREE.MathUtils.damp(this.deviceBayPacket.position.x, st[0] + 6, 5, rawDt);
        this.deviceBayPacket.scale.multiplyScalar(Math.pow(0.2, rawDt * 2.2));
        if (this.deviceBayPacket.scale.x < 0.15) this.deviceBayPhase = 0;
      } else {
        this.deviceBayPacket.position.y = THREE.MathUtils.damp(this.deviceBayPacket.position.y, -0.5, 6, rawDt);
        this.deviceBayPacket.scale.multiplyScalar(Math.pow(0.08, rawDt * 3));
        if (this.deviceBayPacket.scale.x < 0.15) this.deviceBayPhase = 0;
      }
      this.deviceBayPacket.rotation.y = elapsed * 1.4;
    }

    // Update spawned burst traffic packets (Top-Down mode)
    for (let i = this.trafficPulses.length - 1; i >= 0; i--) {
      const p = this.trafficPulses[i];
      p.t += p.speed * dt;
      if (p.t < 0) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.visible = true;
      if (p.t >= 1) {
        // Firewall stops malicious packets at stage 4
        if (p.kind === 'malicious' && p.curveIndex === 3) {
          this.spawnPing(new THREE.Vector3(NETWORK_STAGES[4].position[0], 1.8, NETWORK_STAGES[4].position[2]), 0xef4444);
          this.trafficGroup.remove(p.mesh);
          this.trafficPulses.splice(i, 1);
          continue;
        }
        p.curveIndex += 1;
        p.t = 0;
        if (p.curveIndex >= 6) {
          this.trafficGroup.remove(p.mesh);
          this.trafficPulses.splice(i, 1);
          continue;
        }
      }
      const c = this.getCurveForSegment(p.curveIndex);
      c.getPointAt(Math.min(1, p.t), p.mesh.position);
      p.mesh.position.y += 0.3;
      p.mesh.rotation.y = elapsed * 3.0;
    }

    // Update ping waves
    for (let i = this.pings.length - 1; i >= 0; i--) {
      const w = this.pings[i];
      w.life += rawDt;
      const pct = w.life / w.maxLife;
      if (pct >= 1) {
        this.scene.remove(w.mesh);
        (w.mesh.material as THREE.Material).dispose();
        w.mesh.geometry.dispose();
        this.pings.splice(i, 1);
        continue;
      }
      w.mesh.scale.setScalar(1 + pct * 6.5);
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - pct) * 0.85;
    }

    // Update DNS lookup beams
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life += rawDt;
      const pct = b.life / b.maxLife;
      if (pct >= 1) {
        this.scene.remove(b.mesh);
        (b.mesh.material as THREE.Material).dispose();
        b.mesh.geometry.dispose();
        this.beams.splice(i, 1);
        continue;
      }
      (b.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - pct;
    }

    // Update camera behavior per role
    this.updateCamera(rawDt, elapsed, _v3c, _v3b);
  }

  private updateCamera(
    dt: number,
    elapsed: number,
    pktPos: THREE.Vector3,
    pktTangent: THREE.Vector3
  ): void {
    if (this.landingMode) {
      // Gentle living architectural showcase orbit before user picks a role
      const ang = Math.sin(elapsed * 0.14) * 0.28;
      this.camera.position.set(Math.sin(ang) * 42, 23 + Math.sin(elapsed * 0.22) * 1.4, Math.cos(ang) * 40);
      this.controls.target.set(0, 1.4, 0.5);
      this.controls.update();
      return;
    }

    if (this.role === 'packet') {
      if (this.packetCamera === 'firstperson') {
        _v3a.copy(pktPos).addScaledVector(pktTangent, 0.35);
        _v3a.y += 0.35;
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _v3a.x, 12, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _v3a.y, 12, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _v3a.z, 12, dt);
        _v3d.copy(pktPos).addScaledVector(pktTangent, 8);
        this.camera.lookAt(_v3d);
      } else {
        _v3a.copy(pktPos).addScaledVector(pktTangent, -5.6);
        _v3a.y += 2.6;
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _v3a.x, 7, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _v3a.y, 7, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _v3a.z, 7, dt);
        _v3d.copy(pktPos).addScaledVector(pktTangent, 4.5);
        this.camera.lookAt(_v3d);
      }
      // Subtle FOV punch during QoS boost
      const targetFov = this.packetBoosting ? 58 : 48;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    // Reset FOV smoothly outside packet mode
    if (Math.abs(this.camera.fov - 48) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 48, 7, dt);
      this.camera.updateProjectionMatrix();
    }

    if (this.role === 'firstperson') {
      const moveSpeed = 12 * dt;
      const fwdX = Math.sin(this.fpYaw);
      const fwdZ = Math.cos(this.fpYaw);
      const rightX = Math.cos(this.fpYaw);
      const rightZ = -Math.sin(this.fpYaw);

      if (this.fpKeys['KeyW'] || this.fpKeys['ArrowUp']) {
        this.camera.position.x += fwdX * moveSpeed;
        this.camera.position.z += fwdZ * moveSpeed;
      }
      if (this.fpKeys['KeyS'] || this.fpKeys['ArrowDown']) {
        this.camera.position.x -= fwdX * moveSpeed;
        this.camera.position.z -= fwdZ * moveSpeed;
      }
      if (this.fpKeys['KeyD'] || this.fpKeys['ArrowRight']) {
        this.camera.position.x -= rightX * moveSpeed;
        this.camera.position.z -= rightZ * moveSpeed;
      }
      if (this.fpKeys['KeyA'] || this.fpKeys['ArrowLeft']) {
        this.camera.position.x += rightX * moveSpeed;
        this.camera.position.z += rightZ * moveSpeed;
      }
      if (this.fpKeys['KeyQ']) this.camera.position.y = Math.max(1.5, this.camera.position.y - moveSpeed * 0.7);
      if (this.fpKeys['KeyE']) this.camera.position.y = Math.min(18, this.camera.position.y + moveSpeed * 0.7);

      // Keep inside arena bounds
      this.camera.position.x = THREE.MathUtils.clamp(this.camera.position.x, -42, 42);
      this.camera.position.z = THREE.MathUtils.clamp(this.camera.position.z, -24, 24);

      _v3d.set(
        this.camera.position.x + Math.sin(this.fpYaw) * Math.cos(this.fpPitch) * 10,
        this.camera.position.y + Math.sin(this.fpPitch) * 10,
        this.camera.position.z + Math.cos(this.fpYaw) * Math.cos(this.fpPitch) * 10
      );
      this.camera.lookAt(_v3d);

      // Update Signal Scanner beam locked to closest node or packet
      if (this.scannerActive) {
        let bestDist = 999;
        let bestStage = 0;
        for (const s of NETWORK_STAGES) {
          const d = Math.hypot(s.position[0] - this.camera.position.x, s.position[2] - this.camera.position.z);
          if (d < bestDist) {
            bestDist = d;
            bestStage = s.index;
          }
        }
        const st = NETWORK_STAGES[bestStage];
        const posArr = this.scannerLine.geometry.attributes.position as THREE.BufferAttribute;
        posArr.setXYZ(0, this.camera.position.x, this.camera.position.y - 0.55, this.camera.position.z);
        posArr.setXYZ(1, st.position[0], 2.0, st.position[2]);
        posArr.needsUpdate = true;
        this.scannerLine.visible = true;
        this.scannedInfo = {
          title: `${st.index}. ${st.name}`,
          subtitle: `${st.osiLayer} · ${st.ipLabel}`,
          detail: st.cliOutput.split('\n')[0],
        };
      }
      return;
    }

    // Damped camera preset transitions for Top-Down & Device Operator
    if (this.camGoalPos && this.camGoalTarget) {
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.camGoalPos.x, 5.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.camGoalPos.y, 5.5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.camGoalPos.z, 5.5, dt);

      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.camGoalTarget.x, 6.0, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.camGoalTarget.y, 6.0, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.camGoalTarget.z, 6.0, dt);

      if (
        this.camera.position.distanceTo(this.camGoalPos) < 0.08 &&
        this.controls.target.distanceTo(this.camGoalTarget) < 0.08
      ) {
        this.camGoalPos = null;
        this.camGoalTarget = null;
      }
    }
    this.controls.update();
  }

  private emitSnapshot(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastEmit < 100) return;
    this.lastEmit = now;

    this.onSnapshot({
      role: this.role,
      activeStage: this.activeStage,
      progress: this.journeyProgress / 6,
      playing: this.playing,
      packetCamera: this.packetCamera,
      packetIntegrity: Math.round(this.packetIntegrity),
      packetTtl: this.packetTtl,
      packetEnergy: Math.round(this.packetEnergy),
      packetBoosting: this.packetBoosting,
      packetLane: this.packetLane,
      packetLayersActive: { ...this.packetLayersActive },
      routeChoice: this.routeChoice,
      shardsCollected: this.shardsCollected,
      hazardsHit: this.hazardsHit,
      journeyComplete: this.journeyComplete,
      connectionPhase: this.connectionPhase,
      phaseDirection: PHASE_MAP[this.connectionPhase].direction,
      roundTripComplete: this.roundTripComplete,
      severedLinks: { ...this.severedLinks },
      layerFilter: this.layerFilter,
      timeSlow: this.timeSlow,
      timeFrozen: this.timeFrozen,
      scannerActive: this.scannerActive,
      scannedInfo: this.scannedInfo,
      toast: this.toast,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.boundResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.boundPointerDown);
    window.removeEventListener('pointermove', this.boundPointerMove);
    window.removeEventListener('pointerup', this.boundPointerUp);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);

    this.labelSprites.forEach((s) => {
      s.material.map?.dispose();
      s.material.dispose();
    });
    this.textures.dispose();
    this.mats.dispose();
    this.hazardGeoNoise.dispose();
    this.hazardGeoShard.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
