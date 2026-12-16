import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import apiClient from '../../api/client';
import { toast } from 'sonner';
import { Clock, Wifi, Check, X, Edit3, History, Trash2, MapPin, CalendarCheck, ChevronLeft, ChevronRight, Users, Wallet, Save, Download, Search, UserPlus, AlertTriangle } from 'lucide-react';
import { format, startOfMonth, endOfMonth, getDay, getDaysInMonth } from 'date-fns';
import PaginationBar from '../../components/PaginationBar';
import { downloadCsv } from '../../utils/exportCsv';

export default function AttendanceManager() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState(() => searchParams.get('tab') || 'shifts'); // shifts | assign | records | wifi | payroll
  const [cancelReviewTarget, setCancelReviewTarget] = useState(null);
  const [cancelReviewNote, setCancelReviewNote] = useState('');
  const [adminCancelTarget, setAdminCancelTarget] = useState(null);
  const [adminCancelReason, setAdminCancelReason] = useState('');
  const [rejectPendingTarget, setRejectPendingTarget] = useState(null);
  const [rejectPendingNote, setRejectPendingNote] = useState('');
  const [wifiForm, setWifiForm] = useState({ label: '', ipAddress: '', description: '' });
  const [editingWifiId, setEditingWifiId] = useState(null);
  const [historyModalId, setHistoryModalId] = useState(null);
  const [assignAreaMap, setAssignAreaMap] = useState({}); // { [regId]: areaId }
  const [assignShiftMap, setAssignShiftMap] = useState({}); // { [regId]: shiftId }
  const [showDirectAssign, setShowDirectAssign] = useState(false);
  const [directForm, setDirectForm] = useState({
    staffId: '',
    workDate: format(new Date(), 'yyyy-MM-dd'),
    shiftId: '',
    assignedAreaId: '',
    forceOverride: false,
    note: '',
  });
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(null); // 'YYYY-MM-DD' | null
  const [regStatusFilter, setRegStatusFilter] = useState('ALL'); // ALL | PENDING | APPROVED | REJECTED
  const [regPage, setRegPage] = useState(1);
  const REG_PAGE_SIZE = 10;
  const [recordSearch, setRecordSearch] = useState('');
  const [recordStaffFilter, setRecordStaffFilter] = useState('ALL');
  const [recordStatusFilter, setRecordStatusFilter] = useState('ALL');
  const [recordDateFilter, setRecordDateFilter] = useState('');
  const [recordPage, setRecordPage] = useState(1);
  const RECORD_PAGE_SIZE = 10;
  const [payrollMonth, setPayrollMonth] = useState(() => format(new Date(), 'yyyy-MM'));
  const [payrollPage, setPayrollPage] = useState(1);
  const [ruleDrafts, setRuleDrafts] = useState([]);
  const [adjTarget, setAdjTarget] = useState(null);
  const [adjForm, setAdjForm] = useState({ customHourlyRate: '', bonus: 0, deduction: 0, note: '', status: 'DRAFT' });
  const [maxStaffDrafts, setMaxStaffDrafts] = useState({});
  const [capacityForm, setCapacityForm] = useState({
    minStaffPerDay: 5,
    maxStaffPerDay: 12,
    minDaysPerWeek: 4,
    mondayOnly: true,
    openStart: '06:00',
    openEnd: '12:00',
    forceOpen: false,
  });

  const { data: capacityData } = useQuery({
    queryKey: ['attendance-capacity'],
    queryFn: () => apiClient.get('/attendance/capacity').then((res) => res.data),
  });

  React.useEffect(() => {
    if (capacityData) {
      setCapacityForm({
        minStaffPerDay: capacityData.minStaffPerDay ?? 5,
        maxStaffPerDay: capacityData.maxStaffPerDay ?? 12,
        minDaysPerWeek: capacityData.minDaysPerWeek ?? 4,
        mondayOnly: capacityData.mondayOnly ?? true,
        openStart: capacityData.openStart || '06:00',
        openEnd: capacityData.openEnd || '12:00',
        forceOpen: capacityData.forceOpen ?? false,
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

  const { data: workShifts = [] } = useQuery({
    queryKey: ['work-shifts-admin'],
    queryFn: () => apiClient.get('/attendance/shifts').then((res) => res.data || []),
  });

  const { data: staffList = [] } = useQuery({
    queryKey: ['staff-list-assign'],
    queryFn: () => apiClient.get('/staff').then((res) => (res.data || []).filter((s) => Number(s.Status ?? 1) === 1)),
    enabled: tab === 'assign' || showDirectAssign,
  });

  const { data: rawAreas = [] } = useQuery({
    queryKey: ['areas-admin'],
    queryFn: () => apiClient.get('/tables/areas').then((res) => res.data || []),
  });
  const areas = React.useMemo(() => {
    const withTables = rawAreas.filter((a) => Number(a.TableCount ?? 1) > 0);
    return withTables.length > 0 ? withTables : rawAreas;
  }, [rawAreas]);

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
    mutationFn: ({ id, status, assignedAreaId, shiftId, forceOverride = false, note = '' }) =>
      apiClient.patch(`/attendance/registrations/${id}/assign`, { status, assignedAreaId, shiftId, forceOverride, note }),
    onSuccess: () => {
      toast.success('Đã cập nhật phân công khu vực & duyệt lịch!');
      setRejectPendingTarget(null);
      setRejectPendingNote('');
      queryClient.invalidateQueries({ queryKey: ['all-shift-registrations'] });
      queryClient.invalidateQueries({ queryKey: ['attendance-calendar-summary'] });
    },
    onError: (err, vars) => {
      if (err?.status === 409 && vars?.status === 'APPROVED' && !vars?.forceOverride) {
        const reason = window.prompt(`${err.message}\n\nNếu muốn duyệt TĂNG CƯỜNG vượt định mức, hãy nhập lý do (tối thiểu 3 ký tự):`);
        if (reason && reason.trim().length >= 3) {
          assignMutation.mutate({ ...vars, forceOverride: true, note: reason.trim() });
          return;
        }
      }
      toast.error(err.message || 'Lỗi phân công');
    },
  });

  const reviewCancelMutation = useMutation({
    mutationFn: ({ id, action, note }) =>
      apiClient.post(`/attendance/registrations/${id}/review-cancel`, { action, note }),
    onSuccess: (res, vars) => {
      toast.success(
        res?.message ||
          (vars.action === 'APPROVE_CANCEL'
            ? 'Đã duyệt yêu cầu hủy và xóa ca khỏi lịch làm việc!'
            : 'Đã từ chối yêu cầu hủy — giữ nguyên ca làm việc.')
      );
      setCancelReviewTarget(null);
      setCancelReviewNote('');
      queryClient.invalidateQueries({ queryKey: ['all-shift-registrations'] });
      queryClient.invalidateQueries({ queryKey: ['attendance-calendar-summary'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi xử lý yêu cầu hủy ca'),
  });

  const adminCancelShiftMutation = useMutation({
    mutationFn: ({ id, reason }) =>
      apiClient.delete(`/attendance/registrations/${id}/admin-cancel`, { data: { reason } }),
    onSuccess: (res) => {
      toast.success(res?.message || 'Đã hủy và xóa ca khỏi lịch làm việc!');
      setAdminCancelTarget(null);
      setAdminCancelReason('');
      queryClient.invalidateQueries({ queryKey: ['all-shift-registrations'] });
      queryClient.invalidateQueries({ queryKey: ['attendance-calendar-summary'] });
    },
    onError: (err) => toast.error(err.message || 'Không thể hủy ca làm'),
  });

  useEffect(() => {
    const qTab = searchParams.get('tab');
    const qFilter = searchParams.get('filter');
    const qRegId = searchParams.get('regId');
    if (qTab && ['shifts', 'assign', 'records', 'wifi', 'payroll'].includes(qTab)) {
      setTab(qTab);
    }
    if (qFilter && ['ALL', 'PENDING', 'CANCEL_REQUESTED', 'APPROVED', 'REJECTED'].includes(qFilter)) {
      setSelectedDate(null);
      setRegStatusFilter(qFilter);
      setRegPage(1);
    }
    if (qRegId && registrations.length > 0) {
      const found = registrations.find((r) => String(r.RegistrationID) === String(qRegId));
      if (found && found.Status === 'CANCEL_REQUESTED') {
        setCancelReviewTarget(found);
        setCancelReviewNote('');
        const next = new URLSearchParams(searchParams);
        next.delete('regId');
        setSearchParams(next, { replace: true });
      }
    }
  }, [searchParams, registrations, setSearchParams]);

  const directAssignMutation = useMutation({
    mutationFn: (payload) => apiClient.post('/attendance/registrations/admin-assign', payload),
    onSuccess: () => {
      toast.success('Đã xếp ca trực tiếp cho nhân viên!');
      setShowDirectAssign(false);
      setDirectForm((p) => ({ ...p, staffId: '', shiftId: '', assignedAreaId: '', forceOverride: false, note: '' }));
      queryClient.invalidateQueries({ queryKey: ['all-shift-registrations'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi xếp ca trực tiếp'),
  });

  const updateAreaMaxMutation = useMutation({
    mutationFn: ({ areaId, maxStaff }) =>
      apiClient.put(`/tables/areas/${areaId}`, { maxStaff: Number(maxStaff) }),
    onSuccess: () => {
      toast.success('Đã cập nhật số nhân viên tối đa cho khu vực!');
      queryClient.invalidateQueries({ queryKey: ['areas-admin'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi cập nhật định mức khu vực'),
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

  const updateWifiMutation = useMutation({
    mutationFn: ({ id, payload }) => apiClient.put(`/attendance/wifi-ips/${id}`, payload),
    onSuccess: () => {
      toast.success('Đã cập nhật IP Wi-Fi!');
      setEditingWifiId(null);
      setWifiForm({ label: '', ipAddress: '', description: '' });
      queryClient.invalidateQueries({ queryKey: ['wifi-ips'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi cập nhật IP Wi-Fi'),
  });

  const deleteWifiMutation = useMutation({
    mutationFn: (id) => apiClient.delete(`/attendance/wifi-ips/${id}`),
    onSuccess: () => {
      toast.success('Đã xóa IP Wi-Fi');
      queryClient.invalidateQueries({ queryKey: ['wifi-ips'] });
    },
  });

  const { data: payrollData, isLoading: loadingPayroll } = useQuery({
    queryKey: ['admin-payroll', payrollMonth],
    queryFn: () => apiClient.get(`/payroll/summary?month=${payrollMonth}`).then((res) => res.data),
    enabled: tab === 'payroll',
  });

  React.useEffect(() => {
    if (payrollData?.rules) {
      setRuleDrafts(payrollData.rules.map((r) => ({ ...r })));
    }
  }, [payrollData]);

  const saveRulesMutation = useMutation({
    mutationFn: (rules) => apiClient.put('/payroll/rules', { rules }),
    onSuccess: () => {
      toast.success('Đã lưu công thức tính lương!');
      queryClient.invalidateQueries({ queryKey: ['admin-payroll'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi lưu công thức lương'),
  });

  const saveAdjMutation = useMutation({
    mutationFn: ({ staffId, payload }) => apiClient.put(`/payroll/adjustments/${staffId}`, payload),
    onSuccess: () => {
      toast.success('Đã cập nhật bảng lương nhân viên!');
      setAdjTarget(null);
      queryClient.invalidateQueries({ queryKey: ['admin-payroll'] });
    },
    onError: (err) => toast.error(err.message || 'Lỗi cập nhật bảng lương'),
  });

  const wifiIps = wifiData?.ips || [];
  const currentIp = wifiData?.currentIp || '';
  const allCancelRequestedRegs = registrations.filter((r) => r.Status === 'CANCEL_REQUESTED');

  return (
    <div className="p-3 sm:p-6 max-w-7xl mx-auto space-y-5">
      {allCancelRequestedRegs.length > 0 && (
        <div className="rounded-2xl border border-orange-300 bg-orange-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start gap-2.5 text-xs text-orange-950">
            <AlertTriangle size={18} className="text-orange-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-black text-sm text-orange-900">
                Có {allCancelRequestedRegs.length} yêu cầu xin hủy ca làm từ nhân viên đang chờ xác nhận
              </p>
              <p className="mt-0.5 text-orange-800">
                Bấm xem để kiểm tra lý do xin nghỉ; khi duyệt hệ thống sẽ tự động xóa ca khỏi lịch làm và thông báo cho nhân viên.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setTab('assign');
              setSelectedDate(null);
              setRegStatusFilter('CANCEL_REQUESTED');
              setRegPage(1);
              if (allCancelRequestedRegs.length === 1) {
                setCancelReviewTarget(allCancelRequestedRegs[0]);
                setCancelReviewNote('');
              }
            }}
            className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shrink-0 self-start sm:self-auto"
          >
            Xem lý do & Xử lý ngay
          </button>
        </div>
      )}
      <div className="flex flex-col gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900 flex items-start gap-2">
            <Clock className="text-primary shrink-0" size={24} />
            <span>Phân Công Khu Vực, Chấm Công & <span className="whitespace-nowrap">Wi-Fi</span></span>
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            Duyệt đăng ký ca làm (Bếp 16:00 – 23:00, Phục vụ/Thu ngân 16:30 – 01:00), phân công khu vực làm việc và kiểm soát chấm công qua IP Wi-Fi.
          </p>
        </div>

        <div className="flex bg-white p-1 rounded-xl border border-gray-200 overflow-x-auto max-w-full gap-1 sm:flex-wrap shrink-0 self-start lg:self-end">
          <button
            onClick={() => setTab('shifts')}
            className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 ${tab === 'shifts' ? 'bg-primary text-white' : 'text-gray-600 hover:bg-gray-50'}`}
          >
            <CalendarCheck size={14} className="inline mr-1" />
            Lịch & Cổng ca
          </button>
          <button
            onClick={() => setTab('assign')}
            className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 ${tab === 'assign' ? 'bg-primary text-white' : 'text-gray-600 hover:bg-gray-50'}`}
          >
            <MapPin size={14} className="inline mr-1" />
            Phân công & Duyệt ({registrations.filter((r) => r.Status === 'PENDING' || r.Status === 'CANCEL_REQUESTED').length} chờ)
          </button>
          <button
            onClick={() => setTab('records')}
            className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 ${tab === 'records' ? 'bg-primary text-white' : 'text-gray-600 hover:bg-gray-50'}`}
          >
            Bảng chấm công ({records.length})
          </button>
          <button
            onClick={() => setTab('wifi')}
            className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 ${tab === 'wifi' ? 'bg-primary text-white' : 'text-gray-600 hover:bg-gray-50'}`}
          >
            IP Wi-Fi ({wifiIps.length})
          </button>
          <button
            onClick={() => setTab('payroll')}
            className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 ${tab === 'payroll' ? 'bg-primary text-white' : 'text-gray-600 hover:bg-gray-50'}`}
          >
            <Wallet size={14} className="inline mr-1" />
            Tính lương
          </button>
        </div>
      </div>

      {(tab === 'shifts' || tab === 'assign') && (() => {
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

        const dateScopedRegistrations = selectedDate
          ? (regsByDate[selectedDate] || [])
          : registrations;
        const pendingRegsCount = dateScopedRegistrations.filter((r) => r.Status === 'PENDING').length;
        const cancelReqRegsCount = dateScopedRegistrations.filter((r) => r.Status === 'CANCEL_REQUESTED').length;
        const approvedRegsCount = dateScopedRegistrations.filter((r) => r.Status === 'APPROVED').length;
        const rejectedRegsCount = dateScopedRegistrations.filter((r) => r.Status === 'REJECTED').length;

        const visibleRegistrations = regStatusFilter === 'ALL'
          ? dateScopedRegistrations
          : dateScopedRegistrations.filter((r) => r.Status === regStatusFilter);
        const totalRegPages = Math.max(1, Math.ceil(visibleRegistrations.length / REG_PAGE_SIZE));
        const safeRegPage = Math.min(regPage, totalRegPages);
        const pagedRegistrations = visibleRegistrations.slice((safeRegPage - 1) * REG_PAGE_SIZE, safeRegPage * REG_PAGE_SIZE);

        const targetAreaDate = selectedDate || format(new Date(), 'yyyy-MM-dd');
        const targetAreaRegs = (regsByDate[targetAreaDate] || []).filter((r) => r.Status === 'APPROVED' || r.Status === 'CANCEL_REQUESTED');
        const kitchenAssigned = targetAreaRegs.filter((r) => r.RoleCode === 'Kitchen');

        const changeMonth = (delta) => {
          setCalendarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
          setSelectedDate(null);
          setRegPage(1);
        };

        const minStaff = Number(capacityData?.minStaffPerDay ?? 5);
        const maxStaff = Number(capacityData?.maxStaffPerDay ?? 12);
        const minDaysPerWeek = Number(capacityData?.minDaysPerWeek ?? 4);
        const serviceCap = Number(capacityData?.serviceCapPerDay ?? 8);
        const kitchenCap = Number(capacityData?.kitchenCapPerDay ?? 4);

        return (
          <div className="space-y-5">
            {tab === 'shifts' && (
              <>
            {/* Thanh cấu hình định mức & cổng mở đăng ký ca */}
            <div className="bg-white rounded-2xl border border-gray-200 px-5 py-3.5 shadow-sm space-y-3">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="text-xs text-gray-600">
                  <span className="font-black text-gray-900 text-sm">Định mức nhân sự & Cổng đăng ký ca: </span>
                  Tối thiểu <strong className="text-amber-700">{minStaff} NV</strong> – Tối đa <strong className="text-primary">{maxStaff} NV</strong>/ngày
                  <span className="text-gray-400"> (PV/TN ≤ {serviceCap} · Bếp ≤ {kitchenCap})</span> · Tối thiểu <strong className="text-emerald-700">{minDaysPerWeek} ngày/tuần</strong>.
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <label className="text-xs font-bold text-gray-600 flex items-center gap-1.5">
                    Tối thiểu/ngày
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={capacityForm.minStaffPerDay}
                      onChange={(e) => setCapacityForm((p) => ({ ...p, minStaffPerDay: e.target.value }))}
                      className="w-14 px-2 py-1 border border-gray-200 rounded-lg text-xs font-bold text-center"
                    />
                  </label>
                  <label className="text-xs font-bold text-gray-600 flex items-center gap-1.5">
                    Tối đa/ngày
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={capacityForm.maxStaffPerDay}
                      onChange={(e) => setCapacityForm((p) => ({ ...p, maxStaffPerDay: e.target.value }))}
                      className="w-14 px-2 py-1 border border-gray-200 rounded-lg text-xs font-bold text-center"
                    />
                  </label>
                  <label className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
                    Min ngày/tuần
                    <input
                      type="number"
                      min={0}
                      max={7}
                      value={capacityForm.minDaysPerWeek}
                      onChange={(e) => setCapacityForm((p) => ({ ...p, minDaysPerWeek: e.target.value }))}
                      className="w-14 px-2 py-1 border border-emerald-200 bg-emerald-50/40 rounded-lg text-xs font-bold text-center"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={updateCapacityMutation.isPending}
                    onClick={() => updateCapacityMutation.mutate({
                      minStaffPerDay: Number(capacityForm.minStaffPerDay),
                      maxStaffPerDay: Number(capacityForm.maxStaffPerDay),
                      minDaysPerWeek: Number(capacityForm.minDaysPerWeek),
                      mondayOnly: capacityForm.mondayOnly,
                      openStart: capacityForm.openStart,
                      openEnd: capacityForm.openEnd,
                      forceOpen: capacityForm.forceOpen,
                    })}
                    className="px-3 py-1.5 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold"
                  >
                    Lưu cấu hình
                  </button>
                </div>
              </div>

              <div className="pt-2.5 border-t border-gray-100 flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-2 font-semibold text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(capacityForm.mondayOnly)}
                    onChange={(e) => setCapacityForm((p) => ({ ...p, mondayOnly: e.target.checked }))}
                    className="rounded text-primary"
                  />
                  Chỉ mở đăng ký sáng Thứ 2:
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="time"
                    value={capacityForm.openStart}
                    onChange={(e) => setCapacityForm((p) => ({ ...p, openStart: e.target.value }))}
                    className="px-2 py-1 border border-gray-200 rounded-lg text-xs font-semibold"
                  />
                  <span className="text-gray-400">–</span>
                  <input
                    type="time"
                    value={capacityForm.openEnd}
                    onChange={(e) => setCapacityForm((p) => ({ ...p, openEnd: e.target.value }))}
                    className="px-2 py-1 border border-gray-200 rounded-lg text-xs font-semibold"
                  />
                </div>
                <label className="inline-flex items-center gap-2 font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(capacityForm.forceOpen)}
                    onChange={(e) => setCapacityForm((p) => ({ ...p, forceOpen: e.target.checked }))}
                    className="rounded text-emerald-600"
                  />
                  Mở cổng khẩn cấp (Demo / Ngoài giờ)
                </label>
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

                <div className="flex items-center gap-2 flex-wrap">
                  {selectedDate && (
                    <>
                      <button
                        type="button"
                        onClick={() => setTab('assign')}
                        className="px-3 py-1.5 rounded-lg bg-primary text-white hover:bg-primary/90 text-xs font-bold"
                      >
                        Phân công ngày {format(new Date(`${selectedDate}T00:00:00`), 'dd/MM')} →
                      </button>
                      <button
                        onClick={() => setSelectedDate(null)}
                        className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-xs font-bold text-gray-700"
                      >
                        Bỏ lọc ngày
                      </button>
                    </>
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

              <p className="sm:hidden text-[11px] font-semibold text-gray-400 text-center mb-2">← Vuốt ngang để xem đủ lịch 7 ngày →</p>
              <div className="overflow-x-auto -mx-2 px-2 pb-1">
                <div className="min-w-[680px]">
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
                          className={`min-h-[92px] min-w-0 overflow-hidden p-2 rounded-xl border text-left flex flex-col justify-between transition-all ${
                            isSelected
                              ? 'border-primary bg-orange-50/70 ring-2 ring-primary/20'
                              : dayRegs.length > 0
                                ? 'border-gray-200 bg-white hover:border-primary/50 hover:shadow-xs'
                                : 'border-gray-100 bg-gray-50/50 hover:border-gray-200'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full gap-1">
                            <span className={`text-xs font-extrabold shrink-0 ${
                              isToday
                                ? 'bg-primary text-white w-5 h-5 rounded-full flex items-center justify-center'
                                : 'text-gray-700'
                            }`}>
                              {dayNum}
                            </span>
                            {activeRegsCount > 0 && (
                              <span className={`inline-flex items-center gap-0.5 text-[10px] font-black px-1.5 py-0.5 rounded-md shrink-0 ${
                                isAtMax ? 'bg-purple-700 text-white' : isUnderMin ? 'bg-amber-600 text-white' : 'bg-emerald-700 text-white'
                              }`}>
                                <Users size={10} /> {activeRegsCount}/{maxStaff}
                              </span>
                            )}
                          </div>

                          {dayRegs.length > 0 ? (
                            <div className="space-y-0.5 mt-1.5 w-full">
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
                            <span className="text-[10px] text-gray-300 font-medium truncate">0/{maxStaff} NV</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
              </>
            )}

            {tab === 'assign' && (
              <>
            {/* Tổng hợp phân công theo khu vực cho ngày đang chọn (hoặc hôm nay) */}
            <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-xs space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-black text-sm text-gray-900 flex items-center gap-2">
                    <MapPin size={16} className="text-primary" />
                    Phân công nhân sự theo khu vực ngày {format(new Date(`${targetAreaDate}T00:00:00`), 'dd/MM/yyyy')}
                  </h3>
                  <p className="text-xs text-gray-500">
                    Hiển thị nhân viên đã được duyệt theo từng khu vực để dễ nhận biết khu vực nào đang thiếu người.
                  </p>
                </div>
                {selectedDate && (
                  <button
                    type="button"
                    onClick={() => { setSelectedDate(null); setRegPage(1); }}
                    className="text-xs font-bold text-primary hover:underline self-start sm:self-auto"
                  >
                    Xem tất cả ngày
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {areas.map((area) => {
                  const assignedHere = targetAreaRegs.filter(
                    (r) => r.RoleCode !== 'Kitchen' && String(r.AssignedAreaID) === String(area.AreaID)
                  );
                  const maxStaff = Number(area.MaxStaff ?? 4);
                  const draftMax = maxStaffDrafts[area.AreaID] ?? maxStaff;
                  const isMissing = assignedHere.length === 0;
                  const isFull = assignedHere.length >= maxStaff;
                  return (
                    <div
                      key={area.AreaID}
                      className={`p-3.5 rounded-xl border ${
                        isMissing ? 'bg-rose-50/60 border-rose-200' : isFull ? 'bg-blue-50/50 border-blue-200' : 'bg-emerald-50/40 border-emerald-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="font-extrabold text-xs text-gray-900 truncate">{area.Name}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                          isMissing ? 'bg-rose-100 text-rose-700' : isFull ? 'bg-blue-600 text-white' : 'bg-emerald-600 text-white'
                        }`}>
                          {isMissing ? `Thiếu (0/${maxStaff})` : isFull ? `Đủ (${assignedHere.length}/${maxStaff})` : `${assignedHere.length}/${maxStaff} NV`}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 mb-2">
                        <span className="text-[10px] text-gray-500 font-semibold">Tối đa:</span>
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={draftMax}
                          onChange={(e) => setMaxStaffDrafts((prev) => ({ ...prev, [area.AreaID]: e.target.value }))}
                          className="w-12 px-1.5 py-0.5 text-[11px] font-bold border border-gray-200 rounded bg-white text-center"
                        />
                        {String(draftMax) !== String(maxStaff) && (
                          <button
                            type="button"
                            onClick={() => updateAreaMaxMutation.mutate({ areaId: area.AreaID, maxStaff: draftMax })}
                            disabled={updateAreaMaxMutation.isPending}
                            className="px-2 py-0.5 rounded bg-primary text-white text-[10px] font-bold hover:bg-primary/90"
                          >
                            Lưu
                          </button>
                        )}
                      </div>
                      {isMissing ? (
                        <p className="text-[11px] text-rose-700 font-medium">Chưa có nhân viên phục vụ/thu ngân được phân công.</p>
                      ) : (
                        <ul className="space-y-1 text-[11px] text-gray-700">
                          {assignedHere.map((r) => (
                            <li key={r.RegistrationID} className="flex items-center justify-between gap-1 truncate">
                              <span className="font-semibold truncate">• {r.StaffName}</span>
                              <span className="text-[10px] text-gray-400 shrink-0">{String(r.StartTime || '').slice(0, 5)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}

                <div
                  className={`p-3.5 rounded-xl border ${
                    kitchenAssigned.length === 0 ? 'bg-rose-50/60 border-rose-200' : 'bg-amber-50/50 border-amber-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-extrabold text-xs text-gray-900 truncate">Bếp nhà hàng</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                      kitchenAssigned.length === 0 ? 'bg-rose-100 text-rose-700' : 'bg-amber-600 text-white'
                    }`}>
                      {kitchenAssigned.length === 0 ? 'Thiếu (0 NV)' : `${kitchenAssigned.length} NV`}
                    </span>
                  </div>
                  {kitchenAssigned.length === 0 ? (
                    <p className="text-[11px] text-rose-700 font-medium">Chưa có nhân viên Bếp được duyệt ca ngày này.</p>
                  ) : (
                    <ul className="space-y-1 text-[11px] text-gray-700">
                      {kitchenAssigned.map((r) => (
                        <li key={r.RegistrationID} className="flex items-center justify-between gap-1 truncate">
                          <span className="font-semibold truncate">• {r.StaffName}</span>
                          <span className="text-[10px] text-gray-400 shrink-0">{String(r.StartTime || '').slice(0, 5)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>

            {/* Bảng chi tiết đăng ký ca */}
            <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
              <div className="px-4 py-3 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gray-50/50">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-xs font-extrabold text-gray-700">
                    {selectedDate
                      ? `Đăng ký ngày ${format(new Date(`${selectedDate}T00:00:00`), 'dd/MM/yyyy')}`
                      : 'Danh sách đăng ký ca'} ({visibleRegistrations.length} lượt)
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setDirectForm((p) => ({
                        ...p,
                        workDate: selectedDate || format(new Date(), 'yyyy-MM-dd'),
                      }));
                      setShowDirectAssign(true);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-primary text-white hover:bg-primary/90 text-xs font-bold inline-flex items-center gap-1"
                  >
                    <UserPlus size={13} /> Xếp ca trực tiếp (Gán bù)
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { key: 'PENDING', label: `Chờ duyệt (${pendingRegsCount})` },
                    { key: 'CANCEL_REQUESTED', label: `Xin hủy ca (${cancelReqRegsCount})` },
                    { key: 'APPROVED', label: `Đã duyệt & Phân công (${approvedRegsCount})` },
                    { key: 'REJECTED', label: `Đã từ chối (${rejectedRegsCount})` },
                    { key: 'ALL', label: `Tất cả (${dateScopedRegistrations.length})` },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => { setRegStatusFilter(opt.key); setRegPage(1); }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                        regStatusFilter === opt.key
                          ? 'bg-primary text-white shadow-xs'
                          : opt.key === 'CANCEL_REQUESTED' && cancelReqRegsCount > 0
                            ? 'bg-orange-50 border border-orange-300 text-orange-700 hover:bg-orange-100'
                            : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[780px]">
                <thead className="bg-gray-50 text-gray-500 uppercase">
                  <tr>
                    <th className="p-3">Nhân viên</th>
                    <th className="p-3">Ngày làm</th>
                    <th className="p-3">Khung ca (Có thể điều phối)</th>
                    <th className="p-3">Phân công khu vực</th>
                    <th className="p-3">Trạng thái</th>
                    <th className="p-3 text-right">Duyệt / Điều phối</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {pagedRegistrations.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="p-8 text-center text-gray-400 font-medium">
                        Không có lượt đăng ký ca nào khớp bộ lọc.
                      </td>
                    </tr>
                  ) : pagedRegistrations.map((reg) => {
                    const isKitchenReg = reg.RoleCode === 'Kitchen';
                    const selectedAreaId = isKitchenReg
                      ? ''
                      : (assignAreaMap[reg.RegistrationID] ?? reg.AssignedAreaID ?? areas[0]?.AreaID ?? '');
                    const selectedShiftId = assignShiftMap[reg.RegistrationID] ?? reg.ShiftID ?? '';
                    const matchingShifts = workShifts.filter((ws) =>
                      isKitchenReg ? ws.RoleScope === 'Kitchen' : ws.RoleScope !== 'Kitchen'
                    );
                    return (
                      <tr key={reg.RegistrationID} className={reg.Status === 'CANCEL_REQUESTED' ? 'bg-orange-50/40' : ''}>
                        <td className="p-3">
                          <p className="font-bold text-gray-900">{reg.StaffName}</p>
                          <p className="text-[10px] text-gray-400">{reg.RoleName}</p>
                          {reg.CancelReason && (
                            <p className="text-[10px] text-orange-700 font-semibold mt-0.5">Xin hủy: {reg.CancelReason}</p>
                          )}
                          {reg.Note && (
                            <p className="text-[10px] text-gray-500 mt-0.5 truncate max-w-[180px]" title={reg.Note}>{reg.Note}</p>
                          )}
                        </td>
                        <td className="p-3 font-semibold">{reg.WorkDate ? format(new Date(reg.WorkDate), 'dd/MM/yyyy') : '-'}</td>
                        <td className="p-3">
                          {matchingShifts.length > 0 ? (
                            <select
                              value={selectedShiftId}
                              onChange={(e) => setAssignShiftMap((p) => ({ ...p, [reg.RegistrationID]: e.target.value }))}
                              className="px-2 py-1.5 border rounded-lg text-xs bg-white font-semibold max-w-[230px]"
                            >
                              {matchingShifts.map((ws) => (
                                <option key={ws.ShiftID} value={ws.ShiftID}>
                                  {ws.Name}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <>
                              <p className="font-bold text-gray-800">{reg.ShiftName}</p>
                              <p className="text-[10px] text-gray-400">{String(reg.StartTime).slice(0, 5)} – {String(reg.EndTime).slice(0, 5)}</p>
                            </>
                          )}
                        </td>
                        <td className="p-3">
                          {isKitchenReg ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-bold text-[11px]">
                              Khu vực Bếp (Cố định)
                            </span>
                          ) : (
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
                          )}
                        </td>
                        <td className="p-3">
                          <span className={`px-2.5 py-1 rounded-full font-bold text-[10px] inline-block ${
                            reg.Status === 'APPROVED' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                            reg.Status === 'REJECTED' ? 'bg-red-50 text-red-700 border border-red-200' :
                            reg.Status === 'CANCEL_REQUESTED' ? 'bg-orange-100 text-orange-800 border border-orange-300' :
                            'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}>
                            {reg.Status === 'APPROVED'
                              ? 'Đã duyệt'
                              : reg.Status === 'REJECTED'
                                ? 'Đã từ chối'
                                : reg.Status === 'CANCEL_REQUESTED'
                                  ? 'Xin hủy ca'
                                  : 'Chờ duyệt'}
                          </span>
                        </td>
                        <td className="p-3 text-right whitespace-nowrap w-[246px]">
                          <div className="grid w-[222px] ml-auto grid-cols-[104px_112px] gap-1.5">
                            {reg.Status === 'CANCEL_REQUESTED' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCancelReviewTarget(reg);
                                  setCancelReviewNote('');
                                }}
                                className="col-span-2 w-full justify-center px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs inline-flex items-center gap-1 shadow-xs"
                              >
                                <AlertTriangle size={13} /> Xem lý do & Duyệt
                              </button>
                            )}

                            {reg.Status === 'PENDING' && (
                              <>
                                <button
                                  type="button"
                                  disabled={assignMutation.isPending}
                                  onClick={() => assignMutation.mutate({
                                    id: reg.RegistrationID,
                                    status: 'APPROVED',
                                    shiftId: selectedShiftId ? Number(selectedShiftId) : null,
                                    assignedAreaId: isKitchenReg ? null : (selectedAreaId ? Number(selectedAreaId) : null),
                                  })}
                                  className="w-full justify-center px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-1 shadow-xs"
                                >
                                  <Check size={13} /> Duyệt ca
                                </button>
                                <button
                                  type="button"
                                  disabled={assignMutation.isPending}
                                  onClick={() => {
                                    setRejectPendingTarget(reg);
                                    setRejectPendingNote('');
                                  }}
                                  className="w-full justify-center px-2.5 py-1.5 rounded-lg bg-white border border-red-200 text-red-600 font-bold text-xs hover:bg-red-50 inline-flex items-center gap-1"
                                >
                                  <X size={13} /> Từ chối
                                </button>
                              </>
                            )}

                            {reg.Status === 'APPROVED' && (
                              <>
                                <button
                                  type="button"
                                  disabled={assignMutation.isPending}
                                  onClick={() => assignMutation.mutate({
                                    id: reg.RegistrationID,
                                    status: 'APPROVED',
                                    shiftId: selectedShiftId ? Number(selectedShiftId) : null,
                                    assignedAreaId: isKitchenReg ? null : (selectedAreaId ? Number(selectedAreaId) : null),
                                  })}
                                  className="w-full justify-center px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs inline-flex items-center gap-1 shadow-xs"
                                  title="Lưu thay đổi khung ca hoặc khu vực phân công"
                                >
                                  <Save size={13} /> Cập nhật
                                </button>
                                <button
                                  type="button"
                                  disabled={adminCancelShiftMutation.isPending}
                                  onClick={() => {
                                    setAdminCancelTarget(reg);
                                    setAdminCancelReason('');
                                  }}
                                  className="w-full justify-center px-2.5 py-1.5 rounded-lg bg-white border border-red-200 text-red-600 hover:bg-red-50 font-bold text-xs inline-flex items-center gap-1"
                                  title="Hủy và xóa ca làm này khỏi lịch làm việc"
                                >
                                  <Trash2 size={13} /> Hủy ca làm
                                </button>
                              </>
                            )}

                            {reg.Status === 'REJECTED' && (
                              <button
                                type="button"
                                disabled={assignMutation.isPending}
                                onClick={() => assignMutation.mutate({
                                  id: reg.RegistrationID,
                                  status: 'APPROVED',
                                  shiftId: selectedShiftId ? Number(selectedShiftId) : null,
                                  assignedAreaId: isKitchenReg ? null : (selectedAreaId ? Number(selectedAreaId) : null),
                                })}
                                className="col-span-2 w-full justify-center px-2.5 py-1.5 rounded-lg bg-gray-100 hover:bg-emerald-50 hover:text-emerald-700 text-gray-700 font-bold text-xs inline-flex items-center gap-1"
                              >
                                <Check size={13} /> Duyệt lại
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
              <PaginationBar
                currentPage={safeRegPage}
                totalItems={visibleRegistrations.length}
                pageSize={REG_PAGE_SIZE}
                onPageChange={setRegPage}
                unitLabel="lượt đăng ký"
              />
            </div>
              </>
            )}
          </div>
        );
      })()}

      {tab === 'records' && (() => {
        const uniqueStaff = Array.from(
          new Map(records.map((r) => [String(r.StaffID || r.StaffName), { id: String(r.StaffID || r.StaffName), name: r.StaffName, role: r.RoleName }])).values()
        ).sort((a, b) => (a.name || '').localeCompare(b.name || '', 'vi'));

        const kw = recordSearch.trim().toLowerCase();
        const filteredRecords = records.filter((r) => {
          if (recordStaffFilter !== 'ALL' && String(r.StaffID || r.StaffName) !== recordStaffFilter) return false;
          if (recordStatusFilter !== 'ALL' && r.Status !== recordStatusFilter) return false;
          if (recordDateFilter) {
            const dStr = r.WorkDate ? format(new Date(r.WorkDate), 'yyyy-MM-dd') : '';
            if (dStr !== recordDateFilter) return false;
          }
          if (kw) {
            const hay = `${r.StaffName || ''} ${r.RoleName || ''} ${r.ShiftName || ''} ${r.AssignedAreaName || ''} ${r.CheckInIP || ''}`.toLowerCase();
            if (!hay.includes(kw)) return false;
          }
          return true;
        });

        const totalRecordPages = Math.max(1, Math.ceil(filteredRecords.length / RECORD_PAGE_SIZE));
        const safeRecordPage = Math.min(recordPage, totalRecordPages);
        const pagedRecords = filteredRecords.slice(
          (safeRecordPage - 1) * RECORD_PAGE_SIZE,
          safeRecordPage * RECORD_PAGE_SIZE
        );

        return (
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-gray-50/50">
              <p className="text-xs font-extrabold text-gray-700 shrink-0">
                Lịch sử chấm công ({filteredRecords.length}{filteredRecords.length !== records.length ? ` / ${records.length}` : ''} bản ghi)
              </p>

              <div className="flex flex-wrap items-center gap-2 flex-1 lg:justify-end">
                <div className="relative min-w-[190px] flex-1 sm:flex-initial">
                  <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    value={recordSearch}
                    onChange={(e) => { setRecordSearch(e.target.value); setRecordPage(1); }}
                    placeholder="Tìm tên nhân viên, ca, khu..."
                    className="w-full pl-8 pr-3 py-1.5 bg-white border border-gray-200 rounded-lg text-xs outline-none focus:border-primary"
                  />
                </div>

                <select
                  value={recordStaffFilter}
                  onChange={(e) => { setRecordStaffFilter(e.target.value); setRecordPage(1); }}
                  className="px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-semibold text-gray-700 outline-none focus:border-primary"
                >
                  <option value="ALL">Tất cả nhân viên</option>
                  {uniqueStaff.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.role})</option>
                  ))}
                </select>

                <select
                  value={recordStatusFilter}
                  onChange={(e) => { setRecordStatusFilter(e.target.value); setRecordPage(1); }}
                  className="px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-semibold text-gray-700 outline-none focus:border-primary"
                >
                  <option value="ALL">Mọi trạng thái</option>
                  <option value="CONFIRMED">CONFIRMED</option>
                  <option value="PENDING">PENDING</option>
                  <option value="NEEDS_ADJUSTMENT">NEEDS_ADJUSTMENT</option>
                  <option value="ADJUSTED">ADJUSTED</option>
                  <option value="REJECTED">REJECTED</option>
                </select>

                <input
                  type="date"
                  value={recordDateFilter}
                  onChange={(e) => { setRecordDateFilter(e.target.value); setRecordPage(1); }}
                  className="px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-semibold text-gray-700 outline-none focus:border-primary"
                />

                {(recordSearch || recordStaffFilter !== 'ALL' || recordStatusFilter !== 'ALL' || recordDateFilter) && (
                  <button
                    type="button"
                    onClick={() => {
                      setRecordSearch('');
                      setRecordStaffFilter('ALL');
                      setRecordStatusFilter('ALL');
                      setRecordDateFilter('');
                      setRecordPage(1);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 text-xs font-bold text-gray-600"
                  >
                    Xóa lọc
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    downloadCsv(
                      `bang-cham-cong-${format(new Date(), 'yyyy-MM-dd')}.csv`,
                      ['Nhân viên', 'Vai trò', 'Ngày', 'Ca làm', 'Khu vực', 'Giờ vào', 'Đi trễ (phút)', 'Giờ ra', 'Về sớm (phút)', 'Tổng giờ', 'IP', 'Trạng thái'],
                      filteredRecords.map((r) => [
                        r.StaffName,
                        r.RoleName,
                        r.WorkDate ? format(new Date(r.WorkDate), 'dd/MM/yyyy') : '',
                        r.ShiftName || 'Ca linh hoạt',
                        r.RoleCode === 'Kitchen' ? 'Bếp nhà hàng' : (r.AssignedAreaName || ''),
                        r.CheckInTime ? format(new Date(r.CheckInTime), 'HH:mm:ss') : '',
                        Number(r.LateMinutes || 0),
                        r.CheckOutTime ? format(new Date(r.CheckOutTime), 'HH:mm:ss') : '',
                        Number(r.EarlyLeaveMinutes || 0),
                        r.TotalHours ?? 0,
                        r.CheckInIP || '',
                        r.Status,
                      ])
                    );
                    toast.success('Đã xuất file Excel/CSV bảng chấm công!');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                >
                  <Download size={13} /> Xuất Excel (CSV)
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[700px]">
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
                  {pagedRecords.map((r) => (
                    <tr key={r.AttendanceID} className={r.Status === 'NEEDS_ADJUSTMENT' ? 'bg-orange-50/50' : ''}>
                      <td className="p-3">
                        <p className="font-bold text-gray-900">{r.StaffName}</p>
                        <p className="text-[10px] text-gray-400">{r.RoleName}</p>
                      </td>
                      <td className="p-3">
                        <p className="font-semibold text-gray-800">{r.ShiftName || 'Ca linh hoạt'}</p>
                        <p className="text-[11px] font-bold text-primary">
                          {r.RoleCode === 'Kitchen' ? 'Bếp nhà hàng' : (r.AssignedAreaName || 'Chưa phân khu')}
                        </p>
                      </td>
                      <td className="p-3 font-semibold">{r.WorkDate ? format(new Date(r.WorkDate), 'dd/MM/yyyy') : '-'}</td>
                      <td className="p-3 space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span>Vào: {r.CheckInTime ? format(new Date(r.CheckInTime), 'HH:mm') : '-'}</span>
                          {Number(r.LateMinutes || 0) > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-extrabold text-[10px]">
                              Trễ {r.LateMinutes}p
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span>
                            Ra: {r.CheckOutTime
                              ? format(new Date(r.CheckOutTime), 'HH:mm')
                              : r.Status === 'NEEDS_ADJUSTMENT'
                                ? <strong className="text-orange-700">Quên check-out (&gt;12h)</strong>
                                : 'Chưa check-out'}
                          </span>
                          {Number(r.EarlyLeaveMinutes || 0) > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-extrabold text-[10px]">
                              Về sớm {r.EarlyLeaveMinutes}p
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-3 font-bold text-primary">{r.TotalHours ? `${r.TotalHours}h` : '-'}</td>
                      <td className="p-3 font-mono text-gray-500">{r.CheckInIP}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          r.Status === 'NEEDS_ADJUSTMENT' ? 'bg-orange-100 text-orange-800' :
                          r.Status === 'CONFIRMED' ? 'bg-emerald-50 text-emerald-700' :
                          r.Status === 'ADJUSTED' ? 'bg-blue-50 text-blue-700' :
                          r.Status === 'REJECTED' ? 'bg-red-50 text-red-700' :
                          'bg-amber-50 text-amber-700'
                        }`}>
                          {r.Status}
                        </span>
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
                  {pagedRecords.length === 0 && (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-gray-400">
                        Không có bản ghi chấm công nào khớp với bộ lọc hiện tại.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <PaginationBar
              currentPage={safeRecordPage}
              totalItems={filteredRecords.length}
              pageSize={RECORD_PAGE_SIZE}
              onPageChange={setRecordPage}
              unitLabel="bản ghi"
            />
          </div>
        );
      })()}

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
              if (editingWifiId) {
                updateWifiMutation.mutate({
                  id: editingWifiId,
                  payload: { label: wifiForm.label, ipAddress: wifiForm.ipAddress },
                });
              } else {
                addWifiMutation.mutate(wifiForm);
              }
            }}
            className="bg-white rounded-2xl border border-gray-200 p-5 grid grid-cols-1 md:grid-cols-4 gap-3"
          >
            <input placeholder="Tên điểm phát (VD: Wi-Fi Tầng 1)" value={wifiForm.label} onChange={(e) => setWifiForm({ ...wifiForm, label: e.target.value })} className="px-3 py-2 border rounded-xl text-xs" required />
            <input placeholder="Địa chỉ IP (VD: 14.161.22.10)" value={wifiForm.ipAddress} onChange={(e) => setWifiForm({ ...wifiForm, ipAddress: e.target.value })} className="px-3 py-2 border rounded-xl text-xs font-mono" required />
            <input placeholder="Ghi chú" value={wifiForm.description} onChange={(e) => setWifiForm({ ...wifiForm, description: e.target.value })} className="px-3 py-2 border rounded-xl text-xs" />
            <div className="flex gap-2">
              <button type="submit" className="flex-1 bg-primary text-white font-bold rounded-xl text-xs py-2">
                {editingWifiId ? 'Lưu IP' : '+ Thêm IP Wi-Fi'}
              </button>
              {editingWifiId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingWifiId(null);
                    setWifiForm({ label: '', ipAddress: '', description: '' });
                  }}
                  className="px-3 border border-gray-200 rounded-xl text-xs font-bold text-gray-600"
                >
                  Hủy
                </button>
              )}
            </div>
          </form>

          <div className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100">
            {wifiIps.map((w) => {
              const isActive = Number(w.IsActive) === 1;
              return (
                <div key={w.WifiIPID} className={`p-4 flex items-center justify-between text-xs ${!isActive ? 'opacity-60 bg-gray-50' : ''}`}>
                  <div>
                    <p className="font-bold text-gray-900">
                      {w.Label} — <code className="text-primary">{w.IPAddress}</code>
                    </p>
                    <p className="text-gray-500">{isActive ? 'Đang kích hoạt cho chấm công' : 'Đang tạm tắt'}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateWifiMutation.mutate({ id: w.WifiIPID, payload: { isActive: !isActive } })}
                      className={`px-2.5 py-1 rounded-lg font-bold border ${
                        isActive
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                          : 'bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-200'
                      }`}
                    >
                      {isActive ? 'Đang bật' : 'Đã tắt'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingWifiId(w.WifiIPID);
                        setWifiForm({ label: w.Label || '', ipAddress: w.IPAddress || '', description: '' });
                      }}
                      title="Sửa IP Wi-Fi"
                      className="text-gray-400 hover:text-primary p-1"
                    >
                      <Edit3 size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Xóa IP "${w.IPAddress}"?`)) deleteWifiMutation.mutate(w.WifiIPID);
                      }}
                      title="Xóa IP Wi-Fi"
                      className="text-gray-400 hover:text-red-600 p-1"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'payroll' && (() => {
        const items = payrollData?.items || [];
        const PAYROLL_PAGE_SIZE = 10;
        const totalPayrollPages = Math.max(1, Math.ceil(items.length / PAYROLL_PAGE_SIZE));
        const safePayrollPage = Math.min(payrollPage, totalPayrollPages);
        const pagedPayroll = items.slice((safePayrollPage - 1) * PAYROLL_PAGE_SIZE, safePayrollPage * PAYROLL_PAGE_SIZE);
        const totalFund = items.reduce((s, it) => s + Number(it.netSalary || 0), 0);
        const totalConfirmedHours = items.reduce((s, it) => s + Number(it.totalHours || 0), 0);
        const roleLabels = {
          Waiter: 'Phục vụ bàn',
          Cashier: 'Thu ngân',
          Kitchen: 'Nhân viên bếp',
          RestaurantAdmin: 'Quản lý nhà hàng',
        };
        const fmtVnd = (n) => new Intl.NumberFormat('vi-VN').format(Math.round(n || 0)) + 'đ';

        return (
          <div className="space-y-5">
            {/* Bộ lọc tháng & Tổng quan quỹ lương */}
            <div className="bg-white rounded-2xl border border-gray-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
              <div>
                <h2 className="text-base font-black text-gray-900 flex items-center gap-2">
                  <Wallet size={18} className="text-primary" /> Bảng tính lương theo chấm công
                </h2>
                <p className="text-xs text-gray-500 mt-1">
                  Công thức: <strong>Thực nhận = (Giờ chuẩn × Đơn giá) + (Giờ OT × Đơn giá × Hệ số) + (Số công × Phụ cấp/ca) + Thưởng − Khấu trừ</strong>
                </p>
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                <input
                  type="month"
                  value={payrollMonth}
                  onChange={(e) => { setPayrollMonth(e.target.value); setPayrollPage(1); }}
                  className="px-3 py-1.5 border border-gray-200 rounded-xl text-xs font-bold bg-white"
                />
                <div className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
                  <span className="text-emerald-700">Tổng giờ công: </span>
                  <strong className="text-emerald-900">{totalConfirmedHours.toFixed(1)}h</strong>
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-orange-50 border border-orange-200 text-xs">
                  <span className="text-orange-700">Tổng quỹ lương: </span>
                  <strong className="text-primary">{fmtVnd(totalFund)}</strong>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    downloadCsv(
                      `bang-luong-${payrollMonth}.csv`,
                      ['Nhân viên', 'Username', 'Vai trò', 'Công duyệt', 'Giờ chuẩn', 'Giờ OT', 'Đơn giá/giờ', 'Phụ cấp', 'Thưởng', 'Khấu trừ', 'Thực nhận', 'Trạng thái', 'Ghi chú'],
                      items.map((it) => [
                        it.fullName,
                        it.username,
                        it.roleName,
                        it.confirmedShifts,
                        it.regularHours,
                        it.overtimeHours,
                        it.hourlyRate,
                        it.allowanceTotal,
                        it.bonus,
                        it.deduction,
                        it.netSalary,
                        it.status,
                        it.note || '',
                      ])
                    );
                    toast.success(`Đã xuất bảng lương tháng ${payrollMonth}!`);
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Download size={14} /> Xuất Excel (CSV)
                </button>
              </div>
            </div>

            {/* Cấu hình công thức & đơn giá (chỉ Quản lý nhà hàng được chỉnh) */}
            <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3 shadow-sm">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h3 className="text-sm font-black text-gray-900">Công thức & Đơn giá theo vai trò (Chỉ Quản lý được chỉnh)</h3>
                  <p className="text-[11px] text-gray-500">Nhân viên chỉ được xem bảng lương cá nhân, không có quyền chỉnh sửa đơn giá hay hệ số.</p>
                </div>
                <button
                  type="button"
                  disabled={saveRulesMutation.isPending || ruleDrafts.length === 0}
                  onClick={() => saveRulesMutation.mutate(ruleDrafts)}
                  className="px-4 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Save size={14} /> {saveRulesMutation.isPending ? 'Đang lưu...' : 'Lưu công thức lương'}
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                {ruleDrafts.map((r, idx) => (
                  <div key={r.roleCode} className="p-3.5 rounded-xl border border-gray-200 bg-gray-50/70 space-y-2 text-xs">
                    <p className="font-black text-gray-900">{roleLabels[r.roleCode] || r.roleCode}</p>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-[11px] text-gray-600">
                        Đơn giá/giờ (đ)
                        <input
                          type="number"
                          step="1000"
                          value={r.hourlyRate}
                          onChange={(e) => setRuleDrafts((prev) => prev.map((it, i) => i === idx ? { ...it, hourlyRate: e.target.value } : it))}
                          className="mt-0.5 w-full px-2 py-1 border border-gray-200 rounded-lg bg-white font-bold"
                        />
                      </label>
                      <label className="text-[11px] text-gray-600">
                        Phụ cấp/ca (đ)
                        <input
                          type="number"
                          step="5000"
                          value={r.allowancePerShift}
                          onChange={(e) => setRuleDrafts((prev) => prev.map((it, i) => i === idx ? { ...it, allowancePerShift: e.target.value } : it))}
                          className="mt-0.5 w-full px-2 py-1 border border-gray-200 rounded-lg bg-white font-bold"
                        />
                      </label>
                      <label className="text-[11px] text-gray-600">
                        Giờ chuẩn/ngày
                        <input
                          type="number"
                          step="0.5"
                          value={r.standardDailyHours}
                          onChange={(e) => setRuleDrafts((prev) => prev.map((it, i) => i === idx ? { ...it, standardDailyHours: e.target.value } : it))}
                          className="mt-0.5 w-full px-2 py-1 border border-gray-200 rounded-lg bg-white font-bold"
                        />
                      </label>
                      <label className="text-[11px] text-gray-600">
                        Hệ số OT
                        <input
                          type="number"
                          step="0.1"
                          min="1"
                          value={r.overtimeMultiplier}
                          onChange={(e) => setRuleDrafts((prev) => prev.map((it, i) => i === idx ? { ...it, overtimeMultiplier: e.target.value } : it))}
                          className="mt-0.5 w-full px-2 py-1 border border-gray-200 rounded-lg bg-white font-bold"
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Bảng lương từng nhân viên */}
            <div className="bg-white rounded-2xl border border-gray-200 overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[700px]">
                <thead className="bg-gray-50 text-gray-500 uppercase">
                  <tr>
                    <th className="p-3">Nhân viên</th>
                    <th className="p-3 text-center">Công duyệt</th>
                    <th className="p-3 text-right">Tổng giờ (OT)</th>
                    <th className="p-3 text-right">Đơn giá/h</th>
                    <th className="p-3 text-right">Phụ cấp</th>
                    <th className="p-3 text-right">Thưởng / Phạt</th>
                    <th className="p-3 text-right">Thực nhận</th>
                    <th className="p-3">Trạng thái</th>
                    <th className="p-3 text-right">Điều chỉnh</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {loadingPayroll ? (
                    <tr><td colSpan="9" className="p-8 text-center text-gray-400">Đang tính lương...</td></tr>
                  ) : pagedPayroll.map((it) => (
                    <tr key={it.staffId} className="hover:bg-gray-50/50">
                      <td className="p-3">
                        <p className="font-bold text-gray-900">{it.fullName}</p>
                        <p className="text-[10px] text-gray-400">{it.roleName} · @{it.username}</p>
                      </td>
                      <td className="p-3 text-center">
                        <span className="font-bold text-gray-900">{it.confirmedShifts}</span>
                        {it.monthlyTargetShifts > 0 && (
                          <span className={`block text-[10px] font-bold ${it.metAttendanceTarget ? 'text-emerald-600' : 'text-amber-600'}`}>
                            /{it.monthlyTargetShifts} định mức
                          </span>
                        )}
                        {it.pendingShifts > 0 && (
                          <span className="block text-[10px] text-amber-600 font-semibold">+{it.pendingShifts} chờ duyệt</span>
                        )}
                      </td>
                      <td className="p-3 text-right font-semibold">
                        {it.totalHours}h
                        {it.overtimeHours > 0 && <span className="block text-[10px] text-primary">(OT {it.overtimeHours}h)</span>}
                      </td>
                      <td className="p-3 text-right">{fmtVnd(it.hourlyRate)}</td>
                      <td className="p-3 text-right">{fmtVnd(it.allowanceTotal)}</td>
                      <td className="p-3 text-right">
                        {it.bonus > 0 && <span className="text-emerald-700 font-semibold block">+{fmtVnd(it.bonus)}</span>}
                        {it.deduction > 0 && <span className="text-rose-600 font-semibold block">-{fmtVnd(it.deduction)}</span>}
                        {it.bonus === 0 && it.deduction === 0 && <span className="text-gray-400">—</span>}
                      </td>
                      <td className="p-3 text-right font-black text-primary text-sm">{fmtVnd(it.netSalary)}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          it.status === 'PAID' ? 'bg-emerald-50 text-emerald-700' :
                          it.status === 'FINALIZED' ? 'bg-blue-50 text-blue-700' :
                          'bg-gray-100 text-gray-600'
                        }`}>
                          {it.status === 'PAID' ? 'Đã trả' : it.status === 'FINALIZED' ? 'Đã chốt' : 'Nháp'}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setAdjTarget(it);
                            setAdjForm({
                              customHourlyRate: it.customHourlyRate !== null ? String(it.customHourlyRate) : '',
                              bonus: it.bonus || 0,
                              deduction: it.deduction || 0,
                              note: it.note || '',
                              status: it.status || 'DRAFT',
                            });
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-gray-200 hover:border-primary text-xs font-bold text-gray-700 hover:text-primary"
                        >
                          Chỉnh sửa
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <PaginationBar
                currentPage={safePayrollPage}
                totalItems={items.length}
                pageSize={PAYROLL_PAGE_SIZE}
                onPageChange={setPayrollPage}
                unitLabel="nhân viên"
              />
            </div>

            {/* Modal chỉnh thưởng/phạt/chốt lương 1 nhân viên */}
            {adjTarget && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setAdjTarget(null)}>
                <form
                  onClick={(e) => e.stopPropagation()}
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveAdjMutation.mutate({
                      staffId: adjTarget.staffId,
                      payload: {
                        yearMonth: payrollMonth,
                        customHourlyRate: adjForm.customHourlyRate === '' ? null : Number(adjForm.customHourlyRate),
                        bonus: Number(adjForm.bonus || 0),
                        deduction: Number(adjForm.deduction || 0),
                        note: adjForm.note,
                        status: adjForm.status,
                      },
                    });
                  }}
                  className="bg-white rounded-2xl p-6 w-full max-w-md space-y-4 shadow-xl"
                >
                  <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                    <div>
                      <h3 className="font-black text-gray-900">Điều chỉnh lương: {adjTarget.fullName}</h3>
                      <p className="text-xs text-gray-500">Tháng {payrollMonth} · {adjTarget.totalHours}h công đã duyệt</p>
                    </div>
                    <button type="button" onClick={() => setAdjTarget(null)} className="text-gray-400 hover:text-gray-700"><X size={18} /></button>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <label className="font-bold text-gray-600 col-span-2">
                      Đơn giá riêng/giờ (để trống = theo vai trò)
                      <input
                        type="number"
                        step="1000"
                        placeholder={`Mặc định ${adjTarget.hourlyRate}đ`}
                        value={adjForm.customHourlyRate}
                        onChange={(e) => setAdjForm({ ...adjForm, customHourlyRate: e.target.value })}
                        className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-xl"
                      />
                    </label>
                    <label className="font-bold text-gray-600">
                      Thưởng thêm (đ)
                      <input
                        type="number"
                        step="10000"
                        value={adjForm.bonus}
                        onChange={(e) => setAdjForm({ ...adjForm, bonus: e.target.value })}
                        className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-xl"
                      />
                    </label>
                    <label className="font-bold text-gray-600">
                      Khấu trừ / Phạt (đ)
                      <input
                        type="number"
                        step="10000"
                        value={adjForm.deduction}
                        onChange={(e) => setAdjForm({ ...adjForm, deduction: e.target.value })}
                        className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-xl"
                      />
                    </label>
                    <label className="font-bold text-gray-600 col-span-2">
                      Trạng thái bảng lương
                      <select
                        value={adjForm.status}
                        onChange={(e) => setAdjForm({ ...adjForm, status: e.target.value })}
                        className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-xl bg-white"
                      >
                        <option value="DRAFT">Nháp (Đang tính)</option>
                        <option value="FINALIZED">Đã chốt lương</option>
                        <option value="PAID">Đã thanh toán</option>
                      </select>
                    </label>
                    <label className="font-bold text-gray-600 col-span-2">
                      Ghi chú
                      <input
                        value={adjForm.note}
                        onChange={(e) => setAdjForm({ ...adjForm, note: e.target.value })}
                        placeholder="VD: Thưởng chuyên cần tháng..."
                        className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-xl"
                      />
                    </label>
                  </div>
                  <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                    <button type="button" onClick={() => setAdjTarget(null)} className="px-4 py-2 rounded-xl border text-xs font-bold text-gray-600">Hủy</button>
                    <button type="submit" disabled={saveAdjMutation.isPending} className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold">
                      {saveAdjMutation.isPending ? 'Đang lưu...' : 'Lưu bảng lương'}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        );
      })()}

      {showDirectAssign && (() => {
        const pickedStaff = staffList.find((s) => String(s.StaffID) === String(directForm.staffId));
        const pickedIsKitchen = pickedStaff?.RoleCode === 'Kitchen';
        const availableShifts = pickedStaff
          ? workShifts.filter((ws) => (pickedIsKitchen ? ws.RoleScope === 'Kitchen' : ws.RoleScope !== 'Kitchen'))
          : workShifts;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setShowDirectAssign(false)}>
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => {
                e.preventDefault();
                directAssignMutation.mutate({
                  staffId: Number(directForm.staffId),
                  workDate: directForm.workDate,
                  shiftId: Number(directForm.shiftId),
                  assignedAreaId: pickedIsKitchen ? null : (directForm.assignedAreaId ? Number(directForm.assignedAreaId) : null),
                  forceOverride: directForm.forceOverride,
                  note: directForm.note,
                });
              }}
              className="bg-white rounded-2xl p-6 w-full max-w-md space-y-4 shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <div>
                  <h3 className="font-black text-gray-900 flex items-center gap-2">
                    <UserPlus size={18} className="text-primary" /> Xếp ca trực tiếp (Gán bù / Tăng cường)
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">Bỏ qua cổng Thứ 2 — gán lịch APPROVED trực tiếp và tự báo cho nhân viên.</p>
                </div>
                <button type="button" onClick={() => setShowDirectAssign(false)} className="text-gray-400 hover:text-gray-700"><X size={18} /></button>
              </div>
              <div className="space-y-3 text-xs">
                <label className="block font-bold text-gray-600">
                  Nhân viên *
                  <select
                    required
                    value={directForm.staffId}
                    onChange={(e) => setDirectForm((p) => ({ ...p, staffId: e.target.value, shiftId: '', assignedAreaId: '' }))}
                    className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-xl bg-white"
                  >
                    <option value="">-- Chọn nhân viên --</option>
                    {staffList.map((s) => (
                      <option key={s.StaffID} value={s.StaffID}>
                        {s.FullName} ({s.RoleName})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block font-bold text-gray-600">
                  Ngày làm *
                  <input
                    type="date"
                    required
                    value={directForm.workDate}
                    onChange={(e) => setDirectForm((p) => ({ ...p, workDate: e.target.value }))}
                    className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-xl"
                  />
                </label>
                <label className="block font-bold text-gray-600">
                  Khung ca *
                  <select
                    required
                    value={directForm.shiftId}
                    onChange={(e) => setDirectForm((p) => ({ ...p, shiftId: e.target.value }))}
                    className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-xl bg-white"
                  >
                    <option value="">-- Chọn khung ca --</option>
                    {availableShifts.map((ws) => (
                      <option key={ws.ShiftID} value={ws.ShiftID}>{ws.Name}</option>
                    ))}
                  </select>
                </label>
                {pickedIsKitchen ? (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 font-bold">
                    Nhân viên Bếp tự động gán vào Khu vực Bếp (không cần chọn khu bàn).
                  </div>
                ) : (
                  <label className="block font-bold text-gray-600">
                    Khu vực phân công *
                    <select
                      required={!pickedIsKitchen}
                      value={directForm.assignedAreaId}
                      onChange={(e) => setDirectForm((p) => ({ ...p, assignedAreaId: e.target.value }))}
                      className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-xl bg-white"
                    >
                      <option value="">-- Chọn khu vực --</option>
                      {areas.map((a) => (
                        <option key={a.AreaID} value={a.AreaID}>{a.Name}</option>
                      ))}
                    </select>
                  </label>
                )}
                {!pickedIsKitchen && (
                  <label className="flex items-center gap-2 font-bold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-2 rounded-xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={directForm.forceOverride}
                      onChange={(e) => setDirectForm((p) => ({ ...p, forceOverride: e.target.checked }))}
                    />
                    <AlertTriangle size={14} className="shrink-0" />
                    Cho phép tăng cường vượt định mức khu vực (yêu cầu nhập lý do)
                  </label>
                )}
                <label className="block font-bold text-gray-600">
                  Ghi chú / Lý do {directForm.forceOverride ? '*' : '(tùy chọn)'}
                  <input
                    required={directForm.forceOverride}
                    value={directForm.note}
                    onChange={(e) => setDirectForm((p) => ({ ...p, note: e.target.value }))}
                    placeholder="VD: Gán ca bù sau khi ca tối T6 bị đầy..."
                    className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-xl"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                <button type="button" onClick={() => setShowDirectAssign(false)} className="px-4 py-2 rounded-xl border text-xs font-bold text-gray-600">Hủy</button>
                <button type="submit" disabled={directAssignMutation.isPending} className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold">
                  {directAssignMutation.isPending ? 'Đang xếp ca...' : 'Xác nhận xếp ca'}
                </button>
              </div>
            </form>
          </div>
        );
      })()}

      {cancelReviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setCancelReviewTarget(null)}>
          <div className="bg-white rounded-2xl border border-gray-200 shadow-2xl w-full max-w-md overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-4 border-b border-gray-100 bg-orange-50/70 flex items-center justify-between">
              <div>
                <h3 className="font-black text-base text-gray-900 flex items-center gap-2">
                  <AlertTriangle size={18} className="text-orange-600" /> Xác nhận yêu cầu xin hủy ca
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">Kiểm tra lý do của nhân viên trước khi duyệt xóa ca</p>
              </div>
              <button type="button" onClick={() => setCancelReviewTarget(null)} className="p-1 rounded-lg text-gray-400 hover:text-gray-700">
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
                <p className="font-black text-sm text-gray-900">
                  {cancelReviewTarget.StaffName}{' '}
                  <span className="font-semibold text-xs text-gray-500">({cancelReviewTarget.RoleName})</span>
                </p>
                <p className="text-gray-700">
                  Ngày làm: <strong>{cancelReviewTarget.WorkDate ? format(new Date(cancelReviewTarget.WorkDate), 'dd/MM/yyyy') : '-'}</strong>
                </p>
                <p className="text-gray-700">
                  Khung ca: <strong>{cancelReviewTarget.ShiftName}</strong>
                </p>
                <p className="text-primary font-semibold">
                  Khu vực: {cancelReviewTarget.RoleCode === 'Kitchen' ? 'Bếp nhà hàng' : (cancelReviewTarget.AssignedAreaName || 'Toàn sảnh')}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-orange-50 border border-orange-200">
                <p className="text-[11px] font-extrabold text-orange-900 uppercase mb-1">Lý do nhân viên gửi:</p>
                <p className="text-gray-900 font-semibold text-xs leading-relaxed">
                  “{cancelReviewTarget.CancelReason || 'Không có ghi chú lý do'}”
                </p>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Ghi chú phản hồi gửi nhân viên (tùy chọn)</label>
                <input
                  type="text"
                  value={cancelReviewNote}
                  onChange={(e) => setCancelReviewNote(e.target.value)}
                  placeholder="VD: Đã duyệt nghỉ, nhớ bàn giao công việc..."
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-gray-50 border-t border-gray-100 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={reviewCancelMutation.isPending}
                onClick={() =>
                  reviewCancelMutation.mutate({
                    id: cancelReviewTarget.RegistrationID,
                    action: 'KEEP_SHIFT',
                    note: cancelReviewNote,
                  })
                }
                className="px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-100 text-gray-800 font-bold text-xs"
              >
                Từ chối (Giữ nguyên ca)
              </button>
              <button
                type="button"
                disabled={reviewCancelMutation.isPending}
                onClick={() =>
                  reviewCancelMutation.mutate({
                    id: cancelReviewTarget.RegistrationID,
                    action: 'APPROVE_CANCEL',
                    note: cancelReviewNote,
                  })
                }
                className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs inline-flex items-center gap-1.5"
              >
                <Trash2 size={13} />
                {reviewCancelMutation.isPending ? 'Đang xử lý...' : 'Duyệt & Xóa ca'}
              </button>
            </div>
          </div>
        </div>
      )}

      {adminCancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setAdminCancelTarget(null)}>
          <div className="bg-white rounded-2xl border border-gray-200 shadow-2xl w-full max-w-md overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-4 border-b border-gray-100 bg-red-50/70 flex items-center justify-between">
              <div>
                <h3 className="font-black text-base text-gray-900 flex items-center gap-2">
                  <Trash2 size={17} className="text-red-600" /> Hủy & Xóa ca làm đã duyệt
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">Ca làm sẽ bị xóa khỏi lịch làm và gửi thông báo cho nhân viên</p>
              </div>
              <button type="button" onClick={() => setAdminCancelTarget(null)} className="p-1 rounded-lg text-gray-400 hover:text-gray-700">
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
                <p className="font-bold text-gray-900">{adminCancelTarget.StaffName} ({adminCancelTarget.RoleName})</p>
                <p className="text-gray-600">
                  Ngày: <strong>{adminCancelTarget.WorkDate ? format(new Date(adminCancelTarget.WorkDate), 'dd/MM/yyyy') : '-'}</strong> · {adminCancelTarget.ShiftName}
                </p>
              </div>
              <div>
                <label className="block font-bold text-gray-700 mb-1">Lý do hủy ca gửi nhân viên (tùy chọn)</label>
                <input
                  type="text"
                  value={adminCancelReason}
                  onChange={(e) => setAdminCancelReason(e.target.value)}
                  placeholder="VD: Điều chỉnh lại nhân sự ca tối..."
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-gray-50 border-t border-gray-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdminCancelTarget(null)}
                className="px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-gray-700 font-bold text-xs hover:bg-gray-100"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={adminCancelShiftMutation.isPending}
                onClick={() =>
                  adminCancelShiftMutation.mutate({
                    id: adminCancelTarget.RegistrationID,
                    reason: adminCancelReason,
                  })
                }
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs inline-flex items-center gap-1.5"
              >
                <Trash2 size={13} />
                {adminCancelShiftMutation.isPending ? 'Đang hủy...' : 'Xác nhận hủy ca làm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {rejectPendingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setRejectPendingTarget(null)}>
          <div className="bg-white rounded-2xl border border-gray-200 shadow-2xl w-full max-w-md overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="font-black text-base text-gray-900">Từ chối đăng ký ca chờ duyệt</h3>
              <button type="button" onClick={() => setRejectPendingTarget(null)} className="p-1 rounded-lg text-gray-400 hover:text-gray-700">
                <X size={18} />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <p className="text-gray-700">
                Từ chối ca <strong>{rejectPendingTarget.ShiftName}</strong> ngày{' '}
                <strong>{rejectPendingTarget.WorkDate ? format(new Date(rejectPendingTarget.WorkDate), 'dd/MM/yyyy') : '-'}</strong> của{' '}
                <strong>{rejectPendingTarget.StaffName}</strong>?
              </p>
              <div>
                <label className="block font-bold text-gray-700 mb-1">Lý do từ chối (tùy chọn)</label>
                <input
                  type="text"
                  value={rejectPendingNote}
                  onChange={(e) => setRejectPendingNote(e.target.value)}
                  placeholder="VD: Ca này đã đủ người, vui lòng chọn ngày khác..."
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-gray-50 border-t border-gray-100 flex items-center justify-end gap-2">
              <button type="button" onClick={() => setRejectPendingTarget(null)} className="px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-gray-700 font-bold text-xs">
                Hủy
              </button>
              <button
                type="button"
                disabled={assignMutation.isPending}
                onClick={() =>
                  assignMutation.mutate({
                    id: rejectPendingTarget.RegistrationID,
                    status: 'REJECTED',
                    assignedAreaId: null,
                    note: rejectPendingNote,
                  })
                }
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs"
              >
                Xác nhận từ chối
              </button>
            </div>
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
