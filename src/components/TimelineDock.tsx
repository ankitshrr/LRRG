import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Music, Sparkles, Upload } from 'lucide-react';
import type { VideoProject } from '../engine/videoMath';
import type { AudioAnalysis } from '../engine/audioEngine';

interface TimelineDockProps {
  project: VideoProject;
  currentTime: number;
  audioName: string;
  audioDuration: number;
  clipOffset: number;
  analysis: AudioAnalysis | null;
  isSyncingLyrics?: boolean;
  onSeek: (t: number) => void;
  onUpdateDrop: (drop: number) => void;
  onUploadAudio: (file: File) => void;
  onChangeClipOffset: (offset: number) => void;
  onDetectDrop: () => void;
  onDetectLyrics?: () => void;
}

export const TimelineDock: React.FC<TimelineDockProps> = ({
  project,
  currentTime,
  audioName,
  audioDuration,
  clipOffset,
  analysis,
  isSyncingLyrics = false,
  onSeek,
  onUpdateDrop,
  onUploadAudio,
  onChangeClipOffset,
  onDetectDrop,
  onDetectLyrics,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragMode, setDragMode] = useState<'scrub' | 'drop' | null>(null);

  // Draw waveform, bass curve, lyric blocks, camera diamonds, and drop marker
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const dpr = window.devicePixelRatio || 1;
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width === 0 || height === 0) return;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const dur = Math.max(1, project.duration);
    const timeToX = (t: number) => (t / dur) * width;

    // 1. Subtle second gridlines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.font = '500 10px "JetBrains Mono", monospace';
    for (let s = 0; s <= Math.floor(dur); s++) {
      const x = Math.round(timeToX(s)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
      if (s % 2 === 0 && s < dur) {
        ctx.fillText(`${s}s`, x + 4, 11);
      }
    }

    // 2. Post-drop dark zone shading
    const dropX = timeToX(project.drop);
    ctx.fillStyle = 'rgba(124, 58, 237, 0.08)';
    ctx.fillRect(dropX, 0, width - dropX, height);

    // 3. Waveform bars (centered in middle band)
    const waveTop = 20;
    const waveHeight = height - 44;
    const waveMid = waveTop + waveHeight / 2;

    if (analysis && analysis.peaks.length > 0) {
      const barCount = analysis.peaks.length;
      const barW = Math.max(1.5, width / barCount - 1);
      for (let i = 0; i < barCount; i++) {
        const barTime = (i / barCount) * dur;
        const x = (i / barCount) * width;
        const amp = analysis.peaks[i] * (waveHeight * 0.46);
        const isPast = barTime <= currentTime;
        const isAfterDrop = barTime >= project.drop;

        if (isPast) {
          ctx.fillStyle = isAfterDrop ? '#A78BFA' : '#3B82F6';
        } else {
          ctx.fillStyle = isAfterDrop ? 'rgba(167, 139, 250, 0.32)' : 'rgba(148, 163, 184, 0.25)';
        }

        ctx.fillRect(x, waveMid - amp, barW, Math.max(2, amp * 2));
      }

      // Low-frequency bass curve overlay (<150Hz)
      if (analysis.bassCurve.length > 1) {
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.lineWidth = 1.5;
        const n = analysis.bassCurve.length;
        for (let i = 0; i < n; i++) {
          const tPoint = (i / Math.max(1, n - 1)) * dur;
          const x = timeToX(tPoint);
          const y = waveTop + waveHeight - analysis.bassCurve[i] * (waveHeight * 0.42);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }

    // 4. Lyric line span markers along bottom track
    const lineTrackY = height - 20;
    project.lines.forEach((line) => {
      if (!line.code.trim()) return;
      const x1 = timeToX(line.start);
      const x2 = Math.max(x1 + 3, timeToX(line.end));
      const isActive = currentTime >= line.start && currentTime <= line.end;
      ctx.fillStyle = isActive ? '#3B82F6' : 'rgba(59, 130, 246, 0.28)';
      ctx.fillRect(x1, lineTrackY, x2 - x1, 6);
    });

    // 5. Camera keyframe diamonds
    project.camera.forEach((cam) => {
      const cx = timeToX(cam.t);
      const cy = height - 8;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(-3, -3, 6, 6);
      ctx.restore();
    });

    // 6. Bass DROP line
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(dropX, 0);
    ctx.lineTo(dropX, height);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#F59E0B';
    ctx.font = '600 10px "JetBrains Mono", monospace';
    const dropLabel = `DROP ${project.drop.toFixed(1)}s`;
    const labelX = Math.min(width - 68, Math.max(4, dropX + 5));
    ctx.fillText(dropLabel, labelX, 12);

    // 7. Playhead needle
    const playX = timeToX(currentTime);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(playX, 0);
    ctx.lineTo(playX, height);
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(playX - 5, 0);
    ctx.lineTo(playX + 5, 0);
    ctx.lineTo(playX, 7);
    ctx.closePath();
    ctx.fill();
  }, [project, currentTime, analysis]);

  const getTimeFromClientX = (clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Number((ratio * project.duration).toFixed(2));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const clickT = getTimeFromClientX(e.clientX);
    const dropDistPx = Math.abs((clickT - project.drop) / project.duration) * rect.width;

    e.currentTarget.setPointerCapture(e.pointerId);
    if (dropDistPx <= 10) {
      setDragMode('drop');
    } else {
      setDragMode('scrub');
      onSeek(clickT);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragMode) return;
    const t = getTimeFromClientX(e.clientX);
    if (dragMode === 'drop') {
      onUpdateDrop(Number(t.toFixed(1)));
    } else {
      onSeek(t);
    }
  };

  const handlePointerUp = () => {
    setDragMode(null);
  };

  const maxOffset = Math.max(0, Number((audioDuration - project.duration).toFixed(1)));

  return (
    <div className="shrink-0 bg-[#101520] border-t border-white/[0.08] px-4 py-2.5 flex flex-col gap-2">
      {/* Audio source header row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-300 min-w-0">
            <Music className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            <span className="font-medium truncate max-w-[220px]">{audioName}</span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="font-mono text-[11px] tabular-nums text-slate-400 shrink-0">
              {audioDuration.toFixed(1)}s clip
            </span>
          </div>

          {maxOffset > 0.5 && (
            <div className="flex items-center gap-2 text-xs text-slate-400 pl-2 border-l border-white/10">
              <span className="whitespace-nowrap">Start at</span>
              <input
                type="range"
                min={0}
                max={maxOffset}
                step={0.5}
                value={clipOffset}
                onChange={(e) => onChangeClipOffset(Number(e.target.value))}
                className="w-24 accent-blue-500 cursor-pointer"
              />
              <span className="font-mono tabular-nums text-slate-200 w-10">
                {clipOffset.toFixed(1)}s
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onDetectLyrics && (
            <button
              type="button"
              disabled={isSyncingLyrics}
              onClick={onDetectLyrics}
              title="Detect lyrics from the active audio clip and sync to playback"
              className="h-7 px-2.5 rounded-md bg-blue-600/20 hover:bg-blue-600/30 disabled:opacity-50 border border-blue-500/40 text-blue-300 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isSyncingLyrics ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Mic className="w-3.5 h-3.5" />
              )}
              <span>{isSyncingLyrics ? 'Detecting...' : 'Detect & Sync Lyrics'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onDetectDrop}
            title="Analyze audio below 150 Hz to locate the bass drop"
            className="h-7 px-2.5 rounded-md bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Detect Bass Drop</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadAudio(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-7 px-2.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Audio</span>
          </button>
        </div>
      </div>

      {/* Interactive Waveform Canvas */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative h-24 w-full rounded-lg bg-[#090D14] border border-white/[0.07] overflow-hidden cursor-ew-resize select-none"
      >
        <canvas ref={canvasRef} className="block w-full h-full" />
      </div>
    </div>
  );
};
