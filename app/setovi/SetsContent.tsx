'use client';

import { useLanguage } from '@/lib/languageContext';
import type { PublicTesterSet, TesterOption } from '@/lib/testers';
import SetCard from '@/components/SetCard';
import styles from '@/styles/testers.module.css';

interface SetsContentProps {
  sets: PublicTesterSet[];
  options: TesterOption[];
}

export default function SetsContent({ sets, options }: SetsContentProps) {
  const { t } = useLanguage();

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>{t.testers.setsTitle}</h1>
        <p className={styles.intro}>{t.testers.setsIntro}</p>
      </header>

      <section className={styles.section}>
        {sets.length > 0 ? (
          <div className={styles.setGrid}>
            {sets.map((set, index) => (
              <SetCard key={set.id} set={set} options={options} position={index} />
            ))}
          </div>
        ) : (
          <p className={styles.empty}>{t.testers.noSets}</p>
        )}
      </section>
    </div>
  );
}
