import type { FeatureId, Grid, ParticleSymbolId, Reality, RealitySymbolId, RegularSymbolId, SymbolId } from './types';

/**
 * THE OBSERVER EFFECT — central game configuration.
 *
 * Every probability (symbol weights, feature weights) and every payout lives in
 * this file. Weights are integers: the chance of drawing a symbol is its weight
 * divided by the sum of its table. The payout mathematics are illustrative and
 * have NOT been independently verified — no return-to-player figure is claimed.
 */

export const CONFIG_VERSION = 1;

export const GAME_TITLE = 'THE OBSERVER EFFECT';
export const GAME_SUBTITLE = 'From Atom to Infinity';
export const GAME_TAGLINE = 'You are the universe looking back at itself.';

/* ----------------------------------------------------------------------------
 * Demo credits & bets
 * ------------------------------------------------------------------------- */

/** Free demo credits granted at the start and on every reset. No cash value. */
export const STARTING_BALANCE = 10_000;
/** Total bet per spin. It is divided equally across the 10 paylines. */
export const BETS = [10, 20, 50, 100] as const;
export const DEFAULT_BET = 10;
/** Number of rounds kept in the spin history. */
export const HISTORY_LIMIT = 100;

/* ----------------------------------------------------------------------------
 * Board & paylines
 * ------------------------------------------------------------------------- */

export const REELS = 5;
export const ROWS = 3;

/** The ten fixed paylines. Each entry lists the row (0 = top) used on reels 1–5. */
export const PAYLINES: readonly (readonly number[])[] = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
  [1, 0, 0, 0, 1],
  [1, 2, 2, 2, 1],
  [0, 0, 1, 2, 2],
  [2, 2, 1, 0, 0],
  [1, 2, 1, 0, 1],
];

export const PAYLINE_COUNT = PAYLINES.length;
/** Matching symbols needed (from the leftmost reel) for a line win. */
export const MIN_LINE_MATCH = 3;
/** Observer scatters needed anywhere on a base spin to trigger one bonus. */
export const SCATTER_TRIGGER_COUNT = 3;

export function lineBetFor(totalBet: number): number {
  return totalBet / PAYLINE_COUNT;
}

export function isValidBet(value: unknown): value is number {
  return typeof value === 'number' && (BETS as readonly number[]).includes(value);
}

/* ----------------------------------------------------------------------------
 * Realities & symbols
 * ------------------------------------------------------------------------- */

export const REALITIES: readonly Reality[] = ['mind', 'earth', 'cosmos'];
export const DEFAULT_REALITY: Reality = 'cosmos';

export interface RealityInfo {
  id: Reality;
  name: string;
  description: string;
  ambience: string;
}

export const REALITY_INFO: Record<Reality, RealityInfo> = {
  mind: {
    id: 'mind',
    name: 'Mind',
    description: 'Neurons, eyes, dreams, neural networks and luminous masks.',
    ambience: 'A soft heartbeat beneath warm, low tones.',
  },
  earth: {
    id: 'earth',
    name: 'Earth',
    description: 'Trees, oceans, crystals, storms and the Earth itself.',
    ambience: 'Gentle waves, wind and falling water.',
  },
  cosmos: {
    id: 'cosmos',
    name: 'Cosmos',
    description: 'Atoms, stars, planets, galaxies and eclipses.',
    ambience: 'Slow, spacious tones and distant starlight.',
  },
};

/** The five tiers that morph between realities, highest → lowest. */
export const REALITY_SYMBOLS: readonly RealitySymbolId[] = ['filament', 'crown', 'lattice', 'iris', 'flare'];
/** Quarks and Neutrinos: the two lowest tiers. They look the same in every reality. */
export const PARTICLE_SYMBOLS: readonly ParticleSymbolId[] = ['quark', 'neutrino'];
/** Every paying tier, highest → lowest. This order also breaks payout ties. */
export const REGULAR_SYMBOLS: readonly RegularSymbolId[] = [...REALITY_SYMBOLS, ...PARTICLE_SYMBOLS];
export const ALL_SYMBOLS: readonly SymbolId[] = [...REGULAR_SYMBOLS, 'wild', 'observer'];

