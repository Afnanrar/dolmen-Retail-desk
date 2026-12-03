import { useWindowDimensions } from 'react-native';

export interface ResponsiveLayout {
  width: number;
  height: number;
  isLandscape: boolean;
  isTablet: boolean;
  isLargeTablet: boolean;
  useSidebarNav: boolean;
  useTwoColumnForm: boolean;
  useSplitDashboard: boolean;
  useMasterDetailRecords: boolean;
  contentMaxWidth: number;
  horizontalPadding: number;
}

/**
 * Pure layout breakpoint evaluator tested across Android phone and tablet
 * sizes (portrait and landscape):
 *   - Phone portrait: ~360-430dp -> single-column, bottom nav
 *   - Phone landscape: ~640-920dp x ~360-430dp -> compact responsive layout
 *   - 7"-8" tablet portrait: ~600-720dp -> spacious padded layout, two-col form on >=680dp
 *   - 7"-8" tablet landscape / 10"+ tablet portrait & landscape: >=720dp -> navy sidebar rail,
 *     two-column registration, split dashboard, master-detail records (>=840dp)
 */
export function computeResponsiveLayout(
  width: number,
  height: number
): ResponsiveLayout {
  const shortSide = Math.min(width, height);
  const isLandscape = width > height;
  const isTablet = shortSide >= 600 || width >= 720;
  const isLargeTablet = width >= 900;
  const useSidebarNav = width >= 720 && height >= 480;
  const useTwoColumnForm = width >= 680;
  const useSplitDashboard = width >= 820;
  const useMasterDetailRecords = width >= 840;

  return {
    width,
    height,
    isLandscape,
    isTablet,
    isLargeTablet,
    useSidebarNav,
    useTwoColumnForm,
    useSplitDashboard,
    useMasterDetailRecords,
    contentMaxWidth: isLargeTablet ? 1080 : isTablet ? 860 : 540,
    horizontalPadding: isLargeTablet ? 28 : isTablet ? 24 : 20,
  };
}

export function useResponsiveLayout(): ResponsiveLayout {
  const { width, height } = useWindowDimensions();
  return computeResponsiveLayout(width, height);
}
