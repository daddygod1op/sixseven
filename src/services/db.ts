import { LyricsData, TrackInfo } from '../types';

export interface PlayHistoryItem {
  track: TrackInfo;
  timestamp: number;
  mood: string;
}

const STORAGE_KEYS = {
  HISTORY: 'aurasync_history',
  FAVORITE_STYLES: 'aurasync_fav_styles',
  TRACK_OFFSETS: 'aurasync_track_offsets',
  SAVED_THEMES: 'aurasync_custom_themes',
  SETTINGS: 'aurasync_saved_settings',
};

export const db = {
  getHistory(): PlayHistoryItem[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.HISTORY);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  },

  addHistory(track: TrackInfo, mood: string) {
    try {
      const history = this.getHistory();
      // Remove duplicate if recently added
      const filtered = history.filter(
        (h) => !(h.track.title === track.title && h.track.artist === track.artist)
      );
      filtered.unshift({ track, timestamp: Date.now(), mood });
      localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(filtered.slice(0, 50)));
    } catch (e) {
      console.warn('[DB] Failed to save history:', e);
    }
  },

  getFavoriteStyles(): string[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.FAVORITE_STYLES);
      return data ? JSON.parse(data) : ['ship', 'visual', 'codestyle', 'constellation'];
    } catch {
      return ['ship', 'visual', 'codestyle', 'constellation'];
    }
  },

  toggleFavoriteStyle(styleId: string): string[] {
    try {
      const favs = this.getFavoriteStyles();
      const updated = favs.includes(styleId) ? favs.filter((s) => s !== styleId) : [...favs, styleId];
      localStorage.setItem(STORAGE_KEYS.FAVORITE_STYLES, JSON.stringify(updated));
      return updated;
    } catch {
      return [];
    }
  },

  getTrackOffset(trackKey: string): number {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.TRACK_OFFSETS);
      const offsets = data ? JSON.parse(data) : {};
      return offsets[trackKey] || 0;
    } catch {
      return 0;
    }
  },

  setTrackOffset(trackKey: string, offsetMs: number) {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.TRACK_OFFSETS);
      const offsets = data ? JSON.parse(data) : {};
      offsets[trackKey] = offsetMs;
      localStorage.setItem(STORAGE_KEYS.TRACK_OFFSETS, JSON.stringify(offsets));
    } catch (e) {
      console.warn('[DB] Failed to set track offset:', e);
    }
  },

  clearHistory() {
    localStorage.removeItem(STORAGE_KEYS.HISTORY);
  },
};
