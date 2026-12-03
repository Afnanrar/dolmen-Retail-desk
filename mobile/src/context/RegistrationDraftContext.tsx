import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import * as Crypto from 'expo-crypto';
import type { RegistrationDraft, RegistrationRecord } from '@/types/domain';

interface RegistrationDraftContextValue {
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
  const [draft, setDraftState] = useState<RegistrationDraft | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    newIdempotencyKey()
  );
  const [savedRecord, setSavedRecord] = useState<RegistrationRecord | null>(
    null
  );
  const [selectedRecord, setSelectedRecord] =
    useState<RegistrationRecord | null>(null);

  const setDraft = useCallback((nextDraft: RegistrationDraft) => {
    setDraftState(nextDraft);
  }, []);

  const setSavedRecordAndClearDraft = useCallback(
    (record: RegistrationRecord) => {
      setSavedRecord(record);
      // Immediately clear plaintext CNIC and sensitive form inputs from memory
      setDraftState(null);
    },
    []
  );

  const startNewRegistration = useCallback(() => {
    setDraftState(null);
    setSavedRecord(null);
    setIdempotencyKey(newIdempotencyKey());
  }, []);

  const clearAllSensitiveState = useCallback(() => {
    setDraftState(null);
    setSavedRecord(null);
    setSelectedRecord(null);
    setIdempotencyKey(newIdempotencyKey());
  }, []);

  const value = useMemo<RegistrationDraftContextValue>(
    () => ({
      draft,
      idempotencyKey,
      savedRecord,
      selectedRecord,
      setDraft,
      setSavedRecordAndClearDraft,
      startNewRegistration,
      setSelectedRecord,
      clearAllSensitiveState,
    }),
    [
      draft,
      idempotencyKey,
      savedRecord,
      selectedRecord,
      setDraft,
      setSavedRecordAndClearDraft,
      startNewRegistration,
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
