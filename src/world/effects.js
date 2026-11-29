import * as THREE from 'three';

/**
 * effects.js — Procedural Three.js effects for Anomaly & Found-Bug scenarios.
 * Zero external 3D assets: builds orbs, additive halos, orbiting sparks,
 * expanding shockwave rings, and gravity-free spark bursts from code.
 *
 * Shared base textures/geometries prevent GPU memory leaks across 50+ runs;
 * per-instance materials and dynamic point buffers are disposed on removal.
 */

let sharedHaloTex = null;
let sharedSparkTex = null;
let sharedOrbGeo = null;
let sharedRingGeo = null;

function getHaloTexture() {
  if (sharedHaloTex) return sharedHaloTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(180, 252, 255, 0.95)');
  g.addColorStop(0.28, 'rgba(0, 240, 255, 0.55)');
  g.addColorStop(0.65, 'rgba(0, 200, 230, 0.14)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  sharedHaloTex = new THREE.CanvasTexture(c);
  sharedHaloTex.colorSpace = THREE.SRGBColorSpace;
  return sharedHaloTex;
}

function getSparkTexture() {
  if (sharedSparkTex) return sharedSparkTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.35, 'rgba(103, 232, 249, 0.85)');
  g.addColorStop(1, 'rgba(0, 240, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  sharedSparkTex = new THREE.CanvasTexture(c);
  sharedSparkTex.colorSpace = THREE.SRGBColorSpace;
  return sharedSparkTex;
}

function getOrbGeometry() {
  if (!sharedOrbGeo) {
    sharedOrbGeo = new THREE.SphereGeometry(0.058, 16, 12);
  }
  return sharedOrbGeo;
}

function getRingGeometry() {
  if (!sharedRingGeo) {
    sharedRingGeo = new THREE.RingGeometry(0.06, 0.09, 32);
  }
  return sharedRingGeo;
}

/**
 * Create a glowing teal anomaly orb with additive halo and 4 orbiting sparks.
 */
export function createOrb(position = { x: 0, y: 0, z: 0 }, options = {}) {
  const scale = options.scale ?? 1;
  const color = options.color ?? '#00f0ff';
  const orbitCount = options.orbitCount ?? 4;

  const group = new THREE.Group();
  group.position.set(position.x || 0, position.y || 0, position.z ?? 0);
  group.scale.setScalar(scale);

  const sphereMat = new THREE.MeshStandardMaterial({
    color: '#67e8f9',
    emissive: color,
    emissiveIntensity: 1.85,
    roughness: 0.2,
    metalness: 0.1,
    transparent: true,
    opacity: 0.96,
  });
  const sphere = new THREE.Mesh(getOrbGeometry(), sphereMat);
  group.add(sphere);

  const haloMat = new THREE.SpriteMaterial({
    map: getHaloTexture(),
    color,
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const halo = new THREE.Sprite(haloMat);
  halo.scale.setScalar(0.34);
  group.add(halo);

  // Orbiting spark points (3 to 5)
  const orbitPositions = new Float32Array(orbitCount * 3);
  const orbitAngles = [];
  const orbitRadii = [];
  const orbitSpeeds = [];
  const orbitTilts = [];
  for (let i = 0; i < orbitCount; i += 1) {
    orbitAngles.push((i / orbitCount) * Math.PI * 2);
    orbitRadii.push(0.1 + (i % 2) * 0.035);
    orbitSpeeds.push(2.6 + i * 0.65);
    orbitTilts.push((i - orbitCount * 0.5) * 0.45);
  }
  const orbitGeo = new THREE.BufferGeometry();
  orbitGeo.setAttribute('position', new THREE.BufferAttribute(orbitPositions, 3));
  const orbitMat = new THREE.PointsMaterial({
    size: 0.042,
    map: getSparkTexture(),
    color: '#a5f3fc',
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: false,
  });
  const orbitPoints = new THREE.Points(orbitGeo, orbitMat);
  group.add(orbitPoints);

  let age = 0;
  let disposed = false;

  const update = (dt, time = 0) => {
    if (disposed) return;
    age += dt;
    // Brief flicker-in during first 0.35s
    const flicker = age < 0.35 ? (0.4 + 0.6 * Math.abs(Math.sin(age * 38))) : 1;
    const pulse = 1 + Math.sin((time || age) * 5.2) * 0.12;
    sphere.scale.setScalar(pulse * Math.min(1, age / 0.18));
    halo.scale.setScalar(0.34 * pulse * flicker);
    haloMat.opacity = 0.78 * flicker;
    sphereMat.opacity = 0.95 * flicker;

    const attr = orbitGeo.getAttribute('position');
    for (let i = 0; i < orbitCount; i += 1) {
      const a = orbitAngles[i] + age * orbitSpeeds[i];
      const r = orbitRadii[i];
      const tilt = orbitTilts[i];
      attr.setXYZ(
        i,
        Math.cos(a) * r,
        Math.sin(a) * r * Math.cos(tilt),
        Math.sin(a) * r * Math.sin(tilt)
      );
    }
    attr.needsUpdate = true;
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    group.parent?.remove(group);
    sphereMat.dispose();
    haloMat.dispose();
    orbitGeo.dispose();
    orbitMat.dispose();
  };

  return { group, sphere, halo, orbitPoints, update, dispose };
}

/**
 * Create an expanding additive shockwave ring.
 */
export function createRing(position = { x: 0, y: 0, z: 0 }, options = {}) {
  const duration = options.duration ?? 0.48;
  const maxScale = options.maxScale ?? 4.8;
  const color = options.color ?? '#22d3ee';

  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(getRingGeometry(), mat);
  mesh.position.set(position.x || 0, position.y || 0, position.z ?? 0.02);

  let elapsed = 0;
  let disposed = false;

  const update = (dt) => {
    if (disposed) return true;
    elapsed += dt;
    const t = Math.min(1, elapsed / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    mesh.scale.setScalar(0.5 + eased * maxScale);
    mat.opacity = 0.95 * (1 - t);
    if (t >= 1) {
      dispose();
      return true;
    }
    return false;
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    mesh.parent?.remove(mesh);
    mat.dispose();
  };

  return { mesh, update, dispose, get isDone() { return disposed; } };
}

/**
 * Create a gravity-free radial spark burst + brief additive flash.
 */
export function sparkBurst(position = { x: 0, y: 0, z: 0 }, count = 40, options = {}) {
  const duration = options.duration ?? 0.65;
  const speedMin = options.speedMin ?? 0.65;
  const speedMax = options.speedMax ?? 1.95;

  const group = new THREE.Group();
  group.position.set(position.x || 0, position.y || 0, position.z ?? 0.03);

  const positions = new Float32Array(count * 3);
  const velocities = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const theta = Math.random() * Math.PI * 2;
    const phi = (Math.random() - 0.5) * Math.PI * 0.6;
    const spd = speedMin + Math.random() * (speedMax - speedMin);
    velocities[i * 3] = Math.cos(theta) * Math.cos(phi) * spd;
    velocities[i * 3 + 1] = Math.sin(theta) * Math.cos(phi) * spd;
    velocities[i * 3 + 2] = Math.sin(phi) * spd * 0.35;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.055,
    map: getSparkTexture(),
    color: options.color ?? '#67e8f9',
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: false,
  });
  const points = new THREE.Points(geo, mat);
  group.add(points);

  const flashMat = new THREE.SpriteMaterial({
    map: getHaloTexture(),
    color: '#e0faff',
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flash = new THREE.Sprite(flashMat);
  flash.scale.setScalar(0.55);
  group.add(flash);

  let elapsed = 0;
  let disposed = false;

  const update = (dt) => {
    if (disposed) return true;
    elapsed += dt;
    const t = Math.min(1, elapsed / duration);
    const drag = Math.pow(0.18, dt);

    const attr = geo.getAttribute('position');
    for (let i = 0; i < count; i += 1) {
      const ix = i * 3;
      positions[ix] += velocities[ix] * dt;
      positions[ix + 1] += velocities[ix + 1] * dt;
      positions[ix + 2] += velocities[ix + 2] * dt;
      velocities[ix] *= drag;
      velocities[ix + 1] *= drag;
      velocities[ix + 2] *= drag;
    }
    attr.needsUpdate = true;
    mat.opacity = 1 - Math.pow(t, 1.6);

    const flashT = Math.min(1, elapsed / 0.18);
    flash.scale.setScalar(0.55 + flashT * 0.7);
    flashMat.opacity = Math.max(0, 1 - flashT);

    if (t >= 1) {
      dispose();
      return true;
    }
    return false;
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    group.parent?.remove(group);
    geo.dispose();
    mat.dispose();
    flashMat.dispose();
  };

  return { group, points, flash, update, dispose, get isDone() { return disposed; } };
}

/**
 * Explode an orb into a ring + spark burst, disposing and removing the orb.
 */
export function explodeOrb(orb, parent, options = {}) {
  const pos = orb?.group?.position
    ? { x: orb.group.position.x, y: orb.group.position.y, z: orb.group.position.z }
    : { x: 0, y: 0, z: 0 };
  orb?.dispose?.();
  const ring = createRing(pos, options.ring);
  const burst = sparkBurst(pos, options.count ?? 40, options.burst);
  if (parent) {
    parent.add(ring.mesh);
    parent.add(burst.group);
  }
  return { ring, burst };
}

/**
 * Dispose shared module-level geometries and textures (called on full world teardown).
 */
export function disposeEffectsAssets() {
  sharedHaloTex?.dispose();
  sharedSparkTex?.dispose();
  sharedOrbGeo?.dispose();
  sharedRingGeo?.dispose();
  sharedHaloTex = null;
  sharedSparkTex = null;
  sharedOrbGeo = null;
  sharedRingGeo = null;
}

/**
 * Lightweight manager for active transient effects (rings & bursts).
 */
export function createEffectsManager(parent) {
  const active = new Set();

  return {
    spawnOrb(position, options) {
      const orb = createOrb(position, options);
      parent.add(orb.group);
      return orb;
    },
    explode(orb, options) {
      const { ring, burst } = explodeOrb(orb, parent, options);
      active.add(ring);
      active.add(burst);
      return { ring, burst };
    },
    ring(position, options) {
      const r = createRing(position, options);
      parent.add(r.mesh);
      active.add(r);
      return r;
    },
    burst(position, count, options) {
      const b = sparkBurst(position, count, options);
      parent.add(b.group);
      active.add(b);
      return b;
    },
    update(dt) {
      active.forEach((fx) => {
        if (fx.update(dt)) active.delete(fx);
      });
    },
    clear() {
      active.forEach((fx) => fx.dispose());
      active.clear();
    },
    get activeCount() {
      return active.size;
    },
  };
}
