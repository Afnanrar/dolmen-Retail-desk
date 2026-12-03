import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  useWindowDimensions: () => ({ width: 390, height: 844 }),
}));

import { computeResponsiveLayout } from '@/hooks/useResponsiveLayout';

describe('Adaptive Android Phone & Tablet Layout Breakpoints', () => {
  it('configures standard Android smartphone portrait (360x800) with bottom nav & single column', () => {
    const layout = computeResponsiveLayout(360, 800);
    expect(layout.isTablet).toBe(false);
    expect(layout.isLandscape).toBe(false);
    expect(layout.useSidebarNav).toBe(false);
    expect(layout.useTwoColumnForm).toBe(false);
    expect(layout.useSplitDashboard).toBe(false);
    expect(layout.useMasterDetailRecords).toBe(false);
  });

  it('configures smartphone landscape (800x360) without sidebar nav (height < 480) but allows 2-col form', () => {
    const layout = computeResponsiveLayout(800, 360);
    expect(layout.isLandscape).toBe(true);
    expect(layout.useSidebarNav).toBe(false);
    expect(layout.useTwoColumnForm).toBe(true);
  });

  it('configures 8-inch tablet portrait (768x1024) with navy sidebar & two-column form', () => {
    const layout = computeResponsiveLayout(768, 1024);
    expect(layout.isTablet).toBe(true);
    expect(layout.isLandscape).toBe(false);
    expect(layout.useSidebarNav).toBe(true);
    expect(layout.useTwoColumnForm).toBe(true);
    expect(layout.useSplitDashboard).toBe(false);
  });

  it('configures 10-inch tablet landscape (1280x800) with sidebar, split dashboard, and master-detail records', () => {
    const layout = computeResponsiveLayout(1280, 800);
    expect(layout.isTablet).toBe(true);
    expect(layout.isLargeTablet).toBe(true);
    expect(layout.isLandscape).toBe(true);
    expect(layout.useSidebarNav).toBe(true);
    expect(layout.useTwoColumnForm).toBe(true);
    expect(layout.useSplitDashboard).toBe(true);
    expect(layout.useMasterDetailRecords).toBe(true);
    expect(layout.contentMaxWidth).toBe(1080);
  });
});
