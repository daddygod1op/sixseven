import { app, BrowserWindow, ipcMain, screen, session, shell, Tray, Menu, nativeImage, powerMonitor, powerSaveBlocker, globalShortcut } from 'electron';
import * as path from 'path';
import * as http from 'http';
import { spawn, ChildProcess } from 'child_process';
import * as fs from 'fs';

// Enable audio playback without requiring synthetic user gestures
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

let mainWindow: BrowserWindow | null = null;
let overlayWindows: Map<number, BrowserWindow> = new Map();
let tray: Tray | null = null;
let rustCoreProcess: ChildProcess | null = null;
let powerSaveBlockerId: number | null = null;
let localServerPort: number = 4893;

function loadYoutubeApiKey(): string {
  if (process.env.YOUTUBE_API_KEY) return process.env.YOUTUBE_API_KEY.trim();
  const candidates = [
    path.join(process.cwd(), '.env'),
    path.join(app.getAppPath(), '.env'),
    path.join(__dirname, '../.env'),
    path.join(path.dirname(app.getPath('exe')), '.env'),
    path.join(path.dirname(app.getPath('exe')), '../../.env'),
    path.join(process.cwd(), 'api.env'),
    path.join(path.dirname(app.getPath('exe')), '../../api.env'),
  ];
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath, 'utf8');
        for (const rawLine of content.split(/\r?\n/)) {
          const line = rawLine.trim();
          if (!line || line.startsWith('#')) continue;
          if (line.startsWith('YOUTUBE_API_KEY=')) {
            return line.slice('YOUTUBE_API_KEY='.length).trim().replace(/^['"]|['"]$/g, '');
          }
          if (filePath.endsWith('api.env') && !line.includes('=')) {
            return line;
          }
        }
      }
    } catch {
      // Try next candidate
    }
  }
  return '';
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
};

const searchCache = new Map<string, { ts: number; data: any }>();
const CACHE_TTL_MS = 10 * 60 * 1000;

async function fetchWithRetry(url: string, options?: RequestInit, retries = 1): Promise<Response> {
  try {
    const res = await fetch(url, options);
    if (!res.ok && res.status >= 500 && retries > 0) {
      return await fetch(url, options);
    }
    return res;
  } catch (err) {
    if (retries > 0) {
      return await fetch(url, options);
    }
    throw err;
  }
}

