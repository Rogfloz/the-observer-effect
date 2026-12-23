import { X } from 'lucide-react';
import { MembershipNotices, useHasMembershipNotice } from './league/MembershipNotices';
import { FEATURES, formatCredits, useGame, type RecoveryNotice } from '@/game';

function recoveryText(recovery: RecoveryNotice) {
  const feature = recovery.feature ? ` (${FEATURES[recovery.feature].name})` : '';
  if (recovery.source === 'league') {
    return (
      <>
        <strong style={{ color: 'var(--starlight)' }}>A round from your last visit wasn’t shown to the end.</strong> It was settled on the league server when you spun: bet{' '}
        {formatCredits(recovery.totalBet)}, total payout {formatCredits(recovery.totalPayout)}
        {feature}. It is already in your balance and history.
      </>
    );
  }
  return (
    <>
      <strong style={{ color: 'var(--starlight)' }}>An interrupted round was settled.</strong> Bet {formatCredits(recovery.totalBet)}, total payout{' '}
      {formatCredits(recovery.totalPayout)}
      {feature}. Credited now: {formatCredits(recovery.creditedNow)}. Nothing was charged or paid twice.
    </>
  );
}

export function Notices() {
  const { state, actions } = useGame();
  const { recovery, warning } = state;
  const member = useHasMembershipNotice();
  if (!recovery && !warning && !member) return null;
  return (
    <div className="relative z-30 mx-auto flex w-full max-w-2xl flex-col gap-2 px-3 pt-2">
      <MembershipNotices />
      {recovery && (
        <div role="status" className="glass flex items-start gap-3 rounded-2xl px-4 py-3 text-sm" style={{ borderColor: 'rgba(46,242,224,0.35)' }} data-testid="notice-recovery">
          <div className="flex-1" style={{ color: 'var(--mist)' }}>{recoveryText(recovery)}</div>
          <button type="button" className="icon-btn shrink-0" aria-label="Dismiss recovery notice" onClick={actions.dismissRecovery} data-testid="button-dismiss-recovery">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {warning && (
        <div role="status" className="glass flex items-start gap-3 rounded-2xl px-4 py-3 text-sm" style={{ borderColor: 'rgba(242,181,68,0.4)' }} data-testid="notice-warning">
          <div className="flex-1" style={{ color: 'var(--mist)' }}>{warning}</div>
          <button type="button" className="icon-btn shrink-0" aria-label="Dismiss notice" onClick={actions.dismissWarning} data-testid="button-dismiss-warning">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
