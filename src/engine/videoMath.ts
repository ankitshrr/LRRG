export type TokenKind = 'comment' | 'str' | 'keyword' | 'func' | 'plain';

export interface CodeLine {
  id: string;
  code: string;
  start: number;
  end: number;
}

export interface CameraKeyframe {
  t: number;
  zoom: number;
  turn: number;
  tilt: number;
}

export type ThemeMoodId = 'deep-violet' | 'crimson-pulse' | 'retro-terminal';

export type StageTemplateId =
  | 'vscode-window'
  | 'vscode-terminal'
  | 'vscode-glass'
  | 'floating-3d';

export type BackdropStyleId =
  | 'aurora-mesh'
  | 'studio-grid'
  | 'cyber-horizon'
  | 'clean-solid';

export interface ThemePalette {
  id: ThemeMoodId;
  name: string;
  lightBg: string;
  darkBg: string;
  editorLightBg: string;
  editorDarkBg: string;
  chromeLightBg: string;
  chromeDarkBg: string;
  statusLightBg: string;
  statusDarkBg: string;
  radialGlow: string;
  accentGlow: string;
  flashColor: string;
  tokens: Record<TokenKind, [string, string]>;
}

export interface VideoProject {
  fileName: string;
  duration: number;
  drop: number;
  fontSize: number;
  lineHeight: number;
  glowStrength: number;
  mood: ThemeMoodId;
  stageTemplate: StageTemplateId;
  backdropStyle: BackdropStyleId;
  cameraMode?: 'choreography' | 'typewriter';
  lines: CodeLine[];
  camera: CameraKeyframe[];
}

export interface ColoredToken {
  text: string;
  kind: TokenKind;
  colorPair: [string, string];
}

export interface RenderedLineState {
  id: string;
  index: number;
  code: string;
  typedChars: number;
  opacity: number;
  offsetY: number;
  blurPx: number;
  isActive: boolean;
  tokens: Array<{
    text: string;
    color: string;
  }>;
}

export interface FrameState {
  t: number;
  dark: number;
  flash: number;
  backgroundColor: string;
  editorBgColor: string;
  chromeBgColor: string;
  statusBarColor: string;
  borderColor: string;
  radialGlowColor: string;
  accentGlowColor: string;
  flashColor: string;
  commentColor: string;
  cursorColor: string;
  zoom: number;
  turn: number;
  tilt: number;
  panX: number;
  panY: number;
  scrollOffset: number;
  activeLineIndex: number;
  activeCol: number;
  visibleLines: RenderedLineState[];
}

export const THEME_MOODS: Record<ThemeMoodId, ThemePalette> = {
  'deep-violet': {
    id: 'deep-violet',
    name: 'Midnight Violet (VS Code)',
    lightBg: '#DCE6F7',
    darkBg: '#060718',
    editorLightBg: '#FFFFFF',
    editorDarkBg: '#0E1124',
    chromeLightBg: '#F3F4F8',
    chromeDarkBg: '#090B17',
    statusLightBg: '#0062E6',
    statusDarkBg: '#4C1D95',
    radialGlow: '#4C1D95',
    accentGlow: '#38BDF8',
    flashColor: '#A78BFA',
    tokens: {
      keyword: ['#7C3AED', '#C792EA'],
      func: ['#1D4ED8', '#7DD3FC'],
      str: ['#C2410C', '#FDE68A'],
      comment: ['#64748B', '#94A3B8'],
      plain: ['#1E293B', '#E2E8F0'],
    },
  },
  'crimson-pulse': {
    id: 'crimson-pulse',
    name: 'Crimson Pulse',
    lightBg: '#F4E5EA',
    darkBg: '#120409',
    editorLightBg: '#FFFDFD',
    editorDarkBg: '#19070E',
    chromeLightBg: '#F8EEF1',
    chromeDarkBg: '#110409',
    statusLightBg: '#BE123C',
    statusDarkBg: '#881337',
    radialGlow: '#881337',
    accentGlow: '#FB7185',
    flashColor: '#FB7185',
    tokens: {
      keyword: ['#BE123C', '#FDA4AF'],
      func: ['#1D4ED8', '#FDBA74'],
      str: ['#B45309', '#FDE68A'],
      comment: ['#64748B', '#FCA5A5'],
      plain: ['#1E293B', '#F8FAFC'],
    },
  },
  'retro-terminal': {
    id: 'retro-terminal',
    name: 'Matrix Emerald',
    lightBg: '#DFEFE6',
    darkBg: '#03120A',
    editorLightBg: '#FAFDFB',
    editorDarkBg: '#061A10',
    chromeLightBg: '#ECF5F0',
    chromeDarkBg: '#04120B',
    statusLightBg: '#047857',
    statusDarkBg: '#065F46',
    radialGlow: '#065F46',
    accentGlow: '#34D399',
    flashColor: '#34D399',
    tokens: {
      keyword: ['#047857', '#6EE7B7'],
      func: ['#0F766E', '#5EEAD4'],
      str: ['#B45309', '#FDE047'],
      comment: ['#64748B', '#6EE7B7'],
      plain: ['#1E293B', '#D1FAE5'],
    },
  },
};

