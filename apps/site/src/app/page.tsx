import { L, T, TerminalLines } from '@/components/code';
import { HeroSpotlight } from '@/components/home/hero-spotlight';
import { KappaCard } from '@/components/home/kappa-card';
import { LazyJudge } from '@/components/home/lazy-judge';
import { InstallBlock } from '@/components/install-block';
import { Terminal } from '@/components/terminal';
import { LinkButton } from '@/components/ui/button';
import {
  agreementTableLines,
  bestJudge,
  formatAsPercent,
  fullReportLines,
  humanCeiling,
  weakestCategory,
} from '@/lib/demo-data';
import { site } from '@/lib/site';
import Link from 'next/link';
import styles from './home.module.css';

export default function Home() {
  return (
    <main>
      <div className={styles.hero}>
        <div className={styles.grid} />
        <HeroSpotlight />
        <div className={styles.glow} />
        <div className={styles.edge} />
        <div className={styles.fade} />
        <div className={styles.heroInner}>
          <div className={styles.heroCopy}>
            <div className={styles.badge}>
              <i />
              <span>MIT licensed · Node 22+ · no accounts, no telemetry</span>
            </div>
            <h1 className={styles.title}>
              Does your judge agree with <em>you</em>?
            </h1>
            <p className={styles.lede}>
              Point judgekappa at your human labels and your LLM judge. It reports Cohen&apos;s
              kappa, Krippendorff&apos;s alpha, a confusion matrix and the disagreements worth
              reading. One command, one table, no dashboard to log into.
            </p>
            <div className={styles.installWrap}>
              <InstallBlock />
            </div>
            <div className={styles.ctas}>
              <LinkButton href="/docs/#quickstart">Read the docs</LinkButton>
              <LinkButton href={site.repo} variant="secondary">
                View on GitHub
              </LinkButton>
            </div>
          </div>
          <div className={styles.heroCard}>
            <KappaCard />
          </div>
        </div>

        <div className={styles.termWrap}>
          <Terminal title="zsh · no API key needed" animated>
            <L delay={0.4}>
              <T.g>$</T.g> judgekappa demo
            </L>
            <TerminalLines lines={fullReportLines.slice(0, 1)} firstLineDelay={0.6} />
            <L delay={0.66} />
            <TerminalLines lines={agreementTableLines} firstLineDelay={0.72} />
            <L delay={1.1} />
            <L delay={1.15}>
              <T.g>$</T.g> <T.cursor />
            </L>
          </Terminal>
          <div className={styles.termLink}>
            <Link href="/docs/#terminal">see the full 80 column report →</Link>
            <Link href="/docs/#report">try the interactive HTML report →</Link>
          </div>
        </div>
      </div>

      <section className={styles.section}>
        <div className="reveal" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 className={styles.h2}>Accuracy flatters a judge</h2>
          <p className={styles.sectionLede}>
            If 80 per cent of your items pass, a judge that always says pass is 80 per cent accurate
            and worth nothing. judgekappa reports what is left once guessing is paid for.
          </p>
        </div>
        <LazyJudge />
        <div className={styles.cards}>
          <div className={`${styles.card} reveal`}>
            <div className={styles.figure}>{formatAsPercent(bestJudge.chance)}</div>
            <h3>Corrects for the prior</h3>
            <p>
              In the demo, chance alone earns {formatAsPercent(bestJudge.chance)}. Every figure
              judgekappa prints is net of that.
            </p>
          </div>
          <div className={`${styles.card} reveal`}>
            <div className={styles.figure}>{humanCeiling.alpha.toFixed(3)}</div>
            <h3>Measures against people</h3>
            <p>
              Your annotators disagree too. Their alpha is printed as the ceiling, so you stop
              chasing 1.00.
            </p>
          </div>
          <div className={`${styles.card} reveal`}>
            <div className={styles.figure}>{weakestCategory.kappa.toFixed(2)}</div>
            <h3>Splits by category</h3>
            <p>
              A strong headline usually hides one weak slice. In the demo it is{' '}
              {weakestCategory.name}, at {weakestCategory.kappa.toFixed(2)}.
            </p>
          </div>
        </div>
      </section>

      <section className={styles.section} style={{ paddingTop: 80, gap: 24 }}>
        <h2 className={`${styles.h2} reveal`}>Three steps, then a number</h2>
        <div className={`${styles.steps} reveal`}>
          <div className={styles.step}>
            <span className="kicker">step 01</span>
            <h3>Bring your labels</h3>
            <p>
              A CSV or JSONL with id, input, output and human_label. Two annotators per item unlocks
              alpha and the human ceiling.
            </p>
          </div>
          <div className={styles.step}>
            <span className="kicker">step 02</span>
            <h3>Describe the judge</h3>
            <p>
              A provider, a model, a prompt and a label extraction rule in a small YAML file.
              Declare as many as you like.
            </p>
          </div>
          <div className={styles.step}>
            <span className="kicker">step 03</span>
            <h3>Report and gate</h3>
            <p>
              Print to the terminal, write HTML, JSON and CSV, then fail the build when a floor is
              breached.
            </p>
          </div>
        </div>
        <div className={styles.more}>
          <Link href="/docs/#quickstart">full quickstart in the docs →</Link>
        </div>
      </section>

      <section className={styles.cta}>
        <div className={`${styles.ctaInner} reveal`}>
          <div style={{ flex: '1 1 320px', minWidth: 0 }}>
            <h2>Calibrate before you trust the score</h2>
            <p>
              Install it, point it at 150 labelled items, and find out in about a minute whether
              your judge is measuring anything at all.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <LinkButton href="/docs/#install" variant="onDark">
              Get started
            </LinkButton>
            <LinkButton href={site.repo} variant="ghost">
              GitHub
            </LinkButton>
          </div>
        </div>
      </section>
    </main>
  );
}
