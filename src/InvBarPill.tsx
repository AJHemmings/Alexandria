import type { CSSProperties, PointerEventHandler, Ref } from 'react';
import { invLevelColor, type InvBarRow, type InvBarStyle } from './invBar';
import type { InvBarMode } from './invBarWindow';

// Crisp 1px black outline: the same shadow in all eight directions. Text over a see-through window is drawn with
// grayscale smoothing and reads soft against the game behind it; the outline gives it a hard edge.
const OUTLINE = ['-1px 0', '1px 0', '0 -1px', '0 1px', '-1px -1px', '1px -1px', '-1px 1px', '1px 1px'].map((o) => `${o} 0 #000`).join(', ');

export type PillDrag = {
  onPointerDown: PointerEventHandler<HTMLDivElement>;
  onPointerMove: PointerEventHandler<HTMLDivElement>;
  onPointerUp: PointerEventHandler<HTMLDivElement>;
  onPointerCancel: PointerEventHandler<HTMLDivElement>;
};

// The bar itself: `Eli 51/80` per character, in one row or one column, drawn from an InvBarStyle. Shared by the
// floating bar window (which adds dragging and a close button) and the live preview in the settings.
export function InvBarPill({ rows, mode, style, pillRef, drag, onClose }: {
  rows: InvBarRow[];
  mode: InvBarMode;
  style: InvBarStyle;
  pillRef?: Ref<HTMLDivElement>;
  drag?: PillDrag;
  onClose?: () => void;
}) {
  const look: CSSProperties = {
    fontSize: style.size,
    lineHeight: `${style.size + 3}px`,
    fontFamily: style.font ? `"${style.font}", sans-serif` : undefined,
    textShadow: style.outline ? OUTLINE : undefined,
    filter: style.brightness === 1 ? undefined : `brightness(${style.brightness})`,
    backgroundColor: `rgb(from var(--glass-surface-raised) r g b / ${style.bgOpacity})`,
    borderColor: `rgb(from var(--color-line) r g b / ${style.bgOpacity})`,
  };
  return (
    <div
      ref={pillRef}
      {...drag}
      style={look}
      className={`group w-max flex items-start gap-1.5 rounded-md border px-2 py-[2px] select-none touch-none ${drag ? 'cursor-move' : ''}`}
    >
      <div className={mode === 'v' ? 'flex flex-col' : 'flex items-center gap-x-2.5'}>
        {rows.length === 0 && <span className="whitespace-nowrap text-fg-4">No characters connected</span>}
        {rows.map((r) => (
          <span key={r.name} className="whitespace-nowrap tabular-nums">
            <span className="text-fg-3" style={{ fontWeight: style.bold ? 700 : 600 }}>{r.n}</span>{' '}
            <span style={{ color: invLevelColor(r.u, style), fontWeight: style.bold ? 700 : 400 }}>{r.u}/{r.m}</span>
          </span>
        ))}
      </div>
      {onClose && (
        <button onClick={onClose} aria-label="Close inventory bar" title="Close" className="shrink-0 -mr-1 w-3.5 h-3.5 grid place-items-center rounded text-fg-4 opacity-0 group-hover:opacity-100 hover:text-red-400 transition-opacity cursor-pointer">
          <svg width="9" height="9" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="1.4"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7" /></svg>
        </button>
      )}
    </div>
  );
}