const TOKEN_PATTERN = new RegExp(
  [
    '(#.*$)',
    '("[^"]*"?|\'[^\']*\'?)',
    '\\b(def|if|elif|else|while|for|in|with|return|import|from|as|class|pass|await|async|True|False|None)\\b',
    '(\\w+)(?=\\()',
    '(\\s+|\\w+|[^\\w\\s])',
  ].join('|'),
  'g',
);

const TOKEN_ORDER: readonly TokenKind[] = ['comment', 'str', 'keyword', 'func', 'plain'];

export function colorizeCode(code: string, palette: ThemePalette): ColoredToken[] {
  if (!code) return [];
  const matches = [...code.matchAll(TOKEN_PATTERN)];
  return matches.map((m) => {
    const groupIdx = m.slice(1).findIndex(Boolean);
    const kind: TokenKind = groupIdx >= 0 ? TOKEN_ORDER[groupIdx] : 'plain';
    return {
      text: m[0],
      kind,
      colorPair: palette.tokens[kind],
    };
  });
}

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function easeInOutSin(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

export function interpolate(
  input: number,
  inputRange: number[],
  outputRange: number[],
  options?: { easing?: (t: number) => number; clamp?: boolean },
): number {
  if (inputRange.length === 0 || outputRange.length === 0) return 0;
  if (inputRange.length === 1) return outputRange[0];

  const shouldClamp = options?.clamp ?? true;
  const easing = options?.easing;

  if (input <= inputRange[0]) {
    if (shouldClamp) return outputRange[0];
  }
  const lastIdx = inputRange.length - 1;
  if (input >= inputRange[lastIdx]) {
    if (shouldClamp) return outputRange[lastIdx];
  }

  let seg = 0;
  for (let i = 0; i < lastIdx; i++) {
    if (input >= inputRange[i] && input <= inputRange[i + 1]) {
      seg = i;
      break;
    }
    if (input > inputRange[i + 1]) {
      seg = i + 1;
    }
  }
  seg = clamp(seg, 0, lastIdx - 1);

  const inStart = inputRange[seg];
  const inEnd = inputRange[seg + 1];
  const outStart = outputRange[seg];
  const outEnd = outputRange[seg + 1];

  const span = inEnd - inStart;
  let progress = span === 0 ? 0 : (input - inStart) / span;
  if (shouldClamp) {
    progress = clamp(progress, 0, 1);
  }
  if (easing) {
    progress = easing(clamp(progress, 0, 1));
  }
  return outStart + (outEnd - outStart) * progress;
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function interpolateColor(factor: number, lightHex: string, darkHex: string): string {
  const f = clamp(factor, 0, 1);
  const [r1, g1, b1] = hexToRgb(lightHex);
  const [r2, g2, b2] = hexToRgb(darkHex);
  const r = Math.round(r1 + (r2 - r1) * f);
  const g = Math.round(g1 + (g2 - g1) * f);
  const b = Math.round(b1 + (b2 - b1) * f);
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Scales normalized camera keyframes (tNorm 0..1) cleanly to any project duration & drop timestamp,
 * keeping keyframes >= 1.5s apart (when duration permits) so 3D motion stays smooth.
 */
export function scaleCameraPreset(
  points: Array<{ tNorm: number; anchorDrop?: boolean; zoom: number; turn: number; tilt: number }>,
  duration: number,
  drop: number,
): CameraKeyframe[] {
  const minGap = duration >= 8 ? 1.5 : 0.6;
  const clampedDrop = clamp(drop, 0, duration);

  const raw = points
    .map((pt) => {
      const rawT = pt.anchorDrop ? clampedDrop : pt.tNorm * duration;
      return {
        t: Number(clamp(rawT, 0, duration).toFixed(2)),
        anchorDrop: Boolean(pt.anchorDrop),
        zoom: pt.zoom,
        turn: pt.turn,
        tilt: pt.tilt,
      };
    })
    .sort((a, b) => a.t - b.t);

  // Drop intermediate non-anchor points that sit too close to the anchorDrop or endpoints
  const filtered: typeof raw = [];
  for (let i = 0; i < raw.length; i++) {
    const cur = raw[i];
    const isEndpoint = i === 0 || i === raw.length - 1;
    if (cur.anchorDrop || isEndpoint) {
      filtered.push(cur);
      continue;
    }
    const anchor = raw.find((p) => p.anchorDrop);
    if (anchor && Math.abs(cur.t - anchor.t) < minGap) {
      continue;
    }
    const prev = filtered[filtered.length - 1];
    const nextEnd = raw[raw.length - 1].t;
    if (prev && cur.t - prev.t < minGap) continue;
    if (nextEnd - cur.t < minGap) continue;
    filtered.push(cur);
  }

  return filtered.map(({ t, zoom, turn, tilt }) => ({ t, zoom, turn, tilt }));
}

const VSCODE_DARK_PLUS_TOKENS: Record<TokenKind, string> = {
  keyword: '#C586C0',
  func: '#DCDCAA',
  str: '#CE9178',
  comment: '#6A9955',
  plain: '#D4D4D4',
};

export function computeFrameState(t: number, project: VideoProject): FrameState {
  const palette = THEME_MOODS[project.mood] ?? THEME_MOODS['deep-violet'];
  const drop = project.drop;
  const isVsCode = project.stageTemplate !== 'floating-3d';

  const dark = interpolate(t, [drop - 0.02, drop + 0.1], [0, 1], { clamp: true });
  const flash = interpolate(
    t,
    [drop - 0.02, drop + 0.04, drop + 0.7],
    [0, 1, 0],
    { clamp: true },
  );

  const pick = ([light, night]: [string, string]) => interpolateColor(dark, light, night);

  const sortedCam = [...project.camera].sort((a, b) => a.t - b.t);
  const camTimes = sortedCam.length > 0 ? sortedCam.map((k) => k.t) : [0];
  const camVal = (key: 'zoom' | 'turn' | 'tilt', fallback: number) =>
    sortedCam.length > 0
      ? interpolate(
          t,
          camTimes,
          sortedCam.map((k) => k[key]),
          { clamp: true, easing: easeInOutSin },
        )
      : fallback;

  const lines = project.lines;
  let activeLineIndex = -1;
  let latestStart = -Infinity;
  for (let i = 0; i < lines.length; i++) {
    if (t >= lines[i].start && lines[i].start >= latestStart) {
      latestStart = lines[i].start;
      activeLineIndex = i;
    }
  }
  const scrollOffset = lines.slice(1).reduce(
    (y, b) =>
      y +
      interpolate(t, [b.start - 0.35, b.start + 0.35], [0, 1], {
        clamp: true,
        easing: easeInOutSin,
      }),
    0,
  );

  // Typewriter camera tracking: smoothly follow typing left -> right and carriage-return between lines
  let zoom = camVal('zoom', 1);
  let turn = camVal('turn', -8);
  let tilt = camVal('tilt', -3);
  let panX = -turn * 2.4;
  let panY = tilt * 3.0;

  if (project.cameraMode === 'typewriter') {
    const cursorTimes: number[] = [];
    const cursorCharCols: number[] = [];

    lines.forEach((line) => {
      if (!line.code.trim()) return;
      const lead = line.code.length - line.code.trimStart().length;
      const s = line.start;
      const e = Math.max(s + 0.25, line.end);

      if (cursorTimes.length === 0 || s > cursorTimes[cursorTimes.length - 1] + 0.02) {
        cursorTimes.push(s);
        cursorCharCols.push(lead);
      }
      if (e > cursorTimes[cursorTimes.length - 1] + 0.02) {
        cursorTimes.push(e);
        cursorCharCols.push(line.code.length);
      }
    });

    const sampleColChars = (sampleT: number) =>
      cursorTimes.length >= 2
        ? interpolate(sampleT, cursorTimes, cursorCharCols, { clamp: true })
        : 4;

    // 13-tap raised-cosine (Hann) low-pass filter spanning [-0.42s, +0.30s]
    // Eliminates diagonal snap on line returns so camera glides like butter
    const offsets = [-0.42, -0.36, -0.3, -0.24, -0.18, -0.12, -0.06, 0, 0.06, 0.12, 0.18, 0.24, 0.3];
    const hannWeights = offsets.map((_, idx) => {
      const u = (idx / (offsets.length - 1)) * 2 - 1; // -1..1
      return 0.5 * (1 + Math.cos(Math.PI * u));
    });
    const wSum = hannWeights.reduce((a, b) => a + b, 0);

    let smoothColChars = 0;
    for (let k = 0; k < offsets.length; k++) {
      smoothColChars += sampleColChars(t + offsets[k]) * (hannWeights[k] / wSum);
    }

    // Smooth vertical row progression with wide ease-in-out transitions
    const nonBlankLines = lines.filter((l) => l.code.trim().length > 0);
    const smoothRow = nonBlankLines.slice(1).reduce(
      (acc, l) =>
        acc +
        interpolate(t, [l.start - 0.4, l.start + 0.4], [0, 1], {
          clamp: true,
          easing: easeInOutSin,
        }),
      0,
    );

    const baseZoom = camVal('zoom', 1.38);
    zoom = clamp(Math.max(1.32, baseZoom), 1.24, 1.52) + dark * 0.05;

    const charW = project.fontSize * 0.6;
    const colNorm = clamp((smoothColChars - 4) / 26, 0, 1);
    turn = 5 - colNorm * 10;
    tilt = -1.2 + colNorm * 2.4;

    if (isVsCode) {
      const winLeft = 96;
      const winTop = 360;
      const ox = 444;
      const oy = 570;
      const anchorRow = project.stageTemplate === 'vscode-terminal' ? 2.5 : 3.5;
      const vsScrollY = Math.min(0, (anchorRow - scrollOffset) * project.lineHeight);

      const localX = 162 + smoothColChars * charW;
      const localY =
        220 + vsScrollY + smoothRow * project.lineHeight + project.lineHeight * 0.5;

      // Clamp panX so the VS Code window never drifts awkwardly off-edge showing empty margins
      const rawPanX = 530 - (winLeft + ox) - (localX - ox) * zoom;
      const rawPanY = 830 - (winTop + oy) - (localY - oy) * zoom;
      panX = clamp(rawPanX, -150, 135);
      panY = clamp(rawPanY, -90, 210);
    } else {
      const winLeft = 84;
      const winTop = 780;
      const ox = 420;
      const oy = 60;

      const localX = 72 + smoothColChars * charW;
      const localY =
        -scrollOffset * project.lineHeight +
        smoothRow * project.lineHeight +
        project.lineHeight * 0.5;

      const rawPanX = 530 - (winLeft + ox) - (localX - ox) * zoom;
      const rawPanY = 840 - (winTop + oy) - (localY - oy) * zoom;
      panX = clamp(rawPanX, -190, 160);
      panY = clamp(rawPanY, -120, 120);
    }
  }

  const visibleLines: RenderedLineState[] = [];
  let activeCol = 1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (t < line.start) continue;

    const leadingSpaces = line.code.length - line.code.trimStart().length;
    let typedCount: number;
    if (!line.code.trim() || line.end <= line.start) {
      typedCount = line.code.length;
    } else {
      typedCount = Math.floor(
        interpolate(t, [line.start, line.end + 0.001], [leadingSpaces, line.code.length], {
          clamp: true,
        }),
      );
    }
    if (i === activeLineIndex) {
      activeCol = typedCount + 1;
    }

    let remaining = typedCount;
    const age = Math.max(0, scrollOffset - i - 1);
    const enterProgress = interpolate(t, [line.start, line.start + 0.24], [0, 1], {
      clamp: true,
      easing: easeInOutSin,
    });
    const enterOpacity = interpolate(t, [line.start, line.start + 0.12], [0.5, 1], {
      clamp: true,
      easing: easeInOutSin,
    });
    const offsetY = (1 - enterProgress) * -22;
    const opacity = Math.max(0.18, 1 - age * 0.18) * enterOpacity;
    const blurPx = Math.min(4.5, age * 1.1);

    const colored = colorizeCode(line.code, palette);
    const tokens = colored.map((part) => {
      const sliceText = part.text.slice(0, Math.max(0, remaining));
      remaining -= part.text.length;
      const preDropColor = isVsCode ? VSCODE_DARK_PLUS_TOKENS[part.kind] : part.colorPair[0];
      return {
        text: sliceText,
        color: pick([preDropColor, part.colorPair[1]]),
      };
    });

    visibleLines.push({
      id: line.id,
      index: i,
      code: line.code,
      typedChars: typedCount,
      opacity,
      offsetY,
      blurPx,
      isActive: i === activeLineIndex,
      tokens,
    });
  }

  return {
    t,
    dark,
    flash,
    backgroundColor: pick([palette.lightBg, palette.darkBg]),
    editorBgColor: isVsCode
      ? pick(['#1E1E1E', palette.editorDarkBg])
      : pick([palette.editorLightBg, palette.editorDarkBg]),
    chromeBgColor: isVsCode
      ? pick(['#181818', palette.chromeDarkBg])
      : pick([palette.chromeLightBg, palette.chromeDarkBg]),
    statusBarColor: isVsCode
      ? pick(['#007ACC', palette.statusDarkBg])
      : pick([palette.statusLightBg, palette.statusDarkBg]),
    borderColor: isVsCode ? pick(['#2D2D30', '#2B3154']) : pick(['#CBD5E1', '#2B3154']),
    radialGlowColor: palette.radialGlow,
    accentGlowColor: palette.accentGlow,
    flashColor: palette.flashColor,
    commentColor: isVsCode
      ? pick(['#858585', palette.tokens.comment[1]])
      : pick(palette.tokens.comment),
    cursorColor: isVsCode
      ? pick(['#D4D4D4', palette.tokens.plain[1]])
      : pick(palette.tokens.plain),
    zoom,
    turn,
    tilt,
    panX,
    panY,
    scrollOffset,
    activeLineIndex,
    activeCol,
    visibleLines,
  };
}

/**
 * Computes energy in the < 150 Hz band across 0.1s chunks and finds the sharpest 2s energy jump.
 */
export function detectBassDropFromSamples(samples: Float32Array, sampleRate: number): number {
  const chunkSize = Math.max(128, Math.floor(sampleRate * 0.1));
  const numChunks = Math.floor(samples.length / chunkSize);
  if (numChunks < 25) {
    return Number((samples.length / sampleRate / 2).toFixed(1));
  }

  const kMin = Math.max(1, Math.floor((20 * chunkSize) / sampleRate));
  const kMax = Math.max(kMin + 1, Math.floor((150 * chunkSize) / sampleRate));

  const bass = new Float64Array(numChunks);
  for (let c = 0; c < numChunks; c++) {
    const offset = c * chunkSize;
    let energy = 0;
    for (let k = kMin; k <= kMax; k++) {
      let re = 0;
      let im = 0;
      const angleStep = (-2 * Math.PI * k) / chunkSize;
      for (let n = 0; n < chunkSize; n++) {
        const s = samples[offset + n];
        const angle = angleStep * n;
        re += s * Math.cos(angle);
        im += s * Math.sin(angle);
      }
      energy += re * re + im * im;
    }
    bass[c] = energy / chunkSize;
  }

  const meanRange = (a: number, b: number) => {
    const start = Math.max(0, a);
    const end = Math.min(numChunks, b);
    if (end <= start) return 0;
    let sum = 0;
    for (let i = start; i < end; i++) sum += bass[i];
    return sum / (end - start);
  };

  let bestIdx = Math.floor(numChunks / 2);
  let bestRise = -Infinity;
  for (let i = 10; i < numChunks - 10; i++) {
    const rise = meanRange(i, i + 20) - meanRange(i - 20, i);
    if (rise > bestRise) {
      bestRise = rise;
      bestIdx = i;
    }
  }

  return Number((bestIdx / 10).toFixed(1));
}

export interface RemotionFileBundle {
  'package.json': string;
  'src/index.ts': string;
  'src/Root.tsx': string;
  'src/lyrics.ts': string;
  'src/Video.tsx': string;
  'scripts/words.py': string;
}

export function generateRemotionFiles(project: VideoProject): RemotionFileBundle {
  const palette = THEME_MOODS[project.mood] ?? THEME_MOODS['deep-violet'];
  const escapedLines = project.lines
    .map((l) => {
      const safeCode = l.code.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
      return `  {code: '${safeCode}', start: ${l.start.toFixed(2)}, end: ${l.end.toFixed(2)}},`;
    })
    .join('\n');

  const camLines = [...project.camera]
    .sort((a, b) => a.t - b.t)
    .map(
      (k) =>
        `  {t: ${k.t}, zoom: ${k.zoom}, turn: ${k.turn}, tilt: ${k.tilt}},`,
    )
    .join('\n');

  const packageJson = JSON.stringify(
    {
      name: 'coding-music',
      private: true,
      scripts: {
        preview: 'remotion studio src/index.ts',
        render: 'remotion render src/index.ts CodingMusic out/video.mp4',
      },
      dependencies: {
        '@remotion/cli': '4.0.549',
        '@remotion/fonts': '4.0.549',
        react: '19.2.3',
        'react-dom': '19.2.3',
        remotion: '4.0.549',
      },
      devDependencies: {
        '@types/react': '19.2.7',
        typescript: '5.9.3',
      },
    },
    null,
    2,
  );

  const indexTs = `import {registerRoot} from 'remotion';
import {Root} from './Root';

registerRoot(Root);
`;

  const rootTsx = `import {Composition} from 'remotion';
import {DURATION} from './lyrics';
import {Video} from './Video';

export const Root = () => (
  <Composition
    id="CodingMusic"
    component={Video}
    width={1080}
    height={1920}
    fps={60}
    durationInFrames={Math.round(DURATION * 60)}
  />
);
`;

  const lyricsTs = `// Generated by CodeBeat Studio — edit times in seconds
export const FILE_NAME = '${project.fileName.replace(/'/g, "\\'")}';
export const DURATION = ${project.duration};
export const DROP = ${project.drop};
export const STAGE_TEMPLATE = '${project.stageTemplate}';
export const BACKDROP_STYLE = '${project.backdropStyle}';
export const CAMERA_MODE = '${project.cameraMode ?? 'choreography'}';

export const LINES = [
${escapedLines}
];

// Camera angles. Keep points at least 1.5 seconds apart for smooth motion.
export const CAMERA = [
${camLines}
];
`;

  const useVsCodeFrame = project.stageTemplate !== 'floating-3d';

  const videoTsx = `import {loadFont} from '@remotion/fonts';
import {
  AbsoluteFill,
  Audio,
  Easing,
  interpolate,
  interpolateColors,
  staticFile,
  useCurrentFrame,
} from 'remotion';
import {LINES, DROP, CAMERA, FILE_NAME, CAMERA_MODE} from './lyrics';

const FONT = 'Fira Code';
loadFont({
  family: FONT,
  url: staticFile('fonts/FiraCode-Medium.ttf'),
  weight: '500',
});

const LINE_HEIGHT = ${project.lineHeight};
const FONT_SIZE = ${project.fontSize};

const COLORS = {
  keyword: ['${useVsCodeFrame ? '#C586C0' : palette.tokens.keyword[0]}', '${palette.tokens.keyword[1]}'],
  func: ['${useVsCodeFrame ? '#DCDCAA' : palette.tokens.func[0]}', '${palette.tokens.func[1]}'],
  str: ['${useVsCodeFrame ? '#CE9178' : palette.tokens.str[0]}', '${palette.tokens.str[1]}'],
  comment: ['${useVsCodeFrame ? '#6A9955' : palette.tokens.comment[0]}', '${palette.tokens.comment[1]}'],
  plain: ['${useVsCodeFrame ? '#D4D4D4' : palette.tokens.plain[0]}', '${palette.tokens.plain[1]}'],
};

const PATTERN = new RegExp(
  [
    '(#.*$)',
    '("[^"]*"?|\'[^\']*\'?)',
    '\\\\b(def|if|elif|else|while|for|in|with|return|import|from|as|class|pass|await|async|True|False|None)\\\\b',
    '(\\\\w+)(?=\\\\()',
    '(\\\\s+|\\\\w+|[^\\\\w\\\\s])',
  ].join('|'),
  'g',
);
const ORDER = ['comment', 'str', 'keyword', 'func', 'plain'] as const;
const colorize = (code: string) =>
  [...code.matchAll(PATTERN)].map((m) => ({
    text: m[0],
    color: COLORS[ORDER[m.slice(1).findIndex(Boolean)]],
  }));

const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const smooth = {...clamp, easing: Easing.inOut(Easing.sin)};

export const Video = () => {
  const t = useCurrentFrame() / 60;

  const dark = interpolate(t, [DROP - 0.02, DROP + 0.1], [0, 1], clamp);
  const flash = interpolate(
    t,
    [DROP - 0.02, DROP + 0.04, DROP + 0.7],
    [0, 1, 0],
    clamp,
  );
  const pick = ([light, night]: string[]) =>
    interpolateColors(dark, [0, 1], [light, night]);

  const times = CAMERA.map((k) => k.t);
  const camera = (name: 'zoom' | 'turn' | 'tilt') =>
    interpolate(
      t,
      times,
      CAMERA.map((k) => k[name]),
      smooth,
    );

  let active = -1;
  let latestStart = -Infinity;
  for (let i = 0; i < LINES.length; i++) {
    if (t >= LINES[i].start && LINES[i].start >= latestStart) {
      latestStart = LINES[i].start;
      active = i;
    }
  }
  const scroll = LINES.slice(1).reduce(
    (y, b) =>
      y + interpolate(t, [b.start - 0.35, b.start + 0.35], [0, 1], smooth),
    0,
  );

  const cursorTimes: number[] = [];
  const cursorCharCols: number[] = [];
  if (CAMERA_MODE === 'typewriter') {
    LINES.forEach((b) => {
      if (!b.code.trim()) return;
      const lead = b.code.length - b.code.trimStart().length;
      const s = b.start;
      const e = Math.max(s + 0.25, b.end);
      if (cursorTimes.length === 0 || s > cursorTimes[cursorTimes.length - 1] + 0.02) {
        cursorTimes.push(s);
        cursorCharCols.push(lead);
      }
      if (e > cursorTimes[cursorTimes.length - 1] + 0.02) {
        cursorTimes.push(e);
        cursorCharCols.push(b.code.length);
      }
    });
  }
  const sampleTwCol = (sampleT: number) =>
    CAMERA_MODE === 'typewriter' && cursorTimes.length >= 2
      ? interpolate(sampleT, cursorTimes, cursorCharCols, clamp)
      : 4;
  const twOffsets = [-0.42, -0.36, -0.3, -0.24, -0.18, -0.12, -0.06, 0, 0.06, 0.12, 0.18, 0.24, 0.3];
  const twHann = twOffsets.map((_, idx) => {
    const u = (idx / (twOffsets.length - 1)) * 2 - 1;
    return 0.5 * (1 + Math.cos(Math.PI * u));
  });
  const twWSum = twHann.reduce((a, b) => a + b, 0);
  let smoothColChars = 0;
  for (let k = 0; k < twOffsets.length; k++) {
    smoothColChars += sampleTwCol(t + twOffsets[k]) * (twHann[k] / twWSum);
  }
  const smoothRow =
    CAMERA_MODE === 'typewriter'
      ? LINES.filter((b) => b.code.trim().length > 0)
          .slice(1)
          .reduce((acc, b) => acc + interpolate(t, [b.start - 0.4, b.start + 0.4], [0, 1], smooth), 0)
      : 0;
  const camZoom =
    CAMERA_MODE === 'typewriter'
      ? Math.min(1.52, Math.max(1.32, camera('zoom'))) + dark * 0.05
      : camera('zoom');
  const colNorm = Math.min(1, Math.max(0, (smoothColChars - 4) / 26));
  const camTurn = CAMERA_MODE === 'typewriter' ? 5 - colNorm * 10 : camera('turn');
  const camTilt = CAMERA_MODE === 'typewriter' ? -1.2 + colNorm * 2.4 : camera('tilt');
  const charW = FONT_SIZE * 0.6;
  const camPanX =
    CAMERA_MODE === 'typewriter'
      ? ${useVsCodeFrame ? 'Math.max(-150, Math.min(135, 530 - (70 + 470) - ((162 + smoothColChars * charW) - 470) * camZoom))' : 'Math.max(-190, Math.min(160, 530 - (84 + 420) - ((72 + smoothColChars * charW) - 420) * camZoom))'}
      : -camTurn * 2.4;
  const camPanY =
    CAMERA_MODE === 'typewriter'
      ? ${useVsCodeFrame ? 'Math.max(-90, Math.min(210, 830 - (360 + 570) - ((156 + Math.min(0, (3.5 - scroll) * LINE_HEIGHT) + smoothRow * LINE_HEIGHT + LINE_HEIGHT * 0.5) - 570) * camZoom))' : 'Math.max(-120, Math.min(120, 840 - (780 + 60) - ((-scroll * LINE_HEIGHT + smoothRow * LINE_HEIGHT + LINE_HEIGHT * 0.5) - 60) * camZoom))'}
      : camTilt * 3.0;

  return (
    <AbsoluteFill
      style={{
        background: pick(['${palette.lightBg}', '${palette.darkBg}']),
        fontFamily: FONT,
        fontWeight: 500,
      }}
    >
      <Audio src={staticFile('song.mp3')} />
      <AbsoluteFill
        style={{
          opacity: dark,
          background:
            'radial-gradient(circle at 50% 45%, ${palette.radialGlow} 0%, transparent 62%)',
        }}
      />
      <AbsoluteFill style={{perspective: 960}}>
        <div
          style={{
            position: 'absolute',
            left: ${useVsCodeFrame ? 70 : 84},
            top: ${useVsCodeFrame ? 360 : 780},
            width: ${useVsCodeFrame ? 940 : 940},
            height: ${useVsCodeFrame ? 1140 : 'auto'},
            borderRadius: ${useVsCodeFrame ? 28 : 0},
            overflow: ${useVsCodeFrame ? "'hidden'" : "'visible'"},
            backgroundColor: ${useVsCodeFrame ? `pick(['#1E1E1E', '${palette.editorDarkBg}'])` : "'transparent'"},
            border: ${useVsCodeFrame ? `\`2px solid \${pick(['#2D2D30', '#2B3154'])}\`` : "'none'"},
            boxShadow: ${useVsCodeFrame ? "'0 40px 100px rgba(0,0,0,0.45)'" : "'none'"},
            transformOrigin: '${useVsCodeFrame ? '470px 570px' : '420px 60px'}',
            transform: [
              \`translate3d(\${camPanX}px, \${camPanY}px, 0)\`,
              \`scale(\${camZoom + flash * 0.06})\`,
              \`rotateX(\${11 - (camZoom - 0.85) * 16}deg)\`,
              \`rotateY(\${camTurn}deg)\`,
              \`rotateZ(\${camTilt}deg)\`,
            ].join(' '),
          }}
        >
          ${
            useVsCodeFrame
              ? `{/* VS Code Title Bar */}
          <div
            style={{
              height: 76,
              padding: '0 28px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: pick(['#181818', '${palette.chromeDarkBg}']),
              borderBottom: \`1px solid \${pick(['#2D2D30', '#1E243E'])}\`,
            }}
          >
            <div style={{display: 'flex', gap: 12}}>
              <span style={{width: 18, height: 18, borderRadius: 99, background: '#FF5F56'}} />
              <span style={{width: 18, height: 18, borderRadius: 99, background: '#FFBD2E'}} />
              <span style={{width: 18, height: 18, borderRadius: 99, background: '#27C93F'}} />
            </div>
            <div style={{fontSize: 22, color: pick(COLORS.comment)}}>{FILE_NAME} — Visual Studio Code</div>
            <div style={{width: 60}} />
          </div>`
              : ''
          }
          <div style={{position: 'relative', padding: ${useVsCodeFrame ? "'80px 48px'" : "'0'"}, transform: \`translateY(\${${useVsCodeFrame ? 'Math.min(0, (3.5 - scroll) * LINE_HEIGHT)' : '-scroll * LINE_HEIGHT'}}px)\`}}>
            ${
              !useVsCodeFrame
                ? `<div
              style={{
                position: 'absolute',
                top: -96,
                left: 0,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 12,
                padding: '10px 20px',
                borderRadius: 999,
                backgroundColor: dark > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)',
                border: \`1px solid \${dark > 0.5 ? '${palette.accentGlow}44' : 'rgba(15,23,42,0.12)'}\`,
                fontSize: 24,
                color: dark > 0.5 ? pick(COLORS.plain) : pick(COLORS.comment),
                whiteSpace: 'pre',
              }}
            >
              <span style={{width: 10, height: 10, borderRadius: 99, background: dark > 0.5 ? '${palette.accentGlow}' : '${palette.statusLightBg}'}} />
              <span>{FILE_NAME}</span>
            </div>`
                : ''
            }
            {LINES.map((b, i) => {
              if (t < b.start) return null;
              const leading = b.code.length - b.code.trimStart().length;
              let left = !b.code.trim() || b.end <= b.start
                ? b.code.length
                : Math.floor(
                    interpolate(
                      t,
                      [b.start, b.end + 0.001],
                      [leading, b.code.length],
                      clamp,
                    ),
                  );
              const age = Math.max(0, scroll - i - 1);
              const enter = interpolate(t, [b.start, b.start + 0.24], [0, 1], smooth);
              const enterOp = interpolate(t, [b.start, b.start + 0.12], [0.5, 1], smooth);
              return (
                <div
                  key={i}
                  style={{
                    height: LINE_HEIGHT,
                    display: 'flex',
                    alignItems: 'center',
                    whiteSpace: 'pre',
                    fontSize: FONT_SIZE,
                    opacity: Math.max(0.18, 1 - age * 0.18) * enterOp,
                    transform: \`translateY(\${((1 - enter) * -22).toFixed(1)}px)\`,
                    filter: \`blur(\${Math.min(4.5, age * 1.1)}px)\`,
                  }}
                >
                  <span
                    style={{
                      width: 80,
                      fontSize: 24,
                      color: pick(COLORS.comment),
                    }}
                  >
                    {i + 1}
                  </span>
                  {colorize(b.code).map((part, j) => {
                    const text = part.text.slice(0, Math.max(0, left));
                    left -= part.text.length;
                    const color = pick(part.color);
                    return (
                      <span
                        key={j}
                        style={{
                          color: color,
                          textShadow: dark
                            ? \`0 0 \${${project.glowStrength} * dark}px \${color}\`
                            : 'none',
                        }}
                      >
                        {text}
                      </span>
                    );
                  })}
                  {i === active ? (
                    <span
                      style={{
                        width: 4,
                        height: 50,
                        background: pick(COLORS.plain),
                      }}
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{background: '${palette.flashColor}', opacity: flash * 0.55}} />
    </AbsoluteFill>
  );
};
`;

  const wordsPy = `"""List the time of every word and estimate when the bass hits.
Install: pip install faster-whisper "av<19"
Usage: python scripts/words.py public/song.mp3 en"""
import sys
import numpy as np
from faster_whisper import WhisperModel, decode_audio

song = sys.argv[1]
language = sys.argv[2] if len(sys.argv) > 2 else None

# 1. Time of every word
model = WhisperModel("small", device="cpu", compute_type="int8")
segments, _ = model.transcribe(song, language=language, word_timestamps=True)
for s in segments:
    for w in s.words:
        print(f"{w.start:6.2f} - {w.end:6.2f}  {w.word.strip()}")

# 2. Bass drop: the biggest jump in sound below 150 Hz
x = decode_audio(song, sampling_rate=16000)
n = 1600  # 0.1 second
chunks = x[: len(x) // n * n].reshape(-1, n)
bass = (np.abs(np.fft.rfft(chunks, axis=1))[:, 2:15] ** 2).sum(axis=1)
mean = lambda a, b: bass[max(0, a):b].mean()
rise = [mean(i, i + 20) - mean(i - 20, i) for i in range(10, len(bass) - 10)]
print(f"\\nBass hits at about {(int(np.argmax(rise)) + 10) / 10:.1f} seconds")
`;

  return {
    'package.json': packageJson,
    'src/index.ts': indexTs,
    'src/Root.tsx': rootTsx,
    'src/lyrics.ts': lyricsTs,
    'src/Video.tsx': videoTsx,
    'scripts/words.py': wordsPy,
  };
}
