import type {
  BackdropStyleId,
  CameraKeyframe,
  CodeLine,
  StageTemplateId,
  ThemeMoodId,
} from '../engine/videoMath';

export interface SongPreset {
  id: string;
  label: string;
  fileName: string;
  duration: number;
  drop: number;
  mood: ThemeMoodId;
  stageTemplate: StageTemplateId;
  backdropStyle: BackdropStyleId;
  rawLyrics: string;
  lines: CodeLine[];
  camera: CameraKeyframe[];
}

export const STAGE_TEMPLATES: Array<{
  id: StageTemplateId;
  name: string;
  description: string;
}> = [
  {
    id: 'floating-3d',
    name: 'Floating 3D Minimal',
    description: 'Clean floating 3D code plane without window chrome',
  },
  {
    id: 'vscode-window',
    name: 'VS Code IDE Window',
    description: 'Full editor tabs, breadcrumbs, line gutter & bottom status bar',
  },
  {
    id: 'vscode-terminal',
    name: 'VS Code + Live Terminal',
    description: 'Editor split with beat-reactive terminal log & equalizer',
  },
  {
    id: 'vscode-glass',
    name: 'VS Code Frosted Glass',
    description: 'Translucent macOS-style editor floating over vivid backdrop',
  },
];

export const BACKDROP_STYLES: Array<{
  id: BackdropStyleId;
  name: string;
  description: string;
}> = [
  {
    id: 'aurora-mesh',
    name: 'Aurora Mesh',
    description: 'Soft studio light gradient shifting to deep neon aura',
  },
  {
    id: 'studio-grid',
    name: 'Dot Matrix Grid',
    description: 'Precision developer dot grid with radial vignette',
  },
  {
    id: 'cyber-horizon',
    name: '3D Synth Grid',
    description: 'Perspective floor grid that illuminates on the bass drop',
  },
  {
    id: 'clean-solid',
    name: 'Clean Solid',
    description: 'Minimal solid surface with focused center glow',
  },
];

export interface ViralCameraPreset {
  id: string;
  label: string;
  tag: string;
  points: Array<{
    tNorm: number;
    anchorDrop?: boolean;
    zoom: number;
    turn: number;
    tilt: number;
  }>;
}

