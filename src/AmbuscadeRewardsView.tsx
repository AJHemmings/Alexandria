import { useEffect, useMemo, useState } from 'react';
import { useKnownCharacters, useAvailableIcons, useAmbCheck, broadcastCurrency, requestCurrency, type InvBag } from './bridge';
import { CharacterSelect, SectionTabs, Stepper, Group } from './ui';
import { Icon } from './ShopView';
import { useItemNames } from './itemNames';
import { useStickyChar, useStickyPersisted } from './sticky';
import { useSettings } from './settings';
import { AMBUSCADE_ITEMS, AMBUSCADE_MILESTONES, type AmbuscadeItem, type AmbuscadeMilestone } from './ambuscadeCatalog';

const AMB_NPC = { name: 'Gorpa-Masorpa', zone: 249 };

function ambLocOk(zone: number | undefined, fixedNear: string[] | undefined, experimental: boolean): boolean {
  return experimental ? zone === AMB_NPC.zone : !!fixedNear?.includes(AMB_NPC.name);
}

function useNameResolver() {
  const db = useItemNames();
  const nameId = useMemo(() => {
    const m = new Map<string, number>();
    for (const it of db) { const k = it.n.toLowerCase(); if (!m.has(k)) m.set(k, it.id); }
    return m;
  }, [db]);
  return useMemo(() => ({
    idOf: (n: string) => nameId.get(n.toLowerCase()),
  }), [nameId]);
}

function itemCount(inv: InvBag[] | undefined, name: string): number {
  const lc = name.toLowerCase();
  let total = 0;
  for (const bag of inv ?? []) for (const it of bag.items) if (it.n.toLowerCase() === lc) total += it.c;
  return total;
}

function currencyValue(list: { n: string; v: number }[] | undefined, name: string): number {
  return list?.find((e) => e.n === name)?.v ?? 0;
}

function RewardRow({ item, currency, owned, id, iconSet, armed, liveRemaining, onCheck }: {
  item: AmbuscadeItem;
  currency: 'hallmarks' | 'gallantry';
  owned: number;
  id?: number;
  iconSet: Set<number>;
  armed: boolean;
  liveRemaining?: number;
  onCheck: () => void;
}) {
  const [qty, setQty] = useState(1);
  const cost = currency === 'hallmarks' ? item.hmCost : item.galCost;
  const staticLimit = currency === 'hallmarks' ? item.hmLimit : item.galLimit;
  if (cost == null || staticLimit == null) return null;
  const limit = liveRemaining ?? staticLimit;
  const done = liveRemaining != null && liveRemaining <= 0;
  return (
    <div className="flex items-center gap-3 px-3 py-2 hover:bg-field transition-colors">
      <Icon id={id ?? 0} n={item.name} iconSet={iconSet} />
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-semibold text-fg truncate">{item.name}</div>
        <div className="text-[11px] tabular-nums text-fg-4">
          {cost.toLocaleString()} {currency === 'hallmarks' ? 'HM' : 'GAL'} · owned {owned} ·{' '}
          {liveRemaining != null ? `${liveRemaining.toLocaleString()} left this month (live)` : `limit ${staticLimit.toLocaleString()}/mo`}
        </div>
      </div>
      {done ? (
        <span className="shrink-0 text-[12px] font-bold text-emerald-300">Done</span>
      ) : (
        <>
          <Stepper value={qty} min={1} max={Math.max(1, limit)} onChange={setQty} className="shrink-0" />
          <button
            onClick={onCheck}
            disabled={armed}
            title={armed ? 'Waiting — select this item at Gorpa in-game now (Enter, do NOT confirm)' : 'Check your live remaining allotment — select this item at Gorpa in-game to reveal it'}
            className="le-tap shrink-0 px-3 py-1.5 text-[12px] font-bold rounded-md border border-line bg-field text-fg-2 enabled:hover:text-fg disabled:opacity-50 transition-colors"
          >
            {armed ? 'Waiting…' : liveRemaining != null ? 'Recheck' : 'Check'}
          </button>
        </>
      )}
    </div>
  );
}

function MilestoneRow({ milestone, id, iconSet, current }: { milestone: AmbuscadeMilestone; id?: number; iconSet: Set<number>; current: number }) {
  const eligible = current >= milestone.threshold;
  return (
    <div className="flex items-center gap-3 px-3 py-2 hover:bg-field transition-colors">
      <Icon id={id ?? 0} n={milestone.name} iconSet={iconSet} />
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-semibold text-fg truncate">{milestone.name}</div>
        <div className={`text-[11px] tabular-nums ${eligible ? 'text-fg-4' : 'text-red-400'}`}>
          {milestone.threshold.toLocaleString()} Total Hallmarks{!eligible ? ` · need ${(milestone.threshold - current).toLocaleString()} more` : ''}
        </div>
      </div>
      <button
        disabled
        title={eligible ? 'Coming soon — pending live packet capture (see plan Task 6)' : 'Not yet eligible'}
        className="le-tap shrink-0 px-3 py-1.5 text-[12px] font-bold rounded-md bg-accent text-on-accent enabled:hover:opacity-90 disabled:opacity-40 transition-opacity"
      >
        Claim
      </button>
    </div>
  );
}

const AMBCHECK_WINDOW_MS = 30000;

