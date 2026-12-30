import React, { useState, useEffect, useRef } from 'react';
import { Form, Input, InputNumber, Select, Radio, Button, Card, Divider, message, Spin, Checkbox, Tooltip, Tag, Space, Alert, Switch, Upload } from 'antd';
import { Package, User, MapPin, Calculator, CheckCircle, ArrowLeft, BookmarkCheck, RotateCcw, Truck, Crosshair, Navigation, ExternalLink, Zap, Wallet, ShieldAlert, ScanText, ClipboardPaste } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import apiClient from '../api/client';
import { pricingApi } from '../api/pricing';
import { orderApi } from '../api/order';
import { locationApi } from '../api/location';
import { aiApi, PredictEtaPayload } from '../api/ai';
import { useAuth } from '../context/AuthContext';
import { PriceEstimate, CreateOrderRequest, Ward, InstantQuoteResponse, OrderRiskAssessmentResponse, OcrOrderExtractionResponse } from '../types';
import { LocationPickerModal, reverseGeocodeAddress } from '../components/LocationPickerModal';

const STORAGE_SENDER_KEY = 'rkp_saved_sender_info';
const MAX_OCR_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_OCR_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_OCR_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);
const PRICE_DEBOUNCE_MS = 350;
const IMMEDIATE_PRICE_FIELDS = new Set([
  'serviceType',
  'pickupType',
  'senderProvinceId',
  'receiverProvinceId',
  'senderWardName',
  'receiverWardName',
  'senderLat',
  'senderLng',
  'receiverLat',
  'receiverLng',
]);
const DEBOUNCED_PRICE_FIELDS = new Set([
  'actualWeightGram',
  'lengthCm',
  'widthCm',
  'heightCm',
  'itemValue',
  'codAmount',
]);

// Danh mục tỉnh thành khởi tạo nhanh trước khi API trả về
const INITIAL_PROVINCES: { id: number; name: string }[] = [
  { id: 1, name: 'Thành phố Hà Nội' },
  { id: 79, name: 'Thành phố Hồ Chí Minh' },
  { id: 48, name: 'Thành phố Đà Nẵng' },
  { id: 31, name: 'Thành phố Hải Phòng' },
  { id: 92, name: 'Thành phố Cần Thơ' },
  { id: 46, name: 'Thành phố Huế' },
];

