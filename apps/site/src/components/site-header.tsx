'use client';

import { site } from '@/lib/site';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './chrome.module.css';
import { Logo } from './logo';
import { CommandPalette } from './ui/command-palette';

export function SiteHeader() {
  const path = usePathname();
  const current = (href: string) =>
    (href === '/' ? path === '/' : path.startsWith(href)) ? 'page' : undefined;
  return (
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <Link href="/" className={styles.brand} aria-label="judgekappa home">
          <Logo />
          <span className={styles.wordmark}>judgekappa</span>
          <span className={styles.version}>{site.version}</span>
        </Link>
        <span className={styles.spacer} />
        <CommandPalette />
        <nav className={styles.nav} aria-label="Primary">
          <Link href="/" className={styles.navLink} aria-current={current('/')}>
            Home
          </Link>
          <Link href="/docs/" className={styles.navLink} aria-current={current('/docs')}>
            Docs
          </Link>
          <a href={site.repo} className={styles.github} rel="noopener">
            <span>GitHub</span>
          </a>
        </nav>
      </div>
    </header>
  );
}
