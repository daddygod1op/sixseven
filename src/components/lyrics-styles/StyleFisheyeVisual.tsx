import React from 'react';
import { LyricLine, LyricsConfig } from '../../types';
import { getLyricIcon } from '../../utils/lyricIcons';

interface StyleProps {
  currentLine: LyricLine | null;
  currentTimeMs: number;
  config: LyricsConfig;
}

export const StyleFisheyeVisual: React.FC<StyleProps> = ({ currentLine, currentTimeMs, config }) => {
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

  let activeIndex = words.findIndex(
    (w) => currentTimeMs >= w.startTimeMs && currentTimeMs < w.endTimeMs
  );
  if (activeIndex === -1) {
    if (currentTimeMs >= currentLine.endTimeMs) activeIndex = words.length - 1;
    else activeIndex = 0;
  }

  return (
    <div className="flex flex-col items-center justify-center h-full w-full px-6 select-none">
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 max-w-4xl">
        {words.map((w, index) => {
          const dist = Math.abs(index - activeIndex);
          const scale = Math.max(0.75, 1.45 - dist * 0.22);
          const isActive = index === activeIndex;
          const icon = getLyricIcon(w.word);

          return (
            <span
              key={index}
              className="inline-flex items-center gap-1.5 transition-all duration-200 ease-out origin-center"
              style={{
                fontSize: `${config.fontSize * scale}px`,
                fontWeight: isActive ? 800 : Math.max(400, 700 - dist * 100),
                fontFamily: config.fontFamily,
                color: isActive ? config.highlightColor : config.textColor,
                opacity: Math.max(0.25, 1 - dist * 0.2),
                filter: dist > 2 ? `blur(${dist * 0.8}px)` : 'none',
                textShadow: isActive ? `0 0 25px ${config.highlightColor}` : 'none',
              }}
            >
              <span>{w.word}</span>
              {icon && (
                <span
                  style={{
                    fontSize: `${config.fontSize * 0.7 * scale}px`,
                    transform: isActive ? 'scale(1.3)' : 'scale(1)',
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
