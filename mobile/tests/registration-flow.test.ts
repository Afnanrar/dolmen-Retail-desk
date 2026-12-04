import { describe, expect, it, vi } from 'vitest';
import {
  EMPTY_REGISTRATION_FORM_DEFAULTS,
  buildBaStackResetState,
  buildRegistrationFormDefaults,
  computeSafeHorizontalPadding,
  getReviewScreenGuardRedirect,
  transitionClearAllSensitive,
  transitionMarkSubmitted,
  transitionSetDraft,
  transitionStartNewRegistration,
  type RegistrationFlowState,
  type StackNavigationStateLike,
} from '@/lib/registration-flow';
import type { RegistrationDraft, RegistrationRecord } from '@/types/domain';

const SAMPLE_DRAFT: RegistrationDraft = {
  customerName: 'Ayesha Tariq',
  cnic: '35202-1234567-1',
  email: 'ayesha@example.com',
  couponNo: 'CPN-1001',
  shoppingWorthPkr: 18500,
  invoicesInput: 'INV-1001, INV-1002',
  consentConfirmed: true,
};

const SAMPLE_RECORD: RegistrationRecord = {
  id: 'reg-uuid-1',
  registrationRef: 'REG-1255',
  customerName: 'Ayesha Tariq',
  cnicMasked: '•••••-•••••••-1',
  email: 'ayesha@example.com',
  couponNo: 'CPN-1001',
  couponNormalized: 'CPN-1001',
  shoppingWorthPkr: 18500,
  invoices: ['INV-1001', 'INV-1002'],
  consentConfirmed: true,
  status: 'submitted',
  submittedById: 'ba-uuid-1',
  submittedByCode: 'BA-01',
  submittedByName: 'Ayesha BA',
  submittedAt: '2026-12-04T10:00:00.000Z',
};

