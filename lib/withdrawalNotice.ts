/**
 * The notice on the right of withdrawal, as data: the /povrat page and the order confirmation
 * email both render it from here, so the customer gets the same text on the site and on a
 * durable medium.
 *
 * Wording follows the owner's rules (December 2026) and the standard notice of the Pravilnik,
 * NN 105/2026, Prilog I: Dio I is the notice (the sections), Dio II the sample withdrawal form
 * (sampleForm). Keep the Croatian and English versions saying the same thing.
 */
import { COMPANY, companyAddressLine, telHref } from '@/lib/company';
import {
  CHEAPEST_STANDARD_SHIPPING,
  REFUND_MAX_DAYS,
  REFUND_USUAL_WORKING_DAYS,
  RETURN_SHIPPING_DAYS,
  WITHDRAWAL_DAYS,
  WITHDRAWAL_PATH,
  formatEuro,
} from '@/lib/returnPolicy';
import { SITE_URL } from '@/lib/urls';

/** A run of text, or a link: `href` is a site path ("/raskid") or a mailto: URL. */
export type Inline = string | { text: string; href: string };
export type Block = { kind: 'p'; parts: Inline[] } | { kind: 'ul'; items: Inline[][] };
export interface NoticeSection {
  title: string;
  blocks: Block[];
}

const p = (...parts: Inline[]): Block => ({ kind: 'p', parts });
const ul = (...items: Inline[][]): Block => ({ kind: 'ul', items });

const emailLink: Inline = { text: COMPANY.email, href: `mailto:${COMPANY.email}` };
const withdrawalHost = `${SITE_URL.replace(/^https?:\/\//, '')}${WITHDRAWAL_PATH}`;
const address = companyAddressLine();

export function noticeLead(hr: boolean): string {
  return hr
    ? `Kupnjom u webshopu Pluteo sklapate ugovor na daljinu s tvrtkom ${COMPANY.legalName}, a kao potrošač ugovor možete raskinuti u roku od ${WITHDRAWAL_DAYS} dana od primitka robe, bez navođenja razloga.`
    : `When you buy from the Pluteo webshop you enter into a distance contract with ${COMPANY.legalName}, and as a consumer you may withdraw within ${WITHDRAWAL_DAYS} days of receiving the goods, without giving any reason.`;
}

