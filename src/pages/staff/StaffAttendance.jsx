import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '../../api/client';
import { useAuthStore } from '../../store/authStore';
import { toast } from 'sonner';
import { Clock, Wifi, LogIn, LogOut, CheckCircle2, AlertCircle, CalendarPlus, MapPin } from 'lucide-react';
import { format } from 'date-fns';

export default function StaffAttendance() {
  const queryClient = useQueryClient();
  const { staff } = useAuthStore();
  const isKitchen = staff?.roleCode === 'Kitchen';
  const [tab, setTab] = useState('attendance'); // attendance | shifts
  const [shiftForm, setShiftForm] = useState({
    shiftId: '',
    workDate: format(new Date(), 'yyyy-MM-dd'),
    assignedAreaId: '',
    note: '',
  });

  const { data, isLoading } = useQuery({
    queryKey: ['my-attendance'],
    queryFn: () => apiClient.get('/attendance/my').then((res) => res.data),
  });

  const { data: shifts = [] } = useQuery({
    queryKey: ['work-shifts'],
    queryFn: () => apiClient.get('/attendance/shifts').then((res) => res.data || []),
  });

  const { data: areas = [] } = useQuery({
    queryKey: ['areas-public'],
    queryFn: () => apiClient.get('/tables/areas').then((res) => res.data || []),
  });

  const { data: registrations = [] } = useQuery({
    queryKey: ['my-shift-registrations'],
    queryFn: () => apiClient.get('/attendance/registrations').then((res) => res.data || []),
  });

  const checkInMutation = useMutation({
    mutationFn: () => apiClient.post('/attendance/check-in'),
    onSuccess: (res) => {
      toast.success(res.message || 'Check-in thành công!');
      queryClient.invalidateQueries({ queryKey: ['my-attendance'] });
    },
    onError: (err) => toast.error(err.message || 'Không thể check-in'),
  });

  const checkOutMutation = useMutation({
    mutationFn: () => apiClient.post('/attendance/check-out'),
    onSuccess: (res) => {
      toast.success(res.message || 'Check-out thành công!');
      queryClient.invalidateQueries({ queryKey: ['my-attendance'] });
    },
    onError: (err) => toast.error(err.message || 'Không thể check-out'),
  });

  const registerShiftMutation = useMutation({
    mutationFn: (payload) => apiClient.post('/attendance/shifts/register', payload),
    onSuccess: () => {
      toast.success('Đã gửi đăng ký lịch làm việc!');
      setShiftForm((prev) => ({ ...prev, note: '' }));
      queryClient.invalidateQueries({ queryKey: ['my-shift-registrations'] });
    },
    onError: (err) => toast.error(err.message || 'Không thể đăng ký ca làm'),
  });

  const records = data?.records || [];
  const currentIp = data?.currentIp || 'Đang xác định...';
  const openShift = records.find((r) => !r.CheckOutTime);

  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const todayApproved = registrations.find(
    (r) => r.Status === 'APPROVED' && String(r.WorkDate).slice(0, 10) === todayStr
  );

  const statusBadge = (status) => {
    const map = {
      PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
      CONFIRMED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      REJECTED: 'bg-red-50 text-red-700 border-red-200',
      NEEDS_ADJUSTMENT: 'bg-orange-50 text-orange-700 border-orange-200',
      ADJUSTED: 'bg-blue-50 text-blue-700 border-blue-200',
    };
    return map[status] || 'bg-gray-100 text-gray-700';
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="bg-white rounded-2xl border border-gray-200 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
            <Clock className="text-primary" size={26} /> Chấm Công & Đăng Ký Lịch Làm
          </h1>
          <p className="text-sm text-gray-500 mt-1 flex items-center gap-1.5 flex-wrap">
            <Wifi size={15} className="text-primary" /> IP máy chủ ghi nhận:
            <code className="px-2 py-0.5 bg-gray-100 rounded font-bold text-gray-800">{currentIp}</code>
            <span className="text-xs text-gray-400">· Mở cửa 17:00 – 01:00 (Bếp chuẩn bị 16:00, đóng bếp 23:00)</span>
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => setTab('attendance')}
            className={`px-4 py-2 rounded-xl text-xs font-bold ${tab === 'attendance' ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600'}`}
          >
            Chấm công Wi-Fi
          </button>
          <button
            onClick={() => setTab('shifts')}
            className={`px-4 py-2 rounded-xl text-xs font-bold ${tab === 'shifts' ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600'}`}
          >
            Đăng ký lịch làm
          </button>
        </div>
      </div>

      {todayApproved && (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex items-center gap-3 text-blue-900 text-sm font-semibold">
          <MapPin className="text-blue-600 shrink-0" />
          <span>
            Lịch hôm nay của bạn: <strong>{todayApproved.ShiftName}</strong> — Khu vực được phân công:{' '}
            <strong className="text-primary">{todayApproved.AssignedAreaName || 'Toàn sảnh'}</strong>
          </span>
        </div>
      )}

      {tab === 'attendance' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            {!openShift ? (
              <button
                onClick={() => checkInMutation.mutate()}
                disabled={checkInMutation.isPending}
                className="px-5 py-3 rounded-xl bg-primary text-white font-bold text-sm flex items-center gap-2 hover:bg-primary-hover shadow-sm"
              >
                <LogIn size={18} /> Check-in Vào Ca
              </button>
            ) : (
              <button
                onClick={() => checkOutMutation.mutate()}
                disabled={checkOutMutation.isPending}
                className="px-5 py-3 rounded-xl bg-emerald-600 text-white font-bold text-sm flex items-center gap-2 hover:bg-emerald-700 shadow-sm"
              >
                <LogOut size={18} /> Check-out Ra Ca
              </button>
            )}
          </div>

          {openShift && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center gap-3 text-emerald-900 text-sm font-semibold">
              <CheckCircle2 className="text-emerald-600 shrink-0" />
              Bạn đang trong ca làm việc từ {format(new Date(openShift.CheckInTime), 'HH:mm dd/MM/yyyy')}
              {openShift.AssignedAreaName ? ` · Khu vực: ${openShift.AssignedAreaName}` : ''} (IP: {openShift.CheckInIP}).
            </div>
          )}

          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
            <div className="p-4 border-b border-gray-100 font-extrabold text-gray-800">
              Lịch sử chấm công
            </div>
            {isLoading ? (
              <p className="p-6 text-center text-gray-400 text-sm">Đang tải...</p>
            ) : records.length === 0 ? (
              <div className="p-8 text-center text-gray-400 text-sm flex flex-col items-center gap-2">
                <AlertCircle size={28} /> Chưa có dữ liệu chấm công nào.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 text-gray-500 uppercase">
                    <tr>
                      <th className="p-3">Ngày</th>
                      <th className="p-3">Ca / Khu vực</th>
                      <th className="p-3">Giờ vào</th>
                      <th className="p-3">Giờ ra</th>
                      <th className="p-3">Tổng giờ</th>
                      <th className="p-3">Trạng thái</th>
                      <th className="p-3">Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {records.map((r) => (
                      <tr key={r.AttendanceID}>
                        <td className="p-3 font-bold text-gray-800">{r.WorkDate ? format(new Date(r.WorkDate), 'dd/MM/yyyy') : '-'}</td>
                        <td className="p-3">
                          <div className="font-semibold text-gray-800">{r.ShiftName || 'Ca tự do'}</div>
                          <div className="text-[11px] text-primary font-bold">{r.AssignedAreaName || 'Chưa phân khu'}</div>
                        </td>
                        <td className="p-3">{r.CheckInTime ? format(new Date(r.CheckInTime), 'HH:mm:ss') : '-'}</td>
                        <td className="p-3">{r.CheckOutTime ? format(new Date(r.CheckOutTime), 'HH:mm:ss') : 'Đang làm'}</td>
                        <td className="p-3 font-bold text-primary">{r.TotalHours ? `${r.TotalHours}h` : '-'}</td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded-full border font-bold text-[10px] ${statusBadge(r.Status)}`}>
                            {r.Status}
                          </span>
                        </td>
                        <td className="p-3 text-gray-500">{r.ReviewNote || r.Note || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'shifts' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              registerShiftMutation.mutate({
                shiftId: Number(shiftForm.shiftId),
                workDate: shiftForm.workDate,
                assignedAreaId: shiftForm.assignedAreaId ? Number(shiftForm.assignedAreaId) : null,
                note: shiftForm.note,
              });
            }}
            className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4"
          >
            <h2 className="font-extrabold text-gray-900 flex items-center gap-2">
              <CalendarPlus size={18} className="text-primary" /> Đăng ký ca làm việc ({isKitchen ? 'Bếp 16:00 – 23:00' : 'Phục vụ 16:30 – 01:00'})
            </h2>
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">Ngày làm việc *</label>
              <input
                type="date"
                value={shiftForm.workDate}
                onChange={(e) => setShiftForm({ ...shiftForm, workDate: e.target.value })}
                className="w-full px-3 py-2 border rounded-xl text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">Khung ca làm *</label>
              <select
                value={shiftForm.shiftId}
                onChange={(e) => setShiftForm({ ...shiftForm, shiftId: e.target.value })}
                className="w-full px-3 py-2 border rounded-xl text-sm bg-white"
                required
              >
                <option value="">-- Chọn khung ca làm --</option>
                {shifts.map((s) => {
                  const hasTimeInName = /\(\d{2}:\d{2}/.test(s.Name || '');
                  const label = hasTimeInName
                    ? s.Name
                    : `${s.Name} (${String(s.StartTime).slice(0, 5)} - ${String(s.EndTime).slice(0, 5)})`;
                  return (
                    <option key={s.ShiftID} value={s.ShiftID}>
                      {label}
                    </option>
                  );
                })}
              </select>
            </div>
            {!isKitchen && (
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Khu vực đề xuất (Quản lý sẽ chốt phân công)</label>
                <select
                  value={shiftForm.assignedAreaId}
                  onChange={(e) => setShiftForm({ ...shiftForm, assignedAreaId: e.target.value })}
                  className="w-full px-3 py-2 border rounded-xl text-sm bg-white"
                >
                  <option value="">-- Để Quản lý phân công khu vực --</option>
                  {areas.map((a) => (
                    <option key={a.AreaID} value={a.AreaID}>{a.Name}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">Ghi chú</label>
              <input
                placeholder="VD: Xin làm khu VIP hoặc ca khuya tới 1h..."
                value={shiftForm.note}
                onChange={(e) => setShiftForm({ ...shiftForm, note: e.target.value })}
                className="w-full px-3 py-2 border rounded-xl text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={registerShiftMutation.isPending}
              className="w-full py-2.5 bg-primary text-white font-bold rounded-xl text-sm hover:bg-primary-hover"
            >
              {registerShiftMutation.isPending ? 'Đang gửi...' : 'Gửi đăng ký ca làm'}
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
            <h3 className="font-extrabold text-gray-900">Lịch đã đăng ký & Phân công khu vực</h3>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {registrations.length === 0 ? (
                <p className="text-xs text-gray-400">Chưa có đăng ký ca làm nào.</p>
              ) : (
                registrations.map((reg) => (
                  <div key={reg.RegistrationID} className="p-3 rounded-xl border border-gray-100 bg-gray-50 flex justify-between items-center text-xs">
                    <div>
                      <p className="font-bold text-gray-900">
                        {reg.WorkDate ? format(new Date(reg.WorkDate), 'dd/MM/yyyy') : ''} · {reg.ShiftName}
                      </p>
                      <p className="text-primary font-semibold mt-0.5">
                        Khu vực: {isKitchen ? 'Bếp nhà hàng' : (reg.AssignedAreaName || 'Chờ Quản lý phân công')}
                      </p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full border font-bold text-[10px] ${statusBadge(reg.Status)}`}>
                      {reg.Status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
