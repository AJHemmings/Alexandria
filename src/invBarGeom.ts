import { invoke } from '@tauri-apps/api/core';
import { appDataPath, inTauri } from './bridge';

// Persisted position (logical px) of the floating inventory bar. Its size is not stored: the window sizes itself
// to fit the text. Own file so it survives closing the bar and full app restarts, and is readable from the main
// window (which opens the bar) and the bar window itself (which saves it).
export type InvBarGeom = { x: number; y: number };

const FILE = 'invbar_geom.json';

export async function loadInvBarGeom(): Promise<InvBarGeom | null> {
  if (!inTauri) return null;
  try {
    const txt = await invoke<string>('read_text_file', { path: await appDataPath(FILE) });
    const g = JSON.parse(txt);
    if (g && [g.x, g.y].every((n) => typeof n === 'number' && isFinite(n))) return { x: g.x, y: g.y };
  } catch { /* none saved yet */ }
  return null;
}

export async function saveInvBarGeom(g: InvBarGeom): Promise<void> {
  if (!inTauri) return;
  try { await invoke('write_text_file', { path: await appDataPath(FILE), contents: JSON.stringify(g) }); } catch { /* ignore */ }
}
