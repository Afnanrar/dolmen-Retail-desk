import React, { useEffect, useRef } from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useNavigation, useRouter } from 'expo-router';
import { CheckCircle2, Home, Plus } from 'lucide-react-native';
import { AdaptiveBaShell } from '@/components/AdaptiveBaShell';
import { StatusPill } from '@/components/StatusPill';
import { useRegistrationDraft } from '@/context/RegistrationDraftContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { formatKarachiDateTime, formatPkr } from '@/lib/format';
import {
  buildBaStackResetState,
  type StackNavigationStateLike,
} from '@/lib/registration-flow';
import { colors, radius } from '@/theme/tokens';

export default function RegistrationSuccessScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { savedRecord, startNewRegistration } = useRegistrationDraft();
  const layout = useResponsiveLayout();
  const exitingRef = useRef(false);

  function resetBaStackTo(target: 'index' | 'register') {
    const resetState = buildBaStackResetState(
      navigation.getState() as unknown as StackNavigationStateLike,
      target
    );
    if (resetState) {
      navigation.reset(resetState as never);
    } else if (target === 'index') {
      router.dismissTo('/(ba)');
    } else {
      router.replace('/(ba)/register');
    }
  }

  useEffect(() => {
    if (!savedRecord && !exitingRef.current) {
      router.replace('/(ba)');
      return;
    }

    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      exitingRef.current = true;
      startNewRegistration();
      resetBaStackTo('index');
      return true;
    });

    return () => {
      sub.remove();
    };
  }, [savedRecord, router, navigation, startNewRegistration]);

  // If the native stack pops this screen directly (e.g. system back gesture),
  // guarantee savedRecord and idempotencyKey are reset cleanly on unmount.
  useEffect(() => {
    return () => {
      if (!exitingRef.current) {
        startNewRegistration();
      }
    };
  }, [startNewRegistration]);

  if (!savedRecord) {
    return null;
  }

  function handleNextCustomer() {
    exitingRef.current = true;
    startNewRegistration();
    resetBaStackTo('register');
  }

  function handleBackToDashboard() {
    exitingRef.current = true;
    startNewRegistration();
    resetBaStackTo('index');
  }

  const rows: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: 'Reference', value: savedRecord.registrationRef },
    { label: 'Customer', value: savedRecord.customerName },
    { label: 'CNIC', value: savedRecord.cnicMasked, mono: true },
    { label: 'Coupon no.', value: savedRecord.couponNo },
    { label: 'Invoice(s)', value: savedRecord.invoices.join(', ') },
    { label: 'Shopping worth', value: formatPkr(savedRecord.shoppingWorthPkr) },
    {
      label: 'Recorded at',
      value: formatKarachiDateTime(savedRecord.submittedAt),
    },
  ];

  return (
    <AdaptiveBaShell activeTab="register" showNav={false}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: layout.horizontalPadding },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroWrap}>
          <View style={styles.iconCircle}>
            <CheckCircle2 size={36} color={colors.teal} strokeWidth={2.2} />
          </View>
          <StatusPill label="Submitted" />
          <Text style={styles.title}>Registration saved</Text>
          <Text style={styles.subtitle}>
            Confirmed and stored on the Retail Desk server. Sensitive customer
            inputs have been cleared from this device.
          </Text>
        </View>

        <View style={styles.summaryCard}>
          {rows.map((row, idx) => (
            <View
              key={row.label}
              style={[
                styles.row,
                idx === rows.length - 1 && styles.rowLast,
              ]}
            >
              <Text style={styles.label}>{row.label}</Text>
              <Text style={[styles.value, row.mono && styles.mono]}>
                {row.value}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.actions}>
          <Pressable
            onPress={handleNextCustomer}
            style={({ pressed }) => [
              styles.primaryBtn,
              pressed && styles.primaryBtnPressed,
            ]}
            accessibilityRole="button"
          >
            <Plus size={18} color={colors.white} strokeWidth={2.4} />
            <Text style={styles.primaryBtnText}>Register next customer</Text>
          </Pressable>

          <Pressable
            onPress={handleBackToDashboard}
            style={({ pressed }) => [
              styles.secondaryBtn,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
          >
            <Home size={16} color={colors.ink} />
            <Text style={styles.secondaryBtnText}>Back to dashboard</Text>
          </Pressable>
        </View>
      </ScrollView>
    </AdaptiveBaShell>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 28,
    paddingBottom: 34,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  heroWrap: {
    alignItems: 'center',
    gap: 10,
    marginBottom: 22,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.mint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    color: colors.muted,
    textAlign: 'center',
    lineHeight: 19,
    maxWidth: 420,
  },
  summaryCard: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    padding: 18,
    marginBottom: 20,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineCard,
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  label: {
    fontSize: 13,
    color: colors.muted,
  },
  value: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.ink,
    textAlign: 'right',
    flex: 1,
  },
  mono: {
    fontFamily: 'monospace',
    letterSpacing: 0.4,
  },
  actions: {
    gap: 10,
  },
  primaryBtn: {
    minHeight: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.teal,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnPressed: {
    backgroundColor: colors.tealPressed,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.white,
  },
  secondaryBtn: {
    minHeight: 50,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  pressed: {
    opacity: 0.8,
  },
});
