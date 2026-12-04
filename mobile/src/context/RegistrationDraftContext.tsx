import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import * as Crypto from 'expo-crypto';
import {
  transitionClearAllSensitive,
  transitionMarkSubmitted,
  transitionSetDraft,
  transitionStartNewRegistration,
  type RegistrationFlowPhase,
  type RegistrationFlowState,
} from '@/lib/registration-flow';
import type { RegistrationDraft, RegistrationRecord } from '@/types/domain';

interface RegistrationDraftContextValue {
  phase: RegistrationFlowPhase;
  formVersion: number;
  draft: RegistrationDraft | null;
  idempotencyKey: string;
  savedRecord: RegistrationRecord | null;
  selectedRecord: RegistrationRecord | null;
  setDraft: (draft: RegistrationDraft) => void;
  setSavedRecordAndClearDraft: (record: RegistrationRecord) => void;
  startNewRegistration: () => void;
  setSelectedRecord: (record: RegistrationRecord | null) => void;
  clearAllSensitiveState: () => void;
}

const RegistrationDraftContext =
  createContext<RegistrationDraftContextValue | null>(null);

function newIdempotencyKey(): string {
  return Crypto.randomUUID();
}

/**
 * Strictly IN-MEMORY workflow store for customer registration drafts.
 * Customer CNIC, email, and invoice inputs are NEVER persisted to local device
 * storage, SQLite, AsyncStorage, or SecureStore. All sensitive data is wiped
 * immediately after authoritative server confirmation, logout, or session expiry.
 */
export function RegistrationDraftProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [flow, setFlow] = useState<RegistrationFlowState>(() => ({
    phase: 'editing',
    formVersion: 1,
    draft: null,
    savedRecord: null,
    selectedRecord: null,
    idempotencyKey: newIdempotencyKey(),
  }));

  const setDraft = useCallback((nextDraft: RegistrationDraft) => {
    setFlow((prev) => transitionSetDraft(prev, nextDraft));
  }, []);

  const setSavedRecordAndClearDraft = useCallback(
    (record: RegistrationRecord) => {
      // Atomically store authoritative record, wipe plaintext draft, mark submitted,
      // and bump formVersion so any form state resets cleanly.
      setFlow((prev) => transitionMarkSubmitted(prev, record));
    },
    []
  );

  const startNewRegistration = useCallback(() => {
    setFlow((prev) =>
      transitionStartNewRegistration(prev, newIdempotencyKey())
    );
  }, []);

  const setSelectedRecord = useCallback((record: RegistrationRecord | null) => {
    setFlow((prev) => ({ ...prev, selectedRecord: record }));
  }, []);

  const clearAllSensitiveState = useCallback(() => {
    setFlow((prev) => transitionClearAllSensitive(prev, newIdempotencyKey()));
  }, []);

  const value = useMemo<RegistrationDraftContextValue>(
    () => ({
      phase: flow.phase,
      formVersion: flow.formVersion,
      draft: flow.draft,
      idempotencyKey: flow.idempotencyKey,
      savedRecord: flow.savedRecord,
      selectedRecord: flow.selectedRecord,
      setDraft,
      setSavedRecordAndClearDraft,
      startNewRegistration,
      setSelectedRecord,
      clearAllSensitiveState,
    }),
    [
      flow,
      setDraft,
      setSavedRecordAndClearDraft,
      startNewRegistration,
      setSelectedRecord,
      clearAllSensitiveState,
    ]
  );

  return (
    <RegistrationDraftContext.Provider value={value}>
      {children}
    </RegistrationDraftContext.Provider>
  );
}

export function useRegistrationDraft(): RegistrationDraftContextValue {
  const ctx = useContext(RegistrationDraftContext);
  if (!ctx) {
    throw new Error(
      'useRegistrationDraft must be used inside RegistrationDraftProvider'
    );
  }
  return ctx;
}