function startLocalAppServer(): Promise<number> {
  return new Promise((resolve) => {
    const distDir = path.join(__dirname, '../dist');

    const server = http.createServer(async (req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', `http://localhost:${localServerPort}`);

        // Common security & Referrer-Policy headers (fixes Error 153)
        res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
        res.setHeader('Access-Control-Allow-Origin', '*');

        // 1. Backend Route: GET /api/search?q=...
        if (reqUrl.pathname === '/api/search') {
          const q = (reqUrl.searchParams.get('q') || '').trim();
          if (!q) {
            res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ error: 'Missing search query parameter q' }));
            return;
          }

          const apiKey = loadYoutubeApiKey();
          if (!apiKey) {
            res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(
              JSON.stringify({
                error: 'YOUTUBE_API_KEY is not configured in .env on the backend.',
                code: 'MISSING_API_KEY',
              })
            );
            return;
          }

          const ytUrl = new URL('https://www.googleapis.com/youtube/v3/search');
          ytUrl.searchParams.set('part', 'snippet');
          ytUrl.searchParams.set('type', 'video');
          ytUrl.searchParams.set('videoEmbeddable', 'true');
          ytUrl.searchParams.set('maxResults', '5');
          ytUrl.searchParams.set('q', q);
          ytUrl.searchParams.set('key', apiKey);

          const ytRes = await fetch(ytUrl.toString());
          const bodyText = await ytRes.text();
          let bodyJson: any = {};
          try {
            bodyJson = JSON.parse(bodyText);
          } catch {
            bodyJson = { raw: bodyText };
          }

          if (!ytRes.ok) {
            // Fallback to public YouTube HTML search so songs still play if API quota is hit
            try {
              const htmlRes = await fetchWithRetry(
                `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
                { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' } }
              );
              const html = await htmlRes.text();
              const ids = Array.from(html.matchAll(/"videoId":"([a-zA-Z0-9_-]{11})"/g))
                .map((m) => m[1])
                .filter((id, idx, arr) => arr.indexOf(id) === idx)
                .slice(0, 6);
              if (ids.length > 0) {
                const fallbackResults = ids.map((videoId) => ({
                  videoId,
                  title: q,
                  channelTitle: 'YouTube',
                  thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
                }));
                res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
                res.end(JSON.stringify(fallbackResults));
                return;
              }
            } catch {}

            const firstErr = bodyJson?.error?.errors?.[0];
            const reason = firstErr?.reason || 'apiError';
            const message = bodyJson?.error?.message || `YouTube API returned HTTP ${ytRes.status}`;
            console.error('[YouTube API Error]', ytRes.status, reason, bodyText);
            res.writeHead(ytRes.status, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(
              JSON.stringify({
                error:
                  ytRes.status === 403 || reason === 'quotaExceeded'
                    ? reason === 'quotaExceeded'
                      ? 'YouTube Data API daily quota exceeded. Try again later or use cached tracks.'
                      : `YouTube Data API access denied (403: ${reason}). Check API key restrictions.`
                    : message,
                reason,
                status: ytRes.status,
                details: bodyJson?.error || bodyJson,
              })
            );
            return;
          }

          const items = Array.isArray(bodyJson.items) ? bodyJson.items : [];
          let results = items
            .filter((item: any) => item?.id?.videoId)
            .map((item: any) => ({
              videoId: item.id.videoId,
              title: item.snippet?.title || '',
              channelTitle: item.snippet?.channelTitle || '',
              thumbnail:
                item.snippet?.thumbnails?.high?.url ||
                item.snippet?.thumbnails?.medium?.url ||
                item.snippet?.thumbnails?.default?.url ||
                '',
            }));

          // Zero-key HTML fallback if YouTube Data API returned 0 results
          if (results.length === 0) {
            try {
              const htmlRes = await fetchWithRetry(
                `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
                { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' } }
              );
              const html = await htmlRes.text();
              const ids = Array.from(html.matchAll(/"videoId":"([a-zA-Z0-9_-]{11})"/g))
                .map((m) => m[1])
                .filter((id, idx, arr) => arr.indexOf(id) === idx)
                .slice(0, 6);
              results = ids.map((videoId) => ({
                videoId,
                title: q,
                channelTitle: 'YouTube',
                thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
              }));
            } catch {}
          }

          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify(results));
          return;
        }

        // 1a-2. Backend Route: GET /api/image-proxy?url=... (CORS-safe album art proxy for color extraction)
        if (reqUrl.pathname === '/api/image-proxy') {
          const targetUrl = reqUrl.searchParams.get('url') || '';
          if (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://')) {
            res.writeHead(400);
            res.end();
            return;
          }
          try {
            const imgRes = await fetchWithRetry(targetUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
            if (!imgRes.ok) {
              res.writeHead(imgRes.status);
              res.end();
              return;
            }
            const buf = Buffer.from(await imgRes.arrayBuffer());
            const ct = imgRes.headers.get('content-type') || 'image/jpeg';
            res.writeHead(200, {
              'Content-Type': ct,
              'Access-Control-Allow-Origin': '*',
              'Cache-Control': 'public, max-age=3600',
            });
            res.end(buf);
          } catch {
            res.writeHead(502);
            res.end();
          }
          return;
        }

        // 1b. Backend Route: GET /api/unified-search?q=... (YouTube + iTunes Global Catalog, cached & deduplicated)
        if (reqUrl.pathname === '/api/unified-search') {
          const q = (reqUrl.searchParams.get('q') || '').trim();
          if (!q) {
            res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ error: 'Missing query q' }));
            return;
          }

          const cacheKey = q.toLowerCase();
          const cached = searchCache.get(cacheKey);
          if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify(cached.data));
            return;
          }

          const apiKey = loadYoutubeApiKey();
          const itunesPromise = fetchWithRetry(
            `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&limit=10`,
            { headers: { 'User-Agent': 'Mozilla/5.0' } }
          )
            .then((r) => (r.ok ? r.json() : { results: [] }))
            .catch(() => ({ results: [] }));

          const ytPromise = apiKey
            ? fetchWithRetry(
                `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=8&q=${encodeURIComponent(
                  q
                )}&key=${apiKey}`
              )
                .then((r) => (r.ok ? r.json() : { items: [] }))
                .catch(() => ({ items: [] }))
            : Promise.resolve({ items: [] });

          const [itunesData, ytData] = await Promise.all([itunesPromise, ytPromise]);

          const merged: any[] = [];
          const seen = new Set<string>();

          const detectKind = (title: string): string => {
            const l = title.toLowerCase();
            if (l.includes('remix')) return 'remix';
            if (l.includes('live')) return 'live';
            if (l.includes('cover')) return 'cover';
            if (l.includes('instrumental')) return 'instrumental';
            return 'song';
          };

          for (const r of itunesData?.results || []) {
            if (!r.trackName) continue;
            const norm = `${r.trackName}::${r.artistName}`.toLowerCase().replace(/[^a-z0-9]/g, '');
            if (seen.has(norm)) continue;
            seen.add(norm);
            merged.push({
              title: r.trackName,
              artist: r.artistName || 'Unknown Artist',
              album: r.collectionName || r.trackName,
              coverUrl: (r.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
              previewUrl: r.previewUrl,
              durationMs: r.trackTimeMillis || 180000,
              source: 'Spotify / Global Catalog',
              kind: detectKind(r.trackName),
            });
          }

          for (const item of ytData?.items || []) {
            const vid = item?.id?.videoId;
            if (!vid) continue;
            const rawTitle = item.snippet?.title || q;
            const channel = item.snippet?.channelTitle || 'YouTube Music';
            const norm = rawTitle.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 28);
            if (seen.has(norm)) continue;
            seen.add(norm);
            merged.push({
              title: rawTitle,
              artist: channel.replace(/\s*-\s*Topic$/i, ''),
              album: 'YouTube Music',
              coverUrl:
                item.snippet?.thumbnails?.high?.url ||
                item.snippet?.thumbnails?.medium?.url ||
                '',
              videoId: vid,
              durationMs: 210000,
              source: 'YouTube Music',
              kind: detectKind(rawTitle),
            });
          }

          searchCache.set(cacheKey, { ts: Date.now(), data: merged });
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify(merged));
          return;
        }

        // 2. Serve dist/ static files over http://localhost so window.location.origin is never file://
        let relPath = decodeURIComponent(reqUrl.pathname);
        if (relPath === '/' || !relPath) relPath = '/index.html';
        const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
        let filePath = path.join(distDir, safePath);
        if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
          filePath = path.join(distDir, 'index.html');
        }

        const ext = path.extname(filePath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        const data = fs.readFileSync(filePath);
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(data);
      } catch (err: any) {
        console.error('[LocalAppServer] Error:', err);
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: err?.message || 'Internal Server Error' }));
      }
    });

    server.listen(localServerPort, '127.0.0.1', () => {
      console.log(`[Main] Local app & API server listening on http://localhost:${localServerPort}`);
      resolve(localServerPort);
    });
    server.on('error', () => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr !== 'string') {
          localServerPort = addr.port;
        }
        resolve(localServerPort);
      });
    });
  });
}

