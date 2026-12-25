import assert from 'node:assert/strict';
import { test } from 'node:test';

import { localDate, parseNumber, setAmount, sum, type Item } from '../src/lib/nutrition.ts';
import { checkConfig } from '../src/lib/server.ts';

const rice: Item = { id: '1', name: 'Rice', amount: 200, unit: 'g', confidence: 'high', calories: 260, protein_g: 5.4, carbs_g: 56, fat_g: 0.6 };

test('halving the amount halves the nutrition', () => {
  assert.deepEqual(setAmount(rice, 100), { ...rice, amount: 100, calories: 130, protein_g: 2.7, carbs_g: 28, fat_g: 0.3 });
});
test('a zero or broken amount changes nothing', () => {
  assert.equal(setAmount(rice, 0), rice);
  assert.equal(setAmount(rice, NaN), rice);
});
test('totals multiply by servings, and accept numbers sent as text', () => {
  assert.equal(sum([rice, rice], 1.5).calories, 780);
  assert.equal(sum([{ ...rice, protein_g: '5.4' as unknown as number }]).protein_g, 5.4);
  assert.equal(sum([]).calories, 0);
});
test('late evening stays on the local date', () => {
  assert.equal(localDate(new Date(2026, 11, 24, 23, 59)), '2026-12-24');
});
test('number entry', () => {
  assert.equal(parseNumber('12,5'), 12.5);
  for (const bad of ['', '-1', '1e9', 'abc', '1.2.3']) assert.equal(parseNumber(bad), null);
});
test('secret keys are refused', () => {
  const jwt = (role: string) => `a.${btoa(JSON.stringify({ role }))}.signature-part`;
  assert.match(String(checkConfig('https://x.supabase.co', 'sb_secret_aaaaaaaaaaaaaaaaaaaa')), /secret key/);
  assert.match(String(checkConfig('https://x.supabase.co', jwt('service_role'))), /secret key/);
  assert.equal(typeof checkConfig('https://x.supabase.co/', jwt('anon')), 'object');
  assert.equal(typeof checkConfig('http://x.supabase.co', jwt('anon')), 'string');
});
