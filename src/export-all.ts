/**
 * Export all data, for CAL Audio Analyzer 3 (which imports it in Tools → About & data → Import from 2.x): the
 * settings (microphones and their calibrations, presets, workspaces, themes, the measurement setup and everything
 * else), the stored traces, the noise log and, when asked, the music playlist's songs. One JSON file.
 */
import type { App } from './app';
import { downloadText } from './session';

export const EXPORT_FORMAT = 'cal-audio-analyzer-2-export';

/** What is stored under a key (null when nothing or unreadable). */
function stored(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** A song's file extension from its type (3.0 decodes by the file's type). */
function extension(type: string): string {
  const t = type.toLowerCase();
  if (t.includes('mpeg') || t.includes('mp3')) return 'mp3';
  if (t.includes('wav')) return 'wav';
  if (t.includes('flac')) return 'flac';
  if (t.includes('ogg') || t.includes('opus')) return 'ogg';
  if (t.includes('aiff')) return 'aiff';
  if (t.includes('mp4') || t.includes('m4a') || t.includes('aac')) return 'm4a';
  return 'mp3';
}

/** A file's contents as base64. */
function base64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/** The playlist's songs, from the browser's database. */
async function songs(): Promise<unknown[]> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open('cal-playlist', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('tracks', { keyPath: 'id' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  try {
    const all = await new Promise<Array<{ id: string; name: string; duration?: number; blob: Blob }>>((resolve, reject) => {
      const r = db.transaction('tracks').objectStore('tracks').getAll();
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    const out = [];
    for (const t of all) {
      if (!(t.blob instanceof Blob)) continue;
      out.push({ id: t.id, name: t.name, duration: t.duration ?? 0, file: `${t.name}.${extension(t.blob.type)}`, data: await base64(t.blob) });
    }
    return out;
  } finally {
    db.close();
  }
}

/** Build the file and offer it for saving. */
export async function exportAllData(app: App, withSongs: boolean): Promise<void> {
  const data = {
    format: EXPORT_FORMAT,
    formatVersion: 1,
    app: `CAL Audio Analyzer ${__APP_VERSION__}`,
    exported: new Date().toISOString(),
    settings: app.settings,
    traces: stored('cal-analyzer-traces-v1') ?? [],
    noiseLog: stored('cal-analyzer-log-v1'),
    songs: withSongs ? await songs().catch(() => []) : [],
  };
  downloadText(`CAL-Audio-Analyzer-2-data-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data));
}
