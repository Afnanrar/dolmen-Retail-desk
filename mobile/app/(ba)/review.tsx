import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useNavigation, useRouter } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Lock,
  WifiOff,
} from 'lucide-react-native';
import { AdaptiveBaShell } from '@/components/AdaptiveBaShell';
import { useAuth } from '@/context/AuthContext';
import { useRegistrationDraft } from '@/context/RegistrationDraftContext';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { MobileApiError, mobileApi } from '@/lib/api';
import { formatPkr } from '@/lib/format';
import {
  buildBaStackResetState,
  getReviewScreenGuardRedirect,
  type StackNavigationStateLike,
} from '@/lib/registration-flow';
import {
  maskCnic,
  normalizeCoupon,
  parseAndNormalizeInvoices,
} from '@/lib/validation';
import { colors, radius } from '@/theme/tokens';

export default function RegistrationReviewScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { staff } = useAuth();
  const {
    draft,
    phase,
    savedRecord,
    idempotencyKey,
    setSavedRecordAndClearDraft,
  } = useRegistrationDraft();
  const { isOffline } = useNetworkStatus();
  const layout = useResponsiveLayout();

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [canRetrySameKey, setCanRetrySameKey] = useState(false);
  const submitLockRef = useRef(false);
  const navigatedToSuccessRef = useRef(false);

  function navigateToSuccessAtomically() {
    const resetState = buildBaStackResetState(
      navigation.getState() as unknown as StackNavigationStateLike,
      'success'
    );
    if (resetState) {
      navigation.reset(resetState as never);
    } else {
      if (router.canDismiss()) {
        router.dismissAll();
      }
      router.push('/(ba)/success');
    }
  }

  useEffect(() => {
    const redirectTarget = getReviewScreenGuardRedirect({
      draft,
      phase,
      savedRecord,
      hasNavigatedToSuccess: navigatedToSuccessRef.current,
    });
    if (redirectTarget === '/(ba)/register') {
      router.replace('/(ba)/register');
    } else if (redirectTarget === '/(ba)/success') {
      navigatedToSuccessRef.current = true;
      navigateToSuccessAtomically();
    }
  }, [draft, phase, savedRecord, router, navigation]);

  if (!draft) {
    return null;
  }

  const normalizedInvoices = parseAndNormalizeInvoices(draft.invoicesInput);
  const normalizedCoupon = normalizeCoupon(draft.couponNo);
  const maskedCnic = maskCnic(draft.cnic);

  async function handleConfirmSubmit() {
    if (!draft || submitLockRef.current || submitting) return;
    if (isOffline) {
      setErrorMsg(
        'Internet connection is required to verify invoice uniqueness and save this registration. Reconnect and try again.'
      );
      setCanRetrySameKey(true);
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    setErrorMsg(null);
    setCanRetrySameKey(false);

    try {
      const response = await mobileApi.submitRegistration(
        idempotencyKey,
        draft
      );
      // Authoritative persistence confirmed: mark navigation intent BEFORE clearing
      // draft so the !draft guard can never race and bounce back to /(ba)/register,
      // then atomically reset the (ba) stack to [index, success] so register.tsx
      // and review.tsx are completely unmounted and Hardware Back lands on Dashboard.
      navigatedToSuccessRef.current = true;
      setSavedRecordAndClearDraft(response.record);
      navigateToSuccessAtomically();
    } catch (err) {
      if (err instanceof MobileApiError) {
        if (err.kind === 'UNAUTHORIZED') {
          return;
        }
        setErrorMsg(err.message);
        setCanRetrySameKey(err.kind === 'NETWORK' || err.kind === 'SERVER');
      } else {
        setErrorMsg(
          'Could not complete submission. Check connection and retry safely.'
        );
        setCanRetrySameKey(true);
      }
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  }

  const summaryRows: Array<{
    label: string;
    value: string;
    mono?: boolean;
    teal?: boolean;
  }> = [
    { label: 'Customer', value: draft.customerName },
    { label: 'CNIC (masked)', value: maskedCnic, mono: true },
    { label: 'Email', value: draft.email },
    { label: 'Coupon no.', value: normalizedCoupon },
    { label: 'Invoice(s)', value: normalizedInvoices.join(', ') },
    { label: 'Shopping worth', value: formatPkr(draft.shoppingWorthPkr) },
    {
      label: 'Assigned BA',
      value: `${staff?.staffCode ?? 'BA'} · ${staff?.fullName ?? 'Staff'}`,
    },
    { label: 'Consent', value: 'Confirmed', teal: true },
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
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            disabled={submitting}
            style={({ pressed }) => [
              styles.backLink,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
          >
            <ArrowLeft size={16} color={colors.ink} />
            <Text style={styles.backText}>Edit details</Text>
          </Pressable>
          <Text style={styles.stepEyebrow}>STEP 2 OF 2</Text>
        </View>

        <View style={styles.progressTrack}>
          <View style={[styles.progressBar, styles.progressActive]} />
          <View style={[styles.progressBar, styles.progressActive]} />
        </View>

        <View style={styles.headingBlock}>
          <Text style={styles.title}>Review &amp; confirm</Text>
          <Text style={styles.subtitle}>
            Verify all details with the customer before final submission.
            Submitted registrations cannot be edited from this device.
          </Text>
        </View>

        {isOffline ? (
          <View style={styles.offlineCard}>
            <WifiOff size={16} color={colors.amber} />
            <Text style={styles.offlineText}>
              You are offline. Customer details are held in memory only and
              cannot be saved until connection is restored.
            </Text>
          </View>
        ) : null}

        {errorMsg ? (
          <View style={styles.errorCard}>
            <AlertCircle size={17} color={colors.danger} style={styles.errIcon} />
            <View style={styles.errBody}>
              <Text style={styles.errorTitle}>Submission not saved</Text>
              <Text style={styles.errorText}>{errorMsg}</Text>
              {canRetrySameKey ? (
                <Text style={styles.errorHint}>
                  Protected by idempotency key — retrying will not create a
                  duplicate record.
                </Text>
              ) : null}
            </View>
          </View>
        ) : null}

        <View style={styles.reviewCard}>
          {summaryRows.map((row, index) => (
            <View
              key={row.label}
              style={[
                styles.summaryRow,
                index === summaryRows.length - 1 && styles.summaryRowLast,
              ]}
            >
              <Text style={styles.summaryLabel}>{row.label}</Text>
              <Text
                style={[
                  styles.summaryValue,
                  row.mono && styles.monoValue,
                  row.teal && styles.tealValue,
                ]}
              >
                {row.value}
              </Text>
            </View>
          ))}

          <View style={styles.notice}>
            <Lock size={14} color={colors.noticeText} style={styles.noticeIcon} />
            <Text style={styles.noticeText}>
              Customer CNIC is transmitted over HTTPS, encrypted with
              AES-256-GCM on the server, and immediately cleared from device
              memory once saved.
            </Text>
          </View>
        </View>

        <View style={styles.actionsRow}>
          <Pressable
            onPress={() => router.back()}
            disabled={submitting}
            style={({ pressed }) => [
              styles.secondaryBtn,
              (pressed || submitting) && styles.disabledBtn,
            ]}
            accessibilityRole="button"
          >
            <Text style={styles.secondaryBtnText}>Edit details</Text>
          </Pressable>

          <Pressable
            onPress={() => void handleConfirmSubmit()}
            disabled={submitting || isOffline}
            style={({ pressed }) => [
              styles.primaryBtn,
              pressed && styles.primaryBtnPressed,
              (submitting || isOffline) && styles.disabledBtn,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Confirm and submit registration"
          >
            {submitting ? (
              <>
                <ActivityIndicator size="small" color={colors.white} />
                <Text style={styles.primaryBtnText}>Saving...</Text>
              </>
            ) : (
              <>
                <CheckCircle2 size={18} color={colors.white} />
                <Text style={styles.primaryBtnText}>
                  {canRetrySameKey ? 'Retry submission' : 'Confirm & submit'}
                </Text>
              </>
            )}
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
    paddingTop: 16,
    paddingBottom: 34,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  backLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingRight: 10,
  },
  backText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.ink,
  },
  stepEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: colors.teal,
  },
  progressTrack: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  progressBar: {
    flex: 1,
    height: 4,
    borderRadius: 99,
  },
  progressActive: {
    backgroundColor: colors.teal,
  },
  headingBlock: {
    gap: 4,
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    color: colors.muted,
    lineHeight: 19,
  },
  offlineCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: colors.amberBg,
    borderWidth: 1,
    borderColor: colors.amberBorder,
    borderRadius: radius.md,
    padding: 13,
    marginBottom: 14,
  },
  offlineText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: colors.amber,
    fontWeight: '600',
  },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radius.md,
    padding: 13,
    marginBottom: 14,
  },
  errIcon: {
    marginTop: 2,
  },
  errBody: {
    flex: 1,
    gap: 3,
  },
  errorTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.danger,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.danger,
  },
  errorHint: {
    fontSize: 11,
    color: colors.danger,
    opacity: 0.85,
    marginTop: 2,
  },
  reviewCard: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    padding: 18,
    marginBottom: 18,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineCard,
  },
  summaryRowLast: {
    borderBottomWidth: 0,
  },
  summaryLabel: {
    fontSize: 13,
    color: colors.muted,
    flexShrink: 0,
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.ink,
    textAlign: 'right',
    flex: 1,
  },
  monoValue: {
    fontFamily: 'monospace',
    letterSpacing: 0.4,
  },
  tealValue: {
    color: colors.teal,
  },
  notice: {
    marginTop: 14,
    backgroundColor: colors.noticeBg,
    borderRadius: radius.sm,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  noticeIcon: {
    marginTop: 2,
  },
  noticeText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: colors.noticeText,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  secondaryBtn: {
    minHeight: 52,
    paddingHorizontal: 18,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  primaryBtn: {
    flex: 1,
    minHeight: 52,
    paddingHorizontal: 18,
    borderRadius: radius.md,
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
  disabledBtn: {
    opacity: 0.55,
  },
  pressed: {
    opacity: 0.78,
  },
});
