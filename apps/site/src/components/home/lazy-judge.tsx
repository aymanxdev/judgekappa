'use client';

import { useId, useState } from 'react';
import styles from './home-widgets.module.css';

const LOWEST_PASS_PERCENT = 50;
const HIGHEST_PASS_PERCENT = 95;

/**
 * A judge that answers pass to everything. Its accuracy equals the share of
 * items the humans passed, while its kappa stays at zero: it agrees exactly as
 * often as chance would, so it has learned nothing.
 */
export function LazyJudge() {
  const [humanPassPercent, setHumanPassPercent] = useState(80);
  const sliderId = useId();

  return (
    <div className={`${styles.lazyJudge} reveal`}>
      <div>
        <span className="kicker">try it</span>
        <h3>A judge that always says pass</h3>
        <p>
          It never reads the answer. Slide how often your humans say pass and watch its accuracy
          climb, while kappa sees straight through it.
        </p>
        <label className={styles.sliderLabel} htmlFor={sliderId}>
          <span>
            Humans say pass on <b>{humanPassPercent}%</b> of items
          </span>
          <input
            id={sliderId}
            className={styles.slider}
            type="range"
            min={LOWEST_PASS_PERCENT}
            max={HIGHEST_PASS_PERCENT}
            step={1}
            value={humanPassPercent}
            onChange={(event) => setHumanPassPercent(Number(event.target.value))}
          />
        </label>
      </div>
      <div className={styles.meters} aria-live="polite">
        <div className={styles.meter}>
          <span className={styles.meterName}>accuracy</span>
          <span className={styles.meterTrack}>
            <span
              className={styles.meterFill}
              style={{ width: `${humanPassPercent}%`, background: 'var(--strong)' }}
            />
          </span>
          <span className={styles.meterValue} style={{ color: 'var(--strong)' }}>
            {humanPassPercent}%
          </span>
          <span className={styles.meterVerdict}>Looks like a great judge.</span>
        </div>
        <div className={styles.meter}>
          <span className={styles.meterName}>kappa</span>
          <span className={styles.meterTrack}>
            <span className={styles.meterFill} style={{ width: '0%' }} />
          </span>
          <span className={styles.meterValue} style={{ color: 'var(--poor)' }}>
            0.00
          </span>
          <span className={styles.meterVerdict}>No better than guessing. That is the truth.</span>
        </div>
      </div>
    </div>
  );
}
