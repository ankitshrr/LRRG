import React, { useRef, useState } from 'react';
import { Download, Film, FolderArchive, X } from 'lucide-react';
import { exportVideoToWebm } from '../engine/canvasExporter';
import { generateRemotionFiles, type RemotionFileBundle, type VideoProject } from '../engine/videoMath';
import { buildZipArchive } from '../engine/zipBuilder';

interface ExportModalProps {
  open: boolean;
  project: VideoProject;
  audioBuffer: AudioBuffer | null;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  project,
  audioBuffer,
  onClose,
}) => {
  const [isRendering, setIsRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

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

  const handleCancelRender = () => {
    abortRef.current?.abort();
    setIsRendering(false);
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 shadow-xl">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <h2 id="export-modal-title" className="text-lg font-bold text-[#0B2A5B]">
            Export Video &amp; Remotion Project
          </h2>
          <button
            type="button"
            aria-label="Close export dialog"
            onClick={() => {
              handleCancelRender();
              onClose();
            }}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="py-5 space-y-5">
          {/* Option 1: Browser WebM Export */}
          <div className="border border-slate-200 rounded-xl p-4">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-blue-50 text-[#0062E6] rounded-lg shrink-0">
                <Film className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-semibold text-slate-900">
                  Direct Browser Render (720×1280 WebM)
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Captures your {project.duration}s 9:16 VS Code animation and audio track directly in-browser.
                </p>

                {isRendering && (
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums mb-1">
                      <span>Rendering video...</span>
                      <span>{Math.round(progress * 100)}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${Math.round(progress * 100)}%` }}
                        className="h-full bg-[#0062E6] transition-all"
                      />
                    </div>
                  </div>
                )}

                {errorMsg && <p className="mt-2 text-xs text-red-700">{errorMsg}</p>}

                <div className="flex flex-wrap items-center gap-2 mt-3">
                  {!isRendering ? (
                    <button
                      type="button"
                      onClick={handleRenderVideo}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0062E6] hover:bg-[#0050BD] rounded-lg transition-colors cursor-pointer"
                    >
                      <Film className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Render 720×1280 .webm</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleCancelRender}
                      className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}

                  {downloadUrl && (
                    <a
                      href={downloadUrl}
                      download={`${project.fileName.replace(/\.py$/, '')}.webm`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-emerald-100 hover:bg-emerald-200 rounded-lg transition-colors"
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
          <div className="border border-slate-200 rounded-xl p-4">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-slate-100 text-[#0B2A5B] rounded-lg shrink-0">
                <FolderArchive className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-semibold text-slate-900">
                  Remotion Template Bundle (1080×1920 60fps MP4)
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Includes package.json, Root.tsx, Video.tsx, lyrics.ts, and scripts/words.py ready to render.
                </p>
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={handleDownloadZip}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B2A5B] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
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
