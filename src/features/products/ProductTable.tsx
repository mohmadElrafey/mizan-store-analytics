import { useDeferredValue, useMemo, useState } from 'react';
import { type ProductResult, returnRate } from '../../domain/analysis';
import { keptRate, salesOf } from '../../domain/pnl';
import { useI18n } from '../../i18n/I18n';
import { foldText } from '../../ingest/text';
import { Icon } from '../../ui/Icon';
import { Segmented } from '../../ui/Segmented';
import { type ColumnId, type Sort, sortProducts } from './productColumns';
import styles from './ProductTable.module.css';

const FIRST_ROWS = 10;
/** A store with thousands of products opens in steps, so the page never renders them all at once. */
const MORE_ROWS = 200;

const ALL_COLUMNS: readonly ColumnId[] = ['name', 'units', 'sales', 'kept', 'rate', 'returns', 'cover'];

interface TableProps {
  products: readonly ProductResult[];
  hasStock: boolean;
  onOpen: (key: string) => void;
}

export function ProductTable({ products, hasStock, onOpen }: TableProps) {
  const { t, fmt, locale } = useI18n();
  const [sort, setSort] = useState<Sort>({ column: 'kept', descending: false });
  const [filter, setFilter] = useState<'all' | 'losing'>('all');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(FIRST_ROWS);
  const search = foldText(useDeferredValue(query));

  const matching = useMemo(
    () =>
      sortProducts(
        products.filter(
          (product) => (filter === 'all' || product.pnl.kept < 0) && (search === '' || foldText(`${product.name} ${product.sku ?? ''}`).includes(search)),
        ),
        sort,
        locale,
      ),
    [products, filter, search, sort, locale],
  );
  const largest = useMemo(() => Math.max(1, ...products.map((product) => Math.abs(product.pnl.kept))), [products]);
  const columns = ALL_COLUMNS.filter((column) => hasStock || column !== 'cover');

  return (
    <div>
      <div className={styles.controls}>
        <Segmented
          legend={t.products.filterLabel}
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: t.products.all },
            { value: 'losing', label: t.products.losing },
          ]}
        />
        <input className="field" type="search" value={query} placeholder={t.products.search} aria-label={t.products.search} onChange={(event) => setQuery(event.target.value)} />
      </div>
      <table className={styles.table} aria-label={t.products.tableLabel}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col" className={styles[column]} aria-sort={sort.column === column ? (sort.descending ? 'descending' : 'ascending') : 'none'}>
                <button
                  type="button"
                  onClick={() => setSort({ column, descending: sort.column === column ? !sort.descending : column !== 'name' && column !== 'cover' })}
                >
                  {t.products.columns[column]}
                  <span className={sort.column === column ? undefined : styles.idle}>
                    <Icon name={sort.column === column && !sort.descending ? 'up' : 'down'} size={14} />
                  </span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {matching.slice(0, limit).map((product) => (
            <ProductRow key={product.key} product={product} columns={columns} largest={largest} onOpen={onOpen} />
          ))}
        </tbody>
      </table>
      {matching.length === 0 && <p className={styles.empty}>{filter === 'losing' && search === '' ? t.products.noneLosing : t.products.noneFound}</p>}
      {matching.length > FIRST_ROWS && (
        <button
          type="button"
          className={`${styles.more} button`}
          onClick={() => setLimit((current) => (current >= matching.length ? FIRST_ROWS : current === FIRST_ROWS && matching.length <= MORE_ROWS ? matching.length : current + MORE_ROWS))}
        >
          {limit >= matching.length ? t.products.showFewer : t.products.showAll(fmt.number(matching.length))}
        </button>
      )}
    </div>
  );
}

function ProductRow({ product, columns, largest, onOpen }: { product: ProductResult; columns: readonly ColumnId[]; largest: number; onOpen: (key: string) => void }) {
  const { t, fmt } = useI18n();
  const { pnl, stock } = product;
  const losing = pnl.kept < 0;
  const share = (Math.abs(pnl.kept) / largest) * 50;

  const cells: Record<Exclude<ColumnId, 'name'>, React.ReactNode> = {
    units: fmt.number(product.units, 1),
    sales: fmt.money(salesOf(pnl)),
    kept: (
      <div className={styles.keptCell}>
        <svg className={styles.bar} aria-hidden="true">
          <line x1="50%" x2="50%" y1="0" y2="100%" />
          <rect className={losing ? styles.lossBar : styles.gainBar} x={`${losing ? 50 - share : 50}%`} y="3" width={`${share}%`} height="10" />
        </svg>
        <span className={losing ? 'negative' : undefined}>{fmt.money(pnl.kept)}</span>
      </div>
    ),
    rate: <span className={losing ? 'negative' : undefined}>{fmt.rate(keptRate(pnl))}</span>,
    returns: fmt.percent(returnRate(product)),
    cover: !stock ? '' : stock.coverDays === null ? t.stock.noSales : t.stock.days(Math.floor(stock.coverDays), fmt.number(Math.floor(stock.coverDays))),
  };

  return (
    <tr>
      {columns.map((column) =>
        column === 'name' ? (
          <th key={column} scope="row" className={styles.name}>
            <button type="button" onClick={() => onOpen(product.key)}>
              <bdi>{product.name}</bdi>
            </button>
          </th>
        ) : (
          <td key={column} className={`${styles[column]} figures`}>
            {cells[column]}
          </td>
        ),
      )}
    </tr>
  );
}
