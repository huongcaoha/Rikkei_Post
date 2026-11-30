import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Card,
  Table,
  Button,
  Tag,
  Space,
  Modal,
  Form,
  Input,
  Select,
  InputNumber,
  Row,
  Col,
  Statistic,
  message,
  Tabs,
  Badge,
  Typography,
  Tooltip,
  Popconfirm,
  Alert,
  Divider
} from 'antd';
import {
  Boxes,
  Package,
  Wrench,
  FileText,
  AlertTriangle,
  Plus,
  RefreshCw,
  MapPin,
  ExternalLink,
  Edit2,
  Trash2,
  CheckCircle2,
  Clock,
  Building2,
  ArrowDownLeft,
  ArrowUpRight,
  Printer,
  ShieldCheck,
  Search,
  Bell,
  DollarSign,
  XCircle,
  Edit,
  Trash,
  Lock
} from 'lucide-react';
import { supplyApi } from '../api/supply';
import { locationApi } from '../api/location';
import { useAuth } from '../context/AuthContext';
import {
  SupplyWarehouse,
  SupplyItem,
  SupplyInventoryDetail,
  SupplyTicket,
  EquipmentRecallTicket,
  SupplyDashboardStats,
  Warehouse,
  ScrapSale,
  CreateScrapSaleRequest,
  PostOfficeAsset
} from '../types';

const { Title, Text } = Typography;

