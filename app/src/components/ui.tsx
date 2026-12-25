import { useRef, type ComponentRef, type ReactNode } from 'react';
import {
  ActivityIndicator, Platform, Pressable, StyleSheet, Text as RNText, TextInput, useColorScheme, View,
  type TextInputProps, type TextProps, type ViewProps,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Minus, Plus } from 'lucide-react-native';

import light from '@/design/tokens.json';
import dark from '@/design/tokens.dark.json';
import type { Macros } from '@/lib/nutrition';

export type Color = keyof typeof light.color;
export type Size = keyof typeof light.type;
export const space = light.space;
export const radius = light.radius;
export function useColors(): Record<Color, string> {
  return useColorScheme() === 'dark' ? dark.color : light.color;
}

const rounded = Platform.select({ ios: 'ui-rounded', default: undefined });

export function Text({ size = 'base', color = 'text', strong, center, number, style, ...rest }: TextProps & {
  size?: Size; color?: Color; strong?: boolean; center?: boolean; number?: boolean;
}) {
  const c = useColors();
  const t = light.type[size];
  return (
    <RNText
      {...rest}
      style={[
        { fontSize: t.size, lineHeight: t.line, fontWeight: (strong ? '600' : t.weight) as '400', color: c[color] },
        center && { textAlign: 'center' },
        number && { fontFamily: rounded, fontVariant: ['tabular-nums'] },
        style,
      ]}
    />
  );
}

export function Button({ label, onPress, kind = 'primary', loading, disabled, icon }: {
  label: string; onPress: () => void; kind?: 'primary' | 'secondary' | 'text' | 'danger';
  loading?: boolean; disabled?: boolean; icon?: ReactNode;
}) {
  const c = useColors();
  const off = disabled || loading;
  const look = {
    primary: { bg: c.accent, fg: 'on-accent' },
    danger: { bg: c.danger, fg: 'on-danger' },
    secondary: { bg: c.sunken, fg: 'accent' },
    text: { bg: 'transparent', fg: 'accent' },
  }[kind] as { bg: string; fg: Color };
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off} onPress={onPress}
      style={({ pressed }) => [styles.button, { backgroundColor: look.bg, opacity: off ? 0.5 : pressed ? 0.75 : 1 }]}
    >
      {loading ? <ActivityIndicator color={c[look.fg]} /> : icon}
      <Text strong color={look.fg}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({ label, onPress, children, size = 44, tone }: {
  label: string; onPress: () => void; children: ReactNode; size?: number; tone?: Color;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}
      style={({ pressed }) => ({
        width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center',
        backgroundColor: tone ? c[tone] : 'transparent', opacity: pressed ? 0.6 : 1,
      })}
    >
      {children}
    </Pressable>
  );
}

export function Card({ style, ...rest }: ViewProps) {
  const c = useColors();
  return <View {...rest} style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }, style]} />;
}

export function Field({ label, error, hint, style, ...rest }: TextInputProps & { label: string; error?: string | null; hint?: string }) {
  const c = useColors();
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  return (
    <View style={{ gap: 6 }}>
      <Text size="sm" strong onPress={() => ref.current?.focus()}>{label}</Text>
      <TextInput
        ref={ref} accessibilityLabel={label} placeholderTextColor={c['text-muted']} {...rest}
        style={[styles.input, { color: c.text, backgroundColor: c.surface, borderColor: error ? c.danger : c['border-input'] }, style]}
      />
      {error ? <Text size="sm" color="danger" accessibilityRole="alert">{error}</Text> : hint ? <Text size="sm" color="text-muted">{hint}</Text> : null}
    </View>
  );
}

export function Notice({ tone = 'text-muted', children, action }: { tone?: Color; children: ReactNode; action?: ReactNode }) {
  const c = useColors();
  return (
    <View accessibilityRole="alert" style={[styles.notice, { backgroundColor: c.surface, borderColor: c[tone] }]}>
      <Text size="sm">{children}</Text>
      {action}
    </View>
  );
}

