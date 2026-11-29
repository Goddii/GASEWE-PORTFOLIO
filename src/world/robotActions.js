// ---- Shared rig names ----------------------------------------------------
// The source model ships in left-handed orientation and was rebaked for a
// three.js coordinate system; the left side of the character is labelled
// R_* in the glTF (its fingers are the R_Finger chains on the 051..066
// range) and the right side L_*.  Keeping every bone-name decision here
// means a future rebake only has to change one file.
export const L_SHOULDER = 'L_Shoulder_J_025';
export const L_ELBOW    = 'L_Elbow_J_026';
export const L_WRIST    = 'L_Wrist_J_027';
export const R_SHOULDER = 'R_Shoulder_J_048';
export const R_ELBOW    = 'R_Elbow_J_049';
export const R_WRIST    = 'R_Wrist_J_050';
// Each list must match the arm it is waved with; a single missing bone marks
// the whole rig as action-unready and freezes the unit in the static pose.
export const L_FINGERS  = ['L_Finger1_J_028', 'L_Finger2_J_032', 'L_Finger3_J_036', 'L_Finger4_J_040', 'L_Finger5_J_044'];
export const R_FINGERS  = ['R_Finger1_J_051', 'R_Finger2_J_054', 'R_Finger3_J_058', 'R_Finger4_J_062', 'R_Finger5_J_066'];

// ---- Action helpers ------------------------------------------------------
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const smoothstep = (value) => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};

const lookAround = (progress) => {
  const phase = progress * Math.PI * 2;
  return {
    Neck_1_022: { y: Math.sin(phase) * 0.18 },
    Head_023: { y: Math.sin(phase + 0.45) * 0.42, x: Math.sin(phase * 0.5) * 0.08 },
  };
};

const stretchArms = (progress) => {
  const reach = Math.sin(progress * Math.PI);
  return {
    L_Shoulder_J_025: { z: -0.5 * reach },
    L_Elbow_J_026: { z: 0.16 * reach },
    R_Shoulder_J_048: { z: 0.5 * reach },
    R_Elbow_J_049: { z: -0.16 * reach },
    Spine3_J_018: { x: -0.08 * reach },
  };
};

const checkWristDisplay = (progress) => {
  const raise = Math.sin(progress * Math.PI);
  return {
    L_Shoulder_J_025: { z: -0.72 * raise, x: -0.12 * raise },
    L_Elbow_J_026: { z: 0.78 * raise },
    L_Wrist_J_027: { y: 0.12 * raise },
    Head_023: { x: 0.16 * raise },
  };
};

const pointAtNearestCard = (progress, context) => {
  const point = Math.sin(progress * Math.PI);
  const side = context.cardDirection < 0 ? -1 : 1;
  return {
    R_Shoulder_J_048: { z: 0.74 * point, x: -0.16 * point },
    R_Elbow_J_049: { z: -0.48 * point },
    R_Wrist_J_050: { y: side * 0.14 * point },
    Head_023: { y: side * 0.12 * point },
  };
};

// The model's left side is exported as R_*, the right side as L_* (see the
// rig-name block above).  `side` is the *logical* character side, 1 = right
// arm the way an audience reads it.
const wave = (progress, context) => {
  const lift = Math.sin(progress * Math.PI);
  const side = (context?.cursorDirection ?? 1) < 0 ? -1 : 1;
  const shoulder = side === 1 ? R_SHOULDER : L_SHOULDER;
  const elbow    = side === 1 ? R_ELBOW    : L_ELBOW;
  const wrist    = side === 1 ? R_WRIST    : L_WRIST;
  const fingers  = side === 1 ? R_FINGERS  : L_FINGERS;
  const wristWave = Math.sin(progress * Math.PI * 6) * lift;
  const pose = {
    [shoulder]: { z: 0.88 * lift * side, x: -0.1 * lift },
    [elbow]:    { z: -1.0 * lift * side },
    [wrist]:    { x:  wristWave * 0.38 * side },
  };
  fingers.forEach((bone, i) => { pose[bone] = { x: (i === 0 ? 0.18 : -0.2) * lift }; });
  return pose;
};

