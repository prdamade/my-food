import * as Crypto from 'expo-crypto';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform, View } from 'react-native';

import { Screen } from '@/components/Screen';
import { Button, Card, Field, IconButton, MacroLine, Notice, space, Stepper, styles, Text, useColors } from '@/components/ui';
import { analyse, deleteMeal, effectiveStatus, loadMeal, restart, saveMeal, scanError, type Meal } from '@/lib/diary';
import { parseNumber, setAmount, stepFor, sum, type Item } from '@/lib/nutrition';
import { useAccount } from '@/lib/session';

const BLANK = { name: '', calories: '', protein_g: '', carbs_g: '', fat_g: '' };

export default function MealScreen() {
  const c = useColors();
  const { id, scan } = useLocalSearchParams<{ id: string; scan?: string }>();
  const { db, user } = useAccount();
  const [meal, setMeal] = useState<Meal | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [photo, setPhoto] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'missing' | 'error' | 'scanning' | 'ready'>('loading');
  const [code, setCode] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [adding, setAdding] = useState<typeof BLANK | null>(null);
  const started = useRef(false);

  const load = useCallback(async () => {
    if (!db) return;
    try {
      const found = await loadMeal(db, id);
      if (!found) return setState('missing');
      setMeal(found.meal);
      setItems(found.items);
      const status = effectiveStatus(found.meal);
      setCode(status === 'failed' ? found.meal.error_code ?? 'unknown' : null);
      setState(status === 'analysing' ? 'scanning' : 'ready');
    } catch {
      setState('error');
    }
  }, [db, id]);

  const run = useCallback(async () => {
    if (!db) return;
    const failed = await analyse(db, id);
    await load();
    // The server records most failures itself. This covers the ones that never reached it.
    if (failed) { setCode(failed); setState((s) => (s === 'scanning' ? 'ready' : s)); }
  }, [db, id, load]);

  useEffect(() => {
    if (started.current || !db) return;
    started.current = true;
    load().then(() => { if (scan) run(); });
  }, [db, load, run, scan]);

  // Opened from Today while another screen's scan is still running.
  useEffect(() => {
    if (state !== 'scanning' || scan) return;
    const timer = setInterval(load, 4000);
    return () => clearInterval(timer);
  }, [state, scan, load]);

  useEffect(() => {
    if (db && meal?.photo_path) db.storage.from('photos').createSignedUrl(meal.photo_path, 3600).then(({ data }) => setPhoto(data?.signedUrl ?? null));
  }, [db, meal?.photo_path]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const edit = (next: Item[]) => { setItems(next); };

  async function retry() {
    if (!db) return;
    setCode(null);
    setState('scanning');
    try { await restart(db, id); } catch { setCode('offline'); return setState('ready'); }
    await run();
  }

  async function save() {
    if (!db || !user || !meal) return;
    if (total.calories > 10000) return setMessage('That is over 10,000 calories. Check the amounts.');
    setSaving(true);
    setMessage(null);
    try {
      await saveMeal(db, user.id, meal, items, removed);
      if (Platform.OS === 'ios') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      close();
    } catch {
      setMessage('Could not save. Your changes are still here. Try again.');
      setSaving(false);
    }
  }

  function confirmDelete() {
    const go = async () => {
      try { await deleteMeal(db!, meal!); close(); } catch { setMessage('Could not delete this meal. Try again.'); }
    };
    if (Platform.OS === 'web') return void (globalThis.confirm('Delete this meal and its photo?') && go());
    Alert.alert('Delete this meal?', 'The meal and its photo are removed for good.', [
      { text: 'Keep', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: go },
    ]);
  }

  function addItem() {
    if (!adding) return;
    const n = { calories: parseNumber(adding.calories), protein_g: parseNumber(adding.protein_g || '0'), carbs_g: parseNumber(adding.carbs_g || '0'), fat_g: parseNumber(adding.fat_g || '0') };
    if (!adding.name.trim()) return setMessage('Give the item a name.');
    if (n.calories === null || n.protein_g === null || n.carbs_g === null || n.fat_g === null) return setMessage('Use numbers for calories, protein, carbs and fat.');
    if (n.calories > 10000 || Math.max(n.protein_g, n.carbs_g, n.fat_g) > 2000) return setMessage('Those numbers are too high for one item.');
    setMessage(null);
    edit([...items, { id: Crypto.randomUUID(), name: adding.name.trim(), amount: 1, unit: 'serving', confidence: null, calories: Math.round(n.calories), protein_g: n.protein_g, carbs_g: n.carbs_g, fat_g: n.fat_g }]);
    setAdding(null);
  }

  const total = sum(items, meal?.servings ?? 1);
  const header = (
    <View style={styles.between}>
      <IconButton label="Back" onPress={close}><ArrowLeft color={c.text} size={24} /></IconButton>
      {meal && state === 'ready' ? <IconButton label="Delete meal" onPress={confirmDelete}><Trash2 color={c.danger} size={22} /></IconButton> : null}
    </View>
  );
  const picture = photo ? <Image source={{ uri: photo, cacheKey: meal?.photo_path ?? undefined }} style={{ width: '100%', height: 220, borderRadius: 22, backgroundColor: c.sunken }} contentFit="cover" accessibilityLabel="Your meal photo" /> : null;

  if (state === 'loading' || state === 'scanning') {
    return (
      <Screen>
        {header}{picture}
        <View accessibilityLiveRegion="polite" style={{ alignItems: 'center', gap: 12, paddingVertical: 40 }}>
          <ActivityIndicator color={c.accent} />
          <Text strong>{state === 'loading' ? 'Opening the meal' : 'Reading your photo'}</Text>
          {state === 'scanning' ? <Text color="text-muted" center>You can leave this screen. The meal will be waiting on Today.</Text> : null}
        </View>
      </Screen>
    );
  }
  if (state === 'missing' || state === 'error' || !meal) {
    return (
      <Screen>
        {header}
        <Notice tone="warning" action={state === 'error' ? <Button kind="secondary" label="Try again" onPress={() => { setState('loading'); load(); }} /> : undefined}>
          {state === 'missing' ? 'This meal no longer exists.' : 'Could not open this meal. Check your connection.'}
        </Notice>
      </Screen>
    );
  }

  const unsure = items.some((i) => i.confidence === 'low');
  return (
    <Screen
      footer={
        <>
          {message ? <Text size="sm" color="danger" accessibilityRole="alert">{message}</Text> : null}
          <Button label={meal.status === 'saved' ? 'Save changes' : 'Save to today'} onPress={save} loading={saving} disabled={!items.length || !!adding} />
        </>
      }
    >
      {header}{picture}
      {code ? (
        <Notice tone="danger" action={meal.photo_path ? <Button kind="secondary" label="Scan again" onPress={retry} /> : undefined}>{scanError(code)}</Notice>
      ) : null}
      <Field label="Meal name" value={meal.name} onChangeText={(name) => setMeal({ ...meal, name })} maxLength={120} />

      <Card style={{ gap: space[3] }}>
        <View style={styles.between}>
          <Text size="xl" number>{total.calories.toLocaleString()} cal</Text>
          <Text size="sm" color="text-muted">{meal.is_estimate ? 'AI estimate' : 'Entered by you'}</Text>
        </View>
        <MacroLine value={total} />
        <View style={styles.between}>
          <Text strong>Servings</Text>
          <Stepper label="servings" value={Number(meal.servings)} step={0.5} min={0.5} onChange={(servings) => setMeal({ ...meal, servings: Math.min(100, servings) })} />
        </View>
      </Card>

      {unsure ? <Notice tone="warning">Items marked “Check this” are a rough guess.</Notice> : null}

      <Text size="lg" accessibilityRole="header">What’s in it</Text>
      {items.map((item) => (
        <Card key={item.id} style={{ gap: 10 }}>
          <View style={styles.between}>
            <View style={{ flex: 1 }}>
              <Text strong>{item.name}</Text>
              <Text size="sm" number color="text-muted">
                {item.calories} cal, P {Math.round(item.protein_g)}, C {Math.round(item.carbs_g)}, F {Math.round(item.fat_g)}
              </Text>
              {item.confidence === 'low' ? <Text size="sm" color="warning">Check this</Text> : null}
            </View>
            <IconButton label={`Remove ${item.name}`} onPress={() => { setRemoved([...removed, item.id]); edit(items.filter((i) => i.id !== item.id)); }}>
              <Trash2 color={c['text-muted']} size={20} />
            </IconButton>
          </View>
          <Stepper
            label={item.name} value={Number(item.amount)} unit={item.unit} step={stepFor(item.amount)} min={stepFor(item.amount)}
            onChange={(n) => edit(items.map((i) => (i.id === item.id ? setAmount(i, n) : i)))}
          />
        </Card>
      ))}

      {adding ? (
        <Card style={{ gap: space[3] }}>
          <Field label="Item" value={adding.name} onChangeText={(name) => setAdding({ ...adding, name })} placeholder="Olive oil, 1 tbsp" maxLength={120} autoFocus />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Field label="Calories" value={adding.calories} onChangeText={(calories) => setAdding({ ...adding, calories })} keyboardType="decimal-pad" /></View>
            <View style={{ flex: 1 }}><Field label="Protein (g)" value={adding.protein_g} onChangeText={(protein_g) => setAdding({ ...adding, protein_g })} keyboardType="decimal-pad" /></View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Field label="Carbs (g)" value={adding.carbs_g} onChangeText={(carbs_g) => setAdding({ ...adding, carbs_g })} keyboardType="decimal-pad" /></View>
            <View style={{ flex: 1 }}><Field label="Fat (g)" value={adding.fat_g} onChangeText={(fat_g) => setAdding({ ...adding, fat_g })} keyboardType="decimal-pad" /></View>
          </View>
          <Button label="Add item" onPress={addItem} />
          <Button kind="text" label="Cancel" onPress={() => { setAdding(null); setMessage(null); }} />
        </Card>
      ) : (
        <Button kind="secondary" label="Add an item" icon={<Plus color={c.accent} size={20} />} onPress={() => setAdding(BLANK)} />
      )}
    </Screen>
  );
}
