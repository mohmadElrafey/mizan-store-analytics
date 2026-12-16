import { useState } from 'react';
import { useI18n } from '../i18n/I18n';
import type { SampleProduct } from '../sample/content';
import { useCopy } from './copy';
import { type NewItem, ordersWith, withItem, withoutItem, withProductMoved } from './edit';
import { EditSheet } from './EditSheet';
import { CheckField, FieldGroup, TextField } from './Field';
import { ItemTable } from './ItemTable';
import { toNumber } from './numbers';
import { Panel } from './Panel';
import { Question } from './Question';
import type { SectionProps } from './sections';
import type { Desk } from './useDesk';

export function Products({ desk, onChange }: SectionProps) {
  const copy = useCopy();
  const { fmt, locale } = useI18n();
  const [editing, setEditing] = useState<SampleProduct | 'new' | null>(null);
  const [removing, setRemoving] = useState<SampleProduct | null>(null);
  const { products } = desk.content;
  const money = (pounds: number): string => fmt.number(pounds, 2);
  const uses = removing ? ordersWith(desk.content, removing.id) : 0;

  return (
    <Panel title={copy.products.title} intro={copy.products.intro} add={copy.products.add} onAdd={() => setEditing('new')}>
      <ItemTable
        label={copy.products.title}
        items={products}
        nameHead={copy.products.columns.name}
        name={(product) => product[locale]}
        note={({ sku, hidden }) => (
          <>
            <bdi>{sku}</bdi>
            {hidden && ` · ${copy.list.hidden}`}
          </>
        )}
        muted={({ hidden }) => hidden}
        columns={[
          { head: copy.products.columns.price, cell: ({ price }) => money(price) },
          { head: copy.products.columns.cost, cell: ({ cost }) => (cost === null ? copy.products.unknownCost : money(cost)) },
          { head: copy.products.columns.demand, cell: ({ demand }) => fmt.number(demand, 2) },
          { head: copy.products.columns.returns, cell: ({ returnPercent }) => fmt.percent(returnPercent / 100, 1) },
          { head: copy.products.columns.cover, cell: ({ coverDays }) => copy.products.days(coverDays, fmt.number(coverDays)) },
        ]}
        onOpen={setEditing}
        actions={(product, index) => {
          const name = product[locale];
          return [
            { icon: 'up', label: copy.list.up(name), idle: index === 0, run: () => onChange((content) => withProductMoved(content, product.id, -1)) },
            { icon: 'down', label: copy.list.down(name), idle: index === products.length - 1, run: () => onChange((content) => withProductMoved(content, product.id, 1)) },
            {
              icon: product.hidden ? 'hidden' : 'shown',
              label: product.hidden ? copy.list.show(name) : copy.list.hide(name),
              run: () => onChange((content) => withItem(content, 'products', { ...product, hidden: !product.hidden })),
            },
            { icon: 'edit', label: copy.list.edit(name), run: () => setEditing(product) },
            { icon: 'trash', label: copy.list.remove(name), run: () => setRemoving(product) },
          ];
        }}
      />
      {editing && <ProductSheet desk={desk} product={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {removing && (
        <Question
          title={copy.products.removeTitle(removing[locale])}
          desk={desk}
          confirm={uses > 0 ? copy.list.hide(removing[locale]) : copy.form.remove}
          onConfirm={() => desk.save((content) => (uses > 0 ? withItem(content, 'products', { ...removing, hidden: true }) : withoutItem(content, 'products', removing.id)))}
          onClose={() => setRemoving(null)}
        >
          {uses > 0 ? copy.products.inUse(uses, fmt.number(uses)) : copy.products.removeBody}
        </Question>
      )}
    </Panel>
  );
}

const NUMBERS = ['price', 'cost', 'demand', 'bulk', 'returnPercent', 'seasonBoost', 'coverDays'] as const;
type ProductDraft = Record<(typeof NUMBERS)[number] | 'sku' | 'en' | 'ar', string> & { hidden: boolean; costUnknown: boolean };

const NEW_PRODUCT: ProductDraft = { sku: '', en: '', ar: '', price: '', cost: '', demand: '5', bulk: '0', returnPercent: '3.5', seasonBoost: '1', coverDays: '40', hidden: false, costUnknown: false };

function toDraft(product: SampleProduct): ProductDraft {
  const { sku, en, ar, hidden, cost } = product;
  const numbers = Object.fromEntries(NUMBERS.map((key) => [key, String(product[key] ?? '')])) as Record<(typeof NUMBERS)[number], string>;
  return { ...numbers, sku, en, ar, hidden, costUnknown: cost === null };
}

function toProduct({ sku, en, ar, hidden, costUnknown, ...texts }: ProductDraft): NewItem<'products'> {
  const numbers = Object.fromEntries(NUMBERS.map((key) => [key, toNumber(texts[key])])) as Record<(typeof NUMBERS)[number], number>;
  return { ...numbers, sku: sku.trim(), en: en.trim(), ar: ar.trim(), hidden, cost: costUnknown ? null : numbers.cost };
}

function ProductSheet({ desk, product, onClose }: { desk: Desk; product: SampleProduct | null; onClose: () => void }) {
  const copy = useCopy();
  const { locale } = useI18n();
  const { fields, hints, groups } = copy.products;
  return (
    <EditSheet
      desk={desk}
      list="products"
      id={product?.id ?? null}
      title={product ? product[locale] : copy.products.newTitle}
      initial={product ? toDraft(product) : NEW_PRODUCT}
      read={toProduct}
      onClose={onClose}
    >
      {(draft, set) => (
        <>
          <FieldGroup title={groups.product}>
            <TextField name="en" label={fields.en} lang="en" value={draft.en} onChange={(en) => set({ en })} />
            <TextField name="ar" label={fields.ar} lang="ar" value={draft.ar} onChange={(ar) => set({ ar })} />
            <TextField name="sku" label={fields.sku} hint={hints.sku} kind="code" value={draft.sku} onChange={(sku) => set({ sku })} />
            <CheckField label={fields.hidden} checked={draft.hidden} onChange={(hidden) => set({ hidden })} />
          </FieldGroup>
          <FieldGroup title={groups.money}>
            <TextField name="price" label={fields.price} kind="number" unit={copy.units.money} value={draft.price} onChange={(price) => set({ price })} />
            <TextField name="cost" label={fields.cost} kind="number" unit={copy.units.money} disabled={draft.costUnknown} value={draft.costUnknown ? '' : draft.cost} onChange={(cost) => set({ cost })} />
            <CheckField label={fields.costUnknown} hint={hints.costUnknown} checked={draft.costUnknown} onChange={(costUnknown) => set({ costUnknown })} />
          </FieldGroup>
          <FieldGroup title={groups.behaviour}>
            <TextField name="demand" label={fields.demand} hint={hints.demand} kind="number" value={draft.demand} onChange={(demand) => set({ demand })} />
            <TextField name="seasonBoost" label={fields.seasonBoost} hint={hints.seasonBoost} kind="number" unit={copy.units.times} value={draft.seasonBoost} onChange={(seasonBoost) => set({ seasonBoost })} />
            <TextField name="returnPercent" label={fields.returnPercent} hint={hints.returnPercent} kind="number" unit={copy.units.percent} value={draft.returnPercent} onChange={(returnPercent) => set({ returnPercent })} />
            <TextField name="bulk" label={fields.bulk} hint={hints.bulk} kind="number" unit={copy.units.money} value={draft.bulk} onChange={(bulk) => set({ bulk })} />
            <TextField name="coverDays" label={fields.coverDays} hint={hints.coverDays} kind="number" unit={copy.units.days} value={draft.coverDays} onChange={(coverDays) => set({ coverDays })} />
          </FieldGroup>
        </>
      )}
    </EditSheet>
  );
}
