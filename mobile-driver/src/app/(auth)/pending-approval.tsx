import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertCircle, CheckCircle2, Clock, RefreshCw, UserPlus, XCircle } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../services/api';
import {
  isHttp404Error,
  resolveApprovalDisplayStatus,
  shouldPollApprovalStatus,
} from '../../services/driverAppHelpers';
import { APPROVAL_META, COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function PendingApprovalScreen() {
  const insets = useSafeAreaInsets();
  const { pendingStatus, pendingIdentifier, refreshPendingStatus, clearPendingGate } = useAuth();

  const [lookupInput, setLookupInput] = useState(pendingIdentifier || '');
  const lookupInputRef = useRef(lookupInput);
  lookupInputRef.current = lookupInput;

  const pendingIdentifierRef = useRef(pendingIdentifier);
  pendingIdentifierRef.current = pendingIdentifier;

  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notFound404, setNotFound404] = useState(false);
  const inFlightRef = useRef(false);
  const lastCheckedAtRef = useRef(0);

  useEffect(() => {
    if (pendingIdentifier && !lookupInputRef.current.trim()) {
      setLookupInput(pendingIdentifier);
    }
  }, [pendingIdentifier]);

  const handleCheckStatus = useCallback(
    async (idOverride?: string, silentIfEmpty = false, isAuto = false) => {
      const target = (idOverride ?? lookupInputRef.current ?? pendingIdentifierRef.current ?? '').trim();
      if (!target) {
        if (!silentIfEmpty) {
          setErrorMsg('Nhập tên đăng nhập / SĐT / Email để kiểm tra trạng thái.');
        }
        return;
      }
      if (inFlightRef.current) return;
      const now = Date.now();
      if (isAuto && now - lastCheckedAtRef.current < 4000) {
        return;
      }
      inFlightRef.current = true;
      lastCheckedAtRef.current = now;
      setErrorMsg(null);
      setNotFound404(false);
      setChecking(true);
      try {
        await refreshPendingStatus(target);
      } catch (err) {
        const statusCode = (err as { response?: { status?: number } })?.response?.status;
        if (isHttp404Error(err)) {
          setNotFound404(true);
          setErrorMsg('Hồ sơ không tồn tại hoặc đã bị xóa khỏi hệ thống.');
        } else if (statusCode === 429) {
          setErrorMsg('Bạn kiểm tra quá nhanh, vui lòng đợi vài giây rồi thử lại.');
        } else {
          setErrorMsg(extractApiErrorMessage(err, 'Không tìm thấy hồ sơ tài xế.'));
        }
      } finally {
        inFlightRef.current = false;
        setChecking(false);
      }
    },
    [refreshPendingStatus]
  );

  // Immediately refresh when screen comes into focus (never depend on lookupInput state!)
  useFocusEffect(
    useCallback(() => {
      const target = (lookupInputRef.current || pendingIdentifierRef.current || '').trim();
      if (target) {
        handleCheckStatus(target, true, true);
      }
    }, [handleCheckStatus])
  );

  // Immediately refresh when app returns from background to foreground
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        const target = (lookupInputRef.current || pendingIdentifierRef.current || '').trim();
        if (target) {
          handleCheckStatus(target, true, true);
        }
      }
    });
    return () => sub.remove();
  }, [handleCheckStatus]);

  const statusKey = resolveApprovalDisplayStatus(pendingStatus, notFound404);
  const pollTarget = (lookupInput || pendingIdentifier || '').trim();

  // Auto-poll every 10s while PENDING_APPROVAL
  useEffect(() => {
    if (!shouldPollApprovalStatus(statusKey, pollTarget)) return;
    const timer = setInterval(() => {
      handleCheckStatus(pollTarget, true, true);
    }, 10000);
    return () => clearInterval(timer);
  }, [statusKey, pollTarget, handleCheckStatus]);

  const meta =
    statusKey === 'NOT_FOUND'
      ? { label: 'Hồ sơ đã bị xóa / Không tồn tại', color: COLORS.danger, bg: COLORS.dangerSoft }
      : APPROVAL_META[statusKey] || APPROVAL_META.PENDING_APPROVAL;

  const handleGoToLoginApproved = async () => {
    const loginIdentifier = (
      pendingStatus?.username ||
      pendingIdentifier ||
      lookupInputRef.current
    ).trim();
    await clearPendingGate();
    if (loginIdentifier) {
      router.replace({
        pathname: '/(auth)/login',
        params: { identifier: loginIdentifier },
      });
    } else {
      router.replace('/(auth)/login');
    }
  };

  const handleReregister = async () => {
    await clearPendingGate();
    router.push('/(auth)/register');
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      contentContainerStyle={[
        styles.container,
        {
          paddingTop: getScreenTopPadding(insets.top, 24),
          paddingBottom: getScreenBottomPadding(insets.bottom),
        },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.card}>
        <View style={[styles.iconCircle, { backgroundColor: meta.bg }]}>
          {statusKey === 'APPROVED' ? (
            <CheckCircle2 size={40} color={meta.color} />
          ) : statusKey === 'REJECTED' ? (
            <XCircle size={40} color={meta.color} />
          ) : statusKey === 'NOT_FOUND' ? (
            <AlertCircle size={40} color={meta.color} />
          ) : (
            <Clock size={40} color={meta.color} />
          )}
        </View>

        <Text style={styles.title}>
          {statusKey === 'APPROVED'
            ? 'Hồ sơ đã được duyệt!'
            : statusKey === 'REJECTED'
              ? 'Hồ sơ bị từ chối'
              : statusKey === 'NOT_FOUND'
                ? 'Hồ sơ không tồn tại'
                : 'Hồ sơ đang chờ xét duyệt'}
        </Text>

        {pendingStatus && statusKey !== 'NOT_FOUND' && (
          <Text style={styles.driverName}>
            {pendingStatus.fullName} (@{pendingStatus.username})
          </Text>
        )}

        <View style={[styles.badge, { backgroundColor: meta.bg }]}>
          <Text style={[styles.badgeText, { color: meta.color }]}>{meta.label}</Text>
        </View>

        {statusKey === 'REJECTED' && (
          <View style={styles.rejectBox}>
            <Text style={styles.rejectLabel}>Lý do từ chối từ Văn phòng:</Text>
            <Text style={styles.rejectReason}>
              {pendingStatus?.rejectionReason || 'Hồ sơ chưa đạt yêu cầu, vui lòng liên hệ bưu cục.'}
            </Text>
          </View>
        )}

        {statusKey === 'NOT_FOUND' && (
          <View style={styles.rejectBox}>
            <Text style={styles.rejectLabel}>Thông báo:</Text>
            <Text style={styles.rejectReason}>
              Hồ sơ không tồn tại hoặc đã bị xóa. Bạn có thể đăng ký hồ sơ tài xế mới ngay.
            </Text>
          </View>
        )}

        {statusKey === 'PENDING_APPROVAL' && (
          <Text style={styles.desc}>
            Nhân sự văn phòng đang kiểm tra CCCD, GPLX và thông tin xe của bạn. Hệ thống tự động đồng bộ mỗi 10 giây hoặc khi bạn mở lại ứng dụng.
          </Text>
        )}

        {statusKey === 'APPROVED' && (
          <Text style={styles.desc}>
            Tài khoản của bạn đã được kích hoạt để nhận đơn Hỏa tốc! Hãy đăng nhập ngay để vào Radar.
          </Text>
        )}

        {statusKey === 'APPROVED' && (
          <TouchableOpacity style={styles.approvedPrimaryBtn} onPress={handleGoToLoginApproved}>
            <Text style={styles.approvedPrimaryBtnText}>Đăng nhập & Bắt đầu chạy</Text>
          </TouchableOpacity>
        )}

        {(statusKey === 'REJECTED' || statusKey === 'NOT_FOUND') && (
          <TouchableOpacity style={styles.reregisterBtn} onPress={handleReregister}>
            <View style={styles.btnRow}>
              <UserPlus size={16} color="#FFFFFF" />
              <Text style={styles.reregisterBtnText}>Đăng ký lại</Text>
            </View>
          </TouchableOpacity>
        )}

        <View style={styles.lookupBox}>
          <Text style={styles.lookupLabel}>Tên đăng nhập / SĐT / Email</Text>
          <TextInput
            style={styles.input}
            value={lookupInput}
            onChangeText={(text) => {
              setLookupInput(text);
              if (notFound404) setNotFound404(false);
            }}
            placeholder="Nhập username hoặc SĐT"
            placeholderTextColor={COLORS.textLight}
            autoCapitalize="none"
          />
          {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}
        </View>

        <TouchableOpacity
          style={styles.refreshBtn}
          onPress={() => handleCheckStatus()}
          disabled={checking}
        >
          {checking ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <View style={styles.btnRow}>
              <RefreshCw size={16} color="#FFFFFF" />
              <Text style={styles.refreshBtnText}>Kiểm tra trạng thái ngay</Text>
            </View>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.loginBtn}
          onPress={async () => {
            const loginId = (pendingStatus?.username || lookupInputRef.current).trim();
            await clearPendingGate();
            if (loginId) {
              router.replace({
                pathname: '/(auth)/login',
                params: { identifier: loginId },
              });
            } else {
              router.replace('/(auth)/login');
            }
          }}
        >
          <Text style={styles.loginBtnText}>Quay lại Đăng nhập</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    paddingHorizontal: SPACING.xl,
    justifyContent: 'center',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 82,
    height: 82,
    borderRadius: 41,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.text,
    textAlign: 'center',
  },
  driverName: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  badge: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  desc: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
  rejectBox: {
    width: '100%',
    backgroundColor: COLORS.dangerSoft,
    borderRadius: RADIUS.md,
    padding: 12,
    gap: 4,
  },
  rejectLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.danger,
  },
  rejectReason: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  approvedPrimaryBtn: {
    width: '100%',
    height: 48,
    backgroundColor: COLORS.emerald,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  approvedPrimaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  reregisterBtn: {
    width: '100%',
    height: 46,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  reregisterBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  lookupBox: {
    width: '100%',
    gap: 6,
    marginTop: 4,
  },
  lookupLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  input: {
    width: '100%',
    height: 44,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    fontSize: 14,
    color: COLORS.text,
    backgroundColor: '#F8FAFC',
  },
  errorText: {
    fontSize: 12,
    color: COLORS.danger,
    fontWeight: '600',
  },
  refreshBtn: {
    width: '100%',
    height: 46,
    backgroundColor: COLORS.secondary,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  btnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  refreshBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  loginBtn: {
    width: '100%',
    height: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginBtnText: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
  },
});
