import { useCallback, useEffect, useRef, useState } from 'react';
import { TopBar, type MainSection } from './components/TopBar';
import { StagePreview } from './components/StagePreview';
import { InspectorPanel } from './components/InspectorPanel';
import { TimelineDock } from './components/TimelineDock';
import { LyricsConverterView } from './components/LyricsConverterView';
import { ReferenceViews } from './components/ReferenceViews';
import { ExportModal } from './components/ExportModal';
import {
  DEFAULT_CAMERA_FOR_TEMPLATE,
  SONG_PRESETS,
  VIRAL_CAMERA_PRESETS,
  type SongPreset,
} from './data/presets';
import {
  analyzeAudioBuffer,
  encodeAudioClipToWavBase64,
  findBestVocalClipStart,
  synthesizeDemoAudio,
  type AudioAnalysis,
} from './engine/audioEngine';
import { alignLinesToVocalEnergy } from './engine/lyricSync';
import {
  convertManualLinesToPythonLines,
  parseManualLyricsText,
} from './engine/lyricConverter';
import {
  scaleCameraPreset,
  type CodeLine,
  type VideoProject,
} from './engine/videoMath';

const STORAGE_KEY = 'codebeat_studio_project_v2';

function presetToProject(preset: SongPreset): VideoProject {
  return {
    fileName: preset.fileName,
    duration: preset.duration,
    drop: preset.drop,
    fontSize: 36,
    lineHeight: 78,
    glowStrength: 22,
    mood: preset.mood,
    stageTemplate: preset.stageTemplate,
    backdropStyle: preset.backdropStyle,
    cameraMode: 'choreography',
    lines: preset.lines.map((l) => ({ ...l })),
    camera: preset.camera.map((k) => ({ ...k })),
  };
}

function loadSavedProject(): VideoProject {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as VideoProject;
      if (parsed && Array.isArray(parsed.lines) && Array.isArray(parsed.camera)) {
        return {
          ...parsed,
          cameraMode: 'choreography',
        };
      }
    }
  } catch {
    // ignore storage parse failures
  }
  return presetToProject(SONG_PRESETS[0]);
}

