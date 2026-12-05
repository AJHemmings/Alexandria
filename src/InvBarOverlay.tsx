import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { getCurrentWindow, availableMonitors } from '@tauri-apps/api/window';
import { PhysicalPosition, PhysicalSize } from '@tauri-apps/api/dpi';
import { invoke } from '@tauri-apps/api/core';
import { appLocalDataDir } from '@tauri-apps/api/path';
import { listen } from '@tauri-apps/api/event';
import { inTauri, broadcastSync, useBoxes } from './bridge';
import { useStickyPersisted } from './sticky';
import { useSettings } from './settings';
import { useAnon } from './anonymize';
import { invBarRows, normInvBarStyle, type InvBarStyle } from './invBar';
import { saveInvBarGeom } from './invBarGeom';
import { InvBarPill } from './InvBarPill';
import { INVBAR_MODE_EVENT, INVBAR_MODE_KEY, INVBAR_STYLE_EVENT, type InvBarMode } from './invBarWindow';

// What the bar's sizing did on this machine, newest last, written to invbar.log in the app data folder. A bar that
// ends up clipped is otherwise a silent failure: every window call below is allowed to fail without a message.
const trace: string[] = [];
let traceTimer: number | undefined;
function traceInvBar(line: string) {
  trace.push(`${new Date().toISOString().slice(11, 23)} ${line}`);
  if (trace.length > 60) trace.shift();
  if (!inTauri) return;
  if (traceTimer) window.clearTimeout(traceTimer);
  traceTimer = window.setTimeout(async () => {
    try {
      const base = (await appLocalDataDir()).replace(/[\\/]+$/, '');
      await invoke('write_text_file', { path: `${base}/invbar.log`, contents: trace.join('\n') + '\n' });
    } catch { /* ignore */ }
  }, 400);
}

type Pt = { x: number; y: number };
// Everything is in physical pixels except the pointer, which arrives in CSS pixels and is scaled by `dpr`.
type Drag = { sx: number; sy: number; wx: number; wy: number; dpr: number };
type Bounds = { x0: number; y0: number; x1: number; y1: number };

