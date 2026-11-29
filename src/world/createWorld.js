import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CCDIKSolver } from 'three/examples/jsm/animation/CCDIKSolver.js';
import world, { worldState } from './worldStore';
import { createRobotBrain, requestRobotState, resetRobotBrain, sendRobotTo, updateRobotBrain, beginTurn, ROBOT_STATES, STATE_PRIORITY } from './robotBrain';
import { createEffectsManager, disposeEffectsAssets } from './effects';
import {
  ANOMALY_SPAWN_DELAY_MS,
  ANOMALY_MOBILE_SPAWN_DELAY_MS,
  ANOMALY_SPOT_S,
  ANOMALY_CHASE_SPEED_MULT,
  ANOMALY_MISS_PX,
  ANOMALY_MAX_DODGE_S,
  ANOMALY_HIT_PAUSE_MS,
  ANOMALY_SHAKE_PX,
  ANOMALY_SHAKE_MS,
  ANOMALY_SPARK_COUNT,
  ANOMALY_MOBILE_SPARK_COUNT,
  ANOMALY_CURSOR_FLEE_PX,
  ANOMALY_TAG_CLEAR_S,
  ANOMALY_AFTERMATH_LINES,
  BUG_HOVER_DELAY_MS,
  BUG_CHANCE,
  BUG_COOLDOWN_MS,
  BUG_POINT_HOLD_S,
  BUG_PANEL_HOLD_S,
  BUG_FIXED_MESSAGES,
} from './anomalyConfig';
import {
  ACTION_BONE_NAMES,
  ROBOT_ACTION_NAMES,
  createRobotActionPlayer,
  getRobotActionDuration,
  startRobotAction,
  stopRobotAction,
  updateRobotAction,
} from './robotActions';
import {
  ROBOT_BASE_WALK_SPEED,
  ROBOT_HEIGHT_MOBILE_PX,
  ROBOT_HEIGHT_PX,
  ROBOT_HERO_FEET_OFFSET_PX,
  ROBOT_HERO_FEET_OFFSET_MOBILE_PX,
  ROBOT_GROUND_MIN_TOP_PX,
  ROBOT_PATROL_MARGIN_PX,
  ROBOT_CURSOR_NEAR_PX,
  ROBOT_CLICK_WINDOW_MS,
  ROBOT_CLICK_GAP_MAX_MS,
  ROBOT_EASTER_EGG_COOLDOWN_MS,
  ROBOT_EASTER_EGG_LINES,
  ROBOT_LONG_ABSENCE_MS,
  ROBOT_VISITOR_GREETINGS,
  ROBOT_CARD_POINT_S,
  ROBOT_CARD_VISIT_CHANCE,
  ROBOT_TYPING_NOD_S,
  ROBOT_BUBBLE_S,
  ROBOT_JUMP_BACK_HEIGHT,
} from './robotConfig';

/**
 * The single persistent world.
 *
 * Coordinate model: an orthographic camera preserves the original 30° framing
 * while keeping model size independent of depth. DOM anchors map to world units
 * at z=0. No per-frame React updates.
 */

const FOV = 30;
const CAM_Z = 12;
const SCREEN_TEX = { width: 1024, height: 512 };
const WALK_SPEED = ROBOT_BASE_WALK_SPEED * 1.8;
const REACH_TIME = 0.55;
const FLIP_HOLD = 0.62;
const RETRACT_TIME = 0.55;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smoothstep = (v) => {
  const t = clamp(v, 0, 1);
  return t * t * (3 - 2 * t);
};
const damp = (current, target, lambda, dt) => THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
const nowSeconds = () => performance.now() / 1000;

function glowTexture(color = '#00f0ff') {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(0, 240, 255, 0.42)');
  g.addColorStop(0.35, 'rgba(0, 210, 235, 0.13)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function scanBeamTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  // Long axis: bright at the emitter, fading out toward the record.
  const along = ctx.createLinearGradient(0, 0, 256, 0);
  along.addColorStop(0, 'rgba(180, 252, 255, 0.95)');
  along.addColorStop(0.18, 'rgba(103, 232, 249, 0.55)');
  along.addColorStop(0.75, 'rgba(34, 211, 238, 0.18)');
  along.addColorStop(1, 'rgba(34, 211, 238, 0)');
  ctx.fillStyle = along;
  ctx.fillRect(0, 0, 256, 64);
  // Soft edges across the beam width.
  const across = ctx.createLinearGradient(0, 0, 0, 64);
  across.addColorStop(0, 'rgba(0, 0, 0, 1)');
  across.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
  across.addColorStop(1, 'rgba(0, 0, 0, 1)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = across;
  ctx.fillRect(0, 0, 256, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeContactShadow() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 64, 2, 128, 64, 120);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.82)');
  g.addColorStop(0.45, 'rgba(0, 0, 0, 0.42)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.save();
  ctx.scale(1, 0.5);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeHudCanvas() {
  const c = document.createElement('canvas');
  c.width = SCREEN_TEX.width;
  c.height = SCREEN_TEX.height;
  const ctx = c.getContext('2d');
  const codeLines = [
    'const pipeline = createPipeline({ retries: 3 });',
    'const agent = await pipeline.spawn("recon");',
    'await agent.stream({ source: ledger });',
    'router.on("settlement", verifyTransaction);',
    'if (!signature.valid) throw new LedgerError();',
    'const receipt = await ledger.commit(tx);',
    'metrics.observe("latency_p95", receipt.ms);',
    'return { ok: true, receipt, audit: trace };',
    '// CASE BENCH // BUILD 2026.11',
    'const guard = rateLimit({ window: 60_000 });',
  ];

  const drawCode = (time) => {
    ctx.fillStyle = '#02070b';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = 'rgba(0, 240, 255, 0.12)';
    ctx.fillRect(0, 0, c.width, 54);
    ctx.fillStyle = 'rgba(103, 232, 249, 0.95)';
    ctx.font = '600 22px "IBM Plex Mono", monospace';
    ctx.fillText('RUN // AGENT_PIPELINE.TS', 38, 36);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.7)';
    ctx.font = '500 15px "IBM Plex Mono", monospace';
    ctx.fillText('LIVE TYPING FEED', c.width - 210, 36);

    const lineHeight = 42;
    const scroll = (time * 26) % (lineHeight * codeLines.length);
    ctx.font = '500 23px "IBM Plex Mono", monospace';
    for (let i = 0; i < codeLines.length; i += 1) {
      const y = 104 + i * lineHeight - scroll;
      if (y < 70 || y > c.height - 20) continue;
      ctx.fillStyle = 'rgba(100, 116, 139, 0.7)';
      ctx.fillText(String(i + 1).padStart(2, '0'), 30, y);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(103, 232, 249, 0.92)' : 'rgba(203, 225, 235, 0.82)';
      ctx.fillText(codeLines[i], 86, y);
    }

    // Typing cursor at the live line.
    const cursorOn = Math.floor(time * 2.4) % 2 === 0;
    if (cursorOn) {
      const cursorY = 104 + (Math.floor(time * 0.9) % codeLines.length) * lineHeight - scroll;
      if (cursorY > 80 && cursorY < c.height - 16) {
        ctx.fillStyle = 'rgba(103, 232, 249, 0.9)';
        ctx.fillRect(90, cursorY + 4, 12, 3);
      }
    }

    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    for (let y = 0; y < c.height; y += 4) ctx.fillRect(0, y, c.width, 1);
    tex.needsUpdate = true;
  };

  const draw = (time, mode = 'hud') => {
    if (mode === 'code') {
      drawCode(time);
      return;
    }
    ctx.fillStyle = '#02070b';
    ctx.fillRect(0, 0, c.width, c.height);

    ctx.strokeStyle = 'rgba(0, 240, 255, 0.14)';
    ctx.lineWidth = 1;
    for (let x = 0; x < c.width; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, c.height);
      ctx.stroke();
    }
    for (let y = 0; y < c.height; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(c.width, y);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(0, 240, 255, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c.width * 0.5, c.height * 0.52, 110, time * 0.35, time * 0.35 + Math.PI * 1.45);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.25)';
    ctx.beginPath();
    ctx.arc(c.width * 0.5, c.height * 0.52, 78, -time * 0.22, -time * 0.22 + Math.PI * 1.1);
    ctx.stroke();

    ctx.fillStyle = 'rgba(103, 232, 249, 0.9)';
    ctx.font = '600 26px "IBM Plex Mono", monospace';
    ctx.fillText('CASE BENCH // LIVE', 44, 64);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.8)';
    ctx.font = '500 17px "IBM Plex Mono", monospace';
    ctx.fillText('SELECT A CASE FILE', 44, c.height - 52);
    ctx.fillStyle = 'rgba(0, 240, 255, 0.75)';
    ctx.fillText('C:\\ARCHIVE\\PRODUCTION', c.width - 330, 64);

    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < c.height; y += 4) ctx.fillRect(0, y, c.width, 1);
    tex.needsUpdate = true;
  };
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { canvas: c, ctx, texture: tex, draw };
}

function prepare(root, { height, width, bottom = true }) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  let s = 1;
  if (width) s = width / Math.max(0.0001, size.x);
  else s = height / Math.max(0.0001, size.y);
  root.scale.multiplyScalar(s);
  root.updateMatrixWorld(true);
  box.setFromObject(root);
  const center = box.getCenter(new THREE.Vector3());
  root.position.x -= center.x;
  root.position.z -= center.z;
  if (bottom) root.position.y -= box.min.y;
  root.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(root);
}

function disposeMaterial(mat) {
  if (!mat) return;
  ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'specularMap', 'aoMap'].forEach((key) => {
    if (mat[key]) mat[key].dispose();
  });
  mat.dispose();
}

function disposeObject(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry?.dispose?.();
    if (Array.isArray(o.material)) o.material.forEach(disposeMaterial);
    else disposeMaterial(o.material);
  });
}

function normalizeUv(geometry) {
  const uv = geometry.getAttribute('uv');
  if (!uv) return;
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 0; i < uv.count; i += 1) {
    minU = Math.min(minU, uv.getX(i));
    maxU = Math.max(maxU, uv.getX(i));
    minV = Math.min(minV, uv.getY(i));
    maxV = Math.max(maxV, uv.getY(i));
  }
  if (!Number.isFinite(minU) || maxU - minU < 0.001) return;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, (uv.getX(i) - minU) / (maxU - minU), (uv.getY(i) - minV) / (maxV - minV));
  }
  uv.needsUpdate = true;
}