// Development mode check
const isDev = process.env.VITE_DEV_SERVER === 'true';

function startRustCore() {
  const binaryName = process.platform === 'win32' ? 'aurasync-core.exe' : 'aurasync-core';
  const possiblePaths = [
    path.join(process.resourcesPath || '', binaryName),
    path.join(__dirname, '../crates/aurasync-core/target/release', binaryName),
    path.join(__dirname, '../../crates/aurasync-core/target/release', binaryName),
    path.join(app.getAppPath(), 'bin', binaryName),
    path.join(app.getAppPath(), 'resources', binaryName),
  ];

  let binaryPath = '';
  for (const p of possiblePaths) {
    if (fs.existsSync(p)) {
      binaryPath = p;
      break;
    }
  }

  if (binaryPath) {
    console.log('[Main] Starting AuraSync Core binary from:', binaryPath);
    try {
      rustCoreProcess = spawn(binaryPath, [], {
        windowsHide: true,
        stdio: 'ignore',
      });
      rustCoreProcess.on('error', (err) => {
        console.warn('[Main] Failed to spawn aurasync-core:', err.message);
      });
      rustCoreProcess.on('exit', (code) => {
        console.log('[Main] aurasync-core exited with code:', code);
      });
    } catch (e) {
      console.warn('[Main] Could not start native process:', e);
    }
  } else {
    console.log('[Main] aurasync-core binary not found, using embedded simulation bridge.');
  }
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1240,
    height: 840,
    minWidth: 980,
    minHeight: 660,
    title: 'AuraSync — Unified Ambient Lighting & Intelligent Lyrics',
    backgroundColor: '#090a0f',
    frame: false,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#030712',
      symbolColor: '#94a3b8',
      height: 40,
    },
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  const htmlPath = path.join(__dirname, '../dist/index.html');

  if (process.env.VITE_DEV_SERVER === 'true') {
    mainWindow.loadURL('http://localhost:5173').catch(() => {
      mainWindow?.loadURL(`http://localhost:${localServerPort}/`);
    });
  } else {
    mainWindow.loadURL(`http://localhost:${localServerPort}/`).catch((err) => {
      console.error('[Main] Failed to load localhost app URL, falling back to file:', err);
      mainWindow?.loadFile(htmlPath);
    });
  }

  // Keyboard shortcut for DevTools if needed (Ctrl+Shift+I or F12)
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i')) {
      mainWindow?.webContents.toggleDevTools();
      event.preventDefault();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

