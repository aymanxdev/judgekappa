'use client';

import { links } from '@/lib/site';
import { useEffect, useState } from 'react';
import styles from './docs.module.css';

const SECTION_GROUPS = [
  {
    heading: 'start',
    sections: [
      { id: 'overview', label: 'Overview' },
      { id: 'install', label: 'Install' },
      { id: 'quickstart', label: 'Quickstart' },
      { id: 'why', label: 'Why not accuracy' },
    ],
  },
  {
    heading: 'output',
    sections: [
      { id: 'terminal', label: 'Terminal report' },
      { id: 'report', label: 'HTML report' },
      { id: 'metrics', label: 'Metrics reference' },
      { id: 'ci', label: 'CI gate' },
      { id: 'library', label: 'Library use' },
    ],
  },
];
const FAQ_SECTION_ID = 'faq';
const ALL_SECTION_IDS = [
  ...SECTION_GROUPS.flatMap((group) => group.sections.map(({ id }) => id)),
  FAQ_SECTION_ID,
];

/** Below the sticky header, so a section counts as current once its heading is in view. */
const READING_LINE_FROM_TOP = 120;

function findSectionAtReadingLine(): string | undefined {
  const sectionsAboveReadingLine = ALL_SECTION_IDS.filter((id) => {
    const section = document.getElementById(id);
    return section !== null && section.getBoundingClientRect().top <= READING_LINE_FROM_TOP;
  });
  const scrolledToBottom =
    window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
  if (scrolledToBottom) {
    return ALL_SECTION_IDS.at(-1);
  }
  return sectionsAboveReadingLine.at(-1) ?? ALL_SECTION_IDS[0];
}

/** The docs navigation, with the section being read highlighted as you scroll. */
export function DocsSidebar() {
  const [currentSectionId, setCurrentSectionId] = useState<string | undefined>(ALL_SECTION_IDS[0]);

  useEffect(() => {
    let pendingFrame = 0;
    const updateCurrentSection = () => {
      cancelAnimationFrame(pendingFrame);
      pendingFrame = requestAnimationFrame(() => setCurrentSectionId(findSectionAtReadingLine()));
    };
    updateCurrentSection();
    window.addEventListener('scroll', updateCurrentSection, { passive: true });
    window.addEventListener('resize', updateCurrentSection);
    window.addEventListener('hashchange', updateCurrentSection);
    return () => {
      cancelAnimationFrame(pendingFrame);
      window.removeEventListener('scroll', updateCurrentSection);
      window.removeEventListener('resize', updateCurrentSection);
      window.removeEventListener('hashchange', updateCurrentSection);
    };
  }, []);

  return (
    <nav className={styles.side} aria-label="Docs sections">
      {SECTION_GROUPS.map((group) => (
        <div className={styles.group} key={group.heading}>
          <span>{group.heading}</span>
          {group.sections.map((section) => (
            <a
              key={section.id}
              href={`#${section.id}`}
              aria-current={section.id === currentSectionId ? 'location' : undefined}
            >
              {section.label}
            </a>
          ))}
        </div>
      ))}
      <div className={styles.group}>
        <span>more</span>
        <a
          href={`#${FAQ_SECTION_ID}`}
          aria-current={currentSectionId === FAQ_SECTION_ID ? 'location' : undefined}
        >
          FAQ
        </a>
        <a href={links.changelog}>Changelog</a>
        <a href={links.contributing}>Contributing</a>
        <a href={links.security}>Security</a>
      </div>
    </nav>
  );
}
