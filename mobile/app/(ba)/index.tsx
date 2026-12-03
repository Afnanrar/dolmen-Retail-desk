import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  AlertCircle,
  ChevronRight,
  MapPin,
  Plus,
  RefreshCw,
} from 'lucide-react-native';
import { AdaptiveBaShell } from '@/components/AdaptiveBaShell';
import { StatusPill } from '@/components/StatusPill';
import { useAuth } from '@/context/AuthContext';
import { useRegistrationDraft } from '@/context/RegistrationDraftContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { MobileApiError, mobileApi } from '@/lib/api';
import {
  formatKarachiTime,
  formatKarachiWeekdayDate,
  formatPkr,
} from '@/lib/format';
import { colors, radius } from '@/theme/tokens';
import type { BaDashboardMetrics, RegistrationRecord } from '@/types/domain';

export default function BaDashboardScreen() {
  const router = useRouter();
  const { staff } = useAuth();
  const { startNewRegistration, setSelectedRecord } = useRegistrationDraft();
  const layout = useResponsiveLayout();

  const [dashboard, setDashboard] = useState<BaDashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    }
    setErrorMsg(null);
    try {
      const data = await mobileApi.fetchBaDashboard();
      setDashboard(data.dashboard);
    } catch (err) {
      if (err instanceof MobileApiError && err.kind === 'UNAUTHORIZED') {
        return;
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to load dashboard summary right now.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadDashboard(false);
    }, [loadDashboard])
  );

  function handleStartRegistration() {
    startNewRegistration();
    router.push('/(ba)/register');
  }

  function handleOpenRecord(record: RegistrationRecord) {
    setSelectedRecord(record);
    router.push('/(ba)/record-detail');
  }

  const firstName = (staff?.fullName ?? 'Ambassador').split(' ')[0] ?? 'Ambassador';
  const todayLabel =
    dashboard?.todayDateLabel || formatKarachiWeekdayDate(new Date());

  const summaryColumn = (
    <View style={styles.summaryColumn}>
      {/* Greeting & location */}
      <View style={styles.greetingBlock}>
        <Text style={styles.dateLabel}>{todayLabel}</Text>
        <Text style={styles.greetingTitle}>Hello, {firstName}</Text>
        <View style={styles.locationRow}>
          <MapPin size={13} color={colors.teal} />
          <Text style={styles.locationText}>
            {staff?.locationName ?? 'Dolmen Mall Lahore'} ·{' '}
            {staff?.staffCode ?? 'BA'}
          </Text>
        </View>
      </View>

      {/* Deep Navy Hero Shopping Worth Card */}
      <View style={styles.heroCard}>
        <Text style={styles.heroEyebrow}>TODAY&apos;S SHOPPING WORTH</Text>
        <Text style={styles.heroAmount}>
          {loading && !dashboard
            ? 'PKR —'
            : formatPkr(dashboard?.todayShoppingWorthPkr ?? 0)}
        </Text>
        <Text style={styles.heroSub}>
          Attributed to {staff?.staffCode ?? 'your account'} today (PKT)
        </Text>
      </View>

      {/* KPI Row: Registrations + Coupons Recorded */}
      <View style={styles.kpiRow}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Registrations</Text>
          <Text style={styles.kpiValue}>
            {loading && !dashboard
              ? '—'
              : String(dashboard?.todayRegistrationsCount ?? 0)}
          </Text>
          <Text style={styles.kpiHint}>Submitted today</Text>
        </View>

        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Coupons Recorded</Text>
          <Text style={styles.kpiValue}>
            {loading && !dashboard
              ? '—'
              : String(dashboard?.todayCouponsCount ?? 0)}
          </Text>
          <Text style={styles.kpiHint}>Total entries today</Text>
        </View>
      </View>

      {/* Primary Action CTA */}
      <Pressable
        onPress={handleStartRegistration}
        style={({ pressed }) => [styles.ctaButton, pressed && styles.ctaPressed]}
        accessibilityRole="button"
        accessibilityLabel="Start new customer registration"
      >
        <Plus size={19} color={colors.white} strokeWidth={2.4} />
        <Text style={styles.ctaText}>New customer registration</Text>
      </Pressable>
    </View>
  );

  const recentColumn = (
    <View style={styles.recentColumn}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Recent activity</Text>
        <Pressable
          onPress={() => router.replace('/(ba)/records')}
          style={({ pressed }) => [styles.viewAllBtn, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={styles.viewAllText}>View all</Text>
          <ChevronRight size={15} color={colors.teal} />
        </Pressable>
      </View>

      {loading && !dashboard ? (
        <View style={styles.stateCard}>
          <ActivityIndicator size="small" color={colors.teal} />
          <Text style={styles.stateText}>Loading today&apos;s activity...</Text>
        </View>
      ) : errorMsg && !dashboard ? (
        <View style={styles.errorCard}>
          <AlertCircle size={20} color={colors.danger} />
          <Text style={styles.errorTitle}>Unable to load summary</Text>
          <Text style={styles.errorMessage}>{errorMsg}</Text>
          <Pressable
            onPress={() => void loadDashboard(true)}
            style={({ pressed }) => [
              styles.retryBtn,
              pressed && styles.pressed,
            ]}
          >
            <RefreshCw size={14} color={colors.teal} />
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : (dashboard?.recentRegistrations.length ?? 0) === 0 ? (
        <View style={styles.stateCard}>
          <Text style={styles.emptyTitle}>No registrations yet today</Text>
          <Text style={styles.stateText}>
            Tap &ldquo;New customer registration&rdquo; to record your first
            customer coupon and invoice at the desk.
          </Text>
        </View>
      ) : (
        <View style={styles.recentList}>
          {dashboard?.recentRegistrations.map((record) => (
            <Pressable
              key={record.id}
              onPress={() => handleOpenRecord(record)}
              style={({ pressed }) => [
                styles.recordCard,
                pressed && styles.recordPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`View registration ${record.registrationRef} for ${record.customerName}`}
            >
              <View style={styles.recordTop}>
                <View style={styles.recordTitleWrap}>
                  <Text style={styles.recordName} numberOfLines={1}>
                    {record.customerName}
                  </Text>
                  <Text style={styles.recordMeta}>
                    {record.registrationRef} · {record.couponNo}
                  </Text>
                </View>
                <StatusPill label="Submitted" />
              </View>

              <View style={styles.recordBottom}>
                <Text style={styles.recordAmount}>
                  {formatPkr(record.shoppingWorthPkr)}
                </Text>
                <View style={styles.recordRightMeta}>
                  <Text style={styles.recordTime}>
                    {formatKarachiTime(record.submittedAt)}
                  </Text>
                  <ChevronRight size={15} color={colors.muted} />
                </View>
              </View>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );

  return (
    <AdaptiveBaShell activeTab="home">
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: layout.horizontalPadding },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadDashboard(true)}
            tintColor={colors.teal}
            colors={[colors.teal]}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {errorMsg && dashboard ? (
          <View style={styles.inlineError}>
            <AlertCircle size={15} color={colors.danger} />
            <Text style={styles.inlineErrorText}>{errorMsg}</Text>
          </View>
        ) : null}

        {layout.useSplitDashboard ? (
          <View style={styles.splitGrid}>
            <View style={styles.splitLeft}>{summaryColumn}</View>
            <View style={styles.splitRight}>{recentColumn}</View>
          </View>
        ) : (
          <View style={styles.stackedFlow}>
            {summaryColumn}
            {recentColumn}
          </View>
        )}
      </ScrollView>
    </AdaptiveBaShell>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 18,
    paddingBottom: 28,
  },
  stackedFlow: {
    gap: 20,
  },
  splitGrid: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 22,
  },
  splitLeft: {
    flex: 1.05,
  },
  splitRight: {
    flex: 1,
  },
  summaryColumn: {
    gap: 14,
  },
  recentColumn: {
    gap: 10,
  },
  greetingBlock: {
    gap: 3,
  },
  dateLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted,
  },
  greetingTitle: {
    fontSize: 23,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.5,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  locationText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted,
  },
  heroCard: {
    backgroundColor: colors.navy,
    borderRadius: radius.hero,
    padding: 20,
    gap: 6,
  },
  heroEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: colors.navyEyebrow,
  },
  heroAmount: {
    fontSize: 30,
    fontWeight: '700',
    color: colors.white,
    letterSpacing: -0.8,
  },
  heroSub: {
    fontSize: 12,
    color: colors.navyMutedText,
    marginTop: 2,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 12,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    padding: 15,
    gap: 4,
  },
  kpiLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted,
  },
  kpiValue: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.6,
  },
  kpiHint: {
    fontSize: 11,
    color: colors.muted,
  },
  ctaButton: {
    backgroundColor: colors.teal,
    borderRadius: radius.lg,
    minHeight: 52,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaPressed: {
    backgroundColor: colors.tealPressed,
  },
  ctaText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '700',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  viewAllText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.teal,
  },
  recentList: {
    gap: 10,
  },
  recordCard: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    padding: 14,
    gap: 10,
  },
  recordPressed: {
    backgroundColor: colors.mintSoft,
    borderColor: colors.teal,
  },
  recordTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  recordTitleWrap: {
    flex: 1,
    gap: 2,
  },
  recordName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  recordMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted,
  },
  recordBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.lineSoft,
    paddingTop: 9,
  },
  recordAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  recordRightMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  recordTime: {
    fontSize: 12,
    color: colors.muted,
    fontWeight: '500',
  },
  stateCard: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  stateText: {
    fontSize: 13,
    color: colors.muted,
    textAlign: 'center',
    lineHeight: 19,
  },
  errorCard: {
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radius.card,
    padding: 18,
    alignItems: 'center',
    gap: 8,
  },
  errorTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.danger,
  },
  errorMessage: {
    fontSize: 13,
    color: colors.danger,
    textAlign: 'center',
    lineHeight: 18,
  },
  retryBtn: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.teal,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.sm,
  },
  retryText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.teal,
  },
  inlineError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radius.md,
    padding: 11,
    marginBottom: 14,
  },
  inlineErrorText: {
    flex: 1,
    fontSize: 12,
    color: colors.danger,
    fontWeight: '500',
  },
  pressed: {
    opacity: 0.78,
  },
});
