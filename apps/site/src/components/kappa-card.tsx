import { colourForKappaBand, heroJudges } from '@/lib/demo-data';
import styles from './blocks.module.css';

export function KappaCard() {
  return (
    <div className={styles.kappaCard}>
      <div className={styles.kappaHead}>
        <span>agreement · 480 human labels</span>
        <span>kappa</span>
      </div>
      <div className={styles.kappaRows}>
        {heroJudges.map((j, i) => (
          <div className={styles.kappaRow} key={j.name}>
            <span className={styles.kappaName}>{j.name}</span>
            <span className={styles.kappaVal} style={{ color: colourForKappaBand(j.kappa) }}>
              {j.kappa.toFixed(2)}
            </span>
            <span className={styles.track}>
              <span
                className={styles.fill}
                style={{
                  width: `${Math.round(j.kappa * 100)}%`,
                  background: colourForKappaBand(j.kappa),
                  animationDelay: `${0.35 + i * 0.1}s`,
                }}
              />
            </span>
          </div>
        ))}
      </div>
      <div className={styles.kappaNote}>
        All four scored above 0.66 on raw accuracy. Only two of them are worth trusting.
      </div>
    </div>
  );
}