describe('Phase 9 Regression Tests — Registration Privacy, Confirmation Race & Safe-Area', () => {
  it('Bug 1: wipes plaintext CNIC/draft and bumps formVersion on submit, while preserving draft on pre-submit edit or failed submit', () => {
    const initial: RegistrationFlowState = {
      phase: 'editing',
      formVersion: 1,
      draft: null,
      savedRecord: null,
      selectedRecord: null,
      idempotencyKey: 'key-1',
    };

    // Entering Review stores draft and keeps same idempotencyKey
    const editing = transitionSetDraft(initial, SAMPLE_DRAFT);
    expect(editing.phase).toBe('editing');
    expect(editing.draft).toEqual(SAMPLE_DRAFT);
    expect(editing.idempotencyKey).toBe('key-1');
    // Returning from Review before submission or after a failed submission preserves all fields
    expect(buildRegistrationFormDefaults(editing.draft)).toEqual({
      customerName: 'Ayesha Tariq',
      cnic: '35202-1234567-1',
      email: 'ayesha@example.com',
      couponNo: 'CPN-1001',
      shoppingWorthPkr: '18500',
      invoicesInput: 'INV-1001, INV-1002',
      consentConfirmed: true,
    });

    // Authoritative server persistence atomically wipes draft and bumps formVersion
    const submitted = transitionMarkSubmitted(editing, SAMPLE_RECORD);
    expect(submitted.phase).toBe('submitted');
    expect(submitted.draft).toBeNull();
    expect(submitted.savedRecord?.registrationRef).toBe('REG-1255');
    expect(submitted.formVersion).toBe(2);
    expect(buildRegistrationFormDefaults(submitted.draft)).toEqual(
      EMPTY_REGISTRATION_FORM_DEFAULTS
    );

    // Starting next customer bumps formVersion again and mints fresh idempotencyKey
    const nextReg = transitionStartNewRegistration(submitted, 'key-2');
    expect(nextReg.phase).toBe('editing');
    expect(nextReg.draft).toBeNull();
    expect(nextReg.savedRecord).toBeNull();
    expect(nextReg.formVersion).toBe(3);
    expect(nextReg.idempotencyKey).toBe('key-2');

    // Logout / session expiry wipes everything including selectedRecord
    const cleared = transitionClearAllSensitive(
      { ...editing, selectedRecord: SAMPLE_RECORD },
      'key-3'
    );
    expect(cleared.draft).toBeNull();
    expect(cleared.savedRecord).toBeNull();
    expect(cleared.selectedRecord).toBeNull();
    expect(cleared.idempotencyKey).toBe('key-3');
  });

  it('Bug 2: prevents review.tsx guard from redirecting to /(ba)/register after authoritative save across repeated cycles', () => {
    // Direct access to Review with no draft and unsubmitted phase -> redirect to register
    expect(
      getReviewScreenGuardRedirect({
        draft: null,
        phase: 'editing',
        savedRecord: null,
        hasNavigatedToSuccess: false,
      })
    ).toBe('/(ba)/register');

    // Active draft on Review -> stay on Review (no redirect)
    expect(
      getReviewScreenGuardRedirect({
        draft: SAMPLE_DRAFT,
        phase: 'editing',
        savedRecord: null,
        hasNavigatedToSuccess: false,
      })
    ).toBeNull();

    // Immediately after server confirms save & clears draft while navigation to success is in-flight:
    // MUST NEVER redirect to /(ba)/register!
    for (let i = 0; i < 25; i += 1) {
      expect(
        getReviewScreenGuardRedirect({
          draft: null,
          phase: 'submitted',
          savedRecord: SAMPLE_RECORD,
          hasNavigatedToSuccess: true,
        })
      ).toBeNull();

      // Even if effect runs before ref flag was set, phase==='submitted' routes to success, NEVER register
      expect(
        getReviewScreenGuardRedirect({
          draft: null,
          phase: 'submitted',
          savedRecord: SAMPLE_RECORD,
          hasNavigatedToSuccess: false,
        })
      ).toBe('/(ba)/success');
    }
  });

  it('Bug 3: computes horizontal safe-area padding for both landscape rotations, 3-button nav, cutouts, and gesture nav', () => {
    // Smartphone landscape rotation 1 (3-button nav bar on right = 48dp)
    expect(computeSafeHorizontalPadding(32, 0, 48)).toEqual({
      paddingLeft: 32,
      paddingRight: 80,
    });

    // Smartphone landscape rotation 3 (3-button nav bar on left = 48dp, camera cutout on right = 28dp)
    expect(computeSafeHorizontalPadding(32, 48, 28)).toEqual({
      paddingLeft: 80,
      paddingRight: 60,
    });

    // Portrait / gesture navigation (no side nav insets)
    expect(computeSafeHorizontalPadding(24, 0, 0)).toEqual({
      paddingLeft: 24,
      paddingRight: 24,
    });

    // Defensive clamping against negative inputs
    expect(computeSafeHorizontalPadding(24, -10, -5)).toEqual({
      paddingLeft: 24,
      paddingRight: 24,
    });
  });

  it('Expo Router 58 StackRouter accepts buildBaStackResetState with zero warnings and removes register/review from stack', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      // Load the real installed expo-router StackRouter to verify complete-state RESET compatibility
      const { StackRouter } = await import(
        'expo-router/build/react-navigation/routers/StackRouter'
      );
      const stackRouter = StackRouter({});
      const opts = {
        routeNames: [
          'index',
          'register',
          'review',
          'success',
          'records',
          'record-detail',
          'profile',
        ],
        routeParamList: {},
        routeGetIdList: {},
      };

      const unwrap = (res: unknown): StackNavigationStateLike => {
        if (
          !res ||
          typeof res !== 'object' ||
          !('state' in res) ||
          !(res as { state?: unknown }).state
        ) {
          throw new Error(`Expected handled router action result, got: ${String(res)}`);
        }
        return (res as { state: StackNavigationStateLike }).state;
      };

      let state: StackNavigationStateLike = {
        stale: false,
        type: 'stack',
        key: 'stack-ba',
        index: 0,
        routeNames: opts.routeNames,
        routeKeySeq: 1,
        preloadedRoutes: [],
        routes: [{ key: 'stack-ba-index-1', name: 'index' }],
      };

      state = unwrap(
        stackRouter.getStateForAction(
          state as never,
          { type: 'PUSH', payload: { name: 'register' } } as never,
          opts
        )
      );
      state = unwrap(
        stackRouter.getStateForAction(
          state as never,
          { type: 'PUSH', payload: { name: 'review' } } as never,
          opts
        )
      );
      expect(state.routes.map((r) => r.name)).toEqual([
        'index',
        'register',
        'review',
      ]);

      // 1) Atomic post-submit transition to [index, success]
      const toSuccess = buildBaStackResetState(state, 'success');
      expect(toSuccess).not.toBeNull();
      const afterSuccess = unwrap(
        stackRouter.getStateForAction(
          state as never,
          { type: 'RESET', payload: toSuccess } as never,
          opts
        )
      );
      expect(afterSuccess.routes.map((r) => r.name)).toEqual([
        'index',
        'success',
      ]);
      expect(afterSuccess.routes[0]?.key).toBe('stack-ba-index-1');

      // 2) Hardware Back (GO_BACK) from success lands directly on Dashboard (index), never register!
      const afterBack = unwrap(
        stackRouter.getStateForAction(
          afterSuccess as never,
          { type: 'GO_BACK' } as never,
          opts
        )
      );
      expect(afterBack.routes.map((r) => r.name)).toEqual(['index']);

      // 3) Register next customer from success resets to [index, fresh register]
      const toNextRegister = buildBaStackResetState(afterSuccess, 'register');
      expect(toNextRegister).not.toBeNull();
      const afterNextReg = unwrap(
        stackRouter.getStateForAction(
          afterSuccess as never,
          { type: 'RESET', payload: toNextRegister } as never,
          opts
        )
      );
      expect(afterNextReg.routes.map((r) => r.name)).toEqual([
        'index',
        'register',
      ]);
      expect(afterNextReg.routes[1]?.key).not.toBe(state.routes[1]?.key);

      // 4) Zero React Navigation partial-reset warnings
      expect(warnSpy).not.toHaveBeenCalled();
    } finally {
      warnSpy.mockRestore();
    }
  });
});
