import { useState } from 'react';
import { dayFromIso } from '../domain/calendar';
import { useI18n } from '../i18n/I18n';
import { LAST_DATE, ORDER_STATUSES, type OrderStatus, SAMPLE_YEAR, type SampleProduct, type TypedOrder } from '../sample/content';
import { COUNTS } from '../sample/schema';
import { Icon } from '../ui/Icon';
import { useCopy } from './copy';
import { type Mistake, type NewItem, withoutItem } from './edit';
import { EditSheet } from './EditSheet';
import { FieldGroup, SelectField, TextField } from './Field';
import styles from './Form.module.css';
import { ItemTable } from './ItemTable';
import { toNumber } from './numbers';
import { Panel } from './Panel';
import { Question } from './Question';
import type { SectionProps } from './sections';
import type { Desk } from './useDesk';

const LIST = new Map<string, Intl.ListFormat>();
const joined = (locale: string, names: string[]): string => {
  const format = LIST.get(locale) ?? new Intl.ListFormat(locale, { type: 'unit' });
  LIST.set(locale, format);
  return format.format(names);
};

const goodsOf = (lines: readonly { product: number; quantity: number }[], products: readonly SampleProduct[]): number =>
  lines.reduce((sum, line) => sum + (products.find(({ id }) => id === line.product)?.price ?? 0) * line.quantity, 0);

