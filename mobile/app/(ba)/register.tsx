import React, { useEffect } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react-native';
import { AdaptiveBaShell } from '@/components/AdaptiveBaShell';
import { useRegistrationDraft } from '@/context/RegistrationDraftContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { buildRegistrationFormDefaults } from '@/lib/registration-flow';
import {
  formatCnicInput,
  normalizeCoupon,
  registrationFormSchema,
  type ParsedRegistrationForm,
  type RegistrationFormValues,
} from '@/lib/validation';
import { colors, radius } from '@/theme/tokens';

export default function CustomerRegistrationScreen() {
  const router = useRouter();
  const { draft, formVersion, setDraft, startNewRegistration } =
    useRegistrationDraft();
  const layout = useResponsiveLayout();

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RegistrationFormValues, unknown, ParsedRegistrationForm>({
    resolver: zodResolver(registrationFormSchema),
    defaultValues: buildRegistrationFormDefaults(draft),
    mode: 'onTouched',
  });

  // Defense-in-depth privacy reset: whenever a submission completes, a new
  // registration starts, or sensitive state is cleared (formVersion bumps and
  // draft becomes null), wipe local react-hook-form inputs immediately.
  // Draft inputs are preserved whenever returning intentionally from Review
  // before submission or after a failed submission (draft remains non-null).
  useEffect(() => {
    if (!draft) {
      reset(buildRegistrationFormDefaults(null));
    }
  }, [draft, formVersion, reset]);

  function handleCancel() {
    startNewRegistration();
    router.replace('/(ba)');
  }

  const onContinueToReview = handleSubmit((parsed) => {
    setDraft({
      customerName: parsed.customerName,
      cnic: parsed.cnic,
      email: parsed.email,
      couponNo: normalizeCoupon(parsed.couponNo),
      shoppingWorthPkr: parsed.shoppingWorthPkr,
      invoicesInput: parsed.invoicesInput.trim(),
      consentConfirmed: parsed.consentConfirmed,
    });
    router.push('/(ba)/review');
  });

  const twoCol = layout.useTwoColumnForm;

  return (
    <AdaptiveBaShell activeTab="register" showNav={false}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingHorizontal: layout.horizontalPadding },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Top navigation & progress */}
          <View style={styles.topBar}>
            <Pressable
              onPress={handleCancel}
              style={({ pressed }) => [
                styles.backLink,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Cancel registration and return to dashboard"
            >
              <ArrowLeft size={16} color={colors.ink} />
              <Text style={styles.backText}>Dashboard</Text>
            </Pressable>
            <Text style={styles.stepEyebrow}>STEP 1 OF 2</Text>
          </View>

          <View style={styles.progressTrack}>
            <View style={[styles.progressBar, styles.progressActive]} />
            <View style={[styles.progressBar, styles.progressInactive]} />
          </View>

          <View style={styles.headingBlock}>
            <Text style={styles.title}>New customer registration</Text>
            <Text style={styles.subtitle}>
              Enter accurate customer, coupon, and purchase details before
              final review.
            </Text>
          </View>

          <View style={styles.formCard}>
            {/* Row 1: Customer Name + CNIC */}
            <View style={[styles.row, twoCol && styles.rowTwoCol]}>
              <View style={[styles.field, twoCol && styles.fieldHalf]}>
                <Text style={styles.label}>Customer full name *</Text>
                <Controller
                  control={control}
                  name="customerName"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                      style={[
                        styles.input,
                        errors.customerName && styles.inputError,
                      ]}
                      placeholder="e.g. Ayesha Tariq"
                      placeholderTextColor={colors.placeholder}
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      autoCapitalize="words"
                      autoCorrect={false}
                      returnKeyType="next"
                    />
                  )}
                />
                {errors.customerName ? (
                  <Text style={styles.errorText}>
                    {errors.customerName.message}
                  </Text>
                ) : null}
              </View>

              <View style={[styles.field, twoCol && styles.fieldHalf]}>
                <Text style={styles.label}>CNIC number *</Text>
                <Controller
                  control={control}
                  name="cnic"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                      style={[
                        styles.input,
                        styles.monoInput,
                        errors.cnic && styles.inputError,
                      ]}
                      placeholder="00000-0000000-0"
                      placeholderTextColor={colors.placeholder}
                      value={value}
                      onChangeText={(text) => onChange(formatCnicInput(text))}
                      onBlur={onBlur}
                      keyboardType="number-pad"
                      maxLength={15}
                      autoCorrect={false}
                    />
                  )}
                />
                {errors.cnic ? (
                  <Text style={styles.errorText}>{errors.cnic.message}</Text>
                ) : (
                  <Text style={styles.helperText}>
                    13-digit Pakistani CNIC format · encrypted on server
                  </Text>
                )}
              </View>
            </View>

            {/* Row 2: Email + Coupon No */}
            <View style={[styles.row, twoCol && styles.rowTwoCol]}>
              <View style={[styles.field, twoCol && styles.fieldHalf]}>
                <Text style={styles.label}>Email address *</Text>
                <Controller
                  control={control}
                  name="email"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                      style={[styles.input, errors.email && styles.inputError]}
                      placeholder="customer@example.com"
                      placeholderTextColor={colors.placeholder}
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                  )}
                />
                {errors.email ? (
                  <Text style={styles.errorText}>{errors.email.message}</Text>
                ) : null}
              </View>

              <View style={[styles.field, twoCol && styles.fieldHalf]}>
                <Text style={styles.label}>Coupon number *</Text>
                <Controller
                  control={control}
                  name="couponNo"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                      style={[
                        styles.input,
                        errors.couponNo && styles.inputError,
                      ]}
                      placeholder="e.g. CPN-1042"
                      placeholderTextColor={colors.placeholder}
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      autoCapitalize="characters"
                      autoCorrect={false}
                    />
                  )}
                />
                {errors.couponNo ? (
                  <Text style={styles.errorText}>
                    {errors.couponNo.message}
                  </Text>
                ) : (
                  <Text style={styles.helperText}>
                    Manual entry required · duplicate coupon numbers allowed
                  </Text>
                )}
              </View>
            </View>

            {/* Row 3: Shopping Worth + Invoices */}
            <View style={[styles.row, twoCol && styles.rowTwoCol]}>
              <View style={[styles.field, twoCol && styles.fieldHalf]}>
                <Text style={styles.label}>Shopping worth (PKR) *</Text>
                <Controller
                  control={control}
                  name="shoppingWorthPkr"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                      style={[
                        styles.input,
                        errors.shoppingWorthPkr && styles.inputError,
                      ]}
                      placeholder="e.g. 25000"
                      placeholderTextColor={colors.placeholder}
                      value={value === undefined ? '' : String(value)}
                      onChangeText={(text) =>
                        onChange(text.replace(/[^0-9.]/g, ''))
                      }
                      onBlur={onBlur}
                      keyboardType="decimal-pad"
                    />
                  )}
                />
                {errors.shoppingWorthPkr ? (
                  <Text style={styles.errorText}>
                    {errors.shoppingWorthPkr.message}
                  </Text>
                ) : null}
              </View>

              <View style={[styles.field, twoCol && styles.fieldHalf]}>
                <Text style={styles.label}>Invoice number(s) *</Text>
                <Controller
                  control={control}
                  name="invoicesInput"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                      style={[
                        styles.input,
                        errors.invoicesInput && styles.inputError,
                      ]}
                      placeholder="e.g. INV-8821, INV-8822"
                      placeholderTextColor={colors.placeholder}
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      autoCapitalize="characters"
                      autoCorrect={false}
                    />
                  )}
                />
                {errors.invoicesInput ? (
                  <Text style={styles.errorText}>
                    {errors.invoicesInput.message}
                  </Text>
                ) : (
                  <Text style={styles.helperText}>
                    Separate multiple invoices with commas · globally unique
                  </Text>
                )}
              </View>
            </View>

            {/* Mandatory Consent Confirmation */}
            <Controller
              control={control}
              name="consentConfirmed"
              render={({ field: { onChange, value } }) => (
                <View style={styles.consentWrap}>
                  <Pressable
                    onPress={() => onChange(!value)}
                    style={[
                      styles.consentBox,
                      value && styles.consentBoxChecked,
                      errors.consentConfirmed && styles.consentBoxError,
                    ]}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: value }}
                  >
                    <View
                      style={[
                        styles.checkbox,
                        value && styles.checkboxChecked,
                      ]}
                    >
                      {value ? (
                        <Check size={14} color={colors.white} strokeWidth={3} />
                      ) : null}
                    </View>
                    <Text style={styles.consentText}>
                      I confirm the customer has provided consent to record
                      their personal and purchase details for the Dolmen Mall
                      Lahore campaign.
                    </Text>
                  </Pressable>
                  {errors.consentConfirmed ? (
                    <Text style={styles.errorText}>
                      {errors.consentConfirmed.message}
                    </Text>
                  ) : null}
                </View>
              )}
            />

            {/* Actions */}
            <View style={styles.actionsRow}>
              <Pressable
                onPress={handleCancel}
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryBtnText}>Cancel</Text>
              </Pressable>

              <Pressable
                onPress={() => void onContinueToReview()}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  pressed && styles.primaryBtnPressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Review registration details"
              >
                <Text style={styles.primaryBtnText}>Review details</Text>
                <ArrowRight size={17} color={colors.white} />
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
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
  progressInactive: {
    backgroundColor: colors.stepOff,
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
  formCard: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    padding: 18,
    gap: 14,
  },
  row: {
    gap: 14,
  },
  rowTwoCol: {
    flexDirection: 'row',
    gap: 16,
  },
  field: {
    gap: 6,
  },
  fieldHalf: {
    flex: 1,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.ink,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    fontSize: 15,
    color: colors.ink,
    backgroundColor: colors.white,
  },
  monoInput: {
    fontFamily: 'monospace',
    letterSpacing: 0.4,
  },
  inputError: {
    borderColor: colors.danger,
    backgroundColor: colors.dangerBg,
  },
  helperText: {
    fontSize: 11,
    color: colors.muted,
    lineHeight: 15,
  },
  errorText: {
    fontSize: 12,
    color: colors.danger,
    fontWeight: '600',
    lineHeight: 16,
  },
  consentWrap: {
    gap: 6,
    marginTop: 4,
  },
  consentBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    padding: 14,
  },
  consentBoxChecked: {
    borderColor: colors.teal,
    backgroundColor: colors.mintSoft,
  },
  consentBoxError: {
    borderColor: colors.danger,
    backgroundColor: colors.dangerBg,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.8,
    borderColor: colors.inputBorder,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxChecked: {
    backgroundColor: colors.teal,
    borderColor: colors.teal,
  },
  consentText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: colors.ink,
    fontWeight: '500',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 6,
  },
  secondaryBtn: {
    minHeight: 50,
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
    minHeight: 50,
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
  pressed: {
    opacity: 0.78,
  },
});
