'use client';

import { LABEL_COLOUR, categories, colourForKappaBand, disagreements } from '@/lib/demo-data';
import { useMemo, useState } from 'react';
import { Button } from 'react-aria-components';
import styles from './demo-report.module.css';
import { Chip, SearchField, Select } from './ui/fields';

const LABELS = ['pass', 'warn', 'fail'];

/** A confident wrong verdict is the most worrying, so it gets the strongest colour. */
function colourForJudgeConfidence(judgeConfidence: number): string {
  if (judgeConfidence >= 0.9) {
    return 'var(--poor)';
  }
  if (judgeConfidence >= 0.7) {
    return 'var(--weak)';
  }
  return 'var(--ink-muted)';
}

/** A live copy of the generated HTML report, so the docs can show filtering in place. */
export function DemoReport() {
  const [query, setQuery] = useState('');
  const [human, setHuman] = useState('all');
  const [judge, setJudge] = useState('all');
  const [category, setCategory] = useState('all');

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return disagreements.filter(
      (d) =>
        (human === 'all' || d.human === human) &&
        (judge === 'all' || d.judge === judge) &&
        (category === 'all' || d.category === category) &&
        (q === '' || `${d.id} ${d.category} ${d.item} ${d.reason}`.toLowerCase().includes(q)),
    );
  }, [query, human, judge, category]);

  const reset = () => {
    setQuery('');
    setHuman('all');
    setJudge('all');
    setCategory('all');
  };
  const labelOptions = (role: string) => [
    { id: 'all', label: `${role}: any` },
    ...LABELS.map((l) => ({ id: l, label: `${role}: ${l}` })),
  ];

  return (
    <div className={styles.frame}>
      <div className={styles.bar}>
        <span className={styles.dot} />
        <span className={styles.dot} />
        <span className={styles.dot} />
        <span className={styles.barTitle}>out/report.html</span>
      </div>
      <div className={styles.body}>
        <div>
          <h3 className={styles.title}>haiku-4.5 · rubric-v3 against 480 human labels</h3>
          <span className={styles.sub}>run 2026-09-11 09:14 UTC · seed 7 · 2 raters per item</span>
        </div>

        <div className={styles.tiles}>
          <div className={styles.tile}>
            <div className={styles.k}>cohen&apos;s kappa</div>
            <div className={styles.v} style={{ color: 'var(--strong)' }}>
              0.856
            </div>
            <div className={styles.s}>strong · CI 0.81 to 0.90</div>
          </div>
          <div className={styles.tile}>
            <div className={styles.k}>krippendorff&apos;s alpha</div>
            <div className={styles.v}>0.871</div>
            <div className={styles.s}>ordinal · ceiling 0.910</div>
          </div>
          <div className={styles.tile}>
            <div className={styles.k}>raw accuracy</div>
            <div className={styles.v}>91.0%</div>
            <div className={styles.s}>chance alone 37.8%</div>
          </div>
          <div className={styles.tile}>
            <div className={styles.k}>disagreements</div>
            <div className={styles.v}>43</div>
            <div className={styles.s}>28 lenient · 15 harsh</div>
          </div>
        </div>

        <div className={styles.two}>
          <div className={styles.panel}>
            <div className={styles.panelHead}>
              <h4>Agreement per category</h4>
              <span className={styles.sub}>kappa · 0 to 1</span>
            </div>
            <p>The headline hides a wide spread. Tone is the slice to fix first.</p>
            <div className={styles.cats}>
              {categories.map((c) => (
                <div className={styles.cat} key={c.name}>
                  <span className={styles.n}>{c.name}</span>
                  <span className={styles.track}>
                    <span
                      className={styles.fill}
                      style={{
                        width: `${Math.round(c.kappa * 100)}%`,
                        background: colourForKappaBand(c.kappa),
                      }}
                    />
                  </span>
                  <span className={styles.v} style={{ color: colourForKappaBand(c.kappa) }}>
                    {c.kappa.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
            <div className={styles.legend}>
              <span>
                <i style={{ background: 'var(--strong)' }} />
                strong
              </span>
              <span>
                <i style={{ background: 'var(--moderate)' }} />
                moderate
              </span>
              <span>
                <i style={{ background: 'var(--weak)' }} />
                weak
              </span>
              <span>
                <i style={{ background: 'var(--poor)' }} />
                poor
              </span>
            </div>
          </div>

          <div className={styles.panel}>
            <h4>Confusion matrix</h4>
            <p>Rows are human, columns are judge.</p>
            <div className={styles.matrix}>
              <span />
              <span className={styles.mh}>pass</span>
              <span className={styles.mh}>warn</span>
              <span className={styles.mh}>fail</span>
              <span className={styles.mh} style={{ textAlign: 'right' }}>
                n
              </span>
              <Row
                label="pass"
                cells={[
                  [228, 'd'],
                  [11, 'l'],
                  [1, 'f'],
                ]}
                total={240}
              />
              <Row
                label="warn"
                cells={[
                  [14, 'm'],
                  [92, 'd'],
                  [8, 'l'],
                ]}
                total={114}
              />
              <Row
                label="fail"
                cells={[
                  [2, 'f'],
                  [7, 'l'],
                  [117, 'd'],
                ]}
                total={126}
              />
              <span className={styles.mh} style={{ textAlign: 'left' }}>
                judge
              </span>
              <span className={styles.mt} style={{ textAlign: 'center' }}>
                244
              </span>
              <span className={styles.mt} style={{ textAlign: 'center' }}>
                110
              </span>
              <span className={styles.mt} style={{ textAlign: 'center' }}>
                126
              </span>
              <span className={styles.mt} style={{ color: 'var(--ink-strong)', fontWeight: 500 }}>
                480
              </span>
            </div>
            <p className={styles.note}>
              Heaviest off diagonal cell: human <span className="mono">warn</span> read as judge{' '}
              <span className="mono">pass</span>, 14 items. Lenient rather than noisy.
            </p>
          </div>
        </div>

        <div className={styles.table}>
          <div className={styles.tableHead}>
            <div className={styles.panelHead}>
              <h4 style={{ fontSize: 16 }}>Disagreements</h4>
              <span className={styles.sub}>{rows.length} of 43 · by confidence</span>
            </div>
            <p
              style={{
                margin: '6px 0 0',
                fontSize: 13.5,
                lineHeight: 1.5,
                color: 'var(--ink-muted)',
                maxWidth: '70ch',
              }}
            >
              Each row carries the judge&apos;s own reason, so you can tell a labelling error from a
              rubric gap.
            </p>
          </div>
          <div className={styles.filters}>
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder="Search items and reasons"
              label="Search disagreements"
            />
            <Select
              value={human}
              onChange={setHuman}
              options={labelOptions('human')}
              label="Human label"
            />
            <Select
              value={judge}
              onChange={setJudge}
              options={labelOptions('judge')}
              label="Judge label"
            />
          </div>
          <div className={styles.chips}>
            <Chip selected={category === 'all'} onChange={() => setCategory('all')}>
              all categories
            </Chip>
            {categories.map((c) => (
              <Chip
                key={c.name}
                selected={category === c.name}
                onChange={(on) => setCategory(on ? c.name : 'all')}
              >
                {c.name}
              </Chip>
            ))}
          </div>
          <div className={styles.scroll}>
            <div>
              <div className={styles.rowHead}>
                <span>item</span>
                <span>category</span>
                <span>human → judge</span>
                <span>judge&apos;s reason</span>
                <span style={{ textAlign: 'right' }}>conf</span>
              </div>
              {rows.map((d) => (
                <div className={styles.row} key={d.id}>
                  <span className={styles.id}>{d.id}</span>
                  <span className={styles.category}>{d.category}</span>
                  <span className={styles.hj}>
                    <b style={{ color: LABEL_COLOUR[d.human] }}>{d.human}</b>
                    <span className={styles.arrow}>→</span>
                    <b style={{ color: LABEL_COLOUR[d.judge] }}>{d.judge}</b>
                  </span>
                  <span className={styles.reason}>
                    {d.reason}
                    <span className={styles.item}>{d.item}</span>
                  </span>
                  <span className={styles.conf} style={{ color: colourForJudgeConfidence(d.conf) }}>
                    {d.conf.toFixed(2)}
                  </span>
                </div>
              ))}
              {rows.length === 0 && (
                <div className={styles.empty}>
                  Nothing matches those filters.{' '}
                  <Button className={styles.clear} onPress={reset}>
                    Clear all
                  </Button>
                </div>
              )}
            </div>
          </div>
          <div className={styles.foot}>
            <span>lenient = judge picked an earlier label than the human</span>
            <span style={{ color: '#d9d2ec' }}>|</span>
            <span>full run in agreement.json</span>
          </div>
        </div>
      </div>
    </div>
  );
}

type Tone = 'd' | 'l' | 'm' | 'f';
const TONE: Record<Tone, { background: string; color: string; fontWeight?: number }> = {
  d: { background: '#6c4ae6', color: '#fff', fontWeight: 500 },
  l: { background: '#efeafe', color: '#4f2fbd' },
  m: { background: '#e0d5fa', color: '#4f2fbd', fontWeight: 500 },
  f: { background: '#f7f4ff', color: '#9a95ab' },
};

function Row({
  label,
  cells,
  total,
}: { label: string; cells: Array<[number, Tone]>; total: number }) {
  return (
    <>
      <span className={styles.mr}>{label}</span>
      {cells.map(([v, t], i) => (
        <span className={styles.cell} style={TONE[t]} key={`${label}-${LABELS[i]}`}>
          {v}
        </span>
      ))}
      <span className={styles.mt}>{total}</span>
    </>
  );
}
