import { invoke } from '@tauri-apps/api/core';
import { appLocalDataDir } from '@tauri-apps/api/path';

// A short trace of the auction-listing refresh, kept in ah_refresh.log in the app data folder: when the Listings tab
// asked a character for its slots, and when the game's answer arrived and how long it took. The app's rolling debug
// log only holds about the last twenty minutes, so this file is what lets a refresh be checked the next day. It
// keeps the last 200 lines across restarts. Only the main window writes it (the pop-out windows also receive the
// same frames and would overwrite it).
const MAIN_WINDOW = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window && !/^#(pool|gearsets?|invbar)/.test(location.hash);
const MAX_LINES = 200;
let lines: string[] | null = null;
let seeding: Promise<void> | null = null;
let timer: number | undefined;

async function path(): Promise<string> {
  return `${(await appLocalDataDir()).replace(/[\\/]+$/, '')}/ah_refresh.log`;
}

function seed(): Promise<void> {
  if (!seeding) {
    seeding = (async () => {
      let old: string[] = [];
      try { old = (await invoke<string>('read_text_file', { path: await path() })).split('\n').filter(Boolean); } catch { /* first run */ }
      lines = [...old, ...(lines ?? [])].slice(-MAX_LINES);
    })();
  }
  return seeding;
}

export function ahTrace(msg: string) {
  if (!MAIN_WINDOW) return;
  (lines ??= []).push(`${new Date().toISOString().slice(0, 23)}Z ${msg}`);
  if (timer) window.clearTimeout(timer);
  timer = window.setTimeout(async () => {
    try {
      await seed();
      if (lines && lines.length > MAX_LINES) lines = lines.slice(-MAX_LINES);
      await invoke('write_text_file', { path: await path(), contents: `${(lines ?? []).join('\n')}\n` });
    } catch { /* ignore */ }
  }, 600);
}
