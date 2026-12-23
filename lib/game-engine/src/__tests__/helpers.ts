import type { FieldGrid, Grid, RegularSymbolId, SymbolId } from '../types';

/**
 * Test helpers. Boards are written the way they look on screen — one string
 * per row, one token per reel — and converted to the engine's grid[reel][row].
 *
 *   F filament  C crown  L lattice  I iris  R flare  Q quark  N neutrino  W wild  O observer
 */
const TOKENS: Record<string, SymbolId> = {
  F: 'filament',
  C: 'crown',
  L: 'lattice',
  I: 'iris',
  R: 'flare',
  Q: 'quark',
  N: 'neutrino',
  W: 'wild',
  O: 'observer',
};

function parseRows(rows: readonly string[]): SymbolId[][] {
  return rows.map((row) =>
    row
      .trim()
      .split(/\s+/)
      .map((token) => {
        const symbol = TOKENS[token];
        if (!symbol) throw new Error(`Unknown token "${token}"`);
        return symbol;
      }),
  );
}

function transpose<T>(rows: T[][]): T[][] {
  return rows[0].map((_, reel) => rows.map((row) => row[reel]));
}

/** 3 rows × 5 reels → grid[reel][row]. */
export function board(rows: readonly string[]): Grid {
  if (rows.length !== 3) throw new Error('A board has 3 rows');
  return transpose(parseRows(rows));
}

/** 5 rows × 5 reels → field[reel][row]. */
export function field(rows: readonly string[]): FieldGrid {
  if (rows.length !== 5) throw new Error('A field has 5 rows');
  return transpose(parseRows(rows)) as RegularSymbolId[][];
}

/**
 * A 5 × 5 field of alternating Iris / Flare (no two equal neighbours, so no
 * clusters), with the given cells replaced. Cells are [reel, row].
 */
export function checkerField(symbol: RegularSymbolId, cells: readonly (readonly [number, number])[]): FieldGrid {
  const result: RegularSymbolId[][] = Array.from({ length: 5 }, (_, reel) =>
    Array.from({ length: 5 }, (_, row) => ((reel + row) % 2 === 0 ? 'iris' : 'flare')),
  );
  for (const [reel, row] of cells) result[reel][row] = symbol;
  return result;
}

export function countSymbol(grid: readonly (readonly SymbolId[])[], symbol: SymbolId): number {
  return grid.reduce((sum, column) => sum + column.filter((cell) => cell === symbol).length, 0);
}
