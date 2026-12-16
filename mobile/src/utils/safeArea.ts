import { Platform } from 'react-native';

/**
 * Tính toán kích thước Tab Bar sao cho toàn bộ nút và nhãn luôn nằm phía trên
 * thanh điều hướng hệ thống Android (3 nút / gesture) và iOS Home Indicator.
 */
export function getTabBarMetrics(insetsBottom: number, platformOs: string = Platform.OS) {
  const minBottom = platformOs === 'android' ? 14 : 8;
  const paddingBottom = Math.max(insetsBottom, minBottom);
  return {
    height: 58 + paddingBottom,
    paddingBottom,
    paddingTop: 6,
  };
}

/**
 * Padding trên cùng an toàn dưới Status Bar / Dynamic Island.
 */
export function getScreenTopPadding(insetsTop: number, extra: number = 8): number {
  return Math.max(insetsTop, 16) + extra;
}

/**
 * Padding dưới cùng an toàn phía trên thanh điều hướng hệ thống.
 */
export function getScreenBottomPadding(insetsBottom: number, extra: number = 24): number {
  return Math.max(insetsBottom, 16) + extra;
}
