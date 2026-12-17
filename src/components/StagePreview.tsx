import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Smartphone } from 'lucide-react';
import { computeFrameState, type VideoProject } from '../engine/videoMath';

interface StagePreviewProps {
  project: VideoProject;
  currentTime: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onRestart: () => void;
}

export const StagePreview: React.FC<StagePreviewProps> = ({
  project,
  currentTime,
  isPlaying,
  onTogglePlay,
  onSeek,
  onRestart,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.32);
  const [showSafeZones, setShowSafeZones] = useState(false);

  useEffect(() => {
    const updateScale = () => {
      if (!containerRef.current) return;
      const width = containerRef.current.clientWidth;
      if (width > 0) {
        setScale(width / 1080);
      }
    };
    updateScale();
    const observer = new ResizeObserver(updateScale);
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  const frame = computeFrameState(currentTime, project);
  const currentFrameNum = Math.round(currentTime * 60);
  const totalFrames = Math.round(project.duration * 60);
  const isPostDrop = currentTime >= project.drop;
  const isVsCode = project.stageTemplate !== 'floating-3d';
  const isGlass = project.stageTemplate === 'vscode-glass';
  const isTerminal = project.stageTemplate === 'vscode-terminal';

  // Subtle deterministic equalizer bars when in terminal split mode
  const eqBars = [0, 1, 2, 3, 4, 5, 6, 7].map((idx) => {
    const speed = isPostDrop ? 11 : 4.5;
    const base = isPostDrop ? 0.48 : 0.16;
    const amp = isPostDrop ? 0.48 : 0.18;
    return Math.min(1, Math.max(0.12, base + amp * Math.abs(Math.sin(currentTime * speed + idx * 0.9))));
  });

  // Backdrop layers
  const renderBackdrop = () => {
    const { backdropStyle } = project;
    if (backdropStyle === 'aurora-mesh') {
      return (
        <>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: isPostDrop
                ? `radial-gradient(circle at 22% 24%, ${frame.radialGlowColor} 0%, transparent 55%), radial-gradient(circle at 82% 76%, ${frame.accentGlowColor}33 0%, transparent 55%)`
                : `radial-gradient(circle at 20% 20%, #93C5FD88 0%, transparent 55%), radial-gradient(circle at 80% 80%, #C4B5FD88 0%, transparent 55%)`,
              transition: 'opacity 150ms ease',
              pointerEvents: 'none',
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              opacity: frame.dark * 0.95,
              background: `radial-gradient(circle at 50% 48%, ${frame.radialGlowColor} 0%, transparent 64%)`,
              pointerEvents: 'none',
            }}
          />
        </>
      );
    }

    if (backdropStyle === 'studio-grid') {
      const dotColor = isPostDrop ? 'rgba(148, 163, 184, 0.22)' : 'rgba(15, 23, 42, 0.12)';
      return (
        <>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage: `radial-gradient(${dotColor} 2.5px, transparent 2.5px)`,
              backgroundSize: '36px 36px',
              pointerEvents: 'none',
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              opacity: frame.dark,
              background: `radial-gradient(circle at 50% 48%, ${frame.radialGlowColor}BB 0%, transparent 65%)`,
              pointerEvents: 'none',
            }}
          />
        </>
      );
    }

    if (backdropStyle === 'cyber-horizon') {
      const gridLine = isPostDrop ? `${frame.accentGlowColor}44` : 'rgba(30, 58, 138, 0.14)';
      return (
        <>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage: `linear-gradient(${gridLine} 2px, transparent 2px), linear-gradient(90deg, ${gridLine} 2px, transparent 2px)`,
              backgroundSize: '72px 72px',
              transform: 'perspective(600px) rotateX(38deg) translateY(320px)',
              transformOrigin: 'center bottom',
              pointerEvents: 'none',
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              opacity: frame.dark,
              background: `radial-gradient(circle at 50% 42%, ${frame.radialGlowColor}CC 0%, transparent 60%)`,
              pointerEvents: 'none',
            }}
          />
        </>
      );
    }

    // clean-solid
    return (
      <div
        style={{
          position: 'absolute',
          inset: 0,
          opacity: frame.dark,
          background: `radial-gradient(circle at 50% 50%, ${frame.radialGlowColor} 0%, transparent 60%)`,
          pointerEvents: 'none',
        }}
      />
    );
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#0B2A5B]">9:16 Live Stage</h2>
          <p className="text-xs text-slate-500 tabular-nums mt-0.5">
            1080 × 1920 · 60 fps · {isPostDrop ? 'Dark Phase' : 'Light Phase'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowSafeZones((v) => !v)}
          aria-pressed={showSafeZones}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            showSafeZones
              ? 'bg-blue-50 border-blue-200 text-[#0B2A5B]'
              : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Phone Safe Zones</span>
        </button>
      </div>

      {/* 9:16 Stage Frame */}
      <div className="flex justify-center">
        <div
          ref={containerRef}
          data-testid="stage-preview"
          data-stage-template={project.stageTemplate}
          data-backdrop-style={project.backdropStyle}
          data-theme-phase={isPostDrop ? 'dark' : 'light'}
          data-active-line={frame.activeLineIndex}
          className="relative w-full max-w-[340px] aspect-[9/16] rounded-xl overflow-hidden border border-slate-300 shadow-sm bg-[#DCE6F7]"
        >
          <div
            style={{
              width: 1080,
              height: 1920,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
              backgroundColor: frame.backgroundColor,
              fontFamily: '"JetBrains Mono", monospace',
              fontWeight: 500,
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            {renderBackdrop()}

            {/* 3D Perspective Container */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                perspective: 1200,
              }}
            >
              {isVsCode ? (
                <div
                  style={{
                    position: 'absolute',
                    left: 96,
                    top: 360,
                    width: 888,
                    height: 1140,
                    borderRadius: 28,
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    backgroundColor: isGlass
                      ? isPostDrop
                        ? 'rgba(13, 17, 36, 0.72)'
                        : 'rgba(255, 255, 255, 0.78)'
                      : frame.editorBgColor,
                    backdropFilter: isGlass ? 'blur(26px)' : 'none',
                    border: `2px solid ${
                      isPostDrop ? `${frame.accentGlowColor}55` : frame.borderColor
                    }`,
                    boxShadow: isPostDrop
                      ? `0 44px 110px rgba(0,0,0,0.65), 0 0 60px ${frame.radialGlowColor}66`
                      : '0 32px 80px rgba(15, 23, 42, 0.16)',
                    transformOrigin: '444px 570px',
                    transform: [
                      `scale(${(0.88 + (frame.zoom - 1) * 0.62).toFixed(3)})`,
                      'rotateX(8deg)',
                      `rotateY(${frame.turn}deg)`,
                      `rotateZ(${frame.tilt}deg)`,
                    ].join(' '),
                  }}
                >
                  {/* VS Code Title Bar + Traffic Lights */}
                  <div
                    style={{
                      height: 70,
                      padding: '0 26px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: isGlass ? 'transparent' : frame.chromeBgColor,
                      borderBottom: `1px solid ${frame.borderColor}`,
                      flexShrink: 0,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span
                        style={{
                          width: 18,
                          height: 18,
                          borderRadius: 99,
                          backgroundColor: '#FF5F56',
                          display: 'inline-block',
                        }}
                      />
                      <span
                        style={{
                          width: 18,
                          height: 18,
                          borderRadius: 99,
                          backgroundColor: '#FFBD2E',
                          display: 'inline-block',
                        }}
                      />
                      <span
                        style={{
                          width: 18,
                          height: 18,
                          borderRadius: 99,
                          backgroundColor: '#27C93F',
                          display: 'inline-block',
                        }}
                      />
                    </div>
                    <div
                      style={{
                        fontSize: 21,
                        color: frame.commentColor,
                        letterSpacing: '0.01em',
                      }}
                    >
                      {project.fileName} — Visual Studio Code
                    </div>
                    <div style={{ width: 66 }} />
                  </div>

                  {/* VS Code Tab Bar */}
                  <div
                    style={{
                      height: 62,
                      display: 'flex',
                      alignItems: 'stretch',
                      backgroundColor: isGlass ? 'transparent' : frame.chromeBgColor,
                      borderBottom: `1px solid ${frame.borderColor}`,
                      flexShrink: 0,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        padding: '0 26px',
                        backgroundColor: isGlass
                          ? isPostDrop
                            ? 'rgba(255,255,255,0.06)'
                            : 'rgba(255,255,255,0.65)'
                          : frame.editorBgColor,
                        borderTop: `3px solid ${frame.statusBarColor}`,
                        borderRight: `1px solid ${frame.borderColor}`,
                        color: frame.cursorColor,
                        fontSize: 22,
                      }}
                    >
                      <span
                        style={{
                          color: isPostDrop ? '#38BDF8' : '#0284C7',
                          fontWeight: 700,
                          fontSize: 18,
                        }}
                      >
                        PY
                      </span>
                      <span>{project.fileName}</span>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        padding: '0 24px',
                        color: frame.commentColor,
                        fontSize: 20,
                        opacity: 0.65,
                      }}
                    >
                      beat_sync.py
                    </div>
                  </div>

                  {/* Breadcrumb Bar */}
                  <div
                    style={{
                      height: 44,
                      padding: '0 26px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      fontSize: 18,
                      color: frame.commentColor,
                      borderBottom: `1px solid ${frame.borderColor}44`,
                      flexShrink: 0,
                    }}
                  >
                    <span>src</span>
                    <span>›</span>
                    <span>tracks</span>
                    <span>›</span>
                    <span style={{ color: frame.cursorColor }}>{project.fileName}</span>
                  </div>

                  {/* Editor Body (Activity Rail + Scrolling Code Canvas) */}
                  <div
                    style={{
                      flex: 1,
                      display: 'flex',
                      position: 'relative',
                      overflow: 'hidden',
                    }}
                  >
                    {/* Subtle Left Activity Strip */}
                    <div
                      style={{
                        width: 58,
                        borderRight: `1px solid ${frame.borderColor}66`,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        paddingTop: 28,
                        gap: 28,
                        color: frame.commentColor,
                        opacity: 0.45,
                        fontSize: 22,
                        flexShrink: 0,
                      }}
                    >
                      <span>▤</span>
                      <span>⌕</span>
                      <span>⎇</span>
                    </div>

                    {/* Code Viewport */}
                    <div
                      style={{
                        flex: 1,
                        position: 'relative',
                        padding: '44px 36px',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          position: 'relative',
                          transform: `translateY(${Math.max(-project.lineHeight * 3, (1.5 - frame.scrollOffset) * project.lineHeight * 0.45)}px)`,
                        }}
                      >
                        {frame.visibleLines.map((line) => (
                          <div
                            key={line.id}
                            style={{
                              position: 'absolute',
                              top: line.index * project.lineHeight,
                              left: 0,
                              right: 0,
                              height: project.lineHeight,
                              display: 'flex',
                              alignItems: 'center',
                              whiteSpace: 'pre',
                              fontSize: project.fontSize,
                              opacity: line.opacity,
                              filter:
                                line.blurPx > 0.1
                                  ? `blur(${line.blurPx.toFixed(2)}px)`
                                  : 'none',
                              backgroundColor: line.isActive
                                ? isPostDrop
                                  ? 'rgba(255, 255, 255, 0.045)'
                                  : 'rgba(15, 23, 42, 0.04)'
                                : 'transparent',
                              borderRadius: 10,
                              paddingRight: 16,
                            }}
                          >
                            <span
                              style={{
                                width: 68,
                                fontSize: 24,
                                color: line.isActive
                                  ? frame.cursorColor
                                  : frame.commentColor,
                                opacity: line.isActive ? 0.9 : 0.6,
                                display: 'inline-block',
                                flexShrink: 0,
                                textAlign: 'right',
                                paddingRight: 22,
                              }}
                            >
                              {line.index + 1}
                            </span>
                            {line.tokens.map((tok, j) => (
                              <span
                                key={j}
                                style={{
                                  color: tok.color,
                                  textShadow:
                                    frame.dark > 0.01
                                      ? `0 0 ${project.glowStrength * frame.dark}px ${tok.color}`
                                      : 'none',
                                }}
                              >
                                {tok.text}
                              </span>
                            ))}
                            {line.isActive && (
                              <span
                                style={{
                                  width: 4,
                                  height: Math.round(project.fontSize * 1.2),
                                  background: frame.cursorColor,
                                  display: 'inline-block',
                                  marginLeft: 3,
                                }}
                              />
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Integrated Terminal Drawer (VS Code + Terminal Template) */}
                  {isTerminal && (
                    <div
                      style={{
                        height: 220,
                        borderTop: `1px solid ${frame.borderColor}`,
                        backgroundColor: isPostDrop ? '#050814' : '#F8FAFC',
                        padding: '18px 28px',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        flexShrink: 0,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          fontSize: 19,
                          color: frame.commentColor,
                        }}
                      >
                        <div style={{ display: 'flex', gap: 22 }}>
                          <span style={{ color: frame.cursorColor, fontWeight: 600 }}>
                            TERMINAL
                          </span>
                          <span>OUTPUT</span>
                          <span>DEBUG CONSOLE</span>
                        </div>
                        <span style={{ fontSize: 18 }}>python3 {project.fileName}</span>
                      </div>

                      <div style={{ fontSize: 22, lineHeight: 1.5 }}>
                        <div style={{ color: frame.commentColor }}>
                          $ python3 {project.fileName} --sync
                        </div>
                        <div
                          style={{
                            color: isPostDrop ? '#34D399' : '#0284C7',
                            fontWeight: 600,
                          }}
                        >
                          {isPostDrop
                            ? `[${currentTime.toFixed(1)}s] BASS DROP ACTIVE — dark glow locked`
                            : `[${currentTime.toFixed(1)}s] Listening... drop queued at ${project.drop.toFixed(1)}s`}
                        </div>
                      </div>

                      {/* Mini audio equalizer */}
                      <div
                        style={{
                          height: 36,
                          display: 'flex',
                          alignItems: 'flex-end',
                          gap: 8,
                        }}
                      >
                        {eqBars.map((val, idx) => (
                          <div
                            key={idx}
                            style={{
                              flex: 1,
                              height: `${Math.round(val * 100)}%`,
                              borderRadius: 4,
                              backgroundColor: isPostDrop
                                ? frame.accentGlowColor
                                : frame.statusBarColor,
                              opacity: isPostDrop ? 0.9 : 0.55,
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* VS Code Bottom Status Bar */}
                  <div
                    style={{
                      height: 46,
                      padding: '0 22px',
                      backgroundColor: frame.statusBarColor,
                      color: '#FFFFFF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: 17,
                      flexShrink: 0,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <span>main*</span>
                      <span>{isPostDrop ? '0 Errors · Drop' : '0 Errors'}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <span>
                        Ln {frame.activeLineIndex + 1}, Col {frame.activeCol}
                      </span>
                      <span>UTF-8</span>
                      <span>Python 3.12</span>
                    </div>
                  </div>
                </div>
              ) : (
                /* Floating 3D Minimal (Original Guide Template) */
                <div
                  style={{
                    position: 'absolute',
                    left: 90,
                    top: 900,
                    width: 1400,
                    transformOrigin: '360px 42px',
                    transform: [
                      `scale(${frame.zoom})`,
                      'rotateX(10deg)',
                      `rotateY(${frame.turn}deg)`,
                      `rotateZ(${frame.tilt}deg)`,
                    ].join(' '),
                  }}
                >
                  <div
                    style={{
                      transform: `translateY(${-frame.scrollOffset * project.lineHeight}px)`,
                    }}
                  >
                    <div
                      style={{
                        position: 'absolute',
                        top: -90,
                        fontSize: 28,
                        color: frame.commentColor,
                        whiteSpace: 'pre',
                      }}
                    >
                      {project.fileName}
                    </div>

                    {frame.visibleLines.map((line) => (
                      <div
                        key={line.id}
                        style={{
                          position: 'absolute',
                          top: line.index * project.lineHeight,
                          left: 0,
                          height: project.lineHeight,
                          display: 'flex',
                          alignItems: 'center',
                          whiteSpace: 'pre',
                          fontSize: project.fontSize,
                          opacity: line.opacity,
                          filter:
                            line.blurPx > 0.1
                              ? `blur(${line.blurPx.toFixed(2)}px)`
                              : 'none',
                        }}
                      >
                        <span
                          style={{
                            width: 80,
                            fontSize: 24,
                            color: frame.commentColor,
                            display: 'inline-block',
                            flexShrink: 0,
                          }}
                        >
                          {line.index + 1}
                        </span>
                        {line.tokens.map((tok, j) => (
                          <span
                            key={j}
                            style={{
                              color: tok.color,
                              textShadow:
                                frame.dark > 0.01
                                  ? `0 0 ${project.glowStrength * frame.dark}px ${tok.color}`
                                  : 'none',
                            }}
                          >
                            {tok.text}
                          </span>
                        ))}
                        {line.isActive && (
                          <span
                            style={{
                              width: 4,
                              height: 50,
                              background: frame.cursorColor,
                              display: 'inline-block',
                              marginLeft: 2,
                            }}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Bass Drop Flash */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                backgroundColor: frame.flashColor,
                opacity: frame.flash * 0.55,
                pointerEvents: 'none',
              }}
            />

            {/* Optional TikTok/Reels Phone Safe Zone Overlay */}
            {showSafeZones && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  pointerEvents: 'none',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    right: 24,
                    bottom: 340,
                    width: 140,
                    height: 560,
                    border: '3px dashed rgba(239, 68, 68, 0.75)',
                    backgroundColor: 'rgba(239, 68, 68, 0.12)',
                    borderRadius: 20,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#EF4444',
                    fontSize: 22,
                    fontWeight: 600,
                    textAlign: 'center',
                    padding: 12,
                  }}
                >
                  APP BUTTONS
                </div>
                <div
                  style={{
                    position: 'absolute',
                    left: 24,
                    right: 24,
                    bottom: 24,
                    height: 290,
                    border: '3px dashed rgba(239, 68, 68, 0.75)',
                    backgroundColor: 'rgba(239, 68, 68, 0.12)',
                    borderRadius: 20,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#EF4444',
                    fontSize: 24,
                    fontWeight: 600,
                  }}
                >
                  CAPTION & AUDIO SAFE ZONE
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Transport Controls */}
      <div className="flex flex-col gap-2.5 pt-1">
        <div className="relative flex items-center">
          <input
            type="range"
            aria-label="Timeline position in seconds"
            min={0}
            max={project.duration}
            step={0.05}
            value={currentTime}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="w-full accent-[#0062E6] cursor-pointer h-2 bg-slate-200 rounded-lg"
          />
          <div
            aria-hidden="true"
            title={`Drop: ${project.drop}s`}
            style={{
              left: `${Math.min(100, Math.max(0, (project.drop / project.duration) * 100))}%`,
            }}
            className="absolute -top-1.5 w-0.5 h-5 bg-amber-500 pointer-events-none"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onTogglePlay}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B2A5B] hover:bg-[#133C7E] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Play</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onRestart}
              aria-label="Restart"
              className="inline-flex items-center justify-center p-2 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="text-xs text-slate-600 tabular-nums text-right">
            <span className="font-semibold text-slate-900">{currentTime.toFixed(2)}s</span>
            {' / '}
            <span>{project.duration.toFixed(1)}s</span>
            <span className="hidden sm:inline text-slate-400">
              {' '}
              · f{currentFrameNum}/{totalFrames}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
