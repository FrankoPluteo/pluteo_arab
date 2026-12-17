'use client';

import Image from 'next/image';
import Link from 'next/link';
import Footer from '@/components/Footer';
import { useLanguage } from '@/lib/languageContext';
import { WITHDRAWAL_PATH } from '@/lib/returnPolicy';
import {
  companyDetails,
  noticeLead,
  noticeSections,
  sampleForm,
  type Block,
  type Inline,
} from '@/lib/withdrawalNotice';
import styles from '@/styles/staticpage.module.css';
import logoIcon from '@/public/Pluteo Logo Icon.svg';

/*
 * The notice text lives in lib/withdrawalNotice.ts, which the order confirmation email also
 * renders, so the page and the email can't say different things.
 */

function InlineParts({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((part, i) => {
        if (typeof part === 'string') return part;
        return part.href.startsWith('/') ? (
          <Link key={i} href={part.href}>
            {part.text}
          </Link>
        ) : (
          <a key={i} href={part.href}>
            {part.text}
          </a>
        );
      })}
    </>
  );
}

function NoticeBlock({ block }: { block: Block }) {
  if (block.kind === 'p') {
    return (
      <p className={styles.bodyText}>
        <InlineParts parts={block.parts} />
      </p>
    );
  }
  return (
    <ul className={styles.featureList}>
      {block.items.map((item, i) => (
        <li key={i}>
          <InlineParts parts={item} />
        </li>
      ))}
    </ul>
  );
}

function SampleForm({ hr }: { hr: boolean }) {
  const form = sampleForm(hr);
  return (
    <div className={styles.legalCard}>
      <h2 className={styles.sectionTitle}>{form.title}</h2>
      <p className={styles.bodyText}>
        <em>{form.note}</em>
      </p>
      <p className={styles.bodyText}>{form.recipient}</p>
      {form.lines.map((line) => (
        <p key={line} className={styles.bodyText}>
          {line}
        </p>
      ))}
      <p className={styles.bodyText}>
        {hr ? 'Brže je online: ' : 'It is quicker online: '}
        <Link href={WITHDRAWAL_PATH}>{hr ? 'Raskid ugovora' : 'Withdraw from contract'}</Link>
      </p>
    </div>
  );
}

export default function PovratContent() {
  const { language } = useLanguage();
  const hr = language === 'hr';
  const details = companyDetails(hr);

  return (
    <div>
      <div className={styles.pageContainer}>
        <div className={styles.logoContainer}>
          <Image src={logoIcon} alt="Pluteo" width={60} height={60} />
        </div>
        <h1 className={styles.pageTitle}>{hr ? 'Povrat robe i raskid ugovora' : 'Returns and withdrawal'}</h1>

        <div className={styles.contentSection}>
          <p className={styles.leadText}>{noticeLead(hr)}</p>

          <p className={styles.ctaRow}>
            <Link href={WITHDRAWAL_PATH} className={styles.ctaLink}>
              {hr ? 'Raskid ugovora' : 'Withdraw from contract'}
            </Link>
          </p>

          <div className={styles.legalGrid}>
            {noticeSections(hr).map((section) => (
              <div key={section.title} className={styles.legalCard}>
                <h2 className={styles.sectionTitle}>{section.title}</h2>
                {section.blocks.map((block, i) => (
                  <NoticeBlock key={i} block={block} />
                ))}
              </div>
            ))}

            <div className={styles.legalCard}>
              <h2 className={styles.sectionTitle}>{details.title}</h2>
              <ul className={styles.featureList}>
                {details.lines.map((line, i) => (
                  <li key={i}>
                    <InlineParts parts={line} />
                  </li>
                ))}
              </ul>
            </div>

            <SampleForm hr={hr} />
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
