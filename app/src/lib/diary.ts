import type { SupabaseClient } from '@supabase/supabase-js';
import * as Crypto from 'expo-crypto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { DEFAULT_TARGET, localDate, sum, type Item, type Macros } from './nutrition';

export type Meal = Macros & {
  id: string;
  name: string;
  eaten_at: string;
  local_date: string;
  status: 'analysing' | 'draft' | 'saved' | 'failed';
  servings: number;
  photo_path: string | null;
  is_estimate: boolean;
  error_code: string | null;
  updated_at: string;
};
export type Day = { date: string; target: Macros; hasTarget: boolean; meals: Meal[] };

const MEAL = 'id,name,eaten_at,local_date,status,servings,photo_path,is_estimate,error_code,updated_at,calories,protein_g,carbs_g,fat_g';
const ITEM = 'id,name,amount,unit,confidence,calories,protein_g,carbs_g,fat_g';
const STUCK_MS = 3 * 60_000;

/** A scan can be cut off when the app closes. After three minutes it counts as failed. */
export function effectiveStatus(m: Pick<Meal, 'status' | 'updated_at'>, now = Date.now()): Meal['status'] {
  return m.status === 'analysing' && now - Date.parse(m.updated_at) > STUCK_MS ? 'failed' : m.status;
}

export async function loadDay(db: SupabaseClient, date = localDate()): Promise<Day> {
  const [target, meals] = await Promise.all([
    db.from('targets').select('calories,protein_g,carbs_g,fat_g').lte('starts_on', date).order('starts_on', { ascending: false }).limit(1),
    db.from('meals').select(MEAL).eq('local_date', date).order('eaten_at', { ascending: false }),
  ]);
  if (target.error) throw target.error;
  if (meals.error) throw meals.error;
  return { date, target: target.data[0] ?? DEFAULT_TARGET, hasTarget: target.data.length > 0, meals: meals.data as Meal[] };
}

export async function loadMeal(db: SupabaseClient, id: string): Promise<{ meal: Meal; items: Item[] } | null> {
  const [meal, items] = await Promise.all([
    db.from('meals').select(MEAL).eq('id', id).limit(1),
    db.from('meal_items').select(ITEM).eq('meal_id', id).order('created_at').order('id'),
  ]);
  if (meal.error) throw meal.error;
  if (items.error) throw items.error;
  return meal.data[0] ? { meal: meal.data[0] as Meal, items: items.data as Item[] } : null;
}

/** Shrinks the photo and re-encodes it, which also removes the location stored inside it. */
async function prepare(uri: string): Promise<Uint8Array<ArrayBuffer>> {
  const context = ImageManipulator.manipulate(uri);
  const first = await context.renderAsync();
  const scale = Math.min(1, 1000 / Math.max(first.width, first.height));
  const size = { width: Math.round(first.width * scale), height: Math.round(first.height * scale) };
  const image = await context.resize(size).renderAsync();
  const { base64 } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  if (!base64) throw new Error('photo_unreadable');
  const raw = atob(base64.replace(/^data:[^,]*,/, ''));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/** Uploads the photo and creates the meal. The scan itself starts on the meal screen. */
export async function createPhotoMeal(db: SupabaseClient, userId: string, uri: string): Promise<string> {
  const id = Crypto.randomUUID();
  const path = `${userId}/${id}.jpg`;
  const up = await db.storage.from('photos').upload(path, await prepare(uri), { contentType: 'image/jpeg' });
  if (up.error) throw up.error;
  const now = new Date();
  const { error } = await db.from('meals').insert({
    id, user_id: userId, eaten_at: now.toISOString(), local_date: localDate(now),
    name: 'New meal', source: 'photo', status: 'analysing', photo_path: path,
  });
  if (error) {
    await db.storage.from('photos').remove([path]);
    throw error;
  }
  return id;
}

/** Returns null when the scan worked, or an error code. */
export async function analyse(db: SupabaseClient, mealId: string): Promise<string | null> {
  const { data, error } = await db.functions.invoke('analyze-meal', {
    body: { meal_id: mealId, request_id: Crypto.randomUUID() },
  });
  if (!error) return data?.error ?? null;
  const response = (error as { context?: unknown }).context;
  if (response instanceof Response) {
    const body = await response.json().catch(() => null);
    return typeof body?.error === 'string' ? body.error : 'server_error';
  }
  return 'offline';
}

export async function restart(db: SupabaseClient, mealId: string): Promise<void> {
  const { error } = await db.from('meals').update({ status: 'analysing', error_code: null }).eq('id', mealId);
  if (error) throw error;
}

export async function saveMeal(db: SupabaseClient, userId: string, meal: Meal, items: Item[], removed: string[]): Promise<void> {
  if (items.length) {
    const rows = items.map((i) => ({ ...i, meal_id: meal.id, user_id: userId }));
    const { error } = await db.from('meal_items').upsert(rows);
    if (error) throw error;
  }
  if (removed.length) {
    const { error } = await db.from('meal_items').delete().in('id', removed);
    if (error) throw error;
  }
  const { error } = await db
    .from('meals')
    .update({ name: meal.name.trim() || 'Meal', servings: meal.servings, status: 'saved', error_code: null, ...sum(items, meal.servings) })
    .eq('id', meal.id);
  if (error) throw error;
}

export async function deleteMeal(db: SupabaseClient, meal: Pick<Meal, 'id' | 'photo_path'>): Promise<void> {
  const { error } = await db.from('meals').delete().eq('id', meal.id);
  if (error) throw error;
  if (meal.photo_path) await db.storage.from('photos').remove([meal.photo_path]);
}

export async function saveTarget(db: SupabaseClient, userId: string, t: Macros): Promise<void> {
  const { error } = await db
    .from('targets')
    .upsert({ user_id: userId, starts_on: localDate(), is_custom: true, ...t }, { onConflict: 'user_id,starts_on' });
  if (error) throw error;
}

export const SCAN_ERRORS: Record<string, string> = {
  offline: 'No connection. Your photo is saved, so you can try again when you are back online.',
  not_food: 'No food found in this photo. Try again, or add the items yourself.',
  daily_cap: 'Today’s AI spending limit is reached. Add the items yourself, or try again tomorrow.',
  refused: 'The AI declined to read this photo. Add the items yourself.',
  no_consent: 'Photo scanning is off. Turn it on in Settings.',
  not_set_up: 'The Claude key is missing or was rejected. Check it in your Supabase project.',
  no_credit: 'Your Claude account is out of credit. Add some in the Claude Console.',
  busy: 'The AI service is busy. Wait a minute, then try again.',
};
export const scanError = (code: string | null) => SCAN_ERRORS[code ?? ''] ?? 'The scan did not finish. Your photo is safe. Try again.';
