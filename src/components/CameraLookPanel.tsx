import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  BACKDROP_STYLES,
  STAGE_TEMPLATES,
  VIRAL_CAMERA_PRESETS,
} from '../data/presets';
import {
  scaleCameraPreset,
  THEME_MOODS,
  type CameraKeyframe,
  type ThemeMoodId,
  type VideoProject,
} from '../engine/videoMath';

interface CameraLookPanelProps {
  project: VideoProject;
  onUpdateProject: (patch: Partial<VideoProject>) => void;
  onSeek: (time: number) => void;
}

export const CameraLookPanel: React.FC<CameraLookPanelProps> = ({
  project,
  onUpdateProject,
  onSeek,
}) => {
  const updateKeyframe = (index: number, patch: Partial<CameraKeyframe>) => {
    const next = project.camera.map((k, i) => (i === index ? { ...k, ...patch } : k));
    onUpdateProject({ camera: next });
  };

  const addKeyframe = () => {
    const last = project.camera[project.camera.length - 1];
    const nextT = last ? Math.min(project.duration, Number((last.t + 2).toFixed(1))) : 0;
    onUpdateProject({
      camera: [...project.camera, { t: nextT, zoom: 1.25, turn: -6, tilt: -2 }],
    });
  };

  const removeKeyframe = (index: number) => {
    if (project.camera.length <= 2) return;
    onUpdateProject({
      camera: project.camera.filter((_, i) => i !== index),
    });
  };

  const isPresetActive = (presetId: string): boolean => {
    const preset = VIRAL_CAMERA_PRESETS.find((p) => p.id === presetId);
    if (!preset) return false;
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

  return (
    <div className="flex flex-col gap-6">
      {/* Stage Template Picker (VS Code IDE Windows) */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <h3 className="text-sm font-semibold text-[#0B2A5B]">Stage Template</h3>
          <span className="text-xs text-slate-500">Authentic VS Code IDE or minimal 3D</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {STAGE_TEMPLATES.map((tpl) => {
            const active = project.stageTemplate === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onUpdateProject({ stageTemplate: tpl.id })}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[#0062E6] bg-blue-50/70'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">{tpl.name}</span>
                  {tpl.id !== 'floating-3d' && (
                    <span className="flex items-center gap-1 shrink-0" aria-hidden="true">
                      <span className="w-2 h-2 rounded-full bg-[#FF5F56]" />
                      <span className="w-2 h-2 rounded-full bg-[#FFBD2E]" />
                      <span className="w-2 h-2 rounded-full bg-[#27C93F]" />
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">{tpl.description}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Background Wallpaper Style */}
      <div className="border-t border-slate-200 pt-5">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <h3 className="text-sm font-semibold text-[#0B2A5B]">Background Wallpaper</h3>
          <span className="text-xs text-slate-500">Reacts to the bass drop</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {BACKDROP_STYLES.map((bg) => {
            const active = project.backdropStyle === bg.id;
            return (
              <button
                key={bg.id}
                type="button"
                onClick={() => onUpdateProject({ backdropStyle: bg.id })}
                className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[#0062E6] bg-blue-50/70'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="text-xs font-semibold text-slate-900">{bg.name}</div>
                <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                  {bg.description}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Post-Drop Mood Selector */}
      <div className="border-t border-slate-200 pt-5">
        <h3 className="text-sm font-semibold text-[#0B2A5B] mb-2.5">Post-Drop Color Mood</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(Object.keys(THEME_MOODS) as ThemeMoodId[]).map((moodId) => {
            const mood = THEME_MOODS[moodId];
            const active = project.mood === moodId;
            return (
              <button
                key={moodId}
                type="button"
                onClick={() => onUpdateProject({ mood: moodId })}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[#0062E6] bg-blue-50/70'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 mb-2">
                  <span
                    className="w-5 h-5 rounded border border-slate-200 shrink-0"
                    style={{ backgroundColor: mood.lightBg }}
                  />
                  <span
                    className="w-5 h-5 rounded border border-slate-700 shrink-0"
                    style={{
                      background: `radial-gradient(circle, ${mood.radialGlow} 0%, ${mood.darkBg} 100%)`,
                    }}
                  />
                  <span
                    className="w-5 h-5 rounded shrink-0"
                    style={{ backgroundColor: mood.tokens.keyword[1] }}
                  />
                </div>
                <div className="text-sm font-semibold text-slate-900">{mood.name}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Typography & Glow Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-slate-200 pt-5">
        <div>
          <div className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1.5">
            <label htmlFor="font-size-range">Font Size</label>
            <span className="font-mono tabular-nums text-slate-500">{project.fontSize}px</span>
          </div>
          <input
            id="font-size-range"
            type="range"
            min={28}
            max={48}
            step={1}
            value={project.fontSize}
            onChange={(e) => onUpdateProject({ fontSize: Number(e.target.value) })}
            className="w-full accent-[#0062E6] cursor-pointer"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1.5">
            <label htmlFor="line-height-range">Line Spacing</label>
            <span className="font-mono tabular-nums text-slate-500">{project.lineHeight}px</span>
          </div>
          <input
            id="line-height-range"
            type="range"
            min={60}
            max={110}
            step={2}
            value={project.lineHeight}
            onChange={(e) => onUpdateProject({ lineHeight: Number(e.target.value) })}
            className="w-full accent-[#0062E6] cursor-pointer"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1.5">
            <label htmlFor="glow-range">Dark Mode Glow</label>
            <span className="font-mono tabular-nums text-slate-500">{project.glowStrength}px</span>
          </div>
          <input
            id="glow-range"
            type="range"
            min={0}
            max={40}
            step={2}
            value={project.glowStrength}
            onChange={(e) => onUpdateProject({ glowStrength: Number(e.target.value) })}
            className="w-full accent-[#0062E6] cursor-pointer"
          />
        </div>
      </div>

      {/* Viral Camera Choreography Presets */}
      <div className="border-t border-slate-200 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-semibold text-[#0B2A5B]">Viral Camera Presets</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Auto-scaled to your {project.duration}s clip &amp; {project.drop.toFixed(1)}s drop. Keep points ≥ 1.5s apart.
            </p>
          </div>
          <button
            type="button"
            onClick={addKeyframe}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0B2A5B] hover:bg-[#133C7E] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Keyframe</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mb-5">
          {VIRAL_CAMERA_PRESETS.map((preset) => {
            const active = isPresetActive(preset.id);
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  onUpdateProject({
                    camera: scaleCameraPreset(preset.points, project.duration, project.drop),
                  })
                }
                className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[#0062E6] bg-blue-50/70'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="text-xs font-semibold text-slate-900">{preset.label}</div>
                <div className="text-[11px] font-mono text-slate-500 mt-0.5">{preset.tag}</div>
              </button>
            );
          })}
        </div>

        {/* Keyframe Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-2 pr-3">Time (s)</th>
                <th className="py-2 pr-3">Zoom</th>
                <th className="py-2 pr-3">Turn Y (°)</th>
                <th className="py-2 pr-3">Tilt Z (°)</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {project.camera.map((kf, idx) => {
                const prev = idx > 0 ? project.camera[idx - 1] : null;
                const tooClose = prev ? Math.abs(kf.t - prev.t) < 1.5 : false;
                return (
                  <tr key={idx} className="hover:bg-slate-50/70">
                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          aria-label={`Keyframe ${idx + 1} time`}
                          step={0.5}
                          min={0}
                          max={project.duration}
                          value={kf.t}
                          onChange={(e) =>
                            updateKeyframe(idx, { t: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className={`w-20 px-2 py-1.5 text-xs font-mono tabular-nums bg-white border rounded-md ${
                            tooClose ? 'border-amber-400' : 'border-slate-200'
                          }`}
                        />
                        {tooClose && (
                          <span className="text-[11px] text-amber-700 font-medium">&lt;1.5s</span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 pr-3">
                      <input
                        type="number"
                        aria-label={`Keyframe ${idx + 1} zoom`}
                        step={0.05}
                        min={0.6}
                        max={2.2}
                        value={kf.zoom}
                        onChange={(e) =>
                          updateKeyframe(idx, { zoom: Number(e.target.value) || 1 })
                        }
                        className="w-20 px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <input
                        type="number"
                        aria-label={`Keyframe ${idx + 1} turn Y`}
                        step={1}
                        min={-30}
                        max={30}
                        value={kf.turn}
                        onChange={(e) =>
                          updateKeyframe(idx, { turn: Number(e.target.value) || 0 })
                        }
                        className="w-20 px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <input
                        type="number"
                        aria-label={`Keyframe ${idx + 1} tilt Z`}
                        step={1}
                        min={-20}
                        max={20}
                        value={kf.tilt}
                        onChange={(e) =>
                          updateKeyframe(idx, { tilt: Number(e.target.value) || 0 })
                        }
                        className="w-20 px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                      />
                    </td>
                    <td className="py-2 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSeek(kf.t)}
                          className="text-xs font-medium text-[#0062E6] hover:underline cursor-pointer"
                        >
                          Preview
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete keyframe ${idx + 1}`}
                          disabled={project.camera.length <= 2}
                          onClick={() => removeKeyframe(idx)}
                          className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 rounded hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
