import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '@/theme/tokens';

type PillTone = 'teal' | 'amber' | 'muted' | 'danger';

interface StatusPillProps {
  label: string;
  tone?: PillTone;
  showDot?: boolean;
}

const TONE_MAP: Record<PillTone, { bg: string; fg: string }> = {
  teal: { bg: colors.mint, fg: colors.teal },
  amber: { bg: colors.amberBg, fg: colors.amber },
  muted: { bg: colors.pillMutedBg, fg: colors.muted },
  danger: { bg: colors.dangerBg, fg: colors.danger },
};

export function StatusPill({
  label,
  tone = 'teal',
  showDot = true,
}: StatusPillProps) {
  const palette = TONE_MAP[tone];
  return (
    <View style={[styles.pill, { backgroundColor: palette.bg }]}>
      {showDot ? (
        <View style={[styles.dot, { backgroundColor: palette.fg }]} />
      ) : null}
      <Text style={[styles.label, { color: palette.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 99,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
  },
});
