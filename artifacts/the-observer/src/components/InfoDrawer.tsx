import { useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import * as Tabs from '@radix-ui/react-tabs';
import { ChevronDown, Play, RotateCcw, Trash2, X } from 'lucide-react';
import { sfx } from '@/audio/sfx';
import {
  buildRules,
  CLUSTER_PAYTABLE,
  CLUSTER_SIZE_STEPS,
  FEATURE_ORDER,
  FEATURES,
  featureShare,
  formatCredits,
  getPayoutPreset,
  HIGGS_MASS_MULTIPLIERS,
  isParticleSymbol,
  LINE_PAYTABLE,
  PAYLINES,
  REALITIES,
  REALITY_INFO,
  REALITY_SYMBOLS,
  REGULAR_SYMBOLS,
  RING_PAYTABLE,
  SYMBOLS,
  useGame,
  weightBreakdown,
  type FeatureId,
  type MotionPreference,
} from '@/game';
import { SymbolArt } from './symbols/SymbolArt';
import { ResetCredits } from './ResetCredits';

export type InfoTab = 'explore' | 'paytable' | 'rules' | 'session' | 'history' | 'settings';

const TABS: { id: InfoTab; label: string }[] = [
  { id: 'explore', label: 'Explore Features' },
  { id: 'paytable', label: 'Paytable' },
  { id: 'rules', label: 'Rules' },
  { id: 'session', label: 'Session' },
  { id: 'history', label: 'History' },
  { id: 'settings', label: 'Settings' },
];

interface Props {
  open: boolean;
  tab: InfoTab;
  onOpenChange: (open: boolean) => void;
  onTabChange: (tab: InfoTab) => void;
}

export function InfoDrawer({ open, tab, onOpenChange, onTabChange }: Props) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="drawer-overlay fixed inset-0 z-40" />
        <Dialog.Content
          className="drawer fixed inset-x-0 bottom-0 z-40 flex max-h-[88dvh] flex-col rounded-t-3xl md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[480px] md:rounded-none md:rounded-l-3xl"
          aria-describedby={undefined}
        >
          <Tabs.Root value={tab} onValueChange={(v) => onTabChange(v as InfoTab)} className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center justify-between px-5 pt-4">
              <Dialog.Title className="font-display text-2xl italic" style={{ color: 'var(--starlight)' }}>
                The Observatory
              </Dialog.Title>
              <Dialog.Close className="icon-btn" aria-label="Close panel" data-testid="button-close-drawer">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>
            <Tabs.List aria-label="Information" className="scroll-thin mt-3 flex gap-1 overflow-x-auto px-4 pb-3">
              {TABS.map((t) => (
                <Tabs.Trigger key={t.id} value={t.id} className="tab-trigger" data-testid={`tab-${t.id}`}>
                  {t.label}
                </Tabs.Trigger>
              ))}
            </Tabs.List>
            <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-5 pb-8 text-sm" style={{ color: 'var(--mist)' }}>
              <Tabs.Content value="explore"><ExploreTab onLaunch={() => onOpenChange(false)} /></Tabs.Content>
              <Tabs.Content value="paytable"><PaytableTab /></Tabs.Content>
              <Tabs.Content value="rules"><RulesTab /></Tabs.Content>
              <Tabs.Content value="session"><SessionTab /></Tabs.Content>
              <Tabs.Content value="history"><HistoryTab /></Tabs.Content>
              <Tabs.Content value="settings"><SettingsTab /></Tabs.Content>
            </div>
          </Tabs.Root>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function H({ children }: { children: ReactNode }) {
  return <h3 className="font-display mb-2 mt-6 text-xl italic first:mt-2" style={{ color: 'var(--starlight)' }}>{children}</h3>;
}

function Note({ children, tone = 'teal' }: { children: ReactNode; tone?: 'teal' | 'gold' }) {
  const c = tone === 'teal' ? 'rgba(46,242,224,0.35)' : 'rgba(242,181,68,0.35)';
  return <div className="mt-2 rounded-xl border px-3 py-2 text-xs leading-relaxed" style={{ borderColor: c, background: 'rgba(12,14,24,0.6)' }}>{children}</div>;
}

const pct = (p: number) => `${(p * 100).toFixed(2)}%`;

/* ------------------------------------------------------------------ Explore */
function ExploreTab({ onLaunch }: { onLaunch: () => void }) {
  const { state, actions } = useGame();
  const enabled = state.phase === 'idle' && state.preview === null;
  const launch = (id: FeatureId) => {
    sfx.play('click');
    onLaunch();
    window.setTimeout(() => actions.startPreview(id), 180);
  };
  return (
    <div>
      <Note>
        <strong style={{ color: 'var(--teal)' }}>Preview sandbox.</strong> Watch any bonus on a sample round. It has no effect on your balance, history or odds.
        {!enabled && ' Available when the reels are idle.'}
      </Note>
      <ul className="mt-4 space-y-3">
        {FEATURE_ORDER.map((id) => {
          const f = FEATURES[id];
          return (
            <li key={id} className="glass rounded-2xl p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-display text-xl" style={{ color: 'var(--starlight)' }}>{f.name}</div>
                  <div className="font-display italic" style={{ color: 'var(--gold)' }}>{f.tagline}</div>
                </div>
                <button
                  type="button"
                  disabled={!enabled}
                  onClick={() => launch(id)}
                  className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-semibold disabled:opacity-40"
                  style={{ background: 'var(--teal)', color: 'var(--obsidian)' }}
                  aria-label={`Launch ${f.name} preview`}
                  data-testid={`button-preview-${id}`}
                >
                  <Play className="h-3.5 w-3.5" aria-hidden /> Preview
                </button>
              </div>
              <p className="mt-2 leading-relaxed">{f.summary}</p>
              <p className="font-num mt-1 text-[11px]" style={{ color: 'var(--dust)' }}>
                {f.plays} {f.playLabel}{f.plays === 1 ? '' : 's'} · {(featureShare(id) * 100).toFixed(1)}% of bonuses
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ Paytable */
function PaytableTab() {
  const { state, lineBet } = useGame();
  const reality = state.settings.reality;
  const preset = getPayoutPreset(state.presetId);
  const weights = weightBreakdown(preset.baseWeights);
  const maxP = Math.max(...weights.map((w) => w.probability));
  const stepLabel = (i: number) => {
    const s = CLUSTER_SIZE_STEPS[i];
    const next = CLUSTER_SIZE_STEPS[i + 1];
    if (next === undefined) return `${s}+`;
    return next - s > 1 ? `${s}–${next - 1}` : `${s}`;
  };
  return (
    <div>
      <Note tone="gold">The payout mathematics are illustrative and have not been independently verified. No return-to-player figure is claimed. Demo credits only.</Note>

      <H>Line pays</H>
      <p className="text-xs">Multiplier × line bet. At your current bet ({formatCredits(state.settings.totalBet)} total, {lineBet} per line) the credit value is shown in teal.</p>
      <div className="mt-3 space-y-2">
        {REGULAR_SYMBOLS.map((s) => (
          <div key={s} className="glass flex items-center gap-3 rounded-2xl p-2 pr-3">
            <SymbolArt symbol={s} reality={reality} size={48} decorative />
            <div className="min-w-0 flex-1">
              <div className="font-semibold" style={{ color: 'var(--starlight)' }}>{SYMBOLS[s].tierName}</div>
              <div className="truncate text-[11px]" style={{ color: 'var(--dust)' }}>
                {isParticleSymbol(s) ? 'Fundamental particle · the same in every reality' : REALITIES.map((r) => SYMBOLS[s].names[r]).join(' · ')}
              </div>
            </div>
            <div className="font-num grid grid-cols-3 gap-2 text-right text-xs">
              {([3, 4, 5] as const).map((n) => (
                <div key={n}>
                  <div style={{ color: 'var(--dust)' }}>{n}×</div>
                  <div style={{ color: 'var(--starlight)' }}>×{LINE_PAYTABLE[s][n]}</div>
                  <div style={{ color: 'var(--teal)' }}>{formatCredits(LINE_PAYTABLE[s][n] * lineBet)}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
        <div className="glass flex items-center gap-3 rounded-2xl p-2 pr-3">
          <SymbolArt symbol="wild" reality={reality} size={48} decorative />
          <p className="flex-1 text-xs"><strong style={{ color: 'var(--gold)' }}>Infinity Wild</strong> substitutes for any regular symbol, never for the Observer. A line of only wilds pays as the highest symbol.</p>
        </div>
        <div className="glass flex items-center gap-3 rounded-2xl p-2 pr-3">
          <SymbolArt symbol="observer" reality={reality} size={48} decorative />
          <p className="flex-1 text-xs"><strong style={{ color: 'var(--teal)' }}>The Observer</strong> scatter: 3 or more anywhere trigger one bonus. Pays nothing on its own.</p>
        </div>
      </div>

      <H>The 10 paylines</H>
      <div className="grid grid-cols-5 gap-2">
        {PAYLINES.map((rows, i) => (
          <figure key={i} className="glass rounded-xl p-1.5 text-center">
            <svg viewBox="0 0 50 30" className="w-full" aria-label={`Payline ${i + 1}: rows ${rows.map((r) => r + 1).join(', ')}`} role="img">
              {Array.from({ length: 15 }, (_, k) => (
                <circle key={k} cx={(k % 5) * 10 + 5} cy={Math.floor(k / 5) * 10 + 5} r="1.3" fill="#7D84A0" opacity="0.6" />
              ))}
              <polyline points={rows.map((r, reel) => `${reel * 10 + 5},${r * 10 + 5}`).join(' ')} fill="none" stroke="#F2B544" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
            </svg>
            <figcaption className="font-num text-[10px]" style={{ color: 'var(--dust)' }}>{i + 1}</figcaption>
          </figure>
        ))}
      </div>

      <H>Base symbol weights</H>
      <p className="text-xs">
        Each of the 15 positions is drawn independently. Probability = weight ÷ total. Payout setting in use:{' '}
        <strong style={{ color: 'var(--starlight)' }} data-testid="text-paytable-preset">{preset.name}</strong> (Infinity Wild weight {preset.wildWeight}).
      </p>
      <table className="font-num mt-2 w-full text-xs">
        <thead>
          <tr style={{ color: 'var(--dust)' }}><th className="py-1 text-left font-normal">Symbol</th><th className="text-right font-normal">Weight</th><th className="w-2/5 pl-3 text-right font-normal">Chance</th></tr>
        </thead>
        <tbody>
          {weights.map((w) => (
            <tr key={w.symbol} className="border-t" style={{ borderColor: 'rgba(169,139,255,0.1)' }}>
              <td className="py-1.5" style={{ color: 'var(--starlight)' }}>{SYMBOLS[w.symbol].tierName}</td>
              <td className="text-right">{w.weight}</td>
              <td className="pl-3">
                <div className="flex items-center justify-end gap-2">
                  <span className="h-1 rounded-full" style={{ width: `${(w.probability / maxP) * 60}%`, background: 'var(--teal)' }} />
                  <span>{pct(w.probability)}</span>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <H>Gravity Well ring pays</H>
      <p className="text-xs">Multiplier × the triggering spin's total bet, for 3 / 4 / 5 in one ring.</p>
      <table className="font-num mt-2 w-full text-xs">
        <thead><tr style={{ color: 'var(--dust)' }}><th className="py-1 text-left font-normal">Symbol</th><th className="text-right font-normal">3</th><th className="text-right font-normal">4</th><th className="text-right font-normal">5</th></tr></thead>
        <tbody>
          {REALITY_SYMBOLS.map((s) => (
            <tr key={s} className="border-t" style={{ borderColor: 'rgba(169,139,255,0.1)' }}>
              <td className="py-1.5" style={{ color: 'var(--starlight)' }}>{SYMBOLS[s].tierName}</td>
              {([3, 4, 5] as const).map((n) => <td key={n} className="text-right">×{RING_PAYTABLE[s][n]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>

      <H>Ego Dissolution cluster pays</H>
      <p className="text-xs">Multiplier × total bet by cluster size. A cluster uses the largest step not above its size.</p>
      <div className="scroll-thin overflow-x-auto">
        <table className="font-num mt-2 w-full min-w-[360px] text-xs">
          <thead><tr style={{ color: 'var(--dust)' }}><th className="py-1 text-left font-normal">Size</th>{CLUSTER_SIZE_STEPS.map((_, i) => <th key={i} className="text-right font-normal">{stepLabel(i)}</th>)}</tr></thead>
          <tbody>
            {REALITY_SYMBOLS.map((s) => (
              <tr key={s} className="border-t" style={{ borderColor: 'rgba(169,139,255,0.1)' }}>
                <td className="py-1.5" style={{ color: 'var(--starlight)' }}>{SYMBOLS[s].tierName}</td>
                {CLUSTER_PAYTABLE[s].map((m, i) => <td key={i} className="text-right">×{m}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-2 text-xs">Rings and the cluster field hold only the five reality tiers, so Quarks and Neutrinos have no ring or cluster pays.</p>

      <H>Higgs Boson mass multipliers</H>
      <p className="text-xs">Each collision's line wins × the mass the detector measures.</p>
      <ul className="font-num mt-2 space-y-1 text-xs">
        {HIGGS_MASS_MULTIPLIERS.map(([mass, weight]) => (
          <li key={mass} className="flex justify-between border-t py-1.5" style={{ borderColor: 'rgba(169,139,255,0.1)' }}>
            <span style={{ color: 'var(--starlight)' }}>Mass ×{mass}</span>
            <span>{pct(weight / HIGGS_MASS_MULTIPLIERS.reduce((total, [, w]) => total + w, 0))}</span>
          </li>
        ))}
      </ul>

      <H>Feature selection</H>
      <ul className="font-num space-y-1 text-xs">
        {FEATURE_ORDER.map((id) => (
          <li key={id} className="flex justify-between border-t py-1.5" style={{ borderColor: 'rgba(169,139,255,0.1)' }}>
            <span style={{ color: 'var(--starlight)' }}>{FEATURES[id].name}</span>
            <span>weight {FEATURES[id].weight} · {(featureShare(id) * 100).toFixed(1)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ Rules */
function RulesTab() {
  const { state } = useGame();
  const sections = buildRules({ mode: state.mode, presetId: state.presetId });
  return (
    <div>
      {sections.map((s) => (
        <section key={s.id}>
          <H>{s.title}</H>
          {s.paragraphs.map((p, i) => <p key={i} className="mb-2 leading-relaxed">{p}</p>)}
          {s.bullets && (
            <ul className="ml-4 list-disc space-y-1 leading-relaxed marker:text-[var(--teal)]">
              {s.bullets.map((b, i) => <li key={i}>{b}</li>)}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ Session */
function SessionTab() {
  const { state } = useGame();
  const league = state.mode === 'league';
  const s = state.stats;
  const net = s.returned - s.wagered;
  const rows: [string, string][] = [
    ['Spins', formatCredits(s.spins)],
    ['Wagered', formatCredits(s.wagered)],
    ['Returned', formatCredits(s.returned)],
    ['Net', `${net >= 0 ? '+' : ''}${formatCredits(net)}`],
    ['Winning rounds', formatCredits(s.winningRounds)],
    ['Biggest win', formatCredits(s.biggestWin)],
    ['Bonuses', formatCredits(s.bonuses)],
  ];
  return (
    <div>
      <p className="mt-2 text-xs" style={{ color: 'var(--dust)' }}>
        {league ? `Your league figures for this season, since ${new Date(s.startedAt).toLocaleString()}.` : `Session started ${new Date(s.startedAt).toLocaleString()}.`} All figures are free demo credits.
      </p>
      <dl className="mt-3 grid grid-cols-2 gap-2">
        {rows.map(([k, v]) => (
          <div key={k} className="glass rounded-2xl p-3">
            <dt className="eyebrow">{k}</dt>
            <dd className="font-num mt-1 text-lg" style={{ color: k === 'Net' ? (net >= 0 ? 'var(--teal)' : 'var(--mist)') : 'var(--starlight)' }} data-testid={`stat-${k.toLowerCase().replace(/\s/g, '-')}`}>{v}</dd>
          </div>
        ))}
      </dl>
      <H>Bonuses by feature</H>
      <ul className="font-num space-y-1 text-xs">
        {FEATURE_ORDER.map((id) => (
          <li key={id} className="flex justify-between border-t py-1.5" style={{ borderColor: 'rgba(169,139,255,0.1)' }}>
            <span style={{ color: 'var(--starlight)' }}>{FEATURES[id].name}</span>
            <span>{s.featureCounts[id] ?? 0}</span>
          </li>
        ))}
      </ul>
      {league ? (
        <Note>League balances can’t be reset. Everyone starts again with 10,000 when the Master Admin begins a new season.</Note>
      ) : (
        <>
          <H>Free reset</H>
          <ResetCredits className="inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold disabled:opacity-40" testId="button-reset-session">
            <RotateCcw className="h-4 w-4" aria-hidden /> Reset demo credits
          </ResetCredits>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ History */
function HistoryTab() {
  const { state, actions } = useGame();
  const [expanded, setExpanded] = useState(true);
  const list = state.history;
  const league = state.mode === 'league';
  return (
    <div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <button type="button" className="inline-flex min-h-11 items-center gap-1.5 font-semibold" style={{ color: 'var(--starlight)' }} aria-expanded={expanded} onClick={() => setExpanded((e) => !e)} data-testid="button-toggle-history">
          <ChevronDown className="h-4 w-4 transition-transform" style={{ transform: expanded ? 'none' : 'rotate(-90deg)' }} aria-hidden />
          Spin history ({list.length})
        </button>
        {league ? (
          <span className="text-xs" style={{ color: 'var(--dust)' }}>Latest league rounds this season</span>
        ) : (
          <button type="button" disabled={!list.length} onClick={() => { sfx.play('click'); actions.clearHistory(); }} className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-xs disabled:opacity-40" data-testid="button-clear-history">
            <Trash2 className="h-3.5 w-3.5" aria-hidden /> Clear history
          </button>
        )}
      </div>
      {expanded && (
        list.length === 0 ? (
          <div className="glass mt-3 rounded-2xl p-6 text-center">
            <div className="font-display text-lg italic" style={{ color: 'var(--starlight)' }}>Nothing observed yet.</div>
            <p className="mt-1 text-xs">Your rounds will appear here, newest first.</p>
          </div>
        ) : (
          <ol className="mt-2 space-y-1.5">
            {list.map((e) => (
              <li key={e.id} className="glass rounded-xl px-3 py-2" data-testid={`row-history-${e.id}`}>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-num" style={{ color: 'var(--dust)' }}>
                    {new Date(e.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })} · {REALITY_INFO[e.reality].name}
                  </span>
                  <span className="flex gap-1">
                    {e.feature && <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: 'rgba(124,77,255,0.25)', color: 'var(--starlight)' }}>{FEATURES[e.feature].name}</span>}
                    {e.recovered && <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: 'rgba(242,181,68,0.2)', color: 'var(--gold)' }}>recovered</span>}
                  </span>
                </div>
                <div className="font-num mt-0.5 flex justify-between text-xs">
                  <span>Bet {formatCredits(e.totalBet)}</span>
                  <span>
                    {formatCredits(e.basePayout)} + {formatCredits(e.bonusPayout)} ={' '}
                    <strong style={{ color: e.totalPayout > e.totalBet ? 'var(--gold)' : 'var(--starlight)' }}>{formatCredits(e.totalPayout)}</strong>
                  </span>
                </div>
              </li>
            ))}
          </ol>
        )
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Settings */
function Toggle({ label, desc, on, onChange, testId }: { label: string; desc?: string; on: boolean; onChange: (v: boolean) => void; testId: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-t py-3" style={{ borderColor: 'rgba(169,139,255,0.1)' }}>
      <div>
        <div className="font-semibold" style={{ color: 'var(--starlight)' }}>{label}</div>
        {desc && <div className="text-xs">{desc}</div>}
      </div>
      <button type="button" role="switch" aria-checked={on} aria-label={label} className="switch" onClick={() => { onChange(!on); sfx.play('click'); }} data-testid={testId} />
    </div>
  );
}

function SettingsTab() {
  const { state, actions } = useGame();
  const s = state.settings;
  const motions: { id: MotionPreference; label: string }[] = [
    { id: 'system', label: 'System' },
    { id: 'reduced', label: 'Reduced' },
    { id: 'full', label: 'Full' },
  ];
  return (
    <div className="mt-2">
      <Toggle label="Sound" desc="Synthesised effects. Nothing plays until you interact." on={s.sound} onChange={(v) => actions.updateSettings({ sound: v })} testId="switch-sound" />
      <div className="border-t py-3" style={{ borderColor: 'rgba(169,139,255,0.1)' }}>
        <label htmlFor="volume" className="flex justify-between font-semibold" style={{ color: 'var(--starlight)' }}>
          Volume <span className="font-num text-xs" style={{ color: 'var(--dust)' }}>{Math.round(s.volume * 100)}%</span>
        </label>
        <input
          id="volume"
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={s.volume}
          disabled={!s.sound}
          onChange={(e) => actions.updateSettings({ volume: Number(e.target.value) })}
          className="range disabled:opacity-40"
          style={{ ['--fill' as string]: `${s.volume * 100}%` }}
          data-testid="input-volume"
        />
      </div>
      <Toggle label="Ambience" desc={REALITY_INFO[s.reality].ambience} on={s.ambience} onChange={(v) => actions.updateSettings({ ambience: v })} testId="switch-ambience" />
      <div className="border-t py-3" style={{ borderColor: 'rgba(169,139,255,0.1)' }}>
        <div className="font-semibold" style={{ color: 'var(--starlight)' }} id="motion-label">Motion</div>
        <div className="text-xs">Reduced removes reel spinning, zooms and gravitational drift.</div>
        <div role="radiogroup" aria-labelledby="motion-label" className="glass mt-2 flex rounded-2xl p-1">
          {motions.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={s.motion === m.id}
              onClick={() => { sfx.play('click'); actions.updateSettings({ motion: m.id }); }}
              className="min-h-11 flex-1 rounded-xl text-sm font-semibold transition-colors"
              style={s.motion === m.id ? { background: 'var(--teal)', color: 'var(--obsidian)' } : { color: 'var(--dust)' }}
              data-testid={`button-motion-${m.id}`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      {state.mode === 'solo' && (
        <div className="border-t py-3" style={{ borderColor: 'rgba(169,139,255,0.1)' }}>
          <div className="font-semibold" style={{ color: 'var(--starlight)' }}>Demo credits</div>
          <div className="mb-2 text-xs">Free, unlimited, no cash value. Reset any time the reels are idle.</div>
          <ResetCredits className="inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold disabled:opacity-40" testId="button-reset-settings">
            <RotateCcw className="h-4 w-4" aria-hidden /> Reset demo credits
          </ResetCredits>
        </div>
      )}
    </div>
  );
}
