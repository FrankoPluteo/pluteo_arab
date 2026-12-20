'use client';

import { useLanguage } from '@/lib/languageContext';
import { GIFT_CARD_AMOUNTS, GIFT_CARD_VALID_MONTHS } from '@/lib/giftCards';
import GiftCardCard from '@/components/GiftCardCard';
import styles from '@/styles/testers.module.css';
import gc from '@/styles/giftcards.module.css';

export default function GiftCardsContent() {
  const { t } = useLanguage();

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>{t.giftCards.title}</h1>
        <p className={styles.intro}>{t.giftCards.intro}</p>
      </header>

      <section className={styles.section}>
        <div className={gc.grid}>
          {GIFT_CARD_AMOUNTS.map((amount, index) => (
            <GiftCardCard key={amount} amount={amount} position={index} />
          ))}
        </div>

        <div className={gc.how}>
          <h2 className={gc.howTitle}>{t.giftCards.howTitle}</h2>
          <ol className={gc.howList}>
            {t.giftCards.how.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p className={gc.howNote}>{t.giftCards.validity(GIFT_CARD_VALID_MONTHS)}</p>
          <p className={gc.howNote}>{t.giftCards.notDiscounted}</p>
        </div>
      </section>
    </div>
  );
}
