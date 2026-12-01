'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLanguage } from '@/lib/languageContext';
import type { TesterOption, TesterPick } from '@/lib/testers';
import styles from '@/styles/testers.module.css';

interface TesterPickerProps {
  title: string;
  /** How many different perfumes to pick. */
  count: number;
  options: TesterOption[];
  onConfirm: (picks: TesterPick[]) => void;
  onClose: () => void;
}

/** Choose exactly `count` different perfumes for a "your choice" set. */
export default function TesterPicker({ title, count, options, onConfirm, onClose }: TesterPickerProps) {
  const { t } = useLanguage();
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    searchRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => `${o.brandName} ${o.name}`.toLowerCase().includes(q));
  }, [options, query]);

  const full = selected.length >= count;

  function toggle(id: string) {
    setSelected((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : current.length < count ? [...current, id] : current
    );
  }

  function confirm() {
    if (selected.length !== count) return;
    const byId = new Map(options.map((o) => [o.id, o]));
    onConfirm(
      selected.map((id) => {
        const o = byId.get(id)!;
        return { id: o.id, name: o.name, brandName: o.brandName, image: o.image };
      })
    );
  }

  // Rendered on <body>: inside the page it would sit under the fixed navbar.
  return createPortal(
    <div
      className={styles.overlay}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.picker} role="dialog" aria-modal="true" aria-label={title}>
        <div className={styles.pickerHeader}>
          <span className={styles.pickerTitle}>{title}</span>
          <button type="button" className={styles.pickerClose} onClick={onClose} aria-label={t.testers.pickerClose}>
            &times;
          </button>
        </div>

        <input
          ref={searchRef}
          type="search"
          className={styles.pickerSearch}
          placeholder={t.testers.pickerSearch}
          aria-label={t.testers.pickerSearch}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />

        {visible.length === 0 ? (
          <p className={styles.empty}>{t.testers.pickerNoResults}</p>
        ) : (
          <ul className={styles.pickerList}>
            {visible.map((o) => {
              const active = selected.includes(o.id);
              return (
                <li key={o.id}>
                  <button
                    type="button"
                    className={`${styles.pickerOption} ${active ? styles.pickerOptionActive : ''}`}
                    onClick={() => toggle(o.id)}
                    aria-pressed={active}
                    disabled={!active && full}
                  >
                    {o.image ? <img src={o.image} alt="" loading="lazy" /> : <span style={{ width: 44 }} />}
                    <span className={styles.pickerOptionText}>
                      <span className={styles.pickerOptionBrand}>{o.brandName}</span>
                      <span className={styles.pickerOptionName}>{o.name}</span>
                    </span>
                    <span className={styles.pickerCheck} aria-hidden="true">{active ? '✓' : ''}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <div className={styles.pickerFooter}>
          <span className={styles.pickerCount} aria-live="polite">
            {t.testers.chosen(selected.length, count)}
          </span>
          <button type="button" className={styles.addBtn} onClick={confirm} disabled={selected.length !== count}>
            {t.testers.pickerDone}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
