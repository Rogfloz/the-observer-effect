import type { ReactNode } from 'react';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { sfx } from '@/audio/sfx';
import { formatCredits, STARTING_BALANCE, useGame } from '@/game';

/** Free demo-credit reset with confirmation. Calls actions.resetCredits (idle only). */
export function ResetCredits({ children, className, testId = 'button-reset-credits' }: { children: ReactNode; className?: string; testId?: string }) {
  const { state, actions, isRoundActive } = useGame();
  const disabled = isRoundActive || state.preview !== null;
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger asChild>
        <button type="button" className={className} disabled={disabled} data-testid={testId} onClick={() => sfx.play('click')}>
          {children}
        </button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="drawer-overlay fixed inset-0 z-[70]" />
        <AlertDialog.Content className="modal drawer fixed left-1/2 top-1/2 z-[71] w-[min(92vw,420px)] -translate-x-1/2 -translate-y-1/2 rounded-2xl p-6">
          <AlertDialog.Title className="font-display text-2xl italic" style={{ color: 'var(--starlight)' }}>
            Reset demo credits?
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--mist)' }}>
            Your balance returns to {formatCredits(STARTING_BALANCE)} free demo credits and a new session begins. Credits have no cash value. Your spin history is kept.
          </AlertDialog.Description>
          <div className="mt-6 flex justify-end gap-2">
            <AlertDialog.Cancel className="min-h-11 rounded-full border px-4 text-sm" style={{ color: 'var(--mist)' }} data-testid="button-reset-cancel">
              Cancel
            </AlertDialog.Cancel>
            <AlertDialog.Action
              className="min-h-11 rounded-full px-5 text-sm font-semibold"
              style={{ background: 'var(--teal)', color: 'var(--obsidian)' }}
              onClick={() => {
                sfx.play('click');
                actions.resetCredits();
              }}
              data-testid="button-reset-confirm"
            >
              Reset to {formatCredits(STARTING_BALANCE)}
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
