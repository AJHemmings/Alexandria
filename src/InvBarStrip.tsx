import { useState } from 'react';
import { useBoxes } from './bridge';
import { useAnon } from './anonymize';
import { useStickyPersisted } from './sticky';
import { invBarRows } from './invBar';
import { INVBAR_MODE_KEY, openInvBarWindow, setInvBarMode, useInvBarOpen, type InvBarMode } from './invBarWindow';
import { InvBarSettingsRows } from './InvBarSettings';
import { Modal } from './overlay';
import { Segmented } from './ui';

const ICON_BTN = 'shrink-0 grid place-items-center w-8 h-8 rounded-md border bg-field transition-colors';

// Slim strip under the Inventory header: every connected character's Inventory fullness, the settings for the
// floating bar (gear), and the pop-out button (same as the Treasure Pool's) that floats the list over the game.
export default function InvBarStrip() {
  const boxes = useBoxes();
  const anon = useAnon();
  const open = useInvBarOpen();
  const [mode, setMode] = useStickyPersisted<InvBarMode>(INVBAR_MODE_KEY, 'h');
  const [panel, setPanel] = useState(false);
  const rows = invBarRows(boxes, anon);
  // Stay visible while the bar is open even with nobody connected, so the layout can still be changed from here.
  if (rows.length === 0 && !open && !panel) return null;
  return (
    // Top padding only, like the banners below it: the gap above (header's bottom padding + this) and the gap
    // below (the item list's padding) come out equal.
    <div className="shrink-0 px-3 pt-2">
      <div className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5">
        <div className="flex-1 min-w-0 flex flex-wrap items-center gap-x-3 gap-y-0.5">
          {rows.map((r) => (
            <span key={r.name} title={`${anon(r.name)}: ${r.u} of ${r.m} Inventory slots used`} className="text-[11px] tabular-nums whitespace-nowrap">
              <span className="font-semibold text-fg-3">{r.n}</span>{' '}
              <span className="text-fg-2">{r.u}/{r.m}</span>
            </span>
          ))}
        </div>
        <Segmented
          value={mode}
          onChange={(v) => { setMode(v); setInvBarMode(v); }}
          options={[{ v: 'h', label: 'Horizontal' }, { v: 'v', label: 'Vertical' }]}
        />
        <button
          onClick={() => setPanel(true)}
          title="Inventory Bar Settings"
          aria-label="Inventory bar settings"
          className={`${ICON_BTN} border-line text-fg-3 hover:text-fg hover:border-accent/40`}
        >
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>
        </button>
        <button onClick={() => void openInvBarWindow()} title="Pop Out To A Floating Window" aria-label="Pop out inventory bar" className={`${ICON_BTN} border-line text-fg-3 hover:text-fg hover:border-accent/40`}>
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></svg>
        </button>
      </div>
      {/* A modal rather than a dropdown: the settings are taller than the room under the strip, and a modal
          centres in the window and scrolls its own body, so nothing is cut off whatever the window size. Its
          z-50 sits under the font dropdown's menu (z-61), which opens from inside it. */}
      {panel && (
        <Modal onClose={() => setPanel(false)} panelClass="w-[min(94vw,520px)] max-h-[88vh]">
          {(close) => (
            <>
              <div className="shrink-0 flex items-center gap-2 px-3.5 py-2.5 border-b border-line">
                <span className="w-[3px] h-3.5 rounded-sm bg-accent" />
                <span className="text-[11px] font-bold tracking-[0.12em] text-fg uppercase">Inventory Bar Settings</span>
                <button onClick={close} aria-label="Close settings" title="Close" className="ml-auto w-5 h-5 grid place-items-center rounded text-fg-4 hover:text-fg hover:bg-line transition-colors">
                  <svg width="11" height="11" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="1.4"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7" /></svg>
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-line">
                <InvBarSettingsRows />
              </div>
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
