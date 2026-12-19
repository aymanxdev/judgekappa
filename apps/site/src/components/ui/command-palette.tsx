'use client';

import { type SearchEntry, searchIndex } from '@/lib/site';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  Button,
  Dialog,
  DialogTrigger,
  Input,
  ListBox,
  ListBoxItem,
  Modal,
  ModalOverlay,
} from 'react-aria-components';
import styles from './ui.module.css';

function matches(query: string): SearchEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return searchIndex;
  }
  return searchIndex.filter((s) =>
    `${s.title} ${s.hint} ${s.keys} ${s.group}`.toLowerCase().includes(q),
  );
}

/** ⌘K jump to any docs section. Built on React Aria's Dialog and ListBox. */
export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const router = useRouter();
  const results = useMemo(() => matches(query), [query]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuery('');
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const go = (id: string) => {
    setOpen(false);
    router.push(`/docs/#${id}`);
  };

  return (
    <DialogTrigger isOpen={open} onOpenChange={setOpen}>
      <Button className={styles.searchTrigger} aria-label="Search the docs">
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.6" />
          <path
            d="M10.5 10.5 L14 14"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
        <span style={{ flex: 1, textAlign: 'left' }}>Search the docs</span>
        <kbd>⌘K</kbd>
      </Button>
      <ModalOverlay className={styles.overlay} isDismissable>
        <Modal className={styles.modal}>
          <Dialog className={styles.dialog} aria-label="Jump to a section">
            <div className={styles.paletteHead}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <circle cx="7" cy="7" r="4.5" stroke="#9a95ab" strokeWidth="1.6" />
                <path
                  d="M10.5 10.5 L14 14"
                  stroke="#9a95ab"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
              <Input
                autoFocus
                className={styles.paletteInput}
                placeholder="Jump to a section or command"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search"
              />
              <kbd>esc</kbd>
            </div>
            {results.length === 0 ? (
              <div className={styles.paletteEmpty}>
                Nothing for that. Try &quot;kappa&quot;, &quot;install&quot; or &quot;gate&quot;.
              </div>
            ) : (
              <ListBox
                className={styles.paletteList}
                aria-label="Results"
                selectionMode="single"
                onAction={(key) => {
                  const hit = results[Number(key)];
                  if (hit) {
                    go(hit.id);
                  }
                }}
                items={results.map((r, i) => ({ ...r, key: i }))}
                autoFocus={false}
              >
                {(r) => (
                  <ListBoxItem id={r.key} className={styles.paletteItem} textValue={r.title}>
                    <span className={styles.paletteGroup}>{r.group}</span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span className={styles.paletteTitle}>{r.title}</span>
                      <span className={styles.paletteHint}>{r.hint}</span>
                    </span>
                    <span className="mono" style={{ fontSize: 11, color: '#c9bdf0' }}>
                      ↵
                    </span>
                  </ListBoxItem>
                )}
              </ListBox>
            )}
            <div className={styles.paletteFoot}>
              <span>↑↓ move</span>
              <span>↵ open</span>
              <span>esc close</span>
            </div>
          </Dialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  );
}
