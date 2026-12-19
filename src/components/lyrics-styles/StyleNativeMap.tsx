import React from 'react';
import { LyricLine, LyricsConfig } from '../../types';

interface StyleProps {
  currentLine: LyricLine | null;
  currentTimeMs: number;
  config: LyricsConfig;
}

export const StyleNativeMap: React.FC<StyleProps> = ({ currentLine, currentTimeMs, config }) => {
  if (!currentLine) {
    return (
      <div className="flex items-center justify-center h-full text-slate-500 italic">
        Plotting route...
      </div>
    );
  }

  const words = currentLine.words || currentLine.text.split(' ').map((w, idx) => ({
    word: w,
    startTimeMs: currentLine.startTimeMs + idx * 400,
    endTimeMs: currentLine.startTimeMs + (idx + 1) * 400,
  }));

  return (
    <div className="flex items-center justify-center h-full w-full px-6 select-none font-sans">
      <div className="w-full max-w-xl bg-slate-900/90 backdrop-blur-xl border border-slate-800/80 rounded-2xl p-5 shadow-2xl relative overflow-hidden">
        {/* Subtle Map Grid lines in background */}
        <div className="absolute inset-0 opacity-10 pointer-events-none bg-[radial-gradient(#38bdf8_1px,transparent_1px)] [background-size:16px_16px]" />

        <div className="flex items-center gap-3 mb-4 relative z-10">
          <div className="w-9 h-9 rounded-full bg-blue-500/20 border border-blue-400/40 flex items-center justify-center text-blue-400 font-bold text-sm">
            ↗
          </div>
          <div>
            <div className="text-xs text-blue-400 font-semibold tracking-wide">In 200 feet, vocal ahead</div>
            <div className="text-white font-bold text-base">Rhythm Boulevard</div>
          </div>
          <div className="ml-auto flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-800/80 text-[11px] text-slate-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" /> GPS LOCKED
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1 relative z-10">
          {words.map((w, idx) => {
            const isPassed = currentTimeMs >= w.endTimeMs;
            const isActive = currentTimeMs >= w.startTimeMs && currentTimeMs < w.endTimeMs;

            return (
              <span
                key={idx}
                className="transition-all duration-150 inline-flex items-center gap-1"
                style={{
                  fontSize: `${config.fontSize * (isActive ? 1.15 : 1)}px`,
                  fontWeight: isActive ? 700 : config.fontWeight,
                  fontFamily: config.fontFamily,
                  color: isActive
                    ? '#38bdf8'
                    : isPassed
                    ? config.textColor
                    : config.secondaryColor,
                  backgroundColor: isActive ? 'rgba(56, 189, 248, 0.2)' : 'transparent',
                  padding: isActive ? '1px 6px' : '0px',
                  borderRadius: '4px',
                  textShadow: isActive ? '0 0 16px rgba(56, 189, 248, 0.8)' : 'none',
                }}
              >
                <span>{w.word}</span>
                {isActive && <span className="text-xs">📍</span>}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
};
