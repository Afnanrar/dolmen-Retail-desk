import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Lock } from 'lucide-react-native';
import { StatusPill } from '@/components/StatusPill';
import { formatKarachiDateTime, formatPkr } from '@/lib/format';
import { colors, radius } from '@/theme/tokens';
import type { RegistrationRecord } from '@/types/domain';

interface RegistrationDetailCardProps {
  record: RegistrationRecord;
}

export function RegistrationDetailCard({
  record,
}: RegistrationDetailCardProps) {
  const rows: Array<{ label: string; value: string; mono?: boolean; teal?: boolean }> = [
    { label: 'Customer', value: record.customerName },
    { label: 'CNIC', value: record.cnicMasked, mono: true },
    { label: 'Email', value: record.email },
    { label: 'Coupon no.', value: record.couponNo },
    { label: 'Invoice(s)', value: record.invoices.join(', ') },
    { label: 'Shopping worth', value: formatPkr(record.shoppingWorthPkr) },
    {
      label: 'Agent',
      value: `${record.submittedByCode} · ${record.submittedByName}`,
    },
    {
      label: 'Submitted at',
      value: formatKarachiDateTime(record.submittedAt),
    },
    { label: 'Consent', value: 'Confirmed', teal: true },
  ];

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.eyebrow}>REGISTRATION DETAIL</Text>
          <Text style={styles.ref}>{record.registrationRef}</Text>
        </View>
        <StatusPill label="Submitted" />
      </View>

      <View style={styles.divider} />

      <View>
        {rows.map((row, idx) => (
          <View
            key={row.label}
            style={[
              styles.row,
              idx === rows.length - 1 && styles.rowLast,
            ]}
          >
            <Text style={styles.label}>{row.label}</Text>
            <Text
              style={[
                styles.value,
                row.mono && styles.mono,
                row.teal && styles.tealValue,
              ]}
            >
              {row.value}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.notice}>
        <Lock size={14} color={colors.noticeText} style={styles.noticeIcon} />
        <Text style={styles.noticeText}>
          Submitted records are read-only and linked to your assigned staff
          account. Customer CNIC remains encrypted on the server and masked on
          this device.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    padding: 18,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerTitleWrap: {
    flex: 1,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.3,
    color: colors.muted,
  },
  ref: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.45,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: colors.lineCard,
    marginVertical: 14,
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
    flexShrink: 0,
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
});
