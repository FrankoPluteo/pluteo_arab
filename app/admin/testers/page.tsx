'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import ImageUpload from '@/components/ImageUpload';
import { discoverySetsPath, testersPath } from '@/lib/urls';
import s from '@/styles/admin.module.css';

interface AdminProduct {
  id: string;
  name: string;
  brandName: string;
  price: number;
  stock: number;
  gender: string;
  image: string | null;
  testerPrice: number;
}

interface AdminSet {
  id: string;
  slug: string;
  page: 'testers' | 'discovery';
  kind: 'fixed' | 'mystery' | 'choice';
  name: string;
  nameHr: string | null;
  description: string;
  descriptionHr: string | null;
  images: string[];
  price: number;
  slotCount: number;
  productIds: string[];
  isActive: boolean;
  sortOrder: number;
}

interface Settings {
  isLive: boolean;
  bottleImage: string | null;
  recommendedIds: string[];
  disabledIds: string[];
}

type Flash = (type: 'success' | 'error', msg: string) => void;

const RECOMMENDED_SLOTS = 5;

const KIND_LABELS: Record<AdminSet['kind'], string> = {
  fixed: 'Fixed: we choose, the perfumes are shown',
  mystery: 'Mystery: we choose, the perfumes stay hidden',
  choice: 'Customer’s choice: the customer picks the perfumes',
};

async function send(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Save failed.');
  return data;
}

function errorMessage(e: unknown) {
  return e instanceof Error ? e.message : 'Something went wrong.';
}

function productLabel(p: AdminProduct) {
  return `${p.brandName} – ${p.name}`;
}

