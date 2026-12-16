import { dayFromIso, type DayRange, dayToDate, inRange } from '../domain/calendar';
import { once } from '../domain/once';
import { type Campaign, SAMPLE_YEAR, type SampleContent, type SampleProduct, type TypedOrder } from './content';
import { DEFAULT_CONTENT } from './defaults';
import { createRandom, numberFor } from './random';

const SEED = 20261130;
const day = (iso: string): number => dayFromIso(iso) ?? 0;
const YEAR: DayRange = { from: day(SAMPLE_YEAR.from), to: day(SAMPLE_YEAR.to) };
const RAMADAN_SEASON: DayRange = { from: day('2026-02-05'), to: day('2026-03-18') };
const COURIER_ZONES: readonly number[] = [52, 60, 60, 78];
const STOCK_PACE_DAYS = 28;

export interface DraftLine {
  product: SampleProduct;
  quantity: number;
  returned: boolean;
}

export interface DraftOrder {
  id: number;
  day: number;
  lines: DraftLine[];
  cancelled: boolean;
  code: string;
  discount: number;
  shippingCharged: number;
  shippingCost: number;
}

/**
 * The random number behind one decision, named after it: "20423/7/returned 0" is whether the first piece of
 * the eighth order of that day comes back. The same decision gets the same number whatever else is edited,
 * so an edit moves only the orders it is about.
 */
type Draw = (decision: string) => number;

/**
 * The original store was written with one stream of numbers, taken in turn. Generating it once more notes
 * which number each decision got; edited stores reuse them, and take new decisions from their name.
 */
const original = once(() => {
  const random = createRandom(SEED);
  const numbers = new Map<string, number>();
  const orders = generateYear(DEFAULT_CONTENT, (decision) => {
    const number = random.next();
    numbers.set(decision, number);
    return number;
  });
  return { numbers, orders };
});

/** Every sample store starts from the original one, so it can be generated before anybody knows which is wanted. */
export const prepareSample = (): void => void original();

/** Every order of the sample store: the generated ones, then those the owner typed. */
export function sampleOrders(content: SampleContent): DraftOrder[] {
  const { numbers, orders } = original();
  const generated = content === DEFAULT_CONTENT ? orders : generateYear(content, (decision) => numbers.get(decision) ?? numberFor(decision));
  return [...generated, ...typedOrders(content)];
}

function generateYear(content: SampleContent, draw: Draw): DraftOrder[] {
  const campaigns = content.campaigns.filter(({ hidden }) => !hidden).map((campaign) => ({ ...campaign, from: day(campaign.from), to: day(campaign.to) }));
  const choices = { usual: choicesFor(content, false), season: choicesFor(content, true) };
  const orders: DraftOrder[] = [];
  for (let today = YEAR.from; today <= lastDay(content); today++) {
    const campaign = campaigns.find((candidate) => inRange(today, candidate));
    const mean = content.store.ordersPerDay * busyness(today) * ((100 + (campaign?.busierPercent ?? 0)) / 100);
    const count = poisson(mean, (step) => draw(`${today}/count ${step}`));
    for (let i = 0; i < count; i++) {
      const choice = inRange(today, RAMADAN_SEASON) ? choices.season : choices.usual;
      const decide: Draw = (decision) => draw(`${today}/${i}/${decision}`);
      orders.push({ id: 10_001 + orders.length, day: today, ...generateOrder(content, campaign, choice, decide) });
    }
  }
  return orders;
}

/** The store trades until the last typed order, so one order in December never looks like a dead month. */
export const lastDay = ({ orders }: SampleContent): number => orders.reduce((last, order) => Math.max(last, day(order.day)), YEAR.to);

function busyness(today: number): number {
  const weekday = dayToDate(today).getUTCDay();
  const weekend = weekday === 4 || weekday === 5 ? 1.2 : 0.93;
  const growth = 1 + (0.16 * (today - YEAR.from)) / 365;
  return weekend * growth * (inRange(today, RAMADAN_SEASON) ? 1.75 : 1);
}

function poisson(mean: number, next: (step: number) => number): number {
  const limit = Math.exp(-mean);
  let count = 0;
  for (let product = next(0); product > limit; product *= next(count)) count++;
  return count;
}

