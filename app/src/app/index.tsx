import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { Camera, ChevronRight, Settings, Utensils } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';

import { Screen } from '@/components/Screen';
import { Button, Card, IconButton, MacroBars, Notice, Plate, space, styles, Text, useColors } from '@/components/ui';
import { effectiveStatus, loadDay, type Day, type Meal } from '@/lib/diary';
import { sum } from '@/lib/nutrition';
import { useAccount } from '@/lib/session';

export default function Today() {
  const c = useColors();
  const { db, user } = useAccount();
  const [day, setDay] = useState<Day | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const cacheKey = `day.${user?.id}`;

  const load = useCallback(async () => {
    if (!db) return;
    try {
      const next = await loadDay(db);
      setDay(next);
      setFailed(false);
      await AsyncStorage.setItem(cacheKey, JSON.stringify(next));
    } catch {
      setFailed(true);
      const saved = await AsyncStorage.getItem(cacheKey);
      if (saved) setDay((d) => d ?? JSON.parse(saved));
    }
  }, [db, cacheKey]);

  // The focus effect does not run when the sign-in redirect lands here, so load on mount as well.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- state only changes after the network replies
  useEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const waiting = day?.meals.some((m) => effectiveStatus(m) === 'analysing') ?? false;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(load, 4000);
    return () => clearInterval(timer);
  }, [waiting, load]);

  const eaten = sum(day?.meals.filter((m) => m.status === 'saved') ?? []);
  const title = (day ? new Date(`${day.date}T12:00:00`) : new Date()).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <Screen
      refresh={<RefreshControl refreshing={refreshing} tintColor={c.accent} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      footer={<Button label="Photograph a meal" icon={<Camera color={c['on-accent']} size={22} />} onPress={() => router.push('/camera')} />}
    >
      <View style={styles.between}>
        <Text size="lg" accessibilityRole="header">{title}</Text>
        <IconButton label="Settings" onPress={() => router.push('/settings')}><Settings color={c.text} size={24} /></IconButton>
      </View>

      {failed ? (
        <Notice tone="warning" action={<Button kind="secondary" label="Try again" onPress={load} />}>
          {day ? 'Could not refresh. This is the last saved copy.' : 'Could not load your day. Check your connection.'}
        </Notice>
      ) : null}

      {day ? (
        <>
          <View style={{ alignItems: 'center' }}><Plate eaten={eaten.calories} target={day.target.calories} /></View>
          <Card><MacroBars value={eaten} target={day.target} /></Card>
          {!day.hasTarget ? (
            <Notice action={<Button kind="secondary" label="Set my targets" onPress={() => router.push('/settings')} />}>
              This uses a starting target of 2,000 calories. Set your own.
            </Notice>
          ) : null}
          <Text size="lg" accessibilityRole="header">Meals</Text>
          {day.meals.length ? (
            <Card style={{ padding: 0, overflow: 'hidden' }}>
              {day.meals.map((m, i) => <MealRow key={m.id} meal={m} first={i === 0} />)}
            </Card>
          ) : (
            <Text color="text-muted">Nothing logged yet. Photograph your next meal to start the day.</Text>
          )}
        </>
      ) : failed ? null : (
        <View accessibilityLabel="Loading your day" style={{ gap: space[4], alignItems: 'center' }}>
          <View style={{ width: 232, height: 232, borderRadius: 116, backgroundColor: c.sunken }} />
          <View style={{ width: '100%', height: 150, borderRadius: 22, backgroundColor: c.sunken }} />
        </View>
      )}
    </Screen>
  );
}

function MealRow({ meal, first }: { meal: Meal; first: boolean }) {
  const c = useColors();
  const { db } = useAccount();
  const [photo, setPhoto] = useState<string | null>(null);
  const status = effectiveStatus(meal);

  useEffect(() => {
    let live = true;
    if (db && meal.photo_path) {
      db.storage.from('photos').createSignedUrl(meal.photo_path, 3600).then(({ data }) => live && setPhoto(data?.signedUrl ?? null));
    }
    return () => { live = false; };
  }, [db, meal.photo_path]);

  const time = new Date(meal.eaten_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const line = { analysing: 'Reading your photo', draft: 'Check and save', failed: 'Scan did not finish', saved: time }[status];
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={`${meal.name}, ${status === 'saved' ? `${meal.calories} calories, ` : ''}${line}`}
      onPress={() => router.push(`/meal/${meal.id}`)}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderTopWidth: first ? 0 : 1, borderColor: c.border,
        backgroundColor: pressed ? c.sunken : c.surface,
      })}
    >
      <View style={{ width: 56, height: 56, borderRadius: 14, backgroundColor: c.sunken, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        {photo ? <Image source={{ uri: photo, cacheKey: meal.photo_path ?? undefined }} style={{ width: 56, height: 56 }} contentFit="cover" /> : <Utensils color={c['text-muted']} size={22} />}
      </View>
      <View style={{ flex: 1 }}>
        <Text strong numberOfLines={1}>{meal.name}</Text>
        <Text size="sm" color={status === 'draft' ? 'warning' : status === 'failed' ? 'danger' : 'text-muted'}>{line}</Text>
      </View>
      {status === 'saved' ? <Text number strong>{meal.calories.toLocaleString()}</Text> : null}
      <ChevronRight color={c['text-muted']} size={20} />
    </Pressable>
  );
}
