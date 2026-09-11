import type { ReactNode } from 'react';
import styles from './blocks.module.css';

// Stateless helpers. Deliberately not a client module: server components can
// read the members of T and C directly, which a client reference proxy forbids.

/** One line of terminal output, optionally delayed for the typed-in effect. */
export function L({ children, delay }: { children?: ReactNode; delay?: number }) {
  return (
    <span
      className={styles.line}
      style={delay !== undefined ? { animationDelay: `${delay}s` } : undefined}
    >
      {children}
      {'\n'}
    </span>
  );
}

export const T = {
  g: ({ children }: { children: ReactNode }) => <span className={styles.g}>{children}</span>,
  w: ({ children }: { children: ReactNode }) => <span className={styles.w}>{children}</span>,
  b: ({ children }: { children: ReactNode }) => <span className={styles.b}>{children}</span>,
  d: ({ children }: { children: ReactNode }) => <span className={styles.d}>{children}</span>,
  id: ({ children }: { children: ReactNode }) => <span className={styles.a}>{children}</span>,
  r: ({ children }: { children: ReactNode }) => <span className={styles.r}>{children}</span>,
  h: ({ children }: { children: ReactNode }) => <span className={styles.h}>{children}</span>,
  hb: ({ children }: { children: ReactNode }) => <span className={styles.hb}>{children}</span>,
  cursor: () => <span className={styles.cursor}> </span>,
};

/** Dark code block for config and shell snippets. */
export function Code({ children }: { children: ReactNode }) {
  return (
    <div className={styles.code}>
      <pre>{children}</pre>
    </div>
  );
}
export const C = {
  k: ({ children }: { children: ReactNode }) => <span className={styles.k}>{children}</span>,
  s: ({ children }: { children: ReactNode }) => <span className={styles.s}>{children}</span>,
  n: ({ children }: { children: ReactNode }) => <span className={styles.n}>{children}</span>,
  c: ({ children }: { children: ReactNode }) => <span className={styles.c}>{children}</span>,
  g: ({ children }: { children: ReactNode }) => <span className={styles.g}>{children}</span>,
};
