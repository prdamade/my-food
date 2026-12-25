import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View, type RefreshControlProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { space, useColors } from './ui';

export function Screen({ children, footer, refresh, center }: {
  children: ReactNode; footer?: ReactNode; refresh?: React.ReactElement<RefreshControlProps>; center?: boolean;
}) {
  const c = useColors();
  const inset = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        refreshControl={refresh} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: space[4], paddingTop: inset.top + space[3], paddingBottom: footer ? space[4] : inset.bottom + space[5],
          gap: space[4], flexGrow: 1, justifyContent: center ? 'center' : undefined,
          width: '100%', maxWidth: 560, alignSelf: 'center',
        }}
      >
        {children}
      </ScrollView>
      {footer ? (
        <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: inset.bottom + space[3], borderTopWidth: 1, borderColor: c.border, backgroundColor: c.surface, gap: space[2] }}>
          {footer}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