function makeScreenShader(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    toneMapped: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uTexA;
      uniform sampler2D uTexB;
      uniform float uMix;
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        vec4 a = texture2D(uTexA, vUv);
        vec4 b = texture2D(uTexB, vUv);
        vec3 col = mix(a.rgb, b.rgb, uMix);
        float scan = 0.94 + 0.06 * sin(vUv.y * 900.0 + uTime * 2.0);
        float band = smoothstep(0.972, 0.994, fract(vUv.y * 1.6 - uTime * 0.06));
        col *= scan;
        col -= band * 0.08;
        col = mix(col, col * vec3(0.8, 1.03, 1.08), 0.35);
        float vignette = smoothstep(0.95, 0.25, distance(vUv, vec2(0.5)));
        gl_FragColor = vec4(col * (0.88 + 0.12 * vignette) * 1.08, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

function makeTextCanvas() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { c, ctx, tex };
}

function drawDispatch(ctx, state, sent) {
  const W = 1024;
  const H = 512;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(0, 8, 12, 0.2)';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(0,240,255,0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, W - 56, H - 56);
  ctx.strokeStyle = 'rgba(0,240,255,0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(48, 48, W - 96, H - 96);

  ctx.fillStyle = 'rgba(103,232,249,0.95)';
  ctx.font = '600 30px "IBM Plex Mono", monospace';
  ctx.fillText(sent ? 'TRANSMISSION CONFIRMED' : 'DISPATCH // UPLINK 04', 72, 104);
  ctx.fillStyle = 'rgba(148,163,184,0.85)';
  ctx.font = '500 18px "IBM Plex Mono", monospace';
  ctx.fillText(sent ? 'CHANNEL CLOSED // RECEIPT LOGGED' : 'CHANNEL OPEN // LIVE TYPEFEED', 72, 138);

  const rows = [
    ['TO', state.name || '—'],
    ['MAIL', state.email || '—'],
    ['SCOPE', state.subject || '—'],
  ];
  rows.forEach(([label, value], i) => {
    const y = 216 + i * 58;
    ctx.fillStyle = 'rgba(0,240,255,0.62)';
    ctx.font = '600 17px "IBM Plex Mono", monospace';
    ctx.fillText(label, 72, y);
    ctx.fillStyle = 'rgba(226,240,248,0.94)';
    ctx.font = '500 25px "IBM Plex Mono", monospace';
    ctx.fillText(String(value).slice(0, 42), 190, y);
  });

  const message = (state.message || 'Awaiting engineering brief...').replace(/\s+/g, ' ').trim();
  ctx.fillStyle = 'rgba(0,240,255,0.62)';
  ctx.font = '600 17px "IBM Plex Mono", monospace';
  ctx.fillText('MESSAGE', 72, 402);
  ctx.fillStyle = 'rgba(203,225,235,0.85)';
  ctx.font = '400 20px "IBM Plex Mono", monospace';
  const words = message.split(' ');
  let line = '';
  let y = 438;
  words.forEach((w) => {
    if ((line + w).length > 46) {
      ctx.fillText(line, 72, y);
      line = `${w} `;
      y += 26;
    } else line += `${w} `;
  });
  if (line) ctx.fillText(line, 72, y);

  ctx.fillStyle = 'rgba(0,240,255,0.9)';
  ctx.beginPath();
  ctx.arc(W - 92, H - 92, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,240,255,0.3)';
  ctx.beginPath();
  ctx.arc(W - 92, H - 92, 18, 0, Math.PI * 2);
  ctx.stroke();
}

export async function createWorld(host, onStatus) {
  onStatus?.('loading');
  const compactQuery = window.matchMedia('(max-width: 767px), (pointer: coarse)');
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let resizeHeroScale = () => {};
  const syncPreferences = () => {
    world.set({ isMobile: compactQuery.matches, reducedMotion: motionQuery.matches });
    resizeHeroScale();
  };
  syncPreferences();
  compactQuery.addEventListener('change', syncPreferences);
  motionQuery.addEventListener('change', syncPreferences);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (error) {
    world.set({ webgl: 'unavailable' });
    onStatus?.('unavailable');
    return { dispose() {} };
  }

  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = false;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x071014, 0.028);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  camera.position.set(0, 0, CAM_Z);

  scene.add(new THREE.AmbientLight('#8fcbd4', 0.32));
  scene.add(new THREE.HemisphereLight('#7fdfe9', '#04080b', 0.62));
  const key = new THREE.DirectionalLight('#c8f7ff', 0.85);
  key.position.set(3.5, 7, 9);
  scene.add(key);
  const rim = new THREE.PointLight('#00f0ff', 15, 18, 2);
  rim.position.set(-4.5, 1.8, -3.5);
  scene.add(rim);
  const warm = new THREE.PointLight('#0b5f68', 5, 14, 2);
  warm.position.set(3.5, -0.4, 2.2);
  scene.add(warm);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  let vw = 1;
  let vh = 1;
  let pxPerUnit = 160;
  const stationLanes = new Map();

  const setSize = () => {
    stationLanes.clear();
    vw = Math.max(1, host.clientWidth || window.innerWidth);
    vh = Math.max(1, host.clientHeight || window.innerHeight);
    camera.aspect = vw / vh;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, worldState.isMobile ? 1.4 : 1.75));
    renderer.setSize(vw, vh, false);
    const worldHeight = 2 * Math.tan((FOV * Math.PI) / 180 / 2) * CAM_Z;
    const worldWidth = worldHeight * camera.aspect;
    camera.left = -worldWidth / 2;
    camera.right = worldWidth / 2;
    camera.top = worldHeight / 2;
    camera.bottom = -worldHeight / 2;
    camera.updateProjectionMatrix();
    pxPerUnit = vh / worldHeight;
    resizeHeroScale();
  };

  const toWorld = (px, py) => ({
    x: (px - vw / 2) / pxPerUnit,
    y: -(py - vh / 2) / pxPerUnit,
  });

  const anchorBox = (name) => {
    const r = world.rect(name);
    if (!r) return null;
    const center = toWorld(r.left + r.width / 2, r.top + r.height / 2);
    const bottom = toWorld(r.left + r.width / 2, r.bottom);
    return { r, center, bottom, width: r.width / pxPerUnit, height: r.height / pxPerUnit };
  };

  // Fixed FEET line (px from the top) that the robot stands and patrols on.
  // The model origin is at its feet. The line is measured from the top of the
  // active page sheet so the full body sits in the page's hero band instead of
  // being clipped by the sticky header. When the page scrolls past, the line
  // clamps below the header so the character remains fully visible.
  const heroLineHeightPx = () => worldState.isMobile ? ROBOT_HEIGHT_MOBILE_PX : ROBOT_HEIGHT_PX;
  const heroFeetOffsetPx = () => (
    worldState.isMobile ? ROBOT_HERO_FEET_OFFSET_MOBILE_PX : ROBOT_HERO_FEET_OFFSET_PX
  );
  const heroLineY = () => {
    const anchor = stationAnchor();
    const page = world.rectFor('[data-world-corner]');
    // Walk on the floor of the page's hero station when one is present; that
    // is the reserved open band beside/behind the copy. Fall back to a fixed
    // offset from the page top before the station mounts.
    const preferred = anchor
      ? anchor.r.bottom - 6
      : (page ? page.top : vh * 0.16) + heroFeetOffsetPx();
    const minFeet = ROBOT_GROUND_MIN_TOP_PX + heroLineHeightPx();
    return toWorld(vw / 2, clamp(preferred, minFeet, vh - 10)).y;
  };

  const stationLaneY = (name, anchor, offsetPx = 0) => {
    if (!stationLanes.has(name)) {
      const lanePx = clamp(anchor.r.bottom - offsetPx, vh * 0.68, vh * 0.88);
      stationLanes.set(name, toWorld(vw / 2, lanePx).y);
    }
    return stationLanes.get(name);
  };

  setSize();
  window.addEventListener('resize', setSize);

  const worldRoot = new THREE.Group();
  scene.add(worldRoot);

  const effectsManager = createEffectsManager(worldRoot);
  let lastSpawnAnomalyRequest = null;
  let lastSpawnBugRequest = null;
  let activeTestOrb = null;
  let activeTestOrbTimer = 0;

  const randomAnomalyDelay = () => {
    const [minMs, maxMs] = vw < 768 ? ANOMALY_MOBILE_SPAWN_DELAY_MS : ANOMALY_SPAWN_DELAY_MS;
    return minMs + Math.random() * (maxMs - minMs);
  };

  const anomaly = {
    phase: 'IDLE',
    orb: null,
    baseScreenPos: { x: 0, y: 0 },
    screenPos: { x: 0, y: 0 },
    scrollAtSpawn: 0,
    phaseElapsed: 0,
    totalElapsed: 0,
    nextSpawnAt: performance.now() + randomAnomalyDelay(),
    missCount: 0,
    swingTriggered: false,
    hitPausedUntil: 0,
    pendingExplode: false,
    shakeUntil: 0,
  };

  const bug = {
    phase: 'IDLE', // IDLE | BUG_WALK | BUG_POINT | BUG_TAP | BUG_PANEL
    orb: null,
    slug: null,
    message: '',
    cardEl: null,
    screenPos: { x: 0, y: 0 },
    phaseElapsed: 0,
    cooldownUntil: 0,
    hoverSlug: null,
    hoverStartedAt: 0,
    hoverEvaluated: false,
  };

  const glowTex = glowTexture();
  const contactShadowTex = makeContactShadow();
  const addContactShadow = (parent, scaleX = 0.7, scaleZ = 0.28, opacity = 0.65) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity,
        depthWrite: false,
        toneMapped: false,
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.012;
    mesh.scale.set(scaleX, scaleZ, 1);
    mesh.renderOrder = 2;
    parent.add(mesh);
    return mesh;
  };
  const addGroundGlow = (parent, y = 0.01, scaleX = 1.6, opacity = 0.55) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map: glowTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity,
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y;
    mesh.scale.set(scaleX, scaleX * 0.4, 1);
    parent.add(mesh);
    return mesh;
  };

  /** ------------------------------ protagonist ------------------------------ */
  const hero = {
    group: new THREE.Group(),
    root: null,
    mixer: null,
    action: null,
    skinned: null,
    skeleton: null,
    ikSolver: null,
    ikTarget: null,
    armLength: 1,
    bones: {},
    rest: {},
    actionBones: {},
    ready: false,
    idleTime: 0,
    walking: false,
    target: { x: 0, y: -1.6 },
    modelHeight: 1.82,
    facing: 1,
    lastActivity: nowSeconds(),
    phase: 0,
    reachWeight: 0,
    lookYaw: 0,
    lookPitch: 0,
    restX: 0,
    stick: null,
    stickTip: null,
  };
  const robotBrain = createRobotBrain();
  robotBrain.guideMode = worldState.guideMode;
  const actionPlayer = createRobotActionPlayer();
  const actionBasePose = new Map();
  let lastForceActionSequence = 0;
  let lastPointAtRequest = null;
  let lastForceFollowRequest = null;
  let lastCursorMovedAt = performance.now();
  let followCooldownUntil = performance.now() + 15000;
  let lastGuideMode = worldState.guideMode;
  let lastGuideAt = 0;
  let pendingGuideTarget = null;
  const seenGuideEls = new WeakSet();
  const pointing = {
    active: false,
    targetWorld: new THREE.Vector3(),
    contactScreen: { x: 0, y: 0 },
    targetElement: null,
    elapsed: 0,
    duration: 2.4,
    pulsed: false,
    label: null,
    currentWeight: 0,
  };
  // Phase D live interaction state.
  const robotScreen = { x: 0, y: 0, heightPx: 140 };
  let robotClickTimes = [];
  let easterEggCooldownUntil = 0;
  let lastHoveredCardSlug = null;
  let typingWordCount = 0;
  let typingNodAt = -10;
  let lastTypedField = null;
  let bubbleUntil = 0;
  let lastPatrolState = null;
  let lastBenchVisitAt = -Infinity;
  resizeHeroScale = () => {
    if (!hero.ready) return;
    const targetHeightPx = worldState.isMobile ? ROBOT_HEIGHT_MOBILE_PX : ROBOT_HEIGHT_PX;
    hero.group.scale.setScalar(targetHeightPx / (hero.modelHeight * pxPerUnit));
    world.setFrame({ robotHeightPx: hero.modelHeight * hero.group.scale.y * pxPerUnit });
  };
  hero.group.visible = false;
  worldRoot.add(hero.group);
  addGroundGlow(hero.group, 0.01, 1.25, 0.5);
  addContactShadow(hero.group, 0.72, 0.3, 0.7);
  const heroRim = new THREE.PointLight('#31e5ff', 5.5, 3.2, 2);
  heroRim.position.set(-0.65, 1.3, 1.15);
  hero.group.add(heroRim);
  const heroFill = new THREE.PointLight('#0f6d7a', 2.2, 2.4, 2);
  heroFill.position.set(0.75, 0.7, 1.4);
  hero.group.add(heroFill);

  let heroLoadPromise = null;
  const loadHero = () => {
    if (heroLoadPromise) return heroLoadPromise;
    heroLoadPromise = loader.loadAsync('/models/walk-robot.opt.glb').then((gltf) => {
      const root = gltf.scene;
      root.traverse((o) => {
        if (!o.isMesh) return;
        o.frustumCulled = false;
        o.castShadow = false;
        o.receiveShadow = false;
        if (o.material) {
          const grade = (material) => {
            const tuned = material.clone();
            tuned.side = THREE.FrontSide;
            tuned.envMapIntensity = 0.12;
            tuned.onBeforeCompile = (shader) => {
              shader.fragmentShader = shader.fragmentShader.replace(
                '#include <color_fragment>',
                `#include <color_fragment>
                float robotLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
                diffuseColor.rgb = mix(diffuseColor.rgb, robotLuma * vec3(0.22, 0.72, 0.82), 0.78);`
              );
            };
            tuned.customProgramCacheKey = () => 'robot-teal-grade-v1';
            return tuned;
          };
          o.material = Array.isArray(o.material) ? o.material.map(grade) : grade(o.material);
        }
      });
      const bounds = prepare(root, { height: 1.82 });
      hero.modelHeight = bounds.getSize(new THREE.Vector3()).y;
      hero.root = root;
      hero.group.add(root);
      hero.group.visible = true;

      const capacities = {};
      root.traverse((o) => {
        if (o.isBone) capacities[o.name] = o;
        if (o.isSkinnedMesh && !hero.skinned) hero.skinned = o;
      });
      hero.bones = {
        hip: capacities.Hip_J_02,
        spine: [capacities.Spine1_J_016, capacities.Spine2_J_017, capacities.Spine3_J_018, capacities.Spine4_J_019, capacities.Spine5_J_05].filter(Boolean),
        neck: capacities.Neck_1_022,
        head: capacities.Head_023,
        rShoulder: capacities.R_Shoulder_J_048,
        rElbow: capacities.R_Elbow_J_049,
        rWrist: capacities.R_Wrist_J_050,
        lShoulder: capacities.L_Shoulder_J_025,
        lElbow: capacities.L_Elbow_J_026,
        lWrist: capacities.L_Wrist_J_027,
        feet: [capacities.R_Foot_J_01, capacities.L_Foot_J_011].filter(Boolean),
      };
      Object.entries(hero.bones).forEach(([k, v]) => {
        if (v?.isBone) hero.rest[k] = v.quaternion.clone();
        if (Array.isArray(v)) v.forEach((b, i) => { hero.rest[`${k}${i}`] = b.quaternion.clone(); });
      });
      ACTION_BONE_NAMES.forEach((name) => {
        const bone = capacities[name];
        if (!bone) return;
        hero.actionBones[name] = bone;
      });

      // Reparent stick (pCylinder5) to rWrist so arm & wrist rotations aim the stick
      const stick = root.getObjectByName('pCylinder5');
      if (stick && hero.bones.rWrist) {
        hero.stick = stick;
        hero.bones.rWrist.add(stick);
        stick.position.set(0, 0, 0);
        stick.quaternion.set(-0.08853432656049068, -0.640493798322386, 0.3426406135601268, 0.6815620166926083);
        stick.scale.set(1, 1, 1);

        const stickTip = new THREE.Object3D();
        stickTip.name = 'StickTip';
        stickTip.position.set(-2.592198, -3.968334, -111.5315);
        stick.add(stickTip);
        hero.stickTip = stickTip;
      }

      // A real CCD chain for the reach. CCDIKSolver targets a bone, so append a
      // scene-level target bone to the skeleton and move it to the page corner.
      if (hero.skinned?.skeleton && hero.bones.rShoulder && hero.bones.rElbow && hero.bones.rWrist) {
        hero.skeleton = hero.skinned.skeleton;
        hero.ikTarget = new THREE.Bone();
        hero.ikTarget.name = 'IK_PageCorner';
        scene.add(hero.ikTarget);
        // Do not mutate the bound skeleton: its bone texture was allocated from
        // the original bone count. The solver only reads skeleton.bones, so a
        // private array keeps the render skeleton intact.
        const solverBones = [...hero.skeleton.bones, hero.ikTarget];
        const indexOf = (bone) => solverBones.indexOf(bone);
        const s = hero.bones.rShoulder.getWorldPosition(new THREE.Vector3());
        const e = hero.bones.rElbow.getWorldPosition(new THREE.Vector3());
        const w = hero.bones.rWrist.getWorldPosition(new THREE.Vector3());
        hero.armLength = s.distanceTo(e) + e.distanceTo(w);
        hero.ikSolver = new CCDIKSolver({ skeleton: { bones: solverBones } }, [{
          target: indexOf(hero.ikTarget),
          effector: indexOf(hero.bones.rWrist),
          links: [
            { index: indexOf(hero.bones.rElbow) },
            { index: indexOf(hero.bones.rShoulder) },
          ],
          iteration: 8,
          maxAngle: 0.42,
        }]);
      }

      if (gltf.animations?.length) {
        const origClip = gltf.animations[0];
        const filteredTracks = origClip.tracks.filter((t) => !t.name.includes('pCylinder5'));
        const walkClip = new THREE.AnimationClip(origClip.name, origClip.duration, filteredTracks);
        hero.mixer = new THREE.AnimationMixer(root);
        hero.action = hero.mixer.clipAction(walkClip);
        hero.action.play();
        hero.action.timeScale = 1;

        // Pick the walk frame where the two actual feet are closest: a stable,
        // calm stance rather than a mid-stride pose.
        const feet = hero.bones.feet;
        if (feet.length === 2) {
          let best = Infinity;
          let bestTime = 0;
          for (let t = 0; t < gltf.animations[0].duration; t += 0.02) {
            hero.mixer.setTime(t);
            root.updateMatrixWorld(true);
            const a = new THREE.Vector3();
            const b = new THREE.Vector3();
            feet[0].getWorldPosition(a);
            feet[1].getWorldPosition(b);
            const d = a.distanceToSquared(b);
            if (d < best) { best = d; bestTime = t; }
          }
          hero.idleTime = bestTime;
        }
        hero.mixer.setTime(hero.idleTime);
        hero.action.paused = true;
      }

      hero.actionRigReady = Boolean(
        hero.action && ACTION_BONE_NAMES.every((name) => Boolean(hero.actionBones[name]))
      );
      hero.ready = true;
      resizeHeroScale();
      robotBrain.visitCount = worldState.visitCount || 1;
      if (!worldState.guideMode) {
        requestRobotState(robotBrain, ROBOT_STATES.GUIDE_STOP, { currentAction: 'guideStop', force: true });
        hero.group.visible = false;
      } else {
        const count = worldState.visitCount || 1;
        const elapsed = worldState.previousLastVisit ? (Date.now() - worldState.previousLastVisit) : 0;
        let pool = ROBOT_VISITOR_GREETINGS.firstVisit;
        let skipWalkIn = false;
        if (count >= 3) {
          pool = ROBOT_VISITOR_GREETINGS.frequent;
          skipWalkIn = true;
        } else if (count >= 2 && elapsed > ROBOT_LONG_ABSENCE_MS) {
          pool = ROBOT_VISITOR_GREETINGS.longAbsence;
        } else if (count >= 2) {
          pool = ROBOT_VISITOR_GREETINGS.returning;
        }
        const greeting = pool[Math.floor(Math.random() * pool.length)];

        const page = world.rectFor('[data-world-corner]') || { left: 0, right: vw };
        const leftPx = clamp(page.left + ROBOT_PATROL_MARGIN_PX, 40, vw - 40);
        const rightPx = clamp(page.right - ROBOT_PATROL_MARGIN_PX, 40, vw - 40);
        const centerPx = (leftPx + rightPx) / 2;

        if (worldState.reducedMotion || worldState.skipMotion || skipWalkIn) {
          hero.group.position.x = toWorld(centerPx, vh).x;
          resetRobotBrain(robotBrain, hero.group.position.x, 0);
        } else {
          hero.group.position.x = toWorld(Math.max(-80, leftPx - 90), vh).x;
          resetRobotBrain(robotBrain, hero.group.position.x, 0);
          sendRobotTo(robotBrain, toWorld(centerPx, vh).x, { speed: 1.15 });
        }
        window.setTimeout(() => {
          if (worldState.guideMode) world.speak(greeting, 3000);
        }, skipWalkIn ? 350 : 900);
      }
      world.set({ actionRigReady: hero.actionRigReady });
      world.setFrame({ currentAnimation: 'idle' });
      world.set({ webgl: 'ready' });
      onStatus?.('ready');
      return true;
    }).catch((error) => {
      console.warn('[world] protagonist failed', error);
      loadFallbackHero();
      return false;
    });
    return heroLoadPromise;
  };

  const loadFallbackHero = () => {
    loader.loadAsync('/models/rk11.opt.glb').then((gltf) => {
      const root = gltf.scene;
      const bounds = prepare(root, { height: 1.7 });
      hero.modelHeight = bounds.getSize(new THREE.Vector3()).y;
      hero.root = root;
      hero.group.add(root);
      hero.group.visible = true;
      hero.ready = true;
      hero.actionRigReady = false;
      world.set({ actionRigReady: false });
      resizeHeroScale();
      world.setFrame({ currentAnimation: 'none' });
      world.set({ webgl: 'ready' });
      onStatus?.('ready');
    }).catch(() => {
      world.set({ webgl: 'unavailable' });
      onStatus?.('unavailable');
    });
  };

  ///* ------------------------------ Case Files bench ------------------------------ */
  const bench = {
    group: new THREE.Group(),
    ready: false,
    loading: false,
    failed: false,
    screens: [],
    uniforms: null,
    current: 'hud',
    hover: null,
    hud: null,
    images: new Map(),
    baseWidth: 1.8,
  };
  bench.group.visible = false;
  worldRoot.add(bench.group);
  addGroundGlow(bench.group, 0.01, 2.6, 0.48);
  addContactShadow(bench.group, 1.5, 0.4, 0.55);
  const benchRim = new THREE.PointLight('#26d9ea', 6.5, 4.5, 2);
  benchRim.position.set(-1.2, 1.25, 1.1);
  bench.group.add(benchRim);
  bench.hud = makeHudCanvas();
  bench.hud.draw(0);

  const screenUniforms = {
    uTexA: { value: bench.hud.texture },
    uTexB: { value: bench.hud.texture },
    uMix: { value: 0 },
    uTime: { value: 0 },
  };
  bench.uniforms = screenUniforms;
  const screenMaterial = makeScreenShader(screenUniforms);

  const textureFor = (src) => {
    if (!src) return null;
    if (bench.images.has(src)) return bench.images.get(src);
    const tex = new THREE.TextureLoader().load(src, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      if (bench.pendingSrc === src) {
        bench.pendingSrc = null;
        const wanted = (worldState.hoveredCard || worldState.casePreview)?.image || null;
        if (wanted !== src) return;
        bench.uniforms.uTexA.value = bench.uniforms.uTexB.value;
        bench.uniforms.uTexB.value = t;
        bench.uniforms.uMix.value = 0;
        bench.current = src;
        bench.fade = 0;
      }
    }, undefined, () => {
      if (bench.pendingSrc === src) bench.pendingSrc = null;
      bench.images.delete(src);
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    bench.images.set(src, tex);
    return tex;
  };

  const loadBench = () => {
    if (bench.ready || bench.loading) return;
    bench.loading = true;
    world.setStationStatus('casefiles', 'loading');
    loader.loadAsync('/models/computer.opt.glb').then((gltf) => {
      const root = gltf.scene;
      const screenMeshes = [];
      const meshBounds = new Map();
      prepare(root, { width: 1.8 });
      root.updateMatrixWorld(true);

      root.traverse((o) => {
        if (!o.isMesh) return;
        o.frustumCulled = false;
        meshBounds.set(o, new THREE.Box3().setFromObject(o));
        const materials = Array.isArray(o.material) ? o.material : [o.material];
        const meshSize = meshBounds.get(o).getSize(new THREE.Vector3());
        const meshCenter = meshBounds.get(o).getCenter(new THREE.Vector3());
        const isVerticalPanel = meshSize.y >= 0.07 && Math.min(meshSize.x, meshSize.z) <= 0.035;
        const isDisplayBank = meshCenter.y > 0.27 && meshCenter.z < -0.35 && Math.abs(meshCenter.x) <= 0.5;
        if (
          isVerticalPanel ||
          isDisplayBank ||
          materials.some((material) => ['material_30', 'material_31'].includes(material?.name))
        ) {
          screenMeshes.push(o);
        }
      });

      // The asset is three duplicate workstations laid side by side. Keep the
      // centre workstation and hide the two outer duplicates and their props;
      // this produces one bench instead of three floating benches.
      const visibleBounds = new THREE.Box3();
      const keptScreens = [];
      root.traverse((o) => {
        if (!o.isMesh) return;
        const b = meshBounds.get(o);
        if (!b) return;
        const cx = (b.min.x + b.max.x) / 2;
        if (Math.abs(cx) > 0.5) {
          o.visible = false;
          return;
        }
        if (screenMeshes.includes(o)) keptScreens.push(o);
        visibleBounds.union(b);
      });

      // The source's material_30/material_31 faces are the built-in monitors.
      // Hide them and use one live HUD above the surviving centre workstation.
      keptScreens.forEach((mesh) => { mesh.visible = false; });
      bench.screens = [];

      const visibleSize = visibleBounds.getSize(new THREE.Vector3());
      const visibleCenter = visibleBounds.getCenter(new THREE.Vector3());
      root.position.x -= visibleCenter.x;
      bench.baseWidth = Math.max(0.3, visibleSize.x);

      // Restore the source base-colour maps, then grade the bench into the
      // scene. No color multiplication that could flatten the textures.
      root.traverse((o) => {
        if (!o.isMesh || !o.visible) return;
        const grade = (src) => {
          if (!src) return src;
          const mat = new THREE.MeshPhysicalMaterial({
            color: (src.color || new THREE.Color('#ffffff')).clone().multiply(new THREE.Color('#365b60')),
            map: src.map || null,
            alphaMap: src.alphaMap || null,
            normalMap: src.normalMap || null,
            normalScale: src.normalScale?.clone(),
            roughnessMap: src.roughnessMap || null,
            metalnessMap: src.metalnessMap || null,
            aoMap: src.aoMap || null,
            emissiveMap: src.emissiveMap || null,
            emissive: src.emissive?.clone() || new THREE.Color('#000000'),
            emissiveIntensity: src.emissiveIntensity ?? 1,
            roughness: Math.max(src.roughness ?? 0.82, 0.82),
            metalness: Math.min(src.metalness ?? 0.12, 0.18),
            specularIntensity: src.specularIntensity ?? 1,
            specularColor: src.specularColor?.clone() || new THREE.Color('#ffffff'),
            specularIntensityMap: src.specularIntensityMap || null,
            specularColorMap: src.specularColorMap || null,
            ior: src.ior ?? 1.5,
            transparent: src.transparent,
            opacity: src.opacity,
            alphaTest: src.alphaTest || 0,
            side: src.side,
          });
          mat.envMapIntensity = 0.06;
          mat.onBeforeCompile = (shader) => {
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <opaque_fragment>',
              `#include <opaque_fragment>
              gl_FragColor.rgb *= vec3(0.015, 0.045, 0.055);`
            );
          };
          mat.customProgramCacheKey = () => 'bench-teal-grade-v1';
          return mat;
        };
        o.material = Array.isArray(o.material) ? o.material.map(grade) : grade(o.material);
      });
      bench.group.add(root);

      const deskLight = new THREE.PointLight('#5ce9f4', 0.7, 2.4, 2);
      deskLight.position.set(0.1, 1.25, 0.75);
      bench.group.add(deskLight);

      // One purposeful monitor above the bench. It counter-scales against the
      // bench group so the HUD/project image stays readable at every viewport.
      const live = new THREE.Group();
      const frameMat = new THREE.MeshStandardMaterial({ color: '#0a171b', roughness: 0.5, metalness: 0.35 });
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.84, 0.07), frameMat);
      frame.position.z = -0.03;
      live.add(frame);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.72), screenMaterial);
      screen.position.z = 0.025;
      screen.renderOrder = 4;
      live.add(screen);
      const liveEdges = new THREE.LineSegments(
        new THREE.EdgesGeometry(frame.geometry),
        new THREE.LineBasicMaterial({ color: '#67e8f9', transparent: true, opacity: 0.28, depthWrite: false })
      );
      live.add(liveEdges);
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.42, 0.07), frameMat);
      stand.position.y = -0.61;
      live.add(stand);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.22), frameMat);
      foot.position.y = -0.82;
      live.add(foot);
      bench.group.add(live);
      bench.live = live;
      bench.liveScreen = screen;

      bench.ready = true;
      bench.loading = false;
      world.setStationStatus('casefiles', 'ready');
      bench.group.visible = worldState.activeTab === 'casefiles';
      bench.group.userData.root = root;
    }).catch((error) => {
      console.warn('[world] computer failed', error);
      bench.loading = false;
      bench.failed = true;
      world.setStationStatus('casefiles', 'failed');
    });
  };

  const setBenchImage = (src) => {
    if (!bench.ready) return;
    if (src === bench.current) return;
    if (!src) {
      bench.pendingSrc = null;
      bench.uniforms.uTexA.value = bench.uniforms.uTexB.value;
      bench.uniforms.uTexB.value = bench.hud.texture;
      bench.uniforms.uMix.value = 0;
      bench.current = 'hud';
      bench.fade = worldState.reducedMotion ? 1 : 0;
      return;
    }
    const tex = textureFor(src);
    if (!tex) return;
    if (!tex.image) {
      bench.pendingSrc = src;
      return;
    }
    bench.uniforms.uTexA.value = bench.uniforms.uTexB.value;
    bench.uniforms.uTexB.value = tex;
    bench.uniforms.uMix.value = 0;
    bench.current = src;
    bench.fade = worldState.reducedMotion ? 1 : 0;
  };

  ///* ------------------------------ Credentials keeper ------------------------------ */
  const keeper = {
    group: new THREE.Group(),
    ready: false,
    loading: false,
    failed: false,
    materials: [],
    auraMaterials: [],
    root: null,
    presence: 0,
    pulse: 0,
  };
  keeper.group.visible = false;
  worldRoot.add(keeper.group);
  addGroundGlow(keeper.group, 0.01, 1.5, 0.5);
  addContactShadow(keeper.group, 0.72, 0.28, 0.55);
  const keeperRim = new THREE.PointLight('#67e8f9', 4.5, 3.2, 2);
  keeperRim.position.set(-0.2, 0.55, 1.1);
  keeper.group.add(keeperRim);
  const keeperHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 1.8),
    new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  keeperHalo.position.set(0, 0.55, -0.35);
  keeper.group.add(keeperHalo);
  keeper.halo = keeperHalo;

  // Scan beam: a single additive card from the hood's eyes to the record
  // currently being inspected, plus a small emitter flare at the target.
  const keeperBeam = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: scanBeamTexture(),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })
  );
  keeperBeam.visible = false;
  keeperBeam.renderOrder = 6;
  worldRoot.add(keeperBeam);
  keeper.beam = keeperBeam;

  const beamScan = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })
  );
  beamScan.visible = false;
  beamScan.renderOrder = 7;
  worldRoot.add(beamScan);
  keeper.beamScan = beamScan;

  const beamTip = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })
  );
  beamTip.visible = false;
  beamTip.renderOrder = 7;
  worldRoot.add(beamTip);
  keeper.beamTip = beamTip;
  keeper.beamOpacity = 0;
  keeper.beamTarget = null;

  const loadKeeper = () => {
    if (keeper.ready || keeper.loading) return;
    keeper.loading = true;
    world.setStationStatus('credentials', 'loading');
    loader.loadAsync('/models/keeper.opt.glb').then((gltf) => {
      const root = gltf.scene;
      const keeperMeshes = [];
      root.traverse((o) => {
        if (o.isMesh) keeperMeshes.push(o);
      });
      keeperMeshes.forEach((o) => {
        o.frustumCulled = false;
        if (Array.isArray(o.material)) return;
        o.material = o.material.clone();
        o.material.transparent = true;
        o.material.opacity = 0;
        o.material.emissiveIntensity = 1.7;
        o.material.fog = false;
        o.material.toneMapped = false;
        o.material.color?.setRGB(0.62, 0.96, 1);
        keeper.materials.push(o.material);
        // A faint wireframe shell reads as a holographic scan instead of a
        // nearly black silhouette against the dossier paper.
        const ghost = new THREE.Mesh(
          o.geometry,
          new THREE.MeshBasicMaterial({
            color: '#67e8f9',
            wireframe: true,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
        );
        ghost.renderOrder = 4;
        o.add(ghost);
        keeper.auraMaterials.push(ghost.material);
      });
      prepare(root, { height: 0.95 });
      keeper.root = root;
      keeper.group.add(root);

      // The asset has no rig, but the helmet and hood are separate nodes. Hang
      // both off one neck pivot so the hooded head can turn as a piece without
      // moving the scarf or the bust.
      root.updateMatrixWorld(true);
      // GLTFLoader sanitises node names ("Helmet.001" → "Helmet001").
      const findPart = (name) => root.getObjectByName(name) || (() => {
        let found = null;
        root.traverse((o) => {
          if (!found && !o.isMesh && o.name.startsWith(name)) found = o;
        });
        return found;
      })();
      const helmetNode = findPart('Helmet001');
      const hoodNode = findPart('Hood001');
      if (helmetNode && hoodNode) {
        const neckWorld = helmetNode.getWorldPosition(new THREE.Vector3());
        const headPivot = new THREE.Group();
        headPivot.position.copy(root.worldToLocal(neckWorld.clone()));
        root.add(headPivot);
        headPivot.attach(helmetNode);
        headPivot.attach(hoodNode);
        keeper.head = headPivot;
      }

      // Add two small additive emitters at the face so the keeper can visibly
      // track a hovered record and pulse on verification.
      root.updateMatrixWorld(true);
      const kbox = new THREE.Box3().setFromObject(root);
      const kh = kbox.max.y - kbox.min.y;
      const eyeY = kbox.min.y + kh * 0.78;
      const eyeZ = kbox.max.z * 0.92;
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(0, eyeY, eyeZ);
      const eyeGeo = new THREE.SphereGeometry(kh * 0.014, 10, 8);
      const eyeMat = new THREE.MeshBasicMaterial({ color: '#a9fbff', toneMapped: false, transparent: true, opacity: 0.9 });
      [-1, 1].forEach((side) => {
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.x = side * kh * 0.052;
        eyeGroup.add(eye);
      });
      const eyeLight = new THREE.PointLight('#67e8f9', 0.7, 0.4, 2);
      eyeGroup.add(eyeLight);
      keeper.group.add(eyeGroup);
      // Ride along with the head so the eyes stay inside the hood when it turns.
      if (keeper.head) {
        keeper.group.updateMatrixWorld(true);
        keeper.head.attach(eyeGroup);
      }
      keeper.eyes = eyeGroup;
      keeper.eyeBase = eyeGroup.position.clone();
      keeper.eyeRest = eyeGroup.position.clone();
      keeper.eyeMaterial = eyeMat;
      keeper.eyeLight = eyeLight;
      keeper.ready = true;
      keeper.loading = false;
      world.setStationStatus('credentials', 'ready');
      keeper.group.visible = worldState.activeTab === 'credentials';
      keeper.group.userData.root = root;
    }).catch((error) => {
      console.warn('[world] keeper failed', error);
      keeper.loading = false;
      keeper.failed = true;
      world.setStationStatus('credentials', 'failed');
    });
  };

  ///* ------------------------------ Dispatch surface ------------------------------ */
  const desk = {
    group: new THREE.Group(),
    ready: false,
    loading: false,
    failed: false,
    root: null,
    holo: null,
    holoCanvas: null,
    holoTexture: null,
    beam: null,
    beamLife: 0,
    lastDraw: '',
    lastStatus: 'idle',
  };
  desk.group.visible = false;
  worldRoot.add(desk.group);
  addGroundGlow(desk.group, 0.01, 2.3, 0.52);
  addContactShadow(desk.group, 1.35, 0.34, 0.5);

  const ensureHolo = () => {
    const canvas = makeTextCanvas();
    drawDispatch(canvas.ctx, worldState.dispatch, false);
    const tex = canvas.tex;
    tex.minFilter = THREE.LinearFilter;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
      opacity: 0.92,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 1.08), mat);
    mesh.position.set(0, 1.2, 0.18);
    mesh.rotation.x = -0.08;
    desk.holo = mesh;
    desk.holoCanvas = canvas;
    desk.holoTexture = tex;
    desk.group.add(mesh);

    const beamGeo = new THREE.BufferGeometry();
    const count = 72;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      arr[i * 3] = (Math.random() - 0.5) * 0.36;
      arr[i * 3 + 1] = Math.random() * 0.05;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 0.28;
    }
    beamGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    desk.beam = new THREE.Points(
      beamGeo,
      new THREE.PointsMaterial({ color: '#67e8f9', size: 0.025, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    desk.group.add(desk.beam);
  };

  const loadDesk = () => {
    if (desk.ready || desk.loading) return;
    desk.loading = true;
    world.setStationStatus('dispatch', 'loading');
    loader.loadAsync('/models/holo-desk.opt.glb').then((gltf) => {
      const root = gltf.scene;
      root.traverse((o) => {
        if (!o.isMesh) return;
        o.frustumCulled = false;
      });
      prepare(root, { width: 1.15 });
      desk.root = root;
      desk.group.add(root);
      ensureHolo();
      desk.ready = true;
      desk.loading = false;
      world.setStationStatus('dispatch', 'ready');
      desk.group.visible = worldState.activeTab === 'dispatch';
      desk.group.userData.root = root;
    }).catch((error) => {
      console.warn('[world] holo desk failed', error);
      desk.loading = false;
      desk.failed = true;
      world.setStationStatus('dispatch', 'failed');
    });
  };

  const redrawHolo = (force = false) => {
    if (!desk.holoCanvas) return;
    const s = worldState.dispatch;
    const key = `${s.name}|${s.email}|${s.subject}|${s.message}|${worldState.dispatchStatus}`;
    if (!force && key === desk.lastDraw) return;
    desk.lastDraw = key;
    drawDispatch(desk.holoCanvas.ctx, s, worldState.dispatchStatus === 'sent');
    desk.holoTexture.needsUpdate = true;
  };

  ///* ------------------------------ placement ------------------------------ */
  const activeAnchorName = () => worldState.activeTab;
  let robotPlaced = false;
  let lastTab = worldState.activeTab;
  let pendingTabPlacement = null;
  let stationWasVisible = {};

  const stationAnchor = () => anchorBox(activeAnchorName());

  const heroTarget = (anchor) => {
    const tab = activeAnchorName();
    const mobile = worldState.isMobile;
    const xPx = tab === 'dispatch'
      ? anchor.r.right - (mobile ? 20 : 16)
      : tab === 'casefiles'
        ? anchor.r.left + anchor.r.width * 0.08
        : tab === 'credentials'
          ? anchor.r.left + anchor.r.width * 0.08
          : anchor.r.left + anchor.r.width * 0.56;
    return toWorld(clamp(xPx, 18, vw - 18), heroLineY());
  };

  // The DOM anchor chooses the initial station X; patrol controls X after that.
  function placeHero(anchor, time) {
    if (!hero.ready || !anchor) return;
    const target = heroTarget(anchor);
    hero.group.position.y = target.y;
    hero.group.position.x = target.x;
    hero.target = target;
    hero.group.rotation.y = damp(hero.group.rotation.y, 0.08, 4, 0.016);
    robotPlaced = true;
  }

  const stopWalking = (settleToIdle = true) => {
    if (hero.action) {
      hero.action.paused = true;
      if (settleToIdle) hero.mixer.setTime(hero.idleTime);
    }
    hero.walking = false;
    world.setFrame({ currentAnimation: 'idle', walkClipRate: 0, groundSpeed: 0 });
  };

  const startWalking = (timeScale = 1, groundSpeed = ROBOT_BASE_WALK_SPEED * timeScale) => {
    if (!hero.action) return;
    hero.action.paused = false;
    hero.action.timeScale = timeScale;
    hero.walking = true;
    world.setFrame({ currentAnimation: 'Take 001', walkClipRate: timeScale, groundSpeed });
  };

  const lookRect = () => {
    if (worldState.focusedField) {
      return document.getElementById(worldState.focusedField)?.getBoundingClientRect() || null;
    }
    if (worldState.hoveredCard?.slug) {
      return world.rectFor(`[data-case-slug="${worldState.hoveredCard.slug}"]`);
    }
    if (worldState.hoveredCredential != null) {
      return world.rectFor(`[data-credential-index="${worldState.hoveredCredential}"]`);
    }
    return null;
  };

  const applyHead = (dt, time) => {
    if (!hero.ready) return;
    const { head, neck, spine } = hero.bones;
    if (!head || !neck) return;
    const cursor = worldState.cursor;
    const rect = lookRect();
    let lookX = null;
    let lookY = null;
    if (rect) {
      lookX = rect.left + rect.width / 2;
      lookY = rect.top + rect.height / 2;
    } else if (cursor.active) {
      lookX = cursor.x;
      lookY = cursor.y;
    }

    let yawTarget = 0;
    let pitchTarget = 0;
    if (lookX != null) {
      hero.group.updateMatrixWorld(true);
      const headWorld = head.getWorldPosition(new THREE.Vector3()).project(camera);
      const headX = (headWorld.x + 1) * 0.5 * vw;
      const headY = (1 - headWorld.y) * 0.5 * vh;
      yawTarget = clamp((lookX - headX) / (vw * 0.36), -0.64, 0.64);
      pitchTarget = clamp((lookY - headY) / (vh * 0.42), -0.3, 0.3);
    }
    if (worldState.scrollVelocity > 0.8) pitchTarget += worldState.scrollDirection * 0.13;
    // Dispatch form: a small nod after each new word.
    const nodAge = (performance.now() - typingNodAt) / 1000;
    if (nodAge >= 0 && nodAge < ROBOT_TYPING_NOD_S) {
      pitchTarget += Math.sin((nodAge / ROBOT_TYPING_NOD_S) * Math.PI) * 0.26;
    }
    if (worldState.idleSeconds > 8 && !hero.walking) {
      yawTarget += Math.sin(time * 0.43) * 0.13 + Math.sin(time * 0.17 + 1.2) * 0.06;
      pitchTarget += Math.sin(time * 0.31) * 0.035;
    }
    hero.lookYaw = damp(hero.lookYaw, yawTarget, 7, dt);
    hero.lookPitch = damp(hero.lookPitch, pitchTarget, 7, dt);
    world.setFrame({ headYaw: hero.lookYaw, headPitch: hero.lookPitch });

    const q = new THREE.Quaternion();
    const qe = new THREE.Euler();
    qe.set(hero.lookPitch * 0.35, hero.lookYaw * 0.38, 0);
    q.setFromEuler(qe);
    neck.quaternion.copy(hero.rest.neck).multiply(q);
    qe.set(hero.lookPitch * 0.72, hero.lookYaw * 0.78, Math.sin(time * 0.7) * 0.012);
    q.setFromEuler(qe);
    head.quaternion.copy(hero.rest.head).multiply(q);

    const breathe = Math.sin(time * 1.15) * 0.008;
    spine.forEach((bone, i) => {
      if (!bone) return;
      const restQ = hero.rest[`spine${i}`];
      if (!restQ) return;
      qe.set(
        breathe * (i + 1) * 0.35 + hero.lookPitch * 0.045,
        hero.lookYaw * 0.035 * i,
        Math.sin(time * 0.9 + i) * 0.004
      );
      q.setFromEuler(qe);
      bone.quaternion.copy(restQ).multiply(q);
    });
  };

  const restoreActionPose = () => {
    actionBasePose.forEach((quaternion, name) => {
      hero.actionBones[name]?.quaternion.copy(quaternion);
    });
    actionBasePose.clear();
  };

  const actionContext = () => {
    const robotScreenX = vw / 2 + (hero.group.position.x - camera.position.x) * pxPerUnit;
    const robotScreenY = vh / 2 - (hero.group.position.y - camera.position.y) * pxPerUnit;
    let targetRect = worldState.hoveredCard?.slug
      ? world.rectFor(`[data-case-slug="${worldState.hoveredCard.slug}"]`)
      : null;

    if (!targetRect) {
      let nearestDistance = Infinity;
      document.querySelectorAll('[data-case-slug]').forEach((card) => {
        const rect = card.getBoundingClientRect();
        if (rect.width < 2 || rect.height < 2) return;
        const centerX = rect.left + rect.width * 0.5;
        const centerY = rect.top + rect.height * 0.5;
        const distance = Math.hypot(centerX - robotScreenX, centerY - robotScreenY);
        if (distance < nearestDistance) {
          nearestDistance = distance;
          targetRect = rect;
        }
      });
    }

    return {
      cardDirection: targetRect && targetRect.left + targetRect.width * 0.5 < robotScreenX ? -1 : 1,
      cursorDirection: worldState.cursor.active ? Math.sign(worldState.cursor.x - robotScreenX) || 1 : 1,
    };
  };

  const applyRobotAction = (dt) => {
    if (
      !hero.ready ||
      (worldState.transition && worldState.transition.phase !== 'walk') ||
      worldState.reducedMotion ||
      worldState.skipMotion
    ) return;
    const pose = updateRobotAction(actionPlayer, dt, actionContext());
    if (!pose) {
      world.setFrame({ actionWeight: 0 });
      return;
    }
    world.setFrame({ actionWeight: pose.weight });

    const euler = new THREE.Euler();
    const delta = new THREE.Quaternion();
    Object.entries(pose.rotations).forEach(([name, rotation]) => {
      const bone = hero.actionBones[name];
      if (!bone) return;
      if (!actionBasePose.has(name)) actionBasePose.set(name, bone.quaternion.clone());
      euler.set(
        (rotation.x || 0) * pose.weight,
        (rotation.y || 0) * pose.weight,
        (rotation.z || 0) * pose.weight
      );
      delta.setFromEuler(euler);
      bone.quaternion.multiply(delta);
    });
    hero.root.updateMatrixWorld(true);
  };

  const pointAt = (target, options = {}) => {
    if (!hero.ready || !hero.stick) return false;
    const duration = options.duration ?? 2.4;
    let contactX = vw / 2;
    let contactY = vh / 2;
    let targetEl = null;

    if (typeof target === 'string') {
      targetEl = document.querySelector(target);
    } else if (target instanceof HTMLElement) {
      targetEl = target;
    }

    const robotScreenX = vw / 2 + (hero.group.position.x - camera.position.x) * pxPerUnit;

    if (targetEl) {
      const r = targetEl.getBoundingClientRect();
      if (robotScreenX < r.left) {
        contactX = r.left;
      } else if (robotScreenX > r.right) {
        contactX = r.right;
      } else {
        contactX = r.left + r.width * 0.5;
      }
      contactY = clamp(r.top + r.height * 0.5, 40, vh - 40);
    } else if (target && typeof target.x === 'number' && typeof target.y === 'number') {
      contactX = target.x;
      contactY = target.y;
    } else {
      return false;
    }

    // Turn robot to face target if it is behind
    const targetDir = contactX < robotScreenX ? -1 : 1;
    if (targetDir !== robotBrain.facing) {
      beginTurn(robotBrain, targetDir);
    }

    const tw = toWorld(contactX, contactY);
    pointing.active = true;
    pointing.targetWorld.set(tw.x, tw.y, 0);
    pointing.contactScreen = { x: contactX, y: contactY };
    pointing.targetElement = targetEl;
    pointing.elapsed = 0;
    pointing.duration = duration;
    pointing.pulsed = false;
    pointing.label = options.label || (targetEl?.dataset?.guide || targetEl?.dataset?.caseSlug || targetEl?.tagName?.toLowerCase() || 'target');

    requestRobotState(robotBrain, ROBOT_STATES.POINTING, { duration, pointTarget: pointing.label, force: true });
    world.setFrame({
      robotState: ROBOT_STATES.POINTING,
      currentAction: 'pointAt',
      pointTarget: pointing.label,
    });
    return true;
  };

  const applyStickPointing = (dt) => {
    if (!hero.ready || !hero.stick || !hero.stickTip) return;

    if (pointing.active) {
      pointing.elapsed += dt;
      const progress = clamp(pointing.elapsed / pointing.duration, 0, 1);
      const fadeIn = smoothstep(pointing.elapsed / 0.4);
      const fadeOut = smoothstep((pointing.duration - pointing.elapsed) / 0.4);
      pointing.currentWeight = Math.min(fadeIn, fadeOut);

      // Contact pulse and DOM outline glow when arm reaches point
      if (pointing.elapsed >= 0.42 && !pointing.pulsed) {
        pointing.pulsed = true;
        world.triggerPointPulse(pointing.contactScreen);
        if (pointing.targetElement) {
          pointing.targetElement.classList.add('robot-target-glow');
          const el = pointing.targetElement;
          setTimeout(() => el.classList.remove('robot-target-glow'), 1000);
        }
      }

      if (progress >= 1) {
        pointing.active = false;
        pointing.currentWeight = 0;
        world.setFrame({ pointTarget: null });
        if (robotBrain.state === ROBOT_STATES.POINTING) {
          requestRobotState(robotBrain, ROBOT_STATES.IDLE, { duration: 0.5, force: true });
        }
        return;
      }
    } else {
      if (pointing.currentWeight > 0.001) {
        pointing.currentWeight = damp(pointing.currentWeight, 0, 8, dt);
      } else {
        pointing.currentWeight = 0;
        return;
      }
    }

    const weight = pointing.currentWeight;
    if (weight <= 0.001) return;

    const { rShoulder, rElbow, rWrist, head, spine } = hero.bones;
    if (!rShoulder || !rElbow || !rWrist) return;

    // Cache rest/animated quaternions into actionBasePose so restoreActionPose resets them each frame
    if (!actionBasePose.has('R_Shoulder_J_048')) actionBasePose.set('R_Shoulder_J_048', rShoulder.quaternion.clone());
    if (!actionBasePose.has('R_Elbow_J_049')) actionBasePose.set('R_Elbow_J_049', rElbow.quaternion.clone());
    if (!actionBasePose.has('R_Wrist_J_050')) actionBasePose.set('R_Wrist_J_050', rWrist.quaternion.clone());
    if (head && !actionBasePose.has('Head_023')) actionBasePose.set('Head_023', head.quaternion.clone());
    const midSpine = spine?.[2];
    if (midSpine && !actionBasePose.has('Spine3_J_018')) actionBasePose.set('Spine3_J_018', midSpine.quaternion.clone());

    hero.root.updateMatrixWorld(true);

    const shoulderWorld = rShoulder.getWorldPosition(new THREE.Vector3());
    const desiredDir = new THREE.Vector3(pointing.targetWorld.x, pointing.targetWorld.y, 0).sub(shoulderWorld);
    if (desiredDir.lengthSq() < 1e-6) return;
    desiredDir.normalize();

    // Direction in shoulder parent space
    const invParent = rShoulder.parent.matrixWorld.clone().invert();
    const desiredDirLocal = desiredDir.clone().transformDirection(invParent).normalize();

    // Baseline stick direction in shoulder parent space
    const currentTip = hero.stickTip.getWorldPosition(new THREE.Vector3());
    const currentGrip = hero.stick.getWorldPosition(new THREE.Vector3());
    const currentDir = currentTip.clone().sub(currentGrip);
    if (currentDir.lengthSq() < 1e-6) return;
    currentDir.normalize();
    const currentDirLocal = currentDir.clone().transformDirection(invParent).normalize();

    const deltaQ = new THREE.Quaternion().setFromUnitVectors(currentDirLocal, desiredDirLocal);

    // Clamped shoulder rotation
    const targetShoulderQ = hero.rest.rShoulder.clone().premultiply(deltaQ);
    rShoulder.quaternion.slerp(targetShoulderQ, 0.72 * weight);

    // Straighten elbow slightly for pointing stance
    const elbowAimQ = hero.rest.rElbow.clone().multiply(
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -0.42 * weight))
    );
    rElbow.quaternion.slerp(elbowAimQ, weight);

    hero.root.updateMatrixWorld(true);

    // Fine wrist alignment to make stick point directly at target
    const updatedTip = hero.stickTip.getWorldPosition(new THREE.Vector3());
    const updatedGrip = hero.stick.getWorldPosition(new THREE.Vector3());
    const updatedDir = updatedTip.clone().sub(updatedGrip);
    if (updatedDir.lengthSq() > 1e-6) {
      updatedDir.normalize();
      const invWristParent = rWrist.parent.matrixWorld.clone().invert();
      const fineDeltaQ = new THREE.Quaternion().setFromUnitVectors(
        updatedDir.clone().transformDirection(invWristParent).normalize(),
        desiredDir.clone().transformDirection(invWristParent).normalize()
      );
      rWrist.quaternion.premultiply(fineDeltaQ);
    }

    // Rotate torso slightly toward target
    if (midSpine) {
      const spineDelta = new THREE.Euler(0, clamp(desiredDir.x * 0.18, -0.25, 0.25) * weight, 0);
      midSpine.quaternion.multiply(new THREE.Quaternion().setFromEuler(spineDelta));
    }

    // Rotate head toward target
    if (head) {
      const headDelta = new THREE.Euler(
        clamp(-desiredDir.y * 0.22, -0.35, 0.35) * weight,
        clamp(desiredDir.x * 0.4, -0.6, 0.6) * weight,
        0
      );
      head.quaternion.multiply(new THREE.Quaternion().setFromEuler(headDelta));
    }

    hero.root.updateMatrixWorld(true);
  };

  // CCD reach. The wrist target is clamped to the arm length so the shoulder
  // never rubber-bands; the page corner is exactly where the hand lands.
  const applyReach = (weight, corner, dt) => {
    if (!hero.ready) return;
    hero.reachWeight = weight;
    if (weight <= 0.001) return;
    hero.group.rotation.y = damp(hero.group.rotation.y, -0.42, 7, dt);
    if (hero.ikSolver && hero.ikTarget) {
      hero.group.updateMatrixWorld(true);
      const shoulder = hero.bones.rShoulder.getWorldPosition(new THREE.Vector3());
      const dir = new THREE.Vector3(corner.x, corner.y, 0).sub(shoulder);
      const max = hero.armLength * 0.98;
      if (dir.length() > max) dir.setLength(max);
      hero.ikTarget.position.copy(shoulder).add(dir);
      hero.ikTarget.updateMatrixWorld(true);
      hero.ikSolver.update(clamp(weight, 0, 1));
      hero.root.updateMatrixWorld(true);
      const wristPosition = hero.bones.rWrist.getWorldPosition(new THREE.Vector3());
      const wristTarget = new THREE.Vector3(corner.x, corner.y, 0);
      world.setFrame({
        wristError: wristPosition.distanceTo(wristTarget),
      });
      return;
    }
    // Keyed fallback used only if the rig has no usable IK chain.
    const { rShoulder, rElbow, rWrist } = hero.bones;
    const q = new THREE.Quaternion();
    const qe = new THREE.Euler();
    if (rShoulder) {
      qe.set(-0.95 * weight, 0, 0.55 * weight);
      q.setFromEuler(qe);
      rShoulder.quaternion.copy(hero.rest.rShoulder).multiply(q);
    }
    if (rElbow) {
      qe.set(0, 0, -0.55 * weight);
      q.setFromEuler(qe);
      rElbow.quaternion.copy(hero.rest.rElbow).multiply(q);
    }
    if (rWrist) {
      qe.set(0.25 * weight, 0, 0);
      q.setFromEuler(qe);
      rWrist.quaternion.copy(hero.rest.rWrist).multiply(q);
    }
    hero.root.updateMatrixWorld(true);
    if (rWrist) {
      const wristPosition = rWrist.getWorldPosition(new THREE.Vector3());
      const wristTarget = new THREE.Vector3(corner.x, corner.y, 0);
      world.setFrame({
        wristError: wristPosition.distanceTo(wristTarget),
      });
    }
  };

  const finishTransition = () => {
    worldState.transition = null;
    Object.assign(actionPlayer, createRobotActionPlayer());
    actionBasePose.clear();
    hero.reachWeight = 0;
    hero.walking = false;
    if (hero.action) {
      hero.action.paused = true;
      hero.mixer.setTime(hero.idleTime);
    }
    const anchor = stationAnchor();
    if (anchor) placeHero(anchor, performance.now() / 1000);
    if (hero.root) hero.root.updateMatrixWorld(true);
    world.setFrame({
      robotState: ROBOT_STATES.IDLE,
      currentAnimation: 'idle',
      wristError: 0,
    });
    resetRobotBrain(robotBrain, hero.group.position.x, hero.group.rotation.y);
    world.setTransition(null);
  };

  const updateTransition = (now, dt) => {
    const tr = worldState.transition;
    if (!tr) return false;
    const t = (now * 1000 - tr.startedAt) / 1000;
    if (t >= tr.total) {
      finishTransition();
      return false;
    }

    if (t < tr.walkDuration) {
      tr.phase = 'walk';
      const dx = tr.stage.x - hero.group.position.x;
      const dy = tr.stage.y - hero.group.position.y;
      const dist = Math.hypot(dx, dy);
      if (!hero.walking && dist > 0.02) startWalking(1.8, WALK_SPEED);
      if (hero.walking) hero.mixer?.update(dt);
      if (dist > 0.005) {
        const step = Math.min(dist, WALK_SPEED * dt);
        hero.group.position.x += (dx / dist) * step;
        hero.group.position.y += (dy / dist) * step;
        hero.facing = dx >= 0 ? 1 : -1;
        hero.group.rotation.y = damp(hero.group.rotation.y, hero.facing > 0 ? 0 : Math.PI, 8, dt);
      }
      world.setFrame({ robotState: ROBOT_STATES.WALK, currentAction: 'tabWalk' });
      return true;
    }

    if (hero.walking) stopWalking(false);
    hero.group.position.set(tr.stage.x, tr.stage.y, 0);

    let weight = 1;
    if (t < tr.flipAt) {
      tr.phase = 'reach';
      const p = clamp((t - tr.walkDuration) / Math.max(0.01, tr.flipAt - tr.walkDuration), 0, 1);
      weight = p * p * (3 - 2 * p);
      world.setFrame({ robotState: ROBOT_STATES.INTERACT, currentAction: 'pageReach' });
    } else if (t < tr.flipAt + FLIP_HOLD) {
      tr.phase = 'flip';
      weight = 1;
      world.setFrame({ robotState: ROBOT_STATES.INTERACT, currentAction: 'pageReach' });
    } else {
      tr.phase = 'retract';
      const p = clamp((t - tr.flipAt - FLIP_HOLD) / RETRACT_TIME, 0, 1);
      weight = 1 - p * p * (3 - 2 * p);
      world.setFrame({ robotState: ROBOT_STATES.INTERACT, currentAction: 'pageRetract' });
    }

    // After the sheet is over the page, the committed anchor is under the
    // turning paper: move the unit there without a visible teleport.
    if (worldState.activeTab === tr.toTab) {
      const anchor = stationAnchor();
      if (anchor && t >= tr.flipAt + 0.18) {
        const target = heroTarget(anchor);
        hero.group.position.set(target.x, target.y, 0);
        hero.target = target;
      }
    }

    applyReach(weight, tr.corner, dt);
    return true;
  };

  const beginTabTransition = (toTab) => {
    if (worldState.transition) {
      const elapsed = performance.now() - worldState.transition.startedAt;
      if (elapsed < worldState.transition.total * 1000) return null;
      finishTransition();
    }
    if (!hero.ready || worldState.isMobile || worldState.reducedMotion || worldState.skipMotion) return null;
    const page = world.rectFor('[data-world-corner]');
    if (!page) return null;
    const fromDispatch = worldState.activeTab === 'dispatch';
    const corner = toWorld(page.right - 18, page.top + 18);
    const stagePx = {
      x: clamp(page.right - 22, 36, vw - 24),
      y: heroLineY(),
    };
    const stage = toWorld(stagePx.x, stagePx.y);
    if (fromDispatch) {
      hero.group.visible = true;
      robotPlaced = true;
    }
    const dist = Math.hypot(stage.x - hero.group.position.x, stage.y - hero.group.position.y);
    const walkDuration = Math.max(0.36, dist / WALK_SPEED);
    const reachAt = walkDuration;
    const flipAt = reachAt + REACH_TIME;
    const total = flipAt + FLIP_HOLD + RETRACT_TIME + 0.16;
    const transition = {
      toTab,
      fromTab: worldState.activeTab,
      phase: 'walk',
      startedAt: performance.now(),
      walkDuration,
      reachAt,
      flipAt,
      total,
      stage,
      corner,
    };
    worldState.transition = transition;
    stopRobotAction(actionPlayer);
    resetRobotBrain(robotBrain, hero.group.position.x, hero.group.rotation.y);
    hero.reachWeight = 0;
    startWalking(1.8, WALK_SPEED);
    world.setTransition(transition);
    world.setFrame({ robotState: ROBOT_STATES.WALK, currentAction: 'tabWalk' });
    return { flipAt: Math.round(flipAt * 1000), total: Math.round(total * 1000) };
  };
  world.beginTabTransition = beginTabTransition;

  const updateBench = (anchor, dt, time) => {
    if (!bench.ready) return;
    const active = worldState.activeTab === 'casefiles';
    bench.group.visible = active;
    if (!active) return;
    if (!anchor) { bench.group.visible = false; return; }
    const desiredWidth = clamp(anchor.width * (worldState.isMobile ? 0.98 : 0.86), 1.2, 6.2);
    const s = desiredWidth / Math.max(0.2, bench.baseWidth);
    bench.group.scale.setScalar(damp(bench.group.scale.x || s, s, 8, dt));
    bench.group.position.x = damp(bench.group.position.x, anchor.center.x, 7, dt);
    bench.group.position.y = damp(bench.group.position.y, stationLaneY('casefiles', anchor, 18) + 0.06, 7, dt);
    bench.group.rotation.y = damp(bench.group.rotation.y, -0.06, 5, dt);
    if (bench.live) {
      const inv = 1 / bench.group.scale.x;
      bench.live.scale.setScalar(inv);
      bench.live.position.set(0, 1.2 * inv, 0.18 * inv);
    }
    if (!bench.metrics) {
      bench.group.updateMatrixWorld(true);
      const deskBox = new THREE.Box3().setFromObject(bench.group.userData.root || bench.group);
      const monitorBox = new THREE.Box3().setFromObject(bench.live);
      const deskSize = deskBox.getSize(new THREE.Vector3());
      const monitorSize = monitorBox.getSize(new THREE.Vector3());
      bench.metrics = {
        asset: 'computer.opt.glb',
        meshes: 'Object_0…Object_39 meshes (centre workstation kept)',
        monitorMaterial: 'material_30 / material_31',
        desk: { w: deskSize.x, h: deskSize.y, d: deskSize.z },
        monitor: { w: monitorSize.x, h: monitorSize.y, d: monitorSize.z },
        baseWidth: bench.baseWidth,
        fitScale: bench.group.scale.x,
      };
      world.setFrame({ benchMetrics: bench.metrics });
    }
    const wanted = (worldState.hoveredCard || worldState.casePreview)?.image || null;
    // Do not gate this on pendingSrc: when the pointer leaves while a texture
    // is still loading, pendingSrc is the old image and a null wanted must be
    // allowed through so the screen returns to the HUD.
    if ((wanted || 'hud') !== (bench.current || 'hud')) {
      setBenchImage(wanted);
    }
    bench.uniforms.uTime.value = time;
    const typingAtBench = (
      robotBrain.state === ROBOT_STATES.STOP_ACTION || robotBrain.state === ROBOT_STATES.SEATED
    ) && robotBrain.currentAction === 'typingAtDesk';
    const monitorMode = typingAtBench ? 'code' : 'hud';
    if (bench.hudState !== monitorMode || bench.screenState !== bench.current) {
      bench.hudState = monitorMode;
      bench.screenState = bench.current;
      world.setFrame({ monitorMode, benchScreen: bench.current });
    }
    if (bench.hud && time >= (bench.nextHud || 0)) {
      bench.hud.draw(time, monitorMode);
      bench.hud.texture.needsUpdate = true;
      bench.nextHud = time + 1 / 12;
    }

    if (bench.fade != null) {
      bench.fade = Math.min(1, bench.fade + dt * 4);
      bench.uniforms.uMix.value = bench.fade;
      if (bench.fade >= 1) {
        bench.uniforms.uTexA.value = bench.uniforms.uTexB.value;
        bench.uniforms.uMix.value = 0;
        bench.fade = null;
      }
    }
  };

  // Real stand point beside the centre workstation kept from computer.opt.glb.
  // The bench width is its measured baseWidth multiplied by the live DOM fit
  // scale; the unit stands just outside one edge and faces the monitor.
  const benchStandInfo = () => {
    if (!bench.ready || !bench.group.visible) return null;
    const page = world.rectFor('[data-world-corner]') || { left: 0, right: vw };
    const leftPx = clamp(page.left + ROBOT_PATROL_MARGIN_PX, 40, vw - 40);
    const rightPx = clamp(page.right - ROBOT_PATROL_MARGIN_PX, 40, vw - 40);
    const benchWidthPx = Math.max(80, bench.baseWidth * bench.group.scale.x * pxPerUnit);
    const centerPx = vw / 2 + (bench.group.position.x - camera.position.x) * pxPerUnit;
    // Stand near the monitor, not at the far end of a full-width desk. The
    // offset is capped so the point-at-monitor pose reads even on mobile.
    const offsetPx = clamp(benchWidthPx * 0.16, 88, 170);
    let standPx = centerPx + offsetPx;
    if (standPx > rightPx - 16) standPx = centerPx - offsetPx;
    standPx = clamp(standPx, leftPx, rightPx);
    return {
      screenPx: standPx,
      worldX: toWorld(standPx, vh).x,
      face: standPx <= centerPx ? 1 : -1,
      monitorScreenX: centerPx,
    };
  };

  const hideKeeperBeam = () => {
    keeper.beamOpacity = 0;
    keeper.beamTarget = null;
    if (keeper.beam) { keeper.beam.visible = false; keeper.beam.material.opacity = 0; }
    if (keeper.beamScan) { keeper.beamScan.visible = false; keeper.beamScan.material.opacity = 0; }
    if (keeper.beamTip) { keeper.beamTip.visible = false; keeper.beamTip.material.opacity = 0; }
    world.setFrame({ keeperBeam: 0, keeperScan: null });
  };

  const updateKeeper = (anchor, dt, time) => {
    if (!keeper.ready) return;
    const active = worldState.activeTab === 'credentials';
    keeper.group.visible = active;
    if (!active || !anchor) {
      if (!active) hideKeeperBeam();
      keeper.group.visible = false;
      return;
    }
    const targetScale = clamp((anchor.height * pxPerUnit) / 190, 1.0, 1.6);
    keeper.group.scale.setScalar(damp(keeper.group.scale.x || targetScale, targetScale, 6, dt));
    keeper.group.position.x = damp(keeper.group.position.x, anchor.center.x + 50 / pxPerUnit, 6, dt);
    keeper.group.position.y = damp(keeper.group.position.y, stationLaneY('credentials', anchor, 18) + 0.12 + (1 - keeper.presence) * -0.18, 5, dt);
    keeper.group.rotation.y = damp(keeper.group.rotation.y, clamp((worldState.cursor.nx || 0) * 0.22 - 0.08, -0.24, 0.18), 4, dt);
    keeper.group.rotation.x = damp(keeper.group.rotation.x, clamp(-(worldState.cursor.ny || 0) * 0.06, -0.09, 0.09), 4, dt);
    keeper.presence = damp(keeper.presence, 1, 3, dt);
    const pulse = worldState.hoveredCredential != null ? 0.09 : 0;
    keeper.materials.forEach((m) => {
      m.opacity = damp(m.opacity, 0.96 * keeper.presence, 4, dt);
      m.emissiveIntensity = 1.7 + pulse + Math.sin(time * 1.6) * 0.08;
    });
    if (keeper.halo) {
      keeper.halo.material.opacity = damp(keeper.halo.material.opacity, 0.48 * keeper.presence, 4, dt);
      keeper.halo.rotation.z = Math.sin(time * 0.4) * 0.08;
    }
    keeper.auraMaterials.forEach((m) => {
      m.opacity = damp(m.opacity, (worldState.isMobile ? 0.05 : 0.09) * keeper.presence, 4, dt);
    });

    // Touch devices fire pointerenter but never pointerleave, so on mobile only
    // show the scan for the click pulse instead of leaving it stuck on screen.
    const scanAge = (performance.now() - worldState.credentialPulse) / 1000;
    const row = worldState.hoveredCredential != null && (!worldState.isMobile || scanAge < 0.9)
      ? world.rectFor(`[data-credential-index="${worldState.hoveredCredential}"]`)
      : null;
    const cursor = worldState.cursor;
    const v = keeper._v || (keeper._v = new THREE.Vector3());

    // Look target in screen pixels: the inspected record, else the cursor.
    let lookX = null;
    let lookY = null;
    if (row) {
      lookX = row.left + 18;
      lookY = row.top + Math.min(row.height * 0.5, 44);
    } else if (cursor.active) {
      lookX = cursor.x;
      lookY = cursor.y;
    }

    // Head: the helmet + hood turn together around the neck pivot.
    if (keeper.head) {
      keeper.head.updateMatrixWorld(true);
      const headWorld = keeper.head.getWorldPosition(v);
      const headPx = headWorld.x * pxPerUnit + vw / 2;
      const headPy = vh / 2 - headWorld.y * pxPerUnit;
      let yaw = Math.sin(time * 0.55) * 0.045;
      let pitch = Math.sin(time * 0.42 + 1.2) * 0.02;
      if (lookX != null) {
        yaw = clamp((lookX - headPx) / (vw * 0.62), -0.36, 0.36);
        pitch = clamp((lookY - headPy) / (vh * 0.5), -0.16, 0.2);
      }
      keeper.head.rotation.y = damp(keeper.head.rotation.y, yaw, 6, dt);
      keeper.head.rotation.x = damp(keeper.head.rotation.x, pitch, 6, dt);
    }

    if (keeper.eyes) {
      const base = keeper.eyeRest || keeper.eyeBase || keeper.eyes.position;
      let dx = 0;
      let dy = 0;
      if (lookX != null) {
        const eyeWorld = keeper.eyes.getWorldPosition(v);
        const eyePx = eyeWorld.x * pxPerUnit + vw / 2;
        const eyePy = vh / 2 - eyeWorld.y * pxPerUnit;
        dx = clamp((lookX - eyePx) / vw * 0.11, -0.032, 0.032);
        dy = clamp((lookY - eyePy) / vh * 0.09, -0.024, 0.024);
      }
      keeper.eyes.position.x = damp(keeper.eyes.position.x, base.x + dx, 8, dt);
      keeper.eyes.position.y = damp(keeper.eyes.position.y, base.y + dy, 8, dt);
      const age = (performance.now() - worldState.credentialPulse) / 1000;
      const flash = age >= 0 && age < 0.65 ? Math.sin((age / 0.65) * Math.PI) : 0;
      const glow = row ? 1 : 0.62;
      keeper.eyeMaterial.opacity = clamp(glow + flash * 0.5, 0, 1);
      keeper.eyeMaterial.color.setRGB(0.72 + flash * 0.3, 0.98, 1);
      keeper.eyeLight.intensity = 0.55 + flash * 2.4;

      // Scan beam: eyes → inspected record. Off when nothing is hovered.
      if (row && keeper.beam) {
        keeper.eyes.updateMatrixWorld(true);
        const from = keeper.eyes.getWorldPosition(v);
        const sx = from.x * pxPerUnit + vw / 2;
        const sy = vh / 2 - from.y * pxPerUnit;
        const ex = clamp(row.left + 30, 8, vw - 8);
        const ey = clamp(row.top + Math.min(row.height * 0.5, 44), 8, vh - 8);
        const a = toWorld(sx, sy);
        const b = toWorld(ex, ey);
        const dxw = b.x - a.x;
        const dyw = b.y - a.y;
        const len = Math.max(0.0001, Math.hypot(dxw, dyw));
        const flashAge = (performance.now() - worldState.credentialPulse) / 1000;
        const clickFlash = flashAge >= 0 && flashAge < 0.7
          ? Math.sin((flashAge / 0.7) * Math.PI)
          : 0;
        keeper.beam.visible = true;
        keeper.beam.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, 0.55);
        keeper.beam.rotation.z = Math.atan2(dyw, dxw);
        keeper.beam.scale.set(len, 0.055 + clickFlash * 0.03, 1);
        keeper.beamOpacity = damp(
          keeper.beamOpacity,
          (0.6 + clickFlash * 0.4) * keeper.presence,
          9,
          dt
        );
        keeper.beam.material.opacity = keeper.beamOpacity * (0.78 + 0.22 * Math.sin(time * 11));

        // Emitter flare where the beam lands.
        keeper.beamTip.visible = true;
        keeper.beamTip.position.set(b.x, b.y, 0.56);
        const tipScale = 0.1 + clickFlash * 0.05;
        keeper.beamTip.scale.setScalar(tipScale);
        keeper.beamTip.material.opacity = keeper.beamOpacity * 0.8;

        // A bright packet travels the beam, reading as an active scan.
        const t = worldState.reducedMotion ? 1 : (time * 0.85) % 1;
        keeper.beamScan.visible = true;
        keeper.beamScan.position.set(a.x + dxw * t, a.y + dyw * t, 0.56);
        keeper.beamScan.scale.setScalar(0.06);
        keeper.beamScan.material.opacity = keeper.beamOpacity * (0.9 - 0.25 * t);
        keeper.beamTarget = { x: ex, y: ey };
      } else if (keeper.beam) {
        keeper.beamOpacity = damp(keeper.beamOpacity, 0, 10, dt);
        const gone = keeper.beamOpacity < 0.01;
        keeper.beam.visible = !gone;
        keeper.beam.material.opacity = gone ? 0 : keeper.beamOpacity;
        keeper.beamScan.visible = !gone;
        keeper.beamScan.material.opacity = gone ? 0 : keeper.beamOpacity * 0.7;
        keeper.beamTip.visible = !gone;
        keeper.beamTip.material.opacity = gone ? 0 : keeper.beamOpacity * 0.8;
        if (gone) keeper.beamTarget = null;
      }
    }

    world.setFrame({
      keeperHeadYaw: keeper.head ? keeper.head.rotation.y : 0,
      keeperHeadPitch: keeper.head ? keeper.head.rotation.x : 0,
      keeperBeam: keeper.beam ? keeper.beam.material.opacity : 0,
      keeperScan: keeper.beamTarget,
    });
  };

  const updateDesk = (anchor, dt, time) => {
    if (!desk.ready) return;
    const active = worldState.activeTab === 'dispatch';
    desk.group.visible = active;
    if (!active) return;
    if (!anchor) { desk.group.visible = false; return; }
    const targetScale = clamp((anchor.width * 0.82) / 1.15, 1.2, 2.2);
    desk.group.scale.setScalar(damp(desk.group.scale.x || targetScale, targetScale, 6, dt));
    desk.group.position.x = damp(desk.group.position.x, anchor.center.x, 6, dt);
    desk.group.position.y = damp(desk.group.position.y, stationLaneY('dispatch', anchor, 18) + 0.03, 6, dt);
    desk.group.rotation.y = damp(desk.group.rotation.y, -0.12, 4, dt);
    if (desk.holo) {
      // The desk group is scaled to the DOM anchor; counter-scale the readout
      // so it stays a legible panel above the desk instead of a billboard.
      const inv = 1 / desk.group.scale.x;
      desk.holo.scale.setScalar(inv);
      desk.holo.material.opacity = 0.9 + Math.sin(time * 1.8) * 0.05;
      desk.holo.position.y = (1.3 + Math.sin(time * 1.2) * 0.018) * inv;
    }
    redrawHolo();
    if (worldState.dispatchStatus === 'sent' && desk.lastStatus !== 'sent') {
      desk.beamLife = 0.001;
      const pos = desk.beam?.geometry.attributes.position;
      if (pos) {
        for (let i = 0; i < pos.count; i += 1) {
          pos.setY(i, Math.random() * 0.05);
        }
        pos.needsUpdate = true;
      }
    }
    desk.lastStatus = worldState.dispatchStatus;
    if (desk.beam) {
      if (desk.beamLife > 0) {
        desk.beamLife += dt;
        desk.beam.material.opacity = clamp(1 - desk.beamLife / 1.8, 0, 1) * 0.9;
        const pos = desk.beam.geometry.attributes.position;
        for (let i = 0; i < pos.count; i += 1) {
          pos.setY(i, pos.getY(i) + dt * (0.8 + (i % 7) * 0.08));
          if (pos.getY(i) > 1.8) pos.setY(i, 0.03);
        }
        pos.needsUpdate = true;
        if (desk.beamLife > 2.2) desk.beamLife = 0;
      } else desk.beam.material.opacity = 0;
    }
  };

  const updateStations = (dt, time) => {
    const anchor = stationAnchor();
    updateBench(anchor, dt, time);
    updateKeeper(anchor, dt, time);
    updateDesk(anchor, dt, time);
    if (hero.ready) {
      const transitioning = !!worldState.transition;
      if (!anchor) {
        hero.group.visible = false;
      } else {
        hero.group.visible = true;
        if (!transitioning) {
          if (pendingTabPlacement === worldState.activeTab) {
            // The new sheet has mounted (its anchor is now measurable): put the
            // character on its station without making navigation wait for it.
            placeHero(anchor, time);
            resetRobotBrain(robotBrain, hero.group.position.x, hero.group.rotation.y);
            pendingTabPlacement = null;
          } else if (!robotBrain.initialized) {
            placeHero(anchor, time);
            resetRobotBrain(robotBrain, hero.group.position.x, hero.group.rotation.y);
          } else {
            hero.group.position.y = heroLineY();
          }
        }
      }
    }
  };

  let typingTargetWorldX = null;

  const typingAnchorPx = () => {
    if (worldState.activeTab !== 'dispatch' || !worldState.isTyping || !worldState.focusedField) return null;
    const field = document.getElementById(worldState.focusedField);
    const rect = field?.getBoundingClientRect() || world.rectFor('[data-world-corner]');
    if (!rect) return null;
    return rect.left - 58;
  };

  const updateRobotPatrol = (dt) => {
    if (!hero.ready || worldState.transition) return;
    const anchor = stationAnchor();
    if (!anchor) return;

    const page = world.rectFor('[data-world-corner]') || { left: 0, right: vw };
    const leftPx = clamp(page.left + ROBOT_PATROL_MARGIN_PX, 40, vw - 40);
    const rightPx = clamp(page.right - ROBOT_PATROL_MARGIN_PX, 40, vw - 40);
    const groundY = heroLineY();
    const robotHeightPx = hero.modelHeight * hero.group.scale.y * pxPerUnit;
    // Screen position of the robot for cursor-proximity gating (Phase D).
    const robotScreenX = vw / 2 + (hero.group.position.x - camera.position.x) * pxPerUnit;
    const robotScreenY = vh / 2 - (hero.group.position.y - camera.position.y) * pxPerUnit;
    robotScreen.x = robotScreenX;
    robotScreen.y = robotScreenY;
    robotScreen.heightPx = robotHeightPx;
    const cursorDistance = worldState.cursor.active
      ? Math.hypot(
        worldState.cursor.x - robotScreenX,
        worldState.cursor.y - (robotScreenY - robotHeightPx * 0.5)
      )
      : null;
    const cursorNear = cursorDistance != null && cursorDistance < ROBOT_CURSOR_NEAR_PX;
    const cursorDirection = worldState.cursor.active
      ? Math.sign(worldState.cursor.x - robotScreenX) || 1
      : 1;
    const motionDisabled = worldState.reducedMotion || worldState.skipMotion || !hero.actionRigReady;

    // Dispatch typing owns attention: walk next to the form, face it, and hold
    // the watch state until the field loses focus.
    const typingPx = motionDisabled ? null : typingAnchorPx();
    if (typingPx != null) {
      typingTargetWorldX = toWorld(clamp(typingPx, leftPx, rightPx), vh).x;
      robotBrain.suppressGreeting = true;
      const nearTarget = Math.abs(typingTargetWorldX - hero.group.position.x) < 0.06;
      const alreadyWatching = robotBrain.state === ROBOT_STATES.STOP_ACTION && robotBrain.currentAction === 'watchForm';
      if (alreadyWatching && Math.abs(typingTargetWorldX - hero.group.position.x) > 0.25) {
        sendRobotTo(robotBrain, typingTargetWorldX, { action: 'watchForm', duration: 2, speed: 1.8 });
      } else if (!alreadyWatching && (!nearTarget || robotBrain.state !== ROBOT_STATES.WALK)) {
        if (Math.abs((robotBrain.targetX ?? 0) - typingTargetWorldX) > 0.02 || robotBrain.state !== ROBOT_STATES.WALK) {
          sendRobotTo(robotBrain, typingTargetWorldX, { action: 'watchForm', duration: 2, speed: 1.8 });
        }
      }
      if (alreadyWatching) robotBrain.stateRemaining = Math.max(robotBrain.stateRemaining, 1.2);
    } else {
      robotBrain.suppressGreeting = false;
      typingTargetWorldX = null;
      typingWordCount = 0;
      lastTypedField = null;
    }

    // Phase 2: Cursor Trail / Follow Cursor
    const isTouchDevice = worldState.isMobile || (typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches);
    const cursorRecentlyMoved = worldState.cursor.active && (performance.now() - lastCursorMovedAt < 2200);
    const canStartFollow = (
      !isTouchDevice &&
      !motionDisabled &&
      cursorRecentlyMoved &&
      performance.now() >= followCooldownUntil &&
      (robotBrain.state === ROBOT_STATES.IDLE || robotBrain.state === ROBOT_STATES.WALK) &&
      robotBrain.state !== ROBOT_STATES.INTERACT &&
      robotBrain.state !== ROBOT_STATES.SEATED &&
      robotBrain.state !== ROBOT_STATES.POINTING &&
      robotBrain.state !== ROBOT_STATES.EASTER_EGG &&
      typingPx == null
    );

    if (canStartFollow && robotBrain.state === ROBOT_STATES.IDLE && robotBrain.stateRemaining <= dt && Math.random() < 0.15) {
      const followDur = 3 + Math.random() * 3;
      requestRobotState(robotBrain, ROBOT_STATES.FOLLOW_CURSOR, {
        duration: followDur,
        currentAction: 'followCursor',
      });
      followCooldownUntil = performance.now() + (20 + Math.random() * 20) * 1000;
    }

    if (robotBrain.state === ROBOT_STATES.FOLLOW_CURSOR) {
      const curX = worldState.cursor.x;
      const robX = vw / 2 + (hero.group.position.x - camera.position.x) * pxPerUnit;
      const faceDir = Math.sign(curX - robX) || 1;
      const targetPx = clamp(curX > robX ? curX - 60 : curX + 60, leftPx, rightPx);
      robotBrain.targetX = toWorld(targetPx, vh).x;
      beginTurn(robotBrain, faceDir);
    }

    const result = updateRobotBrain(robotBrain, {
      positionX: hero.group.position.x,
      deltaSeconds: dt,
      leftBound: toWorld(Math.min(leftPx, rightPx), vh).x,
      rightBound: toWorld(Math.max(leftPx, rightPx), vh).x,
      baseSpeed: ROBOT_BASE_WALK_SPEED,
      stopActions: ROBOT_ACTION_NAMES,
      motionDisabled,
      cursorNear: cursorNear && typingPx == null,
      cursorDirection,
    });

    hero.group.position.x = result.positionX;
    hero.group.position.y = groundY;
    hero.group.rotation.y = result.yaw;
    if (actionPlayer.name === 'jumpBack' && !actionPlayer.releasing) {
      hero.group.position.y = groundY
        + Math.sin(clamp(actionPlayer.progress, 0, 1) * Math.PI) * ROBOT_JUMP_BACK_HEIGHT;
    }

    const walking = result.state === ROBOT_STATES.WALK
      || result.state === ROBOT_STATES.EXIT
      || (result.state === ROBOT_STATES.FOLLOW_CURSOR && result.currentAction === 'walk')
      || (result.state === ROBOT_STATES.ANOMALY_CHASE && result.currentAction === 'walk');
    if (walking && hero.action) {
      if (!hero.walking || hero.action.timeScale !== result.speedMultiplier) {
        startWalking(result.speedMultiplier, ROBOT_BASE_WALK_SPEED * result.speedMultiplier);
      }
      hero.mixer?.update(dt);
    } else if (hero.walking) {
      stopWalking(result.state !== ROBOT_STATES.STOP_ACTION);
    }

    if (motionDisabled) {
      Object.assign(actionPlayer, createRobotActionPlayer());
      world.setFrame({ actionWeight: 0 });
    } else if (
      (
        result.state === ROBOT_STATES.STOP_ACTION ||
        result.state === ROBOT_STATES.SEATED ||
        result.state === ROBOT_STATES.EASTER_EGG ||
        result.state === ROBOT_STATES.ANOMALY_SPOT ||
        result.state === ROBOT_STATES.ANOMALY_STRIKE ||
        result.state === ROBOT_STATES.ANOMALY_AFTERMATH ||
        result.state === ROBOT_STATES.BUG_TAP
      ) &&
      ROBOT_ACTION_NAMES.includes(result.currentAction)
    ) {
      if (actionPlayer.name === result.currentAction && !actionPlayer.releasing) {
      } else if (actionPlayer.name) {
        if (!actionPlayer.releasing) stopRobotAction(actionPlayer);
      } else {
        startRobotAction(actionPlayer, result.currentAction, Math.max(0.5, robotBrain.stateRemaining));
      }
    } else if (actionPlayer.name && !actionPlayer.releasing) {
      stopRobotAction(actionPlayer);
    }

    const screenX = vw / 2 + (hero.group.position.x - camera.position.x) * pxPerUnit;
    const screenY = vh / 2 - (hero.group.position.y - camera.position.y) * pxPerUnit;
    const targetX = vw / 2 + (result.targetX - camera.position.x) * pxPerUnit;

    // Phase E: some patrol trips choose the Case Files bench as their
    // destination. He walks to the monitor stand point, faces it, and either
    // types (live code on the CanvasTexture) or perches at the desk edge.
    const startedWalk = result.state === ROBOT_STATES.WALK && lastPatrolState !== ROBOT_STATES.WALK;
    lastPatrolState = result.state;
    if (
      startedWalk &&
      !motionDisabled &&
      !robotBrain.pendingAction &&
      typingPx == null &&
      worldState.activeTab === 'casefiles' &&
      performance.now() - lastBenchVisitAt > 14000
    ) {
      const stand = benchStandInfo();
      if (stand && Math.random() < 0.32) {
        const seated = Math.random() < 0.35;
        lastBenchVisitAt = performance.now();
        sendRobotTo(robotBrain, stand.worldX, {
          action: seated ? 'sitAtDesk' : 'typingAtDesk',
          duration: seated ? 4 + Math.random() * 4 : 7,
          state: seated ? ROBOT_STATES.SEATED : null,
          face: stand.face,
          speed: 1.15,
        });
        lastPatrolState = ROBOT_STATES.WALK;
      }
    }

    if (result.state === ROBOT_STATES.GUIDE_STOP) {
      hero.group.visible = false;
    } else if (hero.ready && !hero.group.visible) {
      hero.group.visible = true;
    }

    if (result.state === ROBOT_STATES.STOP_ACTION && result.currentAction === 'guidePoint' && pendingGuideTarget) {
      const { el, caption } = pendingGuideTarget;
      pendingGuideTarget = null;
      if (el && document.body.contains(el)) {
        pointAt(el, { duration: 2.6, label: el.dataset?.guide || 'guide' });
        if (caption) showRobotBubble(caption);
      }
    }

    if (robotClickTimes.length > 0 && performance.now() - robotClickTimes[robotClickTimes.length - 1] > ROBOT_CLICK_WINDOW_MS) {
      robotClickTimes = [];
      robotBrain.easterEggClicks = 0;
    }

    world.setFrame({
      robotState: result.state,
      currentAction: result.currentAction,
      speedProfile: result.speedProfile,
      facingYaw: result.yaw,
      positionX: screenX,
      targetX,
      cursorDistance,
      robotFeetY: screenY,
      robotHeightPx,
      followTimer: result.followTimer || 0,
      easterEggClicks: robotBrain.easterEggClicks || 0,
      guideMode: robotBrain.guideMode,
      visitCount: worldState.visitCount || 1,
    });
  };

  // ---------- Phase D interaction helpers ----------
  const ROBOT_CLICK_REACTIONS = ['wave', 'jumpBack', 'pointAtNearestCard', 'spinHead'];

  const showRobotBubble = (text) => {
    world.speak(text, ROBOT_BUBBLE_S * 1000);
  };

  const triggerRobotReaction = (name) => {
    if (
      !hero.ready ||
      !hero.actionRigReady ||
      worldState.reducedMotion ||
      worldState.skipMotion ||
      worldState.transition
    ) return;
    if (name === 'pointAtNearestCard') {
      const card = worldState.hoveredCard
        ? document.querySelector(`[data-case-slug="${worldState.hoveredCard.slug}"]`)
        : (document.querySelector('[data-case-slug]') || document.querySelector('[data-guide]'));
      if (card) {
        pointAt(card);
        return;
      }
    }
    if (!ROBOT_ACTION_NAMES.includes(name)) return;
    requestRobotState(robotBrain, ROBOT_STATES.STOP_ACTION, {
      currentAction: name,
      duration: getRobotActionDuration(name),
    });
    // Restart the action player immediately so a second click does not wait
    // for the previous action's release blend.
    Object.assign(actionPlayer, createRobotActionPlayer());
    startRobotAction(actionPlayer, name, getRobotActionDuration(name));
    // A click is also attention: hold the greeting latch so proximity does not
    // immediately replace the chosen reaction with a wave.
    robotBrain.waveLatchNear = true;
    robotBrain.waveResumeAt = null;
    world.setFrame({ robotState: ROBOT_STATES.STOP_ACTION, currentAction: name });
  };

  const triggerEasterEgg = () => {
    const line = ROBOT_EASTER_EGG_LINES[Math.floor(Math.random() * ROBOT_EASTER_EGG_LINES.length)];
    showRobotBubble(line);
    const height = robotScreen.heightPx || heroLineHeightPx();
    world.triggerEasterEggBurst({ x: robotScreen.x, y: robotScreen.y - height * 0.65 });
    if (worldState.reducedMotion || worldState.skipMotion || !hero.actionRigReady) {
      return;
    }
    const dur = getRobotActionDuration('easterEggBow');
    requestRobotState(robotBrain, ROBOT_STATES.EASTER_EGG, {
      currentAction: 'easterEggBow',
      duration: dur,
      force: true,
    });
    Object.assign(actionPlayer, createRobotActionPlayer());
    startRobotAction(actionPlayer, 'easterEggBow', dur);
    robotBrain.waveLatchNear = true;
    robotBrain.waveResumeAt = null;
    world.setFrame({ robotState: ROBOT_STATES.EASTER_EGG, currentAction: 'easterEggBow' });
  };

  const handleRobotPointerDown = (event) => {
    if (!hero.ready) return;
    const height = robotScreen.heightPx || heroLineHeightPx();
    const withinX = Math.abs(event.clientX - robotScreen.x) < height * 0.34;
    const withinY = event.clientY > robotScreen.y - height - 12 && event.clientY < robotScreen.y + 18;
    if (!withinX || !withinY) return;

    // Never steal a click that belongs to a card, tab, field or link that
    // happens to overlap the character.
    const target = document.elementFromPoint(event.clientX, event.clientY);
    if (target?.closest?.('a, button, input, textarea, select, label, [role="tab"], [data-case-slug], .credential-row, .world-debug')) {
      return;
    }

    // Visitor clicking the robot cancels any active anomaly or bug scenario cleanly
    cancelAnomaly();
    cancelBug();

    const now = performance.now();
    robotClickTimes = robotClickTimes.filter((at) => now - at <= ROBOT_CLICK_WINDOW_MS);
    robotClickTimes.push(now);
    robotBrain.easterEggClicks = robotClickTimes.length;
    world.setFrame({ easterEggClicks: robotClickTimes.length });

    if (robotClickTimes.length >= 3 && now >= easterEggCooldownUntil) {
      robotClickTimes = [];
      robotBrain.easterEggClicks = 0;
      world.setFrame({ easterEggClicks: 0 });
      easterEggCooldownUntil = now + ROBOT_EASTER_EGG_COOLDOWN_MS;
      triggerEasterEgg();
      return;
    }

    triggerRobotReaction(ROBOT_CLICK_REACTIONS[Math.floor(Math.random() * ROBOT_CLICK_REACTIONS.length)]);
  };

  const ensureStation = (tab) => {
    if (tab === 'casefiles') loadBench();
    if (tab === 'credentials') loadKeeper();
    if (tab === 'dispatch') loadDesk();
  };

  const onPointer = (event) => {
    worldState.cursor.x = event.clientX;
    worldState.cursor.y = event.clientY;
    worldState.cursor.nx = (event.clientX / vw) * 2 - 1;
    worldState.cursor.ny = (event.clientY / vh) * 2 - 1;
    worldState.cursor.active = true;
    hero.lastActivity = nowSeconds();
    lastCursorMovedAt = performance.now();
  };

  const onLeave = () => { worldState.cursor.active = false; };
  const onKey = () => { hero.lastActivity = nowSeconds(); };
  let lastScrollY = window.scrollY;
  let lastScrollAt = nowSeconds();
  const onScroll = () => {
    const now = nowSeconds();
    const dy = window.scrollY - lastScrollY;
    const dt = Math.max(0.016, now - lastScrollAt);
    worldState.scrollVelocity = Math.abs(dy / dt) / 300;
    worldState.scrollDirection = Math.sign(dy);
    lastScrollY = window.scrollY;
    lastScrollAt = now;
    hero.lastActivity = now;
  };

  const onVisibility = () => {
    worldState.hidden = document.hidden;
    if (!document.hidden) lastScrollAt = nowSeconds();
  };

  const visitHoveredCard = (slug) => {
    if (
      !hero.ready ||
      !hero.actionRigReady ||
      worldState.activeTab !== 'casefiles' ||
      worldState.reducedMotion ||
      worldState.skipMotion ||
      worldState.transition ||
      worldState.isTyping
    ) return;
    if (Math.random() >= ROBOT_CARD_VISIT_CHANCE) return;
    const rect = world.rectFor(`[data-case-slug="${slug}"]`);
    if (!rect) return;
    // Phase E: on Case Files the hover pulls him to the monitor above the
    // bench, where the live screen is already crossfading to this case's image.
    const stand = benchStandInfo();
    const page = world.rectFor('[data-world-corner]') || { left: 0, right: vw };
    const leftPx = clamp(page.left + ROBOT_PATROL_MARGIN_PX, 40, vw - 40);
    const rightPx = clamp(page.right - ROBOT_PATROL_MARGIN_PX, 40, vw - 40);
    const targetPx = stand ? stand.screenPx : clamp(rect.left + rect.width * 0.5, leftPx, rightPx);
    sendRobotTo(robotBrain, toWorld(targetPx, vh).x, {
      action: stand ? 'pointAtMonitor' : 'pointAtNearestCard',
      duration: ROBOT_CARD_POINT_S,
      speed: 1.15,
      face: stand?.face ?? null,
    });
    if (stand) lastBenchVisitAt = performance.now();
    world.setFrame({ robotState: ROBOT_STATES.WALK, currentAction: 'cardWalk' });
  };

  const onStoreChange = () => {
    // Hovering a case card: 50% chance to walk over and point at it.
    const hoveredSlug = worldState.hoveredCard?.slug || null;
    if (hoveredSlug !== lastHoveredCardSlug) {
      lastHoveredCardSlug = hoveredSlug;
      if (hoveredSlug) visitHoveredCard(hoveredSlug);
    }

    // Dispatch typing: one small nod for every new word in the focused field.
    if (worldState.activeTab === 'dispatch') {
      const field = worldState.focusedField;
      const value = field ? (worldState.dispatch[field] || '') : '';
      const words = value.trim() ? value.trim().split(/\s+/).length : 0;
      if (field !== lastTypedField) {
        lastTypedField = field;
        typingWordCount = words;
      } else if (words > typingWordCount) {
        typingNodAt = performance.now();
        typingWordCount = words;
      }
    }

    const forceRequest = worldState.forceActionRequest;
    if (forceRequest && forceRequest.sequence !== lastForceActionSequence && hero.ready) {
      lastForceActionSequence = forceRequest.sequence;
      if (
        !worldState.transition &&
        !worldState.reducedMotion &&
        !worldState.skipMotion &&
        hero.actionRigReady &&
        ROBOT_ACTION_NAMES.includes(forceRequest.name)
      ) {
        const anchor = stationAnchor();
        if (!robotBrain.initialized && anchor) {
          placeHero(anchor, performance.now() / 1000);
          resetRobotBrain(robotBrain, hero.group.position.x, hero.group.rotation.y);
        }
        requestRobotState(robotBrain, ROBOT_STATES.STOP_ACTION, {
          currentAction: forceRequest.name,
          duration: getRobotActionDuration(forceRequest.name),
        });
      }
    }

    if (worldState.guideMode !== lastGuideMode) {
      lastGuideMode = worldState.guideMode;
      robotBrain.guideMode = worldState.guideMode;
      pendingGuideTarget = null;
      if (hero.ready) {
        if (!worldState.guideMode) {
          if (worldState.reducedMotion || worldState.skipMotion) {
            requestRobotState(robotBrain, ROBOT_STATES.GUIDE_STOP, { currentAction: 'guideStop', force: true });
            hero.group.visible = false;
          } else {
            const robScreenX = vw / 2 + (hero.group.position.x - camera.position.x) * pxPerUnit;
            const exitPx = robScreenX < vw / 2 ? -120 : vw + 120;
            requestRobotState(robotBrain, ROBOT_STATES.EXIT, {
              targetX: toWorld(exitPx, vh).x,
              speedProfile: 'medium',
              speedMultiplier: 1.35,
              force: true,
            });
          }
        } else {
          hero.group.visible = true;
          const page = world.rectFor('[data-world-corner]') || { left: 0, right: vw };
          const leftPx = clamp(page.left + ROBOT_PATROL_MARGIN_PX, 40, vw - 40);
          const rightPx = clamp(page.right - ROBOT_PATROL_MARGIN_PX, 40, vw - 40);
          const centerPx = (leftPx + rightPx) / 2;
          if (worldState.reducedMotion || worldState.skipMotion) {
            hero.group.position.x = toWorld(centerPx, vh).x;
            requestRobotState(robotBrain, ROBOT_STATES.IDLE, { force: true });
          } else {
            if (robotBrain.state === ROBOT_STATES.GUIDE_STOP) {
              const enterPx = hero.group.position.x < 0 ? -90 : vw + 90;
              hero.group.position.x = toWorld(enterPx, vh).x;
              robotBrain.positionX = hero.group.position.x;
            }
            sendRobotTo(robotBrain, toWorld(centerPx, vh).x, { speed: 1.25 });
          }
        }
      }
    }

    if (worldState.activeTab !== lastTab) {
      lastTab = worldState.activeTab;
      pendingTabPlacement = lastTab;
      ensureStation(lastTab);
      window.setTimeout(observeGuideElements, 180);
    }
    if (worldState.activeTab === 'dispatch') redrawHolo();
  };

  // Phase 4: Page Awareness (Guide Mode) IntersectionObserver
  const formatGuideCaption = (el) => {
    const raw = el.dataset?.guideText || el.textContent || '';
    const words = raw.trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
    return words.slice(0, 8).join(' ');
  };

  let guideObserver = null;
  const observeGuideElements = () => {
    if (typeof IntersectionObserver === 'undefined') return;
    if (!guideObserver) {
      guideObserver = new IntersectionObserver((entries) => {
        if (!hero.ready || !worldState.guideMode || worldState.transition) return;
        const now = performance.now();
        if (now - lastGuideAt < 12000) return;
        if ((STATE_PRIORITY[robotBrain.state] ?? 0) >= STATE_PRIORITY[ROBOT_STATES.GUIDE_STOP]) return;

        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target;
          if (seenGuideEls.has(el)) continue;
          if (Math.random() >= 0.4) continue;

          seenGuideEls.add(el);
          lastGuideAt = now;
          const caption = formatGuideCaption(el);
          const still = worldState.reducedMotion || worldState.skipMotion;

          if (still) {
            pointAt(el, { duration: 2.6, label: el.dataset?.guide || el.tagName.toLowerCase() });
            if (caption) showRobotBubble(caption);
          } else {
            const r = el.getBoundingClientRect();
            const page = world.rectFor('[data-world-corner]') || { left: 0, right: vw };
            const leftPx = clamp(page.left + ROBOT_PATROL_MARGIN_PX, 40, vw - 40);
            const rightPx = clamp(page.right - ROBOT_PATROL_MARGIN_PX, 40, vw - 40);
            let spotPx;
            if (r.left - 80 >= leftPx) spotPx = r.left - 65;
            else if (r.right + 80 <= rightPx) spotPx = r.right + 65;
            else spotPx = r.left > vw / 2 ? leftPx : rightPx;

            pendingGuideTarget = { el, caption };
            sendRobotTo(robotBrain, toWorld(clamp(spotPx, leftPx, rightPx), vh).x, {
              action: 'guidePoint',
              duration: 2.6,
              speed: 1.15,
            });
          }
          break;
        }
      }, { rootMargin: '-10% 0px -8% 0px', threshold: 0.1 });
    }
    guideObserver.disconnect();
    document.querySelectorAll('[data-guide], h1, h2, h3').forEach((el) => {
      guideObserver.observe(el);
    });
  };
  window.setTimeout(observeGuideElements, 250);

  ensureStation(lastTab);
  const onPointerDown = (event) => {
    onKey();
    handleRobotPointerDown(event);
  };
  window.addEventListener('pointermove', onPointer, { passive: true });
  window.addEventListener('pointerdown', onPointerDown, { passive: true });
  window.addEventListener('pointerleave', onLeave, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('keydown', onKey, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  const unsubscribe = world.subscribe(onStoreChange);
  const keepAlive = window.setTimeout(() => loadHero(), 80);

  const findOrbSpawnScreenPos = (allowFallback = false) => {
    const page = world.rectFor('[data-world-corner]') || { left: 0, right: vw };
    const leftPx = clamp(page.left + ROBOT_PATROL_MARGIN_PX, 48, vw - 48);
    const rightPx = clamp(page.right - ROBOT_PATROL_MARGIN_PX, 48, vw - 48);
    const groundY = heroLineY();
    const groundScreenY = vh / 2 - groundY * pxPerUnit;
    const robotH = hero.modelHeight * hero.group.scale.y * pxPerUnit;
    const orbY = clamp(groundScreenY - clamp(robotH * 0.48, 42, 78), 72, vh - 60);
    const robScreenX = vw / 2 + (hero.group.position.x - camera.position.x) * pxPerUnit;

    const obstacles = [];
    document.querySelectorAll('a, button, input, textarea, select, [data-no-orb], h1, h2, h3, p').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width > 2 && r.height > 2 && r.bottom >= orbY - 22 && r.top <= orbY + 22) {
        obstacles.push(r);
      }
    });

    const isClear = (cx, cy) => {
      if (Math.abs(cx - robScreenX) < 92) return false;
      for (let i = 0; i < obstacles.length; i += 1) {
        const r = obstacles[i];
        if (cx >= r.left - 14 && cx <= r.right + 14 && cy >= r.top - 14 && cy <= r.bottom + 14) {
          return false;
        }
      }
      return true;
    };

    const candidates = [];
    for (let i = 0; i < 12; i += 1) {
      candidates.push(leftPx + 24 + ((rightPx - leftPx - 48) * i) / 11);
    }
    // Shuffle candidates for random placement
    for (let i = candidates.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    for (const cx of candidates) {
      if (isClear(cx, orbY)) return { x: cx, y: orbY };
    }

    // Fallback to nearest empty margin
    const margins = [leftPx + 10, rightPx - 10];
    margins.sort((a, b) => Math.abs(b - robScreenX) - Math.abs(a - robScreenX));
    for (const mx of margins) {
      if (isClear(mx, orbY)) return { x: mx, y: orbY };
    }

    if (allowFallback) {
      return { x: robScreenX < vw / 2 ? rightPx - 16 : leftPx + 16, y: orbY };
    }
    return null;
  };

  const cancelAnomaly = () => {
    if (anomaly.phase === 'IDLE') return;
    if (anomaly.orb) {
      anomaly.orb.dispose();
      anomaly.orb = null;
    }
    anomaly.phase = 'IDLE';
    anomaly.phaseElapsed = 0;
    anomaly.totalElapsed = 0;
    anomaly.hitPausedUntil = 0;
    anomaly.pendingExplode = false;
    anomaly.shakeUntil = 0;
    anomaly.nextSpawnAt = performance.now() + randomAnomalyDelay();
    world.set({
      anomalyState: 'IDLE',
      anomalyTimer: 0,
      orbPosition: null,
      orbTag: null,
    });
    if (String(robotBrain.state).startsWith('ANOMALY_')) {
      requestRobotState(robotBrain, ROBOT_STATES.IDLE, { force: true });
    }
  };

  const spawnAnomaly = (forced = false) => {
    if (!hero.ready || !hero.actionRigReady) return false;
    if (worldState.reducedMotion || worldState.skipMotion || !worldState.guideMode) return false;
    if (worldState.isTyping || worldState.transition || worldState.hidden) return false;
    if (!forced && (robotBrain.state !== ROBOT_STATES.IDLE && robotBrain.state !== ROBOT_STATES.WALK)) return false;

    const pos = findOrbSpawnScreenPos(forced);
    if (!pos) {
      anomaly.nextSpawnAt = performance.now() + 5000;
      return false;
    }

    if (anomaly.orb) anomaly.orb.dispose();
    const tw = toWorld(pos.x, pos.y);
    anomaly.orb = effectsManager.spawnOrb({ x: tw.x, y: tw.y, z: 0 });
    anomaly.baseScreenPos = { x: pos.x, y: pos.y };
    anomaly.screenPos = { x: pos.x, y: pos.y };
    anomaly.scrollAtSpawn = window.scrollY;
    anomaly.phase = ROBOT_STATES.ANOMALY_SPAWNED;
    anomaly.phaseElapsed = 0;
    anomaly.totalElapsed = 0;
    anomaly.missCount = 0;
    anomaly.swingTriggered = false;
    anomaly.hitPausedUntil = 0;
    anomaly.pendingExplode = false;

    requestRobotState(robotBrain, ROBOT_STATES.ANOMALY_SPAWNED, {
      currentAction: 'anomalySpawned',
      duration: 12,
      force: forced,
    });
    world.set({
      anomalyState: ROBOT_STATES.ANOMALY_SPAWNED,
      anomalyTimer: 0,
      orbPosition: { x: tw.x, y: tw.y },
      orbTag: { text: 'ANOMALY', x: pos.x, y: pos.y, status: 'active' },
    });
    return true;
  };

  const triggerAnomalyExplosion = () => {
    if (!anomaly.orb) return;
    const sparkCount = vw < 768 ? ANOMALY_MOBILE_SPARK_COUNT : ANOMALY_SPARK_COUNT;
    const sx = anomaly.screenPos.x;
    const sy = anomaly.screenPos.y;
    effectsManager.explode(anomaly.orb, { count: sparkCount });
    anomaly.orb = null;
    if (!worldState.reducedMotion && vw >= 768) {
      anomaly.shakeUntil = performance.now() + ANOMALY_SHAKE_MS;
    }
    anomaly.phase = ROBOT_STATES.ANOMALY_AFTERMATH;
    anomaly.phaseElapsed = 0;
    const line = ANOMALY_AFTERMATH_LINES[Math.floor(Math.random() * ANOMALY_AFTERMATH_LINES.length)];
    showRobotBubble(line);

    requestRobotState(robotBrain, ROBOT_STATES.ANOMALY_AFTERMATH, {
      currentAction: 'anomalyAftermath',
      duration: getRobotActionDuration('anomalyAftermath'),
      force: true,
    });
    world.set({
      anomalyState: ROBOT_STATES.ANOMALY_AFTERMATH,
      orbPosition: null,
      orbTag: { text: 'BUG SQUASHED', x: sx, y: sy, status: 'squashed' },
    });
    window.setTimeout(() => {
      if (worldState.orbTag?.status === 'squashed') {
        world.set({ orbTag: null });
      }
    }, ANOMALY_TAG_CLEAR_S * 1000);
  };

  const updateAnomaly = (dt, time, still) => {
    const now = performance.now();

    if (still || worldState.isTyping || !worldState.guideMode) {
      if (anomaly.phase !== 'IDLE') cancelAnomaly();
      world.setFrame({ nextSpawnIn: 0 });
      return;
    }

    if (anomaly.phase === 'IDLE') {
      const remainingS = Math.max(0, (anomaly.nextSpawnAt - now) / 1000);
      world.setFrame({ nextSpawnIn: remainingS, anomalyState: 'IDLE', anomalyTimer: 0 });
      if (
        now >= anomaly.nextSpawnAt &&
        hero.ready &&
        hero.actionRigReady &&
        !worldState.transition &&
        !worldState.hidden &&
        (robotBrain.state === ROBOT_STATES.IDLE || robotBrain.state === ROBOT_STATES.WALK)
      ) {
        spawnAnomaly(false);
      }
      return;
    }

    // Check if higher priority (INTERACT / EASTER_EGG) preempted robotBrain
    if (!String(robotBrain.state).startsWith('ANOMALY_')) {
      cancelAnomaly();
      return;
    }

    // Hit-pause freeze window
    if (anomaly.hitPausedUntil > now) {
      return;
    }
    if (anomaly.pendingExplode) {
      anomaly.pendingExplode = false;
      triggerAnomalyExplosion();
      return;
    }

    anomaly.phaseElapsed += dt;
    anomaly.totalElapsed += dt;
    world.setFrame({
      anomalyState: anomaly.phase,
      anomalyTimer: anomaly.totalElapsed,
      nextSpawnIn: 0,
    });

    const page = world.rectFor('[data-world-corner]') || { left: 0, right: vw };
    const leftPx = clamp(page.left + ROBOT_PATROL_MARGIN_PX, 40, vw - 40);
    const rightPx = clamp(page.right - ROBOT_PATROL_MARGIN_PX, 40, vw - 40);

    // Sync orb screen/world position with scroll, bob, and optional cursor flee
    if (anomaly.orb) {
      const scrollDelta = window.scrollY - anomaly.scrollAtSpawn;
      const bobY = Math.sin(time * 3.8) * 6;
      if (
        (anomaly.phase === ROBOT_STATES.ANOMALY_SPAWNED || anomaly.phase === ROBOT_STATES.ANOMALY_CHASE) &&
        worldState.cursor.active
      ) {
        const dx = anomaly.baseScreenPos.x - worldState.cursor.x;
        const dy = (anomaly.baseScreenPos.y - scrollDelta) - worldState.cursor.y;
        const dist = Math.hypot(dx, dy);
        if (dist < ANOMALY_CURSOR_FLEE_PX) {
          const fleeDir = Math.sign(dx) || (anomaly.baseScreenPos.x < vw / 2 ? 1 : -1);
          anomaly.baseScreenPos.x = clamp(anomaly.baseScreenPos.x + fleeDir * 140 * dt, leftPx, rightPx);
        }
      }
      anomaly.screenPos.x = clamp(anomaly.baseScreenPos.x, leftPx, rightPx);
      anomaly.screenPos.y = clamp(anomaly.baseScreenPos.y - scrollDelta + bobY, 54, vh - 40);
      const tw = toWorld(anomaly.screenPos.x, anomaly.screenPos.y);
      anomaly.orb.group.position.set(tw.x, tw.y, 0);
      anomaly.orb.update(dt, time);
      world.setFrame({
        orbPosition: { x: tw.x, y: tw.y },
        orbTag: { text: 'ANOMALY', x: anomaly.screenPos.x, y: anomaly.screenPos.y, status: 'active' },
      });
    }

    if (anomaly.phase === ROBOT_STATES.ANOMALY_SPAWNED) {
      if (anomaly.phaseElapsed >= 0.42) {
        anomaly.phase = ROBOT_STATES.ANOMALY_SPOT;
        anomaly.phaseElapsed = 0;
        const dir = Math.sign((anomaly.orb?.group.position.x ?? 0) - hero.group.position.x) || 1;
        beginTurn(robotBrain, dir);
        requestRobotState(robotBrain, ROBOT_STATES.ANOMALY_SPOT, {
          currentAction: 'anomalySpot',
          duration: ANOMALY_SPOT_S,
          force: true,
        });
      }
    } else if (anomaly.phase === ROBOT_STATES.ANOMALY_SPOT) {
      if (anomaly.phaseElapsed >= ANOMALY_SPOT_S) {
        anomaly.phase = ROBOT_STATES.ANOMALY_CHASE;
        anomaly.phaseElapsed = 0;
        const orbX = anomaly.orb?.group.position.x ?? 0;
        const side = Math.sign(hero.group.position.x - orbX) || -1;
        const targetX = orbX + side * 0.42;
        requestRobotState(robotBrain, ROBOT_STATES.ANOMALY_CHASE, {
          targetX,
          speedProfile: 'fast',
          speedMultiplier: ANOMALY_CHASE_SPEED_MULT,
          force: true,
        });
      }
    } else if (anomaly.phase === ROBOT_STATES.ANOMALY_CHASE) {
      const orbX = anomaly.orb?.group.position.x ?? 0;
      const side = Math.sign(hero.group.position.x - orbX) || -1;
      const desiredTarget = clamp(orbX + side * 0.42, toWorld(leftPx, vh).x, toWorld(rightPx, vh).x);
      robotBrain.targetX = desiredTarget;
      const dist = Math.abs(desiredTarget - hero.group.position.x);
      if (dist < 0.09 || anomaly.totalElapsed >= ANOMALY_MAX_DODGE_S) {
        anomaly.phase = ROBOT_STATES.ANOMALY_STRIKE;
        anomaly.phaseElapsed = 0;
        anomaly.swingTriggered = false;
        beginTurn(robotBrain, Math.sign(orbX - hero.group.position.x) || 1);
        requestRobotState(robotBrain, ROBOT_STATES.ANOMALY_STRIKE, {
          currentAction: 'anomalyStrike',
          duration: getRobotActionDuration('anomalyStrike'),
          force: true,
        });
      }
    } else if (anomaly.phase === ROBOT_STATES.ANOMALY_STRIKE) {
      const strikeDur = getRobotActionDuration('anomalyStrike');
      if (anomaly.phaseElapsed >= 0.4 && !anomaly.swingTriggered) {
        anomaly.swingTriggered = true;
        if (anomaly.missCount === 0 && anomaly.totalElapsed < ANOMALY_MAX_DODGE_S - 1.4) {
          // Dodge! Orb shifts sideways ~40 px right before impact
          anomaly.missCount = 1;
          const robScreenX = vw / 2 + hero.group.position.x * pxPerUnit;
          const dodgeDir = anomaly.baseScreenPos.x >= robScreenX ? 1 : -1;
          let nextX = anomaly.baseScreenPos.x + dodgeDir * ANOMALY_MISS_PX;
          if (nextX > rightPx - 10 || nextX < leftPx + 10) {
            nextX = anomaly.baseScreenPos.x - dodgeDir * ANOMALY_MISS_PX;
          }
          anomaly.baseScreenPos.x = clamp(nextX, leftPx, rightPx);
        } else {
          // Second swing (or guaranteed resolve): hit-pause then explode!
          anomaly.hitPausedUntil = now + ANOMALY_HIT_PAUSE_MS;
          anomaly.pendingExplode = true;
        }
      } else if (anomaly.phaseElapsed >= strikeDur) {
        // Missed first swing -> chase again for the second swing
        anomaly.phase = ROBOT_STATES.ANOMALY_CHASE;
        anomaly.phaseElapsed = 0;
        const orbX = anomaly.orb?.group.position.x ?? 0;
        const side = Math.sign(hero.group.position.x - orbX) || -1;
        requestRobotState(robotBrain, ROBOT_STATES.ANOMALY_CHASE, {
          targetX: orbX + side * 0.42,
          speedProfile: 'fast',
          speedMultiplier: ANOMALY_CHASE_SPEED_MULT,
          force: true,
        });
      }
    } else if (anomaly.phase === ROBOT_STATES.ANOMALY_AFTERMATH) {
      if (anomaly.phaseElapsed >= getRobotActionDuration('anomalyAftermath')) {
        anomaly.phase = 'IDLE';
        anomaly.phaseElapsed = 0;
        anomaly.totalElapsed = 0;
        anomaly.nextSpawnAt = now + randomAnomalyDelay();
        world.set({ anomalyState: 'IDLE', anomalyTimer: 0 });
        requestRobotState(robotBrain, ROBOT_STATES.IDLE, { duration: 0.5, force: true });
      }
    }
  };

  const cancelBug = () => {
    if (bug.phase === 'IDLE') return;
    if (bug.orb) {
      bug.orb.dispose();
      bug.orb = null;
    }
    bug.phase = 'IDLE';
    bug.phaseElapsed = 0;
    bug.cardEl = null;
    bug.slug = null;
    world.set({
      bugPanel: null,
      orbTag: null,
      orbPosition: null,
      anomalyState: anomaly.phase !== 'IDLE' ? anomaly.phase : 'IDLE',
      anomalyTimer: 0,
    });
    if (robotBrain.state === ROBOT_STATES.BUG_POINT || robotBrain.state === ROBOT_STATES.BUG_TAP) {
      requestRobotState(robotBrain, ROBOT_STATES.IDLE, { force: true });
    }
  };

  const computeBugOrbScreenPos = (cardEl) => {
    if (cardEl && document.body.contains(cardEl)) {
      const r = cardEl.getBoundingClientRect();
      return {
        x: clamp(r.right + 14 > vw - 36 ? r.right - 14 : r.right + 14, 48, vw - 48),
        y: clamp(r.top + 14, 72, vh - 48),
      };
    }
    return { x: clamp(vw * 0.62, 80, vw - 80), y: clamp(vh * 0.38, 80, vh - 80) };
  };

  const spawnBug = (requestedSlug = null, forced = false) => {
    if (!forced) {
      if (worldState.activeTab !== 'casefiles' || worldState.casePreview) return false;
      if (worldState.isTyping || worldState.focusedField || worldState.scrollVelocity > 0.8) return false;
      if (anomaly.phase !== 'IDLE' || bug.phase !== 'IDLE') return false;
      if ((STATE_PRIORITY[robotBrain.state] ?? 0) >= STATE_PRIORITY[ROBOT_STATES.BUG_POINT]) return false;
    }

    const slug = requestedSlug
      || worldState.hoveredCard?.slug
      || document.querySelector('[data-case-slug]')?.dataset?.caseSlug
      || Object.keys(BUG_FIXED_MESSAGES)[0];
    const message = BUG_FIXED_MESSAGES[slug];
    if (!message) return false;

    if (anomaly.phase !== 'IDLE') cancelAnomaly();
    if (bug.phase !== 'IDLE') cancelBug();

    const cardEl = document.querySelector(`[data-case-slug="${slug}"]`);
    const pos = computeBugOrbScreenPos(cardEl);
    const still = worldState.reducedMotion || worldState.skipMotion;

    bug.slug = slug;
    bug.message = message;
    bug.cardEl = cardEl;
    bug.screenPos = pos;
    bug.phaseElapsed = 0;
    bug.cooldownUntil = performance.now() + BUG_COOLDOWN_MS;

    if (still) {
      // Reduced motion or MOTION OFF: no orb at all, show static hologram panel only
      bug.phase = 'BUG_PANEL';
      world.set({
        anomalyState: ROBOT_STATES.BUG_TAP,
        anomalyTimer: BUG_PANEL_HOLD_S,
        bugPanel: { slug, message, x: pos.x, y: pos.y },
      });
      return true;
    }

    if (!hero.ready || !hero.actionRigReady) return false;

    const tw = toWorld(pos.x, pos.y);
    bug.orb = effectsManager.spawnOrb({ x: tw.x, y: tw.y, z: 0 }, { scale: 0.82 });
    bug.phase = 'BUG_WALK';

    const page = world.rectFor('[data-world-corner]') || { left: 0, right: vw };
    const leftPx = clamp(page.left + ROBOT_PATROL_MARGIN_PX, 40, vw - 40);
    const rightPx = clamp(page.right - ROBOT_PATROL_MARGIN_PX, 40, vw - 40);
    const spotPx = clamp(pos.x > vw / 2 ? pos.x - 75 : pos.x + 75, leftPx, rightPx);

    sendRobotTo(robotBrain, toWorld(spotPx, vh).x, {
      action: 'bugArrive',
      duration: 2.0,
      speed: 1.15,
    });
    world.set({
      anomalyState: ROBOT_STATES.BUG_POINT,
      anomalyTimer: 0,
      orbPosition: { x: tw.x, y: tw.y },
      orbTag: { text: 'BUG?', x: pos.x, y: pos.y, status: 'active' },
    });
    return true;
  };

  const updateBug = (dt, time, still) => {
    const now = performance.now();
    const cooldownS = Math.max(0, (bug.cooldownUntil - now) / 1000);
    world.setFrame({ scenario2Cooldown: cooldownS });

    if (worldState.isTyping || worldState.focusedField || worldState.casePreview || !worldState.guideMode) {
      if (bug.phase !== 'IDLE') cancelBug();
      return;
    }

    if (bug.phase === 'IDLE') {
      const hoveredSlug = worldState.hoveredCard?.slug || null;
      if (hoveredSlug !== bug.hoverSlug) {
        bug.hoverSlug = hoveredSlug;
        bug.hoverStartedAt = now;
        bug.hoverEvaluated = false;
      }
      if (
        !still &&
        worldState.activeTab === 'casefiles' &&
        !worldState.casePreview &&
        bug.hoverSlug &&
        !bug.hoverEvaluated &&
        now - bug.hoverStartedAt >= BUG_HOVER_DELAY_MS &&
        now >= bug.cooldownUntil &&
        worldState.scrollVelocity <= 0.8 &&
        anomaly.phase === 'IDLE' &&
        (STATE_PRIORITY[robotBrain.state] ?? 0) < STATE_PRIORITY[ROBOT_STATES.BUG_POINT]
      ) {
        bug.hoverEvaluated = true;
        if (BUG_FIXED_MESSAGES[bug.hoverSlug] && Math.random() < BUG_CHANCE) {
          spawnBug(bug.hoverSlug, false);
        }
      }
      return;
    }

    bug.phaseElapsed += dt;

    // Keep orb & hologram panel synced with card scroll/resize
    if (bug.cardEl && document.body.contains(bug.cardEl)) {
      bug.screenPos = computeBugOrbScreenPos(bug.cardEl);
    }
    if (bug.orb) {
      const tw = toWorld(bug.screenPos.x, bug.screenPos.y);
      bug.orb.group.position.set(tw.x, tw.y + Math.sin(time * 3.2) * 0.02, 0);
      bug.orb.update(dt, time);
      world.setFrame({ orbPosition: { x: tw.x, y: tw.y } });
      if (bug.phase !== 'BUG_PANEL') {
        world.setFrame({
          orbTag: { text: 'BUG?', x: bug.screenPos.x, y: bug.screenPos.y, status: 'active' },
        });
      }
    }

    if (bug.phase === 'BUG_WALK') {
      world.setFrame({ anomalyState: ROBOT_STATES.BUG_POINT, anomalyTimer: bug.phaseElapsed });
      const arrived = (robotBrain.state === ROBOT_STATES.STOP_ACTION && robotBrain.currentAction === 'bugArrive')
        || (robotBrain.state === ROBOT_STATES.IDLE && bug.phaseElapsed > 0.6)
        || bug.phaseElapsed > 4.0;
      if (arrived) {
        bug.phase = 'BUG_POINT';
        bug.phaseElapsed = 0;
        pointAt(bug.screenPos, { duration: BUG_POINT_HOLD_S, label: 'BUG?' });
      }
    } else if (bug.phase === 'BUG_POINT') {
      world.setFrame({ anomalyState: ROBOT_STATES.BUG_POINT, anomalyTimer: bug.phaseElapsed });
      if (bug.phaseElapsed >= BUG_POINT_HOLD_S) {
        bug.phase = 'BUG_TAP';
        bug.phaseElapsed = 0;
        requestRobotState(robotBrain, ROBOT_STATES.BUG_TAP, {
          currentAction: 'anomalySpot',
          duration: 0.45,
          force: true,
        });
      }
    } else if (bug.phase === 'BUG_TAP') {
      world.setFrame({ anomalyState: ROBOT_STATES.BUG_TAP, anomalyTimer: bug.phaseElapsed });
      if (bug.phaseElapsed >= 0.35) {
        bug.phase = 'BUG_PANEL';
        bug.phaseElapsed = 0;
        world.set({
          anomalyState: ROBOT_STATES.BUG_TAP,
          orbTag: null,
          bugPanel: {
            slug: bug.slug,
            message: bug.message,
            x: bug.screenPos.x,
            y: bug.screenPos.y,
          },
        });
      }
    } else if (bug.phase === 'BUG_PANEL') {
      const rem = Math.max(0, BUG_PANEL_HOLD_S - bug.phaseElapsed);
      world.setFrame({ anomalyState: ROBOT_STATES.BUG_TAP, anomalyTimer: rem });
      if (bug.cardEl && worldState.bugPanel) {
        worldState.bugPanel.x = bug.screenPos.x;
        worldState.bugPanel.y = bug.screenPos.y;
      }
      if (bug.phaseElapsed >= BUG_PANEL_HOLD_S) {
        if (bug.orb) {
          const pos = bug.orb.group.position;
          effectsManager.burst({ x: pos.x, y: pos.y, z: pos.z }, vw < 768 ? 12 : 18);
          bug.orb.dispose();
          bug.orb = null;
        }
        bug.phase = 'IDLE';
        bug.phaseElapsed = 0;
        bug.cardEl = null;
        bug.slug = null;
        world.set({
          bugPanel: null,
          orbPosition: null,
          anomalyState: 'IDLE',
          anomalyTimer: 0,
        });
        if (robotBrain.state === ROBOT_STATES.BUG_TAP || robotBrain.state === ROBOT_STATES.BUG_POINT) {
          requestRobotState(robotBrain, ROBOT_STATES.IDLE, { duration: 0.5, force: true });
        }
      }
    }
  };

  const start = nowSeconds();
  let raf = 0;
  let last = performance.now();
  let frames = 0;
  let fpsAt = last;

  const tick = (ms) => {
    if (worldState.hidden) {
      raf = requestAnimationFrame(tick);
      return;
    }
    const dt = Math.min(0.05, (ms - last) / 1000);
    last = ms;
    const still = worldState.skipMotion || worldState.reducedMotion;
    const hitPaused = anomaly.hitPausedUntil > performance.now();
    const simDt = hitPaused ? 0 : dt;
    if (!hitPaused) restoreActionPose();
    const time = still ? 0 : (ms - start) / 1000;
    worldState.now = time;
    worldState.idleSeconds = hero.ready ? (performance.now() / 1000) - hero.lastActivity : 0;
    if (hero.lastActivity === 0) hero.lastActivity = nowSeconds();

    if (still && worldState.transition) finishTransition();
    if (!still && worldState.transition) updateTransition(ms / 1000, simDt);
    updateStations(simDt, time);
    updateAnomaly(dt, time, still);
    updateBug(dt, time, still);
    if (!hitPaused) {
      updateRobotPatrol(dt);
      if (!still) applyHead(dt, time);
      if (!still) applyRobotAction(dt);
      if (!still || pointing.active) applyStickPointing(dt);
    }

    if (worldState.pointAtRequest && worldState.pointAtRequest !== lastPointAtRequest) {
      lastPointAtRequest = worldState.pointAtRequest;
      pointAt(lastPointAtRequest.target, lastPointAtRequest.options);
    }

    if (worldState.forceFollowRequest && worldState.forceFollowRequest !== lastForceFollowRequest) {
      lastForceFollowRequest = worldState.forceFollowRequest;
      const dur = 4.5;
      requestRobotState(robotBrain, ROBOT_STATES.FOLLOW_CURSOR, {
        duration: dur,
        currentAction: 'followCursor',
        force: true,
      });
      followCooldownUntil = performance.now() + 25000;
    }

    if (worldState.spawnAnomalyRequest && worldState.spawnAnomalyRequest !== lastSpawnAnomalyRequest) {
      lastSpawnAnomalyRequest = worldState.spawnAnomalyRequest;
      spawnAnomaly(true);
    }

    if (worldState.spawnBugRequest && worldState.spawnBugRequest !== lastSpawnBugRequest) {
      lastSpawnBugRequest = worldState.spawnBugRequest;
      spawnBug(null, true);
    }
    effectsManager.update(dt);
    worldState.cursorWorld = toWorld(worldState.cursor.x, worldState.cursor.y);
    if (hero.ready) {
      world.setFrame({ robotWorld: { x: hero.group.position.x, y: hero.group.position.y } });
    }
    worldState.scrollVelocity = damp(worldState.scrollVelocity, 0, 5, dt);

    if (worldState.pageTurn) {
      const age = performance.now() - worldState.pageTurn.at;
      if (age > 1500) world.clearPageTurn();
    }

    if (still) {
      camera.position.set(0, 0, CAM_Z);
    } else {
      camera.position.x = damp(camera.position.x, (worldState.cursor.nx || 0) * 0.08, 2.5, dt);
      camera.position.y = damp(camera.position.y, -(worldState.cursor.ny || 0) * 0.05, 2.5, dt);
      if (anomaly.shakeUntil > performance.now() && vw >= 768) {
        const amp = ANOMALY_SHAKE_PX / pxPerUnit;
        camera.position.x += (Math.random() - 0.5) * 2 * amp;
        camera.position.y += (Math.random() - 0.5) * 2 * amp;
      }
    }
    camera.lookAt(0, 0, 0);

    renderer.render(scene, camera);
    frames += 1;
    if (ms - fpsAt > 1000) {
      worldState.fps = Math.round((frames * 1000) / (ms - fpsAt));
      frames = 0;
      fpsAt = ms;
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);  setSize();
  const resizeObserver = new ResizeObserver(setSize);
  resizeObserver.observe(host);


  return {
    pointAt,
    dispose() {
      cancelAnimationFrame(raf);
      clearTimeout(keepAlive);
      resizeObserver.disconnect();
      guideObserver?.disconnect();
      window.removeEventListener('resize', setSize);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVisibility);
      compactQuery.removeEventListener('change', syncPreferences);
      motionQuery.removeEventListener('change', syncPreferences);
      unsubscribe();
      if (hero.mixer) hero.mixer.stopAllAction();
      if (anomaly.orb) anomaly.orb.dispose();
      if (bug.orb) bug.orb.dispose();
      effectsManager.clear();
      disposeEffectsAssets();
      disposeObject(worldRoot);
      sunDispose();
      scene.environment?.dispose?.();
      envRT.dispose();
      pmrem.dispose();
      screenMaterial.dispose();
      bench.hud.texture.dispose();
      desk.holoTexture?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };

  function sunDispose() {
    glowTex.dispose();
    bench.images.forEach((tex) => tex.dispose());
    keeper.materials.forEach((m) => m.dispose());
    keeper.auraMaterials.forEach((m) => m.dispose());
  }
}