const footTapIdle = (progress) => ({
  R_Foot_J_01: { z: Math.sin(progress * Math.PI * 4) * Math.sin(progress * Math.PI) * 0.2 },
  Hip_J_02: { x: Math.sin(progress * Math.PI * 4) * Math.sin(progress * Math.PI) * 0.025 },
});

const leanRest = (progress) => {
  const settle = Math.sin(progress * Math.PI);
  return {
    Hip_J_02: { z: 0.1 * settle },
    Spine1_J_016: { z: -0.06 * settle },
    Spine2_J_017: { z: -0.05 * settle },
    Spine3_J_018: { z: -0.035 * settle },
    Head_023: { x: 0.04 * settle },
  };
};

// Click reaction: a single full head rotation, eased by the shared envelope.
const spinHead = (progress) => {
  const turn = progress * Math.PI * 2;
  return {
    Neck_1_022: { y: Math.sin(progress * Math.PI) * 0.22 },
    Head_023: { y: turn, x: Math.sin(progress * Math.PI) * 0.1 },
  };
};

// Click reaction: recoil lean; the vertical hop itself is applied at the group
// level in createWorld because root motion is not part of the bone rig.
const jumpBack = (progress) => {
  const hit = Math.sin(progress * Math.PI);
  return {
    Hip_J_02: { x: -0.2 * hit },
    Spine1_J_016: { x: 0.16 * hit },
    Spine2_J_017: { x: 0.12 * hit },
    Spine3_J_018: { x: 0.09 * hit },
    Head_023: { x: 0.14 * hit },
    L_Shoulder_J_025: { z: -0.48 * hit, x: -0.22 * hit },
    R_Shoulder_J_048: { z: 0.48 * hit, x: -0.22 * hit },
  };
};

// Phase E: typing at the Case Files monitor. Both hands alternate small
// keypress strokes while the head reads the screen.
const typingAtDesk = (progress) => {
  const settle = Math.min(1, progress * 5, (1 - progress) * 5);
  const beat = progress * Math.PI * 2 * 7;
  return {
    L_Shoulder_J_025: { z: -0.62 * settle, x: -0.38 * settle },
    L_Elbow_J_026: { z: 0.82 * settle, x: 0.1 * settle },
    L_Wrist_J_027: { x: Math.sin(beat) * 0.16 * settle },
    R_Shoulder_J_048: { z: 0.62 * settle, x: -0.38 * settle },
    R_Elbow_J_049: { z: -0.82 * settle, x: 0.1 * settle },
    R_Wrist_J_050: { x: Math.sin(beat + Math.PI) * 0.16 * settle },
    Head_023: { x: 0.14 * settle },
  };
};

// Phase E: perched at the desk edge. The rig has no sitting clip, so this is a
// controlled leg-fold + rest pose with the feet kept on the floor line; it is a
// lean/perch rather than a literal hips-on-desk sit.
const sitAtDesk = (progress) => {
  const settle = Math.min(1, progress * 6, (1 - progress) * 6);
  return {
    Hip_J_02: { x: -0.18 * settle },
    R_Leg_J_03: { x: -0.62 * settle },
    R_Leg2_J_04: { x: 0.74 * settle },
    R_Foot_J_01: { x: -0.1 * settle },
    L_Leg_J_00: { x: -0.62 * settle },
    L_Leg2_J_010: { x: 0.74 * settle },
    L_Foot_J_011: { x: -0.1 * settle },
    L_Shoulder_J_025: { z: -0.34 * settle, x: -0.42 * settle },
    L_Elbow_J_026: { z: 0.58 * settle },
    R_Shoulder_J_048: { z: 0.34 * settle, x: -0.42 * settle },
    R_Elbow_J_049: { z: -0.58 * settle },
    Head_023: { x: 0.08 * settle },
  };
};

// Phase E: point at the monitor above the bench.
const pointAtMonitor = (progress) => {
  const point = Math.sin(progress * Math.PI);
  return {
    R_Shoulder_J_048: { z: 0.5 * point, x: -0.92 * point },
    R_Elbow_J_049: { z: -0.24 * point },
    R_Wrist_J_050: { y: 0.1 * point },
    Head_023: { x: -0.18 * point },
    Neck_1_022: { x: -0.1 * point },
  };
};

