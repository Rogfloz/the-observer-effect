import { Link } from 'wouter';

export function NotFoundPage() {
  return (
    <div className="grain flex min-h-[100dvh] flex-col items-center justify-center gap-4 px-4 text-center" style={{ background: '#05060b' }}>
      <p className="eyebrow">Unobserved</p>
      <h1 className="font-display text-3xl italic" style={{ color: 'var(--starlight)' }} data-testid="text-not-found">Nothing exists here until someone looks.</h1>
      <Link href="/" className="inline-flex min-h-11 items-center rounded-full border px-5 text-sm font-semibold" style={{ borderColor: 'rgba(46,242,224,0.5)', color: 'var(--teal)' }} data-testid="link-home">
        Back to the game
      </Link>
    </div>
  );
}
