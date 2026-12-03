import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { getBrandConfig } from '@/config/brand';
import { OfflineBanner } from '@/components/pwa/OfflineBanner';
import { PwaRegistrar } from '@/components/pwa/PwaRegistrar';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const brand = getBrandConfig();

export const metadata: Metadata = {
  title: `${brand.appName} | ${brand.locationName}`,
  description: `Customer registration and coupon management workspace for ${brand.locationName} by ${brand.vendorName}.`,
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: brand.appName,
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      { url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#006b61',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body>
        <PwaRegistrar />
        <OfflineBanner />
        {children}
      </body>
    </html>
  );
}
