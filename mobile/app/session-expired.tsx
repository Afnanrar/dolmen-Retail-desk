import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight, ShieldAlert } from 'lucide-react-native';
import { BrandMark } from '@/components/BrandMark';
import { useAuth } from '@/context/AuthContext';
import { colors, radius } from '@/theme/tokens';

export default function SessionExpiredScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { expiredReason, acknowledgeSessionExpired } = useAuth();

  function handleReturnToLogin() {
    acknowledgeSessionExpired();
    router.replace('/login');
  }

  return (
    <View
      style={[
        styles.root,
        {
          paddingTop: Math.max(24, insets.top + 16),
          paddingBottom: Math.max(24, insets.bottom + 16),
          paddingLeft: 20 + insets.left,
          paddingRight: 20 + insets.right,
        },
      ]}
    >
      <View style={styles.card}>
        <BrandMark />

        <View style={styles.iconWrap}>
          <ShieldAlert size={34} color={colors.amber} strokeWidth={2} />
        </View>

        <Text style={styles.eyebrow}>SESSION ENDED</Text>
        <Text style={styles.title}>Please sign in again</Text>
        <Text style={styles.body}>
          {expiredReason ||
            'Your Brand Ambassador session is no longer active. This can happen after signing out, a password reset, account deactivation, or session expiry.'}
        </Text>

        <View style={styles.securityNotice}>
          <Text style={styles.securityNoticeText}>
            All local authentication tokens and unsaved customer inputs have
            been cleared from this device for customer privacy.
          </Text>
        </View>

        <Pressable
          onPress={handleReturnToLogin}
          style={({ pressed }) => [
            styles.btn,
            pressed && styles.btnPressed,
          ]}
          accessibilityRole="button"
        >
          <Text style={styles.btnText}>Sign in again</Text>
          <ArrowRight size={17} color={colors.white} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: colors.white,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 24,
    alignItems: 'center',
  },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.amberBg,
    borderWidth: 1,
    borderColor: colors.amberBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 22,
    marginBottom: 16,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.35,
    color: colors.amber,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.6,
    marginTop: 6,
    textAlign: 'center',
  },
  body: {
    fontSize: 13,
    lineHeight: 20,
    color: colors.muted,
    textAlign: 'center',
    marginTop: 10,
  },
  securityNotice: {
    marginTop: 16,
    width: '100%',
    backgroundColor: colors.noticeBg,
    borderRadius: radius.sm,
    padding: 12,
  },
  securityNoticeText: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.noticeText,
    textAlign: 'center',
  },
  btn: {
    marginTop: 20,
    width: '100%',
    minHeight: 48,
    borderRadius: radius.md,
    backgroundColor: colors.teal,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnPressed: {
    backgroundColor: colors.tealPressed,
  },
  btnText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '700',
  },
});
