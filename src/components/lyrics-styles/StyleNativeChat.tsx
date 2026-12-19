import React from 'react';
import { LyricLine, LyricsConfig } from '../../types';

interface StyleProps {
  currentLine: LyricLine | null;
  currentTimeMs: number;
  config: LyricsConfig;
}

export const StyleNativeChat: React.FC<StyleProps> = ({ currentLine, currentTimeMs, config }) => {
  if (!currentLine) {
    return (
      <div className="flex items-center justify-center h-full text-slate-500 italic">
        Awaiting incoming message...
      </div>
    );
  }

  const words = currentLine.words || currentLine.text.split(' ').map((w, idx) => ({
    word: w,
    startTimeMs: currentLine.startTimeMs + idx * 400,
    endTimeMs: currentLine.startTimeMs + (idx + 1) * 400,
  }));

  const timeString = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="flex items-center justify-center h-full w-full px-6 select-none">
      <div className="w-full max-w-xl flex items-end gap-3">
        {/* Contact Avatar */}
        <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-indigo-500 to-pink-500 flex items-center justify-center text-white font-bold text-sm shadow-lg shrink-0">
          V
        </div>

        {/* Message Bubble */}
        <div className="flex-1 bg-slate-900/90 backdrop-blur-xl border border-slate-800/80 rounded-2xl rounded-bl-sm p-4 shadow-2xl">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2 font-medium">
            <span className="text-indigo-400 font-semibold">Vocalist</span>
            <span>{timeString}</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {words.map((w, idx) => {
              const isPassed = currentTimeMs >= w.endTimeMs;
              const isActive = currentTimeMs >= w.startTimeMs && currentTimeMs < w.endTimeMs;

              return (
                <span
                  key={idx}
                  className="transition-all duration-150 inline-block"
                  style={{
                    fontSize: `${config.fontSize * (isActive ? 1.15 : 1)}px`,
                    fontWeight: isActive ? 700 : config.fontWeight,
                    fontFamily: config.fontFamily,
                    color: isActive
                      ? config.highlightColor
                      : isPassed
                      ? config.textColor
                      : config.secondaryColor,
                    backgroundColor: isActive ? 'rgba(99, 102, 241, 0.2)' : 'transparent',
                    padding: isActive ? '1px 5px' : '0px',
                    borderRadius: '4px',
                    textShadow: isActive ? `0 0 20px ${config.highlightColor}` : 'none',
                  }}
                >
                  {w.word}
                </span>
              );
            })}
          </div>

          {/* Read Receipt */}
          <div className="flex items-center justify-end gap-1 mt-2 text-[10px] text-slate-500">
            <span>Delivered</span>
            <span className="text-sky-400">✓✓</span>
          </div>
        </div>
      </div>
    </div>
  );
};
