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
            © {site.year} judgekappa contributors · MIT · no cookies, no tracking
          </span>
          <span className={styles.made}>
            <span>Made with</span>
            <svg width="15" height="15" viewBox="0 0 24 24" aria-label="love" role="img">
              <path
                d="M12 20.6l-1.2-1.1C6.1 15.2 3 12.4 3 8.9 3 6.1 5.2 4 7.9 4c1.6 0 3.1.8 4.1 2.1C13 4.8 14.5 4 16.1 4 18.8 4 21 6.1 21 8.9c0 3.5-3.1 6.3-7.8 10.6L12 20.6z"
                fill="#6c4ae6"
              />
            </svg>
            <span>in London by</span>
            <a href={site.author.url} rel="noopener" style={{ fontWeight: 500 }}>
              {site.author.name}
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}
