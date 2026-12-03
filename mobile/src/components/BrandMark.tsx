import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ShoppingBag } from 'lucide-react-native';
import { getMobileConfig } from '@/config/env';
import { colors, radius } from '@/theme/tokens';

interface BrandMarkProps {
  inverted?: boolean;
  compact?: boolean;
}

export function BrandMark({
  inverted = false,
  compact = false,
}: BrandMarkProps) {
  const { brandName } = getMobileConfig();

  return (
    <View style={styles.row} accessibilityRole="header">
      <View
        style={[
          styles.mark,
          inverted && styles.markInverted,
          compact && styles.markCompact,
        ]}
      >
        <ShoppingBag
          size={compact ? 17 : 20}
          color={colors.white}
          strokeWidth={1.9}
        />
      </View>
      <Text
        style={[
          styles.text,
          { color: inverted ? colors.white : colors.ink },
          compact && styles.textCompact,
        ]}
        numberOfLines={1}
      >
        {brandName}
        <Text style={styles.dot}>.</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  mark: {
    width: 35,
    height: 35,
    borderRadius: radius.md,
    backgroundColor: colors.teal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markInverted: {
    backgroundColor: colors.navyMark,
  },
  markCompact: {
    width: 31,
    height: 31,
    borderRadius: 9,
  },
  text: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  textCompact: {
    fontSize: 16,
  },
  dot: {
    color: colors.accentDot,
  },
});
