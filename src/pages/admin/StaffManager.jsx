import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '../../api/client';
import { useAuthStore } from '../../store/authStore';
import { 
  Users, Plus, Search, Shield, Lock, Unlock, Phone, Mail, 
  UserCheck, UserX, X, AlertCircle, Eye, Save 
} from 'lucide-react';
import { toast } from 'sonner';
import PaginationBar from '../../components/PaginationBar';

export default function StaffManager() {
  const queryClient = useQueryClient();
  const { staff: currentStaff } = useAuthStore();
  const isRestaurantAdmin = currentStaff?.roleCode === 'RestaurantAdmin';

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [staffPage, setStaffPage] = useState(1);
  const STAFF_PAGE_SIZE = 10;

  // Modal view/edit staff profile
  const [profileTarget, setProfileTarget] = useState(null);
  const [profileForm, setProfileForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    roleCode: 'Waiter',
    password: '',
  });
  // Modal create staff
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [staffForm, setStaffForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    username: '',
    password: '',
    roleCode: 'Waiter',
  });

  const { data: staffData, isLoading: loadingStaff } = useQuery({
    queryKey: ['staffList'],
    queryFn: () => apiClient.get('/staff').then(res => res.data),
  });
  const staffList = staffData || [];

  // Mutations
  const createStaffMutation = useMutation({
    mutationFn: (data) => apiClient.post('/staff', data),
    onSuccess: () => {
      queryClient.invalidateQueries(['staffList']);
      toast.success('Tạo tài khoản nhân viên mới thành công!');
      setCreateModalOpen(false);
      setStaffForm({
        fullName: '',
        phone: '',
        email: '',
        username: '',
        password: '',
        roleCode: 'Waiter',
      });
    },
    onError: (err) => toast.error(err?.message || 'Lỗi khi tạo nhân viên.'),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, status }) => apiClient.patch(`/staff/${id}/status`, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries(['staffList']);
      toast.success('Cập nhật trạng thái tài khoản thành công!');
    },
    onError: (err) => toast.error(err?.message || 'Lỗi cập nhật trạng thái.'),
  });

  const updateStaffMutation = useMutation({
    mutationFn: ({ id, data }) => apiClient.put(`/staff/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['staffList']);
      toast.success('Đã cập nhật hồ sơ nhân viên!');
      setProfileTarget(null);
    },
    onError: (err) => toast.error(err?.message || 'Lỗi cập nhật hồ sơ nhân viên.'),
  });

  const handleOpenProfile = (target) => {
    setProfileTarget(target);
    setProfileForm({
      fullName: target.FullName || '',
      phone: target.Phone || '',
      email: target.Email || '',
      roleCode: target.RoleCode || 'Waiter',
      password: '',
    });
  };

  const handleSaveProfile = (e) => {
    e.preventDefault();
    if (!profileTarget) return;
    const payload = {
      fullName: profileForm.fullName,
      phone: profileForm.phone,
      email: profileForm.email,
      roleCode: profileForm.roleCode,
    };
    if (profileForm.password && profileForm.password.trim().length >= 6) {
      payload.password = profileForm.password.trim();
    }
    updateStaffMutation.mutate({ id: profileTarget.StaffID, data: payload });
  };

  const handleToggleStatus = (target) => {
    const nextStatus = target.Status === 1 ? 0 : 1;
    toggleStatusMutation.mutate({ id: target.StaffID, status: nextStatus });
  };

  const handleSubmitStaff = (e) => {
    e.preventDefault();
    if (!staffForm.fullName || !staffForm.username || !staffForm.password || !staffForm.phone) {
      return toast.error('Vui lòng điền đầy đủ các thông tin bắt buộc.');
    }
    createStaffMutation.mutate(staffForm);
  };

  const getRoleBadge = (roleCode) => {
    switch (roleCode) {
      case 'RestaurantAdmin':
        return <span className="bg-purple-50 text-purple-700 border border-purple-200 px-2 py-0.5 rounded-lg text-xs font-bold">Quản lý nhà hàng</span>;
      case 'Kitchen':
        return <span className="bg-orange-50 text-orange-700 border border-orange-200 px-2 py-0.5 rounded-lg text-xs font-bold">Nhân viên bếp</span>;
      case 'Cashier':
        return <span className="bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded-lg text-xs font-bold">Thu ngân</span>;
      case 'Waiter':
      default:
        return <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-lg text-xs font-bold">Phục vụ bàn</span>;
    }
  };

  const filteredStaff = staffList.filter((s) => {
    const matchesSearch = s.FullName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          s.Username?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          s.Phone?.includes(searchQuery);
    const matchesRole = roleFilter === 'ALL' || s.RoleCode === roleFilter;
    return matchesSearch && matchesRole;
  });

  const totalStaffPages = Math.max(1, Math.ceil(filteredStaff.length / STAFF_PAGE_SIZE));
  const safeStaffPage = Math.min(staffPage, totalStaffPages);
  const pagedStaff = filteredStaff.slice((safeStaffPage - 1) * STAFF_PAGE_SIZE, safeStaffPage * STAFF_PAGE_SIZE);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <div>
          <h1 className="text-2xl font-black text-gray-800 tracking-tight flex items-center gap-2">
            <Users className="text-primary" size={26} />
            Quản lý Nhân viên
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Cấp phát tài khoản và phân quyền vai trò nhân viên tại BBQ HUY BẢO
          </p>
        </div>

        <div className="flex items-center gap-3">
          {isRestaurantAdmin && (
            <button
              onClick={() => setCreateModalOpen(true)}
              className="bg-primary hover:bg-primary-hover text-white text-sm font-bold px-4 py-2.5 rounded-xl shadow-sm flex items-center gap-2 transition-all active:scale-95"
            >
              <Plus size={18} /> Thêm nhân viên
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="relative w-full md:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
          <input
            type="text"
            placeholder="Tìm theo họ tên, tên đăng nhập, SĐT..."
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setStaffPage(1); }}
            className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:border-primary transition-all"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-1">
          {['ALL', 'RestaurantAdmin', 'Kitchen', 'Cashier', 'Waiter'].map((r) => (
            <button
              key={r}
              onClick={() => { setRoleFilter(r); setStaffPage(1); }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                roleFilter === r
                  ? 'bg-gray-800 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {r === 'ALL' ? 'Tất cả vai trò' : r === 'RestaurantAdmin' ? 'Quản lý nhà hàng' : r === 'Kitchen' ? 'Nhân viên bếp' : r === 'Cashier' ? 'Thu ngân' : 'Phục vụ'}
            </button>
          ))}
        </div>
      </div>

      {/* Staff Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm text-gray-600">
            <thead className="bg-gray-50/80 text-xs uppercase font-bold text-gray-500 border-b border-gray-100">
              <tr>
                <th className="px-6 py-4">Nhân viên</th>
                <th className="px-4 py-4">Vai trò</th>
                <th className="px-4 py-4">Liên hệ</th>
                <th className="px-4 py-4">Nhà hàng</th>
                <th className="px-4 py-4">Trạng thái</th>
                <th className="px-6 py-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loadingStaff ? (
                <tr>
                  <td colSpan="6" className="text-center py-10 text-gray-400 font-medium">
                    Đang tải danh sách nhân viên...
                  </td>
                </tr>
              ) : pagedStaff.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center py-10 text-gray-400 font-medium">
                    Không tìm thấy nhân viên nào phù hợp.
                  </td>
                </tr>
              ) : (
                pagedStaff.map((s) => {
                  const isActive = s.Status === 1;

                  return (
                    <tr key={s.StaffID} className="hover:bg-gray-50/60 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center shrink-0">
                            {s.FullName ? s.FullName.charAt(0).toUpperCase() : 'U'}
                          </div>
                          <div>
                            <p className="font-bold text-gray-800 text-sm">{s.FullName}</p>
                            <p className="text-xs text-gray-400 font-mono">@{s.Username}</p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        {getRoleBadge(s.RoleCode)}
                      </td>

                      <td className="px-4 py-4">
                        <div className="text-xs space-y-0.5">
                          <p className="flex items-center gap-1.5 text-gray-700 font-medium">
                            <Phone size={12} className="text-gray-400" /> {s.Phone}
                          </p>
                          {s.Email && (
                            <p className="flex items-center gap-1.5 text-gray-400">
                              <Mail size={12} className="text-gray-400" /> {s.Email}
                            </p>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-4 text-xs font-semibold text-gray-600">
                        BBQ HUY BẢO
                      </td>

                      <td className="px-4 py-4">
                        {isActive ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                            <UserCheck size={12} /> Đang hoạt động
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 bg-rose-50 px-2.5 py-1 rounded-full border border-rose-200">
                            <UserX size={12} /> Đã khóa
                          </span>
                        )}
                      </td>

                      <td className="px-6 py-4 text-right">
                        {(() => {
                          const isSelf = s.StaffID === currentStaff?.staffId;
                          const isHigherOrEqualRole =
                            !isRestaurantAdmin &&
                            (s.RoleCode === 'RestaurantAdmin' || s.RoleCode === 'BranchManager');
                          const isDisabled = toggleStatusMutation.isPending || isSelf || isHigherOrEqualRole;
                          const tooltipText = isSelf
                            ? 'Không thể tự khóa chính mình'
                            : isHigherOrEqualRole
                              ? 'Quản lý chi nhánh không có quyền khóa/mở khóa Quản trị viên hoặc Quản lý'
                              : isActive
                                ? 'Nhấn để khóa tài khoản'
                                : 'Nhấn để mở tài khoản';

                          return (
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => handleOpenProfile(s)}
                                title="Xem & cập nhật hồ sơ nhân viên"
                                className="px-3 py-1.5 rounded-xl text-xs font-bold border border-gray-200 text-gray-700 hover:border-primary hover:text-primary hover:bg-primary/5 transition-all flex items-center gap-1.5"
                              >
                                <Eye size={13} />
                                <span>Hồ sơ</span>
                              </button>
                              <button
                                onClick={() => !isDisabled && handleToggleStatus(s)}
                                disabled={isDisabled}
                                title={tooltipText}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed ${
                                  isActive
                                    ? 'border-gray-200 text-gray-600 hover:border-rose-300 hover:text-rose-600 hover:bg-rose-50'
                                    : 'border-emerald-300 text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                                }`}
                              >
                                {isActive ? <Lock size={13} /> : <Unlock size={13} />}
                                <span>{isActive ? 'Khóa' : 'Mở khóa'}</span>
                              </button>
                            </div>
                          );
                        })()}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar
          currentPage={safeStaffPage}
          totalItems={filteredStaff.length}
          pageSize={STAFF_PAGE_SIZE}
          onPageChange={setStaffPage}
          unitLabel="nhân viên"
        />
      </div>

      {/* MODAL: Xem & Chỉnh sửa Hồ sơ nhân viên */}
      {profileTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-xl overflow-hidden animate-in fade-in zoom-in duration-150">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-primary/10 text-primary font-black text-lg flex items-center justify-center">
                  {profileTarget.FullName ? profileTarget.FullName.charAt(0).toUpperCase() : 'U'}
                </div>
                <div>
                  <h2 className="font-black text-lg text-gray-800">Hồ sơ nhân viên</h2>
                  <p className="text-xs text-gray-500 font-mono">@{profileTarget.Username} · ID #{profileTarget.StaffID}</p>
                </div>
              </div>
              <button onClick={() => setProfileTarget(null)} className="text-gray-400 hover:text-gray-600">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="p-6 space-y-4">
              <div className="flex flex-wrap items-center gap-2 bg-gray-50 p-3 rounded-xl border border-gray-100 text-xs">
                <span className="font-bold text-gray-500">Vai trò hiện tại:</span>
                {getRoleBadge(profileTarget.RoleCode)}
                <span className="ml-auto font-semibold text-gray-600">
                  Trạng thái: {profileTarget.Status === 1 ? 'Đang hoạt động' : 'Đã khóa'}
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Họ và tên *</label>
                <input
                  type="text"
                  required
                  value={profileForm.fullName}
                  onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Số điện thoại *</label>
                  <input
                    type="tel"
                    required
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Email</label>
                  <input
                    type="email"
                    value={profileForm.email}
                    onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                    placeholder="nv@bbqhuybao.vn"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Vai trò hệ thống *</label>
                  <select
                    value={profileForm.roleCode}
                    onChange={(e) => setProfileForm({ ...profileForm, roleCode: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-primary bg-white"
                  >
                    <option value="Waiter">Nhân viên phục vụ (Waiter)</option>
                    <option value="Cashier">Thu ngân (Cashier)</option>
                    <option value="Kitchen">Nhân viên bếp (Kitchen)</option>
                    <option value="RestaurantAdmin">Quản lý nhà hàng (RestaurantAdmin)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Đổi mật khẩu mới (tùy chọn)</label>
                  <input
                    type="password"
                    minLength={6}
                    value={profileForm.password}
                    onChange={(e) => setProfileForm({ ...profileForm, password: e.target.value })}
                    placeholder="Để trống nếu giữ nguyên"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setProfileTarget(null)}
                  className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-bold text-gray-600 hover:bg-gray-50"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={updateStaffMutation.isPending}
                  className="px-5 py-2.5 rounded-xl bg-primary text-white text-sm font-bold hover:bg-primary-hover shadow-sm flex items-center gap-1.5"
                >
                  <Save size={15} />
                  {updateStaffMutation.isPending ? 'Đang lưu...' : 'Lưu hồ sơ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Thêm nhân viên mới (RestaurantAdmin only) */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-xl overflow-hidden animate-in fade-in zoom-in duration-150">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
              <h2 className="font-black text-lg text-gray-800">Thêm Tài Khoản Nhân Viên Mới</h2>
              <button onClick={() => setCreateModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmitStaff} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Họ và tên *</label>
                <input
                  type="text"
                  required
                  value={staffForm.fullName}
                  onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })}
                  placeholder="VD: Nguyễn Văn A"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Tên đăng nhập *</label>
                  <input
                    type="text"
                    required
                    value={staffForm.username}
                    onChange={(e) => setStaffForm({ ...staffForm, username: e.target.value })}
                    placeholder="VD: waiter_q1"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Mật khẩu ban đầu *</label>
                  <input
                    type="password"
                    required
                    value={staffForm.password}
                    onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                    placeholder="Tối thiểu 6 ký tự..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Số điện thoại *</label>
                  <input
                    type="tel"
                    required
                    value={staffForm.phone}
                    onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
                    placeholder="0901234567"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Email</label>
                  <input
                    type="email"
                    value={staffForm.email}
                    onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                    placeholder="nv@bbq.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-primary"
                  />
                </div>
              </div>

                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Vai trò hệ thống *</label>
                  <select
                    value={staffForm.roleCode}
                    onChange={(e) => setStaffForm({ ...staffForm, roleCode: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-primary bg-white"
                  >
                    <option value="Waiter">Nhân viên phục vụ (Waiter)</option>
                    <option value="Cashier">Thu ngân (Cashier)</option>
                    <option value="Kitchen">Nhân viên bếp (Kitchen)</option>
                    <option value="RestaurantAdmin">Quản lý nhà hàng (RestaurantAdmin)</option>
                  </select>
                </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-bold text-gray-600 hover:bg-gray-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={createStaffMutation.isPending}
                  className="px-5 py-2.5 rounded-xl bg-primary text-white text-sm font-bold hover:bg-primary-hover shadow-sm"
                >
                  {createStaffMutation.isPending ? 'Đang tạo...' : 'Tạo nhân viên'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