// Contents of the floating inventory bar window. The window resizes itself to hug the pill (a transparent window
// would otherwise keep swallowing clicks over the game around a small bar), and the pill is moved by our own
// drag handler rather than the OS one: the OS drag keeps a window out of the taskbar zone, so the bar could not
// be parked along the very bottom edge of a borderless-fullscreen game, where the chat box sits just above.
export default function InvBarOverlay() {
  const win = useMemo(() => (inTauri ? getCurrentWindow() : null), []);
  const boxes = useBoxes();
  const anon = useAnon();
  const box = useRef<HTMLDivElement>(null);
  const fitRef = useRef<(() => void) | null>(null);

  // Layout and look: the saved values on open, then whatever the main window pushes. Never written from here.
  const [saved] = useStickyPersisted<InvBarMode>(INVBAR_MODE_KEY, 'h');
  const [pushedMode, setPushedMode] = useState<InvBarMode | null>(null);
  const mode = pushedMode ?? saved;
  const savedStyle = useSettings().invBar;
  const [pushedStyle, setPushedStyle] = useState<InvBarStyle | null>(null);
  const style = pushedStyle ?? savedStyle;
  useEffect(() => {
    if (!inTauri) return;
    let dead = false;
    const uns: (() => void)[] = [];
    const keep = (p: Promise<() => void>) => { void p.then((u) => { if (dead) u(); else uns.push(u); }); };
    keep(listen<string>(INVBAR_MODE_EVENT, (e) => setPushedMode(e.payload === 'v' ? 'v' : 'h')));
    keep(listen<unknown>(INVBAR_STYLE_EVENT, (e) => setPushedStyle(normInvBarStyle(e.payload))));
    return () => { dead = true; uns.forEach((u) => u()); };
  }, []);

  // A fresh window starts with an empty store; ask every game client to resend, as the pool pop-out does.
  const connKey = boxes.map((b) => b.conn).sort((a, b) => a - b).join(',');
  useEffect(() => {
    if (!connKey) return;
    void broadcastSync();
    const t = window.setTimeout(() => void broadcastSync(), 1200);
    return () => window.clearTimeout(t);
  }, [connKey]);

  // Fit the window to the pill whenever it changes size (names, counts, layout, text size, font).
  // The size is requested in physical pixels from the webview's own devicePixelRatio, so it matches what the page
  // actually draws even if the window toolkit's DPI scale and the webview's disagree (mixed-DPI monitors,
  // fractional scaling). After each resize the real window and page-viewport sizes are read back; if the pill is
  // still clipped the request grows by the shortfall and is sent again (up to 3 times). Each pass is logged.
  useEffect(() => {
    const el = box.current;
    if (!win || !el) return;
    let dead = false;
    let running = false;
    let rerun = false;
    const need = () => {
      const r = el.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      return { w: Math.ceil(r.width * dpr), h: Math.ceil(r.height * dpr), cssW: r.width, cssH: r.height, dpr };
    };
    const fit = async () => {
      if (running) { rerun = true; return; }
      running = true;
      try {
        do {
          rerun = false;
          let n = need();
          if (!(n.w > 0 && n.h > 0)) break;
          let reqW = n.w;
          let reqH = n.h;
          const sf = await win.scaleFactor().catch(() => 0);
          for (let attempt = 0; attempt < 3 && !dead; attempt++) {
            await win.setSize(new PhysicalSize(reqW, reqH)).catch((e) => traceInvBar(`setSize failed: ${String(e)}`));
            await new Promise((res) => window.setTimeout(res, 120));
            const got = await win.innerSize().catch(() => null);
            n = need();
            const viewW = window.innerWidth;
            const viewH = window.innerHeight;
            traceInvBar(`try ${attempt}: pill ${n.cssW.toFixed(1)}x${n.cssH.toFixed(1)}css dpr ${n.dpr} toolkit-scale ${sf} asked ${reqW}x${reqH}px got ${got ? `${got.width}x${got.height}` : '?'}px viewport ${viewW}x${viewH}css`);
            if (!got) break;
            const shortW = Math.max(0, n.w - got.width, Math.ceil((n.cssW - viewW - 1) * n.dpr));
            const shortH = Math.max(0, n.h - got.height, Math.ceil((n.cssH - viewH - 1) * n.dpr));
            if (shortW === 0 && shortH === 0) break;
            reqW = got.width + shortW;
            reqH = got.height + shortH;
          }
        } while (rerun && !dead);
      } finally { running = false; }
    };
    fitRef.current = () => { void fit(); };
    void fit();
    void document.fonts?.ready.then(() => { if (!dead) void fit(); });
    const settle = window.setTimeout(() => { if (!dead) void fit(); }, 800);
    const ro = new ResizeObserver(() => { void fit(); });
    ro.observe(el);
    return () => { dead = true; fitRef.current = null; window.clearTimeout(settle); ro.disconnect(); };
  }, [win]);

  // The resize observer is the main trigger, but anything that changes the pill (a name, a count, the layout, the
  // text size, the font) also asks for a fit directly, so the window follows even if the observer callback is late.
  const rows = invBarRows(boxes, anon);
  const contentKey = `${mode}|${JSON.stringify(style)}|${rows.map((r) => `${r.n}${r.u}/${r.m}`).join(',')}`;
  useEffect(() => {
    const t = window.setTimeout(() => fitRef.current?.(), 80);
    return () => window.clearTimeout(t);
  }, [contentKey]);

  // Where the window is (physical px), kept current from move events so a drag can start without an async read,
  // and saved (logical px) so the bar reopens where it was left.
  const pos = useRef<Pt | null>(null);
  useEffect(() => {
    if (!win) return;
    let timer: number | undefined;
    const save = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(async () => {
        try {
          const sf = await win.scaleFactor();
          const p = await win.outerPosition();
          void saveInvBarGeom({ x: Math.round(p.x / sf), y: Math.round(p.y / sf) });
        } catch { /* ignore */ }
      }, 500);
    };
    void win.outerPosition().then((p) => { if (!pos.current) pos.current = { x: p.x, y: p.y }; }).catch(() => {});
    let un: (() => void) | undefined;
    win.onMoved((e) => { pos.current = { x: e.payload.x, y: e.payload.y }; save(); }).then((u) => { un = u; }).catch(() => {});
    return () => { if (timer) window.clearTimeout(timer); un?.(); };
  }, [win]);

  // Drag: the pointer moves the window with setPosition. Requests are coalesced so only the latest target is
  // sent while one is still in flight. The bar may go anywhere on the desktop (any monitor, right to the edge)
  // but not off it entirely.
  const drag = useRef<Drag | null>(null);
  const bounds = useRef<Bounds | null>(null);
  const target = useRef<Pt | null>(null);
  const sending = useRef(false);
  const pump = () => {
    if (sending.current || !target.current || !win) return;
    const t = target.current;
    target.current = null;
    sending.current = true;
    win.setPosition(new PhysicalPosition(t.x, t.y)).catch(() => {}).finally(() => { sending.current = false; pump(); });
  };
  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (!win || e.button !== 0 || !pos.current || (e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { sx: e.screenX, sy: e.screenY, wx: pos.current.x, wy: pos.current.y, dpr: window.devicePixelRatio || 1 };
    void availableMonitors().then((ms) => {
      if (!ms.length) return;
      bounds.current = {
        x0: Math.min(...ms.map((m) => m.position.x)),
        y0: Math.min(...ms.map((m) => m.position.y)),
        x1: Math.max(...ms.map((m) => m.position.x + m.size.width)),
        y1: Math.max(...ms.map((m) => m.position.y + m.size.height)),
      };
    }).catch(() => {});
  };
  const onPointerMove = (e: RPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    let x = d.wx + (e.screenX - d.sx) * d.dpr;
    let y = d.wy + (e.screenY - d.sy) * d.dpr;
    const b = bounds.current;
    const r = box.current?.getBoundingClientRect();
    if (b && r) {
      x = Math.min(Math.max(x, b.x0), Math.max(b.x0, b.x1 - r.width * d.dpr));
      y = Math.min(Math.max(y, b.y0), Math.max(b.y0, b.y1 - r.height * d.dpr));
    }
    target.current = { x: Math.round(x), y: Math.round(y) };
    pump();
  };
  const endDrag = (e: RPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };

  return (
    <InvBarPill
      rows={rows}
      mode={mode}
      style={style}
      pillRef={box}
      drag={{ onPointerDown, onPointerMove, onPointerUp: endDrag, onPointerCancel: endDrag }}
      onClose={win ? () => void win.close() : undefined}
    />
  );
}
