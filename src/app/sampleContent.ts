import type { SampleVersion } from '../sample/content';

export const ORIGINAL: SampleVersion = { version: 0, content: null };
export const POLL_MS = 4_000;
const SLOWEST_POLL_MS = 60_000;
const ANSWER_LIMIT_MS = 10_000;
/** How long the first paint may wait for the saved store before it goes on with the original one. */
const OPENING_LIMIT_MS = 2_000;

/** What the owner of the demo saved. The request carries nothing: no body, no parameters, no cookie. */
export async function fetchSample(): Promise<SampleVersion> {
  const response = await fetch('/api/sample', { cache: 'no-cache', credentials: 'omit', signal: AbortSignal.timeout(ANSWER_LIMIT_MS) });
  if (!response.ok) throw new Error(`The sample store answered ${response.status}`);
  const answer = (await response.json()) as Partial<SampleVersion>;
  if (typeof answer.version !== 'number') throw new Error('The sample store answered something else');
  return { version: answer.version, content: answer.content ?? null };
}

/** For opening the page: the saved store if it arrives in time, the original one otherwise. */
export function sampleToOpen(read: () => Promise<SampleVersion> = fetchSample): Promise<SampleVersion> {
  const limit = new Promise<SampleVersion>((resolve) => setTimeout(resolve, OPENING_LIMIT_MS, ORIGINAL));
  return Promise.race([read().catch(() => ORIGINAL), limit]);
}

/** Asks again every few seconds while the page is in view, less often while the server does not answer. */
export function watchSample(onAnswer: (answer: SampleVersion) => void, read: () => Promise<SampleVersion> = fetchSample): () => void {
  let stopped = false;
  let asking = false;
  let wait = POLL_MS;
  let timer: ReturnType<typeof setTimeout>;

  const ask = async (): Promise<void> => {
    clearTimeout(timer);
    if (asking || document.visibilityState === 'hidden') return;
    asking = true;
    const answer = await read().catch(() => null);
    asking = false;
    if (stopped) return;
    wait = answer ? POLL_MS : Math.min(wait * 2, SLOWEST_POLL_MS);
    timer = setTimeout(() => void ask(), wait);
    if (answer) onAnswer(answer);
  };
  const onVisibility = (): void => void ask();

  timer = setTimeout(() => void ask(), wait);
  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
