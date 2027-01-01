import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Camera, CameraView } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  Camera as CameraIcon,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Navigation,
  Package,
  Phone,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react-native';
import { DriverMapView } from '../../components/DriverMapView';
import { useAuth } from '../../context/AuthContext';
import { useDriverDispatch } from '../../context/DriverDispatchContext';
import {
  cancelDriverOrder,
  completeOrder,
  completeReturnOrder,
  extractApiErrorMessage,
  getOrderChatSession,
  getRoute,
  initiateReturnOrder,
  pickupOrder,
  sendOrderChatMessage,
  uploadMediaImage,
} from '../../services/api';
import {
  DRIVER_CANCEL_PRESET_REASONS,
  isInstantOrderChatOpen,
  mergeDriverChatMessages,
  validateReturnFeeAmount,
} from '../../services/driverAppHelpers';
import { driverWsClient } from '../../services/wsClient';
import {
  calculateCommissionBreakdown,
  calculateInstantCashFlow,
  formatVnd,
} from '../../services/instantOrderLogic';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { DispatchRouteResponse, OrderChatMessage, OrderChatSession } from '../../types';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

const QUICK_REFUSAL_REASONS = [
  'Khách không nghe máy nhiều lần',
  'Khách từ chối nhận hàng',
  'Sai địa chỉ / Không liên lạc được',
] as const;

