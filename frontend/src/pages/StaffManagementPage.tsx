import React, { useState, useEffect, useRef } from 'react';
import dayjs from 'dayjs';
import {
  Table,
  Card,
  Button,
  Modal,
  Drawer,
  Form,
  Input,
  Select,
  Tag,
  Space,
  message,
  Popconfirm,
  Row,
  Col,
  Alert,
  Tabs,
  Badge,
  DatePicker,
  Descriptions,
  Image,
  Divider,
} from 'antd';
import {
  Users,
  UserPlus,
  Edit2,
  Shield,
  MapPin,
  Building2,
  CheckCircle,
  XCircle,
  Camera,
  Upload,
  Smartphone,
  AlertTriangle,
  ShieldCheck,
  FileText,
  Bike,
  Eye,
  Check,
  X,
  Trash2,
  Lock,
  Unlock,
} from 'lucide-react';
import { staffApi } from '../api/staff';
import { locationApi } from '../api/location';
import { authApi } from '../api/auth';
import { attendanceApi } from '../api/attendance';
import { roleApi, RoleItem } from '../api/role';
import {
  StaffUser,
  Province,
  Warehouse,
  CreateStaffRequest,
  UpdateStaffRequest,
  EmployeeProfile,
  StaffProfileSummary,
} from '../types';
import { useAuth } from '../context/AuthContext';

const extractProfile = (item: StaffProfileSummary): EmployeeProfile => {
  const nested = item.employeeProfile || item.profile;
  return {
    ...(nested || {}),
    userId: item.userId,
    username: item.username,
    fullName: item.fullName,
    phoneNumber: item.phoneNumber,
    email: item.email,
    approvalStatus: item.approvalStatus || nested?.approvalStatus,
    roles: item.roles || nested?.roles,
    citizenId: nested?.citizenId ?? item.citizenId,
    dateOfBirth: nested?.dateOfBirth ?? item.dateOfBirth,
    permanentAddress: nested?.permanentAddress ?? item.permanentAddress,
    emergencyContactName: nested?.emergencyContactName ?? item.emergencyContactName,
    emergencyContactPhone: nested?.emergencyContactPhone ?? item.emergencyContactPhone,
    driverLicenseNumber: nested?.driverLicenseNumber ?? item.driverLicenseNumber,
    driverLicenseClass: nested?.driverLicenseClass ?? item.driverLicenseClass,
    vehiclePlate: nested?.vehiclePlate ?? item.vehiclePlate,
    vehicleBrand: nested?.vehicleBrand ?? item.vehicleBrand,
    idCardFrontUrl: nested?.idCardFrontUrl ?? item.idCardFrontUrl,
    idCardBackUrl: nested?.idCardBackUrl ?? item.idCardBackUrl,
    driverLicenseUrl: nested?.driverLicenseUrl ?? item.driverLicenseUrl,
    criminalRecordUrl: nested?.criminalRecordUrl ?? item.criminalRecordUrl,
    rejectionReason: nested?.rejectionReason ?? item.rejectionReason,
    approvedAt: nested?.approvedAt ?? item.approvedAt,
  };
};

