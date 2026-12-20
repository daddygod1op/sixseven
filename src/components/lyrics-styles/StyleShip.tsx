import React from 'react';
import { LyricLine, LyricsConfig } from '../../types';

interface StyleProps {
  prevLine?: LyricLine | null;
  currentLine: LyricLine | null;
  nextLine?: LyricLine | null;
  allLines?: LyricLine[];
  currentLineIndex?: number;
  isUnsynced?: boolean;
  isExpanded?: boolean;
  onSeekToTime?: (ms: number) => void;
  currentTimeMs: number;
  config: LyricsConfig;
}

export const StyleShip: React.FC<StyleProps> = ({
  prevLine,
  currentLine,
  nextLine,
  allLines,
  currentLineIndex = -1,
  isUnsynced = false,
  isExpanded = false,
  onSeekToTime,
  currentTimeMs,
  config,
}) => {
  // Interactive Scrollable Karaoke Mode (works for BOTH synced and unsynced songs when expanded/toggled)
  if (isExpanded && allLines && allLines.length > 0) {
    const blurAmount = config.wordBlur ?? 0.9;
    return (
      <div
        className="w-full h-full max-h-[68vh] overflow-y-auto px-8 py-10 space-y-6 select-none"
        style={{
          perspective: '1200px',
          maskImage: 'linear-gradient(to bottom, transparent 0%, black 12%, black 88%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, black 12%, black 88%, transparent 100%)',
        }}
      >
        {allLines.map((line, idx) => {
          const isCurrent = idx === currentLineIndex;
          return (
            <div
              key={idx}
              onClick={(e) => {
                if (!isUnsynced && onSeekToTime && e.detail === 1) {
                  onSeekToTime(line.startTimeMs);
                }
              }}
              className={`text-center max-w-5xl mx-auto transition-all duration-300 ${
                !isUnsynced && onSeekToTime ? 'cursor-pointer hover:opacity-100 hover:scale-[1.03]' : ''
              }`}
              style={{
                fontSize: `clamp(20px, 5.2vw, ${config.fontSize}px)`,
                fontWeight: 700,
                fontFamily: config.fontFamily,
                lineHeight: 1.25,
                color: isCurrent ? config.highlightColor : idx < currentLineIndex ? '#ffffff' : config.textColor,
                opacity: isCurrent ? 1 : idx < currentLineIndex ? 0.82 : 0.45,
                filter:
                  isCurrent || blurAmount === 0
                    ? 'blur(0px)'
                    : `blur(${(blurAmount * 0.55).toFixed(2)}px)`,
                transform: isCurrent
                  ? 'rotateX(10deg) rotateY(-5deg) scale(1.06)'
                  : 'rotateX(10deg) rotateY(-5deg)',
                textShadow: isCurrent ? `0 0 20px ${config.highlightColor}66` : 'none',
              }}
            >
              {line.text}
            </div>
          );
        })}
      </div>
    );
  }
  if (!currentLine) {
    return (
      <div className="flex items-center justify-center h-full text-white/40 text-sm tracking-widest uppercase">
        Waiting for vocals...
      </div>
    );
  }

  const rawWords = currentLine.text.split(/\s+/).filter(Boolean);
  const lineDuration = Math.max(400, currentLine.endTimeMs - currentLine.startTimeMs);

  const words = (() => {
    if (currentLine.words && currentLine.words.length > 0) {
      return currentLine.words;
    }
    const weights = rawWords.map((w) => Math.max(2, w.replace(/[^a-zA-Z0-9\u0900-\u0D7F]/g, '').length || w.length));
    const totalWeight = weights.reduce((sum, w) => sum + w, 0) || 1;
    let cursor = currentLine.startTimeMs;
    return rawWords.map((w, idx) => {
      const slice = (weights[idx] / totalWeight) * lineDuration;
      const start = cursor;
      const end = idx === rawWords.length - 1 ? currentLine.endTimeMs : cursor + slice;
      cursor = end;
      return {
        word: w,
        startTimeMs: start,
        endTimeMs: end,
      };
    });
  })();

  const isCompactHeight = typeof window !== 'undefined' && window.innerHeight < 580;
  const sideCount = isCompactHeight ? 1 : 2;

  const isIntro = currentLine.text === '♪';
  const prevLines =
    !isIntro && allLines && currentLineIndex > 0
      ? allLines.slice(Math.max(0, currentLineIndex - sideCount), currentLineIndex)
      : !isIntro && prevLine && prevLine.text !== currentLine.text
      ? [prevLine]
      : [];

  const nextLines =
    isIntro && allLines && allLines.length > 0
      ? allLines.slice(0, sideCount)
      : !isIntro && allLines && currentLineIndex >= 0
      ? allLines.slice(currentLineIndex + 1, currentLineIndex + 1 + sideCount)
      : !isIntro && nextLine && nextLine.text !== currentLine.text
      ? [nextLine]
      : [];

  const responsiveFontSize = `clamp(24px, min(6.2vw, 7.6dvh), ${config.fontSize}px)`;

  const blurAmount = config.wordBlur ?? 0.9;
  const passedBlur = blurAmount > 0 ? `${(blurAmount * 0.55).toFixed(2)}px` : '0px';
  const futureBlur = blurAmount > 0 ? `${blurAmount.toFixed(2)}px` : '0px';

  return (
    <div
      className="relative flex flex-col items-center justify-center w-full h-full overflow-hidden select-none gap-2.5 sm:gap-5 py-2 sm:py-6"
      style={{
        perspective: '1200px',
        maskImage:
          prevLines.length > 0 || nextLines.length > 0
            ? 'linear-gradient(to bottom, transparent 0%, black 6%, black 94%, transparent 100%)'
            : undefined,
        WebkitMaskImage:
          prevLines.length > 0 || nextLines.length > 0
            ? 'linear-gradient(to bottom, transparent 0%, black 6%, black 94%, transparent 100%)'
            : undefined,
      }}
    >
      {/* Previous Lines Above (Same Width & Font Size, Softly Dimmed) */}
      {prevLines.map((line, idx) => (
        <div
          key={`prev-${idx}`}
          className="text-center max-w-5xl px-6 pointer-events-none transition-all duration-500"
          style={{
            fontSize: `${config.fontSize}px`,
            fontWeight: 700,
            fontFamily: config.fontFamily,
            lineHeight: 1.25,
            color: '#ffffff',
            opacity: idx === prevLines.length - 1 ? 0.28 : 0.14,
            filter: `blur(${futureBlur})`,
            transform: 'rotateX(10deg) rotateY(-5deg) translateZ(-25px) scale(0.95)',
          }}
        >
          {line.text}
        </div>
      ))}

      {/* Active Synchronized Line */}
      <div
        key={`active-line-${currentLineIndex}`}
        className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3 max-w-5xl px-6"
        style={{
          transform: 'rotateX(10deg) rotateY(-5deg) translateZ(20px)',
          transformStyle: 'preserve-3d',
        }}
      >
        {words.map((w, index) => {
          const isPassed = currentTimeMs >= w.endTimeMs;
          const isActive = currentTimeMs >= w.startTimeMs && currentTimeMs < w.endTimeMs;

          return (
            <span
              key={`${currentLineIndex}-${index}`}
              className="inline-block will-change-transform"
              style={{
                fontSize: `clamp(20px, 5.2vw, ${config.fontSize}px)`,
                fontWeight: 700,
                fontFamily: config.fontFamily,
                lineHeight: 1.25,
                color: isActive
                  ? config.highlightColor
                  : isPassed
                  ? '#ffffff'
                  : config.textColor,
                opacity: isActive ? 1 : isPassed ? 0.9 : 0.38,
                filter: isActive ? 'blur(0px)' : isPassed ? `blur(${passedBlur})` : `blur(${futureBlur})`,
                transform: isActive
                  ? 'translateZ(50px) scale(1.16)'
                  : isPassed
                  ? 'translateZ(0px) scale(1)'
                  : 'translateZ(-20px) scale(0.95)',
                transition:
                  'transform 140ms cubic-bezier(0.22, 1, 0.36, 1), opacity 130ms ease, filter 140ms ease, color 130ms ease, text-shadow 140ms ease',
                textShadow: isActive
                  ? `0 0 20px ${config.highlightColor}66`
                  : 'none',
              }}
            >
              {w.word}
            </span>
          );
        })}
      </div>

      {/* Upcoming Lines Below (Same Width & Font Size, Softly Dimmed) */}
      {isIntro && nextLines.length > 0 && (
        <div className="text-[11px] uppercase tracking-[0.22em] text-white/45 font-mono">
          Instrumental Intro • Vocals Up Next
        </div>
      )}
      {nextLines.map((line, idx) => (
        <div
          key={`next-${idx}`}
          onClick={() => !isUnsynced && onSeekToTime?.(line.startTimeMs)}
          className={`text-center max-w-5xl px-6 transition-all duration-500 ${
            !isUnsynced && onSeekToTime ? 'cursor-pointer hover:opacity-75' : 'pointer-events-none'
          }`}
          style={{
            fontSize: responsiveFontSize,
            fontWeight: 700,
            fontFamily: config.fontFamily,
            lineHeight: 1.25,
            color: config.textColor,
            opacity: isIntro ? (idx === 0 ? 0.55 : 0.3) : idx === 0 ? 0.28 : 0.14,
            filter: isIntro ? 'blur(0px)' : `blur(${futureBlur})`,
            transform: 'rotateX(10deg) rotateY(-5deg) translateZ(-25px) scale(0.95)',
          }}
        >
          {line.text}
        </div>
      ))}
    </div>
  );
};