function generateOrder(
  { store }: SampleContent,
  campaign: Pick<Campaign, 'code' | 'offPercent' | 'usePercent'> | undefined,
  choose: Choices,
  draw: Draw,
): Omit<DraftOrder, 'id' | 'day'> {
  const chance = (decision: string, percent: number): boolean => draw(decision) < percent / 100;

  const first = choose.first(draw, 'first');
  const chosen = new Set([first]);
  // People rarely add a mug to a floor lamp; small things travel together.
  for (let i = 0; chance(`more ${i}`, first.bulk > 100 ? 8 : 40) && chosen.size < 4; i++) {
    chosen.add(choose.extra(draw, `extra ${i}`) ?? first);
  }
  const lines = [...chosen].map((product, i) => ({
    product,
    quantity: product.price < 400 && chance(`quantity ${i}`, 22) ? 2 : 1,
    returned: chance(`returned ${i}`, product.returnPercent),
  }));

  const goods = goodsValue(lines);
  const welcome = { code: store.welcomeCode, offPercent: store.welcomeOffPercent, usePercent: store.welcomeUsePercent };
  const offer = campaign && chance('campaign', campaign.usePercent) ? campaign : chance('welcome', welcome.usePercent) ? welcome : null;
  const discount = offer ? Math.round(goods * (offer.offPercent / 100)) : 0;
  return {
    lines,
    cancelled: chance('cancelled', 3),
    code: offer?.code ?? '',
    discount,
    shippingCharged: goods - discount >= store.freeShippingFrom ? 0 : store.shippingCharged,
    shippingCost: (COURIER_ZONES[Math.floor(draw('zone') * COURIER_ZONES.length)] ?? 0) + Math.max(...lines.map(({ product }) => product.bulk)),
  };
}

const goodsValue = (lines: readonly DraftLine[]): number => lines.reduce((sum, { product, quantity }) => sum + product.price * quantity, 0);

interface Choices {
  first: (draw: Draw, decision: string) => SampleProduct;
  /** Null when no product is small enough to travel along. */
  extra: (draw: Draw, decision: string) => SampleProduct | null;
}

function choicesFor(content: SampleContent, season: boolean): Choices {
  const weight = (product: SampleProduct): number => (product.hidden ? 0 : product.demand * (season ? product.seasonBoost : 1));
  const first = chooser(content.products, weight);
  return {
    first: (draw, decision) => {
      const product = first(draw, decision);
      if (!product) throw new Error('The sample store has no product to sell');
      return product;
    },
    extra: chooser(content.products, (product) => (product.bulk > 50 ? 0 : weight(product))),
  };
}

/**
 * Picks a product by weight, and stays with what the original store would have picked whenever the new
 * shares allow it. Of the orders of a product whose share shrinks from 10% to 8%, four in five stay and
 * one in five moves to the products that grew. Picking afresh would give new orders to nearly everyone.
 */
function chooser(products: readonly SampleProduct[], weight: (product: SampleProduct) => number) {
  const before = shares(DEFAULT_CONTENT.products, weight);
  const originalChoice = [...before];
  const now = shares(products, weight);
  const grown = [...now].map(([id, share]) => [id, Math.max(0, share - (before.get(id) ?? 0))] as const).sort(([a], [b]) => a - b);
  const byId = new Map(products.map((product) => [product.id, product]));

  return (draw: Draw, decision: string): SampleProduct | null => {
    if (now.size === 0) return null;
    const first = pickOne(originalChoice, draw(decision));
    const share = now.get(first) ?? 0;
    const shareBefore = before.get(first) ?? 1;
    const stays = share >= shareBefore || draw(`${decision}, stays`) < share / shareBefore;
    return byId.get(stays ? first : pickOne(grown, draw(`${decision}, moves`))) ?? null;
  };
}

function shares(products: readonly SampleProduct[], weight: (product: SampleProduct) => number): Map<number, number> {
  const total = products.reduce((sum, product) => sum + weight(product), 0);
  return new Map(total > 0 ? products.map((product) => [product.id, weight(product) / total]) : []);
}

function pickOne(weights: readonly (readonly [id: number, weight: number])[], number: number): number {
  let target = number * weights.reduce((sum, [, weight]) => sum + weight, 0);
  let last = 0;
  for (const [id, weight] of weights) {
    if (weight === 0) continue;
    target -= weight;
    last = id;
    if (target < 0) break;
  }
  return last;
}

/** A hidden product is not on the site, so typed orders lose its line too, and come back when it does. */
function typedOrders({ products, orders }: SampleContent): DraftOrder[] {
  const shown = new Map(products.filter(({ hidden }) => !hidden).map((product) => [product.id, product]));
  return orders.flatMap((order: TypedOrder): DraftOrder[] => {
    const lines = order.lines.flatMap(({ product: id, quantity }) => {
      const product = shown.get(id);
      return product ? [{ product, quantity, returned: order.status === 'returned' }] : [];
    });
    if (lines.length === 0) return [];
    const { code, shippingCharged, shippingCost } = order;
    return [
      { id: 900_000 + order.id, day: day(order.day), lines, cancelled: order.status === 'cancelled', code, discount: Math.min(order.discount, goodsValue(lines)), shippingCharged, shippingCost },
    ];
  });
}

/** Sets each shelf to last the planned number of days at the speed of the last four weeks. */
export function stockAtEnd(content: SampleContent, orders: readonly DraftOrder[]): Map<number, number> {
  const recent = new Map<number, number>();
  for (const order of orders) {
    if (order.cancelled || order.day <= lastDay(content) - STOCK_PACE_DAYS) continue;
    for (const { product, quantity, returned } of order.lines) {
      if (!returned) recent.set(product.id, (recent.get(product.id) ?? 0) + quantity);
    }
  }
  return new Map(content.products.map(({ id, coverDays }) => [id, Math.round(((recent.get(id) ?? 0) / STOCK_PACE_DAYS) * coverDays)]));
}
