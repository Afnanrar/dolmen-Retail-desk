import type { ExpoConfig } from 'expo/config';

const APP_DISPLAY_NAME =
  process.env.EXPO_PUBLIC_BRAND_NAME?.trim() || 'Retail Desk';
const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL?.trim() ||
  'https://dolmen-retail-desk.branhox.workers.dev';
const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() || '';
const SUPABASE_ANON_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() || '';
const LOCATION_NAME =
  process.env.EXPO_PUBLIC_LOCATION_NAME?.trim() || 'Dolmen Mall Lahore';
const VENDOR_NAME =
  process.env.EXPO_PUBLIC_VENDOR_NAME?.trim() || 'BranHox Private Limited';

const config: ExpoConfig = {
  name: APP_DISPLAY_NAME,
  owner: 'branhox-private-limited',
  slug: 'retail-desk',
  scheme: 'retaildesk',
  version: '1.0.2',
  orientation: 'default',
  userInterfaceStyle: 'light',
  icon: './assets/icon.png',
  android: {
    package: 'com.branhox.retaildesk',
    versionCode: 3,
    allowBackup: false,
    softwareKeyboardLayoutMode: 'resize',
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      monochromeImage: './assets/adaptive-icon.png',
      backgroundColor: '#142d36',
    },
    // Strictly minimal permissions: HTTPS network & connectivity detection only.
    permissions: [
      'android.permission.INTERNET',
      'android.permission.ACCESS_NETWORK_STATE',
    ],
    blockedPermissions: [
      'android.permission.CAMERA',
      'android.permission.RECORD_AUDIO',
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.ACCESS_COARSE_LOCATION',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_MEDIA_VIDEO',
      'android.permission.SYSTEM_ALERT_WINDOW',
    ],
  },
  plugins: [
    'expo-router',
    [
      'expo-secure-store',
      {
        configureAndroidBackup: false,
      },
    ],
    [
      'expo-splash-screen',
      {
        backgroundColor: '#142d36',
        image: './assets/splash-icon.png',
        imageWidth: 160,
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  // Strictly PUBLIC client configuration ONLY.
  // NEVER place SUPABASE_SERVICE_ROLE_KEY, CNIC_ENCRYPTION_KEY, APP_HMAC_SECRET,
  // SUPABASE_DB_PASSWORD, or SUPABASE_ACCESS_TOKEN in mobile config.
  extra: {
    eas: {
      projectId: '2455fa6c-6a29-4d08-bf4b-d2e18cc1ce82',
    },
    apiBaseUrl: API_BASE_URL,
    supabaseUrl: SUPABASE_URL,
    supabaseAnonKey: SUPABASE_ANON_KEY,
    brandName: APP_DISPLAY_NAME,
    locationName: LOCATION_NAME,
    vendorName: VENDOR_NAME,
  },
};

export default config;
