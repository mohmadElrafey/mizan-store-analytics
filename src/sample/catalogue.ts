import type { SampleProduct } from './content';

/** Only what differs from an ordinary product; `defaults.ts` fills in the rest. */
type CatalogueRow = Pick<SampleProduct, 'sku' | 'en' | 'ar' | 'price' | 'cost' | 'demand' | 'coverDays'> &
  Partial<Pick<SampleProduct, 'bulk' | 'returnPercent' | 'seasonBoost'>>;

/** Forty products of an invented home and kitchen store. The notes mark the stories planted on purpose. */
export const CATALOGUE: readonly CatalogueRow[] = [
  // Sells the most and loses money: bulky, shipped free, and one in five comes back.
  { sku: 'LMP-01', en: 'Rattan floor lamp', ar: 'أباجورة أرضية راتان', price: 1290, cost: 790, demand: 30, bulk: 190, returnPercent: 21, coverDays: 41 },
  // Runs out in six days.
  { sku: 'COF-02', en: 'Copper coffee pot', ar: 'كنكة قهوة نحاس', price: 420, cost: 190, demand: 21, returnPercent: 3, coverDays: 6 },
  // Quiet, light, almost never returned, excellent margin.
  { sku: 'KIT-09', en: 'Olive wood spoon set', ar: 'طقم ملاعق خشب زيتون', price: 560, cost: 150, demand: 7, returnPercent: 1, coverDays: 64 },
  { sku: 'MIR-01', en: 'Arched wall mirror', ar: 'مراية حائط مقوسة', price: 1650, cost: 1145, demand: 4, bulk: 190, returnPercent: 14, coverDays: 52 },
  { sku: 'TRY-01', en: 'Engraved brass tray', ar: 'صينية نحاس منقوشة', price: 780, cost: 420, demand: 8, seasonBoost: 2.2, coverDays: 33 },
  { sku: 'LAN-01', en: 'Glass lantern', ar: 'فانوس زجاج', price: 480, cost: 250, demand: 7, seasonBoost: 5, coverDays: 88 },
  { sku: 'CUP-01', en: 'Coffee cups, set of 6', ar: 'طقم فناجين قهوة 6 قطع', price: 390, cost: 205, demand: 14, seasonBoost: 1.8, coverDays: 27 },
  { sku: 'MUG-01', en: 'Speckled stoneware mug', ar: 'مج ستون وير منقط', price: 185, cost: 90, demand: 16, coverDays: 38 },
  { sku: 'BWL-01', en: 'Serving bowl', ar: 'طبق تقديم غويط', price: 340, cost: 185, demand: 9, seasonBoost: 2.4, coverDays: 30 },
  { sku: 'PLT-01', en: 'Dinner plates, set of 4', ar: 'طقم أطباق مسطحة 4 قطع', price: 720, cost: 445, demand: 8, bulk: 25, returnPercent: 7, seasonBoost: 2, coverDays: 24 },
  { sku: 'GLS-01', en: 'Tea glasses, set of 6', ar: 'طقم كوبايات شاي 6 قطع', price: 260, cost: 135, demand: 12, seasonBoost: 1.9, coverDays: 45 },
  { sku: 'THR-01', en: 'Cotton throw', ar: 'كوفرتة قطن', price: 690, cost: 380, demand: 8, returnPercent: 6, coverDays: 36 },
  { sku: 'CUS-01', en: 'Linen cushion cover', ar: 'كسوة خدادية كتان', price: 240, cost: 110, demand: 13, returnPercent: 5, coverDays: 51 },
  { sku: 'RUG-01', en: 'Handwoven kilim', ar: 'كليم يدوي', price: 1480, cost: 925, demand: 4, bulk: 70, returnPercent: 9, coverDays: 70 },
  { sku: 'TWL-01', en: 'Bath towel', ar: 'فوطة حمام', price: 290, cost: 170, demand: 9, returnPercent: 3, coverDays: 29 },
  { sku: 'SHT-01', en: 'Cotton sheet set', ar: 'طقم ملايات قطن', price: 1180, cost: 745, demand: 6, returnPercent: 8, coverDays: 22 },
  { sku: 'CND-01', en: 'Amber candle', ar: 'شمعة بالعنبر', price: 210, cost: 95, demand: 9, returnPercent: 1, coverDays: 57 },
  { sku: 'DIF-01', en: 'Reed diffuser', ar: 'معطر جو بالأعواد', price: 320, cost: 150, demand: 7, returnPercent: 2, coverDays: 43 },
  { sku: 'VAS-01', en: 'Clay vase', ar: 'فازة فخار', price: 360, cost: 185, demand: 6, bulk: 20, returnPercent: 8, coverDays: 61 },
  { sku: 'BSK-01', en: 'Palm leaf basket', ar: 'سبت خوص', price: 270, cost: 130, demand: 8, bulk: 22, coverDays: 34 },
  { sku: 'BRD-01', en: 'Chopping board', ar: 'لوح تقطيع خشب', price: 310, cost: 160, demand: 7, coverDays: 48 },
  { sku: 'KNF-01', en: 'Kitchen knife', ar: 'سكينة مطبخ', price: 450, cost: 260, demand: 5, coverDays: 75 },
  { sku: 'POT-01', en: 'Cast iron pot', ar: 'حلة زهر', price: 1390, cost: 965, demand: 4, bulk: 60, returnPercent: 5, coverDays: 39 },
  { sku: 'PAN-01', en: 'Granite frying pan', ar: 'طاسة جرانيت', price: 620, cost: 410, demand: 7, returnPercent: 8, coverDays: 26 },
  { sku: 'KTL-01', en: 'Stovetop kettle', ar: 'براد شاي', price: 540, cost: 330, demand: 5, returnPercent: 5, coverDays: 58 },
  { sku: 'JAR-01', en: 'Spice jars, set of 8', ar: 'طقم برطمانات بهارات 8 قطع', price: 330, cost: 185, demand: 8, seasonBoost: 1.6, coverDays: 31 },
  { sku: 'APR-01', en: 'Canvas apron', ar: 'مريلة مطبخ', price: 250, cost: 120, demand: 4, coverDays: 92 },
  { sku: 'NAP-01', en: 'Linen napkins, set of 4', ar: 'طقم فوط سفرة كتان 4 قطع', price: 280, cost: 135, demand: 5, seasonBoost: 2, coverDays: 66 },
  { sku: 'RUN-01', en: 'Table runner', ar: 'مفرش سفرة طولي', price: 350, cost: 170, demand: 5, seasonBoost: 2.6, coverDays: 54 },
  { sku: 'CLK-01', en: 'Wooden wall clock', ar: 'ساعة حائط خشب', price: 580, cost: 355, demand: 4, returnPercent: 7, coverDays: 80 },
  { sku: 'FRM-01', en: 'Photo frame', ar: 'برواز صور', price: 190, cost: 100, demand: 6, returnPercent: 4, coverDays: 63 },
  { sku: 'SHL-01', en: 'Floating shelf', ar: 'رف حائط', price: 410, cost: 270, demand: 5, bulk: 45, returnPercent: 10, coverDays: 47 },
  { sku: 'HKS-01', en: 'Brass hooks, set of 3', ar: 'طقم علاقات نحاس 3 قطع', price: 230, cost: 105, demand: 4, returnPercent: 2, coverDays: 110 },
  { sku: 'SOP-01', en: 'Olive oil soap', ar: 'صابون زيت زيتون', price: 120, cost: 50, demand: 8, returnPercent: 1, coverDays: 35 },
  { sku: 'TRV-01', en: 'Ceramic trivet', ar: 'قاعدة حلة سيراميك', price: 160, cost: 80, demand: 4, coverDays: 97 },
  { sku: 'COA-01', en: 'Marble coasters, set of 4', ar: 'طقم كوستر رخام 4 قطع', price: 300, cost: 155, demand: 5, coverDays: 72 },
  { sku: 'BTL-01', en: 'Steel water bottle', ar: 'زجاجة مياه ستانلس', price: 340, cost: null, demand: 8, returnPercent: 4, coverDays: 28 },
  { sku: 'LNC-01', en: 'Lunch box', ar: 'لانش بوكس', price: 290, cost: null, demand: 7, returnPercent: 4, coverDays: 37 },
  { sku: 'GRD-01', en: 'Coffee grinder', ar: 'مطحنة قهوة يدوي', price: 860, cost: 575, demand: 5, returnPercent: 9, coverDays: 19 },
  { sku: 'SCL-01', en: 'Kitchen scale', ar: 'ميزان مطبخ', price: 430, cost: 305, demand: 5, returnPercent: 8, coverDays: 42 },
];
