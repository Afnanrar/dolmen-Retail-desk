import React from 'react';
import { Stack } from 'expo-router';
import { colors } from '@/theme/tokens';

export default function BaStackLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="register" />
      <Stack.Screen name="review" />
      <Stack.Screen name="success" />
      <Stack.Screen name="records" />
      <Stack.Screen name="record-detail" />
      <Stack.Screen name="profile" />
    </Stack>
  );
}
