import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FileText, Home, MapPin, Plus, User } from 'lucide-react-native';
import { BrandMark } from '@/components/BrandMark';
import { NetworkBanner } from '@/components/NetworkBanner';
import { useAuth } from '@/context/AuthContext';
import { useRegistrationDraft } from '@/context/RegistrationDraftContext';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { getInitials } from '@/lib/format';
import { colors, radius } from '@/theme/tokens';

export type BaNavTab = 'home' | 'register' | 'records' | 'profile';

interface AdaptiveBaShellProps {
  activeTab: BaNavTab;
  showNav?: boolean;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  key: BaNavTab;
  label: string;
  sidebarLabel: string;
  href: '/(ba)' | '/(ba)/register' | '/(ba)/records' | '/(ba)/profile';
  icon: typeof Home;
}> = [
  { key: 'home', label: 'Home', sidebarLabel: 'Dashboard', href: '/(ba)', icon: Home },
  {
    key: 'register',
    label: 'New',
    sidebarLabel: 'New registration',
    href: '/(ba)/register',
    icon: Plus,
  },
  {
    key: 'records',
    label: 'Records',
    sidebarLabel: 'My registrations',
    href: '/(ba)/records',
    icon: FileText,
  },
  {
    key: 'profile',
    label: 'Profile',
    sidebarLabel: 'My profile',
    href: '/(ba)/profile',
    icon: User,
  },
];

/**
 * Adaptive Native Shell for Smartphones and Tablets (Portrait & Landscape):
 * - Phones (<720dp): Top header bar + full content + native bottom navigation bar.
 * - Tablets (>=720dp): Deep navy left navigation rail/sidebar + crisp top bar +
 *   constrained max-width content canvas (no stretched phone UI).
 * - Standard Android screen capture and screen recording remain permitted per
 *   Owner-approved production policy while server-side encryption, masking,
 *   SecureStore sessions, and post-submission draft cleanup remain enforced.
 */
