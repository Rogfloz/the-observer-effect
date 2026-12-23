/**
 * Random number sources.
 *
 * Normal demo play uses the browser's cryptographic generator
 * (crypto.getRandomValues). Tests and simulations inject a seeded generator so
 * results are reproducible. All selection helpers use integer rejection
 * sampling, so weighted picks are exact (no modulo bias, no floating point).
 */

export interface Rng {
  /** Uniform integer in [0, 2^32). */
  nextUint32(): number;
}

const UINT32_RANGE = 0x1_0000_0000;

export function createCryptoRng(): Rng {
  const cryptoObject = globalThis.crypto;
  if (!cryptoObject || typeof cryptoObject.getRandomValues !== 'function') {
    throw new Error(
      'This browser does not provide secure random numbers (crypto.getRandomValues), which THE OBSERVER EFFECT requires.',
    );
  }
  const buffer = new Uint32Array(64);
  let index = buffer.length;
  return {
    nextUint32() {
      if (index >= buffer.length) {
        cryptoObject.getRandomValues(buffer);
        index = 0;
      }
      return buffer[index++];
    },
  };
}

/** xmur3 string hash → seed words. */
function xmur3(input: string): () => number {
  let h = 1779033703 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    h = Math.imul(h ^ input.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return h >>> 0;
  };
}

/** Deterministic sfc32 generator for tests and simulations. */
export function createSeededRng(seed: number | string): Rng {
  const nextSeed = xmur3(String(seed));
  let a = nextSeed();
  let b = nextSeed();
  let c = nextSeed();
  let d = nextSeed();
  const next = (): number => {
    a |= 0;
    b |= 0;
    c |= 0;
    d |= 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return t >>> 0;
  };
  for (let i = 0; i < 15; i++) next();
  return { nextUint32: next };
}

/** Uniform integer in [0, maxExclusive) using rejection sampling. */
export function randomInt(rng: Rng, maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive < 1 || maxExclusive > UINT32_RANGE) {
    throw new RangeError(`randomInt: invalid range ${maxExclusive}`);
  }
  const limit = UINT32_RANGE - (UINT32_RANGE % maxExclusive);
  for (;;) {
    const value = rng.nextUint32();
    if (value < limit) return value % maxExclusive;
  }
}

/** Exact weighted selection. Weights must be non-negative integers with a positive sum. */
export function weightedPick<T>(rng: Rng, entries: ReadonlyArray<readonly [T, number]>): T {
  let total = 0;
  for (const [, weight] of entries) {
    if (!Number.isInteger(weight) || weight < 0) {
      throw new RangeError('weightedPick: weights must be non-negative integers.');
    }
    total += weight;
  }
  if (total <= 0) throw new RangeError('weightedPick: total weight must be positive.');
  let roll = randomInt(rng, total);
  for (const [value, weight] of entries) {
    if (roll < weight) return value;
    roll -= weight;
  }
  throw new Error('weightedPick: unreachable');
}

/** `count` distinct items chosen uniformly (partial Fisher–Yates). */
export function pickDistinct<T>(rng: Rng, items: readonly T[], count: number): T[] {
  if (!Number.isInteger(count) || count < 0 || count > items.length) {
    throw new RangeError(`pickDistinct: cannot pick ${count} of ${items.length}`);
  }
  const pool = [...items];
  for (let i = 0; i < count; i++) {
    const j = i + randomInt(rng, pool.length - i);
    const held = pool[i];
    pool[i] = pool[j];
    pool[j] = held;
  }
  return pool.slice(0, count);
}

/** 128-bit hex identifier. */
export function randomId(rng: Rng): string {
  let id = '';
  for (let i = 0; i < 4; i++) id += rng.nextUint32().toString(16).padStart(8, '0');
  return id;
}
