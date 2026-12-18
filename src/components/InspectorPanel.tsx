import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Crosshair,
  FileText,
  Loader2,
  Mic,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  BACKDROP_STYLES,
  DEFAULT_CAMERA_FOR_TEMPLATE,
  SONG_PRESETS,
  STAGE_TEMPLATES,
  VIRAL_CAMERA_PRESETS,
  type SongPreset,
} from '../data/presets';
import {
  scaleCameraPreset,
  THEME_MOODS,
  type CameraKeyframe,
  type CodeLine,
  type StageTemplateId,
  type ThemeMoodId,
  type VideoProject,
} from '../engine/videoMath';

type InspectorTab = 'lines' | 'camera' | 'look';

interface InspectorPanelProps {
  project: VideoProject;
  currentTime: number;
  tapSyncActive: boolean;
  tapSyncIndex: number;
  isAutoSyncing: boolean;
  hasAudio: boolean;
  onToggleTapSync: () => void;
  onStartTapSyncAt: (lineIndex: number) => void;
  onRecordTap: () => void;
  onAutoSyncLyrics: () => void;
  onTranscribeLyrics: () => void;
  onSyncManualLyrics: (manualLyrics: string) => Promise<boolean>;
  onSelectPreset: (preset: SongPreset) => void;
  onSelectCameraPreset: (presetId: string | null) => void;
  onUpdateProject: (patch: Partial<VideoProject>) => void;
  onSeek: (t: number) => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  project,
  currentTime,
  tapSyncActive,
  tapSyncIndex,
  isAutoSyncing,
  hasAudio,
  onToggleTapSync,
  onStartTapSyncAt,
  onRecordTap,
  onAutoSyncLyrics,
  onTranscribeLyrics,
  onSyncManualLyrics,
  onSelectPreset,
  onSelectCameraPreset,
  onUpdateProject,
  onSeek,
}) => {
  const [tab, setTab] = useState<InspectorTab>('lines');
  const [durationDraft, setDurationDraft] = useState(String(project.duration));
  const [dropDraft, setDropDraft] = useState(String(project.drop));
  const [manualOpen, setManualOpen] = useState(false);
  const [manualText, setManualText] = useState('');
  const manualFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDurationDraft(String(project.duration));
  }, [project.duration]);

  useEffect(() => {
    setDropDraft(String(project.drop));
  }, [project.drop]);

  let activeLineIdx = -1;
  let latestStart = -Infinity;
  for (let i = 0; i < project.lines.length; i++) {
    const l = project.lines[i];
    if (currentTime >= l.start && l.start >= latestStart) {
      latestStart = l.start;
      activeLineIdx = i;
    }
  }

  const hasUnsortedLines = project.lines.some(
    (line, idx) => idx > 0 && line.code.trim() && line.start < project.lines[idx - 1].start,
  );

  const sortLinesByTime = () => {
    onUpdateProject({
      lines: [...project.lines].sort((a, b) => a.start - b.start),
    });
  };

  const commitDurationDraft = (raw: string) => {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || raw.trim() === '') {
      setDurationDraft(String(project.duration));
      return;
    }
    const clamped = Number(Math.max(1, Math.min(120, parsed)).toFixed(1));
    setDurationDraft(String(clamped));
    onUpdateProject({ duration: clamped });
  };

  const commitDropDraft = (raw: string) => {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || raw.trim() === '') {
      setDropDraft(String(project.drop));
      return;
    }
    const clamped = Number(Math.max(0, Math.min(project.duration, parsed)).toFixed(1));
    setDropDraft(String(clamped));
    onUpdateProject({ drop: clamped });
  };

  const updateLine = (id: string, patch: Partial<CodeLine>) => {
    onUpdateProject({
      lines: project.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    });
  };

  const addLine = () => {
    const last = project.lines[project.lines.length - 1];
    const start = last ? Number(Math.min(project.duration - 0.5, last.end + 0.2).toFixed(2)) : 0;
    const end = Number(Math.min(project.duration, start + 1.4).toFixed(2));
    const newLine: CodeLine = {
      id: `line-${Date.now()}`,
      code: '    # new lyric line',
      start,
      end,
    };
    onUpdateProject({ lines: [...project.lines, newLine] });
  };

  const duplicateLine = (idx: number) => {
    const src = project.lines[idx];
    const copy: CodeLine = {
      ...src,
      id: `line-${Date.now()}`,
      start: Number(Math.min(project.duration - 0.2, src.end + 0.1).toFixed(2)),
      end: Number(Math.min(project.duration, src.end + 1.2).toFixed(2)),
    };
    const next = [...project.lines];
    next.splice(idx + 1, 0, copy);
    onUpdateProject({ lines: next });
  };

  const deleteLine = (id: string) => {
    if (project.lines.length <= 1) return;
    onUpdateProject({ lines: project.lines.filter((l) => l.id !== id) });
  };

  const updateCamera = (index: number, patch: Partial<CameraKeyframe>) => {
    onSelectCameraPreset(null);
    onUpdateProject({
      cameraMode: 'choreography',
      camera: project.camera.map((c, i) => (i === index ? { ...c, ...patch } : c)),
    });
  };

  const addCamera = () => {
    onSelectCameraPreset(null);
    const sorted = [...project.camera].sort((a, b) => a.t - b.t);
    const last = sorted[sorted.length - 1];
    const nextT = last ? Number(Math.min(project.duration, last.t + 2).toFixed(1)) : 0;
    onUpdateProject({
      cameraMode: 'choreography',
      camera: [...project.camera, { t: nextT, zoom: 0.9, turn: 6, tilt: 2 }],
    });
  };

  const deleteCamera = (index: number) => {
    if (project.camera.length <= 2) return;
    onSelectCameraPreset(null);
    onUpdateProject({
      cameraMode: 'choreography',
      camera: project.camera.filter((_, i) => i !== index),
    });
  };

  const isCameraPresetActive = (presetId: string): boolean => {
    const preset = VIRAL_CAMERA_PRESETS.find((p) => p.id === presetId);
    if (!preset) return false;
    if ((preset.mode ?? 'choreography') !== (project.cameraMode ?? 'choreography')) {
      return false;
    }
    if (preset.mode === 'typewriter') {
      return true;
    }
    const scaled = scaleCameraPreset(preset.points, project.duration, project.drop);
    if (scaled.length !== project.camera.length) return false;
    return scaled.every(
      (k, i) =>
        Math.abs(k.t - project.camera[i].t) < 0.05 &&
        Math.abs(k.zoom - project.camera[i].zoom) < 0.02 &&
        Math.abs(k.turn - project.camera[i].turn) < 0.5 &&
        Math.abs(k.tilt - project.camera[i].tilt) < 0.5,
    );
  };

  const sortedCameraWithIndex = project.camera
    .map((cam, originalIndex) => ({ cam, originalIndex }))
    .sort((a, b) => a.cam.t - b.cam.t);

  const tightCameraGap = sortedCameraWithIndex.some(
    (entry, idx) => idx > 0 && entry.cam.t - sortedCameraWithIndex[idx - 1].cam.t < 1.5,
  );

  return (
    <aside className="flex flex-col h-full min-h-0 bg-[#111622] border-r border-white/[0.08]">
      {/* Segmented Inspector Tabs + Single Stage Template Picker */}
      <div className="shrink-0 p-3 border-b border-white/[0.08] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs text-slate-400 whitespace-nowrap" htmlFor="template-select">
            Template
          </label>
          <select
            id="template-select"
            value={project.stageTemplate}
            onChange={(e) => {
              const nextTemplate = e.target.value as StageTemplateId;
              const camId = DEFAULT_CAMERA_FOR_TEMPLATE[nextTemplate];
              const preset = VIRAL_CAMERA_PRESETS.find((p) => p.id === camId);
              if (preset) {
                onSelectCameraPreset(preset.id);
                onUpdateProject({
                  stageTemplate: nextTemplate,
                  cameraMode: preset.mode ?? 'choreography',
                  camera: scaleCameraPreset(preset.points, project.duration, project.drop),
                });
              } else {
                onUpdateProject({ stageTemplate: nextTemplate });
              }
            }}
            className="flex-1 min-w-0 h-8 px-2.5 rounded-md bg-[#0B0E14] border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            {STAGE_TEMPLATES.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0B0E14] border border-white/[0.06]">
          {(
            [
              ['lines', 'Lines'],
              ['camera', 'Camera'],
              ['look', 'Look'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`h-7 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                tab === id
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Tab Content */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-4">
        {tab === 'lines' && (
          <>
            {/* File metadata grid */}
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-1">
                <label className="block text-[11px] text-slate-400 mb-1">File name</label>
                <input
                  type="text"
                  value={project.fileName}
                  onChange={(e) => onUpdateProject({ fileName: e.target.value })}
                  className="w-full h-8 px-2 rounded-md bg-[#0B0E14] border border-white/10 font-mono text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1" htmlFor="duration-input">
                  Duration (s)
                </label>
                <input
                  id="duration-input"
                  type="number"
                  min={1}
                  max={120}
                  step={0.5}
                  value={durationDraft}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDurationDraft(val);
                    const parsed = Number(val);
                    if (val.trim() !== '' && Number.isFinite(parsed) && parsed >= 1 && parsed <= 120) {
                      onUpdateProject({ duration: Number(parsed.toFixed(1)) });
                    }
                  }}
                  onBlur={() => commitDurationDraft(durationDraft)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      commitDurationDraft(durationDraft);
                      e.currentTarget.blur();
                    }
                  }}
                  className="w-full h-8 px-2 rounded-md bg-[#0B0E14] border border-white/10 font-mono tabular-nums text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1" htmlFor="drop-input">
                  Drop (s)
                </label>
                <input
                  id="drop-input"
                  type="number"
                  min={0}
                  max={project.duration}
                  step={0.1}
                  value={dropDraft}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDropDraft(val);
                    const parsed = Number(val);
                    if (
                      val.trim() !== '' &&
                      Number.isFinite(parsed) &&
                      parsed >= 0 &&
                      parsed <= project.duration
                    ) {
                      onUpdateProject({ drop: Number(parsed.toFixed(1)) });
                    }
                  }}
                  onBlur={() => commitDropDraft(dropDraft)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      commitDropDraft(dropDraft);
                      e.currentTarget.blur();
                    }
                  }}
                  className="w-full h-8 px-2 rounded-md bg-[#0B0E14] border border-amber-500/30 font-mono tabular-nums text-xs text-amber-300 focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            {/* Auto-Sync & Tap-to-Sync toolbars */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#0B0E14] border border-white/[0.07]">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-200">Auto-Sync to Audio</div>
                  <div className="text-[11px] text-slate-400 truncate">
                    Align lines or transcribe from the active clip
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={!hasAudio || isAutoSyncing}
                    onClick={onAutoSyncLyrics}
                    title="Match current lyric lines to audio timestamps"
                    className="h-7 px-2.5 rounded-md bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    {isAutoSyncing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>{isAutoSyncing ? 'Syncing...' : 'Auto-Sync'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!hasAudio || isAutoSyncing}
                    onClick={onTranscribeLyrics}
                    title="Transcribe vocals from audio into synced poetic Python"
                    className="h-7 px-2 rounded-md bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-50 border border-white/10 text-slate-200 text-xs font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>Transcribe</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#0B0E14] border border-white/[0.07]">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-200">Tap-to-Sync Timing</div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {tapSyncActive
                      ? `Press T or click Mark on line ${tapSyncIndex + 1}`
                      : 'Play song & tap T as each line is sung'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {tapSyncActive && (
                    <button
                      type="button"
                      onClick={onRecordTap}
                      className="h-7 px-2.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Mark ({currentTime.toFixed(1)}s)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onToggleTapSync}
                    className={`h-7 px-2.5 rounded-md text-xs font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap border ${
                      tapSyncActive
                        ? 'bg-blue-600/20 border-blue-500/40 text-blue-300'
                        : 'bg-white/[0.05] border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    <span>{tapSyncActive ? 'Done' : 'Tap Sync'}</span>
                  </button>
                </div>
              </div>

              <div className="rounded-lg bg-[#0B0E14] border border-white/[0.07] p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-200">Manual Lyrics → Python & Sync</div>
                    <div className="text-[11px] text-slate-400 truncate">
                      Paste exact lyrics if auto-detect misheard words
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setManualOpen((v) => !v)}
                    className={`h-7 px-2.5 rounded-md text-xs font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap border ${
                      manualOpen
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                        : 'bg-white/[0.05] border-white/10 text-slate-200 hover:bg-white/[0.1]'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{manualOpen ? 'Close' : 'Paste Lyrics'}</span>
                  </button>
                </div>

                {manualOpen && (
                  <div className="space-y-2 pt-1 border-t border-white/[0.06]">
                    <textarea
                      rows={5}
                      value={manualText}
                      onChange={(e) => setManualText(e.target.value)}
                      placeholder={'One sung line per row, e.g.:\nMaybe it\'s the way you say my name\nMaybe it\'s the way you play your game'}
                      className="w-full p-2 rounded-md bg-[#141A26] border border-white/10 text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-emerald-500 resize-y"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <input
                        ref={manualFileRef}
                        type="file"
                        accept=".txt,.lrc,text/plain"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const txt = await file.text();
                            setManualText(txt);
                          }
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => manualFileRef.current?.click()}
                        className="h-7 px-2.5 rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[11px] text-slate-300 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Upload className="w-3 h-3" />
                        <span>Load .txt/.lrc</span>
                      </button>
                      <button
                        type="button"
                        disabled={isAutoSyncing || !manualText.trim()}
                        onClick={() => {
                          void onSyncManualLyrics(manualText).then((ok) => {
                            if (ok) setManualOpen(false);
                          });
                        }}
                        className="h-7 px-3 rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        {isAutoSyncing ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        <span>{isAutoSyncing ? 'Syncing...' : hasAudio ? 'Convert to Python & Sync' : 'Convert to Python'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {isAutoSyncing && (
                <div className="flex items-center gap-2 p-2.5 rounded-lg bg-blue-500/15 border border-blue-500/40 text-xs text-blue-200">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-blue-400" />
                  <span>Detecting lyrics from audio and syncing timestamps...</span>
                </div>
              )}

              {hasUnsortedLines && (
                <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                  <span className="truncate">Some lines are out of chronological order.</span>
                  <button
                    type="button"
                    onClick={sortLinesByTime}
                    className="px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 font-medium cursor-pointer shrink-0"
                  >
                    Sort by Time
                  </button>
                </div>
              )}
            </div>

            {/* Code Lines List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-300 truncate">
                  Python Lyric Lines ({project.lines.length})
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <select
                    aria-label="Load demo example"
                    value=""
                    onChange={(e) => {
                      const found = SONG_PRESETS.find((p) => p.id === e.target.value);
                      if (found) onSelectPreset(found);
                    }}
                    className="h-7 px-2 rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[11px] text-slate-300 cursor-pointer focus:outline-none"
                  >
                    <option value="">Demo...</option>
                    {SONG_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={addLine}
                    className="h-7 px-2 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-xs text-slate-200 flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Line</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {project.lines.map((line, idx) => {
                  const isActive = idx === activeLineIdx && currentTime >= line.start;
                  const isTapTarget = tapSyncActive && idx === tapSyncIndex;
                  const charLen = line.code.length;
                  const tooLong = charLen > 35;

                  return (
                    <div
                      key={line.id}
                      className={`p-2 rounded-lg border transition-colors ${
                        isTapTarget
                          ? 'bg-amber-500/10 border-amber-500/50'
                          : isActive
                            ? 'bg-blue-500/10 border-blue-500/40'
                            : 'bg-[#0B0E14] border-white/[0.07]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <button
                          type="button"
                          onClick={() => onSeek(line.start)}
                          title="Jump playhead to line start"
                          className="w-6 h-6 rounded text-[11px] font-mono tabular-nums text-slate-400 hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          {idx + 1}
                        </button>
                        <input
                          type="text"
                          value={line.code}
                          placeholder="(blank pause line)"
                          onChange={(e) => updateLine(line.id, { code: e.target.value })}
                          className="flex-1 min-w-0 h-7 px-2 rounded bg-[#141A26] border border-white/[0.07] font-mono text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                        />
                        <span
                          title="Guide recommends max 35 characters per line"
                          className={`font-mono text-[10px] tabular-nums w-7 text-right shrink-0 ${
                            tooLong ? 'text-amber-400 font-semibold' : 'text-slate-500'
                          }`}
                        >
                          {charLen}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 pl-7">
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <span className="text-slate-500">Start</span>
                          <input
                            type="number"
                            step={0.1}
                            min={0}
                            max={project.duration}
                            value={line.start}
                            onChange={(e) => {
                              const nextStart = Math.max(
                                0,
                                Math.min(project.duration, Number(e.target.value) || 0),
                              );
                              const minEnd = line.code.trim()
                                ? Math.min(project.duration, Number((nextStart + 0.1).toFixed(2)))
                                : nextStart;
                              updateLine(line.id, {
                                start: nextStart,
                                end: Math.max(line.end, minEnd),
                              });
                            }}
                            className="w-14 h-6 px-1.5 rounded bg-[#141A26] border border-white/[0.07] font-mono tabular-nums text-[11px] text-slate-200 focus:outline-none focus:border-blue-500"
                          />
                          <span className="text-slate-500">End</span>
                          <input
                            type="number"
                            step={0.1}
                            min={0}
                            max={project.duration}
                            value={line.end}
                            onChange={(e) => {
                              const rawEnd = Math.max(
                                0,
                                Math.min(project.duration, Number(e.target.value) || 0),
                              );
                              const minEnd = line.code.trim()
                                ? Math.min(project.duration, Number((line.start + 0.1).toFixed(2)))
                                : line.start;
                              updateLine(line.id, { end: Math.max(minEnd, rawEnd) });
                            }}
                            className="w-14 h-6 px-1.5 rounded bg-[#141A26] border border-white/[0.07] font-mono tabular-nums text-[11px] text-slate-200 focus:outline-none focus:border-blue-500"
                          />
                        </div>

                        <div className="flex items-center gap-1">
                          {line.code.trim() && (
                            <button
                              type="button"
                              onClick={() => onStartTapSyncAt(idx)}
                              title="Start Tap Sync from this line"
                              className="p-1 rounded text-slate-500 hover:text-amber-300 hover:bg-amber-500/10 cursor-pointer"
                            >
                              <Crosshair className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => duplicateLine(idx)}
                            title="Duplicate line"
                            className="p-1 rounded text-slate-500 hover:text-slate-200 hover:bg-white/10 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteLine(line.id)}
                            title="Delete line"
                            className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {tab === 'camera' && (
          <>
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-300">Camera Choreography Presets</div>
              <div className="grid grid-cols-3 gap-1.5">
                {VIRAL_CAMERA_PRESETS.map((preset) => {
                  const active = isCameraPresetActive(preset.id);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        onSelectCameraPreset(preset.id);
                        onUpdateProject({
                          cameraMode: preset.mode ?? 'choreography',
                          camera: scaleCameraPreset(preset.points, project.duration, project.drop),
                        });
                      }}
                      title={preset.tag}
                      className={`h-8 px-2 rounded-md border text-center transition-colors cursor-pointer flex items-center justify-center ${
                        active
                          ? 'bg-blue-500/15 border-blue-500/50 text-white'
                          : 'bg-[#0B0E14] hover:bg-white/[0.08] border-white/10 text-slate-200'
                      }`}
                    >
                      <span className="text-xs font-medium truncate">{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {tightCameraGap && (
              <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  Keep camera keyframes at least 1.5s apart so 3D moves stay smooth without shaking.
                </span>
              </div>
            )}

            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">
                3D Keyframes ({sortedCameraWithIndex.length})
              </span>
              <button
                type="button"
                onClick={addCamera}
                className="h-7 px-2 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-xs text-slate-200 flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Point</span>
              </button>
            </div>

            <div className="space-y-2">
              {sortedCameraWithIndex.map(({ cam, originalIndex }) => (
                <div
                  key={originalIndex}
                  className="p-2.5 rounded-lg bg-[#0B0E14] border border-white/[0.07] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSeek(cam.t)}
                      className="text-xs font-mono tabular-nums text-sky-400 hover:underline cursor-pointer"
                    >
                      At {cam.t.toFixed(1)}s
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteCamera(originalIndex)}
                      className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      title="Delete keyframe"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Time (s)</label>
                      <input
                        type="number"
                        step={0.5}
                        min={0}
                        max={project.duration}
                        value={cam.t}
                        onChange={(e) =>
                          updateCamera(originalIndex, { t: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="w-full h-7 px-1.5 rounded bg-[#141A26] border border-white/[0.07] font-mono tabular-nums text-xs text-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Zoom</label>
                      <input
                        type="number"
                        step={0.05}
                        min={0.6}
                        max={2.2}
                        value={cam.zoom}
                        onChange={(e) =>
                          updateCamera(originalIndex, { zoom: Number(e.target.value) || 1 })
                        }
                        className="w-full h-7 px-1.5 rounded bg-[#141A26] border border-white/[0.07] font-mono tabular-nums text-xs text-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Turn (°)</label>
                      <input
                        type="number"
                        step={1}
                        min={-35}
                        max={35}
                        value={cam.turn}
                        onChange={(e) =>
                          updateCamera(originalIndex, { turn: Number(e.target.value) || 0 })
                        }
                        className="w-full h-7 px-1.5 rounded bg-[#141A26] border border-white/[0.07] font-mono tabular-nums text-xs text-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Tilt (°)</label>
                      <input
                        type="number"
                        step={1}
                        min={-25}
                        max={25}
                        value={cam.tilt}
                        onChange={(e) =>
                          updateCamera(originalIndex, { tilt: Number(e.target.value) || 0 })
                        }
                        className="w-full h-7 px-1.5 rounded bg-[#141A26] border border-white/[0.07] font-mono tabular-nums text-xs text-slate-200"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === 'look' && (
          <>
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-300">Background Wallpaper</div>
              <div className="grid grid-cols-2 gap-1.5">
                {BACKDROP_STYLES.map((bg) => {
                  const selected = project.backdropStyle === bg.id;
                  return (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => onUpdateProject({ backdropStyle: bg.id })}
                      className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-blue-500/10 border-blue-500/50 text-white'
                          : 'bg-[#0B0E14] border-white/[0.07] hover:border-white/20 text-slate-200'
                      }`}
                    >
                      <div className="text-xs font-medium">{bg.name}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                        {bg.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-white/[0.08]">
              <div className="text-xs font-medium text-slate-300">Post-Drop Color Mood</div>
              <div className="space-y-2">
                {(Object.keys(THEME_MOODS) as ThemeMoodId[]).map((id) => {
                  const p = THEME_MOODS[id];
                  const selected = project.mood === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onUpdateProject({ mood: id })}
                      className={`w-full p-2.5 rounded-lg border text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                        selected
                          ? 'bg-blue-500/10 border-blue-500/50'
                          : 'bg-[#0B0E14] border-white/[0.07] hover:border-white/20'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-100">{p.name}</div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className="w-5 h-5 rounded border border-white/15"
                          style={{ backgroundColor: p.lightBg }}
                          title="Light intro theme"
                        />
                        <span
                          className="w-5 h-5 rounded border border-white/15"
                          style={{
                            background: `radial-gradient(circle, ${p.radialGlow} 0%, ${p.darkBg} 100%)`,
                          }}
                          title="Dark drop theme"
                        />
                        {selected && <Check className="w-4 h-4 text-blue-400 ml-1" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-white/[0.08]">
              <div className="text-xs font-medium text-slate-300">Typography &amp; Spacing</div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">Font Size</span>
                  <span className="font-mono tabular-nums text-slate-200">{project.fontSize}px</span>
                </div>
                <input
                  type="range"
                  min={28}
                  max={54}
                  step={1}
                  value={project.fontSize}
                  onChange={(e) => onUpdateProject({ fontSize: Number(e.target.value) })}
                  className="w-full accent-blue-500 cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">Line Height</span>
                  <span className="font-mono tabular-nums text-slate-200">{project.lineHeight}px</span>
                </div>
                <input
                  type="range"
                  min={64}
                  max={112}
                  step={2}
                  value={project.lineHeight}
                  onChange={(e) => onUpdateProject({ lineHeight: Number(e.target.value) })}
                  className="w-full accent-blue-500 cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">Dark Mode Glow</span>
                  <span className="font-mono tabular-nums text-slate-200">
                    {project.glowStrength}px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  step={2}
                  value={project.glowStrength}
                  onChange={(e) => onUpdateProject({ glowStrength: Number(e.target.value) })}
                  className="w-full accent-blue-500 cursor-pointer"
                />
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