export const StaffManagementPage: React.FC = () => {
  const { user, updateUser } = useAuth();
  const [staffList, setStaffList] = useState<StaffUser[]>([]);
  const [assignableRoles, setAssignableRoles] = useState<string[]>([]);
  const [allRoles, setAllRoles] = useState<RoleItem[]>([]);
  const [isRoleModalOpen, setIsRoleModalOpen] = useState<boolean>(false);
  const [addingRole, setAddingRole] = useState<boolean>(false);
  const [roleForm] = Form.useForm();
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loadingWarehouses, setLoadingWarehouses] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingStaff, setEditingStaff] = useState<StaffUser | null>(null);
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string | undefined>(undefined);
  const [form] = Form.useForm();
  const selectedRole = Form.useWatch('role', form);

  // State quản lý FaceID cho nhân viên
  const [faceModalOpen, setFaceModalOpen] = useState<boolean>(false);
  const [selectedStaffForFace, setSelectedStaffForFace] = useState<StaffUser | null>(null);
  const [capturedFacePhoto, setCapturedFacePhoto] = useState<string | null>(null);
  const [faceModalLoading, setFaceModalLoading] = useState<boolean>(false);
  const [faceCameraActive, setFaceCameraActive] = useState<boolean>(false);
  const faceVideoRef = useRef<HTMLVideoElement | null>(null);
  const faceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const faceFileInputRef = useRef<HTMLInputElement | null>(null);
  const faceUploadInputRef = useRef<HTMLInputElement | null>(null);

  // Tabs & Hồ sơ Nhân viên / Duyệt Tài xế Hỏa tốc
  const [activeTab, setActiveTab] = useState<string>('staff');
  const [staffProfiles, setStaffProfiles] = useState<StaffProfileSummary[]>([]);
  const [profilesLoading, setProfilesLoading] = useState<boolean>(false);
  const [profileSearch, setProfileSearch] = useState<string>('');
  const [profileDrawerOpen, setProfileDrawerOpen] = useState<boolean>(false);
  const [editingProfileUser, setEditingProfileUser] = useState<StaffProfileSummary | null>(null);
  const [savingProfile, setSavingProfile] = useState<boolean>(false);
  const [profileForm] = Form.useForm();

  // Duyệt tài xế Hỏa tốc
  const [driverApprovalFilter, setDriverApprovalFilter] = useState<string>('ALL');
  const [driverDetailModalOpen, setDriverDetailModalOpen] = useState<boolean>(false);
  const [selectedDriver, setSelectedDriver] = useState<StaffProfileSummary | null>(null);
  const [rejectModalOpen, setRejectModalOpen] = useState<boolean>(false);
  const [rejectTargetDriver, setRejectTargetDriver] = useState<StaffProfileSummary | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState<string>('');
  const [approvingAction, setApprovingAction] = useState<boolean>(false);
  const [deletingDriverProfile, setDeletingDriverProfile] = useState<boolean>(false);

  const userRoles = user?.roles || [];
  const isAdmin = userRoles.includes('ROLE_ADMIN');
  const isBranchManager = userRoles.includes('ROLE_BRANCH_MANAGER');
  const isPostOfficeManager = userRoles.includes('ROLE_POST_OFFICE_MANAGER');

  // Đảm bảo thông tin managedProvinceId và nạp sẵn bưu cục cho Branch Manager
  useEffect(() => {
    const ensureUserDataAndWarehouses = async () => {
      let provId = user?.managedProvinceId;
      if (!provId && (isBranchManager || isPostOfficeManager)) {
        try {
          const freshUser = await authApi.getCurrentUser();
          if (freshUser?.managedProvinceId) {
            provId = freshUser.managedProvinceId;
            updateUser(freshUser);
          }
        } catch (e) {
          console.error('Lỗi làm mới thông tin tài khoản:', e);
        }
      }

      if (provId) {
        loadWarehousesForProvince(provId);
      }
    };

    ensureUserDataAndWarehouses();
  }, [isBranchManager, isPostOfficeManager, user?.managedProvinceId]);

  // Khi chọn vai trò Quản lý chi nhánh thì tự động xóa gán bưu cục lẻ
  useEffect(() => {
    if (selectedRole === 'ROLE_BRANCH_MANAGER') {
      form.setFieldsValue({ assignedPostOfficeId: undefined });
    }
  }, [selectedRole]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [staffData, rolesData, provData, allRolesRes] = await Promise.all([
        staffApi.getStaffList(selectedRoleFilter),
        staffApi.getAssignableRoles(),
        locationApi.getProvinces(),
        roleApi.getAllRoles(),
      ]);
      setStaffList(staffData);
      setAssignableRoles(rolesData);
      setProvinces(provData);
      if (allRolesRes?.data) {
        setAllRoles(allRolesRes.data);
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi tải danh sách nhân viên!');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateRole = async (values: { roleName: string; description: string }) => {
    setAddingRole(true);
    try {
      await roleApi.createRole(values);
      message.success('Thêm vai trò mới thành công! Bạn có thể phân quyền vai trò này ngay.');
      roleForm.resetFields();
      const [rolesRes, assignable] = await Promise.all([
        roleApi.getAllRoles(),
        staffApi.getAssignableRoles()
      ]);
      if (rolesRes?.data) setAllRoles(rolesRes.data);
      setAssignableRoles(assignable);
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể tạo vai trò mới');
    } finally {
      setAddingRole(false);
    }
  };

  const handleDeleteRole = async (roleId: number) => {
    try {
      await roleApi.deleteRole(roleId);
      message.success('Đã xóa vai trò thành công!');
      const [rolesRes, assignable] = await Promise.all([
        roleApi.getAllRoles(),
        staffApi.getAssignableRoles()
      ]);
      if (rolesRes?.data) setAllRoles(rolesRes.data);
      setAssignableRoles(assignable);
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể xóa vai trò');
    }
  };

  const loadStaffProfiles = async () => {
    setProfilesLoading(true);
    try {
      const list = await staffApi.getStaffProfiles();
      setStaffProfiles(list || []);
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể tải danh sách hồ sơ nhân viên!');
    } finally {
      setProfilesLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    loadStaffProfiles();
  }, [selectedRoleFilter]);

  const handleOpenProfileDrawer = async (record: StaffProfileSummary) => {
    setEditingProfileUser(record);
    const extracted = extractProfile(record);
    profileForm.resetFields();
    profileForm.setFieldsValue({
      citizenId: extracted.citizenId || '',
      dateOfBirth: extracted.dateOfBirth ? dayjs(extracted.dateOfBirth) : undefined,
      permanentAddress: extracted.permanentAddress || '',
      emergencyContactName: extracted.emergencyContactName || '',
      emergencyContactPhone: extracted.emergencyContactPhone || '',
      driverLicenseNumber: extracted.driverLicenseNumber || '',
      driverLicenseClass: extracted.driverLicenseClass || '',
      vehiclePlate: extracted.vehiclePlate || '',
      vehicleBrand: extracted.vehicleBrand || '',
      idCardFrontUrl: extracted.idCardFrontUrl || '',
      idCardBackUrl: extracted.idCardBackUrl || '',
      driverLicenseUrl: extracted.driverLicenseUrl || '',
      criminalRecordUrl: extracted.criminalRecordUrl || '',
    });
    setProfileDrawerOpen(true);

    try {
      const fresh = await staffApi.getStaffProfile(record.userId);
      if (fresh) {
        profileForm.setFieldsValue({
          citizenId: fresh.citizenId || '',
          dateOfBirth: fresh.dateOfBirth ? dayjs(fresh.dateOfBirth) : undefined,
          permanentAddress: fresh.permanentAddress || '',
          emergencyContactName: fresh.emergencyContactName || '',
          emergencyContactPhone: fresh.emergencyContactPhone || '',
          driverLicenseNumber: fresh.driverLicenseNumber || '',
          driverLicenseClass: fresh.driverLicenseClass || '',
          vehiclePlate: fresh.vehiclePlate || '',
          vehicleBrand: fresh.vehicleBrand || '',
          idCardFrontUrl: fresh.idCardFrontUrl || '',
          idCardBackUrl: fresh.idCardBackUrl || '',
          driverLicenseUrl: fresh.driverLicenseUrl || '',
          criminalRecordUrl: fresh.criminalRecordUrl || '',
        });
      }
    } catch {
      // ignore if profile has not been created yet
    }
  };

  const handleSaveProfile = async (values: any) => {
    if (!editingProfileUser) return;
    setSavingProfile(true);
    try {
      await staffApi.upsertStaffProfile(editingProfileUser.userId, {
        citizenId: values.citizenId,
        dateOfBirth: values.dateOfBirth ? dayjs(values.dateOfBirth).format('YYYY-MM-DD') : undefined,
        permanentAddress: values.permanentAddress,
        emergencyContactName: values.emergencyContactName,
        emergencyContactPhone: values.emergencyContactPhone,
        driverLicenseNumber: values.driverLicenseNumber,
        driverLicenseClass: values.driverLicenseClass,
        vehiclePlate: values.vehiclePlate,
        vehicleBrand: values.vehicleBrand,
        idCardFrontUrl: values.idCardFrontUrl,
        idCardBackUrl: values.idCardBackUrl,
        driverLicenseUrl: values.driverLicenseUrl,
        criminalRecordUrl: values.criminalRecordUrl,
      });
      message.success(`Đã lưu hồ sơ (sơ yếu lý lịch) cho ${editingProfileUser.fullName}`);
      setProfileDrawerOpen(false);
      loadStaffProfiles();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể lưu hồ sơ nhân viên!');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleApproveDriver = async (driver: StaffProfileSummary) => {
    setApprovingAction(true);
    try {
      await staffApi.approveInstantDriver(driver.userId, 'APPROVE');
      setStaffProfiles((prev) =>
        prev.map((item) =>
          item.userId === driver.userId
            ? {
                ...item,
                approvalStatus: 'APPROVED',
                isActive: true,
                profile: item.profile ? { ...item.profile, approvalStatus: 'APPROVED', rejectionReason: undefined } : item.profile,
                employeeProfile: item.employeeProfile ? { ...item.employeeProfile, approvalStatus: 'APPROVED', rejectionReason: undefined } : item.employeeProfile,
              }
            : item
        )
      );
      setSelectedDriver((prev) =>
        prev && prev.userId === driver.userId ? { ...prev, approvalStatus: 'APPROVED', isActive: true } : prev
      );
      message.success(`Đã DUYỆT tài xế Hỏa tốc: ${driver.fullName}`);
      setDriverDetailModalOpen(false);
      await Promise.all([loadStaffProfiles(), loadData()]);
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể duyệt tài xế!');
    } finally {
      setApprovingAction(false);
    }
  };

  const handleOpenRejectModal = (driver: StaffProfileSummary) => {
    setRejectTargetDriver(driver);
    setRejectionReasonInput('');
    setRejectModalOpen(true);
  };

  const handleConfirmRejectDriver = async () => {
    if (!rejectTargetDriver) return;
    if (!rejectionReasonInput.trim()) {
      message.warning('Vui lòng nhập lý do từ chối hồ sơ tài xế!');
      return;
    }
    setApprovingAction(true);
    const reasonText = rejectionReasonInput.trim();
    const targetId = rejectTargetDriver.userId;
    try {
      await staffApi.approveInstantDriver(targetId, 'REJECT', reasonText);
      setStaffProfiles((prev) =>
        prev.map((item) =>
          item.userId === targetId
            ? {
                ...item,
                approvalStatus: 'REJECTED',
                isActive: false,
                rejectionReason: reasonText,
                profile: item.profile ? { ...item.profile, approvalStatus: 'REJECTED', rejectionReason: reasonText } : item.profile,
                employeeProfile: item.employeeProfile ? { ...item.employeeProfile, approvalStatus: 'REJECTED', rejectionReason: reasonText } : item.employeeProfile,
              }
            : item
        )
      );
      setSelectedDriver((prev) =>
        prev && prev.userId === targetId ? { ...prev, approvalStatus: 'REJECTED', isActive: false, rejectionReason: reasonText } : prev
      );
      message.success(`Đã từ chối hồ sơ tài xế ${rejectTargetDriver.fullName}`);
      setRejectModalOpen(false);
      setDriverDetailModalOpen(false);
      await Promise.all([loadStaffProfiles(), loadData()]);
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể từ chối hồ sơ tài xế!');
    } finally {
      setApprovingAction(false);
    }
  };

  const handleDeleteDriverProfile = async (driver: StaffProfileSummary) => {
    setDeletingDriverProfile(true);
    try {
      await staffApi.deleteDriverProfile(driver.userId);
      message.success(`Đã xóa hồ sơ tài xế ${driver.fullName}. Tài xế có thể đăng ký lại với thông tin mới.`);
      if (selectedDriver?.userId === driver.userId) {
        setDriverDetailModalOpen(false);
        setSelectedDriver(null);
      }
      await Promise.all([loadStaffProfiles(), loadData()]);
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể xóa hồ sơ tài xế!');
    } finally {
      setDeletingDriverProfile(false);
    }
  };

  const handleToggleStaffAccountStatus = async (
    userId: number,
    fullName: string,
    currentActive?: boolean,
    roles?: string[]
  ) => {
    if (roles?.includes('ROLE_ADMIN')) {
      message.warning('Không thể khóa tài khoản Quản trị viên (ROLE_ADMIN)!');
      return;
    }
    try {
      const updated = await staffApi.toggleStaffStatus(userId);
      const nextActive = updated?.isActive ?? !currentActive;
      setStaffList((prev) => prev.map((s) => (s.id === userId ? { ...s, isActive: nextActive } : s)));
      setStaffProfiles((prev) =>
        prev.map((p) => (p.userId === userId ? { ...p, isActive: nextActive } : p))
      );
      message.success(
        nextActive
          ? `Đã MỞ KHÓA tài khoản nhân sự: ${fullName}`
          : `Đã KHÓA tài khoản nhân sự: ${fullName}`
      );
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể đổi trạng thái tài khoản!');
    }
  };

  const loadWarehousesForProvince = async (provId?: number) => {
    if (!provId) {
      setWarehouses([]);
      return;
    }
    setLoadingWarehouses(true);
    try {
      const list = await locationApi.getWarehouses(provId);
      setWarehouses(list);
    } catch (e) {
      console.error('Lỗi nạp bưu cục theo tỉnh:', e);
    } finally {
      setLoadingWarehouses(false);
    }
  };

  const handleOpenFaceModal = (staff: StaffUser) => {
    setSelectedStaffForFace(staff);
    setCapturedFacePhoto(null);
    setFaceModalOpen(true);
    setTimeout(() => {
      startFaceCamera();
    }, 400);
  };

  const startFaceCamera = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setFaceCameraActive(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
      });
      if (faceVideoRef.current) {
        faceVideoRef.current.srcObject = stream;
        setFaceCameraActive(true);
      }
    } catch (e) {
      console.warn('Không thể mở camera:', e);
      setFaceCameraActive(false);
    }
  };

  const stopFaceCamera = () => {
    if (faceVideoRef.current && faceVideoRef.current.srcObject) {
      const stream = faceVideoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((t) => t.stop());
      faceVideoRef.current.srcObject = null;
    }
    setFaceCameraActive(false);
  };

  const captureFacePhoto = () => {
    if (faceVideoRef.current && faceCanvasRef.current) {
      const video = faceVideoRef.current;
      const canvas = faceCanvasRef.current;
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUri = canvas.toDataURL('image/jpeg', 0.85);
        setCapturedFacePhoto(dataUri);
        message.success('Đã chụp ảnh khuôn mặt thành công!');
      }
    }
  };

  const handleFaceFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setCapturedFacePhoto(ev.target?.result as string);
      message.success('Đã nạp ảnh khuôn mặt thành công!');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveFaceProfile = async () => {
    if (!selectedStaffForFace || !capturedFacePhoto) {
      message.warning('Vui lòng chụp hoặc tải ảnh khuôn mặt trước khi lưu!');
      return;
    }
    setFaceModalLoading(true);
    try {
      await attendanceApi.registerFaceByManager(selectedStaffForFace.id, {
        facePhotoBase64: capturedFacePhoto,
      });
      message.success(`🎉 Đã cập nhật hồ sơ FaceID thành công cho nhân viên ${selectedStaffForFace.fullName}!`);
      setFaceModalOpen(false);
      stopFaceCamera();
      await Promise.all([loadData(), loadStaffProfiles()]);
    } catch (e: any) {
      message.error(e.response?.data?.message || e.message || 'Lỗi khi cập nhật FaceID!');
    } finally {
      setFaceModalLoading(false);
    }
  };

  const handleOpenCreateModal = async () => {
    setEditingStaff(null);
    form.resetFields();
    const defaultRole = assignableRoles.length > 0 ? assignableRoles[0] : 'ROLE_POST_OFFICE_MANAGER';

    let branchOrPoProvId = (isBranchManager || isPostOfficeManager) ? user?.managedProvinceId : undefined;

    // Nếu chưa có managedProvinceId trong local state, tải ngay từ API
    if (!branchOrPoProvId && (isBranchManager || isPostOfficeManager)) {
      try {
        const freshUser = await authApi.getCurrentUser();
        if (freshUser?.managedProvinceId) {
          branchOrPoProvId = freshUser.managedProvinceId;
          updateUser(freshUser);
        }
      } catch (e) {
        console.error('Lỗi lấy thông tin tỉnh:', e);
      }
    }

    form.setFieldsValue({
      role: defaultRole,
      password: 'Password@123',
      managedProvinceId: branchOrPoProvId,
      assignedPostOfficeId: isPostOfficeManager ? user?.assignedPostOfficeId : undefined,
    });

    if (branchOrPoProvId) {
      loadWarehousesForProvince(branchOrPoProvId);
    } else {
      setWarehouses([]);
    }

    setIsModalOpen(true);
  };

  const handleOpenEditModal = (record: StaffUser) => {
    setEditingStaff(record);
    const primaryRole = record.roles && record.roles.length > 0 ? record.roles[0] : undefined;
    form.setFieldsValue({
      username: record.username,
      fullName: record.fullName,
      phoneNumber: record.phoneNumber,
      email: record.email,
      role: primaryRole,
      managedProvinceId: record.managedProvinceId,
      assignedPostOfficeId: primaryRole === 'ROLE_BRANCH_MANAGER' ? undefined : record.assignedPostOfficeId,
      isActive: record.isActive,
    });
    if (record.managedProvinceId) {
      loadWarehousesForProvince(record.managedProvinceId);
    } else {
      setWarehouses([]);
    }
    setIsModalOpen(true);
  };

  const handleProvinceChangeInModal = (provId?: number) => {
    form.setFieldsValue({ assignedPostOfficeId: undefined });
    loadWarehousesForProvince(provId);
  };

  const handleSubmit = async (values: any) => {
    try {
      const provId = (isBranchManager || isPostOfficeManager) && user?.managedProvinceId
        ? user.managedProvinceId
        : values.managedProvinceId;

      // Quản lý chi nhánh quản lý toàn bộ các bưu cục thuộc chi nhánh, không gán bưu cục lẻ
      const assignedPoId = values.role === 'ROLE_BRANCH_MANAGER' ? undefined : values.assignedPostOfficeId;

      const selectedWh = warehouses.find((w) => w.id === assignedPoId);
      const prov = provinces.find((p) => p.id === provId);

      if (editingStaff) {
        const updateReq: UpdateStaffRequest = {
          fullName: values.fullName,
          phoneNumber: values.phoneNumber,
          email: values.email,
          password: values.password || undefined,
          newPassword: values.password || undefined,
          role: values.role,
          roles: values.role ? [values.role] : [],
          managedProvinceId: provId,
          managedProvinceName: prov?.name,
          assignedPostOfficeId: assignedPoId,
          postOfficeName: selectedWh?.name,
          isActive: values.isActive,
        };
        await staffApi.updateStaff(editingStaff.id, updateReq);
        message.success('Cập nhật thông tin nhân viên thành công!');
      } else {
        const createReq: CreateStaffRequest = {
          username: values.username,
          password: values.password || 'Password@123',
          fullName: values.fullName,
          phoneNumber: values.phoneNumber,
          email: values.email,
          role: values.role,
          roles: values.role ? [values.role] : [],
          managedProvinceId: provId,
          managedProvinceName: prov?.name,
          assignedPostOfficeId: assignedPoId,
          postOfficeName: selectedWh?.name,
        };
        await staffApi.createStaff(createReq);
        message.success('Tạo mới nhân viên thành công!');
      }
      setIsModalOpen(false);
      loadData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Thao tác không thành công!');
    }
  };

  const getRoleBadge = (roleName: string) => {
    switch (roleName) {
      case 'ROLE_ADMIN':
        return <Tag color="purple">Quản trị viên</Tag>;
      case 'ROLE_BRANCH_MANAGER':
        return <Tag color="gold">Quản lý Chi nhánh</Tag>;
      case 'ROLE_POST_OFFICE_MANAGER':
        return <Tag color="cyan">Quản lý Bưu cục</Tag>;
      case 'ROLE_INVENTORY_MANAGER':
        return <Tag color="geekblue">Quản lý kho vật tư</Tag>;
      case 'ROLE_SHIPPER':
        return <Tag color="blue">Bưu tá (Shipper)</Tag>;
      case 'ROLE_WAREHOUSE_STAFF':
        return <Tag color="green">Nhân viên kho</Tag>;
      case 'ROLE_TRUCK_DRIVER':
        return <Tag color="orange">Tài xế xe tải</Tag>;
      case 'ROLE_INSTANT_DRIVER':
        return <Tag color="volcano">Tài xế Hỏa tốc</Tag>;
      case 'ROLE_ACCOUNTANT':
        return <Tag color="magenta">Kế toán viên</Tag>;
      default: {
        const found = allRoles.find(r => r.roleName === roleName);
        return <Tag color="default">{found?.description || roleName.replace('ROLE_', '')}</Tag>;
      }
    }
  };

  const columns = [
    {
      title: 'Tài khoản & Họ tên',
      key: 'user',
      render: (_: any, record: StaffUser) => (
        <div>
          <div className="font-semibold text-gray-800">{record.fullName}</div>
          <div className="text-xs text-gray-500 font-mono">@{record.username}</div>
        </div>
      ),
    },
    {
      title: 'Vai trò (Role)',
      dataIndex: 'roles',
      key: 'roles',
      render: (roles: string[]) => (
        <Space direction="vertical" size={2}>
          {roles?.map((r) => (
            <span key={r}>{getRoleBadge(r)}</span>
          ))}
        </Space>
      ),
    },
    {
      title: 'Liên hệ',
      key: 'contact',
      render: (_: any, record: StaffUser) => (
        <div className="text-sm">
          <div>{record.phoneNumber || '-'}</div>
          <div className="text-xs text-gray-400">{record.email || '-'}</div>
        </div>
      ),
    },
    {
      title: 'Phạm vi quản lý / Phụ trách',
      key: 'scope',
      render: (_: any, record: StaffUser) => (
        <div className="text-xs">
          {record.managedProvinceName && (
            <div className="flex items-center text-gray-700">
              <MapPin size={13} className="mr-1 text-red-500" />
              Tỉnh/TP: <span className="font-semibold ml-1">{record.managedProvinceName}</span>
            </div>
          )}
          {record.postOfficeName && (
            <div className="flex items-center text-gray-700 mt-1">
              <Building2 size={13} className="mr-1 text-blue-500" />
              Bưu cục: <span className="font-semibold ml-1">{record.postOfficeName}</span>
            </div>
          )}
          {!record.managedProvinceName && !record.postOfficeName && (
            <span className="text-gray-400 italic">Toàn quốc / Chưa gắn</span>
          )}
        </div>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'isActive',
      key: 'isActive',
      render: (isActive: boolean) => (
        <Tag color={isActive ? 'success' : 'default'} className="flex items-center w-fit">
          {isActive ? <CheckCircle size={12} className="mr-1" /> : <XCircle size={12} className="mr-1" />}
          {isActive ? 'Đang hoạt động' : 'Tạm khóa'}
        </Tag>
      ),
    },
    {
      title: 'Hồ sơ FaceID',
      key: 'faceId',
      render: (_: any, record: StaffUser) => {
        const canManage =
          isAdmin ||
          (isBranchManager && user?.managedProvinceId === record.managedProvinceId) ||
          (isPostOfficeManager && user?.assignedPostOfficeId === record.assignedPostOfficeId);

        return (
          <div className="space-y-1">
            {record.isFaceEnrolled ? (
              <Tag color="green" className="flex items-center gap-1 w-fit">
                <CheckCircle size={12} /> Đã có FaceID
              </Tag>
            ) : (
              <Tag color="orange" className="flex items-center gap-1 w-fit">
                <AlertTriangle size={12} /> Chưa đăng ký
              </Tag>
            )}
            {canManage && (
              <Button
                size="small"
                icon={<Camera size={12} />}
                onClick={() => handleOpenFaceModal(record)}
                className="text-xs flex items-center gap-1 text-blue-600 border-blue-200 hover:bg-blue-50"
              >
                {record.isFaceEnrolled ? 'Cập nhật ảnh' : 'Đăng ký ảnh'}
              </Button>
            )}
          </div>
        );
      },
    },
    {
      title: 'Thao tác',
      key: 'action',
      render: (_: any, record: StaffUser) => {
        if (!isAdmin) {
          return (
            <span className="text-gray-400 text-xs italic">
              Chỉ xem
            </span>
          );
        }
        const targetIsAdmin = record.roles?.includes('ROLE_ADMIN');
        return (
          <Space size="small">
            <Button
              type="link"
              icon={<Edit2 size={15} />}
              onClick={() => handleOpenEditModal(record)}
              className="text-blue-600 hover:text-blue-800 p-0"
            >
              Cập nhật
            </Button>
            {!targetIsAdmin && (
              <Popconfirm
                title={record.isActive ? 'Khóa tài khoản nhân viên?' : 'Mở khóa tài khoản nhân viên?'}
                description={
                  record.isActive
                    ? `Tạm khóa đăng nhập của ${record.fullName}?`
                    : `Khôi phục quyền đăng nhập cho ${record.fullName}?`
                }
                onConfirm={() =>
                  handleToggleStaffAccountStatus(record.id, record.fullName, record.isActive, record.roles)
                }
                okText={record.isActive ? 'Khóa' : 'Mở khóa'}
                cancelText="Hủy"
              >
                <Button
                  size="small"
                  danger={record.isActive}
                  icon={record.isActive ? <Lock size={13} /> : <Unlock size={13} />}
                  className={record.isActive ? '' : 'text-emerald-700 border-emerald-300'}
                >
                  {record.isActive ? 'Khóa' : 'Mở khóa'}
                </Button>
              </Popconfirm>
            )}
          </Space>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-gray-900 tracking-tight flex items-center">
            <Users className="mr-2 text-red-600" size={28} />
            Quản Lý Nhân Sự & Phân Quyền Vận Hành
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            Phân cấp ủy quyền: Admin quản lý toàn bộ nhân viên; Quản lý chi nhánh quản lý bưu cục và shipper trên địa bàn.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {isAdmin && (
            <Button
              icon={<Shield size={16} />}
              onClick={() => setIsRoleModalOpen(true)}
              className="border-purple-600 text-purple-700 hover:bg-purple-50 font-semibold h-10 px-4"
            >
              Quản lý Vai trò (Roles)
            </Button>
          )}
          <Button
            type="primary"
            icon={<UserPlus size={16} />}
            onClick={handleOpenCreateModal}
            className="bg-red-600 hover:bg-red-700 font-semibold h-10 px-5 shadow-sm"
          >
            Thêm nhân viên mới
          </Button>
        </div>
      </div>

      <Card className="shadow-xs border-gray-200">
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          size="large"
          items={[
            {
              key: 'staff',
              label: (
                <span className="flex items-center gap-2 font-medium">
                  <Users size={16} />
                  Danh sách & Phân quyền ({staffList.length})
                </span>
              ),
              children: (
                <div>
                  <div className="flex items-center space-x-4 mb-4">
                    <div className="text-sm font-medium text-gray-700">Lọc theo vai trò:</div>
                    <Select
                      allowClear
                      placeholder="Tất cả vai trò"
                      className="w-72"
                      value={selectedRoleFilter}
                      onChange={(val) => setSelectedRoleFilter(val)}
                      options={
                        allRoles.length > 0
                          ? allRoles.map((r) => ({
                              label: `${r.description || r.roleName} (${r.roleName})`,
                              value: r.roleName,
                            }))
                          : [
                              { label: 'Quản trị viên (ADMIN)', value: 'ROLE_ADMIN' },
                              { label: 'Quản lý kho vật tư (INVENTORY_MANAGER)', value: 'ROLE_INVENTORY_MANAGER' },
                              { label: 'Quản lý Chi nhánh (BRANCH_MANAGER)', value: 'ROLE_BRANCH_MANAGER' },
                              { label: 'Quản lý Bưu cục (POST_OFFICE_MANAGER)', value: 'ROLE_POST_OFFICE_MANAGER' },
                              { label: 'Bưu tá giao nhận (SHIPPER)', value: 'ROLE_SHIPPER' },
                              { label: 'Nhân viên kho (WAREHOUSE_STAFF)', value: 'ROLE_WAREHOUSE_STAFF' },
                              { label: 'Tài xế xe tải (TRUCK_DRIVER)', value: 'ROLE_TRUCK_DRIVER' },
                              { label: 'Tài xế Hỏa tốc (INSTANT_DRIVER)', value: 'ROLE_INSTANT_DRIVER' },
                              { label: 'Kế toán viên (ACCOUNTANT)', value: 'ROLE_ACCOUNTANT' },
                            ]
                      }
                    />
                  </div>

                  <Table
                    dataSource={staffList}
                    columns={columns}
                    rowKey="id"
                    loading={loading}
                    pagination={{ pageSize: 10 }}
                  />
                </div>
              ),
            },
            {
              key: 'profiles-post-office',
              label: (() => {
                const count = staffProfiles.filter(
                  (s) => !s.roles?.includes('ROLE_INSTANT_DRIVER')
                ).length;
                return (
                  <span className="flex items-center gap-2 font-medium">
                    <FileText size={16} />
                    Hồ sơ Nhân viên Bưu cục ({count})
                  </span>
                );
              })(),
              children: (() => {
                const officeProfiles = staffProfiles.filter(
                  (s) => !s.roles?.includes('ROLE_INSTANT_DRIVER')
                );
                const filteredOffice = officeProfiles.filter((item) => {
                  if (!profileSearch.trim()) return true;
                  const q = profileSearch.trim().toLowerCase();
                  const prof = extractProfile(item);
                  return (
                    item.fullName?.toLowerCase().includes(q) ||
                    item.username?.toLowerCase().includes(q) ||
                    item.phoneNumber?.toLowerCase().includes(q) ||
                    prof.citizenId?.toLowerCase().includes(q) ||
                    prof.vehiclePlate?.toLowerCase().includes(q)
                  );
                });
                return (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <Input.Search
                        allowClear
                        placeholder="Tìm theo họ tên, username, số CCCD, biển số xe..."
                        value={profileSearch}
                        onChange={(e) => setProfileSearch(e.target.value)}
                        style={{ maxWidth: 380 }}
                      />
                      <Button onClick={loadStaffProfiles} loading={profilesLoading}>
                        Làm mới hồ sơ
                      </Button>
                    </div>

                    <Table
                      dataSource={filteredOffice}
                      rowKey="userId"
                      loading={profilesLoading}
                      pagination={{ pageSize: 10 }}
                      className="overflow-x-auto"
                      columns={[
                        {
                          title: 'Nhân viên Bưu cục',
                          key: 'staff',
                          render: (_: any, record: StaffProfileSummary) => (
                            <div>
                              <div className="font-semibold text-gray-800">{record.fullName}</div>
                              <div className="text-xs text-gray-500 font-mono">@{record.username} • {record.phoneNumber || '-'}</div>
                              <Tag color={record.isActive ? 'success' : 'default'} className="mt-1 text-[11px]">
                                {record.isActive ? 'Đang hoạt động' : 'Tạm khóa'}
                              </Tag>
                            </div>
                          ),
                        },
                        {
                          title: 'Vai trò',
                          dataIndex: 'roles',
                          key: 'roles',
                          render: (roles: string[]) => (
                            <Space direction="vertical" size={2}>
                              {roles?.map((r) => (
                                <span key={r}>{getRoleBadge(r)}</span>
                              ))}
                            </Space>
                          ),
                        },
                        {
                          title: 'CCCD & Ngày sinh',
                          key: 'cccd',
                          render: (_: any, record: StaffProfileSummary) => {
                            const p = extractProfile(record);
                            return (
                              <div className="text-xs">
                                <div className="font-mono font-semibold text-gray-800">
                                  CCCD: {p.citizenId || <span className="text-gray-400 italic">Chưa cập nhật</span>}
                                </div>
                                <div className="text-gray-500">
                                  NS: {p.dateOfBirth ? dayjs(p.dateOfBirth).format('DD/MM/YYYY') : '-'}
                                </div>
                              </div>
                            );
                          },
                        },
                        {
                          title: 'Địa chỉ & Liên hệ khẩn cấp',
                          key: 'address',
                          render: (_: any, record: StaffProfileSummary) => {
                            const p = extractProfile(record);
                            return (
                              <div className="text-xs max-w-[220px]">
                                <div className="truncate text-gray-700" title={p.permanentAddress}>
                                  {p.permanentAddress || <span className="text-gray-400 italic">Chưa có địa chỉ</span>}
                                </div>
                                {p.emergencyContactName && (
                                  <div className="text-gray-500 mt-0.5">
                                    Khẩn cấp: {p.emergencyContactName} ({p.emergencyContactPhone || '-'})
                                  </div>
                                )}
                              </div>
                            );
                          },
                        },
                        {
                          title: 'GPLX & Phương tiện',
                          key: 'vehicle',
                          render: (_: any, record: StaffProfileSummary) => {
                            const p = extractProfile(record);
                            return (
                              <div className="text-xs">
                                <div>
                                  GPLX: <b>{p.driverLicenseNumber || '-'}</b>{' '}
                                  {p.driverLicenseClass && <Tag className="ml-1">{p.driverLicenseClass}</Tag>}
                                </div>
                                <div className="text-gray-500">
                                  Xe: {p.vehiclePlate || '-'} {p.vehicleBrand ? `(${p.vehicleBrand})` : ''}
                                </div>
                              </div>
                            );
                          },
                        },
                        {
                          title: 'Thao tác',
                          key: 'actions',
                          render: (_: any, record: StaffProfileSummary) => {
                            const targetIsAdmin = record.roles?.includes('ROLE_ADMIN');
                            return (
                              <Space size="small" wrap>
                                <Button
                                  type="link"
                                  icon={<Edit2 size={14} />}
                                  onClick={() => handleOpenProfileDrawer(record)}
                                  className="p-0 text-blue-600"
                                >
                                  Xem / Sửa
                                </Button>
                                {isAdmin && !targetIsAdmin && (
                                  <Popconfirm
                                    title={record.isActive ? 'Khóa tài khoản?' : 'Mở khóa tài khoản?'}
                                    description={
                                      record.isActive
                                        ? `Khóa đăng nhập của ${record.fullName}?`
                                        : `Mở khóa đăng nhập cho ${record.fullName}?`
                                    }
                                    onConfirm={() =>
                                      handleToggleStaffAccountStatus(
                                        record.userId,
                                        record.fullName,
                                        record.isActive,
                                        record.roles
                                      )
                                    }
                                    okText={record.isActive ? 'Khóa' : 'Mở khóa'}
                                    cancelText="Hủy"
                                  >
                                    <Button
                                      size="small"
                                      danger={Boolean(record.isActive)}
                                      icon={record.isActive ? <Lock size={12} /> : <Unlock size={12} />}
                                    >
                                      {record.isActive ? 'Khóa' : 'Mở'}
                                    </Button>
                                  </Popconfirm>
                                )}
                              </Space>
                            );
                          },
                        },
                      ]}
                    />
                  </div>
                );
              })(),
            },
            {
              key: 'profiles-instant-drivers',
              label: (() => {
                const count = staffProfiles.filter((s) =>
                  s.roles?.includes('ROLE_INSTANT_DRIVER')
                ).length;
                return (
                  <span className="flex items-center gap-2 font-medium">
                    <Bike size={16} className="text-red-600" />
                    Hồ sơ Tài xế Hỏa tốc ({count})
                  </span>
                );
              })(),
              children: (() => {
                const driverProfiles = staffProfiles.filter((s) =>
                  s.roles?.includes('ROLE_INSTANT_DRIVER')
                );
                const filteredDriverProfiles = driverProfiles.filter((item) => {
                  if (!profileSearch.trim()) return true;
                  const q = profileSearch.trim().toLowerCase();
                  const prof = extractProfile(item);
                  return (
                    item.fullName?.toLowerCase().includes(q) ||
                    item.username?.toLowerCase().includes(q) ||
                    item.phoneNumber?.toLowerCase().includes(q) ||
                    prof.citizenId?.toLowerCase().includes(q) ||
                    prof.vehiclePlate?.toLowerCase().includes(q)
                  );
                });
                return (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <Input.Search
                        allowClear
                        placeholder="Tìm tài xế theo tên, SĐT, CCCD, biển số xe..."
                        value={profileSearch}
                        onChange={(e) => setProfileSearch(e.target.value)}
                        style={{ maxWidth: 380 }}
                      />
                      <Button onClick={loadStaffProfiles} loading={profilesLoading}>
                        Làm mới hồ sơ
                      </Button>
                    </div>

                    <Table
                      dataSource={filteredDriverProfiles}
                      rowKey="userId"
                      loading={profilesLoading}
                      pagination={{ pageSize: 10 }}
                      className="overflow-x-auto"
                      columns={[
                        {
                          title: 'Tài xế Hỏa tốc',
                          key: 'driver',
                          render: (_: any, record: StaffProfileSummary) => (
                            <div>
                              <div className="font-semibold text-gray-800">{record.fullName}</div>
                              <div className="text-xs text-gray-500 font-mono">@{record.username} • {record.phoneNumber || '-'}</div>
                              <Tag color={record.isActive ? 'success' : 'default'} className="mt-1 text-[11px]">
                                {record.isActive ? 'Đang hoạt động' : 'Đang khóa'}
                              </Tag>
                            </div>
                          ),
                        },
                        {
                          title: 'CCCD & Ngày sinh',
                          key: 'cccd',
                          render: (_: any, record: StaffProfileSummary) => {
                            const p = extractProfile(record);
                            return (
                              <div className="text-xs">
                                <div className="font-mono font-semibold text-gray-800">
                                  CCCD: {p.citizenId || '-'}
                                </div>
                                <div className="text-gray-500">
                                  NS: {p.dateOfBirth ? dayjs(p.dateOfBirth).format('DD/MM/YYYY') : '-'}
                                </div>
                              </div>
                            );
                          },
                        },
                        {
                          title: 'GPLX & Phương tiện',
                          key: 'vehicle',
                          render: (_: any, record: StaffProfileSummary) => {
                            const p = extractProfile(record);
                            return (
                              <div className="text-xs">
                                <div>
                                  GPLX: <b>{p.driverLicenseNumber || '-'}</b>{' '}
                                  {p.driverLicenseClass && <Tag className="ml-1">{p.driverLicenseClass}</Tag>}
                                </div>
                                <div className="text-gray-500">
                                  Xe: {p.vehiclePlate || '-'} {p.vehicleBrand ? `(${p.vehicleBrand})` : ''}
                                </div>
                              </div>
                            );
                          },
                        },
                        {
                          title: 'Ảnh Check-in (FaceID)',
                          key: 'face',
                          render: (_: any, record: StaffProfileSummary) => {
                            const matchedStaff = staffList.find((s) => s.id === record.userId);
                            const enrolled = Boolean(matchedStaff?.isFaceEnrolled);
                            return (
                              <div className="space-y-1">
                                <Tag color={enrolled ? 'green' : 'orange'}>
                                  {enrolled ? 'Đã có FaceID' : 'Chưa có FaceID'}
                                </Tag>
                                <div>
                                  <Button
                                    size="small"
                                    icon={<Camera size={12} />}
                                    onClick={() =>
                                      handleOpenFaceModal(
                                        matchedStaff || ({
                                          id: record.userId,
                                          username: record.username,
                                          fullName: record.fullName,
                                          phoneNumber: record.phoneNumber || '',
                                          email: record.email || '',
                                          roles: record.roles || ['ROLE_INSTANT_DRIVER'],
                                          isActive: Boolean(record.isActive),
                                          isFaceEnrolled: false,
                                        } as StaffUser)
                                      )
                                    }
                                    className="text-xs text-blue-600 border-blue-200 hover:bg-blue-50"
                                  >
                                    {enrolled ? 'Cập nhật ảnh' : 'Thêm ảnh Check-in'}
                                  </Button>
                                </div>
                              </div>
                            );
                          },
                        },
                        {
                          title: 'Thao tác',
                          key: 'actions',
                          render: (_: any, record: StaffProfileSummary) => (
                            <Space size="small" wrap>
                              <Button
                                type="link"
                                icon={<Edit2 size={14} />}
                                onClick={() => handleOpenProfileDrawer(record)}
                                className="p-0 text-blue-600"
                              >
                                Xem / Sửa
                              </Button>
                              {isAdmin && (
                                <Popconfirm
                                  title={record.isActive ? 'Khóa tài khoản tài xế?' : 'Mở khóa tài khoản tài xế?'}
                                  description={
                                    record.isActive
                                      ? `Khóa tài khoản ${record.fullName}?`
                                      : `Mở khóa tài khoản ${record.fullName}?`
                                  }
                                  onConfirm={() =>
                                    handleToggleStaffAccountStatus(
                                      record.userId,
                                      record.fullName,
                                      record.isActive,
                                      record.roles
                                    )
                                  }
                                  okText={record.isActive ? 'Khóa' : 'Mở khóa'}
                                  cancelText="Hủy"
                                >
                                  <Button
                                    size="small"
                                    danger={Boolean(record.isActive)}
                                    icon={record.isActive ? <Lock size={12} /> : <Unlock size={12} />}
                                  >
                                    {record.isActive ? 'Khóa' : 'Mở'}
                                  </Button>
                                </Popconfirm>
                              )}
                            </Space>
                          ),
                        },
                      ]}
                    />
                  </div>
                );
              })(),
            },
            {
              key: 'instant-drivers',
              label: (() => {
                const pendingCount = staffProfiles.filter(
                  (s) =>
                    s.roles?.includes('ROLE_INSTANT_DRIVER') &&
                    (s.approvalStatus || extractProfile(s).approvalStatus) === 'PENDING_APPROVAL'
                ).length;
                return (
                  <span className="flex items-center gap-2 font-medium">
                    <Bike size={16} className="text-orange-600" />
                    Duyệt Tài xế Hỏa tốc
                    {pendingCount > 0 && <Badge count={pendingCount} size="small" />}
                  </span>
                );
              })(),
              children: (() => {
                const instantDrivers = staffProfiles.filter((s) =>
                  s.roles?.includes('ROLE_INSTANT_DRIVER')
                );
                const filteredDrivers = instantDrivers.filter((d) => {
                  const status = d.approvalStatus || extractProfile(d).approvalStatus || 'APPROVED';
                  return driverApprovalFilter === 'ALL' || status === driverApprovalFilter;
                });

                const getApprovalTag = (status?: string) => {
                  switch (status) {
                    case 'PENDING_APPROVAL':
                      return <Tag color="gold">Chờ duyệt (PENDING_APPROVAL)</Tag>;
                    case 'APPROVED':
                      return <Tag color="green">Đã duyệt (APPROVED)</Tag>;
                    case 'REJECTED':
                      return <Tag color="red">Đã từ chối (REJECTED)</Tag>;
                    default:
                      return <Tag color="default">{status || 'Chưa rõ'}</Tag>;
                  }
                };

                return (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-gray-50 p-3 rounded-xl">
                      <Space wrap>
                        <span className="text-sm font-medium text-gray-700">Trạng thái hồ sơ:</span>
                        <Select
                          value={driverApprovalFilter}
                          onChange={setDriverApprovalFilter}
                          style={{ width: 220 }}
                          options={[
                            { label: `Tất cả (${instantDrivers.length})`, value: 'ALL' },
                            {
                              label: `Chờ duyệt (${instantDrivers.filter((d) => (d.approvalStatus || extractProfile(d).approvalStatus) === 'PENDING_APPROVAL').length})`,
                              value: 'PENDING_APPROVAL',
                            },
                            {
                              label: `Đã duyệt (${instantDrivers.filter((d) => (d.approvalStatus || extractProfile(d).approvalStatus) === 'APPROVED').length})`,
                              value: 'APPROVED',
                            },
                            {
                              label: `Từ chối (${instantDrivers.filter((d) => (d.approvalStatus || extractProfile(d).approvalStatus) === 'REJECTED').length})`,
                              value: 'REJECTED',
                            },
                          ]}
                        />
                      </Space>
                      <Button onClick={loadStaffProfiles} loading={profilesLoading}>
                        Làm mới danh sách
                      </Button>
                    </div>

                    <Table
                      dataSource={filteredDrivers}
                      rowKey="userId"
                      loading={profilesLoading}
                      pagination={{ pageSize: 10 }}
                      className="overflow-x-auto"
                      columns={[
                        {
                          title: 'Tài xế Hỏa tốc',
                          key: 'driver',
                          render: (_: any, record: StaffProfileSummary) => (
                            <div>
                              <div className="font-semibold text-gray-800">{record.fullName}</div>
                              <div className="text-xs text-gray-500 font-mono">
                                @{record.username} • {record.phoneNumber || '-'}
                              </div>
                              {record.email && <div className="text-xs text-gray-400">{record.email}</div>}
                            </div>
                          ),
                        },
                        {
                          title: 'CCCD & GPLX',
                          key: 'docs',
                          render: (_: any, record: StaffProfileSummary) => {
                            const p = extractProfile(record);
                            return (
                              <div className="text-xs space-y-0.5">
                                <div>CCCD: <b>{p.citizenId || '-'}</b></div>
                                <div>
                                  GPLX: <b>{p.driverLicenseNumber || '-'}</b>{' '}
                                  {p.driverLicenseClass && <Tag>{p.driverLicenseClass}</Tag>}
                                </div>
                              </div>
                            );
                          },
                        },
                        {
                          title: 'Xe đăng ký',
                          key: 'vehicle',
                          render: (_: any, record: StaffProfileSummary) => {
                            const p = extractProfile(record);
                            return (
                              <div className="text-xs">
                                <div className="font-bold text-gray-800">{p.vehiclePlate || '-'}</div>
                                <div className="text-gray-500">{p.vehicleBrand || '-'}</div>
                              </div>
                            );
                          },
                        },
                        {
                          title: 'Trạng thái duyệt',
                          key: 'approvalStatus',
                          render: (_: any, record: StaffProfileSummary) => {
                            const p = extractProfile(record);
                            const st = record.approvalStatus || p.approvalStatus;
                            return (
                              <div className="space-y-1">
                                {getApprovalTag(st)}
                                {st === 'REJECTED' && p.rejectionReason && (
                                  <div className="text-xs text-red-600 max-w-[200px]">
                                    Lý do: {p.rejectionReason}
                                  </div>
                                )}
                              </div>
                            );
                          },
                        },
                        {
                          title: 'Ảnh Check-in (FaceID)',
                          key: 'faceCheckin',
                          render: (_: any, record: StaffProfileSummary) => {
                            const matchedStaff = staffList.find((s) => s.id === record.userId);
                            const enrolled = Boolean(matchedStaff?.isFaceEnrolled);
                            return (
                              <div className="space-y-1">
                                {enrolled ? (
                                  <Tag color="green" className="w-fit">Đã có FaceID</Tag>
                                ) : (
                                  <Tag color="orange" className="w-fit">Chưa có FaceID</Tag>
                                )}
                                <div>
                                  <Button
                                    size="small"
                                    icon={<Camera size={12} />}
                                    onClick={() =>
                                      handleOpenFaceModal(
                                        matchedStaff || ({
                                          id: record.userId,
                                          username: record.username,
                                          fullName: record.fullName,
                                          phoneNumber: record.phoneNumber || '',
                                          email: record.email || '',
                                          roles: record.roles || ['ROLE_INSTANT_DRIVER'],
                                          isActive: Boolean(record.isActive),
                                          isFaceEnrolled: false,
                                        } as StaffUser)
                                      )
                                    }
                                    className="text-xs text-blue-600 border-blue-200 hover:bg-blue-50"
                                  >
                                    {enrolled ? 'Cập nhật ảnh' : 'Thêm ảnh Check-in'}
                                  </Button>
                                </div>
                              </div>
                            );
                          },
                        },
                        {
                          title: 'Thao tác',
                          key: 'actions',
                          render: (_: any, record: StaffProfileSummary) => {
                            const st = String(record.approvalStatus || extractProfile(record).approvalStatus || '')
                              .trim()
                              .toUpperCase();
                            const isInstantDriver = record.roles?.includes('ROLE_INSTANT_DRIVER');
                            return (
                              <Space size="small" wrap>
                                <Button
                                  size="small"
                                  icon={<Eye size={13} />}
                                  onClick={() => {
                                    setSelectedDriver(record);
                                    setDriverDetailModalOpen(true);
                                  }}
                                >
                                  Chi tiết
                                </Button>
                                {st === 'PENDING_APPROVAL' && (
                                  <Popconfirm
                                    title="Xác nhận duyệt tài xế Hỏa tốc?"
                                    description={`Kích hoạt tài khoản và ví cho tài xế ${record.fullName}?`}
                                    onConfirm={() => handleApproveDriver(record)}
                                    okText="Duyệt"
                                    cancelText="Hủy"
                                  >
                                    <Button
                                      size="small"
                                      type="primary"
                                      icon={<Check size={13} />}
                                      loading={approvingAction}
                                      className="bg-emerald-600 hover:bg-emerald-700"
                                    >
                                      Duyệt
                                    </Button>
                                  </Popconfirm>
                                )}
                                {st === 'PENDING_APPROVAL' && (
                                  <Button
                                    size="small"
                                    danger
                                    icon={<X size={13} />}
                                    onClick={() => handleOpenRejectModal(record)}
                                  >
                                    Từ chối
                                  </Button>
                                )}
                                {isInstantDriver && (
                                  <Popconfirm
                                    title="Xóa hồ sơ tài xế Hỏa tốc?"
                                    description={`Xóa hồ sơ của ${record.fullName} để tài xế có thể đăng ký lại từ đầu?`}
                                    onConfirm={() => handleDeleteDriverProfile(record)}
                                    okText="Xóa hồ sơ"
                                    cancelText="Hủy"
                                    okButtonProps={{ danger: true }}
                                  >
                                    <Button
                                      size="small"
                                      danger
                                      ghost
                                      icon={<Trash2 size={13} />}
                                      loading={deletingDriverProfile}
                                    >
                                      Xóa hồ sơ
                                    </Button>
                                  </Popconfirm>
                                )}
                              </Space>
                            );
                          },
                        },
                      ]}
                    />
                  </div>
                );
              })(),
            },
          ]}
        />
      </Card>

      {/* Modal Thêm / Cập nhật nhân viên */}
      <Modal
        title={
          <div className="flex items-center space-x-2 text-base font-bold text-gray-800 border-b pb-3">
            <Shield className="text-red-600" size={20} />
            <span>{editingStaff ? `Cập nhật nhân viên: ${editingStaff.fullName}` : 'Thêm nhân viên mới'}</span>
          </div>
        }
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        footer={null}
        destroyOnClose
        width={650}
      >
        <Form form={form} layout="vertical" onFinish={handleSubmit} className="pt-3">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="username"
                label="Tên đăng nhập"
                rules={[{ required: true, message: 'Vui lòng nhập tên đăng nhập' }]}
              >
                <Input disabled={!!editingStaff} placeholder="e.g. shipper_hn01" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="password"
                label={editingStaff ? 'Mật khẩu mới (Bỏ trống nếu không đổi)' : 'Mật khẩu khởi tạo'}
                rules={[{ required: !editingStaff, message: 'Vui lòng nhập mật khẩu' }]}
              >
                <Input.Password placeholder="Tối thiểu 6 ký tự" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="fullName"
                label="Họ và tên"
                rules={[{ required: true, message: 'Vui lòng nhập họ và tên' }]}
              >
                <Input placeholder="Nguyễn Văn A" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="phoneNumber"
                label="Số điện thoại"
                rules={[{ required: true, message: 'Vui lòng nhập số điện thoại' }]}
              >
                <Input placeholder="0987654321" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="email" label="Email">
                <Input placeholder="staff@rikkeipost.vn" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="role"
                label="Phân quyền vai trò"
                rules={[{ required: true, message: 'Vui lòng chọn vai trò' }]}
              >
                <Select placeholder="Chọn vai trò">
                  {assignableRoles.map((r) => {
                    const matched = allRoles.find((role) => role.roleName === r);
                    let label = matched?.description;
                    if (!label) {
                      if (r === 'ROLE_ADMIN') label = 'Quản trị viên hệ thống (Admin)';
                      else if (r === 'ROLE_INVENTORY_MANAGER') label = 'Quản lý kho vật tư & trang thiết bị doanh nghiệp';
                      else if (r === 'ROLE_BRANCH_MANAGER') label = 'Quản lý Chi nhánh Tỉnh/TP';
                      else if (r === 'ROLE_POST_OFFICE_MANAGER') label = 'Quản lý Bưu cục kho vận';
                      else if (r === 'ROLE_SHIPPER') label = 'Bưu tá (Shipper)';
                      else if (r === 'ROLE_WAREHOUSE_STAFF') label = 'Nhân viên khai thác kho';
                      else if (r === 'ROLE_TRUCK_DRIVER') label = 'Tài xế xe tải trung chuyển (TRUCK_DRIVER)';
                      else if (r === 'ROLE_ACCOUNTANT') label = 'Kế toán viên / Kế toán trưởng (Accountant)';
                      else if (r === 'ROLE_MERCHANT') label = 'Khách hàng / Shop';
                      else label = r.replace('ROLE_', '');
                    }
                    return (
                      <Select.Option key={r} value={r}>
                        {label} <span className="text-gray-400 font-mono text-xs">({r})</span>
                      </Select.Option>
                    );
                  })}
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="managedProvinceId"
                label={
                  <span>
                    Chi nhánh Tỉnh/TP quản lý
                    {(isBranchManager || isPostOfficeManager) && (
                      <span className="text-xs text-red-500 font-normal ml-1">
                        (Cố định theo tài khoản của bạn)
                      </span>
                    )}
                  </span>
                }
                rules={[
                  {
                    required:
                      selectedRole === 'ROLE_BRANCH_MANAGER' ||
                      selectedRole === 'ROLE_POST_OFFICE_MANAGER',
                    message: 'Vui lòng chọn Tỉnh/Thành phố quản lý',
                  },
                ]}
              >
                <Select
                  disabled={isBranchManager || isPostOfficeManager}
                  allowClear={isAdmin}
                  showSearch
                  placeholder="Chọn tỉnh thành phụ trách"
                  onChange={handleProvinceChangeInModal}
                  filterOption={(input, option) =>
                    (option?.label ?? '').toString().toLowerCase().includes(input.toLowerCase())
                  }
                  options={provinces.map((p) => ({ label: p.name, value: p.id }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="assignedPostOfficeId"
                label={
                  <span>
                    Bưu cục / Kho trực thuộc
                    {isPostOfficeManager && (
                      <span className="text-xs text-red-500 font-normal ml-1">
                        (Cố định theo bưu cục của bạn)
                      </span>
                    )}
                    {selectedRole === 'ROLE_BRANCH_MANAGER' && (
                      <span className="text-xs text-blue-600 font-normal ml-1">
                        (Quản lý toàn bộ bưu cục)
                      </span>
                    )}
                  </span>
                }
                rules={[
                  {
                    required:
                      selectedRole === 'ROLE_POST_OFFICE_MANAGER' ||
                      selectedRole === 'ROLE_SHIPPER' ||
                      selectedRole === 'ROLE_WAREHOUSE_STAFF' ||
                      selectedRole === 'ROLE_TRUCK_DRIVER',
                    message: 'Vui lòng chọn bưu cục / kho trực thuộc',
                  },
                ]}
              >
                <Select
                  disabled={isPostOfficeManager || selectedRole === 'ROLE_BRANCH_MANAGER'}
                  allowClear={selectedRole !== 'ROLE_POST_OFFICE_MANAGER'}
                  showSearch
                  loading={loadingWarehouses}
                  placeholder={
                    selectedRole === 'ROLE_BRANCH_MANAGER'
                      ? 'Quản lý toàn bộ bưu cục trong chi nhánh'
                      : warehouses.length > 0
                        ? 'Chọn bưu cục / kho thuộc chi nhánh'
                        : 'Chọn tỉnh thành trước (hoặc chưa có kho)'
                  }
                  filterOption={(input, option) =>
                    (option?.label ?? '').toString().toLowerCase().includes(input.toLowerCase())
                  }
                  options={warehouses.map((wh) => ({
                    label: `${wh.name} (${wh.code})`,
                    value: wh.id,
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>

          {editingStaff && (
            <Form.Item name="isActive" label="Trạng thái tài khoản">
              <Select
                options={[
                  { label: 'Đang hoạt động', value: true },
                  { label: 'Khóa tài khoản', value: false },
                ]}
              />
            </Form.Item>
          )}

          <div className="flex justify-end space-x-3 mt-4 pt-3 border-t">
            <Button onClick={() => setIsModalOpen(false)}>Hủy</Button>
            <Button type="primary" htmlType="submit" className="bg-red-600 hover:bg-red-700">
              {editingStaff ? 'Lưu thay đổi' : 'Tạo tài khoản'}
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Modal Quản Lý & Cập Nhật FaceID cho Nhân viên (Dành cho Quản lý / Admin) */}
      <Modal
        open={faceModalOpen}
        onCancel={() => {
          stopFaceCamera();
          setFaceModalOpen(false);
        }}
        footer={null}
        width={720}
        title={
          <div className="flex items-center gap-2 text-red-600 font-bold text-lg">
            <Camera size={22} />
            Đăng Ký & Cập Nhật Hồ Sơ FaceID Nhân Viên
          </div>
        }
        destroyOnClose
      >
        {selectedStaffForFace && (
          <div className="space-y-4 py-2">
            <Alert
              type="info"
              showIcon
              icon={<ShieldCheck className="text-blue-600" />}
              message={`Hồ sơ FaceID của nhân viên: ${selectedStaffForFace.fullName} (@${selectedStaffForFace.username})`}
              description={`Bưu cục công tác: ${selectedStaffForFace.postOfficeName || 'Toàn quốc'}. Hình ảnh này sẽ được lưu làm khuôn mặt mẫu để đối soát bắt buộc mỗi khi nhân viên thực hiện Check-in / Check-out.`}
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Cột 1: Camera Chụp Trực Tiếp */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-gray-700">1. Chụp ảnh trực tiếp khuôn mặt:</div>
                <div className="relative rounded-2xl overflow-hidden bg-black flex items-center justify-center aspect-4/3 border-2 border-dashed border-gray-300">
                  <video
                    ref={faceVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                    <div className="w-40 h-52 border-2 border-red-500 rounded-full border-dashed opacity-75"></div>
                  </div>
                  {faceCameraActive && (
                    <Button
                      type="primary"
                      icon={<Camera size={14} />}
                      onClick={captureFacePhoto}
                      className="absolute bottom-3 bg-red-600 hover:bg-red-700 font-semibold rounded-full px-4 shadow-lg z-10"
                    >
                      Chụp ảnh
                    </Button>
                  )}
                  {!faceCameraActive && (
                    <div className="absolute inset-0 bg-gray-900/90 text-white flex flex-col items-center justify-center p-3 text-center z-20">
                      <Camera size={32} className="text-gray-400 mb-2" />
                      <div className="text-xs font-semibold mb-2">Chưa mở Web Camera</div>
                      <div className="flex gap-2">
                        <Button
                          type="primary"
                          size="small"
                          onClick={startFaceCamera}
                          className="bg-blue-600"
                        >
                          Mở Web Cam
                        </Button>
                        <Button
                          size="small"
                          className="bg-emerald-600 text-white border-none"
                          onClick={() => faceFileInputRef.current?.click()}
                        >
                          📱 Camera máy
                        </Button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex gap-2 justify-center">
                  <Button
                    size="small"
                    icon={<Smartphone size={13} />}
                    onClick={() => faceFileInputRef.current?.click()}
                    className="text-xs font-medium text-emerald-700 border-emerald-300"
                  >
                    📱 Chụp camera điện thoại
                  </Button>
                  <Button
                    size="small"
                    icon={<Upload size={13} />}
                    onClick={() => faceUploadInputRef.current?.click()}
                    className="text-xs font-medium text-gray-700"
                  >
                    Tải ảnh thẻ chân dung
                  </Button>
                </div>

                {/* Ẩn inputs */}
                <input
                  type="file"
                  accept="image/*"
                  capture="user"
                  ref={faceFileInputRef}
                  onChange={handleFaceFileChange}
                  className="hidden"
                />
                <input
                  type="file"
                  accept="image/*"
                  ref={faceUploadInputRef}
                  onChange={handleFaceFileChange}
                  className="hidden"
                />
                <canvas ref={faceCanvasRef} className="hidden" />
              </div>

              {/* Cột 2: Ảnh Xem Trước & Ảnh Hiện Tại */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-gray-700">2. Xem trước ảnh đăng ký:</div>
                <div className="rounded-2xl border border-gray-200 p-3 flex flex-col items-center justify-center bg-gray-50 aspect-4/3">
                  {capturedFacePhoto ? (
                    <div className="w-full h-full flex flex-col items-center justify-center">
                      <img
                        src={capturedFacePhoto}
                        alt="Face Preview"
                        className="max-h-44 rounded-xl shadow-md object-contain border"
                      />
                      <span className="text-xs text-emerald-600 font-semibold mt-2 flex items-center gap-1">
                        <CheckCircle size={14} /> Ảnh sẵn sàng cập nhật
                      </span>
                    </div>
                  ) : selectedStaffForFace.facePhotoUrl ? (
                    <div className="w-full h-full flex flex-col items-center justify-center">
                      <img
                        src={selectedStaffForFace.facePhotoUrl}
                        alt="Current Face"
                        className="max-h-44 rounded-xl shadow-md object-contain border"
                      />
                      <span className="text-xs text-blue-600 font-semibold mt-2">
                        Ảnh FaceID hiện tại trên hệ thống
                      </span>
                    </div>
                  ) : (
                    <div className="text-center text-gray-400">
                      <Camera size={40} className="mx-auto mb-2 opacity-50" />
                      <p className="text-xs">Nhân viên này chưa có ảnh mẫu FaceID.</p>
                      <p className="text-xs text-gray-500">Hãy chụp hoặc tải ảnh chân dung chính diện rõ nét.</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end space-x-3 pt-3 border-t">
              <Button
                onClick={() => {
                  stopFaceCamera();
                  setFaceModalOpen(false);
                }}
              >
                Đóng
              </Button>
              <Button
                type="primary"
                onClick={handleSaveFaceProfile}
                loading={faceModalLoading}
                disabled={!capturedFacePhoto}
                className="bg-emerald-600 hover:bg-emerald-700 font-semibold"
              >
                Lưu hồ sơ FaceID cho nhân viên
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Quản lý Vai trò (Roles) cho Admin */}
      <Modal
        title={
          <div className="flex items-center space-x-2 text-base font-bold text-gray-800 border-b pb-3">
            <Shield className="text-purple-600" size={20} />
            <span>Quản Lý Danh Mục Vai Trò (Roles) Hệ Thống</span>
          </div>
        }
        open={isRoleModalOpen}
        onCancel={() => setIsRoleModalOpen(false)}
        footer={[
          <Button key="close" onClick={() => setIsRoleModalOpen(false)}>
            Đóng
          </Button>
        ]}
        width={700}
        destroyOnClose
      >
        <div className="space-y-4 pt-2">
          <Alert
            message="Quản lý vai trò động"
            description="Admin có thể thêm mới vai trò tùy biến tại đây. Các vai trò mới thêm sẽ có hiệu lực ngay lập tức trong form phân quyền nhân viên mà không cần sửa code."
            type="info"
            showIcon
          />

          <Card title="Thêm vai trò mới" size="small" className="bg-gray-50/70 border-purple-200">
            <Form form={roleForm} layout="vertical" onFinish={handleCreateRole}>
              <Row gutter={12}>
                <Col span={10}>
                  <Form.Item
                    name="roleName"
                    label="Mã vai trò (Bắt đầu bằng ROLE_)"
                    rules={[{ required: true, message: 'Nhập mã vai trò (vd: ROLE_SECURITY)' }]}
                  >
                    <Input placeholder="e.g. ROLE_SECURITY" className="font-mono uppercase font-bold" />
                  </Form.Item>
                </Col>
                <Col span={14}>
                  <Form.Item
                    name="description"
                    label="Tên / Mô tả chi tiết vai trò"
                    rules={[{ required: true, message: 'Nhập mô tả vai trò' }]}
                  >
                    <Input placeholder="e.g. Nhân viên an ninh / Bảo vệ kho" />
                  </Form.Item>
                </Col>
              </Row>
              <div className="flex justify-end">
                <Button
                  type="primary"
                  htmlType="submit"
                  loading={addingRole}
                  className="bg-purple-600 hover:bg-purple-700 font-bold"
                >
                  + Thêm vai trò mới
                </Button>
              </div>
            </Form>
          </Card>

          <div>
            <div className="font-bold text-gray-800 text-sm mb-2">Danh sách tất cả vai trò hiện có ({allRoles.length}):</div>
            <Table
              dataSource={allRoles}
              rowKey="id"
              pagination={{ pageSize: 6 }}
              size="small"
              columns={[
                {
                  title: 'Mã vai trò',
                  dataIndex: 'roleName',
                  key: 'roleName',
                  render: (code: string) => <Tag color="purple" className="font-mono font-bold">{code}</Tag>
                },
                {
                  title: 'Mô tả vai trò',
                  dataIndex: 'description',
                  key: 'description',
                  render: (desc: string) => <span className="font-medium text-gray-800">{desc}</span>
                },
                {
                  title: 'Thao tác',
                  key: 'action',
                  width: 90,
                  render: (_: any, r: RoleItem) => {
                    const isCore = ['ROLE_ADMIN', 'ROLE_SHIPPER', 'ROLE_MERCHANT'].includes(r.roleName);
                    if (isCore) return <span className="text-xs text-gray-400 italic">Mặc định</span>;
                    return (
                      <Popconfirm
                        title="Bạn có chắc chắn muốn xóa vai trò này không?"
                        onConfirm={() => handleDeleteRole(r.id)}
                        okText="Xóa"
                        cancelText="Hủy"
                      >
                        <Button danger type="link" size="small">Xóa</Button>
                      </Popconfirm>
                    );
                  }
                }
              ]}
            />
          </div>
        </div>
      </Modal>

      {/* Drawer Xem / Chỉnh sửa Hồ sơ Nhân viên (Sơ yếu lý lịch) */}
      <Drawer
        title={
          <div className="flex items-center gap-2 font-bold text-gray-800">
            <FileText size={18} className="text-red-600" />
            <span>
              Hồ sơ Sơ yếu lý lịch: {editingProfileUser?.fullName} (@{editingProfileUser?.username})
            </span>
          </div>
        }
        open={profileDrawerOpen}
        onClose={() => setProfileDrawerOpen(false)}
        width={640}
        destroyOnClose
      >
        <Form form={profileForm} layout="vertical" onFinish={handleSaveProfile}>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="citizenId" label="Số CCCD / CMND">
                <Input placeholder="001099012345" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="dateOfBirth" label="Ngày sinh">
                <DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} placeholder="Chọn ngày sinh" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="permanentAddress" label="Địa chỉ thường trú">
            <Input.TextArea rows={2} placeholder="Số nhà, đường, xã/phường, tỉnh/thành phố" />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="emergencyContactName" label="Người liên hệ khẩn cấp">
                <Input placeholder="Họ tên người thân" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="emergencyContactPhone" label="SĐT liên hệ khẩn cấp">
                <Input placeholder="0901234567" />
              </Form.Item>
            </Col>
          </Row>

          <Divider className="my-3" />
          <div className="font-semibold text-gray-700 mb-3">Thông tin Bằng lái & Phương tiện (nếu có)</div>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="driverLicenseNumber" label="Số Giấy phép lái xe (GPLX)">
                <Input placeholder="010123456789" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="driverLicenseClass" label="Hạng GPLX">
                <Input placeholder="A1, A2, B2, C..." />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="vehiclePlate" label="Biển số xe">
                <Input placeholder="29A1-12345" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="vehicleBrand" label="Hãng / Dòng xe">
                <Input placeholder="Honda Wave Alpha / AirBlade" />
              </Form.Item>
            </Col>
          </Row>

          <Divider className="my-3" />
          <div className="font-semibold text-gray-700 mb-3">URL Tài liệu & Ảnh đính kèm</div>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="idCardFrontUrl" label="URL ảnh CCCD mặt trước">
                <Input placeholder="https://..." />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="idCardBackUrl" label="URL ảnh CCCD mặt sau">
                <Input placeholder="https://..." />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="driverLicenseUrl" label="URL ảnh GPLX">
                <Input placeholder="https://..." />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="criminalRecordUrl" label="URL Lý lịch tư pháp">
                <Input placeholder="https://..." />
              </Form.Item>
            </Col>
          </Row>

          <div className="flex justify-end gap-3 pt-4 border-t">
            <Button onClick={() => setProfileDrawerOpen(false)}>Đóng</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={savingProfile}
              className="bg-red-600 hover:bg-red-700 font-semibold"
            >
              Lưu Hồ sơ Nhân viên
            </Button>
          </div>
        </Form>
      </Drawer>

      {/* Modal Chi tiết Hồ sơ Tài xế Hỏa tốc */}
      <Modal
        title={
          <div className="flex items-center gap-2 font-bold text-gray-800">
            <Bike size={20} className="text-orange-600" />
            <span>Chi tiết Hồ sơ Tài xế Hỏa tốc: {selectedDriver?.fullName}</span>
          </div>
        }
        open={driverDetailModalOpen}
        onCancel={() => setDriverDetailModalOpen(false)}
        width={760}
        footer={(() => {
          if (!selectedDriver) return null;
          const st = String(selectedDriver.approvalStatus || extractProfile(selectedDriver).approvalStatus || '')
            .trim()
            .toUpperCase();
          const isInstantDriver = selectedDriver.roles?.includes('ROLE_INSTANT_DRIVER');
          return [
            <Button key="close" onClick={() => setDriverDetailModalOpen(false)}>
              Đóng
            </Button>,
            isInstantDriver && (
              <Popconfirm
                key="delete-profile"
                title="Xóa hồ sơ tài xế Hỏa tốc?"
                description={`Xóa hồ sơ của ${selectedDriver.fullName} để tài xế có thể đăng ký lại từ đầu?`}
                onConfirm={() => handleDeleteDriverProfile(selectedDriver)}
                okText="Xóa hồ sơ"
                cancelText="Hủy"
                okButtonProps={{ danger: true }}
              >
                <Button
                  danger
                  ghost
                  icon={<Trash2 size={14} />}
                  loading={deletingDriverProfile}
                >
                  Xóa hồ sơ
                </Button>
              </Popconfirm>
            ),
            st === 'PENDING_APPROVAL' && (
              <Button
                key="reject"
                danger
                icon={<X size={14} />}
                onClick={() => handleOpenRejectModal(selectedDriver)}
              >
                Từ chối
              </Button>
            ),
            st === 'PENDING_APPROVAL' && (
              <Button
                key="approve"
                type="primary"
                icon={<Check size={14} />}
                loading={approvingAction}
                onClick={() => handleApproveDriver(selectedDriver)}
                className="bg-emerald-600 hover:bg-emerald-700"
              >
                Duyệt
              </Button>
            ),
          ];
        })()}
      >
        {selectedDriver && (() => {
          const p = extractProfile(selectedDriver);
          const st = selectedDriver.approvalStatus || p.approvalStatus;
          return (
            <div className="space-y-4 pt-2">
              {st === 'REJECTED' && p.rejectionReason && (
                <Alert
                  type="error"
                  showIcon
                  message="Hồ sơ đã bị từ chối"
                  description={`Lý do: ${p.rejectionReason}`}
                />
              )}

              <Descriptions bordered size="small" column={2}>
                <Descriptions.Item label="Họ và tên">{selectedDriver.fullName}</Descriptions.Item>
                <Descriptions.Item label="Tài khoản">@{selectedDriver.username}</Descriptions.Item>
                <Descriptions.Item label="Số điện thoại">{selectedDriver.phoneNumber || '-'}</Descriptions.Item>
                <Descriptions.Item label="Email">{selectedDriver.email || '-'}</Descriptions.Item>
                <Descriptions.Item label="Số CCCD">{p.citizenId || '-'}</Descriptions.Item>
                <Descriptions.Item label="Ngày sinh">
                  {p.dateOfBirth ? dayjs(p.dateOfBirth).format('DD/MM/YYYY') : '-'}
                </Descriptions.Item>
                <Descriptions.Item label="Địa chỉ thường trú" span={2}>
                  {p.permanentAddress || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="Liên hệ khẩn cấp">
                  {p.emergencyContactName || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="SĐT khẩn cấp">
                  {p.emergencyContactPhone || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="Số GPLX">
                  {p.driverLicenseNumber || '-'} {p.driverLicenseClass ? `(${p.driverLicenseClass})` : ''}
                </Descriptions.Item>
                <Descriptions.Item label="Phương tiện">
                  {p.vehiclePlate || '-'} {p.vehicleBrand ? `- ${p.vehicleBrand}` : ''}
                </Descriptions.Item>
              </Descriptions>

              <div className="font-semibold text-gray-800 pt-2">Ảnh giấy tờ & tài liệu đính kèm:</div>
              <Row gutter={[12, 12]}>
                {[
                  { label: 'CCCD Mặt trước', url: p.idCardFrontUrl },
                  { label: 'CCCD Mặt sau', url: p.idCardBackUrl },
                  { label: 'Giấy phép lái xe', url: p.driverLicenseUrl },
                  { label: 'Lý lịch tư pháp', url: p.criminalRecordUrl },
                ].map((doc) => (
                  <Col xs={12} sm={6} key={doc.label}>
                    <div className="border rounded-xl p-2 bg-gray-50 text-center space-y-1.5">
                      <div className="text-xs font-medium text-gray-700">{doc.label}</div>
                      {doc.url ? (
                        <>
                          <Image
                            src={doc.url}
                            alt={doc.label}
                            height={90}
                            className="object-cover rounded"
                            fallback="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='90' height='90'%3E%3Crect width='100%25' height='100%25' fill='%23f3f4f6'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%236b7280' font-size='10'%3EDocument%3C/text%3E%3C/svg%3E"
                          />
                          <div>
                            <a
                              href={doc.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] text-blue-600 hover:underline break-all"
                            >
                              Mở link
                            </a>
                          </div>
                        </>
                      ) : (
                        <div className="h-[90px] flex items-center justify-center text-xs text-gray-400 italic">
                          Chưa có
                        </div>
                      )}
                    </div>
                  </Col>
                ))}
              </Row>
            </div>
          );
        })()}
      </Modal>

      {/* Modal Nhập lý do Từ chối Tài xế Hỏa tốc */}
      <Modal
        title="Từ chối hồ sơ Tài xế Hỏa tốc"
        open={rejectModalOpen}
        onCancel={() => setRejectModalOpen(false)}
        onOk={handleConfirmRejectDriver}
        confirmLoading={approvingAction}
        okText="Xác nhận Từ chối"
        cancelText="Hủy"
        okButtonProps={{ danger: true }}
      >
        <div className="space-y-3 pt-2">
          <div className="text-sm text-gray-700">
            Nhập lý do từ chối hồ sơ của tài xế <b>{rejectTargetDriver?.fullName}</b>:
          </div>
          <Input.TextArea
            rows={3}
            value={rejectionReasonInput}
            onChange={(e) => setRejectionReasonInput(e.target.value)}
            placeholder="Ví dụ: Ảnh CCCD bị mờ, chưa bổ sung lý lịch tư pháp..."
          />
        </div>
      </Modal>
    </div>
  );
};
