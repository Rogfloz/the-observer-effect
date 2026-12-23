/**
 * THE OBSERVER EFFECT — engine types.
 *
 * Everything here is plain, JSON-serialisable data. A complete RoundResult —
 * including every bonus board — is generated and persisted *before* any
 * animation starts. The UI only ever displays these values; it never decides
 * or recalculates an outcome.
 */

export type Reality = 'mind' | 'earth' | 'cosmos';

/** The five tiers that change appearance with the reality, highest → lowest. */
export type RealitySymbolId = 'filament' | 'crown' | 'lattice' | 'iris' | 'flare';

/** Fundamental particles: the two lowest tiers, identical in every reality. */
export type ParticleSymbolId = 'quark' | 'neutrino';

/** Every paying symbol tier, highest → lowest. */
export type RegularSymbolId = RealitySymbolId | ParticleSymbolId;

/** Every symbol: the seven paying tiers, the Infinity wild and the Observer scatter. */
export type SymbolId = RegularSymbolId | 'wild' | 'observer';

/**
 * A board cell. `reel` is the column (0 = leftmost) and `row` counts from the top (0).
 * Reel boards are 5 reels × 3 rows; the Ego Dissolution field is 5 × 5.
 */
export interface Position {
  reel: number;
  row: number;
}

/** Symbols indexed grid[reel][row]. */
export type Grid = SymbolId[][];

/** Ego Dissolution field — regular symbols only, indexed field[reel][row] (5 × 5). */
export type FieldGrid = RegularSymbolId[][];

export interface LineWin {
  /** Index into PAYLINES (0-based; show to players as lineIndex + 1). */
  lineIndex: number;
  /** The symbol being paid. Wilds inside the run substitute for it. */
  symbol: RegularSymbolId;
  /** Consecutive matching positions from the leftmost reel (3–5). */
  count: number;
  /** The `count` positions that form the win, left to right. */
  positions: Position[];
  /** Line paytable multiplier (× line bet). */
  multiplier: number;
  /** Credits paid: multiplier × line bet. */
  payout: number;
}

export interface BoardResult {
  /** The visual reality this board is shown in. */
  reality: Reality;
  grid: Grid;
  lineWins: LineWin[];
  /** Sum of all line wins on this board. */
  payout: number;
}

export interface BaseResult extends BoardResult {
  /** Every Observer scatter on the base board. */
  scatterPositions: Position[];
  /** True when 3+ scatters triggered a bonus. */
  triggered: boolean;
}

export type FeatureId =
  | 'perspective'
  | 'observerEffect'
  | 'entangled'
  | 'gravityWell'
  | 'egoDissolution'
  | 'cosmicMirror'
  | 'higgsBoson';

/** Perspective: one bonus board per reality, in PERSPECTIVE_REALITIES order (Mind, Earth, Cosmos). */
export interface PerspectiveBonus {
  feature: 'perspective';
  boards: BoardResult[];
  payout: number;
}

/**
 * Observer Effect: the `superposed` cells start as clouds of possibility and
 * resolve to the values already stored in `board.grid`.
 */
export interface ObserverEffectBonus {
  feature: 'observerEffect';
  superposed: Position[];
  board: BoardResult;
  payout: number;
}

/**
 * Entangled Symbols: `initialGrid` is the board before entanglement. `source`
 * turns wild first and the change travels along the filament to `target`.
 * `board` is the final, evaluated board in which both cells are wild.
 */
export interface EntangledBonus {
  feature: 'entangled';
  initialGrid: Grid;
  source: Position;
  target: Position;
  board: BoardResult;
  payout: number;
}

export interface RingWin {
  symbol: RegularSymbolId;
  /** Matching symbols plus wilds in the ring (3–5). */
  count: number;
  /** Ring slots (0–4) forming the paid group, including substituting wilds. */
  indices: number[];
  /** Ring paytable multiplier (× total bet). */
  multiplier: number;
  payout: number;
}

export interface RingResult {
  /** Five symbols around the ring, clockwise from the top. */
  symbols: SymbolId[];
  win: RingWin | null;
}

export interface GravityRound {
  /** Three concentric rings: [inner, middle, outer]. */
  rings: RingResult[];
  payout: number;
}

export interface GravityWellBonus {
  feature: 'gravityWell';
  rounds: GravityRound[];
  payout: number;
}

export interface ClusterWin {
  symbol: RegularSymbolId;
  size: number;
  positions: Position[];
  /** Cluster paytable multiplier (× total bet). */
  multiplier: number;
  payout: number;
}

export interface ClusterRound {
  /** 5 × 5 field of regular symbols, field[reel][row]. */
  field: FieldGrid;
  /** Every distinct paid cluster (5+ orthogonally connected identical symbols). */
  clusters: ClusterWin[];
  payout: number;
}

export interface EgoDissolutionBonus {
  feature: 'egoDissolution';
  rounds: ClusterRound[];
  payout: number;
}

export interface MirrorBoard extends BoardResult {
  /** Where the single guaranteed Infinity wild was placed. */
  wildPosition: Position;
}

export interface CosmicMirrorBonus {
  feature: 'cosmicMirror';
  /** One board per reality in MIRROR_REALITIES order (Mind, Earth, Cosmos). */
  boards: MirrorBoard[];
  payout: number;
}

/**
 * One Higgs Boson collision. The detector's mass multiplier and the debris
 * board are both decided before the collision is shown.
 */
export interface HiggsCollision {
  /** Mass multiplier, one of HIGGS_MASS_MULTIPLIERS. */
  mass: number;
  /** The debris board, evaluated on the 10 paylines (before the multiplier). */
  board: BoardResult;
  /** board.payout × mass. */
  payout: number;
}

export interface HiggsBosonBonus {
  feature: 'higgsBoson';
  /** HIGGS_COLLISIONS collisions, in order. */
  collisions: HiggsCollision[];
  payout: number;
}

export type BonusResult =
  | PerspectiveBonus
  | ObserverEffectBonus
  | EntangledBonus
  | GravityWellBonus
  | EgoDissolutionBonus
  | CosmicMirrorBonus
  | HiggsBosonBonus;

export interface RoundResult {
  id: string;
  /** Epoch milliseconds. */
  createdAt: number;
  /** Visual reality chosen for the base spin. */
  reality: Reality;
  totalBet: number;
  /** totalBet ÷ 10 paylines. */
  lineBet: number;
  base: BaseResult;
  /** The bonus selected by 3+ Observer scatters, or null. */
  feature: FeatureId | null;
  bonus: BonusResult | null;
  basePayout: number;
  bonusPayout: number;
  totalPayout: number;
}
