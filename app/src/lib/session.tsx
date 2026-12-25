import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { checkConfig, type ServerConfig } from './server';
import { secure } from './storage';

const CONFIG_KEY = 'myfood.server';

type Value = {
  ready: boolean;
  client: SupabaseClient | null;
  session: Session | null;
  connect: (config: ServerConfig) => Promise<void>;
  disconnect: () => Promise<void>;
};
const Context = createContext<Value | null>(null);

const makeClient = (c: ServerConfig) =>
  createClient(c.url, c.key, {
    auth: { storage: secure, storageKey: 'myfood.auth', autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
  });

async function savedConfig(): Promise<ServerConfig | null> {
  const raw = await secure.getItem(CONFIG_KEY);
  if (raw) return JSON.parse(raw);
  const built = checkConfig(process.env.EXPO_PUBLIC_SUPABASE_URL ?? '', process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '');
  return typeof built === 'string' ? null : built;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [client, setClient] = useState<SupabaseClient | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    savedConfig()
      .then((c) => (c ? setClient(makeClient(c)) : setReady(true)))
      .catch(() => setReady(true));
  }, []);

  useEffect(() => {
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setReady(true);
    });
    // The session can only renew itself while the app is open.
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') client.auth.startAutoRefresh();
      else client.auth.stopAutoRefresh();
    });
    return () => {
      data.subscription.unsubscribe();
      app.remove();
    };
  }, [client]);

  const connect = useCallback(async (config: ServerConfig) => {
    await secure.setItem(CONFIG_KEY, JSON.stringify(config));
    setClient(makeClient(config));
  }, []);

  const disconnect = useCallback(async () => {
    await client?.auth.signOut({ scope: 'local' });
    await secure.removeItem(CONFIG_KEY);
    setSession(null);
    setClient(null);
  }, [client]);

  return <Context value={{ ready, client, session, connect, disconnect }}>{children}</Context>;
}

export function useSession(): Value {
  const v = use(Context);
  if (!v) throw new Error('useSession needs SessionProvider');
  return v;
}

/** For screens that only show when signed in. */
export function useAccount() {
  const { client, session } = useSession();
  return { db: client, user: session?.user ?? null };
}
