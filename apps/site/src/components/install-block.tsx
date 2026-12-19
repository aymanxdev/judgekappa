'use client';

import { type InstallerKey, installers } from '@/lib/site';
import { useEffect, useRef, useState } from 'react';
import { Button } from 'react-aria-components';
import styles from './blocks.module.css';
import { TabStrip } from './ui/tabs';

const ORDER: InstallerKey[] = ['pnpm', 'npm', 'npx'];

function useCopy(): [boolean, (text: string) => void] {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => clearTimeout(timer.current ?? undefined), []);
  return [
    copied,
    (text) => {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(text).catch(() => {});
      }
      setCopied(true);
      if (timer.current) {
        clearTimeout(timer.current);
      }
      timer.current = setTimeout(() => setCopied(false), 1400);
    },
  ];
}

/** Install tabs plus a copyable command. `card` renders the docs variant with a note. */
export function InstallBlock({
  card = false,
  initial = 'pnpm',
}: { card?: boolean; initial?: InstallerKey }) {
  const [key, setKey] = useState<InstallerKey>(initial);
  const [copied, copy] = useCopy();
  const active = installers[key];
  const tabs = (
    <TabStrip
      items={ORDER.map((k) => ({ id: k, label: installers[k].label }))}
      selected={key}
      onChange={(id) => setKey(id as InstallerKey)}
      label="Installer"
    />
  );
  const row = (
    <div className={styles.cmdRow}>
      <div className={styles.cmd}>
        <span className={styles.prompt}>$ </span>
        {active.cmd}
      </div>
      <Button className={styles.copy} data-copied={copied} onPress={() => copy(active.cmd)}>
        {copied ? 'copied' : 'copy'}
      </Button>
    </div>
  );
  if (card) {
    return (
      <div className={styles.installCard}>
        <div className={styles.tabsRow}>{tabs}</div>
        {row}
        <div className={styles.note}>{active.note}</div>
      </div>
    );
  }
  return (
    <div className={styles.install}>
      {tabs}
      {row}
    </div>
  );
}