export const VIRAL_CAMERA_PRESETS: ViralCameraPreset[] = [
  {
    id: 'cinematic-dolly',
    label: 'Cinematic Dolly & Tilt',
    tag: 'Hero 3D',
    points: [
      { tNorm: 0, zoom: 0.82, turn: 10, tilt: 3 },
      { tNorm: 0.28, zoom: 0.9, turn: 4, tilt: 1.5 },
      { tNorm: 0.5, anchorDrop: true, zoom: 1.06, turn: -2, tilt: 0 },
      { tNorm: 0.78, zoom: 0.96, turn: -9, tilt: -2.5 },
      { tNorm: 1, zoom: 1.02, turn: -5, tilt: -1.5 },
    ],
  },
  {
    id: 'viral-snap-zoom',
    label: 'Viral TikTok Snap-Zoom',
    tag: 'Punchy drop',
    points: [
      { tNorm: 0, zoom: 0.86, turn: -9, tilt: -2.5 },
      { tNorm: 0.3, zoom: 0.8, turn: 8, tilt: 2 },
      { tNorm: 0.5, anchorDrop: true, zoom: 1.12, turn: -3, tilt: -1 },
      { tNorm: 0.76, zoom: 0.9, turn: -10, tilt: -2.5 },
      { tNorm: 1, zoom: 0.98, turn: 6, tilt: 2 },
    ],
  },
  {
    id: 'whip-pan-drop',
    label: 'Beat Drop Whip-Pan',
    tag: '3D swing',
    points: [
      { tNorm: 0, zoom: 0.84, turn: -12, tilt: -3 },
      { tNorm: 0.32, zoom: 0.88, turn: -8, tilt: -2 },
      { tNorm: 0.5, anchorDrop: true, zoom: 1.04, turn: 11, tilt: 3 },
      { tNorm: 0.76, zoom: 0.92, turn: 3, tilt: 1 },
      { tNorm: 1, zoom: 0.96, turn: -7, tilt: -2 },
    ],
  },
  {
    id: 'classic-3d-orbit',
    label: 'Classic 3D Orbit',
    tag: 'Balanced',
    points: [
      { tNorm: 0, zoom: 0.85, turn: -10, tilt: -3 },
      { tNorm: 0.25, zoom: 0.94, turn: 5, tilt: 2 },
      { tNorm: 0.5, anchorDrop: true, zoom: 1.04, turn: -2, tilt: -1 },
      { tNorm: 0.76, zoom: 0.88, turn: -9, tilt: -2.5 },
      { tNorm: 1, zoom: 0.96, turn: 7, tilt: 2 },
    ],
  },
  {
    id: 'floating-depth',
    label: 'Floating Depth Glide',
    tag: 'Wide 3D',
    points: [
      { tNorm: 0, zoom: 0.8, turn: -10, tilt: -2 },
      { tNorm: 0.28, zoom: 0.87, turn: -4, tilt: -1 },
      { tNorm: 0.5, anchorDrop: true, zoom: 0.98, turn: 6, tilt: 2 },
      { tNorm: 0.78, zoom: 0.85, turn: 9, tilt: 2 },
      { tNorm: 1, zoom: 0.92, turn: -5, tilt: -1 },
    ],
  },
  {
    id: 'gentle-orbit',
    label: 'Gentle Reading Drift',
    tag: 'Ultra legible',
    points: [
      { tNorm: 0, zoom: 0.86, turn: -5, tilt: -1 },
      { tNorm: 0.3, zoom: 0.9, turn: 3, tilt: 1 },
      { tNorm: 0.5, anchorDrop: true, zoom: 0.96, turn: -2, tilt: 0 },
      { tNorm: 0.78, zoom: 0.88, turn: 4, tilt: 1 },
      { tNorm: 1, zoom: 0.92, turn: -3, tilt: -1 },
    ],
  },
];

export const DEFAULT_CAMERA_FOR_TEMPLATE: Record<StageTemplateId, string> = {
  'floating-3d': 'floating-depth',
  'vscode-window': 'cinematic-dolly',
  'vscode-terminal': 'gentle-orbit',
  'vscode-glass': 'classic-3d-orbit',
};

