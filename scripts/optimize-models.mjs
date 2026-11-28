#!/usr/bin/env node
/**
 * Model pipeline for the persistent world.
 *
 * Sources live in ./models (the reference folder). Runtime files are written to
 * ./public/models/*.opt.glb:
 *   - walk_robot.glb        protagonist, keeps skin + "Take 001"
 *   - computer.glb          Case Files bench; converted from spec/gloss first
 *   - tech_scavenger_hood   Credentials keeper
 *   - holo_desk.glb         Dispatch surface
 *   - robot_rk11.glb        static fallback if the rigged unit fails
 *
 * Meshes are deliberately NOT flattened/joined: the Case Files screens are
 * identified individually so their materials can be replaced with live project
 * feeds. Geometry + animation use meshopt; the runtime installs the matching
 * decoder from three/addons.
 *
 * Usage:
 *   MODELS_DIR=/path/to/reference/models npm run optimize:models
 *   npm run optimize:models -- --src /path/to/reference/models
 * If neither is given, ./models is used.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = process.cwd();
const argSrc = process.argv.indexOf('--src');
const SRC = argSrc > -1
  ? path.resolve(process.argv[argSrc + 1])
  : path.resolve(process.env.MODELS_DIR || path.join(ROOT, 'models'));
const OUT = path.join(ROOT, 'public', 'models');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'portfolio-models-'));
const CLI = path.join(ROOT, 'node_modules', '.bin', 'gltf-transform');

const SHARED = [
  '--compress', 'meshopt',
  '--texture-compress', 'webp',
  '--texture-size', '1024',
  '--flatten', 'false',
  '--join', 'false',
  '--instance', 'false',
  '--palette', 'false',
  '--simplify', 'false',
  '--prune', 'true',
  '--resample', 'true',
];

const MODELS = [
  { src: 'walk_robot.glb', out: 'walk-robot.opt.glb', metalrough: false },
  { src: 'computer.glb', out: 'computer.opt.glb', metalrough: true },
  { src: 'tech_scavenger_hood.glb', out: 'keeper.opt.glb', metalrough: false },
  { src: 'holo_desk.glb', out: 'holo-desk.opt.glb', metalrough: false },
  { src: 'robot_rk11.glb', out: 'rk11.opt.glb', metalrough: false },
];

if (!fs.existsSync(CLI)) {
  console.error('gltf-transform CLI not found. Run `npm install` first.');
  process.exit(1);
}
if (!fs.existsSync(SRC)) {
  console.error(`Source folder not found: ${SRC}`);
  console.error('Set MODELS_DIR or pass -- --src /path/to/models');
  process.exit(1);
}

fs.mkdirSync(OUT, { recursive: true });

function run(args) {
  const result = spawnSync(CLI, args, { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status || 1);
}

for (const model of MODELS) {
  const input = path.join(SRC, model.src);
  const output = path.join(OUT, model.out);
  if (!fs.existsSync(input)) {
    console.error(`[skip] missing ${input}`);
    continue;
  }

  let working = input;
  if (model.metalrough) {
    working = path.join(TMP, `${path.basename(model.src, '.glb')}.metalrough.glb`);
    console.log(`\n[metalrough] ${model.src}`);
    run(['metalrough', input, working]);
  }

  console.log(`[optimize] ${model.src} -> public/models/${model.out}`);
  run(['optimize', working, output, ...SHARED]);

  const before = fs.statSync(input).size / 1024 / 1024;
  const after = fs.statSync(output).size / 1024 / 1024;
  console.log(`           ${before.toFixed(2)} MB -> ${after.toFixed(2)} MB`);
  if (model.src === 'walk_robot.glb' && after > 5) {
    console.warn('           warning: walk robot is above the 5 MB target');
  }
  if (model.src === 'computer.glb' && after > 3) {
    console.warn('           warning: computer is above the 3 MB target');
  }
  if (model.src === 'tech_scavenger_hood.glb' && after > 2) {
    console.warn('           warning: keeper is above the 2 MB target');
  }
  if (model.src === 'holo_desk.glb' && after > 1.5) {
    console.warn('           warning: holo desk is above the 1.5 MB target');
  }
}

fs.rmSync(TMP, { recursive: true, force: true });
console.log('\nDone. Runtime models are in public/models.');