export function isParticleSymbol(symbol: SymbolId): symbol is ParticleSymbolId {
  return (PARTICLE_SYMBOLS as readonly SymbolId[]).includes(symbol);
}

export interface SymbolInfo {
  id: SymbolId;
  kind: 'regular' | 'wild' | 'scatter';
  /** 1 = highest-paying regular tier … 7 = lowest; 0 for the wild and the scatter. */
  rank: number;
  /** Reality-independent tier name. */
  tierName: string;
  /** What the symbol is in each reality. */
  names: Record<Reality, string>;
  /**
   * Artwork notes per reality. A tier keeps the same visual idea in every
   * reality so symbols can morph between them without changing rank
   * (a Neuron becomes a Tree, then a Galaxy).
   */
  motifs: Record<Reality, string>;
}

export const SYMBOLS: Record<SymbolId, SymbolInfo> = {
  filament: {
    id: 'filament',
    kind: 'regular',
    rank: 1,
    tierName: 'Filament',
    names: { mind: 'Neuron', earth: 'Tree', cosmos: 'Galaxy' },
    motifs: {
      mind: 'A luminous neuron: a bright soma with branching dendrites and a long axon.',
      earth: 'A tree whose branching crown and roots echo the neuron’s dendrites.',
      cosmos: 'A spiral galaxy threaded with branching cosmic-web filaments.',
    },
  },
  crown: {
    id: 'crown',
    kind: 'regular',
    rank: 2,
    tierName: 'Crown',
    names: { mind: 'Luminous Mask', earth: 'Earth', cosmos: 'Eclipse' },
    motifs: {
      mind: 'A serene luminous mask — a face of light with closed eyes.',
      earth: 'The Earth seen from space: oceans, continents and a thin glowing atmosphere.',
      cosmos: 'A total eclipse: a black disc wrapped in a molten-gold corona.',
    },
  },
  lattice: {
    id: 'lattice',
    kind: 'regular',
    rank: 3,
    tierName: 'Lattice',
    names: { mind: 'Neural Network', earth: 'Crystal', cosmos: 'Atom' },
    motifs: {
      mind: 'A small neural network: glowing nodes joined by fine connections.',
      earth: 'A faceted crystal with an inner lattice of light.',
      cosmos: 'An atom: a bright nucleus inside three elliptical electron orbits.',
    },
  },
  iris: {
    id: 'iris',
    kind: 'regular',
    rank: 4,
    tierName: 'Iris',
    names: { mind: 'Eye', earth: 'Ocean', cosmos: 'Planet' },
    motifs: {
      mind: 'An eye with a luminous, star-flecked iris.',
      earth: 'An ocean wave curling over a deep blue sea.',
      cosmos: 'A ringed planet catching starlight.',
    },
  },
  flare: {
    id: 'flare',
    kind: 'regular',
    rank: 5,
    tierName: 'Flare',
    names: { mind: 'Dream', earth: 'Storm', cosmos: 'Star' },
    motifs: {
      mind: 'A dream: a crescent moon drifting through soft, glowing cloud.',
      earth: 'A storm cloud split by a branching bolt of lightning.',
      cosmos: 'A bright star with soft diffraction spikes.',
    },
  },
  quark: {
    id: 'quark',
    kind: 'regular',
    rank: 6,
    tierName: 'Quark',
    names: { mind: 'Quark', earth: 'Quark', cosmos: 'Quark' },
    motifs: {
      mind: 'A quark: a bright core held in a three-colour charge ring (red, green, blue), tinted for Mind.',
      earth: 'The same quark, tinted for Earth.',
      cosmos: 'The same quark, tinted for Cosmos.',
    },
  },
  neutrino: {
    id: 'neutrino',
    kind: 'regular',
    rank: 7,
    tierName: 'Neutrino',
    names: { mind: 'Neutrino', earth: 'Neutrino', cosmos: 'Neutrino' },
    motifs: {
      mind: 'A neutrino: a faint, ghostly particle trailing an oscillating wave as it passes through everything, tinted for Mind.',
      earth: 'The same neutrino, tinted for Earth.',
      cosmos: 'The same neutrino, tinted for Cosmos.',
    },
  },
  wild: {
    id: 'wild',
    kind: 'wild',
    rank: 0,
    tierName: 'Infinity Wild',
    names: { mind: 'Infinity Wild', earth: 'Infinity Wild', cosmos: 'Infinity Wild' },
    motifs: {
      mind: 'A glowing infinity loop (lemniscate) traced in light, marked WILD, tinted for Mind.',
      earth: 'The same infinity loop, tinted for Earth, marked WILD.',
      cosmos: 'The same infinity loop, tinted for Cosmos, marked WILD.',
    },
  },
  observer: {
    id: 'observer',
    kind: 'scatter',
    rank: 0,
    tierName: 'The Observer',
    names: { mind: 'The Observer', earth: 'The Observer', cosmos: 'The Observer' },
    motifs: {
      mind: 'The game emblem: a human face made of stars with Earth glowing at the forehead.',
      earth: 'The same star-face emblem.',
      cosmos: 'The same star-face emblem.',
    },
  },
};

