import {
  CLUSTER_PAYTABLE,
  CLUSTER_SIZE_STEPS,
  HIGGS_MASS_MULTIPLIERS,
  LINE_PAYTABLE,
  PAYLINES,
  REALITY_SYMBOLS,
  REGULAR_SYMBOLS,
  RING_PAYTABLE,
  SYMBOLS,
  formatCredits,
  type FeatureId,
  type Reality,
  type RoundResult,
} from '@/game';
import { SymbolArt } from '@/components/symbols/SymbolArt';
import { palette } from '@/theme/palette';

const fmt = (v: number) => (Number.isInteger(v) ? formatCredits(v) : v.toFixed(1));

function SymCell({ id, reality }: { id: (typeof REGULAR_SYMBOLS)[number]; reality: Reality }) {
  return (
    <span className="obs-sym-row">
      <SymbolArt symbol={id} reality={reality} size={26} decorative />
      {SYMBOLS[id].names[reality]}
    </span>
  );
}

export function LinePaytable({ lineBet, reality }: { lineBet: number; reality: Reality }) {
  return (
    <div>
      <h3>Line pays · line bet {fmt(lineBet)}</h3>
      <table className="obs-paytable">
        <thead>
          <tr>
            <th>Symbol</th>
            <th>3</th>
            <th>4</th>
            <th>5</th>
          </tr>
        </thead>
        <tbody>
          {REGULAR_SYMBOLS.map((s) => (
            <tr key={s}>
              <td>
                <SymCell id={s} reality={reality} />
              </td>
              {([3, 4, 5] as const).map((n) => (
                <td key={n}>{fmt(LINE_PAYTABLE[s][n] * lineBet)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="obs-paylines" aria-label="The 10 paylines">
        {PAYLINES.map((line, i) => (
          <div className="obs-payline" key={i}>
            <svg viewBox="0 0 50 30" aria-hidden>
              <rect x="0.5" y="0.5" width="49" height="29" rx="3" fill="none" stroke="rgba(185,192,216,.2)" />
              <polyline points={line.map((r, reel) => `${reel * 10 + 5},${r * 10 + 5}`).join(' ')} fill="none" stroke={palette.teal} strokeWidth="1.6" strokeLinejoin="round" />
              {line.map((r, reel) => (
                <circle key={reel} cx={reel * 10 + 5} cy={r * 10 + 5} r="1.6" fill={palette.gold} />
              ))}
            </svg>
            {i + 1}
          </div>
        ))}
      </div>
      <p className="obs-note">Wins pay left to right from the first reel. Infinity Wilds substitute for any regular symbol. Highest win per line only.</p>
    </div>
  );
}

export function RingPaytable({ totalBet, reality }: { totalBet: number; reality: Reality }) {
  return (
    <div>
      <h3>Ring pays · total bet {fmt(totalBet)}</h3>
      <table className="obs-paytable">
        <thead>
          <tr>
            <th>Symbol</th>
            <th>3 in ring</th>
            <th>4</th>
            <th>5</th>
          </tr>
        </thead>
        <tbody>
          {REALITY_SYMBOLS.map((s) => (
            <tr key={s}>
              <td>
                <SymCell id={s} reality={reality} />
              </td>
              {([3, 4, 5] as const).map((n) => (
                <td key={n}>{fmt(RING_PAYTABLE[s][n] * totalBet)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="obs-note">Each ring pays once, for its highest group. Order within a ring does not matter; wilds substitute.</p>
    </div>
  );
}

export function ClusterPaytable({ totalBet, reality }: { totalBet: number; reality: Reality }) {
  const labels = CLUSTER_SIZE_STEPS.map((s, i) => {
    const next = CLUSTER_SIZE_STEPS[i + 1];
    if (next === undefined) return `${s}+`;
    return next - 1 === s ? `${s}` : `${s}–${next - 1}`;
  });
  return (
    <div>
      <h3>Cluster pays · total bet {fmt(totalBet)}</h3>
      <div className="obs-paytable-scroll">
        <table className="obs-paytable">
          <thead>
            <tr>
              <th>Size</th>
              {labels.map((l) => (
                <th key={l}>{l}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {REALITY_SYMBOLS.map((s) => (
              <tr key={s}>
                <td>
                  <SymCell id={s} reality={reality} />
                </td>
                {CLUSTER_PAYTABLE[s].map((m, i) => (
                  <td key={i}>{fmt(m * totalBet)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="obs-note">5+ identical symbols connected horizontally or vertically. Diagonals do not connect. Each cluster pays once.</p>
    </div>
  );
}

export function FeaturePaytable({ feature, round }: { feature: FeatureId; round: RoundResult }) {
  if (feature === 'gravityWell') return <RingPaytable totalBet={round.totalBet} reality={round.reality} />;
  if (feature === 'egoDissolution') return <ClusterPaytable totalBet={round.totalBet} reality={round.reality} />;
  if (feature === 'higgsBoson') {
    const total = HIGGS_MASS_MULTIPLIERS.reduce((a, [, w]) => a + w, 0);
    return (
      <div>
        <h3>Higgs field mass</h3>
        <div className="obs-mass-table" data-testid="table-higgs-mass">
          {HIGGS_MASS_MULTIPLIERS.map(([m, w]) => (
            <div key={m} className="obs-mass-cell">
              <b>×{m}</b>
              <span>{((w / total) * 100).toFixed(1)}%</span>
            </div>
          ))}
        </div>
        <p className="obs-note">Each collision pays its line wins × the measured mass.</p>
        <div style={{ height: 14 }} />
        <LinePaytable lineBet={round.lineBet} reality={round.reality} />
      </div>
    );
  }
  return <LinePaytable lineBet={round.lineBet} reality={round.reality} />;
}
