import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { colors, radii, spacing } from '../../theme/tokens';
import { TravelPersona } from '../../types';
import { TravelPersonaArt } from '../TravelPersonaArt';
import { EMOJI_RE } from '../../utils/travelChat';

export function stripEmoji(text: string): string {
  return text.replace(EMOJI_RE, '').replace(/\s{2,}/g, ' ').trim();
}

export const Card: React.FC<{
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}> = ({ children, style }) => <View style={[styles.section, style]}>{children}</View>;

export const Button: React.FC<{
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}> = ({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  style,
}) => {
  const isDisabled = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.button,
        size === 'sm' ? styles.buttonSm : styles.buttonMd,
        variant === 'primary' && styles.btnPrimary,
        variant === 'secondary' && styles.btnSecondary,
        variant === 'ghost' && styles.btnGhost,
        variant === 'danger' && styles.btnDanger,
        pressed && !isDisabled ? { opacity: 0.72 } : null,
        isDisabled ? { opacity: 0.45 } : null,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'primary' ? colors.white : colors.text}
        />
      ) : (
        <Text
          style={[
            styles.btnText,
            size === 'sm' ? { fontSize: 13 } : { fontSize: 14 },
            variant === 'primary' && { color: colors.white, fontWeight: '600' },
            variant === 'secondary' && { color: colors.text, fontWeight: '600' },
            variant === 'ghost' && { color: colors.primary, fontWeight: '600' },
            variant === 'danger' && { color: colors.danger, fontWeight: '600' },
          ]}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
};

export const Badge: React.FC<{
  label: string;
  color?: string;
  bg?: string;
}> = ({ label, color = colors.textSecondary, bg = colors.surfaceElevated }) => (
  <View style={[styles.badge, { backgroundColor: bg }]}>
    <Text style={[styles.badgeText, { color }]}>{label}</Text>
  </View>
);

export const ProgressBar: React.FC<{
  value: number;
  max: number;
  color?: string;
  height?: number;
}> = ({ value, max, color = colors.primary, height = 4 }) => {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <View style={[styles.progressTrack, { height }]}>
      <View style={[styles.progressFill, { width: `${pct}%`, backgroundColor: color }]} />
    </View>
  );
};

export const SectionHeader: React.FC<{
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}> = ({ title, subtitle, right }) => (
  <View style={styles.sectionHeader}>
    <View style={{ flex: 1 }}>
      <Text style={styles.sectionTitle}>{stripEmoji(title)}</Text>
      {subtitle ? (
        <Text style={styles.sectionSubtitle} numberOfLines={1}>
          {subtitle}
        </Text>
      ) : null}
    </View>
    {right}
  </View>
);

export const Toggle: React.FC<{
  value: boolean;
  onValueChange: (next: boolean) => void;
}> = ({ value, onValueChange }) => (
  <Pressable
    onPress={() => onValueChange(!value)}
    accessibilityRole="switch"
    accessibilityState={{ checked: value }}
    style={[styles.toggleTrack, value && styles.toggleTrackOn]}
  >
    <View style={[styles.toggleThumb, value && styles.toggleThumbOn]} />
  </Pressable>
);

export const PersonaAvatar: React.FC<{
  persona: TravelPersona;
  size?: number;
  rounded?: boolean;
}> = ({ persona, size = 44, rounded = true }) => (
  <TravelPersonaArt persona={persona} size={size} rounded={rounded} />
);

const styles = StyleSheet.create({
  section: {
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
  },
  button: {
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  buttonMd: {
    paddingVertical: 11,
    paddingHorizontal: 16,
  },
  buttonSm: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  btnPrimary: {
    backgroundColor: colors.primary,
  },
  btnSecondary: {
    backgroundColor: colors.surfaceMuted,
  },
  btnGhost: {
    backgroundColor: 'transparent',
  },
  btnDanger: {
    backgroundColor: colors.dangerSoft,
  },
  btnText: {
    letterSpacing: -0.1,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.full,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  progressTrack: {
    width: '100%',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radii.full,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  sectionSubtitle: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  toggleTrack: {
    width: 44,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.surfaceMuted,
    padding: 2,
    justifyContent: 'center',
  },
  toggleTrackOn: {
    backgroundColor: colors.primary,
  },
  toggleThumb: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.white,
  },
  toggleThumbOn: {
    alignSelf: 'flex-end',
  },
});
