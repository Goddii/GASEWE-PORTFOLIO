import { ROBOT_RESUME_AFTER_S } from './robotConfig';
import { getRobotActionDuration } from './robotActions';

export const ROBOT_STATES = Object.freeze({
  IDLE: 'IDLE',
  WALK: 'WALK',
  STOP_ACTION: 'STOP_ACTION',
  INTERACT: 'INTERACT',
  SEATED: 'SEATED',
  EXIT: 'EXIT',
});

const WALK_PROFILES = [
  { name: 'slow', multiplier: 0.5 },
  { name: 'medium', multiplier: 1 },
  { name: 'fast', multiplier: 1.8 },
];

// Cursor-proximity greeting (Phase D): a pointer within ROBOT_CURSOR_NEAR_PX
// of the robot triggers one latched wave. The latch is held while the pointer
// stays near; once it leaves, a ROBOT_RESUME_AFTER_S timer runs before patrol
// resumes, so the character watches the cursor rather than looping the wave.
const WAVE_FACE_ANGLE = 0.35; // radians the body yaws toward the cursor while waving

const TURN_SECONDS = 0.4;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const randomBetween = (randomValue, min, max) => min + randomValue() * (max - min);

export function createRobotBrain() {
  return {
    state: ROBOT_STATES.IDLE,
    currentAction: 'idle',
    speedProfile: '—',
    speedMultiplier: 0,
    positionX: 0,
    targetX: 0,
    facing: 0,
    yaw: 0,
    turnFrom: 0,
    turnTo: 0,
    turnElapsed: TURN_SECONDS,
    stateRemaining: 0.7,
    actionYaw: 0,
    initialized: false,
    // Cursor-greeting hysteresis. `waveLatchNear` marks that the pointer
    // is within the wave radius; `waveResumeAt` is the absolute clock time
    // (seconds) at which the latch releases after the pointer leaves.
    waveLatchNear: false,
    waveResumeAt: null,
    clockSeconds: 0,
    // Phase D commands can queue one action for the end of a walk.
    pendingAction: null,
    // Set while the dispatch form owns the character's attention so cursor
    // proximity cannot interrupt the typing watch.
    suppressGreeting: false,
  };
}

export function resetRobotBrain(brain, positionX, yaw = 0) {
  Object.assign(brain, {
    state: ROBOT_STATES.IDLE,
    currentAction: 'idle',
    speedProfile: '—',
    speedMultiplier: 0,
    positionX,
    targetX: positionX,
    facing: 0,
    yaw,
    turnFrom: yaw,
    turnTo: yaw,
    turnElapsed: TURN_SECONDS,
    stateRemaining: 0.7,
    actionYaw: 0,
    waveLatchNear: false,
    waveResumeAt: null,
    clockSeconds: 0,
    pendingAction: null,
    suppressGreeting: false,
    initialized: true,
  });
}

export function beginTurn(brain, direction) {
  if (!direction || direction === brain.facing) return;
  brain.facing = direction;
  brain.turnFrom = brain.yaw;
  brain.turnTo = direction > 0 ? 0 : Math.PI;
  brain.turnElapsed = 0;
}

function updateTurn(brain, deltaSeconds) {
  if (brain.turnElapsed >= TURN_SECONDS) return;
  brain.turnElapsed = Math.min(TURN_SECONDS, brain.turnElapsed + deltaSeconds);
  const progress = brain.turnElapsed / TURN_SECONDS;
  const eased = progress * progress * (3 - 2 * progress);
  brain.yaw = brain.turnFrom + (brain.turnTo - brain.turnFrom) * eased;
}

function beginWalk(brain, positionX, leftBound, rightBound, randomValue) {
  const bounds = rightBound > leftBound ? [leftBound, rightBound] : [rightBound, leftBound];
  const midpoint = (bounds[0] + bounds[1]) / 2;
  let targetX = randomBetween(randomValue, bounds[0], bounds[1]);
  if (Math.abs(targetX - positionX) < (bounds[1] - bounds[0]) * 0.12) {
    targetX = positionX < midpoint ? bounds[1] : bounds[0];
  }

  const profile = WALK_PROFILES[Math.floor(randomValue() * WALK_PROFILES.length)];
  brain.state = ROBOT_STATES.WALK;
  brain.currentAction = 'walk';
  brain.speedProfile = profile.name;
  brain.speedMultiplier = profile.multiplier;
  brain.positionX = positionX;
  brain.targetX = targetX;
  brain.stateRemaining = 0;
  brain.actionYaw = 0;
  brain.pendingAction = null;
  beginTurn(brain, Math.sign(targetX - positionX));
}

