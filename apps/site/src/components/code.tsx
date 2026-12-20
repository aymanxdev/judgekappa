import type { TerminalLine, TerminalTone } from '@/lib/demo-data';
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

const CLASS_FOR_TERMINAL_TONE: Record<TerminalTone, string | undefined> = {
  plain: undefined,
  bright: styles.hb,
  dim: styles.d,
  rule: styles.r,
  accent: styles.a,
  good: styles.g,
  warn: styles.w,
  bad: styles.b,
};

/**
 * Real CLI output, one L per line. With firstLineDelay set, the lines appear
 * one after another for the typed-in effect.
 */
export function TerminalLines({
  lines,
  firstLineDelay,
  secondsBetweenLines = 0.06,
}: {
  lines: TerminalLine[];
  firstLineDelay?: number;
  secondsBetweenLines?: number;
}) {
  return lines.map((line, lineIndex) => {
    const lineText = line.map((segment) => segment.text).join('');
    return (
      <L
        // Lines repeat (blank lines, rules), so the position is part of the key.
        key={`${lineIndex}-${lineText}`}
        delay={
          firstLineDelay === undefined
            ? undefined
            : firstLineDelay + lineIndex * secondsBetweenLines
        }
      >
        {line.map((segment, segmentIndex) => (
          <span
            className={CLASS_FOR_TERMINAL_TONE[segment.tone]}
            key={`${segmentIndex}-${segment.text}`}
          >
            {segment.text}
          </span>
        ))}
      </L>
    );
  });
}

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
