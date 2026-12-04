import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  AlertCircle,
  ChevronRight,
  RefreshCw,
  Search,
  X,
} from 'lucide-react-native';
import { AdaptiveBaShell } from '@/components/AdaptiveBaShell';
import { RegistrationDetailCard } from '@/components/RegistrationDetailCard';
import { StatusPill } from '@/components/StatusPill';
import { useRegistrationDraft } from '@/context/RegistrationDraftContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { MobileApiError, mobileApi } from '@/lib/api';
import { formatKarachiDateTime, formatPkr } from '@/lib/format';
import { colors, radius } from '@/theme/tokens';
import type { RegistrationRecord } from '@/types/domain';

export default function MyRegistrationsScreen() {
  const router = useRouter();
  const { setSelectedRecord } = useRegistrationDraft();
  const layout = useResponsiveLayout();

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [records, setRecords] = useState<RegistrationRecord[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 280);
    return () => clearTimeout(timer);
  }, [query]);

  const fetchRecords = useCallback(
    async (searchText: string, isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMsg(null);

      try {
        const list = await mobileApi.fetchOwnRegistrations(searchText);
        setRecords(list);
        setActiveId((prev) => {
          if (prev && list.some((r) => r.id === prev)) return prev;
          return list[0]?.id ?? null;
        });
      } catch (err) {
        if (err instanceof MobileApiError && err.kind === 'UNAUTHORIZED') {
          return;
        }
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to load your registrations.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useFocusEffect(
    useCallback(() => {
      void fetchRecords(debouncedQuery, false);
    }, [debouncedQuery, fetchRecords])
  );

  function handleSelectRecord(record: RegistrationRecord) {
    Keyboard.dismiss();
    if (layout.useMasterDetailRecords) {
      setActiveId(record.id);
      return;
    }
    setSelectedRecord(record);
    router.push('/(ba)/record-detail');
  }

  const activeRecord =
    records.find((r) => r.id === activeId) ?? records[0] ?? null;

  const renderRecordItem = ({ item }: { item: RegistrationRecord }) => {
    const isSelected = layout.useMasterDetailRecords && activeRecord?.id === item.id;
    return (
      <Pressable
        onPress={() => handleSelectRecord(item)}
        style={({ pressed }) => [
          styles.recordCard,
          isSelected && styles.recordCardSelected,
          pressed && styles.recordCardPressed,
        ]}
        accessibilityRole="button"
        accessibilityLabel={`Registration ${item.registrationRef} for ${item.customerName}`}
      >
        <View style={styles.recordTop}>
          <View style={styles.recordTitleWrap}>
            <Text style={styles.recordName} numberOfLines={1}>
              {item.customerName}
            </Text>
            <Text style={styles.recordMeta}>
              {item.registrationRef} · {item.couponNo}
            </Text>
          </View>
          <StatusPill label="Submitted" />
        </View>

        <View style={styles.recordMiddle}>
          <Text style={styles.recordCnic}>{item.cnicMasked}</Text>
          <Text style={styles.recordInvoices} numberOfLines={1}>
            {item.invoices.join(', ')}
          </Text>
        </View>

        <View style={styles.recordBottom}>
          <Text style={styles.recordAmount}>
            {formatPkr(item.shoppingWorthPkr)}
          </Text>
          <View style={styles.recordRight}>
            <Text style={styles.recordTime}>
              {formatKarachiDateTime(item.submittedAt)}
            </Text>
            {!layout.useMasterDetailRecords ? (
              <ChevronRight size={15} color={colors.muted} />
            ) : null}
          </View>
        </View>
      </Pressable>
    );
  };

  const listEmpty = loading ? (
    <View style={styles.stateCard}>
      <ActivityIndicator size="small" color={colors.teal} />
      <Text style={styles.stateText}>Loading your registrations...</Text>
    </View>
  ) : errorMsg ? (
    <View style={styles.errorCard}>
      <AlertCircle size={20} color={colors.danger} />
      <Text style={styles.errorTitle}>Could not load records</Text>
      <Text style={styles.errorText}>{errorMsg}</Text>
      <Pressable
        onPress={() => void fetchRecords(debouncedQuery, true)}
        style={({ pressed }) => [styles.retryBtn, pressed && styles.pressed]}
      >
        <RefreshCw size={14} color={colors.teal} />
        <Text style={styles.retryText}>Retry</Text>
      </Pressable>
    </View>
  ) : (
    <View style={styles.stateCard}>
      <Text style={styles.emptyTitle}>
        {debouncedQuery ? 'No matching registrations' : 'No submissions yet'}
      </Text>
      <Text style={styles.stateText}>
        {debouncedQuery
          ? `No registrations linked to your account matched "${debouncedQuery}".`
          : 'Registrations you submit will appear here in read-only history with masked CNIC values.'}
      </Text>
    </View>
  );

  const listPane = (
    <View style={styles.listPane}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.title}>My registrations</Text>
          <Text style={styles.subtitle}>
            Own submissions only · read-only history
          </Text>
        </View>
        <View style={styles.countBadge}>
          <Text style={styles.countBadgeText}>
            {records.length} {records.length === 1 ? 'record' : 'records'}
          </Text>
        </View>
      </View>

      {/* Search bar */}
      <View style={styles.searchWrap}>
        <Search size={17} color={colors.muted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search name, coupon, REG ref, or invoice..."
          placeholderTextColor={colors.placeholder}
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />
        {query.length > 0 ? (
          <Pressable
            onPress={() => setQuery('')}
            style={styles.clearBtn}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
          >
            <X size={16} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      <FlatList
        data={records}
        keyExtractor={(item) => item.id}
        renderItem={renderRecordItem}
        ListEmptyComponent={listEmpty}
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void fetchRecords(debouncedQuery, true)}
            tintColor={colors.teal}
            colors={[colors.teal]}
          />
        }
        showsVerticalScrollIndicator={false}
      />
    </View>
  );

  return (
    <AdaptiveBaShell activeTab="records">
      <View
        style={[
          styles.container,
          { paddingHorizontal: layout.horizontalPadding },
        ]}
      >
        {layout.useMasterDetailRecords ? (
          <View style={styles.masterDetail}>
            <View style={styles.masterCol}>{listPane}</View>
            <ScrollView
              style={styles.detailCol}
              contentContainerStyle={styles.detailColContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {activeRecord ? (
                <RegistrationDetailCard record={activeRecord} />
              ) : (
                <View style={styles.detailPlaceholder}>
                  <Text style={styles.emptyTitle}>Select a registration</Text>
                  <Text style={styles.stateText}>
                    Choose any submission from the list to inspect its complete
                    read-only details.
                  </Text>
                </View>
              )}
            </ScrollView>
          </View>
        ) : (
          listPane
        )}
      </View>
    </AdaptiveBaShell>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 18,
  },
  masterDetail: {
    flex: 1,
    flexDirection: 'row',
    gap: 20,
  },
  masterCol: {
    flex: 1,
  },
  detailCol: {
    flex: 1.05,
  },
  detailColContent: {
    paddingBottom: 28,
  },
  detailPlaceholder: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  listPane: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 2,
  },
  countBadge: {
    backgroundColor: colors.mint,
    borderRadius: radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  countBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.teal,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.md,
    paddingHorizontal: 13,
    minHeight: 46,
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: colors.ink,
    paddingVertical: 10,
  },
  clearBtn: {
    padding: 4,
  },
  listContent: {
    paddingBottom: 24,
  },
  separator: {
    height: 10,
  },
  recordCard: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    padding: 14,
    gap: 8,
  },
  recordCardSelected: {
    borderColor: colors.teal,
    backgroundColor: colors.mintSoft,
  },
  recordCardPressed: {
    opacity: 0.85,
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
  recordMiddle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  recordCnic: {
    fontSize: 12,
    fontFamily: 'monospace',
    color: colors.muted,
  },
  recordInvoices: {
    flex: 1,
    fontSize: 12,
    color: colors.muted,
    textAlign: 'right',
  },
  recordBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.lineSoft,
    paddingTop: 8,
  },
  recordAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  recordRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  recordTime: {
    fontSize: 12,
    color: colors.muted,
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
  errorText: {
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
  pressed: {
    opacity: 0.78,
  },
});