export default function AmbuscadeRewardsView() {
  const known = useKnownCharacters();
  const iconSet = useAvailableIcons();
  const res = useNameResolver();
  const exp = useSettings().experimentalFeatures;
  const ambCheck = useAmbCheck();
  const [name, setName] = useStickyChar();
  const [tab, setTab] = useStickyPersisted<'total' | 'hallmarks' | 'gallantry'>('amb.tab', 'hallmarks');
  const [armed, setArmed] = useState<{ key: string; limit: number; at: number } | null>(null);
  const [liveRemaining, setLiveRemaining] = useState<Record<string, number>>({});

  const online = useMemo(() => known.filter((c) => c.online && c.conn != null), [known]);
  const active = online.find((c) => c.name === name) ?? online[0];
  const conn = active?.conn;

  // The game only pushes Hallmarks / Badges of Gallantry / Total Hallmarks when the in-game currency screen
  // opens, so ask for them as the tab opens and again when the selected character changes.
  useEffect(() => { void broadcastCurrency(); }, []);
  useEffect(() => { if (conn != null) requestCurrency(conn); }, [conn]);

  useEffect(() => {
    if (!armed || !ambCheck) return;
    if (ambCheck.conn !== conn) return;
    if (ambCheck.at <= armed.at || ambCheck.at - armed.at > AMBCHECK_WINDOW_MS) return;
    setLiveRemaining((m) => ({ ...m, [armed.key]: Math.max(0, armed.limit - ambCheck.used) }));
    setArmed(null);
  }, [ambCheck, armed, conn]);

  useEffect(() => {
    if (!armed) return;
    const key = armed.key;
    const at = armed.at;
    const t = setTimeout(() => setArmed((a) => (a && a.key === key && a.at === at ? null : a)), AMBCHECK_WINDOW_MS);
    return () => clearTimeout(t);
  }, [armed]);

  if (online.length === 0) {
    return (
      <div className="h-full grid place-items-center">
        <div className="text-center max-w-sm">
          <div className="text-[15px] font-bold text-fg mb-1">No Connected Characters</div>
          <div className="text-[12px] text-fg-4 leading-relaxed">Load the Alexandria addon in-game to browse Ambuscade Rewards here.</div>
        </div>
      </div>
    );
  }

  const inv = active?.inv;
  const cur = active?.cur;
  const inZone = ambLocOk(active?.zone, active?.fixedNear, exp);
  const hallmarks = currencyValue(cur?.list, 'Hallmarks');
  const gallantry = currencyValue(cur?.list, 'Badges of Gallantry');
  const totalHallmarks = currencyValue(cur?.list, 'Total Hallmarks');

  return (
    <div className="h-full flex flex-col">
      <div className="shrink-0 px-4 pt-4 pb-3 border-b border-line flex items-center gap-2">
        <div className="flex-1 min-w-0"><CharacterSelect value={active?.name ?? ''} onChange={setName} chars={online} /></div>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto p-4">
        {!inZone && (
          <div className="mb-3 px-3 py-2 rounded-lg border border-amber-500/40 bg-amber-500/10 text-[12px] text-amber-200">
            Not near Gorpa-Masorpa — costs and limits are still browsable here.
          </div>
        )}
        <Group title="Currency">
          <div className="px-3.5 py-3 flex gap-5">
            <div><div className="text-[10px] font-bold uppercase tracking-wide text-fg-4">Hallmarks</div><div className="text-[15px] font-bold text-fg tabular-nums">{hallmarks.toLocaleString()}</div></div>
            <div><div className="text-[10px] font-bold uppercase tracking-wide text-fg-4">Badges of Gallantry</div><div className="text-[15px] font-bold text-fg tabular-nums">{gallantry.toLocaleString()}</div></div>
            <div><div className="text-[10px] font-bold uppercase tracking-wide text-fg-4">Total Hallmarks</div><div className="text-[15px] font-bold text-fg tabular-nums">{totalHallmarks.toLocaleString()}</div></div>
          </div>
        </Group>
        <div className="my-3"><SectionTabs value={tab} onChange={setTab} tabs={[{ id: 'total', label: 'Total Hallmarks' }, { id: 'hallmarks', label: 'Hallmarks' }, { id: 'gallantry', label: 'Gallantry' }]} /></div>
        {tab === 'total' ? (
          <div className="flex flex-col">
            {AMBUSCADE_MILESTONES.map((m) => (
              <MilestoneRow key={m.name} milestone={m} id={res.idOf(m.name)} iconSet={iconSet} current={totalHallmarks} />
            ))}
          </div>
        ) : (
          <div className="flex flex-col">
            {AMBUSCADE_ITEMS.filter((it) => (tab === 'hallmarks' ? it.hmCost != null : it.galCost != null)).map((it) => {
              const staticLimit = tab === 'hallmarks' ? it.hmLimit : it.galLimit;
              const key = `${tab}:${it.name}`;
              return (
                <RewardRow
                  key={it.name}
                  item={it}
                  currency={tab}
                  owned={itemCount(inv, it.name)}
                  id={res.idOf(it.name)}
                  iconSet={iconSet}
                  armed={armed?.key === key}
                  liveRemaining={liveRemaining[key]}
                  onCheck={() => staticLimit != null && setArmed({ key, limit: staticLimit, at: Date.now() })}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
