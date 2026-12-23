import { z } from 'zod';
import {
  DEFAULT_BET,
  DEFAULT_REALITY,
  FEATURE_IDS,
  HISTORY_LIMIT,
  REELS,
  ROWS,
  STARTING_BALANCE,
  betSchema,
  countSchema as count,
  creditsSchema as credits,
  featureSchema,
  isValidBet,
  realitySchema,
  roundSchema,
  timestampSchema as timestamp,
  type FeatureId,
  type RoundResult,
} from '@workspace/game-engine';
import type { HistoryEntry, PendingStage, SessionStats, Settings } from './types';

/**
 * Versioned, validated persistence. Everything the player owns — balance,
 * settings, statistics, history and any round still in progress — is stored as
 * ONE localStorage value, so every write is atomic: a bet debit and the round
 * it pays for can never be saved separately.
 */

export const SAVE_KEY = 'the-observer.save';
export const SAVE_VERSION = 1 as const;

export interface PendingRound {
  result: RoundResult;
  /** Which payouts have already been credited. */
  stage: PendingStage;
}

export interface SaveData {
  version: typeof SAVE_VERSION;
  balance: number;
  settings: Settings;
  stats: SessionStats;
  history: HistoryEntry[];
  pendingRound: PendingRound | null;
}

export interface LoadResult {
  save: SaveData;
  /** Human-readable notes about anything that had to be repaired. */
  warnings: string[];
  /** True when nothing was stored yet. */
  fresh: boolean;
}

export function createDefaultSettings(): Settings {
  return { sound: true, volume: 0.6, ambience: true, motion: 'system', reality: DEFAULT_REALITY, totalBet: DEFAULT_BET };
}

export function createDefaultStats(now: number): SessionStats {
  const featureCounts = Object.fromEntries(FEATURE_IDS.map((id) => [id, 0])) as Record<FeatureId, number>;
  return { spins: 0, wagered: 0, returned: 0, winningRounds: 0, biggestWin: 0, bonuses: 0, featureCounts, startedAt: now };
}

export function createDefaultSave(now: number): SaveData {
  return {
    version: SAVE_VERSION,
    balance: STARTING_BALANCE,
    settings: createDefaultSettings(),
    stats: createDefaultStats(now),
    history: [],
    pendingRound: null,
  };
}

/* ----------------------------------------------------------------------------
 * Schemas
 * ------------------------------------------------------------------------- */

const pendingSchema = z.object({
  result: roundSchema,
  stage: z.enum(['spinning', 'baseSettled', 'bonusSettled']),
});

const settingsSchema = z.object({
  sound: z.boolean(),
  volume: z.number().min(0).max(1),
  ambience: z.boolean(),
  motion: z.enum(['system', 'reduced', 'full']),
  reality: realitySchema,
  totalBet: betSchema,
});

const statsSchema = z.object({
  spins: count,
  wagered: credits,
  returned: credits,
  winningRounds: count,
  biggestWin: credits,
  bonuses: count,
  featureCounts: z.object({
    perspective: count,
    observerEffect: count,
    entangled: count,
    gravityWell: count,
    egoDissolution: count,
    cosmicMirror: count,
    // Added after the first release; older saves have no count for it yet.
    higgsBoson: count.default(0),
  }),
  startedAt: timestamp,
});

const historyEntrySchema = z.object({
  id: z.string().min(1).max(64),
  time: timestamp,
  reality: realitySchema,
  totalBet: betSchema,
  basePayout: credits,
  bonusPayout: credits,
  totalPayout: credits,
  feature: featureSchema.nullable(),
  scatters: z.number().int().min(0).max(REELS * ROWS),
  balanceAfter: credits,
  recovered: z.boolean(),
});

/* ----------------------------------------------------------------------------
 * Parsing
 * ------------------------------------------------------------------------- */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pick<T>(schema: z.ZodType<T>, value: unknown, fallback: T): T {
  const parsed = schema.safeParse(value);
  return parsed.success ? parsed.data : fallback;
}

