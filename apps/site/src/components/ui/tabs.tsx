'use client';

import type { Key, ReactNode } from 'react';
import { Tabs as AriaTabs, Tab, TabList, TabPanel } from 'react-aria-components';
import styles from './ui.module.css';

export interface TabItem {
  id: string;
  label: string;
}

/** A tab strip whose selected tab is controlled by the parent. */
export function TabStrip({
  items,
  selected,
  onChange,
  label,
}: {
  items: TabItem[];
  selected: string;
  onChange: (id: string) => void;
  label: string;
}) {
  return (
    <AriaTabs
      selectedKey={selected}
      onSelectionChange={(k: Key) => onChange(String(k))}
      aria-label={label}
    >
      <TabList className={styles.tabList}>
        {items.map((t) => (
          <Tab key={t.id} id={t.id} className={styles.tab}>
            {t.label}
          </Tab>
        ))}
      </TabList>
      {items.map((t) => (
        <TabPanel key={t.id} id={t.id} className="visually-hidden" />
      ))}
    </AriaTabs>
  );
}

export { Tab, TabList, TabPanel, AriaTabs as Tabs };
export type { ReactNode };
