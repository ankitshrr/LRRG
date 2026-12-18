import test from 'node:test';
import assert from 'node:assert/strict';
import {
  THEME_MOODS,
  colorizeCode,
  computeFrameState,
  detectBassDropFromSamples,
  generateRemotionFiles,
  interpolate,
  scaleCameraPreset,
  type VideoProject,
} from './videoMath';
import { buildZipArchive } from './zipBuilder';

const SAMPLE_PROJECT: VideoProject = {
  fileName: 'come_home.py',
  duration: 16,
  drop: 8,
  fontSize: 36,
  lineHeight: 78,
  glowStrength: 24,
  mood: 'deep-violet',
  stageTemplate: 'vscode-window',
  backdropStyle: 'aurora-mesh',
  lines: [
    { id: '1', code: 'def come_home(you):', start: 0.0, end: 0.9 },
    { id: '2', code: '    rain = "on my window"', start: 1.0, end: 2.8 },
    { id: '3', code: '    # and tonight...', start: 6.0, end: 7.6 },
    { id: '4', code: '    if missing(you):', start: 8.0, end: 9.4 },
    { id: '5', code: '        call("one more time")', start: 9.6, end: 11.4 },
    { id: '6', code: '    return "come home"', start: 14.2, end: 15.4 },
  ],
  camera: [
    { t: 0, zoom: 1.0, turn: -14, tilt: -5 },
    { t: 3, zoom: 1.35, turn: 8, tilt: 3 },
    { t: 8, zoom: 1.5, turn: -4, tilt: -2 },
    { t: 16, zoom: 1.4, turn: 10, tilt: 4 },
  ],
};

test('colorizeCode splits Python tokens accurately', () => {
  const palette = THEME_MOODS['deep-violet'];
  const tokens = colorizeCode('    if missing(you):', palette);
  const kinds = tokens.map((t) => t.kind);
  assert.ok(kinds.includes('keyword'), 'should recognize `if` as keyword');
  assert.ok(kinds.includes('func'), 'should recognize `missing` as func');
  assert.equal(tokens.map((t) => t.text).join(''), '    if missing(you):');

  const commentTokens = colorizeCode('    # and tonight...', palette);
  assert.equal(commentTokens[1].kind, 'comment');

  const stringTokens = colorizeCode('    rain = "on my window"', palette);
  assert.ok(stringTokens.some((t) => t.kind === 'str' && t.text === '"on my window"'));
});

test('interpolate clamps and eases across multi-point keyframes', () => {
  assert.equal(interpolate(-1, [0, 3, 8], [1, 1.35, 1.5]), 1);
  assert.equal(interpolate(12, [0, 3, 8], [1, 1.35, 1.5]), 1.5);
  assert.equal(interpolate(3, [0, 3, 8], [1, 1.35, 1.5]), 1.35);
});

test('computeFrameState switches theme at DROP, tracks activeCol, and types progressively', () => {
  const beforeDrop = computeFrameState(1.9, SAMPLE_PROJECT);
  assert.equal(beforeDrop.dark, 0);
  assert.equal(beforeDrop.flash, 0);
  assert.equal(beforeDrop.activeLineIndex, 1);
  assert.ok(beforeDrop.activeCol > 1);
  assert.ok(
    beforeDrop.visibleLines[1].typedChars > 0 &&
      beforeDrop.visibleLines[1].typedChars < SAMPLE_PROJECT.lines[1].code.length,
    'line 2 should be partially typed mid-duration',
  );

  const atLineStart = computeFrameState(1.0, SAMPLE_PROJECT);
  assert.equal(
    atLineStart.visibleLines[1].typedChars,
    4,
    'leading indentation should appear immediately at line.start so visible typing starts on beat',
  );

  const atPeakFlash = computeFrameState(8.04, SAMPLE_PROJECT);
  assert.ok(atPeakFlash.dark > 0.4 && atPeakFlash.dark <= 1);
  assert.ok(atPeakFlash.flash > 0.9, 'flash should peak right after drop');

  const afterDrop = computeFrameState(14.8, SAMPLE_PROJECT);
  assert.equal(afterDrop.dark, 1);
  assert.equal(afterDrop.flash, 0);
  assert.equal(afterDrop.activeLineIndex, 5);
  assert.ok(
    afterDrop.visibleLines[0].blurPx > 0 && afterDrop.visibleLines[0].opacity < 1,
    'older lines should blur and dim',
  );
});