export const SONG_PRESETS: SongPreset[] = [
  {
    id: 'come-home-floating',
    label: 'Come Home (Floating 3D)',
    fileName: 'come_home.py',
    duration: 16,
    drop: 8,
    mood: 'deep-violet',
    stageTemplate: 'floating-3d',
    backdropStyle: 'clean-solid',
    rawLyrics: `Come home
Rain on my window
Wait by the front door
And tonight...
If I'm missing you
Call one more time
While wide awake
Remember you
Come home`,
    lines: [
      { id: 'fl-1', code: 'def come_home(you):', start: 0.0, end: 0.9 },
      { id: 'fl-2', code: '    rain = "on my window"', start: 1.0, end: 2.8 },
      { id: 'fl-3', code: '    wait("by the front door")', start: 3.0, end: 4.8 },
      { id: 'fl-4', code: '', start: 4.9, end: 4.9 },
      { id: 'fl-5', code: '    # and tonight...', start: 6.0, end: 7.6 },
      { id: 'fl-6', code: '    if missing(you):', start: 8.0, end: 9.4 },
      { id: 'fl-7', code: '        call("one more time")', start: 9.6, end: 11.4 },
      { id: 'fl-8', code: '    while wide_awake:', start: 11.8, end: 13.0 },
      { id: 'fl-9', code: '        remember(you)', start: 13.1, end: 14.0 },
      { id: 'fl-10', code: '    return "come home"', start: 14.2, end: 15.4 },
    ],
    camera: [
      { t: 0, zoom: 0.8, turn: -10, tilt: -2 },
      { t: 4.5, zoom: 0.87, turn: -4, tilt: -1 },
      { t: 8, zoom: 0.95, turn: 6, tilt: 2 },
      { t: 12.5, zoom: 0.84, turn: 9, tilt: 2 },
      { t: 16, zoom: 0.9, turn: -5, tilt: -1 },
    ],
  },
  {
    id: 'come-home-en',
    label: 'Come Home (VS Code)',
    fileName: 'come_home.py',
    duration: 16,
    drop: 8,
    mood: 'deep-violet',
    stageTemplate: 'vscode-window',
    backdropStyle: 'aurora-mesh',
    rawLyrics: `Come home
Rain on my window
Wait by the front door
And tonight...
If I'm missing you
Call one more time
While wide awake
Remember you
Come home`,
    lines: [
      { id: 'en-1', code: 'def come_home(you):', start: 0.0, end: 0.9 },
      { id: 'en-2', code: '    rain = "on my window"', start: 1.0, end: 2.8 },
      { id: 'en-3', code: '    wait("by the front door")', start: 3.0, end: 4.8 },
      { id: 'en-4', code: '', start: 4.9, end: 4.9 },
      { id: 'en-5', code: '    # and tonight...', start: 6.0, end: 7.6 },
      { id: 'en-6', code: '    if missing(you):', start: 8.0, end: 9.4 },
      { id: 'en-7', code: '        call("one more time")', start: 9.6, end: 11.4 },
      { id: 'en-8', code: '    while wide_awake:', start: 11.8, end: 13.0 },
      { id: 'en-9', code: '        remember(you)', start: 13.1, end: 14.0 },
      { id: 'en-10', code: '    return "come home"', start: 14.2, end: 15.4 },
    ],
    camera: [
      { t: 0, zoom: 0.84, turn: -9, tilt: -2 },
      { t: 4.5, zoom: 0.9, turn: 5, tilt: 1.5 },
      { t: 8, zoom: 0.98, turn: -3, tilt: -1 },
      { t: 12.5, zoom: 0.86, turn: -9, tilt: -2 },
      { t: 16, zoom: 0.92, turn: 6, tilt: 1.5 },
    ],
  },
  {
    id: 'neon-rain-glass',
    label: 'Neon Rain (Frosted Glass)',
    fileName: 'neon_rain.py',
    duration: 16,
    drop: 8,
    mood: 'crimson-pulse',
    stageTemplate: 'vscode-glass',
    backdropStyle: 'cyber-horizon',
    rawLyrics: `Neon rain
Driving past midnight
Static on the radio
Hold on tight...
When the bass drops
City lights blur
Keep chasing tomorrow
Never look back`,
    lines: [
      { id: 'nr-1', code: 'def neon_rain(night):', start: 0.0, end: 1.1 },
      { id: 'nr-2', code: '    speed = "past midnight"', start: 1.3, end: 3.1 },
      { id: 'nr-3', code: '    signal = "static radio"', start: 3.3, end: 5.1 },
      { id: 'nr-4', code: '    # hold on tight...', start: 5.6, end: 7.4 },
      { id: 'nr-5', code: '    if bass_drops():', start: 8.0, end: 9.3 },
      { id: 'nr-6', code: '        lights.blur(city)', start: 9.5, end: 11.2 },
      { id: 'nr-7', code: '    while chasing(dawn):', start: 11.5, end: 13.4 },
      { id: 'nr-8', code: '        return "no turning back"', start: 13.7, end: 15.5 },
    ],
    camera: [
      { t: 0, zoom: 0.78, turn: 9, tilt: 2 },
      { t: 4.8, zoom: 0.85, turn: 4, tilt: 1 },
      { t: 8, zoom: 0.93, turn: -2, tilt: 0 },
      { t: 12.5, zoom: 0.97, turn: -8, tilt: -2 },
      { t: 16, zoom: 0.91, turn: -4, tilt: -1 },
    ],
  },
  {
    id: 'midnight-build',
    label: 'Midnight Deploy (Terminal)',
    fileName: 'midnight_run.py',
    duration: 16,
    drop: 8,
    mood: 'retro-terminal',
    stageTemplate: 'vscode-terminal',
    backdropStyle: 'studio-grid',
    rawLyrics: `Midnight run
Coffee getting cold
Retry one last fix
Hold my breath...
If build passes
Ship to production
While city sleeps
Screens glow bright
We made it`,
    lines: [
      { id: 'md-1', code: 'def midnight_run(us):', start: 0.0, end: 1.1 },
      { id: 'md-2', code: '    coffee = "getting cold"', start: 1.3, end: 3.1 },
      { id: 'md-3', code: '    retry("one last fix")', start: 3.3, end: 5.1 },
      { id: 'md-4', code: '    # hold my breath...', start: 5.6, end: 7.4 },
      { id: 'md-5', code: '    if build_passes():', start: 8.0, end: 9.3 },
      { id: 'md-6', code: '        ship("to prod")', start: 9.5, end: 11.2 },
      { id: 'md-7', code: '    while city_sleeps:', start: 11.5, end: 13.0 },
      { id: 'md-8', code: '        glow(screens)', start: 13.2, end: 14.2 },
      { id: 'md-9', code: '    return "we made it"', start: 14.4, end: 15.6 },
    ],
    camera: [
      { t: 0, zoom: 0.84, turn: -5, tilt: -1 },
      { t: 4.8, zoom: 0.88, turn: 3, tilt: 1 },
      { t: 8, zoom: 0.94, turn: -2, tilt: 0 },
      { t: 12.5, zoom: 0.86, turn: 4, tilt: 1 },
      { t: 16, zoom: 0.9, turn: -3, tilt: -1 },
    ],
  },
];

