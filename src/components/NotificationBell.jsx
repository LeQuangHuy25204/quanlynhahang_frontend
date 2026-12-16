import React, { useState, useRef, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import apiClient from '../api/client';
import { useAuthStore } from '../store/authStore';
import { Bell, CheckCheck, Package, Clock, AlertTriangle, Utensils, Info } from 'lucide-react';
import { format } from 'date-fns';

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { staff } = useAuthStore();
  const isAdmin = staff?.roleCode === 'RestaurantAdmin';

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const { data } = useQuery({
    queryKey: ['my-notifications'],
    queryFn: () => apiClient.get('/notifications').then((res) => res.data),
    refetchInterval: 10000,
    enabled: !!staff,
  });

  const notifications = data?.notifications || [];
  const unreadCount = data?.unreadCount || 0;

  const markReadMutation = useMutation({
    mutationFn: (id) => apiClient.patch(`/notifications/${id}/read`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['my-notifications'] }),
  });

  const markAllMutation = useMutation({
    mutationFn: () => apiClient.patch('/notifications/read-all'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['my-notifications'] }),
  });

  const resolveRoute = (n) => {
    const ref = (n.referenceType || '').toLowerCase();
    const type = (n.type || '').toLowerCase();
    if (ref.includes('purchaserequest') || type.includes('purchase') || ref.includes('ingredient')) {
      return isAdmin ? '/admin/inventory' : '/kitchen';
    }
    if (ref.includes('shift') || type.includes('shift') || ref.includes('attendance')) {
      if (isAdmin) {
        if (type.includes('shift_cancel_request')) {
          return `/admin/attendance?tab=assign&filter=CANCEL_REQUESTED${n.referenceId ? `&regId=${n.referenceId}` : ''}`;
        }
        if (type.includes('shift_registration')) {
          return '/admin/attendance?tab=assign&filter=PENDING';
        }
        return '/admin/attendance';
      }
      return ref.includes('shift') || type.includes('shift') ? '/staff/attendance?tab=shifts' : '/staff/attendance';
    }
    if (ref.includes('menuitem') || type.includes('menu')) {
      return isAdmin ? '/admin/menu' : '/kitchen';
    }
    if (ref.includes('order') || type.includes('order')) {
      return '/staff/orders';
    }
    return isAdmin ? '/admin' : '/staff/tables';
  };

  const handleClickItem = (n) => {
    if (!n.isRead) {
      markReadMutation.mutate(n.notificationId);
    }
    setOpen(false);
    navigate(resolveRoute(n));
  };

  const getIcon = (type) => {
    const t = (type || '').toUpperCase();
    if (t.includes('PURCHASE')) return <Package size={15} className="text-amber-600" />;
    if (t.includes('SHIFT')) return <Clock size={15} className="text-blue-600" />;
    if (t.includes('OUT_OF_STOCK') || t.includes('LOW_STOCK')) return <AlertTriangle size={15} className="text-rose-600" />;
    if (t.includes('ORDER')) return <Utensils size={15} className="text-emerald-600" />;
    return <Info size={15} className="text-primary" />;
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className="relative inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-gray-200 hover:border-primary/40 hover:bg-orange-50/40 text-gray-700 text-xs font-bold shadow-xs transition-all"
        title="Xem thông báo hệ thống"
      >
        <Bell size={16} className={unreadCount > 0 ? 'text-primary' : 'text-gray-500'} />
        <span className="hidden sm:inline">Thông báo</span>
        {unreadCount > 0 && (
          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[min(calc(100vw-2rem),24rem)] bg-white rounded-2xl shadow-xl border border-gray-200 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between bg-gray-50/70">
            <div>
              <h3 className="text-sm font-black text-gray-900">Thông báo</h3>
              <p className="text-[11px] text-gray-500">
                {unreadCount > 0 ? `${unreadCount} thông báo chưa đọc` : 'Đã xem tất cả thông báo'}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllMutation.mutate()}
                disabled={markAllMutation.isPending}
                className="text-[11px] font-bold text-primary hover:underline flex items-center gap-1"
              >
                <CheckCheck size={13} /> Đọc tất cả
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-gray-100">
            {notifications.length === 0 ? (
              <div className="py-10 text-center text-xs text-gray-400">
                Chưa có thông báo nào.
              </div>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.notificationId}
                  type="button"
                  onClick={() => handleClickItem(n)}
                  className={`w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-gray-50 transition-colors ${
                    !n.isRead ? 'bg-orange-50/40' : ''
                  }`}
                >
                  <div className="w-8 h-8 rounded-xl bg-white border border-gray-200 flex items-center justify-center shrink-0 mt-0.5">
                    {getIcon(n.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className={`text-xs truncate ${!n.isRead ? 'font-black text-gray-900' : 'font-semibold text-gray-700'}`}>
                        {n.title}
                      </p>
                      {!n.isRead && <span className="w-2 h-2 rounded-full bg-primary shrink-0" />}
                    </div>
                    <p className="text-[11px] text-gray-600 mt-0.5 line-clamp-2">{n.message}</p>
                    <p className="text-[10px] text-gray-400 mt-1">
                      {n.createdAt ? format(new Date(n.createdAt), 'dd/MM/yyyy HH:mm') : ''}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
