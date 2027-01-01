import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Camera, CameraView } from 'expo-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  Package,
  Power,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sun,
  Wallet,
  XCircle,
} from 'lucide-react-native';
import { DriverMapView } from '../../components/DriverMapView';
import { useAuth } from '../../context/AuthContext';
import { useDriverDispatch } from '../../context/DriverDispatchContext';
import {
  extractApiErrorMessage,
  getAttendanceLivenessChallenge,
  getInstantDriverTodayAttendance,
  getWalletSummary,
  submitInstantDriverFaceCheckIn,
} from '../../services/api';
import {
  canDriverClaimAdditionalOrder,
  isDriverCancelLockedNow,
} from '../../services/driverAppHelpers';
import {
  calculateCommissionBreakdown,
  calculateInstantCashFlow,
  formatVnd,
  hasSufficientWalletBalance,
  LOW_WALLET_WARNING_THRESHOLD_VND,
} from '../../services/instantOrderLogic';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { InstantDriverAttendanceDto, LivenessChallengeResponse, WaitingOrderSummary, WalletResponse } from '../../types';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

const SCREEN_WIDTH = Dimensions.get('window').width;
const WAITING_CARD_WIDTH = Math.max(250, SCREEN_WIDTH - 64);
const WAITING_CARD_SNAP = WAITING_CARD_WIDTH + 10;

