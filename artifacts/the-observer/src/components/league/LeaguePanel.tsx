import { useEffect, useState, type FormEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import * as Tabs from '@radix-ui/react-tabs';
import { useClerk } from '@clerk/react';
import { Check, Crown, LogOut, RotateCcw, Sparkles, UserMinus, UserPlus, X } from 'lucide-react';
import type { AdminPlayer, PayoutPresetId } from '@workspace/api-client-react';
import { formatCredits, getPayoutPreset, PAYOUT_PRESETS, STARTING_BALANCE } from '@/game';
import { useAdminPlayers, useLeaderboard, useMembership, useNewSeason, usePayoutPreset, usePlayerStatus, useRename } from '@/league/hooks';
import { apiErrorMessage } from '@/league/api';
import { ConfirmDialog, EmptyState, ErrorState, fmtDate, LINE, Pill, relTime, SectionTitle, SkeletonRows, Spinner, statusExplain, statusLabel } from './shared';

export type LeagueTab = 'standings' | 'account' | 'admin';

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}

export function LeaguePanel({ open, onOpenChange }: Props) {
  const m = useMembership();
  const approved = m.status === 'approved';
  const [tab, setTab] = useState<LeagueTab>(approved ? 'standings' : 'account');
  useEffect(() => {
    if (!approved && tab === 'standings') setTab('account');
    if (!m.isAdmin && tab === 'admin') setTab(approved ? 'standings' : 'account');
  }, [approved, m.isAdmin, tab]);

  const tabs: { id: LeagueTab; label: string }[] = [
    ...(approved ? [{ id: 'standings' as const, label: 'Standings' }] : []),
    { id: 'account', label: 'Account' },
    ...(m.isAdmin ? [{ id: 'admin' as const, label: 'Master Admin' }] : []),
  ];

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="drawer-overlay fixed inset-0 z-40" />
        <Dialog.Content
          className="drawer fixed inset-x-0 bottom-0 z-40 flex max-h-[88dvh] flex-col rounded-t-3xl md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[520px] md:rounded-none md:rounded-l-3xl"
          aria-describedby={undefined}
          data-testid="panel-league"
        >
          <Tabs.Root value={tab} onValueChange={(v) => setTab(v as LeagueTab)} className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center justify-between px-5 pt-4">
              <div>
                <p className="eyebrow">Friends league · demo credits</p>
                <Dialog.Title className="font-display text-2xl italic" style={{ color: 'var(--starlight)' }}>The Assembly of Observers</Dialog.Title>
              </div>
              <Dialog.Close className="icon-btn" aria-label="Close league panel" data-testid="button-close-league">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>
            <Tabs.List aria-label="League" className="scroll-thin mt-3 flex gap-1 overflow-x-auto px-4 pb-3">
              {tabs.map((t) => (
                <Tabs.Trigger key={t.id} value={t.id} className="tab-trigger" data-testid={`tab-${t.id}`}>{t.label}</Tabs.Trigger>
              ))}
            </Tabs.List>
            <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-5 pb-8 text-sm" style={{ color: 'var(--mist)' }}>
              {approved && <Tabs.Content value="standings"><StandingsTab enabled={open && tab === 'standings'} /></Tabs.Content>}
              <Tabs.Content value="account"><AccountTab /></Tabs.Content>
              {m.isAdmin && <Tabs.Content value="admin"><AdminTab /></Tabs.Content>}
            </div>
          </Tabs.Root>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/* ---------------------------------------------------------------- Standings */
function StandingsTab({ enabled }: { enabled: boolean }) {
  const q = useLeaderboard(enabled);
  if (q.isLoading) return <div className="mt-2"><SkeletonRows n={5} /></div>;
  if (q.isError || !q.data) return <div className="mt-2"><ErrorState message={apiErrorMessage(q.error, 'The standings could not be loaded.')} onRetry={() => void q.refetch()} /></div>;
  const { league, standings, previousSeason } = q.data;
  const preset = getPayoutPreset(league.presetId);
  const anySpun = standings.some((s) => s.rank !== null);
  return (
    <div>
      <div className="glass mt-2 grid grid-cols-2 gap-3 rounded-2xl p-4">
        <div>
          <div className="eyebrow">Season</div>
          <div className="font-display text-3xl leading-none" style={{ color: 'var(--starlight)' }} data-testid="text-season-number">{league.seasonNumber}</div>
          <div className="font-num mt-1 text-[11px]" style={{ color: 'var(--dust)' }}>since {fmtDate(league.seasonStartedAt)}</div>
        </div>
        <div>
          <div className="eyebrow">Payout setting</div>
          <div className="font-display text-2xl leading-none" style={{ color: 'var(--gold)' }} data-testid="text-league-preset">{preset.name}</div>
          <div className="font-num mt-1 text-[11px]" style={{ color: 'var(--dust)' }}>same for everyone</div>
        </div>
      </div>

      <SectionTitle aside={`${standings.length} player${standings.length === 1 ? '' : 's'}`}>Standings</SectionTitle>
      {standings.length === 0 ? (
        <EmptyState title="No approved players yet." />
      ) : (
        <>
          {!anySpun && <p className="mb-2 text-xs">Nobody has spun yet this season. Everyone holds {formatCredits(STARTING_BALANCE)}; ranks appear after a first spin.</p>}
          <ol className="space-y-1.5" aria-live="polite">
            {standings.map((s) => (
              <li
                key={s.playerId}
                className="glass rounded-2xl px-3 py-2.5"
                style={s.isYou ? { borderColor: 'rgba(46,242,224,0.55)', background: 'linear-gradient(90deg, rgba(46,242,224,0.12), rgba(8,9,18,0.7))' } : undefined}
                aria-current={s.isYou ? 'true' : undefined}
                data-testid={`row-standing-${s.playerId}`}
              >
                <div className="flex items-center gap-3">
                  <span className="font-display w-7 shrink-0 text-center text-2xl leading-none" style={{ color: s.rank === 1 ? 'var(--gold)' : s.rank ? 'var(--starlight)' : 'var(--dust)' }} aria-label={s.rank ? `Rank ${s.rank}` : 'Not ranked yet'}>
                    {s.rank ?? '–'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-semibold" style={{ color: 'var(--starlight)' }}>{s.displayName}</span>
                      {s.isAdmin && <Crown className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--gold)' }} aria-label="Master Admin" />}
                      {s.isYou && <Pill tone="teal">You</Pill>}
                    </div>
                    <div className="font-num mt-0.5 truncate text-[11px]" style={{ color: 'var(--dust)' }}>
                      {s.spins} spins · best {formatCredits(s.biggestWin)} · {s.bonuses} bonus{s.bonuses === 1 ? '' : 'es'} · {relTime(s.lastSpinAt)}
                    </div>
                  </div>
                  <span className="font-num shrink-0 text-right font-semibold" style={{ color: 'var(--starlight)' }}>{formatCredits(s.balance)}</span>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}

      {previousSeason && previousSeason.podium.length > 0 && (
        <section data-testid="text-previous-podium">
          <SectionTitle aside={previousSeason.endedAt ? `ended ${fmtDate(previousSeason.endedAt)}` : undefined}>Season {previousSeason.seasonNumber} podium</SectionTitle>
          <ol className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {previousSeason.podium.map((p) => (
              <li key={p.place} className="glass rounded-2xl p-3" style={p.place === 1 ? { borderColor: 'rgba(242,181,68,0.5)' } : undefined}>
                <div className="eyebrow">{p.place === 1 ? 'First' : p.place === 2 ? 'Second' : p.place === 3 ? 'Third' : `Place ${p.place}`}</div>
                <div className="truncate font-semibold" style={{ color: p.place === 1 ? 'var(--gold)' : 'var(--starlight)' }}>{p.displayName}</div>
                <div className="font-num text-xs">{formatCredits(p.balance)}</div>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- Account */
function AccountTab() {
  const m = useMembership();
  const { signOut } = useClerk();
  const rename = useRename();
  const current = m.me?.player.displayName ?? '';
  const [name, setName] = useState(current);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => setName(current), [current]);

  const trimmed = name.trim();
  const valid = trimmed.length >= 1 && trimmed.length <= 24;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid || trimmed === current) return;
    setMsg(null);
    rename.mutate({ data: { displayName: trimmed } }, {
      onSuccess: () => setMsg({ ok: true, text: 'Name saved.' }),
      onError: (err) => setMsg({ ok: false, text: apiErrorMessage(err, 'Your name could not be saved.') }),
    });
  };

  return (
    <div>
      {m.me ? (
        <>
          <SectionTitle>Display name</SectionTitle>
          <form onSubmit={submit} className="flex gap-2">
            <label htmlFor="display-name" className="sr-only">Display name</label>
            <input
              id="display-name"
              value={name}
              maxLength={24}
              onChange={(e) => setName(e.target.value)}
              className="min-h-11 min-w-0 flex-1 rounded-full border bg-[rgba(12,14,24,0.7)] px-4 text-sm outline-none focus:border-[var(--teal)]"
              style={{ color: 'var(--starlight)', borderColor: 'rgba(169,139,255,0.25)' }}
              aria-describedby="display-name-hint"
              data-testid="input-display-name"
            />
            <button type="submit" disabled={!valid || trimmed === current || rename.isPending} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-5 text-sm font-semibold disabled:opacity-40" style={{ background: 'var(--teal)', color: 'var(--obsidian)' }} data-testid="button-save-name">
              {rename.isPending && <Spinner />} Save
            </button>
          </form>
          <p id="display-name-hint" className="font-num mt-1 px-1 text-[11px]" style={{ color: 'var(--dust)' }}>{trimmed.length}/24 · shown to everyone in the standings</p>
          <div aria-live="polite">{msg && <p role={msg.ok ? 'status' : 'alert'} className="mt-1 px-1 text-xs" style={{ color: msg.ok ? 'var(--teal)' : '#f0607a' }}>{msg.text}</p>}</div>

          <SectionTitle>Status</SectionTitle>
          <div className="glass rounded-2xl p-4">
            <div className="flex items-center gap-2">
              <Pill tone={m.status === 'approved' ? 'teal' : m.status === 'pending' ? 'gold' : 'dust'}>{statusLabel(m.status, false)}</Pill>
              {m.isAdmin && <Pill tone="gold">Master Admin</Pill>}
            </div>
            <p className="mt-2 text-xs leading-relaxed">{statusExplain(m.status)}</p>
            {m.status === 'approved' && <p className="mt-1 text-xs leading-relaxed">League balances cannot be reset or topped up. Everyone returns to {formatCredits(STARTING_BALANCE)} when a new season starts.</p>}
          </div>
        </>
      ) : m.status === 'unavailable' ? (
        <div className="mt-2"><ErrorState message="The league could not be reached. You are playing solo practice." onRetry={m.refetch} /></div>
      ) : (
        <div className="mt-2"><SkeletonRows n={2} /></div>
      )}

      <SectionTitle>Session</SectionTitle>
      <button type="button" onClick={() => void signOut({ redirectUrl: basePath || '/' })} className="inline-flex min-h-11 items-center gap-2 rounded-full border px-5 text-sm font-semibold" style={{ color: 'var(--mist)', borderColor: 'rgba(169,139,255,0.25)' }} data-testid="button-sign-out">
        <LogOut className="h-4 w-4" aria-hidden /> Sign out
      </button>
    </div>
  );
}

/* ---------------------------------------------------------------- Admin */
function AdminTab() {
  const q = useAdminPlayers(true);
  const m = useMembership();
  return (
    <div>
      {q.isLoading ? (
        <div className="mt-2"><SkeletonRows n={3} /></div>
      ) : q.isError || !q.data ? (
        <div className="mt-2"><ErrorState message={apiErrorMessage(q.error, 'The player list could not be loaded.')} onRetry={() => void q.refetch()} /></div>
      ) : (
        <PlayerLists players={q.data} />
      )}
      <PresetPicker current={m.me?.league.presetId ?? 'balanced'} />
      <NewSeason season={m.me?.league.seasonNumber ?? 1} />
    </div>
  );
}

function PlayerLists({ players }: { players: AdminPlayer[] }) {
  const status = usePlayerStatus();
  const [busyId, setBusyId] = useState<number | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const requests = players.filter((p) => p.status === 'pending');

  const act = (p: AdminPlayer, next: 'approved' | 'removed', verb: string) => {
    setBusyId(p.id);
    setResult(null);
    status.mutate({ playerId: p.id, data: { status: next } }, {
      onSuccess: () => setResult({ ok: true, text: `${p.displayName} ${verb}.` }),
      onError: (err) => setResult({ ok: false, text: apiErrorMessage(err, `Could not update ${p.displayName}.`) }),
      onSettled: () => setBusyId(null),
    });
  };
  const btn = 'inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-xs font-semibold disabled:opacity-40';

  return (
    <div>
      <div aria-live="polite">{result && <p role={result.ok ? 'status' : 'alert'} className="mt-2 rounded-xl border px-3 py-2 text-xs" style={{ borderColor: result.ok ? 'rgba(46,242,224,0.35)' : 'rgba(240,96,122,0.45)', color: 'var(--starlight)' }}>{result.text}</p>}</div>

      <SectionTitle aside={`${requests.length} waiting`}>Join requests</SectionTitle>
      {requests.length === 0 ? (
        <EmptyState title="No one is waiting at the door.">New sign-ups appear here for you to approve.</EmptyState>
      ) : (
        <ul className="space-y-1.5">
          {requests.map((p) => (
            <li key={p.id} className="glass rounded-2xl px-3 py-2.5" style={{ borderColor: 'rgba(242,181,68,0.35)' }} data-testid={`row-request-${p.id}`}>
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold" style={{ color: 'var(--starlight)' }}>{p.displayName}</div>
                  <div className="font-num truncate text-[11px]" style={{ color: 'var(--dust)' }}>{p.email ?? 'no email'} · asked {relTime(p.createdAt)}</div>
                </div>
                <button type="button" disabled={busyId !== null} onClick={() => act(p, 'approved', 'approved')} className={btn} style={{ background: 'var(--teal)', color: 'var(--obsidian)' }} data-testid={`button-approve-${p.id}`}>
                  {busyId === p.id ? <Spinner /> : <Check className="h-3.5 w-3.5" aria-hidden />} Approve
                </button>
                <button type="button" disabled={busyId !== null} onClick={() => act(p, 'removed', 'declined')} className={`${btn} border`} style={{ color: 'var(--mist)', borderColor: 'rgba(169,139,255,0.25)' }} data-testid={`button-decline-${p.id}`}>
                  <X className="h-3.5 w-3.5" aria-hidden /> Decline
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <SectionTitle aside={`${players.length} total`}>All players</SectionTitle>
      {players.length === 0 ? (
        <EmptyState title="No players yet." />
      ) : (
        <ul className="space-y-1.5">
          {players.map((p) => (
            <li key={p.id} className="glass rounded-2xl px-3 py-2.5" style={p.status === 'removed' ? { opacity: 0.75 } : undefined} data-testid={`row-player-${p.id}`}>
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-semibold" style={{ color: 'var(--starlight)' }}>{p.displayName}</span>
                    {p.isAdmin && <Crown className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--gold)' }} aria-label="Master Admin" />}
                    <Pill tone={p.status === 'approved' ? 'teal' : p.status === 'pending' ? 'gold' : 'dust'}>{p.status}</Pill>
                  </div>
                  <div className="font-num truncate text-[11px]" style={{ color: 'var(--dust)' }}>
                    {p.email ?? 'no email'} · {p.balance === null ? 'no seat' : formatCredits(p.balance)} · {p.spins === null ? '–' : `${p.spins} spins`}
                  </div>
                </div>
                {!p.isAdmin && p.status === 'approved' && (
                  <button type="button" disabled={busyId !== null} onClick={() => act(p, 'removed', 'removed')} className={`${btn} border`} style={{ color: 'var(--mist)', borderColor: 'rgba(169,139,255,0.25)' }} data-testid={`button-remove-${p.id}`}>
                    {busyId === p.id ? <Spinner /> : <UserMinus className="h-3.5 w-3.5" aria-hidden />} Remove
                  </button>
                )}
                {!p.isAdmin && p.status === 'removed' && (
                  <button type="button" disabled={busyId !== null} onClick={() => act(p, 'approved', 'restored')} className={`${btn} border`} style={{ color: 'var(--teal)', borderColor: 'rgba(46,242,224,0.4)' }} data-testid={`button-restore-${p.id}`}>
                    {busyId === p.id ? <Spinner /> : <UserPlus className="h-3.5 w-3.5" aria-hidden />} Restore
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PresetPicker({ current }: { current: PayoutPresetId }) {
  const mut = usePayoutPreset();
  const [choice, setChoice] = useState<PayoutPresetId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const confirm = () => {
    if (!choice) return;
    setError(null);
    mut.mutate({ data: { presetId: choice } }, {
      onSuccess: () => { setDone(`${getPayoutPreset(choice).name} is now in use.`); setChoice(null); },
      onError: (err) => setError(apiErrorMessage(err, 'The payout setting could not be changed.')),
    });
  };
  return (
    <section>
      <SectionTitle>Payout setting</SectionTitle>
      <p className="mb-2 text-xs">One tested preset for everyone, shown openly in the rules. Return figures are estimates from simulation, not verified.</p>
      <div aria-live="polite">{done && <p role="status" className="mb-2 text-xs" style={{ color: 'var(--teal)' }}>{done}</p>}</div>
      <div className="space-y-2">
        {PAYOUT_PRESETS.map((p) => {
          const active = p.id === current;
          return (
            <div key={p.id} className="glass rounded-2xl p-4" style={active ? { borderColor: 'rgba(242,181,68,0.55)' } : undefined} data-testid={`card-preset-${p.id}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-display text-xl" style={{ color: active ? 'var(--gold)' : 'var(--starlight)' }}>{p.name}</span>
                    {active && <Pill tone="gold">In use</Pill>}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed">{p.summary}</p>
                </div>
                {!active && (
                  <button type="button" disabled={mut.isPending} onClick={() => { setError(null); setDone(null); setChoice(p.id); }} className="min-h-11 shrink-0 rounded-full border px-4 text-xs font-semibold disabled:opacity-40" style={{ color: 'var(--teal)', borderColor: 'rgba(46,242,224,0.4)' }} data-testid={`button-choose-preset-${p.id}`}>
                    Choose
                  </button>
                )}
              </div>
              <dl className="font-num mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                <dt style={{ color: 'var(--dust)' }}>Estimated return</dt><dd className="text-right" style={{ color: 'var(--starlight)' }}>{(p.estimatedReturn * 100).toFixed(1)}% (est.)</dd>
                <dt style={{ color: 'var(--dust)' }}>Paying spins</dt><dd className="text-right" style={{ color: 'var(--starlight)' }}>{(p.payingSpinShare * 100).toFixed(1)}%</dd>
                <dt style={{ color: 'var(--dust)' }}>Bonus</dt><dd className="text-right" style={{ color: 'var(--starlight)' }}>about 1 in {Math.round(1 / p.bonusChance)} spins</dd>
                <dt style={{ color: 'var(--dust)' }}>Infinity Wild weight</dt><dd className="text-right" style={{ color: 'var(--starlight)' }}>{p.wildWeight}</dd>
              </dl>
            </div>
          );
        })}
      </div>
      <ConfirmDialog
        open={choice !== null}
        onOpenChange={(o) => !o && setChoice(null)}
        title={`Switch to ${choice ? getPayoutPreset(choice).name : ''}?`}
        confirmLabel="Use this setting"
        onConfirm={confirm}
        pending={mut.isPending}
        error={error}
        confirmTestId="button-confirm-preset"
      >
        It applies to every player from their next spin, and it is shown in the Paytable and Rules for everyone to see.
      </ConfirmDialog>
    </section>
  );
}

function NewSeason({ season }: { season: number }) {
  const mut = useNewSeason();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  return (
    <section>
      <SectionTitle aside={`now season ${season}`}>New season</SectionTitle>
      <div className="glass rounded-2xl p-4">
        <p className="text-xs leading-relaxed">Close season {season} and begin season {season + 1}. Everyone starts over on equal footing.</p>
        <button type="button" disabled={mut.isPending} onClick={() => { setError(null); setDone(false); setOpen(true); }} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold disabled:opacity-40" style={{ background: 'var(--gold)', color: 'var(--obsidian)' }} data-testid="button-start-season">
          <Sparkles className="h-4 w-4" aria-hidden /> Start season {season + 1}
        </button>
        <div aria-live="polite">{done && <p role="status" className="mt-2 text-xs" style={{ color: 'var(--teal)' }}>A new season has begun.</p>}</div>
      </div>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Start season ${season + 1}?`}
        confirmLabel="Start new season"
        onConfirm={() => mut.mutate(undefined, { onSuccess: () => { setOpen(false); setDone(true); }, onError: (err) => setError(apiErrorMessage(err, 'The new season could not be started.')) })}
        pending={mut.isPending}
        error={error}
        confirmTestId="button-confirm-season"
        danger
      >
        <ul className="ml-4 list-disc space-y-1">
          <li>Every approved player goes back to {formatCredits(STARTING_BALANCE)} demo credits.</li>
          <li>Season stats and spin history start over.</li>
          <li>The current top 3 become the previous season podium.</li>
        </ul>
        <p className="mt-2 flex items-center gap-1.5 text-xs" style={{ color: 'var(--dust)' }}><RotateCcw className="h-3.5 w-3.5" aria-hidden /> This cannot be undone.</p>
      </ConfirmDialog>
    </section>
  );
}
