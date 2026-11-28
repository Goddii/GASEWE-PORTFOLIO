/**
 * worldStore — the small mutable bridge between DOM and the single WebGL world.
 *
 * Three.js reads this every frame. React subscribes only to coarse state
 * (active tab, load status, skip toggle), never to cursor/scroll updates, so
 * pointer movement cannot trigger the React render loop.
 */
const listeners = new Set();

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
