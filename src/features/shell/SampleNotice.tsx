import { useEffect } from 'react';
import type { SampleUpdate } from '../../app/useStore';
import { useI18n } from '../../i18n/I18n';
import { Icon } from '../../ui/Icon';
import styles from './SampleNotice.module.css';

const SHOWN_FOR_MS = 7_000;

interface SampleNoticeProps {
  update: SampleUpdate;
  onShow: () => void;
  onDismiss: () => void;
}

/** Says why the figures just moved, or asks first when the visitor has moved figures of their own. */
export function SampleNotice({ update, onShow, onDismiss }: SampleNoticeProps) {
  const { t } = useI18n();
  useEffect(() => {
    if (update !== 'shown') return;
    const timer = setTimeout(onDismiss, SHOWN_FOR_MS);
    return () => clearTimeout(timer);
  }, [update, onDismiss]);
  return (
    <div className={styles.notice} role="status">
      <p>{update === 'shown' ? t.source.updated : t.source.updateOffered}</p>
      {update === 'offered' && (
        <button type="button" className="button" onClick={onShow}>
          {t.source.showUpdate}
        </button>
      )}
      <button type="button" className="icon-button" onClick={onDismiss} aria-label={t.source.dismiss}>
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}
