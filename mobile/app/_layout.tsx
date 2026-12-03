import React, { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { RegistrationDraftProvider } from '@/context/RegistrationDraftContext';
import { colors } from '@/theme/tokens';

void SplashScreen.preventAutoHideAsync().catch(() => {});

function AuthNavigationGate() {
  const { status } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (status === 'booting') return;

    void SplashScreen.hideAsync().catch(() => {});

    const first = segments[0];
    if (status === 'authenticated') {
      if (first !== '(ba)') {
        router.replace('/(ba)');
      }
      return;
    }

    if (status === 'session_expired') {
      if (first !== 'session-expired') {
        router.replace('/session-expired');
      }
      return;
    }

    if (first !== 'login') {
      router.replace('/login');
    }
  }, [router, segments, status]);

  return (
    <>
      <StatusBar style={status === 'booting' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'fade',
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="login" />
        <Stack.Screen name="session-expired" />
        <Stack.Screen name="(ba)" />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <RegistrationDraftProvider>
        <AuthProvider>
          <AuthNavigationGate />
        </AuthProvider>
      </RegistrationDraftProvider>
    </SafeAreaProvider>
  );
}
