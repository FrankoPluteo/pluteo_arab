'use client';

import Link from 'next/link';
import { useLanguage } from '@/lib/languageContext';
import { shopPath } from '@/lib/urls';
import type { PublicTesterSet, TesterOption } from '@/lib/testers';
import TesterCard from '@/components/TesterCard';
import SetCard from '@/components/SetCard';
import styles from '@/styles/testers.module.css';

interface TestersContentProps {
  recommended: TesterOption[];
  sets: PublicTesterSet[];
  options: TesterOption[];
  bottleImage: string | null;
  /** Testers not on sale yet (admin live switch). */
  comingSoon: boolean;
}

export default function TestersContent({ recommended, sets, options, bottleImage, comingSoon }: TestersContentProps) {
  const { t } = useLanguage();

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>{t.testers.pageTitle}</h1>
        <p className={styles.intro}>{t.testers.pageIntro}</p>
        {comingSoon && <p className={styles.comingSoon}>{t.testers.comingSoonNote}</p>}
      </header>

      {recommended.length > 0 && (
        <section className={styles.section} aria-labelledby="preporuceni-testeri">
          <h2 id="preporuceni-testeri" className={styles.sectionLabel}>
            {t.testers.recommendedTitle}
          </h2>
          <div className={styles.testerGrid}>
            {recommended.map((tester, index) => (
              <TesterCard
                key={tester.id}
                tester={tester}
                bottleImage={bottleImage}
                position={index}
                comingSoon={comingSoon}
              />
            ))}
          </div>
        </section>
      )}

      {sets.map((set, index) => (
        <section key={set.id} className={styles.section}>
          <SetCard set={set} options={options} wide position={index} comingSoon={comingSoon} />
        </section>
      ))}

      <section className={styles.section}>
        <p className={styles.note}>
          {t.testers.allTestersNote}
          <Link href={shopPath()} className={styles.noteLink}>
            {t.testers.seeAllPerfumes} →
          </Link>
        </p>
      </section>
    </div>
  );
}