export default function AdminTestersPage() {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [sets, setSets] = useState<AdminSet[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [loadError, setLoadError] = useState('');

  const flash: Flash = (type, msg) => {
    setBanner({ type, msg });
    setTimeout(() => setBanner(null), 4000);
  };

  useEffect(() => {
    send('/api/admin/testers', 'GET')
      .then((data) => {
        setProducts(data.products);
        setSets(data.sets);
        setSettings(data.settings);
      })
      .catch((e) => setLoadError(errorMessage(e)));
  }, []);

  async function saveSettings(patch: Partial<Settings>, message: string) {
    try {
      const data = await send('/api/admin/testers', 'PUT', patch);
      setSettings(data.settings);
      flash('success', message);
    } catch (e) {
      flash('error', errorMessage(e));
    }
  }

  return (
    <div className={s.page} style={{ marginTop: '100px' }}>
      <div className={s.header}>
        <h1 className={s.title}>TESTERS &amp; SETS</h1>
        <p className={s.subtitle}>
          5 ml testers cost 4.90 € for perfumes under 45 € and 5.90 € from 45 €. They have no stock
          count: switch a perfume&apos;s tester off below when you can&apos;t fill it. Pages:{' '}
          <Link href={testersPath()}>{testersPath()}</Link> and <Link href={discoverySetsPath()}>{discoverySetsPath()}</Link>.
        </p>
      </div>

      {banner && (
        <div className={`${s.banner} ${banner.type === 'success' ? s.bannerSuccess : s.bannerError}`}>{banner.msg}</div>
      )}
      {loadError && <div className={`${s.banner} ${s.bannerError}`}>{loadError}</div>}

      {settings && (
        <>
          <LiveSwitch settings={settings} onSave={saveSettings} />
          <BottlePhoto settings={settings} onSave={saveSettings} />
          <Recommended settings={settings} products={products} onSave={saveSettings} />

          <SetsSection
            title="Testers page sets"
            hint="Shown on /testeri under the recommended testers, e.g. “3 testers of your choice”."
            page="testers"
            sets={sets}
            products={products}
            setSets={setSets}
            flash={flash}
          />
          <SetsSection
            title="Discovery sets"
            hint="Shown on /setovi. A set appears once it is switched on; it needs a price (and, for a fixed set, its perfumes)."
            page="discovery"
            sets={sets}
            products={products}
            setSets={setSets}
            flash={flash}
          />

          <TesterSwitches settings={settings} products={products} onSave={saveSettings} />
        </>
      )}
    </div>
  );
}

// ─── Live switch ─────────────────────────────────────────────────────────────

function LiveSwitch({ settings, onSave }: { settings: Settings; onSave: (p: Partial<Settings>, m: string) => Promise<void> }) {
  const live = settings.isLive;

  function toggle() {
    const message = live
      ? 'Switch testers and sets back to “coming soon”? Customers can no longer buy them.'
      : 'Put testers and sets on sale? Check first that the Minimax items TESTER-5ML, TESTER-SET and DISCOVERY-SET exist.';
    if (!window.confirm(message)) return;
    onSave({ isLive: !live }, live ? 'Testers and sets are “coming soon” again.' : 'Testers and sets are on sale.');
  }

  return (
    <section className={s.section}>
      <h2 className={s.sectionTitle}>On sale</h2>
      <div className={s.actions} style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <span>
          <span className={`${s.badge} ${live ? s.badgeOk : s.badgeWarning}`}>{live ? 'LIVE' : 'COMING SOON'}</span>
          <span className={s.hint} style={{ marginLeft: 12 }}>
            {live
              ? 'Customers can buy testers on product pages, on /testeri and the switched-on sets on /setovi.'
              : 'Product pages show the 5 ml option greyed out as “Uskoro”; /testeri and /setovi show their buttons as “Uskoro”. Checkout refuses testers and sets.'}
          </span>
        </span>
        <button type="button" className={s.submitBtn} onClick={toggle}>
          {live ? 'Back to coming soon' : 'Go live'}
        </button>
      </div>
    </section>
  );
}

// ─── Tester bottle photo ─────────────────────────────────────────────────────

function BottlePhoto({ settings, onSave }: { settings: Settings; onSave: (p: Partial<Settings>, m: string) => Promise<void> }) {
  const [url, setUrl] = useState(settings.bottleImage ?? '');

  return (
    <section className={s.section}>
      <h2 className={s.sectionTitle}>Tester bottle photo</h2>
      <div className={s.form}>
        <div className={s.field}>
          <label className={s.label} htmlFor="bottle-image">
            Cloudinary link of the empty 5 ml tester bottle
          </label>
          <input
            id="bottle-image"
            className={s.input}
            placeholder="https://res.cloudinary.com/…/tester-5ml.png"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <span className={s.hint}>
            Shown in the lower right half of every tester card on /testeri, the perfume in the upper left half. A PNG
            with a transparent or white background works best. Paste a link or upload here.
          </span>
        </div>
        <div className={s.actions}>
          <ImageUpload folder="testers" onUpload={(u) => setUrl(u)} />
          <button type="button" className={s.submitBtn} onClick={() => onSave({ bottleImage: url }, 'Tester photo saved.')}>
            Save photo
          </button>
          {url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="Tester bottle" style={{ width: 64, height: 64, objectFit: 'contain', border: '1px solid #ebe5e3', borderRadius: 6 }} />
          )}
        </div>
      </div>
    </section>
  );
}

// ─── Recommended testers ─────────────────────────────────────────────────────

function Recommended({
  settings,
  products,
  onSave,
}: {
  settings: Settings;
  products: AdminProduct[];
  onSave: (p: Partial<Settings>, m: string) => Promise<void>;
}) {
  const [slots, setSlots] = useState<string[]>(() =>
    Array.from({ length: RECOMMENDED_SLOTS }, (_, i) => settings.recommendedIds[i] ?? '')
  );
  const offered = products.filter((p) => !settings.disabledIds.includes(p.id));

  return (
    <section className={s.section}>
      <h2 className={s.sectionTitle}>Recommended testers on /testeri</h2>
      <div className={s.form}>
        {slots.map((value, i) => (
          <div key={i} className={s.field}>
            <label className={s.label} htmlFor={`rec-${i}`}>
              {i + 1}.
            </label>
            <select
              id={`rec-${i}`}
              className={s.select}
              value={value}
              onChange={(e) => setSlots((cur) => cur.map((v, j) => (j === i ? e.target.value : v)))}
            >
              <option value="">— none —</option>
              {offered.map((p) => (
                <option key={p.id} value={p.id} disabled={slots.includes(p.id) && p.id !== value}>
                  {productLabel(p)} · {p.testerPrice.toFixed(2)} €
                </option>
              ))}
            </select>
          </div>
        ))}
        <div className={s.actions}>
          <button
            type="button"
            className={s.submitBtn}
            onClick={() => onSave({ recommendedIds: slots.filter(Boolean) }, 'Recommended testers saved.')}
          >
            Save recommended
          </button>
        </div>
      </div>
    </section>
  );
}

