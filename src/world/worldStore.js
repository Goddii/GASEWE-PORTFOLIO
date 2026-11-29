/**
 * worldStore — the small mutable bridge between DOM and the single WebGL world.
 *
 * Three.js reads this every frame. React subscribes only to coarse state
 * (active tab, load status, skip toggle), never to cursor/scroll updates, so
 * pointer movement cannot trigger the React render loop.
 */
const listeners = new Set();

export function readStorage(key, fallback = null) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const val = window.localStorage.getItem(key);
    return val !== null ? val : fallback;
  } catch {
    return fallback;
  }
}

export function writeStorage(key, value) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, String(value));
  } catch {
    // Storage blocked; continue gracefully
  }
}

export function removeStorage(key) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(key);
  } catch {
    // Storage blocked; continue gracefully
  }
}

const storedIntroSeen = readStorage('introSeen', 'false') === 'true';
const storedVisitCount = parseInt(readStorage('visitCount', '0'), 10) || 0;
const storedLastVisit = parseInt(readStorage('lastVisit', '0'), 10) || 0;
const currentVisitCount = storedVisitCount + 1;
const nowTimestamp = Date.now();
writeStorage('visitCount', currentVisitCount);
writeStorage('lastVisit', nowTimestamp);

export const worldState = {
  activeTab: 'dossier',
  previousTab: null,
  cursor: { x: 0, y: 0, nx: 0, ny: 0, active: false },
  scrollVelocity: 0,
  scrollDirection: 0,
  pointerDown: false,
  hoveredCard: null,
  casePreview: null,
  hoveredCredential: null,
  verifiedCredential: null,
  credentialPulse: 0,
  focusedField: null,
  isTyping: false,
  dispatch: { name: '', email: '', subject: '', message: '' },
  dispatchStatus: 'idle', // idle | submitting | sent
  idleSeconds: 0,
  robotState: 'IDLE',
  currentAction: 'idle',
  actionWeight: 0,
  speedProfile: '—',
  actionRigReady: false,
  forceActionRequest: null,
  forceActionSequence: 0,
  walkClipRate: 0,
  groundSpeed: 0,
  positionX: null,
  targetX: null,
  cursorDistance: null,
  robotScreenY: null,
  robotFeetY: null,
  facingYaw: 0,
  robotBubble: null,
  robotBubbleAt: 0,
  bubbleQueue: [],
  pointTarget: null,
  followTimer: 0,
  forceFollowRequest: null,
  guideMode: readStorage('guideMode', 'on') !== 'off',
  introSeen: storedIntroSeen,
  visitCount: currentVisitCount,
  previousLastVisit: storedLastVisit,
  easterEggClicks: 0,
  easterEggBurst: null, // { x, y, at, id }
  anomalyState: 'IDLE',
  anomalyTimer: 0,
  nextSpawnIn: 0,
  orbPosition: null, // { x, y, screenX, screenY }
  scenario2Cooldown: 0,
  spawnAnomalyRequest: null,
  spawnBugRequest: null,
  orbTag: null, // { text, x, y, status }
  bugPanel: null, // { slug, message, x, y }
  pointPulse: null, // { x, y, at, id }
  pointAtRequest: null, // { target, options, at }
  keeperHeadYaw: 0,
  keeperHeadPitch: 0,
  keeperBeam: 0,
  keeperScan: null,
  benchMetrics: null,
  benchScreen: 'hud',
  monitorMode: 'hud',
  currentAnimation: 'none',
  cursorWorld: { x: 0, y: 0 },
  headYaw: 0,
  headPitch: 0,
  transition: null, // { toTab, phase, startedAt, walkDuration, flipAt, total }
  hidden: false,
  skipMotion: false,
  reducedMotion: false,
  isMobile: false,
  webgl: 'pending', // pending | loading | ready | unavailable
  stationStatus: { casefiles: 'idle', credentials: 'idle', dispatch: 'idle' },
  pageTurn: null, // { tab, at }
  now: 0,
};

