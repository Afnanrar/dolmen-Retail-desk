'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  ShoppingBag,
  User,
} from 'lucide-react';
import { MobileShell } from '@/components/ba/MobileShell';
import { StatusPill } from '@/components/ui/StatusPill';
import { formatKarachiDateTime, formatPkr } from '@/lib/format';
import {
  formatCnicInput,
  maskCnic,
  parseAndNormalizeInvoices,
  registrationFormSchema,
  type ParsedRegistrationForm,
  type RegistrationFormValues,
} from '@/lib/validation/registration';
import type { RegistrationRecord, StaffProfile } from '@/types/domain';

type WizardStep = 'form' | 'review' | 'success';

interface RegistrationWizardClientProps {
  staff: StaffProfile;
  isDemoMode: boolean;
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function RegistrationWizardClient({
  staff,
  isDemoMode,
}: RegistrationWizardClientProps) {
  const router = useRouter();
  const [step, setStep] = useState<WizardStep>('form');
  const [draft, setDraft] = useState<ParsedRegistrationForm | null>(null);
  const [savedRecord, setSavedRecord] = useState<RegistrationRecord | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // One idempotency key per registration attempt; regenerated only when starting a new entry
  const idempotencyKeyRef = useRef<string>(generateIdempotencyKey());
  const inFlightRef = useRef<boolean>(false);

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<RegistrationFormValues, unknown, ParsedRegistrationForm>({
    resolver: zodResolver(registrationFormSchema),
    mode: 'onBlur',
    defaultValues: {
      customerName: '',
      cnic: '',
      email: '',
      couponNo: '',
      shoppingWorthPkr: '',
      invoicesInput: '',
      consentConfirmed: false,
    },
  });

  function handleProceedToReview(values: ParsedRegistrationForm) {
    setSubmitError(null);
    setDraft(values);
    setStep('review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleConfirmSubmit() {
    if (!draft || inFlightRef.current) return;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSubmitError(
        'You appear to be offline. Reconnect to the internet before submitting — customer data is never stored offline.'
      );
      return;
    }

    inFlightRef.current = true;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const res = await fetch('/api/registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: idempotencyKeyRef.current,
          customerName: draft.customerName,
          cnic: draft.cnic,
          email: draft.email,
          couponNo: draft.couponNo,
          shoppingWorthPkr: draft.shoppingWorthPkr,
          invoicesInput: draft.invoicesInput,
          consentConfirmed: draft.consentConfirmed,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.record) {
        setSubmitError(
          data.error ||
            'Could not save the registration. Please check the details and try again.'
        );
        return;
      }

      // Only show confirmation AFTER server/database transaction succeeded
      setSavedRecord(data.record as RegistrationRecord);
      setStep('success');
      router.refresh();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setSubmitError(
        'Network error while submitting. No confirmation was issued — tap "Confirm & submit" to safely retry without creating duplicates.'
      );
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  }

  function handleStartNext() {
    idempotencyKeyRef.current = generateIdempotencyKey();
    setDraft(null);
    setSavedRecord(null);
    setSubmitError(null);
    reset({
      customerName: '',
      cnic: '',
      email: '',
      couponNo: '',
      shoppingWorthPkr: '',
      invoicesInput: '',
      consentConfirmed: false,
    });
    setStep('form');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  if (step === 'success' && savedRecord) {
    return (
      <MobileShell staff={staff} showNav={false}>
        <div className="text-center pt-7 pb-6">
          <div className="rd-success-icon">
            <Check size={36} strokeWidth={2.2} />
          </div>
          <div
            className="rd-eyebrow mt-6 mb-1.5"
            style={{ color: 'var(--teal)' }}
          >
            Registration completed
          </div>
          <h1 className="rd-h1">Successfully saved!</h1>
          <p className="rd-muted text-[12px] mt-2 max-w-[260px] mx-auto">
            {isDemoMode
              ? 'The registration has been recorded in this isolated demo session.'
              : 'The registration has been securely saved and linked to your staff account.'}
          </p>
        </div>

        <div className="rd-card">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="rd-eyebrow">Registration reference</div>
              <h2 className="rd-h2 mt-1">{savedRecord.registrationRef}</h2>
            </div>
            <StatusPill label="Submitted" />
          </div>

          <div className="border-t border-[var(--line)] my-3.5" />

          <div className="rd-review-line">
            <span className="rd-muted">Customer</span>
            <b className="text-right break-words">{savedRecord.customerName}</b>
          </div>
          <div className="rd-review-line">
            <span className="rd-muted">Coupon number</span>
            <b>{savedRecord.couponNo}</b>
          </div>
          <div className="rd-review-line">
            <span className="rd-muted">Invoice(s)</span>
            <b className="text-right break-words">
              {savedRecord.invoices.join(', ')}
            </b>
          </div>
          <div className="rd-review-line">
            <span className="rd-muted">Shopping worth</span>
            <b>{formatPkr(savedRecord.shoppingWorthPkr)}</b>
          </div>
          <div className="rd-review-line">
            <span className="rd-muted">Submitted by</span>
            <b>
              {savedRecord.submittedByCode} · {savedRecord.submittedByName}
            </b>
          </div>
          <div className="rd-review-line">
            <span className="rd-muted">Timestamp</span>
            <b>{formatKarachiDateTime(savedRecord.submittedAt)}</b>
          </div>
        </div>

        <div className="grid gap-3 mt-5">
          <button
            type="button"
            className="rd-btn rd-btn-full"
            onClick={handleStartNext}
          >
            <Plus size={18} />
            Register next customer
          </button>
          <Link href="/ba" className="rd-btn rd-btn-secondary rd-btn-full">
            Back to dashboard
          </Link>
        </div>

        {isDemoMode ? (
          <div className="text-center text-[10px] text-[var(--muted)] mt-5">
            Demo mode active · Synthetic in-memory workspace
          </div>
        ) : null}
      </MobileShell>
    );
  }

  if (step === 'review' && draft) {
    const normalizedInvoices = parseAndNormalizeInvoices(draft.invoicesInput);

    return (
      <MobileShell staff={staff} showNav={false}>
        <button
          type="button"
          onClick={() => {
            setSubmitError(null);
            setStep('form');
          }}
          className="inline-flex items-center gap-1.5 bg-transparent text-[var(--muted)] text-[12px] font-semibold p-0"
        >
          <ArrowLeft size={16} />
          Edit details
        </button>

        <div className="flex items-center justify-between gap-2 mt-3">
          <h1 className="rd-h1">Review details</h1>
          <span className="rd-eyebrow">Step 2 of 2</span>
        </div>

        <div className="rd-steps" aria-hidden="true">
          <span className="rd-step-on" />
          <span className="rd-step-on" />
        </div>

        <p className="rd-muted text-[12px] mb-3.5">
          Confirm the information before saving the registration.
        </p>

        <div className="rd-card">
          <div className="rd-section-label">
            <User size={16} />
            Customer information
          </div>
          <div className="rd-review-line">
            <span className="rd-muted">Full name</span>
            <b className="text-right break-words">{draft.customerName}</b>
          </div>
          <div className="rd-review-line">
            <span className="rd-muted">CNIC</span>
            <b className="font-mono text-[12px]">{maskCnic(draft.cnic)}</b>
          </div>
          <div className="rd-review-line">
            <span className="rd-muted">Email</span>
            <b className="text-right break-all">{draft.email}</b>
          </div>
        </div>

        <div className="rd-card mt-3">
          <div className="rd-section-label">
            <ShoppingBag size={16} />
            Shopping information
          </div>
          <div className="rd-review-line">
            <span className="rd-muted">Coupon</span>
            <b>{draft.couponNo}</b>
          </div>
          <div className="rd-review-line">
            <span className="rd-muted">Invoice(s)</span>
            <b className="text-right break-words">
              {normalizedInvoices.join(', ')}
            </b>
          </div>
          <div className="rd-review-line">
            <span className="rd-muted">Shopping worth</span>
            <b>{formatPkr(draft.shoppingWorthPkr)}</b>
          </div>
        </div>

        <div className="rd-notice my-3.5">
          <Check size={15} className="shrink-0 mt-0.5" />
          <span>
            Customer consent recorded. The registration will be linked to your
            staff account ({staff.staffCode}).
          </span>
        </div>

        {submitError ? (
          <div className="rd-notice rd-notice-danger mb-3.5" role="alert">
            <span>{submitError}</span>
          </div>
        ) : null}

        <div className="grid gap-2.5">
          <button
            type="button"
            className="rd-btn rd-btn-full"
            onClick={handleConfirmSubmit}
            disabled={submitting}
          >
            {submitting ? 'Saving registration...' : 'Confirm & submit'}
            {!submitting ? <Check size={17} /> : null}
          </button>
          <button
            type="button"
            className="rd-btn rd-btn-secondary rd-btn-full"
            onClick={() => {
              setSubmitError(null);
              setStep('form');
            }}
            disabled={submitting}
          >
            Edit information
          </button>
        </div>
      </MobileShell>
    );
  }

  return (
    <MobileShell staff={staff} showNav={false}>
      <Link
        href="/ba"
        className="inline-flex items-center gap-1.5 text-[var(--muted)] text-[12px] font-semibold no-underline"
      >
        <ArrowLeft size={16} />
        Dashboard
      </Link>

      <div className="flex items-center justify-between gap-2 mt-2.5">
        <h1 className="rd-h1">New registration</h1>
        <span className="rd-eyebrow">Step 1 of 2</span>
      </div>

      <div className="rd-steps" aria-hidden="true">
        <span className="rd-step-on" />
        <span />
      </div>

      <form
        className="grid gap-3"
        onSubmit={handleSubmit(handleProceedToReview)}
        noValidate
      >
        <div className="rd-card p-3.5 grid gap-2.5">
          <div className="rd-section-label pb-0">
            <User size={16} />
            Customer information
          </div>

          <label className="rd-field gap-1">
            <span className="text-[11px] font-semibold">
              Full name <span style={{ color: 'var(--teal)' }}>*</span>
            </span>
            <input
              type="text"
              placeholder="e.g. Ayesha Khan"
              autoComplete="off"
              className={`rd-input h-[44px] ${errors.customerName ? 'rd-input-error' : ''}`}
              {...register('customerName')}
            />
            {errors.customerName ? (
              <span className="rd-error-text">{errors.customerName.message}</span>
            ) : null}
          </label>

          <label className="rd-field gap-1">
            <span className="text-[11px] font-semibold">
              CNIC number <span style={{ color: 'var(--teal)' }}>*</span>
            </span>
            <input
              type="text"
              inputMode="numeric"
              maxLength={15}
              placeholder="00000-0000000-0"
              autoComplete="off"
              className={`rd-input h-[44px] ${errors.cnic ? 'rd-input-error' : ''}`}
              {...register('cnic', {
                onChange: (e) => {
                  const formatted = formatCnicInput(e.target.value);
                  setValue('cnic', formatted, { shouldValidate: false });
                },
              })}
            />
            {errors.cnic ? (
              <span className="rd-error-text">{errors.cnic.message}</span>
            ) : (
              <small className="rd-muted text-[9.5px]">
                13-digit format check only; encrypted upon submission.
              </small>
            )}
          </label>

          <label className="rd-field gap-1">
            <span className="text-[11px] font-semibold">
              Email address <span style={{ color: 'var(--teal)' }}>*</span>
            </span>
            <input
              type="email"
              placeholder="name@example.com"
              autoComplete="off"
              className={`rd-input h-[44px] ${errors.email ? 'rd-input-error' : ''}`}
              {...register('email')}
            />
            {errors.email ? (
              <span className="rd-error-text">{errors.email.message}</span>
            ) : null}
          </label>
        </div>

        <div className="rd-card p-3.5 grid gap-2.5">
          <div className="rd-section-label pb-0">
            <ShoppingBag size={16} />
            Shopping information
          </div>

          <label className="rd-field gap-1">
            <span className="text-[11px] font-semibold">
              Coupon number <span style={{ color: 'var(--teal)' }}>*</span>
            </span>
            <input
              type="text"
              placeholder="DM-1049"
              autoComplete="off"
              className={`rd-input h-[44px] uppercase ${errors.couponNo ? 'rd-input-error' : ''}`}
              {...register('couponNo')}
            />
            {errors.couponNo ? (
              <span className="rd-error-text">{errors.couponNo.message}</span>
            ) : null}
          </label>

          <label className="rd-field gap-1">
            <span className="text-[11px] font-semibold">
              Shopping worth (PKR){' '}
              <span style={{ color: 'var(--teal)' }}>*</span>
            </span>
            <input
              type="number"
              inputMode="decimal"
              min="0.01"
              step="0.01"
              placeholder="0"
              className={`rd-input h-[44px] ${errors.shoppingWorthPkr ? 'rd-input-error' : ''}`}
              {...register('shoppingWorthPkr')}
            />
            {errors.shoppingWorthPkr ? (
              <span className="rd-error-text">
                {errors.shoppingWorthPkr.message}
              </span>
            ) : null}
          </label>

          <label className="rd-field gap-1">
            <span className="text-[11px] font-semibold">
              Invoice number(s) <span style={{ color: 'var(--teal)' }}>*</span>
            </span>
            <input
              type="text"
              placeholder="INV-2081, INV-2082"
              autoComplete="off"
              className={`rd-input h-[44px] uppercase ${errors.invoicesInput ? 'rd-input-error' : ''}`}
              {...register('invoicesInput')}
            />
            {errors.invoicesInput ? (
              <span className="rd-error-text">
                {errors.invoicesInput.message}
              </span>
            ) : (
              <small className="rd-muted text-[10px]">
                Separate multiple invoice numbers with commas.
              </small>
            )}
          </label>
        </div>

        <label className="flex items-start gap-2 text-[11px] text-[var(--muted)] cursor-pointer">
          <input
            type="checkbox"
            className="w-4 h-4 accent-[#006b61] shrink-0 mt-0.5"
            {...register('consentConfirmed')}
          />
          <span>
            Customer agrees to use of these details for coupon registration and
            campaign reporting.
          </span>
        </label>
        {errors.consentConfirmed ? (
          <div className="rd-error-text" role="alert">
            {errors.consentConfirmed.message}
          </div>
        ) : null}

        <button type="submit" className="rd-btn rd-btn-full">
          Review registration
          <ArrowRight size={17} />
        </button>
      </form>
    </MobileShell>
  );
}
