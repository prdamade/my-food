import { CameraView, useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { Images, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '@/components/Screen';
import { Button, IconButton, Notice, space, Text, useColors } from '@/components/ui';
import { createPhotoMeal } from '@/lib/diary';
import { useAccount, useSession } from '@/lib/session';

export default function CameraScreen() {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const { client } = useSession();
  const { db, user } = useAccount();
  const [permission, ask] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const consented = !!user?.user_metadata?.ai_consent_at;
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  async function agree() {
    setBusy(true);
    const { error: failed } = await client!.auth.updateUser({ data: { ai_consent_at: new Date().toISOString() } });
    setBusy(false);
    setError(failed ? 'Could not save your choice. Check your connection.' : null);
  }

  async function upload(uri: string) {
    if (!db || !user) return;
    setPhoto(uri);
    setError(null);
    setBusy(true);
    try {
      const id = await createPhotoMeal(db, user.id, uri);
      router.replace(`/meal/${id}?scan=1`);
    } catch (e) {
      if (__DEV__) console.warn('Photo upload failed', e);
      setError('Could not upload the photo. It is still here, so you can try again.');
      setBusy(false);
    }
  }

  async function shoot() {
    setBusy(true);
    try {
      const shot = await camera.current?.takePictureAsync({ quality: 0.9 });
      if (shot) return await upload(shot.uri);
    } catch {
      setError('The camera did not take the photo. Try again.');
    }
    setBusy(false);
  }

  async function pick() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (!result.canceled) await upload(result.assets[0].uri);
  }

  if (!consented) {
    return (
      <Screen center>
        <Text size="xl" accessibilityRole="header">Before your first photo</Text>
        <Text>Your meal photos are sent to Anthropic’s Claude AI, which estimates what is on the plate.</Text>
        <Text>Anthropic keeps them for up to 30 days. Your own copy stays in your private database until you delete the meal.</Text>
        <Text color="text-muted">The numbers are estimates, not medical advice. Never rely on a photo to check for allergens.</Text>
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button label="Allow photo scanning" onPress={agree} loading={busy} />
        <Button kind="text" label="Not now" onPress={close} />
      </Screen>
    );
  }

  if (photo) {
    return (
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="contain" accessibilityLabel="Your meal photo" />
        <View style={{ flex: 1, justifyContent: 'flex-end', padding: space[4], paddingBottom: inset.bottom + space[5] }}>
          <View style={{ backgroundColor: c.surface, borderRadius: 22, padding: space[4], gap: space[3] }}>
            {error ? (
              <>
                <Text accessibilityRole="alert">{error}</Text>
                <Button label="Try again" onPress={() => upload(photo)} />
                <Button kind="text" label="Take another photo" onPress={() => { setPhoto(null); setError(null); }} />
              </>
            ) : (
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <ActivityIndicator color={c.accent} /><Text>Uploading your photo</Text>
              </View>
            )}
          </View>
        </View>
      </View>
    );
  }

  if (permission && !permission.granted) {
    return (
      <Screen center>
        <Text size="xl" accessibilityRole="header">The camera is off</Text>
        <Text color="text-muted">{permission.canAskAgain ? 'My Food needs it to photograph meals.' : 'Turn it on for My Food in the iPhone’s Settings.'}</Text>
        <Button label={permission.canAskAgain ? 'Turn on the camera' : 'Open Settings'} onPress={() => (permission.canAskAgain ? ask() : Linking.openSettings())} />
        <Button kind="secondary" label="Pick a photo" onPress={pick} />
        <Button kind="text" label="Close" onPress={close} />
      </Screen>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {permission?.granted ? <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" onCameraReady={() => setReady(true)} /> : null}
      <View style={{ flex: 1, justifyContent: 'space-between', paddingTop: inset.top + 8, paddingBottom: inset.bottom + 24, paddingHorizontal: 20 }}>
        <IconButton label="Close camera" onPress={close} tone="surface"><X color={c.text} size={22} /></IconButton>
        <View style={{ gap: 20 }}>
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <IconButton label="Pick a photo" onPress={pick} size={52} tone="surface"><Images color={c.text} size={24} /></IconButton>
            <Pressable
              accessibilityRole="button" accessibilityLabel="Take photo" disabled={!ready || busy} onPress={shoot}
              style={({ pressed }) => ({
                width: 80, height: 80, borderRadius: 40, backgroundColor: c.highlight, borderWidth: 5, borderColor: '#fff',
                opacity: !ready || busy ? 0.5 : pressed ? 0.8 : 1, alignItems: 'center', justifyContent: 'center',
              })}
            >
              {busy ? <ActivityIndicator color={c['on-highlight']} /> : null}
            </Pressable>
            <View style={{ width: 52 }} />
          </View>
        </View>
      </View>
    </View>
  );
}
