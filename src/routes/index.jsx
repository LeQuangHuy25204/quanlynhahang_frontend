import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

// Layouts
import CustomerLayout from '../layouts/CustomerLayout';
import StaffLayout from '../layouts/StaffLayout';
import AdminLayout from '../layouts/AdminLayout';

// Auth Pages
import Login from '../pages/auth/Login';

// Customer Pages
import QRScan from '../pages/customer/QRScan';
import JoinSession from '../pages/customer/JoinSession';
import Menu from '../pages/customer/Menu';
import Cart from '../pages/customer/Cart';
import OrderTracking from '../pages/customer/OrderTracking';
import PaymentWaiting from '../pages/customer/PaymentWaiting';
import PaymentResult from '../pages/customer/PaymentResult';

// Staff Pages (Waiter & Shared Attendance)
import TableBoard from '../pages/waiter/TableBoard';
import OrderBoard from '../pages/waiter/OrderBoard';
import StaffAttendance from '../pages/staff/StaffAttendance';
import StaffProfile from '../pages/staff/StaffProfile';

// Kitchen Pages
import KitchenBoard from '../pages/kitchen/KitchenBoard';

// Cashier Pages
import CashierBoard from '../pages/cashier/CashierBoard';
import Checkout from '../pages/cashier/Checkout';
import Invoice from '../pages/cashier/Invoice';

// Admin Pages
import Dashboard from '../pages/admin/Dashboard';
import TableManager from '../pages/admin/TableManager';
import MenuManager from '../pages/admin/MenuManager';
import OptionManager from '../pages/admin/OptionManager';
import InventoryManager from '../pages/admin/InventoryManager';
import AssetManager from '../pages/admin/AssetManager';
import AttendanceManager from '../pages/admin/AttendanceManager';
import StaffManager from '../pages/admin/StaffManager';
import PromotionManager from '../pages/admin/PromotionManager';
import RestaurantSettings from '../pages/admin/RestaurantSettings';
import ActivityLogManager from '../pages/admin/ActivityLogManager';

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
        <Route path="logs" element={<ActivityLogManager />} />
        <Route path="profile" element={<StaffProfile />} />
      </Route>

      <Route path="/unauthorized" element={<div className="p-10 text-center font-bold text-gray-600">Bạn không có quyền truy cập trang này.</div>} />
      <Route path="*" element={<div className="p-10 text-center font-bold text-gray-600">404 - Không tìm thấy trang.</div>} />
    </Routes>
  );
}
