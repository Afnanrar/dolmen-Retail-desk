import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { BrandMark } from '@/components/BrandMark';
import { getMobileConfig } from '@/config/env';
import { colors } from '@/theme/tokens';

export default function SplashBootScreen() {
  const { locationName, vendorName } = getMobileConfig();

  return (
    <View style={styles.root}>
      <View style={styles.ringOuter} />
      <View style={styles.ringInner} />
      <BrandMark inverted />
      <Text style={styles.location}>{locationName}</Text>
      <ActivityIndicator
        size="small"
        color={colors.accentDot}
        style={styles.spinner}
      />
      <Text style={styles.footer}>{vendorName}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  ringOuter: {
    position: 'absolute',
    width: 340,
    height: 340,
    borderRadius: 170,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  ringInner: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  location: {
    color: colors.navyBodyText,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 10,
  },
  spinner: {
    marginTop: 24,
  },
  footer: {
    position: 'absolute',
    bottom: 32,
    color: colors.navyEyebrow,
    fontSize: 11,
  },
});