function beginStopAction(brain, randomValue, stopActions, options = {}) {
  brain.state = ROBOT_STATES.STOP_ACTION;
  const choices = stopActions.length ? stopActions : ['lookAround'];
  brain.currentAction = options.action || choices[Math.floor(randomValue() * choices.length)];
  brain.speedProfile = '—';
  brain.speedMultiplier = 0;
  brain.stateRemaining = options.duration ?? randomBetween(randomValue, 2, 6);
  brain.actionYaw = brain.currentAction === 'lookAround'
    ? randomBetween(randomValue, -0.5, 0.5)
    : 0;
}

/**
 * Phase D: send the character to a specific X (a hovered card, the form),
 * optionally playing one action when it arrives.
 */
export function sendRobotTo(brain, targetX, {
  action = null,
  duration = null,
  speed = 1,
  state = null,
  face = null,
} = {}) {
  brain.initialized = true;
  brain.state = ROBOT_STATES.WALK;
  brain.currentAction = 'walk';
  brain.speedProfile = speed >= 1.8 ? 'fast' : speed <= 0.5 ? 'slow' : 'medium';
  brain.speedMultiplier = speed;
  brain.targetX = targetX;
  brain.stateRemaining = 0;
  brain.actionYaw = 0;
  brain.pendingAction = (action || state) ? { action, duration, state, face } : null;
  beginTurn(brain, Math.sign(targetX - brain.positionX) || 1);
}

/** Hold the character in an attentive pose (used by the dispatch form). */
export function holdRobotInteraction(brain, action, duration, facing = null) {
  brain.initialized = true;
  brain.state = ROBOT_STATES.INTERACT;
  brain.currentAction = action;
  brain.speedProfile = '—';
  brain.speedMultiplier = 0;
  brain.stateRemaining = duration;
  brain.actionYaw = 0;
  if (facing) beginTurn(brain, facing);
}

function snapshot(brain) {
  return {
    state: brain.state,
    currentAction: brain.currentAction,
    speedProfile: brain.speedProfile,
    speedMultiplier: brain.speedMultiplier,
    positionX: brain.positionX,
    targetX: brain.targetX,
    yaw: brain.yaw,
    actionYaw: brain.actionYaw,
  };
}

export function requestRobotState(brain, state, options = {}) {
  if (!Object.values(ROBOT_STATES).includes(state)) return false;
  brain.initialized = true;
  brain.state = state;
  brain.currentAction = options.currentAction || state.toLowerCase();
  brain.speedProfile = '—';
  brain.speedMultiplier = 0;
  brain.pendingAction = null;
  const randomValue = options.random || Math.random;
  brain.stateRemaining = options.duration ?? (
    state === ROBOT_STATES.SEATED
      ? randomBetween(randomValue, 4, 8)
      : state === ROBOT_STATES.IDLE
        ? 0.7
        : Infinity
  );
  if (state === ROBOT_STATES.EXIT) {
    brain.targetX = options.targetX ?? brain.targetX;
    brain.speedProfile = options.speedProfile || 'medium';
    brain.speedMultiplier = options.speedMultiplier || 1;
    beginTurn(brain, Math.sign(brain.targetX - brain.positionX));
  }
  return true;
}

