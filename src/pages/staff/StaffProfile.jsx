import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '../../api/client';
import { useAuthStore } from '../../store/authStore';
import { User, Phone, Mail, Shield, Save, KeyRound, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';

export default function StaffProfile() {
  const queryClient = useQueryClient();
  const { staff, updateStaff } = useAuthStore();
  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    currentPassword: '',
    newPassword: '',
  });

  const { data: profile, isLoading } = useQuery({
    queryKey: ['my-profile'],
    queryFn: () => apiClient.get('/staff/me').then((res) => res.data),
  });

  useEffect(() => {
    if (profile) {
      setForm((prev) => ({
        ...prev,
        fullName: profile.fullName || '',
        phone: profile.phone || '',
        email: profile.email || '',
      }));
    }
  }, [profile]);

  const updateMutation = useMutation({
    mutationFn: (payload) => apiClient.put('/staff/me', payload),
    onSuccess: (res) => {
      toast.success('Đã cập nhật hồ sơ cá nhân!');
      if (res.data && updateStaff) {
        updateStaff({ fullName: res.data.fullName, phone: res.data.phone, email: res.data.email });
      } else if (res.data) {
        useAuthStore.setState({ staff: { ...staff, fullName: res.data.fullName } });
      }
      setForm((prev) => ({ ...prev, currentPassword: '', newPassword: '' }));
      queryClient.invalidateQueries({ queryKey: ['my-profile'] });
    },
    onError: (err) => toast.error(err?.message || 'Lỗi cập nhật hồ sơ cá nhân'),
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    const payload = {
      fullName: form.fullName,
      phone: form.phone,
      email: form.email,
    };
    if (form.newPassword.trim()) {
      payload.currentPassword = form.currentPassword;
      payload.newPassword = form.newPassword.trim();
    }
    updateMutation.mutate(payload);
  };

  if (isLoading) {
    return <div className="p-10 text-center text-sm text-gray-400">Đang tải hồ sơ cá nhân...</div>;
  }

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
      <div className="bg-white rounded-2xl border border-gray-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary font-black text-2xl flex items-center justify-center shrink-0">
            {(profile?.fullName || staff?.fullName || 'N').charAt(0).toUpperCase()}
          </div>
          <div>
            <h1 className="text-xl font-black text-gray-900 flex items-center gap-2">
              {profile?.fullName || staff?.fullName}
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                <CheckCircle2 size={12} /> Đang hoạt động
              </span>
            </h1>
            <p className="text-xs text-gray-500 font-mono mt-0.5">
              @{profile?.username} · {profile?.roleName} · BBQ HUY BẢO
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-gray-200 p-6 space-y-5 shadow-sm">
        <div className="border-b border-gray-100 pb-3">
          <h2 className="text-base font-extrabold text-gray-900 flex items-center gap-2">
            <User size={18} className="text-primary" /> Thông tin cá nhân của tôi
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Bạn chỉ có thể xem và chỉnh sửa thông tin cá nhân của chính mình. Vai trò & trạng thái do Quản lý nhà hàng phân quyền.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-bold text-gray-600 mb-1">Tên đăng nhập</label>
            <input
              type="text"
              disabled
              value={profile?.username || ''}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-100 text-gray-500 font-mono"
            />
          </div>
          <div>
            <label className="block font-bold text-gray-600 mb-1 flex items-center gap-1">
              <Shield size={12} className="text-primary" /> Vai trò hệ thống
            </label>
            <input
              type="text"
              disabled
              value={profile?.roleName || ''}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-100 text-gray-500 font-bold"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block font-bold text-gray-600 mb-1">Họ và tên *</label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-primary"
            />
          </div>

          <div>
            <label className="block font-bold text-gray-600 mb-1 flex items-center gap-1">
              <Phone size={12} /> Số điện thoại *
            </label>
            <input
              type="tel"
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-primary"
            />
          </div>

          <div>
            <label className="block font-bold text-gray-600 mb-1 flex items-center gap-1">
              <Mail size={12} /> Email
            </label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="nv@bbqhuybao.vn"
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-primary"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-gray-100 space-y-3">
          <h3 className="text-xs font-extrabold text-gray-800 flex items-center gap-1.5">
            <KeyRound size={14} className="text-primary" /> Đổi mật khẩu (để trống nếu không đổi)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-bold text-gray-600 mb-1">Mật khẩu hiện tại</label>
              <input
                type="password"
                value={form.currentPassword}
                onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
                placeholder="Nhập mật khẩu cũ..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block font-bold text-gray-600 mb-1">Mật khẩu mới (≥ 6 ký tự)</label>
              <input
                type="password"
                minLength={6}
                value={form.newPassword}
                onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
                placeholder="Nhập mật khẩu mới..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-primary"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-3 border-t border-gray-100">
          <button
            type="submit"
            disabled={updateMutation.isPending}
            className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-hover text-white text-sm font-bold flex items-center gap-2 shadow-sm"
          >
            <Save size={16} />
            {updateMutation.isPending ? 'Đang lưu...' : 'Lưu hồ sơ cá nhân'}
          </button>
        </div>
      </form>
    </div>
  );
}