/* ----------------------------------------------------------------------------
 * Symbol-weight tables
 * ------------------------------------------------------------------------- */

export type WeightTable = Readonly<Partial<Record<SymbolId, number>>>;

/** Base game: each of the 15 positions is drawn independently from this table. */
export const BASE_WEIGHTS: WeightTable = {
  filament: 60,
  crown: 85,
  lattice: 115,
  iris: 145,
  flare: 175,
  quark: 50,
  neutrino: 60,
  wild: 42,
  observer: 28,
};

/*
 * Bonus tables. None of them contains the Observer scatter, so bonuses cannot
 * retrigger. They are richer than the base table: bonuses provide roughly a
 * quarter of the estimated return (see scripts/math.ts). Quarks and Neutrinos
 * appear only in the base game and the Higgs Boson Bonus.
 */

/** Perspective: all three boards. */
export const PERSPECTIVE_BOARD_WEIGHTS: WeightTable = {
  filament: 100,
  crown: 100,
  lattice: 100,
  iris: 110,
  flare: 120,
  wild: 135,
};

/** The Observer Effect: the ordinary (non-superposed) cells of its board. */
export const OBSERVER_EFFECT_BOARD_WEIGHTS: WeightTable = {
  filament: 100,
  crown: 100,
  lattice: 100,
  iris: 110,
  flare: 120,
  wild: 90,
};

/** The Observer Effect: what each cloud of possibility resolves into. */
export const SUPERPOSITION_WEIGHTS: WeightTable = {
  filament: 60,
  crown: 50,
  lattice: 40,
  iris: 30,
  flare: 20,
  wild: 400,
};

/** Entangled Symbols: the board before the two linked positions become wild. */
export const ENTANGLED_BOARD_WEIGHTS: WeightTable = {
  filament: 120,
  crown: 120,
  lattice: 100,
  iris: 100,
  flare: 100,
  wild: 120,
};

/** Cosmic Mirror boards before their single guaranteed wild is placed (no other wilds). */
export const MIRROR_BOARD_WEIGHTS: WeightTable = {
  filament: 210,
  crown: 150,
  lattice: 100,
  iris: 60,
  flare: 40,
};

/** Gravity Well ring symbols (wilds substitute). */
export const RING_WEIGHTS: WeightTable = {
  filament: 60,
  crown: 80,
  lattice: 100,
  iris: 120,
  flare: 140,
  wild: 100,
};

