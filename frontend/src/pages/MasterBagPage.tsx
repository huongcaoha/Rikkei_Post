import React, { useState, useEffect, useRef } from 'react';
import {
  Card,
  Table,
  Button,
  Tag,
  Modal,
  Drawer,
  Form,
  Input,
  Select,
  Row,
  Col,
  Statistic,
  Space,
  Popconfirm,
  message,
  Typography,
  Divider,
  Alert,
  Tooltip,
  Segmented,
  DatePicker,
} from 'antd';
import {
  Package,
  Plus,
  Lock,
  Printer,
  RotateCcw,
  Search,
  CheckCircle2,
  AlertCircle,
  Truck,
  Building2,
  Trash2,
  Barcode,
  Layers,
  ArrowRight,
  MapPin,
  Camera,
  Scan,
  ScanLine,
  Volume2,
  VolumeX,
  RefreshCw,
  Check,
} from 'lucide-react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { wmsApi } from '../api/wms';
import { locationApi } from '../api/location';
import { orderApi } from '../api/order';
import { useAuth } from '../context/AuthContext';
import { useOrderWebSocket } from '../hooks/useOrderWebSocket';
import { MasterBag, Warehouse } from '../types';
import { MasterBagThermalLabel } from '../components/MasterBagThermalLabel';
import { ThermalLabel } from '../components/ThermalLabel';
import dayjs from 'dayjs';

const { Title, Text, Paragraph } = Typography;
const { Option } = Select;

const STATUS_TAGS: Record<string, { label: string; color: string }> = {
  OPEN: { label: 'Đang mở đóng kiện', color: 'blue' },
  SEALED: { label: 'Đã kẹp chì (Seal)', color: 'orange' },
  ASSIGNED_TO_DRIVER: { label: 'Đã gán tài xế xe tải', color: 'gold' },
  IN_TRANSIT: { label: 'Đang trên xe trung chuyển', color: 'purple' },
  ARRIVED_AT_HUB: { label: 'Đã đến kho Hub', color: 'cyan' },
  MANIFESTED: { label: 'Đã lên bảng kê xe', color: 'cyan' },
  DISPATCHED: { label: 'Đang luân chuyển xe', color: 'purple' },
  RECEIVED: { label: 'Đã nhận tại kho đích', color: 'green' },
  UNSEALED: { label: 'Đã cắt chì / Mở bao', color: 'default' },
};

