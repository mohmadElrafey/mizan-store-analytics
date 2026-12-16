import type { SampleContent } from '../sample/content';
import { DEFAULT_CONTENT } from '../sample/defaults';
import { useI18n } from '../i18n/I18n';
import { TAGS } from '../i18n/format';
import styles from './Admin.module.css';
import { useCopy } from './copy';
import type { Desk } from './useDesk';
import { type Measured, useMeasured } from './useMeasured';

const shownIn = ({ products }: SampleContent): number => products.filter(({ hidden }) => !hidden).length;

/** The same headline as the site, so the owner sees the point of the product move with every save. */
export function Overview({ desk }: { desk: Desk }) {
  const copy = useCopy();
  const { fmt, locale } = useI18n();
  const { content, isOriginal, savedAt } = desk;
  const measured = useMeasured(content);
  const original = useMeasured(isOriginal ? null : DEFAULT_CONTENT);
  const waiting = '…';

  return (
    <section className={styles.overview} aria-labelledby="overview-title">
      <h1 id="overview-title">{measured ? <Headline {...measured} /> : copy.loading}</h1>
      <p className="quiet">
        {copy.overview.note} {original && copy.overview.original(fmt.hundredths(original.kept))}
      </p>
      {desk.unreadable && (
        <p className={styles.warning} role="alert">
          {copy.overview.unreadable}
        </p>
      )}
      <dl className={styles.facts}>
        <div>
          <dt>{copy.overview.shown}</dt>
          <dd>{copy.overview.of(fmt.number(shownIn(content)), fmt.number(content.products.length))}</dd>
        </div>
        <div>
          <dt>{copy.overview.orders}</dt>
          <dd>{measured ? fmt.number(measured.info.orders) : waiting}</dd>
        </div>
        <div>
          <dt>{copy.sections.orders}</dt>
          <dd>{fmt.number(content.orders.length)}</dd>
        </div>
        <div>
          <dt>{copy.overview.range}</dt>
          <dd>{measured ? fmt.range(measured.info.range) : waiting}</dd>
        </div>
        <div>
          <dt>{copy.overview.saved}</dt>
          <dd>{savedAt === null ? copy.overview.never : new Intl.DateTimeFormat(TAGS[locale], { dateStyle: 'medium', timeStyle: 'short' }).format(savedAt)}</dd>
        </div>
      </dl>
    </section>
  );
}

function Headline({ kept }: Measured) {
  const copy = useCopy();
  const { fmt } = useI18n();
  const [before, figure, after] = kept < 0 ? copy.overview.titleLoss(fmt.hundredths(-kept)) : copy.overview.title(fmt.hundredths(kept));
  return (
    <>
      {before}
      <span className={kept < 0 ? styles.lost : styles.kept}>{figure}</span>
      {after}
    </>
  );
}
