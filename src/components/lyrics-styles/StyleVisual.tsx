import React from 'react';
import { LyricLine, LyricsConfig } from '../../types';
import { getLyricIcon } from '../../utils/lyricIcons';

interface StyleProps {
  currentLine: LyricLine | null;
  currentTimeMs: number;
  config: LyricsConfig;
}

export const StyleVisual: React.FC<StyleProps> = ({ currentLine, currentTimeMs, config }) => {
  if (!currentLine) {
    return (
      <div className="flex items-center justify-center h-full text-slate-500 italic">
        Waiting for vocals...
      </div>
    );
  }

  const words = currentLine.words || currentLine.text.split(' ').map((w, idx) => ({
    word: w,
    startTimeMs: currentLine.startTimeMs + idx * 400,
    endTimeMs: currentLine.startTimeMs + (idx + 1) * 400,
  }));

  return (
    <div className="flex items-center justify-center h-full w-full px-8 text-center select-none">
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-3 max-w-4xl">
        {words.map((w, index) => {
          const isPassed = currentTimeMs >= w.endTimeMs;
          const isActive = currentTimeMs >= w.startTimeMs && currentTimeMs < w.endTimeMs;
          const icon = getLyricIcon(w.word);

          return (
            <span
              key={index}
              className="inline-flex items-center gap-1.5 transition-all duration-300"
              style={{
                fontSize: `${config.fontSize * (isActive ? 1.18 : 1)}px`,
                fontWeight: isActive ? 800 : config.fontWeight,
                fontFamily: config.fontFamily,
                color: isActive
                  ? config.highlightColor
                  : isPassed
                  ? config.textColor
                  : config.secondaryColor,
                opacity: isActive ? 1 : isPassed ? 0.75 : 0.3,
                transform: isActive ? 'scale(1.1) translateY(-2px)' : 'scale(1)',
                textShadow: isActive
                  ? `0 0 30px ${config.highlightColor}, 0 0 10px ${config.highlightColor}`
                  : 'none',
              }}
            >
              <span>{w.word}</span>
              {icon && (
                <span
                  className="text-lg transition-transform duration-300"
                  style={{
                    transform: isActive ? 'scale(1.4) rotate(10deg)' : 'scale(1)',
                    filter: isActive ? 'drop-shadow(0 0 8px rgba(255,255,255,0.8))' : 'none',
                  }}
                >
                  {icon}
                </span>
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
};
