import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Film, FolderArchive, X } from 'lucide-react';
import { exportVideoToWebm } from '../engine/canvasExporter';
import { generateRemotionFiles, type RemotionFileBundle, type VideoProject } from '../engine/videoMath';
import { buildZipArchive } from '../engine/zipBuilder';

interface ExportModalProps {
  open: boolean;
  project: VideoProject;
  audioBuffer: AudioBuffer | null;
  clipOffset: number;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  project,
  audioBuffer,
  clipOffset,
  onClose,
}) => {
  const [isRendering, setIsRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const handleCancelRender = useCallback(() => {
    abortRef.current?.abort();
    setIsRendering(false);
  }, []);

  const handleClose = useCallback(() => {
    handleCancelRender();
    onClose();
  }, [handleCancelRender, onClose]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleClose]);

  if (!open) return null;

  const handleRenderVideo = async () => {
    setErrorMsg(null);
    if (downloadUrl) {
      URL.revokeObjectURL(downloadUrl);
      setDownloadUrl(null);
    }
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setIsRendering(true);
    setProgress(0);
    try {
      const blob = await exportVideoToWebm(
        project,
        audioBuffer,
        (info) => setProgress(info.progress),
        ctrl.signal,
        clipOffset,
      );
      const url = URL.createObjectURL(blob);
      setDownloadUrl(url);
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setErrorMsg(err instanceof Error ? err.message : 'Video export failed.');
      }
    } finally {
      setIsRendering(false);
      abortRef.current = null;
    }
  };

  const handleDownloadZip = () => {
    const files = generateRemotionFiles(project);
    const rootFolder = 'coding-music';
    const entries = (Object.keys(files) as Array<keyof RemotionFileBundle>).map((key) => ({
      path: `${rootFolder}/${key}`,
      content: files[key],
    }));
    const bytes = buildZipArchive(entries);
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${rootFolder}-template.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
    >
      <div className="bg-[#111622] border border-white/[0.1] rounded-xl w-full max-w-lg p-6 shadow-2xl text-slate-100">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
          <h2 id="export-modal-title" className="text-base font-bold text-white">
            Export Video &amp; Remotion Project
          </h2>
          <button
            type="button"
            aria-label="Close export dialog"
            title="Close (Esc)"
            onClick={handleClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="py-5 space-y-4">
          {/* Option 1: Browser WebM Export */}
          <div className="bg-[#0B0E14] border border-white/[0.08] rounded-xl p-4">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-blue-500/15 text-blue-400 rounded-lg shrink-0">
                <Film className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-semibold text-white">
                  Direct Browser Render (720×1280 WebM)
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Captures your {project.duration}s 9:16 VS Code animation and audio track directly in-browser.
                </p>

                {isRendering && (
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-xs text-slate-300 tabular-nums mb-1">
                      <span>Rendering video...</span>
                      <span>{Math.round(progress * 100)}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${Math.round(progress * 100)}%` }}
                        className="h-full bg-blue-500 transition-all"
                      />
                    </div>
                  </div>
                )}

                {errorMsg && <p className="mt-2 text-xs text-rose-400">{errorMsg}</p>}

                <div className="flex flex-wrap items-center gap-2 mt-3">
                  {!isRendering ? (
                    <button
                      type="button"
                      onClick={handleRenderVideo}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
                    >
                      <Film className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Render 720×1280 .webm</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleCancelRender}
                      className="px-3.5 py-2 text-xs font-semibold text-slate-200 bg-white/10 hover:bg-white/15 rounded-lg transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}

                  {downloadUrl && (
                    <a
                      href={downloadUrl}
                      download={`${project.fileName.replace(/\.py$/, '')}.webm`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-200 bg-emerald-500/20 border border-emerald-500/40 hover:bg-emerald-500/30 rounded-lg transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Save .webm File</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Option 2: Remotion ZIP Bundle */}
          <div className="bg-[#0B0E14] border border-white/[0.08] rounded-xl p-4">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-white/[0.06] text-slate-200 rounded-lg shrink-0">
                <FolderArchive className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-semibold text-white">
                  Remotion Template Bundle (1080×1920 60fps MP4)
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Includes package.json, Root.tsx, Video.tsx, lyrics.ts, and scripts/words.py ready to render.
                </p>
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={handleDownloadZip}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-100 bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 rounded-lg transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Download Remotion ZIP</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
