import { Platform } from 'react-native';

export function getTabBarMetrics(insetsBottom: number, platformOs: string = Platform.OS) {
  const minBottom = platformOs === 'android' ? 14 : 8;
  const paddingBottom = Math.max(insetsBottom, minBottom);
  return {
    height: 58 + paddingBottom,
    paddingBottom,
    paddingTop: 6,
  };
}

export function getScreenTopPadding(insetsTop: number, extra: number = 8): number {
  return Math.max(insetsTop, 16) + extra;
}

export function getScreenBottomPadding(insetsBottom: number, extra: number = 24): number {
  return Math.max(insetsBottom, 16) + extra;
}
