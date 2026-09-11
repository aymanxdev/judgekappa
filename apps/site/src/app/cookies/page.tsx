import { LegalPage } from '@/components/legal-page';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Cookies',
  description: 'This site sets no cookies. Here is what that means and why there is no banner.',
};

export default function Cookies() {
  return (
    <LegalPage kicker="legal" title="Cookies" updated="11 September 2026">
      <p className="note">
        This site does not set cookies, which is why there is no cookie banner.
      </p>
      <h2>What we use</h2>
      <p>
        Nothing that persists. The pages are static HTML, CSS and JavaScript. There is no login, no
        analytics script, no advertising, no embedded video and no third party widget that could set
        a cookie or read local storage on our behalf.
      </p>
      <h2>Browser storage</h2>
      <p>
        The site does not write to local storage or session storage. Your browser may cache pages
        and fonts in the ordinary way; that cache is controlled by you and your browser settings.
      </p>
      <h2>If this changes</h2>
      <p>
        If a future version of the site introduces anything that stores data in your browser, this
        page will say what it is, what it is for, and how to refuse it before it is switched on.
        Changes are visible in the public repository history.
      </p>
      <p>
        See also the <Link href="/privacy/">privacy page</Link>.
      </p>
    </LegalPage>
  );
}
