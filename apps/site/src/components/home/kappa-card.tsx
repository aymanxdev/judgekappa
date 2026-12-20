'use client';

import { colourForKappaBand, demoReport, heroJudges, humanCeiling } from '@/lib/demo-data';
import { useEffect, useState } from 'react';
import styles from './home-widgets.module.css';

type Measure = 'accuracy' | 'kappa';

const SECONDS_BEFORE_SWITCHING_TO_KAPPA = 2.6;
const lowestAccuracy = Math.min(...heroJudges.map((judge) => judge.accuracy));
const highestAccuracy = Math.max(...heroJudges.map((judge) => judge.accuracy));
const strongJudgeCount = heroJudges.filter((judge) => judge.kappa >= 0.8).length;

function noteForMeasure(measure: Measure): string {
  if (measure === 'accuracy') {
    return `On raw accuracy every judge looks fine: ${lowestAccuracy.toFixed(2)} to ${highestAccuracy.toFixed(2)}. Now take out the agreement chance alone would give.`;
  }
  const strongJudgesSentence =
    strongJudgeCount === 1
      ? 'Only one judge is strong'
      : `${strongJudgeCount} of ${heroJudges.length} judges are strong`;
  return `With chance removed the gap opens up. ${strongJudgesSentence}, and the dotted line is how far two humans agree.`;
}

/**
 * The demo judges shown first by accuracy, then by kappa, so the hero makes
 * the point of the tool in one glance. Visitors can switch back and forth.
 */
export function KappaCard() {
  const [measure, setMeasure] = useState<Measure>('accuracy');
  const [visitorHasChosen, setVisitorHasChosen] = useState(false);

  useEffect(() => {
    if (visitorHasChosen) {
      return;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setMeasure('kappa');
      return;
    }
    const switchTimer = setTimeout(
      () => setMeasure('kappa'),
      SECONDS_BEFORE_SWITCHING_TO_KAPPA * 1000,
    );
    return () => clearTimeout(switchTimer);
  }, [visitorHasChosen]);

  const chooseMeasure = (chosenMeasure: Measure) => {
    setVisitorHasChosen(true);
    setMeasure(chosenMeasure);
  };
  const showingKappa = measure === 'kappa';

  return (
    <div className={styles.kappaCard}>
      <div className={styles.kappaHead}>
        <span>{demoReport.items} human labels</span>
        <fieldset className={styles.measureToggle} aria-label="Measure">
          {(['accuracy', 'kappa'] as const).map((option) => (
            <button
              type="button"
              key={option}
              className={styles.measureOption}
              aria-pressed={measure === option}
              onClick={() => chooseMeasure(option)}
            >
              {option}
            </button>
          ))}
        </fieldset>
      </div>
      <div className={styles.kappaRows}>
        {heroJudges.map((judge, judgeIndex) => {
          const shownValue = showingKappa ? judge.kappa : judge.accuracy;
          const barColour = showingKappa ? colourForKappaBand(judge.kappa) : 'var(--accent-muted)';
          return (
            <div className={styles.kappaRow} key={judge.name}>
              <span className={styles.kappaName}>{judge.name}</span>
              <span className={styles.kappaValue} style={{ color: barColour }}>
                {shownValue.toFixed(2)}
              </span>
              <span className={styles.track}>
                <span
                  className={styles.fill}
                  style={{
                    width: `${(shownValue * 100).toFixed(1)}%`,
                    background: barColour,
                    animationDelay: `${0.35 + judgeIndex * 0.1}s`,
                  }}
                />
                <span
                  className={styles.ceilingMarker}
                  style={{ left: `${humanCeiling.kappa * 100}%`, opacity: showingKappa ? 1 : 0 }}
                  aria-hidden="true"
                />
              </span>
            </div>
          );
        })}
      </div>
      <div className={styles.ceilingLegend} style={{ opacity: showingKappa ? 1 : 0 }}>
        <span className={styles.ceilingLegendLine} />
        human ceiling {humanCeiling.kappa.toFixed(2)}
      </div>
      <p className={styles.kappaNote} aria-live="polite">
        {noteForMeasure(measure)}
      </p>
    </div>
  );
}
