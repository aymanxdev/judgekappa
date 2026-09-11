import type { ReactNode } from 'react';
import styles from './legal.module.css';

export function LegalPage({
  kicker,
  title,
  updated,
  children,
}: {
  kicker: string;
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <main className={styles.page}>
      <div className={styles.head}>
        <span className="kicker">{kicker}</span>
        <h1 className={styles.h1}>{title}</h1>
        <span className={styles.updated}>last updated {updated}</span>
      </div>
      <div className={styles.prose}>{children}</div>
    </main>
  );
}
