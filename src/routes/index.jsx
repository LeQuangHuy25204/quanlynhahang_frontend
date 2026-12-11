import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

// Layouts (lazy-loaded theo vai trò)
const CustomerLayout = lazy(() => import('../layouts/CustomerLayout'));
const StaffLayout = lazy(() => import('../layouts/StaffLayout'));
const AdminLayout = lazy(() => import('../layouts/AdminLayout'));

// Auth Pages
const Login = lazy(() => import('../pages/auth/Login'));

// Customer Pages (tải siêu nhẹ cho khách quét QR bằng 4G)
const QRScan = lazy(() => import('../pages/customer/QRScan'));
const JoinSession = lazy(() => import('../pages/customer/JoinSession'));
const Menu = lazy(() => import('../pages/customer/Menu'));
const Cart = lazy(() => import('../pages/customer/Cart'));
const OrderTracking = lazy(() => import('../pages/customer/OrderTracking'));
const PaymentWaiting = lazy(() => import('../pages/customer/PaymentWaiting'));
const PaymentResult = lazy(() => import('../pages/customer/PaymentResult'));

// Staff Pages (Waiter & Shared Attendance)
const TableBoard = lazy(() => import('../pages/waiter/TableBoard'));
const OrderBoard = lazy(() => import('../pages/waiter/OrderBoard'));
const StaffAttendance = lazy(() => import('../pages/staff/StaffAttendance'));
const StaffProfile = lazy(() => import('../pages/staff/StaffProfile'));

// Kitchen Pages
const KitchenBoard = lazy(() => import('../pages/kitchen/KitchenBoard'));

// Cashier Pages
const CashierBoard = lazy(() => import('../pages/cashier/CashierBoard'));
const Checkout = lazy(() => import('../pages/cashier/Checkout'));
const Invoice = lazy(() => import('../pages/cashier/Invoice'));

// Admin Pages
const Dashboard = lazy(() => import('../pages/admin/Dashboard'));
const TableManager = lazy(() => import('../pages/admin/TableManager'));
const MenuManager = lazy(() => import('../pages/admin/MenuManager'));
const OptionManager = lazy(() => import('../pages/admin/OptionManager'));
const InventoryManager = lazy(() => import('../pages/admin/InventoryManager'));
const AssetManager = lazy(() => import('../pages/admin/AssetManager'));
const AttendanceManager = lazy(() => import('../pages/admin/AttendanceManager'));
const StaffManager = lazy(() => import('../pages/admin/StaffManager'));
const PromotionManager = lazy(() => import('../pages/admin/PromotionManager'));
const RestaurantSettings = lazy(() => import('../pages/admin/RestaurantSettings'));
const ActivityLogManager = lazy(() => import('../pages/admin/ActivityLogManager'));

const PageLoader = () => (
  <div className="min-h-[50vh] flex flex-col items-center justify-center p-8 text-gray-400">
    <div className="w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin mb-3" />
    <span className="text-xs font-semibold">Đang tải trang...</span>
  </div>
);

const ProtectedRoute = ({ children, allowedRoles }) => {
  const { isAuthenticated, staff } = useAuthStore();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (allowedRoles && !allowedRoles.includes(staff?.roleCode)) {
    return <Navigate to="/unauthorized" replace />;
  }
  return children;
};

export default function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/" element={<Navigate to="/customer/qr" />} />
        <Route path="/login" element={<Login />} />

        {/* Customer Routes */}
        <Route path="/customer" element={<CustomerLayout />}>
          <Route path="qr" element={<QRScan />} />
          <Route path="join" element={<JoinSession />} />
          <Route path="menu" element={<Menu />} />
          <Route path="cart" element={<Cart />} />
          <Route path="tracking" element={<OrderTracking />} />
          <Route path="payment-waiting" element={<PaymentWaiting />} />
          <Route path="payment-result" element={<PaymentResult />} />
        </Route>

        {/* Staff / Table Board Routes */}
        <Route path="/staff" element={
          <ProtectedRoute allowedRoles={['Waiter', 'Cashier', 'Kitchen', 'RestaurantAdmin']}>
            <StaffLayout />
          </ProtectedRoute>
        }>
          <Route path="tables" element={<TableBoard />} />
          <Route path="orders" element={<OrderBoard />} />
          <Route path="attendance" element={<StaffAttendance />} />
          <Route path="profile" element={<StaffProfile />} />
        </Route>

        {/* Kitchen Routes */}
        <Route path="/kitchen" element={
          <ProtectedRoute allowedRoles={['Kitchen', 'RestaurantAdmin']}>
            <StaffLayout />
          </ProtectedRoute>
        }>
          <Route index element={<KitchenBoard />} />
        </Route>

        {/* Cashier Routes */}
        <Route path="/cashier" element={
          <ProtectedRoute allowedRoles={['Cashier', 'RestaurantAdmin']}>
            <StaffLayout />
          </ProtectedRoute>
        }>
          <Route index element={<CashierBoard />} />
          <Route path="checkout/:orderId" element={<Checkout />} />
          <Route path="invoice/:paymentId" element={<Invoice />} />
        </Route>

        {/* Restaurant Admin Routes */}
        <Route path="/admin" element={
          <ProtectedRoute allowedRoles={['RestaurantAdmin']}>
            <AdminLayout />
          </ProtectedRoute>
        }>
          <Route index element={<Dashboard />} />
          <Route path="tables" element={<TableManager />} />
          <Route path="menu" element={<MenuManager />} />
          <Route path="options" element={<OptionManager />} />
          <Route path="inventory" element={<InventoryManager />} />
          <Route path="assets" element={<AssetManager />} />
          <Route path="attendance" element={<AttendanceManager />} />
          <Route path="staff" element={<StaffManager />} />
          <Route path="promotions" element={<PromotionManager />} />
          <Route path="config" element={<RestaurantSettings />} />
          <Route path="settings" element={<RestaurantSettings />} />
          <Route path="logs" element={<ActivityLogManager />} />
          <Route path="activity-logs" element={<ActivityLogManager />} />
          <Route path="reports" element={<Dashboard />} />
          <Route path="profile" element={<StaffProfile />} />
        </Route>

        <Route path="/unauthorized" element={<div className="p-10 text-center font-bold text-gray-600">Bạn không có quyền truy cập trang này.</div>} />
        <Route path="*" element={<div className="p-10 text-center font-bold text-gray-600">404 - Không tìm thấy trang.</div>} />
      </Routes>
    </Suspense>
  );
}