// ─── Sets ────────────────────────────────────────────────────────────────────

function SetsSection({
  title,
  hint,
  page,
  sets,
  products,
  setSets,
  flash,
}: {
  title: string;
  hint: string;
  page: AdminSet['page'];
  sets: AdminSet[];
  products: AdminProduct[];
  setSets: React.Dispatch<React.SetStateAction<AdminSet[]>>;
  flash: Flash;
}) {
  const [newName, setNewName] = useState('');
  const [newKind, setNewKind] = useState<AdminSet['kind']>(page === 'testers' ? 'choice' : 'fixed');
  const pageSets = sets.filter((set) => set.page === page);

  async function create() {
    if (!newName.trim()) return;
    try {
      const created: AdminSet = await send('/api/admin/tester-sets', 'POST', { page, kind: newKind, name: newName });
      setSets((cur) => [...cur, created]);
      setNewName('');
      flash('success', 'Set created. Fill it in and switch it on.');
    } catch (e) {
      flash('error', errorMessage(e));
    }
  }

  return (
    <section className={s.section}>
      <h2 className={s.sectionTitle}>{title}</h2>
      <p className={s.hint} style={{ marginBottom: 20 }}>{hint}</p>

      {pageSets.map((set) => (
        <SetEditor
          key={set.id}
          set={set}
          products={products}
          flash={flash}
          onSaved={(saved) => setSets((cur) => cur.map((x) => (x.id === saved.id ? saved : x)))}
          onDeleted={(id) => setSets((cur) => cur.filter((x) => x.id !== id))}
        />
      ))}

      <div className={s.row} style={{ gridTemplateColumns: '2fr 2fr auto', alignItems: 'end', marginTop: 12 }}>
        <div className={s.field}>
          <label className={s.label} htmlFor={`new-${page}`}>New set name</label>
          <input id={`new-${page}`} className={s.input} value={newName} onChange={(e) => setNewName(e.target.value)} />
        </div>
        <div className={s.field}>
          <label className={s.label} htmlFor={`new-kind-${page}`}>Type</label>
          <select id={`new-kind-${page}`} className={s.select} value={newKind} onChange={(e) => setNewKind(e.target.value as AdminSet['kind'])}>
            {(Object.keys(KIND_LABELS) as AdminSet['kind'][]).map((k) => (
              <option key={k} value={k}>{KIND_LABELS[k]}</option>
            ))}
          </select>
        </div>
        <button type="button" className={s.uploadBtn} onClick={create} style={{ height: 46 }}>
          + Add set
        </button>
      </div>
    </section>
  );
}

