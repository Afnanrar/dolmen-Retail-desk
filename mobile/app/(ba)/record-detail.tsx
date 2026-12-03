import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { AdaptiveBaShell } from '@/components/AdaptiveBaShell';
import { RegistrationDetailCard } from '@/components/RegistrationDetailCard';
import { useRegistrationDraft } from '@/context/RegistrationDraftContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { colors, radius } from '@/theme/tokens';

export default function RegistrationDetailScreen() {
  const router = useRouter();
  const { selectedRecord } = useRegistrationDraft();
  const layout = useResponsiveLayout();

  function handleBack() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(ba)/records');
    }
  }

  return (
    <AdaptiveBaShell activeTab="records">
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: layout.horizontalPadding },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          onPress={handleBack}
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <ArrowLeft size={16} color={colors.ink} />
          <Text style={styles.backText}>Back to registrations</Text>
        </Pressable>

        {selectedRecord ? (
          <RegistrationDetailCard record={selectedRecord} />
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No registration selected</Text>
            <Text style={styles.emptyText}>
              Return to My Registrations to select a submitted record.
            </Text>
            <Pressable
              onPress={() => router.replace('/(ba)/records')}
              style={({ pressed }) => [
                styles.primaryBtn,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.primaryBtnText}>Open My Registrations</Text>
            </Pressable>
          </View>
        )}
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
    paddingBottom: 28,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingRight: 12,
    marginBottom: 12,
  },
  backText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.ink,
  },
  emptyCard: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.ink,
  },
  emptyText: {
    fontSize: 13,
    color: colors.muted,
    textAlign: 'center',
  },
  primaryBtn: {
    marginTop: 6,
    backgroundColor: colors.teal,
    borderRadius: radius.md,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  primaryBtnText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.78,
  },
});
