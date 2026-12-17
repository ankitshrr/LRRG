import React, { useRef, useState } from 'react';
import { Music, Sparkles, Upload, Wand2 } from 'lucide-react';
import { SONG_PRESETS, type SongPreset } from '../data/presets';
import type { VideoProject } from '../engine/videoMath';

interface AudioStepPanelProps {
  project: VideoProject;
  audioName: string;
  isUploadedAudio: boolean;
  peaks: number[];
  currentTime: number;
  onSelectPreset: (preset: SongPreset) => void;
  onLoadDemoAudio: () => void;
  onUploadAudio: (file: File) => Promise<void>;
  onDetectDrop: () => void;
  onUpdateTimingMeta: (patch: { duration?: number; drop?: number; fileName?: string }) => void;
  onSeek: (time: number) => void;
  onAiTranscribeAudio: () => Promise<void>;
  isTranscribing: boolean;
  aiError: string | null;
}

export const AudioStepPanel: React.FC<AudioStepPanelProps> = ({
  project,
  audioName,
  isUploadedAudio,
  peaks,
  currentTime,
  onSelectPreset,
  onLoadDemoAudio,
  onUploadAudio,
  onDetectDrop,
  onUpdateTimingMeta,
  onSeek,
  onAiTranscribeAudio,
  isTranscribing,
  aiError,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadBusy, setUploadBusy] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadBusy(true);
    try {
      await onUploadAudio(file);
    } finally {
      setUploadBusy(false);
      e.target.value = '';
    }
  };

  const dropPct = Math.min(100, Math.max(0, (project.drop / project.duration) * 100));
  const playPct = Math.min(100, Math.max(0, (currentTime / project.duration) * 100));

  return (
    <div className="flex flex-col gap-6">
      {/* Starter Presets */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <h3 className="text-sm font-semibold text-[#0B2A5B]">Starter Examples</h3>
          <span className="text-xs text-slate-500">Ready-to-play VS Code scenes</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {SONG_PRESETS.map((preset) => {
            const active =
              project.fileName === preset.fileName &&
              project.stageTemplate === preset.stageTemplate;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset)}
                className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'border-[#0062E6] bg-blue-50/70'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="text-sm font-semibold text-slate-900 truncate">{preset.label}</div>
                <div className="text-xs text-slate-500 font-mono mt-0.5 tabular-nums">
                  {preset.fileName} · {preset.duration}s
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Audio Source */}
      <div className="border-t border-slate-200 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="text-sm font-semibold text-[#0B2A5B]">Audio Track (15–30 seconds)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Active: <span className="font-mono text-slate-700">{audioName}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onLoadDemoAudio}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Music className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Load Demo Track</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadBusy}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0B2A5B] hover:bg-[#133C7E] disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{uploadBusy ? 'Loading...' : 'Upload Audio'}</span>
            </button>
          </div>
        </div>

        {/* Interactive Waveform & Drop Timeline */}
        <div className="bg-slate-900 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-300 mb-2 tabular-nums">
            <span>0.0s</span>
            <span className="text-amber-300 font-medium">
              Bass Drop: {project.drop.toFixed(1)}s
            </span>
            <span>{project.duration.toFixed(1)}s</span>
          </div>

          <div
            role="slider"
            tabIndex={0}
            aria-label="Audio waveform seek bar"
            aria-valuemin={0}
            aria-valuemax={project.duration}
            aria-valuenow={Number(currentTime.toFixed(2))}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
              onSeek(Number((ratio * project.duration).toFixed(2)));
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') onSeek(Math.min(project.duration, currentTime + 0.5));
              if (e.key === 'ArrowLeft') onSeek(Math.max(0, currentTime - 0.5));
            }}
            className="relative h-20 flex items-center gap-[2px] cursor-pointer select-none"
          >
            {peaks.map((pk, idx) => {
              const barTime = (idx / peaks.length) * project.duration;
              const afterDrop = barTime >= project.drop;
              const passed = barTime <= currentTime;
              return (
                <div
                  key={idx}
                  style={{ height: `${Math.max(10, pk * 100)}%` }}
                  className={`flex-1 rounded-sm transition-colors ${
                    afterDrop
                      ? passed
                        ? 'bg-violet-400'
                        : 'bg-violet-500/45'
                      : passed
                        ? 'bg-sky-400'
                        : 'bg-slate-500/50'
                  }`}
                />
              );
            })}

            <div
              style={{ left: `${dropPct}%` }}
              className="absolute top-0 bottom-0 w-0.5 bg-amber-400 pointer-events-none"
            />
            <div
              style={{ left: `${playPct}%` }}
              className="absolute top-0 bottom-0 w-0.5 bg-white pointer-events-none"
            />
          </div>
        </div>

        {/* Timing Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
          <div>
            <label
              htmlFor="project-filename"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Editor Tab Filename
            </label>
            <input
              id="project-filename"
              type="text"
              value={project.fileName}
              onChange={(e) => onUpdateTimingMeta({ fileName: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0062E6]"
            />
          </div>

          <div>
            <label
              htmlFor="project-drop"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Bass Drop (s)
            </label>
            <input
              id="project-drop"
              type="number"
              step={0.1}
              min={0.5}
              max={Math.max(1, project.duration - 0.5)}
              value={project.drop}
              onChange={(e) =>
                onUpdateTimingMeta({ drop: Math.max(0.5, Number(e.target.value) || 0) })
              }
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0062E6]"
            />
          </div>

          <div>
            <label
              htmlFor="project-duration"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Duration (s)
            </label>
            <input
              id="project-duration"
              type="number"
              step={0.5}
              min={4}
              max={60}
              value={project.duration}
              onChange={(e) =>
                onUpdateTimingMeta({ duration: Math.max(4, Number(e.target.value) || 16) })
              }
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0062E6]"
            />
          </div>
        </div>

        {/* Audio Analysis Actions */}
        <div className="flex flex-wrap items-center gap-2.5 mt-4">
          <button
            type="button"
            onClick={onDetectDrop}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B2A5B] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Auto-Detect Drop</span>
          </button>

          <button
            type="button"
            onClick={() => onUpdateTimingMeta({ drop: Number(currentTime.toFixed(1)) })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Set Drop to {currentTime.toFixed(1)}s
          </button>

          {isUploadedAudio && (
            <button
              type="button"
              disabled={isTranscribing}
              onClick={onAiTranscribeAudio}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0062E6] hover:bg-[#0050BD] disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isTranscribing ? 'Analyzing audio...' : 'Transcribe & Time Audio'}</span>
            </button>
          )}
        </div>

        {aiError && (
          <div
            role="alert"
            className="mt-3 p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg"
          >
            {aiError}
          </div>
        )}
      </div>
    </div>
  );
};
