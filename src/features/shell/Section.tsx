import type { ReactNode } from 'react';
import styles from './Section.module.css';

interface SectionProps {
  id: string;
  /** States the finding, not the topic. */
  title: string;
  intro?: ReactNode;
  /** Sits nearer to what comes before it, which it follows from. */
  close?: boolean;
  children: ReactNode;
}

export function Section({ id, title, intro, close = false, children }: SectionProps) {
  return (
    <section id={id} className={close ? styles.close : styles.section} aria-labelledby={`${id}-title`}>
      <header className={styles.header}>
        <h2 id={`${id}-title`}>{title}</h2>
        {intro && <p className="quiet">{intro}</p>}
      </header>
      {children}
    </section>
  );
}
