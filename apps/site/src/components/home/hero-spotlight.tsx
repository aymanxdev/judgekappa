'use client';

import { useEffect, useRef } from 'react';
import styles from './home-widgets.module.css';

/** Lights up the hero grid around the pointer. Mouse and trackpad only, not touch. */
export function HeroSpotlight() {
  const spotlightRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const spotlight = spotlightRef.current;
    const hero = spotlight?.parentElement;
    if (!spotlight || !hero || !window.matchMedia('(pointer: fine)').matches) {
      return;
    }
    const followPointer = (event: PointerEvent) => {
      const heroBounds = hero.getBoundingClientRect();
      spotlight.style.setProperty('--pointer-x', `${event.clientX - heroBounds.left}px`);
      spotlight.style.setProperty('--pointer-y', `${event.clientY - heroBounds.top}px`);
      spotlight.dataset.active = 'true';
    };
    const hideSpotlight = () => {
      spotlight.dataset.active = 'false';
    };
    hero.addEventListener('pointermove', followPointer);
    hero.addEventListener('pointerleave', hideSpotlight);
    return () => {
      hero.removeEventListener('pointermove', followPointer);
      hero.removeEventListener('pointerleave', hideSpotlight);
    };
  }, []);

  return <div ref={spotlightRef} className={styles.spotlight} aria-hidden="true" />;
}
