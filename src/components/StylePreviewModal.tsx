import React, { useEffect, useState } from 'react';
import { LyricsConfig, LyricsStyle } from '../types';
import { SAMPLE_TRACKS } from '../services/lyricsService';
import { LyricsRenderer } from './LyricsRenderer';
import { db } from '../services/db';

interface StylePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: LyricsConfig;
  onSelectStyle: (style: LyricsStyle) => void;
}

const STYLES_LIST: { id: LyricsStyle; name: string; category: string; description: string }[] = [
  { id: 'ship', name: 'Ship', category: 'Kinetic Typography', description: 'Words drift into 3D perspective space' },
  { id: 'fisheye', name: 'Fisheye', category: 'Kinetic Typography', description: 'Optical lens magnification on active word' },
  { id: 'visual', name: 'Visual', category: 'Kinetic Typography', description: 'Centered lyrics with semantic lyric icons' },
  { id: 'fisheye_visual', name: 'Fisheye Visual', category: 'Kinetic Typography', description: 'Fisheye lens with contextual badges' },
  { id: 'codestyle', name: 'Codestyle', category: 'Motion Scenes', description: 'Developer IDE with syntax tokens & cursor' },
  { id: 'codestyle_visual', name: 'Codestyle Visual', category: 'Motion Scenes', description: 'Code editor with inline visual tags' },
  { id: 'branches', name: 'Branches', category: 'Motion Scenes', description: 'Circuit path line lighting up word nodes' },
  { id: 'web', name: 'Web', category: 'Motion Scenes', description: 'Geometric radial web pulsing with rhythm' },
  { id: 'constellation', name: 'Constellation', category: 'Motion Scenes', description: 'Celestial stars connected into constellations' },
  { id: 'native_chat', name: 'Native Design (Chat)', category: 'Native Design', description: 'Modern messenger bubbles with read receipts' },
  { id: 'native_money', name: 'Native Design (Money)', category: 'Native Design', description: 'Fintech transaction ledger & currency cards' },
  { id: 'native_map', name: 'Native Design (Map)', category: 'Native Design', description: 'Navigation map journey with location pins' },
  { id: 'native_notifications', name: 'Native Design (Alerts)', category: 'Native Design', description: 'Frosted glass notification cards' },
];

export const StylePreviewModal: React.FC<StylePreviewModalProps> = ({
  isOpen,
  onClose,
  config,
  onSelectStyle,
}) => {
  const [favorites, setFavorites] = useState<string[]>(db.getFavoriteStyles());
  const [previewStyle, setPreviewStyle] = useState<LyricsStyle>(config.style);
  const [sampleTimeMs, setSampleTimeMs] = useState(2500);

  // Auto-play sample lyrics in preview window
  useEffect(() => {
    if (!isOpen) return;
    const interval = setInterval(() => {
      setSampleTimeMs((t) => (t > 15000 ? 1000 : t + 250));
    }, 250);
    return () => clearInterval(interval);
  }, [isOpen]);

  if (!isOpen) return null;

  const sampleLyrics = SAMPLE_TRACKS.sample_synthwave.lyrics;
  const currentLine = sampleLyrics.lines.find(
    (l) => sampleTimeMs >= l.startTimeMs && sampleTimeMs <= l.endTimeMs
  ) || sampleLyrics.lines[0];

  const handleToggleFav = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const updated = db.toggleFavoriteStyle(id);
    setFavorites(updated);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/80 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-6xl max-h-[90vh] bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-8 py-5 border-b border-slate-800">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-3">
              Lyrics Studio — Style Gallery
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                13 Animated Styles
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Select or pin styles. Live preview updates immediately without interrupting your music.
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition-colors font-bold"
          >
            ✕
          </button>
        </div>

        {/* Live Preview Stage */}
        <div className="w-full h-56 bg-gradient-to-b from-slate-950 to-slate-900 border-b border-slate-800 relative flex items-center justify-center overflow-hidden">
          <div className="absolute top-3 left-4 flex items-center gap-2 text-xs font-mono text-slate-400">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>LIVE SAMPLE PREVIEW: {previewStyle.toUpperCase()}</span>
          </div>

          <div className="w-full h-full">
            <LyricsRenderer
              currentLine={currentLine}
              currentTimeMs={sampleTimeMs}
              config={{ ...config, style: previewStyle }}
            />
          </div>
        </div>

        {/* Styles Grid */}
        <div className="flex-1 overflow-y-auto p-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {STYLES_LIST.map((style) => {
            const isSelected = config.style === style.id;
            const isPreviewing = previewStyle === style.id;
            const isFav = favorites.includes(style.id);

            return (
              <div
                key={style.id}
                onClick={() => {
                  setPreviewStyle(style.id);
                  onSelectStyle(style.id);
                }}
                className={`relative p-5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between group ${
                  isSelected
                    ? 'bg-indigo-950/40 border-indigo-500 shadow-lg shadow-indigo-500/20 ring-1 ring-indigo-500'
                    : isPreviewing
                    ? 'bg-slate-800/80 border-slate-600'
                    : 'bg-slate-950/60 border-slate-800/80 hover:border-slate-700 hover:bg-slate-800/40'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400">
                      {style.category}
                    </span>
                    <button
                      onClick={(e) => handleToggleFav(e, style.id)}
                      className={`text-sm transition-transform hover:scale-125 ${
                        isFav ? 'text-amber-400' : 'text-slate-600 hover:text-slate-400'
                      }`}
                    >
                      ★
                    </button>
                  </div>
                  <h3 className="text-base font-bold text-white mb-1">{style.name}</h3>
                  <p className="text-xs text-slate-400">{style.description}</p>
                </div>

                <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-800/60">
                  <span className="text-[11px] font-medium text-slate-500">
                    {isSelected ? '● Active Style' : 'Click to preview & apply'}
                  </span>
                  {isSelected && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500 text-white">
                      APPLIED
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-8 py-4 bg-slate-950 border-t border-slate-800 text-xs">
          <button
            onClick={() => onSelectStyle('ship')}
            className="text-slate-400 hover:text-white underline font-medium"
          >
            Reset to Default (Ship)
          </button>
          <button
            onClick={onClose}
            className="px-6 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shadow-lg shadow-indigo-600/30 transition-all"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
