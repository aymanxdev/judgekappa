import { links, site } from '@/lib/site';
import Link from 'next/link';
import styles from './chrome.module.css';
import { Logo } from './logo';

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerInner}>
        <div className={styles.footerBrand}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Logo size={26} />
            <span className={styles.wordmark} style={{ fontSize: 15 }}>
              judgekappa
            </span>
          </div>
          <p className={styles.footerBlurb}>
            Calibrate the judge before you trust the score. MIT licensed and quietly maintained.
          </p>
        </div>
        <div className={styles.footerCol}>
          <span>docs</span>
          <Link href="/docs/#install">Install</Link>
          <Link href="/docs/#quickstart">Quickstart</Link>
          <Link href="/docs/#metrics">Metrics</Link>
          <Link href="/docs/#ci">CI gate</Link>
        </div>
        <div className={styles.footerCol}>
          <span>project</span>
          <a href={site.repo} rel="noopener">
            GitHub
          </a>
          <a href={site.npm} rel="noopener">
            npm
          </a>
          <a href={links.changelog} rel="noopener">
            Changelog
          </a>
          <a href={links.contributing} rel="noopener">
            Contributing
          </a>
          <a href={links.security} rel="noopener">
            Security
          </a>
        </div>
        <div className={styles.footerCol}>
          <span>legal</span>
          <a href={links.licence} rel="noopener">
            MIT licence
          </a>
          <Link href="/terms/">Terms of use</Link>
          <Link href="/privacy/">Privacy</Link>
          <Link href="/cookies/">Cookies</Link>
        </div>
      </div>
      <div className={styles.footerBottom}>
        <div className={styles.footerBottomInner}>
          <span className={styles.copy}>
            © {site.year}{' '}
            <a href={site.author.url} rel="noopener">
              {site.author.name}
            </a>{' '}
            · MIT · no cookies, no tracking
          </span>
        </div>
      </div>
    </footer>
  );
}
