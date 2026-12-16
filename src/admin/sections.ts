import type { SampleContent } from '../sample/content';
import type { Desk } from './useDesk';

/** What every list of the dashboard gets. */
export interface SectionProps {
  desk: Desk;
  /** Saves at once and reports a problem at the foot of the page. */
  onChange: (change: (content: SampleContent) => SampleContent) => Promise<void>;
}
