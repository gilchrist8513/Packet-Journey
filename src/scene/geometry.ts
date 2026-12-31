import * as THREE from 'three';
import { ProceduralTexturePack } from './textures';

export interface MaterialLibrary {
  anodizedDark: THREE.MeshStandardMaterial;
  brushedAluminum: THREE.MeshPhysicalMaterial;
  matteCeramic: THREE.MeshStandardMaterial;
  rubberFoot: THREE.MeshStandardMaterial;
  copperAccent: THREE.MeshStandardMaterial;
  brassAccent: THREE.MeshStandardMaterial;
  slatePlinth: THREE.MeshStandardMaterial;
  opticalGlass: THREE.MeshPhysicalMaterial;
  emissiveBlue: THREE.MeshStandardMaterial;
  emissiveAmber: THREE.MeshStandardMaterial;
  emissiveEmerald: THREE.MeshStandardMaterial;
  emissiveCoral: THREE.MeshStandardMaterial;
  emissiveIndigo: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createMaterialLibrary(
  textures: ProceduralTexturePack,
  isSoftwareGl: boolean
): MaterialLibrary {
  const anodizedDark = new THREE.MeshStandardMaterial({
    color: 0x1e2633,
    roughness: 0.62,
    metalness: 0.35,
  });

  const brushedAluminum = new THREE.MeshPhysicalMaterial({
    color: 0xc2ccd8,
    roughness: 0.28,
    metalness: 0.88,
    roughnessMap: textures.brushedMetalRoughness,
    clearcoat: 0.15,
    clearcoatRoughness: 0.35,
    anisotropy: isSoftwareGl ? 0 : 0.65,
  });

  const matteCeramic = new THREE.MeshStandardMaterial({
    color: 0xd8dee6,
    roughness: 0.82,
    metalness: 0.04,
  });

  const rubberFoot = new THREE.MeshStandardMaterial({
    color: 0x11161e,
    roughness: 0.94,
    metalness: 0.02,
  });

  const copperAccent = new THREE.MeshStandardMaterial({
    color: 0xc87544,
    roughness: 0.24,
    metalness: 0.92,
  });

  const brassAccent = new THREE.MeshStandardMaterial({
    color: 0xd6a44e,
    roughness: 0.26,
    metalness: 0.9,
  });

  const slatePlinth = new THREE.MeshStandardMaterial({
    color: 0x263142,
    roughness: 0.78,
    metalness: 0.12,
  });

  const opticalGlass = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    roughness: 0.08,
    metalness: 0.0,
    transparent: true,
    opacity: isSoftwareGl ? 0.34 : 0.42,
    transmission: isSoftwareGl ? 0 : 0.65,
    thickness: 0.6,
    ior: 1.52,
    depthWrite: false,
  });

  const emissiveBlue = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.35,
    roughness: 0.25,
    metalness: 0.1,
  });

  const emissiveAmber = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.25,
    roughness: 0.25,
    metalness: 0.1,
  });

  const emissiveEmerald = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.25,
    roughness: 0.25,
    metalness: 0.1,
  });

  const emissiveCoral = new THREE.MeshStandardMaterial({
    color: 0xf87171,
    emissive: 0xef4444,
    emissiveIntensity: 1.3,
    roughness: 0.25,
    metalness: 0.1,
  });

  const emissiveIndigo = new THREE.MeshStandardMaterial({
    color: 0x818cf8,
    emissive: 0x6366f1,
    emissiveIntensity: 1.25,
    roughness: 0.25,
    metalness: 0.1,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.78,
  });

  const all: THREE.Material[] = [
    anodizedDark,
    brushedAluminum,
    matteCeramic,
    rubberFoot,
    copperAccent,
    brassAccent,
    slatePlinth,
    opticalGlass,
    emissiveBlue,
    emissiveAmber,
    emissiveEmerald,
    emissiveCoral,
    emissiveIndigo,
    contactShadow,
  ];

  return {
    anodizedDark,
    brushedAluminum,
    matteCeramic,
    rubberFoot,
    copperAccent,
    brassAccent,
    slatePlinth,
    opticalGlass,
    emissiveBlue,
    emissiveAmber,
    emissiveEmerald,
    emissiveCoral,
    emissiveIndigo,
    contactShadow,
    dispose: () => {
      all.forEach((m) => m.dispose());
    },
  };
}