export default function ActiveOrderScreen() {
  const insets = useSafeAreaInsets();
  const { user, refreshUser } = useAuth();
  const {
    activeOrder,
    activeOrders,
    maxActiveOrders,
    selectActiveOrder,
    location,
    setActiveOrderState,
    removeActiveOrder,
    refreshLocationOnce,
    refreshWaitingOrders,
    forceOffline,
  } = useDriverDispatch();

  const [routeData, setRouteData] = useState<DispatchRouteResponse | null>(null);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [podReceiverName, setPodReceiverName] = useState('');
  const [podPhotoUrl, setPodPhotoUrl] = useState('');
  const [uploadingPod, setUploadingPod] = useState(false);
  const [podCamModalOpen, setPodCamModalOpen] = useState(false);
  const [podCamReady, setPodCamReady] = useState(false);
  const podCameraRef = useRef<CameraView | null>(null);
  const [podSignatureNote, setPodSignatureNote] = useState('');
  const [cashConfirmed, setCashConfirmed] = useState(true);

  // Bom-hàng / Return Modal & Fields
  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [returnReason, setReturnReason] = useState('');
  const [returnFeeInput, setReturnFeeInput] = useState('0');
  const [returnShopReceiver, setReturnShopReceiver] = useState('');

  // Hủy đơn sau khi vừa nhận (chỉ khi status === 'ASSIGNED')
  const [driverCancelModalOpen, setDriverCancelModalOpen] = useState(false);
  const [driverCancelReason, setDriverCancelReason] = useState('');
  const lastViewedOrderIdRef = useRef<number | null>(null);

  // Chat trực tiếp Tài xế <-> Shop cho đơn Hỏa tốc đang thực hiện
  const [chatModalOpen, setChatModalOpen] = useState(false);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatSending, setChatSending] = useState(false);
  const [chatSession, setChatSession] = useState<OrderChatSession | null>(null);
  const [chatMessages, setChatMessages] = useState<OrderChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const chatModalOpenRef = useRef(false);
  chatModalOpenRef.current = chatModalOpen;

  useEffect(() => {
    if (!activeOrder) {
      lastViewedOrderIdRef.current = null;
      setRouteData(null);
      setChatModalOpen(false);
      setChatSession(null);
      setChatMessages([]);
      setChatInput('');
      setUnreadChatCount(0);
      return;
    }

    if (lastViewedOrderIdRef.current !== activeOrder.orderId) {
      lastViewedOrderIdRef.current = activeOrder.orderId;
      setPodPhotoUrl('');
      setPodSignatureNote('');
      setReturnReason('');
      setReturnModalOpen(false);
      setDriverCancelReason('');
      setDriverCancelModalOpen(false);
      setCashConfirmed(true);
      setChatModalOpen(false);
      setChatSession(null);
      setChatMessages([]);
      setChatInput('');
      setUnreadChatCount(0);
    }

    if (activeOrder.status === 'RETURNING') {
      setReturnShopReceiver(activeOrder.senderName || 'Chủ Shop');
      setReturnFeeInput(String(activeOrder.returnFeeAmount ?? 0));
    } else {
      setPodReceiverName(activeOrder.receiverName || '');
    }

    const goingToPickupOrShop =
      activeOrder.status === 'ASSIGNED' || activeOrder.status === 'RETURNING';
    const destLat = goingToPickupOrShop
      ? activeOrder.pickupLat
      : activeOrder.dropoffLat;
    const destLng = goingToPickupOrShop
      ? activeOrder.pickupLng
      : activeOrder.dropoffLng;

    const fetchRoute = () => {
      setLoadingRoute(true);
      getRoute(location.lat, location.lng, destLat, destLng)
        .then((res) => setRouteData(res))
        .catch(() => {
          setRouteData(null);
        })
        .finally(() => setLoadingRoute(false));
    };

    fetchRoute();
    const timer = setInterval(fetchRoute, 15000);
    return () => clearInterval(timer);
  }, [activeOrder?.orderId, activeOrder?.status]);

  const loadOrderChat = async (trackingCode: string, silent: boolean = false) => {
    if (!trackingCode) return;
    if (!silent) setChatLoading(true);
    try {
      const session = await getOrderChatSession(trackingCode);
      setChatSession(session);
      setChatMessages((prev) =>
        mergeDriverChatMessages(prev, session.messages || [], user?.userId)
      );
    } catch {
      // Keep current chat state cleanly on transient error
    } finally {
      if (!silent) setChatLoading(false);
    }
  };

  useEffect(() => {
    if (!activeOrder?.trackingCode) return;
    void loadOrderChat(activeOrder.trackingCode, true);

    const unsub = driverWsClient.onMessage((msg) => {
      if (msg.type === 'ORDER_CHAT_MESSAGE' && msg.orderId === activeOrder.orderId && msg.message) {
        setChatMessages((prev) => mergeDriverChatMessages(prev, msg.message, user?.userId));
        if (!chatModalOpenRef.current && msg.message.senderRole === 'SHOP') {
          setUnreadChatCount((c) => c + 1);
        }
      } else if (msg.type === 'ORDER_CHAT_CLOSED' && msg.orderId === activeOrder.orderId) {
        setChatSession((prev) =>
          prev
            ? {
                ...prev,
                chatOpen: false,
                closedReason:
                  msg.closedReason || 'Đơn hàng đã hoàn thành — phiên trò chuyện đã kết thúc',
              }
            : {
                orderId: activeOrder.orderId,
                trackingCode: activeOrder.trackingCode,
                serviceType: 'INSTANT',
                currentStatus: activeOrder.status,
                chatAvailable: true,
                chatOpen: false,
                closedReason:
                  msg.closedReason || 'Đơn hàng đã hoàn thành — phiên trò chuyện đã kết thúc',
                messages: [],
              }
        );
      }
    });
    return () => unsub();
  }, [activeOrder?.orderId, activeOrder?.trackingCode, user?.userId]);

  useEffect(() => {
    if (!chatModalOpen || !activeOrder?.trackingCode) return;
    setUnreadChatCount(0);
    void loadOrderChat(activeOrder.trackingCode, true);
    const timer = setInterval(() => {
      void loadOrderChat(activeOrder.trackingCode, true);
    }, 4000);
    return () => clearInterval(timer);
  }, [chatModalOpen, activeOrder?.trackingCode]);

  const handleOpenChatModal = () => {
    if (!activeOrder?.trackingCode) return;
    setUnreadChatCount(0);
    setChatModalOpen(true);
    void loadOrderChat(activeOrder.trackingCode, false);
  };

  const handleSendDriverChat = async (presetText?: string) => {
    if (!activeOrder?.trackingCode || chatSending) return;
    const text = (presetText ?? chatInput).trim();
    if (!text) return;
    if (!isInstantOrderChatOpen(activeOrder.status, chatSession?.chatOpen ?? true)) {
      Alert.alert(
        'Phiên trò chuyện đã đóng',
        chatSession?.closedReason || 'Đơn hàng đã hoàn thành nên không thể nhắn tin thêm.'
      );
      return;
    }

    setChatSending(true);
    try {
      const saved = await sendOrderChatMessage(activeOrder.trackingCode, text);
      setChatMessages((prev) => mergeDriverChatMessages(prev, saved, user?.userId));
      if (!presetText) setChatInput('');
    } catch (err) {
      Alert.alert(
        'Không thể gửi tin nhắn',
        extractApiErrorMessage(err, 'Phiên trò chuyện có thể đã đóng hoặc kết nối gián đoạn.')
      );
      void loadOrderChat(activeOrder.trackingCode, true);
    } finally {
      setChatSending(false);
    }
  };

  const uploadPickedAsset = async (uri: string, base64?: string | null) => {
    setUploadingPod(true);
    try {
      const cloudUrl = await uploadMediaImage(uri, 'pod', false, base64);
      setPodPhotoUrl(cloudUrl);
    } catch (err) {
      Alert.alert(
        'Lỗi tải ảnh POD',
        extractApiErrorMessage(err, 'Không thể tải ảnh POD lên máy chủ. Vui lòng thử lại.')
      );
    } finally {
      setUploadingPod(false);
    }
  };

  // Recover pending camera result if Android reclaimed Expo activity after tapping ✓ in system camera
  useEffect(() => {
    if (Platform.OS !== 'android' || typeof ImagePicker.getPendingResultAsync !== 'function') {
      return;
    }
    ImagePicker.getPendingResultAsync()
      .then((results) => {
        const list = Array.isArray(results) ? results : [];
        const validResult = list.find(
          (item): item is ImagePicker.ImagePickerSuccessResult =>
            Boolean(item && !('canceled' in item && item.canceled) && 'assets' in item && item.assets?.[0]?.uri)
        );
        const asset = validResult?.assets?.[0];
        if (asset?.uri) {
          void uploadPickedAsset(asset.uri, asset.base64);
        }
      })
      .catch(() => {
        // Ignore if no pending result
      });
  }, []);

  const handleOpenInAppPodCamera = async () => {
    try {
      const existing = await Camera.getCameraPermissionsAsync();
      const camPerm =
        existing.status === 'granted' ? existing : await Camera.requestCameraPermissionsAsync();
      if (camPerm.status !== 'granted' && Platform.OS !== 'web') {
        Alert.alert('Cần quyền Camera', 'Vui lòng cấp quyền Camera để chụp ảnh giao hàng.');
        return;
      }
      setPodCamReady(false);
      setPodCamModalOpen(true);
    } catch (err) {
      Alert.alert('Không thể mở Camera', extractApiErrorMessage(err, 'Không thể khởi tạo Camera.'));
    }
  };

  const handleSnapInAppPodCamera = async () => {
    if (!podCameraRef.current || uploadingPod) return;
    try {
      setUploadingPod(true);
      const snap = await podCameraRef.current.takePictureAsync({
        quality: 0.55,
        base64: true,
        exif: false,
      });
      setPodCamModalOpen(false);
      if (snap?.uri) {
        const cloudUrl = await uploadMediaImage(snap.uri, 'pod', false, snap.base64);
        setPodPhotoUrl(cloudUrl);
      }
    } catch (err) {
      Alert.alert(
        'Lỗi chụp / tải ảnh POD',
        extractApiErrorMessage(err, 'Không thể chụp hoặc tải ảnh lên. Vui lòng thử lại.')
      );
    } finally {
      setUploadingPod(false);
    }
  };

  const handleCapturePodPhoto = async () => {
    if (uploadingPod) return;
    try {
      const pickerPerm = await ImagePicker.requestCameraPermissionsAsync();
      if (pickerPerm.status === 'granted') {
        const res = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.55,
          base64: true,
          exif: false,
        });
        if (!res.canceled && res.assets?.[0]?.uri) {
          await uploadPickedAsset(res.assets[0].uri, res.assets[0].base64);
          return;
        }
        if (res.canceled) {
          return;
        }
      }
      const libPerm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (libPerm.status === 'granted') {
        const libRes = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.55,
          base64: true,
          exif: false,
        });
        if (!libRes.canceled && libRes.assets?.[0]?.uri) {
          await uploadPickedAsset(libRes.assets[0].uri, libRes.assets[0].base64);
        }
      } else {
        await handleOpenInAppPodCamera();
      }
    } catch (err) {
      Alert.alert(
        'Lỗi camera hệ thống',
        extractApiErrorMessage(err, 'Đang chuyển sang Camera trong ứng dụng...')
      );
      await handleOpenInAppPodCamera();
    }
  };

  const handlePickupConfirm = async () => {
    if (!activeOrder) return;
    setSubmitting(true);
    try {
      await pickupOrder(activeOrder.orderId);
      await setActiveOrderState({
        ...activeOrder,
        status: 'PICKED_UP',
        pickedUpAt: new Date().toISOString(),
      });
      Alert.alert('Đã lấy hàng', 'Đơn hàng chuyển sang trạng thái Đang đi giao.');
    } catch (err) {
      Alert.alert(
        'Lỗi xác nhận lấy hàng',
        extractApiErrorMessage(err, 'Không thể xác nhận đã lấy hàng.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCallPhone = async (phone?: string, label: string = 'liên hệ') => {
    const cleanPhone = (phone || '').replace(/[^\d+]/g, '');
    if (!cleanPhone) {
      Alert.alert('Chưa có số điện thoại', `Không tìm thấy số điện thoại ${label}.`);
      return;
    }
    const telUrl = `tel:${cleanPhone}`;
    try {
      await Linking.openURL(telUrl);
    } catch {
      Alert.alert('Không thể mở trình gọi điện', `Số điện thoại ${label}: ${cleanPhone}`);
    }
  };

  const handleOpenGoogleMaps = async () => {
    if (!activeOrder) return;
    const isPickupOrReturn =
      activeOrder.status === 'ASSIGNED' || activeOrder.status === 'RETURNING';
    const targetLat = isPickupOrReturn ? activeOrder.pickupLat : activeOrder.dropoffLat;
    const targetLng = isPickupOrReturn ? activeOrder.pickupLng : activeOrder.dropoffLng;

    const webUrl = `https://www.google.com/maps/dir/?api=1&destination=${targetLat},${targetLng}&travelmode=driving`;
    const nativeUrl =
      Platform.OS === 'android'
        ? `google.navigation:q=${targetLat},${targetLng}&mode=d`
        : Platform.OS === 'ios'
          ? `comgooglemaps://?daddr=${targetLat},${targetLng}&directionsmode=driving`
          : webUrl;

    try {
      const canOpenNative = Platform.OS !== 'web' && (await Linking.canOpenURL(nativeUrl));
      await Linking.openURL(canOpenNative ? nativeUrl : webUrl);
    } catch {
      await Linking.openURL(webUrl).catch(() => {
        Alert.alert('Không thể mở Google Maps', 'Vui lòng cài đặt Google Maps hoặc kiểm tra trình duyệt.');
      });
    }
  };

  const handleCompleteDelivery = async () => {
    if (!activeOrder) return;
    if (!podReceiverName.trim()) {
      Alert.alert('Thiếu tên người nhận', 'Vui lòng nhập tên người nhận hàng.');
      return;
    }
    if (!podPhotoUrl.trim()) {
      Alert.alert(
        'Bắt buộc chụp ảnh giao hàng',
        'Vui lòng chụp ảnh bằng chứng đã giao hàng (POD) cho khách trước khi bấm Hoàn tất!'
      );
      return;
    }

    const breakdown = calculateCommissionBreakdown(
      activeOrder.shippingFee,
      0.2,
      activeOrder.paymentMethod
    );
    const cashFlow = calculateInstantCashFlow(
      activeOrder.codAmount,
      activeOrder.shippingFee,
      activeOrder.paymentParty,
      activeOrder.paymentMethod
    );
    const isCash = activeOrder.paymentMethod?.toUpperCase() === 'CASH';
    if ((isCash || cashFlow.collectFromReceiverCash > 0) && !cashConfirmed) {
      Alert.alert(
        'Xác nhận thu tiền mặt',
        `Vui lòng xác nhận đã thu đủ ${formatVnd(cashFlow.collectFromReceiverCash)} tiền mặt từ khách.`
      );
      return;
    }

    const executeComplete = async () => {
      setSubmitting(true);
      try {
        const latestLoc = await refreshLocationOnce();
        await completeOrder(activeOrder.orderId, {
          podPhotoUrl: podPhotoUrl.trim(),
          podSignatureUrl: podSignatureNote.trim() || `SIGNED:${podReceiverName.trim()}`,
          podLatitude: latestLoc.lat,
          podLongitude: latestLoc.lng,
          podReceiverName: podReceiverName.trim(),
          cashCollected: isCash ? cashConfirmed : false,
        });

        const remainingCount = activeOrders.filter(
          (o) => o.orderId !== activeOrder.orderId
        ).length;
        await removeActiveOrder(activeOrder.orderId);
        setPodPhotoUrl('');
        setPodSignatureNote('');

        Alert.alert(
          'Giao hàng thành công!',
          isCash
            ? `Đã khấu trừ hoa hồng ${formatVnd(breakdown.commissionAmount)} từ ví.`
            : `Đã cộng ${formatVnd(breakdown.driverNetAmount)} vào ví của bạn.`
        );
        if (remainingCount === 0) {
          router.replace('/(tabs)/radar');
        }
      } catch (err) {
        Alert.alert(
          'Lỗi hoàn tất giao hàng',
          extractApiErrorMessage(err, 'Không thể hoàn tất đơn hàng.')
        );
      } finally {
        setSubmitting(false);
      }
    };

    const confirmSummary = `Người nhận: ${podReceiverName.trim()}${
      cashFlow.collectFromReceiverCash > 0
        ? `\nSố tiền cần thu của khách: ${formatVnd(cashFlow.collectFromReceiverCash)}`
        : ''
    }\n\nBạn chắc chắn đã giao hàng tận tay khách và muốn hoàn tất đơn này?`;

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && !window.confirm(confirmSummary)) {
        return;
      }
      await executeComplete();
      return;
    }

    Alert.alert('Xác nhận đã giao hàng?', confirmSummary, [
      { text: 'Kiểm tra lại', style: 'cancel' },
      {
        text: 'Xác nhận Đã giao',
        onPress: () => {
          void executeComplete();
        },
      },
    ]);
  };

  const handleInitiateReturn = async () => {
    if (!activeOrder) return;
    const cleanReason = returnReason.trim();
    if (!cleanReason) {
      Alert.alert('Thiếu lý do hoàn hàng', 'Vui lòng nhập lý do khách không nhận / bom hàng.');
      return;
    }
    const feeCheck = validateReturnFeeAmount(returnFeeInput);
    if (!feeCheck.valid) {
      Alert.alert('Phí hoàn hàng chưa hợp lệ', feeCheck.error || 'Vui lòng nhập số tiền hợp lệ.');
      return;
    }

    setSubmitting(true);
    try {
      await initiateReturnOrder(activeOrder.orderId, {
        returnFeeAmount: feeCheck.amount,
        returnReason: cleanReason,
      });
      await setActiveOrderState({
        ...activeOrder,
        status: 'RETURNING',
        returnFeeAmount: feeCheck.amount,
        returnReason: cleanReason,
        returningAt: new Date().toISOString(),
      });
      setReturnModalOpen(false);
      setPodPhotoUrl('');
      setPodSignatureNote('');
      Alert.alert(
        'Đã chuyển sang Hoàn hàng về Shop',
        `Phí hoàn hàng thỏa thuận: ${formatVnd(feeCheck.amount)}. Vui lòng quay đầu trả hàng cho Shop.`
      );
    } catch (err) {
      Alert.alert(
        'Không thể chuyển hoàn hàng',
        extractApiErrorMessage(err, 'Không thể khởi tạo yêu cầu hoàn hàng.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteReturn = async () => {
    if (!activeOrder) return;
    const receiver = returnShopReceiver.trim();
    if (!receiver) {
      Alert.alert('Thiếu tên người nhận hoàn', 'Vui lòng nhập tên người nhận lại hàng tại Shop.');
      return;
    }
    const feeCheck = validateReturnFeeAmount(returnFeeInput);
    if (!feeCheck.valid) {
      Alert.alert('Phí hoàn hàng chưa hợp lệ', feeCheck.error || 'Vui lòng nhập số tiền hợp lệ.');
      return;
    }
    if (!podPhotoUrl.trim()) {
      Alert.alert('Bắt buộc chụp ảnh hoàn hàng', 'Vui lòng chụp ảnh bàn giao hàng hoàn cho Shop.');
      return;
    }

    setSubmitting(true);
    try {
      const latestLoc = await refreshLocationOnce();
      await completeReturnOrder(activeOrder.orderId, {
        podPhotoUrl: podPhotoUrl.trim(),
        podSignatureUrl: podSignatureNote.trim() || `RETURN_SIGNED:${receiver}`,
        podLatitude: latestLoc.lat,
        podLongitude: latestLoc.lng,
        podReceiverName: receiver,
        returnFeeAmount: feeCheck.amount,
      });

      const breakdown = calculateCommissionBreakdown(
        activeOrder.shippingFee,
        0.2,
        activeOrder.paymentMethod
      );
      const remainingCount = activeOrders.filter(
        (o) => o.orderId !== activeOrder.orderId
      ).length;
      await removeActiveOrder(activeOrder.orderId);
      setPodPhotoUrl('');
      setPodSignatureNote('');
      setReturnReason('');

      Alert.alert(
        'Đã hoàn trả hàng cho Shop!',
        `Phí hoàn hàng thỏa thuận: ${formatVnd(feeCheck.amount)}. Phí ship ban đầu (${formatVnd(
          breakdown.shippingFee
        )}) đã được quyết toán theo quy định.`
      );
      if (remainingCount === 0) {
        router.replace('/(tabs)/radar');
      }
    } catch (err) {
      Alert.alert(
        'Lỗi hoàn tất hoàn hàng',
        extractApiErrorMessage(err, 'Không thể xác nhận hoàn trả hàng cho Shop.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!activeOrder) {
    return (
      <View
        style={[
          styles.emptyContainer,
          {
            paddingTop: getScreenTopPadding(insets.top),
            paddingBottom: getScreenBottomPadding(insets.bottom),
          },
        ]}
      >
        <Package size={48} color={COLORS.textLight} />
        <Text style={styles.emptyTitle}>Chưa có đơn Hỏa tốc đang giao</Text>
        <Text style={styles.emptySub}>
          Hãy bật Radar trực tuyến để nhận đơn giao hàng Hỏa tốc gần bạn.
        </Text>
        <TouchableOpacity
          style={styles.goRadarBtn}
          onPress={() => router.push('/(tabs)/radar')}
        >
          <Text style={styles.goRadarText}>Mở Radar nhận đơn</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const breakdown = calculateCommissionBreakdown(
    activeOrder.shippingFee,
    0.2,
    activeOrder.paymentMethod
  );
  const cashFlow = calculateInstantCashFlow(
    activeOrder.codAmount,
    activeOrder.shippingFee,
    activeOrder.paymentParty,
    activeOrder.paymentMethod
  );
  const isCash = breakdown.paymentMethod === 'CASH';
  const isReturning = activeOrder.status === 'RETURNING';

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.container,
          {
            paddingTop: getScreenTopPadding(insets.top, 8),
            paddingBottom: getScreenBottomPadding(insets.bottom, 32),
          },
        ]}
      >
        {activeOrders.length > 1 && (
          <View style={styles.multiOrderBar}>
            <Text style={styles.multiOrderCaption}>
              Đang nhận {activeOrders.length}/{maxActiveOrders} đơn Hỏa tốc • Chạm để chuyển đơn:
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.multiOrderPillsRow}
            >
              {activeOrders.map((ord) => {
                const selected = ord.orderId === activeOrder.orderId;
                const phaseLabel =
                  ord.status === 'ASSIGNED'
                    ? 'Chờ lấy'
                    : ord.status === 'RETURNING'
                      ? 'Đang hoàn'
                      : 'Đang giao';
                return (
                  <TouchableOpacity
                    key={ord.orderId}
                    style={[
                      styles.multiOrderPill,
                      selected && styles.multiOrderPillActive,
                    ]}
                    onPress={() => selectActiveOrder(ord.orderId)}
                  >
                    <Text
                      style={[
                        styles.multiOrderPillCode,
                        selected && styles.multiOrderPillTextActive,
                      ]}
                    >
                      #{ord.trackingCode}
                    </Text>
                    <Text
                      style={[
                        styles.multiOrderPillStatus,
                        selected && styles.multiOrderPillTextActive,
                      ]}
                    >
                      {phaseLabel}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.trackingTitle}>Đơn #{activeOrder.trackingCode}</Text>
            <Text
              style={[
                styles.statusSub,
                isReturning && { color: COLORS.amber },
              ]}
            >
              {activeOrder.status === 'ASSIGNED'
                ? 'Bước 1/2: Di chuyển đến điểm lấy hàng'
                : isReturning
                  ? 'Hoàn hàng: Đang quay đầu trả hàng về Shop'
                  : 'Bước 2/2: Đang giao hàng đến người nhận'}
            </Text>
          </View>
          <View style={styles.distancePill}>
            <Navigation size={14} color={COLORS.secondary} />
            <Text style={styles.distanceText}>
              {(routeData?.distanceKm ?? activeOrder.distanceKm).toFixed(2)} km
            </Text>
          </View>
        </View>

        {/* Interactive Street Map + OSRM Route Polyline */}
        <View style={styles.mapWrap}>
          <DriverMapView
            driverLocation={{ lat: location.lat, lng: location.lng, label: 'Tài xế' }}
            pickupLocation={{
              lat: activeOrder.pickupLat,
              lng: activeOrder.pickupLng,
              label: isReturning ? 'Shop (Điểm hoàn hàng)' : 'Điểm lấy hàng',
            }}
            dropoffLocation={{
              lat: activeOrder.dropoffLat,
              lng: activeOrder.dropoffLng,
              label: 'Điểm giao hàng',
            }}
            polyline={routeData?.polyline}
            height={250}
          />
          <TouchableOpacity style={styles.googleMapsBtn} onPress={handleOpenGoogleMaps}>
            <Navigation size={16} color="#FFFFFF" />
            <Text style={styles.googleMapsBtnText}>
              {activeOrder.status === 'ASSIGNED'
                ? 'Chỉ đường Google Maps đến Shop lấy hàng'
                : isReturning
                  ? 'Chỉ đường Google Maps hoàn hàng về Shop'
                  : 'Chỉ đường Google Maps đến Khách nhận'}
            </Text>
          </TouchableOpacity>
          {loadingRoute && (
            <Text style={styles.routeNote}>Đang tải lộ trình đường phố OSRM...</Text>
          )}
          {routeData && (
            <Text style={styles.routeNote}>
              Ước tính {routeData.durationMinutes} phút •{' '}
              {routeData.fallbackUsed ? 'Tuyến dự phòng Haversine ×1.3' : 'Tuyến OSRM tối ưu'}
            </Text>
          )}
        </View>

        {/* Route & Contact Card */}
        <View style={styles.card}>
          <View style={styles.pointRow}>
            <MapPin size={18} color={COLORS.emerald} />
            <View style={{ flex: 1 }}>
              <Text style={styles.pointLabel}>
                {isReturning ? 'Điểm hoàn hàng (Shop / Người gửi)' : 'Điểm lấy hàng (Người gửi)'}
              </Text>
              <Text style={styles.pointAddress}>{activeOrder.pickupAddress}</Text>
              <View style={styles.contactActionRow}>
                <Text style={styles.pointContact}>
                  {activeOrder.senderName || 'Chủ Shop'}
                  {activeOrder.senderPhone ? ` • ${activeOrder.senderPhone}` : ''}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <TouchableOpacity
                    style={styles.chatShopBtn}
                    onPress={handleOpenChatModal}
                  >
                    <MessageCircle size={13} color="#FFFFFF" />
                    <Text style={styles.callBtnText}>Nhắn tin Shop</Text>
                    {unreadChatCount > 0 && (
                      <View style={styles.chatUnreadBadge}>
                        <Text style={styles.chatUnreadBadgeText}>{unreadChatCount}</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                  {!!activeOrder.senderPhone && (
                    <TouchableOpacity
                      style={styles.callShopBtn}
                      onPress={() => void handleCallPhone(activeOrder.senderPhone, 'Chủ Shop')}
                    >
                      <Phone size={13} color="#FFFFFF" />
                      <Text style={styles.callBtnText}>Gọi Shop</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.pointRow}>
            <MapPin size={18} color={COLORS.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.pointLabel}>Điểm giao hàng (Người nhận)</Text>
              <Text style={styles.pointAddress}>{activeOrder.dropoffAddress}</Text>
              <View style={styles.contactActionRow}>
                <Text style={styles.pointContact}>
                  {activeOrder.receiverName || 'Khách nhận'}
                  {activeOrder.receiverPhone ? ` • ${activeOrder.receiverPhone}` : ''}
                </Text>
                {!!activeOrder.receiverPhone && (
                  <TouchableOpacity
                    style={styles.callCustomerBtn}
                    onPress={() => void handleCallPhone(activeOrder.receiverPhone, 'Khách nhận')}
                  >
                    <Phone size={13} color="#FFFFFF" />
                    <Text style={styles.callBtnText}>Gọi Khách</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </View>
        </View>

        {/* Fee & Payment Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Thông tin thanh toán</Text>
          <View style={styles.kvRow}>
            <Text style={styles.kvLabel}>Phương thức</Text>
            <Text style={styles.kvValue}>
              {isCash ? 'TIỀN MẶT (CASH)' : `${breakdown.paymentMethod} (Trực tuyến)`}
            </Text>
          </View>
          <View style={styles.kvRow}>
            <Text style={styles.kvLabel}>Cước vận chuyển ban đầu</Text>
            <Text style={styles.kvValue}>{formatVnd(breakdown.shippingFee)}</Text>
          </View>
          <View style={styles.kvRow}>
            <Text style={styles.kvLabel}>Hoa hồng hệ thống (20%)</Text>
            <Text style={[styles.kvValue, { color: COLORS.danger }]}>
              -{formatVnd(breakdown.commissionAmount)}
            </Text>
          </View>
          <View style={styles.kvRow}>
            <Text style={styles.kvLabel}>Thu nhập Tài xế (80%)</Text>
            <Text style={[styles.kvValue, { color: COLORS.emerald }]}>
              {formatVnd(breakdown.driverNetAmount)}
            </Text>
          </View>
          <View style={styles.kvRow}>
            <Text style={styles.kvLabel}>Bên trả cước</Text>
            <Text style={styles.kvValue}>
              {cashFlow.paymentParty === 'RECEIVER' ? 'Người nhận trả' : 'Shop gửi trả'}
            </Text>
          </View>
          {cashFlow.codAmount > 0 && (
            <>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Tiền hàng thu hộ (COD)</Text>
                <Text style={styles.kvValue}>{formatVnd(cashFlow.codAmount)}</Text>
              </View>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Ứng trước cho Shop khi lấy hàng</Text>
                <Text style={[styles.kvValue, { color: COLORS.amber }]}>
                  {formatVnd(cashFlow.advanceToShopCash)}
                </Text>
              </View>
            </>
          )}
          {cashFlow.collectFromShopCash > 0 && (
            <View style={styles.kvRow}>
              <Text style={styles.kvLabel}>Thu thêm từ Shop khi lấy hàng</Text>
              <Text style={[styles.kvValue, { color: COLORS.secondary }]}>
                {formatVnd(cashFlow.collectFromShopCash)}
              </Text>
            </View>
          )}
          {cashFlow.collectFromReceiverCash > 0 && (
            <View style={styles.kvRow}>
              <Text style={styles.kvLabel}>Thu của Khách khi giao hàng</Text>
              <Text style={[styles.kvValue, { color: COLORS.primary }]}>
                {formatVnd(cashFlow.collectFromReceiverCash)}
              </Text>
            </View>
          )}
          {isReturning && (
            <View style={styles.kvRow}>
              <Text style={styles.kvLabel}>Phí hoàn hàng thỏa thuận với Shop</Text>
              <Text style={[styles.kvValue, { color: COLORS.amber }]}>
                {formatVnd(activeOrder.returnFeeAmount ?? 0)}
              </Text>
            </View>
          )}
        </View>

        {/* Step 1: Confirm Pickup or Driver Cancel before Pickup */}
        {activeOrder.status === 'ASSIGNED' && (
          <View style={{ gap: 10 }}>
            <TouchableOpacity
              style={[styles.pickupBtn, submitting && styles.btnDisabled]}
              onPress={handlePickupConfirm}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.btnText}>Xác nhận đã lấy hàng</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.driverCancelBtn, submitting && styles.btnDisabled]}
              onPress={() => {
                setDriverCancelReason('');
                setDriverCancelModalOpen(true);
              }}
              disabled={submitting}
            >
              <XCircle size={16} color={COLORS.danger} />
              <Text style={styles.driverCancelBtnText}>
                Hủy nhận đơn ({user?.driverDailyCancelCount ?? 0}/5 hôm nay)
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Step 2: POD & Complete + Bom-hàng Return Trigger */}
        {activeOrder.status === 'PICKED_UP' && (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Xác nhận giao hàng (POD)</Text>

              <Text style={styles.inputLabel}>Tên người nhận thực tế *</Text>
              <TextInput
                style={styles.input}
                value={podReceiverName}
                onChangeText={setPodReceiverName}
                placeholder="Nhập tên người nhận"
                placeholderTextColor={COLORS.textLight}
              />

              <Text style={styles.inputLabel}>Ảnh giao hàng POD *</Text>
              <View style={styles.podRow}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={podPhotoUrl}
                  onChangeText={setPodPhotoUrl}
                  placeholder={uploadingPod ? 'Đang tải ảnh lên...' : 'Bắt buộc chụp ảnh giao hàng POD'}
                  placeholderTextColor={COLORS.textLight}
                  autoCapitalize="none"
                />
                <TouchableOpacity
                  style={[styles.camBtn, uploadingPod && styles.btnDisabled]}
                  onPress={handleCapturePodPhoto}
                  disabled={uploadingPod}
                >
                  {uploadingPod ? (
                    <ActivityIndicator size="small" color={COLORS.secondary} />
                  ) : (
                    <CameraIcon size={18} color={COLORS.secondary} />
                  )}
                  <Text style={styles.camBtnText}>{uploadingPod ? 'Đang tải...' : 'Chụp POD'}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.inAppCamBtn, uploadingPod && styles.btnDisabled]}
                  onPress={handleOpenInAppPodCamera}
                  disabled={uploadingPod}
                >
                  <CameraIcon size={16} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
              {/^https?:\/\//i.test(podPhotoUrl.trim()) && (
                <Image
                  source={{ uri: podPhotoUrl.trim() }}
                  style={styles.podPreviewImg}
                  resizeMode="cover"
                />
              )}

              <Text style={styles.inputLabel}>Chữ ký / Ghi chú bàn giao</Text>
              <TextInput
                style={styles.input}
                value={podSignatureNote}
                onChangeText={setPodSignatureNote}
                placeholder="VD: Đã ký nhận trực tiếp"
                placeholderTextColor={COLORS.textLight}
              />

              {(isCash || cashFlow.collectFromReceiverCash > 0) && (
                <TouchableOpacity
                  style={styles.cashCheckRow}
                  onPress={() => setCashConfirmed((prev) => !prev)}
                >
                  <CheckCircle2
                    size={20}
                    color={cashConfirmed ? COLORS.emerald : COLORS.textLight}
                  />
                  <Text style={styles.cashCheckText}>
                    Xác nhận đã thu đủ {formatVnd(cashFlow.collectFromReceiverCash)} tiền mặt từ khách
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[styles.completeBtn, submitting && styles.btnDisabled]}
                onPress={handleCompleteDelivery}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.btnText}>Hoàn tất giao hàng</Text>
                )}
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.bomHangBtn}
              onPress={() => {
                setReturnReason('');
                setReturnFeeInput('0');
                setReturnModalOpen(true);
              }}
              disabled={submitting}
            >
              <RotateCcw size={18} color={COLORS.amber} />
              <Text style={styles.bomHangBtnText}>
                Khách bom / Không nhận — Hoàn hàng về Shop
              </Text>
            </TouchableOpacity>
          </>
        )}

        {/* Step 3 (Return Flow): Confirm Returned to Shop */}
        {isReturning && (
          <View style={styles.card}>
            <View style={styles.returnBanner}>
              <AlertTriangle size={18} color={COLORS.amber} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.returnBannerTitle}>
                  Đang hoàn hàng về Shop ({activeOrder.senderName || 'Người gửi'})
                </Text>
                {activeOrder.returnReason && (
                  <Text style={styles.returnBannerSub}>Lý do: {activeOrder.returnReason}</Text>
                )}
                <Text style={styles.returnBannerSub}>
                  Phí ship ban đầu ({formatVnd(breakdown.shippingFee)}) vẫn được giữ nguyên & quyết toán bình thường.
                </Text>
              </View>
            </View>

            <Text style={styles.cardTitle}>Xác nhận bàn giao hoàn hàng cho Shop</Text>

            <Text style={styles.inputLabel}>Tên người nhận hàng hoàn tại Shop *</Text>
            <TextInput
              style={styles.input}
              value={returnShopReceiver}
              onChangeText={setReturnShopReceiver}
              placeholder="Tên chủ Shop / nhân viên nhận lại"
              placeholderTextColor={COLORS.textLight}
            />

            <Text style={styles.inputLabel}>Phí hoàn hàng thỏa thuận (VNĐ)</Text>
            <TextInput
              style={styles.input}
              value={returnFeeInput}
              onChangeText={setReturnFeeInput}
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor={COLORS.textLight}
            />

            <Text style={styles.inputLabel}>Ảnh bằng chứng hoàn hàng (POD)</Text>
            <View style={styles.podRow}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={podPhotoUrl}
                onChangeText={setPodPhotoUrl}
                placeholder={uploadingPod ? 'Đang tải ảnh lên...' : 'Chụp ảnh hoặc nhập URL ảnh POD hoàn hàng'}
                placeholderTextColor={COLORS.textLight}
                autoCapitalize="none"
              />
              <TouchableOpacity
                style={[styles.camBtn, uploadingPod && styles.btnDisabled]}
                onPress={handleCapturePodPhoto}
                disabled={uploadingPod}
              >
                {uploadingPod ? (
                  <ActivityIndicator size="small" color={COLORS.secondary} />
                ) : (
                  <CameraIcon size={18} color={COLORS.secondary} />
                )}
                <Text style={styles.camBtnText}>{uploadingPod ? 'Đang tải...' : 'Chụp POD'}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.inAppCamBtn, uploadingPod && styles.btnDisabled]}
                onPress={handleOpenInAppPodCamera}
                disabled={uploadingPod}
              >
                <CameraIcon size={16} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
            {/^https?:\/\//i.test(podPhotoUrl.trim()) && (
              <Image
                source={{ uri: podPhotoUrl.trim() }}
                style={styles.podPreviewImg}
                resizeMode="cover"
              />
            )}

            <Text style={styles.inputLabel}>Ghi chú bàn giao hoàn hàng</Text>
            <TextInput
              style={styles.input}
              value={podSignatureNote}
              onChangeText={setPodSignatureNote}
              placeholder="VD: Shop đã nhận lại nguyên vẹn kiện hàng"
              placeholderTextColor={COLORS.textLight}
            />

            <TouchableOpacity
              style={[styles.returnCompleteBtn, submitting && styles.btnDisabled]}
              onPress={handleCompleteReturn}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.btnText}>Xác nhận đã hoàn trả hàng cho Shop</Text>
              )}
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* Bom-hàng / Return Negotiation Modal */}
      <Modal
        visible={returnModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setReturnModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Hoàn hàng về Shop (Khách bom / Không nhận)</Text>
            <Text style={styles.modalSub}>
              Liên hệ trực tiếp với Shop ({activeOrder.senderPhone || activeOrder.senderName || 'Người gửi'}) để thỏa thuận phí quay đầu hoàn hàng. Phí ship ban đầu vẫn được giữ nguyên.
            </Text>

            <Text style={styles.inputLabel}>Chọn nhanh lý do</Text>
            <View style={styles.chipCol}>
              {QUICK_REFUSAL_REASONS.map((reason) => (
                <TouchableOpacity
                  key={reason}
                  style={[
                    styles.reasonChip,
                    returnReason === reason && styles.reasonChipActive,
                  ]}
                  onPress={() => setReturnReason(reason)}
                >
                  <Text
                    style={[
                      styles.reasonChipText,
                      returnReason === reason && styles.reasonChipTextActive,
                    ]}
                  >
                    {reason}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.inputLabel}>Lý do chi tiết *</Text>
            <TextInput
              style={styles.input}
              value={returnReason}
              onChangeText={setReturnReason}
              placeholder="Nhập lý do khách không nhận hàng..."
              placeholderTextColor={COLORS.textLight}
            />

            <Text style={styles.inputLabel}>Phí hoàn hàng thỏa thuận với Shop (VNĐ) *</Text>
            <TextInput
              style={styles.input}
              value={returnFeeInput}
              onChangeText={setReturnFeeInput}
              keyboardType="number-pad"
              placeholder="VD: 15000"
              placeholderTextColor={COLORS.textLight}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setReturnModalOpen(false)}
                disabled={submitting}
              >
                <Text style={styles.cancelText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmReturnBtn, submitting && styles.btnDisabled]}
                onPress={handleInitiateReturn}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.btnText}>Xác nhận hoàn hàng</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Driver Cancel Assigned Order Modal */}
      <Modal
        visible={driverCancelModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!submitting) {
            setDriverCancelModalOpen(false);
          }
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={[styles.modalTitle, { color: COLORS.danger }]}>
              Hủy nhận đơn #{activeOrder.trackingCode}
            </Text>
            <Text style={styles.modalSub}>
              Hôm nay bạn đã hủy {user?.driverDailyCancelCount ?? 0}/5 đơn. Nếu hủy đến lần thứ 6 trong ngày, tài khoản sẽ bị khóa đến hết ngày hôm nay (tự mở lại ngày mai).
            </Text>

            <Text style={styles.inputLabel}>Chọn nhanh lý do hủy đơn</Text>
            <View style={styles.chipCol}>
              {DRIVER_CANCEL_PRESET_REASONS.map((preset) => (
                <TouchableOpacity
                  key={preset}
                  style={[
                    styles.reasonChip,
                    driverCancelReason === preset && {
                      borderColor: COLORS.danger,
                      backgroundColor: '#FEE2E2',
                    },
                  ]}
                  onPress={() => setDriverCancelReason(preset)}
                >
                  <Text
                    style={[
                      styles.reasonChipText,
                      driverCancelReason === preset && {
                        color: COLORS.danger,
                        fontWeight: '800',
                      },
                    ]}
                  >
                    {preset}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.inputLabel}>Lý do chi tiết *</Text>
            <TextInput
              style={styles.input}
              value={driverCancelReason}
              onChangeText={setDriverCancelReason}
              placeholder="VD: Xe hỏng, hàng cồng kềnh quá tải..."
              placeholderTextColor={COLORS.textLight}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setDriverCancelModalOpen(false)}
                disabled={submitting}
              >
                <Text style={styles.cancelText}>Quay lại</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmDriverCancelBtn, submitting && styles.btnDisabled]}
                disabled={submitting}
                onPress={async () => {
                  const trimmed = driverCancelReason.trim();
                  if (!trimmed) {
                    Alert.alert('Thiếu lý do', 'Vui lòng chọn hoặc nhập lý do hủy đơn.');
                    return;
                  }
                  setSubmitting(true);
                  try {
                    const resp = await cancelDriverOrder(activeOrder.orderId, trimmed);
                    setDriverCancelModalOpen(false);
                    const remainingCount = activeOrders.filter(
                      (o) => o.orderId !== activeOrder.orderId
                    ).length;
                    await removeActiveOrder(activeOrder.orderId);
                    await refreshUser();
                    if (resp.driverLocked) {
                      forceOffline();
                    } else {
                      void refreshWaitingOrders();
                    }
                    Alert.alert(
                      resp.driverLocked ? 'Tài khoản tạm khóa đến hết ngày' : 'Đã hủy nhận đơn',
                      resp.message,
                      remainingCount === 0
                        ? [{ text: 'Về Radar', onPress: () => router.replace('/(tabs)/radar') }]
                        : [{ text: 'Chuyển đơn tiếp theo' }]
                    );
                  } catch (err) {
                    Alert.alert(
                      'Không thể hủy đơn',
                      extractApiErrorMessage(err, 'Vui lòng kiểm tra kết nối và thử lại.')
                    );
                  } finally {
                    setSubmitting(false);
                  }
                }}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.btnText}>Xác nhận hủy đơn</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Shop <-> Driver Instant Chat Modal */}
      <Modal
        visible={chatModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setChatModalOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={[styles.modalCard, styles.chatModalCard]}>
            <View style={styles.chatModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>
                  Trao đổi với Shop • #{activeOrder.trackingCode}
                </Text>
                <Text style={styles.chatHeaderSub}>
                  {chatSession?.shopName || activeOrder.senderName || 'Chủ Shop'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setChatModalOpen(false)}
                style={styles.chatCloseBtn}
              >
                <XCircle size={20} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>

            {chatLoading && chatMessages.length === 0 ? (
              <View style={styles.chatEmptyWrap}>
                <ActivityIndicator color={COLORS.primary} />
                <Text style={styles.chatEmptyText}>Đang tải tin nhắn...</Text>
              </View>
            ) : (
              <FlatList
                data={chatMessages}
                keyExtractor={(item) => String(item.id)}
                style={styles.chatList}
                contentContainerStyle={{ gap: 8, paddingVertical: 6 }}
                ListEmptyComponent={
                  <View style={styles.chatEmptyWrap}>
                    <Text style={styles.chatEmptyText}>
                      Chưa có tin nhắn nào. Hãy nhắn cho Shop nếu cần hỏi địa chỉ hoặc xác nhận đơn.
                    </Text>
                  </View>
                }
                renderItem={({ item }) => (
                  <View
                    style={[
                      styles.chatBubbleWrap,
                      item.mine ? styles.chatBubbleWrapMine : styles.chatBubbleWrapPeer,
                    ]}
                  >
                    <View
                      style={[
                        styles.chatBubble,
                        item.mine ? styles.chatBubbleMine : styles.chatBubblePeer,
                      ]}
                    >
                      <Text style={[styles.chatSenderLabel, item.mine && { color: '#DBEAFE' }]}>
                        {item.mine ? 'Bạn (Tài xế)' : `${item.senderName} (Shop)`}
                      </Text>
                      <Text style={[styles.chatContentText, item.mine && { color: '#FFFFFF' }]}>
                        {item.content}
                      </Text>
                      <Text style={[styles.chatTimeText, item.mine && { color: '#BFDBFE' }]}>
                        {new Date(item.createdAt).toLocaleTimeString('vi-VN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </Text>
                    </View>
                  </View>
                )}
              />
            )}

            {!isInstantOrderChatOpen(activeOrder.status, chatSession?.chatOpen ?? true) ? (
              <View style={styles.chatClosedBanner}>
                <Text style={styles.chatClosedText}>
                  {chatSession?.closedReason ||
                    'Đơn hàng đã hoàn thành/kết thúc — phiên trò chuyện đã đóng và không thể nhắn thêm.'}
                </Text>
              </View>
            ) : (
              <>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chatQuickRepliesRow}
                >
                  {[
                    'Mình đang đến Shop lấy hàng',
                    'Mình đã tới điểm lấy hàng rồi ạ',
                    'Đang giao hàng tới khách',
                  ].map((quick) => (
                    <TouchableOpacity
                      key={quick}
                      style={styles.chatQuickChip}
                      onPress={() => void handleSendDriverChat(quick)}
                      disabled={chatSending}
                    >
                      <Text style={styles.chatQuickChipText}>{quick}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
                <View style={styles.chatInputRow}>
                  <TextInput
                    style={styles.chatTextInput}
                    value={chatInput}
                    onChangeText={setChatInput}
                    placeholder="Nhập tin nhắn gửi Shop..."
                    placeholderTextColor={COLORS.textLight}
                    maxLength={2000}
                    multiline
                  />
                  <TouchableOpacity
                    style={[
                      styles.chatSendBtn,
                      (chatSending || !chatInput.trim()) && styles.btnDisabled,
                    ]}
                    disabled={chatSending || !chatInput.trim()}
                    onPress={() => void handleSendDriverChat()}
                  >
                    {chatSending ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Send size={16} color="#FFFFFF" />
                    )}
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* In-App POD Camera Modal (Reliable backup if Android system camera restarts Activity) */}
      <Modal
        visible={podCamModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setPodCamModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Chụp ảnh giao hàng (POD)</Text>
            <Text style={styles.modalSub}>
              Hướng camera về phía kiện hàng / người nhận và bấm Chụp ảnh ngay.
            </Text>
            <View style={styles.inAppCamBox}>
              {podCamModalOpen && (
                <CameraView
                  ref={podCameraRef}
                  style={{ flex: 1 }}
                  facing="back"
                  onCameraReady={() => setPodCamReady(true)}
                />
              )}
            </View>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setPodCamModalOpen(false)}
                disabled={uploadingPod}
              >
                <Text style={styles.cancelText}>Đóng</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmInAppCamBtn, (!podCamReady || uploadingPod) && styles.btnDisabled]}
                onPress={() => void handleSnapInAppPodCamera()}
                disabled={!podCamReady || uploadingPod}
              >
                {uploadingPod ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.btnText}>Chụp & Tải lên</Text>
                )}
              </TouchableOpacity>
            </View>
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
  emptyContainer: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 10,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
  },
  emptySub: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  goRadarBtn: {
    marginTop: 8,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
  },
  goRadarText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  trackingTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
  },
  statusSub: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.secondary,
    marginTop: 2,
  },
  distancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.secondarySoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  distanceText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.secondary,
  },
  mapWrap: {
    gap: 6,
  },
  routeNote: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
  pointRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  pointLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  pointAddress: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 2,
  },
  pointContact: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
  },
  kvRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  kvLabel: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  kvValue: {
    fontSize: 13,
    color: COLORS.text,
    fontWeight: '800',
  },
  pickupBtn: {
    height: 50,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completeBtn: {
    height: 50,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.emerald,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  bomHangBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    backgroundColor: COLORS.amberSoft,
  },
  bomHangBtnText: {
    color: '#92400E',
    fontSize: 13,
    fontWeight: '800',
  },
  returnBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: COLORS.amberSoft,
    borderRadius: RADIUS.md,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  returnBannerTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#92400E',
  },
  returnBannerSub: {
    fontSize: 12,
    color: '#78350F',
    lineHeight: 17,
  },
  returnCompleteBtn: {
    height: 50,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.amber,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  btnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    fontSize: 14,
    color: COLORS.text,
    backgroundColor: '#F8FAFC',
  },
  podRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  camBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.secondarySoft,
  },
  camBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.secondary,
  },
  cashCheckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.emeraldSoft,
    borderRadius: RADIUS.sm,
    padding: 10,
    marginTop: 4,
  },
  cashCheckText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.emerald,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    gap: 10,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.text,
  },
  modalSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    lineHeight: 18,
  },
  chipCol: {
    gap: 6,
  },
  reasonChip: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#F8FAFC',
  },
  reasonChipActive: {
    borderColor: COLORS.amber,
    backgroundColor: COLORS.amberSoft,
  },
  reasonChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
  },
  reasonChipTextActive: {
    color: '#92400E',
    fontWeight: '800',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  cancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    color: COLORS.textMuted,
    fontWeight: '700',
  },
  confirmReturnBtn: {
    flex: 1.5,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.amber,
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleMapsBtn: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: '#2563EB',
  },
  googleMapsBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  driverCancelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
  },
  driverCancelBtnText: {
    color: COLORS.danger,
    fontSize: 13.5,
    fontWeight: '800',
  },
  confirmDriverCancelBtn: {
    flex: 1.5,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inAppCamBtn: {
    height: 44,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  podPreviewImg: {
    width: '100%',
    height: 150,
    borderRadius: RADIUS.md,
    marginTop: 6,
    backgroundColor: '#E2E8F0',
  },
  inAppCamBox: {
    height: 300,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
  },
  confirmInAppCamBtn: {
    flex: 1.5,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.emerald,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 6,
    flexWrap: 'wrap',
  },
  callShopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.emerald,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  callCustomerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  callBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  multiOrderBar: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: 10,
    gap: 6,
  },
  multiOrderCaption: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#1E40AF',
  },
  multiOrderPillsRow: {
    gap: 8,
  },
  multiOrderPill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#93C5FD',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  multiOrderPillActive: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  multiOrderPillCode: {
    fontSize: 12,
    fontWeight: '900',
    color: '#1E3A8A',
  },
  multiOrderPillStatus: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#3B82F6',
  },
  multiOrderPillTextActive: {
    color: '#FFFFFF',
  },
  chatShopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#2563EB',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  chatUnreadBadge: {
    backgroundColor: '#EF4444',
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  chatUnreadBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },
  chatModalCard: {
    maxHeight: '82%',
    paddingBottom: 14,
  },
  chatModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingBottom: 8,
  },
  chatHeaderSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  chatCloseBtn: {
    padding: 4,
  },
  chatList: {
    maxHeight: 280,
    minHeight: 150,
  },
  chatEmptyWrap: {
    paddingVertical: 28,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  chatEmptyText: {
    fontSize: 12.5,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  chatBubbleWrap: {
    flexDirection: 'row',
  },
  chatBubbleWrapMine: {
    justifyContent: 'flex-end',
  },
  chatBubbleWrapPeer: {
    justifyContent: 'flex-start',
  },
  chatBubble: {
    maxWidth: '82%',
    borderRadius: RADIUS.md,
    paddingHorizontal: 11,
    paddingVertical: 7,
    gap: 2,
  },
  chatBubbleMine: {
    backgroundColor: '#2563EB',
  },
  chatBubblePeer: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chatSenderLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#475569',
  },
  chatContentText: {
    fontSize: 13,
    color: COLORS.text,
    lineHeight: 18,
  },
  chatTimeText: {
    fontSize: 9.5,
    color: COLORS.textLight,
    textAlign: 'right',
  },
  chatClosedBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: RADIUS.md,
    padding: 10,
    marginTop: 6,
  },
  chatClosedText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#991B1B',
    textAlign: 'center',
  },
  chatQuickRepliesRow: {
    gap: 6,
    paddingVertical: 4,
  },
  chatQuickChip: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  chatQuickChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  chatInputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    marginTop: 4,
  },
  chatTextInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 90,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: COLORS.text,
    backgroundColor: '#F8FAFC',
  },
  chatSendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
