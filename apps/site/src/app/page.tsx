import { L, T } from '@/components/code';
import { InstallBlock } from '@/components/install-block';
import { KappaCard } from '@/components/kappa-card';
import { Terminal } from '@/components/terminal';
import { LinkButton } from '@/components/ui/button';
import { site } from '@/lib/site';
import Link from 'next/link';
import styles from './home.module.css';

export default function Home() {
  return (
    <main>
      <div className={styles.hero}>
        <div className={styles.grid} />
        <div className={styles.glow} />
        <div className={styles.edge} />
        <div className={styles.fade} />
        <div className={styles.heroInner}>
          <div className={styles.heroCopy}>
            <div className={styles.badge}>
              <i />
              <span>MIT licensed · Node 20+ · no accounts, no telemetry</span>
            </div>
            <h1 className={styles.title}>
              Does your judge agree with <em>you</em>?
            </h1>
            <p className={styles.lede}>
              Point judgekappa at your human labels and your LLM judge. It reports Cohen&apos;s kappa,
              Krippendorff&apos;s alpha, a confusion matrix and the disagreements worth reading. One
              command, one table, no dashboard to log into.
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
          <Terminal title="zsh · 80 columns, nothing wraps" animated>
            <L delay={0.4}>
              <T.g>$</T.g> judgekappa run --items labels.csv --judges judges.yaml
            </L>
            <L delay={0.55}>
              <T.d>reading 480 labelled items · 3 classes · 4 judges · 1920 calls</T.d>
            </L>
            <L delay={0.6} />
            <L delay={0.7}>
              {'judge                         kappa      95% ci  alpha    acc     n  band'}
            </L>
            <L delay={0.78}>
              <T.r>
                {'──────────────────────────  ─────  ──────────  ─────  ─────  ────  ────────'}
              </T.r>
            </L>
            <L delay={0.86}>
              <T.h>{'haiku-4.5 · rubric-v3       '}</T.h>
              <T.g>{'  0.856'}</T.g>
              {'   0.81-0.90  0.871  0.910   480  '}
              <T.g>strong</T.g>
            </L>
            <L delay={0.94}>
              <T.h>{'gpt-5-mini · rubric-v3      '}</T.h>
              {'  0.741   0.69-0.79  0.768  0.884   480  moderate'}
            </L>
            <L delay={1.02}>
              <T.h>{'gpt-5-mini · zero-shot      '}</T.h>
              <T.w>{'  0.523'}</T.w>
              {'   0.46-0.58  0.551  0.792   480  '}
              <T.w>weak</T.w>
            </L>
            <L delay={1.1}>
              <T.h>{'regex-baseline              '}</T.h>
              <T.b>{'  0.214'}</T.b>
              {'   0.15-0.28  0.240  0.667   480  '}
              <T.b>poor</T.b>
            </L>
            <L delay={1.18}>
              <T.d>
                {'human ceiling (2 raters)      0.902           -  0.910      -   480  ceiling'}
              </T.d>
            </L>
            <L delay={1.2} />
            <L delay={1.3}>
              <T.w>warn</T.w>
              {'  gpt-5-mini · zero-shot is below the 0.60 gate in judges.yaml'}
            </L>
            <L delay={1.4}>
              <T.g>ok</T.g>
              {'    wrote out/report.html  out/agreement.json  out/matrix.csv'}
            </L>
            <L delay={1.5}>
              <T.g>$</T.g> <T.cursor />
            </L>
          </Terminal>
          <div className={styles.termLink}>
            <Link href="/docs/#terminal">see the full 80 column report →</Link>
          </div>
        </div>
      </div>

      <section className={styles.section}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 className={styles.h2}>Accuracy flatters a judge</h2>
          <p className={styles.sectionLede}>
            If 80 per cent of your items pass, a judge that always says pass is 80 per cent accurate
            and worth nothing. judgekappa reports what is left once guessing is paid for.
          </p>
        </div>
        <div className={styles.cards}>
          <div className={styles.card}>
            <div className={styles.figure}>37.8%</div>
            <h3>Corrects for the prior</h3>
            <p>
              Chance alone earns 37.8 per cent on this run. Every figure judgekappa prints is net of
              that.
            </p>
          </div>
          <div className={styles.card}>
            <div className={styles.figure}>0.910</div>
            <h3>Measures against people</h3>
            <p>
              Your annotators disagree too. Their alpha is printed as the ceiling, so you stop
              chasing 1.00.
            </p>
          </div>
          <div className={styles.card}>
            <div className={styles.figure}>0.41</div>
            <h3>Splits by category</h3>
            <p>A strong headline usually hides one weak slice. On this run it is tone, at 0.41.</p>
          </div>
        </div>
      </section>

      <section className={styles.section} style={{ paddingTop: 80, gap: 24 }}>
        <h2 className={styles.h2}>Three steps, then a number</h2>
        <div className={styles.steps}>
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
        <div className={styles.ctaInner}>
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
