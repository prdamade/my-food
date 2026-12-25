import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';

import { Screen } from '@/components/Screen';
import { Button, Card, Field, IconButton, Notice, space, styles, Text, useColors } from '@/components/ui';
import { loadDay, saveTarget } from '@/lib/diary';
import { MIN_CALORIES, parseNumber, type Macros } from '@/lib/nutrition';
import { useAccount } from '@/lib/session';

const LIMITS: Record<keyof Macros, [number, number]> = { calories: [MIN_CALORIES, 8000], protein_g: [0, 600], carbs_g: [0, 1200], fat_g: [0, 500] };
const LABELS: Record<keyof Macros, string> = { calories: 'Calories', protein_g: 'Protein (g)', carbs_g: 'Carbs (g)', fat_g: 'Fat (g)' };
const KEYS = Object.keys(LABELS) as (keyof Macros)[];

export default function SettingsScreen() {
  const c = useColors();
  const { db, user } = useAccount();
  const [form, setForm] = useState<Record<keyof Macros, string> | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof Macros, string>>>({});
  const [status, setStatus] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    loadDay(db!)
      .then(({ target: t }) => { setStatus(null); setForm({ calories: `${t.calories}`, protein_g: `${t.protein_g}`, carbs_g: `${t.carbs_g}`, fat_g: `${t.fat_g}` }); })
      .catch(() => setStatus({ tone: 'danger', text: 'Could not load your targets. Check your connection.' }));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (db) load(); }, [db]);

  async function save() {
    if (!form || !db || !user) return;
    const next = {} as Macros;
    const bad: typeof errors = {};
    for (const k of KEYS) {
      const n = parseNumber(form[k]);
      const [low, high] = LIMITS[k];
      if (n === null || n < low || n > high) bad[k] = `Between ${low.toLocaleString()} and ${high.toLocaleString()}`;
      else next[k] = Math.round(n);
    }
    setErrors(bad);
    setStatus(null);
    if (Object.keys(bad).length) return;
    setBusy(true);
    try {
      await saveTarget(db, user.id, next);
      setStatus({ tone: 'success', text: 'Targets saved.' });
    } catch {
      setStatus({ tone: 'danger', text: 'Could not save. Try again.' });
    }
    setBusy(false);
  }

  async function setConsent(on: boolean) {
    const { error } = await db!.auth.updateUser({ data: { ai_consent_at: on ? new Date().toISOString() : null } });
    if (error) setStatus({ tone: 'danger', text: 'Could not change photo scanning. Try again.' });
  }

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <IconButton label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}><ArrowLeft color={c.text} size={24} /></IconButton>
        <Text size="lg" accessibilityRole="header">Settings</Text>
      </View>
      {status ? <Notice tone={status.tone} action={form ? undefined : <Button kind="secondary" label="Try again" onPress={load} />}>{status.text}</Notice> : null}
      {form ? (
        <Card style={{ gap: space[3] }}>
          <Text size="lg">Daily targets</Text>
          {KEYS.map((k) => <Field key={k} label={LABELS[k]} value={form[k]} error={errors[k]} onChangeText={(v) => setForm({ ...form, [k]: v })} keyboardType="number-pad" />)}
          <Text size="sm" color="text-muted">1,200 calories is the lowest this app allows. Ask a doctor before eating less.</Text>
          <Button label="Save targets" onPress={save} loading={busy} />
        </Card>
      ) : null}
      <Card style={styles.between}>
        <View style={{ flex: 1, paddingRight: 12 }}>
          <Text strong>Photo scanning</Text>
          <Text size="sm" color="text-muted">Sends meal photos to Claude AI</Text>
        </View>
        <Switch accessibilityLabel="Photo scanning" value={!!user?.user_metadata?.ai_consent_at} onValueChange={setConsent} trackColor={{ true: c.accent }} />
      </Card>
      <Button kind="secondary" label="Sign out" onPress={() => db?.auth.signOut({ scope: 'local' })} />
    </Screen>
  );
}
