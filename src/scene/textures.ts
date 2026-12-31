import * as THREE from 'three';

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeat?: [number, number]
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy || 4);
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.needsUpdate = true;
  return tex;
}

function finalizeDataTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeat?: [number, number]
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy || 4);
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTexturePack {
  floorAlbedo: THREE.CanvasTexture;
  floorRoughness: THREE.CanvasTexture;
  brushedMetalRoughness: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  laptopScreen: THREE.CanvasTexture;
  serverDisplay: THREE.CanvasTexture;
  switchFaceplate: THREE.CanvasTexture;
  routerDisplay: THREE.CanvasTexture;
  dispose: () => void;
}

export function createTexturePack(maxAnisotropy: number): ProceduralTexturePack {
  // 1. Honed architectural slate floor with hairline brass/blue grid traces
  const [floorCanvas, fCtx] = makeCanvas(512, 512);
  fCtx.fillStyle = '#131c2b';
  fCtx.fillRect(0, 0, 512, 512);

  // Subtle stone grain specks
  for (let i = 0; i < 4000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 18 + Math.floor(Math.random() * 14);
    fCtx.fillStyle = `rgba(${v}, ${v + 8}, ${v + 20}, 0.25)`;
    fCtx.fillRect(x, y, 2, 2);
  }

  // Tile seams (4x4 sub-tiles)
  fCtx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  fCtx.lineWidth = 2;
  for (let p = 0; p <= 512; p += 128) {
    fCtx.beginPath();
    fCtx.moveTo(p, 0);
    fCtx.lineTo(p, 512);
    fCtx.stroke();
    fCtx.beginPath();
    fCtx.moveTo(0, p);
    fCtx.lineTo(512, p);
    fCtx.stroke();
  }

  // Subtle circuit accent lines
  fCtx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  fCtx.lineWidth = 1.5;
  fCtx.beginPath();
  fCtx.moveTo(64, 0);
  fCtx.lineTo(64, 192);
  fCtx.lineTo(128, 256);
  fCtx.lineTo(384, 256);
  fCtx.lineTo(448, 320);
  fCtx.lineTo(448, 512);
  fCtx.stroke();

  // Tiny corner brass registration dots
  fCtx.fillStyle = 'rgba(245, 158, 11, 0.24)';
  for (let x = 0; x < 512; x += 128) {
    for (let y = 0; y < 512; y += 128) {
      fCtx.beginPath();
      fCtx.arc(x + 12, y + 12, 2, 0, Math.PI * 2);
      fCtx.fill();
    }
  }
  const floorAlbedo = finalizeColorTexture(floorCanvas, maxAnisotropy, [16, 16]);

  // 2. Floor roughness map (matte stone with slightly smoother seams/traces)
  const [fRoughCanvas, frCtx] = makeCanvas(256, 256);
  frCtx.fillStyle = '#c4c4c4';
  frCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const shade = 165 + Math.floor(Math.random() * 55);
    frCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    frCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  frCtx.strokeStyle = '#707070';
  frCtx.lineWidth = 2;
  for (let p = 0; p <= 256; p += 64) {
    frCtx.beginPath();
    frCtx.moveTo(p, 0);
    frCtx.lineTo(p, 256);
    frCtx.stroke();
    frCtx.beginPath();
    frCtx.moveTo(0, p);
    frCtx.lineTo(256, p);
    frCtx.stroke();
  }
  const floorRoughness = finalizeDataTexture(fRoughCanvas, maxAnisotropy, [16, 16]);

  // 3. Brushed aluminum linear roughness map
  const [bmCanvas, bmCtx] = makeCanvas(256, 256);
  bmCtx.fillStyle = '#7a7a7a';
  bmCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const shade = 95 + Math.floor(Math.random() * 60);
    bmCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    bmCtx.fillRect(0, y, 256, 1);
  }
  const brushedMetalRoughness = finalizeDataTexture(bmCanvas, maxAnisotropy);

  // 4. Soft radial contact shadow decal
  const [csCanvas, csCtx] = makeCanvas(256, 256);
  const grad = csCtx.createRadialGradient(128, 128, 12, 128, 128, 122);
  grad.addColorStop(0, 'rgba(3, 6, 14, 0.72)');
  grad.addColorStop(0.55, 'rgba(3, 6, 14, 0.34)');
  grad.addColorStop(1, 'rgba(3, 6, 14, 0)');
  csCtx.fillStyle = grad;
  csCtx.fillRect(0, 0, 256, 256);
  const contactShadow = finalizeColorTexture(csCanvas, maxAnisotropy);

  // 5. Client Laptop Browser Screen Texture
  const [lsCanvas, lsCtx] = makeCanvas(512, 320);
  lsCtx.fillStyle = '#0f172a';
  lsCtx.fillRect(0, 0, 512, 320);
  // Top address bar
  lsCtx.fillStyle = '#1e293b';
  lsCtx.fillRect(0, 0, 512, 42);
  lsCtx.fillStyle = '#0f172a';
  lsCtx.fillRect(88, 9, 360, 24);
  lsCtx.fillStyle = '#38bdf8';
  lsCtx.font = 'bold 14px monospace';
  lsCtx.fillText('https://atlas.example/index.html', 102, 26);
  // Window dots
  lsCtx.fillStyle = '#ef4444';
  lsCtx.beginPath(); lsCtx.arc(22, 21, 5, 0, Math.PI * 2); lsCtx.fill();
  lsCtx.fillStyle = '#f59e0b';
  lsCtx.beginPath(); lsCtx.arc(38, 21, 5, 0, Math.PI * 2); lsCtx.fill();
  lsCtx.fillStyle = '#10b981';
  lsCtx.beginPath(); lsCtx.arc(54, 21, 5, 0, Math.PI * 2); lsCtx.fill();
  // Request visual lines
  lsCtx.fillStyle = '#38bdf8';
  lsCtx.font = 'bold 24px sans-serif';
  lsCtx.fillText('GET /index.html HTTP/1.1', 34, 96);
  lsCtx.fillStyle = '#94a3b8';
  lsCtx.font = '16px monospace';
  lsCtx.fillText('Host: atlas.example', 34, 134);
  lsCtx.fillText('TLS: 1.3  Cipher: AES-256-GCM', 34, 162);
  lsCtx.fillText('Src: 192.168.1.42:54312', 34, 190);
  lsCtx.fillStyle = '#10b981';
  lsCtx.fillText('Dst: 93.184.216.34:443', 34, 218);
  // Mini bars
  lsCtx.fillStyle = 'rgba(56,189,248,0.22)';
  lsCtx.fillRect(34, 246, 444, 18);
  lsCtx.fillStyle = '#38bdf8';
  lsCtx.fillRect(34, 246, 286, 18);
  lsCtx.fillStyle = '#cbd5e1';
  lsCtx.font = '13px monospace';
  lsCtx.fillText('Encapsulating payload: HTTP → TLS → TCP → IP → ETH', 34, 290);
  const laptopScreen = finalizeColorTexture(lsCanvas, maxAnisotropy);

  // 6. Origin Web Server Status Screen
  const [svCanvas, svCtx] = makeCanvas(512, 256);
  svCtx.fillStyle = '#09151c';
  svCtx.fillRect(0, 0, 512, 256);
  svCtx.strokeStyle = 'rgba(16, 185, 129, 0.4)';
  svCtx.lineWidth = 4;
  svCtx.strokeRect(10, 10, 492, 236);
  svCtx.fillStyle = '#10b981';
  svCtx.font = 'bold 58px monospace';
  svCtx.fillText('200 OK', 34, 96);
  svCtx.fillStyle = '#e2e8f0';
  svCtx.font = '20px monospace';
  svCtx.fillText('93.184.216.34:443', 34, 144);
  svCtx.fillStyle = '#94a3b8';
  svCtx.font = '16px monospace';
  svCtx.fillText('HTTP/2  ·  TLS 1.3 Verified', 34, 184);
  svCtx.fillText('Decapsulation complete', 34, 216);
  const serverDisplay = finalizeColorTexture(svCanvas, maxAnisotropy);

  // 7. L2 Switch Faceplate (RJ-45 ports + labels)
  const [swCanvas, swCtx] = makeCanvas(512, 128);
  swCtx.fillStyle = '#1f2937';
  swCtx.fillRect(0, 0, 512, 128);
  swCtx.fillStyle = '#e2e8f0';
  swCtx.font = 'bold 16px monospace';
  swCtx.fillText('SW-LOCAL  VLAN 10', 18, 28);
  swCtx.fillStyle = '#94a3b8';
  swCtx.font = '12px monospace';
  swCtx.fillText('00:1A:2B:3C:4D:01', 350, 28);
  for (let i = 0; i < 12; i++) {
    const px = 22 + i * 33;
    swCtx.fillStyle = '#090d14';
    swCtx.fillRect(px, 48, 24, 34);
    swCtx.strokeStyle = '#64748b';
    swCtx.lineWidth = 1.5;
    swCtx.strokeRect(px, 48, 24, 34);
    // Gold pins
    swCtx.fillStyle = '#d97706';
    swCtx.fillRect(px + 5, 52, 14, 4);
    // Port LED
    swCtx.fillStyle = i < 6 ? '#10b981' : i === 10 ? '#f59e0b' : '#334155';
    swCtx.fillRect(px + 2, 40, 8, 5);
    swCtx.fillStyle = '#94a3b8';
    swCtx.font = '10px monospace';
    swCtx.fillText(String(i + 1), px + 8, 102);
  }
  // SFP+ cages
  for (let j = 0; j < 2; j++) {
    const sx = 430 + j * 34;
    swCtx.fillStyle = '#090d14';
    swCtx.fillRect(sx, 48, 28, 34);
    swCtx.strokeStyle = '#38bdf8';
    swCtx.strokeRect(sx, 48, 28, 34);
    swCtx.fillStyle = '#38bdf8';
    swCtx.fillRect(sx + 2, 40, 10, 5);
  }
  const switchFaceplate = finalizeColorTexture(swCanvas, maxAnisotropy);

  // 8. Router OLED Display
  const [rtCanvas, rtCtx] = makeCanvas(256, 128);
  rtCtx.fillStyle = '#0b111b';
  rtCtx.fillRect(0, 0, 256, 128);
  rtCtx.fillStyle = '#f59e0b';
  rtCtx.font = 'bold 20px monospace';
  rtCtx.fillText('NAT GATEWAY', 18, 36);
  rtCtx.fillStyle = '#e2e8f0';
  rtCtx.font = '15px monospace';
  rtCtx.fillText('LAN 192.168.1.1', 18, 70);
  rtCtx.fillStyle = '#38bdf8';
  rtCtx.fillText('WAN 203.0.113.17', 18, 98);
  const routerDisplay = finalizeColorTexture(rtCanvas, maxAnisotropy);

  return {
    floorAlbedo,
    floorRoughness,
    brushedMetalRoughness,
    contactShadow,
    laptopScreen,
    serverDisplay,
    switchFaceplate,
    routerDisplay,
    dispose: () => {
      floorAlbedo.dispose();
      floorRoughness.dispose();
      brushedMetalRoughness.dispose();
      contactShadow.dispose();
      laptopScreen.dispose();
      serverDisplay.dispose();
      switchFaceplate.dispose();
      routerDisplay.dispose();
    },
  };
}

export function createNodeLabelTexture(
  stageNum: number,
  name: string,
  sub: string,
  accentHex: string
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  ctx.clearRect(0, 0, 512, 128);

  // Rounded dark plate
  ctx.fillStyle = 'rgba(11, 17, 29, 0.90)';
  ctx.beginPath();
  ctx.roundRect(12, 12, 488, 104, 16);
  ctx.fill();

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Stage index square
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.roundRect(28, 30, 68, 68, 12);
  ctx.fill();

  ctx.fillStyle = '#090d16';
  ctx.font = 'bold 38px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(stageNum), 62, 65);

  // Text
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#f1f5f9';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(name, 118, 60);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '22px monospace';
  ctx.fillText(sub, 118, 92);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
