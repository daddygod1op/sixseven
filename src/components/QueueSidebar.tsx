import React from 'react';
import { ListMusic, Play, Trash2, Sparkles, X } from 'lucide-react';
import { SearchResultTrack, POPULAR_TRACKS } from '../services/playerConnect';

interface QueueSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  queue: SearchResultTrack[];
  currentTitle: string;
  onPlayTrack: (track: SearchResultTrack) => void;
  onRemoveFromQueue: (index: number) => void;
  onAddToQueue: (track: SearchResultTrack) => void;
  isLightMode?: boolean;
}

export const QueueSidebar: React.FC<QueueSidebarProps> = ({
  isOpen,
  onClose,
  queue,
  currentTitle,
  onPlayTrack,
  onRemoveFromQueue,
  onAddToQueue,
  isLightMode = false,
}) => {
  if (!isOpen) return null;

  const recommendations = POPULAR_TRACKS.filter(
    (t) => t.title.toLowerCase() !== currentTitle.toLowerCase()
  ).slice(0, 5);

  return (
    <>
      <div
        onClick={onClose}
        className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs lg:hidden"
      />
      <div
        className={`fixed inset-y-0 right-0 z-50 w-[85vw] max-w-80 lg:static lg:w-80 shrink-0 border-l flex flex-col h-full overflow-hidden transition-all backdrop-blur-2xl ${
          isLightMode
            ? 'bg-white/90 border-slate-200 text-slate-900'
            : 'bg-[#0b0d14]/95 border-white/[0.07] text-white'
        }`}
      >
      <div className={`flex items-center justify-between px-5 py-4 border-b ${isLightMode ? 'border-slate-200' : 'border-white/[0.07]'}`}>
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
          <ListMusic className="w-4 h-4 text-indigo-400" />
          <span>Queue & Up Next</span>
        </div>
        <button onClick={onClose} className="p-1 rounded-lg hover:bg-white/10 opacity-60 hover:opacity-100">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {/* Up Next Queue */}
        <div className="space-y-2">
          <div className="text-[10px] font-bold uppercase tracking-wider opacity-45">
            Queued Tracks ({queue.length})
          </div>
          {queue.length === 0 ? (
            <div className="text-xs opacity-45 py-4 text-center rounded-2xl border border-dashed border-white/10">
              Queue is empty. Add songs from Search (Ctrl+K).
            </div>
          ) : (
            queue.map((item, idx) => (
              <div
                key={`${item.title}-${idx}`}
                className="flex items-center gap-2.5 p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] transition-colors group"
              >
                <img src={item.coverUrl} alt={item.title} className="w-9 h-9 rounded-lg object-cover shrink-0" />
                <div className="flex-1 min-w-0 cursor-pointer" onClick={() => onPlayTrack(item)}>
                  <div className="text-xs font-semibold truncate">{item.title}</div>
                  <div className="text-[10px] opacity-55 truncate">{item.artist}</div>
                </div>
                <button
                  onClick={() => onRemoveFromQueue(idx)}
                  className="p-1.5 rounded-lg opacity-0 group-hover:opacity-70 hover:!opacity-100 hover:bg-rose-500/20 text-rose-400 transition-all"
                  title="Remove"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        {/* Smart Recommendations */}
        <div className="space-y-2">
          <div className="text-[10px] font-bold uppercase tracking-wider opacity-45 flex items-center gap-1.5">
            <Sparkles className="w-3 h-3 text-indigo-400" />
            <span>Smart Recommendations</span>
          </div>
          {recommendations.map((item, idx) => (
            <div
              key={idx}
              className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-white/[0.06] transition-colors group cursor-pointer"
              onClick={() => onPlayTrack(item)}
            >
              <img src={item.coverUrl} alt={item.title} className="w-9 h-9 rounded-lg object-cover shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold truncate">{item.title}</div>
                <div className="text-[10px] opacity-55 truncate">{item.artist}</div>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onAddToQueue(item);
                }}
                className="text-[10px] px-2 py-1 rounded-full bg-white/10 hover:bg-indigo-500 hover:text-white opacity-75 transition-all"
              >
                + Queue
              </button>
              <Play className="w-3.5 h-3.5 opacity-0 group-hover:opacity-80 shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </div>
    </>
  );
};
