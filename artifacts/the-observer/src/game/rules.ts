import {
  BETS,
  CLUSTER_MIN_SIZE,
  CLUSTER_PAYTABLE,
  FEATURE_ORDER,
  FEATURES,
  HIGGS_MASS_MULTIPLIERS,
  LINE_PAYTABLE,
  MIN_LINE_MATCH,
  PAYLINE_COUNT,
  RING_PAYTABLE,
  SCATTER_TRIGGER_COUNT,
  STARTING_BALANCE,
  SYMBOLS,
  ALL_SYMBOLS,
  DEFAULT_PAYOUT_PRESET_ID,
  PAYOUT_PRESETS,
  getPayoutPreset,
  type FeatureId,
  type PayoutPresetId,
  type SymbolId,
  type WeightTable,
} from '@workspace/game-engine';
import type { GameMode } from './types';

/**
 * Player-facing rules, generated from the live configuration so the text can
 * never drift from the actual payout logic.
 */

export interface RulesSection {
  id: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface WeightRow {
  symbol: SymbolId;
  weight: number;
  /** 0–1 */
  probability: number;
}

export function weightBreakdown(table: WeightTable): WeightRow[] {
  const total = ALL_SYMBOLS.reduce((sum, symbol) => sum + (table[symbol] ?? 0), 0);
  return ALL_SYMBOLS.filter((symbol) => (table[symbol] ?? 0) > 0).map((symbol) => ({
    symbol,
    weight: table[symbol] ?? 0,
    probability: (table[symbol] ?? 0) / total,
  }));
}

/** Share of bonuses (0–1) that select this feature. */
export function featureShare(feature: FeatureId): number {
  const total = FEATURE_ORDER.reduce((sum, id) => sum + FEATURES[id].weight, 0);
  return FEATURES[feature].weight / total;
}

const percent = (value: number) => `${(value * 100).toFixed(value < 0.1 ? 1 : 0)}%`;
const returnPercent = (value: number) => `${(value * 100).toFixed(1)}%`;

export interface RulesOptions {
  /** Solo practice in this browser, or the friends league. */
  mode?: GameMode;
  /** The payout preset in use (solo practice always uses Balanced). */
  presetId?: PayoutPresetId;
}

export function buildRules({ mode = 'solo', presetId = DEFAULT_PAYOUT_PRESET_ID }: RulesOptions = {}): RulesSection[] {
  const league = mode === 'league';
  const preset = getPayoutPreset(presetId);
  const crown4 = LINE_PAYTABLE.crown[4];
  const lattice3Ring = RING_PAYTABLE.lattice[3];
  const flareCluster5 = CLUSTER_PAYTABLE.flare[0];
  const higgsLines = LINE_PAYTABLE.quark[4] * 2;
  const higgsMass = HIGGS_MASS_MULTIPLIERS[HIGGS_MASS_MULTIPLIERS.length - 2][0];
  const scatterChance = weightBreakdown(preset.baseWeights).find((row) => row.symbol === 'observer')?.probability ?? 0;
  const start = STARTING_BALANCE.toLocaleString('en-US');

  return [
    {
      id: 'demo',
      title: 'Free demo credits only',
      paragraphs: [
        league
          ? `THE OBSERVER EFFECT is played with free demo credits. In the friends league everyone starts each season with ${start}. League balances cannot be topped up or reset; they start again only when the Master Admin begins a new season. Credits have no cash value and cannot be bought, deposited, withdrawn or exchanged.`
          : `THE OBSERVER EFFECT is played with free demo credits. You start with ${start} and can reset at any time. Credits have no cash value and cannot be bought, deposited, withdrawn or exchanged.`,
        'The payout mathematics have not been independently tested or verified. The return figures below are estimates from the game’s own calculations and simulations, not a verified or certified return-to-player figure.',
      ],
    },
    {
      id: 'payout',
      title: `Payout setting: ${preset.name}`,
      paragraphs: [
        league
          ? `This league uses the ${preset.name} setting, chosen by the Master Admin. It is the same for every player. A change applies from the next spin and is always shown here.`
          : `Solo practice always uses the ${preset.name} setting. In the friends league the Master Admin picks one of three tested settings, and the one in use is shown to every player.`,
        `${preset.summary} Estimated long-run return: about ${returnPercent(preset.estimatedReturn)} of credits bet. About ${percent(preset.payingSpinShare)} of spins pay something, and about 1 spin in ${Math.round(1 / preset.bonusChance)} triggers a bonus.`,
        'A setting changes only how often the Infinity Wild appears in the base game. Paytables, bonus boards and the Observer scatter weight stay the same.',
      ],
      bullets: PAYOUT_PRESETS.map(
        (p) =>
          `${p.name}${p.id === preset.id ? ' (in use)' : ''}: Infinity Wild weight ${p.wildWeight}, estimated return about ${returnPercent(p.estimatedReturn)}, about ${percent(p.payingSpinShare)} of spins pay`,
      ),
    },
    {
      id: 'spin',
      title: 'How a spin works',
      paragraphs: [
        `The board has 5 reels and 3 rows with ${PAYLINE_COUNT} fixed paylines. Choose a total bet of ${BETS.join(', ')} credits. It is divided equally across the ${PAYLINE_COUNT} lines, so the line bet is the total bet ÷ ${PAYLINE_COUNT}.`,
        league
          ? 'Each spin debits the total bet exactly once. Every position is drawn independently from the symbol-weight table by the league server, using a cryptographic random number generator.'
          : 'Each spin debits the total bet exactly once. Every position is drawn independently from the symbol-weight table using your browser’s cryptographic random number generator.',
        'The complete result — including any bonus — is decided before the reels move. Animations only reveal it.',
      ],
    },
    {
      id: 'lines',
      title: 'Line wins',
      paragraphs: ['Line payout = paytable multiplier × line bet. Wins on different lines are added together.'],
      bullets: [
        'Lines pay left to right, starting on the leftmost reel.',
        `At least ${MIN_LINE_MATCH} matching symbols in a row are required.`,
        'Infinity Wilds substitute for any regular symbol, but never for the Observer scatter. A line made only of wilds pays as the highest symbol.',
        'Only the highest-paying combination on each line is paid.',
      ],
    },
    {
      id: 'example',
      title: 'Worked examples',
      paragraphs: [
        `Total bet 20 → line bet 2. Four ${SYMBOLS.crown.names.mind} / ${SYMBOLS.crown.names.earth} / ${SYMBOLS.crown.names.cosmos} symbols from the left on one line pay ${crown4} × 2 = ${crown4 * 2} credits.`,
        `Gravity Well at total bet 20: a ring holding three Lattice symbols (Neural Network / Crystal / Atom) pays ${lattice3Ring} × 20 = ${Math.round(lattice3Ring * 20)} credits.`,
        `Ego Dissolution at total bet 20: a cluster of five Flare symbols (Dream / Storm / Star) pays ${flareCluster5} × 20 = ${Math.round(flareCluster5 * 20)} credits.`,
        `Higgs Boson Bonus at total bet 20: a collision whose lines pay ${higgsLines} credits, measured at mass ×${higgsMass}, pays ${higgsLines} × ${higgsMass} = ${higgsLines * higgsMass} credits.`,
      ],
    },
    {
      id: 'realities',
      title: 'Three realities',
      paragraphs: [
        'Mind, Earth and Cosmos are three looks for the same game. Each symbol tier keeps its rank and payouts in every reality — a Neuron, a Tree and a Galaxy are the same symbol. Choosing a reality never changes the odds.',
        'Quarks and Neutrinos, the two lowest tiers, are fundamental particles: they look the same in every reality. They appear in the base game and the Higgs Boson Bonus only.',
      ],
    },
    {
      id: 'scatter',
      title: 'The Observer scatter',
      paragraphs: [
        `${SCATTER_TRIGGER_COUNT} or more Observer scatters anywhere on a base spin trigger one bonus. Each position shows an Observer with probability ${percent(scatterChance)}. Scatters do not pay on their own and wilds do not substitute for them.`,
        'Base-game line wins are paid before the bonus begins. Bonuses need no extra bet and cannot retrigger.',
      ],
    },
    {
      id: 'features',
      title: 'Bonus selection',
      paragraphs: ['When a bonus triggers, exactly one feature is selected using these fixed weights:'],
      bullets: FEATURE_ORDER.map(
        (feature) =>
          `${FEATURES[feature].name}: weight ${FEATURES[feature].weight} (${percent(featureShare(feature))} of bonuses) — ${FEATURES[feature].plays} ${FEATURES[feature].playLabel}${FEATURES[feature].plays === 1 ? '' : 's'}`,
      ),
    },
    ...FEATURE_ORDER.map((feature) => ({
      id: `feature-${feature}`,
      title: FEATURES[feature].name,
      paragraphs: [FEATURES[feature].summary],
      bullets: FEATURES[feature].rules,
    })),
    {
      id: 'clusters',
      title: 'Cluster pays',
      paragraphs: [
        `During Ego Dissolution a cluster is ${CLUSTER_MIN_SIZE} or more identical symbols touching horizontally or vertically. Each separate cluster pays once per round; its size selects the column in the cluster paytable.`,
      ],
    },
    {
      id: 'fairness',
      title: 'Fair play',
      paragraphs: [],
      bullets: [
        league
          ? 'Every league outcome comes from the server’s cryptographic random number generator and is stored, with your balance already updated, before it is shown.'
          : 'Every outcome comes from the browser’s cryptographic random number generator and is fixed before it is shown.',
        'Probabilities never change with your balance, losses or history. There are no adaptive odds and no manufactured near misses.',
        ...(league ? ['Every player in the league plays with the same payout setting. Only the Master Admin can change it, and the change is shown here.'] : []),
        'Each spin is independent; no win is ever “due”.',
        'Clicking, waiting, skipping or watching never changes a result.',
        'The Observer Effect and the game’s other physics references are science-inspired fiction, not claims that consciousness affects outcomes.',
      ],
    },
    {
      id: 'recovery',
      title: 'Interrupted rounds',
      paragraphs: [
        league
          ? 'League rounds are settled on the server the moment you spin: the bet is debited and the full payout credited in one step. If the page is closed or refreshed mid-round, nothing is lost or paid twice. The result is already in your balance and history, and a note explains it when you return.'
          : 'Your balance, settings, history and any unfinished round are saved in this browser. If the page is closed or refreshed mid-round, the stored result is settled exactly once when you return: the bet is never charged twice and no payout is credited twice.',
      ],
    },
  ];
}
