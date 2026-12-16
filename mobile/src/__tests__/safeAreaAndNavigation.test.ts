jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
}));

import { getScreenBottomPadding, getScreenTopPadding, getTabBarMetrics } from '../utils/safeArea';
import { buildMapsNavigationUrl, buildSortingAnnouncement } from '../utils/navigation';

describe('safeArea metrics for Android & iOS edge-to-edge', () => {
  it('expands bottom tab bar height above Android 3-button system navigation bar', () => {
    const metrics = getTabBarMetrics(48, 'android');
    expect(metrics.paddingBottom).toBe(48);
    expect(metrics.height).toBe(106);
  });

  it('guarantees minimum bottom padding on zero-inset devices and iPhone home indicator', () => {
    expect(getTabBarMetrics(0, 'android')).toEqual({ height: 72, paddingBottom: 14, paddingTop: 6 });
    expect(getTabBarMetrics(34, 'ios')).toEqual({ height: 92, paddingBottom: 34, paddingTop: 6 });
    expect(getScreenTopPadding(28, 6)).toBe(34);
    expect(getScreenBottomPadding(48, 20)).toBe(68);
  });
});

describe('Phase 2 navigation & sorting helpers', () => {
  it('builds Google Maps URL on Android and Apple Maps URL on iOS', () => {
    expect(buildMapsNavigationUrl(21.0285, 105.8542, 'Hà Nội', 'android')).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=21.0285,105.8542'
    );
    expect(buildMapsNavigationUrl(21.0285, 105.8542, 'Hà Nội', 'ios')).toBe(
      'http://maps.apple.com/?daddr=21.0285,105.8542'
    );
    expect(buildMapsNavigationUrl(null, null, '123 Cầu Giấy', 'android')).toContain('123%20C%E1%BA%A7u%20Gi%E1%BA%A5y');
  });

  it('formats Vietnamese TTS announcement for WMS sorting bins', () => {
    expect(buildSortingAnnouncement('MIỀN BẮC', 'BIN-HN-01', 'Bưu cục Cầu Giấy')).toBe(
      'Khu vực MIỀN BẮC, Máng BIN-HN-01, Đi Bưu cục Cầu Giấy'
    );
  });
});
