import { LegalPage } from '@/components/legal-page';
import { links, site } from '@/lib/site';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Terms of use',
  description: 'The MIT licence covers the software. These terms cover the website and the docs.',
};

export default function Terms() {
  return (
    <LegalPage kicker="legal" title="Terms of use" updated="11 September 2026">
      <p className="note">
        judgekappa is free software under the MIT licence. These notes cover the website; the licence
        covers the code.
      </p>

      <h2>The software</h2>
      <p>
        judgekappa is released under the <a href={links.licence}>MIT licence</a>. You may use, copy,
        modify, merge, publish, distribute, sublicense and sell copies, provided the copyright
        notice and permission notice are included. The software is provided &quot;as is&quot;,
        without warranty of any kind. In particular, a high kappa is evidence about a judge on the
        data you gave it, not a guarantee about the judge on data you did not.
      </p>

      <h2>The website and documentation</h2>
      <ul>
        <li>
          The text of this site and the documentation is licensed under the same MIT terms as the
          code, so you may quote and reuse it with attribution.
        </li>
        <li>
          The judgekappa name and the logo mark identify this project. Please do not use them in a way
          that suggests your product or fork is the official one.
        </li>
        <li>
          Model names and provider names that appear in examples belong to their respective owners
          and are used only to describe compatibility.
        </li>
        <li>
          Figures shown on the landing page and in the docs are illustrative unless a page says
          otherwise. Numbers from your own runs will differ.
        </li>
      </ul>

      <h2>Third party services</h2>
      <p>
        judgekappa can send requests to model providers on your behalf. Your use of those providers is
        governed by their terms and pricing, not ours, and you are responsible for the keys you set
        in your environment and the cost of the requests they authorise.
      </p>

      <h2>Contributions</h2>
      <p>
        By opening a pull request you agree that your contribution is licensed under the MIT
        licence. Contributors are expected to follow the <a href={links.conduct}>code of conduct</a>
        .
      </p>

      <h2>Changes</h2>
      <p>
        These terms may change as the project grows. The current version is always the one in the
        repository, and its history is public. Questions belong on{' '}
        <a href={links.issues}>the issue tracker</a>.
      </p>
      <p style={{ color: 'var(--ink-muted)', fontSize: 14 }}>
        © {site.year} judgekappa contributors.
      </p>
    </LegalPage>
  );
}
