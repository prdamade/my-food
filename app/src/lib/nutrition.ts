// Pure functions only, so they can be tested without a phone.

export type Macros = { calories: number; protein_g: number; carbs_g: number; fat_g: number };
export type Item = Macros & {
  id: string;
  name: string;
  amount: number;
  unit: string;
  confidence: 'low' | 'medium' | 'high' | null;
};

export const DEFAULT_TARGET: Macros = { calories: 2000, protein_g: 120, carbs_g: 220, fat_g: 70 };
export const MIN_CALORIES = 1200;

const round1 = (n: number) => Math.round(n * 10) / 10;

export function sum(rows: Macros[], servings = 1): Macros {
  const t = rows.reduce(
    (a, r) => ({
      calories: a.calories + Number(r.calories),
      protein_g: a.protein_g + Number(r.protein_g),
      carbs_g: a.carbs_g + Number(r.carbs_g),
      fat_g: a.fat_g + Number(r.fat_g),
    }),
    { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
  );
  return {
    calories: Math.round(t.calories * servings),
    protein_g: round1(t.protein_g * servings),
    carbs_g: round1(t.carbs_g * servings),
    fat_g: round1(t.fat_g * servings),
  };
}

/** Changing how much was eaten changes its nutrition by the same share. */
export function setAmount(item: Item, amount: number): Item {
  if (!(amount > 0) || !(item.amount > 0)) return item;
  const f = amount / item.amount;
  return {
    ...item,
    amount: Math.round(amount * 100) / 100,
    calories: Math.round(item.calories * f),
    protein_g: round1(item.protein_g * f),
    carbs_g: round1(item.carbs_g * f),
    fat_g: round1(item.fat_g * f),
  };
}

/** A sensible plus/minus step: grams move by 10, pieces by a half. */
export const stepFor = (amount: number) => (amount >= 100 ? 10 : amount >= 20 ? 5 : 0.5);

/** The date on the phone's own calendar, not the UTC date. */
export function localDate(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Accepts "12,5" as well as "12.5". Returns null when it is not a number of zero or more. */
export function parseNumber(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}