const lookAway = (progress) => {
  const t = Math.sin(progress * Math.PI);
  return {
    Neck_1_022: { y: -0.32 * t },
    Head_023: { y: -0.58 * t, x: 0.12 * t },
    Spine3_J_018: { y: -0.1 * t },
  };
};

const shrug = (progress) => {
  const lift = Math.sin(progress * Math.PI);
  return {
    L_Shoulder_J_025: { z: 0.35 * lift, x: -0.1 * lift },
    R_Shoulder_J_048: { z: -0.35 * lift, x: -0.1 * lift },
    L_Elbow_J_026: { z: 0.38 * lift },
    R_Elbow_J_049: { z: -0.38 * lift },
    Head_023: { x: 0.14 * lift, z: 0.18 * lift },
  };
};

// Phase 3: Easter egg — stick flourish (0..0.46) followed by a polite bow (0.46..1).
const easterEggBow = (progress) => {
  if (progress < 0.46) {
    const p = progress / 0.46;
    const lift = Math.sin(p * Math.PI);
    const spin = p * Math.PI * 2;
    return {
      R_Shoulder_J_048: { z: 0.55 * lift, x: -0.35 * lift },
      R_Elbow_J_049: { z: -0.35 * lift },
      R_Wrist_J_050: { x: spin },
      Head_023: { y: 0.18 * lift, x: -0.08 * lift },
    };
  }
  const b = (progress - 0.46) / 0.54;
  const bow = Math.sin(b * Math.PI);
  return {
    Hip_J_02: { x: 0.24 * bow },
    Spine1_J_016: { x: 0.14 * bow },
    Spine2_J_017: { x: 0.12 * bow },
    Spine3_J_018: { x: 0.1 * bow },
    Head_023: { x: 0.22 * bow },
    L_Shoulder_J_025: { z: -0.25 * bow, x: 0.15 * bow },
    R_Shoulder_J_048: { z: 0.25 * bow, x: 0.15 * bow },
  };
};

// Round 4: Anomaly spot — head snaps toward orb, stick raised in alert.
const anomalySpot = (progress) => {
  const alert = Math.min(1, progress * 4) * Math.min(1, (1 - progress) * 4 + 0.35);
  return {
    R_Shoulder_J_048: { z: 0.62 * alert, x: -0.22 * alert },
    R_Elbow_J_049: { z: -0.52 * alert },
    R_Wrist_J_050: { x: -0.18 * alert },
    Head_023: { x: -0.12 * alert, y: 0.15 * alert },
    Neck_1_022: { x: -0.06 * alert },
  };
};

// Round 4: Anomaly strike — overhead wind-up (0..0.42), downward swing (0.42..0.72), follow-through.
const anomalyStrike = (progress) => {
  if (progress < 0.42) {
    const p = smoothstep(progress / 0.42);
    return {
      R_Shoulder_J_048: { z: 1.45 * p, x: -0.2 * p },
      R_Elbow_J_049: { z: -0.35 * p },
      R_Wrist_J_050: { x: -0.25 * p },
      Spine2_J_017: { x: -0.14 * p },
      Spine3_J_018: { x: -0.12 * p },
      Head_023: { x: -0.12 * p },
    };
  }
  if (progress < 0.72) {
    const s = smoothstep((progress - 0.42) / 0.3);
    return {
      R_Shoulder_J_048: { z: 1.45 * (1 - s) - 0.15 * s, x: -0.2 * (1 - s) - 0.72 * s },
      R_Elbow_J_049: { z: -0.35 * (1 - s) - 0.1 * s },
      R_Wrist_J_050: { x: -0.25 * (1 - s) + 0.42 * s },
      Spine2_J_017: { x: -0.14 * (1 - s) + 0.18 * s },
      Spine3_J_018: { x: -0.12 * (1 - s) + 0.14 * s },
      Head_023: { x: 0.12 * s },
    };
  }
  const r = smoothstep((progress - 0.72) / 0.28);
  return {
    R_Shoulder_J_048: { z: -0.15 * (1 - r), x: -0.72 * (1 - r) },
    R_Elbow_J_049: { z: -0.1 * (1 - r) },
    R_Wrist_J_050: { x: 0.42 * (1 - r) },
    Spine2_J_017: { x: 0.18 * (1 - r) },
    Spine3_J_018: { x: 0.14 * (1 - r) },
    Head_023: { x: 0.12 * (1 - r) },
  };
};

