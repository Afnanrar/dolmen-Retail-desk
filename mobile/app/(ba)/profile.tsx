import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Constants from 'expo-constants';
import {
  LogOut,
  Mail,
  MapPin,
  ShieldCheck,
  UserCheck,
} from 'lucide-react-native';
import { AdaptiveBaShell } from '@/components/AdaptiveBaShell';
import { StatusPill } from '@/components/StatusPill';
import { useAuth } from '@/context/AuthContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { getInitials } from '@/lib/format';
import { colors, radius } from '@/theme/tokens';

export default function StaffProfileScreen() {
  const { staff, signOut } = useAuth();
  const layout = useResponsiveLayout();

  const [logoutModalVisible, setLogoutModalVisible] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const initials = getInitials(staff?.fullName ?? 'BA');
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';

  async function handleConfirmSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
      setLogoutModalVisible(false);
    }
  }

  const profileRows = [
    {
      icon: MapPin,
      label: 'Assigned location',
      value: staff?.locationName ?? 'Dolmen Mall Lahore',
    },
    {
      icon: Mail,
      label: 'Staff email',
      value: staff?.email ?? '—',
    },
    {
      icon: UserCheck,
      label: 'Role & access scope',
      value: 'Brand Ambassador · Own submissions only',
    },
  ];

  const securityItems = [
    'Session tokens encrypted in Android Keystore (Expo SecureStore).',
    'Zero local storage of customer CNIC, email, or offline registration queues.',
    'Screen-capture and app-switcher preview protection active across all BA screens.',
    'Signing out revokes your active session on the server immediately.',
  ];

  return (
    <AdaptiveBaShell activeTab="profile">
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: layout.horizontalPadding },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.pageTitle}>Staff profile</Text>

        {/* Deep Navy Identity Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials}</Text>
            </View>
            <View style={styles.heroIdentity}>
              <Text style={styles.heroName} numberOfLines={1}>
                {staff?.fullName ?? 'Brand Ambassador'}
              </Text>
              <Text style={styles.heroSub}>
                {staff?.staffCode ?? 'BA'} · Brand Ambassador
              </Text>
            </View>
            <StatusPill label="Active" />
          </View>
        </View>

        {/* Staff Account Details */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Account details</Text>
          {profileRows.map((row, idx) => {
            const Icon = row.icon;
            return (
              <View
                key={row.label}
                style={[
                  styles.infoRow,
                  idx === profileRows.length - 1 && styles.infoRowLast,
                ]}
              >
                <View style={styles.infoIconWrap}>
                  <Icon size={16} color={colors.teal} />
                </View>
                <View style={styles.infoBody}>
                  <Text style={styles.infoLabel}>{row.label}</Text>
                  <Text style={styles.infoValue}>{row.value}</Text>
                </View>
              </View>
            );
          })}
        </View>

        {/* Security & Device Privacy Card */}
        <View style={styles.card}>
          <View style={styles.securityHeader}>
            <ShieldCheck size={17} color={colors.teal} />
            <Text style={styles.cardTitle}>Security &amp; data protection</Text>
          </View>
          <View style={styles.securityList}>
            {securityItems.map((item) => (
              <View key={item} style={styles.bulletRow}>
                <View style={styles.bulletDot} />
                <Text style={styles.bulletText}>{item}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.versionText}>
            Retail Desk Android · v{appVersion} · com.branhox.retaildesk
          </Text>
        </View>

        {/* Sign Out Action */}
        <Pressable
          onPress={() => setLogoutModalVisible(true)}
          style={({ pressed }) => [
            styles.logoutBtn,
            pressed && styles.logoutBtnPressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Sign out of Retail Desk"
        >
          <LogOut size={17} color={colors.danger} />
          <Text style={styles.logoutBtnText}>Sign out</Text>
        </Pressable>
      </ScrollView>

      {/* Secure Logout Confirmation Modal */}
      <Modal
        visible={logoutModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!signingOut) setLogoutModalVisible(false);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Sign out of Retail Desk?</Text>
            <Text style={styles.modalBody}>
              Your active session will be revoked on the server, encrypted
              tokens will be deleted from this device, and any unsaved form
              inputs will be cleared.
            </Text>

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setLogoutModalVisible(false)}
                disabled={signingOut}
                style={({ pressed }) => [
                  styles.modalCancelBtn,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>

              <Pressable
                onPress={() => void handleConfirmSignOut()}
                disabled={signingOut}
                style={({ pressed }) => [
                  styles.modalConfirmBtn,
                  pressed && styles.pressed,
                  signingOut && styles.disabled,
                ]}
                accessibilityRole="button"
              >
                {signingOut ? (
                  <ActivityIndicator size="small" color={colors.white} />
                ) : (
                  <Text style={styles.modalConfirmText}>Sign out</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </AdaptiveBaShell>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 18,
    paddingBottom: 34,
    gap: 14,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  pageTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.5,
  },
  heroCard: {
    backgroundColor: colors.navy,
    borderRadius: radius.hero,
    padding: 18,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.navyMark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '800',
  },
  heroIdentity: {
    flex: 1,
    gap: 2,
  },
  heroName: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.white,
  },
  heroSub: {
    fontSize: 12,
    color: colors.navyMutedText,
    fontWeight: '600',
  },
  card: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    padding: 18,
    gap: 12,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineCard,
  },
  infoRowLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  infoIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoBody: {
    flex: 1,
    gap: 2,
  },
  infoLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.muted,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  securityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  securityList: {
    gap: 8,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.teal,
    marginTop: 6,
  },
  bulletText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
    color: colors.muted,
  },
  versionText: {
    fontSize: 11,
    color: colors.muted,
    borderTopWidth: 1,
    borderTopColor: colors.lineCard,
    paddingTop: 10,
    marginTop: 2,
  },
  logoutBtn: {
    minHeight: 52,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    backgroundColor: colors.dangerBg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  logoutBtnPressed: {
    opacity: 0.82,
  },
  logoutBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.danger,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 45, 54, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: colors.white,
    borderRadius: radius.hero,
    padding: 22,
    gap: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.ink,
  },
  modalBody: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.muted,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  modalCancelBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  modalConfirmBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: radius.md,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalConfirmText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.white,
  },
  pressed: {
    opacity: 0.8,
  },
  disabled: {
    opacity: 0.6,
  },
});