/** Dio I: the notice itself. */
export function noticeSections(hr: boolean): NoticeSection[] {
  const shipping = CHEAPEST_STANDARD_SHIPPING;
  const shippingCost = formatEuro(shipping.cost, hr);

  if (hr) {
    return [
      {
        title: 'Pravo na jednostrani raskid ugovora',
        blocks: [
          p(
            `Ugovor možete jednostrano raskinuti u roku od ${WITHDRAWAL_DAYS} dana bez navođenja razloga. Rok počinje teći danom kada vi ili treća osoba koju ste odredili, a koja nije prijevoznik, preuzmete robu.`
          ),
          p('Rok je poštovan ako izjavu o raskidu pošaljete prije njegova isteka.'),
        ],
      },
      {
        title: 'Kako prijaviti raskid',
        blocks: [
          p('O odluci o raskidu obavijestite nas nedvosmislenom izjavom, na jedan od ovih načina:'),
          ul(
            ['putem funkcije ', { text: 'Raskid ugovora', href: WITHDRAWAL_PATH }, ' na našoj mrežnoj stranici,'],
            ['putem ', { text: 'kontakt forme', href: '/contact' }, ','],
            ['e-poštom na ', emailLink, '.']
          ),
          p(
            'Pravo na jednostrani raskid ugovora možete ostvariti i mrežnim putem na ',
            { text: withdrawalHost, href: WITHDRAWAL_PATH },
            '. Nakon što potvrdite raskid, odmah ćemo vam e-poštom poslati potvrdu o primitku izjave s njezinim sadržajem te datumom i vremenom podnošenja.'
          ),
          p('Možete, ali ne morate, koristiti obrazac za jednostrani raskid ugovora u nastavku.'),
        ],
      },
      {
        title: 'Vraćanje robe',
        blocks: [
          p(
            `Robu nam vratite bez nepotrebnog odgađanja, a najkasnije ${RETURN_SHIPPING_DAYS} dana od dana kada ste nas obavijestili o raskidu. Rok je poštovan ako robu pošaljete prije njegova isteka.`
          ),
          ul(
            ['Narudžbe dostavljene putem BOX NOW-a vraćaju se BOX NOW-om. Upute za povrat poslat ćemo vam e-poštom nakon prijave raskida.'],
            [`Ostale narudžbe vratite poštom ili dostavnom službom na adresu sjedišta: ${COMPANY.legalName}, ${address}.`]
          ),
          p('Uz pošiljku navedite broj narudžbe.'),
        ],
      },
      {
        title: 'Troškovi povrata',
        blocks: [
          p(
            'Izravne troškove povrata robe snosite sami, osim ako je roba stigla oštećena, neispravna ili nije ona koju ste naručili. Tada troškove povrata snosimo mi.'
          ),
        ],
      },
      {
        title: 'Povrat novca',
        blocks: [
          p(
            `Ako raskinete ugovor, vratit ćemo vam sve uplate koje smo od vas primili, uključujući trošak dostave do iznosa najjeftinijeg standardnog načina dostave koji nudimo (trenutno ${shipping.name}, ${shippingCost}). Dodatne troškove koji su posljedica vašeg odabira skupljeg načina dostave (npr. GLS dostave na adresu) ne vraćamo.`
          ),
          p(
            `Povrat u pravilu izvršavamo unutar ${REFUND_USUAL_WORKING_DAYS} radnih dana, a najkasnije ${REFUND_MAX_DAYS} dana od dana kada smo primili vašu izjavu o raskidu.`
          ),
          p(
            'Novac vraćamo istim načinom plaćanja kojim ste platili narudžbu, osim ako izričito ne pristanete na drugačije. Povrat vam ne stvara nikakve dodatne troškove.'
          ),
          p(
            'Povrat novca možemo zadržati dok ne primimo vraćenu robu ili dok nam ne dostavite dokaz da ste je poslali, ovisno o tome što se dogodi ranije.'
          ),
        ],
      },
      {
        title: 'Zapečaćeni parfemi',
        blocks: [
          p(
            'Parfeme zapečaćene folijom koji su nakon dostave otpečaćeni nije moguće vratiti iz zdravstvenih i higijenskih razloga. Ovo ne vrijedi za robu koja je stigla oštećena, neispravna ili nije ona koju ste naručili.'
          ),
        ],
      },
      {
        title: 'Umanjenje vrijednosti robe',
        blocks: [
          p(
            'Odgovorni ste za svako umanjenje vrijednosti robe koje je posljedica rukovanja robom većeg od onoga potrebnog za utvrđivanje prirode, obilježja i funkcioniranja robe.'
          ),
        ],
      },
      {
        title: 'Oštećena, neispravna ili kriva roba',
        blocks: [
          p(
            'Raskid ugovora ne utječe na vaša prava zbog materijalnih nedostataka robe: ona ostaju netaknuta. Ako je roba stigla oštećena, neispravna ili nije ona koju ste naručili, javite nam se na ',
            emailLink,
            ' ili putem ',
            { text: 'kontakt forme', href: '/contact' },
            '.'
          ),
        ],
      },
    ];
  }

  return [
    {
      title: 'Right of withdrawal',
      blocks: [
        p(
          `You may withdraw from the contract within ${WITHDRAWAL_DAYS} days without giving any reason. The period starts on the day you, or a third party other than the carrier whom you named, take possession of the goods.`
        ),
        p('You meet the deadline if you send your withdrawal statement before the period has expired.'),
      ],
    },
    {
      title: 'How to withdraw',
      blocks: [
        p('Tell us of your decision to withdraw with a clear statement, in one of these ways:'),
        ul(
          ['with the ', { text: 'Withdraw from contract', href: WITHDRAWAL_PATH }, ' function on our website,'],
          ['through the ', { text: 'contact form', href: '/contact' }, ','],
          ['by email to ', emailLink, '.']
        ),
        p(
          'You can also exercise your right of withdrawal online at ',
          { text: withdrawalHost, href: WITHDRAWAL_PATH },
          '. Once you confirm, we immediately email you an acknowledgement of receipt with the content of your statement and the date and time it was submitted.'
        ),
        p("You may use the withdrawal form below, but you don't have to."),
      ],
    },
    {
      title: 'Returning the goods',
      blocks: [
        p(
          `Send the goods back without undue delay and no later than ${RETURN_SHIPPING_DAYS} days after you told us of your withdrawal. You meet the deadline if you send the goods before it expires.`
        ),
        ul(
          ['Orders delivered by BOX NOW are returned with BOX NOW. We email you the return instructions once you have withdrawn.'],
          [`Other orders go back by post or courier to our registered office: ${COMPANY.legalName}, ${address}.`]
        ),
        p('Please include your order number with the parcel.'),
      ],
    },
    {
      title: 'Cost of returns',
      blocks: [
        p(
          'You bear the direct cost of returning the goods, unless they arrived damaged, faulty or were not what you ordered. In that case we bear the cost of the return.'
        ),
      ],
    },
    {
      title: 'Refunds',
      blocks: [
        p(
          `If you withdraw, we refund all payments received from you, including delivery costs up to the cost of the cheapest standard delivery we offer (currently ${shipping.name}, ${shippingCost}). We do not refund the extra cost of a more expensive delivery option you chose (such as GLS delivery to your address).`
        ),
        p(
          `We usually refund within ${REFUND_USUAL_WORKING_DAYS} working days, and no later than ${REFUND_MAX_DAYS} days from the day we received your withdrawal statement.`
        ),
        p(
          'We refund using the same payment method you used for the order, unless you expressly agree otherwise. You will not incur any fees as a result of the refund.'
        ),
        p(
          'We may withhold the refund until we have received the goods back or you have supplied proof of having sent them, whichever is earlier.'
        ),
      ],
    },
    {
      title: 'Sealed perfumes',
      blocks: [
        p(
          'Perfumes sealed in foil cannot be returned once unsealed after delivery, for health and hygiene reasons. This does not apply to goods that arrived damaged, faulty or were not what you ordered.'
        ),
      ],
    },
    {
      title: 'Diminished value',
      blocks: [
        p(
          'You are liable for any diminished value of the goods resulting from handling beyond what is necessary to establish their nature, characteristics and functioning.'
        ),
      ],
    },
    {
      title: 'Damaged, faulty or wrong goods',
      blocks: [
        p(
          'Withdrawing does not affect your statutory rights for goods that are not in conformity: they remain in full. If your goods arrived damaged, faulty or were not what you ordered, write to us at ',
          emailLink,
          ' or through the ',
          { text: 'contact form', href: '/contact' },
          '.'
        ),
      ],
    },
  ];
}

