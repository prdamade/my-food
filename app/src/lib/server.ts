export type ServerConfig = { url: string; key: string };

/** Returns a clean config, or a message that says what to fix. */
export function checkConfig(url: string, key: string): ServerConfig | string {
  const u = url.trim().replace(/\/+$/, '');
  const k = key.trim();
  const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(u);
  if (!local && !/^https:\/\/[a-z0-9.-]+$/i.test(u)) return 'Enter the project URL, starting with https://';
  if (k.startsWith('sb_secret_') || roleOf(k) === 'service_role') {
    return 'That is the secret key. Use the publishable key. The secret key must never be on a phone.';
  }
  if (k.length < 20) return 'Enter the publishable key from your Supabase project.';
  return { url: u, key: k };
}

/** Older Supabase keys are tokens that name their own role. */
function roleOf(key: string): string | null {
  try {
    const body = key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(body)).role ?? null;
  } catch {
    return null;
  }
}