// Round 4: Anomaly aftermath — lowered stick + satisfied nod.
const anomalyAftermath = (progress) => {
  const nod = Math.sin(progress * Math.PI * 2) * Math.sin(progress * Math.PI);
  return {
    Head_023: { x: 0.26 * nod },
    Neck_1_022: { x: 0.12 * nod },
  };
};

const DEFINITIONS = {
  lookAround: { duration: 3.6, sample: lookAround },
  stretchArms: { duration: 3.8, sample: stretchArms },
  checkWristDisplay: { duration: 3.2, sample: checkWristDisplay },
  pointAtNearestCard: { duration: 2.8, sample: pointAtNearestCard },
  wave: { duration: 2.6, sample: wave },
  footTapIdle: { duration: 3.4, sample: footTapIdle },
  leanRest: { duration: 4.2, sample: leanRest },
  spinHead: { duration: 2.2, sample: spinHead },
  jumpBack: { duration: 1.5, sample: jumpBack },
  typingAtDesk: { duration: 7, sample: typingAtDesk },
  sitAtDesk: { duration: 6, sample: sitAtDesk },
  pointAtMonitor: { duration: 3.2, sample: pointAtMonitor },
  lookAway: { duration: 1.8, sample: lookAway },
  shrug: { duration: 2.0, sample: shrug },
  easterEggBow: { duration: 2.2, sample: easterEggBow },
  anomalySpot: { duration: 0.6, sample: anomalySpot },
  anomalyStrike: { duration: 0.75, sample: anomalyStrike },
  anomalyAftermath: { duration: 1.2, sample: anomalyAftermath },
};

export const ROBOT_ACTION_NAMES = Object.freeze(Object.keys(DEFINITIONS));
export const ACTION_BONE_NAMES = Object.freeze([...new Set(
  Object.values(DEFINITIONS).flatMap(({ sample }) => Object.keys(sample(0.5, { cardDirection: 1 })))
)]);

export function getRobotActionDuration(name) {
  return DEFINITIONS[name]?.duration ?? 3;
}

export function createRobotActionPlayer() {
  return { name: null, elapsed: 0, duration: 0, progress: 0, releasing: false, releaseElapsed: 0, releaseWeight: 0 };
}

export function startRobotAction(player, name, duration = getRobotActionDuration(name)) {
  if (!DEFINITIONS[name]) return false;
  Object.assign(player, { name, elapsed: 0, duration, progress: 0, releasing: false, releaseElapsed: 0, releaseWeight: 0 });
  return true;
}

export function stopRobotAction(player) {
  if (!player.name || player.releasing) return;
  player.releasing = true;
  player.releaseElapsed = 0;
  player.releaseWeight = player.lastWeight || 0;
}

export function updateRobotAction(player, deltaSeconds, context = {}) {
  if (!player.name) return null;
  const definition = DEFINITIONS[player.name];
  if (!definition) {
    Object.assign(player, createRobotActionPlayer());
    return null;
  }

  let progress;
  let weight;
  if (player.releasing) {
    player.releaseElapsed += deltaSeconds;
    progress = 1;
    weight = player.releaseWeight * (1 - smoothstep(player.releaseElapsed / 0.3));
  } else {
    player.elapsed += deltaSeconds;
    progress = clamp(player.elapsed / player.duration, 0, 1);
    const fadeIn = smoothstep(player.elapsed / 0.28);
    const fadeOut = smoothstep((player.duration - player.elapsed) / 0.38);
    weight = Math.min(fadeIn, fadeOut);
  }

  const result = { name: player.name, rotations: definition.sample(progress, context), weight, progress };
  player.progress = progress;
  player.lastWeight = weight;
  if ((player.releasing && weight <= 0.001) || (!player.releasing && player.elapsed >= player.duration)) {
    Object.assign(player, createRobotActionPlayer());
  }
  return result;
}