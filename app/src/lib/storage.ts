import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Keychain storage. Some iOS versions refuse long values, so they are split into parts.
const PART = 1800;
const web = Platform.OS === 'web';

async function get(key: string): Promise<string | null> {
  if (web) return globalThis.localStorage?.getItem(key) ?? null;
  const count = Number(await SecureStore.getItemAsync(`${key}.n`));
  if (!count) return null;
  let out = '';
  for (let i = 0; i < count; i++) {
    const part = await SecureStore.getItemAsync(`${key}.${i}`);
    if (part === null) return null;
    out += part;
  }
  return out;
}

async function remove(key: string): Promise<void> {
  if (web) return globalThis.localStorage?.removeItem(key);
  const count = Number(await SecureStore.getItemAsync(`${key}.n`));
  await SecureStore.deleteItemAsync(`${key}.n`);
  for (let i = 0; i < count; i++) await SecureStore.deleteItemAsync(`${key}.${i}`);
}

async function set(key: string, value: string): Promise<void> {
  if (web) return globalThis.localStorage?.setItem(key, value);
  await remove(key);
  const count = Math.max(1, Math.ceil(value.length / PART));
  for (let i = 0; i < count; i++) {
    await SecureStore.setItemAsync(`${key}.${i}`, value.slice(i * PART, (i + 1) * PART));
  }
  // Written last, so a half-finished write reads as missing, not as damaged.
  await SecureStore.setItemAsync(`${key}.n`, String(count));
}

export const secure = { getItem: get, setItem: set, removeItem: remove };
