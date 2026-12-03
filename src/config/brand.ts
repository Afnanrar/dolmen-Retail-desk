export interface BrandConfig {
  appName: string;
  accentDot: string;
  locationName: string;
  campaignLabel: string;
  vendorName: string;
  currency: 'PKR';
  timezone: 'Asia/Karachi';
  isDemoMode: boolean;
}

export function getBrandConfig(): BrandConfig {
  const isDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';

  return {
    appName: process.env.NEXT_PUBLIC_BRAND_NAME?.trim() || 'Retail Desk',
    accentDot: '.',
    locationName:
      process.env.NEXT_PUBLIC_LOCATION_NAME?.trim() || 'Dolmen Mall Lahore',
    campaignLabel:
      process.env.NEXT_PUBLIC_CAMPAIGN_LABEL?.trim() || 'Retail campaign',
    vendorName:
      process.env.NEXT_PUBLIC_VENDOR_NAME?.trim() || 'BranHox Private Limited',
    currency: 'PKR',
    timezone: 'Asia/Karachi',
    isDemoMode,
  };
}

export function isDemoModeEnabled(): boolean {
  return process.env.NEXT_PUBLIC_DEMO_MODE === 'true';
}