/** Ego Dissolution 5 × 5 field — regular symbols only. One dominant symbol lets large clusters form. */
export const CLUSTER_WEIGHTS: WeightTable = {
  filament: 90,
  crown: 110,
  lattice: 150,
  iris: 220,
  flare: 600,
};

/** Higgs Boson Bonus: the debris board of every collision. Quarks and Neutrinos are common. */
export const HIGGS_BOARD_WEIGHTS: WeightTable = {
  filament: 60,
  crown: 70,
  lattice: 80,
  iris: 90,
  flare: 100,
  quark: 160,
  neutrino: 180,
  wild: 155,
};

/* ----------------------------------------------------------------------------
 * Paytables
 * ------------------------------------------------------------------------- */

export type CountPays = Readonly<Record<3 | 4 | 5, number>>;

/** Line wins: multiplier × line bet, for 3 / 4 / 5 of a kind from the leftmost reel. */
export const LINE_PAYTABLE: Readonly<Record<RegularSymbolId, CountPays>> = {
  filament: { 3: 25, 4: 100, 5: 400 },
  crown: { 3: 15, 4: 50, 5: 200 },
  lattice: { 3: 10, 4: 30, 5: 100 },
  iris: { 3: 5, 4: 15, 5: 50 },
  flare: { 3: 2, 4: 8, 5: 25 },
  quark: { 3: 1, 4: 5, 5: 15 },
  neutrino: { 3: 1, 4: 4, 5: 10 },
};

/**
 * Gravity Well: multiplier × the triggering spin's TOTAL bet, for 3 / 4 / 5 in one ring.
 * Rings only ever hold the five reality tiers and wilds.
 */
export const RING_PAYTABLE: Readonly<Record<RealitySymbolId, CountPays>> = {
  filament: { 3: 4, 4: 12, 5: 50 },
  crown: { 3: 3, 4: 8, 5: 30 },
  lattice: { 3: 2, 4: 5, 5: 20 },
  iris: { 3: 1.5, 4: 4, 5: 12 },
  flare: { 3: 1, 4: 2.5, 5: 8 },
};

/**
 * Ego Dissolution cluster sizes. A cluster pays the multiplier of the largest
 * step that does not exceed its size (e.g. a 9-cluster uses the "8+" column).
 */
export const CLUSTER_SIZE_STEPS: readonly number[] = [5, 6, 7, 8, 10, 12, 15];

/**
 * Cluster pays: multiplier × the triggering spin's TOTAL bet, aligned with CLUSTER_SIZE_STEPS.
 * The field only ever holds the five reality tiers.
 */
export const CLUSTER_PAYTABLE: Readonly<Record<RealitySymbolId, readonly number[]>> = {
  filament: [5, 7, 10, 15, 25, 50, 150],
  crown: [3, 4.5, 6, 9, 15, 30, 90],
  lattice: [2, 3, 4, 6, 10, 20, 60],
  iris: [1.5, 2, 3, 4, 6, 12, 40],
  flare: [1.2, 1.8, 2.4, 3.6, 5, 10, 30],
};

/* ----------------------------------------------------------------------------
 * Bonus features
 * ------------------------------------------------------------------------- */

/** Perspective visits every reality in this order. */
export const PERSPECTIVE_REALITIES: readonly Reality[] = ['mind', 'earth', 'cosmos'];
/** Cosmic Mirror boards, in order. */
export const MIRROR_REALITIES: readonly Reality[] = ['mind', 'earth', 'cosmos'];

/** Observer Effect: how many positions become clouds of possibility [count, weight]. */
export const OBSERVER_EFFECT_SUPERPOSED_COUNTS: readonly (readonly [number, number])[] = [
  [4, 40],
  [5, 35],
  [6, 25],
];

export const GRAVITY_WELL_ROUNDS = 3;
export const RING_COUNT = 3;
export const RING_SIZE = 5;
export const RING_MIN_MATCH = 3;

export const EGO_DISSOLUTION_ROUNDS = 3;
export const FIELD_SIZE = 5;
export const CLUSTER_MIN_SIZE = 5;

