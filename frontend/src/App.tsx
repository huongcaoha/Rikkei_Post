import React, { Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { Alert, Button, Spin } from 'antd';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppLayout } from './components/AppLayout';
import { attemptChunkReloadOnce, isChunkLoadError, lazyWithRetry } from './utils/lazyWithRetry';

// Dynamic code splitting with lazyWithRetry to recover cleanly across frontend deployments without stale-chunk blank screens
const LoginPage = lazyWithRetry(() => import('./pages/LoginPage').then(m => ({ default: m.LoginPage })));
const RegisterPage = lazyWithRetry(() => import('./pages/RegisterPage').then(m => ({ default: m.RegisterPage })));
const DashboardPage = lazyWithRetry(() => import('./pages/DashboardPage').then(m => ({ default: m.DashboardPage })));
const OrdersListPage = lazyWithRetry(() => import('./pages/OrdersListPage').then(m => ({ default: m.OrdersListPage })));
const CreateOrderPage = lazyWithRetry(() => import('./pages/CreateOrderPage').then(m => ({ default: m.CreateOrderPage })));
const BatchOrderPage = lazyWithRetry(() => import('./pages/BatchOrderPage').then(m => ({ default: m.BatchOrderPage })));
const PrintLabelPage = lazyWithRetry(() => import('./pages/PrintLabelPage').then(m => ({ default: m.PrintLabelPage })));
const TrackOrderPage = lazyWithRetry(() => import('./pages/TrackOrderPage').then(m => ({ default: m.TrackOrderPage })));
const StaffManagementPage = lazyWithRetry(() => import('./pages/StaffManagementPage').then(m => ({ default: m.StaffManagementPage })));
const DeliveryRoutesPage = lazyWithRetry(() => import('./pages/DeliveryRoutesPage').then(m => ({ default: m.DeliveryRoutesPage })));
const WarehouseManagementPage = lazyWithRetry(() => import('./pages/WarehouseManagementPage').then(m => ({ default: m.WarehouseManagementPage })));
const PricingManagementPage = lazyWithRetry(() => import('./pages/PricingManagementPage').then(m => ({ default: m.PricingManagementPage })));
const MasterBagPage = lazyWithRetry(() => import('./pages/MasterBagPage').then(m => ({ default: m.MasterBagPage })));
const ShipmentManifestPage = lazyWithRetry(() => import('./pages/ShipmentManifestPage').then(m => ({ default: m.ShipmentManifestPage })));
const ShipperPortalPage = lazyWithRetry(() => import('./pages/ShipperPortalPage').then(m => ({ default: m.ShipperPortalPage })));
const ProfilePage = lazyWithRetry(() => import('./pages/ProfilePage').then(m => ({ default: m.ProfilePage })));
const BillingReconciliationPage = lazyWithRetry(() => import('./pages/BillingReconciliationPage').then(m => ({ default: m.BillingReconciliationPage })));
const CarrierPartnerPage = lazyWithRetry(() => import('./pages/CarrierPartnerPage').then(m => ({ default: m.CarrierPartnerPage })));
const VrpRouteOptimizationPage = lazyWithRetry(() => import('./pages/VrpRouteOptimizationPage').then(m => ({ default: m.VrpRouteOptimizationPage })));
const TruckManagementPage = lazyWithRetry(() => import('./pages/TruckManagementPage').then(m => ({ default: m.TruckManagementPage })));
const TruckDriverPortalPage = lazyWithRetry(() => import('./pages/TruckDriverPortalPage').then(m => ({ default: m.TruckDriverPortalPage })));
const AreaSortingScannerPage = lazyWithRetry(() => import('./pages/AreaSortingScannerPage').then(m => ({ default: m.AreaSortingScannerPage })));
const DispatchManagementPage = lazyWithRetry(() => import('./pages/DispatchManagementPage').then(m => ({ default: m.DispatchManagementPage })));
const NetworkTopologyMapPage = lazyWithRetry(() => import('./pages/NetworkTopologyMapPage').then(m => ({ default: m.NetworkTopologyMapPage })));
const AccountantDashboardPage = lazyWithRetry(() => import('./pages/AccountantDashboardPage').then(m => ({ default: m.AccountantDashboardPage })));
const InventoryDashboardPage = lazyWithRetry(() => import('./pages/InventoryDashboardPage').then(m => ({ default: m.InventoryDashboardPage })));
const VoucherManagementPage = lazyWithRetry(() => import('./pages/VoucherManagementPage').then(m => ({ default: m.VoucherManagementPage })));
const HubPayrollApprovalPage = lazyWithRetry(() => import('./pages/HubPayrollApprovalPage').then(m => ({ default: m.HubPayrollApprovalPage })));
const MyPayrollPage = lazyWithRetry(() => import('./pages/MyPayrollPage').then(m => ({ default: m.MyPayrollPage })));
const EcommerceIntegrationPage = lazyWithRetry(() => import('./pages/EcommerceIntegrationPage').then(m => ({ default: m.EcommerceIntegrationPage })));
const SupplyManagementPage = lazyWithRetry(() => import('./pages/SupplyManagementPage').then(m => ({ default: m.SupplyManagementPage })));
const HomePage = lazyWithRetry(() => import('./pages/public/HomePage').then(m => ({ default: m.HomePage })));
const PostDetailPage = lazyWithRetry(() => import('./pages/public/PostDetailPage').then(m => ({ default: m.PostDetailPage })));
const AdminPostManagementPage = lazyWithRetry(() => import('./pages/admin/AdminPostManagementPage').then(m => ({ default: m.AdminPostManagementPage })));
const AdminLlmConfigPage = lazyWithRetry(() => import('./pages/admin/AdminLlmConfigPage').then(m => ({ default: m.AdminLlmConfigPage })));
const AdminKnowledgeBasePage = lazyWithRetry(() => import('./pages/admin/AdminKnowledgeBasePage').then(m => ({ default: m.AdminKnowledgeBasePage })));
const AdminAiMarketingPage = lazyWithRetry(() => import('./pages/admin/AdminAiMarketingPage').then(m => ({ default: m.AdminAiMarketingPage })));
const AdminBackupManagementPage = lazyWithRetry(() => import('./pages/admin/AdminBackupManagementPage').then(m => ({ default: m.AdminBackupManagementPage })));
const OrderComplaintsPage = lazyWithRetry(() => import('./pages/OrderComplaintsPage').then(m => ({ default: m.OrderComplaintsPage })));

class RouteErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error) {
    if (isChunkLoadError(error)) {
      attemptChunkReloadOnce();
    }
  }

  render() {
    if (this.state.hasError) {
      const isChunk = isChunkLoadError(this.state.error);
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-gray-50">
          <div className="max-w-md w-full">
            <Alert
              type="warning"
              showIcon
              message={isChunk ? 'Hệ thống vừa cập nhật phiên bản mới' : 'Đã xảy ra lỗi tải giao diện'}
              description={
                isChunk
                  ? 'Trình duyệt đang giữ tệp cache cũ từ lần truy cập trước. Vui lòng nhấn Tải lại trang để nạp giao diện mới nhất.'
                  : 'Không thể hiển thị trang này do lỗi kết nối hoặc tài nguyên tạm thời không phản hồi.'
              }
              action={
                <Button type="primary" danger onClick={() => window.location.reload()}>
                  Tải lại trang
                </Button>
              }
            />
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const PageLoadingFallback: React.FC = () => (
  <div className="min-h-[50vh] flex flex-col items-center justify-center space-y-3 py-12">
    <Spin size="large" />
    <span className="text-xs text-gray-500 font-medium">Đang tải trang...</span>
  </div>
);

const ProtectedRoute: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const { token, loading } = useAuth();

  if (loading) {
    return <div className="h-screen flex items-center justify-center font-bold">Đang tải...</div>;
  }

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  return children ? <>{children}</> : <Outlet />;
};

const AdminRoute: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const { user, token, loading } = useAuth();

  if (loading) {
    return <div className="h-screen flex items-center justify-center font-bold">Đang tải...</div>;
  }

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  const isAdmin = user?.roles?.some((r: any) => (typeof r === 'string' ? r : r.roleName) === 'ROLE_ADMIN');
  if (!isAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  return children ? <>{children}</> : <Outlet />;
};

const RoleRoute: React.FC<{ allowedRoles: string[]; children?: React.ReactNode }> = ({
  allowedRoles,
  children,
}) => {
  const { user, token, loading } = useAuth();

  if (loading) {
    return <div className="h-screen flex items-center justify-center font-bold">Đang tải...</div>;
  }

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  const normalizedRoles: string[] = Array.isArray(user?.roles)
    ? user.roles.map((r: any) => (typeof r === 'string' ? r : r.roleName))
    : [];
  const hasPermission =
    normalizedRoles.includes('ROLE_ADMIN') ||
    normalizedRoles.some((r) => allowedRoles.includes(r));

  if (!hasPermission) {
    return (
      <div className="p-8 max-w-2xl mx-auto">
        <Alert
          type="error"
          showIcon
          message="Từ chối truy cập (Không đủ quyền hạn)"
          description="Tài khoản của bạn không được phân quyền truy cập chức năng nội bộ này. Vui lòng quay lại trang tổng quan phù hợp với vai trò của bạn."
          action={
            <Button type="primary" danger onClick={() => (window.location.href = '/dashboard')}>
              Về Trang Chủ
            </Button>
          }
        />
      </div>
    );
  }

  return children ? <>{children}</> : <Outlet />;
};

const HomeRedirect: React.FC = () => {
  const { user } = useAuth();
  const isAccountant = user?.roles?.some((r: any) => (typeof r === 'string' ? r : r.roleName) === 'ROLE_ACCOUNTANT');
  const isInventoryManager = user?.roles?.some((r: any) => (typeof r === 'string' ? r : r.roleName) === 'ROLE_INVENTORY_MANAGER');
  const isSupport = user?.roles?.some((r: any) => (typeof r === 'string' ? r : r.roleName) === 'ROLE_SUPPORT');
  const isAdmin = user?.roles?.some((r: any) => (typeof r === 'string' ? r : r.roleName) === 'ROLE_ADMIN');
  if (isAccountant && !isAdmin) {
    return <Navigate to="/accountant/dashboard" replace />;
  }
  if (isInventoryManager && !isAdmin) {
    return <Navigate to="/inventory/dashboard" replace />;
  }
  if (isSupport && !isAdmin) {
    return <Navigate to="/complaints" replace />;
  }
  return <Navigate to="/dashboard" replace />;
};

const RootRoute: React.FC = () => {
  const { token, loading } = useAuth();
  if (loading) {
    return <PageLoadingFallback />;
  }
  if (!token) {
    return <HomePage />;
  }
  return <HomeRedirect />;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <RouteErrorBoundary>
          <Suspense fallback={<PageLoadingFallback />}>
            <Routes>
            {/* Public Standalone Pages (No Dashboard Layout) */}
            <Route path="/" element={<RootRoute />} />
            <Route path="/home" element={<HomePage />} />
            <Route path="/posts/:slug" element={<PostDetailPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            {/* Application Layout with Header & Sidebar for both public tracking and merchant portal */}
            <Route element={<AppLayout />}>
              {/* Tra cứu hành trình: Luôn hiển thị đầy đủ Header & Sidebar */}
              <Route path="/track" element={<TrackOrderPage />} />
              <Route path="/track/:trackingCode" element={<TrackOrderPage />} />

              {/* Protected Merchant Portal Routes */}
              <Route element={<ProtectedRoute />}>
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/orders" element={<OrdersListPage />} />
                <Route path="/orders/create" element={<CreateOrderPage />} />
                <Route path="/orders/batch" element={<BatchOrderPage />} />
                <Route path="/orders/print/:trackingCode" element={<PrintLabelPage />} />
                <Route
                  path="/complaints"
                  element={
                    <RoleRoute allowedRoles={['ROLE_MERCHANT', 'ROLE_CUSTOMER', 'ROLE_ADMIN', 'ROLE_BRANCH_MANAGER', 'ROLE_POST_OFFICE_MANAGER', 'ROLE_SUPPORT']}>
                      <OrderComplaintsPage />
                    </RoleRoute>
                  }
                />

                {/* Chỉ duy nhất Quản trị viên (ADMIN) mới có quyền truy cập và quản lý Hệ thống Sàn TMĐT & Quản lý bài viết CMS */}
                <Route element={<AdminRoute />}>
                  <Route path="/ecommerce/channels" element={<EcommerceIntegrationPage />} />
                  <Route path="/admin/posts" element={<AdminPostManagementPage />} />
                  <Route path="/admin/llm-configs" element={<AdminLlmConfigPage />} />
                  <Route path="/admin/knowledge-base" element={<AdminKnowledgeBasePage />} />
                  <Route path="/admin/ai-marketing" element={<AdminAiMarketingPage />} />
                  <Route path="/admin/backups" element={<AdminBackupManagementPage />} />
                </Route>

                <Route
                  path="/admin/staff"
                  element={
                    <RoleRoute allowedRoles={['ROLE_ADMIN', 'ROLE_BRANCH_MANAGER', 'ROLE_POST_OFFICE_MANAGER']}>
                      <StaffManagementPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/admin/routes"
                  element={
                    <RoleRoute allowedRoles={['ROLE_ADMIN', 'ROLE_BRANCH_MANAGER', 'ROLE_POST_OFFICE_MANAGER', 'ROLE_DISPATCHER']}>
                      <DeliveryRoutesPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/admin/warehouses"
                  element={
                    <RoleRoute allowedRoles={['ROLE_ADMIN', 'ROLE_BRANCH_MANAGER']}>
                      <WarehouseManagementPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/admin/network-map"
                  element={
                    <RoleRoute allowedRoles={['ROLE_ADMIN', 'ROLE_BRANCH_MANAGER', 'ROLE_POST_OFFICE_MANAGER', 'ROLE_DISPATCHER']}>
                      <NetworkTopologyMapPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/admin/pricing"
                  element={
                    <RoleRoute allowedRoles={['ROLE_ADMIN']}>
                      <PricingManagementPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/wms/bags"
                  element={
                    <RoleRoute allowedRoles={['ROLE_ADMIN', 'ROLE_BRANCH_MANAGER', 'ROLE_POST_OFFICE_MANAGER', 'ROLE_WAREHOUSE_STAFF', 'ROLE_DISPATCHER']}>
                      <MasterBagPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/wms/dispatch"
                  element={
                    <RoleRoute allowedRoles={['ROLE_ADMIN', 'ROLE_BRANCH_MANAGER', 'ROLE_POST_OFFICE_MANAGER', 'ROLE_WAREHOUSE_STAFF', 'ROLE_DISPATCHER', 'ROLE_TRUCK_DRIVER']}>
                      <DispatchManagementPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/wms/trucks"
                  element={
                    <RoleRoute allowedRoles={['ROLE_ADMIN', 'ROLE_BRANCH_MANAGER', 'ROLE_POST_OFFICE_MANAGER', 'ROLE_DISPATCHER']}>
                      <TruckManagementPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/wms/supplies"
                  element={
                    <RoleRoute allowedRoles={['ROLE_ADMIN', 'ROLE_BRANCH_MANAGER', 'ROLE_POST_OFFICE_MANAGER', 'ROLE_INVENTORY_MANAGER', 'ROLE_WAREHOUSE_STAFF', 'ROLE_ACCOUNTANT']}>
                      <SupplyManagementPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/inventory"
                  element={
                    <RoleRoute allowedRoles={['ROLE_ADMIN', 'ROLE_BRANCH_MANAGER', 'ROLE_POST_OFFICE_MANAGER', 'ROLE_INVENTORY_MANAGER', 'ROLE_WAREHOUSE_STAFF', 'ROLE_ACCOUNTANT']}>
                      <SupplyManagementPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/wms/sorting-scanner"
                  element={
                    <RoleRoute allowedRoles={['ROLE_ADMIN', 'ROLE_BRANCH_MANAGER', 'ROLE_POST_OFFICE_MANAGER', 'ROLE_WAREHOUSE_STAFF', 'ROLE_DISPATCHER']}>
                      <AreaSortingScannerPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/driver/portal"
                  element={
                    <RoleRoute allowedRoles={['ROLE_ADMIN', 'ROLE_TRUCK_DRIVER']}>
                      <TruckDriverPortalPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/tms/manifests"
                  element={
                    <RoleRoute allowedRoles={['ROLE_ADMIN', 'ROLE_BRANCH_MANAGER', 'ROLE_POST_OFFICE_MANAGER', 'ROLE_WAREHOUSE_STAFF', 'ROLE_DISPATCHER', 'ROLE_TRUCK_DRIVER']}>
                      <ShipmentManifestPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/tms/carriers"
                  element={
                    <RoleRoute allowedRoles={['ROLE_ADMIN', 'ROLE_BRANCH_MANAGER', 'ROLE_POST_OFFICE_MANAGER', 'ROLE_WAREHOUSE_STAFF', 'ROLE_DISPATCHER']}>
                      <CarrierPartnerPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/tms/route-optimizer"
                  element={
                    <RoleRoute allowedRoles={['ROLE_ADMIN', 'ROLE_BRANCH_MANAGER', 'ROLE_POST_OFFICE_MANAGER', 'ROLE_SHIPPER', 'ROLE_DISPATCHER']}>
                      <VrpRouteOptimizationPage />
                    </RoleRoute>
                  }
                />
                <Route path="/billing/reconciliation" element={<BillingReconciliationPage />} />
                <Route
                  path="/accountant/dashboard"
                  element={
                    <RoleRoute allowedRoles={['ROLE_ADMIN', 'ROLE_ACCOUNTANT']}>
                      <AccountantDashboardPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/inventory/dashboard"
                  element={
                    <RoleRoute allowedRoles={['ROLE_ADMIN', 'ROLE_BRANCH_MANAGER', 'ROLE_POST_OFFICE_MANAGER', 'ROLE_INVENTORY_MANAGER', 'ROLE_WAREHOUSE_STAFF', 'ROLE_ACCOUNTANT']}>
                      <InventoryDashboardPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/vouchers/management"
                  element={
                    <RoleRoute allowedRoles={['ROLE_ADMIN', 'ROLE_BRANCH_MANAGER', 'ROLE_POST_OFFICE_MANAGER', 'ROLE_INVENTORY_MANAGER', 'ROLE_WAREHOUSE_STAFF', 'ROLE_ACCOUNTANT']}>
                      <VoucherManagementPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/payroll/hub-approval"
                  element={
                    <RoleRoute allowedRoles={['ROLE_ADMIN', 'ROLE_ACCOUNTANT', 'ROLE_BRANCH_MANAGER', 'ROLE_POST_OFFICE_MANAGER']}>
                      <HubPayrollApprovalPage />
                    </RoleRoute>
                  }
                />
                <Route path="/payroll/my" element={<MyPayrollPage />} />
                <Route
                  path="/shipper/tasks"
                  element={
                    <RoleRoute allowedRoles={['ROLE_ADMIN', 'ROLE_SHIPPER', 'ROLE_WAREHOUSE_STAFF', 'ROLE_POST_OFFICE_MANAGER']}>
                      <ShipperPortalPage />
                    </RoleRoute>
                  }
                />
                <Route path="/profile" element={<ProfilePage />} />
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </Suspense>
        </RouteErrorBoundary>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