export function TypedOrders({ desk }: SectionProps) {
  const copy = useCopy();
  const { fmt, locale } = useI18n();
  const [editing, setEditing] = useState<TypedOrder | 'new' | null>(null);
  const [removing, setRemoving] = useState<TypedOrder | null>(null);
  const { products } = desk.content;
  const orders = [...desk.content.orders].sort((a, b) => b.day.localeCompare(a.day) || b.id - a.id);
  const date = ({ day }: TypedOrder): string => fmt.date(dayFromIso(day) ?? 0);
  const contents = ({ lines }: TypedOrder): string =>
    joined(
      locale,
      lines.map(({ product, quantity }) => {
        const name = products.find(({ id }) => id === product)?.[locale] ?? '';
        return quantity > 1 ? `${name} × ${fmt.number(quantity)}` : name;
      }),
    );

  return (
    <Panel title={copy.orders.title} intro={copy.orders.intro} add={copy.orders.add} onAdd={() => setEditing('new')}>
      {orders.length === 0 ? (
        <p className="quiet">{copy.orders.none}</p>
      ) : (
        <ItemTable
          label={copy.orders.title}
          items={orders}
          nameHead={copy.orders.columns.date}
          name={date}
          note={contents}
          muted={({ status }) => status === 'cancelled'}
          columns={[
            { head: copy.orders.columns.total, cell: ({ lines }) => fmt.money(goodsOf(lines, products) * 100) },
            { head: copy.orders.columns.status, cell: ({ status }) => copy.orders.statuses[status] },
          ]}
          onOpen={setEditing}
          actions={(order) => {
            const name = copy.orders.name(date(order), contents(order));
            return [
              { icon: 'edit', label: copy.list.edit(name), run: () => setEditing(order) },
              { icon: 'trash', label: copy.list.remove(name), run: () => setRemoving(order) },
            ];
          }}
        />
      )}
      {editing && <OrderSheet desk={desk} order={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {removing && (
        <Question
          title={copy.orders.removeTitle}
          desk={desk}
          confirm={copy.form.remove}
          onConfirm={() => desk.save((content) => withoutItem(content, 'orders', removing.id))}
          onClose={() => setRemoving(null)}
        >
          {date(removing)}. {contents(removing)}. {copy.orders.removeBody}
        </Question>
      )}
    </Panel>
  );
}

interface LineDraft {
  /** Only tells the rows of the form apart. */
  key: number;
  product: string;
  quantity: string;
}
interface OrderDraft extends Record<'day' | 'code' | 'discount' | 'shippingCharged' | 'shippingCost', string> {
  status: OrderStatus;
  lines: LineDraft[];
}

/** The day on the owner's own clock, as "2026-12-16". */
const today = (): string => new Date().toLocaleDateString('en-CA');
const USUAL_COURIER_COST = 60;

function newOrder({ products, store }: Desk['content']): OrderDraft {
  const first = products.find(({ hidden }) => !hidden);
  return {
    day: today() > LAST_DATE ? LAST_DATE : today(),
    status: 'sold',
    lines: [{ key: 1, product: String(first?.id ?? ''), quantity: '1' }],
    code: '',
    discount: '0',
    shippingCharged: String(store.shippingCharged),
    shippingCost: String(USUAL_COURIER_COST),
  };
}

const toDraft = ({ day, status, lines, code, discount, shippingCharged, shippingCost }: TypedOrder): OrderDraft => ({
  day,
  status,
  lines: lines.map(({ product, quantity }, index) => ({ key: index + 1, product: String(product), quantity: String(quantity) })),
  code,
  discount: String(discount),
  shippingCharged: String(shippingCharged),
  shippingCost: String(shippingCost),
});

const toLines = (lines: readonly LineDraft[]): TypedOrder['lines'] => lines.map(({ product, quantity }) => ({ product: Number(product), quantity: toNumber(quantity) }));

const toOrder = (draft: OrderDraft): NewItem<'orders'> => ({
  ...draft,
  lines: toLines(draft.lines),
  code: draft.code.trim(),
  discount: toNumber(draft.discount),
  shippingCharged: toNumber(draft.shippingCharged),
  shippingCost: toNumber(draft.shippingCost),
});

function OrderSheet({ desk, order, onClose }: { desk: Desk; order: TypedOrder | null; onClose: () => void }) {
  const copy = useCopy();
  const { fmt, locale } = useI18n();
  const { fields, hints } = copy.orders;
  const { products } = desk.content;
  const options = products.map((product) => ({ value: String(product.id), label: product.hidden ? copy.orders.hiddenProduct(product[locale]) : product[locale] }));

  const check = ({ day, discount, lines }: OrderDraft): Record<string, Mistake> => ({
    ...(day > today() && { day: { problem: 'future' } }),
    ...(toNumber(discount) > goodsOf(toLines(lines), products) && { discount: { problem: 'discountTooBig' } }),
  });

  return (
    <EditSheet
      desk={desk}
      list="orders"
      id={order?.id ?? null}
      title={order ? copy.orders.editTitle(fmt.date(dayFromIso(order.day) ?? 0)) : copy.orders.newTitle}
      initial={order ? toDraft(order) : newOrder(desk.content)}
      read={toOrder}
      check={check}
      onClose={onClose}
    >
      {(draft, set) => {
        const change = (key: number, part: Partial<LineDraft>): void => set({ lines: draft.lines.map((line) => (line.key === key ? { ...line, ...part } : line)) });
        const unused = products.find(({ id, hidden }) => !hidden && !draft.lines.some(({ product }) => product === String(id)));
        return (
          <>
            <FieldGroup>
              <TextField name="day" label={fields.day} kind="date" min={SAMPLE_YEAR.from} max={LAST_DATE} value={draft.day} onChange={(day) => set({ day })} />
              <SelectField
                name="status"
                label={fields.status}
                hint={hints.status}
                value={draft.status}
                options={ORDER_STATUSES.map((status) => ({ value: status, label: copy.orders.statuses[status] }))}
                onChange={(status) => set({ status })}
              />
            </FieldGroup>
            <FieldGroup title={copy.orders.lines}>
              {draft.lines.map(({ key, product, quantity }, index) => (
                <div key={key} className={styles.line}>
                  <SelectField name={`lines.${index}.product`} label={fields.product} value={product} options={options} onChange={(next) => change(key, { product: next })} />
                  <TextField name={`lines.${index}.quantity`} label={fields.quantity} kind="number" value={quantity} onChange={(next) => change(key, { quantity: next })} />
                  {draft.lines.length > 1 && (
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={copy.orders.removeLine(fmt.number(index + 1))}
                      onClick={() => set({ lines: draft.lines.filter((line) => line.key !== key) })}
                    >
                      <Icon name="trash" />
                    </button>
                  )}
                </div>
              ))}
              <div className={styles.lineFoot}>
                {draft.lines.length < COUNTS.lines && unused && (
                  <button
                    type="button"
                    className="link"
                    onClick={() => set({ lines: [...draft.lines, { key: Math.max(...draft.lines.map(({ key }) => key)) + 1, product: String(unused.id), quantity: '1' }] })}
                  >
                    {copy.orders.addLine}
                  </button>
                )}
                <span className="quiet">{copy.orders.goods(fmt.money((goodsOf(toLines(draft.lines), products) || 0) * 100))}</span>
              </div>
            </FieldGroup>
            <FieldGroup title={copy.orders.groupMoney}>
              <TextField name="code" label={fields.code} hint={hints.code} kind="code" value={draft.code} onChange={(code) => set({ code })} />
              <TextField name="discount" label={fields.discount} kind="number" unit={copy.units.money} value={draft.discount} onChange={(discount) => set({ discount })} />
              <TextField name="shippingCharged" label={fields.shippingCharged} kind="number" unit={copy.units.money} value={draft.shippingCharged} onChange={(shippingCharged) => set({ shippingCharged })} />
              <TextField name="shippingCost" label={fields.shippingCost} kind="number" unit={copy.units.money} value={draft.shippingCost} onChange={(shippingCost) => set({ shippingCost })} />
            </FieldGroup>
          </>
        );
      }}
    </EditSheet>
  );
}
