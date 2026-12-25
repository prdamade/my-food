import { useState } from 'react';
import { View } from 'react-native';

import { Screen } from '@/components/Screen';
import { Button, Field, Text } from '@/components/ui';
import { checkConfig } from '@/lib/server';
import { useSession } from '@/lib/session';

export default function Connect() {
  const { connect } = useSession();
  const [url, setUrl] = useState('');
  const [key, setKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const config = checkConfig(url, key);
    if (typeof config === 'string') return setError(config);
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`${config.url}/auth/v1/settings`, { headers: { apikey: config.key } });
      if (!res.ok) return setError('Supabase did not accept these. Check the URL and the publishable key.');
      await connect(config);
    } catch {
      setError('Could not reach that address. Check the URL and your connection.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen center>
      <View style={{ gap: 8 }}>
        <Text size="xl" accessibilityRole="header">Connect your database</Text>
        <Text color="text-muted">Your diary lives in your own Supabase project. You do this once on this iPhone.</Text>
      </View>
      <Field label="Project URL" value={url} onChangeText={setUrl} placeholder="https://yourproject.supabase.co" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
      <Field label="Publishable key" value={key} onChangeText={setKey} autoCapitalize="none" autoCorrect={false} error={error} hint="In Supabase: Project Settings, then API Keys." />
      <Button label="Connect" onPress={submit} loading={busy} />
    </Screen>
  );
}
