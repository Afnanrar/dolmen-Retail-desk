import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { RefreshCw, WifiOff } from 'lucide-react-native';
import { colors } from '@/theme/tokens';

interface NetworkBannerProps {
  visible: boolean;
  onRetry?: () => void;
}

export function NetworkBanner({ visible, onRetry }: NetworkBannerProps) {
  if (!visible) return null;

  return (
    <View style={styles.banner} accessibilityRole="alert">
      <WifiOff size={15} color={colors.amber} strokeWidth={2} />
      <Text style={styles.text}>
        Network unavailable. Customer data is never saved offline — reconnect to
        submit or refresh.
      </Text>
      {onRetry ? (
        <Pressable
          onPress={onRetry}
          style={({ pressed }) => [styles.retryBtn, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Retry network check"
        >
          <RefreshCw size={13} color={colors.amber} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.amberBg,
    borderBottomWidth: 1,
    borderBottomColor: colors.amberBorder,
    paddingHorizontal: 16,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  text: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: colors.amber,
  },
  retryBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(169, 102, 29, 0.12)',
  },
  pressed: {
    opacity: 0.7,
  },
});
