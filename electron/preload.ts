import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  maximizeWindow: () => ipcRenderer.invoke('window:maximize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  setTheaterWindow: (active: boolean) => ipcRenderer.invoke('window:set-theater', active),
  getAllDisplays: () => ipcRenderer.invoke('display:get-all'),
  syncOverlays: (enabled: boolean, displayTarget: string | number) =>
    ipcRenderer.invoke('overlay:sync', { enabled, displayTarget }),
  closeDesktopOverlay: () => ipcRenderer.invoke('overlay:close'),
  forwardOverlayState: (state: any) => ipcRenderer.invoke('overlay:forward-state', state),
  getOverlayState: () => ipcRenderer.invoke('overlay:get-state'),
  onOverlayUpdate: (callback: (state: any) => void) => {
    ipcRenderer.on('overlay:update', (_event, state) => callback(state));
  },
  onOverlayClosedByUser: (callback: () => void) => {
    ipcRenderer.on('overlay:closed-by-user', () => callback());
  },
  onTrayToggleLighting: (callback: (enabled: boolean) => void) => {
    ipcRenderer.on('tray:toggle-lighting', (_event, val) => callback(val));
  },
  onTrayToggleLyrics: (callback: (enabled: boolean) => void) => {
    ipcRenderer.on('tray:toggle-lyrics', (_event, val) => callback(val));
  },
  onTrayKeepAwake: (callback: (enabled: boolean) => void) => {
    ipcRenderer.on('tray:keep-awake', (_event, val) => callback(val));
  },
  onSystemSuspend: (callback: () => void) => {
    ipcRenderer.on('system:suspend', () => callback());
  },
  onSystemResume: (callback: () => void) => {
    ipcRenderer.on('system:resume', () => callback());
  },
  onDisplayChanged: (callback: () => void) => {
    ipcRenderer.on('display:changed', () => callback());
  },
  setKeepAwake: (enabled: boolean) => ipcRenderer.invoke('system:keep-awake', enabled),
  findMusicVideo: (title: string, artist: string) =>
    ipcRenderer.invoke('media:find-video', { title, artist }),
  searchSongs: (query: string) => ipcRenderer.invoke('media:search-songs', query),
  openSpotifyPlayer: (query?: string) => ipcRenderer.invoke('app:open-spotify-player', query),
  setSpotifyVolume: (level: number) => ipcRenderer.invoke('audio:set-spotify-volume', level),
});
