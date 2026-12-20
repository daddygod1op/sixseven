import React, { useEffect, useRef, useState } from 'react';
import { Search, X, Clock, Plus, Play, Trash2 } from 'lucide-react';
import {
  SearchResultTrack,
  addSearchHistory,
  clearSearchHistory,
  getSearchHistory,
  searchOnlineTrack,
  suggestTypoCorrection,
} from '../services/playerConnect';

interface SearchOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTrack: (track: SearchResultTrack) => void;
  onAddToQueue: (track: SearchResultTrack) => void;
  isLightMode?: boolean;
  initialQuery?: string;
  onQueryChange?: (q: string) => void;
}

export const SearchOverlay: React.FC<SearchOverlayProps> = ({
  isOpen,
  onClose,
  onSelectTrack,
  onAddToQueue,
  isLightMode = false,
  initialQuery = '',
  onQueryChange,
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<SearchResultTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<'all' | 'song' | 'remix' | 'live' | 'cover'>('all');
  const [history, setHistory] = useState<string[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    if (isOpen) {
      if (initialQuery && initialQuery !== query) {
        setQuery(initialQuery);
      }
      setHistory(getSearchHistory());
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isOpen, initialQuery]);

  useEffect(() => {
    if (!isOpen) return;
    if (debounceRef.current) window.clearTimeout(debounceRef.current);

    if (!query.trim()) {
      setResults([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    debounceRef.current = window.setTimeout(async () => {
      const hits = await searchOnlineTrack(query);
      setResults(hits);
      setSelectedIndex(0);
      setLoading(false);
    }, 220);

    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [query, isOpen]);

  if (!isOpen) return null;

  const filtered =
    filter === 'all' ? results : results.filter((r) => (r.kind || 'song') === filter);
  const typoHint = query.trim().length >= 3 ? suggestTypoCorrection(query) : null;

  const handleChoose = (track: SearchResultTrack) => {
    if (query.trim()) addSearchHistory(query);
    onSelectTrack(track);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 px-4 bg-black/55 backdrop-blur-md animate-fadeIn"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
          else if (e.key === 'ArrowDown' && filtered.length > 0) {
            e.preventDefault();
            setSelectedIndex((i) => (i + 1) % filtered.length);
          } else if (e.key === 'ArrowUp' && filtered.length > 0) {
            e.preventDefault();
            setSelectedIndex((i) => (i - 1 + filtered.length) % filtered.length);
          } else if (e.key === 'Enter' && filtered[selectedIndex]) {
            e.preventDefault();
            handleChoose(filtered[selectedIndex]);
          }
        }}
        className={`w-full max-w-2xl rounded-3xl border shadow-[0_32px_100px_rgba(0,0,0,0.75)] overflow-hidden backdrop-blur-3xl ${
          isLightMode
            ? 'bg-white/90 border-slate-200 text-slate-900'
            : 'bg-[#12141c]/90 border-white/15 text-white'
        }`}
      >
        {/* Search Input Header */}
        <div className={`flex items-center gap-3 px-5 py-4 border-b ${isLightMode ? 'border-slate-200' : 'border-white/10'}`}>
          <Search className="w-4 h-4 opacity-50 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              onQueryChange?.(e.target.value);
            }}
            placeholder="Search songs, artists, remixes, covers..."
            className="flex-1 bg-transparent text-sm focus:outline-none placeholder:opacity-45"
          />
          {query && (
            <button
              onClick={() => {
                setQuery('');
                onQueryChange?.('');
              }}
              className="p-1 rounded-full hover:bg-white/10 opacity-60 hover:opacity-100"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <kbd className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 opacity-60">ESC</kbd>
        </div>

        {/* Category Filter Pills */}
        {query.trim() && (
          <div className={`flex items-center gap-2 px-5 py-2.5 border-b text-xs ${isLightMode ? 'border-slate-200' : 'border-white/10'}`}>
            {(['all', 'song', 'remix', 'live', 'cover'] as const).map((cat) => (
              <button
                key={cat}
                onClick={() => setFilter(cat)}
                className={`px-3 py-1 rounded-full capitalize font-medium transition-all ${
                  filter === cat
                    ? 'bg-indigo-500 text-white shadow'
                    : isLightMode
                    ? 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    : 'bg-white/[0.06] text-white/60 hover:text-white'
                }`}
              >
                {cat === 'all' ? 'All Results' : `${cat}s`}
              </button>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="max-h-[60vh] overflow-y-auto p-4 space-y-4">
          {/* Typo Suggestion */}
          {typoHint && (
            <div className="text-xs px-2 opacity-75">
              Did you mean{' '}
              <button
                onClick={() => setQuery(typoHint)}
                className="text-indigo-400 font-semibold underline hover:text-indigo-300"
              >
                {typoHint}
              </button>
              ?
            </div>
          )}

          {/* Search History when query is empty (Trending removed) */}
          {!query.trim() && (
            <div className="space-y-4 p-1">
              {history.length > 0 ? (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider opacity-50 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" /> Recent Searches
                    </span>
                    <button
                      onClick={() => {
                        clearSearchHistory();
                        setHistory([]);
                      }}
                      className="text-[11px] opacity-50 hover:opacity-100 flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" /> Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {history.map((h, i) => (
                      <button
                        key={i}
                        onClick={() => setQuery(h)}
                        className="px-3 py-1.5 rounded-full text-xs bg-white/[0.06] hover:bg-white/15 border border-white/10 transition-colors"
                      >
                        {h}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="text-center py-6 text-xs opacity-45">
                  Type any song, artist, album, remix, or regional track to search.
                </div>
              )}
            </div>
          )}

          {/* Skeleton Loading */}
          {loading && (
            <div className="space-y-2.5">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex items-center gap-3 p-2.5 rounded-2xl bg-white/[0.04] animate-pulse">
                  <div className="w-12 h-12 rounded-xl bg-white/10" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-48 rounded bg-white/10" />
                    <div className="h-2.5 w-32 rounded bg-white/10" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Rich Result Cards */}
          {!loading && query.trim() && filtered.length === 0 && (
            <div className="text-center py-8 text-xs opacity-50">
              No matching tracks found. Try another keyword or check your connection.
            </div>
          )}

          {!loading &&
            filtered.map((item, idx) => (
              <div
                key={`${item.title}-${idx}`}
                onClick={() => handleChoose(item)}
                className={`flex items-center gap-3.5 p-2.5 rounded-2xl cursor-pointer transition-all group ${
                  idx === selectedIndex
                    ? 'bg-indigo-500/20 border border-indigo-500/40'
                    : 'hover:bg-white/[0.07] border border-transparent'
                }`}
              >
                <img
                  src={item.coverUrl}
                  alt={item.title}
                  className="w-12 h-12 rounded-xl object-cover shadow-md shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold truncate">{item.title}</div>
                  <div className="text-xs opacity-60 truncate">
                    {item.artist} • {item.album}
                  </div>
                </div>
                {item.source && (
                  <span className="hidden sm:inline-block text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/[0.06] opacity-60">
                    {item.source}
                  </span>
                )}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onAddToQueue(item);
                  }}
                  className="p-2 rounded-full bg-white/[0.06] hover:bg-white/20 opacity-70 hover:opacity-100 transition-all"
                  title="Add to Queue"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <span className="p-2 rounded-full bg-indigo-500 text-white shadow group-hover:scale-105 transition-transform">
                  <Play className="w-3.5 h-3.5 fill-white" />
                </span>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
};
