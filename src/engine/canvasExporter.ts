import { computeFrameState, type VideoProject } from './videoMath';

export interface ExportProgress {
  progress: number;
  currentTime: number;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.closePath();
}

export async function exportVideoToWebm(
  project: VideoProject,
  audioBuffer: AudioBuffer | null,
  onProgress: (info: ExportProgress) => void,
  signal?: AbortSignal,
  clipOffset = 0,
): Promise<Blob> {
  const width = 720;
  const height = 1280;
  const scaleFactor = width / 1080;
  const fps = 30;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas for export.');
  }

  const stream = canvas.captureStream(fps);
  let audioCtx: AudioContext | null = null;
  let audioSource: AudioBufferSourceNode | null = null;

  if (audioBuffer) {
    try {
      audioCtx = new AudioContext();
      const dest = audioCtx.createMediaStreamDestination();
      audioSource = audioCtx.createBufferSource();
      audioSource.buffer = audioBuffer;
      audioSource.connect(dest);
      for (const track of dest.stream.getAudioTracks()) {
        stream.addTrack(track);
      }
    } catch {
      // Fallback to silent video if Web Audio routing is unavailable
    }
  }

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
      ? 'video/webm;codecs=vp8'
      : 'video/webm';

  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 4_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const stoppedPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.onerror = () => reject(new Error('MediaRecorder failed during export.'));
  });

  const drawFrameAt = (t: number) => {
    const state = computeFrameState(t, project);
    const isVsCode = project.stageTemplate !== 'floating-3d';
    const isTerminal = project.stageTemplate === 'vscode-terminal';

    ctx.save();
    ctx.clearRect(0, 0, width, height);

    // Base background
    ctx.fillStyle = state.backgroundColor;
    ctx.fillRect(0, 0, width, height);

    // Backdrop pattern
    if (project.backdropStyle === 'studio-grid') {
      ctx.fillStyle =
        state.dark > 0.5 ? 'rgba(148,163,184,0.22)' : 'rgba(15,23,42,0.12)';
      const step = 36 * scaleFactor;
      for (let gx = step; gx < width; gx += step) {
        for (let gy = step; gy < height; gy += step) {
          ctx.beginPath();
          ctx.arc(gx, gy, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Radial glow
    if (state.dark > 0.01) {
      ctx.save();
      ctx.globalAlpha = state.dark;
      const grad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.48,
        0,
        width * 0.5,
        height * 0.48,
        width * 0.72,
      );
      grad.addColorStop(0, state.radialGlowColor);
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    // 3D Transform
    const turnRad = (state.turn * Math.PI) / 180;
    const tiltRad = (state.tilt * Math.PI) / 180;
    const animZoom = state.zoom + state.flash * 0.06;
    const panX = state.panX * scaleFactor;
    const panY = state.panY * scaleFactor;

    if (isVsCode) {
      const winX = 64 * scaleFactor;
      const winY = 330 * scaleFactor;
      const winW = 952 * scaleFactor;
      const winH = 1180 * scaleFactor;
      const cx = winX + winW / 2;
      const cy = winY + winH / 2;

      ctx.save();
      ctx.translate(cx + panX, cy + panY);
      ctx.scale(animZoom, animZoom);
      ctx.rotate(tiltRad);
      ctx.transform(Math.cos(turnRad), Math.sin(turnRad) * 0.14, 0, 0.98, 0, 0);
      ctx.translate(-winW / 2, -winH / 2);

      // Clip VS Code Window
      drawRoundedRect(ctx, 0, 0, winW, winH, 28 * scaleFactor);
      ctx.fillStyle = state.editorBgColor;
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 40 * scaleFactor;
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.lineWidth = 2 * scaleFactor;
      ctx.strokeStyle = state.borderColor;
      ctx.stroke();

      ctx.save();
      drawRoundedRect(ctx, 0, 0, winW, winH, 28 * scaleFactor);
      ctx.clip();

      // Title bar
      const titleH = 70 * scaleFactor;
      ctx.fillStyle = state.chromeBgColor;
      ctx.fillRect(0, 0, winW, titleH);

      const dotColors = ['#FF5F56', '#FFBD2E', '#27C93F'];
      dotColors.forEach((col, i) => {
        ctx.beginPath();
        ctx.arc(
          (32 + i * 28) * scaleFactor,
          titleH / 2,
          9 * scaleFactor,
          0,
          Math.PI * 2,
        );
        ctx.fillStyle = col;
        ctx.fill();
      });

      ctx.font = `500 ${Math.round(20 * scaleFactor)}px "Fira Code", monospace`;
      ctx.fillStyle = state.commentColor;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillText(
        `${project.fileName} — Visual Studio Code`,
        winW / 2,
        titleH / 2,
      );
      ctx.textAlign = 'left';

      // Tab bar
      const tabY = titleH;
      const tabH = 58 * scaleFactor;
      ctx.fillStyle = state.chromeBgColor;
      ctx.fillRect(0, tabY, winW, tabH);
      ctx.fillStyle = state.editorBgColor;
      ctx.fillRect(0, tabY, 270 * scaleFactor, tabH);
      ctx.fillStyle = state.statusBarColor;
      ctx.fillRect(0, tabY, 270 * scaleFactor, 3 * scaleFactor);

      ctx.font = `500 ${Math.round(21 * scaleFactor)}px "Fira Code", monospace`;
      ctx.fillStyle = state.cursorColor;
      ctx.fillText(`PY  ${project.fileName}`, 24 * scaleFactor, tabY + tabH / 2);

      // Status bar at bottom
      const statusH = 46 * scaleFactor;
      ctx.fillStyle = state.statusBarColor;
      ctx.fillRect(0, winH - statusH, winW, statusH);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `500 ${Math.round(18 * scaleFactor)}px "Fira Code", monospace`;
      ctx.fillText('main*  0 Errors', 24 * scaleFactor, winH - statusH / 2);
      ctx.textAlign = 'right';
      ctx.fillText(
        `Ln ${Math.max(0, state.activeLineIndex) + 1}, Col ${state.activeCol}  Python 3.12`,
        winW - 24 * scaleFactor,
        winH - statusH / 2,
      );
      ctx.textAlign = 'left';

      // Terminal split if enabled
      const termH = isTerminal ? 210 * scaleFactor : 0;
      if (isTerminal) {
        const termY = winH - statusH - termH;
        ctx.fillStyle = state.dark > 0.5 ? '#050814' : '#181818';
        ctx.fillRect(0, termY, winW, termH);
        ctx.fillStyle = state.borderColor;
        ctx.fillRect(0, termY, winW, 1.5);
        ctx.fillStyle = state.commentColor;
        ctx.font = `600 ${Math.round(18 * scaleFactor)}px "Fira Code", monospace`;
        ctx.fillText('TERMINAL', 28 * scaleFactor, termY + 28 * scaleFactor);
        ctx.fillStyle = state.dark > 0.5 ? '#34D399' : '#4EC9B0';
        ctx.font = `500 ${Math.round(20 * scaleFactor)}px "Fira Code", monospace`;
        ctx.fillText(
          t >= project.drop
            ? `[${t.toFixed(1)}s] BASS DROP ACTIVE — dark glow locked`
            : `[${t.toFixed(1)}s] Listening... drop at ${project.drop.toFixed(1)}s`,
          28 * scaleFactor,
          termY + 84 * scaleFactor,
        );
      }

      // Clip code area inside window
      const codeTop = tabY + tabH + 40 * scaleFactor;
      const codeBottom = winH - statusH - termH;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, tabY + tabH, winW, codeBottom - (tabY + tabH));
      ctx.clip();

      const lineHeight = project.lineHeight * scaleFactor;
      const fontSize = project.fontSize * scaleFactor;
      const anchorRow = isTerminal ? 2.5 : 3.5;
      const scrollY = Math.min(0, (anchorRow - state.scrollOffset) * lineHeight) + codeTop;
      ctx.translate(72 * scaleFactor, scrollY);

      for (const line of state.visibleLines) {
        const y = (line.index * lineHeight) + lineHeight * 0.5 + line.offsetY * scaleFactor;
        ctx.save();
        ctx.globalAlpha = line.opacity;
        if (line.blurPx > 0.15) {
          ctx.filter = `blur(${(line.blurPx * scaleFactor).toFixed(2)}px)`;
        }

        ctx.font = `500 ${Math.round(23 * scaleFactor)}px "Fira Code", monospace`;
        ctx.fillStyle = state.commentColor;
        ctx.fillText(String(line.index + 1), 0, y);

        let cursorX = 64 * scaleFactor;
        ctx.font = `500 ${Math.round(fontSize)}px "Fira Code", monospace`;
        for (const tok of line.tokens) {
          if (!tok.text) continue;
          ctx.fillStyle = tok.color;
          if (state.dark > 0.05) {
            ctx.shadowColor = tok.color;
            ctx.shadowBlur = project.glowStrength * state.dark * scaleFactor;
          } else {
            ctx.shadowBlur = 0;
          }
          ctx.fillText(tok.text, cursorX, y);
          cursorX += ctx.measureText(tok.text).width;
        }

        if (line.isActive) {
          const isTw = project.cameraMode === 'typewriter';
          ctx.shadowBlur = isTw ? 12 * scaleFactor : 0;
          ctx.shadowColor = state.accentGlowColor;
          ctx.fillStyle = isTw ? state.accentGlowColor : state.cursorColor;
          const ch = fontSize * 1.2;
          const cw = isTw ? Math.max(6, 14 * scaleFactor) : Math.max(2, 4 * scaleFactor);
          ctx.fillRect(cursorX + 3, y - ch / 2, cw, ch);
        }
        ctx.restore();
      }

      ctx.restore();
      ctx.restore();
      ctx.restore();
    } else {
      // Enhanced Floating 3D Minimal (no VS Code chrome)
      const leftPx = 84 * scaleFactor;
      const topPx = 780 * scaleFactor;
      const originX = 420 * scaleFactor;
      const originY = 60 * scaleFactor;
      const isPostDrop = state.dark > 0.5;

      ctx.save();
      ctx.translate(leftPx + originX + panX, topPx + originY + panY);
      ctx.scale(animZoom, animZoom);
      ctx.rotate(tiltRad);
      ctx.transform(Math.cos(turnRad), Math.sin(turnRad) * 0.16, 0, 0.98, 0, 0);
      ctx.translate(-originX, -originY);

      const lineHeight = project.lineHeight * scaleFactor;
      const fontSize = project.fontSize * scaleFactor;
      ctx.translate(0, -state.scrollOffset * lineHeight);

      // Minimal floating filename pill
      ctx.font = `500 ${Math.round(24 * scaleFactor)}px "Fira Code", monospace`;
      const pillTextW = ctx.measureText(project.fileName).width;
      const pillW = pillTextW + 58 * scaleFactor;
      const pillH = 44 * scaleFactor;
      const pillY = -96 * scaleFactor;
      drawRoundedRect(ctx, 0, pillY, pillW, pillH, pillH / 2);
      ctx.fillStyle = isPostDrop ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)';
      ctx.fill();
      ctx.lineWidth = 1.5 * scaleFactor;
      ctx.strokeStyle = isPostDrop ? `${state.accentGlowColor}55` : 'rgba(15,23,42,0.12)';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(22 * scaleFactor, pillY + pillH / 2, 5 * scaleFactor, 0, Math.PI * 2);
      ctx.fillStyle = isPostDrop ? state.accentGlowColor : state.statusBarColor;
      ctx.fill();

      ctx.fillStyle = isPostDrop ? state.cursorColor : state.commentColor;
      ctx.textBaseline = 'middle';
      ctx.fillText(project.fileName, 38 * scaleFactor, pillY + pillH / 2);

      const rowW = 940 * scaleFactor;
      for (const line of state.visibleLines) {
        const topY = line.index * lineHeight + line.offsetY * scaleFactor;
        const y = topY + lineHeight * 0.5;
        ctx.save();
        ctx.globalAlpha = line.opacity;
        if (line.blurPx > 0.15) {
          ctx.filter = `blur(${(line.blurPx * scaleFactor).toFixed(2)}px)`;
        }

        if (line.isActive) {
          drawRoundedRect(ctx, 0, topY, rowW, lineHeight, 12 * scaleFactor);
          ctx.fillStyle = isPostDrop ? 'rgba(255,255,255,0.055)' : 'rgba(15,23,42,0.045)';
          ctx.fill();
          ctx.fillStyle = isPostDrop ? state.accentGlowColor : state.statusBarColor;
          ctx.fillRect(0, topY + 6 * scaleFactor, 4 * scaleFactor, lineHeight - 12 * scaleFactor);
        }

        ctx.font = `500 ${Math.round(23 * scaleFactor)}px "Fira Code", monospace`;
        ctx.fillStyle = line.isActive ? state.cursorColor : state.commentColor;
        ctx.textAlign = 'right';
        ctx.fillText(String(line.index + 1), 54 * scaleFactor, y);
        ctx.textAlign = 'left';

        let cursorX = 76 * scaleFactor;
        ctx.font = `500 ${Math.round(fontSize)}px "Fira Code", monospace`;
        for (const tok of line.tokens) {
          if (!tok.text) continue;
          ctx.fillStyle = tok.color;
          if (state.dark > 0.05) {
            ctx.shadowColor = tok.color;
            ctx.shadowBlur = project.glowStrength * (line.isActive ? 1.25 : 0.85) * state.dark * scaleFactor;
          } else {
            ctx.shadowBlur = 0;
          }
          ctx.fillText(tok.text, cursorX, y);
          cursorX += ctx.measureText(tok.text).width;
        }
        if (line.isActive) {
          const isTw = project.cameraMode === 'typewriter';
          ctx.shadowBlur = isTw ? 12 * scaleFactor : 0;
          ctx.shadowColor = state.accentGlowColor;
          ctx.fillStyle = isTw || isPostDrop ? state.accentGlowColor : state.cursorColor;
          const ch = fontSize * 1.18;
          const cw = isTw ? Math.max(6, 14 * scaleFactor) : Math.max(2, 4 * scaleFactor);
          ctx.fillRect(cursorX + 3, y - ch / 2, cw, ch);
        }
        ctx.restore();
      }
      ctx.restore();
    }

    // Drop flash overlay
    if (state.flash > 0.01) {
      ctx.save();
      ctx.globalAlpha = state.flash * 0.55;
      ctx.fillStyle = state.flashColor;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    ctx.restore();
  };

  if (audioCtx && audioCtx.state === 'suspended') {
    await audioCtx.resume().catch(() => {});
  }

  recorder.start(100);
  let audioStartCtxTime = 0;
  if (audioSource && audioBuffer && audioCtx) {
    const startOffset = Math.min(Math.max(0, clipOffset), Math.max(0, audioBuffer.duration - 0.1));
    audioStartCtxTime = audioCtx.currentTime;
    audioSource.start(0, startOffset, project.duration);
  }

  const startMs = performance.now();
  await new Promise<void>((resolve, reject) => {
    const tick = () => {
      if (signal?.aborted) {
        reject(new Error('Export cancelled.'));
        return;
      }
      const elapsedSec =
        audioSource && audioCtx && audioCtx.state === 'running'
          ? Math.max(0, audioCtx.currentTime - audioStartCtxTime)
          : (performance.now() - startMs) / 1000;
      const t = Math.min(project.duration, elapsedSec);
      drawFrameAt(t);
      onProgress({
        progress: Math.min(1, t / project.duration),
        currentTime: t,
      });

      if (elapsedSec >= project.duration) {
        resolve();
      } else {
        requestAnimationFrame(tick);
      }
    };
    requestAnimationFrame(tick);
  }).finally(() => {
    if (recorder.state !== 'inactive') recorder.stop();
    if (audioSource) {
      try {
        audioSource.stop();
      } catch {
        // ignore
      }
    }
    if (audioCtx) audioCtx.close().catch(() => {});
  });

  return stoppedPromise;
}
