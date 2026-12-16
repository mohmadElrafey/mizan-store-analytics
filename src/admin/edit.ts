import type { SampleContent } from '../sample/content';
import { DEFAULT_CONTENT } from '../sample/defaults';
import { contentSchema, type Problem } from '../sample/schema';

export type ListName = 'products' | 'campaigns' | 'orders';
type Item<L extends ListName> = SampleContent[L][number];
export type NewItem<L extends ListName> = Omit<Item<L>, 'id'>;

const listOf = <L extends ListName>(content: SampleContent, list: L): readonly Item<L>[] => content[list];

/** Replaces the item with the same id, or adds it at the end. */
export function withItem<L extends ListName>(content: SampleContent, list: L, item: NewItem<L> & { id: number }): SampleContent {
  const items = listOf(content, list);
  const known = items.some(({ id }) => id === item.id);
  return { ...content, [list]: known ? items.map((other) => (other.id === item.id ? item : other)) : [...items, item] };
}

export const withoutItem = (content: SampleContent, list: ListName, id: number): SampleContent => ({
  ...content,
  [list]: listOf(content, list).filter((item) => item.id !== id),
});

export function withProductMoved(content: SampleContent, id: number, by: -1 | 1): SampleContent {
  const products = [...content.products];
  const from = products.findIndex((product) => product.id === id);
  const product = products[from];
  if (!product || from + by < 0 || from + by >= products.length) return content;
  products.splice(from, 1);
  products.splice(from + by, 0, product);
  return { ...content, products };
}

/** Original ids are never given out again: the random choices of the original year hang on them. */
export const nextId = (content: SampleContent, list: ListName): number =>
  Math.max(0, ...[...listOf(DEFAULT_CONTENT, list), ...listOf(content, list)].map(({ id }) => id)) + 1;

export const ordersWith = (content: SampleContent, product: number): number =>
  content.orders.filter(({ lines }) => lines.some((line) => line.product === product)).length;

export type LimitName = 'number' | 'whole' | 'decimals' | 'atLeast' | 'atMost' | 'shortest' | 'longest' | 'tooMany' | 'other';
export type Mistake = { problem: Problem | 'future' | 'discountTooBig' } | { limit: LimitName; value: number };

export interface Mistakes {
  /** By field, as a path inside the edited part: "sku", "lines.0.quantity". */
  fields: Record<string, Mistake>;
  /** What no field of the form can show, such as a list that is full. */
  other: Mistake | null;
}

/** Checks the whole document as it would be saved, then keeps what belongs to the part being edited. */
export function findMistakes(content: SampleContent, part: readonly (string | number)[]): Mistakes {
  const fields: Record<string, Mistake> = {};
  let other: Mistake | null = null;
  for (const issue of contentSchema.safeParse(content).error?.issues ?? []) {
    const inside = part.every((key, index) => issue.path[index] === key);
    const field = issue.path.slice(part.length).join('.');
    if (inside && field !== '') fields[field] ??= mistakeOf(issue);
    else other ??= mistakeOf(issue);
  }
  return { fields, other: Object.keys(fields).length === 0 ? other : null };
}

type Issue = NonNullable<ReturnType<typeof contentSchema.safeParse>['error']>['issues'][number];
const PROBLEM = /^[a-z]+(?:[A-Z][a-z]+)*$/;

function mistakeOf(issue: Issue): Mistake {
  // Rules with a name carry it as their message; zod's own messages are sentences.
  if (PROBLEM.test(issue.message)) return { problem: issue.message as Problem };
  if (issue.code === 'too_small') return { limit: issue.origin === 'string' ? 'shortest' : 'atLeast', value: Number(issue.minimum) };
  if (issue.code === 'too_big') return { limit: issue.origin === 'string' ? 'longest' : issue.origin === 'array' ? 'tooMany' : 'atMost', value: Number(issue.maximum) };
  if (issue.code === 'not_multiple_of') return { limit: 'decimals', value: 0 };
  if (issue.code === 'invalid_type') return { limit: issue.expected === 'int' ? 'whole' : 'number', value: 0 };
  return { limit: 'other', value: 0 };
}