export const SupplyManagementPage: React.FC = () => {
  const { user } = useAuth();
  const isAdmin = user?.roles?.includes('ROLE_ADMIN');
  const isInventoryManager = user?.roles?.some(r => ['ROLE_ADMIN', 'ROLE_INVENTORY_MANAGER'].includes(r));
  const isAccountant = user?.roles?.some(r => ['ROLE_ADMIN', 'ROLE_ACCOUNTANT'].includes(r));
  const isPostOfficeManager = user?.roles?.some(r => ['ROLE_POST_OFFICE_MANAGER', 'ROLE_WAREHOUSE_STAFF'].includes(r));
  const userWarehouseId = user?.assignedPostOfficeId || (user as any)?.warehouseId;
  const userPostOfficeName = user?.postOfficeName || (userWarehouseId ? `Bưu cục ID ${userWarehouseId}` : '');

  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab');
  const mapUrlToTab = (t: string | null): string => {
    if (!t) return isAccountant && !isInventoryManager && !isAdmin ? 'SCRAP_SALES' : 'DASHBOARD';
    if (t === 'INVENTORY') return 'DASHBOARD';
    if (t === 'ASSETS') return 'POST_OFFICE_ASSETS';
    if (t === 'DAMAGED') return 'DAMAGED_SUPPLIES';
    if (t === 'RECALLS') return 'RECALL_TICKETS';
    return t;
  };

  const mapTabToUrl = (t: string): string => {
    if (t === 'DASHBOARD') return 'INVENTORY';
    if (t === 'POST_OFFICE_ASSETS') return 'ASSETS';
    if (t === 'DAMAGED_SUPPLIES') return 'DAMAGED';
    if (t === 'RECALL_TICKETS') return 'RECALLS';
    return t;
  };

  const [activeTab, setActiveTab] = useState<string>(mapUrlToTab(urlTab));

  useEffect(() => {
    if (urlTab) {
      setActiveTab(mapUrlToTab(urlTab));
    }
  }, [urlTab]);

  const handleTabChange = (key: string) => {
    setActiveTab(key);
    setSearchParams({ tab: mapTabToUrl(key) });
  };

  const [loading, setLoading] = useState<boolean>(false);
  const [selectedScrapStatusFilter, setSelectedScrapStatusFilter] = useState<string>('ALL');

  // Data states
  const [stats, setStats] = useState<SupplyDashboardStats | null>(null);
  const [warehouses, setWarehouses] = useState<SupplyWarehouse[]>([]);
  const [items, setItems] = useState<SupplyItem[]>([]);
  const [inventories, setInventories] = useState<SupplyInventoryDetail[]>([]);
  const [damagedInventories, setDamagedInventories] = useState<SupplyInventoryDetail[]>([]);
  const [allDamagedInventories, setAllDamagedInventories] = useState<SupplyInventoryDetail[]>([]);
  const [tickets, setTickets] = useState<SupplyTicket[]>([]);
  const [recalls, setRecalls] = useState<EquipmentRecallTicket[]>([]);
  const [scrapSales, setScrapSales] = useState<ScrapSale[]>([]);
  const [postOffices, setPostOffices] = useState<Warehouse[]>([]);
  const [postOfficeAssets, setPostOfficeAssets] = useState<PostOfficeAsset[]>([]);

  // Alert check loading
  const [alertChecking, setAlertChecking] = useState<boolean>(false);

  // Filters
  const [selectedWarehouseFilter, setSelectedWarehouseFilter] = useState<number | undefined>(undefined);
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('ALL');
  const [selectedTicketTypeFilter, setSelectedTicketTypeFilter] = useState<string>('ALL');
  const [selectedRecallStatusFilter, setSelectedRecallStatusFilter] = useState<string>('ALL');
  const [selectedAssetPostOfficeFilter, setSelectedAssetPostOfficeFilter] = useState<number | undefined>(
    !isAdmin && !isInventoryManager && userWarehouseId ? userWarehouseId : undefined
  );
  const [assetKeyword, setAssetKeyword] = useState<string>('');
  const [keyword, setKeyword] = useState<string>('');

  // Modals
  const [isWarehouseModalOpen, setIsWarehouseModalOpen] = useState(false);
  const [editingWarehouse, setEditingWarehouse] = useState<SupplyWarehouse | null>(null);
  const [warehouseForm] = Form.useForm();

  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<SupplyItem | null>(null);
  const [itemForm] = Form.useForm();

  const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);
  const [ticketForm] = Form.useForm();
  const [ticketTypeVal, setTicketTypeVal] = useState<string>('IMPORT');

  const [isEditTicketModalOpen, setIsEditTicketModalOpen] = useState(false);
  const [editingTicket, setEditingTicket] = useState<SupplyTicket | null>(null);
  const [editTicketForm] = Form.useForm();

  const [isRecallModalOpen, setIsRecallModalOpen] = useState(false);
  const [recallForm] = Form.useForm();

  const [isResolveRecallModalOpen, setIsResolveRecallModalOpen] = useState(false);
  const [resolvingRecall, setResolvingRecall] = useState<EquipmentRecallTicket | null>(null);
  const [resolveForm] = Form.useForm();

  const [isScrapSaleModalOpen, setIsScrapSaleModalOpen] = useState(false);
  const [scrapSaleForm] = Form.useForm();

  // Workflow scrap sale modals
  const [rejectScrapModalOpen, setRejectScrapModalOpen] = useState(false);
  const [selectedScrapForReject, setSelectedScrapForReject] = useState<ScrapSale | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [transferMoneyModalOpen, setTransferMoneyModalOpen] = useState(false);
  const [selectedScrapForTransfer, setSelectedScrapForTransfer] = useState<ScrapSale | null>(null);
  const [transferNotes, setTransferNotes] = useState('');

  const [confirmPaymentModalOpen, setConfirmPaymentModalOpen] = useState(false);
  const [selectedScrapForPayment, setSelectedScrapForPayment] = useState<ScrapSale | null>(null);
  const [confirmPaymentMethod, setConfirmPaymentMethod] = useState<'CASH' | 'BANK_TRANSFER'>('CASH');
  const [confirmPaymentNotes, setConfirmPaymentNotes] = useState('');

  const [selectedTicketDetail, setSelectedTicketDetail] = useState<SupplyTicket | null>(null);
  const [isTicketDetailOpen, setIsTicketDetailOpen] = useState(false);

  // ================= LOAD DATA =================

  const loadAllData = async () => {
    try {
      setLoading(true);
      const results = await Promise.allSettled([
        supplyApi.getDashboardStats(),
        supplyApi.getWarehouses(),
        supplyApi.getItems(),
        supplyApi.getInventories({
          warehouseId: selectedWarehouseFilter,
          category: selectedCategoryFilter !== 'ALL' ? selectedCategoryFilter : undefined
        }),
        supplyApi.getTickets({
          ticketType: selectedTicketTypeFilter !== 'ALL' ? selectedTicketTypeFilter : undefined,
          warehouseId: selectedWarehouseFilter
        }),
        supplyApi.getRecalls({
          status: selectedRecallStatusFilter !== 'ALL' ? selectedRecallStatusFilter : undefined,
          postOfficeId: !isAdmin && !isInventoryManager && userWarehouseId ? userWarehouseId : undefined
        }),
        locationApi.getWarehouses(),
        supplyApi.getDamagedInventories({}),
        supplyApi.getScrapSales({ warehouseId: selectedWarehouseFilter }),
        supplyApi.getPostOfficeAssets({
          postOfficeId: !isAdmin && !isInventoryManager && userWarehouseId ? userWarehouseId : selectedAssetPostOfficeFilter
        })
      ]);

      const [statsRes, whRes, itemsRes, invRes, ticketsRes, recallsRes, poList, damagedRes, scrapRes, poAssetsRes] = results;

      if (statsRes.status === 'fulfilled' && (statsRes.value as any)?.success) setStats((statsRes.value as any).data);
      if (whRes.status === 'fulfilled' && (whRes.value as any)?.success) setWarehouses((whRes.value as any).data);
      if (itemsRes.status === 'fulfilled' && (itemsRes.value as any)?.success) setItems((itemsRes.value as any).data);
      if (invRes.status === 'fulfilled' && (invRes.value as any)?.success) setInventories((invRes.value as any).data);
      if (ticketsRes.status === 'fulfilled' && (ticketsRes.value as any)?.success) setTickets((ticketsRes.value as any).data);
      if (recallsRes.status === 'fulfilled' && (recallsRes.value as any)?.success) setRecalls((recallsRes.value as any).data);
      if (poList.status === 'fulfilled' && Array.isArray((poList.value as any))) setPostOffices(poList.value as any);
      if (damagedRes.status === 'fulfilled' && (damagedRes.value as any)?.success) {
        const allDamaged = (damagedRes.value as any).data || [];
        setAllDamagedInventories(allDamaged);
        setDamagedInventories(
          selectedWarehouseFilter
            ? allDamaged.filter((d: SupplyInventoryDetail) => d.warehouseId === selectedWarehouseFilter)
            : allDamaged
        );
      }
      if (scrapRes.status === 'fulfilled' && (scrapRes.value as any)?.success) setScrapSales((scrapRes.value as any).data);
      if (poAssetsRes.status === 'fulfilled' && (poAssetsRes.value as any)?.success) setPostOfficeAssets((poAssetsRes.value as any).data || []);
    } catch (err: any) {
      console.error('Lỗi khi tải dữ liệu vật tư:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, [selectedWarehouseFilter, selectedCategoryFilter, selectedTicketTypeFilter, selectedRecallStatusFilter, selectedAssetPostOfficeFilter]);

  // ================= KHO VẬT TƯ =================

  const handleOpenCreateWarehouse = () => {
    setEditingWarehouse(null);
    warehouseForm.resetFields();
    warehouseForm.setFieldsValue({
      status: 'ACTIVE',
      code: `KVT_${Date.now().toString().slice(-4)}`,
      managerName: user?.fullName || 'Quản lý kho'
    });
    setIsWarehouseModalOpen(true);
  };

  const handleOpenEditWarehouse = (record: SupplyWarehouse) => {
    setEditingWarehouse(record);
    warehouseForm.setFieldsValue({
      code: record.code,
      name: record.name,
      address: record.address,
      googleMapsUrl: record.googleMapsUrl,
      latitude: record.latitude,
      longitude: record.longitude,
      managerName: record.managerName,
      managerPhone: record.managerPhone,
      status: record.status,
      notes: record.notes
    });
    setIsWarehouseModalOpen(true);
  };

  const handleSaveWarehouse = async (values: any) => {
    try {
      if (editingWarehouse) {
        await supplyApi.updateWarehouse(editingWarehouse.id, values);
        message.success('Cập nhật kho vật tư thành công!');
      } else {
        await supplyApi.createWarehouse(values);
        message.success('Tạo mới kho vật tư thành công!');
      }
      setIsWarehouseModalOpen(false);
      loadAllData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Thao tác không thành công');
    }
  };

  const handleDeleteWarehouse = async (id: number) => {
    try {
      await supplyApi.deleteWarehouse(id);
      message.success('Đã xóa kho vật tư!');
      loadAllData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể xóa kho vật tư');
    }
  };

  // ================= DANH MỤC VẬT TƯ =================

  const handleOpenCreateItem = () => {
    setEditingItem(null);
    itemForm.resetFields();
    itemForm.setFieldsValue({
      category: 'THIET_BI_MAY_MOC',
      unit: 'Chiếc',
      minStockAlert: 5,
      isActive: true,
      itemCode: `VT_${Date.now().toString().slice(-5)}`
    });
    setIsItemModalOpen(true);
  };

  const handleOpenEditItem = (record: SupplyItem) => {
    setEditingItem(record);
    itemForm.setFieldsValue({
      itemCode: record.itemCode,
      itemName: record.itemName,
      category: record.category,
      unit: record.unit,
      specifications: record.specifications,
      standardPrice: record.standardPrice,
      minStockAlert: record.minStockAlert,
      isActive: record.isActive
    });
    setIsItemModalOpen(true);
  };

  const handleSaveItem = async (values: any) => {
    try {
      if (editingItem) {
        await supplyApi.updateItem(editingItem.id, values);
        message.success('Cập nhật danh mục vật tư thành công!');
      } else {
        await supplyApi.createItem(values);
        message.success('Tạo danh mục vật tư mới thành công!');
      }
      setIsItemModalOpen(false);
      loadAllData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Thao tác không thành công');
    }
  };

  // ================= CẢNH BÁO TỒN KHO & EMAIL 6 TIẾNG =================

  const handleTriggerLowStockAlert = async () => {
    setAlertChecking(true);
    try {
      const res = await supplyApi.triggerLowStockAlert();
      message.success(res.message || 'Đã quét tồn kho tất cả các kho và gửi email cảnh báo tới Quản lý kho thành công!');
      loadAllData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi kích hoạt quét cảnh báo tồn kho');
    } finally {
      setAlertChecking(false);
    }
  };

  // ================= PHIẾU XUẤT NHẬP KHO =================

  const handleOpenCreateTicket = () => {
    ticketForm.resetFields();
    setTicketTypeVal('IMPORT');
    ticketForm.setFieldsValue({
      ticketType: 'IMPORT',
      warehouseId: warehouses[0]?.id,
      items: [{ itemId: items[0]?.id, quantity: 10 }]
    });
    setIsTicketModalOpen(true);
  };

  const handleSaveTicket = async (values: any) => {
    try {
      const payload = {
        ...values,
        targetPostOfficeName: values.targetPostOfficeId 
          ? postOffices.find(p => p.id === values.targetPostOfficeId)?.name 
          : undefined
      };
      await supplyApi.createTicket(payload);
      if (values.ticketType === 'EXPORT') {
        message.success('Khởi tạo phiếu xuất kho thành công! Tồn kho chưa bị trừ và sẽ chỉ được trừ khi bưu cục nhận bấm "Đã nhận đủ vật tư".');
      } else {
        message.success('Nhập kho thành công! Số lượng vật tư đã được cộng vào tồn kho.');
      }
      setIsTicketModalOpen(false);
      loadAllData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Tạo phiếu thất bại');
    }
  };

  const handleOpenEditTicket = (record: SupplyTicket) => {
    setEditingTicket(record);
    editTicketForm.resetFields();
    editTicketForm.setFieldsValue({
      targetPostOfficeId: record.targetPostOfficeId,
      reason: record.reason,
      notes: record.notes,
      items: record.items && record.items.length > 0 
        ? record.items.map(it => ({ itemId: it.itemId, quantity: it.quantity, notes: it.notes }))
        : [{ itemId: items[0]?.id, quantity: 1 }]
    });
    setIsEditTicketModalOpen(true);
  };

  const handleSaveEditTicket = async (values: any) => {
    if (!editingTicket) return;
    try {
      const selectedPo = postOffices.find(p => p.id === values.targetPostOfficeId);
      const payload = {
        ...values,
        warehouseId: editingTicket.warehouseId || editingTicket.warehouse?.id,
        targetPostOfficeName: selectedPo ? selectedPo.name : editingTicket.targetPostOfficeName
      };
      await supplyApi.updateTicket(editingTicket.id, payload);
      message.success('Cập nhật thông tin phiếu xuất kho thành công!');
      setIsEditTicketModalOpen(false);
      loadAllData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Cập nhật phiếu xuất thất bại');
    }
  };

  const handleCancelTicket = async (record: SupplyTicket) => {
    try {
      await supplyApi.cancelTicket(record.id, 'Quản lý kho đã hủy phiếu xuất trước khi nhận hàng');
      message.success(`Đã hủy phiếu xuất kho [${record.ticketCode}] thành công. Tồn kho chưa bị trừ.`);
      loadAllData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Hủy phiếu xuất thất bại');
    }
  };

  const handleConfirmReceived = (record: SupplyTicket) => {
    Modal.confirm({
      title: 'Xác nhận đã nhận đủ đồ vật tư / thiết bị?',
      content: (
        <div>
          <p>
            Bạn có chắc chắn đã kiểm đếm và nhận đủ <b>{record.totalQuantity}</b> thiết bị / vật tư từ phiếu xuất mã{' '}
            <span className="font-mono font-bold text-blue-600">{record.ticketCode}</span> không?
          </p>
          <p className="text-xs text-emerald-700 bg-emerald-50 p-2 rounded border border-emerald-200">
            * Sau khi xác nhận, tồn kho tại kho xuất sẽ chính thức bị trừ và phiếu chuyển sang trạng thái Hoàn thành.
          </p>
        </div>
      ),
      okText: 'Xác nhận đã nhận đủ',
      cancelText: 'Hủy bỏ',
      okButtonProps: { className: 'bg-emerald-600 hover:bg-emerald-700 font-bold' },
      onOk: async () => {
        try {
          await supplyApi.confirmReceived(record.id);
          message.success(`🎉 Đã xác nhận nhận đủ vật tư cho phiếu [${record.ticketCode}] thành công! Tồn kho đã được trừ tương ứng.`);
          loadAllData();
        } catch (err: any) {
          message.error(err.response?.data?.message || 'Không thể xác nhận nhận đồ');
        }
      }
    });
  };

  // ================= PHIẾU THU HỒI ĐỒ HỎNG =================

  const handleOpenCreateRecall = () => {
    recallForm.resetFields();
    recallForm.setFieldsValue({
      postOfficeId: userWarehouseId || postOffices[0]?.id,
      postOfficeName: userPostOfficeName || undefined,
      targetWarehouseId: warehouses[0]?.id,
      requesterPhone: user?.phoneNumber || '',
      items: [{ supplyItemId: items[0]?.id, quantity: 1, damageDescription: '' }]
    });
    setIsRecallModalOpen(true);
  };

  const handleSaveRecall = async (values: any) => {
    try {
      const selectedPo = postOffices.find(p => p.id === values.postOfficeId);
      const payload = {
        ...values,
        postOfficeName: selectedPo ? selectedPo.name : userPostOfficeName
      };
      const res = await supplyApi.createRecall(payload);
      message.success(`Đã viết phiếu thu hồi [${res.data.ticketCode}] thành công! Trạng thái: Chờ thu hồi.`);
      setIsRecallModalOpen(false);
      loadAllData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Tạo phiếu thu hồi thất bại');
    }
  };

  const handleOpenResolveRecall = (record: EquipmentRecallTicket) => {
    setResolvingRecall(record);
    resolveForm.resetFields();
    resolveForm.setFieldsValue({
      targetWarehouseId: record.targetWarehouseId || warehouses[0]?.id,
      resolutionNotes: 'Đã cử nhân sự tiếp nhận thu hồi đồ hỏng về kho tổng để bảo dưỡng/bán phế liệu.'
    });
    setIsResolveRecallModalOpen(true);
  };

  const handleSaveResolveRecall = async (values: any) => {
    if (!resolvingRecall) return;
    try {
      await supplyApi.resolveRecall(resolvingRecall.id, values);
      message.success(`Phiếu thu hồi [${resolvingRecall.ticketCode}] đã được chuyển sang trạng thái: ĐÃ THU HỒI! Số lượng vật tư hỏng đã được cộng dồn vào kho.`);
      setIsResolveRecallModalOpen(false);
      loadAllData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Xử lý thu hồi thất bại');
    }
  };

  // ================= XUẤT BÁN PHẾ LIỆU & QUY TRÌNH DUYỆT / THU TIỀN =================

  const handleOpenCreateScrapSale = () => {
    scrapSaleForm.resetFields();
    // Ưu tiên chọn kho có vật tư hỏng thực tế
    const whWithDamaged = warehouses.find(w => allDamagedInventories.some(d => d.warehouseId === w.id && (d.damagedQuantity || 0) > 0));
    const defaultWhId = selectedWarehouseFilter || whWithDamaged?.id || warehouses[0]?.id;
    const available = allDamagedInventories.filter(d => (!defaultWhId || d.warehouseId === defaultWhId) && (d.damagedQuantity || 0) > 0);
    scrapSaleForm.setFieldsValue({
      warehouseId: defaultWhId,
      items: available.length > 0
        ? [{ supplyItemId: available[0].itemId, quantity: Math.min(1, available[0].damagedQuantity || 1), unitPrice: 50000, notes: '' }]
        : []
    });
    setIsScrapSaleModalOpen(true);
  };

  const handleSaveScrapSale = async (values: any) => {
    try {
      if (!values.items || values.items.length === 0) {
        message.error('Vui lòng chọn ít nhất 1 loại vật tư hỏng cần thanh lý xuất bán!');
        return;
      }
      const itemIds = values.items.map((it: any) => it.supplyItemId);
      if (new Set(itemIds).size !== itemIds.length) {
        message.error('Không được chọn trùng lặp cùng 1 loại vật tư trong phiếu xuất bán!');
        return;
      }
      await supplyApi.createScrapSale(values);
      message.success('Tạo phiếu xuất bán phế liệu thành công! Trạng thái: Chờ Kế Toán duyệt bán.');
      setIsScrapSaleModalOpen(false);
      loadAllData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Tạo phiếu xuất bán phế liệu thất bại');
    }
  };

  const handleApproveScrapSale = (record: ScrapSale) => {
    Modal.confirm({
      title: 'Phê duyệt phiếu xuất bán phế liệu?',
      icon: <CheckCircle2 className="text-emerald-500" />,
      content: (
        <div className="space-y-2">
          <p>
            Bạn có chắc chắn muốn phê duyệt phiếu xuất bán phế liệu{' '}
            <span className="font-mono font-bold text-amber-800">{record.saleCode}</span>?
          </p>
          <div className="bg-amber-50 p-3 rounded-lg border border-amber-200 text-xs text-amber-900 space-y-1">
            <div>• Kho xuất: <b>{record.warehouseName}</b></div>
            <div>• Bên thu mua: <b>{record.buyerName}</b> ({record.buyerPhone || 'Không có SĐT'})</div>
            <div>• Tổng tiền thu về dự kiến: <b className="text-emerald-700">+{Number(record.totalAmount || 0).toLocaleString('vi-VN')} đ</b></div>
            <div className="text-red-600 font-medium pt-1">
              * Sau khi duyệt, kho sẽ được phép bàn giao cho bên thu mua và hệ thống sẽ chính thức trừ số lượng vật tư hỏng tương ứng trong kho.
            </div>
          </div>
        </div>
      ),
      okText: 'Xác nhận duyệt bán',
      cancelText: 'Hủy',
      okButtonProps: { className: 'bg-emerald-600 hover:bg-emerald-700 font-bold' },
      onOk: async () => {
        try {
          await supplyApi.approveScrapSale(record.id);
          message.success(`🎉 Phê duyệt phiếu xuất bán [${record.saleCode}] thành công! Tồn kho vật tư hỏng đã được trừ.`);
          loadAllData();
        } catch (err: any) {
          message.error(err.response?.data?.message || 'Không thể duyệt phiếu');
        }
      }
    });
  };

  const handleOpenRejectModal = (record: ScrapSale) => {
    setSelectedScrapForReject(record);
    setRejectReason('');
    setRejectScrapModalOpen(true);
  };

  const handleConfirmRejectScrap = async () => {
    if (!selectedScrapForReject) return;
    if (!rejectReason.trim()) {
      message.error('Vui lòng nhập lý do từ chối!');
      return;
    }
    try {
      await supplyApi.rejectScrapSale(selectedScrapForReject.id, { reason: rejectReason });
      message.success(`Đã từ chối phiếu xuất bán [${selectedScrapForReject.saleCode}] thành công.`);
      setRejectScrapModalOpen(false);
      setSelectedScrapForReject(null);
      setRejectReason('');
      loadAllData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể từ chối phiếu');
    }
  };

  const handleOpenTransferModal = (record: ScrapSale) => {
    setSelectedScrapForTransfer(record);
    setTransferNotes('Đã thu tiền từ bên thu mua và nộp/chuyển khoản cho Kế toán');
    setTransferMoneyModalOpen(true);
  };

  const handleConfirmTransferMoney = async () => {
    if (!selectedScrapForTransfer) return;
    try {
      await supplyApi.transferScrapSaleMoney(selectedScrapForTransfer.id, { notes: transferNotes });
      message.success(`Đã chuyển tiền bán phế liệu [${selectedScrapForTransfer.saleCode}] cho Kế toán! Chờ kế toán kiểm đếm và xác nhận.`);
      setTransferMoneyModalOpen(false);
      setSelectedScrapForTransfer(null);
      setTransferNotes('');
      loadAllData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Thao tác bàn giao tiền thất bại');
    }
  };

  const handleOpenConfirmPaymentModal = (record: ScrapSale) => {
    setSelectedScrapForPayment(record);
    setConfirmPaymentMethod('CASH');
    setConfirmPaymentNotes('Đã nhận đủ tiền bán phế liệu từ quản lý kho.');
    setConfirmPaymentModalOpen(true);
  };

  const handleConfirmPayment = async () => {
    if (!selectedScrapForPayment) return;
    try {
      const res = await supplyApi.confirmScrapSalePayment(selectedScrapForPayment.id, {
        notes: confirmPaymentNotes,
        paymentMethod: confirmPaymentMethod
      });
      const voucherCode = (res.data as any)?.receiptVoucherCode || '';
      message.success(
        `🎉 Kế toán đã xác nhận nhận đủ tiền ${Number(selectedScrapForPayment.totalAmount || 0).toLocaleString('vi-VN')} đ! Tự động tạo Phiếu Thu ${voucherCode ? `[${voucherCode}]` : ''} và khóa phiếu bán.`
      );
      setConfirmPaymentModalOpen(false);
      setSelectedScrapForPayment(null);
      setConfirmPaymentNotes('');
      loadAllData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Xác nhận nhận tiền thất bại');
    }
  };

  // ================= RENDER HELPERS =================

  const renderCategoryTag = (cat: string) => {
    switch (cat) {
      case 'THIET_BI_MAY_MOC':
        return <Tag color="blue" className="font-semibold">🖥️ Thiết bị máy móc</Tag>;
      case 'DUNG_CU_KHO':
        return <Tag color="orange" className="font-semibold">🚜 Dụng cụ kho</Tag>;
      case 'VAT_TU_DONG_GOI':
        return <Tag color="green" className="font-semibold">📦 Vật tư đóng gói</Tag>;
      case 'DONG_PHUC':
        return <Tag color="purple" className="font-semibold">👔 Đồng phục & bảo hộ</Tag>;
      default:
        return <Tag>{cat}</Tag>;
    }
  };

  // ================= COLUMNS =================

  const warehouseColumns = [
    {
      title: 'Mã & Tên Kho Vật Tư',
      key: 'name',
      render: (_: any, r: SupplyWarehouse) => (
        <div>
          <div className="font-bold text-gray-900 flex items-center gap-1.5">
            <Building2 size={16} className="text-purple-600" />
            {r.name}
          </div>
          <div className="text-xs font-mono font-semibold text-purple-700">{r.code}</div>
          {r.notes && <div className="text-xs text-gray-400 mt-0.5">{r.notes}</div>}
        </div>
      )
    },
    {
      title: 'Địa chỉ & Vị trí Google Maps',
      key: 'address',
      render: (_: any, r: SupplyWarehouse) => (
        <div className="text-xs space-y-1">
          <div className="text-gray-700 flex items-center">
            <MapPin size={13} className="mr-1 text-red-500 shrink-0" />
            <span>{r.address}</span>
          </div>
          {r.googleMapsUrl && (
            <a
              href={r.googleMapsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center text-blue-600 hover:text-blue-800 font-semibold"
            >
              <ExternalLink size={12} className="mr-1" /> Mở trên Google Maps
            </a>
          )}
        </div>
      )
    },
    {
      title: 'Người quản lý kho',
      key: 'manager',
      render: (_: any, r: SupplyWarehouse) => (
        <div className="text-sm">
          <div className="font-medium text-gray-800">{r.managerName || 'Chưa gán'}</div>
          <div className="text-xs text-gray-500">{r.managerPhone || 'N/A'}</div>
        </div>
      )
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      render: (st: string) => (
        <Tag color={st === 'ACTIVE' ? 'success' : 'warning'}>
          {st === 'ACTIVE' ? 'Đang hoạt động' : 'Tạm ngưng / Bảo dưỡng'}
        </Tag>
      )
    },
    {
      title: 'Thao tác',
      key: 'actions',
      render: (_: any, r: SupplyWarehouse) => (
        <Space>
          {isAdmin && (
            <>
              <Button
                type="text"
                size="small"
                icon={<Edit2 size={14} />}
                onClick={() => handleOpenEditWarehouse(r)}
                className="text-blue-600"
              />
              <Popconfirm
                title="Xóa kho vật tư?"
                description="Chỉ được xóa khi tồn kho của kho này bằng 0."
                onConfirm={() => handleDeleteWarehouse(r.id)}
              >
                <Button type="text" size="small" icon={<Trash2 size={14} />} danger />
              </Popconfirm>
            </>
          )}
        </Space>
      )
    }
  ];

  const itemColumns = [
    {
      title: 'Mã & Tên Vật Tư Thiết Bị',
      key: 'item',
      render: (_: any, r: SupplyItem) => (
        <div>
          <div className="font-bold text-gray-900">{r.itemName}</div>
          <div className="text-xs font-mono font-semibold text-blue-600">{r.itemCode}</div>
          {r.specifications && <div className="text-xs text-gray-400 mt-0.5">{r.specifications}</div>}
        </div>
      )
    },
    {
      title: 'Phân loại',
      dataIndex: 'category',
      key: 'category',
      render: (cat: string) => renderCategoryTag(cat)
    },
    {
      title: 'Đơn vị tính',
      dataIndex: 'unit',
      key: 'unit',
      render: (u: string) => <Tag color="geekblue">{u}</Tag>
    },
    {
      title: 'Đơn giá chuẩn',
      dataIndex: 'standardPrice',
      key: 'standardPrice',
      render: (p: number) => (
        <span className="font-semibold text-gray-800">
          {p ? Number(p).toLocaleString('vi-VN') + ' đ' : '0 đ'}
        </span>
      )
    },
    {
      title: 'Mức tồn tối thiểu',
      dataIndex: 'minStockAlert',
      key: 'minStockAlert',
      render: (min: number) => <span className="text-xs text-amber-700 font-bold">{min} (Cảnh báo)</span>
    },
    {
      title: 'Thao tác',
      key: 'actions',
      render: (_: any, r: SupplyItem) => (
        isInventoryManager && (
          <Button
            type="link"
            size="small"
            icon={<Edit2 size={14} />}
            onClick={() => handleOpenEditItem(r)}
          >
            Sửa
          </Button>
        )
      )
    }
  ];

  const inventoryColumns = [
    {
      title: 'Vật tư / Trang thiết bị',
      key: 'item',
      render: (_: any, r: SupplyInventoryDetail) => (
        <div>
          <div className="font-bold text-gray-900">{r.itemName}</div>
          <div className="text-xs font-mono text-gray-500">{r.itemCode}</div>
        </div>
      )
    },
    {
      title: 'Kho Lưu Trữ',
      key: 'warehouse',
      render: (_: any, r: SupplyInventoryDetail) => (
        <span className="font-medium text-gray-700">{r.warehouseName || 'Kho Tổng'}</span>
      )
    },
    {
      title: 'Phân loại',
      dataIndex: 'category',
      key: 'category',
      render: (cat: string) => renderCategoryTag(cat || '')
    },
    {
      title: 'Số lượng Sẵn Sàng',
      key: 'quantity',
      render: (_: any, r: SupplyInventoryDetail) => (
        <div className="flex items-center gap-2">
          <span className={`text-base font-black ${r.isLowStock ? 'text-red-600' : 'text-green-700'}`}>
            {r.quantity} {r.unit}
          </span>
          {r.isLowStock && (
            <Tag color="error" className="text-[11px] font-bold">
              ⚠️ Sắp hết (Tồn &le; {r.minStockAlert})
            </Tag>
          )}
        </div>
      )
    },
    {
      title: 'Thiết bị hỏng/thu hồi',
      dataIndex: 'damagedQuantity',
      key: 'damagedQuantity',
      render: (dq: number, r: SupplyInventoryDetail) => (
        <span className={`font-semibold ${dq > 0 ? 'text-amber-600' : 'text-gray-400'}`}>
          {dq || 0} {r.unit}
        </span>
      )
    }
  ];

  const ticketColumns = [
    {
      title: 'Mã Phiếu',
      key: 'ticketCode',
      render: (_: any, r: SupplyTicket) => (
        <div>
          <div className="font-mono font-bold text-blue-700">{r.ticketCode}</div>
          <div className="text-xs text-gray-400">
            {r.createdAt ? new Date(r.createdAt).toLocaleString('vi-VN') : ''}
          </div>
        </div>
      )
    },
    {
      title: 'Loại Phiếu',
      dataIndex: 'ticketType',
      key: 'ticketType',
      render: (tp: string) => (
        tp === 'IMPORT' ? (
          <Tag color="green" className="font-bold flex items-center gap-1 w-max">
            <ArrowDownLeft size={13} /> Nhập kho NCC
          </Tag>
        ) : (
          <Tag color="orange" className="font-bold flex items-center gap-1 w-max">
            <ArrowUpRight size={13} /> Xuất cấp phát Bưu cục
          </Tag>
        )
      )
    },
    {
      title: 'Kho Vật Tư',
      key: 'wh',
      render: (_: any, r: SupplyTicket) => r.warehouseName || r.warehouse?.name || 'Kho Tổng'
    },
    {
      title: 'Đối tác / Bưu cục nhận',
      key: 'target',
      render: (_: any, r: SupplyTicket) => (
        r.ticketType === 'EXPORT' ? (
          <span className="font-semibold text-purple-700">🏢 {r.targetPostOfficeName || `Bưu cục #${r.targetPostOfficeId}`}</span>
        ) : (
          <span className="text-gray-700">🏭 {r.partnerOrSupplier || 'Nhà cung cấp'}</span>
        )
      )
    },
    {
      title: 'Tổng số lượng',
      dataIndex: 'totalQuantity',
      key: 'totalQuantity',
      render: (tq: number) => <span className="font-bold text-gray-900">{tq} cái/bộ</span>
    },
    {
      title: 'Trạng thái',
      key: 'status',
      render: (_: any, r: SupplyTicket) => {
        if (r.status === 'CHO_XAC_NHAN') {
          return (
            <Tag color="orange" className="font-semibold flex items-center gap-1 w-max">
              <Clock size={12} /> Chờ bưu cục nhận đủ
            </Tag>
          );
        }
        if (r.status === 'CANCELLED') {
          return (
            <Tag color="red" className="font-semibold flex items-center gap-1 w-max">
              <XCircle size={12} /> Đã hủy phiếu
            </Tag>
          );
        }
        return (
          <Tag color="green" className="font-semibold flex items-center gap-1 w-max">
            <CheckCircle2 size={12} /> Đã nhận đủ / Hoàn tất
          </Tag>
        );
      }
    },
    {
      title: 'Người lập & nhận',
      key: 'creatorAndReceiver',
      render: (_: any, r: SupplyTicket) => (
        <div className="text-xs space-y-0.5">
          <div className="text-gray-600">Lập: <span className="font-medium text-gray-800">{r.creatorName || 'Quản lý kho'}</span></div>
          {r.receivedByName && (
            <div className="text-emerald-700 font-medium">Nhận: {r.receivedByName}</div>
          )}
        </div>
      )
    },
    {
      title: 'Thao tác',
      key: 'actions',
      render: (_: any, r: SupplyTicket) => (
        <Space size="small">
          {r.ticketType === 'EXPORT' && r.status === 'CHO_XAC_NHAN' && (
            <Button
              type="primary"
              size="small"
              className="bg-emerald-600 hover:bg-emerald-700 font-bold"
              onClick={() => handleConfirmReceived(r)}
            >
              Xác nhận nhận đủ
            </Button>
          )}

          {r.ticketType === 'EXPORT' && r.status === 'CHO_XAC_NHAN' && isInventoryManager && (
            <>
              <Button
                type="default"
                size="small"
                icon={<Edit size={12} />}
                className="text-blue-600 border-blue-300 font-semibold text-xs"
                onClick={() => handleOpenEditTicket(r)}
              >
                Sửa phiếu
              </Button>
              <Popconfirm
                title="Hủy phiếu xuất kho này?"
                description="Tồn kho chưa bị trừ sẽ được an toàn. Bạn có chắc chắn muốn hủy phiếu?"
                onConfirm={() => handleCancelTicket(r)}
                okText="Hủy phiếu"
                cancelText="Quay lại"
                okButtonProps={{ danger: true }}
              >
                <Button
                  type="text"
                  danger
                  size="small"
                  icon={<XCircle size={12} />}
                  className="font-semibold text-xs"
                >
                  Hủy phiếu
                </Button>
              </Popconfirm>
            </>
          )}

          <Button
            type="link"
            size="small"
            onClick={() => {
              setSelectedTicketDetail(r);
              setIsTicketDetailOpen(true);
            }}
          >
            Chi tiết
          </Button>
        </Space>
      )
    }
  ];

  const recallColumns = [
    {
      title: 'Mã Phiếu',
      key: 'ticketCode',
      render: (_: any, r: EquipmentRecallTicket) => (
        <div>
          <div className="font-mono font-bold text-red-600">{r.ticketCode}</div>
          <div className="text-xs text-gray-400">
            {r.createdAt ? new Date(r.createdAt).toLocaleString('vi-VN') : ''}
          </div>
        </div>
      )
    },
    {
      title: 'Bưu cục báo hỏng',
      key: 'po',
      render: (_: any, r: EquipmentRecallTicket) => (
        <div className="font-semibold text-gray-800 flex items-center gap-1">
          <Building2 size={13} className="text-blue-500" />
          {r.postOfficeName}
        </div>
      )
    },
    {
      title: 'Đồ dùng / Máy móc hỏng',
      key: 'equipment',
      render: (_: any, r: EquipmentRecallTicket) => (
        <div>
          {r.items && r.items.length > 0 ? (
            <div className="space-y-1.5">
              {r.items.map((it, idx) => (
                <div key={idx} className="bg-amber-50/70 p-1.5 rounded border border-amber-200 text-xs">
                  <div className="font-bold text-gray-900 flex items-center justify-between">
                    <span>{it.itemName || `Vật tư #${it.supplyItemId}`}</span>
                    <span className="font-bold text-red-600 font-mono">{it.quantity} {it.unit || 'cái'}</span>
                  </div>
                  {it.serialNumber && <div className="text-[11px] text-gray-500 font-mono">Seri: {it.serialNumber}</div>}
                  {it.damageDescription && <div className="text-[11px] text-red-700 italic">Mô tả: {it.damageDescription}</div>}
                </div>
              ))}
            </div>
          ) : (
            <div>
              <div className="font-bold text-gray-900">{r.equipmentName}</div>
              {r.serialNumber && (
                <div className="text-xs text-gray-500 font-mono">Seri: {r.serialNumber}</div>
              )}
              <div className="text-xs text-red-700 bg-red-50 p-1.5 rounded mt-1 border border-red-100">
                <span className="font-semibold">Tình trạng:</span> {r.damageDescription}
              </div>
            </div>
          )}
        </div>
      )
    },
    {
      title: 'Số lượng',
      dataIndex: 'quantity',
      key: 'quantity',
      render: (q: number) => <span className="font-black text-gray-800">{q} chiếc</span>
    },
    {
      title: 'Trạng thái thu hồi',
      dataIndex: 'status',
      key: 'status',
      render: (st: string) => (
        st === 'CHO_THU_HOI' ? (
          <Tag color="warning" className="font-bold flex items-center gap-1 text-xs py-0.5 px-2">
            <Clock size={13} /> Chờ thu hồi
          </Tag>
        ) : (
          <Tag color="success" className="font-bold flex items-center gap-1 text-xs py-0.5 px-2">
            <CheckCircle2 size={13} /> Đã thu hồi
          </Tag>
        )
      )
    },
    {
      title: 'Xử lý thu hồi',
      key: 'resolution',
      render: (_: any, r: EquipmentRecallTicket) => (
        r.status === 'DA_THU_HOI' ? (
          <div className="text-xs text-gray-600">
            <div><span className="font-semibold">Người thu hồi:</span> {r.resolvedByName || 'Quản lý kho'}</div>
            {r.resolvedAt && <div>{new Date(r.resolvedAt).toLocaleString('vi-VN')}</div>}
            {r.resolutionNotes && (
              <div className="text-green-700 italic mt-0.5">&ldquo;{r.resolutionNotes}&rdquo;</div>
            )}
          </div>
        ) : (
          isInventoryManager ? (
            <Button
              type="primary"
              size="small"
              onClick={() => handleOpenResolveRecall(r)}
              className="bg-green-600 hover:bg-green-700 font-semibold text-xs rounded-lg"
            >
              Xác nhận đã thu hồi
            </Button>
          ) : (
            <span className="text-xs text-amber-600 italic">Đang chờ quản lý kho thu hồi</span>
          )
        )
      )
    }
  ];

  const damagedColumns = [
    {
      title: 'Vật tư / Thiết bị hỏng',
      key: 'item',
      render: (_: any, r: SupplyInventoryDetail) => (
        <div>
          <div className="font-bold text-gray-900">{r.itemName}</div>
          <div className="text-xs font-mono text-gray-500">{r.itemCode}</div>
        </div>
      )
    },
    {
      title: 'Kho lưu trữ',
      dataIndex: 'warehouseName',
      key: 'warehouseName',
      render: (wh: string) => <span className="font-medium text-gray-700">{wh || 'Kho Tổng'}</span>
    },
    {
      title: 'Phân loại',
      dataIndex: 'category',
      key: 'category',
      render: (cat: string) => renderCategoryTag(cat || '')
    },
    {
      title: 'Số lượng hỏng tồn kho',
      dataIndex: 'damagedQuantity',
      key: 'damagedQuantity',
      render: (dq: number, r: SupplyInventoryDetail) => (
        <span className="text-base font-black text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
          {dq || 0} {r.unit}
        </span>
      )
    },
    {
      title: 'Đơn giá định mức tham chiếu',
      dataIndex: 'standardPrice',
      key: 'standardPrice',
      render: (p: number) => (
        <span className="text-gray-600 font-semibold">
          {p ? Number(p).toLocaleString('vi-VN') + ' đ' : '—'}
        </span>
      )
    },
    {
      title: 'Thao tác',
      key: 'actions',
      render: (_: any, r: SupplyInventoryDetail) => (
        isInventoryManager && (r.damagedQuantity || 0) > 0 ? (
          <Button
            type="primary"
            size="small"
            className="bg-amber-600 hover:bg-amber-700 font-semibold text-xs rounded-lg"
            onClick={() => {
              scrapSaleForm.resetFields();
              scrapSaleForm.setFieldsValue({
                warehouseId: r.warehouseId,
                items: [{ supplyItemId: r.itemId, quantity: r.damagedQuantity, unitPrice: 50000 }]
              });
              setIsScrapSaleModalOpen(true);
            }}
          >
            Xuất bán phế liệu
          </Button>
        ) : null
      )
    }
  ];

  const scrapSaleColumns = [
    {
      title: 'Mã Phiếu Bán',
      key: 'saleCode',
      render: (_: any, r: ScrapSale) => (
        <div>
          <div className="font-mono font-bold text-amber-800">{r.saleCode}</div>
          <div className="text-xs text-gray-400">
            {r.createdAt ? new Date(r.createdAt).toLocaleString('vi-VN') : ''}
          </div>
          <div className="text-[11px] text-gray-500 mt-0.5">
            Lập bởi: <span className="font-medium text-gray-700">{r.creatorName || 'Quản lý kho'}</span>
          </div>
        </div>
      )
    },
    {
      title: 'Kho xuất bán',
      key: 'warehouse',
      render: (_: any, r: ScrapSale) => (
        <span className="font-medium text-gray-800">{r.warehouseName || 'Kho Tổng'}</span>
      )
    },
    {
      title: 'Bên thu mua phế liệu',
      key: 'buyer',
      render: (_: any, r: ScrapSale) => (
        <div>
          <div className="font-semibold text-gray-800">{r.buyerName || 'Đơn vị thu mua phế liệu'}</div>
          {r.buyerPhone && <div className="text-xs text-gray-500">{r.buyerPhone}</div>}
          {r.notes && <div className="text-xs text-gray-400 italic mt-0.5">{r.notes}</div>}
        </div>
      )
    },
    {
      title: 'Chi tiết vật tư thanh lý',
      key: 'items',
      render: (_: any, r: ScrapSale) => (
        <div className="space-y-1">
          {r.items?.map((it, idx) => (
            <div key={idx} className="text-xs flex items-center gap-1.5">
              <span className="font-medium text-gray-800">• {it.itemName || `Vật tư #${it.supplyItemId}`}:</span>
              <span className="font-bold text-amber-700">{it.quantity} cái</span>
              <span className="text-gray-500">x {Number(it.unitPrice || 0).toLocaleString('vi-VN')} đ =</span>
              <span className="font-bold text-green-700">{Number(it.totalPrice || 0).toLocaleString('vi-VN')} đ</span>
            </div>
          ))}
        </div>
      )
    },
    {
      title: 'Tổng tiền thu về',
      dataIndex: 'totalAmount',
      key: 'totalAmount',
      render: (amt: number) => (
        <span className="text-base font-black text-emerald-700">
          +{Number(amt || 0).toLocaleString('vi-VN')} đ
        </span>
      )
    },
    {
      title: 'Trạng thái & Tiến trình',
      key: 'status',
      render: (_: any, r: ScrapSale) => {
        const status = r.status || 'CHO_DUYET';
        switch (status) {
          case 'CHO_DUYET':
            return (
              <div>
                <Tag color="orange" className="font-bold">⏳ Chờ Kế Toán Duyệt</Tag>
                <div className="text-[11px] text-amber-700 mt-1">Chờ KT duyệt mới được xuất bán</div>
              </div>
            );
          case 'DA_DUYET':
            return (
              <div>
                <Tag color="blue" className="font-bold">✅ Kế Toán Đã Duyệt</Tag>
                <div className="text-[11px] text-blue-700 mt-0.5">KT: {r.approvedByUserName || 'Kế toán'}</div>
                <div className="text-[10px] text-gray-400">{r.approvedAt ? new Date(r.approvedAt).toLocaleString('vi-VN') : ''}</div>
                <div className="text-[11px] text-amber-700 font-semibold mt-1">👉 Chờ kho bán & giao tiền</div>
              </div>
            );
          case 'CHO_XAC_NHAN_TIEN':
            return (
              <div>
                <Tag color="purple" className="font-bold">💵 Đã Bàn Giao Tiền Cho KT</Tag>
                <div className="text-[11px] text-purple-700 mt-0.5">
                  Lúc: {r.moneyTransferredAt ? new Date(r.moneyTransferredAt).toLocaleString('vi-VN') : ''}
                </div>
                {r.moneyTransferNotes && (
                  <div className="text-[11px] text-gray-500 italic mt-0.5">"{r.moneyTransferNotes}"</div>
                )}
                <div className="text-[11px] text-orange-600 font-semibold mt-1">👉 Chờ KT xác nhận nhận tiền</div>
              </div>
            );
          case 'HOAN_THANH':
            return (
              <div className="space-y-1">
                <Tag color="green" className="font-bold">🎉 Đã Hoàn Tất</Tag>
                <div className="text-[11px] text-emerald-800">
                  KT nhận tiền: <b>{r.moneyReceivedByName || 'Kế toán'}</b>
                </div>
                <div className="text-[10px] text-gray-400">
                  {r.moneyReceivedAt ? new Date(r.moneyReceivedAt).toLocaleString('vi-VN') : ''}
                </div>
                {r.receiptVoucherCode && (
                  <div className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                    Phiếu thu: {r.receiptVoucherCode}
                  </div>
                )}
                <div className="flex items-center gap-1 text-[11px] text-gray-500 italic">
                  <Lock size={11} className="text-gray-400" /> Đã khóa cứng, không thể sửa
                </div>
              </div>
            );
          case 'TU_CHOI':
            return (
              <div>
                <Tag color="red" className="font-bold">❌ Kế Toán Từ Chối</Tag>
                {r.rejectionReason && (
                  <div className="text-[11px] text-red-600 mt-1">Lý do: {r.rejectionReason}</div>
                )}
              </div>
            );
          default:
            return <Tag>{status}</Tag>;
        }
      }
    },
    {
      title: 'Thao tác quy trình',
      key: 'actions',
      render: (_: any, r: ScrapSale) => {
        const status = r.status || 'CHO_DUYET';
        if (status === 'HOAN_THANH') {
          return (
            <div className="flex items-center gap-1 text-xs text-gray-500 font-semibold bg-gray-100 px-2.5 py-1 rounded-lg">
              <Lock size={13} className="text-gray-400" />
              <span>Đã khóa</span>
            </div>
          );
        }

        if (status === 'TU_CHOI') {
          return <span className="text-xs text-gray-400 italic">Đã từ chối</span>;
        }

        return (
          <Space direction="vertical" size={4}>
            {/* Bước 1: Kế toán duyệt hoặc từ chối */}
            {status === 'CHO_DUYET' && (
              isAccountant ? (
                <div className="flex flex-col gap-1">
                  <Button
                    type="primary"
                    size="small"
                    className="bg-emerald-600 hover:bg-emerald-700 font-bold text-xs"
                    onClick={() => handleApproveScrapSale(r)}
                  >
                    Duyệt bán
                  </Button>
                  <Button
                    danger
                    size="small"
                    className="text-xs font-medium"
                    onClick={() => handleOpenRejectModal(r)}
                  >
                    Từ chối
                  </Button>
                </div>
              ) : (
                <span className="text-xs text-amber-600 italic">Chờ Kế toán duyệt bán</span>
              )
            )}

            {/* Bước 2: Quản lý kho bàn giao tiền sau khi bán xong */}
            {status === 'DA_DUYET' && (
              <div className="flex flex-col gap-1">
                {isInventoryManager && (
                  <Button
                    type="primary"
                    size="small"
                    className="bg-amber-600 hover:bg-amber-700 font-bold text-xs"
                    onClick={() => handleOpenTransferModal(r)}
                  >
                    Bàn giao tiền cho KT
                  </Button>
                )}
                {isAccountant && (
                  <Button
                    size="small"
                    className="bg-purple-600 text-white hover:bg-purple-700 font-bold text-xs"
                    onClick={() => handleOpenConfirmPaymentModal(r)}
                  >
                    Xác nhận nhận tiền
                  </Button>
                )}
              </div>
            )}

            {/* Bước 3: Kế toán xác nhận nhận đủ tiền */}
            {status === 'CHO_XAC_NHAN_TIEN' && (
              isAccountant ? (
                <Button
                  type="primary"
                  size="small"
                  className="bg-emerald-600 hover:bg-emerald-700 font-bold text-xs"
                  onClick={() => handleOpenConfirmPaymentModal(r)}
                >
                  Xác nhận nhận đủ tiền
                </Button>
              ) : (
                <span className="text-xs text-purple-700 italic font-medium">Đã giao tiền - Chờ KT</span>
              )
            )}
          </Space>
        );
      }
    }
  ];

  const postOfficeAssetColumns = [
    {
      title: 'Kho Hub / Bưu cục quản lý',
      key: 'postOfficeName',
      render: (_: any, r: PostOfficeAsset) => (
        <div>
          <div className="font-bold text-gray-900">{r.postOfficeName}</div>
          <div className="text-xs text-gray-500 font-mono">
            {r.postOfficeCode ? `Mã: ${r.postOfficeCode}` : ''} {r.postOfficeType ? `• [${r.postOfficeType}]` : ''}
          </div>
        </div>
      )
    },
    {
      title: 'Tên vật tư / Trang thiết bị',
      key: 'itemName',
      render: (_: any, r: PostOfficeAsset) => (
        <div>
          <div className="font-semibold text-gray-800">{r.itemName}</div>
          <div className="text-xs text-purple-600 font-mono">Mã VT: {r.itemCode}</div>
        </div>
      )
    },
    {
      title: 'Phân loại',
      dataIndex: 'category',
      key: 'category',
      render: (cat: string) => {
        const catMap: Record<string, { label: string; color: string }> = {
          THIET_BI_MAY_MOC: { label: '🖥️ Thiết bị máy móc', color: 'blue' },
          DUNG_CU_KHO: { label: '🚜 Dụng cụ kho', color: 'orange' },
          VAT_TU_DONG_GOI: { label: '📦 Vật tư đóng gói', color: 'green' },
          DONG_PHUC: { label: '👔 Đồng phục & BH', color: 'purple' }
        };
        const conf = cat ? catMap[cat] : null;
        return conf ? <Tag color={conf.color}>{conf.label}</Tag> : <Tag>{cat || 'Khác'}</Tag>;
      }
    },
    {
      title: 'Đơn vị tính',
      dataIndex: 'unit',
      key: 'unit',
      render: (u: string) => <span className="text-gray-600 font-medium">{u || 'Cái'}</span>
    },
    {
      title: 'Số lượng đang sử dụng',
      dataIndex: 'quantity',
      key: 'quantity',
      render: (q: number, r: PostOfficeAsset) => (
        <span className="text-base font-black text-blue-800 bg-blue-50 px-3 py-1 rounded-xl border border-blue-200">
          {q || 0} {r.unit || 'cái'}
        </span>
      )
    },
    {
      title: 'Ngày nhận cấp phát gần nhất',
      dataIndex: 'lastReceivedAt',
      key: 'lastReceivedAt',
      render: (d: string) => d ? (
        <span className="text-xs text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
          {new Date(d).toLocaleString('vi-VN')}
        </span>
      ) : <span className="text-gray-400 text-xs">—</span>
    },
    {
      title: 'Ngày thu hồi gần nhất',
      dataIndex: 'lastRecalledAt',
      key: 'lastRecalledAt',
      render: (d: string) => d ? (
        <span className="text-xs text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
          {new Date(d).toLocaleString('vi-VN')}
        </span>
      ) : <span className="text-gray-400 text-xs">—</span>
    },
    {
      title: 'Tình trạng / Chế độ',
      key: 'statusBadge',
      render: () => (
        <span className="text-xs text-green-700 font-semibold flex items-center gap-1 bg-green-50 px-2.5 py-1 rounded-md border border-green-200 w-fit">
          <ShieldCheck size={13} /> Đang sử dụng tại kho (Chỉ xem)
        </span>
      )
    }
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900 tracking-tight flex items-center gap-2">
            <Boxes className="text-purple-600" size={28} />
            Quản Lý Vật Tư & Trang Thiết Bị Doanh Nghiệp
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            Quản lý kho vật tư, kiểm soát tồn kho thiết bị, phiếu xuất/nhập cấp phát và quy trình thu hồi đồ hỏng từ các bưu cục.
          </p>
        </div>
        <Space wrap>
          <Button icon={<RefreshCw size={15} />} onClick={loadAllData} loading={loading}>
            Làm mới
          </Button>

          {/* Nút viết phiếu thu hồi dành cho cả Quản lý bưu cục và Quản lý kho */}
          <Button
            type="primary"
            danger
            icon={<Wrench size={15} />}
            onClick={handleOpenCreateRecall}
            className="font-bold rounded-xl h-10 px-4 shadow-sm"
          >
            + Viết Phiếu Thu Hồi Đồ Hỏng
          </Button>

          {isInventoryManager && (
            <Button
              type="primary"
              icon={<FileText size={15} />}
              onClick={handleOpenCreateTicket}
              className="bg-purple-600 hover:bg-purple-700 font-bold rounded-xl h-10 px-4 shadow-sm"
            >
              + Lập Phiếu Xuất/Nhập
            </Button>
          )}

          {isAdmin && (
            <Button
              icon={<Plus size={15} />}
              onClick={handleOpenCreateWarehouse}
              className="font-semibold rounded-xl h-10 px-4 border-purple-200 text-purple-700"
            >
              + Thêm Kho Vật Tư
            </Button>
          )}
        </Space>
      </div>

      {/* KPI Dashboard Cards */}
      <Row gutter={[16, 16]}>
        <Col xs={12} sm={8} md={4}>
          <Card className="rounded-2xl border-gray-100 shadow-xs bg-white p-2">
            <div className="text-gray-500 text-xs font-semibold uppercase">Kho vật tư</div>
            <div className="text-2xl font-black text-purple-700 mt-1">{stats?.totalWarehouses || 0}</div>
            <div className="text-[11px] text-gray-400">Kho tổng & trung chuyển</div>
          </Card>
        </Col>
        <Col xs={12} sm={8} md={5}>
          <Card className="rounded-2xl border-blue-100 shadow-xs bg-blue-50/50 p-2 border">
            <div className="text-blue-700 text-xs font-semibold uppercase">Danh mục vật tư</div>
            <div className="text-2xl font-black text-blue-700 mt-1">{stats?.totalItems || 0}</div>
            <div className="text-[11px] text-blue-600">Loại thiết bị & vật tư</div>
          </Card>
        </Col>
        <Col xs={12} sm={8} md={5}>
          <Card className="rounded-2xl border-green-100 shadow-xs bg-green-50/50 p-2 border">
            <div className="text-green-700 text-xs font-semibold uppercase">Tồn kho sẵn sàng</div>
            <div className="text-2xl font-black text-green-700 mt-1">{stats?.totalInStock || 0}</div>
            <div className="text-[11px] text-green-600">Sẵn sàng cấp phát</div>
          </Card>
        </Col>
        <Col xs={12} sm={8} md={5}>
          <Card className="rounded-2xl border-amber-100 shadow-xs bg-amber-50/50 p-2 border">
            <div className="text-amber-700 text-xs font-semibold uppercase">Phiếu chờ thu hồi</div>
            <div className="text-2xl font-black text-amber-700 mt-1">{stats?.pendingRecallTickets || 0}</div>
            <div className="text-[11px] text-amber-600">Trạng thái CHO_THU_HOI</div>
          </Card>
        </Col>
        <Col xs={12} sm={8} md={5}>
          <Card className="rounded-2xl border-gray-100 shadow-xs bg-gray-50/50 p-2 border">
            <div className="text-gray-700 text-xs font-semibold uppercase">Đã thu hồi xong</div>
            <div className="text-2xl font-black text-gray-700 mt-1">{stats?.resolvedRecallTickets || 0}</div>
            <div className="text-[11px] text-gray-500">Đã về kho chờ thanh lý</div>
          </Card>
        </Col>
      </Row>

      {/* Cảnh báo tồn kho thấp nếu có */}
      {stats && stats.lowStockAlerts && stats.lowStockAlerts.length > 0 && (
        <Alert
          message={
            <div className="text-xs text-amber-900">
              <span className="font-bold">Cảnh báo tồn kho thấp ({stats.lowStockAlerts.length} mặt hàng):</span>{' '}
              {stats.lowStockAlerts.map(i => `${i.itemName} (còn ${i.quantity} ${i.unit})`).join(', ')}. Quản lý kho nên lập phiếu nhập hàng bổ sung!
            </div>
          }
          type="warning"
          showIcon
          className="rounded-2xl border-amber-200 bg-amber-50/70"
        />
      )}

      {/* Main Tabs Card */}
      {/* Thẻ Dropdown kéo xuống chọn phân hệ quản lý riêng biệt theo yêu cầu */}
      <div className="bg-gradient-to-r from-purple-50 via-white to-amber-50 p-4 rounded-2xl border border-purple-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-purple-600 flex items-center justify-center text-white shadow-md shadow-purple-200 shrink-0">
            {activeTab === 'SCRAP_SALES' ? (
              <DollarSign size={24} />
            ) : activeTab === 'DAMAGED_SUPPLIES' ? (
              <Wrench size={24} />
            ) : activeTab === 'POST_OFFICE_ASSETS' ? (
              <ShieldCheck size={24} />
            ) : activeTab === 'RECALL_TICKETS' ? (
              <AlertTriangle size={24} />
            ) : activeTab === 'TICKETS' ? (
              <FileText size={24} />
            ) : (
              <Boxes size={24} />
            )}
          </div>
          <div>
            <div className="text-[11px] font-bold text-purple-700 uppercase tracking-wider flex items-center gap-1.5">
              <span>Hệ Thống Phân Hệ Quản Trị Vật Tư & Thiết Bị</span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            </div>
            <h2 className="text-xl font-black text-gray-900 tracking-tight mt-0.5">
              {activeTab === 'SCRAP_SALES'
                ? '💰 Quản Lý Phiếu Xuất Bán Phế Liệu Vật Tư Hỏng'
                : activeTab === 'DAMAGED_SUPPLIES'
                ? '🛠️ Quản Lý Danh Sách Các Vật Tư Bị Hỏng Lưu Kho'
                : activeTab === 'POST_OFFICE_ASSETS'
                ? '🏢 Quản Lý Tài Sản Cấp Cho Kho / Bưu Cục'
                : activeTab === 'RECALL_TICKETS'
                ? '⚠️ Phiếu Thu Hồi Đồ Hỏng Từ Bưu Cục Về Kho'
                : activeTab === 'TICKETS'
                ? '📋 Quản Lý Phiếu Xuất - Nhập Kho Cấp Phát'
                : activeTab === 'WAREHOUSES' || activeTab === 'ITEMS'
                ? '🏬 Quản Lý Danh Mục Vật Tư Chuẩn & Kho Lưu Trữ'
                : '📦 Tồn Kho Vật Tư & Cảnh Báo Thiếu Hụt'}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2.5 bg-white p-2 rounded-xl border border-gray-200 shadow-xs shrink-0">
          <span className="text-xs font-bold text-gray-700 whitespace-nowrap pl-1">Phân hệ quản lý:</span>
          <Select
            value={activeTab === 'DASHBOARD' ? 'INVENTORY' : activeTab}
            onChange={(val) => handleTabChange(val === 'INVENTORY' ? 'DASHBOARD' : val)}
            className="w-72"
            size="large"
            options={[
              { label: '📦 Tồn Kho & Cảnh Báo Thiếu Hụt', value: 'INVENTORY' },
              { label: '🏢 Tài Sản Cấp Cho Kho / Bưu Cục', value: 'POST_OFFICE_ASSETS' },
              { label: '🛠️ Quản Lý Danh Sách Vật Tư Bị Hỏng', value: 'DAMAGED_SUPPLIES' },
              { label: '💰 Quản Lý Phiếu Xuất Bán Phế Liệu', value: 'SCRAP_SALES' },
              { label: '⚠️ Phiếu Thu Hồi Đồ Hỏng Từ Bưu Cục', value: 'RECALL_TICKETS' },
              { label: '📋 Phiếu Xuất - Nhập Kho Cấp Phát', value: 'TICKETS' },
              ...(isAdmin || isInventoryManager ? [
                { label: '🏬 Danh Mục Vật Tư & Kho Lưu Trữ', value: 'WAREHOUSES' }
              ] : [])
            ]}
          />
        </div>
      </div>

      <Card className="shadow-xs border-gray-200 rounded-2xl">
        <Tabs
          activeKey={activeTab}
          onChange={handleTabChange}
          items={[
            {
              key: 'DASHBOARD',
              label: <span className="font-bold flex items-center gap-1.5"><Boxes size={16} /> 📊 Tồn Kho & Cảnh Báo</span>,
              children: (
                <div className="space-y-4 pt-2">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Select
                        placeholder="Lọc theo Kho vật tư"
                        allowClear
                        value={selectedWarehouseFilter}
                        onChange={setSelectedWarehouseFilter}
                        className="w-64"
                        options={warehouses.map(w => ({ label: `🏢 ${w.name}`, value: w.id }))}
                      />
                      <Select
                        value={selectedCategoryFilter}
                        onChange={setSelectedCategoryFilter}
                        className="w-56"
                        options={[
                          { label: 'Tất cả phân loại', value: 'ALL' },
                          { label: '🖥️ Thiết bị máy móc', value: 'THIET_BI_MAY_MOC' },
                          { label: '🚜 Dụng cụ kho bãi', value: 'DUNG_CU_KHO' },
                          { label: '📦 Vật tư đóng gói', value: 'VAT_TU_DONG_GOI' },
                          { label: '👔 Đồng phục & bảo hộ', value: 'DONG_PHUC' }
                        ]}
                      />
                    </div>
                    {isInventoryManager && (
                      <Button
                        type="primary"
                        icon={<Bell size={15} />}
                        loading={alertChecking}
                        onClick={handleTriggerLowStockAlert}
                        className="bg-amber-600 hover:bg-amber-700 font-bold rounded-xl"
                      >
                        🔔 Quét Tồn Kho & Gửi Email Cảnh Báo Ngay
                      </Button>
                    )}
                  </div>

                  <Table
                    dataSource={inventories}
                    columns={inventoryColumns}
                    rowKey="id"
                    loading={loading}
                    pagination={{ pageSize: 8, showSizeChanger: true }}
                    className="rounded-xl overflow-hidden"
                  />
                </div>
              )
            },
            {
              key: 'POST_OFFICE_ASSETS',
              label: (
                <span className="font-bold flex items-center gap-1.5 text-blue-700">
                  <ShieldCheck size={16} /> 📦 Tài Sản Cấp Cho Kho / Bưu Cục
                </span>
              ),
              children: (
                <div className="space-y-4 pt-2">
                  <div className="bg-blue-50/70 p-4 rounded-2xl border border-blue-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-blue-950 text-base flex items-center gap-2">
                        <ShieldCheck size={18} className="text-blue-700" />
                        Quản Lý & Theo Dõi Danh Sách Vật Tư, Tài Sản Doanh Nghiệp Cấp Cho Kho
                      </h3>
                      <p className="text-xs text-blue-800 mt-1">
                        Theo dõi tài sản, máy móc và công cụ được công ty bàn giao lưu giữ tại kho. Tự động cộng khi bấm nhận đủ phiếu xuất cấp và tự động trừ khi thu hồi đồ hỏng.
                        <b className="ml-1 text-blue-900">(Chế độ chỉ xem kiểm soát, không thêm sửa xóa trực tiếp để tránh thất thoát)</b>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        placeholder="Tìm kiếm vật tư, mã VT..."
                        prefix={<Search size={14} className="text-gray-400" />}
                        value={assetKeyword}
                        onChange={e => setAssetKeyword(e.target.value)}
                        allowClear
                        className="w-56"
                      />
                      {(isAdmin || isInventoryManager) && (
                        <Select
                          placeholder="Lọc theo Kho Hub / Bưu cục"
                          allowClear
                          value={selectedAssetPostOfficeFilter}
                          onChange={setSelectedAssetPostOfficeFilter}
                          className="w-64"
                          options={postOffices.map(p => ({ label: `🏢 ${p.name} (${p.code})`, value: p.id }))}
                        />
                      )}
                    </div>
                  </div>

                  <Table
                    dataSource={postOfficeAssets.filter(a => {
                      if (!assetKeyword) return true;
                      const kw = assetKeyword.toLowerCase();
                      return (
                        a.itemName?.toLowerCase().includes(kw) ||
                        a.itemCode?.toLowerCase().includes(kw) ||
                        a.postOfficeName?.toLowerCase().includes(kw)
                      );
                    })}
                    columns={postOfficeAssetColumns}
                    rowKey="id"
                    loading={loading}
                    pagination={{ pageSize: 8, showSizeChanger: true }}
                    className="rounded-xl overflow-hidden"
                  />
                </div>
              )
            },
            {
              key: 'DAMAGED_SUPPLIES',
              label: (
                <span className="font-bold flex items-center gap-1.5 text-amber-700">
                  <Wrench size={16} /> 🛠️ Quản Lý Vật Tư Bị Hỏng
                  {allDamagedInventories.filter(d => (d.damagedQuantity || 0) > 0).length > 0 && (
                    <Badge count={allDamagedInventories.filter(d => (d.damagedQuantity || 0) > 0).length} className="ml-1" />
                  )}
                </span>
              ),
              children: (
                <div className="space-y-4 pt-2">
                  <div className="bg-amber-50/70 p-4 rounded-2xl border border-amber-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-amber-950 text-base flex items-center gap-2">
                        <Wrench size={18} className="text-amber-700" />
                        Danh Sách Các Loại Vật Tư & Thiết Bị Đang Bị Hỏng Lưu Kho
                      </h3>
                      <p className="text-xs text-amber-800 mt-1">
                        Khi phiếu thu hồi được bưu cục chuyển về và xác nhận <b>ĐÃ THU HỒI</b>, số lượng thiết bị hỏng sẽ tự động cộng dồn vào kho tại đây. Quản lý kho có thể lập phiếu xuất bán phế liệu để thanh lý thu hồi tiền về quỹ.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {isInventoryManager && (
                        <Button
                          type="primary"
                          icon={<DollarSign size={16} />}
                          onClick={handleOpenCreateScrapSale}
                          className="bg-amber-600 hover:bg-amber-700 font-bold rounded-xl h-10 px-4 shadow-sm"
                        >
                          + Lập Phiếu Xuất Bán Phế Liệu
                        </Button>
                      )}
                      <Button
                        onClick={() => handleTabChange('SCRAP_SALES')}
                        className="border-amber-300 text-amber-800 font-bold rounded-xl h-10 px-3 bg-amber-100/50 hover:bg-amber-100"
                      >
                        👉 Sang Quản Lý Phiếu Bán ({scrapSales.length})
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 bg-gray-50 p-3 rounded-xl border border-gray-200">
                    <div className="flex items-center gap-2">
                      <Select
                        placeholder="Lọc theo Kho lưu trữ"
                        allowClear
                        value={selectedWarehouseFilter}
                        onChange={setSelectedWarehouseFilter}
                        className="w-64"
                        options={warehouses.map(w => ({ label: `🏢 ${w.name}`, value: w.id }))}
                      />
                    </div>
                    <div className="text-xs font-semibold text-gray-500">
                      Tổng cộng: <b className="text-amber-700">{damagedInventories.reduce((sum, d) => sum + (d.damagedQuantity || 0), 0)}</b> thiết bị hỏng đang lưu kho
                    </div>
                  </div>

                  <Table
                    dataSource={damagedInventories}
                    columns={damagedColumns}
                    rowKey="id"
                    loading={loading}
                    pagination={{ pageSize: 8 }}
                    className="rounded-xl overflow-hidden shadow-xs"
                  />
                </div>
              )
            },
            {
              key: 'SCRAP_SALES',
              label: (
                <span className="font-bold flex items-center gap-1.5 text-emerald-700">
                  <DollarSign size={16} /> 💰 Phiếu Xuất Bán Phế Liệu
                  {scrapSales.filter(s => (s.status || 'CHO_DUYET') === 'CHO_DUYET' || s.status === 'CHO_XAC_NHAN_TIEN').length > 0 && (
                    <Badge
                      count={scrapSales.filter(s => (s.status || 'CHO_DUYET') === 'CHO_DUYET' || s.status === 'CHO_XAC_NHAN_TIEN').length}
                      style={{ backgroundColor: '#f59e0b' }}
                      className="ml-1"
                    />
                  )}
                </span>
              ),
              children: (
                <div className="space-y-4 pt-2">
                  <div className="bg-emerald-50/80 p-4 rounded-2xl border border-emerald-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-emerald-950 text-base flex items-center gap-2">
                        <DollarSign size={18} className="text-emerald-700" />
                        Quản Lý Danh Sách Phiếu Xuất Bán Phế Liệu & Cập Nhật Trạng Thái
                      </h3>
                      <p className="text-xs text-emerald-800 mt-1">
                        Theo dõi toàn bộ quy trình: <b>Kho lập phiếu</b> ➔ <b>Kế toán duyệt bán</b> ➔ <b>Kho bàn giao tiền</b> ➔ <b>Kế toán xác nhận nhận tiền & Hệ thống tự động tạo Phiếu Thu (+đ)</b>.
                      </p>
                    </div>
                    {isInventoryManager && (
                      <Button
                        type="primary"
                        icon={<Plus size={16} />}
                        onClick={handleOpenCreateScrapSale}
                        className="bg-emerald-600 hover:bg-emerald-700 font-bold rounded-xl h-10 px-4 shadow-sm"
                      >
                        + Lập Phiếu Xuất Bán Phế Liệu Mới
                      </Button>
                    )}
                  </div>

                  <Row gutter={[12, 12]}>
                    <Col xs={12} sm={6} md={4}>
                      <Card className="rounded-xl border border-gray-200 shadow-2xs p-1 text-center bg-white">
                        <div className="text-[11px] font-semibold text-gray-500 uppercase">Tổng số phiếu</div>
                        <div className="text-xl font-black text-gray-800 mt-0.5">{scrapSales.length}</div>
                      </Card>
                    </Col>
                    <Col xs={12} sm={6} md={5}>
                      <Card className="rounded-xl border border-amber-200 shadow-2xs p-1 text-center bg-amber-50/60">
                        <div className="text-[11px] font-semibold text-amber-800 uppercase">⏳ Chờ KT duyệt bán</div>
                        <div className="text-xl font-black text-amber-700 mt-0.5">
                          {scrapSales.filter(s => (s.status || 'CHO_DUYET') === 'CHO_DUYET').length}
                        </div>
                      </Card>
                    </Col>
                    <Col xs={12} sm={6} md={5}>
                      <Card className="rounded-xl border border-blue-200 shadow-2xs p-1 text-center bg-blue-50/60">
                        <div className="text-[11px] font-semibold text-blue-800 uppercase">✅ Đã duyệt bán</div>
                        <div className="text-xl font-black text-blue-700 mt-0.5">
                          {scrapSales.filter(s => s.status === 'DA_DUYET').length}
                        </div>
                      </Card>
                    </Col>
                    <Col xs={12} sm={6} md={5}>
                      <Card className="rounded-xl border border-purple-200 shadow-2xs p-1 text-center bg-purple-50/60">
                        <div className="text-[11px] font-semibold text-purple-800 uppercase">💵 Đã giao tiền (Chờ KT)</div>
                        <div className="text-xl font-black text-purple-700 mt-0.5">
                          {scrapSales.filter(s => s.status === 'CHO_XAC_NHAN_TIEN').length}
                        </div>
                      </Card>
                    </Col>
                    <Col xs={12} sm={6} md={5}>
                      <Card className="rounded-xl border border-emerald-200 shadow-2xs p-1 text-center bg-emerald-50/60">
                        <div className="text-[11px] font-semibold text-emerald-800 uppercase">🎉 Đã thu tiền (Khóa)</div>
                        <div className="text-xl font-black text-emerald-700 mt-0.5">
                          {scrapSales.filter(s => s.status === 'HOAN_THANH').length}
                        </div>
                      </Card>
                    </Col>
                  </Row>

                  <div className="flex flex-wrap items-center justify-between gap-3 bg-gray-50 p-3 rounded-xl border border-gray-200">
                    <div className="flex flex-wrap items-center gap-2">
                      <Select
                        placeholder="Lọc trạng thái phiếu"
                        value={selectedScrapStatusFilter}
                        onChange={setSelectedScrapStatusFilter}
                        className="w-56"
                        options={[
                          { label: 'Tất cả trạng thái', value: 'ALL' },
                          { label: '⏳ Chờ Kế Toán duyệt bán', value: 'CHO_DUYET' },
                          { label: '✅ Kế Toán đã duyệt bán', value: 'DA_DUYET' },
                          { label: '💵 Đã bàn giao tiền cho KT', value: 'CHO_XAC_NHAN_TIEN' },
                          { label: '🎉 Đã thu tiền & Khóa hoàn tất', value: 'HOAN_THANH' },
                          { label: '❌ Bị Kế Toán từ chối', value: 'TU_CHOI' }
                        ]}
                      />
                      <Select
                        placeholder="Lọc theo Kho xuất bán"
                        allowClear
                        value={selectedWarehouseFilter}
                        onChange={setSelectedWarehouseFilter}
                        className="w-60"
                        options={warehouses.map(w => ({ label: `🏢 ${w.name}`, value: w.id }))}
                      />
                    </div>
                    <div className="text-xs font-semibold text-emerald-800">
                      Tổng tiền thanh lý đã thu về quỹ:{' '}
                      <b className="text-sm font-black text-emerald-700">
                        +{scrapSales
                          .filter(s => s.status === 'HOAN_THANH')
                          .reduce((sum, s) => sum + (Number(s.totalAmount) || 0), 0)
                          .toLocaleString('vi-VN')} đ
                      </b>
                    </div>
                  </div>

                  <Table
                    dataSource={scrapSales.filter(s => {
                      if (selectedScrapStatusFilter !== 'ALL' && (s.status || 'CHO_DUYET') !== selectedScrapStatusFilter) {
                        return false;
                      }
                      if (selectedWarehouseFilter && s.warehouseId !== selectedWarehouseFilter) {
                        return false;
                      }
                      return true;
                    })}
                    columns={scrapSaleColumns}
                    rowKey="id"
                    loading={loading}
                    pagination={{ pageSize: 8, showSizeChanger: true }}
                    className="rounded-xl overflow-hidden shadow-xs"
                  />
                </div>
              )
            },
            {
              key: 'RECALL_TICKETS',
              label: (
                <span className="font-bold flex items-center gap-1.5 text-amber-700">
                  <Wrench size={16} /> 
                  ⚠️ Phiếu Thu Hồi Đồ Hỏng
                  {stats && stats.pendingRecallTickets > 0 && (
                    <Badge count={stats.pendingRecallTickets} className="ml-1" />
                  )}
                </span>
              ),
              children: (
                <div className="space-y-4 pt-2">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Select
                        value={selectedRecallStatusFilter}
                        onChange={setSelectedRecallStatusFilter}
                        className="w-56"
                        options={[
                          { label: 'Tất cả trạng thái', value: 'ALL' },
                          { label: '⏳ Chờ thu hồi (CHO_THU_HOI)', value: 'CHO_THU_HOI' },
                          { label: '✅ Đã thu hồi (DA_THU_HOI)', value: 'DA_THU_HOI' }
                        ]}
                      />
                    </div>
                    <Button
                      type="primary"
                      danger
                      icon={<Plus size={15} />}
                      onClick={handleOpenCreateRecall}
                      className="rounded-xl font-bold"
                    >
                      + Viết Phiếu Báo Hỏng Cần Thu Hồi
                    </Button>
                  </div>

                  <Table
                    dataSource={recalls}
                    columns={recallColumns}
                    rowKey="id"
                    loading={loading}
                    pagination={{ pageSize: 8, showSizeChanger: true }}
                    className="rounded-xl overflow-hidden"
                  />
                </div>
              )
            },
            {
              key: 'TICKETS',
              label: <span className="font-bold flex items-center gap-1.5"><FileText size={16} /> 📄 Phiếu Xuất - Nhập Kho</span>,
              children: (
                <div className="space-y-4 pt-2">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Select
                        value={selectedTicketTypeFilter}
                        onChange={setSelectedTicketTypeFilter}
                        className="w-48"
                        options={[
                          { label: 'Tất cả loại phiếu', value: 'ALL' },
                          { label: '📥 Nhập kho NCC', value: 'IMPORT' },
                          { label: '📤 Xuất cấp phát Bưu cục', value: 'EXPORT' }
                        ]}
                      />
                      <Select
                        placeholder="Lọc theo Kho"
                        allowClear
                        value={selectedWarehouseFilter}
                        onChange={setSelectedWarehouseFilter}
                        className="w-60"
                        options={warehouses.map(w => ({ label: w.name, value: w.id }))}
                      />
                    </div>
                    {isInventoryManager && (
                      <Button
                        type="primary"
                        icon={<Plus size={15} />}
                        onClick={handleOpenCreateTicket}
                        className="bg-purple-600 hover:bg-purple-700 font-bold rounded-xl"
                      >
                        + Tạo Phiếu Xuất/Nhập
                      </Button>
                    )}
                  </div>

                  <Table
                    dataSource={tickets}
                    columns={ticketColumns}
                    rowKey="id"
                    loading={loading}
                    pagination={{ pageSize: 8, showSizeChanger: true }}
                    className="rounded-xl overflow-hidden"
                  />
                </div>
              )
            },
            {
              key: 'WAREHOUSES',
              label: <span className="font-bold flex items-center gap-1.5"><Building2 size={16} /> 🏢 Danh Sách Kho Vật Tư</span>,
              children: (
                <div className="space-y-4 pt-2">
                  <div className="flex justify-between items-center mb-2">
                    <div className="text-sm text-gray-500">
                      Mỗi kho vật tư gồm tên kho, địa chỉ, vị trí Google Maps và thông tin người phụ trách kho.
                    </div>
                    {isAdmin && (
                      <Button
                        type="primary"
                        icon={<Plus size={15} />}
                        onClick={handleOpenCreateWarehouse}
                        className="bg-purple-600 hover:bg-purple-700 font-bold rounded-xl"
                      >
                        + Thêm Kho Vật Tư Mới
                      </Button>
                    )}
                  </div>

                  <Table
                    dataSource={warehouses}
                    columns={warehouseColumns}
                    rowKey="id"
                    loading={loading}
                    pagination={{ pageSize: 8 }}
                    className="rounded-xl overflow-hidden"
                  />
                </div>
              )
            },
            {
              key: 'ITEMS',
              label: <span className="font-bold flex items-center gap-1.5"><Package size={16} /> 📋 Danh Mục Vật Tư Chuẩn</span>,
              children: (
                <div className="space-y-4 pt-2">
                  <div className="flex justify-between items-center mb-2">
                    <div className="text-sm text-gray-500">
                      Quy chuẩn danh mục thiết bị, máy in đơn, máy quét mã vạch, cân điện tử, bao tải, băng dính và đồng phục.
                    </div>
                    {isInventoryManager && (
                      <Button
                        type="primary"
                        icon={<Plus size={15} />}
                        onClick={handleOpenCreateItem}
                        className="bg-blue-600 hover:bg-blue-700 font-bold rounded-xl"
                      >
                        + Thêm Vật Tư Mới
                      </Button>
                    )}
                  </div>

                  <Table
                    dataSource={items}
                    columns={itemColumns}
                    rowKey="id"
                    loading={loading}
                    pagination={{ pageSize: 8 }}
                    className="rounded-xl overflow-hidden"
                  />
                </div>
              )
            }
          ]}
        />
      </Card>

      {/* ================= MODAL KHO VẬT TƯ ================= */}
      <Modal
        title={editingWarehouse ? 'Chỉnh sửa Kho Vật Tư' : 'Thêm mới Kho Vật Tư'}
        open={isWarehouseModalOpen}
        onCancel={() => setIsWarehouseModalOpen(false)}
        footer={null}
        destroyOnClose
        width={650}
      >
        <Form form={warehouseForm} layout="vertical" onFinish={handleSaveWarehouse} className="mt-4">
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="code" label="Mã kho vật tư" rules={[{ required: true, message: 'Nhập mã kho' }]}>
                <Input placeholder="KVT_HN_01" className="font-mono font-bold" />
              </Form.Item>
            </Col>
            <Col span={16}>
              <Form.Item name="name" label="Tên kho vật tư" rules={[{ required: true, message: 'Nhập tên kho' }]}>
                <Input placeholder="Kho Vật Tư & Thiết Bị Tổng Miền Bắc" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="address" label="Địa chỉ chi tiết kho" rules={[{ required: true, message: 'Nhập địa chỉ' }]}>
            <Input.TextArea rows={2} placeholder="Số 21 Phố Duy Tân, Dịch Vọng Hậu, Cầu Giấy, Hà Nội" />
          </Form.Item>

          <Form.Item
            name="googleMapsUrl"
            label="Đường dẫn vị trí Google Maps"
            extra="Dán link Google Maps hoặc tọa độ để nhân viên và xe tải dễ dàng định vị khi đến lấy hàng/bàn giao."
          >
            <Input placeholder="https://maps.google.com/?q=21.0313,105.7831" prefix={<MapPin size={15} className="text-red-500" />} />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="latitude" label="Tọa độ Vĩ độ (Latitude)">
                <InputNumber className="w-full" placeholder="21.0313" step={0.0001} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="longitude" label="Tọa độ Kinh độ (Longitude)">
                <InputNumber className="w-full" placeholder="105.7831" step={0.0001} />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="managerName" label="Họ tên Người quản lý kho" rules={[{ required: true, message: 'Nhập tên quản lý' }]}>
                <Input placeholder="Trần Văn Quản Kho" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="managerPhone" label="SĐT Người quản lý">
                <Input placeholder="0988776655" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="notes" label="Ghi chú thêm">
            <Input.TextArea rows={2} placeholder="Ghi chú về phân vùng phụ trách hoặc giờ nhận thiết bị..." />
          </Form.Item>

          <div className="flex justify-end gap-2 pt-3 border-t">
            <Button onClick={() => setIsWarehouseModalOpen(false)}>Hủy</Button>
            <Button type="primary" htmlType="submit" className="bg-purple-600 hover:bg-purple-700">
              {editingWarehouse ? 'Lưu thay đổi' : 'Tạo kho vật tư'}
            </Button>
          </div>
        </Form>
      </Modal>

      {/* ================= MODAL DANH MỤC VẬT TƯ ================= */}
      <Modal
        title={editingItem ? 'Chỉnh sửa Danh Mục Vật Tư' : 'Thêm mới Vật Tư & Thiết Bị'}
        open={isItemModalOpen}
        onCancel={() => setIsItemModalOpen(false)}
        footer={null}
        destroyOnClose
        width={650}
      >
        <Form form={itemForm} layout="vertical" onFinish={handleSaveItem} className="mt-4">
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="itemCode" label="Mã vật tư" rules={[{ required: true, message: 'Nhập mã vật tư' }]}>
                <Input placeholder="VT_PRINT_01" className="font-mono font-bold" />
              </Form.Item>
            </Col>
            <Col span={16}>
              <Form.Item name="itemName" label="Tên vật tư / Thiết bị" rules={[{ required: true, message: 'Nhập tên vật tư' }]}>
                <Input placeholder="Máy in đơn nhiệt Xprinter XP-420B" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="category" label="Phân loại" rules={[{ required: true, message: 'Chọn phân loại' }]}>
                <Select
                  options={[
                    { label: '🖥️ Thiết bị máy móc (Máy in, máy quét, cân điện tử)', value: 'THIET_BI_MAY_MOC' },
                    { label: '🚜 Dụng cụ kho bãi (Xe đẩy, kệ giá, kìm chì)', value: 'DUNG_CU_KHO' },
                    { label: '📦 Vật tư đóng gói (Bao tải dứa, băng dính, nhãn)', value: 'VAT_TU_DONG_GOI' },
                    { label: '👔 Đồng phục & bảo hộ bưu tá', value: 'DONG_PHUC' }
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="unit" label="Đơn vị tính" rules={[{ required: true, message: 'Nhập đơn vị tính' }]}>
                <Select
                  options={[
                    { label: 'Chiếc / Cái', value: 'Chiếc' },
                    { label: 'Bộ', value: 'Bộ' },
                    { label: 'Bao (Bao tải dứa)', value: 'Bao' },
                    { label: 'Cuộn (Băng dính)', value: 'Cuộn' },
                    { label: 'Hộp / Thùng', value: 'Hộp' }
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="standardPrice" label="Đơn giá định mức (VNĐ)">
                <InputNumber className="w-full" step={1000} placeholder="1850000" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="minStockAlert"
                label="Mức tồn kho tối thiểu cảnh báo"
                rules={[{ required: true, message: 'Nhập mức cảnh báo' }]}
              >
                <InputNumber className="w-full" min={1} placeholder="5" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="specifications" label="Thông số kỹ thuật / Quy cách">
            <Input.TextArea rows={2} placeholder="Kích thước, model, cổng kết nối, công suất..." />
          </Form.Item>

          <div className="flex justify-end gap-2 pt-3 border-t">
            <Button onClick={() => setIsItemModalOpen(false)}>Hủy</Button>
            <Button type="primary" htmlType="submit" className="bg-blue-600 hover:bg-blue-700">
              {editingItem ? 'Lưu thay đổi' : 'Tạo vật tư'}
            </Button>
          </div>
        </Form>
      </Modal>

      {/* ================= MODAL TẠO PHIẾU XUẤT NHẬP KHO ================= */}
      <Modal
        title="Lập Phiếu Xuất / Nhập Kho Vật Tư"
        open={isTicketModalOpen}
        onCancel={() => setIsTicketModalOpen(false)}
        footer={null}
        destroyOnClose
        width={750}
      >
        <Form form={ticketForm} layout="vertical" onFinish={handleSaveTicket} className="mt-3">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="ticketType" label="Loại phiếu" rules={[{ required: true }]}>
                <Select
                  onChange={v => setTicketTypeVal(v)}
                  options={[
                    { label: '📥 Nhập kho (Tăng số lượng tồn từ Nhà cung cấp)', value: 'IMPORT' },
                    { label: '📤 Xuất kho cấp phát (Trừ tồn kho để gửi cho Bưu cục)', value: 'EXPORT' }
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="warehouseId" label="Kho vật tư thực hiện" rules={[{ required: true, message: 'Chọn kho' }]}>
                <Select
                  options={warehouses.map(w => ({ label: `🏢 ${w.name}`, value: w.id }))}
                />
              </Form.Item>
            </Col>
          </Row>

          {ticketTypeVal === 'EXPORT' ? (
            <Form.Item
              name="targetPostOfficeId"
              label="Bưu cục / Kho nhận cấp phát vật tư"
              rules={[{ required: true, message: 'Vui lòng chọn bưu cục nhận' }]}
            >
              <Select
                showSearch
                placeholder="Chọn Bưu cục tiếp nhận vật tư"
                filterOption={(input, option) => (option?.label ?? '').toString().toLowerCase().includes(input.toLowerCase())}
                options={postOffices.map(p => ({ label: `🏢 ${p.name} (${p.code})`, value: p.id }))}
              />
            </Form.Item>
          ) : (
            <Form.Item name="partnerOrSupplier" label="Đơn vị cung cấp / Nhà sản xuất">
              <Input placeholder="e.g. Công ty TNHH Thiết Bị Rikkei Tech, Nhà phân phối Xprinter" />
            </Form.Item>
          )}

          <Form.Item name="reason" label="Lý do xuất / nhập">
            <Input placeholder="e.g. Nhập lô máy in nhiệt phục vụ mở rộng bưu cục, hoặc Cấp phát 10 bao tải cho Bưu cục Cầu Giấy" />
          </Form.Item>

          <Divider className="my-3 font-semibold text-gray-700 text-xs">
            Danh sách vật tư xuất/nhập
          </Divider>

          <Form.List name="items">
            {(fields, { add, remove }) => (
              <div className="space-y-3">
                {fields.map(({ key, name, ...restField }) => (
                  <Row key={key} gutter={12} align="middle">
                    <Col span={12}>
                      <Form.Item
                        {...restField}
                        name={[name, 'itemId']}
                        rules={[{ required: true, message: 'Chọn vật tư' }]}
                        className="mb-0"
                      >
                        <Select
                          showSearch
                          placeholder="Chọn loại vật tư"
                          filterOption={(input, option) => (option?.label ?? '').toString().toLowerCase().includes(input.toLowerCase())}
                          options={items.map(i => ({ label: `${i.itemName} (${i.itemCode})`, value: i.id }))}
                        />
                      </Form.Item>
                    </Col>
                    <Col span={8}>
                      <Form.Item
                        {...restField}
                        name={[name, 'quantity']}
                        rules={[{ required: true, message: 'Nhập số lượng' }]}
                        className="mb-0"
                      >
                        <InputNumber min={1} placeholder="Số lượng" className="w-full" />
                      </Form.Item>
                    </Col>
                    <Col span={4}>
                      {fields.length > 1 && (
                        <Button type="text" danger onClick={() => remove(name)}>
                          Xóa
                        </Button>
                      )}
                    </Col>
                  </Row>
                ))}
                <Button type="dashed" onClick={() => add()} block icon={<Plus size={14} />}>
                  + Thêm mặt hàng vật tư
                </Button>
              </div>
            )}
          </Form.List>

          <div className="flex justify-end gap-2 pt-4 border-t mt-4">
            <Button onClick={() => setIsTicketModalOpen(false)}>Hủy</Button>
            <Button type="primary" htmlType="submit" className="bg-purple-600 hover:bg-purple-700">
              Hoàn tất phiếu
            </Button>
          </div>
        </Form>
      </Modal>

      {/* ================= MODAL CHỈNH SỬA PHIẾU XUẤT KHO ================= */}
      <Modal
        title={`Chỉnh sửa phiếu xuất kho: ${editingTicket?.ticketCode}`}
        open={isEditTicketModalOpen}
        onCancel={() => setIsEditTicketModalOpen(false)}
        footer={null}
        destroyOnClose
        width={700}
      >
        <div className="mb-3 text-xs text-blue-700 bg-blue-50 p-2.5 rounded-lg border border-blue-200">
          ℹ️ Phiếu xuất đang ở trạng thái <b>Chờ xác nhận</b> (Bưu cục chưa nhận đủ đồ). Quản lý kho có quyền điều chỉnh nơi nhận, lý do và số lượng vật tư xuất trước khi bưu cục xác nhận. Tồn kho chưa bị trừ.
        </div>
        <Form form={editTicketForm} layout="vertical" onFinish={handleSaveEditTicket}>
          <Form.Item
            name="targetPostOfficeId"
            label="Bưu cục / Kho nhận cấp phát vật tư"
            rules={[{ required: true, message: 'Vui lòng chọn bưu cục nhận' }]}
          >
            <Select
              showSearch
              placeholder="Chọn Bưu cục tiếp nhận vật tư"
              filterOption={(input, option) => (option?.label ?? '').toString().toLowerCase().includes(input.toLowerCase())}
              options={postOffices.map(p => ({ label: `🏢 ${p.name} (${p.code})`, value: p.id }))}
            />
          </Form.Item>

          <Form.Item name="reason" label="Lý do xuất kho">
            <Input placeholder="Lý do cấp phát vật tư..." />
          </Form.Item>

          <Form.Item name="notes" label="Ghi chú thêm">
            <Input.TextArea rows={2} placeholder="Ghi chú về lô hàng hoặc yêu cầu vận chuyển..." />
          </Form.Item>

          <Divider className="my-3 font-semibold text-gray-700 text-xs">
            Danh sách vật tư xuất kho
          </Divider>

          <Form.List name="items">
            {(fields, { add, remove }) => (
              <div className="space-y-3">
                {fields.map(({ key, name, ...restField }) => (
                  <Row key={key} gutter={12} align="middle">
                    <Col span={14}>
                      <Form.Item
                        {...restField}
                        name={[name, 'itemId']}
                        rules={[{ required: true, message: 'Chọn vật tư' }]}
                        className="mb-0"
                      >
                        <Select
                          showSearch
                          placeholder="Chọn loại vật tư"
                          filterOption={(input, option) => (option?.label ?? '').toString().toLowerCase().includes(input.toLowerCase())}
                          options={items.map(i => ({ label: `${i.itemName} (${i.itemCode})`, value: i.id }))}
                        />
                      </Form.Item>
                    </Col>
                    <Col span={7}>
                      <Form.Item
                        {...restField}
                        name={[name, 'quantity']}
                        rules={[{ required: true, message: 'Số lượng' }]}
                        className="mb-0"
                      >
                        <InputNumber min={1} placeholder="Số lượng" className="w-full" />
                      </Form.Item>
                    </Col>
                    <Col span={3}>
                      {fields.length > 1 && (
                        <Button type="text" danger onClick={() => remove(name)}>
                          Xóa
                        </Button>
                      )}
                    </Col>
                  </Row>
                ))}
                <Button type="dashed" onClick={() => add()} block icon={<Plus size={14} />}>
                  + Thêm mặt hàng vật tư
                </Button>
              </div>
            )}
          </Form.List>

          <div className="flex justify-end gap-2 pt-4 border-t mt-4">
            <Button onClick={() => setIsEditTicketModalOpen(false)}>Hủy</Button>
            <Button type="primary" htmlType="submit" className="bg-blue-600 hover:bg-blue-700">
              Lưu thay đổi phiếu xuất
            </Button>
          </div>
        </Form>
      </Modal>

      {/* ================= MODAL VIẾT PHIẾU THU HỒI ĐỒ HỎNG ================= */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-base font-bold text-red-600">
            <Wrench size={18} />
            Viết Phiếu Thu Hồi Đồ Dùng, Máy Móc Hỏng
          </div>
        }
        open={isRecallModalOpen}
        onCancel={() => setIsRecallModalOpen(false)}
        footer={null}
        destroyOnClose
        width={720}
      >
        <div className="mb-3 text-xs text-gray-500 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
          ⚠️ Phiếu này sẽ được gửi lên Quản lý kho vật tư với trạng thái <span className="font-bold text-amber-800">CHỜ THU HỒI (CHO_THU_HOI)</span>. Quý bưu cục có thể chọn 1 hoặc nhiều loại vật tư bị hỏng cần thu hồi. Khi quản lý kho xác nhận đã nhận đồ hỏng, số lượng sẽ tự động cộng dồn vào kho vật tư hỏng.
        </div>

        <Form form={recallForm} layout="vertical" onFinish={handleSaveRecall} className="mt-2">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="postOfficeId"
                label="Kho / Bưu cục báo hỏng thiết bị"
                rules={[{ required: true, message: 'Vui lòng chọn bưu cục' }]}
              >
                <Select
                  disabled={!isAdmin && !isInventoryManager && !!userWarehouseId}
                  showSearch
                  placeholder="Chọn Bưu cục báo hỏng"
                  options={postOffices.map(p => ({ label: `🏢 ${p.name} (${p.code})`, value: p.id }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="targetWarehouseId"
                label="Kho vật tư tiếp nhận đồ hỏng"
                rules={[{ required: true, message: 'Vui lòng chọn kho tiếp nhận' }]}
              >
                <Select
                  showSearch
                  placeholder="Chọn kho vật tư tiếp nhận"
                  options={warehouses.map(w => ({ label: `🏢 ${w.name}`, value: w.id }))}
                />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="requesterPhone" label="SĐT người báo hỏng / phụ trách tại bưu cục">
            <Input placeholder="0987654321" />
          </Form.Item>

          <Divider className="my-2 font-semibold text-gray-700 text-xs">
            Danh sách vật tư / máy móc bị hỏng cần thu hồi (Chọn 1 hoặc nhiều)
          </Divider>

          <Form.List name="items">
            {(fields, { add, remove }) => (
              <div className="space-y-3">
                {fields.map(({ key, name, ...restField }) => (
                  <div key={key} className="bg-red-50/50 p-3 rounded-xl border border-red-200 space-y-2">
                    <Row gutter={12} align="middle">
                      <Col span={14}>
                        <Form.Item
                          {...restField}
                          name={[name, 'supplyItemId']}
                          label="Loại vật tư / máy móc hỏng"
                          rules={[{ required: true, message: 'Chọn loại vật tư hỏng' }]}
                          className="mb-0"
                        >
                          <Select
                            showSearch
                            placeholder="Chọn thiết bị / vật tư bị hỏng"
                            filterOption={(input, option) => (option?.label ?? '').toString().toLowerCase().includes(input.toLowerCase())}
                            options={items.map(i => ({ label: `${i.itemName} (${i.itemCode})`, value: i.id }))}
                          />
                        </Form.Item>
                      </Col>
                      <Col span={7}>
                        <Form.Item
                          {...restField}
                          name={[name, 'quantity']}
                          label="Số lượng"
                          rules={[{ required: true, message: 'Số lượng' }]}
                          className="mb-0"
                        >
                          <InputNumber min={1} placeholder="Số lượng" className="w-full" />
                        </Form.Item>
                      </Col>
                      <Col span={3} className="pt-6">
                        {fields.length > 1 && (
                          <Button type="text" danger onClick={() => remove(name)} icon={<Trash2 size={16} />}>
                            Xóa
                          </Button>
                        )}
                      </Col>
                    </Row>
                    <Row gutter={12}>
                      <Col span={10}>
                        <Form.Item
                          {...restField}
                          name={[name, 'serialNumber']}
                          label="Mã Seri / Biển số máy (nếu có)"
                          className="mb-0"
                        >
                          <Input placeholder="XP420B-9988" />
                        </Form.Item>
                      </Col>
                      <Col span={14}>
                        <Form.Item
                          {...restField}
                          name={[name, 'damageDescription']}
                          label="Mô tả chi tiết tình trạng hư hỏng"
                          rules={[{ required: true, message: 'Nhập mô tả lỗi' }]}
                          className="mb-0"
                        >
                          <Input placeholder="Cháy nguồn, gãy bánh, rách bao tải, hỏng đầu in..." />
                        </Form.Item>
                      </Col>
                    </Row>
                  </div>
                ))}
                <Button type="dashed" onClick={() => add()} block icon={<Plus size={14} />}>
                  + Thêm loại vật tư bị hỏng muốn thu hồi
                </Button>
              </div>
            )}
          </Form.List>

          <div className="flex justify-end gap-2 pt-4 border-t mt-4">
            <Button onClick={() => setIsRecallModalOpen(false)}>Hủy</Button>
            <Button type="primary" danger htmlType="submit">
              Gửi Phiếu Yêu Cầu Thu Hồi
            </Button>
          </div>
        </Form>
      </Modal>

      {/* ================= MODAL XÁC NHẬN ĐÃ THU HỒI ================= */}
      <Modal
        title={`Xác nhận thu hồi: ${resolvingRecall?.ticketCode}`}
        open={isResolveRecallModalOpen}
        onCancel={() => setIsResolveRecallModalOpen(false)}
        footer={null}
        destroyOnClose
        width={550}
      >
        <div className="mb-4 text-xs bg-gray-50 p-3 rounded-lg border space-y-1">
          <div><span className="font-semibold text-gray-700">Bưu cục gửi:</span> {resolvingRecall?.postOfficeName}</div>
          <div><span className="font-semibold text-gray-700">Tổng số lượng thu hồi:</span> <b className="text-red-600">{resolvingRecall?.quantity} cái/bộ</b></div>
          <div><span className="font-semibold text-gray-700">Chi tiết đồ hỏng:</span> {resolvingRecall?.equipmentName}</div>
        </div>

        <Form form={resolveForm} layout="vertical" onFinish={handleSaveResolveRecall}>
          <Form.Item
            name="targetWarehouseId"
            label="Kho vật tư tiếp nhận lưu trữ đồ hỏng"
            rules={[{ required: true, message: 'Chọn kho tiếp nhận' }]}
          >
            <Select
              options={warehouses.map(w => ({ label: `🏢 ${w.name}`, value: w.id }))}
            />
          </Form.Item>

          <Form.Item
            name="resolutionNotes"
            label="Hướng xử lý sau khi thu hồi về kho"
            rules={[{ required: true, message: 'Nhập hướng xử lý' }]}
          >
            <Input.TextArea
              rows={3}
              placeholder="e.g. Đã tiếp nhận về kho tổng, ghi nhận tăng số lượng vật tư hỏng, chuyển kho phế liệu chờ thanh lý..."
            />
          </Form.Item>

          <div className="flex justify-end gap-2 pt-3 border-t">
            <Button onClick={() => setIsResolveRecallModalOpen(false)}>Hủy</Button>
            <Button type="primary" htmlType="submit" className="bg-green-600 hover:bg-green-700">
              Xác nhận ĐÃ THU HỒI & Cộng dồn vào kho
            </Button>
          </div>
        </Form>
      </Modal>

      {/* ================= MODAL XUẤT BÁN PHẾ LIỆU VẬT TƯ HỎNG ================= */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-base font-bold text-amber-800">
            <DollarSign size={20} className="text-amber-600" />
            Lập Phiếu Xuất Bán Phế Liệu Vật Tư Hỏng
          </div>
        }
        open={isScrapSaleModalOpen}
        onCancel={() => setIsScrapSaleModalOpen(false)}
        footer={null}
        destroyOnClose
        width={750}
      >
        <div className="mb-3 text-xs text-amber-900 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
          💰 <b>Quy trình thanh lý:</b> Chọn các loại vật tư bị hỏng cần thanh lý và nhập đơn giá thu hồi. Sau khi gửi, phiếu sẽ ở trạng thái <b>[Chờ Kế Toán Duyệt]</b>. Khi Kế toán duyệt bán, quản lý kho tiến hành xuất bán và bàn giao số tiền cho Kế toán. Khi Kế toán xác nhận nhận đủ tiền, hệ thống sẽ <b>tự động sinh Phiếu Thu</b> và <b>khóa phiếu bán vĩnh viễn (không thể sửa đổi)</b>.
        </div>

        <Form form={scrapSaleForm} layout="vertical" onFinish={handleSaveScrapSale}>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="warehouseId"
                label="Kho vật tư xuất bán phế liệu"
                rules={[{ required: true, message: 'Chọn kho' }]}
              >
                <Select
                  options={warehouses.map(w => {
                    const count = allDamagedInventories.filter(d => d.warehouseId === w.id && (d.damagedQuantity || 0) > 0).length;
                    return {
                      label: `🏢 ${w.name} ${count > 0 ? `(${count} loại vật tư hỏng)` : '(0 vật tư hỏng)'}`,
                      value: w.id
                    };
                  })}
                  onChange={(newWhId) => {
                    const available = allDamagedInventories.filter(d => d.warehouseId === newWhId && (d.damagedQuantity || 0) > 0);
                    scrapSaleForm.setFieldsValue({
                      items: available.length > 0
                        ? [{ supplyItemId: available[0].itemId, quantity: Math.min(1, available[0].damagedQuantity || 1), unitPrice: 50000 }]
                        : []
                    });
                  }}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="buyerName"
                label="Đơn vị / Cá nhân thu mua phế liệu"
                rules={[{ required: true, message: 'Nhập tên bên thu mua' }]}
              >
                <Input placeholder="e.g. Cơ sở ve chai công nghệ Minh Phát" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="buyerPhone" label="SĐT bên thu mua">
                <Input placeholder="0912345678" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="notes" label="Ghi chú phiếu bán phế liệu">
                <Input placeholder="e.g. Thanh lý đợt 1 quý 4, thanh toán tiền mặt/chuyển khoản" />
              </Form.Item>
            </Col>
          </Row>

          <Divider className="my-2 font-semibold text-gray-700 text-xs">
            Danh sách vật tư hỏng xuất bán phế liệu (Chọn 1 hoặc nhiều loại - Không chọn trùng lặp)
          </Divider>

          <Form.Item noStyle shouldUpdate={(prev, cur) => prev.warehouseId !== cur.warehouseId}>
            {({ getFieldValue }) => {
              const currentWhId = getFieldValue('warehouseId');
              // Lấy vật tư hỏng từ allDamagedInventories theo kho đang chọn
              const availableDamagedItems = allDamagedInventories.filter(d =>
                (!currentWhId || d.warehouseId === currentWhId) && (d.damagedQuantity || 0) > 0
              );

              return (
                <div>
                  {availableDamagedItems.length === 0 && (
                    <div className="mb-3 p-3 bg-amber-50 text-amber-800 text-xs rounded-xl border border-amber-200">
                      ⚠️ Kho vật tư hiện chưa có thiết bị nào bị hỏng (Tồn hỏng &gt; 0). Bạn không thể lập phiếu xuất bán phế liệu nếu kho chưa tiếp nhận thu hồi đồ hỏng.
                    </div>
                  )}

                  <Form.List name="items">
                    {(fields, { add, remove }) => {
                      const currentFormItems = getFieldValue('items') || [];

                      return (
                        <div className="space-y-3">
                          {fields.map(({ key, name, ...restField }) => {
                            const selectedItemId = currentFormItems[name]?.supplyItemId;
                            const otherSelectedIds = currentFormItems
                              .filter((_: any, idx: number) => idx !== name)
                              .map((it: any) => it?.supplyItemId)
                              .filter(Boolean);

                            // Loại bỏ các vật tư đã được chọn ở các dòng khác để tránh chọn trùng
                            const selectableItems = availableDamagedItems.filter(
                              d => !otherSelectedIds.includes(d.itemId) || d.itemId === selectedItemId
                            );

                            return (
                              <Row key={key} gutter={10} align="middle" className="bg-gray-50/70 p-2 rounded-xl border border-gray-200">
                                <Col span={10}>
                                  <Form.Item
                                    {...restField}
                                    name={[name, 'supplyItemId']}
                                    rules={[{ required: true, message: 'Chọn vật tư hỏng' }]}
                                    className="mb-0"
                                  >
                                    <Select
                                      showSearch
                                      placeholder="Chọn vật tư hỏng đã thu hồi"
                                      filterOption={(input, option) => (option?.label ?? '').toString().toLowerCase().includes(input.toLowerCase())}
                                      options={selectableItems.map(d => ({
                                        label: `${d.itemName} (Mã: ${d.itemCode} | Có sẵn hỏng: ${d.damagedQuantity} ${d.unit})`,
                                        value: d.itemId
                                      }))}
                                      onChange={(val) => {
                                        const item = availableDamagedItems.find(d => d.itemId === val);
                                        const formItems = scrapSaleForm.getFieldValue('items') || [];
                                        formItems[name] = {
                                          ...formItems[name],
                                          supplyItemId: val,
                                          quantity: Math.min(formItems[name]?.quantity || 1, item?.damagedQuantity || 1)
                                        };
                                        scrapSaleForm.setFieldsValue({ items: formItems });
                                      }}
                                    />
                                  </Form.Item>
                                </Col>
                                <Col span={5}>
                                  <Form.Item
                                    noStyle
                                    shouldUpdate={(prevValues, currentValues) =>
                                      prevValues.items?.[name]?.supplyItemId !== currentValues.items?.[name]?.supplyItemId ||
                                      prevValues.warehouseId !== currentValues.warehouseId
                                    }
                                  >
                                    {({ getFieldValue: getRowValue }) => {
                                      const rowItemId = getRowValue(['items', name, 'supplyItemId']);
                                      const matchedDamaged = availableDamagedItems.find(d => d.itemId === rowItemId);
                                      const maxQty = matchedDamaged?.damagedQuantity || 1;

                                      return (
                                        <Form.Item
                                          {...restField}
                                          name={[name, 'quantity']}
                                          rules={[
                                            { required: true, message: 'Số lượng' },
                                            {
                                              validator(_, value) {
                                                if (!rowItemId) return Promise.resolve();
                                                if (!value || value <= 0) {
                                                  return Promise.reject(new Error('Số lượng phải > 0'));
                                                }
                                                if (value > maxQty) {
                                                  return Promise.reject(new Error(`Kho chỉ có ${maxQty} cái!`));
                                                }
                                                return Promise.resolve();
                                              }
                                            }
                                          ]}
                                          className="mb-0"
                                        >
                                          <InputNumber
                                            min={1}
                                            max={maxQty}
                                            placeholder={`Tối đa ${maxQty}`}
                                            className="w-full"
                                          />
                                        </Form.Item>
                                      );
                                    }}
                                  </Form.Item>
                                </Col>
                                <Col span={7}>
                                  <Form.Item
                                    {...restField}
                                    name={[name, 'unitPrice']}
                                    rules={[{ required: true, message: 'Đơn giá thu hồi' }]}
                                    className="mb-0"
                                  >
                                    <InputNumber
                                      min={0}
                                      step={5000}
                                      placeholder="Đơn giá (VNĐ)"
                                      className="w-full"
                                      formatter={v => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                                      parser={v => (v ? Number(v.replace(/,/g, '')) : 0) as any}
                                    />
                                  </Form.Item>
                                </Col>
                                <Col span={2} className="text-center">
                                  {fields.length > 1 && (
                                    <Button type="text" danger onClick={() => remove(name)} icon={<Trash2 size={15} />} />
                                  )}
                                </Col>
                              </Row>
                            );
                          })}
                          <Button
                            type="dashed"
                            onClick={() => {
                              const usedIds = currentFormItems.map((it: any) => it?.supplyItemId).filter(Boolean);
                              const nextItem = availableDamagedItems.find(d => !usedIds.includes(d.itemId));
                              if (nextItem) {
                                add({
                                  supplyItemId: nextItem.itemId,
                                  quantity: Math.min(1, nextItem.damagedQuantity || 1),
                                  unitPrice: 50000
                                });
                              } else {
                                add();
                              }
                            }}
                            disabled={fields.length >= availableDamagedItems.length || availableDamagedItems.length === 0}
                            block
                            icon={<Plus size={14} />}
                          >
                            {fields.length >= availableDamagedItems.length && availableDamagedItems.length > 0
                              ? 'Đã chọn hết tất cả các loại vật tư hỏng hiện có trong kho'
                              : '+ Thêm loại vật tư hỏng xuất bán'}
                          </Button>
                        </div>
                      );
                    }}
                  </Form.List>
                </div>
              );
            }}
          </Form.Item>

          {/* Phía cuối của phiếu bán có tổng số tiền thu được */}
          <Form.Item noStyle shouldUpdate>
            {() => {
              const currentItems = scrapSaleForm.getFieldValue('items') || [];
              const totalAmount = currentItems.reduce((sum: number, it: any) => {
                const q = Number(it?.quantity) || 0;
                const p = Number(it?.unitPrice) || 0;
                return sum + (q * p);
              }, 0);

              return (
                <div className="mt-4 p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                  <div>
                    <div className="text-xs text-emerald-800 font-semibold uppercase tracking-wider">
                      Tổng số tiền thu được của lần xuất vật tư hỏng đi bán này:
                    </div>
                    <div className="text-2xl font-black text-emerald-700 mt-0.5">
                      +{totalAmount.toLocaleString('vi-VN')} VNĐ
                    </div>
                  </div>
                  <Tag color="success" className="font-bold text-sm px-3 py-1">
                    Đã chọn {currentItems.length} mặt hàng
                  </Tag>
                </div>
              );
            }}
          </Form.Item>

          <div className="flex justify-end gap-2 pt-4 border-t mt-4">
            <Button onClick={() => setIsScrapSaleModalOpen(false)}>Hủy</Button>
            <Button type="primary" htmlType="submit" className="bg-amber-600 hover:bg-amber-700 font-bold">
              Gửi Phiếu Xuất Bán Chờ Kế Toán Duyệt
            </Button>
          </div>
        </Form>
      </Modal>

      {/* ================= MODAL CHI TIẾT PHIẾU XUẤT NHẬP ================= */}
      <Modal
        title={`Chi tiết phiếu: ${selectedTicketDetail?.ticketCode}`}
        open={isTicketDetailOpen}
        onCancel={() => setIsTicketDetailOpen(false)}
        footer={[
          <Button key="close" onClick={() => setIsTicketDetailOpen(false)}>
            Đóng
          </Button>
        ]}
        width={650}
      >
        {selectedTicketDetail && (
          <div className="space-y-4 pt-2">
            <div className="grid grid-cols-2 gap-3 bg-gray-50 p-3 rounded-xl border text-xs">
              <div><span className="font-semibold text-gray-600">Loại phiếu:</span> {selectedTicketDetail.ticketType === 'IMPORT' ? 'Nhập kho NCC' : 'Xuất cấp phát bưu cục'}</div>
              <div><span className="font-semibold text-gray-600">Kho thực hiện:</span> {selectedTicketDetail.warehouseName || selectedTicketDetail.warehouse?.name || 'Kho Tổng'}</div>
              <div><span className="font-semibold text-gray-600">Nơi nhận/NCC:</span> {selectedTicketDetail.targetPostOfficeName || selectedTicketDetail.partnerOrSupplier || 'N/A'}</div>
              <div><span className="font-semibold text-gray-600">Người lập:</span> {selectedTicketDetail.creatorName}</div>
              <div>
                <span className="font-semibold text-gray-600">Trạng thái:</span>{' '}
                {selectedTicketDetail.status === 'CHO_XAC_NHAN' ? (
                  <Tag color="orange">Chờ bưu cục nhận đủ</Tag>
                ) : (
                  <Tag color="green">Đã nhận đủ / Hoàn tất (Khóa sửa)</Tag>
                )}
              </div>
              <div>
                <span className="font-semibold text-gray-600">Người nhận đủ:</span>{' '}
                {selectedTicketDetail.receivedByName
                  ? `${selectedTicketDetail.receivedByName} (${selectedTicketDetail.receivedAt ? new Date(selectedTicketDetail.receivedAt).toLocaleString('vi-VN') : ''})`
                  : 'Chưa có'}
              </div>
              <div className="col-span-2"><span className="font-semibold text-gray-600">Lý do:</span> {selectedTicketDetail.reason || 'N/A'}</div>
              {selectedTicketDetail.receivedNotes && (
                <div className="col-span-2"><span className="font-semibold text-gray-600">Ghi chú nhận:</span> {selectedTicketDetail.receivedNotes}</div>
              )}
            </div>

            {selectedTicketDetail.status === 'COMPLETED' && (
              <div className="p-2.5 bg-green-50 text-green-800 rounded-lg text-xs border border-green-200 flex items-center gap-2">
                <CheckCircle2 size={16} className="text-green-600 shrink-0" />
                <span>Phiếu này đã hoàn thành và được khóa bảo vệ. Thông tin phiếu không thể chỉnh sửa.</span>
              </div>
            )}

            <Table
              dataSource={selectedTicketDetail.items || []}
              rowKey="id"
              pagination={false}
              size="small"
              columns={[
                { title: 'Tên vật tư', dataIndex: 'itemName', key: 'itemName' },
                { title: 'Mã VT', dataIndex: 'itemCode', key: 'itemCode', render: (c: string) => <span className="font-mono">{c}</span> },
                { title: 'ĐVT', dataIndex: 'unit', key: 'unit' },
                { title: 'Số lượng', dataIndex: 'quantity', key: 'quantity', render: (q: number) => <span className="font-bold">{q}</span> },
                { title: 'Đơn giá', dataIndex: 'unitPrice', key: 'unitPrice', render: (p: number) => p ? Number(p).toLocaleString('vi-VN') + ' đ' : '—' }
              ]}
            />
          </div>
        )}
      </Modal>

      {/* ================= MODAL TỪ CHỐI DUYỆT PHIẾU XUẤT BÁN ================= */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-rose-700 font-bold">
            <XCircle size={20} />
            Từ chối duyệt phiếu xuất bán phế liệu
          </div>
        }
        open={rejectScrapModalOpen}
        onCancel={() => {
          setRejectScrapModalOpen(false);
          setSelectedScrapForReject(null);
          setRejectReason('');
        }}
        onOk={handleConfirmRejectScrap}
        okText="Xác nhận từ chối"
        cancelText="Hủy"
        okButtonProps={{ danger: true, className: 'font-bold' }}
      >
        <div className="space-y-3 py-2">
          <p className="text-sm">
            Bạn có chắc chắn muốn từ chối phê duyệt phiếu xuất bán phế liệu{' '}
            <span className="font-mono font-bold text-amber-800">{selectedScrapForReject?.saleCode}</span>?
          </p>
          <div>
            <label className="text-xs font-semibold text-gray-700 block mb-1">
              Lý do từ chối <span className="text-red-500">*</span>:
            </label>
            <Input.TextArea
              rows={3}
              value={rejectReason}
              onChange={e => setRejectReason(e.target.value)}
              placeholder="Nhập lý do từ chối (e.g. Đơn giá thu hồi chưa hợp lý, đề nghị kho đàm phán lại với bên ve chai...)"
            />
          </div>
        </div>
      </Modal>

      {/* ================= MODAL BÀN GIAO TIỀN CHO KẾ TOÁN ================= */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-amber-700 font-bold">
            <DollarSign size={20} />
            Bàn giao tiền bán phế liệu cho Kế toán
          </div>
        }
        open={transferMoneyModalOpen}
        onCancel={() => {
          setTransferMoneyModalOpen(false);
          setSelectedScrapForTransfer(null);
          setTransferNotes('');
        }}
        onOk={handleConfirmTransferMoney}
        okText="Xác nhận đã bàn giao tiền"
        cancelText="Hủy"
        okButtonProps={{ className: 'bg-amber-600 hover:bg-amber-700 font-bold' }}
      >
        <div className="space-y-3 py-2">
          <div className="bg-amber-50 p-3 rounded-xl border border-amber-200 text-xs text-amber-900 space-y-1">
            <div>• Mã phiếu bán: <b className="font-mono text-amber-800">{selectedScrapForTransfer?.saleCode}</b></div>
            <div>• Kho xuất bán: <b>{selectedScrapForTransfer?.warehouseName}</b></div>
            <div>• Bên thu mua: <b>{selectedScrapForTransfer?.buyerName}</b></div>
            <div>
              • Tổng số tiền bán cần nộp về Kế toán:{' '}
              <b className="text-emerald-700 text-sm">
                +{Number(selectedScrapForTransfer?.totalAmount || 0).toLocaleString('vi-VN')} VNĐ
              </b>
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-700 block mb-1">
              Ghi chú bàn giao tiền cho Kế toán:
            </label>
            <Input.TextArea
              rows={3}
              value={transferNotes}
              onChange={e => setTransferNotes(e.target.value)}
              placeholder="Nhập hình thức giao tiền (Tiền mặt đã nộp tại phòng KT / Đã chuyển khoản vào STK công ty kèm mã giao dịch...)"
            />
          </div>
        </div>
      </Modal>

      {/* ================= MODAL KẾ TOÁN XÁC NHẬN NHẬN TIỀN & TẠO PHIẾU THU ================= */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-emerald-700 font-bold">
            <CheckCircle2 size={20} />
            Kế toán xác nhận nhận đủ tiền & Tạo Phiếu Thu
          </div>
        }
        open={confirmPaymentModalOpen}
        onCancel={() => {
          setConfirmPaymentModalOpen(false);
          setSelectedScrapForPayment(null);
          setConfirmPaymentNotes('');
        }}
        onOk={handleConfirmPayment}
        okText="Xác nhận đã nhận đủ tiền & Tạo Phiếu Thu"
        cancelText="Hủy"
        okButtonProps={{ className: 'bg-emerald-600 hover:bg-emerald-700 font-bold' }}
      >
        <div className="space-y-3 py-2">
          <div className="bg-emerald-50 p-3.5 rounded-xl border border-emerald-200 text-xs text-emerald-950 space-y-1.5">
            <div>• Mã phiếu bán: <b className="font-mono text-amber-800">{selectedScrapForPayment?.saleCode}</b></div>
            <div>• Bên thu mua: <b>{selectedScrapForPayment?.buyerName}</b></div>
            <div>
              • Số tiền bán phế liệu thực nhận:{' '}
              <b className="text-emerald-700 text-base">
                +{Number(selectedScrapForPayment?.totalAmount || 0).toLocaleString('vi-VN')} VNĐ
              </b>
            </div>
            {selectedScrapForPayment?.moneyTransferNotes && (
              <div>• Ghi chú từ quản lý kho: <i className="text-gray-600">"{selectedScrapForPayment.moneyTransferNotes}"</i></div>
            )}
            <div className="text-amber-800 pt-1 font-semibold text-xs border-t border-emerald-200 mt-2">
              ⚡ Hệ thống sẽ <b>tự động sinh Phiếu Thu (+{Number(selectedScrapForPayment?.totalAmount || 0).toLocaleString('vi-VN')} đ)</b> ghi nhận vào quỹ công ty và <b>khóa vĩnh viễn phiếu bán này (không thể sửa đổi nữa)</b> theo đúng chuẩn kế toán.
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-gray-700 block mb-1">Phương thức nhận tiền:</label>
            <Select
              value={confirmPaymentMethod}
              onChange={setConfirmPaymentMethod}
              className="w-full"
              options={[
                { label: '💵 Tiền mặt (Cash)', value: 'CASH' },
                { label: '🏦 Chuyển khoản ngân hàng (Bank Transfer)', value: 'BANK_TRANSFER' }
              ]}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-gray-700 block mb-1">Ghi chú xác nhận thu tiền:</label>
            <Input.TextArea
              rows={2}
              value={confirmPaymentNotes}
              onChange={e => setConfirmPaymentNotes(e.target.value)}
              placeholder="e.g. Kế toán đã kiểm đếm đủ tiền mặt nhập quỹ công ty."
            />
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default SupplyManagementPage;
