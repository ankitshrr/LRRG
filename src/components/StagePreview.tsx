import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Smartphone, Volume2, VolumeX } from 'lucide-react';
import { computeFrameState, type VideoProject } from '../engine/videoMath';

interface StagePreviewProps {
  project: VideoProject;
  currentTime: number;
  isPlaying: boolean;
  isMuted: boolean;
  playbackRate: number;
  onTogglePlay: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
  onChangeSpeed: (rate: number) => void;
}

export const StagePreview: React.FC<StagePreviewProps> = ({
  project,
  currentTime,
  isPlaying,
  isMuted,
  playbackRate,
  onTogglePlay,
  onRestart,
  onToggleMute,
  onChangeSpeed,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [stageHeight, setStageHeight] = useState(540);
  const [showSafeZones, setShowSafeZones] = useState(false);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const maxH = Math.max(260, rect.height - 16);
      const maxW = Math.max(150, rect.width - 16);
      const heightFromW = maxW * (1920 / 1080);
      setStageHeight(Math.min(maxH, heightFromW));
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const scale = stageHeight / 1920;
  const stageWidth = stageHeight * (1080 / 1920);

  const frame = computeFrameState(currentTime, project);
  const currentFrameNum = Math.round(currentTime * 60);
  const totalFrames = Math.round(project.duration * 60);
  const isPostDrop = currentTime >= project.drop;
  const isVsCode = project.stageTemplate !== 'floating-3d';
  const isGlass = project.stageTemplate === 'vscode-glass';
  const isTerminal = project.stageTemplate === 'vscode-terminal';
  const isTypewriter = project.cameraMode === 'typewriter';
  const caretPulse = isTypewriter ? 0.55 + 0.45 * Math.abs(Math.sin(currentTime * 7.5)) : 1;
  const anchorRow = isTerminal ? 2.5 : 3.5;
  const vsCodeScrollY = Math.min(0, (anchorRow - frame.scrollOffset) * project.lineHeight);
  const dynamicZoom = frame.zoom + frame.flash * 0.06;
  const dynamicPitch = 11 - (frame.zoom - 0.85) * 16;
  const panX = frame.panX;
  const panY = frame.panY;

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
    <div className="flex flex-col h-full min-h-0 bg-[#0B0E14]">
      {/* 9:16 Stage Frame */}
      <div
        ref={wrapperRef}
        className="flex-1 min-h-0 flex items-center justify-center p-4 overflow-hidden"
      >
        <div
          data-testid="stage-preview"
          data-stage-template={project.stageTemplate}
          data-backdrop-style={project.backdropStyle}
          data-theme-phase={isPostDrop ? 'dark' : 'light'}
          data-active-line={frame.activeLineIndex}
          style={{
            width: `${stageWidth}px`,
            height: `${stageHeight}px`,
          }}
          className="relative rounded-xl overflow-hidden border border-white/10 shadow-[0_24px_80px_rgba(0,0,0,0.65)] shrink-0"
        >
          <div
            style={{
              width: 1080,
              height: 1920,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
              backgroundColor: frame.backgroundColor,
              fontFamily: '"Fira Code", monospace',
              fontWeight: 500,
              fontVariantLigatures: 'contextual',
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
                perspective: 960,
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
                        ? 'rgba(13, 17, 36, 0.78)'
                        : 'rgba(30, 30, 30, 0.86)'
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
                      `translate3d(${panX.toFixed(1)}px, ${panY.toFixed(1)}px, 0)`,
                      `scale(${dynamicZoom.toFixed(3)})`,
                      `rotateX(${dynamicPitch.toFixed(2)}deg)`,
                      `rotateY(${frame.turn.toFixed(2)}deg)`,
                      `rotateZ(${frame.tilt.toFixed(2)}deg)`,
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
                            : 'rgba(255,255,255,0.08)'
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
                        backgroundColor: isGlass ? 'transparent' : frame.chromeBgColor,
                        borderRight: `1px solid ${frame.borderColor}66`,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        paddingTop: 28,
                        gap: 28,
                        color: frame.commentColor,
                        opacity: 0.75,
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
                          transform: `translateY(${vsCodeScrollY}px)`,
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
                              transform:
                                Math.abs(line.offsetY) > 0.1
                                  ? `translateY(${line.offsetY.toFixed(1)}px)`
                                  : 'none',
                              filter:
                                line.blurPx > 0.1
                                  ? `blur(${line.blurPx.toFixed(2)}px)`
                                  : 'none',
                              backgroundColor: line.isActive
                                ? 'rgba(255, 255, 255, 0.05)'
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
                            {line.tokens.map((tok, j) => {
                              const isLastTok =
                                isTypewriter &&
                                line.isActive &&
                                j === line.tokens.length - 1 &&
                                tok.text.length > 0;
                              const headText = isLastTok ? tok.text.slice(0, -1) : tok.text;
                              const tailChar = isLastTok ? tok.text.slice(-1) : '';
                              return (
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
                                  {headText}
                                  {tailChar && (
                                    <span
                                      style={{
                                        color: '#FFFFFF',
                                        textShadow: `0 0 14px ${frame.accentGlowColor}`,
                                      }}
                                    >
                                      {tailChar}
                                    </span>
                                  )}
                                </span>
                              );
                            })}
                            {line.isActive && (
                              <span
                                style={{
                                  width: isTypewriter ? 14 : 4,
                                  height: Math.round(project.fontSize * 1.2),
                                  borderRadius: isTypewriter ? 3 : 0,
                                  background: isTypewriter
                                    ? frame.accentGlowColor
                                    : frame.cursorColor,
                                  opacity: caretPulse,
                                  boxShadow: isTypewriter
                                    ? `0 0 14px ${frame.accentGlowColor}`
                                    : 'none',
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
                        backgroundColor: isPostDrop ? '#050814' : '#181818',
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
                            color: isPostDrop ? '#34D399' : '#4EC9B0',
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
                        Ln {Math.max(0, frame.activeLineIndex) + 1}, Col {frame.activeCol}
                      </span>
                      <span>UTF-8</span>
                      <span>Python 3.12</span>
                    </div>
                  </div>
                </div>
              ) : (
                /* Floating 3D Minimal (Enhanced clean floating plane — no VS Code window chrome) */
                <div
                  style={{
                    position: 'absolute',
                    left: 84,
                    top: 780,
                    width: 940,
                    transformOrigin: '420px 60px',
                    transform: [
                      `translate3d(${panX.toFixed(1)}px, ${panY.toFixed(1)}px, 0)`,
                      `scale(${dynamicZoom.toFixed(3)})`,
                      `rotateX(${(dynamicPitch + 2).toFixed(2)}deg)`,
                      `rotateY(${frame.turn.toFixed(2)}deg)`,
                      `rotateZ(${frame.tilt.toFixed(2)}deg)`,
                    ].join(' '),
                  }}
                >
                  <div
                    style={{
                      transform: `translateY(${-frame.scrollOffset * project.lineHeight}px)`,
                    }}
                  >
                    {/* Minimal Floating File Pill (top side, same minimal style, no VS Code chrome) */}
                    <div
                      style={{
                        position: 'absolute',
                        top: -96,
                        left: 0,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 12,
                        padding: '10px 20px',
                        borderRadius: 999,
                        backgroundColor: isPostDrop
                          ? 'rgba(255, 255, 255, 0.06)'
                          : 'rgba(15, 23, 42, 0.06)',
                        border: `1px solid ${
                          isPostDrop
                            ? `${frame.accentGlowColor}44`
                            : 'rgba(15, 23, 42, 0.12)'
                        }`,
                        boxShadow: isPostDrop
                          ? `0 8px 28px ${frame.radialGlowColor}44`
                          : '0 6px 20px rgba(15, 23, 42, 0.06)',
                        fontSize: 24,
                        letterSpacing: '0.02em',
                        color: isPostDrop ? frame.cursorColor : frame.commentColor,
                        whiteSpace: 'pre',
                      }}
                    >
                      <span
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: 99,
                          backgroundColor: isPostDrop
                            ? frame.accentGlowColor
                            : frame.statusBarColor,
                          boxShadow: isPostDrop
                            ? `0 0 12px ${frame.accentGlowColor}`
                            : 'none',
                          display: 'inline-block',
                        }}
                      />
                      <span>{project.fileName}</span>
                    </div>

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
                          transform:
                            Math.abs(line.offsetY) > 0.1
                              ? `translateY(${line.offsetY.toFixed(1)}px)`
                              : 'none',
                          filter:
                            line.blurPx > 0.1
                              ? `blur(${line.blurPx.toFixed(2)}px)`
                              : 'none',
                          backgroundColor: line.isActive
                            ? isPostDrop
                              ? 'rgba(255, 255, 255, 0.055)'
                              : 'rgba(15, 23, 42, 0.045)'
                            : 'transparent',
                          borderLeft: line.isActive
                            ? `4px solid ${isPostDrop ? frame.accentGlowColor : frame.statusBarColor}`
                            : '4px solid transparent',
                          borderRadius: 12,
                          paddingRight: 20,
                        }}
                      >
                        <span
                          style={{
                            width: 72,
                            fontSize: 23,
                            color: line.isActive
                              ? frame.cursorColor
                              : frame.commentColor,
                            opacity: line.isActive ? 0.9 : 0.5,
                            display: 'inline-block',
                            flexShrink: 0,
                            textAlign: 'right',
                            paddingRight: 22,
                          }}
                        >
                          {line.index + 1}
                        </span>
                        {line.tokens.map((tok, j) => {
                          const isLastTok =
                            isTypewriter &&
                            line.isActive &&
                            j === line.tokens.length - 1 &&
                            tok.text.length > 0;
                          const headText = isLastTok ? tok.text.slice(0, -1) : tok.text;
                          const tailChar = isLastTok ? tok.text.slice(-1) : '';
                          return (
                            <span
                              key={j}
                              style={{
                                color: tok.color,
                                textShadow:
                                  frame.dark > 0.01
                                    ? `0 0 ${(project.glowStrength * (line.isActive ? 1.25 : 0.85)) * frame.dark}px ${tok.color}`
                                    : 'none',
                              }}
                            >
                              {headText}
                              {tailChar && (
                                <span
                                  style={{
                                    color: '#FFFFFF',
                                    textShadow: `0 0 14px ${frame.accentGlowColor}`,
                                  }}
                                >
                                  {tailChar}
                                </span>
                              )}
                            </span>
                          );
                        })}
                        {line.isActive && (
                          <span
                            style={{
                              width: isTypewriter ? 14 : 4,
                              height: Math.round(project.fontSize * 1.18),
                              borderRadius: isTypewriter ? 3 : 2,
                              background: isTypewriter || isPostDrop
                                ? frame.accentGlowColor
                                : frame.cursorColor,
                              opacity: caretPulse,
                              boxShadow:
                                isTypewriter || isPostDrop
                                  ? `0 0 14px ${frame.accentGlowColor}`
                                  : 'none',
                              display: 'inline-block',
                              marginLeft: 3,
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

      {/* Transport Bar */}
      <div className="shrink-0 h-12 px-4 border-t border-white/[0.08] bg-[#111622] flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            title="Play / Pause (Space)"
            className="h-8 px-3 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            title="Restart from 0.0s"
            aria-label="Restart"
            className="h-8 w-8 rounded-md bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            title={isMuted ? 'Unmute audio' : 'Mute audio'}
            aria-label={isMuted ? 'Unmute' : 'Mute'}
            className="h-8 w-8 rounded-md bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
          >
            {isMuted ? (
              <VolumeX className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>

        <div className="font-mono text-xs tabular-nums text-slate-300 flex items-center gap-2 whitespace-nowrap">
          <span className="text-white font-medium">{currentTime.toFixed(2)}s</span>
          <span className="text-slate-600">/</span>
          <span className="text-slate-400">{project.duration.toFixed(2)}s</span>
          <span className="text-slate-600 hidden sm:inline">·</span>
          <span className="text-slate-400 hidden sm:inline">
            Frame {currentFrameNum}/{totalFrames}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center bg-white/[0.04] rounded-md p-0.5 border border-white/[0.06]">
            {[0.5, 1].map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => onChangeSpeed(rate)}
                className={`px-2 py-1 text-[11px] font-mono tabular-nums rounded transition-colors cursor-pointer whitespace-nowrap ${
                  playbackRate === rate
                    ? 'bg-white/15 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {rate}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowSafeZones((v) => !v)}
            aria-pressed={showSafeZones}
            title="Toggle phone UI safe-zone overlay"
            className={`h-8 px-2.5 rounded-md text-xs font-medium flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              showSafeZones
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                : 'bg-white/[0.04] border-white/[0.08] text-slate-400 hover:text-slate-200'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Safe Zone</span>
          </button>
        </div>
      </div>
    </div>
  );
};
