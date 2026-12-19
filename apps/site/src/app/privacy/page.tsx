import { LegalPage } from '@/components/legal-page';
import { links, site } from '@/lib/site';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Privacy',
  description: 'What judgekappa and this site do with your data: nothing, and here is the detail.',
};

export default function Privacy() {
  return (
    <LegalPage kicker="legal" title="Privacy" updated="11 September 2026">
      <p className="note">
        Short version: this site sets no cookies and runs no analytics. The judgekappa tool sends
        data only to the model providers you configure, and only the data you point it at.
      </p>

      <h2>This website</h2>
      <p>
        {site.url} is a static site. It has no accounts, no forms, no comment system and no
        analytics. Your browser downloads pages and fonts and that is the whole interaction. The
        host that serves the files may keep ordinary access logs (IP address, user agent, requested
        path) for security and capacity purposes; we do not enrich, sell or share those logs.
      </p>
      <p>
        Fonts are bundled with the site at build time and served from the same origin, so no request
        is made to a third party font service when you load a page.
      </p>

      <h2>The judgekappa tool</h2>
      <ul>
        <li>
          judgekappa runs entirely on your machine or your CI runner. It has no telemetry, no update
          check and no phone home of any kind.
        </li>
        <li>
          When you run <code>judgekappa run</code>, the items you supply (input, output and the
          prompt around them) are sent to the model provider named in your judges file, using the
          API key from your environment. Nothing is sent anywhere else. What a provider does with
          those requests is governed by that provider&apos;s terms.
        </li>
        <li>
          Responses are cached on disk under <code>.judgekappa/cache</code> in your project so
          reruns are free. Delete that directory at any time. It is listed in the ignore file that{' '}
          <code>judgekappa init</code> writes, so it does not end up in your repository by accident.
        </li>
        <li>
          Run files and reports contain your items and the judges&apos; raw replies. Treat them with
          the same care as the source data.
        </li>
        <li>
          API keys are read from environment variables or your project&apos;s <code>.env</code>{' '}
          file. They are never written to run files, reports or the cache, and anything that looks
          like a key is redacted from logs and error messages.
        </li>
      </ul>

      <h2>Contact</h2>
      <p>
        Questions about privacy, or a report of something this page gets wrong, are welcome on{' '}
        <a href={links.issues}>the issue tracker</a>. For anything sensitive, follow the process in{' '}
        <a href={links.security}>SECURITY.md</a>.
      </p>
    </LegalPage>
  );
}
