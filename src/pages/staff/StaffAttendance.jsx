import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '../../api/client';
import { useAuthStore } from '../../store/authStore';
import { toast } from 'sonner';
import { Clock, Wifi, LogIn, LogOut, CheckCircle2, AlertCircle, CalendarPlus, MapPin, Wallet, ChevronLeft, ChevronRight, Users, Lock } from 'lucide-react';
import { format, startOfMonth, getDay, getDaysInMonth } from 'date-fns';
import PaginationBar from '../../components/PaginationBar';

export default function StaffAttendance() {
  const queryClient = useQueryClient();
  const { staff } = useAuthStore();
  const isKitchen = staff?.roleCode === 'Kitchen';
  const [tab, setTab] = useState('attendance'); // attendance | shifts | payroll
  const [payrollMonth, setPayrollMonth] = useState(() => format(new Date(), 'yyyy-MM'));
  const [recordPage, setRecordPage] = useState(1);
  const [regPage, setRegPage] = useState(1);
  const PAGE_SIZE = 10;
  const [shiftForm, setShiftForm] = useState({
    activeDate: '',
    shiftId: '',
    assignedAreaId: '',
    note: '',
  });
  const [draftEntries, setDraftEntries] = useState([]);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const calMonthStr = format(calendarMonth, 'yyyy-MM');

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

  const { data: calendarSummary } = useQuery({
    queryKey: ['attendance-calendar-summary', calMonthStr],
    queryFn: () => apiClient.get(`/attendance/calendar-summary?month=${calMonthStr}`).then((res) => res.data),
    enabled: tab === 'shifts',
  });

  const { data: myPayrollRes, isLoading: loadingPayroll } = useQuery({
    queryKey: ['my-payroll', payrollMonth],
    queryFn: () => apiClient.get(`/payroll/my?month=${payrollMonth}`).then((res) => res.data),
    enabled: tab === 'payroll',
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
    onSuccess: (res) => {
      const cnt = res?.data?.insertedIds?.length || 1;
      toast.success(`Đã gửi yêu cầu duyệt đăng ký 1 lượt (${cnt} ngày)! Nhân viên không thể tự sửa sau khi đã gửi.`);
      setDraftEntries([]);
      setShiftForm({ activeDate: '', shiftId: '', assignedAreaId: '', note: '' });
      queryClient.invalidateQueries({ queryKey: ['my-shift-registrations'] });
      queryClient.invalidateQueries({ queryKey: ['attendance-calendar-summary'] });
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
          <button
            onClick={() => setTab('payroll')}
            className={`px-4 py-2 rounded-xl text-xs font-bold ${tab === 'payroll' ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600'}`}
          >
            <Wallet size={13} className="inline mr-1" />
            Bảng lương của tôi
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
            <div className="p-4 border-b border-gray-100 font-extrabold text-gray-800 flex items-center justify-between">
              <span>Lịch sử chấm công ({records.length} buổi)</span>
            </div>
            {isLoading ? (
              <p className="p-6 text-center text-gray-400 text-sm">Đang tải...</p>
            ) : records.length === 0 ? (
              <div className="p-8 text-center text-gray-400 text-sm flex flex-col items-center gap-2">
                <AlertCircle size={28} /> Chưa có dữ liệu chấm công nào.
              </div>
            ) : (() => {
              const totalRecordPages = Math.max(1, Math.ceil(records.length / PAGE_SIZE));
              const safeRecordPage = Math.min(recordPage, totalRecordPages);
              const pagedRecords = records.slice((safeRecordPage - 1) * PAGE_SIZE, safeRecordPage * PAGE_SIZE);
              return (
                <>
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
                        {pagedRecords.map((r) => (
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
                  <PaginationBar
                    currentPage={safeRecordPage}
                    totalItems={records.length}
                    pageSize={PAGE_SIZE}
                    onPageChange={setRecordPage}
                    unitLabel="buổi chấm công"
                  />
                </>
              );
            })()}
          </div>
        </div>
      )}

      {tab === 'shifts' && (() => {
        const win = calendarSummary?.windowStatus;
        const daysMap = calendarSummary?.days || {};
        const minStaff = Number(win?.minStaffPerDay ?? 5);
        const maxStaff = Number(win?.maxStaffPerDay ?? 12);
        const isOpen = win ? win.isOpen : true;
        const minDate = win?.minDate || format(new Date(), 'yyyy-MM-dd');
        const maxDate = win?.maxDate || format(new Date(Date.now() + 14 * 86400000), 'yyyy-MM-dd');

        const firstDay = startOfMonth(calendarMonth);
        const totalDays = getDaysInMonth(calendarMonth);
        const startOffset = (getDay(firstDay) + 6) % 7;
        const ym = format(calendarMonth, 'yyyy-MM');
        const cells = [];
        for (let i = 0; i < startOffset; i++) cells.push(null);
        for (let d = 1; d <= totalDays; d++) {
          const dateStr = `${ym}-${String(d).padStart(2, '0')}`;
          const info = daysMap[dateStr] || { totalCount: 0, approvedCount: 0, pendingCount: 0 };
          cells.push({ day: d, dateStr, ...info });
        }

        const selectDayForEntry = (dateStr, isFull, inRange) => {
          if (!isOpen) {
            toast.error(win?.reason || 'Cổng đăng ký hiện đang đóng.');
            return;
          }
          if (!inRange) {
            toast.error(`Chỉ được đăng ký các ngày từ ${minDate} đến ${maxDate}.`);
            return;
          }
          if (isFull) {
            toast.error(`Ngày ${dateStr} đã đủ tối đa ${maxStaff} nhân viên.`);
            return;
          }
          setShiftForm((prev) => ({ ...prev, activeDate: dateStr }));
        };

        const handleAddEntryToDraft = (e) => {
          e.preventDefault();
          if (!isOpen) {
            toast.error(win?.reason || 'Cổng đăng ký hiện đang đóng.');
            return;
          }
          if (!shiftForm.activeDate || !shiftForm.shiftId) {
            toast.error('Vui lòng chọn 1 ngày trên lịch và chọn khung ca làm.');
            return;
          }
          const dupInDraft = draftEntries.some(
            (x) => x.workDate === shiftForm.activeDate && String(x.shiftId) === String(shiftForm.shiftId)
          );
          if (dupInDraft) {
            toast.error('Bạn đã thêm ngày và ca này vào danh sách chờ gửi rồi.');
            return;
          }
          if (draftEntries.length >= 7) {
            toast.error('Mỗi lượt gửi tuần chỉ tối đa 7 ngày.');
            return;
          }
          const shiftObj = shifts.find((s) => String(s.ShiftID) === String(shiftForm.shiftId));
          const areaObj = areas.find((a) => String(a.AreaID) === String(shiftForm.assignedAreaId));
          setDraftEntries((prev) =>
            [
              ...prev,
              {
                workDate: shiftForm.activeDate,
                shiftId: Number(shiftForm.shiftId),
                shiftName: shiftObj?.Name || `Ca #${shiftForm.shiftId}`,
                assignedAreaId: shiftForm.assignedAreaId ? Number(shiftForm.assignedAreaId) : null,
                areaName: isKitchen ? 'Bếp nhà hàng' : (areaObj?.Name || 'Quản lý phân công'),
                note: shiftForm.note?.trim() || '',
              },
            ].sort((a, b) => a.workDate.localeCompare(b.workDate))
          );
          toast.success(`Đã thêm ngày ${format(new Date(`${shiftForm.activeDate}T00:00:00`), 'dd/MM/yyyy')} vào danh sách gửi tuần. Chọn tiếp ngày khác hoặc bấm Gửi 1 lượt.`);
          setShiftForm((prev) => ({ ...prev, activeDate: '', note: '' }));
        };

        return (
          <div className="space-y-6">
            {/* Banner trạng thái cổng đăng ký ca */}
            <div className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
              isOpen ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}>
              <div className="flex items-start gap-2.5">
                {isOpen ? <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" /> : <Lock size={18} className="text-amber-600 shrink-0 mt-0.5" />}
                <div>
                  <p className="font-extrabold text-sm">
                    {isOpen ? 'Cổng đăng ký lịch làm tuần đang MỞ' : 'Cổng đăng ký lịch làm hiện đang ĐÓNG'}
                  </p>
                  <p className="mt-0.5">
                    {win?.reason} · Phạm vi: <strong>{minDate}</strong> → <strong>{maxDate}</strong>. Chọn từng ngày + ca làm rồi <strong>gửi duyệt 1 lượt</strong> (sau khi gửi không thể tự sửa).
                  </p>
                </div>
              </div>
              <span className="px-3 py-1.5 rounded-xl bg-white/80 border border-gray-200 text-[11px] font-extrabold text-gray-700 shrink-0">
                Đã soạn: {draftEntries.length}/7 ngày
              </span>
            </div>

            {/* Box Lịch 30/31 ngày giống bên Quản lý để biết ngày nào thiếu/đủ người */}
            <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-black text-base text-gray-900 flex items-center gap-2">
                    <CalendarPlus size={18} className="text-primary" />
                    Lịch đăng ký ca tháng {format(calendarMonth, 'MM/yyyy')} ({totalDays} ngày)
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Bấm vào từng ô ngày hợp lệ để chọn/bỏ chọn đăng ký cho tuần. Ưu tiên đăng ký các ngày đang báo <strong className="text-amber-700">Thiếu (cần ≥ {minStaff})</strong>.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCalendarMonth((p) => new Date(p.getFullYear(), p.getMonth() - 1, 1))}
                    className="p-2 rounded-xl border border-gray-200 hover:bg-gray-50"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span className="text-xs font-extrabold text-gray-800 min-w-[110px] text-center">
                    Tháng {format(calendarMonth, 'MM/yyyy')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCalendarMonth((p) => new Date(p.getFullYear(), p.getMonth() + 1, 1))}
                    className="p-2 rounded-xl border border-gray-200 hover:bg-gray-50"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>

              <p className="sm:hidden text-[11px] font-semibold text-gray-400 text-center">← Vuốt ngang để xem đủ lịch 7 ngày →</p>
              <div className="overflow-x-auto -mx-2 px-2 pb-1">
                <div className="min-w-[640px] space-y-2">
                  <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-extrabold text-gray-500 uppercase">
                    <div>T2</div><div>T3</div><div>T4</div><div>T5</div><div>T6</div><div>T7</div><div className="text-red-500">CN</div>
                  </div>

                  <div className="grid grid-cols-7 gap-2">
                    {cells.map((cell, idx) => {
                      if (!cell) return <div key={`empty-${idx}`} className="min-h-[82px] rounded-xl border border-dashed border-gray-100 bg-gray-50/40" />;
                      const isActive = shiftForm.activeDate === cell.dateStr;
                      const inDraft = draftEntries.some((d) => d.workDate === cell.dateStr);
                      const inRange = cell.dateStr >= minDate && cell.dateStr <= maxDate;
                      const isFull = cell.totalCount >= maxStaff;
                      const metMin = cell.totalCount >= minStaff;
                      const isToday = cell.dateStr === (win?.today || format(new Date(), 'yyyy-MM-dd'));

                      return (
                        <button
                          key={cell.dateStr}
                          type="button"
                          onClick={() => selectDayForEntry(cell.dateStr, isFull, inRange)}
                          className={`min-h-[82px] min-w-0 overflow-hidden p-2 rounded-xl border text-left flex flex-col justify-between transition-all ${
                            isActive
                              ? 'border-primary bg-primary/5 ring-2 ring-primary/30'
                              : inDraft
                                ? 'border-emerald-400 bg-emerald-50/60'
                                : inRange && isOpen && !isFull
                                  ? 'border-gray-200 bg-white hover:border-primary/50 hover:shadow-xs'
                                  : 'border-gray-100 bg-gray-50/70 opacity-65'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 w-full">
                            <span className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-xs font-extrabold ${
                              isToday ? 'bg-primary text-white' : 'text-gray-800'
                            }`}>
                              {cell.day}
                            </span>
                            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold inline-flex items-center gap-0.5 shrink-0 ${
                              isFull
                                ? 'bg-gray-200 text-gray-700'
                                : metMin
                                  ? 'bg-emerald-600 text-white'
                                  : cell.totalCount > 0
                                    ? 'bg-amber-600 text-white'
                                    : 'text-gray-400'
                            }`}>
                              <Users size={10} /> {cell.totalCount}/{maxStaff}
                            </span>
                          </div>

                          <div className="space-y-1 mt-1 w-full">
                            {isFull ? (
                              <span className="block text-[10px] font-bold px-1.5 py-0.5 rounded bg-gray-200 text-gray-700 truncate">
                                Đã đủ người
                              </span>
                            ) : metMin ? (
                              <span className="block text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 truncate">
                                Đạt tối thiểu
                              </span>
                            ) : inRange ? (
                              <span className="block text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 truncate">
                                Thiếu (cần ≥{minStaff})
                              </span>
                            ) : (
                              <span className="block text-[10px] text-gray-400 truncate">
                                {cell.totalCount}/{maxStaff} NV
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4">
                <form onSubmit={handleAddEntryToDraft} className="space-y-3">
                  <h2 className="font-extrabold text-gray-900 flex items-center gap-2">
                    <CalendarPlus size={18} className="text-primary" /> Bước 1: Chọn từng ngày & khung ca
                  </h2>

                  <div>
                    <label className="block text-xs font-bold text-gray-600 mb-1">Ngày đang chọn trên lịch *</label>
                    <div className="px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-sm font-bold text-gray-800">
                      {shiftForm.activeDate
                        ? format(new Date(`${shiftForm.activeDate}T00:00:00`), 'dd/MM/yyyy')
                        : 'Chưa chọn (Hãy bấm vào 1 ô ngày trên lịch)'}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-600 mb-1">Khung ca làm cho ngày này *</label>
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
                    disabled={!isOpen || !shiftForm.activeDate || !shiftForm.shiftId}
                    className="w-full py-2 rounded-xl border border-primary text-primary font-bold text-xs hover:bg-primary/5 disabled:opacity-50"
                  >
                    + Thêm ngày này vào danh sách tuần
                  </button>
                </form>

                {/* Bước 2: Danh sách chờ gửi duyệt 1 lượt */}
                <div className="pt-4 border-t border-gray-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-extrabold text-gray-800 uppercase">
                      Bước 2: Danh sách chờ gửi duyệt ({draftEntries.length} ngày)
                    </h3>
                    {draftEntries.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setDraftEntries([])}
                        className="text-[11px] font-bold text-red-600 hover:underline"
                      >
                        Xóa hết
                      </button>
                    )}
                  </div>

                  {draftEntries.length === 0 ? (
                    <p className="text-xs text-gray-400 p-3 rounded-xl border border-dashed border-gray-200 bg-gray-50">
                      Chưa có ngày nào. Chọn từng ngày trên lịch → chọn ca → bấm "+ Thêm ngày này vào danh sách tuần".
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {draftEntries.map((item, idx) => (
                        <div key={`${item.workDate}-${item.shiftId}-${idx}`} className="p-2.5 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-bold text-gray-900 truncate">
                              {format(new Date(`${item.workDate}T00:00:00`), 'dd/MM/yyyy')} · {item.shiftName}
                            </p>
                            <p className="text-[11px] text-primary font-semibold truncate">
                              Khu vực: {item.areaName}{item.note ? ` · ${item.note}` : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setDraftEntries((prev) => prev.filter((_, i) => i !== idx))}
                            className="px-2 py-1 rounded-lg bg-white border border-gray-200 text-red-600 font-bold hover:bg-red-50 shrink-0"
                          >
                            Bỏ
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 font-semibold flex items-start gap-1.5">
                    <Lock size={14} className="shrink-0 mt-0.5" />
                    <span>Sau khi bấm gửi yêu cầu duyệt 1 lượt, bạn không thể tự chỉnh sửa hoặc hủy lịch đã đăng ký. Chỉ Quản lý nhà hàng mới có quyền thay đổi.</span>
                  </div>

                  <button
                    type="button"
                    disabled={registerShiftMutation.isPending || !isOpen || draftEntries.length === 0}
                    onClick={() => {
                      if (!window.confirm(`Xác nhận gửi yêu cầu duyệt ${draftEntries.length} ngày đăng ký? Sau khi gửi bạn sẽ không thể tự chỉnh sửa.`)) return;
                      registerShiftMutation.mutate({
                        entries: draftEntries.map((e) => ({
                          workDate: e.workDate,
                          shiftId: e.shiftId,
                          assignedAreaId: e.assignedAreaId,
                          note: e.note,
                        })),
                      });
                    }}
                    className="w-full py-2.5 bg-primary text-white font-bold rounded-xl text-sm hover:bg-primary-hover disabled:opacity-50"
                  >
                    {registerShiftMutation.isPending ? 'Đang gửi...' : `Gửi yêu cầu duyệt đăng ký 1 lượt (${draftEntries.length} ngày)`}
                  </button>
                </div>
              </div>

          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden flex flex-col justify-between">
            <div className="p-5 space-y-3">
              <h3 className="font-extrabold text-gray-900">Lịch đã đăng ký & Phân công khu vực ({registrations.length})</h3>
              <div className="space-y-2">
                {registrations.length === 0 ? (
                  <p className="text-xs text-gray-400">Chưa có đăng ký ca làm nào.</p>
                ) : (() => {
                  const totalRegPages = Math.max(1, Math.ceil(registrations.length / PAGE_SIZE));
                  const safeRegPage = Math.min(regPage, totalRegPages);
                  const pagedRegs = registrations.slice((safeRegPage - 1) * PAGE_SIZE, safeRegPage * PAGE_SIZE);
                  return pagedRegs.map((reg) => (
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
                  ));
                })()}
              </div>
            </div>
            <PaginationBar
              currentPage={Math.min(regPage, Math.max(1, Math.ceil(registrations.length / PAGE_SIZE)))}
              totalItems={registrations.length}
              pageSize={PAGE_SIZE}
              onPageChange={setRegPage}
              unitLabel="lịch đã đăng ký"
            />
          </div>
        </div>
        </div>
        );
      })()}

      {tab === 'payroll' && (() => {
        const p = myPayrollRes?.payroll;
        const fmtVnd = (n) => new Intl.NumberFormat('vi-VN').format(Math.round(n || 0)) + 'đ';
        return (
          <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
              <div>
                <h2 className="text-lg font-extrabold text-gray-900 flex items-center gap-2">
                  <Wallet size={20} className="text-primary" /> Bảng lương cá nhân (Chỉ xem)
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Lương được tính tự động từ các buổi chấm công đã được Quản lý xác nhận. Chỉ Quản lý nhà hàng mới có quyền điều chỉnh phép tính.
                </p>
              </div>
              <input
                type="month"
                value={payrollMonth}
                onChange={(e) => setPayrollMonth(e.target.value)}
                className="px-3 py-2 border border-gray-200 rounded-xl text-xs font-bold bg-white"
              />
            </div>

            {loadingPayroll ? (
              <p className="text-center py-8 text-xs text-gray-400">Đang tải bảng lương...</p>
            ) : !p ? (
              <p className="text-center py-8 text-xs text-gray-400">Chưa có dữ liệu lương tháng này.</p>
            ) : (
              <div className="space-y-4">
                <div className="bg-orange-50/70 border border-orange-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold text-orange-800 uppercase">Thực nhận tháng {payrollMonth}</p>
                    <p className="text-3xl font-black text-primary mt-1">{fmtVnd(p.netSalary)}</p>
                  </div>
                  <span className={`px-3 py-1.5 rounded-full text-xs font-extrabold ${
                    p.status === 'PAID' ? 'bg-emerald-100 text-emerald-800' :
                    p.status === 'FINALIZED' ? 'bg-blue-100 text-blue-800' :
                    'bg-white text-gray-700 border border-gray-200'
                  }`}>
                    {p.status === 'PAID' ? 'Đã thanh toán' : p.status === 'FINALIZED' ? 'Quản lý đã chốt' : 'Đang tạm tính'}
                  </span>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100">
                    <p className="text-gray-500">Số công đã duyệt</p>
                    <p className="text-base font-black text-gray-900 mt-0.5">{p.confirmedShifts} buổi</p>
                    {p.pendingShifts > 0 && <p className="text-[10px] text-amber-600 font-semibold">+{p.pendingShifts} buổi chờ duyệt</p>}
                  </div>
                  <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100">
                    <p className="text-gray-500">Tổng giờ làm</p>
                    <p className="text-base font-black text-gray-900 mt-0.5">{p.totalHours} giờ</p>
                    <p className="text-[10px] text-gray-400">Chuẩn {p.regularHours}h · OT {p.overtimeHours}h</p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100">
                    <p className="text-gray-500">Đơn giá áp dụng</p>
                    <p className="text-base font-black text-gray-900 mt-0.5">{fmtVnd(p.hourlyRate)}/h</p>
                    <p className="text-[10px] text-gray-400">Hệ số OT: ×{p.overtimeMultiplier}</p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100">
                    <p className="text-gray-500">Phụ cấp ca</p>
                    <p className="text-base font-black text-gray-900 mt-0.5">{fmtVnd(p.allowanceTotal)}</p>
                    <p className="text-[10px] text-gray-400">{fmtVnd(p.allowancePerShift)} / buổi</p>
                  </div>
                </div>

                <div className="bg-gray-50 rounded-xl border border-gray-100 p-4 text-xs space-y-1.5">
                  <div className="flex justify-between"><span className="text-gray-600">Lương giờ chuẩn ({p.regularHours}h × {fmtVnd(p.hourlyRate)}):</span><strong className="text-gray-900">{fmtVnd(p.regularPay)}</strong></div>
                  <div className="flex justify-between"><span className="text-gray-600">Lương tăng ca ({p.overtimeHours}h × {fmtVnd(p.hourlyRate)} × {p.overtimeMultiplier}):</span><strong className="text-gray-900">{fmtVnd(p.overtimePay)}</strong></div>
                  <div className="flex justify-between"><span className="text-gray-600">Phụ cấp ({p.confirmedShifts} ca × {fmtVnd(p.allowancePerShift)}):</span><strong className="text-gray-900">{fmtVnd(p.allowanceTotal)}</strong></div>
                  <div className="flex justify-between"><span className="text-gray-600">Thưởng thêm:</span><strong className="text-emerald-700">+{fmtVnd(p.bonus)}</strong></div>
                  <div className="flex justify-between"><span className="text-gray-600">Khấu trừ / Phạt:</span><strong className="text-rose-600">-{fmtVnd(p.deduction)}</strong></div>
                  {p.note && <p className="text-[11px] text-gray-500 pt-1 border-t border-gray-200">Ghi chú từ Quản lý: {p.note}</p>}
                </div>
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}