let latestOverlayState: any = null;

function createOverlayForDisplay(display: Electron.Display) {
  const { x, y, width, height } = display.bounds;

  const overlay = new BrowserWindow({
    x,
    y,
    width,
    // Keep 1px less than full display height so Windows DWM preserves alpha transparency
    height: Math.max(100, height - 1),
    transparent: true,
    frame: false,
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    fullscreenable: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    backgroundColor: '#00000000',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  overlay.setAlwaysOnTop(true, 'screen-saver', 1);
  overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlay.setIgnoreMouseEvents(true);

  const overlayUrl =
    process.env.VITE_DEV_SERVER === 'true'
      ? `http://localhost:5173/?mode=overlay&displayId=${display.id}`
      : `http://localhost:${localServerPort}/?mode=overlay&displayId=${display.id}`;

  overlay.loadURL(overlayUrl).catch(() => {
    const htmlPath = path.join(__dirname, '../dist/index.html');
    if (fs.existsSync(htmlPath)) {
      overlay.loadFile(htmlPath, {
        query: { mode: 'overlay', displayId: display.id.toString() },
      });
    }
  });

  overlay.webContents.once('did-finish-load', () => {
    if (latestOverlayState && !overlay.isDestroyed()) {
      overlay.webContents.send('overlay:update', latestOverlayState);
    }
    if (!overlay.isDestroyed()) {
      overlay.showInactive();
    }
  });

  overlayWindows.set(display.id, overlay);

  overlay.on('closed', () => {
    overlayWindows.delete(display.id);
    if (overlayWindows.size === 0) {
      try {
        globalShortcut.unregister('Escape');
      } catch {}
    }
  });
}

function closeAllOverlays(notifyRenderer = false) {
  overlayWindows.forEach((win) => {
    try {
      if (!win.isDestroyed()) {
        win.destroy();
      }
    } catch {}
  });
  overlayWindows.clear();
  // Ensure no stray overlay windows remain open
  BrowserWindow.getAllWindows().forEach((win) => {
    if (win !== mainWindow && !win.isDestroyed()) {
      try {
        win.destroy();
      } catch {}
    }
  });
  try {
    globalShortcut.unregister('Escape');
    globalShortcut.unregister('CommandOrControl+Shift+G');
  } catch {}
  if (notifyRenderer && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('overlay:closed-by-user');
  }
}

function syncOverlays(enabled: boolean, displayTarget: 'primary' | 'all' | number) {
  if (!enabled) {
    closeAllOverlays(false);
    return;
  }

  // Register Escape and Ctrl+Shift+G to dismiss overlays anytime
  try {
    globalShortcut.register('Escape', () => {
      closeAllOverlays(true);
    });
  } catch {}
  try {
    globalShortcut.register('CommandOrControl+Shift+G', () => {
      closeAllOverlays(true);
    });
  } catch {}

  const allDisplays = screen.getAllDisplays();
  const primaryDisplay = screen.getPrimaryDisplay();

  if (displayTarget === 'all') {
    allDisplays.forEach((disp) => {
      if (!overlayWindows.has(disp.id)) {
        createOverlayForDisplay(disp);
      }
    });
  } else if (displayTarget === 'primary') {
    overlayWindows.forEach((win, id) => {
      if (id !== primaryDisplay.id) {
        win.close();
        overlayWindows.delete(id);
      }
    });
    if (!overlayWindows.has(primaryDisplay.id)) {
      createOverlayForDisplay(primaryDisplay);
    }
  } else if (typeof displayTarget === 'number') {
    const target = allDisplays.find((d) => d.id === displayTarget);
    if (target && !overlayWindows.has(target.id)) {
      overlayWindows.forEach((win) => win.close());
      overlayWindows.clear();
      createOverlayForDisplay(target);
    }
  }
}

function createTray() {
  const icon = nativeImage.createFromBuffer(
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAAXNSR0IArs4c6QAAADFJREFUOE9jZKAQMFKon2HUAIbRMAAmYGBgYPhf/L+YkUoxauCNAQx8ZphRzDCjkgEA42gIE7dK/s8AAAAASUVORK5CYII=',
      'base64'
    )
  );

  tray = new Tray(icon);
  tray.setToolTip('AuraSync — Ambient Lighting & Lyrics');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Open AuraSync Dashboard',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        } else {
          createMainWindow();
        }
      },
    },
    { type: 'separator' },
    {
      label: 'Toggle Ambient Lighting',
      type: 'checkbox',
      checked: true,
      click: (menuItem) => {
        mainWindow?.webContents.send('tray:toggle-lighting', menuItem.checked);
      },
    },
    {
      label: 'Toggle Lyrics Overlay',
      type: 'checkbox',
      checked: true,
      click: (menuItem) => {
        mainWindow?.webContents.send('tray:toggle-lyrics', menuItem.checked);
      },
    },
    { type: 'separator' },
    {
      label: 'Keep Screen Awake',
      type: 'checkbox',
      checked: false,
      click: (menuItem) => {
        mainWindow?.webContents.send('tray:keep-awake', menuItem.checked);
      },
    },
    { type: 'separator' },
    {
      label: 'Quit AuraSync',
      click: () => {
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('double-click', () => {
    mainWindow?.show();
  });
}

// IPC Handlers
ipcMain.handle('window:minimize', () => {
  mainWindow?.minimize();
});

ipcMain.handle('window:maximize', () => {
  if (mainWindow?.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow?.maximize();
  }
});

ipcMain.handle('window:close', () => {
  mainWindow?.close();
});

ipcMain.handle('window:set-theater', (_event, active: boolean) => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.setFullScreen(Boolean(active));
  if (process.platform === 'win32' && typeof mainWindow.setTitleBarOverlay === 'function') {
    if (active) {
      mainWindow.setTitleBarOverlay({
        color: '#00000000',
        symbolColor: '#00000000',
        height: 1,
      });
    } else {
      mainWindow.setTitleBarOverlay({
        color: '#030712',
        symbolColor: '#94a3b8',
        height: 40,
      });
    }
  }
});

