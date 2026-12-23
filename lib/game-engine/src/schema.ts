import { z } from 'zod';
import {
  EGO_DISSOLUTION_ROUNDS,
  FIELD_SIZE,
  GRAVITY_WELL_ROUNDS,
  HIGGS_COLLISIONS,
  HIGGS_MASS_MULTIPLIERS,
  MIRROR_REALITIES,
  PAYLINE_COUNT,
  PERSPECTIVE_REALITIES,
  REELS,
  RING_COUNT,
  RING_SIZE,
  ROWS,
  isValidBet,
} from './config';
import type { FeatureId, RoundResult } from './types';

/**
 * Runtime validation for complete rounds. The browser uses it for rounds read
 * back from localStorage and for rounds received from the league server, so a
 * damaged or incompatible round is rejected instead of being animated.
 */

/** Upper bound for any stored credit amount. */
export const MAX_CREDITS = 1_000_000_000_000;

/** Every feature id as a tuple (zod enums need one). */
export const FEATURE_IDS = [
  'perspective',
  'observerEffect',
  'entangled',
  'gravityWell',
  'egoDissolution',
  'cosmicMirror',
  'higgsBoson',
] as const satisfies readonly FeatureId[];

export const creditsSchema = z.number().int().min(0).max(MAX_CREDITS);
export const countSchema = z.number().int().min(0).max(MAX_CREDITS);
export const timestampSchema = z.number().finite();
export const realitySchema = z.enum(['mind', 'earth', 'cosmos']);
const regularSchema = z.enum(['filament', 'crown', 'lattice', 'iris', 'flare', 'quark', 'neutrino']);
const symbolSchema = z.enum(['filament', 'crown', 'lattice', 'iris', 'flare', 'quark', 'neutrino', 'wild', 'observer']);
const higgsMasses: readonly number[] = HIGGS_MASS_MULTIPLIERS.map(([mass]) => mass);
export const featureSchema = z.enum(FEATURE_IDS);
export const betSchema = z.number().refine((value) => isValidBet(value), 'Unsupported bet');
const positionSchema = z.object({
  reel: z.number().int().min(0).max(Math.max(REELS, FIELD_SIZE) - 1),
  row: z.number().int().min(0).max(Math.max(ROWS, FIELD_SIZE) - 1),
});
const gridSchema = z.array(z.array(symbolSchema).length(ROWS)).length(REELS);
const fieldSchema = z.array(z.array(regularSchema).length(FIELD_SIZE)).length(FIELD_SIZE);

const lineWinSchema = z.object({
  lineIndex: z.number().int().min(0).max(PAYLINE_COUNT - 1),
  symbol: regularSchema,
  count: z.number().int().min(3).max(5),
  positions: z.array(positionSchema).min(3).max(5),
  multiplier: z.number().min(0),
  payout: creditsSchema,
});

const boardSchema = z.object({
  reality: realitySchema,
  grid: gridSchema,
  lineWins: z.array(lineWinSchema).max(PAYLINE_COUNT),
  payout: creditsSchema,
});

const ringSchema = z.object({
  symbols: z.array(symbolSchema).length(RING_SIZE),
  win: z
    .object({
      symbol: regularSchema,
      count: z.number().int().min(3).max(5),
      indices: z.array(z.number().int().min(0).max(RING_SIZE - 1)),
      multiplier: z.number().min(0),
      payout: creditsSchema,
    })
    .nullable(),
});

const clusterRoundSchema = z.object({
  field: fieldSchema,
  clusters: z.array(
    z.object({
      symbol: regularSchema,
      size: z.number().int().min(1).max(FIELD_SIZE * FIELD_SIZE),
      positions: z.array(positionSchema),
      multiplier: z.number().min(0),
      payout: creditsSchema,
    }),
  ),
  payout: creditsSchema,
});

const bonusSchema = z.discriminatedUnion('feature', [
  z.object({ feature: z.literal('perspective'), boards: z.array(boardSchema).length(PERSPECTIVE_REALITIES.length), payout: creditsSchema }),
  z.object({ feature: z.literal('observerEffect'), superposed: z.array(positionSchema), board: boardSchema, payout: creditsSchema }),
  z.object({
    feature: z.literal('entangled'),
    initialGrid: gridSchema,
    source: positionSchema,
    target: positionSchema,
    board: boardSchema,
    payout: creditsSchema,
  }),
  z.object({
    feature: z.literal('gravityWell'),
    rounds: z.array(z.object({ rings: z.array(ringSchema).length(RING_COUNT), payout: creditsSchema })).length(GRAVITY_WELL_ROUNDS),
    payout: creditsSchema,
  }),
  z.object({ feature: z.literal('egoDissolution'), rounds: z.array(clusterRoundSchema).length(EGO_DISSOLUTION_ROUNDS), payout: creditsSchema }),
  z.object({
    feature: z.literal('cosmicMirror'),
    boards: z.array(boardSchema.extend({ wildPosition: positionSchema })).length(MIRROR_REALITIES.length),
    payout: creditsSchema,
  }),
  z.object({
    feature: z.literal('higgsBoson'),
    collisions: z
      .array(
        z
          .object({
            mass: z.number().refine((mass) => higgsMasses.includes(mass), 'Unknown mass multiplier'),
            board: boardSchema,
            payout: creditsSchema,
          })
          .refine((collision) => collision.payout === collision.board.payout * collision.mass, 'Collision payout mismatch'),
      )
      .length(HIGGS_COLLISIONS),
    payout: creditsSchema,
  }),
]);

export const roundSchema = z
  .object({
    id: z.string().min(1).max(64),
    createdAt: timestampSchema,
    reality: realitySchema,
    totalBet: betSchema,
    lineBet: z.number().positive(),
    base: boardSchema.extend({ scatterPositions: z.array(positionSchema), triggered: z.boolean() }),
    feature: featureSchema.nullable(),
    bonus: bonusSchema.nullable(),
    basePayout: creditsSchema,
    bonusPayout: creditsSchema,
    totalPayout: creditsSchema,
  })
  .superRefine((round, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, message });
    if (round.lineBet !== round.totalBet / PAYLINE_COUNT) fail('Line bet does not match total bet.');
    if (round.basePayout !== round.base.payout) fail('Base payout mismatch.');
    if (round.bonusPayout !== (round.bonus ? round.bonus.payout : 0)) fail('Bonus payout mismatch.');
    if (round.totalPayout !== round.basePayout + round.bonusPayout) fail('Total payout mismatch.');
    if ((round.feature === null) !== (round.bonus === null)) fail('Feature/bonus mismatch.');
    if (round.bonus && round.bonus.feature !== round.feature) fail('Bonus feature mismatch.');
  });

/** Returns the round when it is complete and internally consistent, otherwise null. */
export function parseRound(value: unknown): RoundResult | null {
  const parsed = roundSchema.safeParse(value);
  return parsed.success ? (parsed.data as RoundResult) : null;
}
