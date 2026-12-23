import type { ReactNode } from 'react';
import { Link } from 'wouter';
import { ArrowLeft } from 'lucide-react';
import { GAME_TITLE } from '@/game';

/** Frame for the sign-in and sign-up pages. */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="grain relative flex min-h-[100dvh] flex-col items-center justify-center gap-6 px-4 py-10" style={{ background: 'radial-gradient(ellipse at 50% 20%, #0c1233 0%, #05060b 65%)' }}>
      <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm" style={{ color: 'var(--mist)' }} data-testid="link-back-to-game">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back to {GAME_TITLE}
      </Link>
      {children}
      <p className="max-w-sm text-center text-xs" style={{ color: 'var(--dust)' }}>
        Free demo credits only. No purchases, deposits, withdrawals or real money.
      </p>
    </div>
  );
}