ipcMain.handle('display:get-all', () => {
  return screen.getAllDisplays().map((d) => ({
    id: d.id,
    label: `Display ${d.id} (${d.bounds.width}x${d.bounds.height})`,
    bounds: d.bounds,
    isPrimary: d.id === screen.getPrimaryDisplay().id,
    scaleFactor: d.scaleFactor,
  }));
});

ipcMain.handle('overlay:sync', (_event, { enabled, displayTarget }) => {
  syncOverlays(enabled, displayTarget);
});

ipcMain.handle('overlay:close', () => {
  closeAllOverlays();
});

ipcMain.handle('overlay:get-state', () => latestOverlayState);

ipcMain.handle('overlay:forward-state', (_event, state) => {
  latestOverlayState = state;
  overlayWindows.forEach((win) => {
    if (!win.isDestroyed()) {
      win.webContents.send('overlay:update', state);
    }
  });
});

ipcMain.handle('system:keep-awake', (_event, enabled: boolean) => {
  if (enabled) {
    if (powerSaveBlockerId === null || !powerSaveBlocker.isStarted(powerSaveBlockerId)) {
      powerSaveBlockerId = powerSaveBlocker.start('prevent-display-sleep');
    }
    return true;
  } else {
    if (powerSaveBlockerId !== null && powerSaveBlocker.isStarted(powerSaveBlockerId)) {
      powerSaveBlocker.stop(powerSaveBlockerId);
    }
    powerSaveBlockerId = null;
    return false;
  }
});

