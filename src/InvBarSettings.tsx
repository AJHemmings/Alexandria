import { useEffect, useRef, useState } from 'react';
import { Button, Group, Row, RowStacked, Select, Slider, Stepper, Toggle } from './ui';
import { Popover } from './overlay';
import { useStickyPersisted } from './sticky';
import { INVBAR_FONTS, INVBAR_STYLE_DEFAULT, type InvBarRow, type InvBarStyle } from './invBar';
import { InvBarPill } from './InvBarPill';
import { INVBAR_MODE_KEY, useInvBarStyle, type InvBarMode } from './invBarWindow';

// Settings for the floating inventory bar. The rows are shared: they sit in a popover under the Inventory strip
// (gear button) and in a group on the Appearance settings page. Both write the same saved style, and an open bar
// follows every change live.

// Counts chosen to land in each colour band with the default thresholds, so the preview shows all three.
const SAMPLE: InvBarRow[] = [
  { name: 'Eli', n: 'Eli', u: 42, m: 80 },
  { name: 'Fen', n: 'Fen', u: 66, m: 80 },
  { name: 'Gus', n: 'Gus', u: 74, m: 80 },
];

const SWATCHES = ['#ffffff', '#e5e7eb', '#9ca3af', '#facc15', '#fbbf24', '#fb923c', '#ef4444', '#f87171', '#f472b6', '#c084fc', '#60a5fa', '#22d3ee', '#34d399', '#4ade80', '#a3e635'];

function ColorField({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement | null>(null);
  const menu = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!btn.current?.contains(t) && !menu.current?.contains(t)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [open]);
  return (
    <>
      <button ref={btn} onClick={() => setOpen((o) => !o)} className="le-tap flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-line bg-field hover:border-line-2 transition-colors w-[132px]">
        <span className="w-4 h-4 rounded shrink-0 border border-black/25" style={{ background: value }} />
        <span className="text-[12px] text-fg-2 flex-1 text-left tabular-nums uppercase">{value}</span>
      </button>
      <Popover open={open} anchor={btn} className="rounded-lg border border-line bg-popover shadow-2xl">
        <div ref={menu} className="p-2">
          <div className="grid grid-cols-5 gap-1">
            {SWATCHES.map((c) => (
              <button
                key={c}
                onClick={() => { onChange(c); setOpen(false); }}
                title={c}
                className={`h-5 rounded border ${value === c ? 'border-accent ring-1 ring-accent' : 'border-black/25'}`}
                style={{ background: c }}
              />
            ))}
          </div>
          <label className="mt-2 flex items-center gap-2 text-[11px] text-fg-4">
            Custom
            <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="flex-1 min-w-0 h-6 p-0 border border-line rounded bg-transparent cursor-pointer" />
          </label>
        </div>
      </Popover>
    </>
  );
}

export function InvBarSettingsRows() {
  const [s, set] = useInvBarStyle();
  const [mode] = useStickyPersisted<InvBarMode>(INVBAR_MODE_KEY, 'h');
  // set() normalizes, so a threshold dragged past the other one pushes it along instead of crossing it.
  const patch = (p: Partial<InvBarStyle>) => set({ ...s, ...p });
  return (
    <>
      <div className="px-3.5 py-3 flex items-center justify-center bg-black/30">
        <InvBarPill rows={SAMPLE} mode={mode} style={s} />
      </div>
      <Row label="Text Size">
        <Stepper value={s.size} min={8} max={28} onChange={(v) => patch({ size: v })} />
      </Row>
      <Row label="Font">
        <div className="w-40">
          <Select
            full
            value={s.font || 'Default'}
            onChange={(v) => patch({ font: v === 'Default' ? '' : v })}
            options={['Default', ...INVBAR_FONTS]}
            renderOption={(v) => <span style={{ fontFamily: v === 'Default' ? undefined : `"${v}", sans-serif` }}>{v}</span>}
          />
        </div>
      </Row>
      <Row label="Bold Text">
        <Toggle on={s.bold} onChange={(v) => patch({ bold: v })} />
      </Row>
      <Row label="Black Outline" desc="A hard black edge around the text keeps it readable over the game.">
        <Toggle on={s.outline} onChange={(v) => patch({ outline: v })} />
      </Row>
      <RowStacked label="Brightness" desc="Dims or brightens the whole bar.">
        <Slider value={Math.round(s.brightness * 100)} min={50} max={150} step={5} format={(v) => `${v}%`} onChange={(v) => patch({ brightness: v / 100 })} />
      </RowStacked>
      <RowStacked label="Background Opacity" desc="Lower lets more of the game show through behind the text.">
        <Slider value={Math.round(s.bgOpacity * 100)} min={0} max={100} step={5} format={(v) => `${v}%`} onChange={(v) => patch({ bgOpacity: v / 100 })} />
      </RowStacked>
      <Row label="Normal Color" desc={`Under ${s.warnAt} slots used.`}>
        <ColorField value={s.colorOk} onChange={(v) => patch({ colorOk: v })} />
      </Row>
      <Row label="Getting Full" desc="Slots used where the count changes color.">
        <div className="flex items-center gap-2">
          <Stepper value={s.warnAt} min={1} max={98} onChange={(v) => patch({ warnAt: v })} />
          <ColorField value={s.colorWarn} onChange={(v) => patch({ colorWarn: v })} />
        </div>
      </Row>
      <Row label="Nearly Full" desc="Slots used where it changes again.">
        <div className="flex items-center gap-2">
          <Stepper value={s.fullAt} min={2} max={99} onChange={(v) => patch({ fullAt: v })} />
          <ColorField value={s.colorFull} onChange={(v) => patch({ colorFull: v })} />
        </div>
      </Row>
      <div className="px-3.5 py-2.5 flex justify-end">
        <Button onClick={() => set(INVBAR_STYLE_DEFAULT)}>Reset To Defaults</Button>
      </div>
    </>
  );
}

// The same settings as a group on the Appearance settings page.
export default function InvBarSettings() {
  return (
    <Group title="Inventory Bar">
      <InvBarSettingsRows />
    </Group>
  );
}
