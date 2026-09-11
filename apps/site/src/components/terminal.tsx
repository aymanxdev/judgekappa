'use client';

import { type ReactNode, useState } from 'react';
import { Button } from 'react-aria-components';
import styles from './blocks.module.css';

/** Terminal frame with an optional NO_COLOR toggle. Children are pre-formatted lines. */
export function Terminal({
  title,
  children,
  toggle = false,
  animated = false,
}: {
  title: string;
  children: ReactNode;
  toggle?: boolean;
  animated?: boolean;
}) {
  const [mono, setMono] = useState(false);
  return (
    <div className={styles.terminal}>
      <div className={styles.termBar}>
        <span className={styles.dot} />
        <span className={styles.dot} />
        <span className={styles.dot} />
        <span className={styles.termTitle}>{title}</span>
        {toggle && (
          <Button className={styles.toggle} data-on={mono} onPress={() => setMono((m) => !m)}>
            {mono ? 'NO_COLOR=1' : 'colour on'}
          </Button>
        )}
      </div>
      <div className={styles.termBody}>
        <pre className={`${styles.termPre} ${animated ? styles.animated : ''}`} data-mono={mono}>
          {children}
        </pre>
      </div>
    </div>
  );
}
