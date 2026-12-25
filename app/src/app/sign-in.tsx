import { useState } from 'react';
import { View } from 'react-native';

import { Screen } from '@/components/Screen';
import { Button, Field, Notice, Text } from '@/components/ui';
import { useSession } from '@/lib/session';

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'That email and password do not match.',
  email_not_confirmed: 'Open the link in your confirmation email first, then sign in.',
  user_already_exists: 'That email already has an account. Sign in instead.',
  weak_password: 'Choose a longer password.',
  signup_disabled: 'New accounts are turned off in your Supabase project.',
  over_email_send_rate_limit: 'Too many emails sent. Wait an hour, then try again.',
};

export default function SignIn() {
  const { client, disconnect } = useSession();
  const [creating, setCreating] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!client) return;
    setNote(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter your email address.');
    if (password.length < 8) return setError('The password needs at least 8 characters.');
    setError(null);
    setBusy(true);
    const input = { email: email.trim(), password };
    const { data, error: failed } = creating ? await client.auth.signUp(input) : await client.auth.signInWithPassword(input);
    setBusy(false);
    if (failed) return setError(MESSAGES[failed.code ?? ''] ?? 'Could not reach your database. Check your connection and try again.');
    if (!data.session) {
      setCreating(false);
      setNote('Account created. Open the link in your email, then sign in here.');
    }
  }

  return (
    <Screen center>
      <View style={{ gap: 8 }}>
        <Text size="xl" accessibilityRole="header">{creating ? 'Create your account' : 'Sign in'}</Text>
        <Text color="text-muted">Know what is left today, and what to eat next.</Text>
      </View>
      {note ? <Notice tone="success">{note}</Notice> : null}
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" textContentType="username" keyboardType="email-address" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" textContentType={creating ? 'newPassword' : 'password'} error={error} onSubmitEditing={submit} />
      <Button label={creating ? 'Create account' : 'Sign in'} onPress={submit} loading={busy} />
      <Button kind="text" label={creating ? 'I already have an account' : 'Create an account'} onPress={() => { setCreating(!creating); setError(null); }} />
      <Button kind="text" label="Use a different database" onPress={disconnect} />
    </Screen>
  );
}