test('scaleCameraPreset anchors drop keyframe to exact project drop second', () => {
  const scaled = scaleCameraPreset(
    [
      { tNorm: 0, zoom: 1.0, turn: -10, tilt: -3 },
      { tNorm: 0.5, anchorDrop: true, zoom: 1.65, turn: 8, tilt: 2 },
      { tNorm: 1, zoom: 1.2, turn: -6, tilt: -2 },
    ],
    20,
    9.5,
  );
  assert.equal(scaled[0].t, 0);
  assert.equal(scaled[1].t, 9.5);
  assert.equal(scaled[2].t, 20);
});

test('detectBassDropFromSamples detects a low-frequency bass drop at 8.0s', () => {
  const sampleRate = 16000;
  const duration = 16;
  const samples = new Float32Array(sampleRate * duration);
  for (let i = 0; i < samples.length; i++) {
    const t = i / sampleRate;
    const chime = 0.08 * Math.sin(2 * Math.PI * 660 * t);
    const subBass = t >= 8.0 ? 0.8 * Math.sin(2 * Math.PI * 60 * t) : 0;
    samples[i] = chime + subBass;
  }
  const detected = detectBassDropFromSamples(samples, sampleRate);
  assert.ok(
    Math.abs(detected - 8.0) <= 0.3,
    `expected bass drop near 8.0s, got ${detected}s`,
  );
});

test('generateRemotionFiles outputs VS Code chrome when stageTemplate is vscode-window', () => {
  const files = generateRemotionFiles(SAMPLE_PROJECT);
  assert.ok(files['src/lyrics.ts'].includes("FILE_NAME = 'come_home.py'"));
  assert.ok(files['src/lyrics.ts'].includes("STAGE_TEMPLATE = 'vscode-window'"));
  assert.ok(files['src/Video.tsx'].includes('Visual Studio Code'));
  assert.ok(files['scripts/words.py'].includes('WhisperModel'));
});

test('buildZipArchive builds a valid PKZIP archive with expected signatures', () => {
  const zip = buildZipArchive([
    { path: 'coding-music/package.json', content: '{"name":"coding-music"}' },
    { path: 'coding-music/src/index.ts', content: 'export {};' },
  ]);
  assert.equal(zip[0], 0x50);
  assert.equal(zip[1], 0x4b);
  assert.equal(zip[2], 0x03);
  assert.equal(zip[3], 0x04);
  const eocdOffset = zip.length - 22;
  assert.equal(zip[eocdOffset], 0x50);
  assert.equal(zip[eocdOffset + 1], 0x4b);
  assert.equal(zip[eocdOffset + 2], 0x05);
  assert.equal(zip[eocdOffset + 3], 0x06);
});

test('computeFrameState typewriter mode pans camera from left to right as line types', () => {
  const twProject: VideoProject = {
    ...SAMPLE_PROJECT,
    cameraMode: 'typewriter',
    lines: [
      { id: '1', code: '    rain = "falling on my window"', start: 1.0, end: 3.0 },
    ],
  };

  const atStart = computeFrameState(1.0, twProject);
  const atEnd = computeFrameState(3.0, twProject);
  // As typing advances left -> right, camera pans left (panX decreases) and turns left-to-right
  assert.ok(atStart.panX > atEnd.panX, `expected panX ${atStart.panX} > ${atEnd.panX}`);
  assert.ok(atStart.turn > atEnd.turn, `expected turn ${atStart.turn} > ${atEnd.turn}`);
  // Line slides smoothly down into place over first 0.28s
  assert.ok(atStart.visibleLines[0].offsetY < 0 && atEnd.visibleLines[0].offsetY === 0);
});
