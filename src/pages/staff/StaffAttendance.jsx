import React, { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import apiClient from '../../api/client';
import { useAuthStore } from '../../store/authStore';
import { toast } from 'sonner';
import {
  Clock, Wifi, LogIn, LogOut, CheckCircle2, AlertCircle, AlertTriangle,
  CalendarPlus, MapPin, Wallet, ChevronLeft, ChevronRight, Users, Lock,
  Copy, Trash2, XCircle, Send, X,
} from 'lucide-react';
import { format, startOfMonth, getDay, getDaysInMonth } from 'date-fns';
import PaginationBar from '../../components/PaginationBar';

const getIsoWeekRangeClient = (dateStr) => {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  const dow = utc.getUTCDay();
  const offsetToMon = dow === 0 ? -6 : 1 - dow;
  const mon = new Date(utc.getTime() + offsetToMon * 86400000);
  const days = [];
  for (let i = 0; i < 7; i++) {
    days.push(new Date(mon.getTime() + i * 86400000).toISOString().slice(0, 10));
  }
  return { weekStart: days[0], weekEnd: days[6], days };
};

const fmtShortDate = (dateStr) => {
  if (!dateStr) return '';
  const [, m, d] = String(dateStr).slice(0, 10).split('-');
  return `${d}/${m}`;
};

const MIN_CANCEL_ADVANCE_DAYS = 2;
const computeDaysAheadClient = (todayStr, targetStr) => {
  if (!todayStr || !targetStr) return -1;
  const [ty, tm, td] = String(todayStr).slice(0, 10).split('-').map(Number);
  const [wy, wm, wd] = String(targetStr).slice(0, 10).split('-').map(Number);
  return Math.round((Date.UTC(wy, wm - 1, wd) - Date.UTC(ty, tm - 1, td)) / 86400000);
};

export default function StaffAttendance() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { staff } = useAuthStore();
  const isKitchen = staff?.roleCode === 'Kitchen';
  const isAdmin = staff?.roleCode === 'RestaurantAdmin';
  const [tab, setTab] = useState(() => searchParams.get('tab') || 'attendance'); // attendance | shifts | payroll
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelSelectedIds, setCancelSelectedIds] = useState([]);
  const [cancelReasonInput, setCancelReasonInput] = useState('');

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t && ['attendance', 'shifts', 'payroll'].includes(t)) {
      setTab(t);
    }
  }, [searchParams]);
  const [payrollMonth, setPayrollMonth] = useState(() => format(new Date(), 'yyyy-MM'));
  const [recordPage, setRecordPage] = useState(1);
  const [regPage, setRegPage] = useState(1);
  const PAGE_SIZE = 10;

  const [selectedDates, setSelectedDates] = useState([]);
  const [shiftForm, setShiftForm] = useState({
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
    refetchInterval: 60000,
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
      const late = Number(res?.data?.lateMinutes || 0);
      if (late > 0) {
        toast.warning(`Check-in thành công (Đi trễ ${late} phút so với giờ bắt đầu ca).`);
      } else {
        toast.success(res.message || 'Check-in thành công!');
      }
      queryClient.invalidateQueries({ queryKey: ['my-attendance'] });
    },
    onError: (err) => toast.error(err.message || 'Không thể check-in'),
  });

  const checkOutMutation = useMutation({
    mutationFn: () => apiClient.post('/attendance/check-out'),
    onSuccess: (res) => {
      const early = Number(res?.data?.earlyLeaveMinutes || 0);
      if (early > 0) {
        toast.warning(`Check-out thành công (Về sớm ${early} phút so với giờ kết thúc ca).`);
      } else {
        toast.success(res.message || 'Check-out thành công!');
      }
      queryClient.invalidateQueries({ queryKey: ['my-attendance'] });
    },
    onError: (err) => toast.error(err.message || 'Không thể check-out'),
  });

  const registerShiftMutation = useMutation({
    mutationFn: (payload) => apiClient.post('/attendance/shifts/register', payload),
    onSuccess: (res) => {
      const cnt = res?.data?.insertedIds?.length || 1;
      toast.success(`Đã gửi đăng ký ${cnt} ngày thành công! Bạn có thể hủy các ngày đang chờ duyệt khi cổng còn mở.`);
      setDraftEntries([]);
      setSelectedDates([]);
      setShiftForm((prev) => ({ ...prev, note: '' }));
      queryClient.invalidateQueries({ queryKey: ['my-shift-registrations'] });
      queryClient.invalidateQueries({ queryKey: ['attendance-calendar-summary'] });
    },
    onError: (err) => toast.error(err.message || 'Không thể đăng ký ca làm'),
  });

  const cancelPendingMutation = useMutation({
    mutationFn: (id) => apiClient.delete(`/attendance/registrations/${id}`),
    onSuccess: () => {
      toast.success('Đã hủy lịch đăng ký chờ duyệt.');
      queryClient.invalidateQueries({ queryKey: ['my-shift-registrations'] });
      queryClient.invalidateQueries({ queryKey: ['attendance-calendar-summary'] });
    },
    onError: (err) => toast.error(err.message || 'Không thể hủy lịch đăng ký'),
  });

  const requestCancelBatchMutation = useMutation({
    mutationFn: ({ registrationIds, reason }) =>
      apiClient.post('/attendance/registrations/request-cancel-batch', { registrationIds, reason }),
    onSuccess: (res) => {
      toast.success(res?.message || 'Đã gửi yêu cầu xin hủy ca kèm lý do cho Quản lý!');
      setShowCancelModal(false);
      setCancelSelectedIds([]);
      setCancelReasonInput('');
      queryClient.invalidateQueries({ queryKey: ['my-shift-registrations'] });
      queryClient.invalidateQueries({ queryKey: ['attendance-calendar-summary'] });
    },
    onError: (err) => toast.error(err.message || 'Không thể gửi yêu cầu hủy ca'),
  });

  const records = data?.records || [];
  const currentIp = data?.currentIp || 'Đang xác định...';
  const openShift = records.find((r) => !r.CheckOutTime && r.Status === 'PENDING');
  const overdueNeedsAdjCount = records.filter((r) => r.Status === 'NEEDS_ADJUSTMENT').length;
  const earlyCheckInMinutes = Number(data?.earlyCheckInMinutes ?? 30);

  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const eligibleCancelRegs = useMemo(() => {
    return registrations
      .filter((r) => {
        const dStr = String(r.WorkDateStr || r.WorkDate || '').slice(0, 10);
        return r.Status === 'APPROVED' && computeDaysAheadClient(todayStr, dStr) >= MIN_CANCEL_ADVANCE_DAYS;
      })
      .sort((a, b) =>
        String(a.WorkDateStr || a.WorkDate || '').localeCompare(String(b.WorkDateStr || b.WorkDate || ''))
      );
  }, [registrations, todayStr]);

  const openCancelRequestModal = (preselectIds = []) => {
    setCancelSelectedIds(preselectIds);
    setCancelReasonInput('');
    setShowCancelModal(true);
  };
  const todayApproved = data?.activeShift
    ? {
        ShiftName: data.activeShift.shiftName,
        AssignedAreaName: data.activeShift.assignedAreaName,
        WorkDateStr: data.activeShift.workDateStr,
        StartTime: data.activeShift.startTime,
        EndTime: data.activeShift.endTime,
        checkInWindow: data.activeShift.checkInWindow,
      }
    : registrations.find(
        (r) =>
          (r.Status === 'APPROVED' || r.Status === 'CANCEL_REQUESTED') &&
          String(r.WorkDateStr || r.WorkDate || '').slice(0, 10) === todayStr
      );

  const checkInWindow = todayApproved?.checkInWindow || null;
  const isCheckInTimeValid = isAdmin || (Boolean(todayApproved) && (checkInWindow ? checkInWindow.allowed : true));
  const canCheckIn = isAdmin || (Boolean(todayApproved) && isCheckInTimeValid);
  const checkInBlockedReason = !isAdmin
    ? !todayApproved
      ? 'Hôm nay chưa có ca được duyệt (APPROVED)'
      : checkInWindow?.code === 'TOO_EARLY'
        ? `Chưa tới giờ vào ca — mở Check-in từ ${checkInWindow.earliestHHmm} (sớm tối đa ${earlyCheckInMinutes}p)`
        : checkInWindow?.code === 'SHIFT_ENDED'
          ? `Ca đã kết thúc lúc ${checkInWindow.endHHmm}`
          : ''
    : '';

  const activeRegDateSet = useMemo(() => {
    const s = new Set();
    for (const r of registrations) {
      if (r.Status !== 'REJECTED') {
        s.add(String(r.WorkDateStr || r.WorkDate || '').slice(0, 10));
      }
    }
    return s;
  }, [registrations]);

  const statusBadge = (status) => {
    const map = {
      PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
      CONFIRMED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      REJECTED: 'bg-red-50 text-red-700 border-red-200',
      NEEDS_ADJUSTMENT: 'bg-orange-50 text-orange-700 border-orange-200',
      CANCEL_REQUESTED: 'bg-orange-50 text-orange-700 border-orange-200',
      ADJUSTED: 'bg-blue-50 text-blue-700 border-blue-200',
    };
    return map[status] || 'bg-gray-100 text-gray-700';
  };

  const statusLabel = (status) => {
    const map = {
      PENDING: 'Chờ duyệt',
      CONFIRMED: 'Đã xác nhận',
      APPROVED: 'Đã duyệt',
      REJECTED: 'Đã từ chối',
      NEEDS_ADJUSTMENT: 'Cần điều chỉnh',
      CANCEL_REQUESTED: 'Chờ duyệt hủy',
      ADJUSTED: 'Đã điều chỉnh',
    };
    return map[status] || status;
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
            <span className="text-xs text-gray-400">· Mở cửa 17:00 – 01:00 (Bếp 16:00 – 23:00 · Ân hạn trễ/sớm 5 phút)</span>
          </p>
        </div>

        <div className="flex gap-2 flex-wrap">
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

      {todayApproved ? (
        <div className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm font-semibold ${
          checkInWindow && !checkInWindow.allowed && !isAdmin
            ? 'bg-amber-50 border-amber-200 text-amber-900'
            : 'bg-blue-50 border-blue-200 text-blue-900'
        }`}>
          <div className="flex items-center gap-3">
            <MapPin className={checkInWindow && !checkInWindow.allowed && !isAdmin ? 'text-amber-600 shrink-0' : 'text-blue-600 shrink-0'} />
            <span>
              Lịch ca hiện tại: <strong>{todayApproved.ShiftName}</strong> — Khu vực:{' '}
              <strong className="text-primary">{isKitchen ? 'Bếp nhà hàng' : (todayApproved.AssignedAreaName || 'Toàn sảnh')}</strong>
            </span>
          </div>
          {checkInWindow && !isAdmin && (
            <span className={`text-xs font-extrabold px-2.5 py-1 rounded-full shrink-0 self-start sm:self-auto ${
              checkInWindow.allowed
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-200/80 text-amber-900'
            }`}>
              {checkInWindow.allowed
                ? `Đang trong khung Check-in (${checkInWindow.earliestHHmm} – ${checkInWindow.endHHmm})`
                : checkInWindow.code === 'TOO_EARLY'
                  ? `Mở Check-in lúc ${checkInWindow.earliestHHmm} (sớm tối đa ${earlyCheckInMinutes}p)`
                  : `Ca đã kết thúc lúc ${checkInWindow.endHHmm}`}
            </span>
          )}
        </div>
      ) : !isAdmin && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center gap-3 text-amber-900 text-xs sm:text-sm font-semibold">
          <AlertTriangle className="text-amber-600 shrink-0" size={18} />
          <span>
            Hôm nay bạn chưa có lịch ca được Quản lý duyệt (APPROVED). Bạn cần có ca được duyệt mới có thể bấm Check-in.
          </span>
        </div>
      )}

      {tab === 'attendance' && (
        <div className="space-y-4">
          {overdueNeedsAdjCount > 0 && (
            <div className="bg-orange-50 border border-orange-200 rounded-2xl p-3.5 flex items-center gap-2.5 text-orange-900 text-xs font-semibold">
              <AlertTriangle size={16} className="text-orange-600 shrink-0" />
              <span>
                Bạn có <strong>{overdueNeedsAdjCount}</strong> buổi chấm công ở trạng thái <strong>Cần điều chỉnh</strong> (do quên check-out quá 12 giờ hoặc cần rà soát). Quản lý sẽ cập nhật giờ ra cho bạn; bạn vẫn có thể check-in ca hôm nay bình thường.
              </span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-2">
            {!openShift && checkInBlockedReason && (
              <span className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-2 rounded-xl">
                {checkInBlockedReason}
              </span>
            )}
            {!openShift ? (
              <button
                onClick={() => checkInMutation.mutate()}
                disabled={checkInMutation.isPending || !canCheckIn}
                title={checkInBlockedReason || 'Check-in vào ca'}
                className="px-5 py-3 rounded-xl bg-primary text-white font-bold text-sm flex items-center justify-center gap-2 hover:bg-primary-hover shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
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
              <div>
                Bạn đang trong ca làm việc từ {format(new Date(openShift.CheckInTime), 'HH:mm dd/MM/yyyy')}
                {openShift.AssignedAreaName ? ` · Khu vực: ${openShift.AssignedAreaName}` : (isKitchen ? ' · Bếp nhà hàng' : '')} (IP: {openShift.CheckInIP}).
                {Number(openShift.LateMinutes || 0) > 0 && (
                  <span className="ml-2 px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-xs font-extrabold">
                    Đi trễ {openShift.LateMinutes} phút
                  </span>
                )}
              </div>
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
                    <table className="w-full min-w-[680px] text-left text-xs">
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
                          <tr key={r.AttendanceID} className={r.Status === 'NEEDS_ADJUSTMENT' ? 'bg-orange-50/40' : ''}>
                            <td className="p-3 font-bold text-gray-800">{r.WorkDate ? format(new Date(r.WorkDate), 'dd/MM/yyyy') : '-'}</td>
                            <td className="p-3">
                              <div className="font-semibold text-gray-800">{r.ShiftName || 'Ca linh hoạt'}</div>
                              <div className="text-[11px] text-primary font-bold">
                                {isKitchen ? 'Bếp nhà hàng' : (r.AssignedAreaName || 'Chưa phân khu')}
                              </div>
                            </td>
                            <td className="p-3">
                              <div>{r.CheckInTime ? format(new Date(r.CheckInTime), 'HH:mm:ss') : '-'}</div>
                              {Number(r.LateMinutes || 0) > 0 && (
                                <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold text-[10px]">
                                  Trễ {r.LateMinutes}p
                                </span>
                              )}
                            </td>
                            <td className="p-3">
                              <div>
                                {r.CheckOutTime
                                  ? format(new Date(r.CheckOutTime), 'HH:mm:ss')
                                  : r.Status === 'NEEDS_ADJUSTMENT'
                                    ? <span className="text-orange-700 font-bold">Quên check-out</span>
                                    : 'Đang làm'}
                              </div>
                              {Number(r.EarlyLeaveMinutes || 0) > 0 && (
                                <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[10px]">
                                  Về sớm {r.EarlyLeaveMinutes}p
                                </span>
                              )}
                            </td>
                            <td className="p-3 font-bold text-primary">{r.TotalHours ? `${r.TotalHours}h` : '-'}</td>
                            <td className="p-3">
                              <span className={`px-2 py-0.5 rounded-full border font-bold text-[10px] ${statusBadge(r.Status)}`}>
                                {statusLabel(r.Status)}
                              </span>
                            </td>
                            <td className="p-3 text-gray-500 max-w-[220px]">{r.ReviewNote || r.Note || '-'}</td>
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
        const serviceCap = Number(win?.serviceCapPerDay ?? 8);
        const kitchenCap = Number(win?.kitchenCapPerDay ?? 4);
        const minDaysPerWeek = Number(win?.minDaysPerWeek ?? 4);
        const roleCap = isKitchen ? kitchenCap : serviceCap;
        const isOpen = win ? win.isOpen : true;
        const minDate = win?.minDate || todayStr;
        const maxDate = win?.maxDate || format(new Date(Date.now() + 14 * 86400000), 'yyyy-MM-dd');
        const currentTimeHHmm = win?.currentTime || format(new Date(), 'HH:mm');
        const thisWeekStart = win?.thisWeekStart || getIsoWeekRangeClient(todayStr).weekStart;
        const thisWeekEnd = win?.thisWeekEnd || getIsoWeekRangeClient(todayStr).weekEnd;
        const nextWeekStart = win?.nextWeekStart || '';
        const nextWeekEnd = win?.nextWeekEnd || '';

        const firstDay = startOfMonth(calendarMonth);
        const totalDays = getDaysInMonth(calendarMonth);
        const startOffset = (getDay(firstDay) + 6) % 7;
        const ym = format(calendarMonth, 'yyyy-MM');
        const cells = [];
        for (let i = 0; i < startOffset; i++) cells.push(null);
        for (let d = 1; d <= totalDays; d++) {
          const dateStr = `${ym}-${String(d).padStart(2, '0')}`;
          const info = daysMap[dateStr] || {
            totalCount: 0, approvedCount: 0, pendingCount: 0,
            kitchenCount: 0, waiterCount: 0, cashierCount: 0, serviceCount: 0, byShift: {},
          };
          cells.push({ day: d, dateStr, ...info });
        }

        // Tính tiến độ theo từng tuần (Tuần này & Tuần tới)
        const computeWeekProgress = (wkStart, wkEnd, label) => {
          if (!wkStart || !wkEnd) return null;
          const wk = getIsoWeekRangeClient(wkStart);
          const existingInWeek = new Set();
          const draftInWeek = new Set();
          let availableOpenDays = 0;
          const hasUnstartedToday = shifts.some((s) => String(s.StartTime || '').slice(0, 5) > currentTimeHHmm);

          for (const dStr of wk.days) {
            if (activeRegDateSet.has(dStr)) {
              existingInWeek.add(dStr);
              availableOpenDays += 1;
              continue;
            }
            if (draftEntries.some((de) => de.workDate === dStr)) {
              draftInWeek.add(dStr);
            }
            if (dStr >= minDate && dStr <= maxDate) {
              if (dStr === todayStr && !hasUnstartedToday) continue;
              const info = daysMap[dStr];
              const gCnt = isKitchen ? Number(info?.kitchenCount || 0) : Number(info?.serviceCount || 0);
              const tCnt = Number(info?.totalCount || 0);
              if (gCnt < roleCap && tCnt < maxStaff) {
                availableOpenDays += 1;
              }
            }
          }
          const combined = existingInWeek.size + draftInWeek.size;
          const effectiveMin = isAdmin || minDaysPerWeek <= 0 ? 0 : Math.min(minDaysPerWeek, availableOpenDays);
          return {
            label,
            weekStart: wkStart,
            weekEnd: wkEnd,
            existingCount: existingInWeek.size,
            draftCount: draftInWeek.size,
            combined,
            effectiveMin,
            availableOpenDays,
            met: effectiveMin === 0 || combined >= effectiveMin,
          };
        };

        const thisWeekProg = computeWeekProgress(thisWeekStart, thisWeekEnd, 'Tuần này');
        const nextWeekProg = computeWeekProgress(nextWeekStart, nextWeekEnd, 'Tuần tới');

        const toggleDateSelection = (dateStr, isRoleFull, inRange) => {
          if (!isOpen) {
            toast.error(win?.reason || 'Cổng đăng ký hiện đang đóng.');
            return;
          }
          if (!inRange) {
            toast.error(`Chỉ được đăng ký các ngày từ ${fmtShortDate(minDate)} đến ${fmtShortDate(maxDate)}.`);
            return;
          }
          if (activeRegDateSet.has(dateStr)) {
            toast.error(`Ngày ${fmtShortDate(dateStr)} bạn đã đăng ký ca rồi (mỗi ngày tối đa 1 ca).`);
            return;
          }
          if (draftEntries.some((d) => d.workDate === dateStr)) {
            toast.error(`Ngày ${fmtShortDate(dateStr)} đã có trong danh sách chờ gửi (mỗi ngày chỉ 1 ca).`);
            return;
          }
          if (isRoleFull) {
            toast.error(`Ngày ${fmtShortDate(dateStr)} đã đủ nhân sự cho bộ phận của bạn.`);
            return;
          }
          setSelectedDates((prev) =>
            prev.includes(dateStr) ? prev.filter((x) => x !== dateStr) : [...prev, dateStr].sort()
          );
        };

        const handleAddEntriesToDraft = (e) => {
          e.preventDefault();
          if (!isOpen) {
            toast.error(win?.reason || 'Cổng đăng ký hiện đang đóng.');
            return;
          }
          if (selectedDates.length === 0 || !shiftForm.shiftId) {
            toast.error('Vui lòng chọn ít nhất 1 ngày trên lịch và chọn khung ca làm.');
            return;
          }
          const shiftObj = shifts.find((s) => String(s.ShiftID) === String(shiftForm.shiftId));
          const shiftStartHHmm = String(shiftObj?.StartTime || '').slice(0, 5);
          const areaObj = areas.find((a) => String(a.AreaID) === String(shiftForm.assignedAreaId));

          const validToAdd = [];
          for (const dStr of selectedDates) {
            if (dStr === todayStr && shiftStartHHmm && currentTimeHHmm >= shiftStartHHmm) {
              toast.error(`Ca "${shiftObj?.Name}" hôm nay đã quá giờ bắt đầu (${shiftStartHHmm}), tự động bỏ qua ngày hôm nay.`);
              continue;
            }
            if (draftEntries.some((x) => x.workDate === dStr) || activeRegDateSet.has(dStr)) {
              continue;
            }
            validToAdd.push({
              workDate: dStr,
              shiftId: Number(shiftForm.shiftId),
              shiftName: shiftObj?.Name || `Ca #${shiftForm.shiftId}`,
              assignedAreaId: isKitchen ? null : (shiftForm.assignedAreaId ? Number(shiftForm.assignedAreaId) : null),
              areaName: isKitchen ? 'Bếp nhà hàng' : (areaObj?.Name || 'Quản lý phân công'),
              note: shiftForm.note?.trim() || '',
            });
          }

          if (validToAdd.length === 0) return;
          if (draftEntries.length + validToAdd.length > 14) {
            toast.error('Mỗi lượt gửi chỉ được tối đa 14 ngày.');
            return;
          }

          setDraftEntries((prev) => [...prev, ...validToAdd].sort((a, b) => a.workDate.localeCompare(b.workDate)));
          setSelectedDates([]);
          setShiftForm((prev) => ({ ...prev, note: '' }));
          toast.success(`Đã thêm ${validToAdd.length} ngày vào danh sách chờ gửi!`);
        };

        const handleCopyLastWeek = () => {
          if (!isOpen) {
            toast.error(win?.reason || 'Cổng đăng ký đang đóng.');
            return;
          }
          const targetWeekStart = nextWeekStart || thisWeekStart;
          const [y, m, d] = targetWeekStart.split('-').map(Number);
          const targetMon = new Date(Date.UTC(y, m - 1, d));
          const prevMon = new Date(targetMon.getTime() - 7 * 86400000);
          const prevMonStr = prevMon.toISOString().slice(0, 10);
          const prevSunStr = new Date(prevMon.getTime() + 6 * 86400000).toISOString().slice(0, 10);

          const prevRegs = registrations.filter((r) => {
            const dStr = String(r.WorkDateStr || r.WorkDate || '').slice(0, 10);
            return r.Status !== 'REJECTED' && dStr >= prevMonStr && dStr <= prevSunStr;
          });

          if (prevRegs.length === 0) {
            toast.info(`Không tìm thấy lịch làm tuần trước (${fmtShortDate(prevMonStr)}–${fmtShortDate(prevSunStr)}) để chép.`);
            return;
          }

          const copied = [];
          for (const reg of prevRegs) {
            const oldDateStr = String(reg.WorkDateStr || reg.WorkDate || '').slice(0, 10);
            const [oy, om, od] = oldDateStr.split('-').map(Number);
            const nextDateStr = new Date(Date.UTC(oy, om - 1, od) + 7 * 86400000).toISOString().slice(0, 10);
            if (nextDateStr < minDate || nextDateStr > maxDate) continue;
            if (activeRegDateSet.has(nextDateStr) || draftEntries.some((x) => x.workDate === nextDateStr)) continue;
            const info = daysMap[nextDateStr];
            const gCnt = isKitchen ? Number(info?.kitchenCount || 0) : Number(info?.serviceCount || 0);
            if (gCnt >= roleCap || Number(info?.totalCount || 0) >= maxStaff) continue;
            copied.push({
              workDate: nextDateStr,
              shiftId: Number(reg.ShiftID),
              shiftName: reg.ShiftName || `Ca #${reg.ShiftID}`,
              assignedAreaId: isKitchen ? null : (reg.AssignedAreaID ? Number(reg.AssignedAreaID) : null),
              areaName: isKitchen ? 'Bếp nhà hàng' : (reg.AssignedAreaName || 'Quản lý phân công'),
              note: '',
            });
          }

          if (copied.length === 0) {
            toast.info('Các ngày tương ứng tuần tới đã có lịch hoặc đã đầy slot.');
            return;
          }
          setDraftEntries((prev) => [...prev, ...copied].sort((a, b) => a.workDate.localeCompare(b.workDate)));
          toast.success(`Đã chép ${copied.length} ngày từ tuần trước sang tuần tới!`);
        };

        // Preview số người theo khung ca cho ngày đầu tiên đang chọn
        const previewDate = selectedDates[selectedDates.length - 1] || null;
        const previewInfo = previewDate ? (daysMap[previewDate] || null) : null;

        return (
          <div className="space-y-5">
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
                    {win?.reason} · Phạm vi: <strong>{fmtShortDate(minDate)}</strong> → <strong>{fmtShortDate(maxDate)}</strong> · Định mức tuần: <strong>≥ {minDaysPerWeek} ngày/tuần</strong> (mỗi ngày 1 ca, tự co giãn nếu tuần còn ít slot trống).
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={!isOpen}
                  onClick={handleCopyLastWeek}
                  className="px-3 py-1.5 rounded-xl bg-white border border-gray-200 text-gray-800 hover:bg-gray-50 font-bold text-[11px] inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Copy size={13} /> Chép lịch tuần trước
                </button>
              </div>
            </div>

            {/* Thanh tiến độ định mức tuần (Tuần này vs Tuần tới) */}
            {!isAdmin && minDaysPerWeek > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[thisWeekProg, nextWeekProg].filter(Boolean).map((wk) => {
                  const pct = wk.effectiveMin > 0 ? Math.min(100, Math.round((wk.combined / wk.effectiveMin) * 100)) : 100;
                  return (
                    <div key={wk.weekStart} className={`rounded-2xl border p-3.5 bg-white space-y-2 text-xs ${wk.met ? 'border-emerald-200' : 'border-amber-200'}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-gray-900">
                          {wk.label} ({fmtShortDate(wk.weekStart)} – {fmtShortDate(wk.weekEnd)})
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                          wk.met ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {wk.combined}/{wk.effectiveMin} ngày {wk.met ? '✓ Đạt' : `(thiếu ${wk.effectiveMin - wk.combined})`}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-gray-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${wk.met ? 'bg-emerald-500' : 'bg-amber-500'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-gray-500">
                        Đã gửi: <strong>{wk.existingCount}</strong> · Đang soạn: <strong>{wk.draftCount}</strong>
                        {wk.effectiveMin < minDaysPerWeek && (
                          <span className="text-blue-600 font-semibold"> · Tự giảm định mức còn {wk.effectiveMin} ngày theo số ngày còn trống</span>
                        )}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Box Lịch 30/31 ngày có tách bộ phận */}
            <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-black text-base text-gray-900 flex items-center gap-2">
                    <CalendarPlus size={18} className="text-primary" />
                    Lịch đăng ký ca tháng {format(calendarMonth, 'MM/yyyy')} ({totalDays} ngày)
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Bấm chọn <strong>1 hoặc nhiều ô ngày</strong> hợp lệ để gán cùng khung ca nhanh. Bộ phận của bạn ({isKitchen ? 'Bếp' : 'Phục vụ / Thu ngân'}): tối đa <strong>{roleCap} người/ngày</strong>.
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
                <div className="min-w-[660px] space-y-2">
                  <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-extrabold text-gray-500 uppercase">
                    <div>T2</div><div>T3</div><div>T4</div><div>T5</div><div>T6</div><div>T7</div><div className="text-red-500">CN</div>
                  </div>

                  <div className="grid grid-cols-7 gap-2">
                    {cells.map((cell, idx) => {
                      if (!cell) return <div key={`empty-${idx}`} className="min-h-[88px] rounded-xl border border-dashed border-gray-100 bg-gray-50/40" />;
                      const isSelected = selectedDates.includes(cell.dateStr);
                      const inDraft = draftEntries.some((d) => d.workDate === cell.dateStr);
                      const alreadyRegistered = activeRegDateSet.has(cell.dateStr);
                      const inRange = cell.dateStr >= minDate && cell.dateStr <= maxDate;
                      const roleCount = isKitchen ? Number(cell.kitchenCount || 0) : Number(cell.serviceCount || 0);
                      const isRoleFull = roleCount >= roleCap || cell.totalCount >= maxStaff;
                      const metMin = cell.totalCount >= minStaff;
                      const isToday = cell.dateStr === todayStr;

                      return (
                        <button
                          key={cell.dateStr}
                          type="button"
                          onClick={() => toggleDateSelection(cell.dateStr, isRoleFull, inRange)}
                          className={`min-h-[88px] min-w-0 overflow-hidden p-2 rounded-xl border text-left flex flex-col justify-between transition-all ${
                            isSelected
                              ? 'border-primary bg-primary/10 ring-2 ring-primary/40'
                              : alreadyRegistered
                                ? 'border-blue-300 bg-blue-50/70'
                                : inDraft
                                  ? 'border-emerald-400 bg-emerald-50/70'
                                  : inRange && isOpen && !isRoleFull
                                    ? 'border-gray-200 bg-white hover:border-primary/50 hover:shadow-xs'
                                    : 'border-gray-100 bg-gray-50/70 opacity-60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 w-full">
                            <span className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-xs font-extrabold ${
                              isToday ? 'bg-primary text-white' : 'text-gray-800'
                            }`}>
                              {cell.day}
                            </span>
                            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold inline-flex items-center gap-0.5 shrink-0 ${
                              isRoleFull
                                ? 'bg-gray-200 text-gray-700'
                                : metMin
                                  ? 'bg-emerald-600 text-white'
                                  : cell.totalCount > 0
                                    ? 'bg-amber-600 text-white'
                                    : 'text-gray-400'
                            }`}>
                              <Users size={10} /> {roleCount}/{roleCap}
                            </span>
                          </div>

                          <div className="space-y-0.5 mt-1 w-full">
                            {alreadyRegistered ? (
                              <span className="block text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 truncate">
                                Đã đăng ký
                              </span>
                            ) : inDraft ? (
                              <span className="block text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 truncate">
                                Trong nháp
                              </span>
                            ) : isRoleFull ? (
                              <span className="block text-[10px] font-bold px-1.5 py-0.5 rounded bg-gray-200 text-gray-700 truncate">
                                Đủ bộ phận
                              </span>
                            ) : inRange ? (
                              <span className="block text-[10px] font-semibold text-gray-500 truncate">
                                PV:{cell.serviceCount} · Bếp:{cell.kitchenCount}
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
                <form onSubmit={handleAddEntriesToDraft} className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-extrabold text-gray-900 flex items-center gap-2 text-sm">
                      <CalendarPlus size={18} className="text-primary" /> Bước 1: Chọn ngày & khung ca
                    </h2>
                    {selectedDates.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedDates([])}
                        className="text-[11px] font-bold text-gray-500 hover:text-red-600"
                      >
                        Bỏ chọn ({selectedDates.length})
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-600 mb-1">
                      Ngày đang chọn trên lịch ({selectedDates.length}) *
                    </label>
                    <div className="px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold text-gray-800 flex flex-wrap gap-1.5 min-h-[38px] items-center">
                      {selectedDates.length > 0 ? selectedDates.map((d) => (
                        <span key={d} className="px-2 py-0.5 rounded-lg bg-primary/10 text-primary font-extrabold inline-flex items-center gap-1">
                          {fmtShortDate(d)}
                          <button type="button" onClick={() => setSelectedDates((p) => p.filter((x) => x !== d))} className="hover:text-red-600">×</button>
                        </span>
                      )) : (
                        <span className="text-gray-400 font-normal">Bấm chọn 1 hoặc nhiều ô ngày trên lịch ở trên</span>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-600 mb-1">Khung ca làm áp dụng *</label>
                    <select
                      value={shiftForm.shiftId}
                      onChange={(e) => setShiftForm({ ...shiftForm, shiftId: e.target.value })}
                      className="w-full px-3 py-2 border rounded-xl text-sm bg-white"
                      required
                    >
                      <option value="">-- Chọn khung ca làm --</option>
                      {shifts.map((s) => {
                        const startHHmm = String(s.StartTime || '').slice(0, 5);
                        const isPastToday = selectedDates.length === 1 && selectedDates[0] === todayStr && startHHmm && currentTimeHHmm >= startHHmm;
                        const hasTimeInName = /\(\d{2}:\d{2}/.test(s.Name || '');
                        const baseLabel = hasTimeInName
                          ? s.Name
                          : `${s.Name} (${startHHmm} - ${String(s.EndTime).slice(0, 5)})`;
                        const shiftCnt = previewInfo?.byShift?.[s.ShiftID];
                        const cntSuffix = previewDate && shiftCnt !== undefined ? ` [đã đk: ${shiftCnt}]` : '';
                        return (
                          <option key={s.ShiftID} value={s.ShiftID} disabled={isPastToday}>
                            {baseLabel}{cntSuffix}{isPastToday ? ' (Đã qua giờ vào ca)' : ''}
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
                    disabled={!isOpen || selectedDates.length === 0 || !shiftForm.shiftId}
                    className="w-full py-2 rounded-xl border border-primary text-primary font-bold text-xs hover:bg-primary/5 disabled:opacity-50"
                  >
                    + Thêm {selectedDates.length > 0 ? `${selectedDates.length} ngày đã chọn` : 'ngày'} vào danh sách chờ gửi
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
                      Chưa có ngày nào. Bấm chọn nhiều ngày trên lịch → chọn ca → bấm "+ Thêm vào danh sách chờ gửi" (hoặc bấm "Chép lịch tuần trước").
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

                  <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-[11px] text-blue-800 font-semibold flex items-start gap-1.5">
                    <AlertCircle size={14} className="shrink-0 mt-0.5" />
                    <span>Khi đơn đang <strong>Chờ duyệt</strong> và cổng còn mở, bạn có thể tự hủy để đổi ca. Sau khi Quản lý đã <strong>Duyệt</strong>, nếu bận đột xuất hãy dùng nút <strong>Xin hủy ca</strong>.</span>
                  </div>

                  <button
                    type="button"
                    disabled={registerShiftMutation.isPending || !isOpen || draftEntries.length === 0}
                    onClick={() => {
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
                    {registerShiftMutation.isPending ? 'Đang gửi...' : `Gửi yêu cầu duyệt đăng ký (${draftEntries.length} ngày)`}
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden flex flex-col justify-between">
                <div className="p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h3 className="font-extrabold text-gray-900">Lịch đã đăng ký & Phân công khu vực ({registrations.length})</h3>
                    <button
                      type="button"
                      onClick={() => openCancelRequestModal(eligibleCancelRegs.length === 1 ? [eligibleCancelRegs[0].RegistrationID] : [])}
                      className="px-3 py-1.5 rounded-xl bg-orange-50 border border-orange-200 text-orange-700 hover:bg-orange-100 text-xs font-bold inline-flex items-center gap-1.5 self-start sm:self-auto"
                    >
                      <Send size={13} /> Xin nghỉ / Hủy ca sắp tới
                      {eligibleCancelRegs.length > 0 && (
                        <span className="px-1.5 py-0.2 rounded-full bg-orange-600 text-white text-[10px] font-black">
                          {eligibleCancelRegs.length}
                        </span>
                      )}
                    </button>
                  </div>
                  <p className="text-[11px] text-gray-500">
                    Nếu bận việc đột xuất vào <strong>2, 3... ngày sau</strong> (cách hôm nay tối thiểu {MIN_CANCEL_ADVANCE_DAYS} ngày), hãy gửi yêu cầu kèm lý do để Quản lý xem xét xóa ca và cập nhật lại lịch làm.
                  </p>
                  <div className="space-y-2">
                    {registrations.length === 0 ? (
                      <p className="text-xs text-gray-400">Chưa có đăng ký ca làm nào.</p>
                    ) : (() => {
                      const totalRegPages = Math.max(1, Math.ceil(registrations.length / PAGE_SIZE));
                      const safeRegPage = Math.min(regPage, totalRegPages);
                      const pagedRegs = registrations.slice((safeRegPage - 1) * PAGE_SIZE, safeRegPage * PAGE_SIZE);
                      return pagedRegs.map((reg) => {
                        const workDateStr = String(reg.WorkDateStr || reg.WorkDate || '').slice(0, 10);
                        const daysAhead = computeDaysAheadClient(todayStr, workDateStr);
                        const canSelfCancel = reg.Status === 'PENDING' && isOpen;
                        const canRequestCancel = reg.Status === 'APPROVED' && daysAhead >= MIN_CANCEL_ADVANCE_DAYS;
                        const isNearApprovedShift = reg.Status === 'APPROVED' && daysAhead >= 0 && daysAhead < MIN_CANCEL_ADVANCE_DAYS;
                        return (
                          <div key={reg.RegistrationID} className="p-3 rounded-xl border border-gray-100 bg-gray-50 flex justify-between items-start gap-2 text-xs">
                            <div className="min-w-0">
                              <p className="font-bold text-gray-900">
                                {workDateStr ? format(new Date(`${workDateStr}T00:00:00`), 'dd/MM/yyyy') : ''} · {reg.ShiftName}
                              </p>
                              <p className="text-primary font-semibold mt-0.5">
                                Khu vực: {isKitchen ? 'Bếp nhà hàng' : (reg.AssignedAreaName || 'Chờ Quản lý phân công')}
                              </p>
                              {reg.CancelReason && (
                                <p className="text-[11px] text-orange-700 font-semibold mt-0.5">Lý do xin hủy đã gửi: {reg.CancelReason}</p>
                              )}
                              {reg.Note && (
                                <p className="text-[11px] text-gray-500 mt-0.5">Ghi chú: {reg.Note}</p>
                              )}
                            </div>
                            <div className="flex flex-col items-end gap-1.5 shrink-0">
                              <span className={`px-2 py-0.5 rounded-full border font-bold text-[10px] ${statusBadge(reg.Status)}`}>
                                {statusLabel(reg.Status)}
                              </span>
                              {canSelfCancel && (
                                <button
                                  type="button"
                                  disabled={cancelPendingMutation.isPending}
                                  onClick={() => {
                                    if (window.confirm(`Hủy lịch đăng ký chờ duyệt ngày ${fmtShortDate(workDateStr)}?`)) {
                                      cancelPendingMutation.mutate(reg.RegistrationID);
                                    }
                                  }}
                                  className="px-2 py-0.5 rounded-lg bg-white border border-red-200 text-red-600 hover:bg-red-50 text-[10px] font-bold inline-flex items-center gap-1"
                                >
                                  <Trash2 size={10} /> Hủy chờ duyệt
                                </button>
                              )}
                              {canRequestCancel && (
                                <button
                                  type="button"
                                  onClick={() => openCancelRequestModal([reg.RegistrationID])}
                                  className="px-2.5 py-1 rounded-lg bg-white border border-orange-300 text-orange-700 hover:bg-orange-50 text-[11px] font-bold inline-flex items-center gap-1 shadow-2xs"
                                >
                                  <XCircle size={11} /> Xin hủy ca
                                </button>
                              )}
                              {isNearApprovedShift && (
                                <span className="text-[10px] text-gray-400 italic">Ca sát ngày (liên hệ Quản lý)</span>
                              )}
                            </div>
                          </div>
                        );
                      });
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
                    <p className="text-base font-black text-gray-900 mt-0.5">
                      {p.confirmedShifts} buổi
                      {p.monthlyTargetShifts > 0 && (
                        <span className={`ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                          p.metAttendanceTarget ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                        }`}>
                          /{p.monthlyTargetShifts} định mức
                        </span>
                      )}
                    </p>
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

      {/* Modal Gửi yêu cầu xin nghỉ / hủy ca làm cho Quản lý */}
      {showCancelModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-2xl max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between bg-orange-50/60">
              <div>
                <h3 className="text-base font-black text-gray-900 flex items-center gap-2">
                  <Send size={17} className="text-orange-600" /> Gửi yêu cầu xin nghỉ / hủy ca làm
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Áp dụng cho các ca đã duyệt cách ngày hiện tại từ {MIN_CANCEL_ADVANCE_DAYS} ngày trở lên.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-extrabold text-gray-800 mb-2">
                  1. Chọn ngày / ca làm không thể đi làm ({cancelSelectedIds.length} ca đã chọn)
                </label>
                {eligibleCancelRegs.length === 0 ? (
                  <div className="p-3.5 rounded-xl bg-gray-50 border border-dashed border-gray-200 text-gray-500">
                    Hiện không có ca đã duyệt nào cách hôm nay từ {MIN_CANCEL_ADVANCE_DAYS} ngày trở lên. (Với ca hôm nay hoặc ngày mai, vui lòng báo trực tiếp Quản lý).
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {eligibleCancelRegs.map((r) => {
                      const dStr = String(r.WorkDateStr || r.WorkDate || '').slice(0, 10);
                      const ahead = computeDaysAheadClient(todayStr, dStr);
                      const checked = cancelSelectedIds.includes(r.RegistrationID);
                      return (
                        <label
                          key={r.RegistrationID}
                          className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                            checked ? 'border-orange-400 bg-orange-50/60' : 'border-gray-200 bg-white hover:bg-gray-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setCancelSelectedIds((prev) =>
                                prev.includes(r.RegistrationID)
                                  ? prev.filter((id) => id !== r.RegistrationID)
                                  : [...prev, r.RegistrationID]
                              )
                            }
                            className="mt-0.5 rounded text-orange-600"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-gray-900">
                                {format(new Date(`${dStr}T00:00:00`), 'dd/MM/yyyy')} · {r.ShiftName}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 font-bold text-[10px] shrink-0">
                                Cách {ahead} ngày
                              </span>
                            </div>
                            <p className="text-[11px] text-primary font-semibold mt-0.5">
                              Khu vực: {isKitchen ? 'Bếp nhà hàng' : (r.AssignedAreaName || 'Toàn sảnh')}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label className="block font-extrabold text-gray-800 mb-1.5">
                  2. Lý do gửi Quản lý xem xét <span className="text-red-500">*</span>
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {[
                    'Bận lịch học / lịch thi đột xuất',
                    'Có việc gia đình cần giải quyết',
                    'Sức khỏe không đảm bảo / đi khám bệnh',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCancelReasonInput(preset)}
                      className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-orange-50 hover:text-orange-700 text-gray-700 font-semibold text-[11px] transition-colors"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={3}
                  value={cancelReasonInput}
                  onChange={(e) => setCancelReasonInput(e.target.value)}
                  placeholder="Nhập rõ lý do bạn không thể đi làm trong ngày đã chọn (tối thiểu 3 ký tự)..."
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-orange-400"
                />
              </div>

              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 font-medium">
                Quản lý sẽ nhận thông báo ngay lập tức. Khi Quản lý xác nhận duyệt, ca làm sẽ được xóa khỏi lịch và hệ thống sẽ gửi thông báo kết quả cho bạn.
              </div>
            </div>

            <div className="px-5 py-3.5 bg-gray-50 border-t border-gray-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="px-4 py-2 rounded-xl border border-gray-200 bg-white text-gray-700 font-bold text-xs hover:bg-gray-100"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={
                  requestCancelBatchMutation.isPending ||
                  cancelSelectedIds.length === 0 ||
                  cancelReasonInput.trim().length < 3
                }
                onClick={() =>
                  requestCancelBatchMutation.mutate({
                    registrationIds: cancelSelectedIds,
                    reason: cancelReasonInput.trim(),
                  })
                }
                className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Send size={13} />
                {requestCancelBatchMutation.isPending ? 'Đang gửi...' : `Gửi yêu cầu (${cancelSelectedIds.length} ca)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
