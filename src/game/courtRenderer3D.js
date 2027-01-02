import * as THREE from 'three';
import { paintTeamCourtCanvas, getTeamCourtTheme } from './teamCourtThemes';
import { getPlayerAppearance } from './playerAppearance';

const COURT_LEN = 94;
const COURT_WID = 50;
const HALF_L = COURT_LEN / 2; // 47
const HALF_W = COURT_WID / 2; // 25
const APRON_X = 12;
const APRON_Y = 9;

// Convert CourtEngine world (x in [0,94], y in [0,50], z >= 0) -> Three.js (X, Y-up, Z)
function w2t(wx, wy, wz = 0) {
  return { x: wx - HALF_L, y: wz, z: wy - HALF_W };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function isWebGLAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

function createJerseyTexture(bgColor, trimColor, textColor, number, abbr) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Base jersey fabric
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle athletic mesh grain
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let y = 0; y < 256; y += 6) {
    ctx.fillRect(0, y, 256, 2);
  }

  // Side stripes (wrap around cylinder sides at x=0, x=128, x=256)
  ctx.fillStyle = trimColor;
  ctx.fillRect(0, 0, 14, 256);
  ctx.fillRect(114, 0, 28, 256);
  ctx.fillRect(242, 0, 14, 256);

  // Collar band
  ctx.fillStyle = trimColor;
  ctx.fillRect(0, 0, 256, 22);
  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 0.4;
  ctx.fillRect(0, 22, 256, 5);
  ctx.globalAlpha = 1;

  // Front (around u = 0.25 -> x=64) & Back (around u = 0.75 -> x=192)
  const numStr = String(number ?? 0);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Front small team abbr + number
  ctx.fillStyle = textColor;
  ctx.font = '900 22px "Inter", "Arial Black", sans-serif';
  ctx.fillText((abbr || 'HD').slice(0, 3), 64, 64);

  ctx.font = '900 68px "Inter", "Arial Black", sans-serif';
  ctx.lineWidth = 4;
  ctx.strokeStyle = trimColor;
  ctx.strokeText(numStr, 64, 132);
  ctx.fillStyle = textColor;
  ctx.fillText(numStr, 64, 132);

  // Back large number
  ctx.font = '900 84px "Inter", "Arial Black", sans-serif';
  ctx.strokeText(numStr, 192, 128);
  ctx.fillText(numStr, 192, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createBasketballTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Rich leather orange gradient
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#d8661d');
  g.addColorStop(0.5, '#e87929');
  g.addColorStop(1, '#c65614');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle pebble dots
  ctx.fillStyle = 'rgba(70, 24, 4, 0.14)';
  for (let i = 0; i < 650; i++) {
    const x = (i * 73) % 512;
    const y = (i * 41) % 256;
    ctx.fillRect(x, y, 2, 2);
  }

  // Official black basketball rib seams
  ctx.strokeStyle = '#1b110b';
  ctx.lineWidth = 7;

  // Equator seam
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.lineTo(512, 128);
  ctx.stroke();

  // Meridian seams
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 256);
  ctx.moveTo(384, 0);
  ctx.lineTo(384, 256);
  ctx.stroke();

  // Curved side panel ribs
  ctx.beginPath();
  for (let x = 0; x <= 512; x += 4) {
    const y = 128 + Math.sin((x / 512) * Math.PI * 2) * 86;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createRefShirtTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#aeb4be';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#14171d';
  for (let x = 0; x < 128; x += 16) {
    ctx.fillRect(x, 0, 7, 128);
  }
  ctx.fillStyle = '#101217';
  ctx.fillRect(0, 0, 128, 18);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createLedRibbonTexture(theme, homeTeam, awayTeam) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 96;
  const ctx = c.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, 1024, 0);
  g.addColorStop(0, '#0a0f18');
  g.addColorStop(0.25, theme.ledPrimary);
  g.addColorStop(0.5, '#0a0f18');
  g.addColorStop(0.75, theme.ledPrimary);
  g.addColorStop(1, '#0a0f18');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 96);

  // Top & bottom glowing neon edges
  ctx.fillStyle = theme.ledSecondary;
  ctx.fillRect(0, 0, 1024, 6);
  ctx.fillRect(0, 90, 1024, 6);

  ctx.font = '900 32px "Inter", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  const msg = `•   ${theme.arenaTag}   •   ${awayTeam?.abbr || 'AWY'} @ ${homeTeam?.abbr || 'HOM'}   •   ${theme.wordmark}   •`;
  ctx.fillText(msg, 512, 50);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createGlassBackboardTexture(accentColor) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const ctx = c.getContext('2d');

  // Subtle translucent tempered glass sheen
  const g = ctx.createLinearGradient(0, 0, 512, 320);
  g.addColorStop(0, 'rgba(210, 236, 255, 0.20)');
  g.addColorStop(0.5, 'rgba(240, 248, 255, 0.11)');
  g.addColorStop(1, 'rgba(180, 215, 245, 0.22)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 320);

  // Crisp outer white border
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 492, 300);

  // Thin red LED buzzer strip around edge
  ctx.strokeStyle = 'rgba(235, 64, 52, 0.42)';
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, 506, 314);

  // Official shooter's box above rim
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 11;
  ctx.strokeRect(174, 152, 164, 126);

  // Subtle padding along bottom edge
  ctx.fillStyle = accentColor || '#1e2430';
  ctx.fillRect(0, 300, 512, 20);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export class CourtRenderer3D {
  constructor(canvas, homeTeam, awayTeam) {
    this.canvas = canvas;
    this.homeTeam = homeTeam;
    this.awayTeam = awayTeam;
    this.theme = getTeamCourtTheme(homeTeam);
    this.disposed = false;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#090d16');
    this.scene.fog = new THREE.FogExp2('#090d16', 0.0042);

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 1, 320);
    this.camPos = new THREE.Vector3(0, 28, 46);
    this.camTarget = new THREE.Vector3(0, 3, 0);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);

    this.playerMeshes = new Map(); // id -> rig object
    this.refRigs = [];
    this.crowdData = null;
    this.crowdCheer = 0;
    this.lastScoreTotal = 0;
    this.lastShotClockStr = '';
    this.ledOffset = 0;
    this.lastTime = performance.now();

    this.setupLighting();
    this.buildCourtAndArena();
    this.hoopLeft = this.buildHoop(true);
    this.hoopRight = this.buildHoop(false);
    this.buildBall();
    this.buildReferees();
    this.buildCrowd();
    this.buildBenches();
    this.buildScreenMarker();

    this.resize();
  }

  setupLighting() {
    // Soft arena ambient + court bounce hemisphere
    const hemi = new THREE.HemisphereLight('#eef4ff', '#6d4c2c', 0.92);
    this.scene.add(hemi);

    // Primary overhead arena broadcast directional key light (casts soft player shadows)
    const dir = new THREE.DirectionalLight('#fff6e8', 1.45);
    dir.position.set(8, 62, 24);
    dir.castShadow = true;
    dir.shadow.mapSize.width = 1024;
    dir.shadow.mapSize.height = 1024;
    dir.shadow.camera.near = 15;
    dir.shadow.camera.far = 135;
    dir.shadow.camera.left = -56;
    dir.shadow.camera.right = 56;
    dir.shadow.camera.top = 36;
    dir.shadow.camera.bottom = -36;
    dir.shadow.bias = -0.0005;
    this.scene.add(dir);

    // Warm rim/paint spotlights over each basket & center court for realistic hardwood sheen
    const paintL = new THREE.PointLight('#fff1d6', 240, 85, 1.5);
    paintL.position.set(-34, 28, 0);
    this.scene.add(paintL);

    const paintR = new THREE.PointLight('#fff1d6', 240, 85, 1.5);
    paintR.position.set(34, 28, 0);
    this.scene.add(paintR);

    const centerSpot = new THREE.PointLight('#ffffff', 220, 90, 1.45);
    centerSpot.position.set(0, 34, -4);
    this.scene.add(centerSpot);

    // Subtle colored arena rafters accent glow
    const accentGlow = new THREE.PointLight(this.theme.ledPrimary, 110, 110, 1.5);
    accentGlow.position.set(0, 26, -34);
    this.scene.add(accentGlow);
  }

  buildCourtAndArena() {
    // High-res custom team court texture painted via shared teamCourtThemes painter
    const texW = 1536;
    const texH = 880;
    const totalWft = COURT_LEN + APRON_X * 2; // 118 ft
    const totalHft = COURT_WID + APRON_Y * 2; // 68 ft

    const courtCanvas = document.createElement('canvas');
    courtCanvas.width = texW;
    courtCanvas.height = texH;
    const ctx = courtCanvas.getContext('2d');

    const ox = (APRON_X / totalWft) * texW;
    const oy = (APRON_Y / totalHft) * texH;
    const cw = (COURT_LEN / totalWft) * texW;
    const ch = (COURT_WID / totalHft) * texH;
    paintTeamCourtCanvas(ctx, this.homeTeam, ox, oy, cw, ch, texW, texH);

    const courtTex = new THREE.CanvasTexture(courtCanvas);
    courtTex.colorSpace = THREE.SRGBColorSpace;
    courtTex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    courtTex.needsUpdate = true;

    const floorGeo = new THREE.PlaneGeometry(totalWft, totalHft);
    const floorMat = new THREE.MeshStandardMaterial({
      map: courtTex,
      roughness: 0.28,
      metalness: 0.08,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Outer dark arena bowl floor under stands
    const outerGeo = new THREE.PlaneGeometry(260, 200);
    const outerMat = new THREE.MeshStandardMaterial({ color: '#0c1018', roughness: 0.9 });
    const outer = new THREE.Mesh(outerGeo, outerMat);
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = -0.06;
    this.scene.add(outer);

    // Courtside LED Ribbon Boards (far sideline + baselines)
    this.ledTex = createLedRibbonTexture(this.theme, this.homeTeam, this.awayTeam);
    const ledMat = new THREE.MeshStandardMaterial({
      map: this.ledTex,
      emissiveMap: this.ledTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.72,
      roughness: 0.35,
    });

    // Far sideline LED scorer's board
    const ledFar = new THREE.Mesh(new THREE.BoxGeometry(92, 2.8, 0.8), ledMat);
    ledFar.position.set(0, 1.4, -HALF_W - 6.8);
    this.scene.add(ledFar);

    // Baseline LED boards behind both hoops
    const ledLeft = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.7, 50), ledMat);
    ledLeft.position.set(-HALF_L - 10.5, 1.35, 0);
    this.scene.add(ledLeft);

    const ledRight = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.7, 50), ledMat);
    ledRight.position.set(HALF_L + 10.5, 1.35, 0);
    this.scene.add(ledRight);

    // Scorer's table at midcourt (far sideline)
    const tableMat = new THREE.MeshStandardMaterial({ color: '#141923', roughness: 0.55 });
    const table = new THREE.Mesh(new THREE.BoxGeometry(20, 2.9, 2.6), tableMat);
    table.position.set(0, 1.45, -HALF_W - 4.4);
    table.castShadow = true;
    this.scene.add(table);

    // Overhead Arena Light Truss beams (visible in 2K / Courtside angles)
    const trussMat = new THREE.MeshBasicMaterial({ color: '#fff9ec' });
    for (let x = -34; x <= 34; x += 17) {
      for (const z of [-24, 24]) {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.45, 1.4), trussMat);
        lamp.position.set(x, 38, z);
        this.scene.add(lamp);
      }
    }
  }

  buildBenches() {
    const benchMat = new THREE.MeshStandardMaterial({ color: '#181e2a', roughness: 0.7 });
    const homeCol = new THREE.Color(this.homeTeam?.primary || '#176B44');
    const awayCol = new THREE.Color(this.awayTeam?.primary || '#1E4E8C');

    // Home bench (left side of scorer table) & Away bench (right side)
    [
      { xCenter: -24, col: homeCol },
      { xCenter: 24, col: awayCol },
    ].forEach(({ xCenter, col }) => {
      const chairRow = new THREE.Mesh(new THREE.BoxGeometry(22, 1.5, 2.1), benchMat);
      chairRow.position.set(xCenter, 0.75, -HALF_W - 4.8);
      this.scene.add(chairRow);

      // 7 seated bench players / coaches in team warmups
      const torsoMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.65 });
      const headMat = new THREE.MeshStandardMaterial({ color: '#b57b52', roughness: 0.7 });
      for (let i = 0; i < 7; i++) {
        const bx = xCenter - 9 + i * 3;
        const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 1.9, 8), torsoMat);
        torso.position.set(bx, 2.3, -HALF_W - 4.7);
        this.scene.add(torso);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 8), headMat);
        head.position.set(bx, 3.65, -HALF_W - 4.7);
        this.scene.add(head);
      }
    });
  }

  buildCrowd() {
    // Tiered dark arena lower bowl risers
    const riserMat = new THREE.MeshStandardMaterial({ color: '#111622', roughness: 0.92 });
    const tiers = 7;

    // Far sideline stands + both baseline stands + near stands (visible when camera rotates)
    for (let t = 0; t < tiers; t++) {
      const y = 2.6 + t * 2.15;
      const d = 9.5 + t * 3.1;

      const farStand = new THREE.Mesh(new THREE.BoxGeometry(126 + t * 6, 2.1, 3.2), riserMat);
      farStand.position.set(0, y, -HALF_W - d);
      this.scene.add(farStand);

      const nearStand = new THREE.Mesh(new THREE.BoxGeometry(126 + t * 6, 2.1, 3.2), riserMat);
      nearStand.position.set(0, y, HALF_W + d + 2);
      this.scene.add(nearStand);

      const leftStand = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.1, 66 + t * 5), riserMat);
      leftStand.position.set(-HALF_L - 12 - t * 3.1, y, 0);
      this.scene.add(leftStand);

      const rightStand = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.1, 66 + t * 5), riserMat);
      rightStand.position.set(HALF_L + 12 + t * 3.1, y, 0);
      this.scene.add(rightStand);
    }

    // Build instanced spectators across ALL 4 arena bowl sides (2 draw calls total!)
    const seats = [];
    for (let t = 0; t < tiers; t++) {
      const y = 4.3 + t * 2.15;
      const d = 9.3 + t * 3.1;
      // Far sideline + Near sideline seats (visible in 2K Cam!)
      for (let x = -58; x <= 58; x += 2.35) {
        const jx = ((t % 2) * 0.65) + Math.sin(x * 1.3 + t) * 0.18;
        seats.push({ x: x + jx, y, z: -HALF_W - d, phase: (x * 0.37 + t) });
        seats.push({ x: x - jx, y, z: HALF_W + d + 2, phase: (x * 0.41 - t) });
      }
      // Left & right baseline seats
      for (let z = -30; z <= 30; z += 2.4) {
        const jz = Math.cos(z * 1.1 + t) * 0.16;
        seats.push({ x: -HALF_L - 11.8 - t * 3.1, y, z: z + jz, phase: z * 0.4 + t });
        seats.push({ x: HALF_L + 11.8 + t * 3.1, y, z: z - jz, phase: z * 0.4 - t });
      }
    }

    const bodyGeo = new THREE.CylinderGeometry(0.42, 0.48, 1.5, 6);
    const headGeo = new THREE.SphereGeometry(0.34, 6, 6);
    const bodyMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
    const headMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });

    const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, seats.length);
    const heads = new THREE.InstancedMesh(headGeo, headMat, seats.length);

    const palette = this.theme.crowdColors || ['#1e4e8c', '#e8c56c', '#ffffff', '#222834'];
    const skins = ['#f1c4a0', '#d89d72', '#a86a42', '#703d22', '#4c2916'];
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    seats.forEach((s, idx) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.scale.set(1, 0.92 + ((idx * 17) % 10) * 0.02, 1);
      dummy.updateMatrix();
      bodies.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(s.x, s.y + 1.05, s.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      heads.setMatrixAt(idx, dummy.matrix);

      const shirtHex = (idx % 5 === 0) ? '#252b38' : palette[(idx * 7) % palette.length];
      col.set(shirtHex);
      bodies.setColorAt(idx, col);
      col.set(skins[(idx * 13) % skins.length]);
      heads.setColorAt(idx, col);
    });

    bodies.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
    if (heads.instanceColor) heads.instanceColor.needsUpdate = true;

    this.scene.add(bodies);
    this.scene.add(heads);
    this.crowdData = { bodies, heads, seats, dummy };
  }

  buildHoop(isLeft) {
    const group = new THREE.Group();
    const dir = isLeft ? 1 : -1; // +1 faces right (into court), -1 faces left
    const rimPos = w2t(isLeft ? 5.25 : 88.75, 25, 10);
    const boardX = rimPos.x - dir * 1.25;
    const baseX = rimPos.x - dir * 6.8;

    const padMat = new THREE.MeshStandardMaterial({
      color: this.homeTeam?.primary || '#1c3a6e',
      roughness: 0.55,
      metalness: 0.12,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#181c24',
      roughness: 0.35,
      metalness: 0.72,
    });

    // Heavy padded floor base + upright stanchion
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 3.6), padMat);
    base.position.set(baseX - dir * 1.2, 1.1, 0);
    base.castShadow = true;
    group.add(base);

    const post = new THREE.Mesh(new THREE.BoxGeometry(1.15, 11.4, 1.15), padMat);
    post.position.set(baseX, 5.7, 0);
    post.castShadow = true;
    group.add(post);

    // Overhead horizontal boom arm extending to backboard
    const boomLen = Math.abs(boardX - baseX);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(boomLen, 0.75, 0.75), steelMat);
    boom.position.set((baseX + boardX) / 2, 11.2, 0);
    group.add(boom);

    // Diagonal brace
    const brace = new THREE.Mesh(new THREE.BoxGeometry(boomLen * 0.9, 0.32, 0.32), steelMat);
    brace.position.set((baseX + boardX) / 2, 9.6, 0);
    brace.rotation.z = dir * 0.38;
    group.add(brace);

    // Transparent 3D Glass Backboard (6ft wide x 3.5ft tall)
    const glassTex = createGlassBackboardTexture(this.homeTeam?.primary);
    const glassMat = new THREE.MeshStandardMaterial({
      map: glassTex,
      transparent: true,
      opacity: 0.84,
      roughness: 0.12,
      metalness: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const backboard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.6, 6.0), glassMat);
    backboard.position.set(boardX, 11.3, 0);
    group.add(backboard);

    // Live 3D Shot Clock Display Box mounted on top of backboard
    const scCanvas = document.createElement('canvas');
    scCanvas.width = 256;
    scCanvas.height = 128;
    const scTex = new THREE.CanvasTexture(scCanvas);
    scTex.colorSpace = THREE.SRGBColorSpace;
    const scFaceMat = new THREE.MeshBasicMaterial({ map: scTex });
    const scCaseMat = new THREE.MeshStandardMaterial({ color: '#11141b', roughness: 0.5 });
    const scMats = [
      scFaceMat, // +X
      scFaceMat, // -X
      scCaseMat,
      scCaseMat,
      scFaceMat, // +Z
      scFaceMat, // -Z
    ];
    const shotClockBox = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.35, 2.55), scMats);
    shotClockBox.position.set(boardX - dir * 0.35, 14.0, 0);
    group.add(shotClockBox);

    // Support pole for shot clock
    const scPole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.1, 8), steelMat);
    scPole.position.set(boardX - dir * 0.35, 13.15, 0);
    group.add(scPole);

    // Orange Steel Breakaway Rim (exact 0.75ft radius at height 10ft)
    const rimMat = new THREE.MeshStandardMaterial({
      color: '#f2571d',
      roughness: 0.32,
      metalness: 0.65,
    });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.075, 10, 28), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(rimPos.x, rimPos.y, rimPos.z);
    group.add(rim);

    // Bracket attaching rim to backboard
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.25, 0.55), rimMat);
    bracket.position.set(boardX + dir * 0.32, 10.0, 0);
    group.add(bracket);

    // 3D Net Group (sways smoothly on makes via netWave)
    const netGroup = new THREE.Group();
    netGroup.position.set(rimPos.x, rimPos.y - 0.05, rimPos.z);
    const netMat = new THREE.MeshStandardMaterial({
      color: '#f4f6fa',
      roughness: 0.75,
      wireframe: true,
      transparent: true,
      opacity: 0.88,
    });
    const netMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.42, 1.45, 12, 4, true), netMat);
    netMesh.position.y = -0.74;
    netGroup.add(netMesh);
    group.add(netGroup);

    this.scene.add(group);
    return { group, netGroup, scCanvas, scTex };
  }

  updateShotClockDisplay(shotClockVal, gameClockSec) {
    const sc = Math.max(0, Number(shotClockVal ?? 24));
    const scStr = sc < 5 ? sc.toFixed(1) : String(Math.ceil(sc));
    const mins = Math.floor(Math.max(0, gameClockSec || 0) / 60);
    const secs = Math.floor(Math.max(0, gameClockSec || 0) % 60);
    const gcStr = `${mins}:${String(secs).padStart(2, '0')}`;
    const key = `${scStr}|${gcStr}`;
    if (key === this.lastShotClockStr) return;
    this.lastShotClockStr = key;

    [this.hoopLeft, this.hoopRight].forEach((hoop) => {
      const ctx = hoop.scCanvas.getContext('2d');
      ctx.fillStyle = '#090b10';
      ctx.fillRect(0, 0, 256, 128);
      ctx.strokeStyle = sc <= 5 ? '#ef4444' : '#334155';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, 248, 120);

      // Game clock top strip (amber)
      ctx.fillStyle = '#fbbf24';
      ctx.font = '800 32px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(gcStr, 128, 34);

      // Shot clock bottom digits (bright red LED)
      ctx.fillStyle = sc <= 5 ? '#ff3b30' : '#ff5533';
      ctx.font = '900 62px monospace';
      ctx.fillText(scStr, 128, 88);
      hoop.scTex.needsUpdate = true;
    });
  }

  buildBall() {
    const tex = createBasketballTexture();
    const ballGeo = new THREE.SphereGeometry(0.44, 22, 18);
    const ballMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.56,
      metalness: 0.05,
    });
    this.ballMesh = new THREE.Mesh(ballGeo, ballMat);
    this.ballMesh.castShadow = true;
    this.scene.add(this.ballMesh);

    // Contact shadow circle directly beneath ball
    const shGeo = new THREE.CircleGeometry(0.55, 18);
    const shMat = new THREE.MeshBasicMaterial({
      color: '#000000',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.ballShadow = new THREE.Mesh(shGeo, shMat);
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.y = 0.04;
    this.scene.add(this.ballShadow);
  }

  buildScreenMarker() {
    const geo = new THREE.RingGeometry(1.7, 2.25, 28);
    const mat = new THREE.MeshBasicMaterial({
      color: '#e5a343',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.screenRing = new THREE.Mesh(geo, mat);
    this.screenRing.rotation.x = -Math.PI / 2;
    this.screenRing.position.y = 0.06;
    this.screenRing.visible = false;
    this.scene.add(this.screenRing);
  }

  buildReferees() {
    const shirtTex = createRefShirtTexture();
    const shirtMat = new THREE.MeshStandardMaterial({ map: shirtTex, roughness: 0.7 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.75 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#111318', roughness: 0.55 });
    const skinTones = ['#d9a078', '#8d5333', '#eab994'];

    for (let i = 0; i < 3; i++) {
      const root = new THREE.Group();
      const skinMat = new THREE.MeshStandardMaterial({ color: skinTones[i % skinTones.length], roughness: 0.7 });

      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.42, 1.95, 10), shirtMat);
      torso.position.y = 3.85;
      torso.castShadow = true;
      root.add(torso);

      const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.47, 10, 8), shirtMat);
      shoulderCap.scale.set(1.15, 0.45, 0.95);
      shoulderCap.position.y = 4.78;
      root.add(shoulderCap);

      const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.42, 0.55, 10), pantsMat);
      pelvis.position.y = 2.68;
      root.add(pelvis);

      const makeRefLeg = (sideSign) => {
        const hip = new THREE.Group();
        hip.position.set(sideSign * 0.21, 2.55, 0);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 2.35, 8), pantsMat);
        leg.position.y = -1.18;
        leg.castShadow = true;
        hip.add(leg);
        const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.56), shoeMat);
        shoe.position.set(0, -2.42, 0.12);
        hip.add(shoe);
        root.add(hip);
        return hip;
      };
      const leftLeg = makeRefLeg(1);
      const rightLeg = makeRefLeg(-1);

      const makeRefArm = (sideSign) => {
        const sh = new THREE.Group();
        sh.position.set(sideSign * 0.58, 4.65, 0);
        const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.55, 8), shirtMat);
        sleeve.position.y = -0.25;
        sh.add(sleeve);
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.10, 1.35, 8), skinMat);
        arm.position.y = -1.1;
        sh.add(arm);
        root.add(sh);
        return sh;
      };
      const leftArm = makeRefArm(1);
      const rightArm = makeRefArm(-1);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.39, 12, 10), skinMat);
      head.position.y = 5.38;
      head.castShadow = true;
      root.add(head);

      this.scene.add(root);
      this.refRigs.push({ root, leftLeg, rightLeg, leftArm, rightArm, x: 47, y: 2, phase: i * 2 });
    }
  }

  createPlayerRig(e) {
    const app = e.appearance || getPlayerAppearance(e.player || {});
    const isHome = e.side === 'home';
    const team = isHome ? this.homeTeam : this.awayTeam;
    const primary = team?.primary || e.teamColor || '#1e4e8c';
    const secondary = team?.secondary || e.accentColor || '#e8c56c';

    // Authentic NBA home white vs away team color contrast
    const jerseyBg = isHome ? '#f4f5f8' : primary;
    const jerseyTrim = isHome ? primary : secondary;
    const jerseyText = isHome ? primary : '#ffffff';

    const heightFt = clamp((e.player?.heightIn || 78) / 12, 5.8, 7.5);
    const hScale = heightFt / 6.5; // normalized around 6'6"
    const wScale = clamp(1 + (app.buildRatio || 0) * 0.28, 0.82, 1.24);
    const wingScale = clamp((e.player?.wingspanIn || (e.player?.heightIn || 78) + 3) / 81, 0.88, 1.24);

    const root = new THREE.Group();
    const body = new THREE.Group();
    body.scale.set(wScale, hScale, wScale);
    root.add(body);

    const skinMat = new THREE.MeshStandardMaterial({ color: app.skinTone || '#c68655', roughness: 0.65 });
    const hairMat = new THREE.MeshStandardMaterial({ color: app.hairColor || '#171311', roughness: 0.85 });
    const jerseyTex = createJerseyTexture(jerseyBg, jerseyTrim, jerseyText, e.jersey ?? e.player?.jersey, team?.abbr);
    const jerseyMat = new THREE.MeshStandardMaterial({ map: jerseyTex, roughness: 0.62 });
    const shortsMat = new THREE.MeshStandardMaterial({ color: jerseyBg, roughness: 0.65 });
    const trimMat = new THREE.MeshStandardMaterial({ color: jerseyTrim, roughness: 0.55 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: isHome ? '#e8ecf2' : '#161a22', roughness: 0.72 });

    const shoeMap = { team: primary, white: '#f2f4f8', black: '#181b22', gold: '#e5a343', red: '#d64541' };
    const shoeMat = new THREE.MeshStandardMaterial({ color: shoeMap[app.shoeColor] || '#f2f4f8', roughness: 0.48 });

    // Torso (jersey) + smooth rounded anatomical shoulder yoke (no flat cylinder top!)
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.48, 2.02, 16, 1, true), jerseyMat);
    torso.position.y = 4.12;
    torso.castShadow = true;
    // Rotate cylinder so front (u=0.25) faces +Z
    torso.rotation.y = -Math.PI / 2;
    body.add(torso);

    const shoulderYoke = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10), shortsMat);
    shoulderYoke.scale.set(1.16, 0.46, 0.96);
    shoulderYoke.position.y = 5.05;
    shoulderYoke.castShadow = true;
    body.add(shoulderYoke);

    const collarSkin = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), skinMat);
    collarSkin.scale.set(1.1, 0.42, 1.0);
    collarSkin.position.y = 5.22;
    body.add(collarSkin);

    // Shorts pelvis + rounded hip cap so legs never detach during sprints
    const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.53, 1.08, 14), shortsMat);
    shorts.position.y = 2.66;
    shorts.castShadow = true;
    body.add(shorts);

    const pelvisCap = new THREE.Mesh(new THREE.SphereGeometry(0.51, 12, 8), shortsMat);
    pelvisCap.scale.set(1.0, 0.65, 1.0);
    pelvisCap.position.y = 2.22;
    body.add(pelvisCap);

    const waistband = new THREE.Mesh(new THREE.CylinderGeometry(0.51, 0.51, 0.16, 14), trimMat);
    waistband.position.y = 3.12;
    body.add(waistband);

    // True 2-Segment Articulated Legs (Hip -> Thigh -> Knee -> Shin + Sneaker)
    // Facing +Z with +Y up -> anatomical LEFT is +X, anatomical RIGHT is -X!
    const makeLeg = (sideSign) => {
      const hip = new THREE.Group();
      hip.position.set(sideSign * 0.24, 2.38, 0);
      const legMat = app.legSleeve === 'both' ? sleeveMat : skinMat;

      // Upper thigh (shorts leg)
      const thighLen = 1.12;
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, thighLen, 10), shortsMat);
      upper.position.y = -thighLen * 0.5;
      hip.add(upper);

      // Articulated Knee pivot
      const knee = new THREE.Group();
      knee.position.set(0, -thighLen, 0);
      const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.155, 8, 8), legMat);
      knee.add(kneeCap);

      // Lower shin + calf
      const shinLen = 1.14;
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.115, shinLen, 10), legMat);
      lower.position.y = -shinLen * 0.5;
      lower.castShadow = true;
      knee.add(lower);

      // Basketball sneaker
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.25, 0.68), shoeMat);
      shoe.position.set(0, -shinLen - 0.04, 0.15);
      shoe.castShadow = true;
      knee.add(shoe);

      hip.add(knee);
      hip.knee = knee;
      body.add(hip);
      return hip;
    };
    const leftLeg = makeLeg(1);
    const rightLeg = makeLeg(-1);

    // Articulated Arms (scaled by wingspan!) with rounded deltoid shoulder joints
    // Facing +Z with +Y up -> anatomical LEFT arm is at +X, anatomical RIGHT arm is at -X!
    const makeArm = (sideSign, hasSleeve) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(sideSign * 0.66, 4.98, 0);
      const armMat = hasSleeve ? sleeveMat : skinMat;
      const upperLen = 1.05 * wingScale;
      const lowerLen = 1.0 * wingScale;

      const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), skinMat);
      shoulder.add(deltoid);

      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, upperLen, 10), skinMat);
      upper.position.y = -upperLen * 0.5;
      upper.castShadow = true;
      shoulder.add(upper);

      const elbow = new THREE.Group();
      elbow.position.y = -upperLen;
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.10, lowerLen, 8), armMat);
      lower.position.y = -lowerLen * 0.5;
      elbow.add(lower);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.13, 7, 7), skinMat);
      hand.position.y = -lowerLen;
      elbow.add(hand);

      shoulder.add(elbow);
      body.add(shoulder);
      return { shoulder, elbow };
    };
    const leftArm = makeArm(1, app.armSleeve === 'left' || app.armSleeve === 'both');
    const rightArm = makeArm(-1, app.armSleeve === 'right' || app.armSleeve === 'both');

    // Head + Hair + Facial Hair + Headband
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 5.65, 0);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.42, 8), skinMat);
    neck.position.y = -0.36;
    headGroup.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.43, 14, 12), skinMat);
    head.scale.set(0.95, 1.08, 0.98);
    head.castShadow = true;
    headGroup.add(head);

    // Hair meshes
    if (app.hairStyle === 'fro') {
      const fro = new THREE.Mesh(new THREE.SphereGeometry(0.54, 12, 10), hairMat);
      fro.position.set(0, 0.18, -0.05);
      headGroup.add(fro);
    } else if (app.hairStyle === 'dreads' || app.hairStyle === 'braids') {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
      cap.position.y = 0.04;
      headGroup.add(cap);
      for (let i = -2; i <= 2; i++) {
        const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.55, 6), hairMat);
        strand.position.set(i * 0.14, -0.1, -0.36);
        strand.rotation.x = 0.25;
        headGroup.add(strand);
      }
    } else if (app.hairStyle === 'mohawk') {
      const hawk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.72), hairMat);
      hawk.position.set(0, 0.42, -0.04);
      headGroup.add(hawk);
    } else if (app.hairStyle !== 'bald') {
      const topH = app.hairStyle === 'curly' || app.hairStyle === 'wavy' ? 0.47 : 0.44;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(topH, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
      cap.position.set(0, app.hairStyle === 'buzz' ? 0.03 : 0.08, -0.02);
      headGroup.add(cap);
    }

    // Facial hair
    if (app.facialHair === 'full_beard' || app.facialHair === 'bushy_beard') {
      const beard = new THREE.Mesh(
        new THREE.SphereGeometry(app.facialHair === 'bushy_beard' ? 0.44 : 0.38, 10, 8),
        hairMat
      );
      beard.scale.set(0.95, 0.75, 0.85);
      beard.position.set(0, -0.22, 0.16);
      headGroup.add(beard);
    } else if (app.facialHair === 'goatee') {
      const gt = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), hairMat);
      gt.position.set(0, -0.26, 0.34);
      headGroup.add(gt);
    }

    // Headband
    if (app.headband) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.065, 8, 18), trimMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.15;
      headGroup.add(band);
    }

    body.add(headGroup);

    // Ground selection / hot-streak / controlled rings
    const ctrlRing = new THREE.Mesh(
      new THREE.RingGeometry(1.15, 1.48, 28),
      new THREE.MeshBasicMaterial({ color: '#f5b841', side: THREE.DoubleSide, transparent: true, opacity: 0.92, depthWrite: false })
    );
    ctrlRing.rotation.x = -Math.PI / 2;
    ctrlRing.position.y = 0.06;
    ctrlRing.visible = false;
    root.add(ctrlRing);

    const hotRing = new THREE.Mesh(
      new THREE.RingGeometry(1.52, 1.82, 28),
      new THREE.MeshBasicMaterial({ color: '#f97316', side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false })
    );
    hotRing.rotation.x = -Math.PI / 2;
    hotRing.position.y = 0.05;
    hotRing.visible = false;
    root.add(hotRing);

    // Subtle team identity ring beneath every active player
    const baseRing = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.05, 24),
      new THREE.MeshBasicMaterial({
        color: isHome ? '#ffffff' : primary,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = 0.04;
    root.add(baseRing);

    this.scene.add(root);
    return {
      root,
      body,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      headGroup,
      ctrlRing,
      hotRing,
      jerseyTex,
      heightFt,
    };
  }

  syncPlayers(engine) {
    const activeIds = new Set();
    for (const e of engine.entities) {
      activeIds.add(e.id);
      let rig = this.playerMeshes.get(e.id);
      if (!rig) {
        rig = this.createPlayerRig(e);
        this.playerMeshes.set(e.id, rig);
      }

      const pos = w2t(e.x, e.y, e.z);
      rig.root.position.set(pos.x, pos.y, pos.z);

      // CourtEngine facing: angle in world (x, y) where 0 = +X, PI/2 = +Y (+Z in Three.js)
      // Our player torso faces +Z in local space -> yaw = Math.PI/2 - e.facing
      const baseYaw = Math.PI / 2 - (e.facing || 0);

      // Cleanly reset all procedural joint transforms each frame so no pose leaks between moves
      rig.body.position.set(0, 0, 0);
      rig.body.rotation.order = 'YXZ';
      rig.body.rotation.set(0, baseYaw, 0);
      rig.headGroup.rotation.set(0, 0, 0);
      rig.leftLeg.rotation.set(0, 0, 0);
      rig.rightLeg.rotation.set(0, 0, 0);
      if (rig.leftLeg.knee) rig.leftLeg.knee.rotation.set(0, 0, 0);
      if (rig.rightLeg.knee) rig.rightLeg.knee.rotation.set(0, 0, 0);
      rig.leftArm.shoulder.rotation.set(0, 0, 0);
      rig.leftArm.elbow.rotation.set(0, 0, 0);
      rig.rightArm.shoulder.rotation.set(0, 0, 0);
      rig.rightArm.elbow.rotation.set(0, 0, 0);

      // Ground rings stay glued to hardwood floor even when player jumps!
      rig.ctrlRing.position.y = -pos.y + 0.07;
      rig.hotRing.position.y = -pos.y + 0.055;
      rig.ctrlRing.visible = engine.userSide !== 'spectate' && e.id === engine.controlledId;
      const line = engine.session?.box?.[e.side]?.[e.id];
      rig.hotRing.visible = (line?.hotStreak ?? 0) >= 3;

      // Procedural limb animations
      const nowSec = performance.now() * 0.001;
      const spd = Math.hypot(e.vx || 0, e.vy || 0);
      const runPhase = e.runPhase || 0;
      const runSwing = spd > 1.1 ? Math.sin(runPhase) * Math.min(0.62, spd * 0.040) : 0;
      const hasBall = engine.ball?.state === 'held' && engine.ball?.holderId === e.id;
      const anim = e.anim && e.anim.duration > 0 ? e.anim : null;
      const animType = anim?.type || null;
      const isShotRelease = animType === 'jumper' || animType === 'floater' || animType === 'post_hook' || animType === 'fadeaway';
      const isShooting = (hasBall && engine.shotMeter?.active) || isShotRelease;
      const isDunk = animType === 'dunk' || animType === 'layup' || animType === 'reverse_layup';
      const isPass = animType === 'pass';
      const isBlock = animType === 'block';
      const isSteal = animType === 'steal';
      const isJump = e.z > 0.35;
      const isOffense = e.side === engine.possession;

      // Subtle living athletic rhythm bounce when ready on the floor (eliminates frozen statue look!)
      const readyBounce = !isJump && spd <= 1.2 ? Math.sin(nowSec * 4.2 + (e.slot || 0) * 1.7) * 0.035 : 0;

      // Articulated Bent-Knee Athletic Base Posture & Running Stride
      if (isJump) {
        const takeoff = e.activeTakeoffLeg || 'left';
        rig.body.rotation.x = isDunk ? 0.22 : -0.04;
        if (isDunk) {
          if (takeoff === 'left') {
            rig.leftLeg.rotation.x = 0.22;
            if (rig.leftLeg.knee) rig.leftLeg.knee.rotation.x = 0.28;
            rig.rightLeg.rotation.x = -0.82;
            if (rig.rightLeg.knee) rig.rightLeg.knee.rotation.x = 1.12;
          } else if (takeoff === 'right') {
            rig.rightLeg.rotation.x = 0.22;
            if (rig.rightLeg.knee) rig.rightLeg.knee.rotation.x = 0.28;
            rig.leftLeg.rotation.x = -0.82;
            if (rig.leftLeg.knee) rig.leftLeg.knee.rotation.x = 1.12;
          } else {
            rig.leftLeg.rotation.x = -0.35;
            rig.rightLeg.rotation.x = -0.35;
            if (rig.leftLeg.knee) rig.leftLeg.knee.rotation.x = 0.68;
            if (rig.rightLeg.knee) rig.rightLeg.knee.rotation.x = 0.68;
          }
        } else {
          // Clean athletic vertical jump-shot / contest legs with natural slight knee tuck
          rig.leftLeg.rotation.x = -0.16;
          rig.rightLeg.rotation.x = -0.22;
          if (rig.leftLeg.knee) rig.leftLeg.knee.rotation.x = 0.34;
          if (rig.rightLeg.knee) rig.rightLeg.knee.rotation.x = 0.40;
        }
      } else if (e.isDefStance) {
        // Real NBA low bent-knee defensive slide stance!
        const slidePulse = spd > 1.2 ? Math.sin(runPhase * 1.1) * 0.14 : 0;
        rig.body.position.y = -0.32 + readyBounce;
        rig.body.rotation.x = 0.22;
        rig.leftLeg.rotation.x = -0.56 + slidePulse;
        rig.leftLeg.rotation.z = 0.20;
        if (rig.leftLeg.knee) rig.leftLeg.knee.rotation.x = 0.96;
        rig.rightLeg.rotation.x = -0.56 - slidePulse;
        rig.rightLeg.rotation.z = -0.20;
        if (rig.rightLeg.knee) rig.rightLeg.knee.rotation.x = 0.96;
      } else if (e.isPosting) {
        // Wide low post-seal base!
        rig.body.position.y = -0.35;
        rig.body.rotation.x = 0.25;
        rig.leftLeg.rotation.x = -0.60;
        rig.leftLeg.rotation.z = 0.24;
        if (rig.leftLeg.knee) rig.leftLeg.knee.rotation.x = 1.02;
        rig.rightLeg.rotation.x = -0.60;
        rig.rightLeg.rotation.z = -0.24;
        if (rig.rightLeg.knee) rig.rightLeg.knee.rotation.x = 1.02;
      } else if (spd > 1.2) {
        // Compact, natural NBA running stride (controlled knee lift & heel recovery, never splits!)
        const strideBob = Math.abs(Math.cos(runPhase)) * 0.09;
        rig.body.position.y = -0.11 + strideBob;
        rig.body.rotation.x = clamp(0.10 + spd * 0.008, 0.12, 0.22);
        const legSwing = runSwing * 0.72;
        rig.leftLeg.rotation.x = -0.14 + legSwing;
        rig.rightLeg.rotation.x = -0.14 - legSwing;
        if (rig.leftLeg.knee) rig.leftLeg.knee.rotation.x = 0.26 + Math.max(0, legSwing) * 0.72;
        if (rig.rightLeg.knee) rig.rightLeg.knee.rotation.x = 0.26 + Math.max(0, -legSwing) * 0.72;
      } else {
        // Living bent-knee athletic ready stance (NEVER ramrod-straight peg legs!)
        rig.body.position.y = -0.14 + readyBounce;
        rig.body.rotation.x = 0.10;
        rig.leftLeg.rotation.x = -0.30;
        rig.leftLeg.rotation.z = 0.10;
        if (rig.leftLeg.knee) rig.leftLeg.knee.rotation.x = 0.56;
        rig.rightLeg.rotation.x = -0.30;
        rig.rightLeg.rotation.z = -0.10;
        if (rig.rightLeg.knee) rig.rightLeg.knee.rotation.x = 0.56;
      }

      // Full-body move choreography helper:
      // In local 3D space (facing +Z, +Y up): left = +X (+1), right = -X (-1).
      // For arm on side sX: shoulder.x < 0 swings forward/up; shoulder.y = -sX*(+) swings forward arm ACROSS midline;
      // shoulder.z = +sX*(+) abducts hanging arm outward; body.rotation.z = -sX*(+) leans torso toward sX.
      const isFullBodyMove = Boolean(
        anim && !isShooting && !isDunk && !isBlock && !isSteal && !isPass && (
          animType === 'crossover' || animType === 'between_legs' || animType === 'behind_back'
          || animType === 'spin' || animType === 'in_and_out' || animType === 'hesitation'
          || animType === 'shammgod' || animType === 'snatch_back' || animType === 'stutter_step'
          || animType === 'pump_fake' || animType === 'pivot_drag'
          || animType === 'shoulder_drive' || animType === 'shoulder_post' || animType === 'bump'
        )
      );

      if (isShooting || isDunk) {
        const shootLeft = e.activeShootHand === 'left';
        const shotT = anim ? clamp(1 - anim.timer / anim.duration, 0, 1) : 0.45;
        const follow = isShotRelease ? Math.min(1, shotT * 2.2) : 0.35;
        if (shootLeft) {
          rig.leftArm.shoulder.rotation.x = -2.42 - follow * 0.46;
          rig.leftArm.shoulder.rotation.z = -0.10;
          rig.leftArm.elbow.rotation.x = -0.62 + follow * 0.50;
          rig.rightArm.shoulder.rotation.x = -2.08 - follow * 0.18;
          rig.rightArm.shoulder.rotation.z = 0.22;
          rig.rightArm.elbow.rotation.x = -0.58;
        } else {
          rig.rightArm.shoulder.rotation.x = -2.42 - follow * 0.46;
          rig.rightArm.shoulder.rotation.z = 0.10;
          rig.rightArm.elbow.rotation.x = -0.62 + follow * 0.50;
          rig.leftArm.shoulder.rotation.x = -2.08 - follow * 0.18;
          rig.leftArm.shoulder.rotation.z = -0.22;
          rig.leftArm.elbow.rotation.x = -0.58;
        }
      } else if (isPass) {
        const pBell = Math.sin(clamp(1 - anim.timer / anim.duration, 0, 1) * Math.PI);
        rig.body.rotation.x = 0.22 * pBell + 0.10;
        rig.leftArm.shoulder.rotation.x = -0.75 - 0.85 * pBell;
        rig.leftArm.shoulder.rotation.z = -0.14 + 0.26 * pBell;
        rig.leftArm.elbow.rotation.x = -0.95 + 0.72 * pBell;
        rig.rightArm.shoulder.rotation.x = -0.75 - 0.85 * pBell;
        rig.rightArm.shoulder.rotation.z = 0.14 - 0.26 * pBell;
        rig.rightArm.elbow.rotation.x = -0.95 + 0.72 * pBell;
      } else if (isBlock) {
        const highLeft = e.activeContestHand === 'left';
        rig.leftArm.shoulder.rotation.x = highLeft ? -2.95 : -2.25;
        rig.leftArm.elbow.rotation.x = highLeft ? -0.12 : -0.45;
        rig.rightArm.shoulder.rotation.x = highLeft ? -2.25 : -2.95;
        rig.rightArm.elbow.rotation.x = highLeft ? -0.45 : -0.12;
      } else if (isSteal) {
        rig.rightArm.shoulder.rotation.x = -1.45;
        rig.rightArm.shoulder.rotation.y = 0.35;
        rig.rightArm.elbow.rotation.x = -0.25;
        rig.leftArm.shoulder.rotation.x = -0.75;
        rig.leftArm.elbow.rotation.x = -0.95;
        rig.leftArm.shoulder.rotation.z = 0.24;
      } else if (isFullBodyMove) {
        const t = clamp(1 - anim.timer / anim.duration, 0, 1);
        const bell = Math.sin(t * Math.PI);
        const fromHand = anim.fromHand || e.dribbleHand || 'right';
        const toHand = anim.toHand || e.dribbleHand || (fromHand === 'left' ? 'right' : 'left');
        const fromX = fromHand === 'left' ? 1 : -1; // local +X = left, -X = right
        const toX = toHand === 'left' ? 1 : -1;
        const fromSign = fromHand === 'left' ? -1 : 1; // CourtEngine world sign (-1 left, +1 right)
        const fromArm = fromHand === 'left' ? rig.leftArm : rig.rightArm;
        const toArm = toHand === 'left' ? rig.leftArm : rig.rightArm;
        const otherHand = fromHand === 'left' ? 'right' : 'left';
        const otherX = -fromX;
        const otherArm = otherHand === 'left' ? rig.leftArm : rig.rightArm;
        const fromLeg = fromHand === 'left' ? rig.leftLeg : rig.rightLeg;
        const toLeg = fromHand === 'left' ? rig.rightLeg : rig.leftLeg;

        if (animType === 'crossover') {
          // Sharp low V-crossover: quick shoulder fake toward ball side, then explosive lean & cross-midline whip!
          rig.body.position.y = -0.64 * bell;
          rig.body.rotation.x = 0.36 * bell;
          const leanPhase = t < 0.36 ? Math.sin((t / 0.36) * Math.PI) * fromX : Math.sin(((t - 0.36) / 0.64) * Math.PI) * toX;
          rig.body.rotation.z = -leanPhase * 0.30;
          rig.body.rotation.y = baseYaw + (t < 0.4 ? -fromX * 0.22 * bell : toX * 0.20 * bell);
          rig.headGroup.rotation.y = leanPhase * 0.38;

          // Wide crossover lunge step
          fromLeg.rotation.x = 0.44 * bell;
          fromLeg.rotation.z = fromX * 0.26 * bell;
          toLeg.rotation.x = -0.62 * bell;
          toLeg.rotation.z = toX * 0.24 * bell;

          if (t < 0.50) {
            const p = t / 0.50;
            fromArm.shoulder.rotation.x = -0.78 - 0.38 * Math.sin(p * Math.PI);
            fromArm.shoulder.rotation.y = -fromX * (0.15 + 0.72 * p);
            fromArm.shoulder.rotation.z = -fromX * 0.22 * p;
            fromArm.elbow.rotation.x = -0.52 - 0.28 * p;
            toArm.shoulder.rotation.x = -0.82;
            toArm.shoulder.rotation.y = -toX * 0.42 * p;
            toArm.elbow.rotation.x = -0.85;
          } else {
            const p = (t - 0.50) / 0.50;
            toArm.shoulder.rotation.x = -1.02 + 0.35 * p;
            toArm.shoulder.rotation.y = -toX * (0.55 - 0.85 * p);
            toArm.shoulder.rotation.z = toX * 0.22 * p;
            toArm.elbow.rotation.x = -0.88 + 0.15 * p;
            fromArm.shoulder.rotation.x = -0.62;
            fromArm.shoulder.rotation.z = fromX * 0.45 * (1 - p * 0.4);
            fromArm.elbow.rotation.x = -0.92;
          }
        } else if (animType === 'between_legs') {
          // Authentic athletic NBA scissor-lunge stride: front leg steps forward, ball snaps right underneath the thigh!
          rig.body.position.y = -0.58 * bell;
          rig.body.rotation.x = 0.38 * bell;
          rig.body.rotation.y = baseYaw + fromX * 0.24 * bell;
          rig.body.rotation.z = -toX * 0.18 * bell;

          // Natural athletic forward-back scissor stride opening clear tunnel under front thigh
          toLeg.rotation.x = -0.72 * bell;
          toLeg.rotation.z = toX * 0.18 * bell;
          fromLeg.rotation.x = 0.62 * bell;
          fromLeg.rotation.z = fromX * 0.16 * bell;

          if (t < 0.48) {
            const p = t / 0.48;
            fromArm.shoulder.rotation.x = -0.55 - 0.22 * p;
            fromArm.shoulder.rotation.y = -fromX * 0.68 * p;
            fromArm.shoulder.rotation.z = -fromX * 0.48 * p;
            fromArm.elbow.rotation.x = -0.35;
            toArm.shoulder.rotation.x = -0.38;
            toArm.shoulder.rotation.y = -toX * 0.35 * p;
            toArm.shoulder.rotation.z = -toX * 0.25 * p;
            toArm.elbow.rotation.x = -0.75;
          } else {
            const p = (t - 0.48) / 0.52;
            toArm.shoulder.rotation.x = -0.58 - 0.22 * p;
            toArm.shoulder.rotation.y = -toX * (0.48 - 0.72 * p);
            toArm.shoulder.rotation.z = toX * (-0.32 + 0.58 * p);
            toArm.elbow.rotation.x = -0.85;
            fromArm.shoulder.rotation.x = -0.42;
            fromArm.shoulder.rotation.z = fromX * 0.38 * p;
            fromArm.elbow.rotation.x = -0.82;
          }
        } else if (animType === 'behind_back') {
          // Wrap-around behind the hips: torso counter-twists, fromArm whips BACK behind pelvis into toArm!
          rig.body.position.y = -0.52 * bell;
          rig.body.rotation.x = 0.28 * bell;
          rig.body.rotation.y = baseYaw - fromX * 0.46 * bell;
          rig.body.rotation.z = -toX * 0.24 * bell;
          rig.headGroup.rotation.y = fromX * 0.35 * bell;

          fromLeg.rotation.x = 0.50 * bell;
          fromLeg.rotation.z = fromX * 0.20 * bell;
          toLeg.rotation.x = -0.58 * bell;
          toLeg.rotation.z = toX * 0.24 * bell;

          if (t < 0.50) {
            const p = t / 0.50;
            // Swing fromArm strongly BACKWARD (+x) and across lower back (ry = +fromX, rz = -fromX)
            fromArm.shoulder.rotation.x = 0.96 * Math.sin(p * Math.PI * 0.5);
            fromArm.shoulder.rotation.y = fromX * 0.56 * p;
            fromArm.shoulder.rotation.z = -fromX * 0.36 * p;
            fromArm.elbow.rotation.x = -1.08 * p;
            // toArm reaches behind lower back to receive!
            toArm.shoulder.rotation.x = 0.68 * p;
            toArm.shoulder.rotation.y = toX * 0.48 * p;
            toArm.shoulder.rotation.z = -toX * 0.28 * p;
            toArm.elbow.rotation.x = -0.98 * p;
          } else {
            const p = (t - 0.50) / 0.50;
            // toArm whips forward from behind the back to the new front hip pocket!
            toArm.shoulder.rotation.x = 0.68 * (1 - p) - 0.78 * p;
            toArm.shoulder.rotation.y = toX * (0.48 * (1 - p) + 0.12 * p);
            toArm.shoulder.rotation.z = toX * (-0.28 * (1 - p) + 0.24 * p);
            toArm.elbow.rotation.x = -0.96;
            fromArm.shoulder.rotation.x = 0.82 * (1 - p) - 0.45 * p;
            fromArm.shoulder.rotation.z = fromX * 0.35 * p;
            fromArm.elbow.rotation.x = -0.72;
          }
        } else if (animType === 'spin') {
          // Full silky 360° body spin synced mathematically to updateBall()'s rotating pocket!
          // worldFacing(t) = e.facing + fromSign * t * 2π  ==>  body.rotation.y = baseYaw - fromSign * t * 2π
          rig.body.rotation.y = baseYaw - fromSign * t * Math.PI * 2;
          rig.body.position.y = -0.52 * bell;
          rig.body.rotation.x = 0.30 * bell;
          rig.body.rotation.z = fromX * 0.24 * bell;

          // Pivot foot plants while swing leg whips through the turn
          toLeg.rotation.x = -0.22 * bell;
          toLeg.rotation.z = toX * 0.20 * bell;
          fromLeg.rotation.x = 0.58 * Math.sin(t * Math.PI * 2);
          fromLeg.rotation.z = fromX * 0.24 * bell;

          if (t < 0.56) {
            // Cradle ball tucked tight in front of spinning torso
            fromArm.shoulder.rotation.x = -1.02;
            fromArm.shoulder.rotation.y = -fromX * 0.48;
            fromArm.elbow.rotation.x = -1.16;
            toArm.shoulder.rotation.x = -0.82;
            toArm.shoulder.rotation.z = toX * 0.36;
            toArm.elbow.rotation.x = -0.98;
          } else {
            const p = (t - 0.56) / 0.44;
            toArm.shoulder.rotation.x = -1.02 + 0.32 * p;
            toArm.shoulder.rotation.y = -toX * (0.42 - 0.52 * p);
            toArm.elbow.rotation.x = -1.05 + 0.22 * p;
            fromArm.shoulder.rotation.x = -0.58;
            fromArm.shoulder.rotation.z = fromX * 0.44;
            fromArm.elbow.rotation.x = -0.85;
          }
        } else if (animType === 'in_and_out') {
          // Convincing shoulder + head crossover fake, then violent snap back to the SAME outside hand!
          if (t < 0.46) {
            const p = Math.sin((t / 0.46) * Math.PI);
            rig.body.position.y = -0.48 * p;
            rig.body.rotation.x = 0.28 * p;
            rig.body.rotation.z = -otherX * 0.34 * p; // Drop shoulder hard toward off-hand!
            rig.body.rotation.y = baseYaw + otherX * 0.28 * p;
            rig.headGroup.rotation.y = otherX * 0.52 * p; // Head fake!
            toLeg.rotation.x = -0.52 * p;
            toLeg.rotation.z = otherX * 0.30 * p;
            fromLeg.rotation.x = 0.32 * p;

            fromArm.shoulder.rotation.x = -0.95;
            fromArm.shoulder.rotation.y = -fromX * 0.72 * p; // Carry ball across midline!
            fromArm.elbow.rotation.x = -0.76;
            otherArm.shoulder.rotation.x = -0.85;
            otherArm.shoulder.rotation.z = otherX * 0.42;
            otherArm.elbow.rotation.x = -0.88;
          } else {
            const p = Math.sin(((t - 0.46) / 0.54) * Math.PI);
            rig.body.position.y = -0.54 * p;
            rig.body.rotation.x = 0.34 * p;
            rig.body.rotation.z = -fromX * 0.28 * p; // Snap back & burst!
            rig.headGroup.rotation.y = fromX * 0.24 * p;
            fromLeg.rotation.x = -0.60 * p;
            fromLeg.rotation.z = fromX * 0.26 * p;
            toLeg.rotation.x = 0.46 * p;

            fromArm.shoulder.rotation.x = -0.78;
            fromArm.shoulder.rotation.y = fromX * 0.38 * p; // Whip back OUTSIDE!
            fromArm.shoulder.rotation.z = fromX * 0.28 * p;
            fromArm.elbow.rotation.x = -0.74;
            otherArm.shoulder.rotation.x = -0.62;
            otherArm.shoulder.rotation.z = otherX * 0.46;
            otherArm.elbow.rotation.x = -0.90;
          }
        } else if (animType === 'hesitation') {
          // Hard braking upright rise + rim-look shooting threat with guide hand hovering near ball!
          rig.body.position.y = 0.26 * bell;
          rig.body.rotation.x = -0.10 * bell;
          rig.headGroup.rotation.x = -0.24 * bell; // Look up at rim!

          fromLeg.rotation.x = -0.34 * bell;
          fromLeg.rotation.z = fromX * 0.22 * bell;
          toLeg.rotation.x = 0.24 * bell;
          toLeg.rotation.z = otherX * 0.22 * bell;

          // Ball floats high near ribs/chest; off-arm rises like a jumper guide hand!
          fromArm.shoulder.rotation.x = -0.65 - 0.82 * bell;
          fromArm.shoulder.rotation.y = -fromX * 0.14 * bell;
          fromArm.elbow.rotation.x = -1.08;
          otherArm.shoulder.rotation.x = -0.62 - 0.88 * bell;
          otherArm.shoulder.rotation.y = -otherX * 0.48 * bell;
          otherArm.elbow.rotation.x = -0.96;
        } else if (animType === 'shammgod') {
          // Signature 2-phase Shammgod: Phase 1 extends bait hand WAY forward; Phase 2 opposite arm whips it across!
          if (t < 0.48) {
            const p = t / 0.48;
            rig.body.position.y = -0.58 * p;
            rig.body.rotation.x = 0.44 * p;
            rig.body.rotation.z = -fromX * 0.24 * p;
            rig.body.rotation.y = baseYaw - fromX * 0.24 * p;
            rig.headGroup.rotation.y = fromX * 0.30 * p;

            fromLeg.rotation.x = -0.72 * p;
            fromLeg.rotation.z = fromX * 0.20 * p;
            toLeg.rotation.x = 0.56 * p;

            // Bait arm stretches ALL THE WAY FORWARD!
            fromArm.shoulder.rotation.x = -0.65 - 0.98 * p; // reaches -1.63 rad (full forward push!)
            fromArm.shoulder.rotation.y = fromX * 0.14 * p;
            fromArm.elbow.rotation.x = -0.72 + 0.54 * p;   // straightens forearm to push ball out!
            // Whip arm coils ready!
            toArm.shoulder.rotation.x = -0.82;
            toArm.shoulder.rotation.y = -toX * 0.35 * p;
            toArm.elbow.rotation.x = -1.12;
          } else {
            const p = (t - 0.48) / 0.52;
            const snapBell = Math.sin(p * Math.PI);
            rig.body.position.y = -0.58 * (1 - p * 0.5);
            rig.body.rotation.x = 0.40 * (1 - p * 0.4);
            rig.body.rotation.z = -toX * 0.38 * snapBell; // Violent lateral snap!
            rig.body.rotation.y = baseYaw + toX * 0.34 * snapBell;
            rig.headGroup.rotation.y = toX * 0.44 * snapBell;

            toLeg.rotation.x = -0.64 * snapBell;
            toLeg.rotation.z = toX * 0.32 * snapBell;
            fromLeg.rotation.x = 0.54 * snapBell;

            // Opposite arm shoots straight across front of body and WHIPS the ball back!
            toArm.shoulder.rotation.x = -1.52 + 0.72 * p;
            toArm.shoulder.rotation.y = -toX * (0.82 - 1.24 * p); // sweeps from across midline -> wide outside!
            toArm.elbow.rotation.x = -0.26 - 0.66 * p;
            // Original bait arm recoils up & back!
            fromArm.shoulder.rotation.x = -1.45 * (1 - p) - 0.48 * p;
            fromArm.shoulder.rotation.z = fromX * 0.52 * p;
            fromArm.elbow.rotation.x = -0.88;
          }
        } else if (animType === 'snatch_back') {
          // Explosive hop-back separation + hard snatch pull into squared jumper stance!
          const hop = t < 0.65 ? Math.sin((t / 0.65) * Math.PI) * 0.52 : -Math.sin(((t - 0.65) / 0.35) * Math.PI) * 0.36;
          rig.body.position.y = hop;
          rig.body.rotation.x = -0.24 * bell; // Lean back on the hop!
          rig.body.rotation.z = -fromX * 0.14 * bell;

          // Both legs kick forward slightly in air, then stick wide squared base on landing!
          const airKick = t < 0.62 ? Math.sin((t / 0.62) * Math.PI) : 0;
          const stickBase = t >= 0.55 ? 0.30 : 0.14;
          rig.leftLeg.rotation.x = -0.46 * airKick;
          rig.rightLeg.rotation.x = -0.46 * airKick;
          rig.leftLeg.rotation.z = stickBase;
          rig.rightLeg.rotation.z = -stickBase;

          // Ball hand slams low then yanks back tight to hip; off-hand flares for balance
          fromArm.shoulder.rotation.x = -1.18 * (1 - t) - 0.42 * t;
          fromArm.shoulder.rotation.z = fromX * 0.22;
          fromArm.elbow.rotation.x = -0.55 - 0.58 * t;
          otherArm.shoulder.rotation.x = -0.78 - 0.35 * bell;
          otherArm.shoulder.rotation.z = otherX * (0.58 * bell + 0.18);
          otherArm.elbow.rotation.x = -0.72;
        } else if (animType === 'stutter_step') {
          // High-frequency choppy pitter-patter steps + twitchy shoulder/head shimmy + rapid double-pound!
          rig.body.position.y = -0.46 * bell;
          rig.body.rotation.x = 0.26 * bell;
          const shimmy = Math.sin(t * Math.PI * 4) * bell;
          rig.body.rotation.z = shimmy * 0.26;
          rig.headGroup.rotation.y = -shimmy * 0.34;

          const chop = Math.sin(t * Math.PI * 6) * 0.60 * bell;
          rig.leftLeg.rotation.x = chop;
          rig.rightLeg.rotation.x = -chop;
          rig.leftLeg.rotation.z = 0.22 * bell;
          rig.rightLeg.rotation.z = -0.22 * bell;

          const dblPound = Math.sin(t * Math.PI * 4) * 0.38;
          fromArm.shoulder.rotation.x = -0.72 + dblPound;
          fromArm.shoulder.rotation.z = fromX * 0.16;
          fromArm.elbow.rotation.x = -0.88;
          otherArm.shoulder.rotation.x = -0.70 - dblPound * 0.35;
          otherArm.shoulder.rotation.z = otherX * 0.42;
          otherArm.elbow.rotation.x = -0.94;
        } else if (animType === 'pump_fake') {
          // Crisp two-hand shot fake up to shooting pocket and right back down!
          rig.body.position.y = 0.30 * bell;
          rig.body.rotation.x = -0.08 * bell;
          rig.headGroup.rotation.x = -0.22 * bell;
          const shootLeft = e.activeShootHand === 'left';
          if (shootLeft) {
            rig.leftArm.shoulder.rotation.x = -0.88 - 1.58 * bell;
            rig.leftArm.shoulder.rotation.z = -0.14 * bell;
            rig.leftArm.elbow.rotation.x = -0.92 + 0.45 * bell;
            rig.rightArm.shoulder.rotation.x = -0.88 - 1.25 * bell;
            rig.rightArm.shoulder.rotation.z = 0.24 * bell;
            rig.rightArm.elbow.rotation.x = -0.96 + 0.36 * bell;
          } else {
            rig.rightArm.shoulder.rotation.x = -0.88 - 1.58 * bell;
            rig.rightArm.shoulder.rotation.z = 0.14 * bell;
            rig.rightArm.elbow.rotation.x = -0.92 + 0.45 * bell;
            rig.leftArm.shoulder.rotation.x = -0.88 - 1.25 * bell;
            rig.leftArm.shoulder.rotation.z = -0.24 * bell;
            rig.leftArm.elbow.rotation.x = -0.96 + 0.36 * bell;
          }
        } else if (animType === 'pivot_drag') {
          // Legal dead-dribble pivot jab step: pinned pivot foot stays straight, free foot jabs sharply!
          const jabLeft = e.pivotFoot === 'right';
          const jabX = jabLeft ? 1 : -1;
          const jabLeg = jabLeft ? rig.leftLeg : rig.rightLeg;
          const pivLeg = jabLeft ? rig.rightLeg : rig.leftLeg;
          rig.body.position.y = -0.44 * bell;
          rig.body.rotation.x = 0.30 * bell;
          rig.body.rotation.z = -jabX * 0.24 * bell;
          rig.headGroup.rotation.y = jabX * 0.28 * bell;

          pivLeg.rotation.x = 0.12 * bell;
          jabLeg.rotation.x = -0.80 * bell;
          jabLeg.rotation.z = jabX * 0.34 * bell;

          // Both arms rip the ball decisively into the jab pocket
          rig.leftArm.shoulder.rotation.x = -1.16;
          rig.leftArm.shoulder.rotation.y = jabX * 0.34 * bell;
          rig.leftArm.shoulder.rotation.z = -0.22;
          rig.leftArm.elbow.rotation.x = -0.86;
          rig.rightArm.shoulder.rotation.x = -1.16;
          rig.rightArm.shoulder.rotation.y = jabX * 0.34 * bell;
          rig.rightArm.shoulder.rotation.z = 0.22;
          rig.rightArm.elbow.rotation.x = -0.86;
        } else if (animType === 'shoulder_drive' || animType === 'shoulder_post') {
          const dX = anim.dir >= 0 ? -1 : 1;
          rig.body.position.y = -0.48 * bell;
          rig.body.rotation.x = 0.40 * bell;
          rig.body.rotation.y = baseYaw + dX * 0.42 * bell;
          rig.body.rotation.z = -dX * 0.22 * bell;
          rig.leftArm.shoulder.rotation.x = -0.95;
          rig.leftArm.elbow.rotation.x = -1.15;
          rig.rightArm.shoulder.rotation.x = -0.95;
          rig.rightArm.elbow.rotation.x = -1.15;
        } else if (animType === 'bump') {
          rig.body.rotation.x = -0.34 * bell;
          rig.leftArm.shoulder.rotation.x = -1.05 * bell;
          rig.leftArm.shoulder.rotation.z = 0.72 * bell;
          rig.rightArm.shoulder.rotation.x = -1.05 * bell;
          rig.rightArm.shoulder.rotation.z = -0.72 * bell;
        } else if (animType === 'staredown') {
          // Squared chest-up staredown pose
          const pulse = Math.sin(t * Math.PI * 2) * 0.04;
          rig.body.rotation.x = 0.08 + pulse;
          rig.headGroup.rotation.x = -0.14;
          rig.leftArm.shoulder.rotation.x = -0.18;
          rig.leftArm.shoulder.rotation.z = 0.34;
          rig.leftArm.elbow.rotation.x = -0.35;
          rig.rightArm.shoulder.rotation.x = -0.18;
          rig.rightArm.shoulder.rotation.z = -0.34;
          rig.rightArm.elbow.rotation.x = -0.35;
        } else if (animType === 'jawing') {
          // Animated palms-up protest / jawing gesture toward official or opponent
          const wave = Math.sin(t * Math.PI * 5);
          rig.body.rotation.x = 0.16;
          rig.headGroup.rotation.y = wave * 0.22;
          rig.headGroup.rotation.x = -0.08;
          rig.leftArm.shoulder.rotation.x = -0.92 - Math.abs(wave) * 0.26;
          rig.leftArm.shoulder.rotation.z = 0.56 + wave * 0.14;
          rig.leftArm.elbow.rotation.x = -0.62;
          rig.rightArm.shoulder.rotation.x = -0.92 - Math.abs(wave) * 0.26;
          rig.rightArm.shoulder.rotation.z = -0.56 + wave * 0.14;
          rig.rightArm.elbow.rotation.x = -0.62;
        } else if (animType === 'shove') {
          // Quick two-hand chest shove
          rig.body.position.y = -0.18 * bell;
          rig.body.rotation.x = 0.34 * bell;
          rig.leftArm.shoulder.rotation.x = -0.25 - 1.32 * bell;
          rig.leftArm.shoulder.rotation.z = 0.18;
          rig.leftArm.elbow.rotation.x = -0.85 + 0.65 * bell;
          rig.rightArm.shoulder.rotation.x = -0.25 - 1.32 * bell;
          rig.rightArm.shoulder.rotation.z = -0.18;
          rig.rightArm.elbow.rotation.x = -0.85 + 0.65 * bell;
        } else if (animType === 'shoved_recoil') {
          // Quick step-back chest-bump recoil
          rig.body.rotation.x = -0.34 * bell;
          rig.headGroup.rotation.x = -0.18 * bell;
          rig.leftArm.shoulder.rotation.x = -0.78 * bell;
          rig.leftArm.shoulder.rotation.z = 0.68 * bell;
          rig.leftArm.elbow.rotation.x = -0.55;
          rig.rightArm.shoulder.rotation.x = -0.78 * bell;
          rig.rightArm.shoulder.rotation.z = -0.68 * bell;
          rig.rightArm.elbow.rotation.x = -0.55;
        }
      } else if (hasBall) {
        const isTwoHandHold = e.dribbleState === 'picked_up' || (e.dribbleState === 'triple_threat' && spd < 1.6);
        if (isTwoHandHold) {
          // Two-hand Triple-Threat / Dead-Dribble secure chest-hip hold!
          rig.rightArm.shoulder.rotation.x = -0.92;
          rig.rightArm.elbow.rotation.x = -1.05;
          rig.rightArm.shoulder.rotation.z = 0.25;
          rig.leftArm.shoulder.rotation.x = -0.92;
          rig.leftArm.elbow.rotation.x = -1.05;
          rig.leftArm.shoulder.rotation.z = -0.25;
        } else {
          // Tight close-to-hip NBA dribble synced bounce-for-bounce to ball height (off-arm shields defender!)
          const bPhase = engine.ball?.dribblePhase || 0;
          const u = bPhase - Math.floor(bPhase);
          const peak = 4 * u * (1 - u); // 0 = ball on hardwood, 1 = ball at hand apex
          const rightDrib = e.dribbleHand !== 'left';
          if (rightDrib) {
            rig.rightArm.shoulder.rotation.x = -0.36 - peak * 0.56;
            rig.rightArm.elbow.rotation.x = -0.44 - peak * 0.68;
            rig.rightArm.shoulder.rotation.z = -0.14;
            rig.leftArm.shoulder.rotation.x = -0.62;
            rig.leftArm.elbow.rotation.x = -0.92;
            rig.leftArm.shoulder.rotation.z = 0.38;
          } else {
            rig.leftArm.shoulder.rotation.x = -0.36 - peak * 0.56;
            rig.leftArm.elbow.rotation.x = -0.44 - peak * 0.68;
            rig.leftArm.shoulder.rotation.z = 0.14;
            rig.rightArm.shoulder.rotation.x = -0.62;
            rig.rightArm.elbow.rotation.x = -0.92;
            rig.rightArm.shoulder.rotation.z = -0.38;
          }
        }
      } else if (e.isDefStance) {
        // Authentic NBA lockdown stance: bent elbows, one hand high contesting shot pocket, one hand active in ball lane (NO T-pose!)
        const activeWave = Math.sin(nowSec * 6.5 + (e.slot || 0)) * 0.08;
        rig.leftArm.shoulder.rotation.x = -1.12 + activeWave;
        rig.leftArm.shoulder.rotation.z = 0.34;
        rig.leftArm.elbow.rotation.x = -1.08;
        rig.rightArm.shoulder.rotation.x = -0.82 - activeWave;
        rig.rightArm.shoulder.rotation.z = -0.38;
        rig.rightArm.elbow.rotation.x = -1.16;
      } else if (spd <= 1.2 && isOffense) {
        // Off-ball catch-and-shoot ready stance: hands up & open at chest waiting for the pass!
        rig.leftArm.shoulder.rotation.x = -0.78;
        rig.leftArm.shoulder.rotation.z = -0.14;
        rig.leftArm.elbow.rotation.x = -1.18;
        rig.rightArm.shoulder.rotation.x = -0.78;
        rig.rightArm.shoulder.rotation.z = 0.14;
        rig.rightArm.elbow.rotation.x = -1.18;
      } else if (spd <= 1.2) {
        // Off-ball help-defense ready posture (arms bent & alert in passing lanes)
        rig.leftArm.shoulder.rotation.x = -0.64;
        rig.leftArm.shoulder.rotation.z = 0.28;
        rig.leftArm.elbow.rotation.x = -1.05;
        rig.rightArm.shoulder.rotation.x = -0.64;
        rig.rightArm.shoulder.rotation.z = -0.28;
        rig.rightArm.elbow.rotation.x = -1.05;
      } else {
        // Athletic bent-elbow running / sprinting arm pump (hands stay hip-to-chest height, never overhead!)
        const armSwing = runSwing * 0.65;
        rig.leftArm.shoulder.rotation.x = -0.10 - armSwing;
        rig.leftArm.shoulder.rotation.z = 0.14;
        rig.leftArm.elbow.rotation.x = -0.82 - Math.max(0, -armSwing) * 0.25;
        rig.rightArm.shoulder.rotation.x = -0.10 + armSwing;
        rig.rightArm.shoulder.rotation.z = -0.14;
        rig.rightArm.elbow.rotation.x = -0.82 - Math.max(0, armSwing) * 0.25;
      }
    }

    // Hide/remove any subbed-out players
    for (const [id, rig] of this.playerMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(rig.root);
        rig.jerseyTex?.dispose?.();
        this.playerMeshes.delete(id);
      }
    }
  }

  syncReferees(engine, dt) {
    const bx = engine.ball?.x ?? 47;
    const by = engine.ball?.y ?? 25;
    // Authentic NBA 3-person mechanics: Lead (baseline), Trail (top key far side), Center (near wing)
    const targets = [
      { x: bx > 47 ? 95.8 : -1.8, y: clamp(by * 0.6 + 10, 12, 38) },
      { x: clamp(bx - (bx > 47 ? 24 : -24), 14, 80), y: -2.0 },
      { x: clamp(bx + (bx > 47 ? -8 : 8), 16, 78), y: 52.0 },
    ];
    const sig = engine.refSignal && engine.refSignal.timer > 0 ? engine.refSignal : null;
    let sigIdx = -1;
    if (sig && this.refRigs.length) {
      let bestD = Infinity;
      this.refRigs.forEach((r, idx) => {
        const d = Math.hypot(r.x - sig.targetX, r.y - sig.targetY);
        if (d < bestD) { bestD = d; sigIdx = idx; }
      });
    }

    const alpha = 1 - Math.exp(-3.2 * dt);
    this.refRigs.forEach((ref, i) => {
      const t = { ...targets[i] };
      if (sig && i === sigIdx) {
        // Calling official steps slightly closer to the incident
        t.x = clamp(t.x + (sig.targetX - t.x) * 0.28, -1.5, 95.5);
        t.y = clamp(t.y + (sig.targetY - t.y) * 0.28, -1.5, 51.5);
      }
      const dx = t.x - ref.x;
      const dy = t.y - ref.y;
      ref.x += dx * alpha;
      ref.y += dy * alpha;
      const spd = Math.hypot(dx, dy);
      if (spd > 0.3) ref.phase += dt * Math.min(10, spd * 1.4);

      const pos = w2t(ref.x, ref.y, 0);
      ref.root.position.set(pos.x, 0, pos.z);
      // Face the player being warned/teched, otherwise track the basketball
      const lookTarget = (sig && i === sigIdx) ? w2t(sig.targetX, sig.targetY, 0) : w2t(bx, by, 0);
      ref.root.rotation.y = Math.atan2(lookTarget.x - pos.x, lookTarget.z - pos.z);

      const swing = spd > 0.35 ? Math.sin(ref.phase) * 0.45 : 0;
      ref.leftLeg.rotation.x = swing;
      ref.rightLeg.rotation.x = -swing;

      if (sig && i === sigIdx) {
        if (sig.type === 'tech') {
          // Unmistakable NBA Technical Foul "T" overhead arms signal!
          ref.leftArm.rotation.x = -2.82;
          ref.leftArm.rotation.z = -0.46;
          ref.rightArm.rotation.x = -2.82;
          ref.rightArm.rotation.z = 0.46;
        } else {
          // Authoritative hand-up Ref Warning pose!
          ref.rightArm.rotation.x = -2.35;
          ref.rightArm.rotation.z = -0.10;
          ref.leftArm.rotation.x = -0.25;
          ref.leftArm.rotation.z = 0.14;
        }
      } else {
        ref.leftArm.rotation.x = -swing * 0.6;
        ref.leftArm.rotation.z = 0;
        ref.rightArm.rotation.x = swing * 0.6;
        ref.rightArm.rotation.z = 0;
      }
    });
  }

  syncBall(engine, dt) {
    const b = engine.ball;
    if (!b) return;
    const pos = w2t(b.x, b.y, Math.max(0.44, b.z));
    this.ballMesh.position.set(pos.x, pos.y, pos.z);

    // Subtle dribble squash when contacting hardwood
    const squash = clamp(b.dribbleSquash || 0, 0, 0.25);
    this.ballMesh.scale.set(1 + squash * 0.55, 1 - squash * 0.65, 1 + squash * 0.55);

    // True 3D spin driven by angular velocity (wx, wy, wz) from rigid-body ball physics!
    const wx = b.wx || 0;
    const wy = b.wy || 0;
    const wz = b.wz || 0;
    if (Math.abs(wx) + Math.abs(wy) + Math.abs(wz) > 0.05) {
      // Map CourtEngine (wx, wy, wz) -> Three.js (X, Y, Z)
      this.ballMesh.rotation.x += wx * dt;
      this.ballMesh.rotation.y += wz * dt;
      this.ballMesh.rotation.z += wy * dt;
    } else if (b.spinAngle != null) {
      this.ballMesh.rotation.z = -b.spinAngle;
    }

    // Ball ground shadow scales & fades with height
    this.ballShadow.position.set(pos.x, 0.045, pos.z);
    const shScale = clamp(1 - b.z * 0.032, 0.45, 1.05);
    this.ballShadow.scale.set(shScale, shScale, 1);
    this.ballShadow.material.opacity = clamp(0.46 - b.z * 0.022, 0.14, 0.46);
  }

  syncHoopsAndCrowd(engine, dt) {
    // Animate 3D net swish wave
    const nwL = engine.netWave?.left || 0;
    const nwR = engine.netWave?.right || 0;
    const t = performance.now() * 0.018;
    this.hoopLeft.netGroup.rotation.z = Math.sin(t) * nwL * 0.35;
    this.hoopLeft.netGroup.scale.set(1 + nwL * 0.16, 1 - nwL * 0.14, 1 + nwL * 0.16);
    this.hoopRight.netGroup.rotation.z = Math.sin(t + 1) * nwR * 0.35;
    this.hoopRight.netGroup.scale.set(1 + nwR * 0.16, 1 - nwR * 0.14, 1 + nwR * 0.16);

    // Update live 3D shot clocks above both backboards
    this.updateShotClockDisplay(engine.shotClock, engine.clockSec);

    // Scroll courtside LED ribbon gently
    if (this.ledTex) {
      this.ledOffset = (this.ledOffset + dt * 0.028) % 1;
      this.ledTex.offset.x = this.ledOffset;
    }

    // Detect score increases or technicals/warnings to trigger crowd energy jump!
    const scoreTotal = (engine.session?.homeScore || 0) + (engine.session?.awayScore || 0);
    if (scoreTotal > this.lastScoreTotal) {
      this.crowdCheer = 1.0;
    }
    if (engine.refSignal && engine.refSignal.timer > 0) {
      this.crowdCheer = Math.max(this.crowdCheer, engine.refSignal.type === 'tech' ? 0.92 : 0.45);
    }
    this.lastScoreTotal = scoreTotal;
    this.crowdCheer = Math.max(0, this.crowdCheer - dt * 0.55);

    // Visible Heat escalation in the stands: crowd gets livelier as Heat builds (40 -> 60 -> 80+)
    const liveHeat = engine.session?.crew?.heat || 0;
    const heatBuzzAmp = liveHeat >= 80 ? 0.34 : liveHeat >= 60 ? 0.22 : liveHeat >= 40 ? 0.13 : 0;
    if (this.crowdData && (this.crowdCheer > 0.02 || engine.quarter >= 4 || heatBuzzAmp > 0)) {
      const { bodies, heads, seats, dummy } = this.crowdData;
      const amp = Math.max(this.crowdCheer > 0.02 ? 0.55 * this.crowdCheer : 0, engine.quarter >= 4 ? 0.12 : 0, heatBuzzAmp);
      const now = performance.now() * (liveHeat >= 75 ? 0.011 : 0.008);
      for (let i = 0; i < seats.length; i += 2) {
        const s = seats[i];
        const hop = Math.abs(Math.sin(now + s.phase)) * amp;
        dummy.position.set(s.x, s.y + hop, s.z);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bodies.setMatrixAt(i, dummy.matrix);
        dummy.position.set(s.x, s.y + 1.05 + hop, s.z);
        dummy.updateMatrix();
        heads.setMatrixAt(i, dummy.matrix);
      }
      bodies.instanceMatrix.needsUpdate = true;
      heads.instanceMatrix.needsUpdate = true;
    }

    // Active pick/screen ground indicator
    if (engine.screenActive) {
      const sp = w2t(engine.screenActive.x, engine.screenActive.y, 0.06);
      this.screenRing.position.set(sp.x, 0.06, sp.z);
      this.screenRing.visible = true;
    } else {
      this.screenRing.visible = false;
    }
  }

  updateCamera3D(engine, dt) {
    const angle = engine.cameraConfig?.angle || 'broadcast';
    const zoom = clamp(engine.cameraConfig?.zoom || 1.0, 0.75, 1.4);
    const focusX = (engine.camX ?? 47) - HALF_L;
    const focusZ = (engine.camY ?? 25) - HALF_W;

    let desiredPos;
    let desiredTarget;
    let targetFov = 42;

    if (engine.phase === 'freethrow' && engine.freeThrow) {
      // Dramatic 3D Free Throw behind-the-shooter broadcast angle!
      const shooter = engine.getEntity?.(engine.freeThrow.shooterId);
      const sx = shooter ? shooter.x : (engine.freeThrow.targetRight ? 75 : 19);
      const sy = shooter ? shooter.y : 25;
      const dir = engine.freeThrow.targetRight ? 1 : -1;
      const rimX = engine.freeThrow.targetRight ? 88.75 : 5.25;
      const sp = w2t(sx - dir * 13.5, sy + dir * 2.2, 7.8);
      const tp = w2t(rimX, 25, 8.8);
      desiredPos = new THREE.Vector3(sp.x, sp.y, sp.z);
      desiredTarget = new THREE.Vector3(tp.x, tp.y, tp.z);
      targetFov = 38;
    } else if (angle === '2k') {
      // Authentic NBA 2K Cam: behind the offense looking straight toward the basket through clear glass!
      const focusSide = engine.possession || (engine.userSide !== 'spectate' ? engine.userSide : 'home');
      const atkRight = engine.attackRight(focusSide);
      const dir = atkRight ? 1 : -1;
      const bx = (engine.ball?.x ?? engine.camX ?? 47) - HALF_L;
      const bz = ((engine.ball?.y ?? engine.camY ?? 25) - HALF_W) * 0.42;

      const distBack = 32 / zoom;
      const camH = 21.5 / zoom;
      const camX = clamp(bx - dir * distBack, -HALF_L - 22, HALF_L + 22);
      const lookX = clamp(bx + dir * 18, -HALF_L + 4, HALF_L - 4);
      desiredPos = new THREE.Vector3(camX, camH, bz * 0.65);
      desiredTarget = new THREE.Vector3(lookX, 3.2, bz * 0.25);
      targetFov = 46;
    } else if (angle === 'full') {
      // Wide Full-Court All-22 TV Overview
      desiredPos = new THREE.Vector3(focusX * 0.22, 42 / zoom, 66 / zoom);
      desiredTarget = new THREE.Vector3(focusX * 0.2, 2.0, 0);
      targetFov = 44;
    } else if (angle === 'courtside') {
      // Low Courtside / Press-Row Broadcast TV Camera
      desiredPos = new THREE.Vector3(focusX * 0.82, 13.5 / zoom, 38 / zoom);
      desiredTarget = new THREE.Vector3(focusX * 0.92, 4.2, focusZ * 0.3);
      targetFov = 45;
    } else {
      // Default NBA Broadcast TV Camera (elevated sideline tracking play smoothly)
      const isPortrait = this.camera.aspect < 0.95;
      const distMult = isPortrait ? 1.28 : 1.0;
      desiredPos = new THREE.Vector3(
        focusX * 0.78,
        (25.5 * distMult) / zoom,
        (45.5 * distMult) / zoom
      );
      desiredTarget = new THREE.Vector3(focusX * 0.92, 3.2, focusZ * 0.32);
      targetFov = isPortrait ? 48 : 41;
    }

    const alpha = 1 - Math.exp(-6.5 * Math.min(dt, 0.1));
    this.camPos.lerp(desiredPos, alpha);
    this.camTarget.lerp(desiredTarget, alpha);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * alpha;
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
  }

  /**
   * Project a CourtEngine world coordinate (x, y, z) into 2D HUD canvas pixel space.
   */
  projectToScreen(wx, wy, wz, hudWidth, hudHeight) {
    const p = w2t(wx, wy, wz);
    const v = new THREE.Vector3(p.x, p.y, p.z);
    v.project(this.camera);
    const visible = v.z >= -1 && v.z <= 1;
    const sx = (v.x * 0.5 + 0.5) * hudWidth;
    const sy = (-v.y * 0.5 + 0.5) * hudHeight;
    const dist = this.camera.position.distanceTo(new THREE.Vector3(p.x, p.y, p.z));
    const scale = clamp(42 / Math.max(12, dist), 0.55, 1.85);
    return { x: sx, y: sy, visible, scale };
  }

  resize() {
    if (this.disposed || !this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;
    this.renderer.setSize(rect.width, rect.height, false);
    this.camera.aspect = rect.width / rect.height;
    this.camera.updateProjectionMatrix();
  }

  render(engine) {
    if (this.disposed) return;
    const now = performance.now();
    const dt = clamp((now - this.lastTime) / 1000, 0.001, 0.08);
    this.lastTime = now;

    this.resize();
    this.syncPlayers(engine);
    this.syncReferees(engine, dt);
    this.syncBall(engine, dt);
    this.syncHoopsAndCrowd(engine, dt);
    this.updateCamera3D(engine, dt);
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    for (const rig of this.playerMeshes.values()) {
      rig.jerseyTex?.dispose?.();
    }
    this.playerMeshes.clear();
    this.renderer.dispose();
  }
}