export interface PromptCardItem {
  id: string;
  title: string;
  prompt: string;
}

export const PROMPT_LIBRARY: PromptCardItem[] = [
  {
    id: 'lyrics-code',
    title: 'Turn lyrics into poetic Python',
    prompt:
      'Turn these lyrics into poetic Python code. One phrase per line, 35 characters at most. Keep the words in the order they are sung. Use def for the title, if and while for feelings, # comments for soft words, and return for the last line. The code does not need to run. Give me 2 options. Lyrics: [paste your lyrics]',
  },
  {
    id: 'main-prompt',
    title: 'First Remotion VS Code prompt',
    prompt:
      'Make a vertical 1080x1920 video at 60 fps with Remotion. Style it like a 3D tilted VS Code window with JetBrains Mono font. Light theme before the drop, then switch to dark deep-blue and purple with glowing code right on the bass drop. Smooth camera motion with no jump cuts and no shaking.',
  },
  {
    id: 'fix-timing',
    title: 'Fix vocal synchronization',
    prompt:
      'Compare when each line appears with the word times from Whisper. Show a table with the line, current time, correct time, and difference. Fix any line that is off by more than 0.1 seconds. Do not change the look.',
  },
  {
    id: 'fix-one-issue',
    title: 'Targeted revision (no regressions)',
    prompt:
      'From second [5] to [7], [the text shakes during the zoom]. Fix only that part. The colors, typing times, and other scenes are good, so do not change them. Send 3 images from those seconds before the full render.',
  },
];

export const MOTION_DICTIONARY = [
  {
    symptom: 'Picture suddenly jumps',
    phrase: 'Remove jump cuts; connect shots with ease in-out motion',
  },
  {
    symptom: 'Camera shakes while typing',
    phrase: 'Smooth the camera path; do not track cursor letter by letter',
  },
  {
    symptom: 'Code looks flat',
    phrase: 'Place code inside a 3D-tilted VS Code window with perspective',
  },
  {
    symptom: 'Hard to know where to look',
    phrase: 'Focus on the active line; blur and dim older lines',
  },
  {
    symptom: 'Bass drop feels weak',
    phrase: 'Switch theme within 0.1s at drop and add a brief flash',
  },
  {
    symptom: 'App buttons cover the text',
    phrase: 'Keep text clear of the bottom and right edges on phones',
  },
];

export const LYRIC_MAPPING_RULES = [
  { meaning: 'Song title', example: 'def come_home(you):' },
  { meaning: 'Situation / scene', example: 'rain = "on my window"' },
  { meaning: 'Action', example: 'wait("by the front door")' },
  { meaning: 'Feeling / condition', example: 'if missing(you):' },
  { meaning: 'Ongoing state', example: 'while wide_awake:' },
  { meaning: 'Soft words / ad-libs', example: '# and tonight...' },
  { meaning: 'Closing line', example: 'return "come home"' },
];