function makeRoundedBox(w: number, h: number, d: number, r = 0.08): THREE.ExtrudeGeometry {
  const hw = w / 2 - r;
  const hd = d / 2 - r;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hd - r);
  shape.lineTo(hw, -hd - r);
  shape.quadraticCurveTo(hw + r, -hd - r, hw + r, -hd);
  shape.lineTo(hw + r, hd);
  shape.quadraticCurveTo(hw + r, hd + r, hw, hd + r);
  shape.lineTo(-hw, hd + r);
  shape.quadraticCurveTo(-hw - r, hd + r, -hw - r, hd);
  shape.lineTo(-hw - r, -hd);
  shape.quadraticCurveTo(-hw - r, -hd - r, -hw, -hd - r);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h,
    bevelEnabled: true,
    bevelThickness: Math.min(0.05, r * 0.6),
    bevelSize: Math.min(0.05, r * 0.6),
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function addPedestalBase(
  group: THREE.Group,
  mats: MaterialLibrary,
  accentMat: THREE.Material,
  radius = 2.45
): { accentRing: THREE.Mesh } {
  // Grounded contact shadow decal
  const shadowGeo = new THREE.PlaneGeometry(radius * 2.9, radius * 2.9);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(shadowGeo, mats.contactShadow);
  shadow.position.y = 0.02;
  group.add(shadow);

  // Turned lathe plinth profile (bottom-center flush with y = 0)
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(radius, 0),
    new THREE.Vector2(radius, 0.16),
    new THREE.Vector2(radius * 0.92, 0.34),
    new THREE.Vector2(radius * 0.86, 0.36),
    new THREE.Vector2(0, 0.36),
  ];
  const plinth = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), mats.slatePlinth);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // Accent status ring inset near base top
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.89, 0.045, 10, 48),
    accentMat
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.35;
  group.add(ring);

  // Brushed rim collar
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.99, 0.03, 8, 48),
    mats.brushedAluminum
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.14;
  group.add(collar);

  return { accentRing: ring };
}

export interface NodeRig {
  stageIndex: number;
  group: THREE.Group;
  accentRing: THREE.Mesh;
  beacon?: THREE.Object3D;
  scanBeam?: THREE.Mesh;
  portalGlow?: THREE.Mesh;
  hitBox: THREE.Mesh;
}