export function AdaptiveBaShell({
  activeTab,
  showNav = true,
  children,
}: AdaptiveBaShellProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { staff } = useAuth();
  const { startNewRegistration } = useRegistrationDraft();
  const { isOffline, recheck } = useNetworkStatus();
  const layout = useResponsiveLayout();

  const initials = getInitials(staff?.fullName ?? 'BA');

  function handleNavigate(
    key: BaNavTab,
    href: '/(ba)' | '/(ba)/register' | '/(ba)/records' | '/(ba)/profile'
  ) {
    if (key === 'register') {
      startNewRegistration();
    }
    if (key === activeTab && key !== 'register') return;
    router.replace(href);
  }

  // Tablet / wide landscape layout: Deep Navy Sidebar + White Header + Constrained Content
  if (layout.useSidebarNav) {
    return (
      <View style={[styles.tabletRoot, { paddingLeft: insets.left }]}>
        {showNav ? (
          <View
            style={[
              styles.sidebar,
              {
                width: layout.isLargeTablet ? 236 : 210,
                paddingTop: Math.max(24, insets.top + 16),
                paddingBottom: Math.max(20, insets.bottom + 12),
              },
            ]}
          >
            <View style={styles.sidebarBrandWrap}>
              <BrandMark inverted />
            </View>

            <View style={styles.sidebarSection}>
              <Text style={styles.sidebarEyebrow}>WORKSPACE</Text>
              <View style={styles.sidebarNavList}>
                {NAV_ITEMS.map(({ key, sidebarLabel, href, icon: Icon }) => {
                  const isActive = activeTab === key;
                  return (
                    <Pressable
                      key={key}
                      onPress={() => handleNavigate(key, href)}
                      style={({ pressed }) => [
                        styles.sidebarNavItem,
                        isActive && styles.sidebarNavItemActive,
                        pressed && styles.pressed,
                      ]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isActive }}
                    >
                      <Icon
                        size={18}
                        color={isActive ? colors.white : colors.navyNavText}
                        strokeWidth={2}
                      />
                      <Text
                        style={[
                          styles.sidebarNavText,
                          isActive && styles.sidebarNavTextActive,
                        ]}
                        numberOfLines={1}
                      >
                        {sidebarLabel}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.sidebarFooter}>
              <View style={styles.sidebarLocRow}>
                <MapPin size={13} color={colors.accentDot} />
                <Text style={styles.sidebarLocTitle} numberOfLines={1}>
                  {staff?.locationName ?? 'Dolmen Mall Lahore'}
                </Text>
              </View>
              <Text style={styles.sidebarLocSub} numberOfLines={1}>
                {staff?.staffCode ?? 'BA'} · Brand Ambassador
              </Text>
            </View>
          </View>
        ) : null}

        <View style={[styles.tabletMain, { paddingRight: insets.right }]}>
          <View
            style={[
              styles.tabletHeader,
              {
                paddingTop: insets.top,
                height: 64 + insets.top,
              },
            ]}
          >
            <View style={styles.headerLeft}>
              {!showNav ? <BrandMark compact /> : null}
              {showNav ? (
                <View style={styles.headerLocation}>
                  <MapPin size={14} color={colors.teal} />
                  <Text style={styles.headerLocationText}>
                    {staff?.locationName ?? 'Dolmen Mall Lahore'}
                  </Text>
                </View>
              ) : null}
            </View>

            <Pressable
              onPress={() => handleNavigate('profile', '/(ba)/profile')}
              style={({ pressed }) => [
                styles.headerProfilePill,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Profile for ${staff?.fullName ?? 'Staff'}`}
            >
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initials}</Text>
              </View>
              <View>
                <Text style={styles.headerStaffName} numberOfLines={1}>
                  {staff?.fullName ?? 'Staff Member'}
                </Text>
                <Text style={styles.headerStaffCode}>
                  {staff?.staffCode ?? 'BA'}
                </Text>
              </View>
            </Pressable>
          </View>

          <NetworkBanner visible={isOffline} onRetry={recheck} />

          <View style={styles.tabletCanvas}>
            <View
              style={[
                styles.constrainedBody,
                { maxWidth: layout.contentMaxWidth },
              ]}
            >
              {children}
            </View>
          </View>
        </View>
      </View>
    );
  }

  // Smartphone Layout: Sticky White Top Bar + Scrollable Body + Native Bottom Navigation
  // Respects horizontal safe-area insets in both landscape orientations (3-button nav & cutouts).
  return (
    <View
      style={[
        styles.phoneRoot,
        {
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      <View
        style={[
          styles.phoneHeader,
          {
            paddingTop: insets.top,
            height: 62 + insets.top,
            paddingHorizontal: layout.horizontalPadding,
          },
        ]}
      >
        <Pressable
          onPress={() => handleNavigate('home', '/(ba)')}
          accessibilityRole="button"
          accessibilityLabel="Go to Dashboard"
        >
          <BrandMark />
        </Pressable>

        <Pressable
          onPress={() => handleNavigate('profile', '/(ba)/profile')}
          style={({ pressed }) => [styles.avatar, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={`Open profile for ${staff?.fullName ?? 'Staff'}`}
        >
          <Text style={styles.avatarText}>{initials}</Text>
        </Pressable>
      </View>

      <NetworkBanner visible={isOffline} onRetry={recheck} />

      <View style={styles.phoneBody}>{children}</View>

      {showNav ? (
        <View
          style={[
            styles.bottomNav,
            { paddingBottom: Math.max(10, insets.bottom + 6) },
          ]}
        >
          {NAV_ITEMS.map(({ key, label, href, icon: Icon }) => {
            const isActive = activeTab === key;
            return (
              <Pressable
                key={key}
                onPress={() => handleNavigate(key, href)}
                style={({ pressed }) => [
                  styles.bottomNavItem,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
              >
                <View
                  style={[
                    styles.bottomNavIconWrap,
                    isActive && styles.bottomNavIconWrapActive,
                  ]}
                >
                  <Icon
                    size={20}
                    color={isActive ? colors.teal : colors.muted}
                    strokeWidth={1.9}
                  />
                </View>
                <Text
                  style={[
                    styles.bottomNavLabel,
                    isActive && styles.bottomNavLabelActive,
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  phoneRoot: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  phoneHeader: {
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  phoneBody: {
    flex: 1,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.avatarBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: colors.teal,
    fontWeight: '800',
    fontSize: 12,
  },
  bottomNav: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 8,
    paddingHorizontal: 8,
  },
  bottomNavItem: {
    minWidth: 68,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  bottomNavIconWrap: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 8,
  },
  bottomNavIconWrapActive: {
    backgroundColor: colors.mint,
  },
  bottomNavLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.muted,
  },
  bottomNavLabelActive: {
    color: colors.teal,
    fontWeight: '700',
  },

  // Tablet layout styles
  tabletRoot: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: colors.bg,
  },
  sidebar: {
    backgroundColor: colors.navy,
    paddingHorizontal: 16,
    justifyContent: 'space-between',
  },
  sidebarBrandWrap: {
    paddingLeft: 4,
    marginBottom: 24,
  },
  sidebarSection: {
    flex: 1,
  },
  sidebarEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.35,
    color: colors.navyEyebrow,
    paddingHorizontal: 10,
    marginBottom: 10,
  },
  sidebarNavList: {
    gap: 6,
  },
  sidebarNavItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: radius.sm,
    minHeight: 46,
  },
  sidebarNavItemActive: {
    backgroundColor: colors.navyNavActive,
  },
  sidebarNavText: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.navyNavText,
  },
  sidebarNavTextActive: {
    color: colors.white,
    fontWeight: '700',
  },
  sidebarFooter: {
    borderTopWidth: 1,
    borderTopColor: colors.navyDivider,
    paddingTop: 14,
    paddingHorizontal: 4,
    gap: 4,
  },
  sidebarLocRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sidebarLocTitle: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  sidebarLocSub: {
    color: colors.navyNavText,
    fontSize: 11,
  },
  tabletMain: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  tabletHeader: {
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerLocation: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerLocationText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.ink,
  },
  headerProfilePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: 10,
  },
  headerStaffName: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.ink,
    maxWidth: 160,
  },
  headerStaffCode: {
    fontSize: 11,
    color: colors.muted,
    fontWeight: '600',
  },
  tabletCanvas: {
    flex: 1,
    alignItems: 'center',
  },
  constrainedBody: {
    flex: 1,
    width: '100%',
  },
  pressed: {
    opacity: 0.8,
  },
});
