import { lazy, memo, Suspense, useCallback, useDeferredValue, useEffect, useState } from 'react';
import type { Analysis } from '../domain/analysis';
import type { Currency } from '../domain/assumptions';
import { perHundred } from '../domain/pnl';
import { AssumptionsPanel } from '../features/assumptions/AssumptionsPanel';
import { Decisions } from '../features/decisions/Decisions';
import { Discounts } from '../features/discounts/Discounts';
import { Answer } from '../features/hundred/Answer';
import { ProductDetail } from '../features/products/ProductDetail';
import { Products } from '../features/products/Products';
import { exportProducts } from '../features/report/exportProducts';
import { PrintReport } from '../features/report/PrintReport';
import { Returns } from '../features/returns/Returns';
import { Header } from '../features/shell/Header';
import { Methods } from '../features/shell/Methods';
import { SourceBar } from '../features/shell/SourceBar';
import { Toolbar } from '../features/shell/Toolbar';
import { Stock } from '../features/stock/Stock';
import { TrendSection } from '../features/trend/TrendSection';
import { I18nProvider, useI18n } from '../i18n/I18n';
import type { Locale } from '../i18n/locale';
import styles from './App.module.css';
import { initialCurrency, initialLocale, initialTheme, storeCurrency, storeLocale, storeTheme, type Theme } from './settings';
import { useFileDrop } from './useFileDrop';
import { useStore } from './useStore';

const loadImportDialog = () => import('../features/import/ImportDialog');
const ImportDialog = lazy(loadImportDialog);

export function App() {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [currency, setCurrency] = useState<Currency>(initialCurrency);
  const [theme, setTheme] = useState<Theme>(initialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  // Fetched once the page is quiet, so that opening a file also works with the network off.
  useEffect(() => {
    const timer = setTimeout(() => void loadImportDialog().catch(() => undefined), 1500);
    return () => clearTimeout(timer);
  }, []);

  const changeCurrency = useCallback((next: Currency) => {
    setCurrency(next);
    storeCurrency(next);
  }, []);

  return (
    <I18nProvider locale={locale} currency={currency}>
      <Workspace
        theme={theme}
        onTheme={(next) => {
          setTheme(next);
          storeTheme(next);
        }}
        onLocale={(next) => {
          setLocale(next);
          storeLocale(next);
        }}
        onCurrency={changeCurrency}
      />
    </I18nProvider>
  );
}

const Report = memo(PrintReport);
const MethodNotes = memo(Methods);
const Details = memo(function Details({ analysis, restockDays, onOpenProduct }: { analysis: Analysis; restockDays: number; onOpenProduct: (key: string) => void }) {
  return (
    <>
      <Products analysis={analysis} onOpenProduct={onOpenProduct} />
      <TrendSection analysis={analysis} />
      <Returns analysis={analysis} onOpenProduct={onOpenProduct} />
      <Stock analysis={analysis} restockDays={restockDays} onOpenProduct={onOpenProduct} />
      <Discounts analysis={analysis} />
    </>
  );
});

interface WorkspaceProps {
  theme: Theme;
  onTheme: (theme: Theme) => void;
  onLocale: (locale: Locale) => void;
  onCurrency: (currency: Currency) => void;
}

function Workspace({ theme, onTheme, onLocale, onCurrency }: WorkspaceProps) {
  const { t, fmt, locale, currency } = useI18n();
  const store = useStore(locale, currency, onCurrency);
  const { engine, book, analysis, assumptions } = store;
  // A moving slider redraws the first figure at once; everything below it follows when there is time.
  const settled = useDeferredValue(analysis);
  const settledAssumptions = useDeferredValue(assumptions);
  const [importing, setImporting] = useState(false);
  const [dropped, setDropped] = useState<File | null>(null);
  const [productKey, setProductKey] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const openImport = useCallback((file: File | null) => {
    setDropped(file);
    setImporting(true);
    setProductKey(null);
  }, []);
  const dragging = useFileDrop(openImport);
  const product = analysis?.products.find(({ key }) => key === productKey);

  return (
    <>
      <div className="screen-only">
        <div className={styles.page}>
          <Header theme={theme} onTheme={onTheme} onLocale={onLocale} onOpenFile={() => openImport(null)} />
          {store.failed && (
            <div className={styles.failure} role="alert">
              <p>{t.errors.engine}</p>
              <button type="button" className="button" onClick={store.retry}>
                {t.errors.retry}
              </button>
            </div>
          )}
          {!book || !analysis ? (
            !store.failed && (
              <p className={styles.loading} role="status">
                {t.loading}
              </p>
            )
          ) : (
            <>
              <SourceBar
                book={book}
                onCurrency={onCurrency}
                onKeep={() => store.setKept(true)}
                onRemove={() => {
                  void store.removeData().then(() => setNotice(t.source.removed));
                }}
                onExport={() => exportProducts(analysis, t)}
              />
              <Toolbar info={book.info} period={analysis.period} rangeText={fmt.range(analysis.current.range)} onPeriod={store.setPeriod} />
              <div className={styles.layout}>
                <main className={styles.first}>
                  <Answer analysis={analysis} onOpenProduct={setProductKey} />
                  <Decisions analysis={analysis} onOpenProduct={setProductKey} />
                </main>
                <div className={styles.margin}>
                  <AssumptionsPanel
                    info={book.info}
                    assumptions={assumptions}
                    kept={fmt.hundredths(perHundred(analysis.current.pnl).kept)}
                    onChange={store.setAssumptions}
                    onReset={store.resetAssumptions}
                  />
                </div>
                <div className={styles.rest}>
                  <Details analysis={settled ?? analysis} restockDays={settledAssumptions.restockDays} onOpenProduct={setProductKey} />
                </div>
              </div>
              <MethodNotes />
            </>
          )}
          <p className="visually-hidden" role="status">
            {notice}
          </p>
        </div>

        {dragging && <div className={styles.dropHint}>{t.import.dropOverlay}</div>}
        {product && analysis && (
          <ProductDetail product={product} range={analysis.current.range} period={analysis.period} assumptions={assumptions} engine={engine} onClose={() => setProductKey(null)} />
        )}
        {importing && (
          <Suspense fallback={null}>
            <ImportDialog
              engine={engine}
              currency={currency}
              dropped={dropped}
              kept={book?.kept ?? false}
              onKeep={store.setKept}
              onImported={store.openImported}
              onClose={() => setImporting(false)}
            />
          </Suspense>
        )}
      </div>
      {settled && book && <Report analysis={settled} assumptions={settledAssumptions} info={book.info} fileName={book.fileName} />}
    </>
  );
}