/** "Naši podaci": who the customer contracts with. MBS and court only once they are filled in. */
export function companyDetails(hr: boolean): { title: string; lines: Inline[][] } {
  const lines: Inline[][] = [[COMPANY.legalName]];
  if (address) lines.push([address]);
  if (COMPANY.oib) lines.push([`OIB: ${COMPANY.oib}`]);
  if (COMPANY.mbs) lines.push([`${hr ? 'MBS' : 'Company registration number (MBS)'}: ${COMPANY.mbs}`]);
  if (COMPANY.registryCourt) lines.push([`${hr ? 'Registarski sud' : 'Registry court'}: ${COMPANY.registryCourt}`]);
  if (COMPANY.phone) {
    lines.push([`${hr ? 'Telefon' : 'Phone'}: `, { text: COMPANY.phone, href: telHref(COMPANY.phone) }]);
  }
  lines.push([`${hr ? 'E-pošta' : 'Email'}: `, emailLink]);
  return { title: hr ? 'Naši podaci' : 'Our details', lines };
}

/** Dio II of Prilog I, NN 105/2026: the sample withdrawal form, with our details filled in. */
export function sampleForm(hr: boolean): { title: string; note: string; recipient: string; lines: string[] } {
  const blank = '____________________';
  return {
    title: hr ? 'Obrazac za jednostrani raskid ugovora' : 'Model withdrawal form',
    note: hr
      ? '(ispunite i pošaljite ovaj obrazac samo ako želite raskinuti ugovor)'
      : '(complete and return this form only if you wish to withdraw from the contract)',
    recipient: `${hr ? 'Primatelj' : 'To'}: ${COMPANY.legalName}, ${address}, ${COMPANY.email}${
      COMPANY.phone ? `, ${COMPANY.phone}` : ''
    }`,
    lines: hr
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
        ],
  };
}