export default function App() {
  const [project, setProject] = useState<VideoProject>(loadSavedProject);
  const [workspace, setWorkspace] = useState<MainSection>('editor');

  // Playback & audio state
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [audioName, setAudioName] = useState('demo_synth_16s.wav');
  const [clipOffset, setClipOffset] = useState(0);
  const [analysis, setAnalysis] = useState<AudioAnalysis | null>(null);

  // Tap-to-sync & auto-sync state
  const [tapSyncActive, setTapSyncActive] = useState(false);
  const [tapSyncIndex, setTapSyncIndex] = useState(0);
  const [isAutoSyncing, setIsAutoSyncing] = useState(false);
  const [hasUploadedAudio, setHasUploadedAudio] = useState(false);
  const [apiOutdated, setApiOutdated] = useState(false);
  const activeCameraPresetIdRef = useRef<string | null>(
    DEFAULT_CAMERA_FOR_TEMPLATE[project.stageTemplate],
  );

  // Render modal & status toast
  const [exportOpen, setExportOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Audio & sync refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioBufferRef = useRef<AudioBuffer | null>(null);
  audioBufferRef.current = audioBuffer;
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const playStartCtxTimeRef = useRef(0);
  const playStartWallTimeRef = useRef(0);
  const playStartOffsetRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const currentTimeRef = useRef(0);
  const clipOffsetRef = useRef(0);
  clipOffsetRef.current = clipOffset;
  const isMutedRef = useRef(false);
  isMutedRef.current = isMuted;
  const playbackRateRef = useRef(1);
  playbackRateRef.current = playbackRate;
  const tapSyncIndexRef = useRef(0);
  const projectRef = useRef(project);
  projectRef.current = project;
  const syncAbortRef = useRef<AbortController | null>(null);
  const lastSyncedWindowRef = useRef<{
    buffer: AudioBuffer | null;
    offset: number;
    duration: number;
  }>({ buffer: null, offset: 0, duration: 0 });

  const ensureAudioContext = useCallback((): AudioContext => {
    const existing = audioCtxRef.current;
    if (existing && existing.state !== 'closed') {
      return existing;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const nextCtx = new AudioCtx();
    audioCtxRef.current = nextCtx;
    gainRef.current = null;
    return nextCtx;
  }, []);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Persist project edits locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    } catch {
      // ignore quota errors
    }
  }, [project]);

  // Initialize demo synthesized audio on mount so waveform & drop detection work immediately
  useEffect(() => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    audioCtxRef.current = ctx;

    const demoBuffer = synthesizeDemoAudio(ctx, 16);
    audioBufferRef.current = demoBuffer;
    setAudioBuffer(demoBuffer);
    setAnalysis(analyzeAudioBuffer(demoBuffer, 160, 0, 16));

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (sourceRef.current) {
        try {
          sourceRef.current.stop();
        } catch {
          // ignore
        }
      }
      gainRef.current = null;
      ctx.close().catch(() => {});
    };
  }, []);

  // Keep waveform, bass curve, and vocal curve synchronized with the active clip window
  useEffect(() => {
    if (!audioBuffer) return;
    setAnalysis(analyzeAudioBuffer(audioBuffer, 160, clipOffset, project.duration));
  }, [audioBuffer, clipOffset, project.duration]);

  const detectLyricsForWindow = useCallback(
    async (
      buf: AudioBuffer,
      offset: number,
      duration: number,
      drop: number,
      label: string,
    ) => {
      syncAbortRef.current?.abort();
      const ctrl = new AbortController();
      syncAbortRef.current = ctrl;

      lastSyncedWindowRef.current = { buffer: buf, offset, duration };
      setIsAutoSyncing(true);
      try {
        const wavBase64 = encodeAudioClipToWavBase64(buf, offset, duration);
        const clipAnalysis = analyzeAudioBuffer(buf, 160, offset, duration);
        const res = await fetch('/api/sync-lyrics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctrl.signal,
          body: JSON.stringify({
            audioBase64: wavBase64,
            duration,
            drop,
            vocalCurve: clipAnalysis.vocalCurve,
          }),
        });
        if (ctrl.signal.aborted) return;

        const isJson = res.headers.get('content-type')?.includes('application/json');
        const data = isJson ? await res.json().catch(() => ({})) : {};
        if (res.ok && isJson && Array.isArray(data.lines) && data.lines.length > 0) {
          setProject((prev) => ({
            ...prev,
            fileName: data.fileName ?? prev.fileName,
            lines: data.lines,
          }));
          showNotice(`Detected & synced ${data.lines.length} lines for ${label}`);
          return;
        }
        if (res.ok && isJson) {
          setProject((prev) => ({
            ...prev,
            lines: [],
          }));
        }
        showNotice(
          res.status === 404 || !isJson
            ? `Restart "npm run dev" to enable audio lyric detection`
            : data?.error || `No vocals detected in this clip (${offset.toFixed(1)}s–${(offset + duration).toFixed(1)}s)`,
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        showNotice(`Could not detect lyrics for ${label}`);
      } finally {
        if (syncAbortRef.current === ctrl) {
          setIsAutoSyncing(false);
        }
      }
    },
    [showNotice],
  );

  // Re-detect & sync lyrics whenever duration or clipOffset changes on uploaded audio
  useEffect(() => {
    if (!hasUploadedAudio || !audioBuffer) return;
    const last = lastSyncedWindowRef.current;
    if (
      last.buffer === audioBuffer &&
      Math.abs(last.offset - clipOffset) < 0.05 &&
      Math.abs(last.duration - project.duration) < 0.05
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      const drop = Math.min(projectRef.current.duration, Math.max(0, projectRef.current.drop));
      void detectLyricsForWindow(
        audioBuffer,
        clipOffset,
        project.duration,
        drop,
        `${clipOffset.toFixed(1)}s–${(clipOffset + project.duration).toFixed(1)}s`,
      );
    }, 700);

    return () => window.clearTimeout(timer);
  }, [audioBuffer, clipOffset, detectLyricsForWindow, hasUploadedAudio, project.duration]);

  // Verify backend sync API is active (detects un-restarted server.ts)
  useEffect(() => {
    fetch('/api/health')
      .then((res) => {
        const isJson = res.headers.get('content-type')?.includes('application/json');
        if (!res.ok || !isJson) setApiOutdated(true);
      })
      .catch(() => setApiOutdated(true));
  }, []);

  const stopAudioSource = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (sourceRef.current) {
      try {
        sourceRef.current.onended = null;
        sourceRef.current.stop();
        sourceRef.current.disconnect();
      } catch {
        // ignore
      }
      sourceRef.current = null;
    }
  }, []);

  const startPlaybackAt = useCallback(
    async (startSec: number, rate = playbackRateRef.current, overrideClipOffset?: number) => {
      const buf = audioBufferRef.current;
      if (!buf) return;

      const ctx = ensureAudioContext();
      stopAudioSource();

      if (ctx.state === 'suspended') {
        await Promise.race([
          ctx.resume().catch(() => {}),
          new Promise<void>((resolve) => window.setTimeout(resolve, 150)),
        ]);
      }

      const activeDuration = projectRef.current.duration;
      const activeClipOffset = overrideClipOffset ?? clipOffsetRef.current;
      const clampedStart = Math.max(0, Math.min(activeDuration - 0.05, startSec));

      try {
        if (!gainRef.current || gainRef.current.context !== ctx) {
          const g = ctx.createGain();
          g.connect(ctx.destination);
          gainRef.current = g;
        }
        gainRef.current.gain.value = isMutedRef.current ? 0 : 0.9;

        const source = ctx.createBufferSource();
        source.buffer = buf;
        source.playbackRate.value = rate;
        source.connect(gainRef.current);

        const maxAudioOffset = Math.max(0, buf.duration - 0.05);
        const audioOffset = Math.min(maxAudioOffset, Math.max(0, activeClipOffset + clampedStart));
        const remaining = Math.max(0.05, activeDuration - clampedStart);

        source.start(0, audioOffset, remaining / rate);
        sourceRef.current = source;
      } catch (err) {
        showNotice(
          err instanceof Error ? `Audio playback error: ${err.message}` : 'Audio playback error.',
        );
      }

      playStartCtxTimeRef.current = ctx.currentTime;
      playStartWallTimeRef.current = performance.now();
      playStartOffsetRef.current = clampedStart;
      currentTimeRef.current = clampedStart;
      setCurrentTime(clampedStart);
      setIsPlaying(true);

      const tick = () => {
        const wallElapsed = ((performance.now() - playStartWallTimeRef.current) / 1000) * rate;
        const outputLatency = Math.min(0.12, Math.max(0, (ctx.outputLatency || 0) * rate));
        const ctxElapsed = Math.max(0, (ctx.currentTime - playStartCtxTimeRef.current) * rate - outputLatency);
        const elapsed =
          ctx.state === 'running' && ctxElapsed > 0.01
            ? ctxElapsed
            : wallElapsed > 0.12
              ? Math.max(0, wallElapsed - outputLatency)
              : ctxElapsed;
        const nextT = playStartOffsetRef.current + elapsed;
        if (nextT >= projectRef.current.duration) {
          stopAudioSource();
          currentTimeRef.current = 0;
          setCurrentTime(0);
          setIsPlaying(false);
          return;
        }
        currentTimeRef.current = nextT;
        setCurrentTime(nextT);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [ensureAudioContext, showNotice, stopAudioSource],
  );

  const pausePlayback = useCallback(() => {
    stopAudioSource();
    setIsPlaying(false);
  }, [stopAudioSource]);

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      pausePlayback();
    } else {
      const startAt = currentTimeRef.current >= project.duration - 0.1 ? 0 : currentTimeRef.current;
      startPlaybackAt(startAt);
    }
  }, [isPlaying, pausePlayback, project.duration, startPlaybackAt]);

  const handleSeek = useCallback(
    (t: number) => {
      const clamped = Math.max(0, Math.min(project.duration, t));
      currentTimeRef.current = clamped;
      setCurrentTime(clamped);
      if (isPlaying) {
        startPlaybackAt(clamped);
      }
    },
    [isPlaying, project.duration, startPlaybackAt],
  );

  const handleRestart = useCallback(() => {
    currentTimeRef.current = 0;
    setCurrentTime(0);
    if (isPlaying) {
      startPlaybackAt(0);
    }
  }, [isPlaying, startPlaybackAt]);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (gainRef.current && audioCtxRef.current) {
        gainRef.current.gain.setValueAtTime(next ? 0 : 0.9, audioCtxRef.current.currentTime);
      }
      return next;
    });
  }, []);

  const handleChangeSpeed = useCallback(
    (rate: number) => {
      setPlaybackRate(rate);
      if (isPlaying) {
        startPlaybackAt(currentTimeRef.current, rate);
      }
    },
    [isPlaying, startPlaybackAt],
  );

  const handleUploadAudio = useCallback(
    async (file: File) => {
      const ctx = ensureAudioContext();
      try {
        pausePlayback();
        const arrayBuf = await file.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuf);
        const curDur = projectRef.current.duration;
        const nextDuration =
          decoded.duration <= 60
            ? Math.max(4, Number(decoded.duration.toFixed(1)))
            : Math.max(30, Math.min(60, curDur <= 16 ? 30 : curDur));
        const initialOffset =
          decoded.duration > nextDuration + 2
            ? findBestVocalClipStart(decoded, nextDuration)
            : 0;
        const result = analyzeAudioBuffer(decoded, 160, initialOffset, nextDuration);
        audioBufferRef.current = decoded;
        clipOffsetRef.current = initialOffset;
        lastSyncedWindowRef.current = {
          buffer: decoded,
          offset: initialOffset,
          duration: nextDuration,
        };
        setHasUploadedAudio(true);
        setAudioBuffer(decoded);
        setAudioName(file.name);
        setClipOffset(initialOffset);
        setAnalysis(result);

        const detectedDrop = Number(
          Math.min(nextDuration, Math.max(0, result.detectedDrop)).toFixed(1),
        );
        setProject((prev) => {
          const scale = prev.duration > 0 ? nextDuration / prev.duration : 1;
          const scaledLines =
            Math.abs(scale - 1) > 0.02
              ? prev.lines.map((l) => {
                  const start = Number(
                    Math.max(0, Math.min(nextDuration - 0.25, l.start * scale)).toFixed(2),
                  );
                  const end = Number(
                    Math.max(
                      l.code.trim() ? start + 0.25 : start,
                      Math.min(nextDuration, l.end * scale),
                    ).toFixed(2),
                  );
                  return { ...l, start, end };
                })
              : prev.lines;
          const camPresetId =
            activeCameraPresetIdRef.current ??
            DEFAULT_CAMERA_FOR_TEMPLATE[prev.stageTemplate];
          const camPreset = VIRAL_CAMERA_PRESETS.find((p) => p.id === camPresetId);
          const scaledCamera = camPreset
            ? scaleCameraPreset(camPreset.points, nextDuration, detectedDrop)
            : Math.abs(scale - 1) > 0.02
              ? prev.camera.map((k) => ({
                  ...k,
                  t: Number(Math.max(0, Math.min(nextDuration, k.t * scale)).toFixed(2)),
                }))
              : prev.camera;

          return {
            ...prev,
            duration: nextDuration,
            drop: detectedDrop,
            lines: scaledLines,
            camera: scaledCamera,
          };
        });
        currentTimeRef.current = 0;
        setCurrentTime(0);

        // Always detect lyrics directly from newly uploaded audio and sync to playback
        showNotice(`Loaded ${file.name} · Detecting & syncing lyrics from audio...`);
        window.setTimeout(() => {
          void detectLyricsForWindow(decoded, initialOffset, nextDuration, detectedDrop, file.name);
        }, 50);
      } catch {
        showNotice('Could not decode audio file. Try MP3, WAV, or M4A.');
      }
    },
    [detectLyricsForWindow, ensureAudioContext, pausePlayback, showNotice],
  );

  const handleDetectDrop = useCallback(() => {
    if (!audioBuffer) return;
    const result = analyzeAudioBuffer(audioBuffer, 160, clipOffset, project.duration);
    setAnalysis(result);
    const relativeDrop = Number(
      Math.max(0, Math.min(project.duration, result.detectedDrop)).toFixed(1),
    );
    setProject((prev) => ({ ...prev, drop: relativeDrop }));
    showNotice(`Bass drop detected at ${relativeDrop.toFixed(1)}s (<150 Hz energy jump)`);
  }, [audioBuffer, clipOffset, project.duration, showNotice]);

  const findNextNonBlankIndex = (lines: CodeLine[], fromIdx: number) => {
    for (let i = Math.max(0, fromIdx); i < lines.length; i++) {
      if (lines[i].code.trim().length > 0) return i;
    }
    return -1;
  };

  const handleToggleTapSync = useCallback(() => {
    if (tapSyncActive) {
      setTapSyncActive(false);
      tapSyncIndexRef.current = 0;
      setTapSyncIndex(0);
      return;
    }
    const firstIdx = findNextNonBlankIndex(projectRef.current.lines, 0);
    if (firstIdx === -1) {
      showNotice('Add at least one non-empty lyric line before Tap Sync.');
      return;
    }
    tapSyncIndexRef.current = firstIdx;
    setTapSyncIndex(firstIdx);
    setTapSyncActive(true);
    currentTimeRef.current = 0;
    setCurrentTime(0);
    startPlaybackAt(0);
  }, [showNotice, startPlaybackAt, tapSyncActive]);

  const handleStartTapSyncAt = useCallback(
    (lineIndex: number) => {
      const lines = projectRef.current.lines;
      const targetIdx = findNextNonBlankIndex(lines, lineIndex);
      if (targetIdx === -1) return;
      tapSyncIndexRef.current = targetIdx;
      setTapSyncIndex(targetIdx);
      setTapSyncActive(true);
      const seekTo = Math.max(0, Number((lines[targetIdx].start - 0.8).toFixed(2)));
      currentTimeRef.current = seekTo;
      setCurrentTime(seekTo);
      startPlaybackAt(seekTo);
    },
    [startPlaybackAt],
  );

  const handleRecordTap = useCallback(() => {
    const t = Number(currentTimeRef.current.toFixed(2));
    const curProject = projectRef.current;
    const idx = tapSyncIndexRef.current;
    if (idx < 0 || idx >= curProject.lines.length) return;

    let prevNonBlankIdx = -1;
    for (let i = idx - 1; i >= 0; i--) {
      if (curProject.lines[i].code.trim().length > 0) {
        prevNonBlankIdx = i;
        break;
      }
    }

    const updated = curProject.lines.map((line, i) => {
      if (i === idx) {
        const visibleLen = line.code.trim().length;
        const estTyping = Math.min(2.2, Math.max(0.55, visibleLen * 0.065));
        const nextEnd = Math.min(curProject.duration, Number((t + estTyping).toFixed(2)));
        return {
          ...line,
          start: t,
          end: Math.max(Number((t + 0.25).toFixed(2)), nextEnd),
        };
      }
      if (i === prevNonBlankIdx) {
        if (t > line.start + 0.25) {
          const prevVisibleLen = line.code.trim().length;
          const naturalMax = line.start + Math.max(1.4, prevVisibleLen * 0.075);
          const nextEnd =
            t - line.start <= 3.0
              ? Number((t - 0.08).toFixed(2))
              : Number(Math.min(t - 0.08, naturalMax).toFixed(2));
          return {
            ...line,
            end: Math.max(Number((line.start + 0.2).toFixed(2)), nextEnd),
          };
        }
        return line;
      }
      if (i > prevNonBlankIdx && i < idx && !line.code.trim()) {
        const gapT = Number(Math.max(0, t - 0.05).toFixed(2));
        return { ...line, start: gapT, end: gapT };
      }
      return line;
    });

    setProject((prev) => ({ ...prev, lines: updated }));

    const nextIdx = findNextNonBlankIndex(updated, idx + 1);
    if (nextIdx === -1) {
      setTapSyncActive(false);
      tapSyncIndexRef.current = 0;
      setTapSyncIndex(0);
      showNotice('All lines synced! Review timing in the list.');
    } else {
      tapSyncIndexRef.current = nextIdx;
      setTapSyncIndex(nextIdx);
    }
  }, [showNotice]);

  const handleAutoSyncLyrics = useCallback(
    async (options?: {
      targetLines?: CodeLine[];
      fileName?: string;
      transcribeOnly?: boolean;
    }): Promise<boolean> => {
      const buf = audioBufferRef.current;
      if (!buf) {
        showNotice('Upload or load an audio track first to sync lyrics.');
        return false;
      }

      syncAbortRef.current?.abort();
      const ctrl = new AbortController();
      syncAbortRef.current = ctrl;

      setIsAutoSyncing(true);
      const cur = projectRef.current;
      const activeOffset = clipOffsetRef.current;
      lastSyncedWindowRef.current = {
        buffer: buf,
        offset: activeOffset,
        duration: cur.duration,
      };
      const linesToSync = options?.transcribeOnly
        ? undefined
        : options?.targetLines ?? cur.lines;

      try {
        const wavBase64 = encodeAudioClipToWavBase64(buf, activeOffset, cur.duration);
        const clipAnalysis =
          analysis ?? analyzeAudioBuffer(buf, 160, activeOffset, cur.duration);
        const res = await fetch('/api/sync-lyrics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctrl.signal,
          body: JSON.stringify({
            audioBase64: wavBase64,
            duration: cur.duration,
            drop: cur.drop,
            lines: linesToSync,
            vocalCurve: clipAnalysis.vocalCurve,
          }),
        });
        if (ctrl.signal.aborted) return false;

        const isJson = res.headers.get('content-type')?.includes('application/json');
        const data = isJson
          ? ((await res.json().catch(() => ({}))) as {
              lines?: CodeLine[];
              fileName?: string;
              error?: string;
              noSpeech?: boolean;
            })
          : {};

        if (
          res.ok &&
          isJson &&
          !data.noSpeech &&
          Array.isArray(data.lines) &&
          data.lines.length > 0
        ) {
          setProject((prev) => ({
            ...prev,
            fileName: options?.fileName ?? data.fileName ?? prev.fileName,
            lines: data.lines!,
          }));
          showNotice(
            options?.transcribeOnly
              ? `Transcribed & synced ${data.lines.length} lines from audio`
              : `Auto-synced ${data.lines.length} lines to vocal timestamps`,
          );
          return true;
        }

        const apiMissing = res.status === 404 || !isJson;
        if (linesToSync && linesToSync.length > 0) {
          const localAnalysis =
            analysis ?? analyzeAudioBuffer(buf, 160, activeOffset, cur.duration);
          const fallbackLines = alignLinesToVocalEnergy(
            linesToSync,
            localAnalysis.vocalCurve,
            cur.duration,
          );
          setProject((prev) => ({
            ...prev,
            fileName: options?.fileName ?? prev.fileName,
            lines: fallbackLines,
          }));
          showNotice(
            apiMissing
              ? 'Restart "npm run dev" to enable Groq Whisper — aligned locally for now'
              : data.noSpeech
                ? `No clear vocals heard — aligned ${fallbackLines.length} lines to audio energy`
                : data?.error
                  ? `AI sync unavailable — aligned ${fallbackLines.length} lines to vocal energy`
                  : `Aligned ${fallbackLines.length} lines to vocal energy`,
          );
          return true;
        }

        showNotice(
          apiMissing
            ? 'Backend /api/sync-lyrics not loaded — restart "npm run dev" in your terminal'
            : data?.error || 'No vocals detected in this audio clip.',
        );
        return false;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return false;
        if (linesToSync && linesToSync.length > 0) {
          const localAnalysis =
            analysis ?? analyzeAudioBuffer(buf, 160, activeOffset, cur.duration);
          const fallbackLines = alignLinesToVocalEnergy(
            linesToSync,
            localAnalysis.vocalCurve,
            cur.duration,
          );
          setProject((prev) => ({
            ...prev,
            fileName: options?.fileName ?? prev.fileName,
            lines: fallbackLines,
          }));
          showNotice(`Aligned ${fallbackLines.length} lines to vocal energy`);
          return true;
        }
        showNotice('Auto-sync failed. Try Tap Sync for manual timing.');
        return false;
      } finally {
        if (syncAbortRef.current === ctrl) {
          setIsAutoSyncing(false);
        }
      }
    },
    [analysis, showNotice],
  );

  const handleSyncManualLyrics = useCallback(
    async (manualLyrics: string): Promise<boolean> => {
      const parsed = parseManualLyricsText(manualLyrics);
      if (parsed.length === 0) {
        showNotice('Paste at least one lyric line to convert and sync.');
        return false;
      }

      const cur = projectRef.current;
      const localConverted = convertManualLinesToPythonLines(parsed, cur.duration, cur.drop);
      const buf = audioBufferRef.current;

      if (!buf) {
        setProject((prev) => ({
          ...prev,
          fileName: localConverted.fileName,
          lines: localConverted.lines,
        }));
        showNotice(`Converted ${localConverted.lines.length} manual lines to Python`);
        return true;
      }

      syncAbortRef.current?.abort();
      const ctrl = new AbortController();
      syncAbortRef.current = ctrl;
      setIsAutoSyncing(true);
      const activeOffset = clipOffsetRef.current;
      lastSyncedWindowRef.current = {
        buffer: buf,
        offset: activeOffset,
        duration: cur.duration,
      };

      try {
        const wavBase64 = encodeAudioClipToWavBase64(buf, activeOffset, cur.duration);
        const clipAnalysis =
          analysis ?? analyzeAudioBuffer(buf, 160, activeOffset, cur.duration);
        const res = await fetch('/api/sync-lyrics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctrl.signal,
          body: JSON.stringify({
            audioBase64: wavBase64,
            duration: cur.duration,
            drop: cur.drop,
            manualLyrics,
            vocalCurve: clipAnalysis.vocalCurve,
          }),
        });
        if (ctrl.signal.aborted) return false;

        const isJson = res.headers.get('content-type')?.includes('application/json');
        const data = isJson
          ? ((await res.json().catch(() => ({}))) as {
              lines?: CodeLine[];
              fileName?: string;
            })
          : {};

        if (res.ok && isJson && Array.isArray(data.lines) && data.lines.length > 0) {
          setProject((prev) => ({
            ...prev,
            fileName: data.fileName ?? localConverted.fileName,
            lines: data.lines!,
          }));
          currentTimeRef.current = 0;
          setCurrentTime(0);
          showNotice(`Converted ${data.lines.length} manual lines to Python & synced to song`);
          return true;
        }

        const apiMissing = res.status === 404 || !isJson;
        if (apiMissing) {
          setApiOutdated(true);
        }
        const fallbackLines = alignLinesToVocalEnergy(
          localConverted.lines,
          clipAnalysis.vocalCurve,
          cur.duration,
        );
        setProject((prev) => ({
          ...prev,
          fileName: localConverted.fileName,
          lines: fallbackLines,
        }));
        currentTimeRef.current = 0;
        setCurrentTime(0);
        showNotice(
          apiMissing
            ? 'Restart "npm run dev" for word-accurate AI sync — aligned to vocal energy for now'
            : 'Converted manual lyrics to Python & aligned to vocal energy',
        );
        return true;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return false;
        const localAnalysis =
          analysis ?? analyzeAudioBuffer(buf, 160, activeOffset, cur.duration);
        const fallbackLines = alignLinesToVocalEnergy(
          localConverted.lines,
          localAnalysis.vocalCurve,
          cur.duration,
        );
        setProject((prev) => ({
          ...prev,
          fileName: localConverted.fileName,
          lines: fallbackLines,
        }));
        currentTimeRef.current = 0;
        setCurrentTime(0);
        showNotice(`Converted manual lyrics to Python & aligned to vocal energy`);
        return true;
      } finally {
        if (syncAbortRef.current === ctrl) {
          setIsAutoSyncing(false);
        }
      }
    },
    [analysis, showNotice],
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key.toLowerCase() === 't' && tapSyncActive) {
        e.preventDefault();
        handleRecordTap();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        handleSeek(currentTimeRef.current - 0.5);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        handleSeek(currentTimeRef.current + 0.5);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRecordTap, handleSeek, tapSyncActive, togglePlay]);

  const handleUpdateProject = useCallback((patch: Partial<VideoProject>) => {
    if (typeof patch.duration === 'number' && audioBufferRef.current) {
      const buf = audioBufferRef.current;
      const maxOffset = Math.max(0, Number((buf.duration - patch.duration).toFixed(1)));
      if (clipOffsetRef.current > maxOffset) {
        clipOffsetRef.current = maxOffset;
        setClipOffset(maxOffset);
      }
    }
    setProject((prev) => {
      const nextDur = patch.duration ?? prev.duration;
      const nextDrop =
        patch.drop !== undefined
          ? Math.max(0, Math.min(nextDur, patch.drop))
          : prev.drop > nextDur
            ? nextDur
            : prev.drop;

      let nextCamera = patch.camera ?? prev.camera;
      const timingChanged =
        (patch.duration !== undefined && patch.duration !== prev.duration) ||
        (patch.drop !== undefined && patch.drop !== prev.drop);

      if (!patch.camera && timingChanged) {
        const presetId =
          activeCameraPresetIdRef.current ??
          DEFAULT_CAMERA_FOR_TEMPLATE[patch.stageTemplate ?? prev.stageTemplate];
        const preset = VIRAL_CAMERA_PRESETS.find((p) => p.id === presetId);
        if (preset) {
          nextCamera = scaleCameraPreset(preset.points, nextDur, nextDrop);
        }
      }

      return { ...prev, ...patch, drop: nextDrop, camera: nextCamera };
    });
  }, []);

  const handleApplyLyrics = useCallback(
    async (fileName: string, lines: CodeLine[], autoSync = false) => {
      if (autoSync && audioBuffer) {
        const ok = await handleAutoSyncLyrics({ targetLines: lines, fileName });
        if (ok) {
          setWorkspace('editor');
          currentTimeRef.current = 0;
          setCurrentTime(0);
          return;
        }
      }
      setProject((prev) => ({
        ...prev,
        fileName,
        lines,
      }));
      setWorkspace('editor');
      currentTimeRef.current = 0;
      setCurrentTime(0);
      showNotice(`Applied ${lines.length} poetic Python lines to the studio`);
    },
    [audioBuffer, handleAutoSyncLyrics, showNotice],
  );

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#0B0E14] text-slate-100">
      <TopBar
        activeSection={workspace}
        onSelectSection={setWorkspace}
        onOpenExport={() => {
          pausePlayback();
          setExportOpen(true);
        }}
      />

      {workspace === 'editor' && (
        <main className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
            {/* Left Inspector Panel */}
            <div className="lg:col-span-5 xl:col-span-4 min-h-0 overflow-hidden">
              <InspectorPanel
                project={project}
                currentTime={currentTime}
                tapSyncActive={tapSyncActive}
                tapSyncIndex={tapSyncIndex}
                isAutoSyncing={isAutoSyncing}
                hasAudio={Boolean(audioBuffer)}
                onToggleTapSync={handleToggleTapSync}
                onStartTapSyncAt={handleStartTapSyncAt}
                onRecordTap={handleRecordTap}
                onAutoSyncLyrics={() => void handleAutoSyncLyrics()}
                onTranscribeLyrics={() => void handleAutoSyncLyrics({ transcribeOnly: true })}
                onSyncManualLyrics={handleSyncManualLyrics}
                onSelectPreset={(preset) => {
                  lastSyncedWindowRef.current = {
                    buffer: audioBufferRef.current,
                    offset: clipOffsetRef.current,
                    duration: preset.duration,
                  };
                  activeCameraPresetIdRef.current = DEFAULT_CAMERA_FOR_TEMPLATE[preset.stageTemplate];
                  setProject(presetToProject(preset));
                  handleSeek(0);
                  showNotice(`Loaded template "${preset.label}"`);
                }}
                onSelectCameraPreset={(presetId) => {
                  activeCameraPresetIdRef.current = presetId;
                }}
                onUpdateProject={handleUpdateProject}
                onSeek={handleSeek}
              />
            </div>

            {/* Center 9:16 Video Preview Stage */}
            <div className="lg:col-span-7 xl:col-span-8 min-h-0 overflow-hidden">
              <StagePreview
                project={project}
                currentTime={currentTime}
                isPlaying={isPlaying}
                isMuted={isMuted}
                playbackRate={playbackRate}
                onTogglePlay={togglePlay}
                onRestart={handleRestart}
                onToggleMute={handleToggleMute}
                onChangeSpeed={handleChangeSpeed}
              />
            </div>
          </div>

          {/* Bottom Waveform & Drop Scrubber */}
          <TimelineDock
            project={project}
            currentTime={currentTime}
            audioName={audioName}
            audioDuration={audioBuffer?.duration ?? project.duration}
            clipOffset={clipOffset}
            analysis={analysis}
            isSyncingLyrics={isAutoSyncing}
            onSeek={handleSeek}
            onUpdateDrop={(drop) => handleUpdateProject({ drop })}
            onUploadAudio={handleUploadAudio}
            onChangeClipOffset={(offset) => {
              clipOffsetRef.current = offset;
              setClipOffset(offset);
              if (isPlaying) startPlaybackAt(currentTimeRef.current, playbackRate, offset);
            }}
            onDetectDrop={handleDetectDrop}
            onDetectLyrics={() => void handleAutoSyncLyrics({ transcribeOnly: true })}
          />
        </main>
      )}

      {workspace === 'lyrics' && (
        <LyricsConverterView
          duration={project.duration}
          drop={project.drop}
          hasAudio={Boolean(audioBuffer)}
          isAutoSyncing={isAutoSyncing}
          onApplyToEditor={(fileName, lines, autoSync) =>
            void handleApplyLyrics(fileName, lines, autoSync)
          }
        />
      )}

      {(workspace === 'export' || workspace === 'guide') && (
        <ReferenceViews section={workspace} project={project} />
      )}

      <ExportModal
        open={exportOpen}
        project={project}
        audioBuffer={audioBuffer}
        clipOffset={clipOffset}
        onClose={() => setExportOpen(false)}
      />

      {apiOutdated && (
        <div className="shrink-0 bg-amber-500/15 border-b border-amber-500/40 px-4 py-1.5 text-xs text-amber-200 flex items-center justify-between gap-3">
          <span>
            Backend sync endpoint is not loaded yet — stop <code className="font-mono">npm run dev</code> (Ctrl+C) and run it again so Groq Whisper sync works.
          </span>
          <button
            type="button"
            onClick={() => setApiOutdated(false)}
            className="text-amber-300 hover:text-white cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {notice && (
        <div className="fixed bottom-5 right-5 z-40 px-4 py-2.5 rounded-lg bg-[#161E2E] border border-blue-500/40 shadow-xl text-xs text-slate-100">
          {notice}
        </div>
      )}
    </div>
  );
}
