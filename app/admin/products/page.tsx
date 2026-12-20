'use client';

import { Fragment, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import s from '@/styles/admin.module.css';
import { computeMargins, PROMO_DISCOUNTS, type Margins } from '@/lib/margins';

interface ProductRow {
  id: string;
  name: string;
  brandName: string;
  image: string | null;
  price: number;
  discountAmount: number;
  wholesalePrice: number | null;
  stock: number;
  isGiftMen: boolean;
  isGiftWomen: boolean;
  isSpotlight: boolean;
  /** 1–100 ratings shown as bars on the product page; null = not rated yet. */
  duration: number | null;
  projection: number | null;
}

type GiftFlag = 'isGiftMen' | 'isGiftWomen';

interface Draft {
  price: string;
  /** Euros off the price; this is what gets saved. */
  discount: string;
  /** The same discount as a % of the price; kept in step with `discount` both ways. */
  percent: string;
  stock: string;
  /** 1–100, or empty for "not rated". */
  duration: string;
  projection: string;
}

type Rating = 'duration' | 'projection';

/** A rating field: empty means not rated (null), else a whole number 1–100. */
function parseRating(value: string): { value: number | null; valid: boolean } {
  if (value.trim() === '') return { value: null, valid: true };
  const n = Number(value);
  return { value: n, valid: Number.isInteger(n) && n >= 1 && n <= 100 };
}

function ratingText(value: number | null): string {
  return value === null ? '' : String(value);
}

/** Discount as a % of the price, to one decimal, e.g. "30" or "12.5". */
function percentOf(discount: number, price: number): string {
  if (!Number.isFinite(discount) || !Number.isFinite(price) || price <= 0) return '0';
  return String(Math.round((discount / price) * 1000) / 10);
}

function draftFrom(row: {
  price: number;
  discountAmount: number;
  stock: number;
  duration: number | null;
  projection: number | null;
}): Draft {
  return {
    price: String(row.price),
    discount: String(row.discountAmount),
    percent: percentOf(row.discountAmount, row.price),
    stock: String(row.stock),
    duration: ratingText(row.duration),
    projection: ratingText(row.projection),
  };
}

/**
 * Applies one edit. Typing a % sets the euro amount from the price; typing an amount (or a
 * new price) updates the % so the two columns always agree. The euro amount is what's stored.
 */
function editDraft(draft: Draft, field: keyof Draft, value: string): Draft {
  const next = { ...draft, [field]: value };
  const price = parseFloat(next.price);
  if (field === 'percent') {
    const pct = parseFloat(value);
    if (Number.isFinite(pct) && Number.isFinite(price)) {
      next.discount = String(Math.round(price * pct) / 100);
    }
  } else if (field === 'discount' || field === 'price') {
    const discount = parseFloat(next.discount);
    if (Number.isFinite(discount) && Number.isFinite(price) && price > 0) {
      next.percent = percentOf(discount, price);
    }
  }
  return next;
}

type RowFeedback = { type: 'success' | 'error'; msg: string };

interface MarginColumn {
  key: string;
  label: string;
  kind: 'money' | 'percent';
  value: (m: Margins) => number | null;
}

const MARGIN_COLUMNS: MarginColumn[] = [
  { key: 'wholesale', label: 'Wholesale', kind: 'money', value: (m) => m.wholesalePrice },
  { key: 'margin', label: 'Margin', kind: 'money', value: (m) => m.margin },
  { key: 'marginPercent', label: 'Margin %', kind: 'percent', value: (m) => m.marginPercent },
  ...PROMO_DISCOUNTS.flatMap((pct): MarginColumn[] => [
    { key: `margin${pct}`, label: `Margin −${pct}%`, kind: 'money', value: (m) => m.atPromo[pct]?.margin ?? null },
    { key: `marginPercent${pct}`, label: `% at −${pct}%`, kind: 'percent', value: (m) => m.atPromo[pct]?.marginPercent ?? null },
  ]),
];

// 'product' and 'price' plus every MARGIN_COLUMNS key.
type Sort = { key: string; dir: 'asc' | 'desc' };

function formatMarginValue(value: number | null, kind: MarginColumn['kind']) {
  if (value === null) return '—';
  return kind === 'money' ? value.toFixed(2) : `${value.toFixed(1)}%`;
}

function omit<T extends Record<string, unknown>>(obj: T, key: string): T {
  return Object.fromEntries(Object.entries(obj).filter(([k]) => k !== key)) as T;
}

function stockStatus(stock: number): { label: string; className: string } {
  if (stock <= 0) return { label: 'Out of stock', className: s.badgeDanger };
  if (stock <= 3) return { label: 'Low stock', className: s.badgeWarning };
  return { label: 'In stock', className: s.badgeOk };
}

export default function AdminStockPricePage() {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [rowStatus, setRowStatus] = useState<Record<string, RowFeedback>>({});
  const [costError, setCostError] = useState('');
  const [sort, setSort] = useState<Sort>({ key: 'product', dir: 'asc' });

  useEffect(() => {
    // Wholesale prices come from an admin-only endpoint; if it fails the table still
    // works and the margin columns just show "—".
    const costs = fetch('/api/admin/product-costs')
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json() as Promise<Record<string, number>>;
      })
      .catch(() => {
        setCostError('Could not load wholesale prices, so margins are not shown.');
        return {} as Record<string, number>;
      });

    Promise.all([
      fetch('/api/products').then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      }),
      costs,
    ])
      .then(([data, wholesaleById]: [any[], Record<string, number>]) => {
        const rows: ProductRow[] = data.map((p) => ({
          id: p.id,
          name: p.name,
          brandName: p.brand?.name || 'Unknown',
          image: p.images?.[0] ?? null,
          price: p.price,
          discountAmount: p.discountAmount ?? 0,
          wholesalePrice: wholesaleById[p.id] ?? null,
          stock: p.stock,
          isGiftMen: Boolean(p.isGiftMen),
          isGiftWomen: Boolean(p.isGiftWomen),
          isSpotlight: Boolean(p.isSpotlight),
          duration: p.duration ?? null,
          projection: p.projection ?? null,
        }));
        rows.sort((a, b) => a.brandName.localeCompare(b.brandName) || a.name.localeCompare(b.name));
        setProducts(rows);

        const init: Record<string, Draft> = {};
        for (const row of rows) {
          init[row.id] = draftFrom(row);
        }
        setDrafts(init);
      })
      .catch(() => setLoadError('Could not load products. Please refresh the page.'))
      .finally(() => setLoading(false));
  }, []);

  // Margins use the saved price, so they update after Save rather than while typing.
  const margins = useMemo(
    () => Object.fromEntries(products.map((p) => [p.id, computeMargins(p.price, p.discountAmount, p.wholesalePrice)])),
    [products]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = products.filter((p) => {
      if (lowStockOnly && p.stock > 3) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.brandName.toLowerCase().includes(q);
    });

    // products is already in brand/name order.
    if (sort.key === 'product') return sort.dir === 'asc' ? rows : [...rows].reverse();

    const column = MARGIN_COLUMNS.find((c) => c.key === sort.key);
    const value = (p: ProductRow) => (column ? column.value(margins[p.id]) : p.price);
    // Products without a wholesale price always sort last, whichever the direction.
    return [...rows].sort((a, b) => {
      const va = value(a);
      const vb = value(b);
      if (va === null || vb === null) return va === vb ? 0 : va === null ? 1 : -1;
      return sort.dir === 'asc' ? va - vb : vb - va;
    });
  }, [products, query, lowStockOnly, sort, margins]);

  function toggleSort(key: string) {
    setSort((cur) =>
      cur.key === key
        ? { key, dir: cur.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: key === 'product' ? 'asc' : 'desc' }
    );
  }

  function sortHeader(key: string, label: string) {
    const active = sort.key === key;
    return (
      <th aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
        <button type="button" className={s.sortBtn} onClick={() => toggleSort(key)}>
          {label}
          <span className={s.sortArrow}>{active ? (sort.dir === 'asc' ? '▲' : '▼') : ''}</span>
        </button>
      </th>
    );
  }

  function setDraft(id: string, field: keyof Draft, value: string) {
    setDrafts((d) => ({ ...d, [id]: editDraft(d[id], field, value) }));
    setRowStatus((r) => omit(r, id));
  }

  function parsedDraft(id: string) {
    const draft = drafts[id];
    if (!draft) return null;
    const price = parseFloat(draft.price);
    const discount = parseFloat(draft.discount);
    const percent = parseFloat(draft.percent);
    const stock = Number(draft.stock);
    const duration = parseRating(draft.duration);
    const projection = parseRating(draft.projection);
    const priceValid = Number.isFinite(price) && price >= 0 && draft.price.trim() !== '';
    return {
      price,
      discount,
      stock,
      priceValid,
      // Euros off the price; can't exceed it, so the final price never goes below zero.
      discountValid:
        Number.isFinite(discount) && discount >= 0 && draft.discount.trim() !== '' && (!priceValid || discount <= price),
      percentValid: Number.isFinite(percent) && percent >= 0 && percent <= 100 && draft.percent.trim() !== '',
      stockValid: Number.isInteger(stock) && stock >= 0 && draft.stock.trim() !== '',
      duration: duration.value,
      projection: projection.value,
      durationValid: duration.valid,
      projectionValid: projection.valid,
    };
  }

  function hasChanges(row: ProductRow) {
    const draft = drafts[row.id];
    if (!draft) return false;
    return (
      draft.price !== String(row.price) ||
      draft.discount !== String(row.discountAmount) ||
      draft.stock !== String(row.stock) ||
      draft.duration.trim() !== ratingText(row.duration) ||
      draft.projection.trim() !== ratingText(row.projection)
    );
  }

  function resetDraft(row: ProductRow) {
    setDrafts((d) => ({ ...d, [row.id]: draftFrom(row) }));
    setRowStatus((r) => omit(r, row.id));
  }

  async function save(row: ProductRow) {
    const parsed = parsedDraft(row.id);
    if (
      !parsed ||
      !parsed.priceValid ||
      !parsed.discountValid ||
      !parsed.percentValid ||
      !parsed.stockValid ||
      !parsed.durationValid ||
      !parsed.projectionValid
    ) {
      setRowStatus((r) => ({
        ...r,
        [row.id]: { type: 'error', msg: 'Enter a valid price, discount, stock and ratings (1–100) first.' },
      }));
      return;
    }

    setSaving(row.id);
    setRowStatus((r) => omit(r, row.id));

    try {
      const res = await fetch(`/api/admin/products/${row.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          price: parsed.price,
          discountAmount: parsed.discount,
          stock: parsed.stock,
          duration: parsed.duration,
          projection: parsed.projection,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Save failed.');

      setProducts((prev) =>
        prev.map((p) =>
          p.id === row.id
            ? {
                ...p,
                price: data.price,
                discountAmount: data.discountAmount,
                stock: data.stock,
                duration: data.duration,
                projection: data.projection,
              }
            : p
        )
      );
      setDrafts((d) => ({ ...d, [row.id]: draftFrom(data) }));
      setRowStatus((r) => ({ ...r, [row.id]: { type: 'success', msg: 'Saved' } }));
      setTimeout(() => setRowStatus((r) => omit(r, row.id)), 2500);
    } catch (e: any) {
      setRowStatus((r) => ({ ...r, [row.id]: { type: 'error', msg: e.message || 'Save failed.' } }));
    } finally {
      setSaving(null);
    }
  }

  // Gift flags save straight away — there is nothing to validate, so no Save/Undo step.
  async function toggleGift(row: ProductRow, flag: GiftFlag) {
    const next = !row[flag];
    setSaving(row.id);
    setRowStatus((r) => omit(r, row.id));
    setProducts((prev) => prev.map((p) => (p.id === row.id ? { ...p, [flag]: next } : p)));

    try {
      const res = await fetch(`/api/admin/products/${row.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [flag]: next }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Save failed.');

      setRowStatus((r) => ({ ...r, [row.id]: { type: 'success', msg: 'Saved' } }));
      setTimeout(() => setRowStatus((r) => omit(r, row.id)), 2500);
    } catch (e: any) {
      setProducts((prev) => prev.map((p) => (p.id === row.id ? { ...p, [flag]: !next } : p)));
      setRowStatus((r) => ({ ...r, [row.id]: { type: 'error', msg: e.message || 'Save failed.' } }));
    } finally {
      setSaving(null);
    }
  }

  // One product at most: ticking a new one clears the old one, on the server and here.
  async function toggleSpotlight(row: ProductRow) {
    const next = !row.isSpotlight;
    const before = products;
    setSaving(row.id);
    setRowStatus((r) => omit(r, row.id));
    setProducts((prev) =>
      prev.map((p) => ({ ...p, isSpotlight: p.id === row.id ? next : next ? false : p.isSpotlight }))
    );

    try {
      const res = await fetch(`/api/admin/products/${row.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isSpotlight: next }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Save failed.');

      setRowStatus((r) => ({ ...r, [row.id]: { type: 'success', msg: 'Saved' } }));
      setTimeout(() => setRowStatus((r) => omit(r, row.id)), 2500);
    } catch (e: any) {
      setProducts(before);
      setRowStatus((r) => ({ ...r, [row.id]: { type: 'error', msg: e.message || 'Save failed.' } }));
    } finally {
      setSaving(null);
    }
  }

  const spotlightRow = products.find((p) => p.isSpotlight);

  return (
    <>
      <Navbar />
      <div className={s.page} style={{ marginTop: '100px', maxWidth: '1600px' }}>
        <div className={s.header}>
          <h1 className={s.title}>STOCK &amp; PRICE</h1>
          <p className={s.subtitle}>
            Update how much a product costs and how many units are available to sell. Changes take
            effect on the live site immediately.
          </p>
        </div>

        <div className={s.adminNav}>
          <Link href="/admin" className={s.adminNavLink}>Dashboard</Link>
          <Link href="/admin/products" className={`${s.adminNavLink} ${s.adminNavLinkActive}`}>Stock &amp; Price</Link>
          <Link href="/admin/products/order" className={s.adminNavLink}>Order</Link>
          <Link href="/admin/products/add" className={s.adminNavLink}>Add Product</Link>
          <Link href="/admin/brands" className={s.adminNavLink}>Brands</Link>
          <Link href="/admin/affiliates" className={s.adminNavLink}>Affiliates</Link>
        </div>

        {loadError && <div className={`${s.banner} ${s.bannerError}`}>{loadError}</div>}
        {costError && <div className={`${s.banner} ${s.bannerError}`}>{costError}</div>}

        <div className={s.toolbar}>
          <input
            className={s.input}
            style={{ maxWidth: '320px' }}
            type="text"
            placeholder="Search by product or brand…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <label className={s.checkLabel}>
            <input
              type="checkbox"
              checked={lowStockOnly}
              onChange={(e) => setLowStockOnly(e.target.checked)}
            />
            Low stock &amp; out of stock only
          </label>
          <span className={s.hint}>{filtered.length} of {products.length} products</span>
          {!loading && (
            <span className={s.hint}>
              Homepage spotlight:{' '}
              {spotlightRow
                ? `${spotlightRow.brandName} ${spotlightRow.name}`
                : 'none picked, so the first best seller is shown'}
            </span>
          )}
        </div>

        {loading ? (
          <p style={{ color: '#aaa', textAlign: 'center', padding: '60px 0' }}>Loading products…</p>
        ) : filtered.length === 0 ? (
          <p style={{ color: '#aaa', textAlign: 'center', padding: '60px 0' }}>No products match.</p>
        ) : (
          <div className={s.productTableWrap}>
            <table className={s.productTable}>
              <thead>
                <tr>
                  <th aria-hidden="true"></th>
                  {sortHeader('product', 'Product')}
                  <th>Status</th>
                  {sortHeader('price', 'Price (€)')}
                  <th>Discount (€)</th>
                  <th>Discount (%)</th>
                  <th>Stock</th>
                  <th title="How long the scent lasts, 1–100. Empty hides the bar.">Duration</th>
                  <th title="How far the scent projects, 1–100. Empty hides the bar.">Projection</th>
                  <th aria-hidden="true"></th>
                  <th>Gift page</th>
                  <th>Spotlight</th>
                  {MARGIN_COLUMNS.map((c) => (
                    <Fragment key={c.key}>{sortHeader(c.key, c.label)}</Fragment>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => {
                  const draft = drafts[row.id] ?? draftFrom(row);
                  const parsed = parsedDraft(row.id);
                  const changed = hasChanges(row);
                  const status = stockStatus(row.stock);
                  const isSaving = saving === row.id;
                  const feedback = rowStatus[row.id];
                  const canSave =
                    changed &&
                    !isSaving &&
                    !!parsed?.priceValid &&
                    !!parsed?.discountValid &&
                    !!parsed?.percentValid &&
                    !!parsed?.stockValid &&
                    !!parsed?.durationValid &&
                    !!parsed?.projectionValid;

                  return (
                    <tr key={row.id}>
                      <td className={s.productThumbCell}>
                        {row.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={row.image} alt={row.name} className={s.productThumb} />
                        ) : (
                          <div className={s.productThumbPlaceholder} />
                        )}
                      </td>
                      <td>
                        <div className={s.productCellBrand}>{row.brandName}</div>
                        <div className={s.productCellName}>{row.name}</div>
                      </td>
                      <td>
                        <span className={`${s.badge} ${status.className}`}>{status.label}</span>
                      </td>
                      <td>
                        <div className={s.editCell}>
                          <input
                            className={`${s.input} ${parsed && !parsed.priceValid ? s.inputInvalid : ''}`}
                            type="number"
                            step="0.01"
                            min={0}
                            value={draft.price}
                            onChange={(e) => setDraft(row.id, 'price', e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && canSave && save(row)}
                            aria-label={`Price for ${row.name}`}
                          />
                          {parsed && !parsed.priceValid && <span className={s.fieldError}>Invalid</span>}
                        </div>
                      </td>
                      <td>
                        <div className={s.editCell}>
                          <input
                            className={`${s.input} ${parsed && !parsed.discountValid ? s.inputInvalid : ''}`}
                            type="number"
                            step="0.01"
                            min={0}
                            value={draft.discount}
                            onChange={(e) => setDraft(row.id, 'discount', e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && canSave && save(row)}
                            aria-label={`Discount in euros for ${row.name}`}
                          />
                          {parsed && !parsed.discountValid ? (
                            <span className={s.fieldError}>Invalid</span>
                          ) : (
                            parsed && parsed.priceValid && parsed.discount > 0 && (
                              <span className={s.hint} style={{ whiteSpace: 'nowrap' }}>Sells at €{(parsed.price - parsed.discount).toFixed(2)}</span>
                            )
                          )}
                        </div>
                      </td>
                      <td>
                        <div className={s.editCell}>
                          <input
                            className={`${s.input} ${parsed && !parsed.percentValid ? s.inputInvalid : ''}`}
                            type="number"
                            step="1"
                            min={0}
                            max={100}
                            value={draft.percent}
                            onChange={(e) => setDraft(row.id, 'percent', e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && canSave && save(row)}
                            aria-label={`Discount in percent for ${row.name}`}
                          />
                          {parsed && !parsed.percentValid && <span className={s.fieldError}>0–100</span>}
                        </div>
                      </td>
                      <td>
                        <div className={s.editCell}>
                          <input
                            className={`${s.input} ${parsed && !parsed.stockValid ? s.inputInvalid : ''}`}
                            type="number"
                            step="1"
                            min={0}
                            value={draft.stock}
                            onChange={(e) => setDraft(row.id, 'stock', e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && canSave && save(row)}
                            aria-label={`Stock for ${row.name}`}
                          />
                          {parsed && !parsed.stockValid && <span className={s.fieldError}>Invalid</span>}
                        </div>
                      </td>
                      {(['duration', 'projection'] as Rating[]).map((rating) => {
                        const valid = rating === 'duration' ? parsed?.durationValid : parsed?.projectionValid;
                        return (
                          <td key={rating}>
                            <div className={s.editCell}>
                              <input
                                className={`${s.input} ${parsed && !valid ? s.inputInvalid : ''}`}
                                type="number"
                                step="1"
                                min={1}
                                max={100}
                                placeholder="—"
                                value={draft[rating]}
                                onChange={(e) => setDraft(row.id, rating, e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && canSave && save(row)}
                                aria-label={`${rating === 'duration' ? 'Duration' : 'Projection'} (1–100) for ${row.name}`}
                              />
                              {parsed && !valid && <span className={s.fieldError}>1–100</span>}
                            </div>
                          </td>
                        );
                      })}
                      <td className={s.productActionsCell}>
                        <div className={s.productActionsRow}>
                          <button className={s.saveBtn} onClick={() => save(row)} disabled={!canSave}>
                            {isSaving ? 'Saving…' : 'Save'}
                          </button>
                          {changed && !isSaving && (
                            <button className={s.undoBtn} onClick={() => resetDraft(row)} type="button">
                              Undo
                            </button>
                          )}
                        </div>
                        {feedback && (
                          <div className={feedback.type === 'success' ? s.rowSuccess : s.rowError}>
                            {feedback.msg}
                          </div>
                        )}
                      </td>
                      <td>
                        <div className={s.giftCell}>
                          <label className={s.checkLabel}>
                            <input
                              type="checkbox"
                              checked={row.isGiftWomen}
                              disabled={isSaving}
                              onChange={() => toggleGift(row, 'isGiftWomen')}
                            />
                            Her
                          </label>
                          <label className={s.checkLabel}>
                            <input
                              type="checkbox"
                              checked={row.isGiftMen}
                              disabled={isSaving}
                              onChange={() => toggleGift(row, 'isGiftMen')}
                            />
                            Him
                          </label>
                        </div>
                      </td>
                      <td>
                        <label className={s.checkLabel}>
                          <input
                            type="checkbox"
                            checked={row.isSpotlight}
                            disabled={saving !== null}
                            onChange={() => toggleSpotlight(row)}
                            aria-label={`Show ${row.name} in the homepage spotlight`}
                          />
                          Home
                        </label>
                      </td>
                      {MARGIN_COLUMNS.map((c) => {
                        const value = c.value(margins[row.id]);
                        const negative = c.key !== 'wholesale' && value !== null && value < 0;
                        return (
                          <td key={c.key} className={`${s.marginCell} ${negative ? s.marginNegative : ''}`}>
                            {formatMarginValue(value, c.kind)}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
