/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { TopBar, type MainSection } from './components/TopBar';
import { StagePreview } from './components/StagePreview';
import { AudioStepPanel } from './components/AudioStepPanel';
import { CodeTimingPanel } from './components/CodeTimingPanel';
import { CameraLookPanel } from './components/CameraLookPanel';
import { ReferenceViews } from './components/ReferenceViews';
import { ExportModal } from './components/ExportModal';
import { SONG_PRESETS, STAGE_TEMPLATES, type SongPreset } from './data/presets';
import { createDemoTrack, extractPeaksFromSamples } from './engine/demoAudio';
import {
  computeFrameState,
  detectBassDropFromSamples,
  type CodeLine,
  type StageTemplateId,
  type VideoProject,
} from './engine/videoMath';

type StudioTab = 'audio' | 'code' | 'camera';

const STUDIO_TABS: Array<{ id: StudioTab; label: string }> = [
  { id: 'audio', label: '1. Song & Drop' },
  { id: 'code', label: '2. Code & Timing' },
  { id: 'camera', label: '3. Scene & Camera' },
];

const NAV_LABELS: Record<MainSection, string> = {
  studio: 'Studio',
  prompts: 'Prompts',
  template: 'Template',
  workflow: 'Workflow',
};

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read audio file.'));
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const initialPreset = SONG_PRESETS[0];

  const [activeSection, setActiveSection] = useState<MainSection>('studio');
  const [studioTab, setStudioTab] = useState<StudioTab>('audio');
  const [exportOpen, setExportOpen] = useState(false);

  const [project, setProject] = useState<VideoProject>({
    fileName: initialPreset.fileName,
    duration: initialPreset.duration,
    drop: initialPreset.drop,
    fontSize: 36,
    lineHeight: 78,
    glowStrength: 22,
    mood: initialPreset.mood,
    stageTemplate: initialPreset.stageTemplate,
    backdropStyle: initialPreset.backdropStyle,
    lines: initialPreset.lines.map((l) => ({ ...l })),
    camera: initialPreset.camera.map((k) => ({ ...k })),
  });
  const [rawLyrics, setRawLyrics] = useState(initialPreset.rawLyrics);

  // Audio playback & waveform state
  const [audioName, setAudioName] = useState('demo_synth_16s.wav');
  const [isUploadedAudio, setIsUploadedAudio] = useState(false);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string>('');
  const [peaks, setPeaks] = useState<number[]>(() => new Array(100).fill(0.2));
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const samplesRef = useRef<Float32Array>(new Float32Array(0));
  const sampleRateRef = useRef<number>(22050);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(2.6);
  const rafRef = useRef<number | null>(null);
  const playStartClockRef = useRef<number>(0);
  const playStartTimeRef = useRef<number>(0);

  // Tap-to-sync state
  const [isTapSyncing, setIsTapSyncing] = useState(false);
  const [tapSyncIndex, setTapSyncIndex] = useState(0);

  // AI request states
  const [isConvertingAi, setIsConvertingAi] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const loadDemoAudio = useCallback(
    (durationOverride?: number, dropOverride?: number) => {
      const dur = durationOverride ?? project.duration;
      const drp = dropOverride ?? project.drop;
      const generated = createDemoTrack(dur, drp);
      samplesRef.current = generated.samples;
      sampleRateRef.current = generated.sampleRate;
      setPeaks(extractPeaksFromSamples(generated.samples, 110));
      setAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return generated.blobUrl;
      });
      setAudioName(`demo_synth_${dur}s.wav`);
      setIsUploadedAudio(false);
      setUploadedFile(null);

      fetch(generated.blobUrl)
        .then((r) => r.arrayBuffer())
        .then((ab) => {
          const ctx = new AudioContext();
          return ctx.decodeAudioData(ab).finally(() => ctx.close());
        })
        .then((buf) => setAudioBuffer(buf))
        .catch(() => setAudioBuffer(null));
    },
    [project.duration, project.drop],
  );

  useEffect(() => {
    loadDemoAudio(initialPreset.duration, initialPreset.drop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const el = audioElRef.current;
    if (!el || !audioUrl) return;
    el.src = audioUrl;
    el.load();
  }, [audioUrl]);

  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    const el = audioElRef.current;
    if (el) {
      el.currentTime = currentTime;
      el.play().catch(() => {});
    }
    playStartClockRef.current = performance.now();
    playStartTimeRef.current = currentTime;

    const tick = () => {
      const elapsed = (performance.now() - playStartClockRef.current) / 1000;
      const audioTime =
        el && !el.paused && Number.isFinite(el.currentTime)
          ? el.currentTime
          : playStartTimeRef.current + elapsed;

      if (audioTime >= project.duration) {
        setCurrentTime(project.duration);
        setIsPlaying(false);
        if (el) el.pause();
        return;
      }

      setCurrentTime(audioTime);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (el) el.pause();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, project.duration]);

  const handleSeek = useCallback(
    (time: number) => {
      const clamped = Math.min(project.duration, Math.max(0, time));
      setCurrentTime(clamped);
      playStartTimeRef.current = clamped;
      playStartClockRef.current = performance.now();
      if (audioElRef.current) {
        audioElRef.current.currentTime = clamped;
      }
    },
    [project.duration],
  );

  const handleTogglePlay = useCallback(() => {
    if (currentTime >= project.duration - 0.05) {
      setCurrentTime(0);
      if (audioElRef.current) audioElRef.current.currentTime = 0;
    }
    setIsPlaying((p) => !p);
  }, [currentTime, project.duration]);

  const handleRestart = useCallback(() => {
    setIsPlaying(false);
    handleSeek(0);
  }, [handleSeek]);

  const handleStampTapSync = useCallback(() => {
    setProject((prev) => {
      if (tapSyncIndex >= prev.lines.length) return prev;
      const t = Number(currentTime.toFixed(2));
      const updated = prev.lines.map((line, i) => {
        if (i === tapSyncIndex) {
          return { ...line, start: t, end: Math.max(t + 1.2, line.end) };
        }
        if (i === tapSyncIndex - 1 && t > line.start + 0.2) {
          return { ...line, end: Number(Math.max(line.start + 0.3, t - 0.1).toFixed(2)) };
        }
        return line;
      });
      return { ...prev, lines: updated };
    });

    setTapSyncIndex((idx) => {
      const next = idx + 1;
      if (next >= project.lines.length) {
        setIsTapSyncing(false);
        return 0;
      }
      return next;
    });
  }, [currentTime, tapSyncIndex, project.lines.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (isTapSyncing && isPlaying) {
          handleStampTapSync();
        } else {
          handleTogglePlay();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, handleStampTapSync, isTapSyncing, isPlaying]);

  const handleSelectPreset = (preset: SongPreset) => {
    setIsPlaying(false);
    setCurrentTime(2.6);
    setRawLyrics(preset.rawLyrics);
    setProject((prev) => ({
      ...prev,
      fileName: preset.fileName,
      duration: preset.duration,
      drop: preset.drop,
      mood: preset.mood,
      stageTemplate: preset.stageTemplate,
      backdropStyle: preset.backdropStyle,
      lines: preset.lines.map((l) => ({ ...l })),
      camera: preset.camera.map((k) => ({ ...k })),
    }));
    loadDemoAudio(preset.duration, preset.drop);
  };

  const handleUploadAudio = async (file: File) => {
    setAiError(null);
    setIsPlaying(false);
    setCurrentTime(0);
    const arrayBuffer = await file.arrayBuffer();
    const ctx = new AudioContext();
    try {
      const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
      const mono = decoded.getChannelData(0);
      const clippedDuration = Math.min(45, Number(decoded.duration.toFixed(1)));
      const detectedDrop = detectBassDropFromSamples(mono, decoded.sampleRate);

      samplesRef.current = mono;
      sampleRateRef.current = decoded.sampleRate;
      setPeaks(extractPeaksFromSamples(mono, 110));
      setAudioBuffer(decoded);
      setUploadedFile(file);
      setIsUploadedAudio(true);
      setAudioName(file.name);

      const blobUrl = URL.createObjectURL(file);
      setAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return blobUrl;
      });

      setProject((prev) => ({
        ...prev,
        duration: clippedDuration,
        drop: Math.min(clippedDuration - 0.5, Math.max(0.5, detectedDrop)),
      }));
    } catch {
      setAiError('Could not decode this audio file. Please try an MP3 or WAV clip.');
    } finally {
      await ctx.close();
    }
  };

  const handleDetectDrop = () => {
    if (samplesRef.current.length === 0) return;
    const detected = detectBassDropFromSamples(samplesRef.current, sampleRateRef.current);
    setProject((prev) => ({
      ...prev,
      drop: Math.min(prev.duration - 0.5, Math.max(0.5, detected)),
    }));
    handleSeek(detected);
  };

  const handleConvertLyricsAi = async () => {
    setAiError(null);
    setIsConvertingAi(true);
    try {
      const res = await fetch('/api/lyrics-to-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lyrics: rawLyrics,
          songTitle: project.fileName.replace(/\.py$/, ''),
          duration: project.duration,
          drop: project.drop,
          language: 'en',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to convert lyrics.');
      }
      if (Array.isArray(data.lines) && data.lines.length > 0) {
        setProject((prev) => ({
          ...prev,
          fileName:
            typeof data.fileName === 'string' && data.fileName ? data.fileName : prev.fileName,
          lines: data.lines.map((l: { code: string; start: number; end: number }, idx: number) => ({
            id: `ai-${Date.now()}-${idx}`,
            code: String(l.code || ''),
            start: Number(l.start ?? 0),
            end: Number(l.end ?? 1),
          })),
        }));
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to convert lyrics.');
    } finally {
      setIsConvertingAi(false);
    }
  };

  const handleAiTranscribeAudio = async () => {
    if (!uploadedFile) return;
    setAiError(null);
    setIsTranscribing(true);
    try {
      const audioBase64 = await fileToBase64(uploadedFile);
      const res = await fetch('/api/transcribe-audio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType: uploadedFile.type || 'audio/mp3',
          duration: project.duration,
          language: 'en',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Audio transcription failed.');
      }
      if (Array.isArray(data.lines) && data.lines.length > 0) {
        setProject((prev) => ({
          ...prev,
          drop:
            typeof data.dropTime === 'number' && data.dropTime > 0
              ? Number(data.dropTime.toFixed(1))
              : prev.drop,
          lines: data.lines.map((l: { code: string; start: number; end: number }, idx: number) => ({
            id: `tr-${Date.now()}-${idx}`,
            code: String(l.code || ''),
            start: Number(l.start ?? 0),
            end: Number(l.end ?? 1),
          })),
        }));
        setStudioTab('code');
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Audio transcription failed.');
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleUpdateLine = (id: string, patch: Partial<CodeLine>) => {
    setProject((prev) => ({
      ...prev,
      lines: prev.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));
  };

  const handleAddLine = () => {
    setProject((prev) => {
      const last = prev.lines[prev.lines.length - 1];
      const nextStart = last ? Number(Math.min(prev.duration - 0.5, last.end + 0.2).toFixed(1)) : 0;
      const nextEnd = Number(Math.min(prev.duration, nextStart + 1.4).toFixed(1));
      return {
        ...prev,
        lines: [
          ...prev.lines,
          {
            id: `line-${Date.now()}`,
            code: '    print("new line")',
            start: nextStart,
            end: nextEnd,
          },
        ],
      };
    });
  };

  const handleDeleteLine = (id: string) => {
    setProject((prev) => ({
      ...prev,
      lines: prev.lines.filter((l) => l.id !== id),
    }));
  };

  const handleToggleTapSync = () => {
    if (isTapSyncing) {
      setIsTapSyncing(false);
      return;
    }
    setTapSyncIndex(0);
    setIsTapSyncing(true);
    handleSeek(0);
    setIsPlaying(true);
  };

  const frameState = computeFrameState(currentTime, project);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <audio ref={audioElRef} preload="auto" className="hidden" />

      <TopBar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onOpenExport={() => setExportOpen(true)}
      />

      {/* Mobile Navigation + Project Summary Bar */}
      <div className="bg-white border-b border-slate-200 px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 md:hidden overflow-x-auto">
          {(['studio', 'prompts', 'template', 'workflow'] as MainSection[]).map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setActiveSection(sec)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                activeSection === sec
                  ? 'bg-[#0B2A5B] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {NAV_LABELS[sec]}
            </button>
          ))}
        </div>

        <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 tabular-nums">
          <span className="font-mono font-medium text-slate-800">{project.fileName}</span>
          <span aria-hidden="true">·</span>
          <span>{project.lines.length} lines</span>
          <span aria-hidden="true">·</span>
          <span>Drop {project.drop.toFixed(1)}s</span>
          <span aria-hidden="true">·</span>
          <span>{project.duration.toFixed(1)}s</span>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <label htmlFor="quick-stage-template" className="text-xs font-medium text-slate-500">
            Stage:
          </label>
          <select
            id="quick-stage-template"
            value={project.stageTemplate}
            onChange={(e) =>
              setProject((prev) => ({
                ...prev,
                stageTemplate: e.target.value as StageTemplateId,
              }))
            }
            className="text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200/70 border border-slate-200 rounded-md px-2.5 py-1 focus:outline-none focus:border-[#0062E6] cursor-pointer"
          >
            {STAGE_TEMPLATES.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-8 py-6">
        {activeSection === 'studio' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Workspace Panel */}
            <div className="order-2 lg:order-1 lg:col-span-7 xl:col-span-8 bg-white border border-slate-200 rounded-xl p-4 sm:p-6">
              <div
                role="tablist"
                aria-label="Studio workflow steps"
                className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg mb-6"
              >
                {STUDIO_TABS.map((tab) => {
                  const active = studioTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setStudioTab(tab.id)}
                      className={`px-2 sm:px-3 py-2 text-[11px] sm:text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap truncate ${
                        active
                          ? 'bg-white text-[#0B2A5B] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {studioTab === 'audio' && (
                <AudioStepPanel
                  project={project}
                  audioName={audioName}
                  isUploadedAudio={isUploadedAudio}
                  peaks={peaks}
                  currentTime={currentTime}
                  onSelectPreset={handleSelectPreset}
                  onLoadDemoAudio={() => loadDemoAudio()}
                  onUploadAudio={handleUploadAudio}
                  onDetectDrop={handleDetectDrop}
                  onUpdateTimingMeta={(patch) =>
                    setProject((prev) => ({ ...prev, ...patch }))
                  }
                  onSeek={handleSeek}
                  onAiTranscribeAudio={handleAiTranscribeAudio}
                  isTranscribing={isTranscribing}
                  aiError={aiError}
                />
              )}

              {studioTab === 'code' && (
                <CodeTimingPanel
                  lines={project.lines}
                  rawLyrics={rawLyrics}
                  activeLineIndex={frameState.activeLineIndex}
                  isTapSyncing={isTapSyncing}
                  tapSyncIndex={tapSyncIndex}
                  isConvertingAi={isConvertingAi}
                  aiError={aiError}
                  onRawLyricsChange={setRawLyrics}
                  onConvertLyricsAi={handleConvertLyricsAi}
                  onUpdateLine={handleUpdateLine}
                  onAddLine={handleAddLine}
                  onDeleteLine={handleDeleteLine}
                  onSeekAndPlay={(t) => {
                    handleSeek(t);
                    setIsPlaying(true);
                  }}
                  onToggleTapSync={handleToggleTapSync}
                  onStampTapSync={handleStampTapSync}
                />
              )}

              {studioTab === 'camera' && (
                <CameraLookPanel
                  project={project}
                  onUpdateProject={(patch) =>
                    setProject((prev) => ({ ...prev, ...patch }))
                  }
                  onSeek={handleSeek}
                />
              )}
            </div>

            {/* Right Sticky 9:16 Live Stage */}
            <div className="order-1 lg:order-2 lg:col-span-5 xl:col-span-4 lg:sticky lg:top-6">
              <StagePreview
                project={project}
                currentTime={currentTime}
                isPlaying={isPlaying}
                onTogglePlay={handleTogglePlay}
                onSeek={handleSeek}
                onRestart={handleRestart}
              />
            </div>
          </div>
        ) : (
          <ReferenceViews section={activeSection} project={project} />
        )}
      </main>

      <ExportModal
        open={exportOpen}
        project={project}
        audioBuffer={audioBuffer}
        onClose={() => setExportOpen(false)}
      />
    </div>
  );
}
