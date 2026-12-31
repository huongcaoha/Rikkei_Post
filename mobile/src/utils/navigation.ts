import { Platform } from 'react-native';

/**
 * Tạo URL mở ứng dụng bản đồ dẫn đường (Apple Maps trên iOS, Google Maps trên Android/Fallback).
 */
export function buildMapsNavigationUrl(
  lat?: number | null,
  lng?: number | null,
  address?: string | null,
  platformOs: string = Platform.OS
): string {
  if (typeof lat === 'number' && typeof lng === 'number' && !Number.isNaN(lat) && !Number.isNaN(lng)) {
    if (platformOs === 'ios') {
      return `http://maps.apple.com/?daddr=${lat},${lng}`;
    }
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  }
  const encoded = encodeURIComponent((address || 'Việt Nam').trim());
  if (platformOs === 'ios') {
    return `http://maps.apple.com/?q=${encoded}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encoded}`;
}

/**
 * Tạo câu đọc Text-to-Speech khi chia chọn hàng hóa tại kho WMS.
 */
export function buildSortingAnnouncement(zone?: string, binCode?: string, postOfficeName?: string): string {
  const parts: string[] = [];
  if (zone) parts.push(`Khu vực ${zone}`);
  if (binCode) parts.push(`Máng ${binCode}`);
  if (postOfficeName) parts.push(`Đi ${postOfficeName}`);
  return parts.length > 0 ? parts.join(', ') : 'Đã phân loại xong';
}

/**
 * Kiểm tra người dùng chưa đăng nhập có đang đứng tại các tab yêu cầu xác thực hay không.
 * Tab tra cứu công khai (`track`) được phép truy cập không cần đăng nhập.
 */
export function shouldRedirectUnauthenticatedTab(
  loading: boolean,
  user: unknown,
  segments?: readonly string[]
): boolean {
  if (loading || Boolean(user)) return false;
  if (!segments || segments[0] !== '(tabs)') return false;
  const activeTab = segments[1];
  return Boolean(activeTab && activeTab !== 'track');
}
