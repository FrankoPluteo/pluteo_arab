'use client';

import type { ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import Footer from '@/components/Footer';
import { useLanguage } from '@/lib/languageContext';
import { COMPANY, companyAddressLine, telHref } from '@/lib/company';
import {
  REFUND_MAX_DAYS,
  REFUND_USUAL_WORKING_DAYS,
  RETURN_SHIPPING_DAYS,
  WITHDRAWAL_DAYS,
  WITHDRAWAL_PATH,
} from '@/lib/returnPolicy';
import { SITE_URL } from '@/lib/urls';
import styles from '@/styles/staticpage.module.css';
import logoIcon from '@/public/Pluteo Logo Icon.svg';

interface Section {
  title: string;
  body: ReactNode;
}

/*
 * The policy text follows the owner's rules (December 2026) and the wording of the standard
 * withdrawal notice in the Pravilnik, NN 105/2026 (Prilog I). Its sample withdrawal form
 * (Dio II) is the last section. Keep the Croatian and English versions saying the same thing.
 */

const email = <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>;
const withdrawalHost = `${SITE_URL.replace(/^https?:\/\//, '')}${WITHDRAWAL_PATH}`;
const address = companyAddressLine();

function hrSections(): Section[] {
  return [
    {
      title: 'Pravo na jednostrani raskid ugovora',
      body: (
        <>
          <p className={styles.bodyText}>
            Ugovor možete jednostrano raskinuti u roku od {WITHDRAWAL_DAYS} dana bez navođenja razloga. Rok
            počinje teći danom kada vi ili treća osoba koju ste odredili, a koja nije prijevoznik, preuzmete
            robu.
          </p>
          <p className={styles.bodyText}>
            Rok je poštovan ako izjavu o raskidu pošaljete prije njegova isteka.
          </p>
        </>
      ),
    },
    {
      title: 'Kako prijaviti raskid',
      body: (
        <>
          <p className={styles.bodyText}>
            O odluci o raskidu obavijestite nas nedvosmislenom izjavom, na jedan od ovih načina:
          </p>
          <ul className={styles.featureList}>
            <li>
              putem funkcije <Link href={WITHDRAWAL_PATH}>Raskid ugovora</Link> na našoj mrežnoj stranici,
            </li>
            <li>
              putem <Link href="/contact">kontakt forme</Link>,
            </li>
            <li>e-poštom na {email}.</li>
          </ul>
          <p className={styles.bodyText}>
            Pravo na jednostrani raskid ugovora možete ostvariti i mrežnim putem na{' '}
            <Link href={WITHDRAWAL_PATH}>{withdrawalHost}</Link>. Nakon što potvrdite raskid, odmah ćemo vam
            e-poštom poslati potvrdu o primitku izjave s njezinim sadržajem te datumom i vremenom podnošenja.
          </p>
          <p className={styles.bodyText}>
            Možete, ali ne morate, koristiti obrazac za jednostrani raskid ugovora na dnu ove stranice.
          </p>
        </>
      ),
    },
    {
      title: 'Vraćanje robe',
      body: (
        <>
          <p className={styles.bodyText}>
            Robu nam vratite bez nepotrebnog odgađanja, a najkasnije {RETURN_SHIPPING_DAYS} dana od dana kada
            ste nas obavijestili o raskidu. Rok je poštovan ako robu pošaljete prije njegova isteka.
          </p>
          <ul className={styles.featureList}>
            <li>
              Narudžbe dostavljene putem BOX NOW-a vraćaju se BOX NOW-om. Upute za povrat poslat ćemo vam
              e-poštom nakon prijave raskida.
            </li>
            <li>
              Ostale narudžbe vratite poštom ili dostavnom službom na adresu sjedišta: {COMPANY.legalName},{' '}
              {address}.
            </li>
          </ul>
          <p className={styles.bodyText}>Uz pošiljku navedite broj narudžbe.</p>
        </>
      ),
    },
    {
      title: 'Troškovi povrata',
      body: (
        <p className={styles.bodyText}>
          Izravne troškove povrata robe snosite sami, osim ako je roba stigla oštećena, neispravna ili nije
          ona koju ste naručili. Tada troškove povrata snosimo mi.
        </p>
      ),
    },
    {
      title: 'Povrat novca',
      body: (
        <>
          <p className={styles.bodyText}>
            Ako raskinete ugovor, vratit ćemo vam sav novac koji smo od vas primili, uključujući trošak
            standardne dostave. Povrat u pravilu izvršavamo unutar {REFUND_USUAL_WORKING_DAYS} radnih dana, a
            najkasnije {REFUND_MAX_DAYS} dana od dana kada smo primili vašu izjavu o raskidu.
          </p>
          <p className={styles.bodyText}>
            Novac vraćamo istim načinom plaćanja kojim ste platili narudžbu, osim ako izričito ne pristanete
            na drugačije. Povrat vam ne stvara nikakve dodatne troškove.
          </p>
          <p className={styles.bodyText}>
            Povrat novca možemo zadržati dok ne primimo vraćenu robu ili dok nam ne dostavite dokaz da ste je
            poslali, ovisno o tome što se dogodi ranije.
          </p>
        </>
      ),
    },
    {
      title: 'Zapečaćeni parfemi',
      body: (
        <p className={styles.bodyText}>
          Parfeme zapečaćene folijom koji su nakon dostave otpečaćeni nije moguće vratiti iz zdravstvenih i
          higijenskih razloga. Ovo ne vrijedi za robu koja je stigla oštećena, neispravna ili nije ona koju
          ste naručili.
        </p>
      ),
    },
    {
      title: 'Umanjenje vrijednosti robe',
      body: (
        <p className={styles.bodyText}>
          Odgovorni ste za svako umanjenje vrijednosti robe koje je posljedica rukovanja robom većeg od onoga
          potrebnog za utvrđivanje prirode, obilježja i funkcioniranja robe.
        </p>
      ),
    },
    {
      title: 'Oštećena, neispravna ili kriva roba',
      body: (
        <p className={styles.bodyText}>
          Raskid ugovora ne utječe na vaša prava zbog materijalnih nedostataka robe: ona ostaju netaknuta. Ako
          je roba stigla oštećena, neispravna ili nije ona koju ste naručili, javite nam se na {email} ili
          putem <Link href="/contact">kontakt forme</Link>.
        </p>
      ),
    },
  ];
}

function enSections(): Section[] {
  return [
    {
      title: 'Right of withdrawal',
      body: (
        <>
          <p className={styles.bodyText}>
            You may withdraw from the contract within {WITHDRAWAL_DAYS} days without giving any reason. The
            period starts on the day you, or a third party other than the carrier whom you named, take
            possession of the goods.
          </p>
          <p className={styles.bodyText}>
            You meet the deadline if you send your withdrawal statement before the period has expired.
          </p>
        </>
      ),
    },
    {
      title: 'How to withdraw',
      body: (
        <>
          <p className={styles.bodyText}>
            Tell us of your decision to withdraw with a clear statement, in one of these ways:
          </p>
          <ul className={styles.featureList}>
            <li>
              with the <Link href={WITHDRAWAL_PATH}>Withdraw from contract</Link> function on our website,
            </li>
            <li>
              through the <Link href="/contact">contact form</Link>,
            </li>
            <li>by email to {email}.</li>
          </ul>
          <p className={styles.bodyText}>
            You can also exercise your right of withdrawal online at{' '}
            <Link href={WITHDRAWAL_PATH}>{withdrawalHost}</Link>. Once you confirm, we immediately email you an
            acknowledgement of receipt with the content of your statement and the date and time it was
            submitted.
          </p>
          <p className={styles.bodyText}>
            You may use the withdrawal form at the bottom of this page, but you don&apos;t have to.
          </p>
        </>
      ),
    },
    {
      title: 'Returning the goods',
      body: (
        <>
          <p className={styles.bodyText}>
            Send the goods back without undue delay and no later than {RETURN_SHIPPING_DAYS} days after you
            told us of your withdrawal. You meet the deadline if you send the goods before it expires.
          </p>
          <ul className={styles.featureList}>
            <li>
              Orders delivered by BOX NOW are returned with BOX NOW. We email you the return instructions once
              you have withdrawn.
            </li>
            <li>
              Other orders go back by post or courier to our registered office: {COMPANY.legalName}, {address}.
            </li>
          </ul>
          <p className={styles.bodyText}>Please include your order number with the parcel.</p>
        </>
      ),
    },
    {
      title: 'Cost of returns',
      body: (
        <p className={styles.bodyText}>
          You bear the direct cost of returning the goods, unless they arrived damaged, faulty or were not what
          you ordered. In that case we bear the cost of the return.
        </p>
      ),
    },
    {
      title: 'Refunds',
      body: (
        <>
          <p className={styles.bodyText}>
            If you withdraw, we refund all payments received from you, including the cost of standard delivery.
            We usually refund within {REFUND_USUAL_WORKING_DAYS} working days, and no later than{' '}
            {REFUND_MAX_DAYS} days from the day we received your withdrawal statement.
          </p>
          <p className={styles.bodyText}>
            We refund using the same payment method you used for the order, unless you expressly agree
            otherwise. You will not incur any fees as a result of the refund.
          </p>
          <p className={styles.bodyText}>
            We may withhold the refund until we have received the goods back or you have supplied proof of
            having sent them, whichever is earlier.
          </p>
        </>
      ),
    },
    {
      title: 'Sealed perfumes',
      body: (
        <p className={styles.bodyText}>
          Perfumes sealed in foil cannot be returned once unsealed after delivery, for health and hygiene
          reasons. This does not apply to goods that arrived damaged, faulty or were not what you ordered.
        </p>
      ),
    },
    {
      title: 'Diminished value',
      body: (
        <p className={styles.bodyText}>
          You are liable for any diminished value of the goods resulting from handling beyond what is necessary
          to establish their nature, characteristics and functioning.
        </p>
      ),
    },
    {
      title: 'Damaged, faulty or wrong goods',
      body: (
        <p className={styles.bodyText}>
          Withdrawing does not affect your statutory rights for goods that are not in conformity: they remain
          in full. If your goods arrived damaged, faulty or were not what you ordered, write to us at {email} or
          through the <Link href="/contact">contact form</Link>.
        </p>
      ),
    },
  ];
}

/** Dio II of Prilog I, NN 105/2026: the sample withdrawal form, with our details filled in. */
function SampleForm({ hr }: { hr: boolean }) {
  const blank = '____________________';
  const lines = hr
    ? [
        `Ovim izjavljujem da jednostrano raskidam ugovor o prodaji sljedeće robe: ${blank}`,
        `Broj narudžbe: ${blank}`,
        `Datum narudžbe / datum primitka robe: ${blank}`,
        `Ime i prezime potrošača: ${blank}`,
        `Adresa potrošača: ${blank}`,
        `Potpis potrošača (samo ako se obrazac šalje na papiru): ${blank}`,
        `Datum: ${blank}`,
      ]
    : [
        `I hereby give notice that I withdraw from my contract of sale of the following goods: ${blank}`,
        `Order number: ${blank}`,
        `Ordered on / received on: ${blank}`,
        `Name of consumer: ${blank}`,
        `Address of consumer: ${blank}`,
        `Signature of consumer (only if this form is sent on paper): ${blank}`,
        `Date: ${blank}`,
      ];

  return (
    <div className={styles.legalCard}>
      <h2 className={styles.sectionTitle}>
        {hr ? 'Obrazac za jednostrani raskid ugovora' : 'Model withdrawal form'}
      </h2>
      <p className={styles.bodyText}>
        <em>
          {hr
            ? '(ispunite i pošaljite ovaj obrazac samo ako želite raskinuti ugovor)'
            : '(complete and return this form only if you wish to withdraw from the contract)'}
        </em>
      </p>
      <p className={styles.bodyText}>
        {hr ? 'Primatelj' : 'To'}: {COMPANY.legalName}, {address}, {COMPANY.email}
        {COMPANY.phone && `, ${COMPANY.phone}`}
      </p>
      {lines.map((line) => (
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
  const sections = hr ? hrSections() : enSections();

  return (
    <div>
      <div className={styles.pageContainer}>
        <div className={styles.logoContainer}>
          <Image src={logoIcon} alt="Pluteo" width={60} height={60} />
        </div>
        <h1 className={styles.pageTitle}>{hr ? 'Povrat robe i raskid ugovora' : 'Returns and withdrawal'}</h1>

        <div className={styles.contentSection}>
          <p className={styles.leadText}>
            {hr
              ? `Kupnjom u webshopu Pluteo sklapate ugovor na daljinu s tvrtkom ${COMPANY.legalName}, a kao potrošač ugovor možete raskinuti u roku od ${WITHDRAWAL_DAYS} dana od primitka robe, bez navođenja razloga.`
              : `When you buy from the Pluteo webshop you enter into a distance contract with ${COMPANY.legalName}, and as a consumer you may withdraw within ${WITHDRAWAL_DAYS} days of receiving the goods, without giving any reason.`}
          </p>

          <p className={styles.ctaRow}>
            <Link href={WITHDRAWAL_PATH} className={styles.ctaLink}>
              {hr ? 'Raskid ugovora' : 'Withdraw from contract'}
            </Link>
          </p>

          <div className={styles.legalGrid}>
            {sections.map((section) => (
              <div key={section.title} className={styles.legalCard}>
                <h2 className={styles.sectionTitle}>{section.title}</h2>
                {section.body}
              </div>
            ))}

            <div className={styles.legalCard}>
              <h2 className={styles.sectionTitle}>{hr ? 'Naši podaci' : 'Our details'}</h2>
              <ul className={styles.featureList}>
                <li>{COMPANY.legalName}</li>
                <li>{address}</li>
                {COMPANY.oib && <li>OIB: {COMPANY.oib}</li>}
                {COMPANY.phone && (
                  <li>
                    {hr ? 'Telefon' : 'Phone'}: <a href={telHref(COMPANY.phone)}>{COMPANY.phone}</a>
                  </li>
                )}
                <li>
                  {hr ? 'E-pošta' : 'Email'}: {email}
                </li>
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
