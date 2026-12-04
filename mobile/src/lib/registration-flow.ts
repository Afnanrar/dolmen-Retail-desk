import type { RegistrationDraft, RegistrationRecord } from '@/types/domain';

export type RegistrationFlowPhase = 'editing' | 'submitted';

export interface RegistrationFlowState {
  phase: RegistrationFlowPhase;
  formVersion: number;
  draft: RegistrationDraft | null;
  savedRecord: RegistrationRecord | null;
  selectedRecord: RegistrationRecord | null;
  idempotencyKey: string;
}

export interface RegistrationFormDefaults {
  customerName: string;
  cnic: string;
  email: string;
  couponNo: string;
  shoppingWorthPkr: string;
  invoicesInput: string;
  consentConfirmed: boolean;
}

export const EMPTY_REGISTRATION_FORM_DEFAULTS: RegistrationFormDefaults = {
  customerName: '',
  cnic: '',
  email: '',
  couponNo: '',
  shoppingWorthPkr: '',
  invoicesInput: '',
  consentConfirmed: false,
};

export function buildRegistrationFormDefaults(
  draft: RegistrationDraft | null
): RegistrationFormDefaults {
  if (!draft) {
    return { ...EMPTY_REGISTRATION_FORM_DEFAULTS };
  }
  return {
    customerName: draft.customerName,
    cnic: draft.cnic,
    email: draft.email,
    couponNo: draft.couponNo,
    shoppingWorthPkr: Number.isFinite(draft.shoppingWorthPkr)
      ? String(draft.shoppingWorthPkr)
      : '',
    invoicesInput: draft.invoicesInput,
    consentConfirmed: draft.consentConfirmed,
  };
}

/**
 * Pure state reducer for the in-memory registration workflow.
 * Guarantees:
 *   - Draft & idempotencyKey are preserved when returning from Review or after failed submit.
 *   - On authoritative server save, draft is atomically wiped, phase becomes 'submitted',
 *     and formVersion increments so any mounted form resets completely.
 *   - Starting a new registration or clearing sensitive state increments formVersion and
 *     mints a fresh idempotencyKey.
 */
export function transitionSetDraft(
  state: RegistrationFlowState,
  nextDraft: RegistrationDraft
): RegistrationFlowState {
  return {
    ...state,
    phase: 'editing',
    draft: nextDraft,
  };
}

export function transitionMarkSubmitted(
  state: RegistrationFlowState,
  record: RegistrationRecord
): RegistrationFlowState {
  return {
    ...state,
    phase: 'submitted',
    formVersion: state.formVersion + 1,
    draft: null,
    savedRecord: record,
  };
}

export function transitionStartNewRegistration(
  state: RegistrationFlowState,
  nextIdempotencyKey: string
): RegistrationFlowState {
  return {
    ...state,
    phase: 'editing',
    formVersion: state.formVersion + 1,
    draft: null,
    savedRecord: null,
    idempotencyKey: nextIdempotencyKey,
  };
}

export function transitionClearAllSensitive(
  state: RegistrationFlowState,
  nextIdempotencyKey: string
): RegistrationFlowState {
  return {
    phase: 'editing',
    formVersion: state.formVersion + 1,
    draft: null,
    savedRecord: null,
    selectedRecord: null,
    idempotencyKey: nextIdempotencyKey,
  };
}

/**
 * Resolves whether ReviewScreen should redirect when draft is absent.
 * Prevents the Phase 8 race condition where clearing `draft` on successful save
 * triggered `router.replace('/(ba)/register')` before navigation to `/(ba)/success` settled.
 */
export function getReviewScreenGuardRedirect(params: {
  draft: RegistrationDraft | null;
  phase: RegistrationFlowPhase;
  savedRecord: RegistrationRecord | null;
  hasNavigatedToSuccess: boolean;
}): '/(ba)/register' | '/(ba)/success' | null {
  if (params.hasNavigatedToSuccess) {
    return null;
  }
  if (params.phase === 'submitted' && params.savedRecord) {
    return '/(ba)/success';
  }
  if (!params.draft) {
    return '/(ba)/register';
  }
  return null;
}

/**
 * Computes safe horizontal container padding accounting for left/right display
 * cutouts and 3-button Android navigation bars in both landscape orientations.
 */
export function computeSafeHorizontalPadding(
  basePadding: number,
  insetLeft: number,
  insetRight: number
): { paddingLeft: number; paddingRight: number } {
  const safeBase = Math.max(0, basePadding);
  return {
    paddingLeft: safeBase + Math.max(0, insetLeft),
    paddingRight: safeBase + Math.max(0, insetRight),
  };
}

export interface StackNavigationStateLike {
  stale?: boolean;
  type?: string;
  key?: string;
  index: number;
  routeNames?: string[];
  routeKeySeq?: number;
  routes: Array<{ key?: string; name: string; params?: Record<string, unknown> }>;
  [extra: string]: unknown;
}

/**
 * Builds a complete, non-partial navigation RESET state compatible with
 * Expo Router 58 / React Navigation v7 (`BaseRouter` requires `stale: false`,
 * `key`, `index`, `routeNames`, and `routeKeySeq` on RESET payloads).
 *
 * Preserves the existing `index` route key so Dashboard never flickers or
 * remounts, while atomically removing `register` and `review` from the stack.
 */
export function buildBaStackResetState(
  currentState: StackNavigationStateLike | null | undefined,
  target: 'index' | 'success' | 'register'
): StackNavigationStateLike | null {
  if (
    !currentState ||
    currentState.stale !== false ||
    typeof currentState.key !== 'string' ||
    !Array.isArray(currentState.routeNames) ||
    !currentState.routeNames.includes('index') ||
    !currentState.routeNames.includes(target)
  ) {
    return null;
  }

  const existingIndexRoute = currentState.routes.find(
    (route) => route.name === 'index'
  );
  const indexEntry = existingIndexRoute
    ? { key: existingIndexRoute.key, name: 'index', params: existingIndexRoute.params }
    : { name: 'index' };

  if (target === 'index') {
    return {
      ...currentState,
      stale: false,
      index: 0,
      routes: [indexEntry],
    };
  }

  return {
    ...currentState,
    stale: false,
    index: 1,
    routes: [indexEntry, { name: target }],
  };
}