export const MasterBagPage: React.FC = () => {
  const { user } = useAuth();
  const userRoles = user?.roles || [];
  const isAdmin = userRoles.includes('ROLE_ADMIN');
  const isBranchManager = userRoles.includes('ROLE_BRANCH_MANAGER');
  const isPostOfficeScoped = !isAdmin && !isBranchManager;
  const canSelectOriginWarehouse = isAdmin || (isBranchManager && !user?.assignedPostOfficeId);

  const [bags, setBags] = useState<MasterBag[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [filterDestWarehouseId, setFilterDestWarehouseId] = useState<number | 'ALL'>('ALL');
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [dateRange, setDateRange] = useState<[dayjs.Dayjs | null, dayjs.Dayjs | null] | null>(null);

  // Tự động lắng nghe sự kiện WebSocket cập nhật danh sách bao tải
  useOrderWebSocket({
    onEvent: (event) => {
      if (
        event.type === 'MASTER_BAG_CREATED' ||
        event.type === 'BAG_SEALED' ||
        event.type === 'BAG_UNSEALED' ||
        event.type === 'BAG_ASSIGNED_TO_DRIVER' ||
        event.type === 'MASTER_BAG_IN_TRANSIT' ||
        event.type === 'MASTER_BAG_ARRIVED_AT_HUB'
      ) {
        fetchData();
      }
    },
    showNotification: false,
  });

  // Modal tạo bao mới kèm quét kiện trực tiếp
  const [createModalOpen, setCreateModalOpen] = useState<boolean>(false);
  const [createForm] = Form.useForm();
  const watchedOriginWarehouseId = Form.useWatch('originWarehouseId', createForm);
  const [creating, setCreating] = useState<boolean>(false);
  const [scannedItems, setScannedItems] = useState<
    Array<{ trackingCode: string; itemName: string; weightGram: number; receiverAddress?: string }>
  >([]);
  const [newBagScanInput, setNewBagScanInput] = useState<string>('');
  const [checkingItem, setCheckingItem] = useState<boolean>(false);

  // Modal quét nhập kho Hub (Súng barcode / Camera)
  const [hubScanModalOpen, setHubScanModalOpen] = useState<boolean>(false);
  const [hubScanInput, setHubScanInput] = useState<string>('');
  const [hubScanning, setHubScanning] = useState<boolean>(false);
  const [scanMode, setScanMode] = useState<'CAMERA' | 'GUN'>('CAMERA');
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [hubSelectedWarehouseId, setHubSelectedWarehouseId] = useState<number | undefined>(undefined);
  const [lastScannedFeedback, setLastScannedFeedback] = useState<{
    code: string;
    message: string;
    success: boolean;
    time: string;
    bag?: MasterBag;
  } | null>(null);
  const [sessionScannedBags, setSessionScannedBags] = useState<
    Array<{
      bagCode: string;
      sealNumber?: string;
      originWarehouseName: string;
      destWarehouseName: string;
      totalItems: number;
      totalWeightKg: number;
      time: string;
    }>
  >([]);

  const html5QrCodeRef = useRef<Html5Qrcode | null>(null);
  const lastScannedCodeRef = useRef<string>('');
  const lastScannedTimeRef = useRef<number>(0);
  const isProcessingRef = useRef<boolean>(false);
  const gunInputRef = useRef<any>(null);
  const successfullyScannedCodesRef = useRef<Set<string>>(new Set());

  // Drawer chi tiết bàn đóng bao
  const [activeBag, setActiveBag] = useState<MasterBag | null>(null);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [scanItemInput, setScanItemInput] = useState<string>('');
  const [scanningItem, setScanningItem] = useState<boolean>(false);
  const scanInputRef = useRef<any>(null);

  // Modal kẹp chì
  const [sealModalOpen, setSealModalOpen] = useState<boolean>(false);
  const [sealForm] = Form.useForm();
  const [sealing, setSealing] = useState<boolean>(false);

  // Modal in nhãn bao
  const [printBag, setPrintBag] = useState<MasterBag | null>(null);
  // Modal in tem vận đơn lẻ
  const [printOrder, setPrintOrder] = useState<any | null>(null);

  // Camera quét mã đơn hàng khi tạo bao tải mới
  const [newBagCameraOpen, setNewBagCameraOpen] = useState<boolean>(false);
  const [newBagCameraActive, setNewBagCameraActive] = useState<boolean>(false);
  const [newBagFacingMode, setNewBagFacingMode] = useState<'environment' | 'user'>('environment');
  const [newBagLastFeedback, setNewBagLastFeedback] = useState<{
    code: string;
    message: string;
    success: boolean;
    time: string;
  } | null>(null);

  const newBagHtml5QrCodeRef = useRef<Html5Qrcode | null>(null);
  const newBagLastCodeRef = useRef<string>('');
  const newBagLastTimeRef = useRef<number>(0);
  const newBagProcessingRef = useRef<boolean>(false);
  const scannedItemsRef = useRef(scannedItems);

  useEffect(() => {
    scannedItemsRef.current = scannedItems;
  }, [scannedItems]);

  const extractScannedCode = (raw: string): string => {
    const trimmed = (raw || '').trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        const candidate = parsed?.trackingCode || parsed?.bagCode || parsed?.code;
        if (typeof candidate === 'string' && candidate.trim()) {
          return candidate.trim().toUpperCase();
        }
      } catch {
        // Ignore invalid JSON
      }
    }
    const match = /\b((?:RKP|BAG|DSP|MNF)[A-Z0-9_-]{3,})\b/i.exec(trimmed);
    if (match) return match[1].toUpperCase();
    if (/^https?:\/\//i.test(trimmed)) {
      const seg = trimmed.split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop();
      if (seg) return seg.trim().toUpperCase();
    }
    return trimmed.toUpperCase();
  };

  const availableOriginWarehouses = React.useMemo(() => {
    if (isAdmin) return warehouses;
    if (isBranchManager) {
      if (user?.assignedPostOfficeId) {
        return warehouses.filter((w) => w.id === user.assignedPostOfficeId);
      }
      if (user?.managedProvinceId) {
        return warehouses.filter((w) => w.provinceId === user.managedProvinceId);
      }
      return warehouses;
    }
    if (user?.assignedPostOfficeId) {
      return warehouses.filter((w) => w.id === user.assignedPostOfficeId);
    }
    return [];
  }, [warehouses, isAdmin, isBranchManager, user?.assignedPostOfficeId, user?.managedProvinceId]);

  const INELIGIBLE_BAG_ORDER_STATUSES = [
    'IN_TRANSIT',
    'DELIVERING',
    'DELIVERED',
    'RETURNING',
    'RETURNED',
    'CANCELLED',
  ];

  const getOrderEligibilityError = (
    order: any,
    code: string,
    effectiveOriginId: number
  ): string | null => {
    if (!order?.assignedPostOfficeId) {
      return `Đơn hàng [${code}] chưa xác định được bưu cục/kho hiện tại (assignedPostOfficeId trống), không thể đóng vào bao!`;
    }
    if (Number(order.assignedPostOfficeId) !== Number(effectiveOriginId)) {
      const orderPoName =
        order.postOfficeName ||
        warehouses.find((w) => w.id === order.assignedPostOfficeId)?.name ||
        `Bưu cục #${order.assignedPostOfficeId}`;
      const originPoName =
        warehouses.find((w) => w.id === effectiveOriginId)?.name ||
        `Bưu cục #${effectiveOriginId}`;
      return `Đơn hàng [${code}] hiện đang ở [${orderPoName}], KHÔNG khớp với bưu cục đóng bao [${originPoName}]! Không thể cho vào bao.`;
    }
    if (INELIGIBLE_BAG_ORDER_STATUSES.includes(order.currentStatus)) {
      return `Đơn hàng [${code}] đang ở trạng thái [${order.currentStatus}], không đủ điều kiện đóng vào bao!`;
    }
    return null;
  };

  useEffect(() => {
    fetchData();
    return () => {
      stopCamera();
      stopNewBagCamera();
    };
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [bagsData, whData] = await Promise.all([
        wmsApi.getAllBags(),
        locationApi.getAllWarehouses().catch(() => []),
      ]);
      setBags(bagsData || []);
      setWarehouses(whData || []);
    } catch (err: any) {
      message.error('Không thể tải danh sách bao tải: ' + (err.response?.data?.message || err.message));
    } finally {
      setLoading(false);
    }
  };

  const handleOpenCreateModal = () => {
    const defaultOrigin = user?.assignedPostOfficeId || undefined;
    const suggestedSeal = 'SEAL' + dayjs().format('YYYYMMDD') + '-' + Math.floor(1000 + Math.random() * 9000);
    setScannedItems([]);
    setNewBagScanInput('');
    createForm.setFieldsValue({
      originWarehouseId: defaultOrigin,
      sealNumber: suggestedSeal,
      destWarehouseId: undefined,
      notes: '',
    });
    setCreateModalOpen(true);
    if (isPostOfficeScoped && !user?.assignedPostOfficeId) {
      message.error('Tài khoản của bạn chưa được gán bưu cục/kho làm việc nên không thể quét đơn đóng bao!');
    }
  };

  const handleAddTrackingToNewBag = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const code = extractScannedCode(newBagScanInput);
    if (!code) return;

    if (isPostOfficeScoped && !user?.assignedPostOfficeId) {
      playBeep(false);
      message.error('Tài khoản của bạn chưa được gán bưu cục/kho làm việc nên không thể quét đơn đóng bao!');
      return;
    }

    const effectiveOriginId =
      createForm.getFieldValue('originWarehouseId') ?? user?.assignedPostOfficeId;
    if (!effectiveOriginId) {
      playBeep(false);
      message.error('Vui lòng chọn Kho/Bưu cục đóng bao trước khi quét đơn!');
      return;
    }

    if (scannedItems.some((item) => item.trackingCode === code)) {
      playBeep(false);
      message.warning(`Đơn hàng [${code}] đã có trong danh sách đóng bao này rồi!`);
      return;
    }

    setCheckingItem(true);
    try {
      const order = await orderApi.getOrderByTrackingCode(code);
      const validationErr = getOrderEligibilityError(order, code, effectiveOriginId);
      if (validationErr) {
        playBeep(false);
        message.error(validationErr);
        return;
      }

      playBeep(true);
      setScannedItems((prev) => [
        ...prev,
        {
          trackingCode: order.trackingCode || code,
          itemName: order.itemName || 'Hàng hóa tổng hợp',
          weightGram: order.billableWeightGram || order.actualWeightGram || 500,
          receiverAddress: order.receiverAddress,
        },
      ]);
      message.success(`Đã quét đơn hàng [${order.trackingCode || code}] vào bao thành công!`);
      setNewBagScanInput('');
    } catch (err: any) {
      playBeep(false);
      const errMsg =
        err?.response?.data?.message || `Không tìm thấy đơn hàng [${code}] trên hệ thống!`;
      message.error(errMsg);
    } finally {
      setCheckingItem(false);
    }
  };

  const handleRemoveTrackingFromNewBag = (trackingCode: string) => {
    setScannedItems((prev) => prev.filter((item) => item.trackingCode !== trackingCode));
  };

  const handlePrintOrderWaybill = async (trackingCode: string) => {
    try {
      const order = await orderApi.getOrderByTrackingCode(trackingCode);
      setPrintOrder(order);
    } catch (err: any) {
      message.error('Không tìm thấy thông tin đơn hàng để in tem: ' + trackingCode);
    }
  };

  const startNewBagCamera = async (mode: 'environment' | 'user' = 'environment') => {
    try {
      if (newBagHtml5QrCodeRef.current) {
        await stopNewBagCamera();
      }
      await new Promise((r) => setTimeout(r, 200));
      const element = document.getElementById('new-bag-camera-reader');
      if (!element) return;

      const qrCode = new Html5Qrcode('new-bag-camera-reader');
      newBagHtml5QrCodeRef.current = qrCode;

      const config = {
        fps: 10,
        qrbox: { width: 280, height: 200 },
        aspectRatio: 1.333,
        formatsToSupport: [
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.QR_CODE,
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.UPC_A,
        ],
      };

      try {
        const cameras = await Html5Qrcode.getCameras();
        if (cameras && cameras.length > 0) {
          const backCam =
            cameras.find(
              (c) =>
                c.label.toLowerCase().includes('back') ||
                c.label.toLowerCase().includes('sau') ||
                c.label.toLowerCase().includes('environment')
            ) || cameras[cameras.length - 1];

          await qrCode.start(
            mode === 'environment'
              ? backCam
                ? backCam.id
                : { facingMode: 'environment' }
              : { facingMode: 'user' },
            config,
            (decodedText) => handleNewBagCameraDecoded(decodedText),
            () => {}
          );
        } else {
          await qrCode.start(
            { facingMode: mode },
            config,
            (decodedText) => handleNewBagCameraDecoded(decodedText),
            () => {}
          );
        }
        setNewBagCameraActive(true);
      } catch (camErr) {
        await qrCode.start(
          { facingMode: mode },
          config,
          (decodedText) => handleNewBagCameraDecoded(decodedText),
          () => {}
        );
        setNewBagCameraActive(true);
      }
    } catch (err: any) {
      console.warn('Lỗi bật camera quét đơn vào bao:', err);
      setNewBagCameraActive(false);
    }
  };

  const stopNewBagCamera = async () => {
    if (newBagHtml5QrCodeRef.current) {
      try {
        if (newBagHtml5QrCodeRef.current.isScanning) {
          await newBagHtml5QrCodeRef.current.stop();
        }
        await newBagHtml5QrCodeRef.current.clear();
      } catch (e) {
        // Ignore
      }
      newBagHtml5QrCodeRef.current = null;
    }
    setNewBagCameraActive(false);
  };

  const handleOpenNewBagCameraModal = () => {
    setNewBagCameraOpen(true);
    setNewBagLastFeedback(null);
    setTimeout(() => {
      startNewBagCamera(newBagFacingMode);
    }, 350);
  };

  const handleCloseNewBagCameraModal = async () => {
    await stopNewBagCamera();
    setNewBagCameraOpen(false);
    setNewBagLastFeedback(null);
  };

  const handleSwitchNewBagCamera = async () => {
    const nextMode = newBagFacingMode === 'environment' ? 'user' : 'environment';
    setNewBagFacingMode(nextMode);
    await startNewBagCamera(nextMode);
  };

  const handleNewBagCameraDecoded = async (rawCode: string) => {
    const code = extractScannedCode(rawCode);
    if (!code) return;

    const now = Date.now();
    if (code === newBagLastCodeRef.current && now - newBagLastTimeRef.current < 2500) {
      return;
    }

    if (newBagProcessingRef.current) return;
    newBagProcessingRef.current = true;
    newBagLastCodeRef.current = code;
    newBagLastTimeRef.current = now;

    if (isPostOfficeScoped && !user?.assignedPostOfficeId) {
      const errMsg = 'Tài khoản của bạn chưa được gán bưu cục/kho làm việc nên không thể quét đơn đóng bao!';
      playBeep(false);
      message.error(errMsg);
      setNewBagLastFeedback({
        code,
        message: errMsg,
        success: false,
        time: dayjs().format('HH:mm:ss'),
      });
      setTimeout(() => {
        newBagProcessingRef.current = false;
      }, 500);
      return;
    }

    const effectiveOriginId =
      createForm.getFieldValue('originWarehouseId') ?? user?.assignedPostOfficeId;
    if (!effectiveOriginId) {
      const errMsg = 'Vui lòng chọn Kho/Bưu cục đóng bao trước khi quét đơn!';
      playBeep(false);
      message.error(errMsg);
      setNewBagLastFeedback({
        code,
        message: errMsg,
        success: false,
        time: dayjs().format('HH:mm:ss'),
      });
      setTimeout(() => {
        newBagProcessingRef.current = false;
      }, 500);
      return;
    }

    if (scannedItemsRef.current.some((it) => it.trackingCode === code)) {
      playBeep(false);
      setNewBagLastFeedback({
        code,
        message: `Đơn hàng [${code}] đã có trong bao tải rồi!`,
        success: false,
        time: dayjs().format('HH:mm:ss'),
      });
      setTimeout(() => {
        newBagProcessingRef.current = false;
      }, 500);
      return;
    }

    try {
      const order = await orderApi.getOrderByTrackingCode(code);
      const validationErr = getOrderEligibilityError(order, code, effectiveOriginId);
      if (validationErr) {
        playBeep(false);
        message.error(validationErr);
        setNewBagLastFeedback({
          code,
          message: validationErr,
          success: false,
          time: dayjs().format('HH:mm:ss'),
        });
        return;
      }

      const resolvedCode = order.trackingCode || code;
      playBeep(true);
      setScannedItems((prev) => [
        ...prev,
        {
          trackingCode: resolvedCode,
          itemName: order.itemName || 'Hàng hóa tổng hợp',
          weightGram: order.billableWeightGram || order.actualWeightGram || 500,
          receiverAddress: order.receiverAddress,
        },
      ]);
      setNewBagLastFeedback({
        code: resolvedCode,
        message: `Đã quét đơn hàng [${resolvedCode}] vào bao thành công! (${order.itemName || 'Hàng hóa'})`,
        success: true,
        time: dayjs().format('HH:mm:ss'),
      });
    } catch (err: any) {
      playBeep(false);
      const errMsg =
        err?.response?.data?.message || `Không tìm thấy đơn hàng [${code}] trên hệ thống!`;
      message.error(errMsg);
      setNewBagLastFeedback({
        code,
        message: errMsg,
        success: false,
        time: dayjs().format('HH:mm:ss'),
      });
    } finally {
      setTimeout(() => {
        newBagProcessingRef.current = false;
      }, 500);
    }
  };

  const handleCreateBag = async () => {
    try {
      const values = await createForm.validateFields();
      setCreating(true);
      const newBag = await wmsApi.createBag({
        originWarehouseId: values.originWarehouseId,
        destWarehouseId: values.destWarehouseId,
        sealNumber: values.sealNumber,
        notes: values.notes,
        trackingCodes: scannedItems.map((item) => item.trackingCode),
      });
      message.success(
        `Đã tạo bao tải gom hàng [${newBag.bagCode}] kẹp chì [${newBag.sealNumber}] gồm ${newBag.totalItems} kiện thành công! Đã gửi thông báo tới kho đích.`
      );
      setCreateModalOpen(false);
      createForm.resetFields();
      setScannedItems([]);
      fetchData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Có lỗi khi tạo bao tải');
    } finally {
      setCreating(false);
    }
  };

  const openBagDrawer = async (bag: MasterBag) => {
    try {
      const detail = await wmsApi.getBagById(bag.id);
      setActiveBag(detail);
      setDrawerOpen(true);
      setTimeout(() => {
        scanInputRef.current?.focus();
      }, 300);
    } catch (err: any) {
      message.error('Lỗi tải chi tiết bao: ' + (err.response?.data?.message || err.message));
    }
  };

  const handleScanItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBag || !scanItemInput.trim()) return;

    const code = extractScannedCode(scanItemInput);
    if (!code) return;

    setScanningItem(true);
    try {
      const updated = await wmsApi.addItemToBag(activeBag.id, code);
      playBeep(true);
      setActiveBag(updated);
      message.success(`Đã thêm kiện [${code}] vào bao thành công!`);
      setScanItemInput('');
      // Cập nhật lại trong bảng danh sách
      setBags((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    } catch (err: any) {
      playBeep(false);
      message.error(err?.response?.data?.message || `Lỗi khi nạp kiện [${code}] vào bao`);
    } finally {
      setScanningItem(false);
      setTimeout(() => {
        scanInputRef.current?.focus();
      }, 100);
    }
  };

  const handleRemoveItem = async (trackingCode: string) => {
    if (!activeBag) return;
    try {
      const updated = await wmsApi.removeItemFromBag(activeBag.id, trackingCode);
      setActiveBag(updated);
      message.success(`Đã gỡ kiện [${trackingCode}] ra khỏi bao!`);
      setBags((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi gỡ kiện hàng');
    }
  };

  // Âm thanh Beep báo hiệu Web Audio API
  const playBeep = (isSuccess = true) => {
    if (isMuted) return;
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      if (isSuccess) {
        osc.frequency.setValueAtTime(1046.5, audioCtx.currentTime);
        gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.15);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.15);
      } else {
        osc.frequency.setValueAtTime(329.6, audioCtx.currentTime);
        gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.35);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.35);
      }
    } catch (e) {
      // Bỏ qua lỗi audio nếu browser chặn
    }
  };

  const startCamera = async (mode: 'environment' | 'user' = 'environment') => {
    try {
      if (html5QrCodeRef.current) {
        await stopCamera();
      }
      await new Promise((r) => setTimeout(r, 200));
      const element = document.getElementById('hub-bag-camera-reader');
      if (!element) return;

      const qrCode = new Html5Qrcode('hub-bag-camera-reader');
      html5QrCodeRef.current = qrCode;

      const config = {
        fps: 10,
        qrbox: { width: 280, height: 200 },
        aspectRatio: 1.333,
        formatsToSupport: [
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.QR_CODE,
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.UPC_A,
        ],
      };

      try {
        const cameras = await Html5Qrcode.getCameras();
        if (cameras && cameras.length > 0) {
          const backCam =
            cameras.find(
              (c) =>
                c.label.toLowerCase().includes('back') ||
                c.label.toLowerCase().includes('sau') ||
                c.label.toLowerCase().includes('environment')
            ) || cameras[cameras.length - 1];

          await qrCode.start(
            mode === 'environment'
              ? backCam
                ? backCam.id
                : { facingMode: 'environment' }
              : { facingMode: 'user' },
            config,
            (decodedText) => handleCameraDecoded(decodedText),
            () => {}
          );
        } else {
          await qrCode.start(
            { facingMode: mode },
            config,
            (decodedText) => handleCameraDecoded(decodedText),
            () => {}
          );
        }
        setCameraActive(true);
      } catch (camErr) {
        await qrCode.start(
          { facingMode: mode },
          config,
          (decodedText) => handleCameraDecoded(decodedText),
          () => {}
        );
        setCameraActive(true);
      }
    } catch (err: any) {
      console.warn('Lỗi bật camera:', err);
      setCameraActive(false);
    }
  };

  const stopCamera = async () => {
    if (html5QrCodeRef.current) {
      try {
        if (html5QrCodeRef.current.isScanning) {
          await html5QrCodeRef.current.stop();
        }
        await html5QrCodeRef.current.clear();
      } catch (e) {
        // Ignore
      }
      html5QrCodeRef.current = null;
    }
    setCameraActive(false);
  };

  const handleSwitchCamera = async () => {
    const nextMode = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextMode);
    await startCamera(nextMode);
  };

  const handleSwitchScanMode = async (mode: 'CAMERA' | 'GUN') => {
    setScanMode(mode);
    if (mode === 'CAMERA') {
      setTimeout(() => {
        startCamera(facingMode);
      }, 300);
    } else {
      await stopCamera();
      setTimeout(() => {
        gunInputRef.current?.focus();
      }, 200);
    }
  };

  const handleCameraDecoded = async (rawCode: string) => {
    const code = extractScannedCode(rawCode);
    if (!code) return;

    // Bỏ qua nếu mã này đã được quét thành công trong phiên làm việc hiện tại
    if (successfullyScannedCodesRef.current.has(code)) {
      return;
    }

    // Chặn quét lặp cùng 1 mã trong vòng 2.5 giây
    const now = Date.now();
    if (code === lastScannedCodeRef.current && now - lastScannedTimeRef.current < 2500) {
      return;
    }

    if (isProcessingRef.current) return;
    isProcessingRef.current = true;
    lastScannedCodeRef.current = code;
    lastScannedTimeRef.current = now;

    await handleProcessInboundCode(code);
    isProcessingRef.current = false;
  };

  const handleProcessInboundCode = async (rawCode?: string) => {
    const code = extractScannedCode(rawCode || hubScanInput);
    if (!code) {
      message.warning('Vui lòng quét hoặc nhập mã bao tải / mã seal!');
      return;
    }

    const effectiveWhId = isPostOfficeScoped
      ? user?.assignedPostOfficeId
      : hubSelectedWarehouseId || user?.assignedPostOfficeId;
    if (!effectiveWhId) {
      playBeep(false);
      message.error(
        isPostOfficeScoped
          ? 'Tài khoản của bạn chưa được gán bưu cục/kho làm việc nên không thể quét nhập kho!'
          : 'Vui lòng chọn Kho/Hub tiếp nhận bao tải trước khi quét!'
      );
      return;
    }

    setHubScanning(true);
    try {
      const updated = await wmsApi.hubScanInbound(code, effectiveWhId);

      successfullyScannedCodesRef.current.add(code);
      if (updated.bagCode) successfullyScannedCodesRef.current.add(updated.bagCode.toUpperCase());
      if (updated.sealNumber) successfullyScannedCodesRef.current.add(updated.sealNumber.toUpperCase());

      playBeep(true);
      setLastScannedFeedback({
        code: updated.bagCode,
        message: `Đã tiếp nhận bao tải [${updated.bagCode}] vào kho thành công! (${updated.totalItems} kiện hàng)`,
        success: true,
        time: dayjs().format('HH:mm:ss'),
        bag: updated,
      });

      setSessionScannedBags((prev) => [
        {
          bagCode: updated.bagCode,
          sealNumber: updated.sealNumber,
          originWarehouseName: updated.originWarehouseName || 'Kho gửi',
          destWarehouseName: updated.destWarehouseName || 'Kho đích',
          totalItems: updated.totalItems || 0,
          totalWeightKg: updated.totalWeightKg || 0,
          time: dayjs().format('HH:mm:ss'),
        },
        ...prev.filter((b) => b.bagCode !== updated.bagCode),
      ]);

      message.success(`Đã quét tiếp nhận bao [${updated.bagCode}] thành công!`);
      setHubScanInput('');
      fetchData();
    } catch (err: any) {
      playBeep(false);
      const errMsg = err.response?.data?.message || err.message || 'Lỗi khi quét tiếp nhận bao tải';
      setLastScannedFeedback({
        code,
        message: errMsg,
        success: false,
        time: dayjs().format('HH:mm:ss'),
      });
      message.error(errMsg);
    } finally {
      setHubScanning(false);
      if (scanMode === 'GUN') {
        setTimeout(() => {
          gunInputRef.current?.focus();
        }, 100);
      }
    }
  };

  const handleOpenHubScanModal = (bag?: MasterBag) => {
    setHubScanInput(bag ? bag.bagCode : '');
    setLastScannedFeedback(null);
    const defaultWhId = user?.assignedPostOfficeId || undefined;
    setHubSelectedWarehouseId(defaultWhId);
    setHubScanModalOpen(true);

    if (isPostOfficeScoped && !user?.assignedPostOfficeId) {
      message.error('Tài khoản của bạn chưa được gán bưu cục/kho làm việc nên không thể quét nhập kho!');
    }

    if (scanMode === 'CAMERA') {
      setTimeout(() => {
        startCamera(facingMode);
      }, 350);
    } else {
      setTimeout(() => {
        gunInputRef.current?.focus();
      }, 200);
    }
  };

  const handleCloseHubScanModal = async () => {
    await stopCamera();
    setHubScanModalOpen(false);
    setHubScanInput('');
    setLastScannedFeedback(null);
    successfullyScannedCodesRef.current.clear();
  };

  const handleOpenSealModal = (bag: MasterBag) => {
    setActiveBag(bag);
    sealForm.resetFields();
    // Gợi ý mã seal chì ngẫu nhiên
    const randomSeal = 'SEAL' + Math.floor(100000 + Math.random() * 900000);
    sealForm.setFieldsValue({ sealNumber: randomSeal });
    setSealModalOpen(true);
  };

  const handleConfirmSeal = async () => {
    if (!activeBag) return;
    try {
      const values = await sealForm.validateFields();
      setSealing(true);
      const updated = await wmsApi.sealBag(activeBag.id, values.sealNumber);
      message.success(`Niêm phong kẹp chì bao [${updated.bagCode}] thành công!`);
      setSealModalOpen(false);
      setActiveBag(updated);
      setBags((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Có lỗi khi kẹp chì');
    } finally {
      setSealing(false);
    }
  };

  // Thống kê số lượng bao tải theo từng kho đích đến (Chỉ hiển thị các kho có số lượng bao > 0)
  const destWarehouseStats = React.useMemo(() => {
    const statsMap: Record<number, { id: number; name: string; count: number; totalWeightKg: number; totalItems: number }> = {};
    bags.forEach((b) => {
      const destId = b.destWarehouseId;
      const destName = b.destWarehouseName || `Kho #${destId}`;
      if (!destId) return;
      if (!statsMap[destId]) {
        statsMap[destId] = {
          id: destId,
          name: destName,
          count: 0,
          totalWeightKg: 0,
          totalItems: 0,
        };
      }
      statsMap[destId].count += 1;
      statsMap[destId].totalWeightKg += Number(b.totalWeightKg || 0);
      statsMap[destId].totalItems += Number(b.totalItems || 0);
    });

    return Object.values(statsMap)
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count);
  }, [bags]);

  const filteredBags = bags.filter((b) => {
    if (filterStatus !== 'ALL' && b.status !== filterStatus) return false;
    if (filterDestWarehouseId !== 'ALL' && b.destWarehouseId !== filterDestWarehouseId) return false;
    if (dateRange && dateRange[0] && dateRange[1]) {
      if (!b.createdAt) return false;
      const created = dayjs(b.createdAt);
      if (created.isBefore(dateRange[0].startOf('day')) || created.isAfter(dateRange[1].endOf('day'))) {
        return false;
      }
    }
    if (searchKeyword.trim()) {
      const kw = searchKeyword.trim().toLowerCase();
      const matchCode = b.bagCode.toLowerCase().includes(kw);
      const matchSeal = b.sealNumber?.toLowerCase().includes(kw);
      const matchOrig = b.originWarehouseName?.toLowerCase().includes(kw);
      const matchDest = b.destWarehouseName?.toLowerCase().includes(kw);
      return matchCode || matchSeal || matchOrig || matchDest;
    }
    return true;
  });

  const totalBags = bags.length;
  const openBags = bags.filter((b) => b.status === 'OPEN').length;
  const sealedBags = bags.filter((b) => b.status === 'SEALED').length;
  const inTransitBags = bags.filter((b) =>
    ['ASSIGNED_TO_DRIVER', 'IN_TRANSIT', 'MANIFESTED', 'DISPATCHED'].includes(b.status)
  ).length;

  const columns = [
    {
      title: 'Mã Bao Tải',
      dataIndex: 'bagCode',
      key: 'bagCode',
      render: (code: string, record: MasterBag) => (
        <div>
          <span className="font-mono font-bold text-blue-600 text-sm">{code}</span>
          {record.sealNumber && (
            <div className="mt-1">
              <Tag color="volcano" className="font-mono text-xs">
                Seal: {record.sealNumber}
              </Tag>
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Tuyến Vận Chuyển',
      key: 'route',
      render: (_: any, record: MasterBag) => (
        <div className="flex items-center gap-2 text-xs">
          <span className="font-medium text-gray-700">{record.originWarehouseName}</span>
          <ArrowRight size={14} className="text-gray-400 shrink-0" />
          <span className="font-bold text-red-600">{record.destWarehouseName}</span>
        </div>
      ),
    },
    {
      title: 'Số Kiện',
      dataIndex: 'totalItems',
      key: 'totalItems',
      render: (count: number) => (
        <span className="font-bold text-gray-800">{count} kiện</span>
      ),
    },
    {
      title: 'Tổng Trọng Lượng',
      dataIndex: 'totalWeightKg',
      key: 'totalWeightKg',
      render: (kg: number) => (
        <span className="font-semibold text-gray-700">{Number(kg).toFixed(2)} kg</span>
      ),
    },
    {
      title: 'Tài xế & Xe tải',
      key: 'driverTruck',
      render: (_: any, record: MasterBag) => (
        <div className="text-xs">
          {record.assignedDriverName ? (
            <div>
              <div className="font-semibold text-gray-800">{record.assignedDriverName}</div>
              <div className="text-gray-500">{record.assignedDriverPhone}</div>
              {record.assignedTruckPlate && (
                <Tag color="gold" className="text-xs mt-0.5 font-bold">
                  Xe: {record.assignedTruckPlate}
                </Tag>
              )}
            </div>
          ) : (
            <Tag color="default" className="text-gray-500 italic">
              Chờ tài xế quét mã
            </Tag>
          )}
        </div>
      ),
    },
    {
      title: 'Trạng Thái',
      dataIndex: 'status',
      key: 'status',
      render: (st: string) => {
        const info = STATUS_TAGS[st] || { label: st, color: 'default' };
        return <Tag color={info.color} className="font-semibold">{info.label}</Tag>;
      },
    },
    {
      title: 'Thời Gian Tạo',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (dt: string) => (
        <span className="text-xs text-gray-500">
          {dt ? new Date(dt).toLocaleString('vi-VN') : '-'}
        </span>
      ),
    },
    {
      title: 'Thao Tác',
      key: 'actions',
      render: (_: any, record: MasterBag) => (
        <Space size="small">
          <Button
            type="primary"
            size="small"
            icon={<Package size={14} />}
            onClick={() => openBagDrawer(record)}
            className="bg-blue-600 hover:bg-blue-700 text-xs"
          >
            {record.status === 'OPEN' ? 'Đóng hàng' : 'Xem chi tiết'}
          </Button>

          {record.status === 'OPEN' && record.totalItems > 0 && (
            <Button
              size="small"
              icon={<Lock size={14} />}
              onClick={() => handleOpenSealModal(record)}
              className="border-orange-500 text-orange-600 hover:bg-orange-50 text-xs"
            >
              Kẹp chì
            </Button>
          )}

          <Button
            size="small"
            icon={<Printer size={14} />}
            onClick={() => setPrintBag(record)}
            className="text-gray-600 hover:text-black text-xs"
            title="In tem nhãn bao tải A6"
          />
        </Space>
      ),
    },
  ];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Tiêu đề & Nút hành động */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
            <Layers size={28} />
          </div>
          <div>
            <Title level={3} className="!mb-0 text-gray-800">
              Quy Trình Đóng Bao Tải Master Bag & Kẹp Chì Seal
            </Title>
            <Text type="secondary" className="text-sm">
              Gom kiện hàng theo tuyến đích, niêm phong mã chì Seal và in tem nhãn bao tải trước khi chuyển lên xe tải.
            </Text>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto mt-2 md:mt-0">
          <Button icon={<RotateCcw size={15} />} onClick={fetchData} loading={loading} className="text-xs">
            Làm mới
          </Button>
          <Button
            type="default"
            icon={<Scan size={15} className="text-purple-600" />}
            onClick={() => handleOpenHubScanModal()}
            className="border-purple-600 text-purple-700 hover:bg-purple-50 font-bold shadow-xs text-xs"
          >
            Quét Nhập Kho Bao Tải (Súng / Camera)
          </Button>
          <Button
            type="primary"
            icon={<Plus size={15} />}
            onClick={handleOpenCreateModal}
            className="bg-red-600 hover:bg-red-700 font-bold text-xs"
          >
            + Tạo bao tải mới
          </Button>
        </div>
      </div>

      {/* Thẻ thống kê */}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={6}>
          <Card className="rounded-xl shadow-sm border border-gray-100">
            <Statistic
              title="Tổng số bao tải"
              value={totalBags}
              suffix="bao"
              prefix={<Layers size={20} className="text-blue-600 mr-2" />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card className="rounded-xl shadow-sm border border-gray-100">
            <Statistic
              title="Đang mở đóng hàng"
              value={openBags}
              suffix="bao"
              valueStyle={{ color: '#2563eb' }}
              prefix={<Package size={20} className="text-blue-600 mr-2" />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card className="rounded-xl shadow-sm border border-gray-100">
            <Statistic
              title="Đã kẹp chì (Sẵn sàng)"
              value={sealedBags}
              suffix="bao"
              valueStyle={{ color: '#ea580c' }}
              prefix={<Lock size={20} className="text-orange-600 mr-2" />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card className="rounded-xl shadow-sm border border-gray-100">
            <Statistic
              title="Đang trên xe luân chuyển"
              value={inTransitBags}
              suffix="bao"
              valueStyle={{ color: '#7c3aed' }}
              prefix={<Truck size={20} className="text-purple-600 mr-2" />}
            />
          </Card>
        </Col>
      </Row>

      {/* Thống kê số lượng bao tải giao đến từng kho đích đến (Chỉ hiển thị các kho có số lượng bao > 0) */}
      {destWarehouseStats.length > 0 && (
        <Card className="rounded-2xl shadow-sm border border-gray-100 bg-gradient-to-r from-orange-50/40 via-white to-blue-50/40 p-1">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-orange-100 text-orange-600 rounded-xl">
                <MapPin size={20} />
              </div>
              <div>
                <span className="font-bold text-gray-800 text-sm">
                  Thống Kê Số Lượng Bao Tải Giao Đến Từng Kho Đích Đến ({destWarehouseStats.length} kho có bao tải)
                </span>
                <div className="text-[11px] text-gray-500">
                  Nhấn vào từng kho để lọc nhanh danh sách bao tải (Chỉ hiển thị các kho đích có số lượng bao tải &gt; 0)
                </div>
              </div>
            </div>

            {filterDestWarehouseId !== 'ALL' && (
              <Button
                size="small"
                type="link"
                onClick={() => setFilterDestWarehouseId('ALL')}
                className="text-orange-600 font-semibold p-0 text-xs"
              >
                ✕ Bỏ lọc kho đích (Hiển thị tất cả)
              </Button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {destWarehouseStats.map((stat) => {
              const isSelected = filterDestWarehouseId === stat.id;
              return (
                <div
                  key={stat.id}
                  onClick={() => setFilterDestWarehouseId(isSelected ? 'ALL' : stat.id)}
                  className={`cursor-pointer p-3 rounded-xl border transition-all duration-200 select-none ${
                    isSelected
                      ? 'bg-orange-600 text-white border-orange-700 shadow-md transform -translate-y-0.5'
                      : 'bg-white hover:bg-orange-50 text-gray-800 border-gray-200 hover:border-orange-300 shadow-xs'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className={`text-xs font-bold truncate ${isSelected ? 'text-white' : 'text-gray-800'}`}
                      title={stat.name}
                    >
                      {stat.name}
                    </span>
                    {isSelected && <CheckCircle2 size={14} className="text-white shrink-0 ml-1" />}
                  </div>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className={`text-lg font-black ${isSelected ? 'text-white' : 'text-orange-600'}`}>
                      {stat.count} <span className="text-xs font-semibold">bao</span>
                    </span>
                    <span className={`text-[11px] ${isSelected ? 'text-orange-100' : 'text-gray-500'}`}>
                      {stat.totalWeightKg.toFixed(1)} kg
                    </span>
                  </div>
                  <div className={`text-[10px] mt-0.5 ${isSelected ? 'text-orange-100' : 'text-gray-400'}`}>
                    Tổng {stat.totalItems} kiện hàng
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Bảng danh sách bao tải */}
      <Card className="rounded-2xl shadow-sm border border-gray-100">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div className="flex flex-wrap items-center gap-3">
            <Input
              prefix={<Search size={16} className="text-gray-400" />}
              placeholder="Tìm theo mã bao, mã seal, tên kho..."
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              style={{ width: 260 }}
              allowClear
            />
            <Select
              value={filterDestWarehouseId}
              onChange={setFilterDestWarehouseId}
              style={{ width: 230 }}
              placeholder="Lọc theo kho đích đến"
              showSearch
              optionFilterProp="children"
            >
              <Option value="ALL">🏢 Tất cả kho đích đến</Option>
              {warehouses.map((w) => {
                const countForWh = destWarehouseStats.find((s) => s.id === w.id)?.count || 0;
                return (
                  <Option key={w.id} value={w.id}>
                    {w.name} {countForWh > 0 ? `(${countForWh} bao)` : ''}
                  </Option>
                );
              })}
            </Select>
            <Select
              value={filterStatus}
              onChange={setFilterStatus}
              style={{ width: 190 }}
            >
              <Option value="ALL">Tất cả trạng thái</Option>
              <Option value="OPEN">Đang mở đóng kiện</Option>
              <Option value="SEALED">Đã kẹp chì (Seal)</Option>
              <Option value="ASSIGNED_TO_DRIVER">Đã gán tài xế xe tải</Option>
              <Option value="IN_TRANSIT">Đang trên xe trung chuyển</Option>
              <Option value="ARRIVED_AT_HUB">Đã đến kho Hub</Option>
              <Option value="MANIFESTED">Đã lên bảng kê xe</Option>
              <Option value="DISPATCHED">Đang luân chuyển</Option>
              <Option value="RECEIVED">Đã nhận kho đích</Option>
              <Option value="UNSEALED">Đã cắt chì / Mở bao</Option>
            </Select>

            <DatePicker.RangePicker
              format="DD/MM/YYYY"
              placeholder={['Từ ngày', 'Đến ngày']}
              value={dateRange}
              onChange={(dates) => setDateRange(dates as [dayjs.Dayjs | null, dayjs.Dayjs | null] | null)}
              style={{ width: 250 }}
              allowClear
            />
          </div>

          <Text type="secondary" className="text-xs">
            Hiển thị {filteredBags.length} / {bags.length} bao tải
          </Text>
        </div>

        {/* Bảng dữ liệu dành cho Desktop */}
        <div className="hidden md:block">
          <Table
            columns={columns}
            dataSource={filteredBags}
            rowKey="id"
            loading={loading}
            pagination={{ pageSize: 10, showSizeChanger: true }}
            scroll={{ x: 1000 }}
            className="overflow-x-auto"
          />
        </div>

        {/* Giao diện Thẻ Responsive dành cho Điện Thoại Mobile (Hiển thị đầy đủ mọi thông tin bao tải) */}
        <div className="block md:hidden space-y-3">
          {filteredBags.length === 0 ? (
            <div className="p-8 text-center text-gray-400 bg-gray-50 rounded-xl border border-dashed border-gray-200">
              <Package size={36} className="mx-auto mb-2 text-gray-300" />
              <p className="text-sm mb-0">Không có bao tải nào phù hợp bộ lọc</p>
            </div>
          ) : (
            filteredBags.map((bag) => (
              <Card
                key={bag.id}
                size="small"
                className="rounded-xl shadow-xs border border-gray-200 bg-white hover:border-blue-300 transition-all"
                bodyStyle={{ padding: '12px' }}
              >
                {/* Header thẻ: Mã bao tải & Kẹp chì & Trạng thái */}
                <div className="flex items-start justify-between gap-2 border-b border-gray-100 pb-2 mb-2">
                  <div>
                    <span className="font-mono font-bold text-blue-600 text-base">{bag.bagCode}</span>
                    {bag.sealNumber && (
                      <div className="mt-0.5">
                        <Tag color="volcano" className="font-mono text-2xs">
                          Seal: {bag.sealNumber}
                        </Tag>
                      </div>
                    )}
                  </div>
                  <div>
                    {STATUS_TAGS[bag.status] ? (
                      <Tag color={STATUS_TAGS[bag.status].color} className="font-semibold text-xs">
                        {STATUS_TAGS[bag.status].label}
                      </Tag>
                    ) : (
                      <Tag>{bag.status}</Tag>
                    )}
                  </div>
                </div>

                {/* Tuyến vận chuyển */}
                <div className="bg-blue-50/40 p-2.5 rounded-lg text-xs space-y-1 mb-2 border border-blue-100/60">
                  <div className="flex items-center gap-1.5 text-gray-700">
                    <span className="text-gray-500 shrink-0 font-medium">Từ:</span>
                    <span className="font-semibold text-gray-800">{bag.originWarehouseName}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-gray-700">
                    <span className="text-red-500 shrink-0 font-medium">Đến:</span>
                    <span className="font-bold text-red-600">{bag.destWarehouseName}</span>
                  </div>
                </div>

                {/* Số kiện & Cân nặng & Ngày tạo */}
                <div className="flex items-center justify-between text-xs text-gray-600 mb-2 px-1">
                  <div>
                    <span className="font-bold text-gray-900">{bag.totalItems} kiện</span>
                    <span className="text-gray-400 mx-1">|</span>
                    <span className="font-semibold text-gray-700">{Number(bag.totalWeightKg || 0).toFixed(2)} kg</span>
                  </div>
                  <div className="text-[11px] text-gray-400">
                    {bag.createdAt ? dayjs(bag.createdAt).format('HH:mm DD/MM') : '—'}
                  </div>
                </div>

                {bag.assignedDriverName && (
                  <div className="text-xs text-gray-600 mb-2 px-1">
                    Tài xế: <span className="font-semibold text-gray-800">{bag.assignedDriverName}</span>
                    {bag.assignedTruckPlate && (
                      <Tag color="gold" className="text-2xs ml-1 font-bold">
                        {bag.assignedTruckPlate}
                      </Tag>
                    )}
                  </div>
                )}

                {/* Nút hành động */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100">
                  <Button
                    type="primary"
                    size="middle"
                    icon={<Package size={14} />}
                    onClick={() => openBagDrawer(bag)}
                    className="flex-1 bg-blue-600 hover:bg-blue-700 text-xs h-9 font-semibold"
                  >
                    {bag.status === 'OPEN' ? 'Đóng hàng' : 'Xem chi tiết'}
                  </Button>

                  {bag.status === 'OPEN' && bag.totalItems > 0 && (
                    <Button
                      size="middle"
                      icon={<Lock size={14} />}
                      onClick={() => handleOpenSealModal(bag)}
                      className="flex-1 border-orange-500 text-orange-600 hover:bg-orange-50 text-xs h-9 font-semibold"
                    >
                      Kẹp chì
                    </Button>
                  )}

                  <Button
                    size="middle"
                    icon={<Printer size={14} />}
                    onClick={() => setPrintBag(bag)}
                    className="text-gray-700 hover:text-black text-xs h-9 px-3"
                    title="In tem bao tải A6"
                  >
                    In tem A6
                  </Button>
                </div>
              </Card>
            ))
          )}
        </div>
      </Card>

      {/* Drawer: Bàn Đóng Bao Tải Chi Tiết (Active Bag Workspace) */}
      <Drawer
        title={
          <div className="flex items-center justify-between pr-4">
            <div className="flex items-center gap-2">
              <Package size={20} className="text-blue-600" />
              <span className="font-bold text-base">Bàn Đóng Bao: {activeBag?.bagCode}</span>
              {activeBag && (
                <Tag color={STATUS_TAGS[activeBag.status]?.color || 'default'} className="ml-2 font-medium">
                  {STATUS_TAGS[activeBag.status]?.label || activeBag.status}
                </Tag>
              )}
            </div>
          </div>
        }
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        width={720}
        destroyOnClose
      >
        {activeBag && (
          <div className="space-y-6">
            {/* Header thông tin bao */}
            <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs text-gray-500 block">Kho xuất phát:</span>
                  <span className="font-bold text-gray-800">{activeBag.originWarehouseName}</span>
                </div>
                <ArrowRight size={18} className="text-blue-500" />
                <div className="text-right">
                  <span className="text-xs text-gray-500 block">Kho / Hub đích:</span>
                  <span className="font-bold text-red-600">{activeBag.destWarehouseName}</span>
                </div>
              </div>

              <Divider className="my-2" />

              <div className="flex items-center justify-between text-xs">
                <div>
                  <span className="text-gray-500">Số kiện hiện có: </span>
                  <span className="font-bold text-base text-blue-700">{activeBag.totalItems} kiện</span>
                </div>
                <div>
                  <span className="text-gray-500">Tổng trọng lượng: </span>
                  <span className="font-bold text-base text-gray-800">{Number(activeBag.totalWeightKg).toFixed(2)} kg</span>
                </div>
                {activeBag.sealNumber && (
                  <div>
                    <span className="text-gray-500">Mã Seal chì: </span>
                    <span className="font-mono font-bold text-red-600">{activeBag.sealNumber}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Ô quét mã vận đơn (chỉ cho phép khi trạng thái OPEN) */}
            {activeBag.status === 'OPEN' ? (
              <form onSubmit={handleScanItem} className="space-y-2">
                <Text strong className="text-gray-800 text-sm block">
                  Bắn mã vạch đơn hàng để gom vào bao (Súng barcode hoặc gõ Enter):
                </Text>
                <div className="flex gap-2">
                  <Input
                    ref={scanInputRef}
                    size="large"
                    prefix={<Barcode size={20} className="text-gray-400" />}
                    placeholder="Quét mã vận đơn (ví dụ: RKP...)"
                    value={scanItemInput}
                    onChange={(e) => setScanItemInput(e.target.value)}
                    disabled={scanningItem}
                    className="font-mono font-bold text-base"
                  />
                  <Button
                    type="primary"
                    size="large"
                    htmlType="submit"
                    loading={scanningItem}
                    className="bg-blue-600 hover:bg-blue-700 font-semibold"
                  >
                    Nạp vào bao
                  </Button>
                </div>
              </form>
            ) : (
              <Alert
                type="info"
                message={`Bao tải này đã được ${STATUS_TAGS[activeBag.status]?.label || activeBag.status}`}
                description="Không thể thêm hoặc gỡ kiện hàng khỏi bao tải đã được niêm phong."
                showIcon
              />
            )}

            {/* Bảng danh sách kiện hàng bên trong */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <Text strong className="text-sm text-gray-700">
                  Danh sách kiện hàng trong bao ({activeBag.items?.length || 0}):
                </Text>
                <div className="flex items-center gap-2">
                  <Button
                    size="small"
                    icon={<Printer size={14} />}
                    onClick={() => setPrintBag(activeBag)}
                    className="text-xs font-semibold text-gray-700 hover:text-black border-gray-300"
                    title="In tem nhãn dán bao tải tổng khổ A6"
                  >
                    In tem bao tải A6
                  </Button>
                  {activeBag.status === 'OPEN' && activeBag.totalItems > 0 && (
                    <Button
                      type="primary"
                      icon={<Lock size={14} />}
                      onClick={() => handleOpenSealModal(activeBag)}
                      className="bg-orange-600 hover:bg-orange-700 text-xs font-semibold"
                    >
                      Kẹp chì niêm phong
                    </Button>
                  )}
                </div>
              </div>

              <Table
                dataSource={activeBag.items || []}
                rowKey="id"
                pagination={{ pageSize: 8 }}
                size="small"
                columns={[
                  {
                    title: 'Mã Vận Đơn',
                    dataIndex: 'trackingCode',
                    key: 'trackingCode',
                    render: (c: string) => <span className="font-mono font-bold text-red-600 text-xs">{c}</span>,
                  },
                  {
                    title: 'Tên hàng hóa',
                    dataIndex: 'itemName',
                    key: 'itemName',
                    ellipsis: true,
                    render: (n: string) => <span className="text-xs">{n || '-'}</span>,
                  },
                  {
                    title: 'Routing Code',
                    dataIndex: 'routingCode',
                    key: 'routingCode',
                    render: (rc: string) => <Tag color="blue" className="font-mono text-xs">{rc || '-'}</Tag>,
                  },
                  {
                    title: 'Cân nặng',
                    dataIndex: 'weightGram',
                    key: 'weightGram',
                    render: (w: number) => <span className="text-xs font-semibold">{w} g</span>,
                  },
                  {
                    title: 'In tem',
                    key: 'printOrder',
                    width: 65,
                    align: 'center' as const,
                    render: (_: any, item: any) => (
                      <Button
                        size="small"
                        icon={<Printer size={13} className="text-gray-600 hover:text-blue-600" />}
                        onClick={() => handlePrintOrderWaybill(item.trackingCode)}
                        title="In tem vận đơn đơn hàng này"
                        className="text-xs"
                      />
                    ),
                  },
                  {
                    title: '',
                    key: 'del',
                    width: 45,
                    render: (_: any, item: any) =>
                      activeBag.status === 'OPEN' ? (
                        <Popconfirm
                          title="Gỡ kiện hàng khỏi bao?"
                          onConfirm={() => handleRemoveItem(item.trackingCode)}
                          okText="Gỡ"
                          cancelText="Hủy"
                        >
                          <Button type="link" danger size="small" icon={<Trash2 size={14} />} />
                        </Popconfirm>
                      ) : null,
                  },
                ]}
              />
            </div>
          </div>
        )}
      </Drawer>

      {/* Modal Tạo Bao Tải Mới & Kẹp Chì */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-base font-bold text-red-600">
            <Plus size={20} />
            Khởi Tạo Bao Tải Gom Hàng & Kẹp Chì Niêm Phong
          </div>
        }
        open={createModalOpen}
        onCancel={() => setCreateModalOpen(false)}
        footer={[
          <Button key="cancel" onClick={() => setCreateModalOpen(false)}>
            Hủy
          </Button>,
          <Button
            key="submit"
            type="primary"
            loading={creating}
            onClick={handleCreateBag}
            icon={<Lock size={16} />}
            className="bg-red-600 hover:bg-red-700 font-bold"
          >
            Tạo bao tải & Kẹp chì ({scannedItems.length} kiện)
          </Button>,
        ]}
        width={720}
        destroyOnClose
      >
        <Form form={createForm} layout="vertical" className="mt-2 space-y-3">
          {isPostOfficeScoped && !user?.assignedPostOfficeId && (
            <Alert
              type="error"
              showIcon
              message="Tài khoản chưa được phân công bưu cục/kho làm việc"
              description="Vui lòng liên hệ Quản lý để được gán bưu cục trước khi quét đơn và tạo bao tải."
            />
          )}
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="originWarehouseId"
                label={
                  <span className="font-semibold text-xs text-gray-700">
                    Kho / Bưu cục xuất phát (Nơi gom hàng){' '}
                    <Tag color={canSelectOriginWarehouse ? 'green' : 'blue'} className="ml-1 text-[10px]">
                      {canSelectOriginWarehouse ? 'Chọn kho đóng bao' : 'Cố định địa điểm của bạn'}
                    </Tag>
                  </span>
                }
                rules={[{ required: true, message: 'Vui lòng chọn kho xuất phát' }]}
              >
                <Select
                  disabled={!canSelectOriginWarehouse}
                  placeholder="Chọn kho / bưu cục xuất phát"
                  showSearch
                  optionFilterProp="children"
                  onChange={() => {
                    if (scannedItemsRef.current.length > 0) {
                      setScannedItems([]);
                      message.info('Đã xóa danh sách đơn đã quét vì kho xuất phát vừa thay đổi.');
                    }
                  }}
                >
                  {availableOriginWarehouses.map((w) => (
                    <Option key={w.id} value={w.id}>
                      {w.name} ({w.type})
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>

            <Col xs={24} sm={12}>
              <Form.Item
                name="destWarehouseId"
                label={
                  <span className="font-semibold text-xs text-red-700">
                    * Kho / Hub đích đến (Nơi tiếp nhận bao)
                  </span>
                }
                rules={[{ required: true, message: 'Vui lòng chọn kho đích đến' }]}
              >
                <Select placeholder="Chọn kho / Hub đích đến" showSearch optionFilterProp="children">
                  {warehouses
                    .filter((w) => w.id !== watchedOriginWarehouseId)
                    .map((w) => (
                      <Option key={w.id} value={w.id}>
                        {w.name} ({w.type})
                      </Option>
                    ))}
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="sealNumber"
                label={
                  <span className="font-semibold text-xs text-orange-700">
                    * Mã số kẹp chì kim loại / Seal nhựa
                  </span>
                }
                rules={[{ required: true, message: 'Vui lòng nhập mã số kẹp chì' }]}
              >
                <Input
                  prefix={<Barcode size={18} className="text-gray-400" />}
                  placeholder="Nhập hoặc quét mã chì niêm phong..."
                  className="font-mono font-bold"
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="notes"
                label={<span className="font-semibold text-xs text-gray-700">Ghi chú bao tải</span>}
              >
                <Input placeholder="Ví dụ: Hàng dễ vỡ, bưu phẩm hỏa tốc..." />
              </Form.Item>
            </Col>
          </Row>

          <Divider className="my-2" />

          {/* Phần quét mã đơn hàng gom vào bao */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs text-gray-800 flex items-center gap-1.5">
                <Barcode size={16} className="text-blue-600" />
                Quét / Nhập mã vận đơn muốn cho vào bao tải:
              </span>
              <span className="text-xs text-gray-500">
                Đã quét: <strong className="text-blue-700 font-bold">{scannedItems.length}</strong> kiện | Tổng cân nặng:{' '}
                <strong className="text-gray-800 font-bold">
                  {(scannedItems.reduce((acc, it) => acc + (it.weightGram || 500), 0) / 1000).toFixed(2)} kg
                </strong>
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex-1 flex gap-2">
                <Input
                  size="large"
                  prefix={<Barcode size={20} className="text-gray-400" />}
                  placeholder="Quét mã vận đơn (VD: RKP261124...) rồi nhấn Enter"
                  value={newBagScanInput}
                  onChange={(e) => setNewBagScanInput(e.target.value)}
                  onPressEnter={handleAddTrackingToNewBag}
                  className="font-mono font-bold"
                  disabled={checkingItem}
                />
                <Button
                  type="primary"
                  size="large"
                  onClick={handleAddTrackingToNewBag}
                  loading={checkingItem}
                  className="bg-blue-600 hover:bg-blue-700 font-semibold"
                >
                  Thêm đơn
                </Button>
              </div>
              <Button
                type="default"
                size="large"
                icon={<Camera size={18} className="text-red-600" />}
                onClick={handleOpenNewBagCameraModal}
                className="border-red-500 text-red-600 hover:bg-red-50 font-bold whitespace-nowrap h-10 px-4"
              >
                📷 Quét Camera
              </Button>
            </div>

            {/* Bảng danh sách các đơn đã quét */}
            <div className="border rounded-xl overflow-hidden mt-2">
              <Table
                dataSource={scannedItems}
                rowKey="trackingCode"
                size="small"
                pagination={{ pageSize: 5 }}
                locale={{ emptyText: 'Chưa có đơn hàng nào được quét vào bao tải' }}
                columns={[
                  {
                    title: 'STT',
                    key: 'stt',
                    width: 50,
                    align: 'center' as const,
                    render: (_: any, __: any, index: number) => index + 1,
                  },
                  {
                    title: 'Mã Vận Đơn',
                    dataIndex: 'trackingCode',
                    key: 'trackingCode',
                    render: (c: string) => <span className="font-mono font-bold text-blue-700 text-xs">{c}</span>,
                  },
                  {
                    title: 'Hàng Hóa',
                    dataIndex: 'itemName',
                    key: 'itemName',
                    render: (name: string) => <span className="text-xs text-gray-800 font-medium">{name}</span>,
                  },
                  {
                    title: 'Trọng lượng',
                    dataIndex: 'weightGram',
                    key: 'weightGram',
                    align: 'right' as const,
                    render: (w: number) => <span className="text-xs font-semibold text-gray-700">{w || 500}g</span>,
                  },
                  {
                    title: '',
                    key: 'print',
                    width: 45,
                    align: 'center' as const,
                    render: (_: any, record: any) => (
                      <Button
                        type="text"
                        size="small"
                        icon={<Printer size={14} className="text-gray-600 hover:text-black" />}
                        onClick={() => handlePrintOrderWaybill(record.trackingCode)}
                        title="In tem vận đơn"
                      />
                    ),
                  },
                  {
                    title: '',
                    key: 'action',
                    width: 45,
                    align: 'center' as const,
                    render: (_: any, record: any) => (
                      <Button
                        type="text"
                        danger
                        size="small"
                        icon={<Trash2 size={14} />}
                        onClick={() => handleRemoveTrackingFromNewBag(record.trackingCode)}
                      />
                    ),
                  },
                ]}
              />
            </div>
          </div>
        </Form>
      </Modal>

      {/* Modal Kẹp Chì (Seal) */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-base font-bold text-orange-600">
            <Lock size={18} />
            Niêm Phong Kẹp Chì Bao Tải [{activeBag?.bagCode}]
          </div>
        }
        open={sealModalOpen}
        onCancel={() => setSealModalOpen(false)}
        onOk={handleConfirmSeal}
        confirmLoading={sealing}
        okText="Xác nhận kẹp chì"
        cancelText="Hủy"
        destroyOnClose
      >
        <div className="my-2">
          <Alert
            type="warning"
            message="Lưu ý kẹp chì"
            description="Sau khi kẹp chì, bao tải sẽ bị khóa hoàn toàn. Không thể nạp thêm hoặc gỡ bỏ kiện hàng cho đến khi bao được cắt chì tại kho đích."
            showIcon
            className="mb-4"
          />
          <Form form={sealForm} layout="vertical">
            <Form.Item
              name="sealNumber"
              label="Mã số kẹp chì kim loại / Seal nhựa (Quét barcode hoặc nhập số)"
              rules={[{ required: true, message: 'Vui lòng nhập mã kẹp chì' }]}
            >
              <Input
                size="large"
                prefix={<Barcode size={20} className="text-gray-400" />}
                placeholder="Nhập hoặc quét mã số kẹp chì..."
                className="font-mono font-bold text-base"
              />
            </Form.Item>
          </Form>
        </div>
      </Modal>

      {/* ================= MODAL QUÉT TIẾP NHẬN & NHẬP KHO BAO TẢI (SÚNG / CAMERA) ================= */}
      <Modal
        title={
          <div className="flex items-center justify-between pr-6 w-full">
            <div className="flex items-center gap-2 text-base font-bold text-purple-800">
              <Scan size={22} className="text-purple-600" />
              <span>Quét Nhập Kho Bao Tải (Súng Barcode / Camera)</span>
            </div>
            <div className="flex items-center gap-2">
              {scanMode === 'CAMERA' && (
                <>
                  <Button
                    size="small"
                    icon={isMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                    onClick={() => setIsMuted(!isMuted)}
                    className="text-xs font-medium"
                  >
                    {isMuted ? 'Bật âm' : 'Tắt âm'}
                  </Button>
                  <Button
                    size="small"
                    icon={<RefreshCw size={14} />}
                    onClick={handleSwitchCamera}
                    className="text-xs font-medium"
                  >
                    Đổi Cam
                  </Button>
                </>
              )}
            </div>
          </div>
        }
        open={hubScanModalOpen}
        onCancel={handleCloseHubScanModal}
        footer={[
          <Button
            key="close"
            type="primary"
            onClick={handleCloseHubScanModal}
            className="bg-purple-600 hover:bg-purple-700 font-bold px-6"
          >
            Hoàn tất & Đóng
          </Button>,
        ]}
        width={680}
        destroyOnClose={false}
      >
        <div className="my-2 space-y-4">
          {isPostOfficeScoped && !user?.assignedPostOfficeId && (
            <Alert
              type="error"
              showIcon
              message="Tài khoản chưa được phân công bưu cục/kho làm việc"
              description="Vui lòng liên hệ Quản lý để được gán bưu cục/kho trước khi quét nhập kho bao tải."
            />
          )}
          {/* Chọn kho tiếp nhận */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between bg-purple-50 p-3 rounded-xl border border-purple-200 text-xs gap-2">
            <div className="flex items-center gap-2">
              <Building2 size={18} className="text-purple-700 shrink-0" />
              <span className="font-bold text-purple-900">Kho Tiếp Nhận:</span>
              <Select
                size="middle"
                disabled={isPostOfficeScoped}
                placeholder="Chọn kho / Hub tiếp nhận"
                value={hubSelectedWarehouseId}
                onChange={(val) => setHubSelectedWarehouseId(val)}
                className="min-w-[240px]"
                showSearch
                optionFilterProp="children"
              >
                {availableOriginWarehouses.map((wh) => (
                  <Option key={wh.id} value={wh.id}>
                    {wh.name} {wh.type === 'HUB' ? '(Hub Trung Tâm)' : '(Bưu Cục)'}
                  </Option>
                ))}
              </Select>
            </div>
            <Tag color="purple" className="font-semibold text-xs self-start sm:self-center">
              {isPostOfficeScoped ? 'Cố định kho của bạn' : 'Tác Nghiệp Nhập Kho'}
            </Tag>
          </div>

          {/* Toggle Chế độ: CAMERA vs SÚNG QUÉT */}
          <Segmented
            size="large"
            block
            value={scanMode}
            onChange={(val) => handleSwitchScanMode(val as 'CAMERA' | 'GUN')}
            options={[
              {
                label: (
                  <div className="flex items-center justify-center gap-2 py-1.5 font-bold">
                    <Camera size={18} className="text-blue-600" />
                    <span>Quét Bằng Camera (Điện thoại / Webcam)</span>
                  </div>
                ),
                value: 'CAMERA',
              },
              {
                label: (
                  <div className="flex items-center justify-center gap-2 py-1.5 font-bold">
                    <Barcode size={18} className="text-purple-600" />
                    <span>Súng Bắn Barcode / Nhập Tay</span>
                  </div>
                ),
                value: 'GUN',
              },
            ]}
          />

          {/* THÔNG BÁO PHẢN HỒI KẾT QUẢ QUÉT GẦN NHẤT */}
          {lastScannedFeedback && (
            <Alert
              message={
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between font-bold text-sm">
                    <span>{lastScannedFeedback.success ? '✅ Tiếp Nhận Thành Công' : '⚠️ Lỗi Tiếp Nhận'}</span>
                    <span className="text-xs font-normal text-gray-500">{lastScannedFeedback.time}</span>
                  </div>
                  <div className="text-xs text-gray-700">{lastScannedFeedback.message}</div>
                </div>
              }
              type={lastScannedFeedback.success ? 'success' : 'error'}
              showIcon
              className="rounded-xl border shadow-xs"
            />
          )}

          {/* NỘI DUNG CHẾ ĐỘ CAMERA */}
          {scanMode === 'CAMERA' && (
            <div className="space-y-2">
              <div className="relative rounded-2xl overflow-hidden border-2 border-purple-500 bg-black shadow-lg">
                <div id="hub-bag-camera-reader" className="w-full" style={{ minHeight: '300px' }} />
                {!cameraActive && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-white bg-black/80 p-4 text-center">
                    <RefreshCw className="animate-spin text-3xl text-purple-400 mb-2" size={32} />
                    <p className="text-sm font-semibold mb-0">Đang khởi động Camera quét mã bao tải...</p>
                    <p className="text-xs text-gray-400 mt-1">
                      Vui lòng cấp quyền truy cập Camera máy ảnh trên trình duyệt.
                    </p>
                  </div>
                )}
                <div className="absolute top-2 left-2 bg-black/60 text-white text-xs px-2.5 py-1 rounded-full flex items-center gap-1.5 backdrop-blur-xs">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                  <span>Camera Trực Tiếp Sẵn Sàng</span>
                </div>
              </div>
              <div className="text-center text-xs text-gray-500 italic">
                💡 Hướng camera vào mã vạch Code-128 hoặc mã QR trên tem dán bao tải A6 để hệ thống tự động nhận diện và nhập kho.
              </div>
            </div>
          )}

          {/* NỘI DUNG CHẾ ĐỘ SÚNG BẮN BARCODE */}
          {scanMode === 'GUN' && (
            <div className="p-4 bg-gradient-to-r from-purple-50 to-indigo-50 border-2 border-purple-300 rounded-xl space-y-3">
              <label className="text-xs font-extrabold text-purple-900 uppercase tracking-wide block">
                Bắn Súng Quét Barcode Mã Bao Tải Hoặc Mã Seal (Enter):
              </label>
              <div className="flex items-center gap-2">
                <Input
                  ref={gunInputRef}
                  size="large"
                  prefix={<Barcode size={22} className="text-purple-600" />}
                  placeholder="Quét mã bao tải (VD: BAG2611...) hoặc mã Seal rồi nhấn Enter..."
                  value={hubScanInput}
                  onChange={(e) => setHubScanInput(e.target.value)}
                  onPressEnter={() => handleProcessInboundCode(hubScanInput)}
                  className="font-mono font-bold text-lg h-12 uppercase"
                  autoFocus
                />
                <Button
                  type="primary"
                  onClick={() => handleProcessInboundCode(hubScanInput)}
                  loading={hubScanning}
                  className="bg-purple-600 hover:bg-purple-700 h-12 px-6 font-bold"
                >
                  Nhập Kho
                </Button>
              </div>
              <p className="text-[11px] text-gray-500 mb-0">
                * Đầu đọc súng quét barcode khi bắn vào tem sẽ tự động nạp mã và gửi lệnh Enter để xác nhận nhập kho.
              </p>
            </div>
          )}

          {/* DANH SÁCH BAO TẢI ĐÃ TIẾP NHẬN PHIÊN NÀY */}
          {sessionScannedBags.length > 0 && (
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between text-xs font-bold text-gray-700">
                <span>Danh Sách Bao Đã Nhập Kho Phiên Này ({sessionScannedBags.length} bao):</span>
                <Button
                  size="small"
                  type="link"
                  onClick={() => setSessionScannedBags([])}
                  className="text-xs text-gray-500 p-0"
                >
                  Xóa danh sách
                </Button>
              </div>
              <div className="max-h-40 overflow-y-auto border border-gray-200 rounded-xl divide-y divide-gray-100 bg-white shadow-inner">
                {sessionScannedBags.map((bag, idx) => (
                  <div key={idx} className="p-2.5 flex items-center justify-between text-xs hover:bg-gray-50">
                    <div>
                      <span className="font-mono font-bold text-blue-700">{bag.bagCode}</span>
                      {bag.sealNumber && (
                        <span className="ml-2 font-mono text-[11px] text-orange-600 bg-orange-50 px-1.5 py-0.5 rounded">
                          Seal: {bag.sealNumber}
                        </span>
                      )}
                      <div className="text-[11px] text-gray-500 mt-0.5">
                        {bag.originWarehouseName} ➔ {bag.destWarehouseName} | {bag.totalItems} kiện | {bag.totalWeightKg} kg
                      </div>
                    </div>
                    <div className="text-right">
                      <Tag color="green" className="text-[11px] font-semibold">
                        Đã nhập kho
                      </Tag>
                      <div className="text-[10px] text-gray-400 mt-0.5">{bag.time}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Modal In Nhãn Nhiệt Bao Tải A6 */}
      <Modal
        title="Tem Nhãn Dán Bao Tải Master Bag (Khổ A6)"
        open={!!printBag}
        onCancel={() => setPrintBag(null)}
        footer={[
          <Button key="close" onClick={() => setPrintBag(null)}>
            Đóng
          </Button>,
          <Button
            key="print"
            type="primary"
            icon={<Printer size={16} />}
            onClick={() => window.print()}
            className="bg-red-600 hover:bg-red-700 font-bold"
          >
            In tem ngay
          </Button>,
        ]}
        width={560}
      >
        {printBag && (
          <div className="py-2">
            <MasterBagThermalLabel bag={printBag} />
          </div>
        )}
      </Modal>

      {/* Modal In Tem Vận Đơn Cá Nhân Cho Đơn Hàng */}
      <Modal
        title="Tem Vận Đơn Kiện Hàng (Khổ Nhiệt A6)"
        open={!!printOrder}
        onCancel={() => setPrintOrder(null)}
        footer={[
          <Button key="close" onClick={() => setPrintOrder(null)}>
            Đóng
          </Button>,
          <Button
            key="print"
            type="primary"
            icon={<Printer size={16} />}
            onClick={() => window.print()}
            className="bg-red-600 hover:bg-red-700 font-bold"
          >
            In tem ngay
          </Button>,
        ]}
        width={480}
        destroyOnClose
      >
        {printOrder && (
          <div className="py-2">
            <ThermalLabel order={printOrder} />
          </div>
        )}
      </Modal>

      {/* Modal Camera Quét Mã Đơn Hàng Gom Vào Bao Tải Mới */}
      <Modal
        title={
          <div className="flex items-center justify-between pr-6">
            <div className="flex items-center gap-2 font-bold text-red-600">
              <Camera size={20} />
              <span>Camera Quét Mã Đơn Hàng Vào Bao Tải</span>
            </div>
            <Button size="small" icon={<RefreshCw size={14} />} onClick={handleSwitchNewBagCamera} className="text-xs">
              Đổi Camera
            </Button>
          </div>
        }
        open={newBagCameraOpen}
        onCancel={handleCloseNewBagCameraModal}
        footer={[
          <Button key="close" type="primary" onClick={handleCloseNewBagCameraModal} className="bg-red-600 font-bold px-6">
            Hoàn tất & Đóng Camera (Đã có {scannedItems.length} kiện)
          </Button>
        ]}
        width={560}
        destroyOnClose
      >
        <div className="space-y-3 pt-2">
          {newBagLastFeedback && (
            <Alert
              message={newBagLastFeedback.message}
              type={newBagLastFeedback.success ? 'success' : 'warning'}
              showIcon
              className="animate-pulse shadow-sm text-xs font-semibold"
            />
          )}

          <div className="relative rounded-2xl overflow-hidden border-2 border-red-400 bg-black shadow-lg">
            <div id="new-bag-camera-reader" className="w-full" style={{ minHeight: '280px' }} />
            {!newBagCameraActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-white bg-black/80 p-4 text-center">
                <RefreshCw size={32} className="animate-spin text-red-400 mb-2" />
                <p className="text-sm font-semibold mb-0">Đang khởi động camera điện thoại...</p>
                <p className="text-xs text-gray-400 mt-1">Vui lòng cấp quyền camera nếu trình duyệt yêu cầu.</p>
              </div>
            )}
            <div className="absolute top-2 left-2 bg-black/60 text-white text-xs px-2.5 py-1 rounded-full flex items-center gap-1.5 backdrop-blur-xs">
              <span className="w-2 h-2 rounded-full bg-red-400 animate-ping" />
              <span>Quét liên tục kiện hàng</span>
            </div>
          </div>

          <div className="bg-red-50/70 p-3 rounded-xl border border-red-100 flex items-center justify-between text-xs">
            <span className="font-bold text-red-900">Tổng kiện đã gom vào bao:</span>
            <Tag color="red" className="font-bold text-sm px-2.5 py-0.5">
              {scannedItems.length} kiện hàng
            </Tag>
          </div>
        </div>
      </Modal>
    </div>
  );
};
