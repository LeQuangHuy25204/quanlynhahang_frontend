import React, { useEffect } from 'react';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Grid, Droplet, List, Tag, BarChart2, Users, Settings,
  LogOut, Store, History, ChefHat, Package, Wrench, Clock, Layers, User
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import apiClient from '../api/client';
import { toast } from 'sonner';
import BrandLogo from './BrandLogo';
import { syncStaffSocket, disconnectSocket } from '../utils/socket';

export default function Sidebar({ mobileOpen, setMobileOpen }) {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { token, staff, logout } = useAuthStore();

  const role = staff?.roleCode;
  const isRestaurantAdmin = role === 'RestaurantAdmin';

  const { data: restaurantInfo } = useQuery({
    queryKey: ['restaurant-info'],
    queryFn: () => apiClient.get('/restaurant').then((res) => res.data || res),
    staleTime: 60000,
  });

  // Kết nối Socket.IO realtime đã xác thực JWT theo vai trò nhân viên
  useEffect(() => {
    if (!role || !token) return;
    const socket = syncStaffSocket(token);

    const onOrderCreated = (payload) => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] });
      queryClient.invalidateQueries({ queryKey: ['orderLines'] });
      queryClient.invalidateQueries({ queryKey: ['tables'] });
      if (role === 'Kitchen' || role === 'Waiter') {
        toast.info(`Có đơn gọi món mới tại ${payload?.tableName || 'bàn'}!`);
      }
    };
    const onOrderLineUpdated = () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] });
      queryClient.invalidateQueries({ queryKey: ['orderLines'] });
      queryClient.invalidateQueries({ queryKey: ['ingredients'] });
      queryClient.invalidateQueries({ queryKey: ['waitingPayments'] });
    };
    const onDishReady = (payload) => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['orderLines'] });
      queryClient.invalidateQueries({ queryKey: ['my-notifications'] });
      if (role === 'Waiter') {
        toast.success(`Bếp đã xong: ${payload?.menuItemName || 'Món ăn'} (${payload?.tableName || ''})`);
      }
    };
    const onCancelRequested = () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] });
      queryClient.invalidateQueries({ queryKey: ['orderLines'] });
      if (isRestaurantAdmin) {
        toast.warning('Có yêu cầu duyệt hủy món mới cần xử lý.');
      }
    };
    const onPaymentRequested = (payload) => {
      queryClient.invalidateQueries({ queryKey: ['tables'] });
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      queryClient.invalidateQueries({ queryKey: ['waitingPayments'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      if (role === 'Cashier' || isRestaurantAdmin) {
        toast.info(`Khách tại ${payload?.tableName || 'bàn'} yêu cầu thanh toán!`);
      }
    };
    const onTableUpdated = (payload) => {
      queryClient.invalidateQueries({ queryKey: ['tables'] });
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      queryClient.invalidateQueries({ queryKey: ['waitingPayments'] });
      if (payload?.type === 'CALL_STAFF' && (role === 'Waiter' || isRestaurantAdmin)) {
        toast.info(`Khách tại ${payload?.tableName || 'bàn'} gọi nhân viên: ${payload?.reason || 'Cần hỗ trợ'}`);
      }
    };
    const onPaymentCompleted = () => {
      queryClient.invalidateQueries({ queryKey: ['tables'] });
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      queryClient.invalidateQueries({ queryKey: ['waitingPayments'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['orderLines'] });
    };
    const onMenuUpdated = () => {
      queryClient.invalidateQueries({ queryKey: ['menu'] });
      queryClient.invalidateQueries({ queryKey: ['adminMenu'] });
      queryClient.invalidateQueries({ queryKey: ['staffMenu'] });
      queryClient.invalidateQueries({ queryKey: ['menu-kitchen'] });
    };
    const onInventoryUpdated = () => {
      queryClient.invalidateQueries({ queryKey: ['ingredients'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-transactions'] });
      queryClient.invalidateQueries({ queryKey: ['purchase-requests'] });
      queryClient.invalidateQueries({ queryKey: ['menu'] });
      queryClient.invalidateQueries({ queryKey: ['menu-kitchen'] });
    };
    const onLowStock = (payload) => {
      queryClient.invalidateQueries({ queryKey: ['ingredients'] });
      queryClient.invalidateQueries({ queryKey: ['my-notifications'] });
      if (isRestaurantAdmin) {
        toast.warning(`Nguyên liệu "${payload?.name || ''}" sắp hết hàng!`);
      }
    };
    const onPurchaseRequestCreated = (payload) => {
      queryClient.invalidateQueries({ queryKey: ['purchase-requests'] });
      queryClient.invalidateQueries({ queryKey: ['my-notifications'] });
      if (isRestaurantAdmin) {
        toast.warning(`Bếp gửi yêu cầu nhập kho: ${payload?.requestCode || ''}`);
      }
    };
    const onShiftUpdated = () => {
      queryClient.invalidateQueries({ queryKey: ['all-shift-registrations'] });
      queryClient.invalidateQueries({ queryKey: ['my-shift-registrations'] });
      queryClient.invalidateQueries({ queryKey: ['attendance-calendar-summary'] });
      queryClient.invalidateQueries({ queryKey: ['my-assignment'] });
      queryClient.invalidateQueries({ queryKey: ['my-attendance'] });
    };
    const onNotificationNew = (payload) => {
      queryClient.invalidateQueries({ queryKey: ['my-notifications'] });
      const t = String(payload?.type || '').toUpperCase();
      if (t.startsWith('SHIFT_')) {
        onShiftUpdated();
        if (payload?.title) {
          if (t === 'SHIFT_CANCEL_REQUEST' || t === 'SHIFT_ADMIN_CANCELLED') {
            toast.warning(`${payload.title}: ${payload.message || ''}`);
          } else {
            toast.info(`${payload.title}: ${payload.message || ''}`);
          }
        }
      }
    };
    const onAuthRevoked = (payload) => {
      toast.error(payload?.message || 'Tài khoản của bạn đã bị khóa.');
      disconnectSocket();
      logout();
      navigate('/login');
    };

    socket.on('order:created', onOrderCreated);
    socket.on('orderline:updated', onOrderLineUpdated);
    socket.on('orderline:ready', onDishReady);
    socket.on('orderline:cancel_requested', onCancelRequested);
    socket.on('payment:requested', onPaymentRequested);
    socket.on('order:payment_requested', onTableUpdated);
    socket.on('table:updated', onTableUpdated);
    socket.on('payment:completed', onPaymentCompleted);
    socket.on('menu:updated', onMenuUpdated);
    socket.on('inventory:updated', onInventoryUpdated);
    socket.on('inventory:low_stock', onLowStock);
    socket.on('purchase_request:created', onPurchaseRequestCreated);
    socket.on('purchase_request:updated', onInventoryUpdated);
    socket.on('shift:updated', onShiftUpdated);
    socket.on('notification:new', onNotificationNew);
    socket.on('auth:revoked', onAuthRevoked);

    return () => {
      socket.off('order:created', onOrderCreated);
      socket.off('orderline:updated', onOrderLineUpdated);
      socket.off('orderline:ready', onDishReady);
      socket.off('orderline:cancel_requested', onCancelRequested);
      socket.off('payment:requested', onPaymentRequested);
      socket.off('order:payment_requested', onTableUpdated);
      socket.off('table:updated', onTableUpdated);
      socket.off('payment:completed', onPaymentCompleted);
      socket.off('menu:updated', onMenuUpdated);
      socket.off('inventory:updated', onInventoryUpdated);
      socket.off('inventory:low_stock', onLowStock);
      socket.off('purchase_request:created', onPurchaseRequestCreated);
      socket.off('purchase_request:updated', onInventoryUpdated);
      socket.off('shift:updated', onShiftUpdated);
      socket.off('notification:new', onNotificationNew);
      socket.off('auth:revoked', onAuthRevoked);
    };
  }, [token, role, isRestaurantAdmin, queryClient, logout, navigate]);

  const handleLogout = () => {
    disconnectSocket();
    logout();
    navigate('/login');
  };

  let navSections = [];

  if (isRestaurantAdmin) {
    navSections = [
      {
        title: 'QUẢN LÝ NHÀ HÀNG',
        items: [
          { path: '/admin', icon: <BarChart2 size={18} />, label: 'Báo cáo doanh thu' },
          { path: '/admin/tables', icon: <Grid size={18} />, label: 'Khu vực, Phòng & Bàn' },
          { path: '/admin/menu', icon: <List size={18} />, label: 'Thực đơn & Định lượng' },
          { path: '/admin/options', icon: <Layers size={18} />, label: 'Biến thể & Tùy chọn' },
          { path: '/admin/inventory', icon: <Package size={18} />, label: 'Kho nguyên liệu' },
          { path: '/admin/assets', icon: <Wrench size={18} />, label: 'Dụng cụ & Tài sản' },
          { path: '/admin/attendance', icon: <Clock size={18} />, label: 'Chấm công & Wi-Fi' },
          { path: '/admin/staff', icon: <Users size={18} />, label: 'Nhân viên & Quyền' },
          { path: '/admin/promotions', icon: <Tag size={18} />, label: 'Khuyến mãi' },
          { path: '/admin/config', icon: <Settings size={18} />, label: 'Cấu hình nhà hàng' },
          { path: '/admin/logs', icon: <History size={18} />, label: 'Nhật ký hoạt động' },
        ],
      },
      {
        title: 'VẬN HÀNH TRỰC TIẾP',
        items: [
          { path: '/staff/tables', icon: <Grid size={18} />, label: 'Sơ đồ bàn' },
          { path: '/staff/orders', icon: <Droplet size={18} />, label: 'Gọi món & Phục vụ' },
          { path: '/kitchen', icon: <ChefHat size={18} />, label: 'Màn hình Bếp' },
          { path: '/cashier', icon: <Grid size={18} />, label: 'Thu ngân' },
        ],
      },
    ];
  } else if (role === 'Kitchen') {
    navSections = [
      {
        title: 'NHÂN VIÊN BẾP',
        items: [
          { path: '/kitchen', icon: <ChefHat size={18} />, label: 'Chế biến & Kho bếp' },
          { path: '/staff/attendance', icon: <Clock size={18} />, label: 'Chấm công cá nhân' },
          { path: '/staff/profile', icon: <User size={18} />, label: 'Hồ sơ cá nhân' },
        ],
      },
    ];
  } else if (role === 'Cashier') {
    navSections = [
      {
        title: 'THU NGÂN',
        items: [
          { path: '/cashier', icon: <Grid size={18} />, label: 'Thu ngân' },
          { path: '/staff/tables', icon: <Grid size={18} />, label: 'Sơ đồ bàn' },
          { path: '/staff/orders', icon: <Droplet size={18} />, label: 'Gọi món & Phục vụ' },
          { path: '/staff/attendance', icon: <Clock size={18} />, label: 'Chấm công cá nhân' },
          { path: '/staff/profile', icon: <User size={18} />, label: 'Hồ sơ cá nhân' },
        ],
      },
    ];
  } else {
    navSections = [
      {
        title: 'PHỤC VỤ',
        items: [
          { path: '/staff/tables', icon: <Grid size={18} />, label: 'Sơ đồ bàn' },
          { path: '/staff/orders', icon: <Droplet size={18} />, label: 'Gọi món & Phục vụ' },
          { path: '/staff/attendance', icon: <Clock size={18} />, label: 'Chấm công cá nhân' },
          { path: '/staff/profile', icon: <User size={18} />, label: 'Hồ sơ cá nhân' },
        ],
      },
    ];
  }

  const isItemActive = (itemPath) => {
    if (itemPath === '/admin') {
      return location.pathname === itemPath || location.pathname === `${itemPath}/`;
    }
    return location.pathname === itemPath || location.pathname.startsWith(`${itemPath}/`);
  };

  const roleLabelMap = {
    RestaurantAdmin: 'Quản lý nhà hàng',
    Waiter: 'Nhân viên phục vụ',
    Cashier: 'Thu ngân',
    Kitchen: 'Nhân viên bếp',
  };

  return (
    <aside className={`bg-white border-r border-gray-200 w-[240px] flex-shrink-0 flex flex-col justify-between fixed md:sticky md:top-0 h-screen z-40 transition-transform ${mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}>
      {/* Brand Header */}
      <div className="relative border-b border-gray-100 shrink-0">
        <div className="p-4 flex items-center justify-between select-none">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size={36} />
            <div className="min-w-0 flex-1">
              <h1 className="font-extrabold text-[14px] text-text-primary leading-tight truncate">
                {restaurantInfo?.Name || 'BBQ HUY BẢO'}
              </h1>
              <p className="text-[11px] text-primary font-bold mt-0.5 flex items-center gap-1 leading-tight">
                <Store size={11} className="shrink-0" />
                <span className="truncate">Nhà hàng Lẩu & Nướng</span>
              </p>
              <span className="inline-block mt-1 text-[10px] bg-primary/10 text-primary font-bold px-1.5 py-0.5 rounded leading-none">
                {roleLabelMap[role] || role}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Scrollable Nav Area */}
      <div className="flex-1 overflow-y-auto min-h-0">
        <nav className="px-3 py-3 space-y-4">
          {navSections.map((section, sIdx) => (
            <div key={sIdx} className="space-y-1">
              <div className="px-3 py-1 text-[10px] font-extrabold text-gray-400 uppercase tracking-wider">
                {section.title}
              </div>
              {section.items.map((item) => {
                const isActive = isItemActive(item.path);

                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={() => setMobileOpen && setMobileOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2 rounded-xl text-[13.5px] font-medium transition-colors relative ${
                      isActive
                        ? 'bg-primary-subtle text-primary font-bold'
                        : 'text-text-secondary hover:bg-gray-100 hover:text-text-primary'
                    }`}
                  >
                    {isActive && <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-primary rounded-r-md"></div>}
                    <div className={`${isActive ? 'text-primary' : 'text-text-tertiary'}`}>
                      {item.icon}
                    </div>
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      {/* Footer / User Profile */}
      <div className="p-4 border-t border-gray-100 shrink-0 bg-white">
        <div className="flex items-center justify-between p-2 hover:bg-gray-50 rounded-lg transition-colors">
          <div
            className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
            onClick={() => navigate(isRestaurantAdmin ? '/admin/profile' : '/staff/profile')}
            title="Xem hồ sơ cá nhân"
          >
            <div className="w-8 h-8 rounded-full bg-text-primary text-white flex items-center justify-center font-bold text-xs shrink-0">
              {staff?.fullName ? staff.fullName.charAt(0).toUpperCase() : 'NV'}
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-bold text-text-primary leading-tight truncate">
                {staff?.fullName || 'Nhân viên'}
              </p>
              <p className="text-[11px] text-text-tertiary mt-0.5 truncate">
                {roleLabelMap[role] || role}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Đăng xuất"
            className="p-1.5 rounded-lg text-text-tertiary hover:text-danger hover:bg-red-50 shrink-0 ml-1"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </aside>
  );
}