/** The Cosmic Mirror zoom sequence, in order. */
export const COSMIC_MIRROR_ZOOM: readonly { id: string; label: string }[] = [
  { id: 'atom', label: 'Atom' },
  { id: 'cell', label: 'Cell' },
  { id: 'human', label: 'Human' },
  { id: 'earth', label: 'Earth' },
  { id: 'galaxy', label: 'Galaxy' },
  { id: 'neuron', label: 'Neuron' },
];

/** Higgs Boson Bonus: number of collisions (each one is a fresh board). */
export const HIGGS_COLLISIONS = 3;

/** Higgs Boson Bonus: the mass multiplier the detector measures for each collision [multiplier, weight]. */
export const HIGGS_MASS_MULTIPLIERS: readonly (readonly [number, number])[] = [
  [2, 45],
  [3, 30],
  [5, 18],
  [10, 7],
];

export interface FeatureInfo {
  id: FeatureId;
  name: string;
  tagline: string;
  /** Relative chance of being selected when 3+ Observers land. */
  weight: number;
  /** Number of bonus boards, rounds or collisions awarded. */
  plays: number;
  playLabel: 'board' | 'round' | 'collision';
  summary: string;
  rules: string[];
}

const superposedMin = Math.min(...OBSERVER_EFFECT_SUPERPOSED_COUNTS.map(([count]) => count));
const superposedMax = Math.max(...OBSERVER_EFFECT_SUPERPOSED_COUNTS.map(([count]) => count));
const massWeightTotal = HIGGS_MASS_MULTIPLIERS.reduce((total, [, weight]) => total + weight, 0);
const massChances = HIGGS_MASS_MULTIPLIERS.map(([mass, weight]) => `×${mass} (${Math.round((weight / massWeightTotal) * 100)}%)`).join(', ');

export const FEATURE_ORDER: readonly FeatureId[] = [
  'perspective',
  'observerEffect',
  'entangled',
  'gravityWell',
  'egoDissolution',
  'cosmicMirror',
  'higgsBoson',
];