const emit = () => {
  listeners.forEach((listener) => listener(worldState));
};

export const world = {
  state: worldState,

  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  set(patch) {
    Object.assign(worldState, patch);
    emit();
  },

  /** Per-frame values: mutate without waking React. */
  setFrame(patch) {
    Object.assign(worldState, patch);
  },

  setTab(tab) {
    if (worldState.activeTab === tab) return;
    worldState.previousTab = worldState.activeTab;
    worldState.activeTab = tab;
    emit();
  },

  setStationStatus(key, status) {
    if (worldState.stationStatus[key] === status) return;
    worldState.stationStatus = { ...worldState.stationStatus, [key]: status };
    emit();
  },

  requestPageTurn(tab) {
    worldState.pageTurn = { tab, at: performance.now() };
    emit();
  },

  setTransition(transition) {
    worldState.transition = transition;
    emit();
  },

  /** A credential click emits a short eye-pulse timestamp. */
  pulseCredential(index) {
    worldState.verifiedCredential = index;
    worldState.credentialPulse = performance.now();
    emit();
  },

  clearPageTurn() {
    worldState.pageTurn = null;
    emit();
  },

  forceRobotAction(name) {
    worldState.forceActionSequence += 1;
    worldState.forceActionRequest = { name, sequence: worldState.forceActionSequence };
    emit();
  },

  pointAt(target, options = {}) {
    worldState.pointAtRequest = { target, options, at: performance.now() };
    emit();
  },

  forceFollowCursor() {
    worldState.forceFollowRequest = performance.now();
    emit();
  },

  spawnAnomalyNow() {
    worldState.spawnAnomalyRequest = performance.now();
    emit();
  },

  spawnBugNow() {
    worldState.spawnBugRequest = performance.now();
    emit();
  },

  setGuideMode(enabled) {
    worldState.guideMode = !!enabled;
    writeStorage('guideMode', enabled ? 'on' : 'off');
    emit();
  },

  markIntroSeen() {
    worldState.introSeen = true;
    writeStorage('introSeen', 'true');
    emit();
  },

  forgetVisitor() {
    removeStorage('introSeen');
    removeStorage('visitCount');
    removeStorage('lastVisit');
    removeStorage('guideMode');
    worldState.introSeen = false;
    worldState.visitCount = 1;
    worldState.previousLastVisit = 0;
    worldState.guideMode = true;
    emit();
  },

  triggerPointPulse(pulse) {
    worldState.pointPulse = { ...pulse, at: performance.now(), id: Math.random() };
    emit();
  },

  triggerEasterEggBurst(pos) {
    worldState.easterEggBurst = { ...pos, at: performance.now(), id: Math.random() };
    emit();
  },

  clearPointPulse() {
    worldState.pointPulse = null;
    emit();
  },

  speak(text, duration = 3000) {
    worldState.bubbleQueue.push({ text, duration, at: performance.now() });
    if (!worldState.robotBubble) {
      const next = worldState.bubbleQueue.shift();
      worldState.robotBubble = next.text;
      worldState.robotBubbleAt = performance.now();
      worldState.robotBubbleDuration = next.duration;
    }
    emit();
  },

  dismissBubble() {
    if (worldState.bubbleQueue.length > 0) {
      const next = worldState.bubbleQueue.shift();
      worldState.robotBubble = next.text;
      worldState.robotBubbleAt = performance.now();
      worldState.robotBubbleDuration = next.duration;
    } else {
      worldState.robotBubble = null;
      worldState.robotBubbleAt = 0;
    }
    emit();
  },

  element(name) {
    return document.querySelector(`[data-world-anchor="${name}"]`);
  },

  rect(name) {
    const el = world.element(name);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return null;
    return r;
  },

  rectFor(selector) {
    const el = typeof selector === 'string' ? document.querySelector(selector) : selector;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return null;
    return r;
  },
};

export default world;
