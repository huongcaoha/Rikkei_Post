export const COLORS = {
  primary: '#DC2626',
  primaryDark: '#B91C1C',
  primarySoft: '#FEE2E2',
  secondary: '#2563EB',
  secondarySoft: '#DBEAFE',
  emerald: '#059669',
  emeraldSoft: '#D1FAE5',
  amber: '#D97706',
  amberSoft: '#FEF3C7',
  purple: '#7C3AED',
  purpleSoft: '#EDE9FE',
  bg: '#F8FAFC',
  surface: '#FFFFFF',
  border: '#E2E8F0',
  text: '#0F172A',
  textMuted: '#64748B',
  textLight: '#94A3B8',
  danger: '#E11D48',
  dangerSoft: '#FFE4E6',
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const TX_TYPE_META: Record<string, { label: string; color: string; bg: string; sign: '+' | '-' | '' }> = {
  INSTANT_EARNING: { label: 'Thu nhập đơn Hỏa tốc (+80%)', color: '#047857', bg: '#D1FAE5', sign: '+' },
  INSTANT_COMMISSION_DEDUCT: { label: 'Khấu trừ hoa hồng 20% (Tiền mặt)', color: '#BE123C', bg: '#FFE4E6', sign: '-' },
  DEPOSIT: { label: 'Nạp tiền vào ví', color: '#1D4ED8', bg: '#DBEAFE', sign: '+' },
  WITHDRAWAL: { label: 'Rút tiền từ ví', color: '#B45309', bg: '#FEF3C7', sign: '-' },
  COMPANY_COMMISSION_INCOME: { label: 'Hoa hồng hệ thống', color: '#6D28D9', bg: '#EDE9FE', sign: '+' },
};

export const APPROVAL_META: Record<string, { label: string; color: string; bg: string }> = {
  PENDING_APPROVAL: { label: 'Đang chờ văn phòng duyệt', color: '#B45309', bg: '#FEF3C7' },
  APPROVED: { label: 'Đã duyệt hoạt động', color: '#047857', bg: '#D1FAE5' },
  REJECTED: { label: 'Hồ sơ bị từ chối', color: '#BE123C', bg: '#FFE4E6' },
};
