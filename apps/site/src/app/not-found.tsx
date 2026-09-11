import Link from 'next/link';

export default function NotFound() {
  return (
    <main
      style={{
        maxWidth: 640,
        margin: '0 auto',
        padding: '96px 24px 0',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
      }}
    >
      <span className="kicker">404</span>
      <h1 style={{ fontSize: 34 }}>Nothing at this address</h1>
      <p style={{ color: 'var(--ink-muted)' }}>
        The judge and the human disagree on where this page is. Try the{' '}
        <Link href="/">home page</Link> or the <Link href="/docs/">docs</Link>.
      </p>
    </main>
  );
}
