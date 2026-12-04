import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  MapPin,
  X,
} from 'lucide-react-native';
import { BrandMark } from '@/components/BrandMark';
import { NetworkBanner } from '@/components/NetworkBanner';
import { StatusPill } from '@/components/StatusPill';
import { getMobileConfig } from '@/config/env';
import { useAuth } from '@/context/AuthContext';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { MobileApiError } from '@/lib/api';
import { computeSafeHorizontalPadding } from '@/lib/registration-flow';
import { loginSchema, type LoginFormValues } from '@/lib/validation';
import { colors, radius } from '@/theme/tokens';

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const layout = useResponsiveLayout();
  const { signIn } = useAuth();
  const { isOffline, recheck } = useNetworkStatus();
  const config = getMobileConfig();

  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [showForgotModal, setShowForgotModal] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  async function onSubmit(values: LoginFormValues) {
    setServerError(null);
    const online = await recheck();
    if (!online) {
      setServerError(
        'No internet connection detected. Connect to Wi-Fi or mobile data to sign in.'
      );
      return;
    }

    try {
      await signIn(values.email, values.password);
    } catch (err) {
      if (err instanceof MobileApiError) {
        setServerError(err.message);
      } else {
        setServerError(
          'Unable to sign in right now. Please verify your assigned BA credentials and try again.'
        );
      }
    }
  }

  const isWideTabletLogin = layout.width >= 760;

  const visualCard = (
    <View
      style={[
        styles.visualCard,
        isWideTabletLogin && styles.visualCardTablet,
      ]}
    >
      <View style={styles.ringLarge} />
      <View style={styles.ringSmall} />
      <View style={styles.locationRow}>
        <MapPin size={15} color={colors.navyChipText} />
        <Text style={styles.locationText}>{config.locationName}</Text>
      </View>
      <Text style={styles.visualTitle}>Good service starts here.</Text>
      <Text style={styles.visualSub}>
        Register customers and track shopping activity in one place.
      </Text>
    </View>
  );

  const formCard = (
    <View style={styles.formSection}>
      <View>
        <Text style={styles.welcomeTitle}>Welcome back</Text>
        <Text style={styles.welcomeSub}>
          Sign in to your assigned Brand Ambassador account.
        </Text>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.fieldLabel}>Staff email</Text>
        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextInput
              value={value}
              onChangeText={(txt) => {
                setServerError(null);
                onChange(txt);
              }}
              onBlur={onBlur}
              placeholder="name@company.com"
              placeholderTextColor={colors.placeholder}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              returnKeyType="next"
              editable={!isSubmitting}
              style={[styles.input, errors.email && styles.inputError]}
              accessibilityLabel="Staff email"
            />
          )}
        />
        {errors.email ? (
          <Text style={styles.errorText}>{errors.email.message}</Text>
        ) : null}
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.fieldLabel}>Password</Text>
        <View style={styles.passwordWrap}>
          <Controller
            control={control}
            name="password"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                value={value}
                onChangeText={(txt) => {
                  setServerError(null);
                  onChange(txt);
                }}
                onBlur={onBlur}
                placeholder="Enter password"
                placeholderTextColor={colors.placeholder}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="password"
                returnKeyType="done"
                editable={!isSubmitting}
                onSubmitEditing={() => void handleSubmit(onSubmit)()}
                style={[
                  styles.input,
                  styles.passwordInput,
                  errors.password && styles.inputError,
                ]}
                accessibilityLabel="Password"
              />
            )}
          />
          <Pressable
            onPress={() => setShowPassword((prev) => !prev)}
            style={styles.eyeButton}
            accessibilityRole="button"
            accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? (
              <EyeOff size={18} color={colors.muted} />
            ) : (
              <Eye size={18} color={colors.muted} />
            )}
          </Pressable>
        </View>
        {errors.password ? (
          <Text style={styles.errorText}>{errors.password.message}</Text>
        ) : null}
      </View>

      <View style={styles.metaRow}>
        <View style={styles.lockRow}>
          <Lock size={13} color={colors.muted} />
          <Text style={styles.lockText}>Assigned staff access only</Text>
        </View>
        <Pressable
          onPress={() => setShowForgotModal(true)}
          style={styles.forgotBtn}
          accessibilityRole="button"
        >
          <Text style={styles.forgotText}>Forgot password?</Text>
        </Pressable>
      </View>

      {serverError ? (
        <View style={styles.errorBanner} accessibilityRole="alert">
          <Text style={styles.errorBannerText}>{serverError}</Text>
        </View>
      ) : null}

      <Pressable
        onPress={() => void handleSubmit(onSubmit)()}
        disabled={isSubmitting}
        style={({ pressed }) => [
          styles.submitBtn,
          pressed && styles.submitBtnPressed,
          isSubmitting && styles.btnDisabled,
        ]}
        accessibilityRole="button"
        accessibilityState={{ disabled: isSubmitting }}
      >
        {isSubmitting ? (
          <>
            <ActivityIndicator size="small" color={colors.white} />
            <Text style={styles.submitBtnText}>Signing in...</Text>
          </>
        ) : (
          <>
            <Text style={styles.submitBtnText}>Sign in</Text>
            <ArrowRight size={17} color={colors.white} />
          </>
        )}
      </Pressable>
    </View>
  );

  const horizontalSafePadding = computeSafeHorizontalPadding(
    isWideTabletLogin ? 32 : 24,
    insets.left,
    insets.right
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <NetworkBanner visible={isOffline} onRetry={recheck} />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingBottom: Math.max(24, insets.bottom + 16),
              paddingLeft: horizontalSafePadding.paddingLeft,
              paddingRight: horizontalSafePadding.paddingRight,
            },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <View
            style={[
              styles.container,
              { maxWidth: isWideTabletLogin ? 880 : 440 },
            ]}
          >
            <View style={styles.topRow}>
              <BrandMark />
              <StatusPill label="Staff portal" showDot={false} />
            </View>

            {isWideTabletLogin ? (
              <View style={styles.tabletCard}>
                <View style={styles.tabletLeft}>{visualCard}</View>
                <View style={styles.tabletRight}>{formCard}</View>
              </View>
            ) : (
              <View style={styles.phoneStack}>
                {visualCard}
                {formCard}
              </View>
            )}

            <Text style={styles.footer}>
              {config.vendorName} · {config.locationName}
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={showForgotModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowForgotModal(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setShowForgotModal(false)}
        >
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Staff password reset</Text>
              <Pressable
                onPress={() => setShowForgotModal(false)}
                style={styles.modalClose}
                accessibilityRole="button"
                accessibilityLabel="Close password reset instructions"
              >
                <X size={18} color={colors.muted} />
              </Pressable>
            </View>
            <Text style={styles.modalBody}>
              Public self-registration and unverified password resets are
              disabled for retail security. Please contact your Dolmen Mall
              Campaign Administrator to trigger a verified password reset or
              issue a temporary credential from the Team Management screen.
            </Text>
            <Pressable
              onPress={() => setShowForgotModal(false)}
              style={({ pressed }) => [
                styles.submitBtn,
                styles.modalAction,
                pressed && styles.submitBtnPressed,
              ]}
              accessibilityRole="button"
            >
              <Text style={styles.submitBtnText}>Understood</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: {
    flex: 1,
    backgroundColor: colors.white,
  },
  scrollContent: {
    flexGrow: 1,
    paddingTop: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    width: '100%',
    gap: 20,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  phoneStack: {
    gap: 20,
  },
  tabletCard: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 22,
    padding: 20,
    gap: 24,
    alignItems: 'stretch',
  },
  tabletLeft: {
    flex: 1,
  },
  tabletRight: {
    flex: 1.05,
    justifyContent: 'center',
    paddingVertical: 8,
  },
  visualCard: {
    backgroundColor: colors.navy,
    borderRadius: radius.visual,
    padding: 22,
    minHeight: 198,
    overflow: 'hidden',
    justifyContent: 'space-between',
  },
  visualCardTablet: {
    flex: 1,
    minHeight: 360,
    padding: 28,
  },
  ringLarge: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: 1,
    borderColor: colors.navyLoginRing,
    right: -68,
    top: -12,
  },
  ringSmall: {
    position: 'absolute',
    width: 276,
    height: 276,
    borderRadius: 138,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    right: -96,
    top: -40,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  locationText: {
    color: colors.navyChipText,
    fontSize: 12,
    fontWeight: '600',
  },
  visualTitle: {
    color: colors.white,
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: -0.9,
    fontWeight: '700',
    marginTop: 28,
    maxWidth: 260,
  },
  visualSub: {
    color: colors.navyBodyText,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
    maxWidth: 250,
  },
  formSection: {
    gap: 14,
  },
  welcomeTitle: {
    fontSize: 25,
    lineHeight: 30,
    letterSpacing: -0.8,
    fontWeight: '700',
    color: colors.ink,
  },
  welcomeSub: {
    fontSize: 13,
    color: colors.muted,
    marginTop: 4,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.ink,
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.sm,
    backgroundColor: colors.white,
    paddingHorizontal: 13,
    fontSize: 14,
    color: colors.ink,
  },
  inputError: {
    borderColor: colors.danger,
  },
  passwordWrap: {
    position: 'relative',
    justifyContent: 'center',
  },
  passwordInput: {
    paddingRight: 46,
  },
  eyeButton: {
    position: 'absolute',
    right: 6,
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    fontSize: 12,
    color: colors.danger,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  lockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  lockText: {
    fontSize: 11,
    color: colors.muted,
  },
  forgotBtn: {
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  forgotText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.teal,
  },
  errorBanner: {
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radius.sm,
    padding: 12,
  },
  errorBannerText: {
    color: colors.danger,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  submitBtn: {
    minHeight: 48,
    borderRadius: radius.md,
    backgroundColor: colors.teal,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  submitBtnPressed: {
    backgroundColor: colors.tealPressed,
  },
  btnDisabled: {
    opacity: 0.65,
  },
  submitBtnText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '700',
  },
  footer: {
    textAlign: 'center',
    fontSize: 11,
    color: colors.muted,
    marginTop: 6,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(19, 44, 53, 0.52)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: colors.white,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.ink,
  },
  modalClose: {
    padding: 6,
    borderRadius: 8,
  },
  modalBody: {
    fontSize: 13,
    lineHeight: 20,
    color: colors.muted,
  },
  modalAction: {
    marginTop: 18,
  },
});
