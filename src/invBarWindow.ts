import { useSyncExternalStore } from 'react';
import { WebviewWindow } from '@tauri-apps/api/webviewWindow';
import { emit } from '@tauri-apps/api/event';
import { inTauri } from './bridge';
import { setStickyPersisted } from './sticky';
import { getSettings, setSettings, useSettings } from './settings';
import { normInvBarStyle, type InvBarStyle } from './invBar';
import { loadInvBarGeom } from './invBarGeom';

// Floating inventory bar: a small always-on-top window listing each connected character's Inventory fullness.
// Same shape as the other pop-out windows (own webview, #hash route, open state tracked from the main window).
export type InvBarMode = 'h' | 'v';

const LABEL = 'invbar';
export const INVBAR_OPEN_KEY = 'invbar.overlay.wasopen';
// Horizontal / vertical layout. Only the main window writes it; the bar window reads it on open and is told
// about later changes through MODE_EVENT, so the two windows never write the same sticky file.
export const INVBAR_MODE_KEY = 'invbar.mode';
export const INVBAR_MODE_EVENT = 'invbar:mode';
// Look of the bar (colours, size, font...). Saved in app settings; a change is also pushed to an open bar
// through STYLE_EVENT, since the bar window only reads the settings file when it opens.
export const INVBAR_STYLE_EVENT = 'invbar:style';

export function isInvBarWindow(): boolean {
  try { return location.hash.replace(/^#/, '') === 'invbar'; } catch { return false; }
}

// Reactive open-state for the Inventory strip. Mirrored into the sticky store so the next launch can reopen the
// bar if it was open when the app closed.
let openState = false;
const openSubs = new Set<() => void>();
function setOpenState(v: boolean) {
  openState = v;
  setStickyPersisted(INVBAR_OPEN_KEY, v);
  openSubs.forEach((f) => f());
}
export function useInvBarOpen(): boolean {
  return useSyncExternalStore((cb) => { openSubs.add(cb); return () => openSubs.delete(cb); }, () => openState, () => openState);
}

// Registered from the MAIN window (which stays alive) so the flag survives the bar window being destroyed.
async function trackOpenState() {
  setOpenState(true);
  try {
    const w = await WebviewWindow.getByLabel(LABEL);
    await w?.onCloseRequested(() => { setOpenState(false); });
  } catch { /* best effort */ }
}

export async function openInvBarWindow() {
  if (!inTauri) return;
  try {
    const existing = await WebviewWindow.getByLabel(LABEL);
    if (existing) { await existing.show(); void trackOpenState(); return; }
  } catch { /* not open yet */ }
  const g = await loadInvBarGeom();
  const w = new WebviewWindow(LABEL, {
    url: 'index.html#invbar',
    title: 'Inventory Bar',
    // Placeholder size: the bar measures its own text and resizes the window to fit as soon as it renders.
    width: 240,
    height: 22,
    x: g?.x ?? 40,
    y: g?.y ?? 240,
    decorations: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    shadow: false,
    // Popping up must not pull keyboard focus away from the game.
    focus: false,
    visible: true,
  });
  void w.once('tauri://error', () => {});
  void w.once('tauri://created', () => { void trackOpenState(); });
}

// Tell an open bar to switch layout now (the persisted value is what a freshly opened bar starts from).
export function setInvBarMode(mode: InvBarMode) {
  if (inTauri) void emit(INVBAR_MODE_EVENT, mode).catch(() => {});
}

// Save a new look and show it on an open bar straight away. Call from the main window only.
export function setInvBarStyle(next: InvBarStyle) {
  const style = normInvBarStyle(next);
  setSettings({ ...getSettings(), invBar: style });
  if (inTauri) void emit(INVBAR_STYLE_EVENT, style).catch(() => {});
}

export function useInvBarStyle(): [InvBarStyle, (next: InvBarStyle) => void] {
  return [useSettings().invBar, setInvBarStyle];
}
