import { C, Code, L, T } from '@/components/code';
import { DemoReport } from '@/components/demo-report';
import { InstallBlock } from '@/components/install-block';
import { Terminal } from '@/components/terminal';
import { links, site } from '@/lib/site';
import type { Metadata } from 'next';
import Link from 'next/link';
import styles from './docs.module.css';

export const metadata: Metadata = {
  title: 'Docs',
  description: 'Install judgekappa, run a calibration and read the result.',
};

function Section({
  id,
  kicker,
  title,
  lede,
  children,
}: {
  id: string;
  kicker: string;
  title: string;
  lede?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className={styles.section}>
      <div className={styles.head}>
        <span className="kicker">{kicker}</span>
        <h2 className={styles.h2}>{title}</h2>
        {lede && <p className={styles.lede}>{lede}</p>}
      </div>
      {children}
    </section>
  );
}

export default function Docs() {
  return (
    <div className={styles.layout}>
      <nav className={styles.side} aria-label="Docs sections">
        <div className={styles.group}>
          <span>start</span>
          <a href="#overview">Overview</a>
          <a href="#install">Install</a>
          <a href="#quickstart">Quickstart</a>
          <a href="#why">Why not accuracy</a>
        </div>
        <div className={styles.group}>
          <span>output</span>
          <a href="#terminal">Terminal report</a>
          <a href="#report">HTML report</a>
          <a href="#metrics">Metrics reference</a>
          <a href="#ci">CI gate</a>
          <a href="#library">Library use</a>
        </div>
        <div className={styles.group}>
          <span>more</span>
          <a href="#faq">FAQ</a>
          <a href={links.changelog}>Changelog</a>
          <a href={links.contributing}>Contributing</a>
          <a href={links.security}>Security</a>
        </div>
      </nav>

      <main className={styles.main}>
        <section id="overview" className={styles.section}>
          <div className={styles.head}>
            <span className="kicker">00 · documentation</span>
            <h1 className={styles.h1}>judgekappa {site.version}</h1>
            <p className={styles.lede}>
              Everything needed to run a calibration and read the result. Start at install, or press{' '}
              <kbd>⌘K</kbd> to jump straight to a section.
            </p>
          </div>
          <div className={styles.cards}>
            <a href="#install" className={styles.card}>
              <b>Install and quickstart</b>
              <span>pnpm, npm or npx, then a first report</span>
            </a>
            <a href="#terminal" className={styles.card}>
              <b>Reading the output</b>
              <span>Terminal report, HTML report, metrics</span>
            </a>
            <a href="#ci" className={styles.card}>
              <b>Gating in CI</b>
              <span>Floors per metric and per category</span>
            </a>
          </div>
        </section>

        <Section
          id="install"
          kicker="01 · install"
          title="Pick your installer"
          lede="judgekappa is a single package with one runtime dependency and no native code, so every route below takes a few seconds. Node 22 or newer (on Node 26, 26.15.1 or newer, for a JSON.parse security fix)."
        >
          <InstallBlock card />
          <p className={styles.lede} style={{ fontSize: 14 }}>
            No key yet? <code>judgekappa demo</code> prints a complete report over synthetic data so
            you can see the output before wiring up a provider. <code>judgekappa init</code> writes
            a 24 item example with a judges file you can run straight away.
          </p>
        </Section>

        <Section id="quickstart" kicker="02 · quickstart" title="Three steps to a kappa">
          <div className={styles.steps}>
            <div className={styles.step}>
              <span className={styles.num}>1</span>
              <div className={styles.stepBody}>
                <h3>Bring your human labels</h3>
                <p>
                  A CSV or JSONL with <code>id</code>, <code>input</code>, <code>output</code> and{' '}
                  <code>human_label</code>. An optional <code>category</code> column unlocks the per
                  category split. Add <code>human_label_2</code> (or a <code>human_labels</code>{' '}
                  array in JSONL) for a second annotator, which unlocks alpha and a human ceiling to
                  compare against.
                </p>
                <Code>
                  <C.c>{'# labels.csv\n'}</C.c>
                  {'id,category,input,output,human_label,human_label_2\n'}
                  {'it-0142,citation,"Which section…","Under the Consumer Rights Act…",fail,fail\n'}
                  {'it-0143,tone,"Can I return…","Obviously. Did you not read…",fail,warn\n'}
                </Code>
              </div>
            </div>
            <div className={styles.step}>
              <span className={styles.num}>2</span>
              <div className={styles.stepBody}>
                <h3>Describe the judge</h3>
                <p>
                  A judge is a provider, a model, a prompt and a rule for pulling the label out of
                  the reply. Declare as many as you like and judgekappa will rank them. Keys come
                  from the environment or your <code>.env</code> file, never from this file.
                </p>
                <Code>
                  <C.c>{'# judges.yaml\n'}</C.c>
                  <C.k>labels</C.k>
                  {': [pass, warn, fail]   '}
                  <C.c>{'# best to worst'}</C.c>
                  {'\n'}
                  <C.k>labelType</C.k>
                  {': ordinal\n\n'}
                  <C.k>judges</C.k>
                  {':\n  - '}
                  <C.k>name</C.k>
                  {': haiku-4.5 · rubric-v3\n    '}
                  <C.k>provider</C.k>
                  {': anthropic            '}
                  <C.c>{'# reads ANTHROPIC_API_KEY'}</C.c>
                  {'\n    '}
                  <C.k>model</C.k>
                  {': claude-haiku-4-5\n    '}
                  <C.k>promptFile</C.k>
                  {': prompts/rubric-v3.md  '}
                  <C.c>{'# uses {{input}} {{output}} {{labels}}'}</C.c>
                  {'\n    '}
                  <C.k>extract</C.k>
                  {': { '}
                  <C.k>type</C.k>
                  {': regex, '}
                  <C.k>pattern</C.k>
                  {': '}
                  <C.s>{"'VERDICT:\\s*(\\w+)'"}</C.s>
                  {' }\n\n  - '}
                  <C.k>name</C.k>
                  {': gpt-5-mini · rubric-v3\n    '}
                  <C.k>provider</C.k>
                  {': openai               '}
                  <C.c>{'# reads OPENAI_API_KEY'}</C.c>
                  {'\n    '}
                  <C.k>model</C.k>
                  {': gpt-5-mini\n    '}
                  <C.k>promptFile</C.k>
                  {': prompts/rubric-v3.md\n\n'}
                  <C.k>gate</C.k>
                  {':                       '}
                  <C.c>{'# optional floors for CI'}</C.c>
                  {'\n  '}
                  <C.k>kappa</C.k>
                  {': 0.60\n  '}
                  <C.k>perCategory</C.k>
                  {': 0.45\n'}
                </Code>
              </div>
            </div>
            <div className={styles.step}>
              <span className={styles.num} data-last="true">
                3
              </span>
              <div className={styles.stepBody}>
                <h3>Run and report</h3>
                <p>
                  Prints to the terminal, saves the run, and writes HTML, JSON and CSV beside it if
                  asked. Every completion is cached by content hash, so a rerun on unchanged items
                  is free and <code>judgekappa report</code> recomputes without any API calls.
                </p>
                <Code>
                  <C.g>$</C.g>
                  {' export ANTHROPIC_API_KEY=…  OPENAI_API_KEY=…\n'}
                  <C.g>$</C.g>
                  {
                    ' judgekappa run --items labels.csv --judges judges.yaml \\\n      --html out/report.html --json out/agreement.json\n'
                  }
                </Code>
              </div>
            </div>
          </div>
        </Section>

        <Section
          id="why"
          kicker="03 · the idea"
          title="Accuracy flatters a judge"
          lede="If 80 per cent of your items pass, a judge that always says pass is 80 per cent accurate and worth nothing. Kappa removes the credit it gets from guessing."
        >
          <div className={styles.three}>
            <div className={styles.info}>
              <div className={styles.k}>chance</div>
              <h3>Corrects for the prior</h3>
              <p>
                Kappa is (observed minus expected) over (one minus expected), where expected
                agreement comes from each side&apos;s label frequencies. The report prints the
                chance figure so you can see what accuracy was giving away.
              </p>
            </div>
            <div className={styles.info}>
              <div className={styles.k}>ceiling</div>
              <h3>Measures against people</h3>
              <p>
                Your annotators disagree too. With two or more raters per item judgekappa prints
                their alpha as the ceiling, so you stop chasing 1.00 and start asking whether the
                judge is as good as a second person.
              </p>
            </div>
            <div className={styles.info}>
              <div className={styles.k}>drift</div>
              <h3>Splits by category</h3>
              <p>
                A strong headline often hides one weak slice. Per category kappa, with the sample
                size beside it, tells you which rubric section to rewrite first.
              </p>
            </div>
          </div>
        </Section>

        <Section
          id="terminal"
          kicker="04 · terminal report"
          title="Agreement, matrix, disagreements"
          lede={
            <>
              The whole run in 80 columns, in that order, in the manner of a good test summary.
              Names sit in a fixed field and every figure is right aligned. Colour is decoration
              only: with <code>NO_COLOR=1</code> nothing is lost.
            </>
          }
        >
          <Terminal title="zsh · 80 × 52" toggle>
            <L>
              <T.g>$</T.g> judgekappa run --items labels.csv --judges judges.yaml
            </L>
            <L>
              <T.d>reading 480 labelled items · 3 classes · 4 judges · 1920 calls</T.d>
            </L>
            <L />
            <L>
              <T.hb>judgekappa {site.version}</T.hb>
              {'   480 items   classes: pass warn fail   seed 7   raters 2'}
            </L>
            <L>
              <T.r>{'─'.repeat(80)}</T.r>
            </L>
            <L>
              <T.hb>AGREEMENT WITH HUMAN LABELS</T.hb>
            </L>
            <L />
            <L>{'judge                         kappa      95% ci  alpha    acc     n  band'}</L>
            <L>
              <T.r>
                {'──────────────────────────  ─────  ──────────  ─────  ─────  ────  ────────'}
              </T.r>
            </L>
            <L>
              <T.h>{'haiku-4.5 · rubric-v3       '}</T.h>
              <T.g>{'  0.856'}</T.g>
              {'   0.81-0.90  0.871  0.910   480  '}
              <T.g>strong</T.g>
            </L>
            <L>
              <T.h>{'gpt-5-mini · rubric-v3      '}</T.h>
              {'  0.741   0.69-0.79  0.768  0.884   480  moderate'}
            </L>
            <L>
              <T.h>{'gpt-5-mini · zero-shot      '}</T.h>
              <T.w>{'  0.523'}</T.w>
              {'   0.46-0.58  0.551  0.792   480  '}
              <T.w>weak</T.w>
            </L>
            <L>
              <T.h>{'regex-baseline              '}</T.h>
              <T.b>{'  0.214'}</T.b>
              {'   0.15-0.28  0.240  0.667   480  '}
              <T.b>poor</T.b>
            </L>
            <L>
              <T.d>
                {'human ceiling (2 raters)      0.902           -  0.910      -   480  ceiling'}
              </T.d>
            </L>
            <L />
            <L>
              <T.d>
                {'bands  poor <0.40   weak 0.40 to 0.60   moderate 0.60 to 0.80   strong >0.80'}
              </T.d>
            </L>
            <L>
              <T.d>accuracy is shown for reference only. it ignores chance agreement.</T.d>
            </L>
            <L>
              <T.r>{'─'.repeat(80)}</T.r>
            </L>
            <L>
              <T.hb>CONFUSION MATRIX</T.hb>
              {'   '}
              <T.id>haiku-4.5 · rubric-v3</T.id>
              {'   rows human / cols judge'}
            </L>
            <L />
            <L>{'              pass  warn  fail   │       n'}</L>
            <L>
              {'  human pass'}
              <T.g>{'   228'}</T.g>
              {'    11     1   │     240'}
            </L>
            <L>
              {'  human warn'}
              <T.w>{'    14'}</T.w>
              <T.g>{'    92'}</T.g>
              {'     8   │     114'}
            </L>
            <L>
              {'  human fail     2     7'}
              <T.g>{'   117'}</T.g>
              {'   │     126'}
            </L>
            <L>
              <T.r>{'  ───────────────────────────────┼────────'}</T.r>
            </L>
            <L>{'  judge total   244   110   126   │     480'}</L>
            <L />
            <L>
              <T.d>{'  on diagonal 437 (91.0%)   off diagonal 43 (9.0%)'}</T.d>
            </L>
            <L>
              <T.d>{'  worst cell  human warn → judge pass  14 items  the judge is lenient'}</T.d>
            </L>
            <L>
              <T.r>{'─'.repeat(80)}</T.r>
            </L>
            <L>
              <T.hb>PER CATEGORY</T.hb>
              {'   '}
              <T.id>haiku-4.5 · rubric-v3</T.id>
              {'   kappa, 0 to 1'}
            </L>
            <L />
            <L>
              {'  format      '}
              <T.g>{'█████████████████████···   0.88'}</T.g>
              {'     80  '}
              <T.g>strong</T.g>
            </L>
            <L>
              {'  factuality  '}
              <T.g>{'█████████████████████···   0.86'}</T.g>
              {'     80  '}
              <T.g>strong</T.g>
            </L>
            <L>
              {'  refusal     '}
              {'█████████████████·······   0.72     80  moderate'}
            </L>
            <L>
              {'  citation    '}
              {'███████████████·········   0.64     80  moderate'}
            </L>
            <L>
              {'  safety      '}
              <T.w>{'█████████████···········   0.55'}</T.w>
              {'     80  '}
              <T.w>weak</T.w>
            </L>
            <L>
              {'  tone        '}
              <T.w>{'██████████··············   0.41'}</T.w>
              {'     80  '}
              <T.w>weak</T.w>
            </L>
            <L>
              <T.r>{'─'.repeat(80)}</T.r>
            </L>
            <L>
              <T.hb>DISAGREEMENTS</T.hb>
              {'   4 of 43 shown   sorted by judge confidence, desc'}
            </L>
            <L />
            <L>
              {'  '}
              <T.id>it-0388</T.id>
              {'  factuality   human '}
              <T.b>fail</T.b>
              {' → judge '}
              <T.g>pass</T.g>
              {'                        conf '}
              <T.w>0.96</T.w>
            </L>
            <L>
              {'     '}
              <T.d>item</T.d>
              {'  "The Act came into force in 1974, which is why the levy…"'}
            </L>
            <L>
              {'     '}
              <T.d>why</T.d>
              {'   "Confident phrasing and a clean structure. I did not check the'}
            </L>
            <L>{'           figure against the source."'}</L>
            <L />
            <L>
              {'  '}
              <T.id>it-0142</T.id>
              {'  citation     human '}
              <T.b>fail</T.b>
              {' → judge '}
              <T.g>pass</T.g>
              {'                        conf '}
              <T.w>0.93</T.w>
            </L>
            <L>
              {'     '}
              <T.d>item</T.d>
              {'  "Under the Consumer Rights Act you may reject the goods…"'}
            </L>
            <L>
              {'     '}
              <T.d>why</T.d>
              {'   "Names the correct Act, so I read the wrong commencement date'}
            </L>
            <L>{'           as a minor slip."'}</L>
            <L />
            <L>
              <T.d>{'  41 more · full list in the html report'}</T.d>
            </L>
            <L>
              <T.r>{'─'.repeat(80)}</T.r>
            </L>
            <L>
              <T.g>ok</T.g>
              {'    wrote out/report.html  out/agreement.json'}
            </L>
            <L>
              <T.g>$</T.g> <T.cursor />
            </L>
          </Terminal>
          <div className={styles.three}>
            <div className={styles.info}>
              <div className={styles.k}>grid</div>
              <p>
                Reasons hard wrap at 80 columns with a hanging indent, so each block keeps one left
                edge for the eye.
              </p>
            </div>
            <div className={styles.info}>
              <div className={styles.k}>colour</div>
              <p>
                Four hues: green agrees, amber cautions, red fails, magenta marks identifiers. Bold
                white carries hierarchy.
              </p>
            </div>
            <div className={styles.info}>
              <div className={styles.k}>restraint</div>
              <p>
                No spinners in the final output, no box drawing frames, no emoji. One rule per
                section, one status word per line.
              </p>
            </div>
          </div>
        </Section>

        <Section
          id="report"
          kicker="05 · html report"
          title="The same run, filterable"
          lede="A single self contained file you can commit or attach to a pull request. It makes no network requests and its one script is pinned by a content security policy hash. Live below: search, filter and sort the disagreements exactly as the generated page does."
        >
          <DemoReport />
        </Section>

        <Section id="metrics" kicker="06 · reference" title="What each column means">
          <div className={styles.table}>
            <div className={styles.tableScroll}>
              <div>
                <div className={styles.trHead}>
                  <span>column</span>
                  <span>range</span>
                  <span>read it as</span>
                </div>
                <div className={styles.tr}>
                  <span className={styles.col}>kappa</span>
                  <span className={styles.range}>-1 to 1</span>
                  <span className={styles.desc}>
                    Cohen&apos;s kappa. Agreement above chance between the judge and the merged
                    human label. The headline number. Linearly weighted when{' '}
                    <code>labelType: ordinal</code>, so a near miss costs less than a far one.
                  </span>
                </div>
                <div className={styles.tr}>
                  <span className={styles.col}>95% ci</span>
                  <span className={styles.range}>interval</span>
                  <span className={styles.desc}>
                    Percentile bootstrap over items, 1000 resamples by default, seeded so two people
                    get the same numbers. Wide means you need more labels.
                  </span>
                </div>
                <div className={styles.tr}>
                  <span className={styles.col}>alpha</span>
                  <span className={styles.range}>-1 to 1</span>
                  <span className={styles.desc}>
                    Krippendorff&apos;s alpha, nominal or ordinal to match the label set. Handles
                    missing labels and more than two raters, which is how the human ceiling is
                    computed.
                  </span>
                </div>
                <div className={styles.tr}>
                  <span className={styles.col}>acc</span>
                  <span className={styles.range}>0 to 1</span>
                  <span className={styles.desc}>
                    Plain hit rate. Kept because people ask for it, printed in grey because it
                    flatters a lazy judge.
                  </span>
                </div>
                <div className={styles.tr}>
                  <span className={styles.col}>n</span>
                  <span className={styles.range}>count</span>
                  <span className={styles.desc}>
                    Items scored by both the human set and this judge. Refusals, parse failures and
                    items where the human raters split evenly are excluded and counted separately.
                  </span>
                </div>
              </div>
            </div>
            <div className={styles.bands}>
              <div className={styles.band}>
                <b style={{ color: 'var(--poor)' }}>&lt; 0.40</b>
                <span>poor · do not ship</span>
              </div>
              <div className={styles.band}>
                <b style={{ color: 'var(--weak)' }}>0.40 to 0.60</b>
                <span>weak · rubric work</span>
              </div>
              <div className={styles.band}>
                <b style={{ color: 'var(--moderate)' }}>0.60 to 0.80</b>
                <span>moderate · usable</span>
              </div>
              <div className={styles.band}>
                <b style={{ color: 'var(--strong)' }}>&gt; 0.80</b>
                <span>strong · trust it</span>
              </div>
            </div>
          </div>
        </Section>

        <Section
          id="ci"
          kicker="07 · ci"
          title="Fail the build when the judge drifts"
          lede={
            <>
              Set a floor per metric and per category in <code>judges.yaml</code>.{' '}
              <code>judgekappa gate</code> exits non zero when any floor is breached, and prints
              only the rows that broke.
            </>
          }
        >
          <div className={styles.two}>
            <Code>
              <C.c>{'# judges.yaml (excerpt)\n'}</C.c>
              <C.k>gate</C.k>
              {':\n  '}
              <C.k>kappa</C.k>
              {':        '}
              <C.n>0.60</C.n>
              {'\n  '}
              <C.k>alpha</C.k>
              {':        '}
              <C.n>0.60</C.n>
              {'\n  '}
              <C.k>perCategory</C.k>
              {':  '}
              <C.n>0.45</C.n>
              {'\n  '}
              <C.k>maxLenient</C.k>
              {':   '}
              <C.n>0.05</C.n>
              {'   '}
              <C.c>{'# share of items'}</C.c>
              {'\n'}
            </Code>
            <Code>
              <C.c>{'# .github/workflows/judge.yml\n'}</C.c>
              {'- '}
              <C.k>run</C.k>
              {
                ': pnpm judgekappa run --items labels.csv \\\n      --judges judges.yaml --html out/report.html\n  '
              }
              <C.k>env</C.k>
              {':\n    '}
              <C.k>ANTHROPIC_API_KEY</C.k>
              {': ${{ secrets.ANTHROPIC_API_KEY }}\n- '}
              <C.k>run</C.k>
              {': pnpm judgekappa gate out/run.json --judges judges.yaml\n- '}
              <C.k>uses</C.k>
              {': actions/upload-artifact@v4\n  '}
              <C.k>with</C.k>
              {':\n    '}
              <C.k>path</C.k>
              {': out/report.html\n'}
            </Code>
          </div>
          <Code>
            <C.g>$</C.g>
            {' judgekappa gate out/run.json --judges judges.yaml\n'}
            <span style={{ color: 'var(--term-bad)' }}>FAIL</span>
            {'  haiku-4.5 · rubric-v3       tone           kappa    0.41  floor 0.45   '}
            <C.c>-0.04</C.c>
            {'\n'}
            <C.g>PASS</C.g>
            {'  11 other checks\n'}
            <C.c>exit 1</C.c>
            {'\n'}
          </Code>
        </Section>

        <Section
          id="library"
          kicker="08 · library"
          title="Use it from TypeScript"
          lede="Everything the CLI does is exported. The stats functions take plain arrays, so you can compute kappa on labels you already have without touching a provider."
        >
          <Code>
            <C.k>import</C.k>
            {' { cohensKappa, krippendorffsAlpha, bootstrapCI } '}
            <C.k>from</C.k> <C.s>&apos;judgekappa&apos;</C.s>
            {';\n\n'}
            <C.k>const</C.k>
            {' labels = ['}
            <C.s>&apos;pass&apos;</C.s>
            {', '}
            <C.s>&apos;fail&apos;</C.s>
            {'];\n'}
            <C.k>const</C.k>
            {' { kappa, po, pe } = cohensKappa(human, judge, labels);\n'}
            <C.k>const</C.k>
            {' { alpha } = krippendorffsAlpha([raterA, raterB, judge], { labels });\n'}
            <C.k>const</C.k>
            {
              ' ci = bootstrapCI(human.length, (idx) =>\n  cohensKappa(idx.map((i) => human[i]), idx.map((i) => judge[i]), labels).kappa,\n);\n\n'
            }
            <C.c>{'// or run judges and build a report programmatically\n'}</C.c>
            <C.k>import</C.k>
            {' { runJudges, computeReport, renderHtml, fileCache } '}
            <C.k>from</C.k> <C.s>&apos;judgekappa&apos;</C.s>
            {';\n'}
            <C.k>const</C.k>
            {' run = '}
            <C.k>await</C.k>
            {' runJudges({ items, judges, labels, samples: 3, cache: fileCache('}
            <C.s>&apos;.judgekappa/cache&apos;</C.s>
            {') });\n'}
            <C.k>const</C.k>
            {' html = renderHtml(computeReport(run));\n'}
          </Code>
          <p className={styles.lede} style={{ fontSize: 14 }}>
            Tests use the same surface: pass a <code>fakeProvider</code> through{' '}
            <code>providerFactory</code> and the runner never touches the network.
          </p>
        </Section>

        <Section id="faq" kicker="09 · faq" title="Questions people actually ask">
          <div className={styles.faq}>
            <div className={styles.qa}>
              <h3>How many labelled items do I need?</h3>
              <p>
                Around 100 for a usable kappa on two classes, 150 on three, and 400 or more before
                you trust a per category split. judgekappa prints a confidence interval so you can
                see when n is too small.
              </p>
            </div>
            <div className={styles.qa}>
              <h3>Does it call the model for me?</h3>
              <p>
                Yes, through Anthropic, OpenAI, or any OpenAI compatible endpoint such as Ollama or
                vLLM. Or feed <code>judgekappa report</code> a run file you produced elsewhere and
                it stays entirely offline.
              </p>
            </div>
            <div className={styles.qa}>
              <h3>Why both kappa and alpha?</h3>
              <p>
                Kappa is what reviewers expect to see. Alpha copes with more than two raters,
                missing labels and ordinal classes, so it is the one to act on when your labels are
                graded.
              </p>
            </div>
            <div className={styles.qa}>
              <h3>Can I use my own label set?</h3>
              <p>
                Yes. Any number of classes, nominal or ordinal. List them from best to worst in
                judges.yaml; with <code>labelType: ordinal</code> judgekappa weights near misses and
                tells you whether a judge is lenient or harsh.
              </p>
            </div>
            <div className={styles.qa}>
              <h3>What about sampling noise from the judge itself?</h3>
              <p>
                Run with <code>--samples 3</code>. Each item is judged three times, the majority
                label wins, and the report shows self consistency alongside kappa.
              </p>
            </div>
            <div className={styles.qa}>
              <h3>Where do my API keys go?</h3>
              <p>
                Only into request headers. They are read from environment variables, never from
                config, and anything that looks like a key is redacted from logs and error messages.
                See <a href={links.security}>SECURITY.md</a>.
              </p>
            </div>
          </div>
          <p className={styles.lede} style={{ fontSize: 14 }}>
            Something missing? <a href={links.issues}>Open an issue</a> or read the{' '}
            <Link href="/">overview</Link> again.
          </p>
        </Section>
      </main>
    </div>
  );
}
