'use client';

import { useLanguage } from '@/lib/languageContext';
import type { PublicTesterSet, TesterOption } from '@/lib/testers';
import SetCard from '@/components/SetCard';
import styles from '@/styles/testers.module.css';

interface SetsContentProps {
  sets: PublicTesterSet[];
  options: TesterOption[];
  /** Sets not on sale yet (admin live switch). */
  comingSoon: boolean;
}

export default function SetsContent({ sets, options, comingSoon }: SetsContentProps) {
  const { t } = useLanguage();

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>{t.testers.setsTitle}</h1>
        <p className={styles.intro}>{t.testers.setsIntro}</p>
        {comingSoon && sets.length > 0 && <p className={styles.comingSoon}>{t.testers.comingSoonNote}</p>}
      </header>

      <section className={styles.section}>
        {sets.length > 0 ? (
          <div className={styles.setGrid}>
            {sets.map((set, index) => (
              <SetCard key={set.id} set={set} options={options} position={index} comingSoon={comingSoon} />
            ))}
          </div>
        ) : (
          <p className={styles.empty}>{t.testers.noSets}</p>
        )}
      </section>
    </div>
  );
}