// Persistent Windows WASAPI per-app volume controller for smooth Spotify.exe crossfading
let spotifyVolProc: ReturnType<typeof spawn> | null = null;
function ensureSpotifyVolumeWorker() {
  if (process.platform !== 'win32') return null;
  if (spotifyVolProc && !spotifyVolProc.killed && spotifyVolProc.stdin?.writable) return spotifyVolProc;

  const psScript = `
Add-Type -TypeDefinition @"
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;

[Guid("BCDE0395-E52F-467C-8E3D-C4579291692E"), ComImport]
class MMDeviceEnumerator {}

[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator {
  int NotImpl1();
  [PreserveSig] int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ppDevice);
}

[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice {
  [PreserveSig] int Activate(ref Guid iid, int dwClsCtx, IntPtr pActivationParams, [MarshalAs(UnmanagedType.IUnknown)] out object ppInterface);
}

[Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionManager2 {
  int NotImpl1(); int NotImpl2();
  [PreserveSig] int GetSessionEnumerator(out IAudioSessionEnumerator SessionEnum);
}

[Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionEnumerator {
  [PreserveSig] int GetCount(out int SessionCount);
  [PreserveSig] int GetSession(int SessionCount, out IAudioSessionControl Session);
}

[Guid("F4B1A599-7266-4319-A8CA-E70ACB11E8CD"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionControl { int NotImpl1(); }

[Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionControl2 {
  int NotImpl1(); int NotImpl2(); int NotImpl3(); int NotImpl4(); int NotImpl5(); int NotImpl6(); int NotImpl7(); int NotImpl8(); int NotImpl9(); int NotImpl10(); int NotImpl11();
  [PreserveSig] int GetProcessId(out uint pRetVal);
}

[Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface ISimpleAudioVolume {
  [PreserveSig] int SetMasterVolume(float fLevel, ref Guid EventContext);
}

public class SpotifyVol {
  public static void Set(float level) {
    int[] roles = new int[] { 0, 1 };
    foreach (int role in roles) {
      try {
        var en = (IMMDeviceEnumerator)(new MMDeviceEnumerator());
        IMMDevice dev;
        en.GetDefaultAudioEndpoint(0, role, out dev);
        if (dev == null) continue;
        Guid iid = typeof(IAudioSessionManager2).GUID;
        object mgrObj;
        dev.Activate(ref iid, 23, IntPtr.Zero, out mgrObj);
        var mgr = (IAudioSessionManager2)mgrObj;
        IAudioSessionEnumerator sesEnum;
        mgr.GetSessionEnumerator(out sesEnum);
        int count;
        sesEnum.GetCount(out count);
        for (int i = 0; i < count; i++) {
          IAudioSessionControl ctrl;
          sesEnum.GetSession(i, out ctrl);
          var ctrl2 = ctrl as IAudioSessionControl2;
          if (ctrl2 == null) continue;
          uint pid;
          ctrl2.GetProcessId(out pid);
          if (pid == 0) continue;
          try {
            var proc = Process.GetProcessById((int)pid);
            if (proc.ProcessName.Equals("Spotify", StringComparison.OrdinalIgnoreCase)) {
              var vol = ctrl as ISimpleAudioVolume;
              Guid g = Guid.Empty;
              if (vol != null) vol.SetMasterVolume(level, ref g);
            }
          } catch {}
        }
      } catch {}
    }
  }
}
"@
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $v = 1.0
  if ([float]::TryParse($line.Trim(), [ref]$v)) {
    [SpotifyVol]::Set([Math]::Max(0.05, [Math]::Min(1.0, $v)))
  }
}
`;
  try {
    spotifyVolProc = spawn('powershell', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
      windowsHide: true,
      stdio: ['pipe', 'ignore', 'ignore'],
    });
  } catch {
    spotifyVolProc = null;
  }
  return spotifyVolProc;
}

