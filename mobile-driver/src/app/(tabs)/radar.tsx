import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
  Camera as CameraIcon,
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  Power,
  Radio,
  ShieldCheck,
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
  calculateCommissionBreakdown,
  calculateInstantCashFlow,
  formatVnd,
  hasSufficientWalletBalance,
  LOW_WALLET_WARNING_THRESHOLD_VND,
} from '../../services/instantOrderLogic';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { InstantDriverAttendanceDto, LivenessChallengeResponse, WalletResponse } from '../../types';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function RadarScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const {
    isOnline,
    isTogglingOnline,
    hasRealGps,
    wsStatus,
    location,
    offerState,
    activeOrder,
    toggleOnline,
    acceptCurrentOffer,
    rejectCurrentOffer,
    dismissOfferResult,
    refreshLocationOnce,
  } = useDriverDispatch();

  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [todayCheckIn, setTodayCheckIn] = useState<InstantDriverAttendanceDto | null>(null);
  const [faceModalOpen, setFaceModalOpen] = useState(false);
  const [verifyingFace, setVerifyingFace] = useState(false);
  const [ekycRunning, setEkycRunning] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [challenge, setChallenge] = useState<LivenessChallengeResponse | null>(null);
  const [activeStepIdx, setActiveStepIdx] = useState<number>(0);
  const [capturedCount, setCapturedCount] = useState<number>(0);
  const [faceError, setFaceError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const cameraRef = useRef<CameraView | null>(null);
  const modalOpenRef = useRef(false);
  modalOpenRef.current = faceModalOpen;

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
    loadWalletAndCheckIn();
  }, [loadWalletAndCheckIn]);

  useFocusEffect(
    useCallback(() => {
      loadWalletAndCheckIn();
    }, [loadWalletAndCheckIn])
  );

  const toggleTransitionLoading =
    verifyingFace || ekycRunning || isTogglingOnline || (isOnline && wsStatus === 'CONNECTING');

  const prepareBankingEkycModal = async () => {
    setFaceError(null);
    setActiveStepIdx(0);
    setCapturedCount(0);
    setCameraReady(false);

    const camPerm = await Camera.requestCameraPermissionsAsync();
    if (camPerm.status !== 'granted' && Platform.OS !== 'web') {
      Alert.alert('Cần quyền Camera', 'Vui lòng cấp quyền Camera để thực hiện xác thực khuôn mặt eKYC.');
      return;
    }

    setFaceModalOpen(true);
    void refreshLocationOnce();
    try {
      const ch = await getAttendanceLivenessChallenge();
      setChallenge(ch);
    } catch (err) {
      setChallenge(null);
      setFaceError(extractApiErrorMessage(err, 'Không thể khởi tạo thử thách eKYC từ máy chủ.'));
    }
  };

  const handleToggleOnlineWithFaceGate = async () => {
    if (toggleTransitionLoading) return;
    if (isOnline) {
      await toggleOnline();
      return;
    }
    await prepareBankingEkycModal();
  };

  const handleStartEkycAndCheckIn = async () => {
    if (verifyingFace || ekycRunning) return;
    setFaceError(null);

    let activeChallenge = challenge;
    if (!activeChallenge) {
      try {
        activeChallenge = await getAttendanceLivenessChallenge();
        setChallenge(activeChallenge);
      } catch (err) {
        setFaceError(extractApiErrorMessage(err, 'Không thể tải phiên thử thách eKYC.'));
        return;
      }
    }

    if (!cameraRef.current) {
      setFaceError('Camera chưa sẵn sàng. Vui lòng đợi 1 giây rồi thử lại.');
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
        await new Promise((resolve) => setTimeout(resolve, Math.max(950, step.durationMs)));
        if (!modalOpenRef.current || !cameraRef.current) {
          return;
        }
        const snap = await cameraRef.current.takePictureAsync({
          base64: true,
          quality: 0.42,
          shutterSound: false,
        });
        if (!snap?.base64) {
          throw new Error('Không thể thu khung hình từ camera trước. Vui lòng thử lại.');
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
      });

      setTodayCheckIn(att);
      setFaceModalOpen(false);
      Alert.alert(
        'Xác thực eKYC thành công',
        `Thực thể sống hợp lệ • Độ khớp FaceID: ${att.faceMatchConfidence ?? '--'}%. Radar đã sẵn sàng nhận đơn.`
      );
      if (!isOnline) {
        await toggleOnline();
      }
    } catch (err) {
      setFaceError(
        extractApiErrorMessage(
          err,
          'Xác thực eKYC thất bại. Vui lòng làm đúng theo hướng dẫn cử động và giữ khuôn mặt rõ nét.'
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
              refreshLocationOnce();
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
        {activeOrder &&
          activeOrder.status !== 'DELIVERED' &&
          activeOrder.status !== 'RETURNED' && (
          <TouchableOpacity
            style={styles.activeBanner}
            onPress={() => router.push('/(tabs)/active-order')}
          >
            <Navigation size={18} color="#FFFFFF" />
            <View style={{ flex: 1 }}>
              <Text style={styles.activeTitle}>
                Đang thực hiện đơn #{activeOrder.trackingCode}
              </Text>
              <Text style={styles.activeSub} numberOfLines={1}>
                {activeOrder.status === 'ASSIGNED'
                  ? `Đi lấy hàng: ${activeOrder.pickupAddress}`
                  : activeOrder.status === 'RETURNING'
                    ? `Hoàn hàng về Shop: ${activeOrder.pickupAddress}`
                    : `Đang đi giao: ${activeOrder.dropoffAddress}`}
              </Text>
            </View>
            <Text style={styles.activeAction}>Mở đơn</Text>
          </TouchableOpacity>
        )}

        {/* Face Check-in status card */}
        <TouchableOpacity
          style={[
            styles.faceBanner,
            isOnline ? styles.faceBannerOk : styles.faceBannerNeed,
          ]}
          onPress={() => {
            if (!isOnline && !toggleTransitionLoading) {
              void prepareBankingEkycModal();
            }
          }}
          disabled={isOnline || toggleTransitionLoading}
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

        {/* Interactive Street Map (Expanded Viewport) */}
        <View style={styles.mapSection}>
          <DriverMapView
            driverLocation={{
              lat: location.lat,
              lng: location.lng,
              label: hasRealGps ? 'Vị trí GPS của bạn' : 'Đang dò vị trí GPS...',
            }}
            height={420}
            onRecenterPress={() => {
              void refreshLocationOnce();
            }}
          />
        </View>
      </ScrollView>

      {/* Banking-Style eKYC Live Camera Check-in Modal */}
      <Modal visible={faceModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={{ alignItems: 'center', gap: 6 }}>
              <View style={styles.ekycBadge}>
                <ShieldCheck size={14} color={COLORS.emerald} />
                <Text style={styles.ekycBadgeText}>eKYC Chuẩn Ngân Hàng • Chống giả mạo ảnh</Text>
              </View>
              <Text style={styles.resultTitle}>Xác thực thực thể sống trước ca</Text>
              <Text style={styles.resultSub}>
                {challenge?.steps?.[activeStepIdx]?.instruction ||
                  'Đưa khuôn mặt vào khung oval và thực hiện theo hướng dẫn 3 bước.'}
              </Text>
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
                {faceModalOpen && (
                  <CameraView
                    ref={cameraRef}
                    style={styles.ekycCamera}
                    facing="front"
                    onCameraReady={() => setCameraReady(true)}
                  />
                )}
                {(verifyingFace || ekycRunning) && (
                  <View style={styles.ekycOverlayBar}>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                    <Text style={styles.ekycOverlayText}>
                      {verifyingFace
                        ? 'Đang đối chiếu eKYC...'
                        : `Bước ${activeStepIdx + 1}/${challenge?.steps?.length ?? 3} • Giữ mặt trong khung`}
                    </Text>
                  </View>
                )}
              </View>
            </View>

            {/* 3-Step Progress Pills */}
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
                        B{s.stepIndex}: {s.code === 'STRAIGHT' ? 'Thẳng' : s.code === 'TURN_LEFT' ? 'Trái' : s.code === 'TURN_RIGHT' ? 'Phải' : s.code === 'LOOK_CLOSE' ? 'Gần' : 'Cười'}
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
                onPress={() => setFaceModalOpen(false)}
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
                      ? 'Bắt đầu quét eKYC'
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
                      onPress={acceptCurrentOffer}
                      disabled={offerState.status === 'ACCEPTING' || !canAffordOffer}
                    >
                      {offerState.status === 'ACCEPTING' ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <Text style={styles.acceptText}>Nhận đơn ngay</Text>
                      )}
                    </TouchableOpacity>
                  </View>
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
});