function SetEditor({
  set,
  products,
  flash,
  onSaved,
  onDeleted,
}: {
  set: AdminSet;
  products: AdminProduct[];
  flash: Flash;
  onSaved: (set: AdminSet) => void;
  onDeleted: (id: string) => void;
}) {
  const [draft, setDraft] = useState(set);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  useEffect(() => setDraft(set), [set]);

  const update = <K extends keyof AdminSet>(key: K, value: AdminSet[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const dirty = JSON.stringify(draft) !== JSON.stringify(set);
  const chooses = draft.kind !== 'choice';

  async function save(patch?: Partial<AdminSet>) {
    const next = { ...draft, ...patch };
    setSaving(true);
    try {
      const saved: AdminSet = await send(`/api/admin/tester-sets/${set.id}`, 'PATCH', {
        kind: next.kind,
        name: next.name,
        nameHr: next.nameHr,
        description: next.description,
        descriptionHr: next.descriptionHr,
        images: next.images,
        price: next.price,
        slotCount: next.slotCount,
        productIds: next.productIds,
        isActive: next.isActive,
        sortOrder: next.sortOrder,
      });
      onSaved(saved);
      flash('success', `“${saved.name}” saved.`);
    } catch (e) {
      flash('error', errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete “${set.name}”? Orders already placed keep their copy.`)) return;
    try {
      await send(`/api/admin/tester-sets/${set.id}`, 'DELETE');
      onDeleted(set.id);
      flash('success', 'Set deleted.');
    } catch (e) {
      flash('error', errorMessage(e));
    }
  }

  function addImage(url: string) {
    const clean = url.trim();
    if (!clean) return;
    update('images', [...draft.images, clean]);
    setImageUrl('');
  }

  function moveProduct(index: number, dir: -1 | 1) {
    const ids = [...draft.productIds];
    const target = index + dir;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    update('productIds', ids);
  }

  return (
    <div className={s.setEditor}>
      <button type="button" className={s.setEditorHeader} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span>
          <strong>{set.nameHr || set.name}</strong>
          <span className={s.hint} style={{ marginLeft: 10 }}>
            {set.kind} · {set.slotCount} × 5 ml · {set.price.toFixed(2)} €
          </span>
        </span>
        <span className={`${s.badge} ${set.isActive ? s.badgeOk : s.badgeWarning}`}>{set.isActive ? 'ON' : 'OFF'}</span>
      </button>

      {open && (
        <div className={s.form} style={{ paddingTop: 18 }}>
          <div className={`${s.row} ${s.row2}`}>
            <div className={s.field}>
              <label className={s.label}>Name (English)</label>
              <input className={s.input} value={draft.name} onChange={(e) => update('name', e.target.value)} />
            </div>
            <div className={s.field}>
              <label className={s.label}>
                Name (Croatian)<span className={s.labelOptional}>empty = English name</span>
              </label>
              <input className={s.input} value={draft.nameHr ?? ''} onChange={(e) => update('nameHr', e.target.value)} />
            </div>
          </div>

          <div className={`${s.row} ${s.row2}`}>
            <div className={s.field}>
              <label className={s.label}>Description (English)</label>
              <textarea className={s.textarea} value={draft.description} onChange={(e) => update('description', e.target.value)} />
            </div>
            <div className={s.field}>
              <label className={s.label}>
                Description (Croatian)<span className={s.labelOptional}>empty = English</span>
              </label>
              <textarea className={s.textarea} value={draft.descriptionHr ?? ''} onChange={(e) => update('descriptionHr', e.target.value)} />
            </div>
          </div>

          <div className={`${s.row} ${s.row3}`}>
            <div className={s.field}>
              <label className={s.label}>Price (€)</label>
              <input
                className={s.input}
                type="number"
                min="0"
                step="0.01"
                value={draft.price}
                onChange={(e) => update('price', Number(e.target.value))}
              />
            </div>
            <div className={s.field}>
              <label className={s.label}>Number of testers</label>
              <input
                className={s.input}
                type="number"
                min="1"
                max="10"
                value={draft.slotCount}
                onChange={(e) => update('slotCount', Number(e.target.value))}
              />
            </div>
            <div className={s.field}>
              <label className={s.label}>Type</label>
              <select className={s.select} value={draft.kind} onChange={(e) => update('kind', e.target.value as AdminSet['kind'])}>
                {(Object.keys(KIND_LABELS) as AdminSet['kind'][]).map((k) => (
                  <option key={k} value={k}>{KIND_LABELS[k]}</option>
                ))}
              </select>
            </div>
          </div>

          {chooses && (
            <div className={s.field}>
              <label className={s.label}>
                Perfumes in the set ({draft.productIds.length} / {draft.slotCount})
                {draft.kind === 'mystery' && <span className={s.labelOptional}>hidden from customers; empty = you choose when packing</span>}
              </label>
              <ol className={s.contentList}>
                {draft.productIds.map((id, i) => {
                  const p = productById.get(id);
                  return (
                    <li key={id} className={s.contentRow}>
                      <span>{p ? productLabel(p) : `Deleted product (${id})`}</span>
                      <span className={s.contentRowBtns}>
                        <button type="button" className={s.smallBtn} onClick={() => moveProduct(i, -1)} aria-label="Move up">↑</button>
                        <button type="button" className={s.smallBtn} onClick={() => moveProduct(i, 1)} aria-label="Move down">↓</button>
                        <button
                          type="button"
                          className={s.smallBtn}
                          onClick={() => update('productIds', draft.productIds.filter((x) => x !== id))}
                          aria-label="Remove"
                        >
                          ✕
                        </button>
                      </span>
                    </li>
                  );
                })}
              </ol>
              {draft.productIds.length < draft.slotCount && (
                <select
                  className={s.select}
                  value=""
                  onChange={(e) => e.target.value && update('productIds', [...draft.productIds, e.target.value])}
                >
                  <option value="">+ Add a perfume…</option>
                  {products
                    .filter((p) => !draft.productIds.includes(p.id))
                    .map((p) => (
                      <option key={p.id} value={p.id}>{productLabel(p)}</option>
                    ))}
                </select>
              )}
            </div>
          )}

          <div className={s.field}>
            <label className={s.label}>Photos</label>
            <div className={s.imageGrid}>
              {draft.images.map((url, i) => (
                <div key={`${url}-${i}`} className={s.imageThumb}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" />
                  <button
                    type="button"
                    className={s.removeImg}
                    onClick={() => update('images', draft.images.filter((_, j) => j !== i))}
                    aria-label="Remove photo"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <div className={s.actions}>
              <input
                className={s.input}
                placeholder="Paste a photo link (https://…)"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
              />
              <button type="button" className={s.uploadBtn} onClick={() => addImage(imageUrl)}>Add link</button>
              <ImageUpload folder="tester-sets" onUpload={(u) => setDraft((d) => ({ ...d, images: [...d.images, u] }))} />
            </div>
            <span className={s.hint}>The first photo is the main one.</span>
          </div>

          <div className={`${s.row} ${s.row2}`}>
            <label className={s.checkLabel}>
              <input type="checkbox" checked={draft.isActive} onChange={(e) => update('isActive', e.target.checked)} />
              Shown in the shop
            </label>
            <div className={s.field}>
              <label className={s.label}>Position (lowest first)</label>
              <input
                className={s.input}
                type="number"
                value={draft.sortOrder}
                onChange={(e) => update('sortOrder', Number(e.target.value))}
              />
            </div>
          </div>

          <div className={s.actions}>
            <button type="button" className={s.submitBtn} onClick={() => save()} disabled={saving || !dirty}>
              {saving ? 'Saving…' : dirty ? 'Save set' : 'Saved'}
            </button>
            <button type="button" className={s.clearBtn} onClick={remove}>Delete set</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Testers on/off ──────────────────────────────────────────────────────────

function TesterSwitches({
  settings,
  products,
  onSave,
}: {
  settings: Settings;
  products: AdminProduct[];
  onSave: (p: Partial<Settings>, m: string) => Promise<void>;
}) {
  const [disabled, setDisabled] = useState(() => new Set(settings.disabledIds));
  const dirty =
    disabled.size !== settings.disabledIds.length || settings.disabledIds.some((id) => !disabled.has(id));

  function toggle(id: string) {
    setDisabled((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <section className={s.section}>
      <h2 className={s.sectionTitle}>Which perfumes offer a tester</h2>
      <p className={s.hint} style={{ marginBottom: 16 }}>
        Ticked: the product page shows the 5 ml option and the perfume can be picked in “your choice” sets.
      </p>
      <div className={s.productTableWrap}>
        <table className={s.productTable}>
          <thead>
            <tr>
              <th>Tester</th>
              <th>Perfume</th>
              <th>Bottle</th>
              <th>Tester price</th>
              <th>Bottle stock</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id}>
                <td>
                  <input
                    type="checkbox"
                    checked={!disabled.has(p.id)}
                    onChange={() => toggle(p.id)}
                    aria-label={`Tester for ${productLabel(p)}`}
                  />
                </td>
                <td>
                  <div className={s.productCellBrand}>{p.brandName}</div>
                  <div className={s.productCellName}>{p.name}</div>
                </td>
                <td>{p.price.toFixed(2)} €</td>
                <td>{p.testerPrice.toFixed(2)} €</td>
                <td>{p.stock}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={s.actions} style={{ marginTop: 16 }}>
        <button
          type="button"
          className={s.submitBtn}
          disabled={!dirty}
          onClick={() => onSave({ disabledIds: [...disabled] }, 'Tester availability saved.')}
        >
          {dirty ? 'Save testers' : 'Saved'}
        </button>
      </div>
    </section>
  );
}
