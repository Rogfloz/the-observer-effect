import { BASE_WEIGHTS, type WeightTable } from './config';

/**
 * Payout presets for the friends league. The Master Admin chooses one; the
 * active preset is shown to every player in the rules.
 *
 * A preset changes ONLY the base-game weight of the Infinity wild. More wilds
 * complete more paylines, so wins come more often and the long-run return
 * rises. Bonus boards keep their own tables, and the Observer scatter weight is
 * unchanged (the bonus chance moves very slightly because the table total
 * changes).
 *
 * The figures below are estimates for a demo game with no cash value. They come
 * from scripts/math.ts (return, bonus chance — exact apart from a small Monte
 * Carlo term) and scripts/simulate.ts (share of paying spins, 1,000,000 seeded
 * spins). They are not a verified or certified return-to-player figure.
 * presets.test.ts recomputes the return and bonus chance so the stated numbers
 * cannot drift from the configuration.
 */

export const PAYOUT_PRESET_IDS = ['tight', 'balanced', 'generous'] as const;
export type PayoutPresetId = (typeof PAYOUT_PRESET_IDS)[number];

export interface PayoutPreset {
  id: PayoutPresetId;
  name: string;
  /** One plain sentence for the admin panel and the rules. */
  summary: string;
  /** Base-game weight of the Infinity wild. */
  wildWeight: number;
  /** Base-game symbol weights (BASE_WEIGHTS with this preset's wild weight). */
  baseWeights: WeightTable;
  /** Estimated long-run return per credit bet, e.g. 0.9523. */
  estimatedReturn: number;
  /** Estimated share of spins that pay anything. */
  payingSpinShare: number;
  /** Chance per spin of triggering a bonus. */
  bonusChance: number;
}

function preset(definition: Omit<PayoutPreset, 'baseWeights'>): PayoutPreset {
  return Object.freeze({ ...definition, baseWeights: Object.freeze({ ...BASE_WEIGHTS, wild: definition.wildWeight }) });
}

export const PAYOUT_PRESETS: readonly PayoutPreset[] = Object.freeze([
  preset({
    id: 'tight',
    name: 'Tight',
    summary: 'Fewer wilds: wins come less often and balances drain faster.',
    wildWeight: 37,
    estimatedReturn: 0.9016,
    payingSpinShare: 0.368,
    bonusChance: 1 / 60.2,
  }),
  preset({
    id: 'balanced',
    name: 'Balanced',
    summary: 'The standard tuning of the game.',
    wildWeight: 42,
    estimatedReturn: 0.9523,
    payingSpinShare: 0.3838,
    bonusChance: 1 / 61.3,
  }),
  preset({
    id: 'generous',
    name: 'Generous',
    summary: 'More wilds: wins come more often and balances last longer.',
    wildWeight: 45,
    estimatedReturn: 0.9844,
    payingSpinShare: 0.393,
    bonusChance: 1 / 61.9,
  }),
]);

/** Solo practice always uses Balanced, and so does a new league. */
export const DEFAULT_PAYOUT_PRESET_ID: PayoutPresetId = 'balanced';

export function isPayoutPresetId(value: unknown): value is PayoutPresetId {
  return typeof value === 'string' && (PAYOUT_PRESET_IDS as readonly string[]).includes(value);
}

/** Looks up a preset. Unknown ids fall back to Balanced. */
export function getPayoutPreset(id: string | null | undefined): PayoutPreset {
  return PAYOUT_PRESETS.find((candidate) => candidate.id === id) ?? (PAYOUT_PRESETS.find((p) => p.id === DEFAULT_PAYOUT_PRESET_ID) as PayoutPreset);
}
