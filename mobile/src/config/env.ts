import Constants from 'expo-constants';

interface PublicMobileConfig {
  apiBaseUrl: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  brandName: string;
  locationName: string;
  vendorName: string;
  appVersion: string;
}

interface ExtraConfig {
  apiBaseUrl?: string;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  brandName?: string;
  locationName?: string;
  vendorName?: string;
}

function assertHttpsInProduction(url: string, label: string): string {
  const cleaned = url.trim().replace(/\/+$/, '');
  if (!cleaned) return '';
  const isDev = typeof __DEV__ !== 'undefined' ? __DEV__ : false;
  if (!isDev && !cleaned.startsWith('https://')) {
    throw new Error(
      `Security error: ${label} must use HTTPS in production builds.`
    );
  }
  return cleaned;
}

export function getMobileConfig(): PublicMobileConfig {
  const extra = (Constants.expoConfig?.extra ?? {}) as ExtraConfig;

  const rawApiBase =
    process.env.EXPO_PUBLIC_API_BASE_URL ||
    extra.apiBaseUrl ||
    'https://dolmen-retail-desk.branhox.workers.dev';
  const rawSupabaseUrl =
    process.env.EXPO_PUBLIC_SUPABASE_URL || extra.supabaseUrl || '';
  const rawSupabaseAnonKey =
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || extra.supabaseAnonKey || '';

  return {
    apiBaseUrl: assertHttpsInProduction(rawApiBase, 'API base URL'),
    supabaseUrl: assertHttpsInProduction(rawSupabaseUrl, 'Supabase URL'),
    supabaseAnonKey: rawSupabaseAnonKey.trim(),
    brandName:
      (
        process.env.EXPO_PUBLIC_BRAND_NAME ||
        extra.brandName ||
        'Retail Desk'
      ).trim(),
    locationName:
      (
        process.env.EXPO_PUBLIC_LOCATION_NAME ||
        extra.locationName ||
        'Dolmen Mall Lahore'
      ).trim(),
    vendorName:
      (
        process.env.EXPO_PUBLIC_VENDOR_NAME ||
        extra.vendorName ||
        'BranHox Private Limited'
      ).trim(),
    appVersion: Constants.expoConfig?.version ?? '1.0.0',
  };
}