ipcMain.handle('audio:set-spotify-volume', (_event, level: number) => {
  const clamped = Math.max(0.05, Math.min(1, Number(level) || 1));
  const proc = ensureSpotifyVolumeWorker();
  if (proc && proc.stdin?.writable) {
    try {
      proc.stdin.write(`${clamped.toFixed(3)}\n`);
    } catch {}
  }
});

ipcMain.handle('media:find-video', async (_event, { title, artist }: { title: string; artist: string }) => {
  try {
    const clean = (s: string) => s.replace(/\([^)]*\)/g, '').replace(/\[[^\]]*\]/g, '').trim();
    const query = `${clean(title)} ${clean(artist)}`.trim();
    const res = await fetch(
      `https://api.dailymotion.com/videos?search=${encodeURIComponent(query)}&limit=3&fields=id,title`,
      { headers: { 'User-Agent': 'Mozilla/5.0' } }
    );
    if (res.ok) {
      const data = await res.json();
      if (data.list && data.list.length > 0 && data.list[0].id) {
        const id = data.list[0].id;
        return {
          videoId: id,
          embedUrl: `http://localhost:${localServerPort}/dm?id=${id}`,
        };
      }
    }
  } catch {
    // Ignore network failures
  }
  return null;
});

ipcMain.handle('media:search-songs', async (_event, query: string) => {
  try {
    const res = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=song&limit=8`,
      { headers: { 'User-Agent': 'Mozilla/5.0' } }
    );
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.results)) {
        return data.results.map((r: any) => ({
          title: r.trackName,
          artist: r.artistName,
          album: r.collectionName || r.trackName,
          coverUrl: (r.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
          previewUrl: r.previewUrl,
          durationMs: r.trackTimeMillis || 180000,
        }));
      }
    }
  } catch {
    // Ignore
  }
  return [];
});

let spotifyWindow: BrowserWindow | null = null;
ipcMain.handle('app:open-spotify-player', async (_event, query?: string) => {
  // Prefer native Spotify Desktop app (supports full DRM playback + live GSMTC sync)
  const nativeUri = query
    ? `spotify:search:${encodeURIComponent(query)}`
    : 'spotify:';
  try {
    await shell.openExternal(nativeUri);
    return true;
  } catch {
    // Fallback to Spotify Web in external default browser (has Widevine DRM)
  }

  const targetUrl = query
    ? `https://open.spotify.com/search/${encodeURIComponent(query)}`
    : 'https://open.spotify.com';

  if (spotifyWindow && !spotifyWindow.isDestroyed()) {
    spotifyWindow.loadURL(targetUrl);
    spotifyWindow.show();
    spotifyWindow.focus();
    return true;
  }

  spotifyWindow = new BrowserWindow({
    width: 1100,
    height: 760,
    title: 'Spotify — AuraSync Integrated Player',
    backgroundColor: '#121212',
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  // Never allow nested popup windows
  spotifyWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('spotify:')) {
      shell.openExternal(url).catch(() => {});
    } else if (url.startsWith('http')) {
      spotifyWindow?.loadURL(url);
    }
    return { action: 'deny' };
  });

  spotifyWindow.loadURL(targetUrl);
  spotifyWindow.on('closed', () => {
    spotifyWindow = null;
  });
  return true;
});

app.whenReady().then(async () => {
  await startLocalAppServer();
  startRustCore();
  ensureSpotifyVolumeWorker();
  createMainWindow();
  createTray();

  powerMonitor.on('suspend', () => {
    mainWindow?.webContents.send('system:suspend');
  });

  powerMonitor.on('resume', () => {
    mainWindow?.webContents.send('system:resume');
  });

  screen.on('display-added', () => {
    mainWindow?.webContents.send('display:changed');
  });

  screen.on('display-removed', () => {
    mainWindow?.webContents.send('display:changed');
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    if (rustCoreProcess) {
      rustCoreProcess.kill();
    }
    app.quit();
  }
});

app.on('before-quit', () => {
  if (rustCoreProcess) {
    rustCoreProcess.kill();
  }
});