export const FEATURES: Record<FeatureId, FeatureInfo> = {
  perspective: {
    id: 'perspective',
    name: 'Perspective',
    tagline: 'One mind, one world, one sky.',
    weight: 20,
    plays: PERSPECTIVE_REALITIES.length,
    playLabel: 'board',
    summary: 'Travel through Mind, Earth and Cosmos, revealing one bonus board in each reality.',
    rules: [
      'Reveals three bonus boards in order: Mind, then Earth, then Cosmos.',
      'Each board is evaluated once on the 10 paylines at the triggering spin’s line bet.',
      'Symbols keep their rank as they morph between realities: a Neuron becomes a Tree, then a Galaxy.',
      'Bonus boards contain no Observer scatters, so bonuses cannot retrigger.',
    ],
  },
  observerEffect: {
    id: 'observerEffect',
    name: 'The Observer Effect',
    tagline: 'Possibility collapses into fact.',
    weight: 20,
    plays: 1,
    playLabel: 'board',
    summary: 'Positions shimmer as clouds of possibility, then resolve into definite symbols.',
    rules: [
      'Awards one bonus board, evaluated on the 10 paylines at the triggering spin’s line bet.',
      `${superposedMin} to ${superposedMax} positions begin as clouds of possibility and resolve from a richer table where Infinity Wilds are common.`,
      'Every final symbol is generated before the reveal begins. Clicking, waiting or watching cannot change the outcome.',
      'This is physics-inspired fiction. It is not a claim that consciousness influences gambling results.',
    ],
  },
  entangled: {
    id: 'entangled',
    name: 'Entangled Symbols',
    tagline: 'Two places, one state.',
    weight: 20,
    plays: 1,
    playLabel: 'board',
    summary: 'A luminous filament links two positions, and both become wild together.',
    rules: [
      'Awards one bonus board, evaluated on the 10 paylines at the triggering spin’s line bet.',
      'Two positions on different reels are connected by a luminous filament.',
      'The first becomes an Infinity Wild and the change travels along the filament to the second. Both are wild before the board is evaluated.',
    ],
  },
  gravityWell: {
    id: 'gravityWell',
    name: 'Gravity Well',
    tagline: 'Everything falls inward.',
    weight: 15,
    plays: GRAVITY_WELL_ROUNDS,
    playLabel: 'round',
    summary: 'A black hole folds the reels into three rings of five symbols for three rounds.',
    rules: [
      'Three rounds. Each round fills three concentric rings of five new symbols.',
      'A ring pays once when it holds at least 3 of the same regular symbol. Order within the ring does not matter.',
      'Infinity Wilds substitute for any regular symbol. Only the highest-paying group in each ring is paid.',
      'Ring pays are multiplied by the triggering spin’s total bet.',
    ],
  },
  egoDissolution: {
    id: 'egoDissolution',
    name: 'Ego Dissolution',
    tagline: 'The borders were never real.',
    weight: 15,
    plays: EGO_DISSOLUTION_ROUNDS,
    playLabel: 'round',
    summary: 'The mask cracks, the reel borders dissolve and the board opens into a 5 × 5 field of cluster pays.',
    rules: [
      'Three rounds on a 5 × 5 field that holds regular symbols only (no wilds or scatters).',
      `A cluster is ${CLUSTER_MIN_SIZE} or more identical symbols connected horizontally or vertically. Diagonals do not connect.`,
      'Each distinct cluster pays once per round: cluster paytable multiplier × the triggering spin’s total bet. There are no cascades.',
    ],
  },
  cosmicMirror: {
    id: 'cosmicMirror',
    name: 'Cosmic Mirror',
    tagline: 'The galaxy was a thought all along.',
    weight: 10,
    plays: MIRROR_REALITIES.length,
    playLabel: 'board',
    summary: 'Zoom from an atom to a galaxy that becomes a neuron inside another mind, then play three boards with a guaranteed wild.',
    rules: [
      'A skippable zoom: atom, cell, human, Earth, galaxy — and the galaxy becomes a neuron inside another mind.',
      'Then three bonus boards: Mind, Earth and Cosmos. Each holds exactly one Infinity Wild at a random position.',
      'Each board is evaluated on the 10 paylines at the triggering spin’s line bet. Each board’s payout is shown, then the combined total.',
      'Skipping the sequence never skips or repeats a payout.',
    ],
  },
  higgsBoson: {
    id: 'higgsBoson',
    name: 'Higgs Boson Bonus',
    tagline: 'The field that gives everything mass.',
    weight: 15,
    plays: HIGGS_COLLISIONS,
    playLabel: 'collision',
    summary: 'Two beams meet in the collider three times. Each collision scatters a fresh board of particles, and the Higgs field multiplies its wins by the mass the detector measures.',
    rules: [
      'Three collisions. Each one fills a fresh bonus board where Quarks and Neutrinos are common and Infinity Wilds appear.',
      'Each board is evaluated on the 10 paylines at the triggering spin’s line bet.',
      `The detector measures one mass multiplier per collision: ${massChances}. The collision pays its line wins × that multiplier.`,
      'Every multiplier and board is decided before the first collision is shown. Bonus boards contain no Observer scatters, so bonuses cannot retrigger.',
    ],
  },
};

/* ----------------------------------------------------------------------------
 * Presentation thresholds
 * ------------------------------------------------------------------------- */

/** Win celebration tiers, as multiples of the total bet. */
export const WIN_TIERS = { big: 10, epic: 40 } as const;

/** Board shown before the first spin (display only, contains no wins). */
export const INTRO_GRID: Grid = [
  ['crown', 'iris', 'flare'],
  ['lattice', 'observer', 'crown'],
  ['filament', 'wild', 'iris'],
  ['flare', 'quark', 'filament'],
  ['neutrino', 'crown', 'lattice'],
];
