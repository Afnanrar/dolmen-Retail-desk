'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Lock, MapPin, X } from 'lucide-react';
import { BrandMark } from '@/components/ui/BrandMark';
import { StatusPill } from '@/components/ui/StatusPill';
import { loginSchema } from '@/lib/validation/registration';
import type { BrandConfig } from '@/config/brand';
import type { z } from 'zod';

type LoginFormValues = z.infer<typeof loginSchema>;

interface LoginClientProps {
  brand: BrandConfig;
}

export function LoginClient({ brand }: LoginClientProps) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: brand.isDemoMode ? 'ba01@dolmen.demo' : '',
      password: brand.isDemoMode ? 'DemoBA!2026' : '',
    },
  });

  async function signInWithCredentials(email: string, password: string) {
    setServerError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setServerError(
          data.error || 'Unable to sign in. Verify your assigned credentials.'
        );
        return;
      }
      router.replace(data.redirectTo || '/ba');
      router.refresh();
    } catch {
      setServerError('Network error. Check your internet connection and retry.');
    }
  }

  async function onSubmit(values: LoginFormValues) {
    await signInWithCredentials(values.email, values.password);
  }

  async function handleAdminDemoSignIn() {
    if (!brand.isDemoMode) return;
    setPreviewLoading(true);
    await signInWithCredentials('admin@dolmen.demo', 'DemoAdmin!2026');
    setPreviewLoading(false);
  }

  return (
    <div className="rd-mobile rd-login-shell">
      <div className="flex items-center justify-between gap-2">
        <BrandMark />
        <StatusPill label="Staff portal" showDot={false} />
      </div>

      <div className="rd-login-visual">
        <div className="flex items-center gap-1.5 text-[11px] text-[#c2d7d2]">
          <MapPin size={15} />
          <span>{brand.locationName}</span>
        </div>
        <h1 className="text-[31px] leading-[1.12] tracking-[-1px] font-bold text-white max-w-[250px] mt-8">
          Good service starts here.
        </h1>
        <p className="text-[#c5d4d2] text-[12px] mt-2 max-w-[235px]">
          Register customers and track shopping activity in one place.
        </p>
      </div>

      <div className="grid gap-3">
        <div>
          <h2 className="text-[25px] leading-[1.15] tracking-[-0.8px] font-bold text-[var(--ink)]">
            Welcome back
          </h2>
          <p className="rd-muted text-[12px] mt-1">
            Sign in to your assigned staff account.
          </p>
        </div>

        <form className="grid gap-3" onSubmit={handleSubmit(onSubmit)} noValidate>
          <label className="rd-field">
            <span className="rd-field-label">Staff email</span>
            <input
              type="email"
              autoComplete="email"
              placeholder="name@company.com"
              className={`rd-input h-[46px] ${errors.email ? 'rd-input-error' : ''}`}
              {...register('email')}
            />
            {errors.email ? (
              <span className="rd-error-text">{errors.email.message}</span>
            ) : null}
          </label>

          <label className="rd-field">
            <span className="rd-field-label">Password</span>
            <input
              type="password"
              autoComplete="current-password"
              placeholder="Enter password"
              className={`rd-input h-[46px] ${errors.password ? 'rd-input-error' : ''}`}
              {...register('password')}
            />
            {errors.password ? (
              <span className="rd-error-text">{errors.password.message}</span>
            ) : null}
          </label>

          <div className="flex items-center justify-between gap-2">
            {brand.isDemoMode ? (
              <button
                type="button"
                onClick={() => {
                  setValue('email', 'ba01@dolmen.demo');
                  setValue('password', 'DemoBA!2026');
                  setServerError(null);
                }}
                className="inline-flex items-center gap-1 text-[10px] tracking-[0.2px] text-[var(--muted)] hover:text-[var(--teal)] bg-transparent p-0"
              >
                <Lock size={13} />
                Demo credentials
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 text-[10px] text-[var(--muted)]">
                <Lock size={13} />
                Assigned staff access only
              </span>
            )}

            <button
              type="button"
              onClick={() => setShowForgotModal(true)}
              className="text-[11px] font-semibold text-[var(--teal)] bg-transparent p-1"
            >
              Forgot password?
            </button>
          </div>

          {serverError ? (
            <div className="rd-notice rd-notice-danger" role="alert">
              <span>{serverError}</span>
            </div>
          ) : null}

          <button
            className="rd-btn rd-btn-full"
            type="submit"
            disabled={isSubmitting || previewLoading}
          >
            {isSubmitting ? 'Signing in...' : 'Sign in'}
            <ArrowRight size={17} />
          </button>
        </form>
      </div>

      <div className="grid gap-2.5 text-center">
        {brand.isDemoMode ? (
          <button
            type="button"
            className="rd-btn rd-btn-secondary rd-btn-full"
            onClick={handleAdminDemoSignIn}
            disabled={isSubmitting || previewLoading}
          >
            {previewLoading ? 'Opening admin dashboard...' : 'Preview admin dashboard'}
          </button>
        ) : null}
        <span className="text-[10px] tracking-[0.2px] text-[var(--muted)]">
          {brand.isDemoMode
            ? `Concept by BranHox · Demo mode (synthetic data only)`
            : `${brand.vendorName} · ${brand.locationName}`}
        </span>
      </div>

      {showForgotModal ? (
        <div
          className="rd-dialog-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-pw-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowForgotModal(false);
          }}
        >
          <div className="rd-dialog-card">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 id="forgot-pw-title" className="rd-h2">
                Staff password reset
              </h2>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-[var(--muted)] hover:bg-[#f3f6f5]"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-[13px] text-[var(--muted)] leading-relaxed">
              Public self-registration and unverified password resets are
              disabled for retail security. Please contact your Dolmen Mall
              Campaign Administrator to trigger a verified password reset or
              issue a temporary credential from the Team Management screen.
            </p>
            <button
              type="button"
              onClick={() => setShowForgotModal(false)}
              className="rd-btn rd-btn-full mt-4"
            >
              Understood
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