export const CreateOrderPage: React.FC = () => {
  const { user } = useAuth();
  const [form] = Form.useForm();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [priceEstimate, setPriceEstimate] = useState<PriceEstimate | null>(null);
  const [etaPrediction, setEtaPrediction] = useState<PredictEtaPayload | null>(null);
  const [instantQuote, setInstantQuote] = useState<InstantQuoteResponse | null>(null);
  const [instantRouteMeta, setInstantRouteMeta] = useState<{
    distanceKm: number;
    durationMinutes?: number;
    fallbackUsed?: boolean;
  } | null>(null);
  const [merchantTotalOrders, setMerchantTotalOrders] = useState<number>(0);
  const [riskAssessment, setRiskAssessment] = useState<OrderRiskAssessmentResponse | null>(null);
  const [assessingRisk, setAssessingRisk] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrResult, setOcrResult] = useState<OcrOrderExtractionResponse | null>(null);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const calcSeqRef = useRef(0);
  const priceDebounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const riskSeqRef = useRef(0);
  const otpManualToggledRef = useRef(false);
  const ocrLoadingRef = useRef(false);
  const pageContainerRef = useRef<HTMLDivElement | null>(null);
  const skipRiskSignatureRef = useRef<string | null>(null);
  const ocrFilledFieldsRef = useRef<Set<string>>(new Set());
  const handleOcrImageFileRef = useRef<(file: File) => Promise<void>>(async () => {});
  const watchedServiceType = Form.useWatch('serviceType', form);
  const watchedPaymentMethod = Form.useWatch('paymentMethod', form);
  const watchedReceiverPhone = Form.useWatch('receiverPhone', form);
  const watchedCodAmount = Form.useWatch('codAmount', form);
  const watchedItemName = Form.useWatch('itemName', form);
  const watchedItemValue = Form.useWatch('itemValue', form);
  const watchedReceiverProvinceId = Form.useWatch('receiverProvinceId', form);
  const watchedReceiverWardName = Form.useWatch('receiverWardName', form);

  // Tọa độ GPS & Modal bản đồ vị trí
  const [senderLocation, setSenderLocation] = useState<{ lat?: number; lng?: number } | null>(null);
  const [receiverLocation, setReceiverLocation] = useState<{ lat?: number; lng?: number } | null>(null);
  const [mapModalTarget, setMapModalTarget] = useState<'sender' | 'receiver' | null>(null);

  // Lấy GPS hiện tại cho Người gửi (Shop) và tự động điền địa chỉ
  const handleGetSenderGps = () => {
    if (!navigator.geolocation) {
      message.error('Trình duyệt không hỗ trợ lấy vị trí GPS!');
      return;
    }
    const hide = message.loading('Đang lấy vị trí GPS và nhận diện địa chỉ Shop...', 0);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        hide();
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setSenderLocation({ lat, lng });
        form.setFieldValue('senderLat', lat);
        form.setFieldValue('senderLng', lng);

        const addr = await reverseGeocodeAddress(lat, lng);
        if (addr) {
          form.setFieldValue('senderAddress', addr);
          message.success(`Đã lấy vị trí GPS và điền địa chỉ Shop: ${addr}`);
        } else {
          message.success(`Đã lấy vị trí GPS của Shop (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
        }
        triggerPriceCalculation({
          ...form.getFieldsValue(),
          senderLat: lat,
          senderLng: lng,
        });
      },
      () => {
        hide();
        message.warning('Không thể lấy vị trí GPS (vui lòng bật định vị trên thiết bị/trình duyệt).');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Lấy GPS hiện tại cho Người nhận (Khách hàng) và tự động điền địa chỉ
  const handleGetReceiverGps = () => {
    if (!navigator.geolocation) {
      message.error('Trình duyệt không hỗ trợ lấy vị trí GPS!');
      return;
    }
    const hide = message.loading('Đang lấy vị trí GPS và nhận diện địa chỉ Người nhận...', 0);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        hide();
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setReceiverLocation({ lat, lng });
        form.setFieldValue('receiverLat', lat);
        form.setFieldValue('receiverLng', lng);

        const addr = await reverseGeocodeAddress(lat, lng);
        if (addr) {
          form.setFieldValue('receiverAddress', addr);
          message.success(`Đã lấy vị trí GPS và điền địa chỉ Người nhận: ${addr}`);
        } else {
          message.success(`Đã lấy vị trí GPS của Người nhận (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
        }
        triggerPriceCalculation({
          ...form.getFieldsValue(),
          receiverLat: lat,
          receiverLng: lng,
        });
      },
      () => {
        hide();
        message.warning('Không thể lấy vị trí GPS (vui lòng bật định vị trên thiết bị/trình duyệt).');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Danh mục Tỉnh / Thành phố từ cơ sở dữ liệu
  const [provinces, setProvinces] = useState<{ id: number; name: string }[]>(INITIAL_PROVINCES);

  // Danh sách Xã / Phường người gửi & người nhận
  const [senderWards, setSenderWards] = useState<string[]>([
    'Phường Cầu Giấy',
    'Phường Ba Đình',
    'Phường Ngọc Hà',
    'Phường Giảng Võ',
    'Phường Hoàn Kiếm',
    'Phường Cửa Nam',
    'Phường Yên Hòa',
    'Phường Nghĩa Đô',
  ]);

  const [receiverWards, setReceiverWards] = useState<string[]>([
    'Phường Bến Thành',
    'Phường Tân Sơn Hòa',
    'Phường Thủ Dầu Một',
    'Phường Phú Lợi',
    'Phường Bến Cát',
  ]);

  // Tải danh sách Xã / Phường theo Tỉnh
  const loadWardsForProvince = async (provinceId: number, isSender: boolean) => {
    try {
      const wards: Ward[] = await locationApi.getWardsByProvince(provinceId);
      if (wards && wards.length > 0) {
        const names = wards.map((w) => w.name);
        if (isSender) {
          setSenderWards(names);
        } else {
          setReceiverWards(names);
        }
        return names;
      }
    } catch (e) {
      console.warn(`Lỗi khi lấy danh sách Xã/Phường cho tỉnh ${provinceId}:`, e);
    }
    return [];
  };

  // Khởi tạo và nạp thông tin người gửi đã lưu & dữ liệu hành chính
  useEffect(() => {
    const loadInitialData = async () => {
      // 1. Tải danh mục 63 Tỉnh/Thành phố từ Database Backend
      try {
        const provData = await locationApi.getProvinces();
        if (provData && provData.length > 0) {
          setProvinces(provData.map((p) => ({ id: p.id, name: p.name })));
        }
      } catch (e) {
        console.warn('Sử dụng danh mục tỉnh mặc định khi chưa kết nối được API locations');
      }

      // 2. Tải số lượng đơn hàng của Shop để áp dụng chính sách miễn phí lấy hàng (> 5 đơn)
      let shopOrderCount = 0;
      try {
        const stats = await orderApi.getDashboardStats();
        if (stats && typeof stats.totalOrders === 'number') {
          shopOrderCount = stats.totalOrders;
          setMerchantTotalOrders(stats.totalOrders);
        }
      } catch (e) {
        console.warn('Chưa lấy được thống kê số lượng đơn của shop');
      }

      // 3. Kiểm tra LocalStorage người gửi trước
      let savedSender: any = null;
      try {
        const localData = localStorage.getItem(STORAGE_SENDER_KEY);
        if (localData) {
          savedSender = JSON.parse(localData);
        }
      } catch (e) {
        console.warn('Không thể đọc dữ liệu người gửi từ localStorage');
      }

      // 4. Nếu local chưa có, lấy từ Backend MerchantAddress
      if (!savedSender) {
        try {
          const remoteAddr = await orderApi.getDefaultSenderAddress();
          if (remoteAddr) {
            savedSender = {
              senderName: remoteAddr.contactName,
              senderPhone: remoteAddr.contactPhone,
              senderProvinceId: remoteAddr.provinceId,
              senderWardName: remoteAddr.wardName,
              senderAddress: remoteAddr.streetAddress,
            };
          }
        } catch (e) {
          console.warn('Chưa có địa chỉ người gửi mặc định trên server');
        }
      }

      const initialSenderProvinceId = savedSender?.senderProvinceId || 1;
      const initialReceiverProvinceId = 79; // Mặc định TP. Hồ Chí Minh

      // Tải danh sách xã/phường cho cả người gửi và người nhận
      loadWardsForProvince(initialSenderProvinceId, true);
      loadWardsForProvince(initialReceiverProvinceId, false);

      // Khởi tạo giá trị form ban đầu
      const initialValues = {
        senderName: savedSender?.senderName || user?.fullName || '',
        senderPhone: savedSender?.senderPhone || user?.phoneNumber || '',
        senderProvinceId: initialSenderProvinceId,
        senderWardName: savedSender?.senderWardName || 'Phường Cầu Giấy',
        senderAddress: savedSender?.senderAddress || '',
        saveAsDefaultSender: true,

        // Thông tin người nhận
        receiverName: '',
        receiverPhone: '',
        receiverProvinceId: initialReceiverProvinceId,
        receiverWardName: 'Phường Bến Thành',
        receiverAddress: '',

        itemName: 'Áo sơ mi nam cao cấp',
        itemValue: 450000,
        actualWeightGram: 500,
        lengthCm: 25,
        widthCm: 15,
        heightCm: 5,
        codAmount: 450000,
        paymentParty: 'RECEIVER',
        serviceType: 'STANDARD' as 'STANDARD' | 'EXPRESS' | 'ROAD_FREIGHT' | 'INSTANT',
        pickupType: 'DOOR_PICKUP',
        paymentMethod: 'CASH',
        distanceKm: undefined,
        notes: 'Cho xem hàng, không thử',
        requireOtp: false,
      };
      if (initialValues.serviceType === 'INSTANT') {
        initialValues.codAmount = 0;
      }

      form.setFieldsValue(initialValues);
      triggerPriceCalculation(initialValues, shopOrderCount);
    };

    loadInitialData();
  }, []);

  const buildRiskSignature = (values: {
    receiverPhone?: string;
    codAmount?: number;
    itemValue?: number;
    itemName?: string;
    serviceType?: string;
    receiverProvinceId?: number;
    receiverWardName?: string;
  }) => {
    const trimmedPhone = typeof values.receiverPhone === 'string' ? values.receiverPhone.trim() : '';
    return JSON.stringify([
      trimmedPhone,
      Number(values.codAmount) || 0,
      Number(values.itemValue) || 0,
      typeof values.itemName === 'string' ? values.itemName : '',
      values.serviceType || '',
      values.receiverProvinceId ?? null,
      values.receiverWardName || '',
    ]);
  };

  const triggerRiskAssessment = async (values: {
    receiverPhone?: string;
    codAmount?: number;
    itemValue?: number;
    itemName?: string;
    serviceType?: string;
    receiverProvinceId?: number;
    receiverWardName?: string;
  }) => {
    const trimmedPhone = typeof values.receiverPhone === 'string' ? values.receiverPhone.trim() : '';
    const strippedPhone = trimmedPhone.replace(/[\s.\-()]+/g, '');
    if (strippedPhone.length < 9) {
      riskSeqRef.current += 1;
      setRiskAssessment(null);
      setAssessingRisk(false);
      if (!otpManualToggledRef.current) {
        form.setFieldValue('requireOtp', false);
      }
      return;
    }

    const seq = ++riskSeqRef.current;
    setAssessingRisk(true);
    try {
      const res = await orderApi.assessRisk({
        receiverPhone: trimmedPhone,
        codAmount: Number(values.codAmount) || 0,
        itemValue: Number(values.itemValue) || 0,
        itemName: typeof values.itemName === 'string' ? values.itemName : '',
        serviceType: values.serviceType,
        receiverProvinceId: values.receiverProvinceId,
        receiverWardName: values.receiverWardName,
      });
      if (seq !== riskSeqRef.current) return;
      setRiskAssessment(res);
      if (values.serviceType === 'INSTANT') {
        form.setFieldValue('requireOtp', false);
      } else if (!otpManualToggledRef.current) {
        form.setFieldValue('requireOtp', Boolean(res.suggestRequireOtp));
      }
    } catch (err) {
      if (seq !== riskSeqRef.current) return;
      console.warn('Không thể đánh giá rủi ro hoàn hàng COD:', err);
      setRiskAssessment(null);
    } finally {
      if (seq === riskSeqRef.current) {
        setAssessingRisk(false);
      }
    }
  };

  useEffect(() => {
    const riskValues = {
      receiverPhone: watchedReceiverPhone,
      codAmount: watchedCodAmount,
      itemValue: watchedItemValue,
      itemName: watchedItemName,
      serviceType: watchedServiceType,
      receiverProvinceId: watchedReceiverProvinceId,
      receiverWardName: watchedReceiverWardName,
    };
    const sig = buildRiskSignature(riskValues);
    if (skipRiskSignatureRef.current === sig) {
      skipRiskSignatureRef.current = null;
      return;
    }

    const trimmedPhone = typeof watchedReceiverPhone === 'string' ? watchedReceiverPhone.trim() : '';
    const strippedPhone = trimmedPhone.replace(/[\s.\-()]+/g, '');
    if (strippedPhone.length < 9) {
      riskSeqRef.current += 1;
      setRiskAssessment(null);
      setAssessingRisk(false);
      if (!otpManualToggledRef.current) {
        form.setFieldValue('requireOtp', false);
      }
      return;
    }

    const timer = window.setTimeout(() => {
      void triggerRiskAssessment(riskValues);
    }, 450);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    watchedReceiverPhone,
    watchedCodAmount,
    watchedItemName,
    watchedItemValue,
    watchedServiceType,
    watchedReceiverProvinceId,
    watchedReceiverWardName,
  ]);

  const handleOcrImageFile = async (file: File) => {
    if (ocrLoadingRef.current) {
      return;
    }

    const ext = file.name.includes('.') ? file.name.split('.').pop()?.toLowerCase() || '' : '';
    const mime = (file.type || '').toLowerCase();
    const isMimeAllowed = mime ? ALLOWED_OCR_MIME_TYPES.has(mime) : false;
    const isExtAllowed = ext ? ALLOWED_OCR_EXTENSIONS.has(ext) : false;

    if ((!isMimeAllowed && !isExtAllowed) || (mime && !isMimeAllowed) || (ext && !isExtAllowed)) {
      message.error('Chỉ hỗ trợ ảnh JPG, PNG hoặc WEBP để quét AI OCR.');
      return;
    }
    if (file.size <= 0 || file.size > MAX_OCR_IMAGE_BYTES) {
      message.error('Dung lượng ảnh OCR phải lớn hơn 0 và không vượt quá 5MB.');
      return;
    }

    ocrLoadingRef.current = true;
    setOcrLoading(true);
    setOcrError(null);

    try {
      const res = await orderApi.extractOrderFromImage(file);
      setOcrResult(res);

      if (typeof res.matchedProvinceId === 'number') {
        const loadedWards = await loadWardsForProvince(res.matchedProvinceId, false);
        if (res.matchedWardName && !loadedWards.includes(res.matchedWardName)) {
          setReceiverWards((prev) => (prev.includes(res.matchedWardName!) ? prev : [res.matchedWardName!, ...prev]));
        }
      }

      const hasExtractedFields = Boolean(
        res.receiverName ||
          res.receiverPhone ||
          res.receiverAddress ||
          res.matchedProvinceId ||
          res.itemName ||
          res.actualWeightGram != null ||
          res.codAmount != null ||
          res.notes
      );

      if (hasExtractedFields) {
        const previousOcrFields = ocrFilledFieldsRef.current;
        const nextOcrFields = new Set<string>();
        const patchValues: Record<string, any> = {};

        const assignOcrTextField = (field: string, value?: string | null) => {
          if (value) {
            patchValues[field] = value;
            nextOcrFields.add(field);
          } else if (previousOcrFields.has(field)) {
            patchValues[field] = undefined;
          }
        };

        assignOcrTextField('receiverName', res.receiverName);
        assignOcrTextField('receiverPhone', res.receiverPhone);
        assignOcrTextField('receiverAddress', res.receiverAddress);
        assignOcrTextField('itemName', res.itemName);
        assignOcrTextField('notes', res.notes);

        if (typeof res.matchedProvinceId === 'number') {
          patchValues.receiverProvinceId = res.matchedProvinceId;
          patchValues.receiverWardName = res.matchedWardName || undefined;
          nextOcrFields.add('receiverProvinceId');
          if (res.matchedWardName) {
            nextOcrFields.add('receiverWardName');
          }
        } else {
          patchValues.receiverProvinceId = undefined;
          patchValues.receiverWardName = undefined;
          setReceiverWards([]);
        }

        if (typeof res.actualWeightGram === 'number' && res.actualWeightGram > 0) {
          patchValues.actualWeightGram = res.actualWeightGram;
          nextOcrFields.add('actualWeightGram');
        } else if (previousOcrFields.has('actualWeightGram')) {
          patchValues.actualWeightGram = undefined;
        }

        if (typeof res.codAmount === 'number' && res.codAmount >= 0) {
          patchValues.codAmount = res.codAmount;
          nextOcrFields.add('codAmount');
        } else if (previousOcrFields.has('codAmount')) {
          patchValues.codAmount = undefined;
        } else if (form.getFieldValue('serviceType') !== 'INSTANT') {
          patchValues.codAmount = 0;
        }

        ocrFilledFieldsRef.current = nextOcrFields;

        const mergedValues = {
          ...form.getFieldsValue(true),
          ...patchValues,
        };
        skipRiskSignatureRef.current = buildRiskSignature(mergedValues);
        form.setFieldsValue(patchValues);
        void triggerPriceCalculation(mergedValues);
        void triggerRiskAssessment(mergedValues);
      }

      if (res.requiresManualReview) {
        message.warning('AI OCR đã điền dữ liệu, vui lòng kiểm tra lại các mục được cảnh báo.');
      } else {
        message.success('Đã trích xuất ảnh và tự động điền thông tin đơn hàng!');
      }
    } catch (err: any) {
      const errorMsg = err?.response?.data?.message || 'Không thể trích xuất ảnh đơn hàng. Vui lòng thử lại với ảnh rõ nét hơn.';
      setOcrError(errorMsg);
      setOcrResult(null);
      message.error(errorMsg);
    } finally {
      ocrLoadingRef.current = false;
      setOcrLoading(false);
    }
  };

  const extractClipboardImageFile = (clipboardData: DataTransfer | null): File | null => {
    if (!clipboardData) return null;
    const items = Array.from(clipboardData.items || []);
    for (const item of items) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const rawFile = item.getAsFile();
        if (rawFile) {
          if (rawFile.name && rawFile.name.includes('.')) {
            return rawFile;
          }
          const ext = rawFile.type === 'image/jpeg' ? 'jpg' : rawFile.type === 'image/webp' ? 'webp' : 'png';
          return new File([rawFile], `clipboard-ocr.${ext}`, { type: rawFile.type || 'image/png' });
        }
      }
    }
    const files = Array.from(clipboardData.files || []);
    for (const file of files) {
      if (file.type.startsWith('image/')) {
        return file;
      }
    }
    return null;
  };

  const handlePasteImage = (event: React.ClipboardEvent<HTMLDivElement>) => {
    const pastedFile = extractClipboardImageFile(event.clipboardData);
    if (!pastedFile) return;
    event.preventDefault();
    void handleOcrImageFile(pastedFile);
  };

  handleOcrImageFileRef.current = handleOcrImageFile;

  useEffect(() => {
    const handleWindowPaste = (event: ClipboardEvent) => {
      const target = event.target as Node | null;
      if (target && pageContainerRef.current && pageContainerRef.current.contains(target)) {
        return;
      }
      const pastedFile = extractClipboardImageFile(event.clipboardData);
      if (!pastedFile) return;
      event.preventDefault();
      void handleOcrImageFileRef.current(pastedFile);
    };
    window.addEventListener('paste', handleWindowPaste);
    return () => {
      window.removeEventListener('paste', handleWindowPaste);
      if (priceDebounceTimerRef.current) {
        clearTimeout(priceDebounceTimerRef.current);
        priceDebounceTimerRef.current = null;
      }
      calcSeqRef.current += 1;
    };
  }, []);

  const triggerPriceCalculation = async (values: any, totalOrdersParam?: number) => {
    if (priceDebounceTimerRef.current) {
      clearTimeout(priceDebounceTimerRef.current);
      priceDebounceTimerRef.current = null;
    }
    const seq = ++calcSeqRef.current;

    if (values.serviceType === 'INSTANT') {
      const sLat = values.senderLat ?? senderLocation?.lat;
      const sLng = values.senderLng ?? senderLocation?.lng;
      const rLat = values.receiverLat ?? receiverLocation?.lat;
      const rLng = values.receiverLng ?? receiverLocation?.lng;

      const hasCoords =
        typeof sLat === 'number' &&
        typeof sLng === 'number' &&
        typeof rLat === 'number' &&
        typeof rLng === 'number';

      if (!hasCoords) {
        if (seq === calcSeqRef.current) {
          setInstantQuote(null);
          setInstantRouteMeta(null);
          setEtaPrediction(null);
          setCalculating(false);
        }
        return;
      }

      setCalculating(true);
      try {
        let routeDistanceKm: number | undefined;
        let durationMinutes: number | undefined;
        let fallbackUsed = false;

        try {
          const routeRes = await apiClient.get<{
            distanceKm?: number;
            durationMinutes?: number;
            fallbackUsed?: boolean;
          }>('/dispatch/route', {
            params: {
              originLat: sLat,
              originLng: sLng,
              destLat: rLat,
              destLng: rLng,
            },
          });
          if (seq !== calcSeqRef.current) return;
          if (typeof routeRes.data?.distanceKm === 'number' && routeRes.data.distanceKm > 0) {
            routeDistanceKm = Number(routeRes.data.distanceKm.toFixed(2));
            durationMinutes = routeRes.data.durationMinutes;
            fallbackUsed = Boolean(routeRes.data.fallbackUsed);
          }
        } catch (routeErr) {
          if (seq !== calcSeqRef.current) return;
          console.warn('OSRM dispatch/route tạm thời không phản hồi, chuyển sang tính tự động từ tọa độ GPS:', routeErr);
        }

        const senderProvinceName = provinces.find((p) => p.id === values.senderProvinceId)?.name;
        const quote = await pricingApi.quoteInstant({
          senderLat: sLat,
          senderLng: sLng,
          receiverLat: rLat,
          receiverLng: rLng,
          distanceKm: routeDistanceKm,
          provinceName: senderProvinceName,
          codAmount: values.codAmount || 0,
          itemValue: values.itemValue || 0,
        });
        if (seq !== calcSeqRef.current) return;

        setInstantQuote(quote);
        setInstantRouteMeta({
          distanceKm: quote.distanceKm,
          durationMinutes,
          fallbackUsed: routeDistanceKm ? fallbackUsed : true,
        });
        form.setFieldValue('distanceKm', quote.distanceKm);

        try {
          const etaRes = await aiApi.predictEta({
            senderProvinceId: values.senderProvinceId || 1,
            receiverProvinceId: values.receiverProvinceId || values.senderProvinceId || 1,
            serviceType: 'INSTANT',
            distanceKm: quote.distanceKm,
            senderWardName: values.senderWardName,
            receiverWardName: values.receiverWardName,
            senderLat: sLat,
            senderLng: sLng,
            receiverLat: rLat,
            receiverLng: rLng,
          });
          if (seq !== calcSeqRef.current) return;
          setEtaPrediction(etaRes.data?.data ?? null);
        } catch (etaErr) {
          if (seq !== calcSeqRef.current) return;
          console.warn('Không thể tải dự báo ETA lịch sử:', etaErr);
          setEtaPrediction(null);
        }
      } catch (e) {
        if (seq === calcSeqRef.current) {
          console.error('Lỗi tính cước Hỏa tốc (Instant):', e);
        }
      } finally {
        if (seq === calcSeqRef.current) {
          setCalculating(false);
        }
      }
      return;
    }

    if (!values.senderProvinceId || !values.receiverProvinceId) {
      if (seq === calcSeqRef.current) {
        setPriceEstimate(null);
        setEtaPrediction(null);
        setCalculating(false);
      }
      return;
    }
    setCalculating(true);
    try {
      const [estimate, etaRes] = await Promise.all([
        pricingApi.calculatePrice({
          senderProvinceId: values.senderProvinceId,
          receiverProvinceId: values.receiverProvinceId,
          actualWeightGram: values.actualWeightGram || 500,
          lengthCm: values.lengthCm || 10,
          widthCm: values.widthCm || 10,
          heightCm: values.heightCm || 10,
          itemValue: values.itemValue || 0,
          codAmount: values.codAmount || 0,
          serviceType: values.serviceType || 'STANDARD',
          pickupType: values.pickupType || 'DROP_OFF',
          merchantTotalOrders: typeof totalOrdersParam === 'number' ? totalOrdersParam : merchantTotalOrders,
        }),
        aiApi
          .predictEta({
            senderProvinceId: values.senderProvinceId,
            receiverProvinceId: values.receiverProvinceId,
            serviceType: values.serviceType || 'STANDARD',
            distanceKm: undefined,
            senderWardName: values.senderWardName,
            receiverWardName: values.receiverWardName,
          })
          .catch((etaErr) => {
            console.warn('Không thể tải dự báo ETA lịch sử:', etaErr);
            return null;
          }),
      ]);
      if (seq !== calcSeqRef.current) return;
      setPriceEstimate(estimate);
      setEtaPrediction(etaRes?.data?.data ?? null);
    } catch (e) {
      if (seq === calcSeqRef.current) {
        console.error('Lỗi tính cước tạm tính:', e);
      }
    } finally {
      if (seq === calcSeqRef.current) {
        setCalculating(false);
      }
    }
  };

  const handleValuesChange = async (changedValues: any) => {
    skipRiskSignatureRef.current = null;
    const changedKeys = changedValues ? Object.keys(changedValues) : [];
    if (changedKeys.length === 1 && changedKeys[0] === 'requireOtp') {
      return;
    }

    // Khi chuyển gói dịch vụ sang Hỏa tốc (INSTANT) -> mặc định đặt lại COD về 0đ (vẫn cho phép người dùng nhập lại nếu cần)
    if (changedValues.serviceType === 'INSTANT') {
      form.setFieldValue('codAmount', 0);
      form.setFieldValue('requireOtp', false);
      otpManualToggledRef.current = false;
    } else if (changedValues.serviceType) {
      form.setFieldValue('distanceKm', undefined);
      setInstantQuote(null);
      setInstantRouteMeta(null);
    }

    // Khi thay đổi Tỉnh người gửi -> tự động tải danh sách Xã/Phường người gửi
    if (changedValues.senderProvinceId) {
      const wardList = await loadWardsForProvince(changedValues.senderProvinceId, true);
      const nextSenderWard = wardList.length > 0 ? wardList[0] : 'Phường Trung Tâm';
      form.setFieldValue('senderWardName', nextSenderWard);
    }

    // Khi thay đổi Tỉnh người nhận -> tự động tải danh sách Xã/Phường người nhận
    if (changedValues.receiverProvinceId) {
      const wardList = await loadWardsForProvince(changedValues.receiverProvinceId, false);
      const nextReceiverWard = wardList.length > 0 ? wardList[0] : 'Phường Trung Tâm';
      form.setFieldValue('receiverWardName', nextReceiverWard);
    }

    const shouldRecalcImmediate = changedKeys.some((key) => IMMEDIATE_PRICE_FIELDS.has(key));
    if (shouldRecalcImmediate) {
      triggerPriceCalculation(form.getFieldsValue(true));
      return;
    }

    const shouldRecalcDebounced = changedKeys.some((key) => DEBOUNCED_PRICE_FIELDS.has(key));
    if (!shouldRecalcDebounced) {
      return;
    }

    if (priceDebounceTimerRef.current) {
      clearTimeout(priceDebounceTimerRef.current);
    }
    priceDebounceTimerRef.current = setTimeout(() => {
      priceDebounceTimerRef.current = null;
      triggerPriceCalculation(form.getFieldsValue(true));
    }, PRICE_DEBOUNCE_MS);
  };

  const handleReloadSavedSender = () => {
    try {
      const localData = localStorage.getItem(STORAGE_SENDER_KEY);
      if (localData) {
        const saved = JSON.parse(localData);
        form.setFieldsValue({
          senderName: saved.senderName,
          senderPhone: saved.senderPhone,
          senderProvinceId: saved.senderProvinceId,
          senderWardName: saved.senderWardName,
          senderAddress: saved.senderAddress,
        });
        loadWardsForProvince(saved.senderProvinceId, true);
        message.success('Đã tải lại thông tin người gửi đã lưu!');
        triggerPriceCalculation(form.getFieldsValue());
      } else {
        message.info('Chưa có thông tin người gửi lưu trong bộ nhớ');
      }
    } catch (e) {
      message.error('Không thể tải lại thông tin người gửi');
    }
  };

  const handleFinish = async (values: any) => {
    const sLat = senderLocation?.lat || values.senderLat;
    const sLng = senderLocation?.lng || values.senderLng;
    const rLat = receiverLocation?.lat || values.receiverLat;
    const rLng = receiverLocation?.lng || values.receiverLng;

    if (values.serviceType === 'INSTANT') {
      const hasCoords =
        typeof sLat === 'number' &&
        typeof sLng === 'number' &&
        typeof rLat === 'number' &&
        typeof rLng === 'number';
      if (!hasCoords) {
        message.warning('Đơn Giao hàng Hỏa tốc (Instant) yêu cầu chọn vị trí Người gửi & Người nhận trên bản đồ (hoặc Vị trí hiện tại) để hệ thống tự động tính khoảng cách.');
        return;
      }
    }

    setLoading(true);
    try {
      // 1. Lưu thông tin người gửi vào LocalStorage & Backend nếu chọn ghi nhớ
      if (values.saveAsDefaultSender) {
        const senderInfo = {
          senderName: values.senderName,
          senderPhone: values.senderPhone,
          senderProvinceId: values.senderProvinceId,
          senderWardName: values.senderWardName,
          senderAddress: values.senderAddress,
        };
        localStorage.setItem(STORAGE_SENDER_KEY, JSON.stringify(senderInfo));
      }

      // 2. Gửi dữ liệu tạo đơn chuẩn hóa: loại bỏ hoàn toàn mã quận/huyện
      const payload: CreateOrderRequest = {
        ...values,
        senderLat: sLat,
        senderLng: sLng,
        receiverLat: rLat,
        receiverLng: rLng,
        senderDistrictId: 0,
        senderWardId: 0,
        receiverDistrictId: 0,
        receiverWardId: 0,
        pickupType: values.pickupType || 'DROP_OFF',
        distanceKm: values.serviceType === 'INSTANT' ? (instantQuote?.distanceKm ?? values.distanceKm) : undefined,
        paymentMethod: values.serviceType === 'INSTANT' ? (values.paymentMethod || 'CASH') : undefined,
        saveAsDefaultSender: values.saveAsDefaultSender,
        requireOtp:
          values.serviceType === 'INSTANT'
            ? false
            : Boolean(values.requireOtp ?? form.getFieldValue('requireOtp')),
      };

      const order = await orderApi.createOrder(payload);
      message.success(`Tạo đơn thành công! Mã vận đơn: ${order.trackingCode}`);
      navigate(`/orders/print/${order.trackingCode}`);
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể tạo đơn hàng. Vui lòng kiểm tra lại thông tin.');
    } finally {
      setLoading(false);
    }
  };

  const renderEtaInsightCard = (eta: PredictEtaPayload | null) => {
    if (!eta) return null;
    const confidenceColor =
      eta.confidenceLevel === 'HIGH' ? 'green' : eta.confidenceLevel === 'MEDIUM' ? 'blue' : 'gold';
    return (
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 space-y-1.5 text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-blue-900">Dự báo ETA lịch sử (AI)</span>
          <Tag color={confidenceColor} className="m-0 font-semibold text-[10px]">
            {eta.confidenceLevel}
          </Tag>
        </div>
        <div className="flex justify-between text-blue-800">
          <span>Mẫu lịch sử:</span>
          <span className="font-semibold">{eta.sampleSize ?? 0} đơn</span>
        </div>
        {typeof eta.osrmDistanceKm === 'number' && eta.osrmDistanceKm > 0 && (
          <div className="flex justify-between text-blue-800">
            <span>Quãng đường định tuyến:</span>
            <span className="font-semibold">{eta.osrmDistanceKm} km</span>
          </div>
        )}
        {eta.basisSummary && <div className="text-blue-900 leading-relaxed">{eta.basisSummary}</div>}
      </div>
    );
  };

  return (
    <div ref={pageContainerRef} onPaste={handlePasteImage} className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-gray-200 shadow-xs">
        <div className="flex items-center space-x-3">
          <Button
            icon={<ArrowLeft size={16} />}
            onClick={() => navigate('/orders')}
            className="flex items-center"
          >
            Quay lại
          </Button>
          <div>
            <h1 className="text-2xl font-black text-gray-900 tracking-tight">Tạo Đơn Hàng Mới</h1>
            <p className="text-gray-500 text-sm mt-0.5">Nhập thông tin bưu gửi, tải ảnh hoặc nhấn Ctrl+V để dán ảnh hóa đơn / tin nhắn tự điền AI.</p>
          </div>
        </div>

        <Space wrap>
          <Tooltip title="Tải ảnh hóa đơn/chat Zalo hoặc nhấn Ctrl+V để dán ảnh chụp màn hình">
            <Upload
              showUploadList={false}
              accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
              beforeUpload={(file) => {
                void handleOcrImageFile(file);
                return false;
              }}
              disabled={ocrLoading}
            >
              <Button
                loading={ocrLoading}
                icon={<ScanText size={15} />}
                className="flex items-center text-xs font-semibold border-red-200 text-red-600 hover:text-red-700 hover:border-red-400 bg-red-50/60"
              >
                Ảnh hóa đơn / Tin nhắn (AI OCR)
              </Button>
            </Upload>
          </Tooltip>

          <Tooltip title="Nạp lại thông tin người gửi đã lưu gần nhất">
            <Button
              icon={<RotateCcw size={15} />}
              onClick={handleReloadSavedSender}
              className="flex items-center text-xs font-semibold"
            >
              Dùng địa chỉ gửi đã lưu
            </Button>
          </Tooltip>
        </Space>
      </div>

      {ocrLoading && (
        <Alert
          type="info"
          showIcon
          icon={<Spin size="small" />}
          className="rounded-2xl"
          message="Đang phân tích ảnh hóa đơn / tin nhắn bằng AI Vision..."
          description="Hệ thống đang trích xuất thông tin người nhận, chuẩn hóa số điện thoại và đối chiếu Tỉnh/Thành phố, Xã/Phường."
        />
      )}

      {ocrError && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setOcrError(null)}
          className="rounded-2xl"
          message="Không thể đọc ảnh AI OCR"
          description={ocrError}
        />
      )}

      {ocrResult && !ocrLoading && (
        <Alert
          type={ocrResult.requiresManualReview || (ocrResult.warnings && ocrResult.warnings.length > 0) ? 'warning' : 'success'}
          showIcon
          closable
          onClose={() => setOcrResult(null)}
          className="rounded-2xl"
          message={
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-sm flex items-center gap-1.5">
                <ClipboardPaste size={15} />
                {ocrResult.requiresManualReview
                  ? 'Kết quả AI OCR — Vui lòng kiểm tra lại thông tin'
                  : 'Đã tự động điền thông tin từ ảnh bằng AI OCR'}
              </span>
              <div className="flex items-center gap-1.5">
                {typeof ocrResult.confidence === 'number' && (
                  <Tag color={ocrResult.confidence >= 0.7 ? 'green' : 'orange'} className="m-0 font-semibold">
                    Độ tin cậy: {Math.round(ocrResult.confidence * 100)}%
                  </Tag>
                )}
                {ocrResult.requiresManualReview && (
                  <Tag color="warning" className="m-0 font-semibold">
                    Cần rà soát thủ công
                  </Tag>
                )}
              </div>
            </div>
          }
          description={
            <div className="space-y-1.5 text-xs mt-1">
              {(ocrResult.provinceText || ocrResult.wardText) && (
                <div className="text-gray-700">
                  Địa danh nhận diện từ ảnh:{' '}
                  <b>{[ocrResult.wardText, ocrResult.provinceText].filter(Boolean).join(', ')}</b>
                  {ocrResult.matchedProvinceId ? ' → Đã khớp danh mục hệ thống' : ' → Chưa khớp Tỉnh/Thành phố'}
                </div>
              )}
              {ocrResult.warnings && ocrResult.warnings.length > 0 ? (
                <ul className="list-disc pl-4 space-y-0.5 text-amber-900">
                  {ocrResult.warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              ) : (
                <div className="text-emerald-800">
                  Thông tin người nhận, địa chỉ và cước tạm tính đã được cập nhật tự động. Vui lòng kiểm tra nhanh trước khi xác nhận tạo đơn.
                </div>
              )}
            </div>
          }
        />
      )}

      <Form
        form={form}
        layout="vertical"
        onFinish={handleFinish}
        onValuesChange={handleValuesChange}
        className="grid grid-cols-1 lg:grid-cols-3 gap-6"
      >
        <Form.Item name="senderLat" hidden><InputNumber /></Form.Item>
        <Form.Item name="senderLng" hidden><InputNumber /></Form.Item>
        <Form.Item name="receiverLat" hidden><InputNumber /></Form.Item>
        <Form.Item name="receiverLng" hidden><InputNumber /></Form.Item>
        {/* Left Column (Inputs) - 2 spans */}
        <div className="lg:col-span-2 space-y-6">
          {/* 1. Thông tin Người gửi (Kho hàng / Shop) */}
          <Card
            title={
              <div className="flex items-center justify-between w-full">
                <div className="flex items-center space-x-2 text-gray-800">
                  <MapPin size={18} className="text-red-600" />
                  <span className="font-bold">1. Thông tin Người gửi (Kho hàng / Shop)</span>
                </div>
                <span className="text-xs text-green-600 bg-green-50 px-2 py-0.5 rounded-md font-medium border border-green-200 flex items-center space-x-1">
                  <BookmarkCheck size={12} />
                  <span>Tự động ghi nhớ</span>
                </span>
              </div>
            }
            className="rounded-2xl border-gray-200 shadow-xs"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Form.Item name="senderName" label="Tên người gửi / Tên Shop" rules={[{ required: true, message: 'Vui lòng nhập tên người gửi' }]}>
                <Input placeholder="Tên shop hoặc cá nhân người gửi" />
              </Form.Item>
              <Form.Item name="senderPhone" label="Số điện thoại gửi" rules={[{ required: true, message: 'Vui lòng nhập số điện thoại' }]}>
                <Input placeholder="0912345678" />
              </Form.Item>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Form.Item name="senderProvinceId" label="Tỉnh / Thành phố gửi" rules={[{ required: true, message: 'Chọn tỉnh/thành phố' }]}>
                <Select
                  showSearch
                  placeholder="Chọn tỉnh gửi"
                  filterOption={(input, option) =>
                    (option?.children as unknown as string)?.toLowerCase().includes(input.toLowerCase())
                  }
                >
                  {provinces.map((p) => (
                    <Select.Option key={p.id} value={p.id}>{p.name}</Select.Option>
                  ))}
                </Select>
              </Form.Item>

              {/* Chọn trực tiếp Tên Xã / Phường gửi */}
              <Form.Item
                name="senderWardName"
                label="Xã / Phường gửi (Chọn hoặc nhập tên)"
                rules={[{ required: true, message: 'Vui lòng chọn hoặc nhập tên Xã/Phường' }]}
              >
                <Select
                  showSearch
                  allowClear
                  placeholder="Chọn hoặc nhập tên Xã / Phường gửi"
                  filterOption={(input, option) =>
                    (option?.value as string)?.toLowerCase().includes(input.toLowerCase())
                  }
                >
                  {senderWards.map((w) => (
                    <Select.Option key={w} value={w}>{w}</Select.Option>
                  ))}
                </Select>
              </Form.Item>
            </div>

            {/* Địa chỉ chi tiết người gửi kèm Định vị GPS & Chọn bản đồ */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-sm font-medium text-gray-800">
                  <span className="text-red-500 mr-1">*</span>Địa chỉ chi tiết người gửi (Số nhà, tên đường):
                </label>
                <div className="flex items-center space-x-1.5">
                  <Button
                    type="link"
                    size="small"
                    icon={<Crosshair size={14} className="text-red-600" />}
                    onClick={handleGetSenderGps}
                    className="p-0 h-auto text-xs text-red-600 font-semibold hover:text-red-700 flex items-center"
                  >
                    Vị trí hiện tại
                  </Button>
                  <span className="text-gray-300">|</span>
                  <Button
                    type="link"
                    size="small"
                    icon={<MapPin size={14} className="text-blue-600" />}
                    onClick={() => setMapModalTarget('sender')}
                    className="p-0 h-auto text-xs text-blue-600 font-semibold hover:text-blue-700 flex items-center"
                  >
                    Chọn trên bản đồ
                  </Button>
                </div>
              </div>

              <Form.Item
                name="senderAddress"
                rules={[{ required: true, message: 'Vui lòng nhập địa chỉ chi tiết người gửi' }]}
                className="mb-2"
              >
                <Input placeholder="Ví dụ: Số 10 Phố Chùa Bộc, Đống Đa, Hà Nội" />
              </Form.Item>

              {senderLocation?.lat && senderLocation?.lng && (
                <div className="mb-3 flex items-center space-x-2 text-xs">
                  <Tag color="cyan" className="font-mono">
                    📍 Tọa độ GPS Shop: [{senderLocation.lat.toFixed(5)}, {senderLocation.lng.toFixed(5)}]
                  </Tag>
                  <a
                    href={`https://www.google.com/maps?q=${senderLocation.lat},${senderLocation.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 hover:underline flex items-center"
                  >
                    Xem trên Google Map <ExternalLink size={11} className="ml-0.5" />
                  </a>
                </div>
              )}
            </div>

            {/* Checkbox lưu thông tin người gửi làm mặc định */}
            <div className="bg-gray-50 p-3 rounded-xl border border-gray-100 flex items-center justify-between">
              <Form.Item name="saveAsDefaultSender" valuePropName="checked" className="mb-0">
                <Checkbox className="text-xs text-gray-700 font-medium">
                  Lưu thông tin người gửi này làm mặc định (Tự động điền cho các lần tạo đơn sau)
                </Checkbox>
              </Form.Item>
            </div>
          </Card>

          {/* 2. Thông tin Người nhận (Khách hàng) - Thiết kế đồng bộ hoàn toàn với người gửi */}
          <Card
            title={
              <div className="flex items-center space-x-2 text-gray-800">
                <User size={18} className="text-red-600" />
                <span className="font-bold">2. Thông tin Người nhận (Khách hàng)</span>
              </div>
            }
            className="rounded-2xl border-gray-200 shadow-xs"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Form.Item name="receiverName" label="Họ tên người nhận" rules={[{ required: true, message: 'Nhập tên người nhận' }]}>
                <Input placeholder="Nguyễn Văn B" />
              </Form.Item>
              <Form.Item name="receiverPhone" label="Số điện thoại nhận" rules={[{ required: true, message: 'Nhập SĐT nhận' }]}>
                <Input placeholder="0987654321" />
              </Form.Item>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Form.Item name="receiverProvinceId" label="Tỉnh / Thành phố nhận" rules={[{ required: true, message: 'Chọn tỉnh/thành phố nhận' }]}>
                <Select
                  showSearch
                  placeholder="Chọn tỉnh nhận"
                  filterOption={(input, option) =>
                    (option?.children as unknown as string)?.toLowerCase().includes(input.toLowerCase())
                  }
                >
                  {provinces.map((p) => (
                    <Select.Option key={p.id} value={p.id}>{p.name}</Select.Option>
                  ))}
                </Select>
              </Form.Item>

              {/* Chọn trực tiếp Tên Xã / Phường nhận - Chuẩn hóa giống Người gửi */}
              <Form.Item
                name="receiverWardName"
                label="Xã / Phường nhận (Chọn hoặc nhập tên)"
                rules={[{ required: true, message: 'Vui lòng chọn hoặc nhập tên Xã/Phường nhận' }]}
              >
                <Select
                  showSearch
                  allowClear
                  placeholder="Chọn hoặc nhập tên Xã / Phường nhận"
                  filterOption={(input, option) =>
                    (option?.value as string)?.toLowerCase().includes(input.toLowerCase())
                  }
                >
                  {receiverWards.map((w) => (
                    <Select.Option key={w} value={w}>{w}</Select.Option>
                  ))}
                </Select>
              </Form.Item>
            </div>

            {/* Địa chỉ chi tiết người nhận kèm Định vị GPS & Chọn bản đồ */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-sm font-medium text-gray-800">
                  <span className="text-red-500 mr-1">*</span>Địa chỉ chi tiết người nhận (Số nhà, tên đường):
                </label>
                <div className="flex items-center space-x-1.5">
                  <Button
                    type="link"
                    size="small"
                    icon={<Crosshair size={14} className="text-red-600" />}
                    onClick={handleGetReceiverGps}
                    className="p-0 h-auto text-xs text-red-600 font-semibold hover:text-red-700 flex items-center"
                  >
                    Vị trí hiện tại
                  </Button>
                  <span className="text-gray-300">|</span>
                  <Button
                    type="link"
                    size="small"
                    icon={<MapPin size={14} className="text-blue-600" />}
                    onClick={() => setMapModalTarget('receiver')}
                    className="p-0 h-auto text-xs text-blue-600 font-semibold hover:text-blue-700 flex items-center"
                  >
                    Chọn trên bản đồ
                  </Button>
                </div>
              </div>

              <Form.Item
                name="receiverAddress"
                rules={[{ required: true, message: 'Vui lòng nhập địa chỉ chi tiết người nhận' }]}
                className="mb-2"
              >
                <Input placeholder="Ví dụ: Số 25 Lê Duẩn, Bến Nghé, Quận 1" />
              </Form.Item>

              {receiverLocation?.lat && receiverLocation?.lng && (
                <div className="mb-3 flex items-center space-x-2 text-xs">
                  <Tag color="cyan" className="font-mono">
                    📍 Tọa độ GPS Người nhận: [{receiverLocation.lat.toFixed(5)}, {receiverLocation.lng.toFixed(5)}]
                  </Tag>
                  <a
                    href={`https://www.google.com/maps?q=${receiverLocation.lat},${receiverLocation.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 hover:underline flex items-center"
                  >
                    Xem trên Google Map <ExternalLink size={11} className="ml-0.5" />
                  </a>
                </div>
              )}
            </div>
          </Card>

          {/* 3. Bưu gửi, Phương thức lấy hàng & Gói cước */}
          <Card
            title={
              <div className="flex items-center space-x-2 text-gray-800">
                <Package size={18} className="text-red-600" />
                <span className="font-bold">3. Thông tin Bưu gửi & Phương thức bàn giao</span>
              </div>
            }
            className="rounded-2xl border-gray-200 shadow-xs"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Form.Item name="itemName" label="Tên hàng hóa" rules={[{ required: true, message: 'Nhập tên hàng hóa' }]}>
                <Input placeholder="Quần áo, phụ kiện điện tử..." />
              </Form.Item>
              <Form.Item name="itemValue" label="Giá trị khai giá (VNĐ)">
                <InputNumber
                  className="w-full"
                  formatter={(val) => `${val}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                  parser={(val) => val!.replace(/\$\s?|(,*)/g, '') as any}
                  placeholder="500,000"
                />
              </Form.Item>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Form.Item name="actualWeightGram" label="Trọng lượng (gram)" rules={[{ required: true, message: 'Bắt buộc' }]}>
                <InputNumber className="w-full" min={1} placeholder="500" />
              </Form.Item>
              <Form.Item name="lengthCm" label="Dài (cm)">
                <InputNumber className="w-full" min={1} placeholder="20" />
              </Form.Item>
              <Form.Item name="widthCm" label="Rộng (cm)">
                <InputNumber className="w-full" min={1} placeholder="15" />
              </Form.Item>
              <Form.Item name="heightCm" label="Cao (cm)">
                <InputNumber className="w-full" min={1} placeholder="10" />
              </Form.Item>
            </div>

            {/* Phương thức Shop giao đơn (Theo yêu cầu) */}
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 mb-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-sm font-bold text-gray-800 flex items-center space-x-2">
                  <Truck size={17} className="text-red-600" />
                  <span>Phương thức Shop gửi đơn hàng</span>
                </span>
                {merchantTotalOrders > 5 ? (
                  <Tag color="gold" className="font-semibold text-xs border-amber-300">
                    🎉 Shop thân thiết ({merchantTotalOrders} đơn) - Miễn phí lấy hàng 100%
                  </Tag>
                ) : (
                  <span className="text-xs text-gray-500">
                    Đã có: <b className="text-red-600 font-bold">{merchantTotalOrders}</b>/5 đơn để mở khóa Miễn Phí lấy hàng
                  </span>
                )}
              </div>

              <Form.Item name="pickupType" className="mb-0">
                <Radio.Group className="w-full grid grid-cols-1 md:grid-cols-2 gap-3">
                  <Radio.Button
                    value="DROP_OFF"
                    className="h-auto py-3 px-4 rounded-xl border border-gray-200 flex flex-col items-start hover:border-red-400"
                  >
                    <div className="font-bold text-gray-800">1. Shop giao đến bưu cục</div>
                    <div className="text-xs text-gray-500 font-normal mt-0.5">
                      Chủ động mang hàng ra bưu cục Rikkei Post • <span className="text-green-600 font-semibold">Miễn phí (0 đ)</span>
                    </div>
                  </Radio.Button>

                  <Radio.Button
                    value="DOOR_PICKUP"
                    className="h-auto py-3 px-4 rounded-xl border border-gray-200 flex flex-col items-start hover:border-red-400"
                  >
                    <div className="font-bold text-gray-800 flex items-center justify-between w-full">
                      <span>2. Ship bưu cục đến tận nơi lấy</span>
                      {merchantTotalOrders > 5 && (
                        <span className="text-[11px] bg-green-100 text-green-700 font-bold px-1.5 py-0.5 rounded">FREE</span>
                      )}
                    </div>
                    <div className="text-xs text-gray-500 font-normal mt-0.5">
                      {merchantTotalOrders > 5 ? (
                        <span className="text-green-600 font-bold">Miễn phí 100% cho Shop thân thiết &gt; 5 đơn</span>
                      ) : (
                        <span>
                          <b className="text-red-600">15.000 đ</b> (Đơn nhỏ) • Hàng to/cồng kềnh tính theo kg &amp; kích thước
                        </span>
                      )}
                    </div>
                  </Radio.Button>
                </Radio.Group>
              </Form.Item>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Form.Item name="serviceType" label="Gói dịch vụ vận chuyển">
                <Radio.Group buttonStyle="solid" className="w-full grid grid-cols-3 text-center">
                  <Radio.Button value="STANDARD">Tiết kiệm</Radio.Button>
                  <Radio.Button value="EXPRESS">Chuyển phát nhanh</Radio.Button>
                  <Radio.Button value="INSTANT" className="font-semibold">
                    <span className="inline-flex items-center gap-1">
                      <Zap size={13} />
                      Hỏa tốc (Instant)
                    </span>
                  </Radio.Button>
                </Radio.Group>
              </Form.Item>

              <Form.Item name="paymentParty" label="Bên trả tiền cước">
                <Radio.Group buttonStyle="solid" className="w-full grid grid-cols-2 text-center">
                  <Radio.Button value="RECEIVER">Khách nhận trả</Radio.Button>
                  <Radio.Button value="SENDER">Shop trả</Radio.Button>
                </Radio.Group>
              </Form.Item>
            </div>

            {watchedServiceType === 'INSTANT' && (
              <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-4 mb-4 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="font-bold text-amber-900 flex items-center gap-2 text-sm">
                    <Zap size={16} className="text-amber-600" />
                    Giao hàng Hỏa tốc (Instant) — Tài xế nhận đơn &amp; giao ngay trong 1–2 giờ
                  </span>
                  <Tag color="orange">Tự động điều phối tài xế gần nhất (3–10km)</Tag>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Form.Item
                    name="paymentMethod"
                    label={
                      <span className="flex items-center gap-1.5 font-medium">
                        <Wallet size={14} className="text-amber-700" />
                        Phương thức thanh toán (Instant)
                      </span>
                    }
                    className="mb-0"
                  >
                    <Select>
                      <Select.Option value="CASH">CASH — Tiền mặt (Tài xế thu trực tiếp)</Select.Option>
                      <Select.Option value="ONLINE">ONLINE — Chuyển khoản / Thanh toán Online</Select.Option>
                      <Select.Option value="WALLET">WALLET — Ví điện tử Rikkei Post</Select.Option>
                    </Select>
                  </Form.Item>

                  <div className="mb-0">
                    <div className="text-xs font-medium text-gray-700 mb-1.5 flex items-center gap-1.5">
                      <Navigation size={13} className="text-amber-700" />
                      Khoảng cách giao hàng (Tự động theo bản đồ)
                    </div>
                    <Form.Item name="distanceKm" hidden><InputNumber /></Form.Item>
                    <div className="min-h-[32px] px-3 py-1.5 rounded-lg border border-amber-300 bg-white flex items-center justify-between text-xs">
                      {calculating ? (
                        <span className="text-amber-700 font-medium">Đang tính quãng đường từ bản đồ GPS...</span>
                      ) : senderLocation?.lat && receiverLocation?.lat && instantQuote?.distanceKm ? (
                        <>
                          <span className="font-bold text-gray-900 text-sm">
                            {instantQuote.distanceKm} km
                          </span>
                          <span className="text-[11px] text-emerald-700 font-medium">
                            {instantRouteMeta?.durationMinutes
                              ? `~${instantRouteMeta.durationMinutes} phút • Tự động theo bản đồ`
                              : 'Tự động tính từ bản đồ GPS'}
                          </span>
                        </>
                      ) : (
                        <span className="text-amber-800">
                          Chọn vị trí GPS 2 đầu trên bản đồ để tự động tính km
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {!senderLocation?.lat || !receiverLocation?.lat ? (
                  <Alert
                    type="info"
                    showIcon
                    message="Vui lòng nhấn 'Chọn trên bản đồ' hoặc 'Vị trí hiện tại' ở mục Người gửi & Người nhận để hệ thống tự động đo khoảng cách và báo giá Hỏa tốc."
                    className="text-xs"
                  />
                ) : null}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Form.Item name="codAmount" label="Tiền thu hộ COD (VNĐ)">
                <InputNumber
                  className="w-full"
                  formatter={(val) => `${val}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                  parser={(val) => val!.replace(/\$\s?|(,*)/g, '') as any}
                  placeholder="0"
                />
              </Form.Item>

              <Form.Item name="notes" label="Ghi chú phát hàng">
                <Input placeholder="Cho xem hàng, không thử..." />
              </Form.Item>
            </div>

            <div className="mt-2 space-y-3">
              {assessingRisk && (
                <div className="flex items-center gap-2 text-xs text-gray-500 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2">
                  <Spin size="small" />
                  <span>Đang phân tích rủi ro hoàn hàng / quy tắc 3-Strike theo SĐT người nhận...</span>
                </div>
              )}

              {riskAssessment && (
                <Alert
                  type={
                    riskAssessment.riskLevel === 'CRITICAL'
                      ? 'error'
                      : riskAssessment.riskLevel === 'HIGH' || riskAssessment.riskLevel === 'MEDIUM'
                      ? 'warning'
                      : 'success'
                  }
                  showIcon
                  icon={<ShieldAlert size={18} />}
                  className="rounded-xl"
                  message={
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-sm">
                        Đánh giá Rủi ro Bom hàng / Hoàn trả (3-Strike OMS)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Tag
                          color={
                            riskAssessment.riskLevel === 'CRITICAL'
                              ? 'red'
                              : riskAssessment.riskLevel === 'HIGH'
                              ? 'volcano'
                              : riskAssessment.riskLevel === 'MEDIUM'
                              ? 'orange'
                              : 'green'
                          }
                          className="font-bold m-0"
                        >
                          {riskAssessment.riskLevel} ({riskAssessment.riskScore}/100)
                        </Tag>
                        {riskAssessment.threeStrikeFlagged && (
                          <Tag color="magenta" className="font-bold m-0">
                            Cảnh báo 3-Strike
                          </Tag>
                        )}
                      </div>
                    </div>
                  }
                  description={
                    <div className="space-y-2 mt-1 text-xs">
                      <div className="text-gray-700">{riskAssessment.explanation}</div>
                      {riskAssessment.historicalTotalOrders > 0 && (
                        <div className="flex flex-wrap gap-3 text-gray-700 font-medium">
                          <span>Tổng đơn lịch sử: <b>{riskAssessment.historicalTotalOrders}</b></span>
                          <span>Đơn hoàn: <b className="text-red-600">{riskAssessment.historicalReturnCount}</b></span>
                          <span>Lần phát thất bại: <b className="text-orange-600">{riskAssessment.historicalFailedAttempts}</b></span>
                        </div>
                      )}
                      {riskAssessment.recommendedActions && riskAssessment.recommendedActions.length > 0 && (
                        <ul className="list-disc pl-4 space-y-0.5 text-gray-800">
                          {riskAssessment.recommendedActions.map((action, idx) => (
                            <li key={idx}>{action}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  }
                />
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
                <div>
                  <div className="font-semibold text-sm text-gray-800 flex items-center gap-2">
                    <span>Bật xác thực OTP 6 số khi giao</span>
                    {watchedServiceType !== 'INSTANT' && riskAssessment?.suggestRequireOtp && (
                      <Tag color="red" className="m-0 text-[11px] font-semibold">
                        Khuyến nghị bật
                      </Tag>
                    )}
                    {watchedServiceType === 'INSTANT' && (
                      <Tag color="default" className="m-0 text-[11px] font-semibold">
                        Chưa hỗ trợ cho Hỏa tốc
                      </Tag>
                    )}
                  </div>
                  <div className="text-xs text-gray-500">
                    {watchedServiceType === 'INSTANT'
                      ? 'Đơn Hỏa tốc giao trực tiếp qua app tài xế chưa hỗ trợ khóa OTP 6 số — vui lòng gọi xác nhận trước với khách'
                      : 'Bưu tá bắt buộc phải nhập đúng mã OTP 6 số từ người nhận mới có thể hoàn tất giao hàng.'}
                  </div>
                </div>
                <Form.Item name="requireOtp" valuePropName="checked" className="mb-0">
                  <Switch
                    disabled={watchedServiceType === 'INSTANT'}
                    onChange={() => {
                      otpManualToggledRef.current = true;
                    }}
                  />
                </Form.Item>
              </div>
            </div>
          </Card>
        </div>

        {/* Right Column (Dynamic Pricing Card Sticky) - 1 span */}
        <div className="space-y-6">
          <Card
            title={
              <div className="flex items-center space-x-2 text-gray-800">
                <Calculator size={18} className="text-red-600" />
                <span className="font-bold">Ước tính Cước phí Động</span>
              </div>
            }
            className="rounded-2xl border-gray-200 shadow-md sticky top-20"
          >
            {calculating ? (
              <div className="py-8 text-center">
                <Spin tip="Đang tính cước phí..." />
              </div>
            ) : watchedServiceType === 'INSTANT' ? (
              instantQuote ? (
                <div className="space-y-4">
                  <div className="bg-amber-50 p-4 rounded-xl border border-amber-200 space-y-2 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="text-amber-900 font-semibold flex items-center gap-1">
                        <Zap size={14} className="text-amber-600" />
                        Dịch vụ:
                      </span>
                      <Tag color="volcano" className="font-bold m-0">Giao hàng Hỏa tốc (INSTANT)</Tag>
                    </div>
                    <div className="flex justify-between text-gray-700">
                      <span>Khoảng cách ước tính:</span>
                      <span className="font-bold text-gray-900">{instantQuote.distanceKm} km</span>
                    </div>
                    <div className="flex justify-between text-gray-700">
                      <span>Phương thức thanh toán:</span>
                      <Tag color="blue" className="m-0 font-semibold">{watchedPaymentMethod || 'CASH'}</Tag>
                    </div>
                    <div className="flex justify-between text-gray-700">
                      <span>Thời gian giao dự kiến:</span>
                      <span className="font-bold text-green-700">
                        {etaPrediction
                          ? `${etaPrediction.minHours} – ${etaPrediction.maxHours} giờ`
                          : 'Trong 1 – 2 giờ'}
                      </span>
                    </div>
                  </div>

                  {renderEtaInsightCard(etaPrediction)}

                  <Divider className="my-2" />

                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between text-gray-600">
                      <span>Cước cơ bản ({instantQuote.distanceKm} km):</span>
                      <span className="font-semibold">{Number(instantQuote.baseAmount).toLocaleString('vi-VN')} đ</span>
                    </div>
                    <div className="flex justify-between text-gray-600">
                      <span>Phụ thu động (Surge):</span>
                      <span className={instantQuote.surgeAmount > 0 ? 'font-bold text-orange-600' : 'text-gray-500'}>
                        {instantQuote.surgeAmount > 0
                          ? `+${Number(instantQuote.surgeAmount).toLocaleString('vi-VN')} đ`
                          : '0 đ'}
                      </span>
                    </div>
                    {instantQuote.surgeRuleSummary && (
                      <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 p-2 rounded-lg">
                        Áp dụng phụ thu: <b>{instantQuote.surgeRuleSummary}</b>
                      </div>
                    )}
                    <div className="flex justify-between text-gray-700 font-medium">
                      <span>Cước vận chuyển Instant:</span>
                      <span>{Number(instantQuote.shippingFee).toLocaleString('vi-VN')} đ</span>
                    </div>
                    {instantQuote.codFee > 0 && (
                      <div className="flex justify-between text-gray-600">
                        <span>Phí thu hộ COD:</span>
                        <span className="font-bold text-orange-600">
                          +{Number(instantQuote.codFee).toLocaleString('vi-VN')} đ
                        </span>
                      </div>
                    )}
                    {instantQuote.insuranceFee > 0 && (
                      <div className="flex justify-between text-gray-600">
                        <span>Phí bảo hiểm khai giá:</span>
                        <span>+{Number(instantQuote.insuranceFee).toLocaleString('vi-VN')} đ</span>
                      </div>
                    )}
                    <div className="flex justify-between text-base font-extrabold text-red-600 border-t border-gray-200 pt-2">
                      <span>TỔNG CƯỚC TẠM TÍNH:</span>
                      <span>{Number(instantQuote.totalFee).toLocaleString('vi-VN')} đ</span>
                    </div>
                  </div>

                  <Button
                    type="primary"
                    htmlType="submit"
                    size="large"
                    loading={loading}
                    icon={<CheckCircle size={18} />}
                    className="w-full bg-red-600 hover:bg-red-700 h-12 text-base font-bold rounded-xl shadow-lg mt-4 flex items-center justify-center"
                  >
                    Xác nhận Tạo đơn Hỏa tốc
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="text-center text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs">
                    Chọn tọa độ GPS Người gửi &amp; Người nhận trên bản đồ để hệ thống tự động tính khoảng cách và báo giá Hỏa tốc.
                  </div>
                  <Button
                    type="primary"
                    htmlType="submit"
                    size="large"
                    loading={loading}
                    icon={<CheckCircle size={18} />}
                    className="w-full bg-red-600 hover:bg-red-700 h-12 text-base font-bold rounded-xl shadow-lg flex items-center justify-center"
                  >
                    Xác nhận Tạo đơn Hỏa tốc
                  </Button>
                </div>
              )
            ) : priceEstimate ? (
              <div className="space-y-4">
                <div className="bg-gray-50 p-4 rounded-xl space-y-2 text-xs">
                  <div className="flex justify-between text-gray-600">
                    <span>Trọng lượng thực tế:</span>
                    <span className="font-bold text-gray-800">{priceEstimate.actualWeightGram}g</span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>Trọng lượng quy đổi (DxRxC/6000):</span>
                    <span className="font-bold text-gray-800">{priceEstimate.volumetricWeightGram}g</span>
                  </div>
                  <div className="flex justify-between text-gray-900 border-t border-gray-200 pt-1 font-semibold">
                    <span>Trọng lượng tính cước (Max):</span>
                    <span className="font-bold text-red-600">{priceEstimate.billableWeightGram}g</span>
                  </div>
                  <div className="flex justify-between text-gray-600 gap-2">
                    <span className="shrink-0">Tuyến cước:</span>
                    <span className="font-bold text-blue-600 text-right">
                      {priceEstimate.zoneLabel || priceEstimate.zoneType}
                    </span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>Thời gian giao dự kiến:</span>
                    <span className="font-bold text-green-700">
                      {etaPrediction
                        ? `${etaPrediction.minHours} – ${etaPrediction.maxHours} giờ`
                        : priceEstimate.estimatedDeliveryText || `${priceEstimate.estimatedDeliveryHours} giờ`}
                    </span>
                  </div>
                  {(etaPrediction?.estimatedDeliveryAt || priceEstimate.estimatedDeliveryAt) && (
                    <div className="flex justify-between text-gray-600">
                      <span>Dự kiến giao trước:</span>
                      <span className="font-semibold text-emerald-700">
                        {new Date(etaPrediction?.estimatedDeliveryAt || priceEstimate.estimatedDeliveryAt!).toLocaleString('vi-VN', {
                          hour: '2-digit',
                          minute: '2-digit',
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                  )}
                </div>

                {renderEtaInsightCard(etaPrediction)}

                <Divider className="my-2" />

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between text-gray-600">
                    <span>Cước vận chuyển chính:</span>
                    <span>{Number(priceEstimate.shippingFee).toLocaleString('vi-VN')} đ</span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>Phí thu hộ COD (1%):</span>
                    <span className={priceEstimate.codFee && priceEstimate.codFee > 0 ? 'font-bold text-orange-600' : ''}>
                      {priceEstimate.codFee && priceEstimate.codFee > 0
                        ? `+${Number(priceEstimate.codFee).toLocaleString('vi-VN')} đ`
                        : '0 đ'}
                    </span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>Phí bảo hiểm khai giá:</span>
                    <span>{Number(priceEstimate.insuranceFee).toLocaleString('vi-VN')} đ</span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>Phí bưu tá đến lấy:</span>
                    {priceEstimate.pickupFee && priceEstimate.pickupFee > 0 ? (
                      <span className="font-bold text-orange-600">
                        +{Number(priceEstimate.pickupFee).toLocaleString('vi-VN')} đ
                      </span>
                    ) : (
                      <span className="font-bold text-green-600">
                        {priceEstimate.isPickupFree ? '0 đ (Miễn phí > 5 đơn)' : '0 đ (Tại bưu cục)'}
                      </span>
                    )}
                  </div>
                  {priceEstimate.pickupFeeNote && (
                    <div className="text-[11px] text-gray-600 bg-gray-50 border border-gray-200 p-2 rounded-lg">
                      {priceEstimate.pickupFeeNote}
                    </div>
                  )}
                  <div className="flex justify-between text-base font-extrabold text-red-600 border-t border-gray-200 pt-2">
                    <span>TỔNG CƯỚC TẠM TÍNH:</span>
                    <span>{Number(priceEstimate.totalFee).toLocaleString('vi-VN')} đ</span>
                  </div>
                </div>

                <Button
                  type="primary"
                  htmlType="submit"
                  size="large"
                  loading={loading}
                  icon={<CheckCircle size={18} />}
                  className="w-full bg-red-600 hover:bg-red-700 h-12 text-base font-bold rounded-xl shadow-lg mt-4 flex items-center justify-center"
                >
                  Xác nhận Tạo đơn hàng
                </Button>
              </div>
            ) : (
              <div className="text-center text-gray-400 py-6 text-sm">
                Vui lòng điền đủ tỉnh gửi, nhận và trọng lượng để tính cước.
              </div>
            )}
          </Card>
        </div>
      </Form>

      {/* Modal chọn vị trí trên bản đồ tương tác / Google Maps */}
      <LocationPickerModal
        open={mapModalTarget !== null}
        onClose={() => setMapModalTarget(null)}
        title={mapModalTarget === 'sender' ? 'Chọn Vị Trí Shop / Người Gửi Trên Bản Đồ' : 'Chọn Vị Trí Người Nhận Trên Bản Đồ'}
        initialLat={mapModalTarget === 'sender' ? senderLocation?.lat : receiverLocation?.lat}
        initialLng={mapModalTarget === 'sender' ? senderLocation?.lng : receiverLocation?.lng}
        onSelectLocation={(lat, lng, addressText) => {
          const currentValues = form.getFieldsValue();
          if (mapModalTarget === 'sender') {
            setSenderLocation({ lat, lng });
            form.setFieldValue('senderLat', lat);
            form.setFieldValue('senderLng', lng);
            if (addressText) {
              form.setFieldValue('senderAddress', addressText);
            }
            triggerPriceCalculation({
              ...currentValues,
              senderLat: lat,
              senderLng: lng,
            });
          } else {
            setReceiverLocation({ lat, lng });
            form.setFieldValue('receiverLat', lat);
            form.setFieldValue('receiverLng', lng);
            if (addressText) {
              form.setFieldValue('receiverAddress', addressText);
            }
            triggerPriceCalculation({
              ...currentValues,
              receiverLat: lat,
              receiverLng: lng,
            });
          }
        }}
      />
    </div>
  );
};