export function updateRobotBrain(brain, {
  positionX,
  deltaSeconds,
  leftBound,
  rightBound,
  baseSpeed,
  stopActions = ['lookAround', 'rest'],
  random = Math.random,
  motionDisabled = false,
  cursorNear = false,
  cursorDirection = 1,
}) {
  brain.positionX = positionX;
  brain.clockSeconds += deltaSeconds;

  // Cursor-greeting latch. While the cursor is near the latch never expires;
  // once it moves away the 6s resume window starts (and restarts if the
  // cursor returns).
  if (brain.waveLatchNear) {
    if (cursorNear) {
      brain.waveResumeAt = brain.clockSeconds + ROBOT_RESUME_AFTER_S;
    } else if (brain.waveResumeAt == null) {
      brain.waveResumeAt = brain.clockSeconds + ROBOT_RESUME_AFTER_S;
    }
    if (brain.waveResumeAt != null && brain.clockSeconds >= brain.waveResumeAt) {
      brain.waveLatchNear = false;
      brain.waveResumeAt = null;
    }
  }

  if (motionDisabled) {
    brain.state = ROBOT_STATES.IDLE;
    brain.currentAction = 'static';
    brain.speedProfile = '—';
    brain.speedMultiplier = 0;
    brain.targetX = positionX;
    brain.stateRemaining = 0.7;
    brain.actionYaw = 0;
    return snapshot(brain);
  }

  if (!brain.initialized) resetRobotBrain(brain, positionX);

  // Proximity greeting prioritises attention over patrol, but it must not
  // interrupt a held interaction (typing at the form) or a latched greeting.
  if (
    cursorNear &&
    !brain.waveLatchNear &&
    !brain.suppressGreeting &&
    brain.state !== ROBOT_STATES.INTERACT &&
    brain.state !== ROBOT_STATES.SEATED
  ) {
    brain.waveLatchNear = true;
    brain.waveResumeAt = null;
    beginStopAction(brain, random, ['wave'], { duration: getRobotActionDuration('wave') });
    brain.actionYaw = cursorDirection * WAVE_FACE_ANGLE;
    beginTurn(brain, cursorDirection);
    updateTurn(brain, deltaSeconds);
    return snapshot(brain);
  }

  if (brain.state === ROBOT_STATES.IDLE) {
    // While latched (watching the cursor) hold the idle pose; patrol only
    // resumes once the latch has released.
    if (brain.waveLatchNear) {
      updateTurn(brain, deltaSeconds);
      return snapshot(brain);
    }
    brain.stateRemaining -= deltaSeconds;
    if (brain.stateRemaining <= 0) beginWalk(brain, positionX, leftBound, rightBound, random);
  } else if (brain.state === ROBOT_STATES.WALK || brain.state === ROBOT_STATES.EXIT) {
    const direction = Math.sign(brain.targetX - positionX);
    beginTurn(brain, direction);
    const step = baseSpeed * brain.speedMultiplier * deltaSeconds;
    brain.positionX = positionX + direction * Math.min(Math.abs(brain.targetX - positionX), step);
    if (Math.abs(brain.targetX - brain.positionX) < 0.002) {
      brain.positionX = brain.targetX;
      if (brain.state === ROBOT_STATES.EXIT) {
        brain.state = ROBOT_STATES.IDLE;
        brain.currentAction = 'idle';
        brain.speedProfile = '—';
        brain.speedMultiplier = 0;
        brain.stateRemaining = 0.7;
      } else if (brain.pendingAction) {
        const pending = brain.pendingAction;
        brain.pendingAction = null;
        if (pending.state) {
          brain.state = pending.state;
          brain.currentAction = pending.action || pending.state.toLowerCase();
          brain.speedProfile = '—';
          brain.speedMultiplier = 0;
          brain.stateRemaining = pending.duration ?? (
            pending.state === ROBOT_STATES.SEATED ? randomBetween(random, 4, 8) : 2
          );
        } else {
          beginStopAction(brain, random, [pending.action], {
            action: pending.action,
            duration: pending.duration ?? getRobotActionDuration(pending.action),
          });
        }
        if (pending.face) beginTurn(brain, pending.face);
      } else if (random() < 0.55) {
        beginWalk(brain, brain.positionX, leftBound, rightBound, random);
      } else {
        beginStopAction(brain, random, stopActions);
      }
    }
  } else if (brain.state === ROBOT_STATES.STOP_ACTION) {
    brain.stateRemaining -= deltaSeconds;
    if (brain.stateRemaining <= 0) {
      if (brain.currentAction === 'wave') {
        // Finished greeting: keep watching the cursor until the resume
        // window elapses, then patrol resumes from IDLE.
        brain.state = ROBOT_STATES.IDLE;
        brain.currentAction = 'idle';
        brain.speedProfile = '—';
        brain.speedMultiplier = 0;
        brain.stateRemaining = 0.4;
        updateTurn(brain, deltaSeconds);
        return snapshot(brain);
      }
      beginWalk(brain, positionX, leftBound, rightBound, random);
    }
  } else if (brain.state === ROBOT_STATES.INTERACT || brain.state === ROBOT_STATES.SEATED) {
    brain.stateRemaining -= deltaSeconds;
    if (brain.stateRemaining <= 0) {
      brain.state = ROBOT_STATES.IDLE;
      brain.currentAction = 'idle';
      brain.stateRemaining = 0.4;
    }
  }

  updateTurn(brain, deltaSeconds);
  return snapshot(brain);
}