export default function RadarScreen() {
  const insets = useSafeAreaInsets();
  const { user, isApprovedDriver, refreshUser } = useAuth();
  const {
    isOnline,
    isTogglingOnline,
    hasRealGps,
    wsStatus,
    location,
    offerState,
    activeOrder,
    activeOrders,
    maxActiveOrders,
    selectActiveOrder,
    waitingOrders,
    hotspots,
    loadingWaitingOrders,
    claimingOrderId,
    toggleOnline,
    acceptCurrentOffer,
    rejectCurrentOffer,
    dismissOfferResult,
    refreshLocationOnce,
    refreshWaitingOrders,
    syncActiveOrder,
    claimOrder,
  } = useDriverDispatch();

  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [todayCheckIn, setTodayCheckIn] = useState<InstantDriverAttendanceDto | null>(null);
  const [faceModalOpen, setFaceModalOpen] = useState(false);
  const [mountCameraView, setMountCameraView] = useState(false);
  const [cameraSessionKey, setCameraSessionKey] = useState(0);
  const [verifyingFace, setVerifyingFace] = useState(false);
  const [ekycRunning, setEkycRunning] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraMountErr, setCameraMountErr] = useState<string | null>(null);
  const [gearReady, setGearReady] = useState(true);
  const [fillLightOn, setFillLightOn] = useState(true);
  const [selectedWaitingOrderId, setSelectedWaitingOrderId] = useState<number | null>(null);
  const [challenge, setChallenge] = useState<LivenessChallengeResponse | null>(null);
  const [activeStepIdx, setActiveStepIdx] = useState<number>(0);
  const [capturedCount, setCapturedCount] = useState<number>(0);
  const [faceError, setFaceError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [activeWaitingIdx, setActiveWaitingIdx] = useState(0);
  const [confirmingOfferOrderId, setConfirmingOfferOrderId] = useState<number | null>(null);

  const cameraRef = useRef<CameraView | null>(null);
  const waitingFlatListRef = useRef<FlatList<WaitingOrderSummary> | null>(null);
  const modalOpenRef = useRef(false);
  modalOpenRef.current = faceModalOpen;

  const closeEkycModalCleanly = useCallback(() => {
    setMountCameraView(false);
    cameraRef.current = null;
    setFaceModalOpen(false);
    setEkycRunning(false);
    setVerifyingFace(false);
    setCameraReady(false);
  }, []);

  // Reset camera & check-in state across account logout / switch to prevent Camera2 session lockup
  useEffect(() => {
    closeEkycModalCleanly();
    setChallenge(null);
    setTodayCheckIn(null);
    setSelectedWaitingOrderId(null);
    setFaceError(null);
    setCameraMountErr(null);
  }, [user?.userId, closeEkycModalCleanly]);

  // Mount CameraView slightly after RN Modal transition & release immediately when modal closes
  useEffect(() => {
    if (!faceModalOpen) {
      setMountCameraView(false);
      cameraRef.current = null;
      return;
    }
    const timer = setTimeout(() => {
      setMountCameraView(true);
    }, 220);
    return () => {
      clearTimeout(timer);
      setMountCameraView(false);
      cameraRef.current = null;
    };
  }, [faceModalOpen, cameraSessionKey]);

  // Fallback unlock in case some Android Expo Go devices omit onCameraReady callback
  useEffect(() => {
    if (!faceModalOpen || !mountCameraView || cameraReady) return;
    const t = setTimeout(() => setCameraReady(true), 1400);
    return () => clearTimeout(t);
  }, [faceModalOpen, mountCameraView, cameraReady]);

  const loadWalletAndCheckIn = useCallback(async () => {
    try {
      const [w, att] = await Promise.all([
        getWalletSummary(),
        getInstantDriverTodayAttendance().catch(() => null),
      ]);
      setWallet(w);
      setTodayCheckIn(att);
    } catch {
      // Keep previous state
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (isApprovedDriver) {
      loadWalletAndCheckIn();
    }
  }, [isApprovedDriver, loadWalletAndCheckIn]);

  useFocusEffect(
    useCallback(() => {
      if (!isApprovedDriver) {
        return () => {
          closeEkycModalCleanly();
        };
      }
      loadWalletAndCheckIn();
      void syncActiveOrder();
      void refreshUser();
      void refreshWaitingOrders();
      return () => {
        closeEkycModalCleanly();
      };
    }, [isApprovedDriver, loadWalletAndCheckIn, syncActiveOrder, refreshUser, refreshWaitingOrders, closeEkycModalCleanly])
  );

  useEffect(() => {
    if (waitingOrders.length === 0) {
      setActiveWaitingIdx(0);
    } else if (activeWaitingIdx >= waitingOrders.length) {
      setActiveWaitingIdx(waitingOrders.length - 1);
    }
  }, [waitingOrders.length, activeWaitingIdx]);

  const toggleTransitionLoading =
    verifyingFace || ekycRunning || isTogglingOnline || (isOnline && wsStatus === 'CONNECTING');

  const prepareBankingEkycModal = async () => {
    setFaceError(null);
    setCameraMountErr(null);
    setActiveStepIdx(0);
    setCapturedCount(0);
    setCameraReady(false);
    setMountCameraView(false);
    cameraRef.current = null;

    const existingPerm = await Camera.getCameraPermissionsAsync();
    const camPerm =
      existingPerm.status === 'granted'
        ? existingPerm
        : await Camera.requestCameraPermissionsAsync();
    if (camPerm.status !== 'granted' && Platform.OS !== 'web') {
      Alert.alert('Cần quyền Camera', 'Vui lòng cấp quyền Camera để thực hiện check-in vào ca.');
      return;
    }

    setCameraSessionKey((prev) => prev + 1);
    setFaceModalOpen(true);
    void refreshLocationOnce();
    try {
      const ch = await getAttendanceLivenessChallenge();
      setChallenge(ch);
    } catch (err) {
      setChallenge(null);
      setFaceError(extractApiErrorMessage(err, 'Không thể khởi tạo phiên check-in vào ca từ máy chủ.'));
    }
  };

  const isCancelLocked = isDriverCancelLockedNow(user?.driverCancelLockedUntil);

  const handleToggleOnlineWithFaceGate = async () => {
    if (toggleTransitionLoading) return;
    if (isOnline) {
      await toggleOnline();
      return;
    }
    if (isCancelLocked) {
      Alert.alert(
        'Tài khoản tạm khóa nhận đơn',
        'Bạn đã hủy đơn lần thứ 6 trong ngày. Hệ thống khóa nhận đơn đến 00:00 ngày mai và sẽ tự động mở lại sang ngày mới.'
      );
      return;
    }
    await prepareBankingEkycModal();
  };

  const handleStartEkycAndCheckIn = async () => {
    if (verifyingFace || ekycRunning) return;
    if (!gearReady) {
      setFaceError('Vui lòng xác nhận đã chuẩn bị đầy đủ đồng phục, túi giữ nhiệt & phương tiện trước ca.');
      return;
    }
    setFaceError(null);

    let activeChallenge = challenge;
    if (!activeChallenge) {
      try {
        activeChallenge = await getAttendanceLivenessChallenge();
        setChallenge(activeChallenge);
      } catch (err) {
        setFaceError(extractApiErrorMessage(err, 'Không thể tải thử thách xác thực vào ca.'));
        return;
      }
    }

    if (!cameraRef.current) {
      setFaceError('Camera chưa khởi tạo xong. Vui lòng đợi 1 giây rồi thử lại.');
      return;
    }

    setEkycRunning(true);
    const frames: string[] = [];
    try {
      for (let i = 0; i < activeChallenge.steps.length; i++) {
        if (!modalOpenRef.current) {
          return;
        }
        const step = activeChallenge.steps[i];
        setActiveStepIdx(i);
        // Smooth Shopee-style pause before snapshot so driver completes head pose naturally
        await new Promise((resolve) => setTimeout(resolve, Math.max(850, step.durationMs)));
        if (!modalOpenRef.current || !cameraRef.current) {
          return;
        }
        const snap = await cameraRef.current.takePictureAsync({
          base64: true,
          quality: 0.45,
          shutterSound: false,
        });
        if (!snap?.base64) {
          throw new Error('Không thể chụp khung hình từ camera trước. Vui lòng thử lại.');
        }
        frames.push(`data:image/jpeg;base64,${snap.base64}`);
        setCapturedCount(i + 1);
      }

      setVerifyingFace(true);
      const freshLoc = await refreshLocationOnce();
      const att = await submitInstantDriverFaceCheckIn({
        photoBase64: frames[0],
        livenessChallengeId: activeChallenge.challengeId,
        livenessFrames: frames,
        lat: freshLoc.lat,
        lng: freshLoc.lng,
        notes: 'Check-in vào ca (Shopee Driver eKYC) | Đồng phục & túi giữ nhiệt sẵn sàng',
      });

      setTodayCheckIn(att);
      closeEkycModalCleanly();
      Alert.alert(
        'Vào ca thành công!',
        `Xác thực eKYC hợp lệ • Độ khớp FaceID: ${att.faceMatchConfidence ?? '--'}%. Radar đang mở nhận đơn.`
      );
      if (!isOnline) {
        await toggleOnline();
      }
    } catch (err) {
      setFaceError(
        extractApiErrorMessage(
          err,
          'Check-in vào ca thất bại. Vui lòng giữ mặt ở chính giữa khung oval, bật Trợ sáng nếu phòng hơi tối và cử động nhẹ ở bước 2.'
        )
      );
      setCapturedCount(0);
      setActiveStepIdx(0);
      try {
        const nextChallenge = await getAttendanceLivenessChallenge();
        setChallenge(nextChallenge);
      } catch {
        setChallenge(null);
      }
    } finally {
      setEkycRunning(false);
      setVerifyingFace(false);
    }
  };

  const handleManualClaimWaitingOrder = async (
    orderId: number,
    trackingCode: string,
    pickupDistanceKm: number,
    itemName?: string,
    actualWeightGram?: number,
    driverNetAmount?: number
  ) => {
    if (!isOnline) {
      Alert.alert(
        'Vui lòng bật Radar trước',
        'Hãy check-in vào ca và bật Radar trực tuyến trước khi nhận đơn Hỏa tốc.'
      );
      return;
    }
    const activeLiveOrders = activeOrders.filter(
      (o) => o.status !== 'DELIVERED' && o.status !== 'RETURNED'
    );
    if (!canDriverClaimAdditionalOrder(activeLiveOrders.length, maxActiveOrders)) {
      Alert.alert(
        'Đã đạt giới hạn đơn Hỏa tốc',
        `Hệ thống hiện cho phép tối đa ${maxActiveOrders} đơn/tài xế. Bạn đang có ${activeLiveOrders.length}/${maxActiveOrders} đơn chưa hoàn tất.`
      );
      return;
    }

    const performClaim = async () => {
      const ok = await claimOrder(orderId);
      if (ok) {
        Alert.alert('Đã nhận đơn chờ!', `Đơn #${trackingCode} đã được gán cho bạn.`, [
          { text: 'Mở đơn ngay', onPress: () => router.push('/(tabs)/active-order') },
        ]);
      }
    };

    const goodsInfo =
      itemName || actualWeightGram
        ? `\nHàng hóa: ${itemName || 'Bưu phẩm'}${actualWeightGram ? ` (${(actualWeightGram / 1000).toFixed(1)} kg)` : ''}`
        : '';
    const incomeInfo =
      typeof driverNetAmount === 'number' && driverNetAmount > 0
        ? `\nThu nhập dự kiến: ${formatVnd(driverNetAmount)}`
        : '';
    const distanceWarning =
      pickupDistanceKm > 3.0
        ? `Shop lấy hàng đang cách bạn ${pickupDistanceKm.toFixed(1)} km (ngoài bán kính 3km).`
        : `Shop lấy hàng cách bạn ${pickupDistanceKm.toFixed(1)} km.`;

    const msg = `${distanceWarning}${goodsInfo}${incomeInfo}\n\nBạn có chắc chắn muốn nhận đơn #${trackingCode} này không?`;

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(msg)) {
        await performClaim();
      }
      return;
    }

    Alert.alert(
      pickupDistanceKm > 3.0 ? 'Xác nhận nhận đơn hơi xa?' : 'Xác nhận nhận đơn Hỏa tốc?',
      msg,
      [
        { text: 'Hủy / Để sau', style: 'cancel' },
        {
          text: 'Xác nhận nhận đơn',
          onPress: () => {
            void performClaim();
          },
        },
      ]
    );
  };

  useEffect(() => {
    if (offerState.status !== 'OFFERING') {
      setConfirmingOfferOrderId(null);
    }
  }, [offerState.status, offerState.offer?.orderId]);

  // Navigate to active order automatically when offer is confirmed
  useEffect(() => {
    if (offerState.status === 'CONFIRMED') {
      const t = setTimeout(() => {
        dismissOfferResult();
        router.push('/(tabs)/active-order');
      }, 900);
      return () => clearTimeout(t);
    }
  }, [offerState.status, dismissOfferResult]);

  const availableBalance = wallet?.availableBalance ?? 0;
  const isLowBalance = wallet !== null && availableBalance < LOW_WALLET_WARNING_THRESHOLD_VND;

  const currentOffer = offerState.offer;
  const breakdown = currentOffer
    ? calculateCommissionBreakdown(currentOffer.shippingFee, 0.2, currentOffer.paymentMethod)
    : null;
  const offerCashFlow = currentOffer
    ? calculateInstantCashFlow(
        currentOffer.codAmount,
        currentOffer.shippingFee,
        currentOffer.paymentParty,
        currentOffer.paymentMethod
      )
    : null;
  const canAffordOffer = currentOffer
    ? wallet === null || hasSufficientWalletBalance(availableBalance, currentOffer.shippingFee, 0.2)
    : true;

  const modalVisible =
    offerState.status === 'OFFERING' ||
    offerState.status === 'ACCEPTING' ||
    offerState.status === 'CONFIRMED' ||
    offerState.status === 'FAILED' ||
    offerState.status === 'EXPIRED';

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <ScrollView
        contentContainerStyle={[
          styles.container,
          {
            paddingTop: getScreenTopPadding(insets.top, 8),
            paddingBottom: getScreenBottomPadding(insets.bottom),
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadWalletAndCheckIn();
              void syncActiveOrder();
              void refreshUser();
              void refreshLocationOnce().then((loc) => refreshWaitingOrders(loc));
            }}
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Xin chào, {user?.fullName || 'Tài xế'}</Text>
            <Text style={styles.subGreeting}>Radar Giao hàng Hỏa tốc</Text>
          </View>
          <View
            style={[
              styles.wsBadge,
              {
                backgroundColor:
                  wsStatus === 'CONNECTED'
                    ? COLORS.emeraldSoft
                    : wsStatus === 'CONNECTING'
                      ? COLORS.amberSoft
                      : '#F1F5F9',
              },
            ]}
          >
            <View
              style={[
                styles.wsDot,
                {
                  backgroundColor:
                    wsStatus === 'CONNECTED'
                      ? COLORS.emerald
                      : wsStatus === 'CONNECTING'
                        ? COLORS.amber
                        : COLORS.textLight,
                },
              ]}
            />
            <Text
              style={[
                styles.wsText,
                {
                  color:
                    wsStatus === 'CONNECTED'
                      ? COLORS.emerald
                      : wsStatus === 'CONNECTING'
                        ? COLORS.amber
                        : COLORS.textMuted,
                },
              ]}
            >
              {wsStatus === 'CONNECTED'
                ? 'Đã kết nối'
                : wsStatus === 'CONNECTING'
                  ? 'Đang kết nối...'
                  : 'Ngoại tuyến'}
            </Text>
          </View>
        </View>

        {/* Daily Cancel Lock Banner */}
        {isCancelLocked && (
          <View style={styles.lockBanner}>
            <AlertTriangle size={18} color="#991B1B" />
            <View style={{ flex: 1 }}>
              <Text style={styles.lockBannerTitle}>
                Tài khoản tạm khóa nhận đơn đến hết hôm nay
              </Text>
              <Text style={styles.lockBannerDesc}>
                Bạn đã hủy {user?.driverDailyCancelCount ?? 6}/5 đơn tối đa trong ngày. Tài khoản sẽ tự mở lại vào 00:00 ngày mai.
              </Text>
            </View>
          </View>
        )}

        {/* Low balance warning */}
        {isLowBalance && (
          <TouchableOpacity
            style={styles.warningBanner}
            onPress={() => router.push('/(tabs)/wallet')}
          >
            <AlertTriangle size={18} color={COLORS.amber} />
            <View style={{ flex: 1 }}>
              <Text style={styles.warningTitle}>Số dư ví thấp ({formatVnd(availableBalance)})</Text>
              <Text style={styles.warningDesc}>
                Cần tối thiểu 20% phí vận chuyển để nhận đơn Hỏa tốc. Chạm để nạp tiền ngay.
              </Text>
            </View>
          </TouchableOpacity>
        )}

        {/* Active order shortcut banner */}
        {(() => {
          const liveOrders = activeOrders.filter(
            (o) => o.status !== 'DELIVERED' && o.status !== 'RETURNED'
          );
          if (liveOrders.length === 0) return null;
          const focusOrder = activeOrder ?? liveOrders[0];
          return (
            <View style={{ gap: 6 }}>
              <TouchableOpacity
                style={styles.activeBanner}
                onPress={() => router.push('/(tabs)/active-order')}
              >
                <Navigation size={18} color="#FFFFFF" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.activeTitle}>
                    Đang thực hiện {liveOrders.length}/{maxActiveOrders} đơn (#{focusOrder.trackingCode})
                  </Text>
                  <Text style={styles.activeSub} numberOfLines={1}>
                    {focusOrder.status === 'ASSIGNED'
                      ? `Đi lấy hàng: ${focusOrder.pickupAddress}`
                      : focusOrder.status === 'RETURNING'
                        ? `Hoàn hàng về Shop: ${focusOrder.pickupAddress}`
                        : `Đang đi giao: ${focusOrder.dropoffAddress}`}
                  </Text>
                </View>
                <Text style={styles.activeAction}>Mở đơn</Text>
              </TouchableOpacity>
              {liveOrders.length > 1 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 6 }}
                >
                  {liveOrders.map((lo) => (
                    <TouchableOpacity
                      key={lo.orderId}
                      style={[
                        styles.activeOrderChip,
                        lo.orderId === focusOrder.orderId && styles.activeOrderChipSelected,
                      ]}
                      onPress={() => {
                        selectActiveOrder(lo.orderId);
                        router.push('/(tabs)/active-order');
                      }}
                    >
                      <Text
                        style={[
                          styles.activeOrderChipText,
                          lo.orderId === focusOrder.orderId && styles.activeOrderChipTextSelected,
                        ]}
                      >
                        #{lo.trackingCode}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}
            </View>
          );
        })()}

        {/* Face Check-in status card */}
        <TouchableOpacity
          style={[
            styles.faceBanner,
            isOnline ? styles.faceBannerOk : styles.faceBannerNeed,
          ]}
          onPress={() => {
            if (!isOnline && !toggleTransitionLoading && !isCancelLocked) {
              void prepareBankingEkycModal();
            }
          }}
          disabled={isOnline || toggleTransitionLoading || isCancelLocked}
        >
          <ShieldCheck
            size={18}
            color={isOnline ? COLORS.emerald : COLORS.primary}
          />
          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.faceBannerTitle,
                { color: isOnline ? COLORS.emerald : COLORS.primary },
              ]}
            >
              {isOnline
                ? 'Đã check-in khuôn mặt phiên nhận đơn này'
                : 'Bắt buộc Check-in khuôn mặt mỗi lần bật app nhận đơn'}
            </Text>
            <Text style={styles.faceBannerDesc}>
              {isOnline
                ? `Độ khớp: ${todayCheckIn?.faceMatchConfidence ?? '--'}% • Đang bật Radar nhận đơn`
                : 'Chạm nút Bật hoặc chạm vào đây để chụp selfie đối chiếu FaceID'}
            </Text>
          </View>
        </TouchableOpacity>

        {/* Compact Online / Offline Radar Toggle Bar */}
        <View style={styles.radarCompactBar}>
          <View style={styles.radarCompactLeft}>
            <View style={styles.radarIconCompact}>
              <Radio size={18} color={isOnline ? COLORS.emerald : COLORS.textMuted} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.radarStatusTitle} numberOfLines={1}>
                {toggleTransitionLoading
                  ? verifyingFace
                    ? 'Đang xác thực khuôn mặt...'
                    : isOnline
                      ? 'Đang kết nối Radar...'
                      : 'Đang tắt Radar...'
                  : isOnline
                    ? 'Radar ĐANG BẬT'
                    : 'Radar ĐANG TẮT'}
              </Text>
              <Text style={styles.radarCoord} numberOfLines={1}>
                {hasRealGps
                  ? `${location.lat.toFixed(5)}, ${location.lng.toFixed(5)}`
                  : 'Đang lấy tọa độ GPS thực tế...'}{' '}
                • Ví {formatVnd(availableBalance)}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={[
              styles.toggleBtnCompact,
              {
                backgroundColor: isOnline ? COLORS.danger : COLORS.emerald,
                opacity: toggleTransitionLoading ? 0.8 : 1,
              },
            ]}
            onPress={handleToggleOnlineWithFaceGate}
            disabled={toggleTransitionLoading}
          >
            {toggleTransitionLoading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Power size={15} color="#FFFFFF" />
            )}
            <Text style={styles.toggleBtnCompactText}>
              {verifyingFace
                ? 'Đang kiểm...'
                : toggleTransitionLoading
                  ? isOnline
                    ? 'Đang bật...'
                    : 'Đang tắt...'
                  : isOnline
                    ? 'Tắt'
                    : 'Bật'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Interactive Street Map (Expanded Viewport + Waiting Order Pins) */}
        <View style={styles.mapSection}>
          <DriverMapView
            driverLocation={{
              lat: location.lat,
              lng: location.lng,
              label: hasRealGps ? 'Vị trí GPS của bạn' : 'Đang dò vị trí GPS...',
            }}
            waitingOrders={waitingOrders.map((w) => ({
              orderId: w.orderId,
              trackingCode: w.trackingCode,
              lat: w.pickupLat,
              lng: w.pickupLng,
              pickupDistanceKm: w.pickupDistanceKm,
              driverNetAmount: w.driverNetAmount,
              pickupAddress: w.pickupAddress,
            }))}
            hotspots={hotspots.map((hz) => ({
              zoneId: hz.zoneId,
              lat: hz.centerLat,
              lng: hz.centerLng,
              radiusMeters: hz.radiusMeters,
              waitingOrders: hz.waitingOrders,
              onlineDrivers: hz.onlineDrivers,
              demandRatio: hz.demandRatio,
              recommendedMultiplier: hz.recommendedMultiplier,
              intensity: hz.intensity,
            }))}
            height={380}
            onRecenterPress={() => {
              void refreshLocationOnce().then((loc) => refreshWaitingOrders(loc));
            }}
            onSelectWaitingOrder={(orderId) => {
              setSelectedWaitingOrderId(orderId);
              const idx = waitingOrders.findIndex((item) => item.orderId === orderId);
              if (idx >= 0) {
                setActiveWaitingIdx(idx);
                waitingFlatListRef.current?.scrollToIndex({ index: idx, animated: true });
              }
            }}
          />
        </View>

        {/* Bottom Horizontal Swipeable Waiting Orders Strip */}
        <View style={styles.waitingCard}>
          <View style={styles.waitingHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
              <Package size={15} color="#DC2626" />
              <Text style={styles.waitingTitle}>
                Đơn chờ khu vực ({waitingOrders.length})
              </Text>
              {waitingOrders.length > 0 && (
                <View style={styles.waitingPagePill}>
                  <Text style={styles.waitingPageText}>
                    {Math.min(activeWaitingIdx + 1, waitingOrders.length)}/{waitingOrders.length}
                  </Text>
                </View>
              )}
            </View>
            <TouchableOpacity
              onPress={() => void refreshWaitingOrders()}
              style={styles.waitingRefreshBtn}
              disabled={loadingWaitingOrders}
            >
              {loadingWaitingOrders ? (
                <ActivityIndicator size="small" color={COLORS.secondary} />
              ) : (
                <RefreshCw size={12} color={COLORS.secondary} />
              )}
              <Text style={styles.waitingRefreshText}>Làm mới</Text>
            </TouchableOpacity>
          </View>

          {waitingOrders.length === 0 ? (
            <Text style={styles.waitingEmpty}>
              Chưa có đơn chờ. Khi có đơn mới chưa bắn hoặc ở danh sách chờ, chấm đỏ nhỏ 🔴 sẽ hiển thị tại điểm lấy trên bản đồ.
            </Text>
          ) : (
            <>
              <Text style={styles.waitingSwipeHint}>
                Vuốt trái / phải để lướt từng đơn và chạm Nhận đơn (Khóa bi quan chống trùng)
              </Text>
              <FlatList
                ref={waitingFlatListRef}
                data={waitingOrders}
                keyExtractor={(item) => String(item.orderId)}
                horizontal
                showsHorizontalScrollIndicator={false}
                snapToInterval={WAITING_CARD_SNAP}
                decelerationRate="fast"
                contentContainerStyle={{ gap: 10, paddingTop: 4 }}
                getItemLayout={(_, index) => ({
                  length: WAITING_CARD_SNAP,
                  offset: WAITING_CARD_SNAP * index,
                  index,
                })}
                onScrollToIndexFailed={() => {}}
                onMomentumScrollEnd={(e) => {
                  const nextIdx = Math.round(e.nativeEvent.contentOffset.x / WAITING_CARD_SNAP);
                  if (nextIdx >= 0 && nextIdx < waitingOrders.length) {
                    setActiveWaitingIdx(nextIdx);
                    setSelectedWaitingOrderId(waitingOrders[nextIdx].orderId);
                  }
                }}
                renderItem={({ item: wo }) => {
                  const isSelected = selectedWaitingOrderId === wo.orderId;
                  const isClaiming = claimingOrderId === wo.orderId;
                  return (
                    <TouchableOpacity
                      activeOpacity={0.92}
                      onPress={() => setSelectedWaitingOrderId(wo.orderId)}
                      style={[
                        styles.waitingSwipeItem,
                        { width: WAITING_CARD_WIDTH },
                        isSelected && styles.waitingItemSelected,
                      ]}
                    >
                      <View style={styles.waitingItemTop}>
                        <Text style={styles.waitingCode}>#{wo.trackingCode}</Text>
                        <View style={styles.waitingDistPill}>
                          <Text style={styles.waitingDistText}>
                            Cách {wo.pickupDistanceKm.toFixed(1)} km
                          </Text>
                        </View>
                      </View>
                      {(wo.itemName || wo.actualWeightGram) && (
                        <Text style={styles.waitingGoodsText} numberOfLines={1}>
                          📦 {wo.itemName || 'Bưu phẩm'}
                          {wo.actualWeightGram ? ` (${(wo.actualWeightGram / 1000).toFixed(1)} kg)` : ''}
                        </Text>
                      )}
                      <Text style={styles.waitingAddr} numberOfLines={1}>
                        Lấy: {wo.pickupAddress}
                      </Text>
                      <Text style={styles.waitingAddr} numberOfLines={1}>
                        Giao: {wo.dropoffAddress}
                      </Text>
                      <View style={styles.waitingFooter}>
                        <View>
                          <Text style={styles.waitingMeta}>
                            Giao {wo.distanceKm.toFixed(1)} km • {wo.paymentMethod || 'CASH'}
                          </Text>
                          <Text style={styles.waitingIncome}>
                            Thu nhập: {formatVnd(wo.driverNetAmount)}
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={[
                            styles.claimBtn,
                            (isClaiming || claimingOrderId !== null || isCancelLocked) &&
                              styles.btnDisabled,
                          ]}
                          onPress={() =>
                            void handleManualClaimWaitingOrder(
                              wo.orderId,
                              wo.trackingCode,
                              wo.pickupDistanceKm,
                              wo.itemName,
                              wo.actualWeightGram,
                              wo.driverNetAmount
                            )
                          }
                          disabled={isClaiming || claimingOrderId !== null || isCancelLocked}
                        >
                          {isClaiming ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Text style={styles.claimBtnText}>Nhận đơn</Text>
                          )}
                        </TouchableOpacity>
                      </View>
                    </TouchableOpacity>
                  );
                }}
              />
            </>
          )}
        </View>
      </ScrollView>

      {/* Shopee Driver-Style Shift Check-in Modal */}
      <Modal
        visible={faceModalOpen}
        transparent
        animationType="slide"
        onRequestClose={closeEkycModalCleanly}
      >
        <View
          style={[
            styles.modalBackdrop,
            fillLightOn && { backgroundColor: 'rgba(255, 255, 255, 0.94)' },
          ]}
        >
          <View
            style={[
              styles.modalCard,
              fillLightOn && { borderWidth: 2, borderColor: '#FDE68A' },
            ]}
          >
            <View style={{ alignItems: 'center', gap: 5 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={styles.ekycBadge}>
                  <ShieldCheck size={14} color={COLORS.emerald} />
                  <Text style={styles.ekycBadgeText}>Check-in vào ca • eKYC Chống ảnh giả</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setFillLightOn((v) => !v)}
                  style={[
                    styles.fillLightBtn,
                    fillLightOn && styles.fillLightBtnOn,
                  ]}
                >
                  <Sun size={12} color={fillLightOn ? '#92400E' : COLORS.textMuted} />
                  <Text
                    style={[
                      styles.fillLightText,
                      fillLightOn && { color: '#92400E' },
                    ]}
                  >
                    {fillLightOn ? 'Trợ sáng: BẬT' : 'Trợ sáng'}
                  </Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.resultTitle}>Xác thực vào ca Tài xế Hỏa tốc</Text>
              <Text style={styles.resultSub}>
                {challenge?.steps?.[activeStepIdx]?.instruction ||
                  'Đưa khuôn mặt vào khung oval, giữ nơi đủ sáng.'}
              </Text>
            </View>

            {/* Shopee Pre-Shift Readiness Checklist */}
            <View style={styles.shiftChecklistCard}>
              <View style={styles.shiftCheckRow}>
                <MapPin size={14} color={hasRealGps ? COLORS.emerald : COLORS.amber} />
                <Text style={styles.shiftCheckText} numberOfLines={1}>
                  {hasRealGps
                    ? `GPS thực tế: ${location.lat.toFixed(5)}, ${location.lng.toFixed(5)}`
                    : 'Đang lấy tọa độ GPS thực tế...'}
                </Text>
                <TouchableOpacity onPress={() => void refreshLocationOnce()} hitSlop={8}>
                  <Text style={styles.shiftRefreshGps}>Làm mới</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={styles.shiftCheckRow}
                onPress={() => setGearReady((prev) => !prev)}
                disabled={ekycRunning || verifyingFace}
              >
                <CheckCircle2 size={14} color={gearReady ? COLORS.emerald : COLORS.textLight} />
                <Text style={styles.shiftCheckText}>
                  Đã chuẩn bị đồng phục, túi giữ nhiệt &amp; xe sẵn sàng
                </Text>
                <Text style={[styles.shiftStatusTag, { color: gearReady ? COLORS.emerald : COLORS.amber }]}>
                  {gearReady ? 'Sẵn sàng' : 'Chưa xác nhận'}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Live Oval Front Camera Viewfinder */}
            <View style={styles.ekycCameraContainer}>
              <View
                style={[
                  styles.ekycOvalFrame,
                  {
                    borderColor: verifyingFace
                      ? COLORS.amber
                      : ekycRunning
                        ? COLORS.emerald
                        : COLORS.primary,
                  },
                ]}
              >
                {faceModalOpen && mountCameraView && (
                  <CameraView
                    key={cameraSessionKey}
                    ref={cameraRef}
                    style={styles.ekycCamera}
                    facing="front"
                    mirror
                    animateShutter={false}
                    onCameraReady={() => setCameraReady(true)}
                    onMountError={(e) => {
                      setCameraMountErr(e?.message || 'Không thể khởi chạy Camera trước');
                    }}
                  />
                )}
                {(!mountCameraView || cameraMountErr) && (
                  <View style={styles.ekycErrorOverlay}>
                    {cameraMountErr ? (
                      <Text style={styles.ekycOverlayText}>{cameraMountErr}</Text>
                    ) : (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    )}
                  </View>
                )}
                {(verifyingFace || ekycRunning) && (
                  <View style={styles.ekycOverlayBar}>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                    <Text style={styles.ekycOverlayText}>
                      {verifyingFace
                        ? 'Đang đối chiếu khuôn mặt...'
                        : `Bước ${activeStepIdx + 1}/${challenge?.steps?.length ?? 2} • Giữ mặt trong khung`}
                    </Text>
                  </View>
                )}
              </View>
            </View>

            {/* Fast 2-Step Shopee Progress Pills */}
            {challenge?.steps && (
              <View style={styles.ekycStepsRow}>
                {challenge.steps.map((s, idx) => {
                  const done = idx < capturedCount;
                  const active = ekycRunning && idx === activeStepIdx;
                  return (
                    <View
                      key={s.stepIndex}
                      style={[
                        styles.ekycStepPill,
                        done && styles.ekycStepPillDone,
                        active && styles.ekycStepPillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.ekycStepPillText,
                          (done || active) && { color: '#FFFFFF' },
                        ]}
                      >
                        B{s.stepIndex}:{' '}
                        {s.code === 'STRAIGHT'
                          ? 'Nhìn thẳng'
                          : s.code === 'TURN_LEFT'
                            ? 'Quay trái'
                            : s.code === 'TURN_RIGHT'
                              ? 'Quay phải'
                              : s.code === 'LOOK_CLOSE'
                                ? 'Đưa lại gần'
                                : 'Cười / gật đầu'}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}

            {faceError && (
              <View style={styles.faceErrorBox}>
                <Text style={styles.faceErrorText}>{faceError}</Text>
              </View>
            )}

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
              <TouchableOpacity
                style={styles.rejectBtn}
                onPress={closeEkycModalCleanly}
                disabled={verifyingFace}
              >
                <Text style={styles.rejectText}>Để sau</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.acceptBtn,
                  (verifyingFace || ekycRunning || (!cameraReady && Platform.OS !== 'web')) &&
                    styles.btnDisabled,
                ]}
                onPress={handleStartEkycAndCheckIn}
                disabled={verifyingFace || ekycRunning || (!cameraReady && Platform.OS !== 'web')}
              >
                {verifyingFace || ekycRunning ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.acceptText}>
                    {cameraReady || Platform.OS === 'web'
                      ? 'Check-in vào ca'
                      : 'Đang mở Camera...'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 20s Countdown Order Offer Modal */}
      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            {offerState.status === 'CONFIRMED' && (
              <View style={styles.resultBox}>
                <CheckCircle2 size={46} color={COLORS.emerald} />
                <Text style={styles.resultTitle}>Nhận đơn thành công!</Text>
                <Text style={styles.resultSub}>
                  Mã vận đơn: {offerState.confirmedTrackingCode || currentOffer?.trackingCode}
                </Text>
              </View>
            )}

            {(offerState.status === 'FAILED' || offerState.status === 'EXPIRED') && (
              <View style={styles.resultBox}>
                <XCircle size={46} color={COLORS.danger} />
                <Text style={styles.resultTitle}>
                  {offerState.status === 'EXPIRED'
                    ? 'Đã hết thời gian nhận đơn (20s)'
                    : 'Không thể nhận đơn'}
                </Text>
                <Text style={styles.resultSub}>
                  {offerState.errorMessage || 'Đơn hàng đã chuyển cho tài xế khác.'}
                </Text>
                <TouchableOpacity style={styles.dismissBtn} onPress={dismissOfferResult}>
                  <Text style={styles.dismissBtnText}>Đóng</Text>
                </TouchableOpacity>
              </View>
            )}

            {(offerState.status === 'OFFERING' || offerState.status === 'ACCEPTING') &&
              currentOffer &&
              breakdown && (
                <>
                  <View style={styles.offerHeader}>
                    <View style={styles.offerTitleRow}>
                      <Text style={styles.offerTitle}>Đơn Hỏa tốc mới!</Text>
                      <View style={styles.countdownPill}>
                        <Clock size={14} color={COLORS.primary} />
                        <Text style={styles.countdownText}>
                          {offerState.remainingSeconds}s
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.offerTracking}>
                      #{currentOffer.trackingCode} • {currentOffer.distanceKm.toFixed(2)} km
                    </Text>
                    {(currentOffer.itemName || currentOffer.actualWeightGram) && (
                      <Text style={styles.offerGoodsMeta}>
                        📦 {currentOffer.itemName || 'Bưu phẩm'}
                        {currentOffer.actualWeightGram
                          ? ` • Nặng ${(currentOffer.actualWeightGram / 1000).toFixed(1)} kg (${currentOffer.actualWeightGram}g)`
                          : ''}
                      </Text>
                    )}
                  </View>

                  <View style={styles.routeBox}>
                    <View style={styles.routeRow}>
                      <MapPin size={16} color={COLORS.emerald} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.routeLabel}>Điểm lấy hàng</Text>
                        <Text style={styles.routeAddress}>{currentOffer.pickupAddress}</Text>
                      </View>
                    </View>
                    <View style={styles.routeRow}>
                      <MapPin size={16} color={COLORS.primary} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.routeLabel}>Điểm giao hàng</Text>
                        <Text style={styles.routeAddress}>{currentOffer.dropoffAddress}</Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.feeBox}>
                    <View style={styles.feeRow}>
                      <Text style={styles.feeLabel}>Cước vận chuyển</Text>
                      <Text style={styles.feeVal}>{formatVnd(breakdown.shippingFee)}</Text>
                    </View>
                    {offerCashFlow && offerCashFlow.codAmount > 0 && (
                      <>
                        <View style={styles.feeRow}>
                          <Text style={styles.feeLabel}>Tiền hàng thu hộ (COD)</Text>
                          <Text style={styles.feeVal}>{formatVnd(offerCashFlow.codAmount)}</Text>
                        </View>
                        <View style={styles.feeRow}>
                          <Text style={styles.feeLabel}>Ứng tiền mặt cho Shop lúc lấy</Text>
                          <Text style={[styles.feeVal, { color: COLORS.amber }]}>
                            {formatVnd(offerCashFlow.advanceToShopCash)}
                          </Text>
                        </View>
                        <View style={styles.feeRow}>
                          <Text style={styles.feeLabel}>Thu của Khách khi giao</Text>
                          <Text style={[styles.feeVal, { color: COLORS.secondary }]}>
                            {formatVnd(offerCashFlow.collectFromReceiverCash)}
                          </Text>
                        </View>
                      </>
                    )}
                    <View style={styles.feeRow}>
                      <Text style={styles.feeLabel}>Chiết khấu hệ thống (20%)</Text>
                      <Text style={[styles.feeVal, { color: COLORS.danger }]}>
                        -{formatVnd(breakdown.commissionAmount)}
                      </Text>
                    </View>
                    <View style={styles.feeRow}>
                      <Text style={styles.feeLabel}>Thanh toán</Text>
                      <Text style={styles.feeVal}>
                        {breakdown.paymentMethod === 'CASH'
                          ? 'TIỀN MẶT (Thu khách)'
                          : `${breakdown.paymentMethod} (Cộng vào ví)`}
                      </Text>
                    </View>
                    <View style={[styles.feeRow, styles.netRow]}>
                      <Text style={styles.netLabel}>Thu nhập ròng Tài xế (80%)</Text>
                      <Text style={styles.netVal}>{formatVnd(breakdown.driverNetAmount)}</Text>
                    </View>
                  </View>

                  {!canAffordOffer && (
                    <Text style={styles.balanceError}>
                      Ví hiện tại ({formatVnd(availableBalance)}) không đủ 20% hoa hồng (
                      {formatVnd(breakdown.commissionAmount)}).
                    </Text>
                  )}

                  {confirmingOfferOrderId === currentOffer.orderId && offerState.status === 'OFFERING' ? (
                    <View style={styles.confirmAcceptBox}>
                      <Text style={styles.confirmAcceptText}>
                        Xác nhận chắc chắn nhận đơn #{currentOffer.trackingCode}? (Còn {offerState.remainingSeconds}s)
                      </Text>
                      <View style={styles.offerActions}>
                        <TouchableOpacity
                          style={styles.rejectBtn}
                          onPress={() => setConfirmingOfferOrderId(null)}
                        >
                          <Text style={styles.rejectText}>Quay lại</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.acceptBtn}
                          onPress={() => {
                            setConfirmingOfferOrderId(null);
                            acceptCurrentOffer();
                          }}
                        >
                          <Text style={styles.acceptText}>Chắc chắn nhận</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : (
                    <View style={styles.offerActions}>
                      <TouchableOpacity
                        style={styles.rejectBtn}
                        onPress={rejectCurrentOffer}
                        disabled={offerState.status === 'ACCEPTING'}
                      >
                        <Text style={styles.rejectText}>Từ chối</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.acceptBtn,
                          (offerState.status === 'ACCEPTING' || !canAffordOffer) &&
                            styles.btnDisabled,
                        ]}
                        onPress={() => {
                          if (offerState.status === 'OFFERING') {
                            setConfirmingOfferOrderId(currentOffer.orderId);
                          }
                        }}
                        disabled={offerState.status === 'ACCEPTING' || !canAffordOffer}
                      >
                        {offerState.status === 'ACCEPTING' ? (
                          <ActivityIndicator color="#FFFFFF" />
                        ) : (
                          <Text style={styles.acceptText}>Nhận đơn ngay</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  )}
                </>
              )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: SPACING.lg,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  greeting: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.text,
  },
  subGreeting: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  wsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  wsDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  wsText: {
    fontSize: 11,
    fontWeight: '800',
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.amberSoft,
    borderRadius: RADIUS.md,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  warningTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#92400E',
  },
  warningDesc: {
    fontSize: 11,
    color: '#92400E',
    marginTop: 2,
  },
  activeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.secondary,
    borderRadius: RADIUS.md,
    padding: 12,
  },
  activeTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  activeSub: {
    color: '#DBEAFE',
    fontSize: 11,
    marginTop: 2,
  },
  activeAction: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
  },
  radarCompactBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  radarCompactLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  radarIconCompact: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleBtnCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    height: 38,
    borderRadius: RADIUS.pill,
  },
  toggleBtnCompactText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  radarStatusTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
  radarCoord: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  toggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: RADIUS.md,
  },
  toggleBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  walletStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  walletStripLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  walletStripLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  walletStripAmount: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.secondary,
  },
  mapSection: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.text,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
    padding: SPACING.lg,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    gap: 14,
  },
  offerHeader: {
    gap: 4,
  },
  offerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  offerTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.primary,
  },
  countdownPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  countdownText: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.primary,
  },
  offerTracking: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  routeBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: RADIUS.md,
    padding: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  routeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  routeLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  routeAddress: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  feeBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: RADIUS.md,
    padding: 12,
    gap: 6,
  },
  feeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  feeLabel: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  feeVal: {
    fontSize: 13,
    color: COLORS.text,
    fontWeight: '700',
  },
  netRow: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 6,
    marginTop: 4,
  },
  netLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.emerald,
  },
  netVal: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.emerald,
  },
  balanceError: {
    fontSize: 12,
    color: COLORS.danger,
    fontWeight: '700',
    textAlign: 'center',
  },
  offerActions: {
    flexDirection: 'row',
    gap: 10,
  },
  rejectBtn: {
    flex: 1,
    height: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectText: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textMuted,
  },
  acceptBtn: {
    flex: 2,
    height: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.emerald,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  btnDisabled: {
    opacity: 0.55,
  },
  resultBox: {
    alignItems: 'center',
    paddingVertical: 14,
    gap: 10,
  },
  resultTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.text,
    textAlign: 'center',
  },
  resultSub: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  dismissBtn: {
    marginTop: 6,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 28,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
  },
  dismissBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  faceBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  faceBannerOk: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  faceBannerNeed: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  faceBannerTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  faceBannerDesc: {
    fontSize: 11.5,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  faceModalIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  faceErrorBox: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: RADIUS.sm,
    padding: 10,
  },
  faceErrorText: {
    color: '#B91C1C',
    fontSize: 12.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  ekycBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  ekycBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.emerald,
  },
  ekycCameraContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
  },
  ekycOvalFrame: {
    width: 210,
    height: 256,
    borderRadius: 110,
    borderWidth: 3.5,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ekycCamera: {
    width: '100%',
    height: '100%',
  },
  ekycOverlayBar: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  ekycOverlayText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  ekycStepsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  ekycStepPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  ekycStepPillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  ekycStepPillDone: {
    backgroundColor: COLORS.emerald,
    borderColor: COLORS.emerald,
  },
  ekycStepPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.textMuted,
  },
  shiftChecklistCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
  },
  shiftCheckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  shiftCheckText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.text,
  },
  shiftRefreshGps: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.secondary,
  },
  shiftStatusTag: {
    fontSize: 11,
    fontWeight: '800',
  },
  ekycErrorOverlay: {
    position: 'absolute',
    inset: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  fillLightBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  fillLightBtnOn: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FCD34D',
  },
  fillLightText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.textMuted,
  },
  waitingCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
  },
  waitingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  waitingTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.text,
  },
  waitingRefreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    backgroundColor: '#EFF6FF',
  },
  waitingRefreshText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.secondary,
  },
  waitingEmpty: {
    fontSize: 12,
    color: COLORS.textMuted,
    lineHeight: 17,
    marginTop: 4,
  },
  waitingItem: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 10,
    backgroundColor: '#F8FAFC',
    gap: 4,
  },
  waitingItemSelected: {
    borderColor: COLORS.amber,
    backgroundColor: '#FFFBEB',
  },
  waitingItemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  waitingCode: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.text,
  },
  waitingDistPill: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  waitingDistText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#92400E',
  },
  waitingAddr: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  waitingFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  waitingMeta: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  waitingIncome: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.emerald,
  },
  claimBtn: {
    backgroundColor: COLORS.amber,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
    minWidth: 88,
    alignItems: 'center',
  },
  claimBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  waitingSwipeItem: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 10,
    backgroundColor: '#F8FAFC',
    gap: 3,
  },
  waitingSwipeHint: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginBottom: 2,
  },
  waitingPagePill: {
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    borderRadius: 999,
  },
  waitingPageText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.text,
  },
  waitingGoodsText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.text,
  },
  offerGoodsMeta: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#B45309',
    marginTop: 4,
  },
  lockBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: RADIUS.md,
    padding: 12,
  },
  lockBannerTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#991B1B',
  },
  lockBannerDesc: {
    fontSize: 11.5,
    color: '#7F1D1D',
    marginTop: 2,
  },
  confirmAcceptBox: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: RADIUS.md,
    padding: 10,
    gap: 8,
  },
  confirmAcceptText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#92400E',
    textAlign: 'center',
  },
  activeOrderChip: {
    backgroundColor: '#E0F2FE',
    borderColor: '#7DD3FC',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  activeOrderChipSelected: {
    backgroundColor: '#0369A1',
    borderColor: '#0369A1',
  },
  activeOrderChipText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#0369A1',
  },
  activeOrderChipTextSelected: {
    color: '#FFFFFF',
  },
});