export function Stepper({ label, value, unit, step, min, onChange }: {
  label: string; value: number; unit?: string; step: number; min: number; onChange: (n: number) => void;
}) {
  const c = useColors();
  const change = (by: number) => onChange(Math.max(min, Math.round((value + by) * 100) / 100));
  return (
    <View style={[styles.stepper, { backgroundColor: c.sunken }]}>
      <IconButton label={`Less ${label}`} onPress={() => change(-step)}><Minus color={c.accent} size={20} /></IconButton>
      <Text number strong size="sm" style={{ minWidth: 64, textAlign: 'center' }}>{unit ? `${value} ${unit}` : `${value}`}</Text>
      <IconButton label={`More ${label}`} onPress={() => change(step)}><Plus color={c.accent} size={20} /></IconButton>
    </View>
  );
}

/** The day as a plate: the rim fills as you eat, and turns red past the target. */
export function Plate({ eaten, target }: { eaten: number; target: number }) {
  const c = useColors();
  const size = 232, stroke = 18, r = (size - stroke) / 2, around = 2 * Math.PI * r;
  const share = Math.min(1, target > 0 ? eaten / target : 0);
  const left = target - eaten;
  return (
    <View
      accessible accessibilityLabel={left >= 0 ? `${left} calories left. ${eaten} of ${target} eaten.` : `${-left} calories over. ${eaten} of ${target} eaten.`}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill={c.surface} stroke={c.sunken} strokeWidth={stroke} />
        {share > 0 && (
          <Circle
            cx={size / 2} cy={size / 2} r={r} fill="none" stroke={left < 0 ? c.danger : c.accent} strokeWidth={stroke} strokeLinecap="round"
            strokeDasharray={[around * share, around]} transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
        <Circle cx={size / 2} cy={size / 2} r={r - 24} fill="none" stroke={c.border} strokeWidth={1} />
      </Svg>
      <Text size="display" number color={left < 0 ? 'danger' : 'text'}>{Math.abs(left).toLocaleString()}</Text>
      <Text size="sm" color="text-muted">{left < 0 ? 'calories over' : 'calories left'}</Text>
    </View>
  );
}

const MACROS = [
  { key: 'protein_g', label: 'Protein', color: 'protein' },
  { key: 'carbs_g', label: 'Carbs', color: 'carbs' },
  { key: 'fat_g', label: 'Fat', color: 'fat' },
] as const;

export function MacroBars({ value, target }: { value: Macros; target: Macros }) {
  const c = useColors();
  return (
    <View style={{ gap: space[3] }}>
      {MACROS.map((m) => {
        const v = Math.round(value[m.key]), t = target[m.key];
        return (
          <View key={m.key} accessible accessibilityLabel={`${m.label}, ${v} of ${t} grams`} style={{ gap: 6 }}>
            <View style={styles.between}>
              <Text size="sm" strong>{m.label}</Text>
              <Text size="sm" number color="text-muted">{v} / {t} g</Text>
            </View>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: c.sunken, overflow: 'hidden' }}>
              <View style={{ height: 8, borderRadius: 4, width: `${Math.min(100, t > 0 ? (v / t) * 100 : 0)}%`, backgroundColor: c[m.color] }} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

export function MacroLine({ value }: { value: Macros }) {
  const c = useColors();
  return (
    <View style={[styles.between, { gap: space[2] }]}>
      {MACROS.map((m) => (
        <View key={m.key} style={[styles.macro, { backgroundColor: c.sunken, borderTopColor: c[m.color] }]}>
          <Text number strong>{Math.round(value[m.key])} g</Text>
          <Text size="xs" color="text-muted">{m.label}</Text>
        </View>
      ))}
    </View>
  );
}

export const styles = StyleSheet.create({
  button: { minHeight: 52, borderRadius: radius.pill, paddingHorizontal: 24, paddingVertical: 12, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: 16 },
  input: { minHeight: 50, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 14, fontSize: 16 },
  notice: { borderRadius: radius.md, borderWidth: 1, padding: 14, gap: 10 },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.pill, alignSelf: 'flex-start' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  macro: { flex: 1, borderRadius: radius.sm, borderTopWidth: 3, paddingVertical: 10, alignItems: 'center' },
});