function parseSettings(value: unknown, warnings: string[]): Settings {
  const parsed = settingsSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  const defaults = createDefaultSettings();
  const source = isRecord(value) ? value : {};
  warnings.push('Some saved settings were invalid and were restored to their defaults.');
  return {
    sound: pick(settingsSchema.shape.sound, source.sound, defaults.sound),
    volume: pick(settingsSchema.shape.volume, source.volume, defaults.volume),
    ambience: pick(settingsSchema.shape.ambience, source.ambience, defaults.ambience),
    motion: pick(settingsSchema.shape.motion, source.motion, defaults.motion),
    reality: pick(settingsSchema.shape.reality, source.reality, defaults.reality),
    totalBet: isValidBet(source.totalBet) ? source.totalBet : defaults.totalBet,
  };
}

function parseHistory(value: unknown, warnings: string[]): HistoryEntry[] {
  if (!Array.isArray(value)) {
    warnings.push('Spin history could not be read and was cleared.');
    return [];
  }
  const entries: HistoryEntry[] = [];
  for (const item of value) {
    const parsed = historyEntrySchema.safeParse(item);
    if (parsed.success) entries.push(parsed.data);
  }
  if (entries.length < value.length) warnings.push('Some spin-history entries were damaged and were removed.');
  return entries.slice(0, HISTORY_LIMIT);
}

/** A bet that was debited for a round that never paid anything can be refunded safely. */
function refundableBet(value: unknown): number {
  if (!isRecord(value) || value.stage !== 'spinning' || !isRecord(value.result)) return 0;
  return isValidBet(value.result.totalBet) ? value.result.totalBet : 0;
}

/**
 * Parses and validates stored data. Never throws: malformed or partially
 * damaged storage is repaired section by section, with a warning for each
 * repair. A valid pending round is returned untouched for the caller to settle.
 */
export function parseSave(raw: string | null, now: number): LoadResult {
  if (raw === null) return { save: createDefaultSave(now), warnings: [], fresh: true };

  const reset = (message: string): LoadResult => ({ save: createDefaultSave(now), warnings: [message], fresh: false });

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return reset('Saved data could not be read, so a fresh demo session was started.');
  }
  if (!isRecord(data)) return reset('Saved data was malformed, so a fresh demo session was started.');
  if (data.version !== SAVE_VERSION) {
    return reset('Saved data came from an unsupported version, so a fresh demo session was started.');
  }

  const warnings: string[] = [];

  const balanceParsed = credits.safeParse(data.balance);
  let balance = STARTING_BALANCE;
  if (balanceParsed.success) balance = balanceParsed.data;
  else warnings.push(`The saved balance was invalid and was reset to ${STARTING_BALANCE.toLocaleString('en-US')} demo credits.`);

  const settings = parseSettings(data.settings, warnings);

  const statsParsed = statsSchema.safeParse(data.stats);
  let stats = createDefaultStats(now);
  if (statsParsed.success) stats = statsParsed.data;
  else warnings.push('Session statistics could not be read and were restarted.');

  const history = parseHistory(data.history, warnings);

  let pendingRound: PendingRound | null = null;
  if (data.pendingRound !== null && data.pendingRound !== undefined) {
    const pendingParsed = pendingSchema.safeParse(data.pendingRound);
    if (pendingParsed.success) {
      pendingRound = pendingParsed.data as PendingRound;
    } else {
      const refund = balanceParsed.success ? refundableBet(data.pendingRound) : 0;
      if (refund > 0) {
        balance += refund;
        warnings.push(`An unfinished round could not be restored, so its ${refund}-credit bet was refunded.`);
      } else {
        warnings.push('An unfinished round could not be restored and was discarded.');
      }
    }
  }

  return { save: { version: SAVE_VERSION, balance, settings, stats, history, pendingRound }, warnings, fresh: false };
}

export function serializeSave(save: SaveData): string {
  return JSON.stringify(save);
}