export function buildStageNode(
  stageIndex: number,
  mats: MaterialLibrary,
  textures: ProceduralTexturePack
): NodeRig {
  const group = new THREE.Group();
  let beacon: THREE.Object3D | undefined;
  let scanBeam: THREE.Mesh | undefined;
  let portalGlow: THREE.Mesh | undefined;

  let accentMat: THREE.Material = mats.emissiveBlue;
  if (stageIndex === 1) accentMat = mats.brushedAluminum;
  if (stageIndex === 2 || stageIndex === 5) accentMat = mats.emissiveAmber;
  if (stageIndex === 4) accentMat = mats.emissiveCoral;
  if (stageIndex === 6) accentMat = mats.emissiveEmerald;

  const { accentRing } = addPedestalBase(group, mats, accentMat, stageIndex === 5 ? 2.7 : 2.35);

  if (stageIndex === 0) {
    // 0: Client Laptop (unibody base, keyboard deck, trackpad, hinge, beveled lid, browser screen, RJ-45 dongle)
    const desk = new THREE.Mesh(makeRoundedBox(3.4, 0.22, 2.3, 0.14), mats.anodizedDark);
    desk.position.y = 0.4;
    desk.castShadow = true;
    desk.receiveShadow = true;
    group.add(desk);

    const chassis = new THREE.Mesh(makeRoundedBox(2.55, 0.14, 1.72, 0.1), mats.brushedAluminum);
    chassis.position.set(0, 0.68, 0.08);
    chassis.castShadow = true;
    group.add(chassis);

    const keys = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.04, 0.85), mats.rubberFoot);
    keys.position.set(0, 0.86, -0.14);
    group.add(keys);

    const trackpad = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.025, 0.48), mats.anodizedDark);
    trackpad.position.set(0, 0.85, 0.56);
    group.add(trackpad);

    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.1, 14), mats.anodizedDark);
    hinge.rotation.z = Math.PI / 2;
    hinge.position.set(0, 0.85, -0.72);
    group.add(hinge);

    // Lid group pivoted at hinge
    const lid = new THREE.Group();
    lid.position.set(0, 0.86, -0.72);
    lid.rotation.x = -0.22;
    const lidBack = new THREE.Mesh(makeRoundedBox(2.55, 0.1, 1.62, 0.1), mats.brushedAluminum);
    lidBack.rotation.x = Math.PI / 2;
    lidBack.position.set(0, 0.82, 0);
    lidBack.castShadow = true;
    lid.add(lidBack);

    const screenMat = new THREE.MeshBasicMaterial({ map: textures.laptopScreen });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.32, 1.4), screenMat);
    screen.position.set(0, 0.82, 0.11);
    lid.add(screen);
    group.add(lid);

    // Ethernet adapter dongle on right edge
    const dongle = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.48), mats.copperAccent);
    dongle.position.set(1.44, 0.74, -0.28);
    group.add(dongle);

    const statusLed = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 12), mats.emissiveBlue);
    statusLed.position.set(1.46, 0.84, -0.28);
    group.add(statusLed);
    beacon = statusLed;
  } else if (stageIndex === 1) {
    // 1: Local L2 Switch (1U rack pedestal, brushed aluminum frame, RJ-45 faceplate, SFP+ uplink cage, vent grille, rack ears)
    const standL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.9, 1.6), mats.anodizedDark);
    standL.position.set(-1.35, 0.8, 0);
    standL.castShadow = true;
    group.add(standL);
    const standR = standL.clone();
    standR.position.x = 1.35;
    group.add(standR);

    const switchBody = new THREE.Mesh(makeRoundedBox(3.1, 0.62, 1.9, 0.08), mats.anodizedDark);
    switchBody.position.y = 1.15;
    switchBody.castShadow = true;
    group.add(switchBody);

    const topPlate = new THREE.Mesh(new THREE.BoxGeometry(2.92, 0.05, 1.72), mats.brushedAluminum);
    topPlate.position.y = 1.82;
    group.add(topPlate);

    // Heat-sink vent slats on top
    for (let i = -3; i <= 3; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 1.2), mats.rubberFoot);
      slat.position.set(i * 0.34, 1.84, -0.08);
      group.add(slat);
    }

    // Front RJ-45 faceplate
    const faceMat = new THREE.MeshStandardMaterial({
      map: textures.switchFaceplate,
      roughness: 0.45,
      metalness: 0.3,
    });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.94, 0.54), faceMat);
    face.position.set(0, 1.48, 0.99);
    group.add(face);

    // Brass SFP+ uplink plugs
    const sfp1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.32), mats.brassAccent);
    sfp1.position.set(1.12, 1.48, 1.06);
    group.add(sfp1);

    // Rack mounting ears
    const earL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.64, 0.1), mats.brushedAluminum);
    earL.position.set(-1.66, 1.48, 0.9);
    group.add(earL);
    const earR = earL.clone();
    earR.position.x = 1.66;
    group.add(earR);

    // Floating status bar above switch
    const ledBar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.08), mats.emissiveBlue);
    ledBar.position.set(0, 1.98, 0.72);
    group.add(ledBar);
    beacon = ledBar;
  } else if (stageIndex === 2) {
    // 2: Home Gateway NAT Router (sculpted body, heatsink fins, 3 articulated antennas w/ brass SMA bases, OLED front panel)
    const rise = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 0.5, 24), mats.slatePlinth);
    rise.position.y = 0.6;
    rise.castShadow = true;
    group.add(rise);

    const body = new THREE.Mesh(makeRoundedBox(2.5, 0.56, 1.65, 0.14), mats.anodizedDark);
    body.position.y = 0.85;
    body.castShadow = true;
    group.add(body);

    const cap = new THREE.Mesh(makeRoundedBox(2.25, 0.14, 1.38, 0.1), mats.matteCeramic);
    cap.position.y = 1.46;
    group.add(cap);

    // Brass heatsink fins along back/top
    for (let i = -4; i <= 4; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.75), mats.brassAccent);
      fin.position.set(i * 0.22, 1.62, -0.15);
      group.add(fin);
    }

    // 3 Dipole antennas
    const antXs = [-0.95, 0, 0.95];
    antXs.forEach((ax, idx) => {
      const sma = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.22, 14), mats.brassAccent);
      sma.position.set(ax, 1.56, -0.72);
      group.add(sma);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 1.55, 12), mats.rubberFoot);
      mast.position.set(ax, 2.38, -0.78);
      mast.rotation.x = idx === 1 ? -0.1 : -0.14;
      mast.rotation.z = idx === 0 ? 0.12 : idx === 2 ? -0.12 : 0;
      mast.castShadow = true;
      group.add(mast);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), mats.emissiveAmber);
      tip.position.set(ax + (idx === 0 ? -0.09 : idx === 2 ? 0.09 : 0), 3.12, -0.87);
      group.add(tip);
    });

    // Front OLED NAT display
    const oledMat = new THREE.MeshBasicMaterial({ map: textures.routerDisplay });
    const oled = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.5), oledMat);
    oled.position.set(0, 1.15, 0.88);
    group.add(oled);

    const statusBar = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.06, 0.06), mats.emissiveAmber);
    statusBar.position.set(0, 1.44, 0.83);
    group.add(statusBar);
    beacon = statusBar;
  } else if (stageIndex === 3) {
    // 3: Recursive DNS Resolver (twin brushed server columns, glass index blades, copper pipes, crown dish beacon)
    const towerBase = new THREE.Mesh(makeRoundedBox(2.2, 0.24, 1.9, 0.12), mats.anodizedDark);
    towerBase.position.y = 0.4;
    group.add(towerBase);

    const colL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.7, 1.35), mats.brushedAluminum);
    colL.position.set(-0.78, 1.95, 0);
    colL.castShadow = true;
    group.add(colL);
    const colR = colL.clone();
    colR.position.x = 0.78;
    group.add(colR);

    // Optical glass lookup blades stacked inside
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.14, 1.05), mats.opticalGlass);
      blade.position.set(0, 1.05 + i * 0.52, 0);
      group.add(blade);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.04, 0.06), i % 2 === 0 ? mats.emissiveBlue : mats.emissiveAmber);
      strip.position.set(0, 1.05 + i * 0.52, 0.55);
      group.add(strip);
    }

    // Side copper cooling risers
    const pipeL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 10), mats.copperAccent);
    pipeL.position.set(-1.12, 1.9, 0.35);
    group.add(pipeL);
    const pipeR = pipeL.clone();
    pipeR.position.x = 1.12;
    group.add(pipeR);

    // Lathe directory dish rotating crown
    const dishGroup = new THREE.Group();
    dishGroup.position.set(0, 3.55, 0);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.48, 16), mats.anodizedDark);
    stem.position.y = -0.1;
    dishGroup.add(stem);

    const dishRing = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.055, 10, 32), mats.emissiveBlue);
    dishRing.rotation.x = Math.PI / 2;
    dishRing.position.y = 0.2;
    dishGroup.add(dishRing);

    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), mats.matteCeramic);
    orb.position.y = 0.28;
    dishGroup.add(orb);
    group.add(dishGroup);
    beacon = dishGroup;

    // Mini Root/TLD lookup beam target beacon off to back-left
    const subMast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 1.6, 12), mats.anodizedDark);
    subMast.position.set(0, 1.1, -3.4);
    group.add(subMast);
    const subNode = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), mats.emissiveAmber);
    subNode.position.set(0, 2.05, -3.4);
    group.add(subNode);
  } else if (stageIndex === 4) {
    // 4: Perimeter Firewall Inspection Gate (armored pillars, overhead gantry, optical glass scanner pane, amber/coral strips)
    const pillarL = new THREE.Mesh(makeRoundedBox(0.85, 3.1, 1.65, 0.1), mats.anodizedDark);
    pillarL.position.set(-1.55, 0.4, 0);
    pillarL.castShadow = true;
    group.add(pillarL);

    const pillarR = pillarL.clone();
    pillarR.position.x = 1.55;
    group.add(pillarR);

    // Armored radiator ribs on pillars
    for (let y = 0; y < 5; y++) {
      const ribL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 1.35), mats.brushedAluminum);
      ribL.position.set(-1.55, 0.95 + y * 0.52, 0);
      group.add(ribL);
      const ribR = ribL.clone();
      ribR.position.x = 1.55;
      group.add(ribR);
    }

    // Overhead lintel arch
    const lintel = new THREE.Mesh(makeRoundedBox(4.0, 0.55, 1.45, 0.12), mats.anodizedDark);
    lintel.position.set(0, 3.45, 0);
    lintel.castShadow = true;
    group.add(lintel);

    const capTrim = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.08, 0.25), mats.emissiveCoral);
    capTrim.position.set(0, 4.06, 0.52);
    group.add(capTrim);
    beacon = capTrim;

    // Translucent inspection barrier plane
    const glassMat = mats.opticalGlass.clone();
    glassMat.color = new THREE.Color(0xfca5a5);
    glassMat.opacity = 0.26;
    const gatePane = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.9, 0.14), glassMat);
    gatePane.position.set(0, 1.9, 0);
    gatePane.renderOrder = 3;
    group.add(gatePane);
    scanBeam = gatePane;

    // Bottom threshold laser bar
    const thresh = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.08, 0.22), mats.emissiveCoral);
    thresh.position.set(0, 0.44, 0);
    group.add(thresh);
    portalGlow = thresh;
  } else if (stageIndex === 5) {
    // 5: ISP Core BGP Router (tall octagonal modular chassis, 4 line-card blades, copper busbars, turbine intakes, rotating halo ring)
    const core = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.55, 2.75, 8), mats.anodizedDark);
    core.position.y = 1.75;
    core.castShadow = true;
    group.add(core);

    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.45, 0.34, 8), mats.brushedAluminum);
    topCap.position.y = 3.25;
    group.add(topCap);

    // 4 vertical line-card blades around circumference
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.0, 0.28), mats.matteCeramic);
      blade.position.set(Math.cos(ang) * 1.42, 1.78, Math.sin(ang) * 1.42);
      blade.rotation.y = -ang + Math.PI / 2;
      blade.castShadow = true;
      group.add(blade);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.08), i % 2 === 0 ? mats.emissiveAmber : mats.emissiveBlue);
      stripe.position.set(Math.cos(ang) * 1.58, 2.25, Math.sin(ang) * 1.58);
      stripe.rotation.y = -ang + Math.PI / 2;
      group.add(stripe);
    }

    // Copper vertical busbars
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 10), mats.copperAccent);
      bar.position.set(Math.cos(ang) * 1.48, 1.8, Math.sin(ang) * 1.48);
      group.add(bar);
    }

    // Orbiting BGP route-ring halo
    const halo = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.055, 10, 48), mats.emissiveAmber);
    halo.rotation.x = Math.PI / 2 - 0.18;
    halo.position.y = 3.45;
    group.add(halo);
    beacon = halo;
  } else {
    // 6: Origin Web Server Rack (tall multi-bay datacenter rack, 5 blade drawers, side glass bay revealing copper heatsinks, 200 OK display)
    const rack = new THREE.Mesh(makeRoundedBox(2.55, 3.35, 2.15, 0.1), mats.anodizedDark);
    rack.position.y = 0.4;
    rack.castShadow = true;
    rack.receiveShadow = true;
    group.add(rack);

    const frameTop = new THREE.Mesh(makeRoundedBox(2.7, 0.2, 2.3, 0.08), mats.brushedAluminum);
    frameTop.position.y = 3.78;
    group.add(frameTop);

    // 5 horizontal server blade drawers
    for (let i = 0; i < 5; i++) {
      const by = 0.85 + i * 0.44;
      const drawer = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.34, 0.16), i === 4 ? mats.slatePlinth : mats.brushedAluminum);
      drawer.position.set(0, by, 1.07);
      group.add(drawer);

      const led = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.05), mats.emissiveEmerald);
      led.position.set(0.72, by + 0.05, 1.17);
      group.add(led);
    }

    // Upper crisp 200 OK status display
    const screenMat = new THREE.MeshBasicMaterial({ map: textures.serverDisplay });
    const display = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 1.0), screenMat);
    display.position.set(0, 3.16, 1.15);
    group.add(display);

    // Side copper heatsink array visible behind optical glass
    for (let i = 0; i < 3; i++) {
      const sink = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.65, 1.25), mats.copperAccent);
      sink.position.set(1.28, 1.3 + i * 0.85, 0);
      group.add(sink);
    }

    const crownGlow = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.09, 0.18), mats.emissiveEmerald);
    crownGlow.position.set(0, 4.02, 0.9);
    group.add(crownGlow);
    beacon = crownGlow;
  }

  // Invisible simplified proxy hitbox on layer 1 for fast raycasting
  const hitBox = new THREE.Mesh(
    new THREE.CylinderGeometry(2.5, 2.5, 4.3, 12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.y = 2.15;
  hitBox.userData.stageIndex = stageIndex;
  hitBox.layers.set(1);
  group.add(hitBox);

  return {
    stageIndex,
    group,
    accentRing,
    beacon,
    scanBeam,
    portalGlow,
    hitBox,
  };
}

export interface PacketRig {
  group: THREE.Group;
  coreHttp: THREE.Mesh;
  shellTls: THREE.Mesh;
  ringTcp: THREE.Mesh;
  ringIp: THREE.Mesh;
  frameEth: THREE.Mesh;
  boostRing: THREE.Mesh;
  setLayersVisible: (layers: { http?: boolean; tls?: boolean; tcp?: boolean; ip?: boolean; eth?: boolean }) => void;
}

// Composite 6-part hero Data Packet showing real visual encapsulation layers!
export function buildHeroPacket(mats: MaterialLibrary): PacketRig {
  const group = new THREE.Group();

  // Inner L7 HTTP payload crystal
  const coreHttp = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), mats.emissiveBlue);
  group.add(coreHttp);

  // L6 TLS encryption geodesic shield
  const tlsMat = mats.emissiveIndigo.clone();
  tlsMat.transparent = true;
  tlsMat.opacity = 0.42;
  tlsMat.wireframe = false;
  const shellTls = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), tlsMat);
  shellTls.renderOrder = 2;
  group.add(shellTls);

  // L4 TCP reliability torus
  const ringTcp = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.045, 10, 28), mats.emissiveEmerald);
  ringTcp.rotation.x = Math.PI / 2;
  group.add(ringTcp);

  // L3 IP routing collar
  const ringIp = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.05, 10, 28), mats.emissiveAmber);
  ringIp.rotation.y = Math.PI / 2;
  group.add(ringIp);

  // L2 Ethernet beveled outer frame
  const ethMat = mats.brushedAluminum.clone();
  ethMat.transparent = true;
  ethMat.opacity = 0.85;
  const frameEth = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.042, 4, 4), ethMat);
  frameEth.rotation.z = Math.PI / 4;
  group.add(frameEth);

  // Boost slipstream halo
  const boostMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
  });
  const boostRing = new THREE.Mesh(new THREE.RingGeometry(0.84, 1.05, 28), boostMat);
  group.add(boostRing);

  return {
    group,
    coreHttp,
    shellTls,
    ringTcp,
    ringIp,
    frameEth,
    boostRing,
    setLayersVisible: (layers) => {
      if (layers.http !== undefined) coreHttp.visible = layers.http;
      if (layers.tls !== undefined) shellTls.visible = layers.tls;
      if (layers.tcp !== undefined) ringTcp.visible = layers.tcp;
      if (layers.ip !== undefined) ringIp.visible = layers.ip;
      if (layers.eth !== undefined) frameEth.visible = layers.eth;
    },
  };
}

export function buildBackupRelayPylon(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 0.36, 16), mats.slatePlinth);
  base.position.y = 0.18;
  base.castShadow = true;
  g.add(base);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 2.2, 8), mats.anodizedDark);
  mast.position.y = 1.46;
  mast.castShadow = true;
  g.add(mast);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.055, 8, 24), mats.emissiveAmber);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 2.55;
  g.add(ring);
  const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), mats.brushedAluminum);
  cap.position.y = 2.65;
  g.add(cap);
  return g;
}
