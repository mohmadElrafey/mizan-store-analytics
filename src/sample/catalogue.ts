export interface SampleProduct {
  sku: string;
  en: string;
  ar: string;
  /** Egyptian pounds. */
  price: number;
  cost: number;
  /** Relative chance of being the piece that starts an order. */
  demand: number;
  /** What the courier adds for a piece this size, on top of the normal delivery. */
  bulk?: number;
  returnRate?: number;
  /** Extra demand in the weeks around Ramadan. */
  ramadan?: number;
  /** Days the stock on the shelf should last at the current speed. */
  cover?: number;
  /** The file has no cost for it, as happens with a product added in a hurry. */
  costUnknown?: boolean;
}

/** Forty products of an invented home and kitchen store. The notes mark the stories planted on purpose. */
export const CATALOGUE: readonly SampleProduct[] = [
  // Sells the most and loses money: bulky, shipped free, and one in five comes back.
  { sku: 'LMP-01', en: 'Rattan floor lamp', ar: 'أباجورة أرضية راتان', price: 1290, cost: 790, demand: 30, bulk: 190, returnRate: 0.21, cover: 41 },
  // Runs out in six days.
  { sku: 'COF-02', en: 'Copper coffee pot', ar: 'كنكة قهوة نحاس', price: 420, cost: 190, demand: 21, returnRate: 0.03, cover: 6 },
  // Quiet, light, almost never returned, excellent margin.
  { sku: 'KIT-09', en: 'Olive wood spoon set', ar: 'طقم ملاعق خشب زيتون', price: 560, cost: 150, demand: 7, returnRate: 0.01, cover: 64 },
  { sku: 'MIR-01', en: 'Arched wall mirror', ar: 'مراية حائط مقوسة', price: 1650, cost: 1145, demand: 4, bulk: 190, returnRate: 0.14, cover: 52 },
  { sku: 'TRY-01', en: 'Engraved brass tray', ar: 'صينية نحاس منقوشة', price: 780, cost: 420, demand: 8, ramadan: 2.2, cover: 33 },
  { sku: 'LAN-01', en: 'Glass lantern', ar: 'فانوس زجاج', price: 480, cost: 250, demand: 7, ramadan: 5, cover: 88 },
  { sku: 'CUP-01', en: 'Coffee cups, set of 6', ar: 'طقم فناجين قهوة 6 قطع', price: 390, cost: 205, demand: 14, ramadan: 1.8, cover: 27 },
  { sku: 'MUG-01', en: 'Speckled stoneware mug', ar: 'مج ستون وير منقط', price: 185, cost: 90, demand: 16, cover: 38 },
  { sku: 'BWL-01', en: 'Serving bowl', ar: 'طبق تقديم غويط', price: 340, cost: 185, demand: 9, ramadan: 2.4, cover: 30 },
  { sku: 'PLT-01', en: 'Dinner plates, set of 4', ar: 'طقم أطباق مسطحة 4 قطع', price: 720, cost: 445, demand: 8, bulk: 25, returnRate: 0.07, ramadan: 2, cover: 24 },
  { sku: 'GLS-01', en: 'Tea glasses, set of 6', ar: 'طقم كوبايات شاي 6 قطع', price: 260, cost: 135, demand: 12, ramadan: 1.9, cover: 45 },
  { sku: 'THR-01', en: 'Cotton throw', ar: 'كوفرتة قطن', price: 690, cost: 380, demand: 8, returnRate: 0.06, cover: 36 },
  { sku: 'CUS-01', en: 'Linen cushion cover', ar: 'كسوة خدادية كتان', price: 240, cost: 110, demand: 13, returnRate: 0.05, cover: 51 },
  { sku: 'RUG-01', en: 'Handwoven kilim', ar: 'كليم يدوي', price: 1480, cost: 925, demand: 4, bulk: 70, returnRate: 0.09, cover: 70 },
  { sku: 'TWL-01', en: 'Bath towel', ar: 'فوطة حمام', price: 290, cost: 170, demand: 9, returnRate: 0.03, cover: 29 },
  { sku: 'SHT-01', en: 'Cotton sheet set', ar: 'طقم ملايات قطن', price: 1180, cost: 745, demand: 6, returnRate: 0.08, cover: 22 },
  { sku: 'CND-01', en: 'Amber candle', ar: 'شمعة بالعنبر', price: 210, cost: 95, demand: 9, returnRate: 0.01, cover: 57 },
  { sku: 'DIF-01', en: 'Reed diffuser', ar: 'معطر جو بالأعواد', price: 320, cost: 150, demand: 7, returnRate: 0.02, cover: 43 },
  { sku: 'VAS-01', en: 'Clay vase', ar: 'فازة فخار', price: 360, cost: 185, demand: 6, bulk: 20, returnRate: 0.08, cover: 61 },
  { sku: 'BSK-01', en: 'Palm leaf basket', ar: 'سبت خوص', price: 270, cost: 130, demand: 8, bulk: 22, cover: 34 },
  { sku: 'BRD-01', en: 'Chopping board', ar: 'لوح تقطيع خشب', price: 310, cost: 160, demand: 7, cover: 48 },
  { sku: 'KNF-01', en: 'Kitchen knife', ar: 'سكينة مطبخ', price: 450, cost: 260, demand: 5, cover: 75 },
  { sku: 'POT-01', en: 'Cast iron pot', ar: 'حلة زهر', price: 1390, cost: 965, demand: 4, bulk: 60, returnRate: 0.05, cover: 39 },
  { sku: 'PAN-01', en: 'Granite frying pan', ar: 'طاسة جرانيت', price: 620, cost: 410, demand: 7, returnRate: 0.08, cover: 26 },
  { sku: 'KTL-01', en: 'Stovetop kettle', ar: 'براد شاي', price: 540, cost: 330, demand: 5, returnRate: 0.05, cover: 58 },
  { sku: 'JAR-01', en: 'Spice jars, set of 8', ar: 'طقم برطمانات بهارات 8 قطع', price: 330, cost: 185, demand: 8, ramadan: 1.6, cover: 31 },
  { sku: 'APR-01', en: 'Canvas apron', ar: 'مريلة مطبخ', price: 250, cost: 120, demand: 4, cover: 92 },
  { sku: 'NAP-01', en: 'Linen napkins, set of 4', ar: 'طقم فوط سفرة كتان 4 قطع', price: 280, cost: 135, demand: 5, ramadan: 2, cover: 66 },
  { sku: 'RUN-01', en: 'Table runner', ar: 'مفرش سفرة طولي', price: 350, cost: 170, demand: 5, ramadan: 2.6, cover: 54 },
  { sku: 'CLK-01', en: 'Wooden wall clock', ar: 'ساعة حائط خشب', price: 580, cost: 355, demand: 4, returnRate: 0.07, cover: 80 },
  { sku: 'FRM-01', en: 'Photo frame', ar: 'برواز صور', price: 190, cost: 100, demand: 6, returnRate: 0.04, cover: 63 },
  { sku: 'SHL-01', en: 'Floating shelf', ar: 'رف حائط', price: 410, cost: 270, demand: 5, bulk: 45, returnRate: 0.1, cover: 47 },
  { sku: 'HKS-01', en: 'Brass hooks, set of 3', ar: 'طقم علاقات نحاس 3 قطع', price: 230, cost: 105, demand: 4, returnRate: 0.02, cover: 110 },
  { sku: 'SOP-01', en: 'Olive oil soap', ar: 'صابون زيت زيتون', price: 120, cost: 50, demand: 8, returnRate: 0.01, cover: 35 },
  { sku: 'TRV-01', en: 'Ceramic trivet', ar: 'قاعدة حلة سيراميك', price: 160, cost: 80, demand: 4, cover: 97 },
  { sku: 'COA-01', en: 'Marble coasters, set of 4', ar: 'طقم كوستر رخام 4 قطع', price: 300, cost: 155, demand: 5, cover: 72 },
  { sku: 'BTL-01', en: 'Steel water bottle', ar: 'زجاجة مياه ستانلس', price: 340, cost: 230, demand: 8, returnRate: 0.04, cover: 28, costUnknown: true },
  { sku: 'LNC-01', en: 'Lunch box', ar: 'لانش بوكس', price: 290, cost: 195, demand: 7, returnRate: 0.04, cover: 37, costUnknown: true },
  { sku: 'GRD-01', en: 'Coffee grinder', ar: 'مطحنة قهوة يدوي', price: 860, cost: 575, demand: 5, returnRate: 0.09, cover: 19 },
  { sku: 'SCL-01', en: 'Kitchen scale', ar: 'ميزان مطبخ', price: 430, cost: 305, demand: 5, returnRate: 0.08, cover: 42 },
];
