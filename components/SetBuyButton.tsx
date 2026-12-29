'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useCart } from '@/lib/store';
import { useLanguage } from '@/lib/languageContext';
import { track } from '@/lib/analytics';
import { setPath } from '@/lib/urls';
import { setName, type PublicTesterSet, type TesterOption, type TesterPick } from '@/lib/testers';
import TesterPicker from './TesterPicker';

interface SetBuyButtonProps {
  set: PublicTesterSet;
  /**
   * Perfumes a "choice" set can be filled with. Left out (product cards in shop lists, to
   * keep those pages small): a choice set's button links to the set's page, which picks.
   */
  options?: TesterOption[];
  /** Not on sale yet: the button reads "coming soon" and does nothing. */
  comingSoon?: boolean;
  className: string;
  addedClassName: string;
  /** Analytics: where the button is, e.g. "discovery_sets_page", "card" or "set_page". */
  source: string;
  /** Analytics: the list a card sits in, e.g. "homepage-bestsellers". */
  list?: string;
  position?: number;
}

const ADDED_MS = 1500;

/** Add a tester set to the cart, or for a choice set, choose its perfumes first. */
export default function SetBuyButton({
  set,
  options,
  comingSoon = false,
  className,
  addedClassName,
  source,
  list,
  position,
}: SetBuyButtonProps) {
  const addExtra = useCart((state) => state.addExtra);
  const { t, language } = useLanguage();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [added, setAdded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  // Stable, so the open picker doesn't re-run its setup (focus, scroll lock) on each render.
  const closePicker = useCallback(() => setPickerOpen(false), []);

  const isChoice = set.kind === 'choice';
  // A choice set needs enough perfumes to pick from; a fixed one needs its contents.
  const unavailable = isChoice
    ? options !== undefined && options.length < set.slotCount
    : set.kind === 'fixed' && set.contents.length === 0;

  function add(picks: TesterPick[]) {
    addExtra({
      type: 'set',
      setId: set.id,
      kind: set.kind,
      name: set.name,
      nameHr: set.nameHr,
      // The set's photo, or the first perfume in it until the set has one.
      image: set.images[0] ?? picks[0]?.image ?? null,
      price: set.price,
      picks,
    });
    track('add_to_cart', {
      product_id: `set:${set.slug}`,
      name: set.name,
      // item_type and set_slug: break add_to_cart down into perfumes, testers and sets.
      item_type: 'set',
      set_slug: set.slug,
      price: set.price,
      variant: `tester_set_${set.kind}`,
      quantity: 1,
      source,
      ...(list ? { list } : {}),
      ...(position !== undefined ? { position } : {}),
    });
    setAdded(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAdded(false), ADDED_MS);
  }

  // A card without the perfume list: choosing happens on the set's own page.
  if (isChoice && options === undefined && !comingSoon) {
    return (
      <Link href={setPath(set)} className={className}>
        {t.testers.choose(set.slotCount)}
      </Link>
    );
  }

  function handleButton() {
    if (added || unavailable || comingSoon) return;
    if (isChoice) {
      setPickerOpen(true);
      return;
    }
    // Fixed: the contents travel along for display (the server reads its own). Mystery: none.
    add(set.kind === 'fixed' ? set.contents : []);
  }

  return (
    <>
      <button
        type="button"
        className={`${className} ${added ? addedClassName : ''}`}
        onClick={handleButton}
        disabled={unavailable || comingSoon}
        aria-live="polite"
      >
        {comingSoon
          ? t.testers.comingSoon
          : unavailable
            ? t.testers.setUnavailable
            : added
              ? t.product.addedToCart
              : isChoice
                ? t.testers.choose(set.slotCount)
                : t.product.addToCart}
      </button>

      {pickerOpen && options && (
        <TesterPicker
          title={`${setName(set, language)} · ${t.testers.choose(set.slotCount)}`}
          count={set.slotCount}
          options={options}
          onClose={closePicker}
          onConfirm={(picks) => {
            setPickerOpen(false);
            add(picks);
          }}
        />
      )}
    </>
  );
}
