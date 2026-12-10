import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '../../api/client';
import { toast } from 'sonner';
import { Clock, Wifi, Check, X, Edit3, History, Trash2, MapPin, CalendarCheck, ChevronLeft, ChevronRight, Users } from 'lucide-react';
import { format, startOfMonth, endOfMonth, getDay, getDaysInMonth } from 'date-fns';
import PaginationBar from '../../components/PaginationBar';

export default function AttendanceManager() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('shifts'); // shifts | records | wifi
  const [wifiForm, setWifiForm] = useState({ label: '', ipAddress: '', description: '' });
  const [historyModalId, setHistoryModalId] = useState(null);
  const [assignAreaMap, setAssignAreaMap] = useState({}); // { [regId]: areaId }
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(null); // 'YYYY-MM-DD' | null
  const [regPage, setRegPage] = useState(1);
  const REG_PAGE_SIZE = 10;
  const [capacityForm, setCapacityForm] = useState({ minStaffPerDay: 5, maxStaffPerDay: 12 });

  const { data: capacityData } = useQuery({
    queryKey: ['attendance-capacity'],
    queryFn: () => apiClient.get('/attendance/capacity').then((res) => res.data),
  });

  React.useEffect(() => {
    if (capacityData) {
      setCapacityForm({
        minStaffPerDay: capacityData.minStaffPerDay ?? 5,
        maxStaffPerDay: capacityData.maxStaffPerDay ?? 12,
      });
    }
  }, [capacityData]);

  const updateCapacityMutation = useMutation({
    mutationFn: (payload) => apiClient.put('/attendance/capacity', payload),
    onSuccess: () => {
      toast.success('Đã lưu định mức tối thiểu / tối đa nhân viên mỗi ngày!');
      queryClient.invalidateQueries({ queryKey: ['attendance-capacity'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi lưu định mức'),
  });

  const { data: records = [] } = useQuery({
    queryKey: ['all-attendance'],
    queryFn: () => apiClient.get('/attendance').then((res) => res.data || []),
  });

  const { data: registrations = [] } = useQuery({
    queryKey: ['all-shift-registrations'],
    queryFn: () => apiClient.get('/attendance/registrations').then((res) => res.data || []),
  });

  const { data: areas = [] } = useQuery({
    queryKey: ['areas-admin'],
    queryFn: () => apiClient.get('/tables/areas').then((res) => res.data || []),
  });

  const { data: wifiData } = useQuery({
    queryKey: ['wifi-ips'],
    queryFn: () => apiClient.get('/attendance/wifi-ips').then((res) => res.data),
  });

  const { data: historyRows = [] } = useQuery({
    queryKey: ['attendance-history', historyModalId],
    queryFn: () => apiClient.get(`/attendance/${historyModalId}/history`).then((res) => res.data || []),
    enabled: !!historyModalId,
  });

  const assignMutation = useMutation({
    mutationFn: ({ id, status, assignedAreaId }) =>
      apiClient.patch(`/attendance/registrations/${id}/assign`, { status, assignedAreaId }),
    onSuccess: () => {
      toast.success('Đã cập nhật phân công khu vực & duyệt lịch!');
      queryClient.invalidateQueries({ queryKey: ['all-shift-registrations'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi phân công'),
  });

  const reviewMutation = useMutation({
    mutationFn: ({ id, status, reviewNote }) => apiClient.patch(`/attendance/${id}/review`, { status, reviewNote }),
    onSuccess: () => {
      toast.success('Đã cập nhật trạng thái chấm công');
      queryClient.invalidateQueries({ queryKey: ['all-attendance'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi duyệt chấm công'),
  });

  const adjustMutation = useMutation({
    mutationFn: ({ id, checkInTime, checkOutTime, reason }) =>
      apiClient.put(`/attendance/${id}/adjust`, { checkInTime, checkOutTime, reason }),
    onSuccess: () => {
      toast.success('Đã điều chỉnh giờ công và lưu lịch sử!');
      queryClient.invalidateQueries({ queryKey: ['all-attendance'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi điều chỉnh giờ công'),
  });

  const addWifiMutation = useMutation({
    mutationFn: (payload) => apiClient.post('/attendance/wifi-ips', payload),
    onSuccess: () => {
      toast.success('Đã thêm IP Wi-Fi hợp lệ!');
      setWifiForm({ label: '', ipAddress: '', description: '' });
      queryClient.invalidateQueries({ queryKey: ['wifi-ips'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi thêm IP'),
  });

  const deleteWifiMutation = useMutation({
    mutationFn: (id) => apiClient.delete(`/attendance/wifi-ips/${id}`),
    onSuccess: () => {
      toast.success('Đã xóa IP Wi-Fi');
      queryClient.invalidateQueries({ queryKey: ['wifi-ips'] });
    },
  });

  const wifiIps = wifiData?.ips || [];
  const currentIp = wifiData?.currentIp || '';

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
            <Clock className="text-primary" size={26} /> Phân Công Khu Vực, Chấm Công & Wi-Fi
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Duyệt đăng ký ca làm (Bếp 16:00 – 23:00, Phục vụ/Thu ngân 16:30 – 01:00), phân công khu vực làm việc và kiểm soát chấm công qua IP Wi-Fi.
          </p>
        </div>

        <div className="flex bg-white p-1 rounded-xl border border-gray-200 flex-wrap">
          <button
            onClick={() => setTab('shifts')}
            className={`px-4 py-2 rounded-lg text-xs font-bold ${tab === 'shifts' ? 'bg-primary text-white' : 'text-gray-600'}`}
          >
            <CalendarCheck size={14} className="inline mr-1" />
            Phân công & Lịch ca ({registrations.filter((r) => r.Status === 'PENDING').length} chờ)
          </button>
          <button
            onClick={() => setTab('records')}
            className={`px-4 py-2 rounded-lg text-xs font-bold ${tab === 'records' ? 'bg-primary text-white' : 'text-gray-600'}`}
          >
            Bảng chấm công ({records.length})
          </button>
          <button
            onClick={() => setTab('wifi')}
            className={`px-4 py-2 rounded-lg text-xs font-bold ${tab === 'wifi' ? 'bg-primary text-white' : 'text-gray-600'}`}
          >
            IP Wi-Fi ({wifiIps.length})
          </button>
        </div>
      </div>

      {tab === 'shifts' && (() => {
        const year = calendarMonth.getFullYear();
        const monthIdx = calendarMonth.getMonth();
        const daysInMonth = getDaysInMonth(calendarMonth);
        const firstDayJs = getDay(startOfMonth(calendarMonth)); // 0=CN..6=T7
        const leadingBlanks = firstDayJs === 0 ? 6 : firstDayJs - 1; // Thứ 2 đầu tuần
        const monthPrefix = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;

        // Nhóm đăng ký theo ngày YYYY-MM-DD
        const regsByDate = {};
        for (const reg of registrations) {
          if (!reg.WorkDate) continue;
          const key = format(new Date(reg.WorkDate), 'yyyy-MM-dd');
          if (!regsByDate[key]) regsByDate[key] = [];
          regsByDate[key].push(reg);
        }

        const visibleRegistrations = selectedDate
          ? (regsByDate[selectedDate] || [])
          : registrations;
        const totalRegPages = Math.max(1, Math.ceil(visibleRegistrations.length / REG_PAGE_SIZE));
        const safeRegPage = Math.min(regPage, totalRegPages);
        const pagedRegistrations = visibleRegistrations.slice((safeRegPage - 1) * REG_PAGE_SIZE, safeRegPage * REG_PAGE_SIZE);

        const changeMonth = (delta) => {
          setCalendarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
          setSelectedDate(null);
          setRegPage(1);
        };

        const minStaff = Number(capacityData?.minStaffPerDay ?? 5);
        const maxStaff = Number(capacityData?.maxStaffPerDay ?? 12);

        return (
          <div className="space-y-5">
            {/* Thanh cấu hình định mức tối thiểu / tối đa nhân viên 1 ngày */}
            <div className="bg-white rounded-2xl border border-gray-200 px-5 py-3.5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="text-xs text-gray-600">
                <span className="font-black text-gray-900 text-sm">Định mức nhân sự mỗi ngày: </span>
                Tối thiểu <strong className="text-amber-700">{minStaff} NV</strong> – Tối đa <strong className="text-primary">{maxStaff} NV</strong> / ngày (tính chung tất cả nhân viên, không chia theo vai trò).
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <label className="text-xs font-bold text-gray-600 flex items-center gap-1.5">
                  Tối thiểu
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={capacityForm.minStaffPerDay}
                    onChange={(e) => setCapacityForm((p) => ({ ...p, minStaffPerDay: e.target.value }))}
                    className="w-16 px-2 py-1 border border-gray-200 rounded-lg text-xs font-bold text-center"
                  />
                </label>
                <label className="text-xs font-bold text-gray-600 flex items-center gap-1.5">
                  Tối đa
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={capacityForm.maxStaffPerDay}
                    onChange={(e) => setCapacityForm((p) => ({ ...p, maxStaffPerDay: e.target.value }))}
                    className="w-16 px-2 py-1 border border-gray-200 rounded-lg text-xs font-bold text-center"
                  />
                </label>
                <button
                  type="button"
                  disabled={updateCapacityMutation.isPending}
                  onClick={() => updateCapacityMutation.mutate({
                    minStaffPerDay: Number(capacityForm.minStaffPerDay),
                    maxStaffPerDay: Number(capacityForm.maxStaffPerDay),
                  })}
                  className="px-3 py-1.5 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold"
                >
                  Lưu định mức
                </button>
              </div>
            </div>

            {/* Bảng lịch 30/31 ngày */}
            <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="text-base font-black text-gray-900 flex items-center gap-2">
                    <CalendarCheck size={18} className="text-primary" />
                    Lịch đăng ký ca tháng {monthIdx + 1}/{year} ({daysInMonth} ngày)
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Bấm vào từng ô ngày để xem chi tiết danh sách nhân viên đăng ký & phân công khu vực.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {selectedDate && (
                    <button
                      onClick={() => setSelectedDate(null)}
                      className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-xs font-bold text-gray-700"
                    >
                      Xem tất cả ngày ({registrations.length})
                    </button>
                  )}
                  <button
                    onClick={() => changeMonth(-1)}
                    className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-600"
                    title="Tháng trước"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span className="text-xs font-extrabold text-gray-800 min-w-[92px] text-center">
                    Tháng {monthIdx + 1}/{year}
                  </span>
                  <button
                    onClick={() => changeMonth(1)}
                    className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-600"
                    title="Tháng sau"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-bold text-gray-400 uppercase mb-2">
                <div>T2</div>
                <div>T3</div>
                <div>T4</div>
                <div>T5</div>
                <div>T6</div>
                <div>T7</div>
                <div className="text-rose-500">CN</div>
              </div>

              <div className="grid grid-cols-7 gap-2">
                {Array.from({ length: leadingBlanks }).map((_, i) => (
                  <div key={`blank-${i}`} className="min-h-[82px] rounded-xl bg-gray-50/40 border border-dashed border-gray-100" />
                ))}
                {Array.from({ length: daysInMonth }).map((_, idx) => {
                  const dayNum = idx + 1;
                  const dateKey = `${monthPrefix}-${String(dayNum).padStart(2, '0')}`;
                  const dayRegs = regsByDate[dateKey] || [];
                  const activeRegsCount = dayRegs.filter((r) => r.Status !== 'REJECTED').length;
                  const approvedCount = dayRegs.filter((r) => r.Status === 'APPROVED').length;
                  const pendingCount = dayRegs.filter((r) => r.Status === 'PENDING').length;
                  const isSelected = selectedDate === dateKey;
                  const isToday = format(new Date(), 'yyyy-MM-dd') === dateKey;
                  const isUnderMin = activeRegsCount > 0 && activeRegsCount < minStaff;
                  const isAtMax = activeRegsCount >= maxStaff;

                  return (
                    <button
                      key={dateKey}
                      type="button"
                      onClick={() => { setSelectedDate(isSelected ? null : dateKey); setRegPage(1); }}
                      className={`min-h-[92px] p-2 rounded-xl border text-left flex flex-col justify-between transition-all ${
                        isSelected
                          ? 'border-primary bg-orange-50/70 ring-2 ring-primary/20'
                          : dayRegs.length > 0
                            ? 'border-gray-200 bg-white hover:border-primary/50 hover:shadow-xs'
                            : 'border-gray-100 bg-gray-50/50 hover:border-gray-200'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className={`text-xs font-extrabold ${
                          isToday
                            ? 'bg-primary text-white w-5 h-5 rounded-full flex items-center justify-center'
                            : 'text-gray-700'
                        }`}>
                          {dayNum}
                        </span>
                        {activeRegsCount > 0 && (
                          <span className={`inline-flex items-center gap-0.5 text-[10px] font-black px-1.5 py-0.5 rounded-md ${
                            isAtMax ? 'bg-purple-700 text-white' : isUnderMin ? 'bg-amber-600 text-white' : 'bg-emerald-700 text-white'
                          }`}>
                            <Users size={10} /> {activeRegsCount}/{maxStaff}
                          </span>
                        )}
                      </div>

                      {dayRegs.length > 0 ? (
                        <div className="space-y-0.5 mt-1.5">
                          <div className={`text-[10px] font-bold px-1.5 py-0.5 rounded truncate ${
                            isAtMax ? 'text-purple-700 bg-purple-50' : isUnderMin ? 'text-rose-700 bg-rose-50' : 'text-emerald-700 bg-emerald-50'
                          }`}>
                            {isAtMax ? 'Đã đủ tối đa' : isUnderMin ? `Thiếu (cần ≥${minStaff})` : 'Đạt tối thiểu'}
                          </div>
                          {pendingCount > 0 && (
                            <div className="text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded truncate">
                              {approvedCount} duyệt · {pendingCount} chờ
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-[10px] text-gray-300 font-medium">0/{maxStaff} NV</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bảng chi tiết đăng ký ca (lọc theo ngày được chọn hoặc tất cả) */}
            <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
              <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                <p className="text-xs font-extrabold text-gray-700">
                  {selectedDate
                    ? `Danh sách đăng ký ngày ${format(new Date(selectedDate), 'dd/MM/yyyy')} (${visibleRegistrations.length} lượt)`
                    : `Tất cả lượt đăng ký ca (${visibleRegistrations.length} lượt)`}
                </p>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-gray-500 uppercase">
                  <tr>
                    <th className="p-3">Nhân viên</th>
                    <th className="p-3">Ngày làm</th>
                    <th className="p-3">Khung ca đăng ký</th>
                    <th className="p-3">Phân công khu vực</th>
                    <th className="p-3">Trạng thái</th>
                    <th className="p-3 text-right">Duyệt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {pagedRegistrations.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="p-8 text-center text-gray-400 font-medium">
                        Không có nhân viên nào đăng ký ca trong ngày này.
                      </td>
                    </tr>
                  ) : pagedRegistrations.map((reg) => {
                    const selectedAreaId = assignAreaMap[reg.RegistrationID] ?? reg.AssignedAreaID ?? areas[0]?.AreaID ?? '';
                    return (
                      <tr key={reg.RegistrationID}>
                        <td className="p-3">
                          <p className="font-bold text-gray-900">{reg.StaffName}</p>
                          <p className="text-[10px] text-gray-400">{reg.RoleName}</p>
                        </td>
                        <td className="p-3 font-semibold">{reg.WorkDate ? format(new Date(reg.WorkDate), 'dd/MM/yyyy') : '-'}</td>
                        <td className="p-3">
                          <p className="font-bold text-gray-800">{reg.ShiftName}</p>
                          <p className="text-[10px] text-gray-400">{String(reg.StartTime).slice(0, 5)} – {String(reg.EndTime).slice(0, 5)}</p>
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-1.5">
                            <MapPin size={13} className="text-primary shrink-0" />
                            <select
                              value={selectedAreaId}
                              onChange={(e) => setAssignAreaMap((p) => ({ ...p, [reg.RegistrationID]: e.target.value }))}
                              className="px-2.5 py-1.5 border rounded-lg text-xs bg-white font-semibold"
                            >
                              <option value="">-- Chọn khu vực --</option>
                              {areas.map((a) => (
                                <option key={a.AreaID} value={a.AreaID}>{a.Name}</option>
                              ))}
                            </select>
                          </div>
                        </td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                            reg.Status === 'APPROVED' ? 'bg-emerald-50 text-emerald-700' :
                            reg.Status === 'REJECTED' ? 'bg-red-50 text-red-700' :
                            'bg-amber-50 text-amber-700'
                          }`}>
                            {reg.Status}
                          </span>
                        </td>
                        <td className="p-3 text-right space-x-1.5">
                          <button
                            onClick={() => assignMutation.mutate({
                              id: reg.RegistrationID,
                              status: 'APPROVED',
                              assignedAreaId: selectedAreaId ? Number(selectedAreaId) : null,
                            })}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                          >
                            Duyệt & Phân công
                          </button>
                          {reg.Status !== 'REJECTED' && (
                            <button
                              onClick={() => assignMutation.mutate({ id: reg.RegistrationID, status: 'REJECTED', assignedAreaId: null })}
                              className="px-2.5 py-1.5 rounded-lg bg-red-50 text-red-600 font-bold"
                            >
                              Từ chối
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <PaginationBar
                currentPage={safeRegPage}
                totalItems={visibleRegistrations.length}
                pageSize={REG_PAGE_SIZE}
                onPageChange={setRegPage}
                unitLabel="lượt đăng ký"
              />
            </div>
          </div>
        );
      })()}

      {tab === 'records' && (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 text-gray-500 uppercase">
              <tr>
                <th className="p-3">Nhân viên</th>
                <th className="p-3">Ca / Khu vực</th>
                <th className="p-3">Ngày</th>
                <th className="p-3">Check-in / Check-out</th>
                <th className="p-3">Tổng giờ</th>
                <th className="p-3">IP</th>
                <th className="p-3">Trạng thái</th>
                <th className="p-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {records.map((r) => (
                <tr key={r.AttendanceID}>
                  <td className="p-3">
                    <p className="font-bold text-gray-900">{r.StaffName}</p>
                    <p className="text-[10px] text-gray-400">{r.RoleName}</p>
                  </td>
                  <td className="p-3">
                    <p className="font-semibold text-gray-800">{r.ShiftName || 'Ca tự do'}</p>
                    <p className="text-[11px] font-bold text-primary">{r.AssignedAreaName || 'Chưa phân khu'}</p>
                  </td>
                  <td className="p-3 font-semibold">{r.WorkDate ? format(new Date(r.WorkDate), 'dd/MM/yyyy') : '-'}</td>
                  <td className="p-3">
                    <div>Vào: {r.CheckInTime ? format(new Date(r.CheckInTime), 'HH:mm') : '-'}</div>
                    <div>Ra: {r.CheckOutTime ? format(new Date(r.CheckOutTime), 'HH:mm') : 'Chưa check-out'}</div>
                  </td>
                  <td className="p-3 font-bold text-primary">{r.TotalHours ? `${r.TotalHours}h` : '-'}</td>
                  <td className="p-3 font-mono text-gray-500">{r.CheckInIP}</td>
                  <td className="p-3">
                    <span className="px-2 py-0.5 rounded-full bg-gray-100 font-bold text-[10px]">{r.Status}</span>
                  </td>
                  <td className="p-3 text-right space-x-1">
                    {r.Status !== 'CONFIRMED' && (
                      <button
                        onClick={() => reviewMutation.mutate({ id: r.AttendanceID, status: 'CONFIRMED', reviewNote: 'Quản lý xác nhận' })}
                        className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold"
                        title="Xác nhận"
                      >
                        <Check size={13} className="inline" />
                      </button>
                    )}
                    {r.Status !== 'REJECTED' && (
                      <button
                        onClick={() => {
                          const note = prompt('Lý do từ chối:', 'Sai ca làm việc');
                          if (note) reviewMutation.mutate({ id: r.AttendanceID, status: 'REJECTED', reviewNote: note });
                        }}
                        className="px-2 py-1 rounded-lg bg-red-50 text-red-600 font-bold"
                        title="Từ chối"
                      >
                        <X size={13} className="inline" />
                      </button>
                    )}
                    <button
                      onClick={() => {
                        const outTime = prompt('Nhập giờ Check-out bổ sung (YYYY-MM-DD HH:mm:ss):', format(new Date(), 'yyyy-MM-dd HH:mm:ss'));
                        if (!outTime) return;
                        const reason = prompt('Lý do điều chỉnh (bắt buộc):', 'Nhân viên quên check-out');
                        if (!reason) return;
                        adjustMutation.mutate({ id: r.AttendanceID, checkOutTime: outTime, reason });
                      }}
                      className="px-2 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold"
                      title="Điều chỉnh giờ"
                    >
                      <Edit3 size={13} className="inline" />
                    </button>
                    <button
                      onClick={() => setHistoryModalId(r.AttendanceID)}
                      className="px-2 py-1 rounded-lg bg-gray-100 text-gray-700 font-bold"
                      title="Xem lịch sử"
                    >
                      <History size={13} className="inline" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'wifi' && (
        <div className="space-y-6">
          <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 text-xs font-semibold text-blue-900 flex items-center justify-between">
            <span>
              <Wifi size={15} className="inline mr-1.5" />
              Địa chỉ IP công khai hiện tại của bạn mà Backend nhận được: <code className="bg-white px-2 py-0.5 rounded font-bold">{currentIp}</code>
            </span>
            <button
              onClick={() => setWifiForm((p) => ({ ...p, ipAddress: currentIp, label: p.label || 'Wi-Fi hiện tại' }))}
              className="px-3 py-1.5 bg-blue-600 text-white rounded-lg font-bold"
            >
              Dùng IP này
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              addWifiMutation.mutate(wifiForm);
            }}
            className="bg-white rounded-2xl border border-gray-200 p-5 grid grid-cols-1 md:grid-cols-4 gap-3"
          >
            <input placeholder="Tên điểm phát (VD: Wi-Fi Tầng 1)" value={wifiForm.label} onChange={(e) => setWifiForm({ ...wifiForm, label: e.target.value })} className="px-3 py-2 border rounded-xl text-xs" required />
            <input placeholder="Địa chỉ IP (VD: 14.161.22.10)" value={wifiForm.ipAddress} onChange={(e) => setWifiForm({ ...wifiForm, ipAddress: e.target.value })} className="px-3 py-2 border rounded-xl text-xs font-mono" required />
            <input placeholder="Ghi chú" value={wifiForm.description} onChange={(e) => setWifiForm({ ...wifiForm, description: e.target.value })} className="px-3 py-2 border rounded-xl text-xs" />
            <button type="submit" className="bg-primary text-white font-bold rounded-xl text-xs py-2">+ Thêm IP Wi-Fi</button>
          </form>

          <div className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100">
            {wifiIps.map((w) => (
              <div key={w.WifiIPID} className="p-4 flex items-center justify-between text-xs">
                <div>
                  <p className="font-bold text-gray-900">{w.Label} — <code className="text-primary">{w.IPAddress}</code></p>
                  <p className="text-gray-500">{w.Description || 'Đang kích hoạt'}</p>
                </div>
                <button onClick={() => deleteWifiMutation.mutate(w.WifiIPID)} className="text-gray-400 hover:text-red-600 p-1">
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {historyModalId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setHistoryModalId(null)}>
          <div className="bg-white rounded-2xl p-6 w-full max-w-lg space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-extrabold text-gray-900">Lịch sử chỉnh sửa chấm công #{historyModalId}</h3>
            <div className="max-h-80 overflow-y-auto space-y-2 text-xs">
              {historyRows.length === 0 ? (
                <p className="text-gray-400">Chưa có lịch sử chỉnh sửa.</p>
              ) : (
                historyRows.map((h) => (
                  <div key={h.HistoryID} className="p-3 bg-gray-50 rounded-xl border border-gray-100">
                    <p className="font-bold text-gray-900">{h.Action} — bởi {h.ChangedByName || 'Hệ thống'}</p>
                    <p className="text-gray-600 mt-0.5">Lý do: {h.Reason}</p>
                    <p className="text-[10px] text-gray-400 mt-1">{format(new Date(h.ChangedAt), 'dd/MM/yyyy HH:mm:ss')}</p>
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
